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
import { richProject } from "./fixtures/rich-project.ts";
import { makeTempDir, removeDir, writeAssetFiles } from "./helpers.ts";

const examplesDir = fileURLToPath(new URL("../examples/", import.meta.url));

function compileRich() {
  const source = richProject();
  const parsed = parseProjectSource(JSON.stringify(source), catalog);
  assert.deepEqual(parsed.diagnostics, []);
  assert.ok(parsed.project);
  const compiled = compileProject(parsed.project, catalog, { baseDir: examplesDir });
  assert.equal(hasErrors(compiled.diagnostics), false);
  assert.ok(compiled.projectJson);
  assert.ok(compiled.sb3);
  return compiled as { projectJson: SerializedProject; sb3: Uint8Array };
}

function findBlocks(
  project: SerializedProject,
  targetName: string,
  opcode: string,
): SerializedBlock[] {
  const target = project.targets.find((t) => t.name === targetName);
  assert.ok(target, `target ${targetName}`);
  return Object.values(target.blocks).filter((b) => b.opcode === opcode);
}

function findBlockByPredicate(
  project: SerializedProject,
  targetName: string,
  predicate: (block: SerializedBlock) => boolean,
): SerializedBlock {
  const target = project.targets.find((t) => t.name === targetName);
  assert.ok(target);
  const found = Object.values(target.blocks).find(predicate);
  assert.ok(found);
  return found;
}

