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

// ---------------------------------------------------------------------------
// Stage
// ---------------------------------------------------------------------------

const stageVars = [
  localVar("state", "title"),
  localVar("score", 0),
  localVar("lives", 3),
  localVar("combo", 1),
  localVar("comboTimer", 0),
  localVar("shards", 0),
  localVar("goal", 24),
  localVar("speed", 4.1),
  localVar("spawnInterval", 82),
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
  localVar("pattern", 0),
  localVar("bgmTimer", 1),
  localVar("clearFxTimer", 0),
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
    setVar("pattern", mod(floor(div(V("seed"), 8192)), 6)),
    // Pattern 0: floor spikes + ceiling shard wave
    if_(
      eq(V("pattern"), 0),
      ...setSpawn(285, -83, 65, 0, 2, 0),
      broWait("spawnHazards"),
      ...setSpawn(282, 92, 30, -5, 3, 0),
      broWait("spawnShards"),
    ),
    // Pattern 1: ceiling spikes + floor shard wave
    if_(
      eq(V("pattern"), 1),
      ...setSpawn(285, 83, 65, 0, 2, 1),
      broWait("spawnHazards"),
      ...setSpawn(282, -92, 30, 5, 3, 0),
      broWait("spawnShards"),
    ),
    // Pattern 2: floor triple + ceiling shard line
    if_(
      eq(V("pattern"), 2),
      ...setSpawn(270, -83, 62, 0, 3, 0),
      broWait("spawnHazards"),
      ...setSpawn(270, 94, 26, 0, 4, 0),
      broWait("spawnShards"),
    ),
    // Pattern 3: ceiling triple + floor shard line
    if_(
      eq(V("pattern"), 3),
      ...setSpawn(270, 83, 62, 0, 3, 1),
      broWait("spawnHazards"),
      ...setSpawn(270, -94, 26, 0, 4, 0),
      broWait("spawnShards"),
    ),
    // Pattern 4: wide floor pair + ceiling shard arc
    if_(
      eq(V("pattern"), 4),
      ...setSpawn(268, -83, 112, 0, 2, 0),
      broWait("spawnHazards"),
      ...setSpawn(284, 94, 26, -4, 4, 0),
      broWait("spawnShards"),
    ),
    // Pattern 5: wide ceiling pair + floor shard arc
    if_(
      eq(V("pattern"), 5),
      ...setSpawn(268, 83, 112, 0, 2, 1),
      broWait("spawnHazards"),
      ...setSpawn(284, -94, 26, 4, 4, 0),
      broWait("spawnShards"),
    ),
  ),
];

const beginRunBody: B[] = [
  setVar("state", "playing"),
  setVar("score", 0),
  setVar("lives", 3),
  setVar("combo", 1),
  setVar("comboTimer", 0),
  setVar("shards", 0),
  setVar("speed", 4.1),
  setVar("spawnInterval", 82),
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
];

const finishOverBody: B[] = [
  setVar("state", "gameover"),
  setVar("invuln", 0),
  setVar("inputLock", 1),
  setVar("bgmTimer", 0),
  stopSounds(),
  sound("gameover"),
];

const stageInit: B[] = [
  setVar("state", "title"),
  setVar("score", 0),
  setVar("lives", 3),
  setVar("combo", 1),
  setVar("comboTimer", 0),
  setVar("shards", 0),
  setVar("goal", 24),
  setVar("speed", 4.1),
  setVar("spawnInterval", 82),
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
  setVar("pattern", 0),
  setVar("bgmTimer", 1),
  setVar("clearFxTimer", 0),
];

