import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import scratchParser from "scratch-parser";

export const PROJECT_JSON = "project.json";

/**
 * Fixed local-time timestamp for reproducible .sb3 archives.
 * Using local-time components keeps the DOS date identical in every timezone
 * (Date.UTC(1980, 0, 1) would fall into 1979 in negative UTC offsets and make
 * fflate throw "date not in range 1980-2099").
 */
const FIXED_MTIME = new Date(2000, 0, 1, 0, 0, 0);

export interface ScratchParserResult {
  project: Record<string, unknown>;
  zip: unknown;
}

/**
 * Validate an .sb3 archive with scratch-parser 6.0.1.
 * scratch-parser uses a callback API and rejects with plain objects or strings,
 * so this wrapper normalizes failures into an Error with a readable message.
 */
export function validateWithScratchParser(
  sb3: Uint8Array | Buffer,
  isSprite = false,
): Promise<ScratchParserResult> {
  const input = Buffer.isBuffer(sb3) ? sb3 : Buffer.from(sb3);
  return new Promise((resolve, reject) => {
    scratchParser(input, isSprite, (err, result) => {
      if (err) {
        reject(new Error(formatScratchParserError(err)));
        return;
      }
      if (!result) {
        reject(new Error("scratch-parser returned no result"));
        return;
      }
      resolve({ project: result[0] as Record<string, unknown>, zip: result[1] });
    });
  });
}

function formatScratchParserError(err: unknown): string {
  if (typeof err === "string") return err;
  if (err instanceof Error) return err.message;
  if (err && typeof err === "object") {
    const e = err as {
      validationError?: string;
      sb3Errors?: unknown[];
      sb2Errors?: unknown[];
    };
    if (e.validationError || e.sb3Errors) {
      const parts: string[] = [];
      if (e.validationError) parts.push(e.validationError);
      for (const detail of e.sb3Errors ?? []) {
        const item = detail as {
          dataPath?: string;
          message?: string;
          params?: Record<string, unknown>;
        };
        const path = item.dataPath ?? "";
        const extra = item.params?.missingProperty
          ? ` (${String(item.params.missingProperty)})`
          : "";
        parts.push(`  - ${path || "(root)"}${extra}: ${item.message ?? JSON.stringify(detail)}`);
      }
      return parts.join("\n");
    }
  }
  return JSON.stringify(err);
}

/** Find project.json (root or inside one top-level directory) in a zip archive. */
export function findProjectJsonPath(files: Record<string, Uint8Array>): string | undefined {
  if (Object.hasOwn(files, PROJECT_JSON)) return PROJECT_JSON;
  const candidates = Object.keys(files).filter((name) => name.endsWith(`/${PROJECT_JSON}`));
  if (candidates.length === 1) return candidates[0];
  return undefined;
}

/** Extract all zip entries from an .sb3. */
export function unzipSb3(sb3: Uint8Array): Record<string, Uint8Array> {
  return unzipSync(sb3);
}

/** Read project.json from an .sb3 archive. */
export function readProjectJson(sb3: Uint8Array): {
  path: string;
  project: unknown;
  files: Record<string, Uint8Array>;
} {
  const files = unzipSb3(sb3);
  const path = findProjectJsonPath(files);
  if (!path) {
    throw new Error("project.json が .sb3 内に見つかりません");
  }
  const text = strFromU8(files[path]!);
  let project: unknown;
  try {
    project = JSON.parse(text);
  } catch (e) {
    throw new Error(`project.json の JSON パースに失敗: ${(e as Error).message}`);
  }
  return { path, project, files };
}

/**
 * Build a reproducible .sb3 zip from project.json and asset bytes.
 * Entries are sorted by name and stamped with a fixed mtime.
 */
export function buildSb3(
  projectJson: Record<string, unknown>,
  assets: ReadonlyMap<string, Uint8Array> = new Map(),
): Uint8Array {
  const files: Record<string, Uint8Array | [Uint8Array, { mtime: Date }]> = {};
  files[PROJECT_JSON] = [
    strToU8(JSON.stringify(projectJson)),
    { mtime: FIXED_MTIME },
  ];
  const names = [...assets.keys()].sort();
  for (const name of names) {
    if (name === PROJECT_JSON) {
      throw new Error("アセットに project.json という名前は使用できません");
    }
    const bytes = assets.get(name);
    if (!bytes) continue;
    files[name] = [bytes, { mtime: FIXED_MTIME }];
  }
  return zipSync(files, { level: 6 });
}