test("rich project compiles to the expected Scratch serialization", async () => {
  const { projectJson } = compileRich();

  assert.deepEqual(projectJson.extensions, ["pen"]);
  assert.deepEqual(projectJson.meta, { semver: "3.0.0", vm: "5.0.300", agent: "sb3json" });

  const stage = projectJson.targets[0]!;
  const sprite = projectJson.targets[1]!;
  const pen = projectJson.targets[2]!;

  // Declarations use canonical name-sorted IDs
  assert.deepEqual(stage.variables, { v1: ["score", 0] });
  assert.deepEqual(stage.lists, { l1: ["items", ["a", "b"]] });
  assert.deepEqual(stage.broadcasts, { m1: "done", m2: "go" });
  assert.deepEqual(sprite.variables, { v2: ["speed", 10] });

  // Event hat and broadcast fields/inputs
  const receiver = findBlocks(projectJson, "Stage", "event_whenbroadcastreceived")[0]!;
  assert.deepEqual(receiver.fields.BROADCAST_OPTION, ["go", "m2"]);
  const broadcast = findBlockByPredicate(
    projectJson,
    "Sprite1",
    (b) => b.opcode === "event_broadcast" && JSON.stringify(b.inputs).includes('"m2"'),
  );
  assert.deepEqual(broadcast.inputs.BROADCAST_INPUT, [1, [11, "go", "m2"]]);
  const waitBroadcast = findBlocks(projectJson, "Sprite1", "event_broadcastandwait")[0]!;
  assert.deepEqual(waitBroadcast.inputs.BROADCAST_INPUT, [1, [11, "done", "m1"]]);

  // Variable reference in numeric input: [3, [12, name, id], shadowPrimitive]
  const move = findBlockByPredicate(
    projectJson,
    "Sprite1",
    (b) => b.opcode === "motion_movesteps" && Array.isArray(b.inputs.STEPS?.[1]),
  );
  assert.deepEqual(move.inputs.STEPS, [3, [12, "speed", "v2"], [4, "10"]]);

  // Explicit data_variable reporter is normalized to the compressed primitive
  const changeX = findBlockByPredicate(
    projectJson,
    "Sprite1",
    (b) => b.opcode === "motion_changexby" && b.parent !== null && b.fields && Object.keys(b.inputs).includes("DX"),
  );
  assert.ok(changeX.inputs.DX);

  // Text input accepting a number literal is serialized as text shadow
  const sets = findBlocks(projectJson, "Sprite1", "data_setvariableto");
  const setSpeed = sets.find((b) => JSON.stringify(b.fields.VARIABLE) === JSON.stringify(["speed", "v2"]))!;
  assert.deepEqual(setSpeed.fields.VARIABLE, ["speed", "v2"]);
  assert.deepEqual(setSpeed.inputs.VALUE, [1, [10, "10"]]);

  // List field in reporter, nested in variable assignment
  const itemOfList = findBlocks(projectJson, "Sprite1", "data_itemoflist")[0]!;
  assert.deepEqual(itemOfList.fields.LIST, ["items", "l1"]);
  assert.equal(itemOfList.inputs.INDEX![0], 1);

  // Menu shadow blocks
  const costumeMenus = findBlocks(projectJson, "Sprite1", "looks_costume");
  assert.equal(costumeMenus.length, 2);
  assert.ok(costumeMenus.every((b) => b.shadow && b.topLevel === false));
  assert.ok(costumeMenus.every((b) => JSON.stringify(b.fields.COSTUME) === JSON.stringify(["cat"])));

  // Obscured menu shadow: reporter input has type 3 with menu shadow block id
  const switchCostume = findBlocks(projectJson, "Sprite1", "looks_switchcostumeto");
  const obscuredMenu = switchCostume.find((b) => b.inputs.COSTUME?.[0] === 3);
  assert.ok(obscuredMenu);
  const shadowId = obscuredMenu.inputs.COSTUME![2];
  assert.equal(typeof shadowId, "string");
  assert.equal(sprite.blocks[shadowId as string]!.opcode, "looks_costume");

  const touchMenu = findBlocks(projectJson, "Sprite1", "control_create_clone_of_menu")[0]!;
  assert.deepEqual(touchMenu.fields.CLONE_OPTION, ["_myself_"]);
  const keyMenu = findBlocks(projectJson, "Sprite1", "sensing_keyoptions")[0]!;
  assert.deepEqual(keyMenu.fields.KEY_OPTION, ["space"]);
  const backdropMenu = findBlocks(projectJson, "Sprite1", "looks_backdrops")[0]!;
  assert.deepEqual(backdropMenu.fields.BACKDROP, ["next backdrop"]);

  // control_stop mutation and cap/stack shape
  const stop = findBlocks(projectJson, "Sprite1", "control_stop")[0]!;
  assert.deepEqual(stop.fields.STOP_OPTION, ["other scripts in sprite"]);
  assert.deepEqual(stop.mutation, {
    tagName: "mutation",
    children: [],
    hasnext: "true",
  });
  assert.equal(typeof stop.next, "string");
  assert.equal(sprite.blocks[stop.next as string]!.opcode, "motion_changexby");

  // Pen extension blocks and lowercase color normalization
  const setColor = findBlocks(projectJson, "PenSprite", "pen_setPenColorToColor")[0]!;
  assert.deepEqual(setColor.inputs.COLOR, [1, [9, "#ff5500"]]);
  const penMenus = findBlocks(projectJson, "PenSprite", "pen_menu_colorParam");
  assert.equal(penMenus.length, 2);
  assert.ok(penMenus.every((b) => b.shadow && JSON.stringify(b.fields.colorParam) === JSON.stringify(["color"])));
  const setParam = findBlocks(projectJson, "PenSprite", "pen_setPenColorParamTo")[0]!;
  assert.equal(setParam.inputs.COLOR_PARAM![0], 3);
  assert.equal(pen.blocks[setParam.inputs.COLOR_PARAM![2] as string]!.opcode, "pen_menu_colorParam");

  // PenSprite target properties
  assert.equal(pen.x, 100);
  assert.equal(pen.y, -50);
  assert.equal(pen.size, 50);
  assert.equal(pen.direction, 45);
  assert.equal(pen.visible, false);
  assert.equal(pen.draggable, true);
  assert.equal(pen.rotationStyle, "left-right");
  assert.equal(pen.volume, 80);

  // External parser validation
  const { sb3 } = compileRich();
  const validated = await validateWithScratchParser(sb3);
  assert.equal(validated.project.projectVersion, 3);
});

test("rich project roundtrips through decompile/recompile and is idempotent", () => {
  const { projectJson, sb3 } = compileRich();
  const first = decompileSb3(sb3, catalog);
  assert.deepEqual(first.source.extensions, ["pen"]);
  assert.deepEqual(
    first.source.targets.map((t) => t.name),
    ["Stage", "Sprite1", "PenSprite"],
  );
  const stage = first.source.targets[0]!;
  assert.equal(stage.isStage, true);
  assert.deepEqual(stage.broadcasts, ["done", "go"]);
  assert.deepEqual(stage.variables, [{ name: "score", value: 0 }]);
  assert.deepEqual(stage.lists, [{ name: "items", value: ["a", "b"] }]);

  // Canonical refs replace explicit data_variable, and numeric-in-text canonicalizes to string
  const sprite = first.source.targets[1]!;
  const flag = sprite.blocks!.find((b) => b.op === "event_whenflagclicked")!;
  const tail = flag.next!;
  assert.deepEqual(tail[tail.length - 1], {
    op: "motion_changexby",
    DX: { var: "speed" },
  });
  const setTo = tail[0]!;
  assert.equal(setTo.op, "data_setvariableto");
  assert.deepEqual(setTo.VALUE, "10");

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
    assert.deepEqual(recompiled.projectJson, projectJson);
    assert.deepEqual(recompiled.sb3, sb3);

    const second = decompileSb3(recompiled.sb3, catalog);
    assert.equal(JSON.stringify(second.source), JSON.stringify(first.source));
  } finally {
    removeDir(tempDir);
  }
});

