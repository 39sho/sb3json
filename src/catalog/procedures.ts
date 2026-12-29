import type { BlockSpec } from "./types.ts";

/**
 * Custom block (procedure) support blocks.
 *
 * procedures_definition / procedures_call carry DSL-level keys (PROCCODE,
 * ARG_NAMES, ARGS, WARP) and compile to Scratch mutations/prototype blocks.
 */
export const procedureBlockSpecs: readonly BlockSpec[] = [
  {
    opcode: "procedures_definition",
    shape: "hat",
    special: "procedure_definition",
  },
  {
    opcode: "procedures_call",
    shape: "stack",
    special: "procedure_call",
  },
  {
    opcode: "argument_reporter_string_number",
    shape: "reporter",
    special: "argument_reporter",
    fields: [{ name: "VALUE", type: "string" }],
  },
  {
    opcode: "argument_reporter_boolean",
    shape: "boolean",
    special: "argument_reporter",
    fields: [{ name: "VALUE", type: "string" }],
  },
];
