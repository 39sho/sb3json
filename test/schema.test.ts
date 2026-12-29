import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { parseProjectSource } from "../src/validate.ts";
import { projectJsonSchema, ProjectSchema } from "../src/schema/index.ts";
import { catalog } from "../src/catalog/index.ts";

const root = new URL("../", import.meta.url);

test("examples/cat.sb3.json satisfies the Zod source schema", () => {
  const text = readFileSync(new URL("examples/cat.sb3.json", root), "utf8");
  const result = ProjectSchema.safeParse(JSON.parse(text));
  assert.equal(result.success, true);
});

test("schema rejects missing costumes and boolean slot values", () => {
  const missing = ProjectSchema.safeParse({
    sb3json: 1,
    targets: [{ isStage: true, name: "Stage", costumes: [] }],
  });
  assert.equal(missing.success, false);

  const booleanSlot = ProjectSchema.safeParse({
    sb3json: 1,
    targets: [
      {
        isStage: true,
        name: "Stage",
        costumes: [{ name: "b", file: "b.svg" }],
        blocks: [{ op: "looks_show", MESSAGE: true }],
      },
    ],
  });
  assert.equal(booleanSlot.success, false);
});

test("schema rejects unknown top-level keys", () => {
  const result = ProjectSchema.safeParse({ sb3json: 1, targets: [], extra: true });
  assert.equal(result.success, false);
});

test("schema enforces Scratch layerOrder ranges", () => {
  const base = () => ({
    sb3json: 1,
    targets: [
      {
        isStage: true,
        name: "Stage",
        costumes: [{ name: "b", file: "b.svg" }],
      },
      {
        isStage: false,
        name: "Sprite1",
        costumes: [{ name: "c", file: "c.svg" }],
      },
    ],
  });
  const ok = base();
  (ok.targets[0] as Record<string, unknown>).layerOrder = 0;
  (ok.targets[1] as Record<string, unknown>).layerOrder = 1;
  assert.equal(ProjectSchema.safeParse(ok).success, true);

  const stageBad = base();
  (stageBad.targets[0] as Record<string, unknown>).layerOrder = 1;
  assert.equal(ProjectSchema.safeParse(stageBad).success, false);

  const spriteBad = base();
  (spriteBad.targets[1] as Record<string, unknown>).layerOrder = 0;
  assert.equal(ProjectSchema.safeParse(spriteBad).success, false);
});

test("generated JSON Schema matches schema/sb3json.schema.json", () => {
  const generated = JSON.stringify(projectJsonSchema(), null, 2) + "\n";
  const onDisk = readFileSync(new URL("schema/sb3json.schema.json", root), "utf8");
  assert.equal(generated, onDisk);
});

test("JSON syntax errors have line:column and no semantic cascade", () => {
  const text = `{
  "sb3json": 1,
  "targets": [
    { "isStage": true, }
  ]
}`;
  const result = parseProjectSource(text, catalog);
  assert.equal(result.project, undefined);
  assert.equal(result.diagnostics.length >= 1, true);
  assert.equal(result.diagnostics[0]!.code, "E_JSON_SYNTAX");
  assert.equal(result.diagnostics[0]!.location?.line, 4);
});

test("Zod diagnostics carry source locations", () => {
  const text = `{
  "sb3json": 1,
  "targets": [
    { "isStage": true, "name": "Stage", "costumes": [] }
  ]
}`;
  const result = parseProjectSource(text, catalog);
  assert.equal(result.project, undefined);
  assert.ok(result.diagnostics.some((d) => d.code === "E_SCHEMA"));
  for (const d of result.diagnostics) {
    assert.ok(d.location, `missing location for ${d.message}`);
  }
});
