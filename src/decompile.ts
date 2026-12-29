import type { BlockSpec, Catalog, FieldSpec, InputSpec, NumericInputType } from "./catalog/types.ts";
import { parseProcCodeTypes, type ProcedureArgType } from "./procedures.ts";
import type {
  Block,
  CostumeDecl,
  ListDecl,
  Project,
  SoundDecl,
  Sprite,
  Stage,
  Target,
  VariableDecl,
} from "./schema/index.ts";
import { readProjectJson } from "./sb3.ts";

export class DecompileError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "DecompileError";
  }
}

export interface DecompileResult {
  source: Project;
  /** Relative asset path (assets/<md5ext>) -> bytes */
  assets: Map<string, Uint8Array>;
  /** Original project.json object */
  projectJson: Record<string, unknown>;
}

type Raw = Record<string, unknown>;

interface RawBlock {
  opcode: string;
  next?: string | null;
  parent?: string | null;
  inputs?: Record<string, unknown[]>;
  fields?: Record<string, unknown[]>;
  shadow?: boolean;
  topLevel?: boolean;
  x?: number;
  y?: number;
  mutation?: unknown;
  [key: string]: unknown;
}

interface TargetLookup {
  varNames: Map<string, string>;
  listNames: Map<string, string>;
  localVars: Set<string>;
  localLists: Set<string>;
}

interface RawProcedureInfo {
  proccode: string;
  argIds: string[];
  argNames: string[];
  argTypes: ProcedureArgType[];
  warp: boolean;
}

/** Convert an .sb3 archive to canonical sb3json source + extracted assets. */
export function decompileSb3(sb3: Uint8Array, catalog: Catalog): DecompileResult {
  const { project, files } = readProjectJson(sb3);
  return decompileProject(project, files, catalog);
}

export function decompileProject(
  projectRaw: unknown,
  files: Record<string, Uint8Array>,
  catalog: Catalog,
): DecompileResult {
  if (!isRecord(projectRaw)) throw new DecompileError("project.json がオブジェクトではありません");
  const rawProject = projectRaw as Raw;
  if (!Array.isArray(rawProject.targets)) {
    throw new DecompileError("project.json に targets 配列がありません");
  }
  const rawTargets = rawProject.targets as Raw[];
  if (Array.isArray(rawProject.monitors) && rawProject.monitors.length > 0) {
    throw new DecompileError("モニターは v0 未対応です");
  }

  const extensionsRaw = Array.isArray(rawProject.extensions)
    ? (rawProject.extensions as unknown[]).filter((x): x is string => typeof x === "string")
    : [];
  for (const ext of extensionsRaw) {
    if (!catalog.extensions.has(ext)) {
      throw new DecompileError(`未対応の拡張機能です: ${ext}`);
    }
  }
  const extensions = [...new Set(extensionsRaw)].sort();

  // Stage globals
  const stageRaw = rawTargets.find((t) => t.isStage === true);
  const globalVars = new Map<string, string>();
  const globalLists = new Map<string, string>();
  const broadcasts = new Map<string, string>();
  if (stageRaw) {
    collectVariables(stageRaw, globalVars);
    collectLists(stageRaw, globalLists);
    if (isRecord(stageRaw.broadcasts)) {
      for (const [id, name] of Object.entries(stageRaw.broadcasts)) {
        if (typeof name === "string") broadcasts.set(id, name);
      }
    }
  }

  // Order: Stage first, then the rest in original order
  const orderedTargets = [...rawTargets].sort((a, b) => {
    const sa = a.isStage === true ? 0 : 1;
    const sb = b.isStage === true ? 0 : 1;
    return sa - sb;
  });

  const assets = new Map<string, Uint8Array>();
  const decompiledTargets: Target[] = [];
  for (let i = 0; i < orderedTargets.length; i++) {
    decompiledTargets.push(
      decompileTarget(orderedTargets[i]!, i, globalVars, globalLists, broadcasts, files, assets, catalog),
    );
  }

  const source = {
    sb3json: 1,
    ...(extensions.length > 0 ? { extensions } : {}),
    targets: decompiledTargets,
  } as Project;

  return { source, assets, projectJson: rawProject };
}

