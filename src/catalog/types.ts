/** Block catalog types shared by the semantic validator, compiler and decompiler. */

export type BlockShape = "hat" | "stack" | "cap" | "reporter" | "boolean";

export type NumericInputType =
  | "number" // math_number (4)
  | "positive_number" // math_positive_number (5)
  | "whole_number" // math_whole_number (6)
  | "integer" // math_integer (7)
  | "angle"; // math_angle (8)

export type InputType =
  | NumericInputType
  | "string" // text (10)
  | "color" // colour_picker (9)
  | "boolean"
  | "stack"
  | "menu"
  | "broadcast"; // event_broadcast_menu (11)

export type FieldType = "string" | "number" | "menu" | "variable" | "list" | "broadcast";

export interface MenuShadowSpec {
  /** Shadow block opcode, e.g. sensing_keyoptions */
  opcode: string;
  /** Field name on the shadow block, e.g. KEY_OPTION */
  field: string;
  /** Value used when the shadow is obscured by a reporter */
  default?: string;
}

export interface InputSpec {
  name: string;
  type: InputType;
  /** Defaults to true */
  required?: boolean;
  /** Menu id when type === "menu" */
  menu?: string;
  /** Shadow block used for menu inputs */
  shadow?: MenuShadowSpec;
  /** Default shadow value from Scratch's toolbox (used when a reporter obscures the shadow) */
  defaultValue?: string;
}

export interface FieldSpec {
  name: string;
  type: FieldType;
  /** Defaults to true */
  required?: boolean;
  /** Menu id when type === "menu" */
  menu?: string;
}

export interface BlockSpec {
  opcode: string;
  shape: BlockShape;
  /** Extension id for extension blocks (e.g. "pen") */
  extension?: string;
  inputs?: readonly InputSpec[];
  fields?: readonly FieldSpec[];
  /**
   * Optional special compile rule for mutations generated from slot values
   * (e.g. control_stop hasnext).
   */
  mutationRule?: "control_stop";
  /**
   * Blocks with special source/compile rules (procedures) that bypass the
   * generic input/field catalog handling.
   */
  special?: "procedure_definition" | "procedure_call" | "argument_reporter";
  /**
   * Optional conditional shape rule. If set, shape depends on a field value
   * (control_stop is a cap except for "other scripts in sprite").
   */
  shapeByField?: { field: string; overrides: Record<string, BlockShape> };
}

export type MenuProvider =
  | "targetCostumes"
  | "stageCostumes"
  | "targetSounds"
  | "touchingObject"
  | "distanceTo"
  | "sensingOfObject"
  | "cloneOption"
  | "gotoMenu"
  | "pointTowardsMenu"
  | "sensingOfProperties";

export interface MenuSpec {
  /** Fixed options; mutually exclusive with provider */
  options?: readonly string[];
  /** Dynamic options derived from the project/target */
  provider?: MenuProvider;
  /**
   * Accept any letter case (for menus the VM lowercases at runtime, e.g. EFFECT).
   * The original value is preserved in project.json.
   */
  caseInsensitive?: boolean;
}

export interface Catalog {
  blocks: ReadonlyMap<string, BlockSpec>;
  menus: ReadonlyMap<string, MenuSpec>;
  extensions: ReadonlySet<string>;
}

export function primitiveCodeForNumeric(type: NumericInputType): number {
  switch (type) {
    case "number":
      return 4;
    case "positive_number":
      return 5;
    case "whole_number":
      return 6;
    case "integer":
      return 7;
    case "angle":
      return 8;
  }
}

/** Numeric shadow opcode name for debugging / decompilation. */
export function numericOpcode(type: NumericInputType): string {
  switch (type) {
    case "number":
      return "math_number";
    case "positive_number":
      return "math_positive_number";
    case "whole_number":
      return "math_whole_number";
    case "integer":
      return "math_integer";
    case "angle":
      return "math_angle";
  }
}

/** Default literal value for a numeric input type (used for obscured shadows). */
export function defaultNumericValue(type: NumericInputType): number {
  switch (type) {
    case "angle":
      return 90;
    case "positive_number":
    case "whole_number":
      return 1;
    default:
      return 0;
  }
}

export const DEFAULT_COLOR = "#9966ff";
