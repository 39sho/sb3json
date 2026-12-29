import type { Node } from "jsonc-parser";
import type {
  BlockShape,
  BlockSpec,
  Catalog,
  FieldSpec,
  InputSpec,
  MenuSpec,
} from "./catalog/types.ts";
import {
  attachLocations,
  error,
  fromJsoncLocation,
  type Diagnostic,
  type JsonPath,
} from "./errors.ts";
import { parseJsonText } from "./parse.ts";
import {
  PROCEDURE_CALL_KEYS,
  PROCEDURE_DEFINITION_KEYS,
  parseProcedureDefinitionBlock,
  type ProcedureArgType,
  type ProcedureDefinitionParse,
  type ProcedureSignature,
} from "./procedures.ts";
import { ProjectSchema, type Block, type Project, type Target } from "./schema/index.ts";
import { ProjectScope, type TargetScope } from "./scope.ts";

type ZodIssue = { path: PropertyKey[]; message: string; code?: string };

export interface SourceValidationResult {
  project?: Project;
  diagnostics: Diagnostic[];
  tree?: Node;
}

/** Convert Zod issues to diagnostics. */
function zodIssuesToDiagnostics(issues: readonly ZodIssue[]): Diagnostic[] {
  return issues.map((issue) => {
    const path = issue.path.map((p) => (typeof p === "number" ? p : String(p)));
    return error("E_SCHEMA", issue.message, path);
  });
}

/** Parse and validate JSON text (syntax → Zod shape → semantic). */
export function parseProjectSource(text: string, catalog: Catalog): SourceValidationResult {
  const parsed = parseJsonText(text);
  if (parsed.diagnostics.length > 0) {
    return { diagnostics: parsed.diagnostics, ...(parsed.tree ? { tree: parsed.tree } : {}) };
  }
  const schemaResult = ProjectSchema.safeParse(parsed.value);
  if (!schemaResult.success) {
    const diagnostics = attachLocations(
      zodIssuesToDiagnostics(schemaResult.error.issues),
      text,
      parsed.tree,
    );
    return { diagnostics, ...(parsed.tree ? { tree: parsed.tree } : {}) };
  }
  const semantic = validateProject(schemaResult.data, catalog);
  const diagnostics = attachLocations(semantic, text, parsed.tree);
  return {
    project: schemaResult.data,
    diagnostics,
    ...(parsed.tree ? { tree: parsed.tree } : {}),
  };
}

function isBlockValue(value: unknown): value is Block {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value) &&
    typeof (value as { op?: unknown }).op === "string"
  );
}

function isVariableRef(value: unknown): value is { var: string } {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value) &&
    Object.keys(value).length === 1 &&
    typeof (value as { var?: unknown }).var === "string"
  );
}

function isListRef(value: unknown): value is { list: string } {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value) &&
    Object.keys(value).length === 1 &&
    typeof (value as { list?: unknown }).list === "string"
  );
}

function isBroadcastRef(value: unknown): value is { broadcast: string } {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value) &&
    Object.keys(value).length === 1 &&
    typeof (value as { broadcast?: unknown }).broadcast === "string"
  );
}

export function defaultMenuValue(menu: MenuSpec, scope: ProjectScope, from: TargetScope): string {
  if (menu.provider) {
    const dynamic = menuValues(menu, scope, from);
    if (dynamic.length > 0) return dynamic[0]!;
  }
  if (menu.options && menu.options.length > 0) return menu.options[0]!;
  return "";
}

function otherSpriteNames(scope: ProjectScope, from: TargetScope): string[] {
  return scope.project.targets
    .filter((t) => !t.isStage && t.name !== from.target.name)
    .map((t) => t.name);
}

function allSpriteNames(scope: ProjectScope): string[] {
  return scope.project.targets.filter((t) => !t.isStage).map((t) => t.name);
}