function decompileTarget(
  rawTarget: Raw,
  rawIndex: number,
  globalVars: Map<string, string>,
  globalLists: Map<string, string>,
  broadcasts: Map<string, string>,
  files: Record<string, Uint8Array>,
  assets: Map<string, Uint8Array>,
  catalog: Catalog,
): Target {
  const isStage = rawTarget.isStage === true;
  const name = typeof rawTarget.name === "string" ? rawTarget.name : isStage ? "Stage" : "";
  if (!name) throw new DecompileError(`ターゲット名がありません (index ${rawIndex})`);
  if (isRecord(rawTarget.comments) && Object.keys(rawTarget.comments).length > 0) {
    throw new DecompileError(`コメントは v0 未対応です（target: ${name}）`);
  }
  if (
    !isStage &&
    isRecord(rawTarget.broadcasts) &&
    Object.keys(rawTarget.broadcasts).length > 0
  ) {
    throw new DecompileError(`スプライトの broadcasts は v0 未対応です（target: ${name}）`);
  }

  const localVars = new Map<string, string>();
  const localLists = new Map<string, string>();
  const variablesRaw = isRecord(rawTarget.variables) ? rawTarget.variables : {};
  const listsRaw = isRecord(rawTarget.lists) ? rawTarget.lists : {};
  const varEntries: VariableDecl[] = [];
  for (const [id, v] of Object.entries(variablesRaw)) {
    if (!Array.isArray(v) || v.length < 2 || typeof v[0] !== "string") {
      throw new DecompileError(`変数エントリが不正です: ${id}`);
    }
    const value = normalizeScalar(v[1]);
    const isCloud = v.length > 2 && v[2] === true;
    if (isCloud) {
      if (!isStage) {
        throw new DecompileError(`スプライトのクラウド変数は未対応です: ${v[0]}`);
      }
      if (typeof value !== "number") {
        throw new DecompileError(`クラウド変数の初期値が数値ではありません: ${v[0]}`);
      }
    }
    localVars.set(id, v[0]);
    varEntries.push(
      isCloud ? { name: v[0], value, cloud: true } : { name: v[0], value },
    );
  }
  const listEntries: ListDecl[] = [];
  for (const [id, l] of Object.entries(listsRaw)) {
    if (!Array.isArray(l) || l.length < 2 || typeof l[0] !== "string" || !Array.isArray(l[1])) {
      throw new DecompileError(`リストエントリが不正です: ${id}`);
    }
    localLists.set(id, l[0]);
    listEntries.push({ name: l[0], value: (l[1] as unknown[]).map(normalizeScalar) });
  }
  if (!isStage) {
    for (const n of localVars.values()) {
      if (globalVars.size > 0 && [...globalVars.values()].includes(n)) {
        throw new DecompileError(`ローカル変数とグローバル変数が同名です（v0未対応）: ${n}`);
      }
    }
    for (const n of localLists.values()) {
      if (globalLists.size > 0 && [...globalLists.values()].includes(n)) {
        throw new DecompileError(`ローカルリストとグローバルリストが同名です（v0未対応）: ${n}`);
      }
    }
  }
  varEntries.sort((a, b) => compareStrings(a.name, b.name));
  listEntries.sort((a, b) => compareStrings(a.name, b.name));

  // Variable resolution lookup includes local + global maps, with local preferred by id.
  const varLookup: TargetLookup = {
    varNames: new Map([...globalVars, ...localVars]),
    listNames: new Map([...globalLists, ...localLists]),
    localVars: new Set(localVars.keys()),
    localLists: new Set(localLists.keys()),
  };

  const costumes: CostumeDecl[] = [];
  const rawCostumes = Array.isArray(rawTarget.costumes) ? (rawTarget.costumes as Raw[]) : [];
  for (const c of rawCostumes) {
    const nameC = typeof c.name === "string" ? c.name : "";
    if (!nameC) throw new DecompileError("コスチューム名がありません");
    const md5ext = assetFileName(c);
    const decl: CostumeDecl = { name: nameC, file: `assets/${md5ext}` };
    if (typeof c.rotationCenterX === "number" && c.rotationCenterX !== 0) {
      decl.rotationCenterX = c.rotationCenterX;
    }
    if (typeof c.rotationCenterY === "number" && c.rotationCenterY !== 0) {
      decl.rotationCenterY = c.rotationCenterY;
    }
    if (typeof c.bitmapResolution === "number" && c.bitmapResolution !== 1) {
      decl.bitmapResolution = c.bitmapResolution;
    }
    collectAsset(md5ext, files, assets, `コスチューム ${nameC}`);
    costumes.push(decl);
  }

  const sounds: SoundDecl[] = [];
  const rawSounds = Array.isArray(rawTarget.sounds) ? (rawTarget.sounds as Raw[]) : [];
  for (const s of rawSounds) {
    const nameS = typeof s.name === "string" ? s.name : "";
    if (!nameS) throw new DecompileError("音名がありません");
    const md5ext = assetFileName(s);
    const decl: SoundDecl = { name: nameS, file: `assets/${md5ext}` };
    if (typeof s.rate === "number") decl.rate = s.rate;
    if (typeof s.sampleCount === "number") decl.sampleCount = s.sampleCount;
    collectAsset(md5ext, files, assets, `音 ${nameS}`);
    sounds.push(decl);
  }

  const blocksObj = isRecord(rawTarget.blocks) ? rawTarget.blocks : {};
  const ctx = new DecompileContext(
    blocksObj,
    catalog,
    varLookup,
    broadcasts,
  );
  const scripts = ctx.decodeTopLevelBlocks();

  const shared: Record<string, unknown> = {
    isStage,
    name,
  };
  if (varEntries.length > 0) shared.variables = varEntries;
  if (listEntries.length > 0) shared.lists = listEntries;
  if (isStage) {
    const broadcastNames = [...new Set([...broadcasts.values()].sort(compareStrings))];
    if (broadcastNames.length > 0) shared.broadcasts = broadcastNames;
  }
  shared.costumes = costumes;
  if (sounds.length > 0) shared.sounds = sounds;
  if (scripts.length > 0) shared.blocks = scripts;

  const currentCostume = typeof rawTarget.currentCostume === "number" ? rawTarget.currentCostume : 0;
  if (currentCostume !== 0) shared.currentCostume = currentCostume;
  const volume = typeof rawTarget.volume === "number" ? rawTarget.volume : 100;
  if (volume !== 100) shared.volume = volume;
  const layerOrder = typeof rawTarget.layerOrder === "number" ? rawTarget.layerOrder : undefined;
  const defaultLayerOrder = isStage ? 0 : rawIndex;
  if (layerOrder !== undefined && layerOrder !== defaultLayerOrder) {
    shared.layerOrder = layerOrder;
  }

  if (isStage) {
    const stage: Record<string, unknown> = {
      ...shared,
      tempo: typeof rawTarget.tempo === "number" && rawTarget.tempo !== 60 ? rawTarget.tempo : undefined,
      videoTransparency:
        typeof rawTarget.videoTransparency === "number" && rawTarget.videoTransparency !== 50
          ? rawTarget.videoTransparency
          : undefined,
      videoState:
        typeof rawTarget.videoState === "string" && rawTarget.videoState !== "on"
          ? rawTarget.videoState
          : undefined,
      textToSpeechLanguage:
        typeof rawTarget.textToSpeechLanguage === "string"
          ? rawTarget.textToSpeechLanguage
          : undefined,
    };
    // Reorder keys into canonical order.
    const out: Record<string, unknown> = {
      isStage: true,
      name: "Stage",
      ...(stage.variables ? { variables: stage.variables } : {}),
      ...(stage.lists ? { lists: stage.lists } : {}),
      ...(stage.broadcasts ? { broadcasts: stage.broadcasts } : {}),
      costumes: stage.costumes,
      ...(stage.sounds ? { sounds: stage.sounds } : {}),
      ...(stage.blocks ? { blocks: stage.blocks } : {}),
      ...(stage.currentCostume !== undefined ? { currentCostume: stage.currentCostume } : {}),
      ...(stage.volume !== undefined ? { volume: stage.volume } : {}),
      ...(stage.layerOrder !== undefined ? { layerOrder: stage.layerOrder } : {}),
      ...(stage.tempo !== undefined ? { tempo: stage.tempo } : {}),
      ...(stage.videoTransparency !== undefined ? { videoTransparency: stage.videoTransparency } : {}),
      ...(stage.videoState !== undefined ? { videoState: stage.videoState } : {}),
      ...(stage.textToSpeechLanguage !== undefined
        ? { textToSpeechLanguage: stage.textToSpeechLanguage }
        : {}),
    };
    return out as Stage;
  }

  const x = typeof rawTarget.x === "number" && rawTarget.x !== 0 ? rawTarget.x : undefined;
  const y = typeof rawTarget.y === "number" && rawTarget.y !== 0 ? rawTarget.y : undefined;
  const size = typeof rawTarget.size === "number" && rawTarget.size !== 100 ? rawTarget.size : undefined;
  const direction =
    typeof rawTarget.direction === "number" && rawTarget.direction !== 90 ? rawTarget.direction : undefined;
  const draggable = typeof rawTarget.draggable === "boolean" && rawTarget.draggable ? true : undefined;
  const visible = typeof rawTarget.visible === "boolean" && !rawTarget.visible ? false : undefined;
  const rotationStyle =
    typeof rawTarget.rotationStyle === "string" && rawTarget.rotationStyle !== "all around"
      ? rawTarget.rotationStyle
      : undefined;

  const out: Record<string, unknown> = {
    isStage: false,
    name,
    ...(shared.variables ? { variables: shared.variables } : {}),
    ...(shared.lists ? { lists: shared.lists } : {}),
    costumes: shared.costumes,
    ...(shared.sounds ? { sounds: shared.sounds } : {}),
    ...(shared.blocks ? { blocks: shared.blocks } : {}),
    ...(shared.currentCostume !== undefined ? { currentCostume: shared.currentCostume } : {}),
    ...(shared.volume !== undefined ? { volume: shared.volume } : {}),
    ...(shared.layerOrder !== undefined ? { layerOrder: shared.layerOrder } : {}),
    ...(x !== undefined ? { x } : {}),
    ...(y !== undefined ? { y } : {}),
    ...(size !== undefined ? { size } : {}),
    ...(direction !== undefined ? { direction } : {}),
    ...(draggable !== undefined ? { draggable } : {}),
    ...(visible !== undefined ? { visible } : {}),
    ...(rotationStyle !== undefined ? { rotationStyle } : {}),
  };
  return out as unknown as Sprite;
}

