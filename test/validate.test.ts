import assert from "node:assert/strict";
import { test } from "node:test";
import { catalog } from "../src/catalog/index.ts";
import type { Diagnostic } from "../src/errors.ts";
import { parseProjectSource } from "../src/validate.ts";
import { richProject } from "./fixtures/rich-project.ts";

function minimalSource(): Record<string, any> {
  return {
    sb3json: 1,
    targets: [
      {
        isStage: true,
        name: "Stage",
        variables: [{ name: "score", value: 0 }],
        lists: [{ name: "items", value: [] }],
        broadcasts: ["go"],
        costumes: [{ name: "backdrop1", file: "assets/backdrop.svg" }],
      },
      {
        isStage: false,
        name: "Sprite1",
        variables: [{ name: "speed", value: 10 }],
        costumes: [{ name: "cat", file: "assets/cat.svg" }],
        blocks: [
          {
            op: "event_whenflagclicked",
            next: [{ op: "motion_movesteps", STEPS: 10 }],
          },
        ],
      },
    ],
  };
}

function diagnosticsOf(source: unknown): Diagnostic[] {
  return parseProjectSource(JSON.stringify(source, null, 2), catalog).diagnostics;
}

function codes(diags: Diagnostic[]): string[] {
  return diags.map((d) => d.code);
}

function hasCode(diags: Diagnostic[], code: string): boolean {
  return diags.some((d) => d.code === code);
}

test("rich fixture and minimal source are semantically valid", () => {
  const rich = parseProjectSource(JSON.stringify(richProject(), null, 2), catalog);
  assert.deepEqual(rich.diagnostics, []);
  assert.ok(rich.project);
  const minimal = parseProjectSource(JSON.stringify(minimalSource(), null, 2), catalog);
  assert.deepEqual(minimal.diagnostics, []);
});

test("unknown opcode, missing slot, unknown slot", () => {
  const src = minimalSource();
  const sprite = src.targets[1];
  sprite.blocks = [
    { op: "event_whenflagclicked", next: [{ op: "motion_teleport", X: 1 }] },
    { op: "event_whenkeypressed", KEY_OPTION: "space", next: [{ op: "motion_movesteps" }] },
    {
      op: "event_whenkeypressed",
      KEY_OPTION: "space",
      next: [{ op: "motion_movesteps", STEPS: 1, EXTRA: 2 }],
    },
  ];
  const diags = diagnosticsOf(src);
  assert.ok(hasCode(diags, "E_UNKNOWN_OPCODE"));
  assert.ok(hasCode(diags, "E_MISSING_SLOT"));
  assert.ok(hasCode(diags, "E_UNKNOWN_SLOT"));
  const missing = diags.find((d) => d.code === "E_MISSING_SLOT")!;
  assert.deepEqual(missing.path.slice(-1), ["STEPS"]);
  assert.ok(missing.location, "location attached by parseProjectSource");
  const unknown = diags.find((d) => d.code === "E_UNKNOWN_SLOT")!;
  assert.deepEqual(unknown.path.slice(-1), ["EXTRA"]);
});

test("reference resolution errors (variable/list/broadcast)", () => {
  const src = minimalSource();
  const sprite = src.targets[1];
  sprite.blocks = [
    {
      op: "event_whenflagclicked",
      next: [
        { op: "motion_movesteps", STEPS: { var: "missing" } },
        { op: "data_addtolist", LIST: { list: "missing" }, ITEM: 1 },
        { op: "event_broadcast", BROADCAST_INPUT: { broadcast: "missing" } },
        {
          op: "event_whenbroadcastreceived",
          BROADCAST_OPTION: { broadcast: "missing" },
        },
        { op: "data_setvariableto", VARIABLE: { var: "score" }, VALUE: "ok" },
      ],
    },
  ];
  const diags = diagnosticsOf(src);
  assert.ok(codes(diags).filter((c) => c === "E_UNDEFINED_VARIABLE").length >= 1);
  assert.ok(hasCode(diags, "E_UNDEFINED_LIST"));
  assert.ok(codes(diags).filter((c) => c === "E_UNDEFINED_BROADCAST").length >= 2);
  assert.ok(diags.every((d) => d.location));
});