function menuValues(
  menu: MenuSpec,
  scope: ProjectScope,
  from: TargetScope,
): readonly string[] {
  const values = new Set<string>(menu.options ?? []);
  switch (menu.provider) {
    case undefined:
      break;
    case "targetCostumes":
      for (const name of scope.costumeNames(from)) values.add(name);
      break;
    case "stageCostumes":
      for (const name of scope.stageCostumeNames()) values.add(name);
      break;
    case "targetSounds": {
      const names = scope.soundNames(from);
      if (names.length === 0) values.add("");
      else for (const name of names) values.add(name);
      break;
    }
    case "touchingObject":
    case "distanceTo":
    case "gotoMenu":
    case "pointTowardsMenu":
    case "sensingOfObject":
      for (const name of otherSpriteNames(scope, from)) values.add(name);
      if (menu.provider === "sensingOfObject") {
        for (const name of allSpriteNames(scope)) values.add(name);
      }
      break;
    case "cloneOption":
      if (from.target.isStage) {
        for (const name of allSpriteNames(scope)) values.add(name);
      } else {
        for (const name of otherSpriteNames(scope, from)) values.add(name);
      }
      break;
    case "sensingOfProperties": {
      for (const name of scope.globalVariables.keys()) values.add(name);
      for (const targetScope of scope.targets) {
        for (const name of targetScope.variables.keys()) values.add(name);
      }
      break;
    }
  }
  return [...values];
}

