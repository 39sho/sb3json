#!/usr/bin/env node
/**
 * Builds the sb3json source for NEON FLUX.
 *
 * The committed `neon-flux.sb3.json` is the source of truth consumed by the
 * compiler; this script keeps the large block tree maintainable and readable.
 * Run with: node games/neon-flux/tools/build-source.ts
 */
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

type B = Record<string, any>;

const V = (name: string) => ({ var: name });
const op = (name: string, props: Record<string, any> = {}): B => ({ op: name, ...props });

const eq = (a: any, b: any) => op("operator_equals", { OPERAND1: a, OPERAND2: b });
const lt = (a: any, b: any) => op("operator_lt", { OPERAND1: a, OPERAND2: b });
const gt = (a: any, b: any) => op("operator_gt", { OPERAND1: a, OPERAND2: b });
const and = (...xs: any[]) => xs.reduce((a, b) => op("operator_and", { OPERAND1: a, OPERAND2: b }));
const or = (...xs: any[]) => xs.reduce((a, b) => op("operator_or", { OPERAND1: a, OPERAND2: b }));
const not = (x: any) => op("operator_not", { OPERAND: x });
const add = (a: any, b: any) => op("operator_add", { NUM1: a, NUM2: b });
const sub = (a: any, b: any) => op("operator_subtract", { NUM1: a, NUM2: b });
const mul = (a: any, b: any) => op("operator_multiply", { NUM1: a, NUM2: b });
const div = (a: any, b: any) => op("operator_divide", { NUM1: a, NUM2: b });
const mod = (a: any, b: any) => op("operator_mod", { NUM1: a, NUM2: b });
const abs = (x: any) => op("operator_mathop", { NUM: x, OPERATOR: "abs" });
const floor = (x: any) => op("operator_mathop", { NUM: x, OPERATOR: "floor" });
const rand = (a: number, b: number) => op("operator_random", { FROM: a, TO: b });
const key = (k: string) => op("sensing_keypressed", { KEY_OPTION: k });
const mdown = () => op("sensing_mousedown");
const mousex = () => op("sensing_mousex");
const mousey = () => op("sensing_mousey");

const setVar = (name: string, value: any) =>
  op("data_setvariableto", { VARIABLE: V(name), VALUE: value });
const changeVar = (name: string, value: any) =>
  op("data_changevariableby", { VARIABLE: V(name), VALUE: value });
const if_ = (cond: any, ...body: B[]) => op("control_if", { CONDITION: cond, SUBSTACK: body });
const ifElse = (cond: any, thenBody: B[], elseBody: B[]) =>
  op("control_if_else", { CONDITION: cond, SUBSTACK: thenBody, SUBSTACK2: elseBody });
const repeat = (times: any, ...body: B[]) => op("control_repeat", { TIMES: times, SUBSTACK: body });
const forever = (...body: B[]) => op("control_forever", { SUBSTACK: body });
const titleInput = () => or(key("space"), mdown());
const playInput = () => or(key("space"), key("up arrow"), key("down arrow"), mdown());
const dirInput = () => or(key("left arrow"), key("right arrow"), key("a"), key("d"));
const hudVisible = () =>
  or(eq(V("state"), "playing"), eq(V("state"), "clear"), eq(V("state"), "gameover"));

const sayWarp = (proccode: string, argNames: string[] | undefined, body: B[]): B => ({
  op: "procedures_definition",
  PROCCODE: proccode,
  ...(argNames ? { ARG_NAMES: argNames } : {}),
  WARP: true,
  next: body,
});
const defProc = (proccode: string, argNames: string[] | undefined, body: B[]): B => ({
  op: "procedures_definition",
  PROCCODE: proccode,
  ...(argNames ? { ARG_NAMES: argNames } : {}),
  next: body,
});
const callProc = (proccode: string, args?: any[]) => ({
  op: "procedures_call",
  PROCCODE: proccode,
  ...(args ? { ARGS: args } : {}),
});
const arg = (name: string) => op("argument_reporter_string_number", { VALUE: name });

const flag = (...body: B[]): B => ({ op: "event_whenflagclicked", next: body });
const onMsg = (name: string, ...body: B[]): B => ({
  op: "event_whenbroadcastreceived",
  BROADCAST_OPTION: { broadcast: name },
  next: body,
});
const onClone = (...body: B[]): B => ({ op: "control_start_as_clone", next: body });
const bro = (name: string) => op("event_broadcast", { BROADCAST_INPUT: { broadcast: name } });
const broWait = (name: string) => op("event_broadcastandwait", { BROADCAST_INPUT: { broadcast: name } });

const gotoxy = (x: any, y: any) => op("motion_gotoxy", { X: x, Y: y });
const sety = (y: any) => op("motion_sety", { Y: y });
const changex = (dx: any) => op("motion_changexby", { DX: dx });
const changey = (dy: any) => op("motion_changeyby", { DY: dy });
const turnRight = (deg: any) => op("motion_turnright", { DEGREES: deg });
const pointDir = (deg: any) => op("motion_pointindirection", { DIRECTION: deg });
const xpos = () => op("motion_xposition");
const ypos = () => op("motion_yposition");

const show = () => op("looks_show");
const hide = () => op("looks_hide");
const switchCostume = (c: any) => op("looks_switchcostumeto", { COSTUME: c });
const setSize = (s: any) => op("looks_setsizeto", { SIZE: s });
const changeSize = (s: any) => op("looks_changesizeby", { CHANGE: s });
const ghost = (v: any) => op("looks_seteffectto", { EFFECT: "GHOST", VALUE: v });
const front = () => op("looks_gotofrontback", { FRONT_BACK: "front" });
const switchBackdrop = (b: string) => op("looks_switchbackdropto", { BACKDROP: b });
const setRotStyle = (style: string) => op("motion_setrotationstyle", { STYLE: style });

const penClear = () => op("pen_clear");
const penUp = () => op("pen_penUp");
const penDown = () => op("pen_penDown");
const penColor = (hex: string) => op("pen_setPenColorToColor", { COLOR: hex });
const penSize = (s: any) => op("pen_setPenSizeTo", { SIZE: s });
const penParamSet = (param: string, value: any) =>
  op("pen_setPenColorParamTo", { COLOR_PARAM: param, VALUE: value });
