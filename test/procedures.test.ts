import assert from "node:assert/strict";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { catalog } from "../src/catalog/index.ts";
import { compileProject, type SerializedBlock, type SerializedProject } from "../src/compile.ts";
import { DecompileError, decompileSb3 } from "../src/decompile.ts";
import { hasErrors } from "../src/errors.ts";
import { flushMicrotasks, installFakeClock, loadHeadless } from "../src/headless.ts";
import { buildSb3, unzipSb3, validateWithScratchParser } from "../src/sb3.ts";
import { parseProjectSource } from "../src/validate.ts";
import { makeTempDir, removeDir, writeAssetFiles } from "./helpers.ts";

const examplesDir = fileURLToPath(new URL("../examples/", import.meta.url));

function proceduresProject(): Record<string, unknown> {
  return {
    sb3json: 1,
    targets: [
      {
        isStage: true,
        name: "Stage",
        costumes: [
          {
            name: "backdrop1",
            file: "assets/backdrop.svg",
            rotationCenterX: 240,
            rotationCenterY: 180,
          },
        ],
      },
      {
        isStage: false,
        name: "Sprite1",
        variables: [{ name: "score", value: 0 }],
        costumes: [
          {
            name: "cat",
            file: "assets/cat.svg",
            rotationCenterX: 60,
            rotationCenterY: 60,
          },
        ],
        blocks: [
          {
            op: "event_whenflagclicked",
            next: [
              { op: "procedures_call", PROCCODE: "add %s", ARGS: [5] },
              { op: "procedures_call", PROCCODE: "add %s", ARGS: [3] },
              {
                op: "procedures_call",
                PROCCODE: "maybe add %b",
                ARGS: [{ op: "operator_equals", OPERAND1: 1, OPERAND2: 1 }],
              },
              {
                op: "procedures_call",
                PROCCODE: "add %s",
                ARGS: [{ op: "operator_add", NUM1: 1, NUM2: 2 }],
              },
              { op: "procedures_call", PROCCODE: "ping" },
              {
                op: "looks_say",
                MESSAGE: {
                  op: "operator_join",
                  STRING1: "score=",
                  STRING2: { var: "score" },
                },
              },
            ],
          },
          {
            op: "procedures_definition",
            PROCCODE: "add %s",
            ARG_NAMES: ["n"],
            next: [
              {
                op: "data_changevariableby",
                VARIABLE: { var: "score" },
                VALUE: { op: "argument_reporter_string_number", VALUE: "n" },
              },
            ],
          },
          {
            op: "procedures_definition",
            PROCCODE: "maybe add %b",
            ARG_NAMES: ["cond"],
            WARP: true,
            next: [
              {
                op: "control_if",
                CONDITION: { op: "argument_reporter_boolean", VALUE: "cond" },
                SUBSTACK: [
                  {
                    op: "data_changevariableby",
                    VARIABLE: { var: "score" },
                    VALUE: 10,
                  },
                ],
              },
            ],
          },
          {
            op: "procedures_definition",
            PROCCODE: "ping",
            next: [
              {
                op: "data_changevariableby",
                VARIABLE: { var: "score" },
                VALUE: 1,
              },
            ],
          },
        ],
      },
    ],
  };
}

function compileProcedures() {
  const text = JSON.stringify(proceduresProject(), null, 2);
  const parsed = parseProjectSource(text, catalog);
  assert.deepEqual(parsed.diagnostics, []);
  assert.ok(parsed.project);
  const compiled = compileProject(parsed.project, catalog, { baseDir: examplesDir });
  assert.equal(hasErrors(compiled.diagnostics), false, JSON.stringify(compiled.diagnostics));
  assert.ok(compiled.sb3);
  assert.ok(compiled.projectJson);
  return compiled as { sb3: Uint8Array; projectJson: SerializedProject };
}

function findBlocks(project: SerializedProject, opcode: string): SerializedBlock[] {
  const sprite = project.targets[1]!;
  return Object.values(sprite.blocks).filter((b) => b.opcode === opcode);
}