test("input shape and menu validation", () => {
  const src = minimalSource();
  const sprite = src.targets[1];
  sprite.blocks = [
    {
      op: "event_whenflagclicked",
      next: [
        { op: "motion_movesteps", STEPS: "10" },
        { op: "motion_movesteps", STEPS: { op: "operator_equals", OPERAND1: 1, OPERAND2: 1 } },
        { op: "control_if", CONDITION: 1, SUBSTACK: [] },
        { op: "control_repeat", TIMES: 2, SUBSTACK: { op: "motion_movesteps", STEPS: 1 } },
        { op: "sensing_keypressed", KEY_OPTION: "enter" },
        { op: "looks_switchcostumeto", COSTUME: "missing-costume" },
        { op: "looks_switchcostumeto", COSTUME: "cat" },
        { op: "looks_switchbackdropto", BACKDROP: "next backdrop" },
        { op: "event_broadcast", BROADCAST_INPUT: "go" },
      ],
    },
    { op: "event_whenkeypressed", KEY_OPTION: "space" },
    { op: "event_whenkeypressed", KEY_OPTION: "return" },
    { op: "looks_switchcostumeto", COSTUME: { op: "operator_join", STRING1: "c", STRING2: "at" } },
  ];
  const diags = diagnosticsOf(src);
  const shapeErrors = diags.filter((d) => d.code === "E_INPUT_SHAPE");
  assert.ok(shapeErrors.length >= 4, codes(diags).join(","));
  const menuErrors = diags.filter((d) => d.code === "E_MENU_VALUE");
  assert.equal(menuErrors.length, 3);
  assert.ok(diags.some((d) => d.code === "E_INPUT_SHAPE" && d.path.includes("CONDITION")));
  assert.ok(diags.some((d) => d.code === "E_INPUT_SHAPE" && d.path.includes("SUBSTACK")));
});

test("statement placement rules: top-level, cap, nested next", () => {
  const src = minimalSource();
  const sprite = src.targets[1];
  sprite.blocks = [
    { op: "operator_add", NUM1: 1, NUM2: 2 },
    { op: "control_forever", SUBSTACK: [], next: [{ op: "motion_movesteps", STEPS: 1 }] },
    {
      op: "event_whenflagclicked",
      next: [
        { op: "control_forever", SUBSTACK: [] },
        {
          op: "motion_movesteps",
          STEPS: 1,
          next: [{ op: "motion_turnright", DEGREES: 15 }],
        },
        { op: "event_whenkeypressed", KEY_OPTION: "space" },
        { op: "control_stop", STOP_OPTION: "all" },
      ],
    },
    {
      op: "event_whenkeypressed",
      KEY_OPTION: "space",
      next: [
        { op: "control_stop", STOP_OPTION: "all" },
        { op: "motion_movesteps", STEPS: 1 },
      ],
    },
  ];
  const diags = diagnosticsOf(src);
  assert.ok(hasCode(diags, "E_TOP_LEVEL_SHAPE"));
  assert.ok(hasCode(diags, "E_NEXT_NOT_ALLOWED"));
  assert.ok(hasCode(diags, "E_NESTED_NEXT"));
  assert.ok(hasCode(diags, "E_NESTED_HAT"));
  assert.ok(hasCode(diags, "E_CAP_NOT_LAST"));

  // control_stop "other scripts in sprite" allows a following block
  const valid = minimalSource();
  valid.targets[1].blocks = [
    {
      op: "event_whenthisspriteclicked",
      next: [
        { op: "control_stop", STOP_OPTION: "other scripts in sprite" },
        { op: "motion_movesteps", STEPS: 1 },
      ],
    },
  ];
  assert.deepEqual(diagnosticsOf(valid), []);
});

test("extension declaration checks", () => {
  const missing = minimalSource();
  missing.targets[1].blocks = [{ op: "event_whenflagclicked", next: [{ op: "pen_clear" }] }];
  const d1 = diagnosticsOf(missing);
  assert.ok(hasCode(d1, "E_EXTENSION_NOT_DECLARED"));

  const unknown = minimalSource();
  unknown.extensions = ["music"];
  const d2 = diagnosticsOf(unknown);
  assert.ok(hasCode(d2, "E_UNKNOWN_EXTENSION"));

  const duplicate = minimalSource();
  duplicate.extensions = ["pen", "pen"];
  const d3 = diagnosticsOf(duplicate);
  assert.ok(hasCode(d3, "E_DUPLICATE_EXTENSION"));

  const valid = minimalSource();
  valid.extensions = ["pen"];
  valid.targets[1].blocks = [
    {
      op: "event_whenflagclicked",
      next: [
        { op: "pen_clear" },
        { op: "pen_penDown" },
        { op: "pen_penUp" },
        { op: "pen_setPenColorToColor", COLOR: "#ff0000" },
        { op: "pen_changePenColorParamBy", COLOR_PARAM: "color", VALUE: 10 },
        { op: "pen_setPenSizeTo", SIZE: 2 },
      ],
    },
  ];
  assert.deepEqual(diagnosticsOf(valid), []);

  const badColor = minimalSource();
  badColor.extensions = ["pen"];
  badColor.targets[1].blocks = [
    { op: "event_whenflagclicked", next: [{ op: "pen_setPenColorToColor", COLOR: "red" }] },
  ];
  assert.ok(hasCode(diagnosticsOf(badColor), "E_INPUT_VALUE"));
});