function normalizeScalar(value: unknown): string | number | boolean {
  if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
    return value;
  }
  if (value === null || value === undefined) return "";
  return String(value);
}

function compareStrings(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

function collectVariables(rawTarget: Raw, out: Map<string, string>): void {
  if (!isRecord(rawTarget.variables)) return;
  for (const [id, v] of Object.entries(rawTarget.variables)) {
    if (Array.isArray(v) && typeof v[0] === "string") out.set(id, v[0]);
  }
}

function collectLists(rawTarget: Raw, out: Map<string, string>): void {
  if (!isRecord(rawTarget.lists)) return;
  for (const [id, l] of Object.entries(rawTarget.lists)) {
    if (Array.isArray(l) && typeof l[0] === "string") out.set(id, l[0]);
  }
}

function isValidAssetFileName(name: string): boolean {
  return (
    name.length > 0 &&
    name !== "." &&
    name !== ".." &&
    !name.includes("/") &&
    !name.includes("\\") &&
    !name.includes("\0")
  );
}

function assetFileName(entry: Raw): string {
  if (typeof entry.md5ext === "string" && entry.md5ext.length > 0) {
    if (!isValidAssetFileName(entry.md5ext)) {
      throw new DecompileError(`不正なアセットファイル名です: ${entry.md5ext}`);
    }
    return entry.md5ext;
  }
  if (typeof entry.assetId === "string" && typeof entry.dataFormat === "string") {
    const name = `${entry.assetId}.${entry.dataFormat}`;
    if (!isValidAssetFileName(name)) {
      throw new DecompileError(`不正なアセットファイル名です: ${name}`);
    }
    return name;
  }
  throw new DecompileError("アセットの md5ext / assetId / dataFormat が不足しています");
}

function collectAsset(
  md5ext: string,
  files: Record<string, Uint8Array>,
  assets: Map<string, Uint8Array>,
  label: string,
): void {
  const key = `assets/${md5ext}`;
  if (assets.has(key)) return;
  let bytes = files[md5ext];
  if (!bytes) {
    const found = Object.keys(files).find((name) => name.endsWith(`/${md5ext}`));
    if (found) bytes = files[found];
  }
  if (!bytes) {
    throw new DecompileError(`アセットが見つかりません: ${md5ext}（${label}）`);
  }
  assets.set(key, bytes);
}

function isRecord(value: unknown): value is Raw {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseMutationStringArray(value: unknown, label: string): string[] {
  if (value === undefined || value === null) return [];
  let parsed: unknown = value;
  if (typeof value === "string") {
    try {
      parsed = JSON.parse(value);
    } catch {
      throw new DecompileError(`mutation.${label} の JSON パースに失敗しました`);
    }
  }
  if (!Array.isArray(parsed) || !parsed.every((v): v is string => typeof v === "string")) {
    throw new DecompileError(`mutation.${label} が文字列配列ではありません`);
  }
  return parsed;
}

// ---------------------------------------------------------------------------
// Block decoding
// ---------------------------------------------------------------------------

class DecompileContext {
  private readonly blocks: Record<string, unknown>;
  private readonly catalog: Catalog;
  private readonly vars: TargetLookup;
  private readonly broadcasts: Map<string, string>;
  private readonly visited = new Set<string>();
  private readonly procedures: Map<string, RawProcedureInfo>;

  constructor(
    blocks: Record<string, unknown>,
    catalog: Catalog,
    vars: TargetLookup,
    broadcasts: Map<string, string>,
  ) {
    this.blocks = blocks;
    this.catalog = catalog;
    this.vars = vars;
    this.broadcasts = broadcasts;
    this.procedures = this.buildProcedureTable();
  }

  private buildProcedureTable(): Map<string, RawProcedureInfo> {
    const table = new Map<string, RawProcedureInfo>();
    for (const raw of Object.values(this.blocks)) {
      if (Array.isArray(raw) || !isRecord(raw)) continue;
      if (raw.opcode !== "procedures_definition") continue;
      const info = this.readRawProcedure(raw as RawBlock);
      if (!table.has(info.proccode)) table.set(info.proccode, info);
    }
    return table;
  }

  private readRawProcedure(definition: RawBlock): RawProcedureInfo {
    const rawInputs = isRecord(definition.inputs) ? definition.inputs : {};
    const protoInput = rawInputs.custom_block;
    if (!Array.isArray(protoInput) || typeof protoInput[1] !== "string") {
      throw new DecompileError("procedures_definition の custom_block が不正です");
    }
    const protoId = protoInput[1];
    this.visited.add(protoId);
    const proto = this.getBlockObject(protoId);
    if (!proto || proto.opcode !== "procedures_prototype") {
      throw new DecompileError("procedures_definition の custom_block が procedures_prototype ではありません");
    }
    // Prototype argument shadows are generated from the prototype mutation;
    // mark them visited so the orphan-block check never reports them.
    const protoInputs = isRecord(proto.inputs) ? proto.inputs : {};
    for (const input of Object.values(protoInputs)) {
      if (!Array.isArray(input)) continue;
      for (const ref of input.slice(1)) {
        if (typeof ref === "string") this.visited.add(ref);
      }
    }
    const mutation = isRecord(proto.mutation) ? proto.mutation : undefined;
    if (!mutation) throw new DecompileError("procedures_prototype に mutation がありません");
    const proccode = mutation.proccode;
    if (typeof proccode !== "string" || proccode.length === 0) {
      throw new DecompileError("procedures_prototype の proccode が不正です");
    }
    const argIds = parseMutationStringArray(mutation.argumentids, "argumentids");
    const argNames = parseMutationStringArray(mutation.argumentnames, "argumentnames");
    if (argIds.length !== argNames.length) {
      throw new DecompileError("procedures_prototype の argumentids と argumentnames の数が一致しません");
    }
    const argTypes = parseProcCodeTypes(proccode);
    if (argTypes.length !== argIds.length) {
      throw new DecompileError(`proccode のプレースホルダー数と引数定義が一致しません: ${proccode}`);
    }
    const warp = mutation.warp === true || mutation.warp === "true";
    return { proccode, argIds, argNames, argTypes, warp };
  }

  private decodeProcedureDefinition(raw: RawBlock): Block {
    const info = this.readRawProcedure(raw);
    const rawInputs = isRecord(raw.inputs) ? raw.inputs : {};
    for (const key of Object.keys(rawInputs)) {
      if (key !== "custom_block") {
        throw new DecompileError(`procedures_definition に未対応の入力があります: ${key}`);
      }
    }
    const rawFields = isRecord(raw.fields) ? raw.fields : {};
    if (Object.keys(rawFields).length > 0) {
      throw new DecompileError("procedures_definition に未対応のフィールドがあります");
    }
    const out: Record<string, unknown> = {
      op: "procedures_definition",
      PROCCODE: info.proccode,
    };
    if (info.argNames.length > 0) out.ARG_NAMES = info.argNames;
    if (info.warp) out.WARP = true;
    return out as Block;
  }

  private decodeProcedureCall(raw: RawBlock): Block {
    const mutation = isRecord(raw.mutation) ? raw.mutation : undefined;
    if (!mutation || typeof mutation.proccode !== "string") {
      throw new DecompileError("procedures_call に mutation.proccode がありません");
    }
    const info = this.procedures.get(mutation.proccode);
    if (!info) {
      throw new DecompileError(`カスタムブロック定義が見つかりません: ${mutation.proccode}`);
    }
    const rawInputs = isRecord(raw.inputs) ? raw.inputs : {};
    const rawFields = isRecord(raw.fields) ? raw.fields : {};
    if (Object.keys(rawFields).length > 0) {
      throw new DecompileError("procedures_call に未対応のフィールドがあります");
    }
    const known = new Set(info.argIds);
    for (const key of Object.keys(rawInputs)) {
      if (!known.has(key)) {
        throw new DecompileError(`procedures_call に未対応の入力があります: ${key}`);
      }
    }
    const args: unknown[] = [];
    for (let i = 0; i < info.argIds.length; i++) {
      const argId = info.argIds[i]!;
      const rawInput = rawInputs[argId];
      if (rawInput === undefined) {
        throw new DecompileError(`procedures_call の引数が不足しています: ${info.proccode} [${i}]`);
      }
      args.push(this.decodeProcedureArg(rawInput, info.argTypes[i]!, info.proccode));
    }
    const out: Record<string, unknown> = {
      op: "procedures_call",
      PROCCODE: info.proccode,
    };
    if (args.length > 0) out.ARGS = args;
    return out as Block;
  }

  private decodeProcedureArg(rawInput: unknown, type: ProcedureArgType, proccode: string): unknown {
    if (!Array.isArray(rawInput)) {
      throw new DecompileError(`procedures_call の引数入力が配列ではありません: ${proccode}`);
    }
    const kind = rawInput[0];
    const primary = rawInput[1];
    if (kind === 1) {
      return this.decodeLiteralOrPrimitive(primary);
    }
    if (kind === 2 || kind === 3) {
      if (primary === null || primary === undefined) {
        throw new DecompileError(`procedures_call の引数レポーターがありません: ${proccode}`);
      }
      return this.decodeReporterRef(primary);
    }
    throw new DecompileError(`procedures_call の引数入力種別が不明です: ${String(kind)}`);
  }

  decodeTopLevelBlocks(): Block[] {
    const top: Array<{ id: string; block: RawBlock; y: number; x: number }> = [];
    for (const [id, raw] of Object.entries(this.blocks)) {
      if (Array.isArray(raw)) {
        const code = raw[0];
        if ((code === 12 || code === 13) && raw.length >= 5) {
          throw new DecompileError("トップレベルの変数/リストレポーターは v0 未対応です");
        }
        continue; // inline primitive
      }
      if (!isRecord(raw)) throw new DecompileError(`ブロック ${id} がオブジェクトではありません`);
      const block = raw as RawBlock;
      if (block.topLevel === true && block.shadow !== true) {
        top.push({
          id,
          block,
          y: typeof block.y === "number" ? block.y : 0,
          x: typeof block.x === "number" ? block.x : 0,
        });
      }
    }
    top.sort((a, b) => a.y - b.y || a.x - b.x || compareStrings(a.id, b.id));
    const scripts = top.map(({ id, block }) => {
      const spec = this.catalog.blocks.get(block.opcode);
      if (spec && (spec.shape === "reporter" || spec.shape === "boolean")) {
        throw new DecompileError(`トップレベルのレポーターは v0 未対応です: ${block.opcode}`);
      }
      const chain = this.decodeChain(id, new Set());
      const root = chain[0]!;
      if (chain.length > 1) {
        root.next = chain.slice(1);
      }
      return root;
    });
    // Any non-shadow block that was not reached from a top-level script would
    // be silently dropped; report it instead.
    for (const [id, raw] of Object.entries(this.blocks)) {
      if (Array.isArray(raw) || !isRecord(raw) || raw.shadow === true) continue;
      if (!this.visited.has(id)) {
        const opcode = typeof raw.opcode === "string" ? raw.opcode : "?";
        throw new DecompileError(`未接続のブロックがあります（v0未対応）: ${id} (${opcode})`);
      }
    }
    return scripts;
  }

  private decodeChain(firstId: string, seen: Set<string>): Block[] {
    const result: Block[] = [];
    let currentId: string | null | undefined = firstId;
    while (currentId) {
      const raw = this.getBlockObject(currentId);
      if (!raw) throw new DecompileError(`参照されているブロックが見つかりません: ${currentId}`);
      if (raw.shadow === true) {
        throw new DecompileError(`スタックに shadow ブロックがあります: ${currentId}`);
      }
      if (seen.has(currentId)) throw new DecompileError(`ブロックの next が循環しています: ${currentId}`);
      seen.add(currentId);
      this.visited.add(currentId);
      result.push(this.decodeNode(raw));
      currentId = typeof raw.next === "string" ? raw.next : null;
    }
    return result;
  }

  private getBlockObject(id: string): RawBlock | undefined {
    const raw = this.blocks[id];
    if (!isRecord(raw)) return undefined;
    return raw as RawBlock;
  }

  private decodeNode(raw: RawBlock): Block {
    const opcode = raw.opcode;
    if (typeof opcode !== "string") throw new DecompileError("opcode がないブロックがあります");
    const spec = this.catalog.blocks.get(opcode);
    if (!spec) throw new DecompileError(`未対応の opcode です: ${opcode}`);
    if (opcode === "procedures_definition") return this.decodeProcedureDefinition(raw);
    if (opcode === "procedures_call") return this.decodeProcedureCall(raw);

    if (raw.mutation !== undefined && spec.mutationRule !== "control_stop") {
      throw new DecompileError(`mutation 付きブロックは v0 未対応です: ${opcode}`);
    }

    const out: Record<string, unknown> = { op: opcode };
    const rawInputs = isRecord(raw.inputs) ? raw.inputs : {};
    const rawFields = isRecord(raw.fields) ? raw.fields : {};

    const knownInputs = new Set<string>();
    for (const input of spec.inputs ?? []) {
      knownInputs.add(input.name);
      if (input.type === "stack") {
        const rawInput = rawInputs[input.name];
        if (rawInput === undefined) continue;
        const firstId = this.stackInputFirstBlock(rawInput, input.name);
        if (firstId) {
          out[input.name] = this.decodeChain(firstId, new Set());
        }
        continue;
      }
      const rawInput = rawInputs[input.name];
      if (rawInput === undefined) continue;
      out[input.name] = this.decodeInput(rawInput, input);
    }
    for (const key of Object.keys(rawInputs)) {
      if (!knownInputs.has(key)) {
        throw new DecompileError(`${opcode} に未対応の入力があります: ${key}`);
      }
    }

    const knownFields = new Set<string>();
    for (const field of spec.fields ?? []) {
      knownFields.add(field.name);
      const rawField = rawFields[field.name];
      if (rawField === undefined) continue;
      out[field.name] = this.decodeField(rawField, field, opcode);
    }
    for (const key of Object.keys(rawFields)) {
      if (!knownFields.has(key)) {
        throw new DecompileError(`${opcode} に未対応のフィールドがあります: ${key}`);
      }
    }

    return out as Block;
  }

  private stackInputFirstBlock(rawInput: unknown, name: string): string | null {
    if (!Array.isArray(rawInput)) {
      throw new DecompileError(`スタック入力 ${name} が配列ではありません`);
    }
    if (rawInput.length < 2) return null;
    const first = rawInput[1];
    if (first === null || first === undefined) return null;
    if (typeof first !== "string") {
      throw new DecompileError(`スタック入力 ${name} の参照が不正です`);
    }
    return first;
  }

  private decodeInput(rawInput: unknown, input: InputSpec): unknown {
    if (!Array.isArray(rawInput)) {
      throw new DecompileError(`入力 ${input.name} が配列ではありません`);
    }
    const kind = rawInput[0];
    const primary = rawInput[1];
    if (kind === 1) {
      // Unobscured shadow
      if (input.type === "menu") {
        return this.decodeMenuShadow(primary, input);
      }
      return this.decodeLiteralOrPrimitive(primary);
    }
    if (kind === 2) {
      // Block without shadow
      if (primary === null || primary === undefined) {
        throw new DecompileError(`入力 ${input.name} のブロック参照がありません`);
      }
      return this.decodeReporterRef(primary);
    }
    if (kind === 3) {
      // Obscured shadow: decode the reporter, ignore shadow
      if (primary === null || primary === undefined) {
        throw new DecompileError(`入力 ${input.name} のレポーター参照がありません`);
      }
      return this.decodeReporterRef(primary);
    }
    throw new DecompileError(`入力 ${input.name} の入力種別が不明です: ${String(kind)}`);
  }

  private decodeLiteralOrPrimitive(value: unknown): unknown {
    if (typeof value === "string") {
      this.visited.add(value);
      const entry = this.blocks[value];
      if (Array.isArray(entry)) return this.decodePrimitive(entry);
      const block = this.getBlockObject(value);
      if (!block) throw new DecompileError(`shadow ブロックが見つかりません: ${value}`);
      const primitive = this.primitiveFromBlock(block);
      if (primitive) return this.decodePrimitive(primitive);
      throw new DecompileError(`文字列の shadow 値は未対応です: ${value}`);
    }
    if (Array.isArray(value)) return this.decodePrimitive(value);
    throw new DecompileError(`不正な shadow 値です: ${JSON.stringify(value)}`);
  }

  /** Convert an uncompressed primitive-shaped shadow block into a primitive array. */
  private primitiveFromBlock(block: RawBlock): unknown[] | undefined {
    const field = (name: string, index = 0): unknown => {
      const fields = isRecord(block.fields) ? block.fields : {};
      const raw = fields[name];
      return Array.isArray(raw) ? raw[index] : undefined;
    };
    switch (block.opcode) {
      case "math_number":
        return [4, field("NUM")];
      case "math_positive_number":
        return [5, field("NUM")];
      case "math_whole_number":
        return [6, field("NUM")];
      case "math_integer":
        return [7, field("NUM")];
      case "math_angle":
        return [8, field("NUM")];
      case "colour_picker":
        return [9, field("COLOUR")];
      case "text":
        return [10, field("TEXT")];
      case "event_broadcast_menu":
        return [11, field("BROADCAST_OPTION", 0), field("BROADCAST_OPTION", 1)];
      case "data_variable":
        return [12, field("VARIABLE", 0), field("VARIABLE", 1)];
      case "data_listcontents":
        return [13, field("LIST", 0), field("LIST", 1)];
      default:
        return undefined;
    }
  }

  private decodeMenuShadow(value: unknown, input: InputSpec): string {
    if (typeof value !== "string") {
      throw new DecompileError(`メニュー入力 ${input.name} の shadow がブロック参照ではありません`);
    }
    this.visited.add(value);
    const raw = this.getBlockObject(value);
    if (!raw) throw new DecompileError(`メニュー shadow ブロックが見つかりません: ${value}`);
    if (!input.shadow) {
      throw new DecompileError(`メニュー入力 ${input.name} に shadow 定義がありません`);
    }
    if (raw.opcode !== input.shadow.opcode) {
      throw new DecompileError(
        `メニュー shadow の opcode が一致しません: 期待 ${input.shadow.opcode}, 実際 ${raw.opcode}`,
      );
    }
    const fields = isRecord(raw.fields) ? raw.fields : {};
    const field = fields[input.shadow.field];
    if (!Array.isArray(field)) {
      throw new DecompileError(`メニュー shadow のフィールドがありません: ${input.shadow.field}`);
    }
    const v = field[0];
    if (typeof v !== "string") {
      throw new DecompileError(`メニュー shadow の値が文字列ではありません: ${String(v)}`);
    }
    return v;
  }

  private decodeReporterRef(value: unknown): unknown {
    if (typeof value === "string") {
      this.visited.add(value);
      const raw = this.blocks[value];
      if (Array.isArray(raw)) return this.decodePrimitive(raw);
      const block = this.getBlockObject(value);
      if (!block) throw new DecompileError(`レポーターブロックが見つかりません: ${value}`);
      if (block.opcode === "data_variable") {
        return this.variableRefFromField(block.fields?.VARIABLE);
      }
      if (block.opcode === "data_listcontents") {
        return this.listRefFromField(block.fields?.LIST);
      }
      if (block.opcode === "event_broadcast_menu") {
        return this.broadcastRefFromField(block.fields?.BROADCAST_OPTION);
      }
      return this.decodeNode(block);
    }
    if (Array.isArray(value)) return this.decodePrimitive(value);
    throw new DecompileError(`不正なレポーター参照です: ${JSON.stringify(value)}`);
  }

  private decodePrimitive(primitive: unknown[]): unknown {
    const code = primitive[0];
    if (typeof code !== "number") throw new DecompileError("primitive コードが数値ではありません");
    if (code >= 4 && code <= 8) {
      const rawValue = primitive[1];
      const n = typeof rawValue === "number" ? rawValue : Number(rawValue);
      if (!Number.isFinite(n)) throw new DecompileError(`数値 primitive が不正です: ${String(rawValue)}`);
      return n;
    }
    if (code === 9) {
      if (typeof primitive[1] !== "string") throw new DecompileError("色 primitive が不正です");
      return primitive[1].toLowerCase();
    }
    if (code === 10) {
      const v = primitive[1];
      if (typeof v === "string") return v;
      if (typeof v === "number") return String(v);
      throw new DecompileError("テキスト primitive が不正です");
    }
    if (code === 11) {
      return this.broadcastRefFromPrimitive(primitive);
    }
    if (code === 12) {
      const name = this.resolveName(primitive, this.vars.varNames, "変数");
      return { var: name };
    }
    if (code === 13) {
      const name = this.resolveName(primitive, this.vars.listNames, "リスト");
      return { list: name };
    }
    throw new DecompileError(`未対応の primitive コードです: ${code}`);
  }

  private resolveName(primitive: unknown[], table: Map<string, string>, kind: string): string {
    const id = primitive[2];
    if (typeof id === "string" && table.has(id)) return table.get(id)!;
    const name = primitive[1];
    if (typeof name === "string") {
      // Fall back to name if an ID lookup failed.
      for (const n of table.values()) {
        if (n === name) return n;
      }
      throw new DecompileError(`未定義の${kind}参照です: ${name}`);
    }
    throw new DecompileError(`${kind} primitive が不正です`);
  }

  private broadcastRefFromPrimitive(primitive: unknown[]): { broadcast: string } {
    const id = primitive[2];
    if (typeof id === "string" && this.broadcasts.has(id)) {
      return { broadcast: this.broadcasts.get(id)! };
    }
    const name = primitive[1];
    if (typeof name === "string") {
      for (const n of this.broadcasts.values()) {
        if (n === name) return { broadcast: n };
      }
      throw new DecompileError(`未定義のブロードキャスト参照です: ${name}`);
    }
    throw new DecompileError("ブロードキャスト primitive が不正です");
  }

  private variableRefFromField(rawField: unknown): unknown {
    if (!Array.isArray(rawField)) throw new DecompileError("VARIABLE フィールドが不正です");
    return this.variableRefFromPair(rawField);
  }

  private variableRefFromPair(pair: unknown[]): { var: string } {
    const id = pair[1];
    if (typeof id === "string" && this.vars.varNames.has(id)) {
      return { var: this.vars.varNames.get(id)! };
    }
    const name = pair[0];
    if (typeof name === "string") {
      for (const n of this.vars.varNames.values()) {
        if (n === name) return { var: n };
      }
      throw new DecompileError(`未定義の変数参照です: ${name}`);
    }
    throw new DecompileError("変数フィールドが不正です");
  }

  private listRefFromField(rawField: unknown): unknown {
    if (!Array.isArray(rawField)) throw new DecompileError("LIST フィールドが不正です");
    const id = rawField[1];
    if (typeof id === "string" && this.vars.listNames.has(id)) {
      return { list: this.vars.listNames.get(id)! };
    }
    const name = rawField[0];
    if (typeof name === "string") {
      for (const n of this.vars.listNames.values()) {
        if (n === name) return { list: n };
      }
      throw new DecompileError(`未定義のリスト参照です: ${name}`);
    }
    throw new DecompileError("リストフィールドが不正です");
  }

  private broadcastRefFromField(rawField: unknown): unknown {
    if (!Array.isArray(rawField)) throw new DecompileError("BROADCAST_OPTION フィールドが不正です");
    const id = rawField[1];
    if (typeof id === "string" && this.broadcasts.has(id)) {
      return { broadcast: this.broadcasts.get(id)! };
    }
    const name = rawField[0];
    if (typeof name === "string") {
      for (const n of this.broadcasts.values()) {
        if (n === name) return { broadcast: n };
      }
      throw new DecompileError(`未定義のブロードキャスト参照です: ${name}`);
    }
    throw new DecompileError("ブロードキャストフィールドが不正です");
  }

  private decodeField(rawField: unknown, field: FieldSpec, opcode: string): unknown {
    const pair = Array.isArray(rawField) ? rawField : [rawField];
    switch (field.type) {
      case "variable":
        return this.variableRefFromPair(pair);
      case "list":
        return this.listRefFromField(pair);
      case "broadcast":
        return this.broadcastRefFromField(pair);
      case "menu":
      case "string": {
        const v = pair[0];
        if (typeof v === "string") return v;
        if (typeof v === "number") return String(v);
        throw new DecompileError(`${opcode}.${field.name} のフィールド値が文字列ではありません`);
      }
      case "number": {
        const v = pair[0];
        const n = typeof v === "number" ? v : Number(v);
        if (!Number.isFinite(n)) throw new DecompileError(`${opcode}.${field.name} のフィールド値が数値ではありません`);
        return n;
      }
    }
  }
}
