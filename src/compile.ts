import { loadProjectAssets, type CostumeJson, type SoundJson } from "./assets.ts";
import type {
  BlockSpec,
  Catalog,
  FieldSpec,
  InputSpec,
  MenuShadowSpec,
  MenuSpec,
  NumericInputType,
} from "./catalog/types.ts";
import {
  defaultNumericValue,
  DEFAULT_COLOR,
  primitiveCodeForNumeric,
  type BlockShape,
} from "./catalog/types.ts";
import { hasErrors, type Diagnostic } from "./errors.ts";
import { parseProcedureDefinitionBlock, type ProcedureSignature } from "./procedures.ts";
import type { Block, Project } from "./schema/index.ts";
import { ProjectScope, type TargetScope } from "./scope.ts";
import { buildSb3 } from "./sb3.ts";
import { defaultMenuValue, validateProject } from "./validate.ts";

export interface CompileOptions {
  /** Directory used to resolve costume/sound `file` paths. */
  baseDir: string;
}

export interface CompileResult {
  sb3?: Uint8Array;
  projectJson?: SerializedProject;
  assets: Map<string, Uint8Array>;
  diagnostics: Diagnostic[];
}

export interface SerializedBlock {
  opcode: string;
  next: string | null;
  parent: string | null;
  inputs: Record<string, unknown[]>;
  fields: Record<string, unknown[]>;
  shadow: boolean;
  topLevel: boolean;
  x?: number;
  y?: number;
  mutation?: Record<string, unknown>;
}

export interface SerializedTarget {
  isStage: boolean;
  name: string;
  variables: Record<string, [string, unknown] | [string, unknown, true]>;
  lists: Record<string, [string, unknown[]]>;
  broadcasts: Record<string, string>;
  blocks: Record<string, SerializedBlock>;
  comments: Record<string, never>;
  costumes: CostumeJson[];
  sounds: SoundJson[];
  currentCostume: number;
  volume: number;
  layerOrder: number;
  [key: string]: unknown;
}

export interface SerializedProject {
  targets: SerializedTarget[];
  monitors: unknown[];
  extensions: string[];
  meta: { semver: string; vm: string; agent: string };
}

const LAYOUT_BASE_X = 40;
const LAYOUT_BASE_Y = 40;
const LAYOUT_COL_WIDTH = 450;
const LAYOUT_ROW_HEIGHT = 450;
const LAYOUT_COLUMNS = 4;