const penParamBy = (param: string, value: any) =>
  op("pen_changePenColorParamBy", { COLOR_PARAM: param, VALUE: value });

const sound = (name: string) => op("sound_play", { SOUND_MENU: name });
const stopSounds = () => op("sound_stopallsounds");
const createClone = () => op("control_create_clone_of", { CLONE_OPTION: "_myself_" });
const deleteClone = () => op("control_delete_this_clone");

const costume = (name: string, file: string, cx: number, cy: number) => ({
  name,
  file: `assets/${file}`,
  rotationCenterX: cx,
  rotationCenterY: cy,
});
const soundDecl = (name: string, file: string) => ({ name, file: `assets/${file}` });
const localVar = (name: string, value: any) => ({ name, value });
const cloudVar = (name: string, value: number) => ({ name, value, cloud: true });

// ---------------------------------------------------------------------------
// Stage
// ---------------------------------------------------------------------------

const stageVars = [
  localVar("state", "title"),
  localVar("stage", 1),
  localVar("dirLock", 0),
  localVar("baseSpeed", 4.4),
  localVar("maxSpeed", 7.4),
  localVar("spawnBase", 72),
  localVar("minInterval", 52),
  localVar("score", 0),
  localVar("lives", 3),
  localVar("combo", 1),
  localVar("comboTimer", 0),
  localVar("shards", 0),
  localVar("goal", 36),
  localVar("speed", 4.4),
  localVar("spawnInterval", 72),
  localVar("spawnTimer", 60),
  localVar("spawnIndex", 0),
  localVar("seed", 7919),
  localVar("inputLock", 0),
  localVar("invuln", 0),
  localVar("flash", 0),
  localVar("px", -150),
  localVar("py", -90),
  localVar("spawnX", 0),
  localVar("spawnY", 0),
  localVar("spawnDx", 0),
  localVar("spawnDy", 0),
  localVar("spawnCount", 0),
  localVar("spawnCeil", 0),
  localVar("spawnGate", 0),
  localVar("pattern", 0),
  localVar("bgmTimer", 1),
  localVar("clearFxTimer", 0),
  cloudVar("cloudBoard", 1000000000000),
];

function setSpawn(x: number, y: number, dx: number, dy: number, count: number, ceil: number): B[] {
  return [
    setVar("spawnX", x),
    setVar("spawnY", y),
    setVar("spawnDx", dx),
    setVar("spawnDy", dy),
    setVar("spawnCount", count),
    setVar("spawnCeil", ceil),
  ];
}

const spawnNextBody: B[] = [
  changeVar("spawnIndex", 1),
  if_(
    eq(V("spawnIndex"), 1),
    // Intro 1: a friendly ceiling shard line.
    ...setSpawn(286, 94, 30, 0, 3, 0),
    broWait("spawnShards"),
  ),
  if_(
    eq(V("spawnIndex"), 2),
    // Intro 2: one floor spike with ceiling shards as reward.
    ...setSpawn(304, -83, 0, 0, 1, 0),
    broWait("spawnHazards"),
    ...setSpawn(270, 94, 30, 0, 3, 0),
    broWait("spawnShards"),
  ),
  if_(
    gt(V("spawnIndex"), 2),
    setVar("seed", mod(add(mul(V("seed"), 25173), 13849), 65536)),
    setVar("pattern", mod(floor(div(V("seed"), 8192)), 8)),
    setVar("spawnGate", 0),
    // Stage 1 replaces the mid-air gate (7) with the zigzag (6).
    if_(and(eq(V("stage"), 1), eq(V("pattern"), 7)), setVar("pattern", 6)),
    // Gate only appears once the scroll speed gives a fair mid-air window.
    if_(and(eq(V("pattern"), 7), lt(V("speed"), 6.2)), setVar("pattern", 6)),
    // Pattern 0: floor spikes + ceiling shard wave
    if_(
      eq(V("pattern"), 0),
      ...setSpawn(270, -83, 64, 0, 2, 0),
      if_(gt(V("stage"), 1), changeVar("spawnCount", 1)),
      if_(gt(V("stage"), 2), changeVar("spawnCount", 1)),
      broWait("spawnHazards"),
      ...setSpawn(270, 92, 30, -5, 3, 0),
      if_(gt(V("stage"), 1), changeVar("spawnCount", 1)),
      if_(gt(V("stage"), 2), changeVar("spawnCount", 1)),
      broWait("spawnShards"),
    ),
    // Pattern 1: ceiling spikes + floor shard wave
    if_(
      eq(V("pattern"), 1),
      ...setSpawn(270, 83, 64, 0, 2, 1),
      if_(gt(V("stage"), 1), changeVar("spawnCount", 1)),
      if_(gt(V("stage"), 2), changeVar("spawnCount", 1)),
      broWait("spawnHazards"),
      ...setSpawn(270, -92, 30, 5, 3, 0),
      if_(gt(V("stage"), 1), changeVar("spawnCount", 1)),
      if_(gt(V("stage"), 2), changeVar("spawnCount", 1)),
      broWait("spawnShards"),
    ),
    // Pattern 2: floor row + ceiling shard line
    if_(
      eq(V("pattern"), 2),
      ...setSpawn(260, -83, 54, 0, 3, 0),
      if_(gt(V("stage"), 2), changeVar("spawnCount", 1)),
      broWait("spawnHazards"),
      ...setSpawn(262, 94, 25, 0, 4, 0),
      if_(gt(V("stage"), 1), changeVar("spawnCount", 1)),
      if_(gt(V("stage"), 2), changeVar("spawnCount", 1)),
      broWait("spawnShards"),
    ),
    // Pattern 3: ceiling row + floor shard line
    if_(
      eq(V("pattern"), 3),
      ...setSpawn(260, 83, 54, 0, 3, 1),
      if_(gt(V("stage"), 2), changeVar("spawnCount", 1)),
      broWait("spawnHazards"),
      ...setSpawn(262, -94, 25, 0, 4, 0),
      if_(gt(V("stage"), 1), changeVar("spawnCount", 1)),
      if_(gt(V("stage"), 2), changeVar("spawnCount", 1)),
      broWait("spawnShards"),
    ),
    // Pattern 4: wide floor pair + ceiling shard arc
    if_(
      eq(V("pattern"), 4),
      ...setSpawn(255, -83, 96, 0, 2, 0),
      if_(gt(V("stage"), 2), changeVar("spawnCount", 1)),
      broWait("spawnHazards"),
      ...setSpawn(270, 94, 25, -4, 4, 0),
      if_(gt(V("stage"), 1), changeVar("spawnCount", 1)),
      if_(gt(V("stage"), 2), changeVar("spawnCount", 1)),
      broWait("spawnShards"),
    ),
    // Pattern 5: wide ceiling pair + floor shard arc
    if_(
      eq(V("pattern"), 5),
      ...setSpawn(255, 83, 96, 0, 2, 1),
      if_(gt(V("stage"), 2), changeVar("spawnCount", 1)),
      broWait("spawnHazards"),
      ...setSpawn(270, -94, 25, 4, 4, 0),
      if_(gt(V("stage"), 1), changeVar("spawnCount", 1)),
      if_(gt(V("stage"), 2), changeVar("spawnCount", 1)),
      broWait("spawnShards"),
    ),
    // Pattern 6: zigzag (floor spike then ceiling spike, shards on the safe lane)
    if_(
      eq(V("pattern"), 6),
      ...setSpawn(260, -83, 0, 0, 1, 0),
      broWait("spawnHazards"),
      ...setSpawn(460, 83, 0, 0, 1, 1),
      broWait("spawnHazards"),
      ...setSpawn(270, 92, 32, 0, 2, 0),
      broWait("spawnShards"),
      ...setSpawn(470, -92, 32, 0, 2, 0),
      broWait("spawnShards"),
    ),
    // Pattern 7: gate (floor + ceiling spikes together, center line of shards)
    if_(
      eq(V("pattern"), 7),
      setVar("spawnGate", 1),
      ...setSpawn(340, -83, 0, 0, 1, 0),
      broWait("spawnHazards"),
      ...setSpawn(340, 83, 0, 0, 1, 1),
      broWait("spawnHazards"),
      ...setSpawn(310, 0, 30, 0, 3, 0),
      broWait("spawnShards"),
    ),
  ),
];