test("target and declaration validation", () => {
  const src = minimalSource();
  src.targets[0].costumes.push({ name: "backdrop1", file: "assets/backdrop.svg" });
  src.targets[0].variables.push({ name: "score", value: 1 });
  src.targets[0].lists.push({ name: "items", value: [] });
  src.targets[0].broadcasts.push("go");
  src.targets[0].currentCostume = 5;
  src.targets[1].variables.push({ name: "speed", value: 1 });
  src.targets[1].variables.push({ name: "score", value: 1 });
  src.targets[1].costumes.push({ name: "cat", file: "assets/cat.svg" });
  src.targets.push({ ...JSON.parse(JSON.stringify(src.targets[1])), name: "Sprite1" });
  const diags = diagnosticsOf(src);
  assert.ok(hasCode(diags, "E_COSTUME_INDEX"));
  assert.ok(hasCode(diags, "E_DUPLICATE_VARIABLE"));
  assert.ok(hasCode(diags, "E_DUPLICATE_LIST"));
  assert.ok(hasCode(diags, "E_DUPLICATE_BROADCAST"));
  assert.ok(hasCode(diags, "E_COSTUME_INDEX"));
  assert.ok(hasCode(diags, "E_DUPLICATE_COSTUME"));
  assert.ok(hasCode(diags, "E_DUPLICATE_TARGET"));

  const stageLater = minimalSource();
  stageLater.targets.reverse();
  assert.ok(hasCode(diagnosticsOf(stageLater), "E_STAGE_FIRST"));

  const reserved = minimalSource();
  reserved.targets[1].name = "_stage_";
  assert.ok(hasCode(diagnosticsOf(reserved), "E_RESERVED_NAME"));
});

test("case-insensitive legacy menu values are accepted while strict ones remain strict", () => {
  const src = minimalSource();
  src.extensions = ["pen"];
  src.targets[1].blocks = [
    {
      op: "event_whenflagclicked",
      next: [
        { op: "looks_changeeffectby", EFFECT: "ghost", CHANGE: 10 },
        {
          op: "data_changevariableby",
          VARIABLE: { var: "speed" },
          VALUE: { op: "sensing_current", CURRENTMENU: "year" },
        },
        {
          op: "data_setvariableto",
          VARIABLE: { var: "speed" },
          VALUE: { op: "operator_mathop", OPERATOR: "ABS", NUM: -1 },
        },
        { op: "sound_seteffectto", EFFECT: "pitch", VALUE: 10 },
        { op: "control_stop", STOP_OPTION: "other scripts in stage" },
      ],
    },
  ];
  assert.deepEqual(diagnosticsOf(src), []);

  const strict = minimalSource();
  strict.targets[1].blocks = [
    {
      op: "event_whenflagclicked",
      next: [{ op: "motion_setrotationstyle", STYLE: "Left-Right" }],
    },
  ];
  const diags = diagnosticsOf(strict);
  assert.ok(hasCode(diags, "E_MENU_VALUE"));
});

test("text inputs accept numbers; schema errors are reported with E_SCHEMA", () => {
  const src = minimalSource();
  src.targets[1].blocks = [
    {
      op: "event_whenflagclicked",
      next: [{ op: "data_setvariableto", VARIABLE: { var: "speed" }, VALUE: 0 }],
    },
  ];
  assert.deepEqual(diagnosticsOf(src), []);

  const bad = minimalSource();
  bad.targets[0].costumes = [];
  const parsed = parseProjectSource(JSON.stringify(bad, null, 2), catalog);
  assert.ok(parsed.diagnostics.some((d) => d.code === "E_SCHEMA"));
  assert.ok(parsed.diagnostics.every((d) => d.location));
});

test("semantic diagnostics carry exact line/column from source text", () => {
  const text = JSON.stringify(minimalSource(), null, 2).replace('"STEPS": 10', '"STEPS": 999');
  const result = parseProjectSource(text, catalog);
  assert.deepEqual(result.diagnostics, []);
  const broken = text.replace('"STEPS": 999', '"STEPS": "ten"');
  const diags = parseProjectSource(broken, catalog).diagnostics;
  assert.equal(diags.length, 1);
  assert.equal(diags[0]!.code, "E_INPUT_SHAPE");
  assert.equal(diags[0]!.location?.line, broken.split("\n").findIndex((l) => l.includes('"ten"')) + 1);
});