export function compileProject(
  project: Project,
  catalog: Catalog,
  options: CompileOptions,
): CompileResult {
  const diagnostics = validateProject(project, catalog);
  if (hasErrors(diagnostics)) {
    return { assets: new Map(), diagnostics };
  }

  const assetResult = loadProjectAssets(project, options.baseDir);
  diagnostics.push(...assetResult.diagnostics);
  if (hasErrors(assetResult.diagnostics)) {
    return { assets: assetResult.assets, diagnostics };
  }

  const scope = new ProjectScope(project);
  const targets: SerializedTarget[] = [];
  const sortedExtensions = [...new Set(project.extensions ?? [])].sort();

  for (let ti = 0; ti < project.targets.length; ti++) {
    const target = project.targets[ti]!;
    const targetScope = scope.targets[ti]!;
    const serializer = new TargetSerializer(catalog, scope, targetScope);
    const blocks = serializer.serializeBlocks(target.blocks ?? []);

    const variables: Record<string, [string, unknown] | [string, unknown, true]> = {};
    const sortedVars = [...(target.variables ?? [])].sort((a, b) => compareStrings(a.name, b.name));
    for (const decl of sortedVars) {
      const symbol = target.isStage
        ? scope.globalVariables.get(decl.name)
        : targetScope.variables.get(decl.name);
      if (symbol) {
        variables[symbol.id] = decl.cloud
          ? [decl.name, decl.value, true]
          : [decl.name, decl.value];
      }
    }
    const lists: Record<string, [string, unknown[]]> = {};
    const sortedLists = [...(target.lists ?? [])].sort((a, b) => compareStrings(a.name, b.name));
    for (const decl of sortedLists) {
      const symbol = target.isStage
        ? scope.globalLists.get(decl.name)
        : targetScope.lists.get(decl.name);
      if (symbol) lists[symbol.id] = [decl.name, decl.value];
    }
    const broadcasts: Record<string, string> = {};
    if (target.isStage) {
      for (const name of [...new Set(target.broadcasts ?? [])].sort(compareStrings)) {
        const symbol = scope.broadcasts.get(name);
        if (symbol) broadcasts[symbol.id] = name;
      }
    }

    const layerOrder = target.layerOrder ?? (target.isStage ? 0 : ti);
    const serialized: SerializedTarget = {
      isStage: target.isStage,
      name: target.name,
      variables,
      lists,
      broadcasts,
      blocks,
      comments: {},
      costumes: assetResult.costumes[ti] ?? [],
      sounds: assetResult.sounds[ti] ?? [],
      currentCostume: target.currentCostume ?? 0,
      volume: target.volume ?? 100,
      layerOrder,
    };
    if (target.isStage) {
      serialized.tempo = target.tempo ?? 60;
      serialized.videoTransparency = target.videoTransparency ?? 50;
      serialized.videoState = target.videoState ?? "on";
      serialized.textToSpeechLanguage = target.textToSpeechLanguage ?? null;
    } else {
      serialized.visible = target.visible ?? true;
      serialized.x = target.x ?? 0;
      serialized.y = target.y ?? 0;
      serialized.size = target.size ?? 100;
      serialized.direction = target.direction ?? 90;
      serialized.draggable = target.draggable ?? false;
      serialized.rotationStyle = target.rotationStyle ?? "all around";
    }
    targets.push(serialized);
  }

  const projectJson: SerializedProject = {
    targets,
    monitors: [],
    extensions: sortedExtensions,
    meta: { semver: "3.0.0", vm: "5.0.300", agent: "sb3json" },
  };
  const sb3 = buildSb3(projectJson as unknown as Record<string, unknown>, assetResult.assets);
  return { sb3, projectJson, assets: assetResult.assets, diagnostics };
}

class TargetSerializer {
  private readonly blocks: Record<string, SerializedBlock> = {};
  private nextBlockId = 0;
  private readonly catalog: Catalog;
  private readonly scope: ProjectScope;
  private readonly targetScope: TargetScope;
  private procedures = new Map<string, ProcedureSignature>();

  constructor(catalog: Catalog, scope: ProjectScope, targetScope: TargetScope) {
    this.catalog = catalog;
    this.scope = scope;
    this.targetScope = targetScope;
  }

  private allocId(): string {
    return `b${++this.nextBlockId}`;
  }

  serializeBlocks(scripts: readonly Block[]): Record<string, SerializedBlock> {
    this.procedures = new Map();
    for (const script of scripts) {
      if (script.op !== "procedures_definition") continue;
      const parsed = parseProcedureDefinitionBlock(script);
      if (parsed.signature) this.procedures.set(parsed.signature.proccode, parsed.signature);
    }
    for (let i = 0; i < scripts.length; i++) {
      const root = scripts[i]!;
      const id = this.allocId();
      const node = this.compileBlockNode(root, id, null);
      node.topLevel = true;
      node.x = LAYOUT_BASE_X + (i % LAYOUT_COLUMNS) * LAYOUT_COL_WIDTH;
      node.y = LAYOUT_BASE_Y + Math.floor(i / LAYOUT_COLUMNS) * LAYOUT_ROW_HEIGHT;
      this.blocks[id] = node;
      if (root.next && root.next.length > 0) {
        node.next = this.compileStatementChain(root.next, id);
      }
    }
    const entries = Object.entries(this.blocks).sort(([a], [b]) => blockIdNumber(a) - blockIdNumber(b));
    return Object.fromEntries(entries);
  }

  private compileStatementChain(items: readonly Block[], ownerParentId: string): string | null {
    let firstId: string | null = null;
    let previousNode: SerializedBlock | null = null;
    let previousId = ownerParentId;
    for (const item of items) {
      const id = this.allocId();
      if (firstId === null) firstId = id;
      const node = this.compileBlockNode(item, id, previousId);
      if (previousNode) previousNode.next = id;
      this.blocks[id] = node;
      previousNode = node;
      previousId = id;
    }
    return firstId;
  }