const prevStageBody: B[] = [
  changeVar("stage", -1),
  if_(lt(V("stage"), 1), setVar("stage", 3)),
  sound("select"),
];

const nextStageBody: B[] = [
  changeVar("stage", 1),
  if_(gt(V("stage"), 3), setVar("stage", 1)),
  sound("select"),
];

const beginRunBody: B[] = [
  setVar("state", "playing"),
  setVar("score", 0),
  setVar("lives", 3),
  setVar("combo", 1),
  setVar("comboTimer", 0),
  setVar("shards", 0),
  setVar("goal", 36),
  setVar("baseSpeed", 4.4),
  setVar("maxSpeed", 7.4),
  setVar("spawnBase", 72),
  setVar("minInterval", 52),
  switchBackdrop("backdrop_1"),
  if_(
    eq(V("stage"), 2),
    setVar("goal", 44),
    setVar("baseSpeed", 4.9),
    setVar("maxSpeed", 7.9),
    setVar("spawnBase", 64),
    setVar("minInterval", 48),
    switchBackdrop("backdrop_2"),
  ),
  if_(
    eq(V("stage"), 3),
    setVar("goal", 52),
    setVar("baseSpeed", 5.4),
    setVar("maxSpeed", 8.3),
    setVar("spawnBase", 58),
    setVar("minInterval", 45),
    switchBackdrop("backdrop_3"),
  ),
  setVar("speed", V("baseSpeed")),
  setVar("spawnInterval", V("spawnBase")),
  setVar("spawnTimer", 60),
  setVar("spawnIndex", 0),
  setVar("invuln", 0),
  setVar("flash", 0),
  setVar("bgmTimer", 0),
  setVar("clearFxTimer", 0),
  bro("clearField"),
  bro("startRun"),
  sound("start"),
];

const finishClearBody: B[] = [
  setVar("state", "clear"),
  setVar("invuln", 0),
  setVar("flash", 12),
  setVar("inputLock", 1),
  setVar("bgmTimer", 0),
  stopSounds(),
  sound("clear"),
  bro("submitScore"),
];

const finishOverBody: B[] = [
  setVar("state", "gameover"),
  setVar("invuln", 0),
  setVar("inputLock", 1),
  setVar("bgmTimer", 0),
  stopSounds(),
  sound("gameover"),
  bro("submitScore"),
];

const stageInit: B[] = [
  setVar("state", "title"),
  setVar("stage", 1),
  setVar("dirLock", 0),
  setVar("baseSpeed", 4.4),
  setVar("maxSpeed", 7.4),
  setVar("spawnBase", 72),
  setVar("minInterval", 52),
  setVar("score", 0),
  setVar("lives", 3),
  setVar("combo", 1),
  setVar("comboTimer", 0),
  setVar("shards", 0),
  setVar("goal", 36),
  setVar("speed", 4.4),
  setVar("spawnInterval", 72),
  setVar("spawnTimer", 60),
  setVar("spawnIndex", 0),
  setVar("seed", 7919),
  setVar("inputLock", 0),
  setVar("invuln", 0),
  setVar("flash", 0),
  setVar("px", -150),
  setVar("py", -90),
  setVar("spawnX", 0),
  setVar("spawnY", 0),
  setVar("spawnDx", 0),
  setVar("spawnDy", 0),
  setVar("spawnCount", 0),
  setVar("spawnCeil", 0),
  setVar("spawnGate", 0),
  setVar("pattern", 0),
  setVar("bgmTimer", 1),
  setVar("clearFxTimer", 0),
  switchBackdrop("backdrop_1"),
];