/** Semantic validation of an already shape-validated project. */
export function validateProject(project: Project, catalog: Catalog): Diagnostic[] {
  const diagnostics: Diagnostic[] = [];
  const scope = new ProjectScope(project);

  // Extensions
  const declaredExtensions = new Map<string, number>();
  for (let i = 0; i < (project.extensions ?? []).length; i++) {
    const ext = project.extensions![i]!;
    if (!catalog.extensions.has(ext)) {
      diagnostics.push(
        error(
          "E_UNKNOWN_EXTENSION",
          `未知の拡張機能IDです: ${ext}（対応: ${[...catalog.extensions].join(", ") || "なし"}）`,
          ["extensions", i],
        ),
      );
    }
    if (declaredExtensions.has(ext)) {
      diagnostics.push(error("E_DUPLICATE_EXTENSION", `拡張機能IDが重複しています: ${ext}`, ["extensions", i]));
    }
    declaredExtensions.set(ext, i);
  }

  // Targets: Stage first and exactly one Stage
  if (project.targets.length === 0 || project.targets[0]?.isStage !== true) {
    diagnostics.push(
      error("E_STAGE_FIRST", "targets[0] は Stage（isStage: true）である必要があります", ["targets", 0]),
    );
  }
  for (let i = 1; i < project.targets.length; i++) {
    if (project.targets[i]!.isStage === true) {
      diagnostics.push(
        error("E_STAGE_COUNT", "Stage は targets に1つだけ含めてください", ["targets", i]),
      );
    }
  }

  // Target names
  const targetNames = new Map<string, number>();
  for (let i = 0; i < project.targets.length; i++) {
    const target = project.targets[i]!;
    if (target.isStage) continue;
    if (target.name === "_stage_") {
      diagnostics.push(
        error("E_RESERVED_NAME", `スプライト名に "_stage_" は使用できません`, ["targets", i, "name"]),
      );
    }
    if (targetNames.has(target.name)) {
      diagnostics.push(
        error("E_DUPLICATE_TARGET", `ターゲット名が重複しています: ${target.name}`, ["targets", i, "name"]),
      );
    }
    targetNames.set(target.name, i);
  }

  // Stage global declarations
  const stageIndex = project.targets.findIndex((t) => t.isStage === true);
  const stageTarget = stageIndex >= 0 ? project.targets[stageIndex] : undefined;
  if (stageTarget && stageTarget.isStage === true) {
    const stage = stageTarget;
    const seenVars = new Map<string, number>();
    let cloudCount = 0;
    for (let i = 0; i < (stage.variables ?? []).length; i++) {
      const decl = stage.variables![i]!;
      const name = decl.name;
      if (seenVars.has(name)) {
        diagnostics.push(
          error("E_DUPLICATE_VARIABLE", `変数名が重複しています: ${name}`, [
            "targets",
            stageIndex,
            "variables",
            i,
            "name",
          ]),
        );
      }
      seenVars.set(name, i);
      if (decl.cloud) {
        cloudCount++;
        if (typeof decl.value !== "number") {
          diagnostics.push(
            error(
              "E_CLOUD_VALUE",
              `クラウド変数の初期値は数値である必要があります: ${name}`,
              ["targets", stageIndex, "variables", i, "value"],
            ),
          );
        }
        if (cloudCount > 10) {
          diagnostics.push(
            error(
              "E_CLOUD_LIMIT",
              `クラウド変数は最大10個までです: ${name}`,
              ["targets", stageIndex, "variables", i, "cloud"],
            ),
          );
        }
      }
    }
    const seenLists = new Map<string, number>();
    for (let i = 0; i < (stage.lists ?? []).length; i++) {
      const name = stage.lists![i]!.name;
      if (seenLists.has(name)) {
        diagnostics.push(
          error("E_DUPLICATE_LIST", `リスト名が重複しています: ${name}`, [
            "targets",
            stageIndex,
            "lists",
            i,
            "name",
          ]),
        );
      }
      seenLists.set(name, i);
    }
    const seenBroadcasts = new Map<string, number>();
    for (let i = 0; i < (stage.broadcasts ?? []).length; i++) {
      const name = stage.broadcasts![i]!;
      if (seenBroadcasts.has(name)) {
        diagnostics.push(
          error("E_DUPLICATE_BROADCAST", `ブロードキャスト名が重複しています: ${name}`, [
            "targets",
            stageIndex,
            "broadcasts",
            i,
          ]),
        );
      }
      seenBroadcasts.set(name, i);
    }
  }

  // Per-target declarations, costume/sound names, currentCostume
  for (let ti = 0; ti < project.targets.length; ti++) {
    const target = project.targets[ti]!;
    const targetPath: JsonPath = ["targets", ti];
    const isStage = target.isStage === true;

    if (target.currentCostume !== undefined && target.currentCostume >= target.costumes.length) {
      diagnostics.push(
        error(
          "E_COSTUME_INDEX",
          `currentCostume (${target.currentCostume}) がコスチューム数 (${target.costumes.length}) を超えています`,
          [...targetPath, "currentCostume"],
        ),
      );
    }

    const seenCostumes = new Map<string, number>();
    for (let ci = 0; ci < target.costumes.length; ci++) {
      const name = target.costumes[ci]!.name;
      if (seenCostumes.has(name)) {
        diagnostics.push(
          error("E_DUPLICATE_COSTUME", `コスチューム名が重複しています: ${name}`, [
            ...targetPath,
            "costumes",
            ci,
            "name",
          ]),
        );
      }
      seenCostumes.set(name, ci);
    }

    const seenSounds = new Map<string, number>();
    for (let si = 0; si < (target.sounds ?? []).length; si++) {
      const name = target.sounds![si]!.name;
      if (seenSounds.has(name)) {
        diagnostics.push(
          error("E_DUPLICATE_SOUND", `音名が重複しています: ${name}`, [
            ...targetPath,
            "sounds",
            si,
            "name",
          ]),
        );
      }
      seenSounds.set(name, si);
    }

    if (!isStage) {
      const seenLocalVars = new Map<string, number>();
      for (let vi = 0; vi < (target.variables ?? []).length; vi++) {
        const decl = target.variables![vi]!;
        const name = decl.name;
        if (decl.cloud) {
          diagnostics.push(
            error(
              "E_CLOUD_VARIABLE_SCOPE",
              `クラウド変数は Stage のグローバル変数としてのみ宣言できます: ${name}`,
              [...targetPath, "variables", vi, "cloud"],
            ),
          );
        }
        if (seenLocalVars.has(name)) {
          diagnostics.push(
            error("E_DUPLICATE_VARIABLE", `変数名が重複しています: ${name}`, [
              ...targetPath,
              "variables",
              vi,
              "name",
            ]),
          );
        } else if (scope.globalVariables.has(name)) {
          diagnostics.push(
            error(
              "E_SHADOWED_VARIABLE",
              `ローカル変数名がグローバル変数と衝突しています: ${name}（v0では同名禁止）`,
              [...targetPath, "variables", vi, "name"],
            ),
          );
        }
        seenLocalVars.set(name, vi);
      }
      const seenLocalLists = new Map<string, number>();
      for (let li = 0; li < (target.lists ?? []).length; li++) {
        const name = target.lists![li]!.name;
        if (seenLocalLists.has(name)) {
          diagnostics.push(
            error("E_DUPLICATE_LIST", `リスト名が重複しています: ${name}`, [
              ...targetPath,
              "lists",
              li,
              "name",
            ]),
          );
        } else if (scope.globalLists.has(name)) {
          diagnostics.push(
            error(
              "E_SHADOWED_LIST",
              `ローカルリスト名がグローバルリストと衝突しています: ${name}（v0では同名禁止）`,
              [...targetPath, "lists", li, "name"],
            ),
          );
        }
        seenLocalLists.set(name, li);
      }
    }
  }

  // Blocks
  const checker = new SemanticChecker(project, catalog, scope, diagnostics, declaredExtensions);
  for (let ti = 0; ti < project.targets.length; ti++) {
    const target = project.targets[ti]!;
    const targetScope = scope.targets[ti]!;
    checker.beginTarget(target, ti);
    const blocks = target.blocks ?? [];
    for (let bi = 0; bi < blocks.length; bi++) {
      checker.validateBlock(
        blocks[bi]!,
        ["targets", ti, "blocks", bi],
        "top",
        targetScope,
        undefined,
      );
    }
  }

  return diagnostics;
}

