import type { Block } from "./schema/index.ts";

export type ProcedureArgType = "s" | "n" | "b";

export interface ProcedureSignature {
  proccode: string;
  argNames: string[];
  argTypes: ProcedureArgType[];
  /** Deterministic argument IDs used in Scratch mutations (a1, a2, ...) */
  argIds: string[];
  /** JSON-parsable default strings ("false" for booleans, "" otherwise) */
  argDefaults: string[];
  warp: boolean;
}

export interface ProcedureIssue {
  code: string;
  message: string;
  pathSuffix: (string | number)[];
}

export interface ProcedureDefinitionParse {
  signature?: ProcedureSignature;
  issues: ProcedureIssue[];
}

export const PROCEDURE_DEFINITION_KEYS = ["op", "next", "PROCCODE", "ARG_NAMES", "WARP"] as const;
export const PROCEDURE_CALL_KEYS = ["op", "next", "PROCCODE", "ARGS"] as const;

/** Extract argument types from a Scratch proccode in placeholder order. */
export function parseProcCodeTypes(proccode: string): ProcedureArgType[] {
  const types: ProcedureArgType[] = [];
  for (const match of proccode.matchAll(/%([snb])/g)) {
    types.push(match[1] as ProcedureArgType);
  }
  return types;
}

/** Parse and validate the DSL-level fields of a procedures_definition block. */
export function parseProcedureDefinitionBlock(block: Block): ProcedureDefinitionParse {
  const issues: ProcedureIssue[] = [];
  const proccode = block.PROCCODE;
  if (typeof proccode !== "string" || proccode.length === 0) {
    issues.push({
      code: "E_PROCCODE",
      message: "PROCCODE（空でない文字列）が必要です",
      pathSuffix: ["PROCCODE"],
    });
    return { issues };
  }

  const argTypes = parseProcCodeTypes(proccode);
  let argNames: string[] = [];
  const rawNames = block.ARG_NAMES;
  if (rawNames !== undefined) {
    if (!Array.isArray(rawNames) || !rawNames.every((n): n is string => typeof n === "string")) {
      issues.push({
        code: "E_ARG_NAMES",
        message: "ARG_NAMES は文字列の配列である必要があります",
        pathSuffix: ["ARG_NAMES"],
      });
    } else if (rawNames.some((n) => n.length === 0)) {
      issues.push({
        code: "E_ARG_NAMES",
        message: "引数名は空にできません",
        pathSuffix: ["ARG_NAMES"],
      });
    } else {
      argNames = rawNames;
    }
  }

  if (issues.length === 0 && argTypes.length !== argNames.length) {
    issues.push({
      code: "E_ARG_ARITY",
      message: `PROCCODE のプレースホルダー数 (${argTypes.length}) と ARG_NAMES の数 (${argNames.length}) が一致しません`,
      pathSuffix: ["ARG_NAMES"],
    });
  }

  if (issues.length === 0) {
    const seen = new Set<string>();
    for (let i = 0; i < argNames.length; i++) {
      const name = argNames[i]!;
      if (seen.has(name)) {
        issues.push({
          code: "E_DUPLICATE_ARGUMENT",
          message: `引数名が重複しています: ${name}`,
          pathSuffix: ["ARG_NAMES", i],
        });
      }
      seen.add(name);
    }
  }

  let warp = false;
  if (block.WARP !== undefined) {
    if (typeof block.WARP !== "boolean") {
      issues.push({
        code: "E_WARP",
        message: "WARP は true または false である必要があります",
        pathSuffix: ["WARP"],
      });
    } else {
      warp = block.WARP;
    }
  }

  if (issues.length > 0) return { issues };

  const argIds = argNames.map((_, i) => `a${i + 1}`);
  const argDefaults = argTypes.map((t) => (t === "b" ? "false" : ""));
  return {
    signature: { proccode, argNames, argTypes, argIds, argDefaults, warp },
    issues: [],
  };
}