const stageMain = flag(
  forever(
    if_(gt(V("flash"), 0), changeVar("flash", -1)),
    if_(not(titleInput()), setVar("inputLock", 0)),
    // BGM scheduler (frame based, no timers)
    if_(
      or(eq(V("state"), "playing"), eq(V("state"), "title")),
      changeVar("bgmTimer", -1),
      if_(
        lt(V("bgmTimer"), 1),
        setVar("bgmTimer", 222),
        sound("bgm"),
      ),
    ),
    ifElse(
      eq(V("state"), "title"),
      [
        setVar("seed", mod(add(mul(V("seed"), 25173), 13849), 65536)),
        if_(
          and(eq(V("inputLock"), 0), titleInput()),
          setVar("inputLock", 1),
          callProc("beginRun"),
        ),
      ],
      [
        if_(
          eq(V("state"), "playing"),
          if_(gt(V("invuln"), 0), changeVar("invuln", -1)),
          if_(
            gt(V("comboTimer"), 0),
            changeVar("comboTimer", -1),
            if_(lt(V("comboTimer"), 1), setVar("combo", 1)),
          ),
          setVar("speed", add(4.1, mul(V("shards"), 0.13))),
          if_(gt(V("speed"), 7.5), setVar("speed", 7.5)),
          setVar("spawnInterval", sub(82, V("shards"))),
          if_(lt(V("spawnInterval"), 52), setVar("spawnInterval", 52)),
          if_(gt(V("combo"), 8), setVar("combo", 8)),
          changeVar("spawnTimer", -1),
          if_(lt(V("spawnTimer"), 1), setVar("spawnTimer", V("spawnInterval")), callProc("spawnNext")),
          if_(
            lt(V("lives"), 1),
            callProc("finishOver"),
          ),
          if_(
            and(not(lt(V("lives"), 1)), not(lt(V("shards"), V("goal")))),
            callProc("finishClear"),
          ),
        ),
        if_(
          or(eq(V("state"), "clear"), eq(V("state"), "gameover")),
          if_(
            and(eq(V("inputLock"), 0), titleInput()),
            setVar("inputLock", 1),
            callProc("beginRun"),
          ),
        ),
      ],
    ),
  ),
);

const stageTarget = {
  isStage: true,
  name: "Stage",
  variables: stageVars,
  broadcasts: ["clearField", "spawnHazards", "spawnShards", "startRun"],
  costumes: [costume("backdrop_grid", "backdrop_grid.svg", 240, 180)],
  sounds: [
    soundDecl("bgm", "bgm.wav"),
    soundDecl("start", "start.wav"),
    soundDecl("clear", "clear.wav"),
    soundDecl("gameover", "gameover.wav"),
  ],
  blocks: [
    flag(...stageInit),
    stageMain,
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
      penSize(4),
      penParamSet("transparency", 12),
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
            penParamBy("color", add(2.2, mul(V("combo"), 0.25))),
            penSize(add(4, mul(V("combo"), 0.35))),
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
          show(),
          pointDir(0),
          setSize(100),
          ghost(0),
          forever(
            ifElse(
              eq(V("state"), "playing"),
              [
                changex(sub(0, V("speed"))),
                turnRight(6),
                ifElse(
                  lt(xpos(), -250),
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
    flag(hide(), setVar("isClone", 0), setVar("role", 0), setSize(100), ghost(0)),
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
          show(),
          setSize(100),
          ghost(0),
          forever(
            ifElse(
              eq(V("state"), "playing"),
              [
                changex(sub(0, V("speed"))),
                ifElse(
                  lt(xpos(), -245),
                  [deleteClone()],
                  [
                    ifElse(
                      lt(V("side"), 0),
                      [
                        if_(
                          and(
                            lt(V("invuln"), 1),
                            lt(abs(sub(xpos(), V("px"))), 30),
                            lt(V("py"), -44),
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
                            lt(abs(sub(xpos(), V("px"))), 30),
                            gt(V("py"), 44),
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
      repeat(
        V("spawnCount"),
        setVar("sx", add(V("spawnX"), mul(V("i"), V("spawnDx")))),
        setVar("sy", add(V("spawnY"), mul(V("i"), V("spawnDy")))),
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
  costumes: [costume("grid_tile", "grid_tile.svg", 240, 110)],
  blocks: [
    flag(
      hide(),
      setVar("tileOffset", 0),
      createClone(),
      setVar("tileOffset", 480),
      createClone(),
      hide(),
    ),
    onClone(
      gotoxy(V("tileOffset"), 0),
      show(),
      forever(
        ifElse(
          eq(V("state"), "playing"),
          [changex(sub(0, V("speed")))],
          [changex(-0.9)],
        ),
        if_(lt(xpos(), -480), changex(960)),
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
    costume("screen_clear", "screen_clear.svg", 240, 180),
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
          eq(V("state"), "clear"),
          switchCostume("screen_clear"),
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
          not(eq(V("state"), "title")),
          [
            ifElse(
              not(lt(V("shards"), V("idx"))),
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
          not(eq(V("state"), "title")),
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
          not(eq(V("state"), "title")),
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
          not(eq(V("state"), "title")),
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
