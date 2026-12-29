/**
 * Generated Scratch 3 block catalog (standard core blocks + pen extension).
 *
 * Derived from scratch-blocks / scratch-gui / scratch-vm 5.0.300 serialization
 * conventions; see docs/spec.md for the catalog model. Do not edit by hand
 * without updating the companion validation tests.
 */
import type { BlockSpec, MenuSpec } from "./types.ts";

export const coreBlockSpecs: readonly BlockSpec[] = [
  {
    "opcode": "control_all_at_once",
    "shape": "stack",
    "inputs": [
      {
        "name": "SUBSTACK",
        "type": "stack",
        "required": false
      }
    ]
  },
  {
    "opcode": "control_clear_counter",
    "shape": "stack"
  },
  {
    "opcode": "control_create_clone_of",
    "shape": "stack",
    "inputs": [
      {
        "name": "CLONE_OPTION",
        "type": "menu",
        "menu": "control_create_clone_of_menu",
        "shadow": {
          "opcode": "control_create_clone_of_menu",
          "field": "CLONE_OPTION",
          "default": "_myself_"
        }
      }
    ]
  },
  {
    "opcode": "control_delete_this_clone",
    "shape": "cap"
  },
  {
    "opcode": "control_for_each",
    "shape": "stack",
    "inputs": [
      {
        "name": "VALUE",
        "type": "string",
        "defaultValue": "10"
      },
      {
        "name": "SUBSTACK",
        "type": "stack",
        "required": false
      }
    ],
    "fields": [
      {
        "name": "VARIABLE",
        "type": "variable"
      }
    ]
  },
  {
    "opcode": "control_forever",
    "shape": "cap",
    "inputs": [
      {
        "name": "SUBSTACK",
        "type": "stack",
        "required": false
      }
    ]
  },
  {
    "opcode": "control_get_counter",
    "shape": "reporter"
  },
  {
    "opcode": "control_if",
    "shape": "stack",
    "inputs": [
      {
        "name": "CONDITION",
        "type": "boolean"
      },
      {
        "name": "SUBSTACK",
        "type": "stack",
        "required": false
      }
    ]
  },
  {
    "opcode": "control_if_else",
    "shape": "stack",
    "inputs": [
      {
        "name": "CONDITION",
        "type": "boolean"
      },
      {
        "name": "SUBSTACK",
        "type": "stack",
        "required": false
      },
      {
        "name": "SUBSTACK2",
        "type": "stack",
        "required": false
      }
    ]
  },
  {
    "opcode": "control_incr_counter",
    "shape": "stack"
  },
  {
    "opcode": "control_repeat",
    "shape": "stack",
    "inputs": [
      {
        "name": "TIMES",
        "type": "whole_number",
        "defaultValue": "10"
      },
      {
        "name": "SUBSTACK",
        "type": "stack",
        "required": false
      }
    ]
  },
  {
    "opcode": "control_repeat_until",
    "shape": "stack",
    "inputs": [
      {
        "name": "CONDITION",
        "type": "boolean"
      },
      {
        "name": "SUBSTACK",
        "type": "stack",
        "required": false
      }
    ]
  },
  {
    "opcode": "control_start_as_clone",
    "shape": "hat"
  },
  {
    "opcode": "control_stop",
    "shape": "cap",
    "fields": [
      {
        "name": "STOP_OPTION",
        "type": "menu",
        "menu": "control_stop__STOP_OPTION"
      }
    ],
    "shapeByField": {
      "field": "STOP_OPTION",
      "overrides": {
        "other scripts in sprite": "stack",
        "other scripts in stage": "stack"
      }
    },
    "mutationRule": "control_stop"
  },
  {
    "opcode": "control_wait",
    "shape": "stack",
    "inputs": [
      {
        "name": "DURATION",
        "type": "positive_number",
        "defaultValue": "1"
      }
    ]
  },
  {
    "opcode": "control_wait_until",
    "shape": "stack",
    "inputs": [
      {
        "name": "CONDITION",
        "type": "boolean"
      }
    ]
  },
  {
    "opcode": "control_while",
    "shape": "stack",
    "inputs": [
      {
        "name": "CONDITION",
        "type": "boolean"
      },
      {
        "name": "SUBSTACK",
        "type": "stack",
        "required": false
      }
    ]
  },
  {
    "opcode": "data_addtolist",
    "shape": "stack",
    "inputs": [
      {
        "name": "ITEM",
        "type": "string",
        "defaultValue": "thing"
      }
    ],
    "fields": [
      {
        "name": "LIST",
        "type": "list"
      }
    ]
  },
  {
    "opcode": "data_changevariableby",
    "shape": "stack",
    "inputs": [
      {
        "name": "VALUE",
        "type": "number",
        "defaultValue": "1"
      }
    ],
    "fields": [
      {
        "name": "VARIABLE",
        "type": "variable"
      }
    ]
  },
  {
    "opcode": "data_deletealloflist",
    "shape": "stack",
    "fields": [
      {
        "name": "LIST",
        "type": "list"
      }
    ]
  },
  {
    "opcode": "data_deleteoflist",
    "shape": "stack",
    "inputs": [
      {
        "name": "INDEX",
        "type": "integer",
        "defaultValue": "1"
      }
    ],
    "fields": [
      {
        "name": "LIST",
        "type": "list"
      }
    ]
  },
  {
    "opcode": "data_hidelist",
    "shape": "stack",
    "fields": [
      {
        "name": "LIST",
        "type": "list"
      }
    ]
  },
  {
    "opcode": "data_hidevariable",
    "shape": "stack",
    "fields": [
      {
        "name": "VARIABLE",
        "type": "variable"
      }
    ]
  },
  {
    "opcode": "data_insertatlist",
    "shape": "stack",
    "inputs": [
      {
        "name": "ITEM",
        "type": "string",
        "defaultValue": "thing"
      },
      {
        "name": "INDEX",
        "type": "integer",
        "defaultValue": "1"
      }
    ],
    "fields": [
      {
        "name": "LIST",
        "type": "list"
      }
    ]
  },
  {
    "opcode": "data_itemnumoflist",
    "shape": "reporter",
    "inputs": [
      {
        "name": "ITEM",
        "type": "string",
        "defaultValue": "thing"
      }
    ],
    "fields": [
      {
        "name": "LIST",
        "type": "list"
      }
    ]
  },
  {
    "opcode": "data_itemoflist",
    "shape": "reporter",
    "inputs": [
      {
        "name": "INDEX",
        "type": "integer",
        "defaultValue": "1"
      }
    ],
    "fields": [
      {
        "name": "LIST",
        "type": "list"
      }
    ]
  },
  {
    "opcode": "data_lengthoflist",
    "shape": "reporter",
    "fields": [
      {
        "name": "LIST",
        "type": "list"
      }
    ]
  },
  {
    "opcode": "data_listcontainsitem",
    "shape": "boolean",
    "inputs": [
      {
        "name": "ITEM",
        "type": "string",
        "defaultValue": "thing"
      }
    ],
    "fields": [
      {
        "name": "LIST",
        "type": "list"
      }
    ]
  },
  {
    "opcode": "data_listcontents",
    "shape": "reporter",
    "fields": [
      {
        "name": "LIST",
        "type": "list"
      }
    ]
  },
  {
    "opcode": "data_listindexall",
    "shape": "reporter",
    "fields": [
      {
        "name": "INDEX",
        "type": "menu",
        "menu": "data_listindexall__INDEX"
      }
    ]
  },
  {
    "opcode": "data_listindexrandom",
    "shape": "reporter",
    "fields": [
      {
        "name": "INDEX",
        "type": "menu",
        "menu": "data_listindexrandom__INDEX"
      }
    ]
  },
  {
    "opcode": "data_replaceitemoflist",
    "shape": "stack",
    "inputs": [
      {
        "name": "INDEX",
        "type": "integer",
        "defaultValue": "1"
      },
      {
        "name": "ITEM",
        "type": "string",
        "defaultValue": "thing"
      }
    ],
    "fields": [
      {
        "name": "LIST",
        "type": "list"
      }
    ]
  },
  {
    "opcode": "data_setvariableto",
    "shape": "stack",
    "inputs": [
      {
        "name": "VALUE",
        "type": "string",
        "defaultValue": "0"
      }
    ],
    "fields": [
      {
        "name": "VARIABLE",
        "type": "variable"
      }
    ]
  },
  {
    "opcode": "data_showlist",
    "shape": "stack",
    "fields": [
      {
        "name": "LIST",
        "type": "list"
      }
    ]
  },
  {
    "opcode": "data_showvariable",
    "shape": "stack",
    "fields": [
      {
        "name": "VARIABLE",
        "type": "variable"
      }
    ]
  },
  {
    "opcode": "data_variable",
    "shape": "reporter",
    "fields": [
      {
        "name": "VARIABLE",
        "type": "variable"
      }
    ]
  },
  {
    "opcode": "event_broadcast",
    "shape": "stack",
    "inputs": [
      {
        "name": "BROADCAST_INPUT",
        "type": "broadcast"
      }
    ]
  },
  {
    "opcode": "event_broadcastandwait",
    "shape": "stack",
    "inputs": [
      {
        "name": "BROADCAST_INPUT",
        "type": "broadcast"
      }
    ]
  },
  {
    "opcode": "event_whenbackdropswitchesto",
    "shape": "hat",
    "fields": [
      {
        "name": "BACKDROP",
        "type": "menu",
        "menu": "event_whenbackdropswitchesto__BACKDROP"
      }
    ]
  },
  {
    "opcode": "event_whenbroadcastreceived",
    "shape": "hat",
    "fields": [
      {
        "name": "BROADCAST_OPTION",
        "type": "broadcast"
      }
    ]
  },
  {
    "opcode": "event_whenflagclicked",
    "shape": "hat"
  },
  {
    "opcode": "event_whengreaterthan",
    "shape": "hat",
    "inputs": [
      {
        "name": "VALUE",
        "type": "number",
        "defaultValue": "10"
      }
    ],
    "fields": [
      {
        "name": "WHENGREATERTHANMENU",
        "type": "menu",
        "menu": "event_whengreaterthan__WHENGREATERTHANMENU"
      }
    ]
  },
  {
    "opcode": "event_whenkeypressed",
    "shape": "hat",
    "fields": [
      {
        "name": "KEY_OPTION",
        "type": "menu",
        "menu": "event_whenkeypressed__KEY_OPTION"
      }
    ]
  },
  {
    "opcode": "event_whenstageclicked",
    "shape": "hat"
  },
  {
    "opcode": "event_whenthisspriteclicked",
    "shape": "hat"
  },
  {
    "opcode": "event_whentouchingobject",
    "shape": "hat",
    "inputs": [
      {
        "name": "TOUCHINGOBJECTMENU",
        "type": "menu",
        "menu": "event_touchingobjectmenu",
        "shadow": {
          "opcode": "event_touchingobjectmenu",
          "field": "TOUCHINGOBJECTMENU",
          "default": "_mouse_"
        }
      }
    ]
  },
  {
    "opcode": "looks_backdropnumbername",
    "shape": "reporter",
    "fields": [
      {
        "name": "NUMBER_NAME",
        "type": "menu",
        "menu": "looks_numbername__NUMBER_NAME"
      }
    ]
  },
  {
    "opcode": "looks_changeeffectby",
    "shape": "stack",
    "inputs": [
      {
        "name": "CHANGE",
        "type": "number",
        "defaultValue": "25"
      }
    ],
    "fields": [
      {
        "name": "EFFECT",
        "type": "menu",
        "menu": "looks_changeeffectby__EFFECT"
      }
    ]
  },
  {
    "opcode": "looks_changesizeby",
    "shape": "stack",
    "inputs": [
      {
        "name": "CHANGE",
        "type": "number",
        "defaultValue": "10"
      }
    ]
  },
  {
    "opcode": "looks_changestretchby",
    "shape": "stack",
    "inputs": [
      {
        "name": "CHANGE",
        "type": "number"
      }
    ]
  },
  {
    "opcode": "looks_cleargraphiceffects",
    "shape": "stack"
  },
  {
    "opcode": "looks_costumenumbername",
    "shape": "reporter",
    "fields": [
      {
        "name": "NUMBER_NAME",
        "type": "menu",
        "menu": "looks_numbername__NUMBER_NAME"
      }
    ]
  },
  {
    "opcode": "looks_goforwardbackwardlayers",
    "shape": "stack",
    "inputs": [
      {
        "name": "NUM",
        "type": "integer",
        "defaultValue": "1"
      }
    ],
    "fields": [
      {
        "name": "FORWARD_BACKWARD",
        "type": "menu",
        "menu": "looks_goforwardbackwardlayers__FORWARD_BACKWARD"
      }
    ]
  },
  {
    "opcode": "looks_gotofrontback",
    "shape": "stack",
    "fields": [
      {
        "name": "FRONT_BACK",
        "type": "menu",
        "menu": "looks_gotofrontback__FRONT_BACK"
      }
    ]
  },
  {
    "opcode": "looks_hide",
    "shape": "stack"
  },
  {
    "opcode": "looks_hideallsprites",
    "shape": "stack"
  },
  {
    "opcode": "looks_nextbackdrop",
    "shape": "stack"
  },
  {
    "opcode": "looks_nextcostume",
    "shape": "stack"
  },
  {
    "opcode": "looks_say",
    "shape": "stack",
    "inputs": [
      {
        "name": "MESSAGE",
        "type": "string",
        "defaultValue": "Hello!"
      }
    ]
  },
  {
    "opcode": "looks_sayforsecs",
    "shape": "stack",
    "inputs": [
      {
        "name": "MESSAGE",
        "type": "string",
        "defaultValue": "Hello!"
      },
      {
        "name": "SECS",
        "type": "number",
        "defaultValue": "2"
      }
    ]
  },
  {
    "opcode": "looks_seteffectto",
    "shape": "stack",
    "inputs": [
      {
        "name": "VALUE",
        "type": "number",
        "defaultValue": "0"
      }
    ],
    "fields": [
      {
        "name": "EFFECT",
        "type": "menu",
        "menu": "looks_changeeffectby__EFFECT"
      }
    ]
  },
  {
    "opcode": "looks_setsizeto",
    "shape": "stack",
    "inputs": [
      {
        "name": "SIZE",
        "type": "number",
        "defaultValue": "100"
      }
    ]
  },
  {
    "opcode": "looks_setstretchto",
    "shape": "stack",
    "inputs": [
      {
        "name": "STRETCH",
        "type": "number"
      }
    ]
  },
  {
    "opcode": "looks_show",
    "shape": "stack"
  },
  {
    "opcode": "looks_size",
    "shape": "reporter"
  },
  {
    "opcode": "looks_switchbackdropto",
    "shape": "stack",
    "inputs": [
      {
        "name": "BACKDROP",
        "type": "menu",
        "menu": "looks_backdrops",
        "shadow": {
          "opcode": "looks_backdrops",
          "field": "BACKDROP"
        }
      }
    ]
  },
  {
    "opcode": "looks_switchbackdroptoandwait",
    "shape": "stack",
    "inputs": [
      {
        "name": "BACKDROP",
        "type": "menu",
        "menu": "looks_backdrops",
        "shadow": {
          "opcode": "looks_backdrops",
          "field": "BACKDROP"
        }
      }
    ]
  },
  {
    "opcode": "looks_switchcostumeto",
    "shape": "stack",
    "inputs": [
      {
        "name": "COSTUME",
        "type": "menu",
        "menu": "looks_costume",
        "shadow": {
          "opcode": "looks_costume",
          "field": "COSTUME"
        }
      }
    ]
  },
  {
    "opcode": "looks_think",
    "shape": "stack",
    "inputs": [
      {
        "name": "MESSAGE",
        "type": "string",
        "defaultValue": "Hmm..."
      }
    ]
  },
  {
    "opcode": "looks_thinkforsecs",
    "shape": "stack",
    "inputs": [
      {
        "name": "MESSAGE",
        "type": "string",
        "defaultValue": "Hmm..."
      },
      {
        "name": "SECS",
        "type": "number",
        "defaultValue": "2"
      }
    ]
  },
  {
    "opcode": "motion_align_scene",
    "shape": "stack",
    "fields": [
      {
        "name": "ALIGNMENT",
        "type": "menu",
        "menu": "motion_align_scene__ALIGNMENT"
      }
    ]
  },
  {
    "opcode": "motion_changexby",
    "shape": "stack",
    "inputs": [
      {
        "name": "DX",
        "type": "number",
        "defaultValue": "10"
      }
    ]
  },
  {
    "opcode": "motion_changeyby",
    "shape": "stack",
    "inputs": [
      {
        "name": "DY",
        "type": "number",
        "defaultValue": "10"
      }
    ]
  },
  {
    "opcode": "motion_direction",
    "shape": "reporter"
  },
  {
    "opcode": "motion_glidesecstoxy",
    "shape": "stack",
    "inputs": [
      {
        "name": "SECS",
        "type": "number",
        "defaultValue": "1"
      },
      {
        "name": "X",
        "type": "number",
        "defaultValue": "0"
      },
      {
        "name": "Y",
        "type": "number",
        "defaultValue": "0"
      }
    ]
  },
  {
    "opcode": "motion_glideto",
    "shape": "stack",
    "inputs": [
      {
        "name": "SECS",
        "type": "number",
        "defaultValue": "1"
      },
      {
        "name": "TO",
        "type": "menu",
        "menu": "motion_glideto_menu",
        "shadow": {
          "opcode": "motion_glideto_menu",
          "field": "TO"
        }
      }
    ]
  },
  {
    "opcode": "motion_goto",
    "shape": "stack",
    "inputs": [
      {
        "name": "TO",
        "type": "menu",
        "menu": "motion_goto_menu",
        "shadow": {
          "opcode": "motion_goto_menu",
          "field": "TO"
        }
      }
    ]
  },
  {
    "opcode": "motion_gotoxy",
    "shape": "stack",
    "inputs": [
      {
        "name": "X",
        "type": "number",
        "defaultValue": "0"
      },
      {
        "name": "Y",
        "type": "number",
        "defaultValue": "0"
      }
    ]
  },
  {
    "opcode": "motion_ifonedgebounce",
    "shape": "stack"
  },
  {
    "opcode": "motion_movesteps",
    "shape": "stack",
    "inputs": [
      {
        "name": "STEPS",
        "type": "number",
        "defaultValue": "10"
      }
    ]
  },
  {
    "opcode": "motion_pointindirection",
    "shape": "stack",
    "inputs": [
      {
        "name": "DIRECTION",
        "type": "angle",
        "defaultValue": "90"
      }
    ]
  },
  {
    "opcode": "motion_pointtowards",
    "shape": "stack",
    "inputs": [
      {
        "name": "TOWARDS",
        "type": "menu",
        "menu": "motion_pointtowards_menu",
        "shadow": {
          "opcode": "motion_pointtowards_menu",
          "field": "TOWARDS"
        }
      }
    ]
  },
  {
    "opcode": "motion_scroll_right",
    "shape": "stack",
    "inputs": [
      {
        "name": "DISTANCE",
        "type": "number"
      }
    ]
  },
  {
    "opcode": "motion_scroll_up",
    "shape": "stack",
    "inputs": [
      {
        "name": "DISTANCE",
        "type": "number"
      }
    ]
  },
  {
    "opcode": "motion_setrotationstyle",
    "shape": "stack",
    "fields": [
      {
        "name": "STYLE",
        "type": "menu",
        "menu": "motion_setrotationstyle__STYLE"
      }
    ]
  },
  {
    "opcode": "motion_setx",
    "shape": "stack",
    "inputs": [
      {
        "name": "X",
        "type": "number",
        "defaultValue": "0"
      }
    ]
  },
  {
    "opcode": "motion_sety",
    "shape": "stack",
    "inputs": [
      {
        "name": "Y",
        "type": "number",
        "defaultValue": "0"
      }
    ]
  },
  {
    "opcode": "motion_turnleft",
    "shape": "stack",
    "inputs": [
      {
        "name": "DEGREES",
        "type": "number",
        "defaultValue": "15"
      }
    ]
  },
  {
    "opcode": "motion_turnright",
    "shape": "stack",
    "inputs": [
      {
        "name": "DEGREES",
        "type": "number",
        "defaultValue": "15"
      }
    ]
  },
  {
    "opcode": "motion_xposition",
    "shape": "reporter"
  },
  {
    "opcode": "motion_xscroll",
    "shape": "reporter"
  },
  {
    "opcode": "motion_yposition",
    "shape": "reporter"
  },
  {
    "opcode": "motion_yscroll",
    "shape": "reporter"
  },
  {
    "opcode": "operator_add",
    "shape": "reporter",
    "inputs": [
      {
        "name": "NUM1",
        "type": "number"
      },
      {
        "name": "NUM2",
        "type": "number"
      }
    ]
  },
  {
    "opcode": "operator_and",
    "shape": "boolean",
    "inputs": [
      {
        "name": "OPERAND1",
        "type": "boolean"
      },
      {
        "name": "OPERAND2",
        "type": "boolean"
      }
    ]
  },
  {
    "opcode": "operator_contains",
    "shape": "boolean",
    "inputs": [
      {
        "name": "STRING1",
        "type": "string",
        "defaultValue": "apple"
      },
      {
        "name": "STRING2",
        "type": "string",
        "defaultValue": "a"
      }
    ]
  },
  {
    "opcode": "operator_divide",
    "shape": "reporter",
    "inputs": [
      {
        "name": "NUM1",
        "type": "number"
      },
      {
        "name": "NUM2",
        "type": "number"
      }
    ]
  },
  {
    "opcode": "operator_equals",
    "shape": "boolean",
    "inputs": [
      {
        "name": "OPERAND1",
        "type": "string",
        "defaultValue": ""
      },
      {
        "name": "OPERAND2",
        "type": "string",
        "defaultValue": "50"
      }
    ]
  },
  {
    "opcode": "operator_gt",
    "shape": "boolean",
    "inputs": [
      {
        "name": "OPERAND1",
        "type": "string",
        "defaultValue": ""
      },
      {
        "name": "OPERAND2",
        "type": "string",
        "defaultValue": "50"
      }
    ]
  },
  {
    "opcode": "operator_join",
    "shape": "reporter",
    "inputs": [
      {
        "name": "STRING1",
        "type": "string",
        "defaultValue": "apple "
      },
      {
        "name": "STRING2",
        "type": "string",
        "defaultValue": "banana"
      }
    ]
  },
  {
    "opcode": "operator_length",
    "shape": "reporter",
    "inputs": [
      {
        "name": "STRING",
        "type": "string",
        "defaultValue": "apple"
      }
    ]
  },
  {
    "opcode": "operator_letter_of",
    "shape": "reporter",
    "inputs": [
      {
        "name": "LETTER",
        "type": "whole_number",
        "defaultValue": "1"
      },
      {
        "name": "STRING",
        "type": "string",
        "defaultValue": "apple"
      }
    ]
  },
  {
    "opcode": "operator_lt",
    "shape": "boolean",
    "inputs": [
      {
        "name": "OPERAND1",
        "type": "string",
        "defaultValue": ""
      },
      {
        "name": "OPERAND2",
        "type": "string",
        "defaultValue": "50"
      }
    ]
  },
  {
    "opcode": "operator_mathop",
    "shape": "reporter",
    "inputs": [
      {
        "name": "NUM",
        "type": "number"
      }
    ],
    "fields": [
      {
        "name": "OPERATOR",
        "type": "menu",
        "menu": "operator_mathop__OPERATOR"
      }
    ]
  },
  {
    "opcode": "operator_mod",
    "shape": "reporter",
    "inputs": [
      {
        "name": "NUM1",
        "type": "number"
      },
      {
        "name": "NUM2",
        "type": "number"
      }
    ]
  },
  {
    "opcode": "operator_multiply",
    "shape": "reporter",
    "inputs": [
      {
        "name": "NUM1",
        "type": "number"
      },
      {
        "name": "NUM2",
        "type": "number"
      }
    ]
  },
  {
    "opcode": "operator_not",
    "shape": "boolean",
    "inputs": [
      {
        "name": "OPERAND",
        "type": "boolean"
      }
    ]
  },
  {
    "opcode": "operator_or",
    "shape": "boolean",
    "inputs": [
      {
        "name": "OPERAND1",
        "type": "boolean"
      },
      {
        "name": "OPERAND2",
        "type": "boolean"
      }
    ]
  },
  {
    "opcode": "operator_random",
    "shape": "reporter",
    "inputs": [
      {
        "name": "FROM",
        "type": "number",
        "defaultValue": "1"
      },
      {
        "name": "TO",
        "type": "number",
        "defaultValue": "10"
      }
    ]
  },
  {
    "opcode": "operator_round",
    "shape": "reporter",
    "inputs": [
      {
        "name": "NUM",
        "type": "number"
      }
    ]
  },
  {
    "opcode": "operator_subtract",
    "shape": "reporter",
    "inputs": [
      {
        "name": "NUM1",
        "type": "number"
      },
      {
        "name": "NUM2",
        "type": "number"
      }
    ]
  },
  {
    "opcode": "pen_changePenColorParamBy",
    "shape": "stack",
    "extension": "pen",
    "inputs": [
      {
        "name": "COLOR_PARAM",
        "type": "menu",
        "menu": "pen_menu_colorParam",
        "shadow": {
          "opcode": "pen_menu_colorParam",
          "field": "colorParam",
          "default": "color"
        }
      },
      {
        "name": "VALUE",
        "type": "number",
        "defaultValue": "10"
      }
    ]
  },
  {
    "opcode": "pen_changePenHueBy",
    "shape": "stack",
    "extension": "pen",
    "inputs": [
      {
        "name": "HUE",
        "type": "number",
        "defaultValue": "1"
      }
    ]
  },
  {
    "opcode": "pen_changePenShadeBy",
    "shape": "stack",
    "extension": "pen",
    "inputs": [
      {
        "name": "SHADE",
        "type": "number",
        "defaultValue": "1"
      }
    ]
  },
  {
    "opcode": "pen_changePenSizeBy",
    "shape": "stack",
    "extension": "pen",
    "inputs": [
      {
        "name": "SIZE",
        "type": "number",
        "defaultValue": "1"
      }
    ]
  },
  {
    "opcode": "pen_clear",
    "shape": "stack",
    "extension": "pen"
  },
  {
    "opcode": "pen_penDown",
    "shape": "stack",
    "extension": "pen"
  },
  {
    "opcode": "pen_penUp",
    "shape": "stack",
    "extension": "pen"
  },
  {
    "opcode": "pen_setPenColorParamTo",
    "shape": "stack",
    "extension": "pen",
    "inputs": [
      {
        "name": "COLOR_PARAM",
        "type": "menu",
        "menu": "pen_menu_colorParam",
        "shadow": {
          "opcode": "pen_menu_colorParam",
          "field": "colorParam",
          "default": "color"
        }
      },
      {
        "name": "VALUE",
        "type": "number",
        "defaultValue": "50"
      }
    ]
  },
  {
    "opcode": "pen_setPenColorToColor",
    "shape": "stack",
    "extension": "pen",
    "inputs": [
      {
        "name": "COLOR",
        "type": "color"
      }
    ]
  },
  {
    "opcode": "pen_setPenHueToNumber",
    "shape": "stack",
    "extension": "pen",
    "inputs": [
      {
        "name": "HUE",
        "type": "number",
        "defaultValue": "1"
      }
    ]
  },
  {
    "opcode": "pen_setPenShadeToNumber",
    "shape": "stack",
    "extension": "pen",
    "inputs": [
      {
        "name": "SHADE",
        "type": "number",
        "defaultValue": "1"
      }
    ]
  },
  {
    "opcode": "pen_setPenSizeTo",
    "shape": "stack",
    "extension": "pen",
    "inputs": [
      {
        "name": "SIZE",
        "type": "number",
        "defaultValue": "1"
      }
    ]
  },
  {
    "opcode": "pen_stamp",
    "shape": "stack",
    "extension": "pen"
  },
  {
    "opcode": "sensing_answer",
    "shape": "reporter"
  },
  {
    "opcode": "sensing_askandwait",
    "shape": "stack",
    "inputs": [
      {
        "name": "QUESTION",
        "type": "string",
        "defaultValue": "What's your name?"
      }
    ]
  },
  {
    "opcode": "sensing_coloristouchingcolor",
    "shape": "boolean",
    "inputs": [
      {
        "name": "COLOR",
        "type": "color"
      },
      {
        "name": "COLOR2",
        "type": "color"
      }
    ]
  },
  {
    "opcode": "sensing_current",
    "shape": "reporter",
    "fields": [
      {
        "name": "CURRENTMENU",
        "type": "menu",
        "menu": "sensing_current__CURRENTMENU"
      }
    ]
  },
  {
    "opcode": "sensing_dayssince2000",
    "shape": "reporter"
  },
  {
    "opcode": "sensing_distanceto",
    "shape": "reporter",
    "inputs": [
      {
        "name": "DISTANCETOMENU",
        "type": "menu",
        "menu": "sensing_distancetomenu",
        "shadow": {
          "opcode": "sensing_distancetomenu",
          "field": "DISTANCETOMENU",
          "default": "_mouse_"
        }
      }
    ]
  },
  {
    "opcode": "sensing_keypressed",
    "shape": "boolean",
    "inputs": [
      {
        "name": "KEY_OPTION",
        "type": "menu",
        "menu": "sensing_keyoptions",
        "shadow": {
          "opcode": "sensing_keyoptions",
          "field": "KEY_OPTION",
          "default": "space"
        }
      }
    ]
  },
  {
    "opcode": "sensing_loud",
    "shape": "boolean"
  },
  {
    "opcode": "sensing_loudness",
    "shape": "reporter"
  },
  {
    "opcode": "sensing_mousedown",
    "shape": "boolean"
  },
  {
    "opcode": "sensing_mousex",
    "shape": "reporter"
  },
  {
    "opcode": "sensing_mousey",
    "shape": "reporter"
  },
  {
    "opcode": "sensing_of",
    "shape": "reporter",
    "inputs": [
      {
        "name": "OBJECT",
        "type": "menu",
        "menu": "sensing_of_object_menu",
        "shadow": {
          "opcode": "sensing_of_object_menu",
          "field": "OBJECT"
        }
      }
    ],
    "fields": [
      {
        "name": "PROPERTY",
        "type": "menu",
        "menu": "sensing_of__PROPERTY"
      }
    ]
  },
  {
    "opcode": "sensing_resettimer",
    "shape": "stack"
  },
  {
    "opcode": "sensing_setdragmode",
    "shape": "stack",
    "fields": [
      {
        "name": "DRAG_MODE",
        "type": "menu",
        "menu": "sensing_setdragmode__DRAG_MODE"
      }
    ]
  },
  {
    "opcode": "sensing_timer",
    "shape": "reporter"
  },
  {
    "opcode": "sensing_touchingcolor",
    "shape": "boolean",
    "inputs": [
      {
        "name": "COLOR",
        "type": "color"
      }
    ]
  },
  {
    "opcode": "sensing_touchingobject",
    "shape": "boolean",
    "inputs": [
      {
        "name": "TOUCHINGOBJECTMENU",
        "type": "menu",
        "menu": "sensing_touchingobjectmenu",
        "shadow": {
          "opcode": "sensing_touchingobjectmenu",
          "field": "TOUCHINGOBJECTMENU",
          "default": "_mouse_"
        }
      }
    ]
  },
  {
    "opcode": "sensing_userid",
    "shape": "reporter"
  },
  {
    "opcode": "sensing_username",
    "shape": "reporter"
  },
  {
    "opcode": "sound_changeeffectby",
    "shape": "stack",
    "inputs": [
      {
        "name": "VALUE",
        "type": "number",
        "defaultValue": "10"
      }
    ],
    "fields": [
      {
        "name": "EFFECT",
        "type": "menu",
        "menu": "sound_effect__EFFECT"
      }
    ]
  },
  {
    "opcode": "sound_changevolumeby",
    "shape": "stack",
    "inputs": [
      {
        "name": "VOLUME",
        "type": "number",
        "defaultValue": "-10"
      }
    ]
  },
  {
    "opcode": "sound_cleareffects",
    "shape": "stack"
  },
  {
    "opcode": "sound_play",
    "shape": "stack",
    "inputs": [
      {
        "name": "SOUND_MENU",
        "type": "menu",
        "menu": "sound_sounds_menu",
        "shadow": {
          "opcode": "sound_sounds_menu",
          "field": "SOUND_MENU"
        }
      }
    ]
  },
  {
    "opcode": "sound_playuntildone",
    "shape": "stack",
    "inputs": [
      {
        "name": "SOUND_MENU",
        "type": "menu",
        "menu": "sound_sounds_menu",
        "shadow": {
          "opcode": "sound_sounds_menu",
          "field": "SOUND_MENU"
        }
      }
    ]
  },
  {
    "opcode": "sound_seteffectto",
    "shape": "stack",
    "inputs": [
      {
        "name": "VALUE",
        "type": "number",
        "defaultValue": "100"
      }
    ],
    "fields": [
      {
        "name": "EFFECT",
        "type": "menu",
        "menu": "sound_effect__EFFECT"
      }
    ]
  },
  {
    "opcode": "sound_setvolumeto",
    "shape": "stack",
    "inputs": [
      {
        "name": "VOLUME",
        "type": "number",
        "defaultValue": "100"
      }
    ]
  },
  {
    "opcode": "sound_stopallsounds",
    "shape": "stack"
  },
  {
    "opcode": "sound_volume",
    "shape": "reporter"
  }
];