type BlockContext = "top" | "next" | "substack" | "input";

class SemanticChecker {
  private readonly project: Project;
  private readonly catalog: Catalog;
  private readonly scope: ProjectScope;
  private readonly diagnostics: Diagnostic[];
  private readonly declaredExtensions: Map<string, number>;
  private procedures = new Map<string, ProcedureSignature>();
  private definitionResults = new Map<Block, ProcedureDefinitionParse>();

  constructor(
    project: Project,
    catalog: Catalog,
    scope: ProjectScope,
    diagnostics: Diagnostic[],
    declaredExtensions: Map<string, number>,
  ) {
    this.project = project;
    this.catalog = catalog;
    this.scope = scope;
    this.diagnostics = diagnostics;
    this.declaredExtensions = declaredExtensions;
  }

  private err(code: string, message: string, path: JsonPath): void {
    this.diagnostics.push(error(code, message, path));
  }

  /** Pre-scan a target's top-level scripts for procedure definitions. */
  beginTarget(target: Target, targetIndex: number): void {
    this.procedures = new Map();
    this.definitionResults = new Map();
    const blocks = target.blocks ?? [];
    for (let bi = 0; bi < blocks.length; bi++) {
      const block = blocks[bi]!;
      if (block.op !== "procedures_definition") continue;
      const basePath: JsonPath = ["targets", targetIndex, "blocks", bi];
      const parsed = parseProcedureDefinitionBlock(block);
      this.definitionResults.set(block, parsed);
      for (const issue of parsed.issues) {
        this.err(issue.code, issue.message, [...basePath, ...issue.pathSuffix]);
      }
      if (parsed.signature) {
        if (this.procedures.has(parsed.signature.proccode)) {
          this.err(
            "E_DUPLICATE_PROCEDURE",
            `カスタムブロック "${parsed.signature.proccode}" が重複定義されています`,
            [...basePath, "PROCCODE"],
          );
        } else {
          this.procedures.set(parsed.signature.proccode, parsed.signature);
        }
      }
    }
  }

  private effectiveShape(spec: BlockSpec, block: Block): BlockShape {
    if (!spec.shapeByField) return spec.shape;
    const value = block[spec.shapeByField.field];
    if (typeof value === "string") {
      const override = spec.shapeByField.overrides[value];
      if (override) return override;
    }
    return spec.shape;
  }

  private blockShape(block: Block): BlockShape | undefined {
    const spec = this.catalog.blocks.get(block.op);
    return spec ? this.effectiveShape(spec, block) : undefined;
  }

