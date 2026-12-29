import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { probeWav } from "../src/assets.ts";
import { catalog } from "../src/catalog/index.ts";
import { compileProject, type SerializedProject } from "../src/compile.ts";
import { decompileSb3 } from "../src/decompile.ts";
import { hasErrors } from "../src/errors.ts";
import { loadHeadless, type HeadlessSession } from "../src/headless.ts";
import { validateWithScratchParser } from "../src/sb3.ts";
import { parseProjectSource } from "../src/validate.ts";
import { makeTempDir, removeDir, writeAssetFiles } from "./helpers.ts";

const gameDir = fileURLToPath(new URL("../games/neon-flux/", import.meta.url));
const sourcePath = join(gameDir, "neon-flux.sb3.json");
const distPath = join(gameDir, "dist", "neon-flux.sb3");

function compileGame() {
  const text = readFileSync(sourcePath, "utf8");
  const parsed = parseProjectSource(text, catalog);
  assert.deepEqual(parsed.diagnostics, []);
  assert.ok(parsed.project);
  const compiled = compileProject(parsed.project, catalog, { baseDir: gameDir });
  assert.equal(hasErrors(compiled.diagnostics), false);
  assert.ok(compiled.projectJson);
  assert.ok(compiled.sb3);
  return { parsed, compiled: compiled as typeof compiled & { projectJson: SerializedProject; sb3: Uint8Array } };
}

type AnyTarget = {
  getName(): string;
  sprite?: { name: string };
  isOriginal?: boolean;
  x: number;
  y: number;
  visible: boolean;
  currentCostume: number;
  variables: Record<string, { name: string; value: unknown }>;
};

function gameVar(session: HeadlessSession, name: string): unknown {
  const stage = session.target("Stage");
  const entry = Object.values(stage.variables).find((v) => v.name === name);
  assert.ok(entry, `global variable ${name} not found`);
  return entry.value;
}

function localVar(session: HeadlessSession, targetName: string, name: string): unknown {
  const target = session.target(targetName);
  const entry = Object.values(target.variables).find((v) => v.name === name);
  assert.ok(entry, `local variable ${name} not found on ${targetName}`);
  return entry.value;
}

function clonesOf(session: HeadlessSession, spriteName: string): AnyTarget[] {
  return (session.runtime.targets as unknown as AnyTarget[]).filter(
    (t) => t.sprite?.name === spriteName && !t.isOriginal,
  );
}

function liveClonesOf(session: HeadlessSession, spriteName: string): AnyTarget[] {
  return clonesOf(session, spriteName).filter((t) => {
    const role = Object.values(t.variables).find((v) => v.name === "role");
    return role === undefined || Number(role.value) === 0;
  });
}

function resetToTitle(session: HeadlessSession): void {
  session.vm.greenFlag();
  session.step(3);
}

function startByKeyboard(session: HeadlessSession): void {
  session.keyDown("space");
  session.step();
  session.keyUp("space");
  session.step();
}

async function loadGame(): Promise<HeadlessSession> {
  const { compiled } = compileGame();
  return loadHeadless(compiled.sb3);
}

