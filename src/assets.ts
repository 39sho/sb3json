import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { isAbsolute, relative, resolve } from "node:path";
import { error, type Diagnostic, type JsonPath } from "./errors.ts";
import type { CostumeDecl, Project, SoundDecl } from "./schema/index.ts";

export const COSTUME_FORMATS = ["svg", "png", "jpg", "jpeg", "bmp", "gif"] as const;
export const SOUND_FORMATS = ["wav", "mp3"] as const;

export type CostumeFormat = (typeof COSTUME_FORMATS)[number];
export type SoundFormat = (typeof SOUND_FORMATS)[number];

export interface CostumeJson {
  name: string;
  bitmapResolution: number;
  dataFormat: CostumeFormat;
  assetId: string;
  md5ext: string;
  rotationCenterX: number;
  rotationCenterY: number;
}

export interface SoundJson {
  name: string;
  assetId: string;
  dataFormat: SoundFormat;
  format: string;
  rate: number;
  sampleCount: number;
  md5ext: string;
}

export interface AssetLoadResult {
  costumes: CostumeJson[][];
  sounds: SoundJson[][];
  assets: Map<string, Uint8Array>;
  diagnostics: Diagnostic[];
}

export function md5Hex(bytes: Uint8Array): string {
  return createHash("md5").update(bytes).digest("hex");
}

