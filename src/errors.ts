import { findNodeAtLocation, type Node } from "jsonc-parser";

export type JsonPath = (string | number)[];

export interface SourceLocation {
  /** 1-based line */
  line: number;
  /** 1-based column */
  column: number;
}

export interface Diagnostic {
  severity: "error" | "warning";
  /** Stable machine-readable diagnostic code, e.g. E_SCHEMA, E_UNKNOWN_OPCODE */
  code: string;
  message: string;
  /** JSON Pointer tokens from the root of the source document */
  path: JsonPath;
  /** Present when the exact source location is already known (e.g. JSON syntax errors) */
  location?: SourceLocation;
}

export function error(code: string, message: string, path: JsonPath = []): Diagnostic {
  return { severity: "error", code, message, path };
}

export function warning(code: string, message: string, path: JsonPath = []): Diagnostic {
  return { severity: "warning", code, message, path };
}

export function hasErrors(diagnostics: readonly Diagnostic[]): boolean {
  return diagnostics.some((d) => d.severity === "error");
}

/** Convert a path to an RFC 6901 JSON Pointer. */
export function toJsonPointer(path: JsonPath): string {
  if (path.length === 0) return "";
  return (
    "/" +
    path
      .map((segment) => String(segment).replaceAll("~", "~0").replaceAll("/", "~1"))
      .join("/")
  );
}

/** Convert a zero-based character offset to 1-based line/column. */
export function fromJsoncLocation(text: string, offset: number): SourceLocation {
  let line = 1;
  let column = 1;
  const limit = Math.max(0, Math.min(offset, text.length));
  for (let i = 0; i < limit; i++) {
    if (text.charCodeAt(i) === 10) {
      line++;
      column = 1;
    } else {
      column++;
    }
  }
  return { line, column };
}

function locateNodeOffset(tree: Node | undefined, path: JsonPath): number | undefined {
  if (!tree) return undefined;
  let currentPath = path.slice();
  let node = findNodeAtLocation(tree, currentPath);
  while (!node && currentPath.length > 0) {
    currentPath = currentPath.slice(0, -1);
    node = findNodeAtLocation(tree, currentPath);
  }
  return (node ?? tree).offset;
}

/** Fill missing locations from the JSON tree and text. */
export function attachLocations(
  diagnostics: readonly Diagnostic[],
  text: string,
  tree: Node | undefined,
): Diagnostic[] {
  return diagnostics.map((d) => {
    if (d.location) return d;
    const offset = locateNodeOffset(tree, d.path);
    if (offset === undefined) return d;
    return { ...d, location: fromJsoncLocation(text, offset) };
  });
}

/** Human-readable single-line rendering. */
export function formatDiagnostic(d: Diagnostic): string {
  const pointer = toJsonPointer(d.path);
  const where = d.location
    ? `${d.location.line}:${d.location.column}`
    : pointer
      ? pointer
      : "(root)";
  const pathPart = pointer && d.location ? ` at ${pointer}` : "";
  return `${where}${pathPart} ${d.severity} [${d.code}]: ${d.message}`;
}

export function formatDiagnostics(
  diagnostics: readonly Diagnostic[],
  text?: string,
  tree?: Node,
): string {
  const resolved = text ? attachLocations(diagnostics, text, tree) : diagnostics;
  return resolved.map(formatDiagnostic).join("\n");
}