test("NEON FLUX source compiles, matches the committed dist, and ships rich playable content", async () => {
  const { compiled } = compileGame();

  const validated = await validateWithScratchParser(compiled.sb3);
  assert.equal(validated.project.projectVersion, 3);

  // The committed dist artifact must match a fresh deterministic compile.
  assert.deepEqual(new Uint8Array(readFileSync(distPath)), compiled.sb3);

  const project = compiled.projectJson;
  assert.deepEqual(project.extensions, ["pen"]);
  assert.deepEqual(
    project.targets.map((t) => t.name),
    [
      "Stage",
      "Player",
      "Shard",
      "Hazard",
      "GridTile",
      "Screen",
      "Flash",
      "SyncPips",
      "LifeMeter",
      "ComboMeter",
      "Score10k",
      "Score1k",
      "Score100",
      "Score10",
      "Score1",
    ],
  );

  const stage = project.targets[0]!;
  assert.deepEqual(Object.values(stage.broadcasts).sort(), [
    "clearField",
    "spawnHazards",
    "spawnShards",
    "startRun",
  ]);
  assert.equal(Object.keys(stage.variables).length >= 20, true);

  const allOpcodes = new Set<string>();
  const allProccodes = new Set<string>();
  for (const target of project.targets) {
    for (const block of Object.values(target.blocks)) {
      allOpcodes.add(block.opcode);
      if (block.mutation && typeof block.mutation.proccode === "string") {
        allProccodes.add(block.mutation.proccode);
      }
    }
  }
  // Pen trail, clones, custom blocks, and effects are all exercised.
  for (const opcode of [
    "pen_clear",
    "pen_penDown",
    "pen_penUp",
    "pen_setPenColorToColor",
    "pen_setPenColorParamTo",
    "pen_changePenColorParamBy",
    "control_create_clone_of",
    "control_start_as_clone",
    "control_delete_this_clone",
    "procedures_definition",
    "procedures_call",
    "looks_seteffectto",
    "sound_play",
  ]) {
    assert.equal(allOpcodes.has(opcode), true, `missing opcode ${opcode}`);
  }
  for (const proccode of [
    "beginRun",
    "finishClear",
    "finishOver",
    "spawnNext",
    "spawnWave",
    "shatter %s",
    "burst %s",
    "fly",
    "shardFly",
    "hazardFly",
    "confetti",
    "floatSpark",
    "makePips",
  ]) {
    assert.equal(allProccodes.has(proccode), true, `missing custom block ${proccode}`);
  }

  // Audio assets are valid WAVs and the BGM is a ~7.5s loop.
  const bgm = probeWav(new Uint8Array(readFileSync(join(gameDir, "assets/bgm.wav"))));
  assert.deepEqual(bgm, { rate: 22050, sampleCount: 165375 });
  for (const sound of ["flip.wav", "collect.wav", "hit.wav", "start.wav", "clear.wav", "gameover.wav"]) {
    const info = probeWav(new Uint8Array(readFileSync(join(gameDir, "assets", sound))));
    assert.ok(info && info.rate === 22050 && info.sampleCount > 0, `${sound} should be a valid WAV`);
  }
});

test("NEON FLUX decompile/recompile roundtrip is canonical and byte-identical", () => {
  const { compiled } = compileGame();
  const decompiled = decompileSb3(compiled.sb3, catalog);
  assert.equal(decompiled.source.targets.length, 15);
  assert.equal(decompiled.assets.size, 43);

  const tempDir = makeTempDir("neon-flux-rt-");
  try {
    writeAssetFiles(tempDir, decompiled.assets);
    const reparsed = parseProjectSource(JSON.stringify(decompiled.source), catalog);
    assert.deepEqual(reparsed.diagnostics, []);
    assert.ok(reparsed.project);
    const recompiled = compileProject(reparsed.project, catalog, { baseDir: tempDir });
    assert.equal(hasErrors(recompiled.diagnostics), false);
    assert.ok(recompiled.projectJson);
    assert.ok(recompiled.sb3);
    assert.deepEqual(recompiled.projectJson, compiled.projectJson);
    assert.deepEqual(recompiled.sb3, compiled.sb3);

    const second = decompileSb3(recompiled.sb3, catalog);
    assert.equal(JSON.stringify(second.source), JSON.stringify(decompiled.source));
  } finally {
    removeDir(tempDir);
  }
});

test("NEON FLUX title, mouse start, gravity flip, particles, and green-flag reset", async () => {
  const session = await loadGame();
  resetToTitle(session);
  assert.equal(gameVar(session, "state"), "title");
  assert.equal(session.target("Screen").visible, true);
  assert.equal(session.target("Screen").currentCostume, 0);
  assert.equal(session.target("Player").visible, false);
  assert.equal(session.target("Score1").visible, false);

  // Click to start (mouse input).
  session.mouseDown(0, 0);
  session.step();
  session.mouseUp(0, 0);
  session.step();
  assert.equal(gameVar(session, "state"), "playing");
  assert.equal(session.target("Player").visible, true);
  assert.equal(session.target("Player").y, -90);
  assert.equal(session.target("Screen").visible, false);

  // Click to flip gravity; the player travels to the ceiling and emits sparks.
  session.mouseDown(120, 10);
  session.step();
  assert.equal(Number(localVar(session, "Player", "gdir")), 1);
  session.mouseUp(120, 10);
  assert.equal(clonesOf(session, "Player").length > 0, true, "flip should emit particle clones");
  session.step(30);
  assert.equal(session.target("Player").y, 90);
  assert.equal(Number(localVar(session, "Player", "vy")), 0);
  assert.equal(session.target("Player").currentCostume, 1); // player_up

  // Green flag restarts from the title and clears clones / HUD.
  session.vm.greenFlag();
  session.step(3);
  assert.equal(gameVar(session, "state"), "title");
  assert.equal(gameVar(session, "score"), "0");
  assert.equal(session.target("Player").visible, false);
  assert.equal(session.target("Player").x, -150);
  assert.equal(session.target("Player").y, -90);
  assert.equal(session.target("Screen").visible, true);
  assert.equal(session.target("Screen").currentCostume, 0);
  assert.equal(session.target("Score1").visible, false);
  assert.equal(clonesOf(session, "Hazard").length, 0);
  assert.equal(clonesOf(session, "Shard").length, 0);
});