  private compileBlockNode(block: Block, id: string, parentId: string | null): SerializedBlock {
    const spec = this.catalog.blocks.get(block.op);
    if (!spec) {
      throw new Error(`catalog missing opcode: ${block.op}`);
    }
    if (spec.special === "procedure_definition") {
      return this.compileProcedureDefinition(block, id, parentId);
    }
    if (spec.special === "procedure_call") {
      return this.compileProcedureCall(block, id, parentId);
    }
    const inputs: Record<string, unknown[]> = {};
    const fields: Record<string, unknown[]> = {};

    for (const input of spec.inputs ?? []) {
      const value = block[input.name];
      if (input.type === "stack") {
        const items = Array.isArray(value) ? (value as Block[]) : [];
        if (items.length > 0) {
          inputs[input.name] = [2, this.compileStatementChain(items, id)];
        }
        continue;
      }
      if (value === undefined) continue;
      inputs[input.name] = this.serializeInput(input, value, id);
    }

    for (const field of spec.fields ?? []) {
      const value = block[field.name];
      if (value === undefined) continue;
      fields[field.name] = this.serializeField(field, value);
    }

    const shape = effectiveShape(spec, block);
    const node: SerializedBlock = {
      opcode: block.op,
      next: null,
      parent: parentId,
      inputs,
      fields,
      shadow: false,
      topLevel: false,
    };
    if (spec.mutationRule === "control_stop") {
      node.mutation = {
        tagName: "mutation",
        children: [],
        hasnext: shape === "stack" ? "true" : "false",
      };
    }
    return node;
  }

  private compileProcedureDefinition(
    block: Block,
    id: string,
    parentId: string | null,
  ): SerializedBlock {
    const parsed = parseProcedureDefinitionBlock(block);
    const sig = parsed.signature;
    if (!sig) {
      throw new Error(`invalid procedure definition: ${JSON.stringify(parsed.issues)}`);
    }
    const protoId = this.allocId();
    const argShadowIds = sig.argIds.map(() => this.allocId());
    const protoInputs: Record<string, unknown[]> = {};
    for (let i = 0; i < sig.argIds.length; i++) {
      const argId = sig.argIds[i]!;
      const argShadowId = argShadowIds[i]!;
      protoInputs[argId] = [1, argShadowId];
      this.blocks[argShadowId] = {
        opcode:
          sig.argTypes[i] === "b"
            ? "argument_reporter_boolean"
            : "argument_reporter_string_number",
        next: null,
        parent: protoId,
        inputs: {},
        fields: { VALUE: [sig.argNames[i]!] },
        shadow: true,
        topLevel: false,
      };
    }
    this.blocks[protoId] = {
      opcode: "procedures_prototype",
      next: null,
      parent: id,
      inputs: protoInputs,
      fields: {},
      shadow: true,
      topLevel: false,
      mutation: {
        tagName: "mutation",
        children: [],
        proccode: sig.proccode,
        argumentids: JSON.stringify(sig.argIds),
        argumentnames: JSON.stringify(sig.argNames),
        argumentdefaults: JSON.stringify(sig.argDefaults),
        warp: sig.warp ? "true" : "false",
      },
    };
    return {
      opcode: "procedures_definition",
      next: null,
      parent: parentId,
      inputs: { custom_block: [1, protoId] },
      fields: {},
      shadow: false,
      topLevel: false,
    };
  }

