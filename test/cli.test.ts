import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { validateWithScratchParser } from "../src/sb3.ts";
import { makeTempDir, removeDir } from "./helpers.ts";

const cliPath = fileURLToPath(new URL("../src/cli.ts", import.meta.url));
const examplePath = fileURLToPath(new URL("../examples/cat.sb3.json", import.meta.url));

function runNode(args: string[], cwd?: string): string {
  return execFileSync(process.execPath, [cliPath, ...args], {
    encoding: "utf8",
    ...(cwd ? { cwd } : {}),
  });
}

test("CLI validate/build/decompile roundtrip", async () => {
  const dir = makeTempDir();
  try {
    const validateOut = runNode(["validate", examplePath]);
    assert.match(validateOut, /OK/);

    const sb3Path = join(dir, "cat.sb3");
    const buildOut = runNode(["build", examplePath, "-o", sb3Path]);
    assert.match(buildOut, /Wrote/);
    const sb3 = new Uint8Array(readFileSync(sb3Path));
    const validated = await validateWithScratchParser(sb3);
    assert.equal(validated.project.projectVersion, 3);

    const outSource = join(dir, "out", "cat.sb3.json");
    const decOut = runNode(["decompile", sb3Path, "-o", outSource]);
    assert.match(decOut, /Wrote/);
    assert.ok(existsSync(outSource));
    assert.ok(existsSync(join(dir, "out", "assets")));
    assert.match(runNode(["validate", outSource]), /OK/);

    // Rebuild decompiled source and compare bytes
    const rebuiltPath = join(dir, "out", "cat2.sb3");
    runNode(["build", outSource, "-o", rebuiltPath]);
    assert.deepEqual(readFileSync(rebuiltPath), readFileSync(sb3Path));
  } finally {
    removeDir(dir);
  }
});

test("CLI build output is reproducible across timezones", () => {
  const dir = makeTempDir();
  try {
    const utcPath = join(dir, "utc.sb3");
    const nyPath = join(dir, "ny.sb3");
    const tokyoPath = join(dir, "tokyo.sb3");
    execFileSync(process.execPath, [cliPath, "build", examplePath, "-o", utcPath], {
      env: { ...process.env, TZ: "UTC" },
    });
    execFileSync(process.execPath, [cliPath, "build", examplePath, "-o", nyPath], {
      env: { ...process.env, TZ: "America/New_York" },
    });
    execFileSync(process.execPath, [cliPath, "build", examplePath, "-o", tokyoPath], {
      env: { ...process.env, TZ: "Asia/Tokyo" },
    });
    assert.deepEqual(readFileSync(nyPath), readFileSync(utcPath));
    assert.deepEqual(readFileSync(tokyoPath), readFileSync(utcPath));
  } finally {
    removeDir(dir);
  }
});

test("CLI reports located diagnostics and does not write output on failure", () => {
  const dir = makeTempDir();
  try {
    const badPath = join(dir, "bad.sb3.json");
    const bad = readFileSync(examplePath, "utf8").replace('"STEPS": 10', '"STEPS": "ten"');
    writeFileSync(badPath, bad, "utf8");
    const sb3Path = join(dir, "bad.sb3");
    const result = spawnSync(process.execPath, [cliPath, "build", badPath, "-o", sb3Path], {
      encoding: "utf8",
    });
    assert.equal(result.status, 1);
    assert.match(result.stderr, /E_INPUT_SHAPE/);
    assert.match(result.stderr, /\d+:\d+ at \/targets\/1\/blocks\/0\/next\/0\/STEPS/);
    assert.equal(existsSync(sb3Path), false);
  } finally {
    removeDir(dir);
  }
});