test("NEON FLUX keyboard flip collects intro cores, scoring combos and updating HUD", async () => {
  const session = await loadGame();
  resetToTitle(session);
  startByKeyboard(session);
  assert.equal(gameVar(session, "state"), "playing");

  // Flip to the ceiling (keyboard) and wait for the intro shard line.
  session.keyDown("space");
  session.step();
  session.keyUp("space");
  session.step(22);
  assert.equal(session.target("Player").y, 90);

  for (let i = 0; i < 400 && Number(gameVar(session, "shards")) < 3; i++) {
    session.step();
  }
  assert.equal(Number(gameVar(session, "shards")), 3);
  assert.equal(Number(gameVar(session, "score")), 60); // 10 + 20 + 30
  assert.equal(Number(gameVar(session, "combo")), 4);
  assert.equal(Number(gameVar(session, "lives")), 3);
  assert.equal(Number(gameVar(session, "comboTimer")) > 0, true);
  assert.equal(clonesOf(session, "Shard").length > 0, true, "shard shatter particles should exist");

  session.step();
  assert.equal(session.target("Score10k").currentCostume, 0);
  assert.equal(session.target("Score1k").currentCostume, 0);
  assert.equal(session.target("Score100").currentCostume, 0);
  assert.equal(session.target("Score10").currentCostume, 6);
  assert.equal(session.target("Score1").currentCostume, 0);
  assert.equal(session.target("ComboMeter").currentCostume, 3); // combo_4
  assert.equal(session.target("LifeMeter").currentCostume, 3); // lives_3
  const litPips = clonesOf(session, "SyncPips").filter((pip) => pip.currentCostume === 1).length;
  assert.equal(litPips, 3);
});

test("NEON FLUX hazard damage, game over screen, retry, and green-flag restart", async () => {
  const session = await loadGame();
  resetToTitle(session);
  startByKeyboard(session);

  // Stay on the floor and take the intro spike.
  for (let i = 0; i < 800 && Number(gameVar(session, "lives")) === 3; i++) {
    session.step();
  }
  assert.equal(Number(gameVar(session, "lives")), 2);
  assert.equal(Number(gameVar(session, "invuln")) > 0, true);
  assert.equal(Number(gameVar(session, "flash")) > 0, true);
  assert.equal(Number(gameVar(session, "combo")), 1);
  assert.equal(clonesOf(session, "Hazard").length > 0, true);

  for (let i = 0; i < 2000 && gameVar(session, "state") === "playing"; i++) {
    session.step();
  }
  assert.equal(gameVar(session, "state"), "gameover");
  assert.equal(Number(gameVar(session, "lives")), 0);

  session.step(2);
  assert.equal(session.target("Screen").visible, true);
  assert.equal(session.target("Screen").currentCostume, 2); // screen_gameover
  assert.equal(session.target("Player").visible, false);
  assert.equal(session.target("LifeMeter").currentCostume, 0); // lives_0
  assert.equal(session.target("Score1").visible, true);

  // Space retries from the game over screen.
  session.keyDown("space");
  session.step();
  session.keyUp("space");
  session.step(2);
  assert.equal(gameVar(session, "state"), "playing");
  assert.equal(Number(gameVar(session, "score")), 0);
  assert.equal(Number(gameVar(session, "shards")), 0);
  assert.equal(Number(gameVar(session, "lives")), 3);
  assert.equal(Number(gameVar(session, "combo")), 1);
  assert.equal(session.target("Player").visible, true);
  assert.equal(session.target("Player").y, -90);
  assert.equal(session.target("Screen").visible, false);

  // Green flag always returns to the title with clean state.
  session.step(10);
  session.vm.greenFlag();
  session.step(3);
  assert.equal(gameVar(session, "state"), "title");
  assert.equal(gameVar(session, "score"), "0");
  assert.equal(gameVar(session, "lives"), "3");
  assert.equal(session.target("Screen").currentCostume, 0);
  assert.equal(session.target("Screen").visible, true);
  assert.equal(session.target("Player").visible, false);
  assert.equal(clonesOf(session, "Hazard").length, 0);
  assert.equal(clonesOf(session, "Shard").length, 0);
});