  private compileProcedureCall(
    block: Block,
    id: string,
    parentId: string | null,
  ): SerializedBlock {
    const proccode = typeof block.PROCCODE === "string" ? block.PROCCODE : "";
    const sig = this.procedures.get(proccode);
    if (!sig) throw new Error(`undefined procedure: ${proccode}`);
    const args = Array.isArray(block.ARGS) ? block.ARGS : [];
    const inputs: Record<string, unknown[]> = {};
    for (let i = 0; i < sig.argIds.length; i++) {
      const argId = sig.argIds[i]!;
      const type = sig.argTypes[i]!;
      const value = args[i];
      if (type === "b") {
        const reporter = this.serializeReporter(value, id);
        inputs[argId] = [2, reporter.value];
      } else if (type === "n") {
        if (typeof value === "number") {
          inputs[argId] = [1, [4, String(value)]];
        } else if (typeof value === "string") {
          inputs[argId] = [1, [10, value]];
        } else {
          const reporter = this.serializeReporter(value, id);
          inputs[argId] = [3, reporter.value, [4, "1"]];
        }
      } else {
        if (typeof value === "number" || typeof value === "string") {
          inputs[argId] = [1, [10, String(value)]];
        } else {
          const reporter = this.serializeReporter(value, id);
          inputs[argId] = [3, reporter.value, [10, ""]];
        }
      }
    }
    return {
      opcode: "procedures_call",
      next: null,
      parent: parentId,
      inputs,
      fields: {},
      shadow: false,
      topLevel: false,
      mutation: {
        tagName: "mutation",
        children: [],
        proccode: sig.proccode,
        argumentids: JSON.stringify(sig.argIds),
        warp: sig.warp ? "true" : "false",
      },
    };
  }

  private serializeInput(input: InputSpec, value: unknown, parentId: string): unknown[] {
    switch (input.type) {
      case "boolean": {
        const reporter = this.serializeReporter(value, parentId);
        return [2, reporter.value];
      }
      case "menu": {
        if (typeof value === "string") {
          const shadowId = this.createMenuShadowBlock(input, parentId, value);
          return [1, shadowId];
        }
        const reporter = this.serializeReporter(value, parentId);
        const shadowId = this.createMenuShadowBlock(input, parentId);
        return [3, reporter.value, shadowId];
      }
      case "broadcast": {
        if (isBroadcastRefValue(value)) {
          const symbol = this.scope.resolveBroadcast(value.broadcast);
          if (!symbol) throw new Error(`unresolved broadcast: ${value.broadcast}`);
          return [1, [11, symbol.name, symbol.id]];
        }
        const reporter = this.serializeReporter(value, parentId);
        return [3, reporter.value, this.broadcastShadow()];
      }
      case "string": {
        if (typeof value === "string") return [1, [10, value]];
        if (typeof value === "number") return [1, [10, String(value)]];
        const reporter = this.serializeReporter(value, parentId);
        return [3, reporter.value, [10, input.defaultValue ?? ""]];
      }
      case "color": {
        if (typeof value === "string") return [1, [9, value.toLowerCase()]];
        const reporter = this.serializeReporter(value, parentId);
        return [3, reporter.value, [9, input.defaultValue ?? DEFAULT_COLOR]];
      }
      case "stack":
        throw new Error("stack input handled separately");
      default: {
        // Numeric input
        if (typeof value === "number") {
          return [1, [primitiveCodeForNumeric(input.type), String(value)]];
        }
        const reporter = this.serializeReporter(value, parentId);
        return [
          3,
          reporter.value,
          [
            primitiveCodeForNumeric(input.type as NumericInputType),
            input.defaultValue ?? String(defaultNumericValue(input.type as NumericInputType)),
          ],
        ];
      }
    }
  }

  private serializeReporter(value: unknown, parentId: string): { value: unknown } {
    if (isVariableRefValue(value)) {
      const symbol = this.scope.resolveVariable(this.targetScope, value.var);
      if (!symbol) throw new Error(`unresolved variable: ${value.var}`);
      return { value: [12, symbol.name, symbol.id] };
    }
    if (isListRefValue(value)) {
      const symbol = this.scope.resolveList(this.targetScope, value.list);
      if (!symbol) throw new Error(`unresolved list: ${value.list}`);
      return { value: [13, symbol.name, symbol.id] };
    }
    if (isBlockObject(value)) {
      if (value.op === "data_variable") {
        const ref = value.VARIABLE;
        if (isVariableRefValue(ref)) {
          const symbol = this.scope.resolveVariable(this.targetScope, ref.var);
          if (!symbol) throw new Error(`unresolved variable: ${ref.var}`);
          return { value: [12, symbol.name, symbol.id] };
        }
      }
      if (value.op === "data_listcontents") {
        const ref = value.LIST;
        if (isListRefValue(ref)) {
          const symbol = this.scope.resolveList(this.targetScope, ref.list);
          if (!symbol) throw new Error(`unresolved list: ${ref.list}`);
          return { value: [13, symbol.name, symbol.id] };
        }
      }
      const id = this.allocId();
      const node = this.compileBlockNode(value, id, parentId);
      this.blocks[id] = node;
      return { value: id };
    }
    throw new Error(`unexpected reporter value: ${JSON.stringify(value)}`);
  }