test("rich project runs in headless scratch-vm including the pen extension", async () => {
  const { sb3 } = compileRich();
  const clock = installFakeClock();
  try {
    const session = await loadHeadless(sb3);
    const sprite = session.target("Sprite1");
    const stage = session.target("Stage");
    session.vm.greenFlag();
    for (let i = 0; i < 8; i++) {
      session.step();
      await flushMicrotasks();
    }
    assert.ok(sprite.x >= 30, `expected movement, got x=${sprite.x}`);
    assert.equal(sprite.direction, 75);
    assert.ok(session.sayEvents.some((e) => e.target === "Sprite1" && e.text === "score=5"));
    // Stage broadcast receiver updated the global variable
    const score = Object.values(stage.variables).find((v) => v.name === "score");
    assert.equal(score?.value, 5);
    // Pen extension's blocks executed headlessly without throwing
    const penTarget = session.target("PenSprite");
    assert.equal(penTarget.x, 50);
    assert.equal(penTarget.y, 0);
  } finally {
    clock.restore();
  }
});

test("decompiler reports unsupported or incomplete projects", () => {
  const { projectJson, sb3 } = compileRich();
  const files = unzipSb3(sb3);
  const copy = JSON.parse(JSON.stringify(projectJson)) as SerializedProject;
  const sprite = copy.targets[1]!;
  const firstId = Object.keys(sprite.blocks)[0]!;
  sprite.blocks[firstId]!.opcode = "custom_unknown_block";
  const zip = buildSb3(copy as unknown as Record<string, unknown>, new Map());
  assert.throws(() => decompileSb3(zip, catalog), DecompileError);

  // Missing asset file
  const missingAsset = buildSb3(projectJson as unknown as Record<string, unknown>, new Map());
  assert.throws(() => decompileSb3(missingAsset, catalog), /アセットが見つかりません/);

  // Unknown extension
  const unknownExt = JSON.parse(JSON.stringify(projectJson)) as SerializedProject;
  (unknownExt as unknown as { extensions: string[] }).extensions = ["unknownExt"];
  const assetMap = new Map(Object.entries(files).filter(([name]) => name !== "project.json"));
  const extZip = buildSb3(unknownExt as unknown as Record<string, unknown>, assetMap);
  assert.throws(() => decompileSb3(extZip, catalog), /未対応の拡張機能/);

  // Unsupported rich project features fail loudly instead of being dropped
  const withMonitor = JSON.parse(JSON.stringify(projectJson)) as SerializedProject & {
    monitors: unknown[];
  };
  withMonitor.monitors = [{ id: "v1", opcode: "data_variable" }];
  assert.throws(
    () => decompileSb3(buildSb3(withMonitor as unknown as Record<string, unknown>, new Map()), catalog),
    /モニターは v0 未対応/,
  );

  const withComment = JSON.parse(JSON.stringify(projectJson)) as SerializedProject;
  (withComment.targets[0] as unknown as { comments: Record<string, unknown> }).comments = {
    c1: { text: "hi" },
  };
  assert.throws(
    () => decompileSb3(buildSb3(withComment as unknown as Record<string, unknown>, new Map()), catalog),
    /コメントは v0 未対応/,
  );

  // Cloud variables are supported on the Stage; malformed ones still fail loudly.
  const cloudOnSprite = JSON.parse(JSON.stringify(projectJson)) as SerializedProject;
  (cloudOnSprite.targets[1] as unknown as { variables: Record<string, unknown[]> }).variables.v2 = [
    "speed",
    10,
    true,
  ];
  assert.throws(
    () => decompileSb3(buildSb3(cloudOnSprite as unknown as Record<string, unknown>, assetMap), catalog),
    /スプライトのクラウド変数は未対応/,
  );

  // Top-level reporter (loose reporter block on the workspace)
  const withReporter = JSON.parse(JSON.stringify(projectJson)) as SerializedProject;
  withReporter.targets[1]!.blocks.rep = {
    opcode: "motion_xposition",
    next: null,
    parent: null,
    inputs: {},
    fields: {},
    shadow: false,
    topLevel: true,
    x: 500,
    y: 500,
  };
  assert.throws(
    () => decompileSb3(buildSb3(withReporter as unknown as Record<string, unknown>, assetMap), catalog),
    /トップレベルのレポーターは v0 未対応/,
  );

  // Unreachable non-shadow block (would silently be dropped otherwise)
  const withOrphan = JSON.parse(JSON.stringify(projectJson)) as SerializedProject;
  withOrphan.targets[1]!.blocks.orphan = {
    opcode: "motion_movesteps",
    next: null,
    parent: "does-not-exist",
    inputs: { STEPS: [1, [4, "10"]] },
    fields: {},
    shadow: false,
    topLevel: false,
  };
  assert.throws(
    () => decompileSb3(buildSb3(withOrphan as unknown as Record<string, unknown>, assetMap), catalog),
    /未接続のブロックがあります/,
  );

  // Sprite-level broadcasts are not representable in v0 source
  const withSpriteBroadcast = JSON.parse(JSON.stringify(projectJson)) as SerializedProject;
  (withSpriteBroadcast.targets[1] as unknown as { broadcasts: Record<string, string> }).broadcasts = {
    m9: "oops",
  };
  assert.throws(
    () =>
      decompileSb3(
        buildSb3(withSpriteBroadcast as unknown as Record<string, unknown>, assetMap),
        catalog,
      ),
    /スプライトの broadcasts は v0 未対応/,
  );
});

