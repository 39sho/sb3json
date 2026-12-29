import {
  parse,
  parseTree,
  printParseErrorCode,
  type Node,
  type ParseError,
} from "jsonc-parser";
import { error, fromJsoncLocation, type Diagnostic } from "./errors.ts";

export interface ParsedJson {
  value: unknown;
  tree: Node | undefined;
  diagnostics: Diagnostic[];
}

/**
 * Parse strictly valid JSON (no comments, no trailing commas).
 * JSON syntax errors are reported with exact 1-based line/column.
 */
export function parseJsonText(text: string): ParsedJson {
  const errors: ParseError[] = [];
  const tree = parseTree(text, errors, {
    disallowComments: true,
    allowTrailingComma: false,
    allowEmptyContent: false,
  });
  if (errors.length > 0) {
    const diagnostics = errors.map((e) =>
      error(
        "E_JSON_SYNTAX",
        `JSON構文エラー: ${printParseErrorCode(e.error)}`,
        [],
      ),
    );
    // Attach exact error offsets (they are on the ParseError objects).
    const withLocations = diagnostics.map((d, i) => ({
      ...d,
      location: fromJsoncLocation(text, errors[i]!.offset),
    }));
    return { value: undefined, tree, diagnostics: withLocations };
  }
  const value = parse(text, undefined, {
    disallowComments: true,
    allowTrailingComma: false,
    allowEmptyContent: false,
  });
  return { value, tree, diagnostics: [] };
}
