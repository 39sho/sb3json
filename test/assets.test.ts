import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { probeWav } from "../src/assets.ts";
import { catalog } from "../src/catalog/index.ts";
import { compileProject } from "../src/compile.ts";
import { decompileSb3 } from "../src/decompile.ts";
import { hasErrors } from "../src/errors.ts";
import { buildSb3, unzipSb3, validateWithScratchParser } from "../src/sb3.ts";
import type { Project } from "../src/schema/index.ts";
import { parseProjectSource } from "../src/validate.ts";
import { makeTempDir, removeDir, writeAssetFiles } from "./helpers.ts";

const SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><rect width="10" height="10" fill="#fff"/></svg>`;

function minimalWav(): Uint8Array {
  const sampleRate = 8000;
  const channels = 1;
  const bitsPerSample = 16;
  const frames = 4;
  const dataSize = frames * channels * (bitsPerSample / 8);
  const bytes = new Uint8Array(44 + dataSize);
  const view = new DataView(bytes.buffer);
  const tag = (offset: number, s: string) => {
    for (let i = 0; i < s.length; i++) bytes[offset + i] = s.charCodeAt(i);
  };
  tag(0, "RIFF");
  view.setUint32(4, 36 + dataSize, true);
  tag(8, "WAVE");
  tag(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, channels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * channels * (bitsPerSample / 8), true);
  view.setUint16(32, channels * (bitsPerSample / 8), true);
  view.setUint16(34, bitsPerSample, true);
  tag(36, "data");
  view.setUint32(40, dataSize, true);
  return bytes;
}

function soundProject(overrides?: (p: Project) => void): Project {
  const project: Project = {
    sb3json: 1,
    targets: [
      {
        isStage: true,
        name: "Stage",
        costumes: [{ name: "backdrop1", file: "backdrop.svg" }],
      },
      {
        isStage: false,
        name: "Sprite1",
        costumes: [
          { name: "cat", file: "cat.svg" },
          { name: "cat2", file: "cat.svg" },
        ],
        sounds: [
          { name: "beep", file: "beep.wav" },
          { name: "tune", file: "tune.mp3" },
        ],
        blocks: [
          {
            op: "event_whenflagclicked",
            next: [{ op: "sound_play", SOUND_MENU: "beep" }],
          },
        ],
      },
    ],
  };
  overrides?.(project);
  return project;
}

function writeProjectAssets(dir: string): void {
  writeFileSync(join(dir, "backdrop.svg"), SVG.replace("#fff", "#eee"), "utf8");
  writeFileSync(join(dir, "cat.svg"), SVG, "utf8");
  writeFileSync(join(dir, "beep.wav"), minimalWav());
  writeFileSync(join(dir, "tune.mp3"), new Uint8Array([0x49, 0x44, 0x33, 1, 2, 3]));
}

test("sound and duplicate asset compilation, parser validation, and roundtrip", async () => {
  const dir = makeTempDir();
  const rebuiltDir = makeTempDir();
  try {
    writeProjectAssets(dir);
    const parsed = parseProjectSource(JSON.stringify(soundProject()), catalog);
    assert.deepEqual(parsed.diagnostics, []);
    assert.ok(parsed.project);

    const compiled = compileProject(parsed.project, catalog, { baseDir: dir });
    assert.equal(hasErrors(compiled.diagnostics), false);
    assert.ok(compiled.sb3);
    assert.ok(compiled.projectJson);

    // Duplicate cat.svg occurrences share one asset
    assert.equal(compiled.assets.size, 4);
    const sprite = compiled.projectJson.targets[1]!;
    assert.equal(sprite.costumes.length, 2);
    assert.equal(sprite.costumes[0]!.md5ext, sprite.costumes[1]!.md5ext);
    assert.equal(sprite.costumes[0]!.dataFormat, "svg");

    const wav = minimalWav();
    const wavMd5 = createHash("md5").update(wav).digest("hex");
    const sound = sprite.sounds[0]!;
    assert.equal(sound.name, "beep");
    assert.equal(sound.dataFormat, "wav");
    assert.equal(sound.format, "");
    assert.equal(sound.rate, 8000);
    assert.equal(sound.sampleCount, 4);
    assert.equal(sound.assetId, wavMd5);
    assert.equal(sound.md5ext, `${wavMd5}.wav`);
    assert.ok(compiled.assets.has(`${wavMd5}.wav`));

    const mp3 = sprite.sounds[1]!;
    assert.equal(mp3.dataFormat, "mp3");
    assert.equal(mp3.rate, 44100);
    assert.equal(mp3.sampleCount, 0);
    assert.ok(compiled.assets.has(mp3.md5ext));

    const validated = await validateWithScratchParser(compiled.sb3);
    assert.equal(validated.project.projectVersion, 3);
    const zipEntries = Object.keys(unzipSb3(compiled.sb3));
    assert.ok(zipEntries.includes(`${wavMd5}.wav`));
    assert.ok(zipEntries.includes(mp3.md5ext));

    const decompiled = decompileSb3(compiled.sb3, catalog);
    const dsprite = decompiled.source.targets[1]!;
    assert.deepEqual(dsprite.sounds, [
      { name: "beep", file: `assets/${wavMd5}.wav`, rate: 8000, sampleCount: 4 },
      { name: "tune", file: `assets/${mp3.md5ext}`, rate: 44100, sampleCount: 0 },
    ]);
    // backdrop svg, cat svg (shared by 2 costumes), wav, mp3 = 4 distinct assets
    assert.equal(decompiled.assets.size, 4);

    writeAssetFiles(rebuiltDir, decompiled.assets);
    const reparsed = parseProjectSource(JSON.stringify(decompiled.source), catalog);
    assert.deepEqual(reparsed.diagnostics, []);
    assert.ok(reparsed.project);
    const recompiled = compileProject(reparsed.project, catalog, { baseDir: rebuiltDir });
    assert.equal(hasErrors(recompiled.diagnostics), false);
    assert.ok(recompiled.sb3);
    assert.ok(recompiled.projectJson);
    assert.deepEqual(recompiled.projectJson, compiled.projectJson);
    assert.deepEqual(recompiled.sb3, compiled.sb3);
  } finally {
    removeDir(dir);
    removeDir(rebuiltDir);
  }
});

test("asset metadata overrides and WAV probe edge cases", () => {
  assert.equal(probeWav(new Uint8Array(4)), undefined);
  assert.deepEqual(probeWav(minimalWav()), { rate: 8000, sampleCount: 4 });

  const dir = makeTempDir();
  try {
    writeProjectAssets(dir);
    const source = soundProject((p) => {
      p.targets[1]!.sounds![0]!.rate = 48000;
      p.targets[1]!.sounds![0]!.sampleCount = 1234;
    });
    const parsed = parseProjectSource(JSON.stringify(source), catalog);
    assert.ok(parsed.project);
    const compiled = compileProject(parsed.project, catalog, { baseDir: dir });
    assert.equal(hasErrors(compiled.diagnostics), false);
    const sound = compiled.projectJson!.targets[1]!.sounds[0]!;
    assert.equal(sound.rate, 48000);
    assert.equal(sound.sampleCount, 1234);
  } finally {
    removeDir(dir);
  }
});

test("asset diagnostics: missing, unsupported, absolute, traversal, bad sound", () => {
  const dir = makeTempDir();
  try {
    writeProjectAssets(dir);
    const cases: Array<{ mutate: (p: Project) => void; code: string }> = [
      { mutate: (p) => (p.targets[1]!.costumes[0]!.file = "missing.svg"), code: "E_ASSET_READ" },
      { mutate: (p) => (p.targets[1]!.costumes[0]!.file = "cat.webp"), code: "E_ASSET_FORMAT" },
      { mutate: (p) => (p.targets[1]!.costumes[0]!.file = join(dir, "cat.svg")), code: "E_ASSET_READ" },
      { mutate: (p) => (p.targets[1]!.costumes[0]!.file = "../outside.svg"), code: "E_ASSET_READ" },
      { mutate: (p) => (p.targets[1]!.sounds![1]!.file = "tune.ogg"), code: "E_ASSET_FORMAT" },
    ];
    for (const c of cases) {
      const source = soundProject(c.mutate);
      const parsed = parseProjectSource(JSON.stringify(source), catalog);
      assert.deepEqual(parsed.diagnostics, []);
      assert.ok(parsed.project);
      const compiled = compileProject(parsed.project, catalog, { baseDir: dir });
      assert.ok(
        compiled.diagnostics.some((d) => d.code === c.code),
        `expected ${c.code}, got ${compiled.diagnostics.map((d) => d.code).join(",")}`,
      );
      assert.equal(compiled.sb3, undefined);
      assert.equal(compiled.projectJson, undefined);
    }
  } finally {
    removeDir(dir);
  }
});

test("buildSb3 refuses to let an asset overwrite project.json", () => {
  assert.throws(
    () =>
      buildSb3(
        { meta: { semver: "3.0.0" }, targets: [] },
        new Map([["project.json", new Uint8Array([1, 2, 3])]]),
      ),
    /project\.json/,
  );
});