/**
 * Tiny keyboard-only autopilot: steer to the lane opposite approaching
 * hazards, otherwise chase the next shard, and flip with a one-frame tap.
 */
function autopilotTick(session: HeadlessSession): void {
  if (gameVar(session, "state") !== "playing") {
    session.step();
    return;
  }
  const player = session.target("Player");
  const px = player.x;
  const speed = Number(gameVar(session, "speed"));
  const lookahead = speed * 36 + 40;
  const hazards = liveClonesOf(session, "Hazard");
  const shards = liveClonesOf(session, "Shard");
  const inWindow = (x: number) => x > px - 35 && x < px + lookahead;
  const floorDanger = hazards.some((h) => inWindow(h.x) && h.y < 0);
  const ceilDanger = hazards.some((h) => inWindow(h.x) && h.y > 0);
  let targetSide: number;
  if (floorDanger && !ceilDanger) targetSide = 1;
  else if (ceilDanger && !floorDanger) targetSide = -1;
  else if (floorDanger && ceilDanger) {
    const nearest = hazards.filter((h) => inWindow(h.x)).sort((a, b) => a.x - b.x)[0]!;
    targetSide = nearest.y < 0 ? 1 : -1;
  } else {
    const upcoming = shards.filter((s) => s.x > px - 20).sort((a, b) => a.x - b.x);
    targetSide = upcoming.length > 0 ? (upcoming[0]!.y > 0 ? 1 : -1) : Number(localVar(session, "Player", "gdir"));
  }
  const gdir = Number(localVar(session, "Player", "gdir"));
  const wantFlip = (targetSide > 0 && gdir < 0) || (targetSide < 0 && gdir > 0);
  if (wantFlip) {
    session.keyDown("space");
    session.step();
    session.keyUp("space");
    // Keep the tap isolated so flipLock resets before the next press.
  } else {
    session.step();
  }
}

test("NEON FLUX can be cleared by keyboard play, celebrates with confetti, and retries", async () => {
  const session = await loadGame();
  resetToTitle(session);
  startByKeyboard(session);

  for (let i = 0; i < 1800 && gameVar(session, "state") === "playing"; i++) {
    autopilotTick(session);
  }
  assert.equal(gameVar(session, "state"), "clear");
  assert.equal(Number(gameVar(session, "shards")) >= 24, true);
  assert.equal(Number(gameVar(session, "score")) >= 1000, true);
  assert.equal(Number(gameVar(session, "combo")), 8);
  assert.equal(Number(gameVar(session, "lives")), 3);

  session.step(2);
  assert.equal(session.target("Screen").visible, true);
  assert.equal(session.target("Screen").currentCostume, 1); // screen_clear
  assert.equal(session.target("Player").visible, false);
  const pips = clonesOf(session, "SyncPips");
  assert.equal(pips.length, 24);
  assert.equal(pips.every((pip) => pip.currentCostume === 1), true);

  // Confetti particle clones appear while the clear screen is shown.
  for (let i = 0; i < 30 && clonesOf(session, "Screen").length === 0; i++) {
    session.step();
  }
  assert.equal(clonesOf(session, "Screen").length > 0, true);

  // Click retry from the clear screen.
  session.mouseDown(0, 0);
  session.step();
  session.mouseUp(0, 0);
  session.step(2);
  assert.equal(gameVar(session, "state"), "playing");
  assert.equal(Number(gameVar(session, "score")), 0);
  assert.equal(Number(gameVar(session, "shards")), 0);
  assert.equal(Number(gameVar(session, "lives")), 3);
  assert.equal(Number(gameVar(session, "combo")), 1);
  assert.equal(session.target("Screen").visible, false);
  assert.equal(session.target("Player").visible, true);
});