const stageMain = flag(
  forever(
    if_(gt(V("flash"), 0), changeVar("flash", -1)),
    if_(not(titleInput()), setVar("inputLock", 0)),
    if_(not(dirInput()), setVar("dirLock", 0)),
    // BGM scheduler (frame based, no timers)
    if_(
      or(eq(V("state"), "playing"), eq(V("state"), "title"), eq(V("state"), "select")),
      changeVar("bgmTimer", -1),
      if_(
        lt(V("bgmTimer"), 1),
        setVar("bgmTimer", 222),
        sound("bgm"),
      ),
    ),
    if_(
      eq(V("state"), "title"),
      setVar("seed", mod(add(mul(V("seed"), 25173), 13849), 65536)),
      if_(
        and(eq(V("inputLock"), 0), titleInput()),
        setVar("inputLock", 1),
        setVar("dirLock", 0),
        setVar("state", "select"),
        sound("select"),
      ),
    ),
    if_(
      eq(V("state"), "select"),
      if_(eq(V("stage"), 1), switchBackdrop("backdrop_1")),
      if_(eq(V("stage"), 2), switchBackdrop("backdrop_2")),
      if_(eq(V("stage"), 3), switchBackdrop("backdrop_3")),
      if_(
        and(dirInput(), eq(V("dirLock"), 0)),
        setVar("dirLock", 1),
        ifElse(
          or(key("left arrow"), key("a")),
          [callProc("prevStage")],
          [callProc("nextStage")],
        ),
      ),
      if_(
        eq(V("inputLock"), 0),
        ifElse(
          mdown(),
          [
            setVar("inputLock", 1),
            ifElse(
              lt(mousex(), -95),
              [callProc("prevStage")],
              [
                ifElse(
                  gt(mousex(), 95),
                  [callProc("nextStage")],
                  [callProc("beginRun")],
                ),
              ],
            ),
          ],
          [if_(key("space"), setVar("inputLock", 1), callProc("beginRun"))],
        ),
      ),
    ),
    if_(
      eq(V("state"), "playing"),
      if_(gt(V("invuln"), 0), changeVar("invuln", -1)),
      if_(
        gt(V("comboTimer"), 0),
        changeVar("comboTimer", -1),
        if_(lt(V("comboTimer"), 1), setVar("combo", 1)),
      ),
      setVar("speed", add(V("baseSpeed"), mul(V("shards"), 0.1))),
      if_(gt(V("speed"), V("maxSpeed")), setVar("speed", V("maxSpeed"))),
      setVar("spawnInterval", sub(V("spawnBase"), mul(V("shards"), 0.5))),
      if_(lt(V("spawnInterval"), V("minInterval")), setVar("spawnInterval", V("minInterval"))),
      if_(gt(V("combo"), 8), setVar("combo", 8)),
      changeVar("spawnTimer", -1),
      if_(lt(V("spawnTimer"), 1), setVar("spawnTimer", V("spawnInterval")), callProc("spawnNext")),
      if_(lt(V("lives"), 1), callProc("finishOver")),
      if_(
        and(not(lt(V("lives"), 1)), not(lt(V("shards"), V("goal")))),
        callProc("finishClear"),
      ),
    ),
    if_(
      eq(V("state"), "clear"),
      if_(
        and(eq(V("inputLock"), 0), titleInput()),
        setVar("inputLock", 1),
        setVar("dirLock", 0),
        setVar("bgmTimer", 0),
        if_(lt(V("stage"), 3), changeVar("stage", 1)),
        setVar("state", "select"),
        sound("select"),
      ),
    ),
    if_(
      eq(V("state"), "gameover"),
      if_(
        and(eq(V("inputLock"), 0), titleInput()),
        setVar("inputLock", 1),
        callProc("beginRun"),
      ),
    ),
  ),
);

const stageTarget = {
  isStage: true,
  name: "Stage",
  variables: stageVars,
  broadcasts: ["clearField", "spawnHazards", "spawnShards", "startRun", "submitScore"],
  costumes: [
    costume("backdrop_1", "backdrop_grid.svg", 240, 180),
    costume("backdrop_2", "backdrop_grid_2.svg", 240, 180),
    costume("backdrop_3", "backdrop_grid_3.svg", 240, 180),
  ],
  sounds: [
    soundDecl("bgm", "bgm.wav"),
    soundDecl("start", "start.wav"),
    soundDecl("select", "select.wav"),
    soundDecl("clear", "clear.wav"),
    soundDecl("gameover", "gameover.wav"),
  ],
  blocks: [
    flag(...stageInit),
    stageMain,
    defProc("prevStage", undefined, prevStageBody),
    defProc("nextStage", undefined, nextStageBody),
    defProc("beginRun", undefined, beginRunBody),
    defProc("finishClear", undefined, finishClearBody),
    defProc("finishOver", undefined, finishOverBody),
    defProc("spawnNext", undefined, spawnNextBody),
  ],
};

// ---------------------------------------------------------------------------
// Player
// ---------------------------------------------------------------------------