  private checkAllowedKeys(block: Block, allowed: readonly string[], path: JsonPath): void {
    const allowedSet = new Set(allowed);
    for (const key of Object.keys(block)) {
      if (!allowedSet.has(key)) {
        this.err("E_UNKNOWN_SLOT", `${block.op} に存在しないスロットです: ${key}`, [...path, key]);
      }
    }
  }

  validateBlock(
    block: Block,
    path: JsonPath,
    ctx: BlockContext,
    from: TargetScope,
    proc: ProcedureSignature | undefined,
  ): BlockShape | undefined {
    const spec = this.catalog.blocks.get(block.op);
    if (!spec) {
      this.err("E_UNKNOWN_OPCODE", `未知のopcodeです: ${block.op}`, [...path, "op"]);
      return undefined;
    }
    if (spec.extension && !this.declaredExtensions.has(spec.extension)) {
      this.err(
        "E_EXTENSION_NOT_DECLARED",
        `拡張機能 "${spec.extension}" が extensions に宣言されていません（opcode: ${block.op}）`,
        [...path, "op"],
      );
    }
    const shape = this.effectiveShape(spec, block);

    if (ctx === "top") {
      if (shape !== "hat" && shape !== "stack" && shape !== "cap") {
        this.err("E_TOP_LEVEL_SHAPE", `${block.op} (${shape}) はトップレベルに置けません`, path);
      }
    } else if (ctx === "next" || ctx === "substack") {
      if (shape === "hat") {
        this.err("E_NESTED_HAT", `ハットブロック ${block.op} はスタック内に置けません`, path);
      } else if (shape === "reporter" || shape === "boolean") {
        this.err("E_NOT_STATEMENT", `${block.op} (${shape}) は文として置けません`, path);
      }
    }

    let childProc = proc;
    if (spec.special === "procedure_definition") {
      this.checkAllowedKeys(block, PROCEDURE_DEFINITION_KEYS, path);
      let parsed = this.definitionResults.get(block);
      if (!parsed) {
        // Nested definitions are not pre-scanned (and are already an error),
        // but still validate their signature fields here.
        parsed = parseProcedureDefinitionBlock(block);
        for (const issue of parsed.issues) {
          this.err(issue.code, issue.message, [...path, ...issue.pathSuffix]);
        }
      }
      childProc = parsed.signature;
    } else if (spec.special === "procedure_call") {
      this.checkAllowedKeys(block, PROCEDURE_CALL_KEYS, path);
      this.validateProcedureCall(block, path, from, proc);
    } else {
      const inputSpecs = new Map<string, InputSpec>();
      for (const input of spec.inputs ?? []) inputSpecs.set(input.name, input);
      const fieldSpecs = new Map<string, FieldSpec>();
      for (const field of spec.fields ?? []) fieldSpecs.set(field.name, field);

      // Unknown slots and slot validation
      for (const key of Object.keys(block)) {
        if (key === "op" || key === "next") continue;
        const input = inputSpecs.get(key);
        const field = fieldSpecs.get(key);
        if (!input && !field) {
          this.err("E_UNKNOWN_SLOT", `${block.op} に存在しないスロットです: ${key}`, [...path, key]);
          continue;
        }
        if (input) {
          this.validateInput(input, block[key], [...path, key], from, proc);
        } else if (field) {
          this.validateField(field, block[key], [...path, key], from);
        }
      }

      // Required slots
      for (const input of spec.inputs ?? []) {
        if ((input.required ?? true) && block[input.name] === undefined) {
          this.err("E_MISSING_SLOT", `${block.op} に必須入力 ${input.name} がありません`, [...path, input.name]);
        }
      }
      for (const field of spec.fields ?? []) {
        if ((field.required ?? true) && block[field.name] === undefined) {
          this.err("E_MISSING_SLOT", `${block.op} に必須フィールド ${field.name} がありません`, [...path, field.name]);
        }
      }

      if (spec.special === "argument_reporter") {
        this.validateArgumentReporter(block, path, proc);
      }
    }

    // next
    if (block.next !== undefined) {
      if (ctx !== "top" && block.next.length > 0) {
        this.err(
          "E_NESTED_NEXT",
          "next はトップレベルのスクリプト先頭ブロックにのみ書けます（スタック内は配列の並びで表現します）",
          [...path, "next"],
        );
      } else if (block.next.length > 0 && shape !== "hat" && shape !== "stack") {
        this.err("E_NEXT_NOT_ALLOWED", `${block.op} (${shape}) の後にブロックは続けられません`, [...path, "next"]);
      }
      for (let i = 0; i < block.next.length; i++) {
        const childShape = this.validateBlock(
          block.next[i]!,
          [...path, "next", i],
          "next",
          from,
          childProc,
        );
        if (i < block.next.length - 1 && childShape === "cap") {
          this.err(
            "E_CAP_NOT_LAST",
            `cap ブロックの後に別のブロックは続けられません: ${block.next[i]!.op}`,
            [...path, "next", i],
          );
        }
      }
    }

    return shape;
  }