test("custom blocks compile to Scratch prototypes, mutations, and calls", async () => {
  const { projectJson, sb3 } = compileProcedures();
  const definitions = findBlocks(projectJson, "procedures_definition");
  assert.equal(definitions.length, 3);
  assert.ok(definitions.every((b) => b.shadow === false && b.topLevel === true));
  assert.ok(definitions.every((b) => Array.isArray(b.inputs.custom_block) && b.inputs.custom_block[0] === 1));

  const prototypes = findBlocks(projectJson, "procedures_prototype");
  assert.equal(prototypes.length, 3);
  assert.ok(prototypes.every((b) => b.shadow === true && b.topLevel === false));
  const addProto = prototypes.find((p) => (p.mutation as { proccode: string }).proccode === "add %s")!;
  const addMut = addProto.mutation as Record<string, unknown>;
  assert.equal(addMut.tagName, "mutation");
  assert.equal(addMut.proccode, "add %s");
  assert.equal(addMut.argumentids, '["a1"]');
  assert.equal(addMut.argumentnames, '["n"]');
  assert.equal(addMut.argumentdefaults, '[""]');
  assert.equal(addMut.warp, "false");
  const addArgShadowId = addProto.inputs.a1![1] as string;
  const sprite = projectJson.targets[1]!;
  const addArgShadow = sprite.blocks[addArgShadowId]!;
  assert.equal(addArgShadow.opcode, "argument_reporter_string_number");
  assert.equal(addArgShadow.shadow, true);
  assert.deepEqual(addArgShadow.fields.VALUE, ["n"]);
  assert.equal(addArgShadow.parent, Object.keys(sprite.blocks).find((id) => sprite.blocks[id] === addProto));

  const maybeProto = prototypes.find(
    (p) => (p.mutation as { proccode: string }).proccode === "maybe add %b",
  )!;
  const maybeMut = maybeProto.mutation as Record<string, unknown>;
  assert.equal(maybeMut.warp, "true");
  assert.equal(maybeMut.argumentdefaults, '["false"]');
  const boolArgShadow = sprite.blocks[maybeProto.inputs.a1![1] as string]!;
  assert.equal(boolArgShadow.opcode, "argument_reporter_boolean");

  const pingProto = prototypes.find((p) => (p.mutation as { proccode: string }).proccode === "ping")!;
  const pingMut = pingProto.mutation as Record<string, unknown>;
  assert.equal(pingMut.argumentids, "[]");
  assert.equal(pingMut.argumentnames, "[]");
  assert.equal(pingMut.argumentdefaults, "[]");
  assert.deepEqual(pingProto.inputs, {});

  const calls = findBlocks(projectJson, "procedures_call");
  assert.equal(calls.length, 5);
  const callInputs = (c: SerializedBlock): Record<string, unknown[]> =>
    c.inputs as Record<string, unknown[]>;
  const literalCall = calls.find((c) => {
    const m = c.mutation as { proccode: string };
    const a1 = callInputs(c).a1;
    return m.proccode === "add %s" && a1?.[0] === 1 && Array.isArray(a1[1]) && (a1[1] as unknown[])[0] === 10;
  })!;
  assert.deepEqual(literalCall.inputs.a1, [1, [10, "5"]]);
  assert.deepEqual(literalCall.mutation, {
    tagName: "mutation",
    children: [],
    proccode: "add %s",
    argumentids: '["a1"]',
    warp: "false",
  });
  const reporterCall = calls.find((c) => callInputs(c).a1?.[0] === 3)!;
  assert.equal((callInputs(reporterCall).a1![2] as unknown[])[0], 10);
  const boolCall = calls.find((c) => (c.mutation as { proccode: string }).proccode === "maybe add %b")!;
  assert.equal(callInputs(boolCall).a1![0], 2);
  const pingCall = calls.find((c) => (c.mutation as { proccode: string }).proccode === "ping")!;
  assert.deepEqual(pingCall.inputs, {});

  const bodyArgReporters = Buffer.from(
    JSON.stringify(sprite.blocks),
  ).toString("utf8");
  assert.match(bodyArgReporters, /argument_reporter_string_number/);
  assert.match(bodyArgReporters, /argument_reporter_boolean/);

  const validated = await validateWithScratchParser(sb3);
  assert.equal(validated.project.projectVersion, 3);
});