const playerTarget = {
  isStage: false,
  name: "Player",
  layerOrder: 4,
  x: -150,
  y: -90,
  visible: false,
  rotationStyle: "don't rotate",
  variables: [
    localVar("vy", 0),
    localVar("gdir", -1),
    localVar("flipLock", 1),
    localVar("pressed", 0),
    localVar("role", 0),
    localVar("pvx", 0),
    localVar("pvy", 0),
    localVar("plife", 0),
    localVar("pghost", 0),
  ],
  costumes: [
    costume("player_down", "player_down.svg", 22, 22),
    costume("player_up", "player_up.svg", 22, 22),
    costume("spark_core", "spark_core.svg", 10, 10),
  ],
  sounds: [soundDecl("flip", "flip.wav")],
  blocks: [
    flag(
      hide(),
      penUp(),
      penClear(),
      setVar("role", 0),
      setVar("vy", 0),
      setVar("gdir", -1),
      setVar("flipLock", 1),
      setVar("pressed", 0),
      gotoxy(-150, -90),
      setVar("px", -150),
      setVar("py", -90),
      switchCostume("player_down"),
      ghost(0),
      setSize(100),
      setRotStyle("don't rotate"),
    ),
    onMsg(
      "startRun",
      penUp(),
      gotoxy(-150, -90),
      setVar("vy", 0),
      setVar("gdir", -1),
      setVar("flipLock", 1),
      setVar("pressed", 0),
      setVar("px", -150),
      setVar("py", -90),
      switchCostume("player_down"),
      setVar("role", 0),
      setSize(100),
      ghost(0),
      show(),
      penClear(),
      penColor("#22e6ff"),
      penSize(3),
      penParamSet("transparency", 28),
      penDown(),
    ),
    flag(
      forever(
        ifElse(
          eq(V("state"), "playing"),
          [
            setVar("pressed", 0),
            if_(playInput(), setVar("pressed", 1)),
            ifElse(
              eq(V("pressed"), 1),
              [
                if_(
                  eq(V("flipLock"), 0),
                  setVar("flipLock", 1),
                  penClear(),
                  setVar("gdir", sub(0, V("gdir"))),
                  setVar("vy", mul(V("gdir"), 3.6)),
                  ifElse(
                    gt(V("gdir"), 0),
                    [switchCostume("player_up")],
                    [switchCostume("player_down")],
                  ),
                  sound("flip"),
                  callProc("burst %s", [3]),
                ),
              ],
              [setVar("flipLock", 0)],
            ),
            changeVar("vy", mul(V("gdir"), 1.15)),
            if_(gt(V("vy"), 13), setVar("vy", 13)),
            if_(lt(V("vy"), -13), setVar("vy", -13)),
            changey(V("vy")),
            if_(lt(ypos(), -90), sety(-90), setVar("vy", 0)),
            if_(gt(ypos(), 90), sety(90), setVar("vy", 0)),
            setVar("px", xpos()),
            setVar("py", ypos()),
            penParamBy("color", add(1.8, mul(V("combo"), 0.2))),
            penSize(add(2.5, mul(V("combo"), 0.25))),
            ifElse(
              gt(V("invuln"), 0),
              [ifElse(gt(mod(V("invuln"), 6), 2), [ghost(65)], [ghost(15)])],
              [ghost(0)],
            ),
          ],
          [penUp(), hide(), ghost(0)],
        ),
      ),
    ),
    onMsg("clearField", deleteClone()),
    onClone(
      if_(
        eq(V("role"), 1),
        switchCostume("spark_core"),
        setVar("pghost", 0),
        ghost(0),
        callProc("fly"),
        deleteClone(),
      ),
    ),
    sayWarp("burst %s", ["n"], [
      setVar("role", 1),
      repeat(
        arg("n"),
        setVar("pvx", rand(-3.5, 3.5)),
        setVar("pvy", rand(-3.5, 3.5)),
        setVar("plife", rand(8, 14)),
        createClone(),
      ),
      setVar("role", 0),
    ]),
    defProc("fly", undefined, [
      repeat(
        V("plife"),
        changex(V("pvx")),
        changey(V("pvy")),
        setVar("pvy", sub(mul(V("pvy"), 0.95), 0.16)),
        setVar("pvx", mul(V("pvx"), 0.96)),
        changeSize(-5),
        setVar("pghost", add(V("pghost"), 7)),
        ghost(V("pghost")),
      ),
    ]),
  ],
};

// ---------------------------------------------------------------------------
// Shard
// ---------------------------------------------------------------------------

const particleFly = (ghostVar: string): B[] => [
  repeat(
    V("plife"),
    changex(V("pvx")),
    changey(V("pvy")),
    setVar("pvy", sub(mul(V("pvy"), 0.96), 0.18)),
    setVar("pvx", mul(V("pvx"), 0.94)),
    changeSize(-5),
    setVar(ghostVar, add(V(ghostVar), 7)),
    ghost(V(ghostVar)),
    turnRight(8),
  ),
];

const shardTarget = {
  isStage: false,
  name: "Shard",
  layerOrder: 2,
  x: 250,
  y: 200,
  visible: false,
  variables: [
    localVar("isClone", 0),
    localVar("role", 0),
    localVar("sx", 0),
    localVar("sy", 0),
    localVar("delay", 0),
    localVar("i", 0),
    localVar("pvx", 0),
    localVar("pvy", 0),
    localVar("plife", 0),
    localVar("pghost", 0),
  ],
  costumes: [costume("shard_core", "shard_core.svg", 16, 16)],
  sounds: [soundDecl("collect", "collect.wav")],
  blocks: [
    flag(
      hide(),
      setVar("isClone", 0),
      setVar("role", 0),
      setSize(100),
      ghost(0),
      pointDir(0),
    ),
    onMsg("clearField", deleteClone()),
    onMsg("spawnShards", if_(eq(V("isClone"), 0), callProc("spawnWave"))),
    onClone(
      setVar("isClone", 1),
      ifElse(
        eq(V("role"), 1),
        [
          setVar("pghost", 0),
          ghost(0),
          callProc("shardFly"),
          deleteClone(),
        ],
        [
          gotoxy(V("sx"), V("sy")),
          pointDir(0),
          setSize(100),
          ghost(0),
          hide(),
          repeat(V("delay"), changeVar("delay", -1)),
          show(),
          forever(
            ifElse(
              eq(V("state"), "playing"),
              [
                changex(sub(0, V("speed"))),
                turnRight(6),
                ifElse(
                  not(gt(xpos(), -236)),
                  [deleteClone()],
                  [
                    if_(
                      and(
                        lt(abs(sub(xpos(), V("px"))), 32),
                        lt(abs(sub(ypos(), V("py"))), 32),
                      ),
                      changeVar("score", mul(V("combo"), 10)),
                      changeVar("shards", 1),
                      if_(lt(V("combo"), 8), changeVar("combo", 1)),
                      setVar("comboTimer", 104),
                      sound("collect"),
                      setSize(70),
                      callProc("shatter %s", [5]),
                      deleteClone(),
                    ),
                  ],
                ),
              ],
              [deleteClone()],
            ),
          ),
        ],
      ),
    ),
    sayWarp("spawnWave", undefined, [
      setVar("i", 0),
      repeat(
        V("spawnCount"),
        setVar("sx", add(V("spawnX"), mul(V("i"), V("spawnDx")))),
        setVar("sy", add(V("spawnY"), mul(V("i"), V("spawnDy")))),
        ifElse(
          gt(V("sx"), 230),
          [setVar("delay", floor(div(sub(V("sx"), 230), V("speed"))))],
          [setVar("delay", 0)],
        ),
        setVar("sx", 230),
        createClone(),
        changeVar("i", 1),
      ),
    ]),
    sayWarp("shatter %s", ["n"], [
      setVar("role", 1),
      repeat(
        arg("n"),
        setVar("pvx", rand(-4.5, 4.5)),
        setVar("pvy", rand(-2, 5.5)),
        setVar("plife", rand(10, 17)),
        createClone(),
      ),
      setVar("role", 0),
    ]),
    defProc("shardFly", undefined, particleFly("pghost")),
  ],
};

