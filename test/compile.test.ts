import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { catalog } from "../src/catalog/index.ts";
import { compileProject } from "../src/compile.ts";
import { decompileSb3 } from "../src/decompile.ts";
import { hasErrors } from "../src/errors.ts";
import { flushMicrotasks, installFakeClock, loadHeadless } from "../src/headless.ts";
import { buildSb3, validateWithScratchParser } from "../src/sb3.ts";
import { parseProjectSource } from "../src/validate.ts";
import { makeTempDir, removeDir, writeAssetFiles } from "./helpers.ts";

const examplesDir = fileURLToPath(new URL("../examples/", import.meta.url));
const catSourcePath = fileURLToPath(new URL("../examples/cat.sb3.json", import.meta.url));

function loadCatSource() {
  const text = readFileSync(catSourcePath, "utf8");
  const parsed = parseProjectSource(text, catalog);
  assert.deepEqual(parsed.diagnostics, []);
  assert.ok(parsed.project);
  return parsed.project;
}

test("v0 sample compiles, passes scratch-parser, and runs headlessly", async () => {
  const project = loadCatSource();
  const compiled = compileProject(project, catalog, { baseDir: examplesDir });
  assert.equal(hasErrors(compiled.diagnostics), false);
  assert.ok(compiled.sb3);
  assert.ok(compiled.projectJson);

  // Structure checks
  const stage = compiled.projectJson.targets[0]!;
  const sprite = compiled.projectJson.targets[1]!;
  assert.equal(stage.isStage, true);
  assert.equal(sprite.name, "Sprite1");
  assert.equal(compiled.projectJson.meta.semver, "3.0.0");
  assert.deepEqual(compiled.projectJson.extensions, []);
  assert.deepEqual(Object.keys(sprite.blocks), ["b1", "b2", "b3"]);
  assert.equal(sprite.blocks.b1!.opcode, "event_whenflagclicked");
  assert.equal(sprite.blocks.b1!.next, "b2");
  assert.equal(sprite.blocks.b1!.parent, null);
  assert.equal(sprite.blocks.b1!.topLevel, true);
  assert.equal(sprite.blocks.b2!.next, "b3");
  assert.equal(sprite.blocks.b2!.parent, "b1");
  assert.deepEqual(sprite.blocks.b2!.inputs.STEPS, [1, [4, "10"]]);
  assert.equal(sprite.blocks.b3!.next, null);
  assert.deepEqual(sprite.blocks.b3!.inputs.MESSAGE, [1, [10, "こんにちは"]]);
  assert.equal(sprite.blocks.b3!.inputs.SECS![0], 1);

  // External validation
  const validated = await validateWithScratchParser(compiled.sb3!);
  assert.equal(validated.project.projectVersion, 3);

  // Headless VM behavior
  const clock = installFakeClock();
  try {
    const session = await loadHeadless(compiled.sb3!);
    const s = session.target("Sprite1");
    session.vm.greenFlag();
    session.step();
    assert.equal(s.x, 10);
    assert.equal(s.y, 0);
    assert.equal((s.getCustomState("Scratch.looks") as { text: string }).text, "こんにちは");
    assert.deepEqual(session.sayEvents, [
      { target: "Sprite1", type: "say", text: "こんにちは" },
    ]);

    clock.advance(1999);
    assert.equal((s.getCustomState("Scratch.looks") as { text: string }).text, "こんにちは");
    clock.advance(1);
    await flushMicrotasks();
    session.step();
    assert.equal((s.getCustomState("Scratch.looks") as { text: string }).text, "");
    assert.equal(session.runtime.threads.length, 0);
  } finally {
    clock.restore();
  }
});

test("compilation is deterministic", () => {
  const project = loadCatSource();
  const a = compileProject(project, catalog, { baseDir: examplesDir });
  const b = compileProject(project, catalog, { baseDir: examplesDir });
  assert.ok(a.sb3 && b.sb3);
  assert.deepEqual(a.sb3, b.sb3);
  assert.deepEqual(a.projectJson, b.projectJson);
});