test("custom block project decompiles canonically and roundtrips byte-identically", () => {
  const { projectJson, sb3 } = compileProcedures();
  const decompiled = decompileSb3(sb3, catalog);
  const sprite = decompiled.source.targets[1]!;
  const defs = sprite.blocks!.filter((b) => b.op === "procedures_definition");
  assert.equal(defs.length, 3);
  const addDef = defs.find((d) => d.PROCCODE === "add %s")!;
  assert.deepEqual(addDef.ARG_NAMES, ["n"]);
  assert.equal(addDef.WARP, undefined);
  assert.equal(addDef.next![0]!.op, "data_changevariableby");
  const maybeDef = defs.find((d) => d.PROCCODE === "maybe add %b")!;
  assert.deepEqual(maybeDef.ARG_NAMES, ["cond"]);
  assert.equal(maybeDef.WARP, true);
  const pingDef = defs.find((d) => d.PROCCODE === "ping")!;
  assert.equal(pingDef.ARG_NAMES, undefined);

  const flag = sprite.blocks!.find((b) => b.op === "event_whenflagclicked")!;
  // %s arguments use text shadows, so numeric literals canonicalize to strings.
  assert.deepEqual(flag.next![0], { op: "procedures_call", PROCCODE: "add %s", ARGS: ["5"] });
  assert.deepEqual(flag.next![1], { op: "procedures_call", PROCCODE: "add %s", ARGS: ["3"] });
  assert.deepEqual(flag.next![4], { op: "procedures_call", PROCCODE: "ping" });
  assert.equal((flag.next![4] as Record<string, unknown>).ARGS, undefined);

  const tempDir = makeTempDir();
  try {
    writeAssetFiles(tempDir, decompiled.assets);
    const reparsed = parseProjectSource(JSON.stringify(decompiled.source), catalog);
    assert.deepEqual(reparsed.diagnostics, []);
    assert.ok(reparsed.project);
    const recompiled = compileProject(reparsed.project, catalog, { baseDir: tempDir });
    assert.equal(hasErrors(recompiled.diagnostics), false);
    assert.ok(recompiled.projectJson);
    assert.ok(recompiled.sb3);
    assert.deepEqual(recompiled.projectJson, projectJson);
    assert.deepEqual(recompiled.sb3, sb3);
    const second = decompileSb3(recompiled.sb3, catalog);
    assert.equal(JSON.stringify(second.source), JSON.stringify(decompiled.source));
  } finally {
    removeDir(tempDir);
  }
});

test("custom blocks execute headlessly in scratch-vm with arguments and warp", async () => {
  const { sb3 } = compileProcedures();
  const clock = installFakeClock();
  try {
    const session = await loadHeadless(sb3);
    const sprite = session.target("Sprite1");
    session.vm.greenFlag();
    for (let i = 0; i < 20; i++) {
      session.step();
      await flushMicrotasks();
      if (session.sayEvents.length > 0) break;
    }
    const scoreVar = Object.values(sprite.variables).find((v) => v.name === "score");
    assert.equal(scoreVar?.value, 22); // 5 + 3 + 10 (warp bool) + (1+2) + 1 (ping)
    assert.deepEqual(session.sayEvents, [
      { target: "Sprite1", type: "say", text: "score=22" },
    ]);
  } finally {
    clock.restore();
  }
});

test("numeric (%n) custom block arguments use math_number shadows", async () => {
  const source = {
    sb3json: 1,
    targets: [
      {
        isStage: true,
        name: "Stage",
        costumes: [{ name: "backdrop1", file: "assets/backdrop.svg" }],
      },
      {
        isStage: false,
        name: "Sprite1",
        costumes: [{ name: "cat", file: "assets/cat.svg" }],
        blocks: [
          {
            op: "event_whenflagclicked",
            next: [{ op: "procedures_call", PROCCODE: "shift %n", ARGS: [15] }],
          },
          {
            op: "procedures_definition",
            PROCCODE: "shift %n",
            ARG_NAMES: ["dx"],
            next: [
              {
                op: "motion_changexby",
                DX: { op: "argument_reporter_string_number", VALUE: "dx" },
              },
            ],
          },
        ],
      },
    ],
  };
  const parsed = parseProjectSource(JSON.stringify(source), catalog);
  assert.deepEqual(parsed.diagnostics, []);
  assert.ok(parsed.project);
  const compiled = compileProject(parsed.project, catalog, { baseDir: examplesDir });
  assert.equal(hasErrors(compiled.diagnostics), false);
  assert.ok(compiled.sb3);
  assert.ok(compiled.projectJson);
  const sprite = compiled.projectJson.targets[1]!;
  const call = Object.values(sprite.blocks).find((b) => b.opcode === "procedures_call")!;
  assert.deepEqual(call.inputs.a1, [1, [4, "15"]]);
  await validateWithScratchParser(compiled.sb3);

  const decompiled = decompileSb3(compiled.sb3, catalog);
  const dsprite = decompiled.source.targets[1]!;
  const dflag = dsprite.blocks!.find((b) => b.op === "event_whenflagclicked")!;
  assert.deepEqual(dflag.next![0], { op: "procedures_call", PROCCODE: "shift %n", ARGS: [15] });

  const clock = installFakeClock();
  try {
    const session = await loadHeadless(compiled.sb3);
    const target = session.target("Sprite1");
    session.vm.greenFlag();
    for (let i = 0; i < 10; i++) {
      session.step();
      await flushMicrotasks();
      if (target.x === 15) break;
    }
    assert.equal(target.x, 15);
  } finally {
    clock.restore();
  }
});

