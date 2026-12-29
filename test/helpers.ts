import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

export function makeTempDir(prefix = "sb3json-test-"): string {
  return mkdtempSync(join(tmpdir(), prefix));
}

export function writeAssetFiles(baseDir: string, assets: ReadonlyMap<string, Uint8Array>): void {
  for (const [rel, bytes] of assets) {
    const target = join(baseDir, rel);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, bytes);
  }
}

export function removeDir(dir: string): void {
  rmSync(dir, { recursive: true, force: true });
}