function formatOf(file: string): string {
  const clean = file.split(/[?#]/, 1)[0] ?? file;
  const dot = clean.lastIndexOf(".");
  return dot >= 0 ? clean.slice(dot + 1).toLowerCase() : "";
}

function resolveAssetPath(baseDir: string, file: string): { path?: string; error?: string } {
  if (isAbsolute(file)) {
    return { error: `アセットパスは相対パスである必要があります: ${file}` };
  }
  const base = resolve(baseDir);
  const full = resolve(base, file);
  const rel = relative(base, full);
  if (rel.startsWith("..") || isAbsolute(rel)) {
    return { error: `アセットパスがベースディレクトリの外を指しています: ${file}` };
  }
  return { path: full };
}

/** Minimal WAV header probe for rate/sampleCount. */
export function probeWav(bytes: Uint8Array): { rate: number; sampleCount: number } | undefined {
  if (bytes.length < 12) return undefined;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const tag = (offset: number) =>
    String.fromCharCode(
      bytes[offset] ?? 0,
      bytes[offset + 1] ?? 0,
      bytes[offset + 2] ?? 0,
      bytes[offset + 3] ?? 0,
    );
  if (tag(0) !== "RIFF" || tag(8) !== "WAVE") return undefined;
  let offset = 12;
  let channels = 0;
  let sampleRate = 0;
  let bitsPerSample = 0;
  let sampleCount = 0;
  while (offset + 8 <= bytes.length) {
    const id = tag(offset);
    const size = view.getUint32(offset + 4, true);
    const body = offset + 8;
    if (id === "fmt " && body + 16 <= bytes.length) {
      channels = view.getUint16(body + 2, true);
      sampleRate = view.getUint32(body + 4, true);
      bitsPerSample = view.getUint16(body + 14, true);
    } else if (id === "data") {
      const frameBytes = channels > 0 && bitsPerSample > 0 ? channels * (bitsPerSample / 8) : 0;
      sampleCount = frameBytes > 0 ? Math.floor(size / frameBytes) : 0;
      break;
    }
    offset = body + size + (size % 2);
  }
  if (!sampleRate) return undefined;
  return { rate: sampleRate, sampleCount };
}

/**
 * Load all costume/sound files referenced by the project and build the
 * project.json costume/sound entries plus the asset map for zip entries.
 */
export function loadProjectAssets(project: Project, baseDir: string): AssetLoadResult {
  const costumes: CostumeJson[][] = [];
  const sounds: SoundJson[][] = [];
  const assets = new Map<string, Uint8Array>();
  const diagnostics: Diagnostic[] = [];
  const cache = new Map<string, { bytes?: Uint8Array; readError?: string }>();

  const read = (file: string): { bytes?: Uint8Array; readError?: string } => {
    const cached = cache.get(file);
    if (cached) return cached;
    const resolved = resolveAssetPath(baseDir, file);
    if (resolved.error || !resolved.path) {
      const result = { readError: resolved.error ?? "invalid path" };
      cache.set(file, result);
      return result;
    }
    try {
      const bytes = new Uint8Array(readFileSync(resolved.path));
      const result = { bytes };
      cache.set(file, result);
      return result;
    } catch (e) {
      const code = (e as NodeJS.ErrnoException).code;
      const result = {
        readError:
          code === "ENOENT"
            ? `アセットファイルが見つかりません: ${file}`
            : `アセットファイルを読み込めません: ${file} (${(e as Error).message})`,
      };
      cache.set(file, result);
      return result;
    }
  };

  for (let ti = 0; ti < project.targets.length; ti++) {
    const target = project.targets[ti]!;
    const targetPath: JsonPath = ["targets", ti];
    const costumeEntries: CostumeJson[] = [];
    const soundEntries: SoundJson[] = [];

    for (let ci = 0; ci < target.costumes.length; ci++) {
      const decl: CostumeDecl = target.costumes[ci]!;
      const declPath: JsonPath = [...targetPath, "costumes", ci];
      const format = formatOf(decl.file);
      if (!isCostumeFormat(format)) {
        diagnostics.push(
          error(
            "E_ASSET_FORMAT",
            `未対応のコスチューム形式です: ${format || "(拡張子なし)"}（対応: ${COSTUME_FORMATS.join(", ")}）`,
            [...declPath, "file"],
          ),
        );
        continue;
      }
      const loaded = read(decl.file);
      if (!loaded.bytes) {
        diagnostics.push(error("E_ASSET_READ", loaded.readError ?? "読み込み失敗", [...declPath, "file"]));
        continue;
      }
      const assetId = md5Hex(loaded.bytes);
      const md5ext = `${assetId}.${format}`;
      assets.set(md5ext, loaded.bytes);
      costumeEntries.push({
        name: decl.name,
        bitmapResolution: decl.bitmapResolution ?? 1,
        dataFormat: format,
        assetId,
        md5ext,
        rotationCenterX: decl.rotationCenterX ?? 0,
        rotationCenterY: decl.rotationCenterY ?? 0,
      });
    }

    for (let si = 0; si < (target.sounds ?? []).length; si++) {
      const decl: SoundDecl = target.sounds![si]!;
      const declPath: JsonPath = [...targetPath, "sounds", si];
      const format = formatOf(decl.file);
      if (!isSoundFormat(format)) {
        diagnostics.push(
          error(
            "E_ASSET_FORMAT",
            `未対応の音形式です: ${format || "(拡張子なし)"}（対応: ${SOUND_FORMATS.join(", ")}）`,
            [...declPath, "file"],
          ),
        );
        continue;
      }
      const loaded = read(decl.file);
      if (!loaded.bytes) {
        diagnostics.push(error("E_ASSET_READ", loaded.readError ?? "読み込み失敗", [...declPath, "file"]));
        continue;
      }
      const assetId = md5Hex(loaded.bytes);
      const md5ext = `${assetId}.${format}`;
      assets.set(md5ext, loaded.bytes);
      const probed = format === "wav" ? probeWav(loaded.bytes) : undefined;
      soundEntries.push({
        name: decl.name,
        assetId,
        dataFormat: format,
        format: "",
        rate: decl.rate ?? probed?.rate ?? 44100,
        sampleCount: decl.sampleCount ?? probed?.sampleCount ?? 0,
        md5ext,
      });
    }

    costumes.push(costumeEntries);
    sounds.push(soundEntries);
  }

  return { costumes, sounds, assets, diagnostics };
}

function isCostumeFormat(value: string): value is CostumeFormat {
  return (COSTUME_FORMATS as readonly string[]).includes(value);
}

function isSoundFormat(value: string): value is SoundFormat {
  return (SOUND_FORMATS as readonly string[]).includes(value);
}