// ---------------------------------------------------------------------------
// Hazard
// ---------------------------------------------------------------------------

const hazardTarget = {
  isStage: false,
  name: "Hazard",
  layerOrder: 3,
  x: 250,
  y: -150,
  visible: false,
  variables: [
    localVar("isClone", 0),
    localVar("role", 0),
    localVar("sx", 0),
    localVar("sy", 0),
    localVar("delay", 0),
    localVar("hitDX", 30),
    localVar("side", -1),
    localVar("i", 0),
    localVar("pvx", 0),
    localVar("pvy", 0),
    localVar("plife", 0),
    localVar("pghost", 0),
  ],
  costumes: [
    costume("hazard_floor", "hazard_floor.svg", 19, 28),
    costume("hazard_ceiling", "hazard_ceiling.svg", 19, 28),
  ],
  sounds: [soundDecl("hit", "hit.wav")],
  blocks: [
    flag(hide(), setVar("isClone", 0), setVar("role", 0), setVar("hitDX", 30), setSize(100), ghost(0)),
    onMsg("clearField", deleteClone()),
    onMsg("spawnHazards", if_(eq(V("isClone"), 0), callProc("spawnWave"))),
    onClone(
      setVar("isClone", 1),
      ifElse(
        eq(V("role"), 1),
        [
          setVar("pghost", 0),
          ghost(0),
          callProc("hazardFly"),
          deleteClone(),
        ],
        [
          gotoxy(V("sx"), V("sy")),
          setSize(100),
          ghost(0),
          hide(),
          repeat(V("delay"), changeVar("delay", -1)),
          show(),
          forever(
            ifElse(
              eq(V("state"), "playing"),
              [
                changex(sub(0, V("speed"))),
                ifElse(
                  not(gt(xpos(), -240)),
                  [deleteClone()],
                  [
                    ifElse(
                      lt(V("side"), 0),
                      [
                        if_(
                          and(
                            lt(V("invuln"), 1),
                            lt(abs(sub(xpos(), V("px"))), V("hitDX")),
                            lt(V("py"), -54),
                          ),
                          setVar("invuln", 80),
                          changeVar("lives", -1),
                          setVar("combo", 1),
                          setVar("comboTimer", 0),
                          setVar("flash", 12),
                          sound("hit"),
                          setSize(75),
                          callProc("shatter %s", [4]),
                          deleteClone(),
                        ),
                      ],
                      [
                        if_(
                          and(
                            lt(V("invuln"), 1),
                            lt(abs(sub(xpos(), V("px"))), V("hitDX")),
                            gt(V("py"), 54),
                          ),
                          setVar("invuln", 80),
                          changeVar("lives", -1),
                          setVar("combo", 1),
                          setVar("comboTimer", 0),
                          setVar("flash", 12),
                          sound("hit"),
                          setSize(75),
                          callProc("shatter %s", [4]),
                          deleteClone(),
                        ),
                      ],
                    ),
                  ],
                ),
              ],
              [deleteClone()],
            ),
          ),
        ],
      ),
    ),
    sayWarp("spawnWave", undefined, [
      setVar("i", 0),
      ifElse(eq(V("spawnGate"), 1), [setVar("hitDX", 18)], [setVar("hitDX", 30)]),
      repeat(
        V("spawnCount"),
        setVar("sx", add(V("spawnX"), mul(V("i"), V("spawnDx")))),
        setVar("sy", add(V("spawnY"), mul(V("i"), V("spawnDy")))),
        ifElse(
          gt(V("sx"), 230),
          [setVar("delay", floor(div(sub(V("sx"), 230), V("speed"))))],
          [setVar("delay", 0)],
        ),
        setVar("sx", 230),
        ifElse(
          eq(V("spawnCeil"), 1),
          [setVar("side", 1), switchCostume("hazard_ceiling")],
          [setVar("side", -1), switchCostume("hazard_floor")],
        ),
        createClone(),
        changeVar("i", 1),
      ),
    ]),
    sayWarp("shatter %s", ["n"], [
      setVar("role", 1),
      repeat(
        arg("n"),
        setVar("pvx", rand(-4, 4)),
        setVar("pvy", rand(-2, 5)),
        setVar("plife", rand(10, 16)),
        createClone(),
      ),
      setVar("role", 0),
    ]),
    defProc("hazardFly", undefined, particleFly("pghost")),
  ],
};

// ---------------------------------------------------------------------------
// GridTile
// ---------------------------------------------------------------------------

const gridTileTarget = {
  isStage: false,
  name: "GridTile",
  layerOrder: 1,
  x: 0,
  y: 0,
  visible: false,
  rotationStyle: "don't rotate",
  variables: [localVar("tileOffset", 0)],
  costumes: [
    costume("grid_1", "grid_tile.svg", 15, 110),
    costume("grid_2", "grid_tile_2.svg", 15, 110),
    costume("grid_3", "grid_tile_3.svg", 15, 110),
  ],
  blocks: [
    flag(
      hide(),
      setVar("tileOffset", -240),
      createClone(),
      setVar("tileOffset", 240),
      createClone(),
      hide(),
    ),
    onClone(
      gotoxy(V("tileOffset"), 0),
      show(),
      forever(
        switchCostume(V("stage")),
        ifElse(
          eq(V("state"), "playing"),
          [changex(sub(0, V("speed")))],
          [changex(-0.9)],
        ),
        if_(not(gt(xpos(), -720)), changex(960)),
      ),
    ),
  ],
};