  private validateProcedureCall(
    block: Block,
    path: JsonPath,
    from: TargetScope,
    proc: ProcedureSignature | undefined,
  ): void {
    const proccode = block.PROCCODE;
    if (typeof proccode !== "string" || proccode.length === 0) {
      this.err("E_PROCCODE", "PROCCODE（空でない文字列）が必要です", [...path, "PROCCODE"]);
      return;
    }
    const sig = this.procedures.get(proccode);
    if (!sig) {
      this.err("E_UNDEFINED_PROCEDURE", `未定義のカスタムブロックです: ${proccode}`, [...path, "PROCCODE"]);
      return;
    }
    const args = block.ARGS;
    const arity = sig.argTypes.length;
    if (arity === 0) {
      if (args !== undefined && (!Array.isArray(args) || args.length !== 0)) {
        this.err("E_ARG_COUNT", `カスタムブロック "${proccode}" は引数を取りません`, [...path, "ARGS"]);
      }
      return;
    }
    if (args === undefined) {
      this.err(
        "E_MISSING_SLOT",
        `カスタムブロック "${proccode}" には ${arity} 個の引数（ARGS）が必要です`,
        [...path, "ARGS"],
      );
      return;
    }
    if (!Array.isArray(args) || args.length !== arity) {
      this.err(
        "E_ARG_COUNT",
        `カスタムブロック "${proccode}" の引数は ${arity} 個必要です`,
        [...path, "ARGS"],
      );
      return;
    }
    for (let i = 0; i < arity; i++) {
      this.validateProcedureArg(
        sig.argTypes[i]!,
        args[i],
        [...path, "ARGS", i],
        from,
        proc,
        i,
      );
    }
  }

  private validateProcedureArg(
    type: ProcedureArgType,
    value: unknown,
    path: JsonPath,
    from: TargetScope,
    proc: ProcedureSignature | undefined,
    index: number,
  ): void {
    if (type === "b") {
      if (!isBlockValue(value) || this.blockShape(value) !== "boolean") {
        this.err("E_INPUT_SHAPE", `ARGS[${index}] は boolean レポーターが必要です`, path);
        if (isBlockValue(value)) this.validateBlock(value, path, "input", from, proc);
        return;
      }
      this.validateBlock(value, path, "input", from, proc);
      return;
    }
    if (typeof value === "string" || typeof value === "number") return;
    if (isBlockValue(value) || isVariableRef(value) || isListRef(value)) {
      this.validateReporterValue(
        value,
        path,
        { name: `ARGS[${index}]`, type: "string" },
        from,
        proc,
      );
      return;
    }
    this.err("E_INPUT_SHAPE", `ARGS[${index}] はリテラルまたはレポーターが必要です`, path);
  }

  private validateArgumentReporter(
    block: Block,
    path: JsonPath,
    proc: ProcedureSignature | undefined,
  ): void {
    if (!proc) {
      this.err(
        "E_ARG_REPORTER_OUTSIDE_PROCEDURE",
        `${block.op} はカスタムブロック定義の本体の中でのみ使えます`,
        path,
      );
      return;
    }
    if (typeof block.VALUE !== "string") return; // field validation already reported
    const index = proc.argNames.indexOf(block.VALUE);
    if (index < 0) {
      this.err("E_UNDEFINED_ARGUMENT", `未定義の引数です: ${block.VALUE}`, [...path, "VALUE"]);
      return;
    }
    const expectsBoolean = proc.argTypes[index] === "b";
    const isBooleanReporter = block.op === "argument_reporter_boolean";
    if (expectsBoolean !== isBooleanReporter) {
      this.err(
        "E_ARGUMENT_TYPE",
        `引数 "${block.VALUE}" には ${expectsBoolean ? "argument_reporter_boolean" : "argument_reporter_string_number"} を使ってください`,
        [...path, "op"],
      );
    }
  }