  private broadcastShadow(): unknown[] {
    const first = this.scope.broadcasts.values().next().value;
    if (first) return [11, first.name, first.id];
    return [11, "", ""];
  }

  private createMenuShadowBlock(input: InputSpec, parentId: string, literalValue?: string): string {
    const shadow = input.shadow;
    if (!shadow) {
      throw new Error(`menu input ${input.name} has no shadow spec`);
    }
    const value = literalValue ?? this.defaultMenuShadowValue(input, shadow);
    const id = this.allocId();
    const node: SerializedBlock = {
      opcode: shadow.opcode,
      next: null,
      parent: parentId,
      inputs: {},
      fields: { [shadow.field]: [value] },
      shadow: true,
      topLevel: false,
    };
    this.blocks[id] = node;
    return id;
  }

  private defaultMenuShadowValue(input: InputSpec, shadow: MenuShadowSpec): string {
    if (shadow.default !== undefined) return shadow.default;
    const menu: MenuSpec | undefined = input.menu ? this.catalog.menus.get(input.menu) : undefined;
    if (menu) return defaultMenuValue(menu, this.scope, this.targetScope);
    return "";
  }

  private serializeField(field: FieldSpec, value: unknown): unknown[] {
    switch (field.type) {
      case "variable": {
        if (!isVariableRefValue(value)) throw new Error("invalid variable field");
        const symbol = this.scope.resolveVariable(this.targetScope, value.var);
        if (!symbol) throw new Error(`unresolved variable: ${value.var}`);
        return [symbol.name, symbol.id];
      }
      case "list": {
        if (!isListRefValue(value)) throw new Error("invalid list field");
        const symbol = this.scope.resolveList(this.targetScope, value.list);
        if (!symbol) throw new Error(`unresolved list: ${value.list}`);
        return [symbol.name, symbol.id];
      }
      case "broadcast": {
        if (!isBroadcastRefValue(value)) throw new Error("invalid broadcast field");
        const symbol = this.scope.resolveBroadcast(value.broadcast);
        if (!symbol) throw new Error(`unresolved broadcast: ${value.broadcast}`);
        return [symbol.name, symbol.id];
      }
      case "menu":
      case "string":
      case "number":
        return [String(value)];
    }
  }
}

function effectiveShape(spec: BlockSpec, block: Block): BlockShape {
  if (!spec.shapeByField) return spec.shape;
  const value = block[spec.shapeByField.field];
  if (typeof value === "string") {
    const override = spec.shapeByField.overrides[value];
    if (override) return override;
  }
  return spec.shape;
}

function blockIdNumber(id: string): number {
  const n = Number(id.slice(1));
  return Number.isFinite(n) ? n : Number.MAX_SAFE_INTEGER;
}

function compareStrings(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

function isBlockObject(value: unknown): value is Block {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value) &&
    typeof (value as { op?: unknown }).op === "string"
  );
}

function isVariableRefValue(value: unknown): value is { var: string } {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value) &&
    typeof (value as { var?: unknown }).var === "string" &&
    !("op" in value)
  );
}

function isListRefValue(value: unknown): value is { list: string } {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value) &&
    typeof (value as { list?: unknown }).list === "string" &&
    !("op" in value)
  );
}

function isBroadcastRefValue(value: unknown): value is { broadcast: string } {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value) &&
    typeof (value as { broadcast?: unknown }).broadcast === "string" &&
    !("op" in value)
  );
}