// ---------------------------------------------------------------------------
// Screen (title / clear / gameover overlays + clear confetti)
// ---------------------------------------------------------------------------

const screenFly: B[] = [
  repeat(
    V("plife"),
    changex(V("pvx")),
    changey(V("pvy")),
    setVar("pvy", sub(mul(V("pvy"), 0.98), 0.08)),
    setVar("pvx", mul(V("pvx"), 0.98)),
    changeSize(-2),
    setVar("pghost", add(V("pghost"), 5)),
    ghost(V("pghost")),
    turnRight(6),
  ),
];

const screenTarget = {
  isStage: false,
  name: "Screen",
  layerOrder: 14,
  x: 0,
  y: 0,
  visible: true,
  rotationStyle: "don't rotate",
  currentCostume: 0,
  variables: [
    localVar("role", 0),
    localVar("sx", 0),
    localVar("sy", 0),
    localVar("pvx", 0),
    localVar("pvy", 0),
    localVar("plife", 0),
    localVar("pghost", 0),
    localVar("fxTimer", 8),
  ],
  costumes: [
    costume("screen_title", "screen_title.svg", 240, 180),
    costume("screen_select_1", "screen_select_1.svg", 240, 180),
    costume("screen_select_2", "screen_select_2.svg", 240, 180),
    costume("screen_select_3", "screen_select_3.svg", 240, 180),
    costume("screen_clear", "screen_clear.svg", 240, 180),
    costume("screen_clear_final", "screen_clear_final.svg", 240, 180),
    costume("screen_gameover", "screen_gameover.svg", 240, 180),
    costume("spark_core", "spark_core.svg", 10, 10),
  ],
  blocks: [
    flag(
      gotoxy(0, 0),
      setVar("role", 0),
      setVar("fxTimer", 8),
      switchCostume("screen_title"),
      show(),
      front(),
    ),
    flag(
      forever(
        if_(eq(V("state"), "title"), switchCostume("screen_title"), show(), front()),
        if_(
          eq(V("state"), "select"),
          ifElse(
            eq(V("stage"), 1),
            [switchCostume("screen_select_1")],
            [
              ifElse(
                eq(V("stage"), 2),
                [switchCostume("screen_select_2")],
                [switchCostume("screen_select_3")],
              ),
            ],
          ),
          show(),
          front(),
        ),
        if_(
          eq(V("state"), "clear"),
          ifElse(
            lt(V("stage"), 3),
            [switchCostume("screen_clear")],
            [switchCostume("screen_clear_final")],
          ),
          show(),
          front(),
          changeVar("fxTimer", -1),
          if_(lt(V("fxTimer"), 1), setVar("fxTimer", 9), callProc("confetti")),
        ),
        if_(eq(V("state"), "gameover"), switchCostume("screen_gameover"), show(), front()),
        if_(eq(V("state"), "playing"), hide()),
      ),
    ),
    onMsg("clearField", deleteClone()),
    onClone(
      ifElse(
        eq(V("role"), 1),
        [
          gotoxy(V("sx"), V("sy")),
          switchCostume("spark_core"),
          setSize(rand(55, 95)),
          setVar("pghost", 0),
          ghost(0),
          callProc("floatSpark"),
          deleteClone(),
        ],
        [deleteClone()],
      ),
    ),
    sayWarp("confetti", undefined, [
      setVar("role", 1),
      repeat(
        5,
        setVar("sx", rand(-220, 220)),
        setVar("sy", rand(-110, 120)),
        setVar("pvx", rand(-2.4, 2.4)),
        setVar("pvy", rand(-2.2, 2.2)),
        setVar("plife", rand(14, 22)),
        createClone(),
      ),
      setVar("role", 0),
    ]),
    defProc("floatSpark", undefined, screenFly),
  ],
};

// ---------------------------------------------------------------------------
// Leaderboard (cloud top 3, packed into one numeric cloud variable)
// ---------------------------------------------------------------------------

const leaderboardTarget = {
  isStage: false,
  name: "Leaderboard",
  layerOrder: 15,
  x: 0,
  y: 0,
  visible: false,
  rotationStyle: "don't rotate",
  variables: [
    localVar("isClone", 0),
    localVar("idx", 0),
    localVar("row", 0),
    localVar("col", 0),
    localVar("v", 0),
    localVar("place", 1),
    localVar("d", 0),
    localVar("board", 1000000000000),
    localVar("r1", 0),
    localVar("r2", 0),
    localVar("r3", 0),
    localVar("s", 0),
  ],
  costumes: Array.from({ length: 10 }, (_, digit) =>
    costume(String(digit), `digit_${digit}.svg`, 13, 18),
  ),
  blocks: [
    flag(hide(), setVar("isClone", 0), callProc("makeBoard"), hide()),
    onMsg(
      "submitScore",
      if_(
        eq(V("isClone"), 0),
        setVar("s", V("score")),
        setVar("board", V("cloudBoard")),
        setVar("r1", floor(mod(div(V("board"), 100000000), 10000))),
        setVar("r2", floor(mod(div(V("board"), 10000), 10000))),
        setVar("r3", mod(V("board"), 10000)),
        if_(
          and(gt(V("s"), V("r3")), lt(V("s"), 10000)),
          ifElse(
            gt(V("s"), V("r1")),
            [setVar("r3", V("r2")), setVar("r2", V("r1")), setVar("r1", V("s"))],
            [
              ifElse(
                gt(V("s"), V("r2")),
                [setVar("r3", V("r2")), setVar("r2", V("s"))],
                [setVar("r3", V("s"))],
              ),
            ],
          ),
          setVar(
            "cloudBoard",
            add(
              1000000000000,
              add(mul(V("r1"), 100000000), add(mul(V("r2"), 10000), V("r3"))),
            ),
          ),
        ),
      ),
    ),
    onClone(
      setVar("isClone", 1),
      setVar("row", floor(div(V("idx"), 4))),
      setVar("col", mod(V("idx"), 4)),
      setVar(
        "place",
        // col 0..3 -> 1000, 100, 10, 1
        {
          op: "operator_mathop",
          NUM: V("col"),
          OPERATOR: "10 ^",
        },
      ),
      setVar("place", floor(div(1000, V("place")))),
      gotoxy(mul(V("col"), 18), sub(-1, mul(V("row"), 22))),
      setSize(60),
      ghost(0),
      forever(
        ifElse(
          or(eq(V("state"), "clear"), eq(V("state"), "gameover")),
          [
            if_(
              eq(V("row"), 0),
              setVar("v", floor(mod(div(V("cloudBoard"), 100000000), 10000))),
            ),
            if_(
              eq(V("row"), 1),
              setVar("v", floor(mod(div(V("cloudBoard"), 10000), 10000))),
            ),
            if_(
              eq(V("row"), 2),
              setVar("v", mod(V("cloudBoard"), 10000)),
            ),
            setVar("d", add(mod(floor(div(V("v"), V("place"))), 10), 1)),
            switchCostume(V("d")),
            show(),
          ],
          [hide()],
        ),
      ),
    ),
    sayWarp("makeBoard", undefined, [
      setVar("idx", 0),
      repeat(12, createClone(), changeVar("idx", 1)),
      setVar("idx", 0),
    ]),
  ],
};

