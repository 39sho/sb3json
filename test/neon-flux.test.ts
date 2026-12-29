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
  return {
    parsed,
    compiled: compiled as typeof compiled & { projectJson: SerializedProject; sb3: Uint8Array },
  };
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

function localVarOn(target: AnyTarget, name: string): unknown {
  const entry = Object.values(target.variables).find((v) => v.name === name);
  assert.ok(entry, `local variable ${name} not found on ${target.getName()}`);
  return entry.value;
}

function localVar(session: HeadlessSession, targetName: string, name: string): unknown {
  return localVarOn(session.target(targetName) as unknown as AnyTarget, name);
}

function clonesOf(session: HeadlessSession, spriteName: string): AnyTarget[] {
  return (session.runtime.targets as unknown as AnyTarget[]).filter(
    (t) => t.sprite?.name === spriteName && !t.isOriginal,
  );
}

function liveClonesOf(session: HeadlessSession, spriteName: string): AnyTarget[] {
  return clonesOf(session, spriteName).filter((t) => {
    if (!t.visible) return false;
    const role = Object.values(t.variables).find((v) => v.name === "role");
    return role === undefined || Number(role.value) === 0;
  });
}

function resetToTitle(session: HeadlessSession): void {
  session.vm.greenFlag();
  session.step(3);
}

function enterSelect(session: HeadlessSession): void {
  session.keyDown("space");
  session.step();
  session.keyUp("space");
  session.step(2);
}

function launchSelectedStage(session: HeadlessSession): void {
  session.keyDown("space");
  session.step();
  session.keyUp("space");
  session.step(2);
}

function startStage1(session: HeadlessSession): void {
  resetToTitle(session);
  enterSelect(session);
  launchSelectedStage(session);
}

function decodeBoard(board: number): { r1: number; r2: number; r3: number } {
  return {
    r1: Math.floor(board / 100000000) % 10000,
    r2: Math.floor(board / 10000) % 10000,
    r3: board % 10000,
  };
}

function digitsOf(score: number): number[] {
  const s = score % 10000;
  return [Math.floor(s / 1000) % 10, Math.floor(s / 100) % 10, Math.floor(s / 10) % 10, s % 10];
}

function leaderboardRowDigits(session: HeadlessSession, row: number): number[] {
  const clones = clonesOf(session, "Leaderboard")
    .filter((c) => Number(localVarOn(c, "row")) === row)
    .sort((a, b) => a.x - b.x);
  assert.equal(clones.length, 4);
  // Costumes are digit_0..digit_9, so currentCostume is the displayed digit.
  return clones.map((c) => c.currentCostume);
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
      "Leaderboard",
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
    "submitScore",
  ]);
  // One numeric cloud variable stores the packed top 3 scores.
  const cloudEntry = Object.values(stage.variables).find((v) => v[0] === "cloudBoard");
  assert.deepEqual(cloudEntry, ["cloudBoard", 1000000000000, true]);
  assert.equal(stage.costumes.length, 3);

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
    "prevStage",
    "nextStage",
    "spawnWave",
    "shatter %s",
    "burst %s",
    "fly",
    "shardFly",
    "hazardFly",
    "makeBoard",
    "confetti",
    "floatSpark",
    "makePips",
  ]) {
    assert.equal(allProccodes.has(proccode), true, `missing custom block ${proccode}`);
  }

  // Audio assets are valid WAVs and the BGM is a ~7.5s loop.
  const bgm = probeWav(new Uint8Array(readFileSync(join(gameDir, "assets/bgm.wav"))));
  assert.deepEqual(bgm, { rate: 22050, sampleCount: 165375 });
  for (const sound of [
    "select.wav",
    "flip.wav",
    "collect.wav",
    "hit.wav",
    "start.wav",
    "clear.wav",
    "gameover.wav",
  ]) {
    const info = probeWav(new Uint8Array(readFileSync(join(gameDir, "assets", sound))));
    assert.ok(info && info.rate === 22050 && info.sampleCount > 0, `${sound} should be a valid WAV`);
  }
});