test("procedure validation reports semantic errors with locations", () => {
  function diagsFor(mutate: (sprite: Record<string, any>) => void) {
    const src = proceduresProject() as any;
    const sprite = src.targets[1];
    mutate(sprite);
    const text = JSON.stringify(src, null, 2);
    return parseProjectSource(text, catalog).diagnostics;
  }

  assert.ok(
    diagsFor((s) => { s.blocks[0].next[0].PROCCODE = "missing %s"; }).some((d) => d.code === "E_UNDEFINED_PROCEDURE"),
  );
  assert.ok(
    diagsFor((s) => { s.blocks.push({ ...s.blocks[3], PROCCODE: "ping", WARP: false }); }).some(
      (d) => d.code === "E_DUPLICATE_PROCEDURE",
    ),
  );
  assert.ok(
    diagsFor((s) => { s.blocks[1].PROCCODE = ""; }).some((d) => d.code === "E_PROCCODE"),
  );
  assert.ok(
    diagsFor((s) => { s.blocks[1].PROCCODE = "add %s %s"; }).some((d) => d.code === "E_ARG_ARITY"),
  );
  assert.ok(
    diagsFor((s) => { s.blocks[1].ARG_NAMES = ["n", "n"]; s.blocks[1].PROCCODE = "add %s %s"; }).some(
      (d) => d.code === "E_DUPLICATE_ARGUMENT",
    ),
  );
  assert.ok(
    diagsFor((s) => { s.blocks[0].next[0].ARGS = [1, 2]; }).some((d) => d.code === "E_ARG_COUNT"),
  );
  assert.ok(
    diagsFor((s) => { delete s.blocks[0].next[0].ARGS; }).some((d) => d.code === "E_MISSING_SLOT"),
  );
  assert.ok(
    diagsFor((s) => { s.blocks[0].next[2].ARGS = [1]; }).some((d) => d.code === "E_INPUT_SHAPE"),
  );
  assert.ok(
    diagsFor((s) => { s.blocks[0].next[0].ARGS = [{ op: "operator_equals", OPERAND1: 1, OPERAND2: 1 }]; }).some(
      (d) => d.code === "E_INPUT_SHAPE",
    ),
  );
  assert.ok(
    diagsFor((s) => {
      s.blocks.push({
        op: "event_whenkeypressed",
        KEY_OPTION: "space",
        next: [{ op: "argument_reporter_string_number", VALUE: "n" }],
      });
    }).some((d) => d.code === "E_ARG_REPORTER_OUTSIDE_PROCEDURE"),
  );
  assert.ok(
    diagsFor((s) => { s.blocks[1].next[0].VALUE.VALUE = "missing"; }).some(
      (d) => d.code === "E_UNDEFINED_ARGUMENT",
    ),
  );
  assert.ok(
    diagsFor((s) => { s.blocks[1].next[0].VALUE.op = "argument_reporter_boolean"; }).some(
      (d) => d.code === "E_ARGUMENT_TYPE",
    ),
  );
  assert.ok(
    diagsFor((s) => { s.blocks[0].next[0].WARP = true; }).some((d) => d.code === "E_UNKNOWN_SLOT"),
  );
  assert.ok(
    diagsFor((s) => { s.blocks[1].EXTRA = 1; }).some((d) => d.code === "E_UNKNOWN_SLOT"),
  );

  const located = diagsFor((s) => { s.blocks[0].next[0].PROCCODE = "missing %s"; });
  assert.ok(located.every((d) => d.location));
});

test("decompiler rejects malformed procedure graphs", () => {
  const { projectJson, sb3 } = compileProcedures();
  const assetMap = new Map(
    Object.entries(unzipSb3(sb3)).filter(([name]) => name !== "project.json"),
  );
  const copy = JSON.parse(JSON.stringify(projectJson)) as SerializedProject;
  const sprite = copy.targets[1]!;
  const callId = Object.keys(sprite.blocks).find(
    (id) => sprite.blocks[id]!.opcode === "procedures_call",
  )!;
  const call = sprite.blocks[callId]!;
  const a1 = Object.keys(call.inputs)[0]!;
  delete call.inputs[a1];
  assert.throws(
    () => decompileSb3(buildSb3(copy as unknown as Record<string, unknown>, assetMap), catalog),
    /procedures_call の引数が不足/,
  );

  const copy2 = JSON.parse(JSON.stringify(projectJson)) as SerializedProject;
  const sprite2 = copy2.targets[1]!;
  const callId2 = Object.keys(sprite2.blocks).find(
    (id) => sprite2.blocks[id]!.opcode === "procedures_call",
  )!;
  (sprite2.blocks[callId2]!.mutation as Record<string, unknown>).proccode = "missing";
  assert.throws(
    () => decompileSb3(buildSb3(copy2 as unknown as Record<string, unknown>, assetMap), catalog),
    DecompileError,
  );
});