test("stage cloud variables compile, roundtrip, validate, and run headlessly", async () => {
  const base = (): Record<string, any> => ({
    sb3json: 1,
    targets: [
      {
        isStage: true,
        name: "Stage",
        variables: [{ name: "cloudScore", value: 100, cloud: true }],
        costumes: [{ name: "backdrop1", file: "assets/backdrop.svg" }],
        blocks: [
          {
            op: "event_whenflagclicked",
            next: [
              {
                op: "data_changevariableby",
                VARIABLE: { var: "cloudScore" },
                VALUE: 5,
              },
            ],
          },
        ],
      },
      {
        isStage: false,
        name: "Sprite1",
        costumes: [{ name: "cat", file: "assets/cat.svg" }],
      },
    ],
  });

  const parsed = parseProjectSource(JSON.stringify(base()), catalog);
  assert.deepEqual(parsed.diagnostics, []);
  assert.ok(parsed.project);
  const compiled = compileProject(parsed.project, catalog, { baseDir: examplesDir });
  assert.equal(hasErrors(compiled.diagnostics), false);
  assert.ok(compiled.sb3);
  assert.ok(compiled.projectJson);
  assert.deepEqual(compiled.projectJson.targets[0]!.variables, {
    v1: ["cloudScore", 100, true],
  });
  await validateWithScratchParser(compiled.sb3);

  const decompiled = decompileSb3(compiled.sb3, catalog);
  assert.deepEqual(decompiled.source.targets[0]!.variables, [
    { name: "cloudScore", value: 100, cloud: true },
  ]);
  const tempDir = makeTempDir();
  try {
    writeAssetFiles(tempDir, decompiled.assets);
    const reparsed = parseProjectSource(JSON.stringify(decompiled.source), catalog);
    assert.deepEqual(reparsed.diagnostics, []);
    assert.ok(reparsed.project);
    const recompiled = compileProject(reparsed.project, catalog, { baseDir: tempDir });
    assert.deepEqual(recompiled.projectJson, compiled.projectJson);
    assert.deepEqual(recompiled.sb3, compiled.sb3);
  } finally {
    removeDir(tempDir);
  }

  const session = await loadHeadless(compiled.sb3);
  const stage = session.target("Stage");
  session.vm.greenFlag();
  session.step(2);
  const cloudVar = Object.values(stage.variables).find((v) => v.name === "cloudScore");
  assert.equal(cloudVar?.value, 105);

  // Semantic validation: stage-only, numeric initial value, max 10 variables.
  const badValue = base();
  badValue.targets[0].variables[0].value = "not-a-number";
  assert.ok(
    parseProjectSource(JSON.stringify(badValue), catalog).diagnostics.some((d) => d.code === "E_CLOUD_VALUE"),
  );
  const badScope = base();
  badScope.targets[1].variables = [{ name: "localCloud", value: 0, cloud: true }];
  assert.ok(
    parseProjectSource(JSON.stringify(badScope), catalog).diagnostics.some(
      (d) => d.code === "E_CLOUD_VARIABLE_SCOPE",
    ),
  );
  const tooMany = base();
  tooMany.targets[0].variables = Array.from({ length: 11 }, (_, i) => ({
    name: `cloud${i}`,
    value: i,
    cloud: true,
  }));
  assert.ok(
    parseProjectSource(JSON.stringify(tooMany), catalog).diagnostics.some((d) => d.code === "E_CLOUD_LIMIT"),
  );
});