// ---------------------------------------------------------------------------
// Flash
// ---------------------------------------------------------------------------

const flashTarget = {
  isStage: false,
  name: "Flash",
  layerOrder: 5,
  x: 0,
  y: 0,
  visible: false,
  rotationStyle: "don't rotate",
  costumes: [costume("flash_white", "flash_white.svg", 240, 180)],
  blocks: [
    flag(
      hide(),
      gotoxy(0, 0),
      forever(
        ifElse(
          gt(V("flash"), 0),
          [show(), ghost(sub(100, mul(V("flash"), 4)))],
          [hide()],
        ),
      ),
    ),
  ],
};

// ---------------------------------------------------------------------------
// HUD: SyncPips, LifeMeter, ComboMeter, score digits
// ---------------------------------------------------------------------------

const syncPipsTarget = {
  isStage: false,
  name: "SyncPips",
  layerOrder: 6,
  x: -300,
  y: -250,
  visible: false,
  rotationStyle: "don't rotate",
  variables: [localVar("idx", 1)],
  costumes: [
    costume("pip_dim", "pip_dim.svg", 6, 7),
    costume("pip_lit", "pip_lit.svg", 6, 7),
  ],
  blocks: [
    flag(hide(), callProc("makePips"), hide()),
    onClone(
      gotoxy(add(-184, mul(sub(V("idx"), 1), 16)), -152),
      ghost(0),
      setSize(100),
      forever(
        ifElse(
          hudVisible(),
          [
            ifElse(
              not(lt(mul(V("shards"), 24), mul(V("idx"), V("goal")))),
              [switchCostume("pip_lit")],
              [switchCostume("pip_dim")],
            ),
            show(),
          ],
          [hide()],
        ),
      ),
    ),
    sayWarp("makePips", undefined, [
      setVar("idx", 1),
      repeat(24, createClone(), changeVar("idx", 1)),
      setVar("idx", 1),
    ]),
  ],
};

const lifeMeterTarget = {
  isStage: false,
  name: "LifeMeter",
  layerOrder: 7,
  x: 188,
  y: 143,
  visible: false,
  rotationStyle: "don't rotate",
  costumes: [
    costume("lives_0", "lives_0.svg", 38, 11),
    costume("lives_1", "lives_1.svg", 38, 11),
    costume("lives_2", "lives_2.svg", 38, 11),
    costume("lives_3", "lives_3.svg", 38, 11),
  ],
  blocks: [
    flag(
      forever(
        ifElse(
          hudVisible(),
          [switchCostume(add(V("lives"), 1)), show()],
          [hide()],
        ),
      ),
    ),
  ],
};

const comboMeterTarget = {
  isStage: false,
  name: "ComboMeter",
  layerOrder: 8,
  x: 55,
  y: 143,
  visible: false,
  rotationStyle: "don't rotate",
  costumes: Array.from({ length: 8 }, (_, i) =>
    costume(`combo_${i + 1}`, `combo_${i + 1}.svg`, 37, 20),
  ),
  blocks: [
    flag(
      forever(
        ifElse(
          hudVisible(),
          [
            switchCostume(V("combo")),
            setSize(add(100, mul(sub(V("combo"), 1), 3))),
            show(),
          ],
          [hide()],
        ),
      ),
    ),
  ],
};

const scorePlaces = [10000, 1000, 100, 10, 1];
const scoreDigitTargets = scorePlaces.map((place, index) => ({
  isStage: false,
  name: ["Score10k", "Score1k", "Score100", "Score10", "Score1"][index]!,
  layerOrder: 9 + index,
  x: -206 + index * 25,
  y: 143,
  visible: false,
  rotationStyle: "don't rotate",
  variables: [localVar("d", 0)],
  costumes: Array.from({ length: 10 }, (_, digit) =>
    costume(String(digit), `digit_${digit}.svg`, 13, 18),
  ),
  blocks: [
    flag(
      setVar("d", 0),
      forever(
        ifElse(
          hudVisible(),
          [
            setVar("d", add(mod(floor(div(V("score"), place)), 10), 1)),
            switchCostume(V("d")),
            show(),
          ],
          [hide()],
        ),
      ),
    ),
  ],
}));

// ---------------------------------------------------------------------------
// Assemble project
// ---------------------------------------------------------------------------

const project = {
  sb3json: 1,
  extensions: ["pen"],
  targets: [
    stageTarget,
    playerTarget,
    shardTarget,
    hazardTarget,
    gridTileTarget,
    screenTarget,
    leaderboardTarget,
    flashTarget,
    syncPipsTarget,
    lifeMeterTarget,
    comboMeterTarget,
    ...scoreDigitTargets,
  ],
};

const outPath = fileURLToPath(new URL("../neon-flux.sb3.json", import.meta.url));
writeFileSync(outPath, JSON.stringify(project, null, 2) + "\n");
console.log(`Wrote ${outPath}`);