  private validateInput(
    spec: InputSpec,
    value: unknown,
    path: JsonPath,
    from: TargetScope,
    proc: ProcedureSignature | undefined,
  ): void {
    if (spec.type === "stack") {
      if (!Array.isArray(value)) {
        this.err("E_INPUT_SHAPE", `${spec.name} はブロック配列（スタック）が必要です`, path);
        return;
      }
      for (let i = 0; i < value.length; i++) {
        const item = value[i];
        if (!isBlockValue(item)) {
          this.err("E_INPUT_SHAPE", `${spec.name} の要素はブロックである必要があります`, [...path, i]);
          continue;
        }
        const childShape = this.validateBlock(item, [...path, i], "substack", from, proc);
        if (i < value.length - 1 && childShape === "cap") {
          this.err(
            "E_CAP_NOT_LAST",
            `cap ブロックの後に別のブロックは続けられません: ${item.op}`,
            [...path, i],
          );
        }
      }
      return;
    }

    if (spec.type === "boolean") {
      if (!isBlockValue(value) || this.blockShape(value) !== "boolean") {
        this.err("E_INPUT_SHAPE", `${spec.name} は boolean レポーターが必要です`, path);
        if (isBlockValue(value)) this.validateBlock(value, path, "input", from, proc);
        return;
      }
      this.validateBlock(value, path, "input", from, proc);
      return;
    }

    if (spec.type === "broadcast") {
      if (isBroadcastRef(value)) {
        this.resolveBroadcast(value.broadcast, [...path, "broadcast"]);
        return;
      }
      this.validateReporterValue(value, path, spec, from, proc);
      return;
    }

    if (spec.type === "menu") {
      if (typeof value === "string") {
        this.validateMenuValue(spec.menu, value, path, spec.name, from);
        return;
      }
      if (isBlockValue(value) || isVariableRef(value) || isListRef(value)) {
        this.validateReporterValue(value, path, spec, from, proc);
        return;
      }
      this.err("E_INPUT_SHAPE", `${spec.name} はメニュー値（文字列）またはレポーターが必要です`, path);
      return;
    }

    if (spec.type === "string") {
      // Scratch's text shadow accepts numbers too; the compiler stringifies them.
      if (typeof value === "string" || typeof value === "number") return;
      if (isBlockValue(value) || isVariableRef(value) || isListRef(value)) {
        this.validateReporterValue(value, path, spec, from, proc);
        return;
      }
      this.err("E_INPUT_SHAPE", `${spec.name} は文字列/数値リテラルまたはレポーターが必要です`, path);
      return;
    }

    if (spec.type === "color") {
      if (typeof value === "string") {
        if (!/^#[0-9a-fA-F]{6}$/.test(value)) {
          this.err("E_INPUT_VALUE", `${spec.name} は #rrggbb 形式の色が必要です: ${value}`, path);
        }
        return;
      }
      if (isBlockValue(value) || isVariableRef(value) || isListRef(value)) {
        this.validateReporterValue(value, path, spec, from, proc);
        return;
      }
      this.err("E_INPUT_SHAPE", `${spec.name} は色リテラルまたはレポーターが必要です`, path);
      return;
    }

    // Numeric input types: Scratch numbers are dynamic; any finite JSON number is accepted.
    if (typeof value === "number") {
      return;
    }
    if (isBlockValue(value) || isVariableRef(value) || isListRef(value)) {
      this.validateReporterValue(value, path, spec, from, proc);
      return;
    }
    this.err("E_INPUT_SHAPE", `${spec.name} は数値リテラルまたはレポーターが必要です`, path);
  }