test("NEON FLUX decompile/recompile roundtrip is canonical and byte-identical", () => {
  const { compiled } = compileGame();
  const decompiled = decompileSb3(compiled.sb3, catalog);
  assert.equal(decompiled.source.targets.length, 16);
  assert.equal(decompiled.assets.size, 52);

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

test("NEON FLUX title, mouse start through stage select, gravity flip, particles, and green-flag reset", async () => {
  const session = await loadGame();
  resetToTitle(session);
  assert.equal(gameVar(session, "state"), "title");
  assert.equal(Number(gameVar(session, "stage")), 1);
  assert.equal(session.target("Screen").visible, true);
  assert.equal(session.target("Screen").currentCostume, 0);
  assert.equal(session.target("Player").visible, false);
  assert.equal(session.target("Score1").visible, false);

  // Click title to open the stage select screen.
  session.mouseDown(0, 0);
  session.step();
  session.mouseUp(0, 0);
  session.step(2);
  assert.equal(gameVar(session, "state"), "select");
  assert.equal(session.target("Screen").visible, true);
  assert.equal(session.target("Screen").currentCostume, 1); // screen_select_1
  assert.equal(session.target("Player").visible, false);
  assert.equal(session.target("Score1").visible, false);

  // Click the center card zone to launch the selected stage.
  session.mouseDown(0, 0);
  session.step();
  session.mouseUp(0, 0);
  session.step(2);
  assert.equal(gameVar(session, "state"), "playing");
  assert.equal(session.target("Player").visible, true);
  assert.equal(session.target("Player").y, -90);
  assert.equal(session.target("Screen").visible, false);
  assert.equal(session.target("Score1").visible, true);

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
  assert.equal(Number(gameVar(session, "stage")), 1);
  assert.equal(Number(gameVar(session, "score")), 0);
  assert.equal(session.target("Player").visible, false);
  assert.equal(session.target("Player").x, -150);
  assert.equal(session.target("Player").y, -90);
  assert.equal(session.target("Screen").visible, true);
  assert.equal(session.target("Screen").currentCostume, 0);
  assert.equal(session.target("Score1").visible, false);
  assert.equal(session.target("Stage").currentCostume, 0);
  assert.equal(clonesOf(session, "Hazard").length, 0);
  assert.equal(clonesOf(session, "Shard").length, 0);
  const gridTiles = clonesOf(session, "GridTile");
  assert.equal(gridTiles.length, 2);
  for (const tile of gridTiles) {
    // With rotationCenterX=15 and width 510, Scratch fences x to [-720, 240].
    assert.equal(tile.x <= 240.5 && tile.x >= -720.5, true, `grid tile x=${tile.x} out of fence range`);
  }
});

test("NEON FLUX stage select supports keyboard/mouse and configures each stage", async () => {
  const session = await loadGame();
  resetToTitle(session);
  enterSelect(session);
  assert.equal(gameVar(session, "state"), "select");
  assert.equal(Number(gameVar(session, "stage")), 1);
  assert.equal(Number(gameVar(session, "goal")), 36);
  assert.equal(session.target("Screen").currentCostume, 1);
  assert.equal(session.target("Stage").currentCostume, 0);

  // Arrow keys cycle with wrap-around (left from 1 -> 3, right from 3 -> 1).
  session.keyDown("left arrow");
  session.step();
  session.keyUp("left arrow");
  session.step(2);
  assert.equal(Number(gameVar(session, "stage")), 3);
  assert.equal(session.target("Screen").currentCostume, 3);
  assert.equal(session.target("Stage").currentCostume, 2);

  session.keyDown("right arrow");
  session.step();
  session.keyUp("right arrow");
  session.step(2);
  assert.equal(Number(gameVar(session, "stage")), 1);

  // A / D keys also change stages.
  session.keyDown("d");
  session.step();
  session.keyUp("d");
  session.step(2);
  assert.equal(Number(gameVar(session, "stage")), 2);
  session.keyDown("a");
  session.step();
  session.keyUp("a");
  session.step(2);
  assert.equal(Number(gameVar(session, "stage")), 1);

  // Clicking the screen sides selects; clicking the center launches.
  session.mouseDown(150, 0);
  session.step();
  session.mouseUp(150, 0);
  session.step(2);
  assert.equal(Number(gameVar(session, "stage")), 2);
  assert.equal(session.target("Screen").currentCostume, 2);
  assert.equal(session.target("Stage").currentCostume, 1);

  session.mouseDown(-150, 0);
  session.step();
  session.mouseUp(-150, 0);
  session.step(2);
  assert.equal(Number(gameVar(session, "stage")), 1);

  session.mouseDown(150, 0);
  session.step();
  session.mouseUp(150, 0);
  session.step(2);
  assert.equal(Number(gameVar(session, "stage")), 2);

  launchSelectedStage(session);
  assert.equal(gameVar(session, "state"), "playing");
  assert.equal(Number(gameVar(session, "stage")), 2);
  assert.equal(Number(gameVar(session, "goal")), 44);
  assert.equal(Number(gameVar(session, "baseSpeed")), 4.9);
  assert.equal(Number(gameVar(session, "maxSpeed")), 7.9);
  assert.equal(Number(gameVar(session, "spawnBase")), 64);
  assert.equal(Number(gameVar(session, "minInterval")), 48);
  assert.equal(session.target("Stage").currentCostume, 1);
  assert.equal(session.target("Screen").visible, false);
  assert.equal(session.target("Player").visible, true);

  resetToTitle(session);
  assert.equal(gameVar(session, "state"), "title");
  assert.equal(Number(gameVar(session, "stage")), 1);
  assert.equal(Number(gameVar(session, "goal")), 36);
  assert.equal(session.target("Stage").currentCostume, 0);
});

test("NEON FLUX keyboard flip collects intro cores, scoring combos and updating HUD", async () => {
  const session = await loadGame();
  startStage1(session);
  assert.equal(gameVar(session, "state"), "playing");
  assert.equal(Number(gameVar(session, "goal")), 36);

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
  for (const c of [...clonesOf(session, "Shard"), ...clonesOf(session, "Hazard")]) {
    // Spawning is delay-based from x=230 so no sprite is ever fenced offstage right.
    assert.equal(c.x <= 230.5, true, `clone x=${c.x} should stay inside the fence`);
    assert.equal(c.x >= -245, true, `clone x=${c.x} should be cleaned up at the left edge`);
  }

  session.step();
  assert.equal(session.target("Score10k").currentCostume, 0);
  assert.equal(session.target("Score1k").currentCostume, 0);
  assert.equal(session.target("Score100").currentCostume, 0);
  assert.equal(session.target("Score10").currentCostume, 6);
  assert.equal(session.target("Score1").currentCostume, 0);
  assert.equal(session.target("ComboMeter").currentCostume, 3); // combo_4
  assert.equal(session.target("LifeMeter").currentCostume, 3); // lives_3
  // 3 / 36 cores across 24 pips lights pips 1 and 2.
  const litPips = clonesOf(session, "SyncPips").filter((pip) => pip.currentCostume === 1).length;
  assert.equal(litPips, 2);
});

test("NEON FLUX hazard damage, game over screen, retry, and green-flag restart", async () => {
  const session = await loadGame();
  startStage1(session);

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
  assert.equal(session.target("Screen").currentCostume, 6); // screen_gameover
  assert.equal(session.target("Player").visible, false);
  assert.equal(session.target("LifeMeter").currentCostume, 0); // lives_0
  assert.equal(session.target("Score1").visible, true);
  assert.equal(clonesOf(session, "Leaderboard").every((c) => c.visible), true);

  // Space retries the same stage from the game over screen.
  session.keyDown("space");
  session.step();
  session.keyUp("space");
  session.step(2);
  assert.equal(gameVar(session, "state"), "playing");
  assert.equal(Number(gameVar(session, "stage")), 1);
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
  assert.equal(Number(gameVar(session, "score")), 0);
  assert.equal(Number(gameVar(session, "lives")), 3);
  assert.equal(session.target("Screen").currentCostume, 0);
  assert.equal(session.target("Screen").visible, true);
  assert.equal(session.target("Player").visible, false);
  assert.equal(clonesOf(session, "Hazard").length, 0);
  assert.equal(clonesOf(session, "Shard").length, 0);
});

interface AutopilotState {
  cooldown: number;
  gateDone: boolean;
  gateFlips: number;
}

/**
 * Tiny keyboard-only autopilot. It steers to the lane opposite approaching
 * hazards, chases shards otherwise, and times a single flip through mid-air
 * gates (hazards tagged with hitDX=18).
 */
function autopilotTick(session: HeadlessSession, state: AutopilotState): void {
  if (gameVar(session, "state") !== "playing") {
    session.step();
    return;
  }
  if (state.cooldown > 0) {
    state.cooldown--;
    session.step();
    return;
  }
  const player = session.target("Player");
  const px = player.x;
  const py = player.y;
  const speed = Number(gameVar(session, "speed"));
  const hazards = liveClonesOf(session, "Hazard");
  const shards = liveClonesOf(session, "Shard");

  const tapFlip = () => {
    session.keyDown("space");
    session.step();
    session.keyUp("space");
    state.cooldown = 1;
  };

  // Mid-air gate: time the crossing so the player is near y=0 at x≈px.
  const gateHazards = hazards.filter(
    (h) => Number(localVarOn(h, "hitDX")) === 18 && h.x > px - 35,
  );
  if (gateHazards.length > 0) {
    const gx = Math.min(...gateHazards.map((h) => h.x));
    const dx = gx - px;
    if (dx < speed * 15 + 35) {
      if (!state.gateDone && dx <= 9.6 * speed && dx > -30 && Math.abs(py) > 54) {
        tapFlip();
        state.gateDone = true;
        state.gateFlips++;
        return;
      }
      if (dx < -35) state.gateDone = false;
      session.step();
      return;
    }
  } else {
    state.gateDone = false;
  }

  const normalHazards = hazards.filter((h) => Number(localVarOn(h, "hitDX")) !== 18);
  const lookahead = speed * 36 + 40;
  const inWindow = (x: number) => x > px - 35 && x < px + lookahead;
  const floorDanger = normalHazards.some((h) => inWindow(h.x) && h.y < 0);
  const ceilDanger = normalHazards.some((h) => inWindow(h.x) && h.y > 0);
  let targetSide: number;
  if (floorDanger && !ceilDanger) targetSide = 1;
  else if (ceilDanger && !floorDanger) targetSide = -1;
  else if (floorDanger && ceilDanger) {
    const nearest = normalHazards.filter((h) => inWindow(h.x)).sort((a, b) => a.x - b.x)[0]!;
    targetSide = nearest.y < 0 ? 1 : -1;
  } else {
    const upcoming = shards.filter((s) => s.x > px - 20).sort((a, b) => a.x - b.x);
    targetSide =
      upcoming.length > 0 ? (upcoming[0]!.y > 0 ? 1 : -1) : Number(localVar(session, "Player", "gdir"));
  }
  const gdir = Number(localVar(session, "Player", "gdir"));
  const wantFlip = (targetSide > 0 && gdir < 0) || (targetSide < 0 && gdir > 0);
  if (wantFlip) {
    tapFlip();
    return;
  }
  session.step();
}

function playUntilEnd(session: HeadlessSession, maxFrames: number): AutopilotState {
  const state: AutopilotState = { cooldown: 0, gateDone: false, gateFlips: 0 };
  for (let i = 0; i < maxFrames && gameVar(session, "state") === "playing"; i++) {
    autopilotTick(session, state);
  }
  assert.notEqual(gameVar(session, "state"), "playing", "autopilot should finish the stage");
  return state;
}

test("NEON FLUX stage progression, clear screens, confetti, and cloud top-3 leaderboard", async () => {
  const session = await loadGame();
  startStage1(session);

  // --- Stage 1 ---
  playUntilEnd(session, 1600);
  assert.equal(gameVar(session, "state"), "clear");
  assert.equal(Number(gameVar(session, "stage")), 1);
  assert.equal(Number(gameVar(session, "shards")) >= 36, true);
  const score1 = Number(gameVar(session, "score"));
  assert.equal(score1 >= 1000, true);
  assert.equal(Number(gameVar(session, "combo")), 8);
  assert.equal(Number(gameVar(session, "lives")), 3);

  session.step(3);
  assert.equal(session.target("Screen").visible, true);
  assert.equal(session.target("Screen").currentCostume, 4); // screen_clear
  assert.equal(session.target("Player").visible, false);
  const pips = clonesOf(session, "SyncPips");
  assert.equal(pips.length, 24);
  assert.equal(pips.every((pip) => pip.currentCostume === 1), true);
  for (let i = 0; i < 20 && clonesOf(session, "Screen").length === 0; i++) {
    session.step();
  }
  assert.equal(clonesOf(session, "Screen").length > 0, true, "clear confetti should spawn");
  const board1 = Number(gameVar(session, "cloudBoard"));
  assert.deepEqual(decodeBoard(board1), { r1: score1, r2: 0, r3: 0 });
  const lb = clonesOf(session, "Leaderboard");
  assert.equal(lb.length, 12);
  assert.equal(lb.every((c) => c.visible), true);
  assert.deepEqual(leaderboardRowDigits(session, 0), digitsOf(score1));
  assert.deepEqual(leaderboardRowDigits(session, 1), [0, 0, 0, 0]);

  // Clear -> Space advances to the stage select with Stage 2 highlighted.
  session.keyDown("space");
  session.step();
  session.keyUp("space");
  session.step(2);
  assert.equal(gameVar(session, "state"), "select");
  assert.equal(Number(gameVar(session, "stage")), 2);
  assert.equal(session.target("Screen").currentCostume, 2); // screen_select_2
  assert.equal(session.target("Stage").currentCostume, 1);
  assert.equal(session.target("Player").visible, false);
  assert.equal(session.target("Score1").visible, false);

  // --- Stage 2 ---
  launchSelectedStage(session);
  assert.equal(gameVar(session, "state"), "playing");
  assert.equal(Number(gameVar(session, "goal")), 44);
  assert.equal(Number(gameVar(session, "baseSpeed")), 4.9);
  assert.equal(session.target("Stage").currentCostume, 1);
  playUntilEnd(session, 1800);
  assert.equal(gameVar(session, "state"), "clear");
  assert.equal(Number(gameVar(session, "stage")), 2);
  assert.equal(Number(gameVar(session, "shards")) >= 44, true);
  const score2 = Number(gameVar(session, "score"));
  session.step(3);
  assert.equal(session.target("Screen").currentCostume, 4); // still screen_clear (not final)
  const board2 = Number(gameVar(session, "cloudBoard"));
  const ranks2 = decodeBoard(board2);
  assert.equal(ranks2.r1, Math.max(score1, score2));
  assert.equal(ranks2.r1 >= ranks2.r2, true);
  assert.equal(ranks2.r3, 0);
  assert.equal(board2 > board1, true);

  // --- Stage 3 (final) ---
  session.keyDown("space");
  session.step();
  session.keyUp("space");
  session.step(2);
  assert.equal(gameVar(session, "state"), "select");
  assert.equal(Number(gameVar(session, "stage")), 3);
  assert.equal(session.target("Screen").currentCostume, 3); // screen_select_3
  assert.equal(session.target("Stage").currentCostume, 2);

  launchSelectedStage(session);
  assert.equal(gameVar(session, "state"), "playing");
  assert.equal(Number(gameVar(session, "goal")), 52);
  assert.equal(Number(gameVar(session, "baseSpeed")), 5.4);
  assert.equal(session.target("Stage").currentCostume, 2);
  const stage3Autopilot = playUntilEnd(session, 2200);
  assert.equal(gameVar(session, "state"), "clear");
  assert.equal(Number(gameVar(session, "stage")), 3);
  assert.equal(stage3Autopilot.gateFlips > 0, true, "stage 3 autopilot should cross mid-air gates");
  assert.equal(Number(gameVar(session, "shards")) >= 52, true);
  const score3 = Number(gameVar(session, "score"));
  const best = Math.max(score1, score2, score3);

  session.step(3);
  assert.equal(session.target("Screen").visible, true);
  assert.equal(session.target("Screen").currentCostume, 5); // screen_clear_final
  const board3 = Number(gameVar(session, "cloudBoard"));
  const ranks3 = decodeBoard(board3);
  assert.equal(ranks3.r1, best);
  assert.equal(ranks3.r1 >= ranks3.r2 && ranks3.r2 >= ranks3.r3, true);
  assert.equal(ranks3.r2 > 0, true);
  assert.deepEqual(leaderboardRowDigits(session, 0), digitsOf(best));

  // After the final stage, Space returns to stage select with Stage 3 selected.
  session.keyDown("space");
  session.step();
  session.keyUp("space");
  session.step(2);
  assert.equal(gameVar(session, "state"), "select");
  assert.equal(Number(gameVar(session, "stage")), 3);
  assert.equal(session.target("Screen").currentCostume, 3);
  assert.equal(session.target("Stage").currentCostume, 2);

  // Green flag returns to title; the cloud board is intentionally preserved.
  session.vm.greenFlag();
  session.step(3);
  assert.equal(gameVar(session, "state"), "title");
  assert.equal(Number(gameVar(session, "stage")), 1);
  assert.equal(Number(gameVar(session, "cloudBoard")), board3);
  assert.equal(session.target("Screen").currentCostume, 0);
  assert.equal(session.target("Player").visible, false);
});