export const coreMenuSpecs: Readonly<Record<string, MenuSpec>> = {
  "sensing_keyoptions": {
    "options": [
      "space",
      "up arrow",
      "down arrow",
      "right arrow",
      "left arrow",
      "any",
      "a",
      "b",
      "c",
      "d",
      "e",
      "f",
      "g",
      "h",
      "i",
      "j",
      "k",
      "l",
      "m",
      "n",
      "o",
      "p",
      "q",
      "r",
      "s",
      "t",
      "u",
      "v",
      "w",
      "x",
      "y",
      "z",
      "0",
      "1",
      "2",
      "3",
      "4",
      "5",
      "6",
      "7",
      "8",
      "9"
    ]
  },
  "sensing_touchingobjectmenu": {
    "options": [
      "_mouse_",
      "_edge_"
    ],
    "provider": "touchingObject"
  },
  "sensing_distancetomenu": {
    "options": [
      "_mouse_"
    ],
    "provider": "distanceTo"
  },
  "sensing_of_object_menu": {
    "options": [
      "_stage_"
    ],
    "provider": "sensingOfObject"
  },
  "control_create_clone_of_menu": {
    "options": [
      "_myself_"
    ],
    "provider": "cloneOption"
  },
  "looks_costume": {
    "provider": "targetCostumes"
  },
  "looks_backdrops": {
    "options": [
      "next backdrop",
      "previous backdrop",
      "random backdrop"
    ],
    "provider": "stageCostumes"
  },
  "sound_sounds_menu": {
    "provider": "targetSounds"
  },
  "motion_goto_menu": {
    "options": [
      "_random_",
      "_mouse_"
    ],
    "provider": "gotoMenu"
  },
  "motion_glideto_menu": {
    "options": [
      "_random_",
      "_mouse_"
    ],
    "provider": "gotoMenu"
  },
  "motion_pointtowards_menu": {
    "options": [
      "_mouse_"
    ],
    "provider": "pointTowardsMenu"
  },
  "pen_menu_colorParam": {
    "options": [
      "color",
      "saturation",
      "brightness",
      "transparency"
    ]
  },
  "event_touchingobjectmenu": {
    "options": [
      "_mouse_",
      "_edge_"
    ]
  },
  "event_whenkeypressed__KEY_OPTION": {
    "options": [
      "space",
      "up arrow",
      "down arrow",
      "right arrow",
      "left arrow",
      "any",
      "a",
      "b",
      "c",
      "d",
      "e",
      "f",
      "g",
      "h",
      "i",
      "j",
      "k",
      "l",
      "m",
      "n",
      "o",
      "p",
      "q",
      "r",
      "s",
      "t",
      "u",
      "v",
      "w",
      "x",
      "y",
      "z",
      "0",
      "1",
      "2",
      "3",
      "4",
      "5",
      "6",
      "7",
      "8",
      "9"
    ]
  },
  "event_whengreaterthan__WHENGREATERTHANMENU": {
    "options": [
      "LOUDNESS",
      "TIMER"
    ]
  },
  "event_whenbackdropswitchesto__BACKDROP": {
    "provider": "stageCostumes"
  },
  "motion_setrotationstyle__STYLE": {
    "options": [
      "left-right",
      "don't rotate",
      "all around"
    ]
  },
  "looks_changeeffectby__EFFECT": {
    "options": [
      "COLOR",
      "FISHEYE",
      "WHIRL",
      "PIXELATE",
      "MOSAIC",
      "BRIGHTNESS",
      "GHOST"
    ]
  },
  "looks_gotofrontback__FRONT_BACK": {
    "options": [
      "front",
      "back"
    ]
  },
  "looks_goforwardbackwardlayers__FORWARD_BACKWARD": {
    "options": [
      "forward",
      "backward"
    ]
  },
  "looks_numbername__NUMBER_NAME": {
    "options": [
      "number",
      "name"
    ]
  },
  "sound_effect__EFFECT": {
    "options": [
      "PITCH",
      "PAN"
    ]
  },
  "sensing_setdragmode__DRAG_MODE": {
    "options": [
      "draggable",
      "not draggable"
    ]
  },
  "sensing_current__CURRENTMENU": {
    "options": [
      "YEAR",
      "MONTH",
      "DATE",
      "DAYOFWEEK",
      "HOUR",
      "MINUTE",
      "SECOND"
    ]
  },
  "sensing_of__PROPERTY": {
    "options": [
      "x position",
      "y position",
      "direction",
      "costume #",
      "costume name",
      "size",
      "volume",
      "backdrop #",
      "backdrop name"
    ],
    "provider": "sensingOfProperties"
  },
  "operator_mathop__OPERATOR": {
    "options": [
      "abs",
      "floor",
      "ceiling",
      "sqrt",
      "sin",
      "cos",
      "tan",
      "asin",
      "acos",
      "atan",
      "ln",
      "log",
      "e ^",
      "10 ^"
    ]
  },
  "control_stop__STOP_OPTION": {
    "options": [
      "all",
      "this script",
      "other scripts in sprite"
    ]
  },
  "data_listindexall__INDEX": {
    "options": [
      "1",
      "last",
      "all"
    ]
  },
  "data_listindexrandom__INDEX": {
    "options": [
      "1",
      "last",
      "random"
    ]
  },
  "motion_align_scene__ALIGNMENT": {
    "options": [
      "bottom-left",
      "bottom-right",
      "middle",
      "top-left",
      "top-right"
    ]
  }
};

export const coreExtensionIds: readonly string[] = ["pen"];