  /** Validate a reporter value used in a non-stack, non-boolean input. */
  private validateReporterValue(
    value: unknown,
    path: JsonPath,
    spec: InputSpec,
    from: TargetScope,
    proc: ProcedureSignature | undefined,
  ): void {
    if (isVariableRef(value)) {
      if (!this.scope.resolveVariable(from, value.var)) {
        this.err("E_UNDEFINED_VARIABLE", `未定義の変数です: ${value.var}`, [...path, "var"]);
      }
      return;
    }
    if (isListRef(value)) {
      if (!this.scope.resolveList(from, value.list)) {
        this.err("E_UNDEFINED_LIST", `未定義のリストです: ${value.list}`, [...path, "list"]);
      }
      return;
    }
    if (isBlockValue(value)) {
      const shape = this.blockShape(value);
      if (shape === "boolean") {
        this.err("E_INPUT_SHAPE", `${spec.name} に boolean レポーターは入れられません`, path);
        this.validateBlock(value, path, "input", from, proc);
        return;
      }
      if (shape === "stack" || shape === "cap" || shape === "hat") {
        this.err("E_INPUT_SHAPE", `${spec.name} には文ブロックを入れられません`, path);
        this.validateBlock(value, path, "input", from, proc);
        return;
      }
      this.validateBlock(value, path, "input", from, proc);
      return;
    }
    this.err("E_INPUT_SHAPE", `${spec.name} に不正な値が入っています`, path);
  }

  private validateField(spec: FieldSpec, value: unknown, path: JsonPath, from: TargetScope): void {
    switch (spec.type) {
      case "variable":
        if (!isVariableRef(value)) {
          this.err("E_FIELD_SHAPE", `${spec.name} は { "var": "名前" } が必要です`, path);
          return;
        }
        if (!this.scope.resolveVariable(from, value.var)) {
          this.err("E_UNDEFINED_VARIABLE", `未定義の変数です: ${value.var}`, [...path, "var"]);
        }
        return;
      case "list":
        if (!isListRef(value)) {
          this.err("E_FIELD_SHAPE", `${spec.name} は { "list": "名前" } が必要です`, path);
          return;
        }
        if (!this.scope.resolveList(from, value.list)) {
          this.err("E_UNDEFINED_LIST", `未定義のリストです: ${value.list}`, [...path, "list"]);
        }
        return;
      case "broadcast":
        if (!isBroadcastRef(value)) {
          this.err("E_FIELD_SHAPE", `${spec.name} は { "broadcast": "名前" } が必要です`, path);
          return;
        }
        this.resolveBroadcast(value.broadcast, [...path, "broadcast"]);
        return;
      case "menu":
        if (typeof value !== "string") {
          this.err("E_FIELD_VALUE", `${spec.name} はメニュー値（文字列）が必要です`, path);
          return;
        }
        this.validateMenuValue(spec.menu, value, path, spec.name, from);
        return;
      case "string":
        if (typeof value !== "string") {
          this.err("E_FIELD_VALUE", `${spec.name} は文字列が必要です`, path);
        }
        return;
      case "number":
        if (typeof value !== "number") {
          this.err("E_FIELD_VALUE", `${spec.name} は数値が必要です`, path);
        }
        return;
    }
  }

  private resolveBroadcast(name: string, path: JsonPath): void {
    if (!this.scope.resolveBroadcast(name)) {
      this.err("E_UNDEFINED_BROADCAST", `未定義のブロードキャストです: ${name}`, path);
    }
  }

  private validateMenuValue(
    menuId: string | undefined,
    value: string,
    path: JsonPath,
    slotName: string,
    from: TargetScope,
  ): void {
    if (!menuId) return;
    const menu = this.catalog.menus.get(menuId);
    if (!menu) return;
    const values = menuValues(menu, this.scope, from);
    const found = menu.caseInsensitive
      ? values.some((v) => v.toLowerCase() === value.toLowerCase())
      : values.includes(value);
    if (!found) {
      this.err(
        "E_MENU_VALUE",
        `${slotName} の値 "${value}" はメニュー "${menuId}" の選択肢にありません`,
        path,
      );
    }
  }
}
