import assert from "node:assert/strict";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { catalog } from "../src/catalog/index.ts";
import type { BlockSpec, InputSpec, MenuSpec } from "../src/catalog/types.ts";
import { compileProject } from "../src/compile.ts";
import { decompileSb3 } from "../src/decompile.ts";
import { hasErrors } from "../src/errors.ts";
import type { Block, Project } from "../src/schema/index.ts";
import { validateWithScratchParser } from "../src/sb3.ts";
import { parseProjectSource } from "../src/validate.ts";
import { makeTempDir, removeDir, writeAssetFiles } from "./helpers.ts";

const examplesDir = fileURLToPath(new URL("../examples/", import.meta.url));

function chooseMenu(menuId: string): string {
  const menu: MenuSpec | undefined = catalog.menus.get(menuId);
  assert.ok(menu, `missing menu ${menuId}`);
  if (menu.options && menu.options.length > 0) return menu.options[0]!;
  switch (menu.provider) {
    case "targetCostumes":
      return "cat";
    case "stageCostumes":
      return "backdrop1";
    case "targetSounds":
      return "";
    case "touchingObject":
    case "distanceTo":
    case "pointTowardsMenu":
      return "_mouse_";
    case "sensingOfObject":
      return "_stage_";
    case "cloneOption":
      return "_myself_";
    case "gotoMenu":
      return "_random_";
    case "sensingOfProperties":
      return "x position";
    default:
      throw new Error(`cannot choose value for menu ${menuId}`);
  }
}

function inputValue(input: InputSpec): unknown {
  switch (input.type) {
    case "stack":
      return [{ op: "motion_movesteps", STEPS: 1 }];
    case "boolean":
      return { op: "operator_equals", OPERAND1: 1, OPERAND2: 1 };
    case "menu":
      return chooseMenu(input.menu!);
    case "broadcast":
      return { broadcast: "go" };
    case "string":
      return "x";
    case "color":
      return "#ff0000";
    default:
      return 1;
  }
}

function blockObject(spec: BlockSpec): Record<string, unknown> {
  const block: Record<string, unknown> = { op: spec.opcode };
  for (const input of spec.inputs ?? []) {
    block[input.name] = inputValue(input);
  }
  for (const field of spec.fields ?? []) {
    switch (field.type) {
      case "menu":
        block[field.name] = chooseMenu(field.menu!);
        break;
      case "variable":
        block[field.name] = { var: "gvar" };
        break;
      case "list":
        block[field.name] = { list: "glist" };
        break;
      case "broadcast":
        block[field.name] = { broadcast: "go" };
        break;
      case "string":
        block[field.name] = "x";
        break;
      case "number":
        block[field.name] = 1;
        break;
    }
  }
  return block;
}

function projectForBlock(spec: BlockSpec): Project {
  const block = blockObject(spec);
  let scripts: Block[];
  if (spec.shape === "hat") {
    scripts = [block as Block];
  } else if (spec.shape === "reporter") {
    scripts = [
      {
        op: "event_whenflagclicked",
        next: [{ op: "looks_say", MESSAGE: block as Block }],
      },
    ];
  } else if (spec.shape === "boolean") {
    scripts = [
      {
        op: "event_whenflagclicked",
        next: [{ op: "control_if", CONDITION: block as Block }],
      },
    ];
  } else {
    scripts = [
      {
        op: "event_whenflagclicked",
        next: [block as Block],
      },
    ];
  }
  return {
    sb3json: 1,
    ...(spec.extension ? { extensions: [spec.extension] } : {}),
    targets: [
      {
        isStage: true,
        name: "Stage",
        variables: [{ name: "gvar", value: 0 }],
        lists: [{ name: "glist", value: [] }],
        broadcasts: ["go"],
        costumes: [
          {
            name: "backdrop1",
            file: "assets/backdrop.svg",
            rotationCenterX: 240,
            rotationCenterY: 180,
          },
        ],
      },
      {
        isStage: false,
        name: "Sprite1",
        costumes: [
          {
            name: "cat",
            file: "assets/cat.svg",
            rotationCenterX: 60,
            rotationCenterY: 60,
          },
        ],
        blocks: scripts,
      },
    ],
  };
}

test("every catalog block compiles, validates, and roundtrips", async () => {
  const tempDir = makeTempDir();
  let count = 0;
  try {
    for (const spec of [...catalog.blocks.values()].sort((a, b) => (a.opcode < b.opcode ? -1 : 1))) {
      if (spec.special) continue; // procedures blocks are covered by procedures.test.ts
      const source = projectForBlock(spec);
      const parsed = parseProjectSource(JSON.stringify(source, null, 2), catalog);
      assert.deepEqual(
        parsed.diagnostics,
        [],
        `${spec.opcode} parse diagnostics: ${JSON.stringify(parsed.diagnostics)}`,
      );
      assert.ok(parsed.project, spec.opcode);

      const compiled = compileProject(parsed.project, catalog, { baseDir: examplesDir });
      assert.equal(
        hasErrors(compiled.diagnostics),
        false,
        `${spec.opcode} compile errors: ${JSON.stringify(compiled.diagnostics)}`,
      );
      assert.ok(compiled.sb3, spec.opcode);
      assert.ok(compiled.projectJson, spec.opcode);

      try {
        await validateWithScratchParser(compiled.sb3);
      } catch (e) {
        assert.fail(`${spec.opcode} scratch-parser failed: ${(e as Error).message}`);
      }

      const decompiled = decompileSb3(compiled.sb3, catalog);
      writeAssetFiles(tempDir, decompiled.assets);
      const reparsed = parseProjectSource(JSON.stringify(decompiled.source), catalog);
      assert.deepEqual(
        reparsed.diagnostics,
        [],
        `${spec.opcode} decompiled parse diagnostics: ${JSON.stringify(reparsed.diagnostics)}`,
      );
      assert.ok(reparsed.project, spec.opcode);
      const recompiled = compileProject(reparsed.project, catalog, { baseDir: tempDir });
      assert.equal(
        hasErrors(recompiled.diagnostics),
        false,
        `${spec.opcode} recompile errors: ${JSON.stringify(recompiled.diagnostics)}`,
      );
      assert.deepEqual(recompiled.projectJson, compiled.projectJson, `${spec.opcode} project.json`);
      assert.deepEqual(recompiled.sb3, compiled.sb3, `${spec.opcode} sb3 bytes`);

      const decompiledAgain = decompileSb3(recompiled.sb3!, catalog);
      assert.equal(
        JSON.stringify(decompiledAgain.source),
        JSON.stringify(decompiled.source),
        `${spec.opcode} decompile idempotence`,
      );
      count++;
    }
    assert.ok(count >= 150, `only tested ${count} blocks`);
  } finally {
    removeDir(tempDir);
  }
});
