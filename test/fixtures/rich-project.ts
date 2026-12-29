import type { Project } from "../../src/schema/index.ts";

/**
 * A deliberately broad fixture used for compile/decompile/roundtrip tests.
 * File paths are relative to the repository's examples/ directory.
 */
export function richProject(): Project {
  return {
    sb3json: 1,
    extensions: ["pen"],
    targets: [
      {
        isStage: true,
        name: "Stage",
        variables: [{ name: "score", value: 0 }],
        lists: [{ name: "items", value: ["a", "b"] }],
        broadcasts: ["go", "done"],
        costumes: [
          {
            name: "backdrop1",
            file: "assets/backdrop.svg",
            rotationCenterX: 240,
            rotationCenterY: 180,
          },
        ],
        blocks: [
          {
            op: "event_whenbroadcastreceived",
            BROADCAST_OPTION: { broadcast: "go" },
            next: [
              { op: "data_changevariableby", VARIABLE: { var: "score" }, VALUE: 5 },
              {
                op: "control_repeat",
                TIMES: 2,
                SUBSTACK: [
                  { op: "data_addtolist", LIST: { list: "items" }, ITEM: { var: "score" } },
                ],
              },
              { op: "event_broadcast", BROADCAST_INPUT: { broadcast: "done" } },
            ],
          },
        ],
      },
      {
        isStage: false,
        name: "Sprite1",
        variables: [{ name: "speed", value: 10 }],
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
              { op: "data_setvariableto", VARIABLE: { var: "speed" }, VALUE: 10 },
              { op: "event_broadcast", BROADCAST_INPUT: { broadcast: "go" } },
              {
                op: "control_repeat",
                TIMES: 3,
                SUBSTACK: [
                  { op: "motion_movesteps", STEPS: { var: "speed" } },
                  {
                    op: "control_if",
                    CONDITION: {
                      op: "operator_equals",
                      OPERAND1: { var: "score" },
                      OPERAND2: 5,
                    },
                    SUBSTACK: [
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
                ],
              },
              {
                op: "control_if_else",
                CONDITION: { op: "operator_gt", OPERAND1: 1, OPERAND2: 2 },
                SUBSTACK: [{ op: "motion_turnright", DEGREES: 15 }],
                SUBSTACK2: [{ op: "motion_turnleft", DEGREES: 15 }],
              },
              { op: "looks_switchcostumeto", COSTUME: "cat" },
              { op: "looks_switchbackdropto", BACKDROP: "next backdrop" },
              { op: "control_create_clone_of", CLONE_OPTION: "_myself_" },
              {
                op: "looks_switchcostumeto",
                COSTUME: { op: "operator_join", STRING1: "c", STRING2: "at" },
              },
              {
                op: "data_setvariableto",
                VARIABLE: { var: "speed" },
                VALUE: {
                  op: "data_itemoflist",
                  LIST: { list: "items" },
                  INDEX: 1,
                },
              },
              { op: "event_broadcastandwait", BROADCAST_INPUT: { broadcast: "done" } },
              {
                // Explicit primitive reporter form; decompiler canonicalizes it to { var: "speed" }.
                op: "motion_changexby",
                DX: { op: "data_variable", VARIABLE: { var: "speed" } },
              },
            ],
          },
          {
            op: "event_whenkeypressed",
            KEY_OPTION: "space",
            next: [
              {
                op: "control_if",
                CONDITION: { op: "sensing_keypressed", KEY_OPTION: "space" },
                SUBSTACK: [{ op: "motion_changexby", DX: { var: "speed" } }],
              },
            ],
          },
          {
            op: "event_whenthisspriteclicked",
            next: [
              { op: "control_stop", STOP_OPTION: "other scripts in sprite" },
              { op: "motion_changexby", DX: 1 },
            ],
          },
        ],
      },
      {
        isStage: false,
        name: "PenSprite",
        costumes: [
          {
            name: "cat",
            file: "assets/cat.svg",
            rotationCenterX: 60,
            rotationCenterY: 60,
          },
        ],
        x: 100,
        y: -50,
        size: 50,
        direction: 45,
        visible: false,
        draggable: true,
        rotationStyle: "left-right",
        volume: 80,
        blocks: [
          {
            op: "event_whenflagclicked",
            next: [
              { op: "pen_clear" },
              { op: "pen_penUp" },
              { op: "pen_setPenColorToColor", COLOR: "#FF5500" },
              { op: "pen_setPenSizeTo", SIZE: 4 },
              { op: "pen_penDown" },
              { op: "motion_gotoxy", X: -50, Y: 0 },
              { op: "motion_gotoxy", X: 50, Y: 0 },
              { op: "pen_changePenColorParamBy", COLOR_PARAM: "color", VALUE: 10 },
              {
                op: "pen_setPenColorParamTo",
                COLOR_PARAM: {
                  op: "operator_join",
                  STRING1: "saturation",
                  STRING2: "",
                },
                VALUE: 50,
              },
              { op: "pen_penUp" },
            ],
          },
        ],
      },
    ],
  };
}