test("decompiler accepts uncompressed primitive shadow blocks", () => {
  const compiled = compileProject(loadCatSource(), catalog, { baseDir: examplesDir });
  assert.ok(compiled.sb3);
  assert.ok(compiled.projectJson);
  const projectJson = JSON.parse(JSON.stringify(compiled.projectJson)) as {
    targets: Array<{ name: string; blocks: Record<string, any> }>;
  };
  const sprite = projectJson.targets[1]!;
  sprite.blocks.b3.inputs.MESSAGE = [1, "tshadow"];
  sprite.blocks.tshadow = {
    opcode: "text",
    next: null,
    parent: "b3",
    inputs: {},
    fields: { TEXT: ["こんにちは"] },
    shadow: true,
    topLevel: false,
  };
  sprite.blocks.b3.inputs.SECS = [1, "nshadow"];
  sprite.blocks.nshadow = {
    opcode: "math_number",
    next: null,
    parent: "b3",
    inputs: {},
    fields: { NUM: ["2"] },
    shadow: true,
    topLevel: false,
  };
  const sb3 = buildSb3(projectJson as unknown as Record<string, unknown>, compiled.assets);
  const decompiled = decompileSb3(sb3, catalog);
  const decompiledSprite = decompiled.source.targets[1]!;
  const script = decompiledSprite.blocks![0]!;
  assert.deepEqual(script.next![1], {
    op: "looks_sayforsecs",
    MESSAGE: "こんにちは",
    SECS: 2,
  });
  const tempDir = makeTempDir();
  try {
    writeAssetFiles(tempDir, decompiled.assets);
    const reparsed = parseProjectSource(JSON.stringify(decompiled.source), catalog);
    assert.deepEqual(reparsed.diagnostics, []);
    const recompiled = compileProject(reparsed.project!, catalog, { baseDir: tempDir });
    assert.deepEqual(recompiled.projectJson, compiled.projectJson);
    assert.deepEqual(recompiled.sb3, compiled.sb3);
  } finally {
    removeDir(tempDir);
  }
});

test("decompile produces canonical source and roundtrips byte-identically", async () => {
  const project = loadCatSource();
  const compiled = compileProject(project, catalog, { baseDir: examplesDir });
  assert.ok(compiled.sb3);
  assert.ok(compiled.projectJson);

  const first = decompileSb3(compiled.sb3, catalog);
  assert.deepEqual(Object.keys(first.source), ["sb3json", "targets"]);
  assert.equal(first.source.sb3json, 1);
  const stage = first.source.targets[0]!;
  assert.equal(stage.isStage, true);
  // Empty broadcast lists are omitted in canonical output
  assert.equal("broadcasts" in stage, false);
  const sprite = first.source.targets[1]!;
  assert.equal(sprite.isStage, false);
  assert.match(sprite.costumes[0]!.file, /^assets\/[0-9a-f]{32}\.svg$/);
  assert.deepEqual(sprite.blocks, [
    {
      op: "event_whenflagclicked",
      next: [
        { op: "motion_movesteps", STEPS: 10 },
        { op: "looks_sayforsecs", MESSAGE: "こんにちは", SECS: 2 },
      ],
    },
  ]);

  // Decompiled source is idempotent and recompiles to the same project
  const tempDir = makeTempDir();
  try {
    writeAssetFiles(tempDir, first.assets);
    const reparsed = parseProjectSource(JSON.stringify(first.source), catalog);
    assert.deepEqual(reparsed.diagnostics, []);
    assert.ok(reparsed.project);
    const recompiled = compileProject(reparsed.project, catalog, { baseDir: tempDir });
    assert.equal(hasErrors(recompiled.diagnostics), false);
    assert.ok(recompiled.projectJson);
    assert.ok(recompiled.sb3);
    assert.deepEqual(recompiled.projectJson, compiled.projectJson);
    assert.deepEqual(recompiled.sb3, compiled.sb3);
    await validateWithScratchParser(recompiled.sb3);

    const second = decompileSb3(recompiled.sb3, catalog);
    assert.equal(JSON.stringify(second.source), JSON.stringify(first.source));
  } finally {
    removeDir(tempDir);
  }
});
