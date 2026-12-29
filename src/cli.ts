#!/usr/bin/env node
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { catalog } from "./catalog/index.ts";
import { compileProject } from "./compile.ts";
import { decompileSb3 } from "./decompile.ts";
import { formatDiagnostics, hasErrors, type Diagnostic } from "./errors.ts";
import { projectJsonSchema } from "./schema/index.ts";
import { parseProjectSource } from "./validate.ts";
import { validateWithScratchParser } from "./sb3.ts";

interface ParsedArgs {
  positional: string[];
  flags: Map<string, string | true>;
}

function parseArgs(argv: string[]): ParsedArgs {
  const positional: string[] = [];
  const flags = new Map<string, string | true>();
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]!;
    if (arg.startsWith("--")) {
      const eq = arg.indexOf("=");
      if (eq >= 0) {
        flags.set(arg.slice(2, eq), arg.slice(eq + 1));
      } else {
        const next = argv[i + 1];
        if (next !== undefined && !next.startsWith("-")) {
          flags.set(arg.slice(2), next);
          i++;
        } else {
          flags.set(arg.slice(2), true);
        }
      }
    } else if (arg === "-o" || arg === "-h") {
      if (arg === "-h") {
        flags.set("help", true);
      } else {
        const next = argv[++i];
        if (next === undefined) throw new Error("-o の値がありません");
        flags.set("output", next);
      }
    } else {
      positional.push(arg);
    }
  }
  return { positional, flags };
}

function usage(): string {
  return `Usage:
  sb3json validate <source.sb3.json>
  sb3json build <source.sb3.json> [-o out.sb3]
  sb3json decompile <input.sb3> [-o out.sb3.json]
  sb3json schema
`;
}

function printDiagnostics(diagnostics: Diagnostic[], text?: string, tree?: Parameters<typeof formatDiagnostics>[2]): void {
  if (diagnostics.length === 0) return;
  const out = formatDiagnostics(diagnostics, text, tree);
  console.error(out);
}

function cmdValidate(args: ParsedArgs): number {
  const file = args.positional[0];
  if (!file) {
    console.error("validate: 入力ファイルを指定してください");
    return 2;
  }
  const text = readFileSync(file, "utf8");
  const result = parseProjectSource(text, catalog);
  printDiagnostics(result.diagnostics, text, result.tree);
  if (hasErrors(result.diagnostics)) return 1;
  console.log(`${file}: OK`);
  return 0;
}

async function cmdBuild(args: ParsedArgs): Promise<number> {
  const file = args.positional[0];
  if (!file) {
    console.error("build: 入力ファイルを指定してください");
    return 2;
  }
  const text = readFileSync(file, "utf8");
  const parsed = parseProjectSource(text, catalog);
  printDiagnostics(parsed.diagnostics, text, parsed.tree);
  if (hasErrors(parsed.diagnostics) || !parsed.project) return 1;

  const outFlag = args.flags.get("output");
  const outPath =
    typeof outFlag === "string"
      ? outFlag
      : file.endsWith(".sb3.json")
        ? `${file.slice(0, -".sb3.json".length)}.sb3`
        : `${file}.sb3`;

  const compiled = compileProject(parsed.project, catalog, { baseDir: dirname(resolve(file)) });
  printDiagnostics(compiled.diagnostics, text, parsed.tree);
  if (hasErrors(compiled.diagnostics) || !compiled.sb3) return 1;

  try {
    await validateWithScratchParser(compiled.sb3);
  } catch (e) {
    console.error(`scratch-parser 検証に失敗しました:\n${(e as Error).message}`);
    return 1;
  }

  mkdirSync(dirname(resolve(outPath)), { recursive: true });
  writeFileSync(outPath, compiled.sb3);
  console.log(`Wrote ${outPath} (${compiled.sb3.length} bytes)`);
  return 0;
}

function cmdDecompile(args: ParsedArgs): number {
  const file = args.positional[0];
  if (!file) {
    console.error("decompile: 入力ファイルを指定してください");
    return 2;
  }
  const bytes = new Uint8Array(readFileSync(file));
  const result = decompileSb3(bytes, catalog);
  const outFlag = args.flags.get("output");
  const outPath =
    typeof outFlag === "string"
      ? outFlag
      : file.endsWith(".sb3")
        ? `${file.slice(0, -".sb3".length)}.sb3.json`
        : `${file}.sb3.json`;
  const baseDir = dirname(resolve(outPath));
  mkdirSync(baseDir, { recursive: true });
  writeFileSync(outPath, JSON.stringify(result.source, null, 2) + "\n", "utf8");
  for (const [rel, data] of result.assets) {
    const target = join(baseDir, rel);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, data);
  }
  console.log(`Wrote ${outPath} (${result.assets.size} assets)`);
  return 0;
}

function cmdSchema(): number {
  console.log(JSON.stringify(projectJsonSchema(), null, 2));
  return 0;
}

async function main(): Promise<number> {
  let args: ParsedArgs;
  try {
    args = parseArgs(process.argv.slice(2));
  } catch (e) {
    console.error((e as Error).message);
    console.error(usage());
    return 2;
  }
  if (args.flags.has("help") || args.positional.length === 0) {
    console.log(usage());
    return args.positional.length === 0 ? 2 : 0;
  }
  const command = args.positional[0]!;
  const rest: ParsedArgs = { positional: args.positional.slice(1), flags: args.flags };
  try {
    switch (command) {
      case "validate":
        return cmdValidate(rest);
      case "build":
        return await cmdBuild(rest);
      case "decompile":
        return cmdDecompile(rest);
      case "schema":
        return cmdSchema();
      default:
        console.error(`不明なコマンドです: ${command}`);
        console.error(usage());
        return 2;
    }
  } catch (e) {
    console.error((e as Error).stack ?? String(e));
    return 1;
  }
}

const code = await main();
process.exitCode = code;
