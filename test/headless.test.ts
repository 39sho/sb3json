import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { flushMicrotasks, installFakeClock, loadHeadless } from "../src/headless.ts";
import { catalog } from "../src/catalog/index.ts";
import { compileProject } from "../src/compile.ts";
import { hasErrors } from "../src/errors.ts";
import { buildSb3, validateWithScratchParser } from "../src/sb3.ts";
import { parseProjectSource } from "../src/validate.ts";

function md5(text: string): string {
  return createHash("md5").update(Buffer.from(text, "utf8")).digest("hex");
}

function handcraftedSb3(secs: number): Uint8Array {
  const spriteSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20"><rect width="20" height="20" fill="#4c97ff"/></svg>`;
  const stageSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="480" height="360"><rect width="480" height="360" fill="#fff"/></svg>`;
  const spriteId = md5(spriteSvg);
  const stageId = md5(stageSvg);
  const project = {
    targets: [
      {
        isStage: true,
        name: "Stage",
        variables: {},
        lists: {},
        broadcasts: {},
        blocks: {},
        comments: {},
        currentCostume: 0,
        costumes: [
          {
            name: "backdrop1",
            dataFormat: "svg",
            assetId: stageId,
            md5ext: `${stageId}.svg`,
            rotationCenterX: 240,
            rotationCenterY: 180,
          },
        ],
        sounds: [],
        volume: 100,
        layerOrder: 0,
        tempo: 60,
        videoTransparency: 50,
        videoState: "on",
        textToSpeechLanguage: null,
      },
      {
        isStage: false,
        name: "Sprite1",
        variables: {},
        lists: {},
        broadcasts: {},
        blocks: {
          flag: {
            opcode: "event_whenflagclicked",
            next: "move",
            parent: null,
            inputs: {},
            fields: {},
            shadow: false,
            topLevel: true,
            x: 10,
            y: 10,
          },
          move: {
            opcode: "motion_movesteps",
            next: "say",
            parent: "flag",
            inputs: { STEPS: [1, [4, "10"]] },
            fields: {},
            shadow: false,
            topLevel: false,
          },
          say: {
            opcode: "looks_sayforsecs",
            next: null,
            parent: "move",
            inputs: {
              MESSAGE: [1, [10, "こんにちは"]],
              SECS: [1, [5, String(secs)]],
            },
            fields: {},
            shadow: false,
            topLevel: false,
          },
        },
        comments: {},
        currentCostume: 0,
        costumes: [
          {
            name: "costume1",
            dataFormat: "svg",
            assetId: spriteId,
            md5ext: `${spriteId}.svg`,
            rotationCenterX: 10,
            rotationCenterY: 10,
          },
        ],
        sounds: [],
        volume: 100,
        layerOrder: 1,
        visible: true,
        x: 0,
        y: 0,
        size: 100,
        direction: 90,
        draggable: false,
        rotationStyle: "all around",
      },
    ],
    monitors: [],
    extensions: [],
    meta: { semver: "3.0.0", vm: "5.0.300", agent: "sb3json-test" },
  };
  const assets = new Map<string, Uint8Array>([
    [`${stageId}.svg`, new TextEncoder().encode(stageSvg)],
    [`${spriteId}.svg`, new TextEncoder().encode(spriteSvg)],
  ]);
  return buildSb3(project, assets);
}

test("buildSb3 output validates with scratch-parser and runs deterministically in scratch-vm", async () => {
  const sb3 = handcraftedSb3(0.1);
  const validated = await validateWithScratchParser(sb3);
  assert.equal(validated.project.projectVersion, 3);

  const clock = installFakeClock();
  try {
    const session = await loadHeadless(sb3);
    const sprite = session.target("Sprite1");
    session.vm.greenFlag();
    session.step();
    assert.equal(sprite.x, 10);
    assert.equal(sprite.y, 0);
    const looks = sprite.getCustomState("Scratch.looks") as { text: string };
    assert.equal(looks.text, "こんにちは");
    assert.deepEqual(session.sayEvents, [
      { target: "Sprite1", type: "say", text: "こんにちは" },
    ]);

    clock.advance(99);
    assert.equal((sprite.getCustomState("Scratch.looks") as { text: string }).text, "こんにちは");
    clock.advance(1);
    await flushMicrotasks();
    session.step();
    assert.equal((sprite.getCustomState("Scratch.looks") as { text: string }).text, "");
    assert.equal(session.runtime.threads.length, 0);
    assert.equal(clock.pendingCount, 0);
  } finally {
    clock.restore();
  }
});

test("buildSb3 is reproducible", () => {
  const a = handcraftedSb3(0.1);
  const b = handcraftedSb3(0.1);
  assert.deepEqual(a, b);
});

test("headless key and mouse helpers drive sensing blocks one tick at a time", async () => {
  const source = {
    sb3json: 1,
    targets: [
      {
        isStage: true,
        name: "Stage",
        costumes: [{ name: "backdrop1", file: "assets/backdrop.svg", rotationCenterX: 240, rotationCenterY: 180 }],
      },
      {
        isStage: false,
        name: "Mover",
        costumes: [{ name: "cat", file: "assets/cat.svg", rotationCenterX: 60, rotationCenterY: 60 }],
        blocks: [
          {
            op: "event_whenflagclicked",
            next: [
              {
                op: "control_forever",
                SUBSTACK: [
                  {
                    op: "control_if",
                    CONDITION: { op: "sensing_keypressed", KEY_OPTION: "space" },
                    SUBSTACK: [{ op: "motion_setx", X: 42 }],
                  },
                  {
                    op: "control_if",
                    CONDITION: { op: "sensing_mousedown" },
                    SUBSTACK: [{ op: "motion_sety", Y: 24 }],
                  },
                ],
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
  const compiled = compileProject(parsed.project, catalog, {
    baseDir: fileURLToPath(new URL("../examples/", import.meta.url)),
  });
  assert.equal(hasErrors(compiled.diagnostics), false);
  assert.ok(compiled.sb3);

  const session = await loadHeadless(compiled.sb3);
  const mover = session.target("Mover");
  session.vm.greenFlag();
  session.step(2);
  assert.equal(mover.x, 0);
  assert.equal(mover.y, 0);

  session.keyDown("space");
  session.step();
  assert.equal(mover.x, 42);
  session.keyUp("space");
  session.step();

  session.mouseDown(100, 50);
  session.step();
  assert.equal(mover.y, 24);
  session.mouseUp(100, 50);
  session.step();
});
