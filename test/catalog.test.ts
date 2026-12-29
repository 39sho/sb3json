import assert from "node:assert/strict";
import { test } from "node:test";
import { catalog } from "../src/catalog/index.ts";

const providers = new Set([
  "targetCostumes",
  "stageCostumes",
  "targetSounds",
  "touchingObject",
  "distanceTo",
  "sensingOfObject",
  "cloneOption",
  "gotoMenu",
  "pointTowardsMenu",
  "sensingOfProperties",
]);

test("catalog covers core + pen with consistent menu/shadow references", () => {
  assert.ok(catalog.blocks.size >= 150);
  assert.deepEqual([...catalog.extensions], ["pen"]);

  for (const block of catalog.blocks.values()) {
    assert.ok(["hat", "stack", "cap", "reporter", "boolean"].includes(block.shape), block.opcode);
    for (const input of block.inputs ?? []) {
      if (input.type === "menu") {
        assert.ok(input.menu, `${block.opcode}.${input.name} missing menu`);
        assert.ok(catalog.menus.has(input.menu), `${block.opcode}.${input.name} unknown menu ${input.menu}`);
        assert.ok(input.shadow, `${block.opcode}.${input.name} missing shadow`);
        assert.ok(input.shadow.field.length > 0);
        assert.equal(input.shadow.opcode, input.menu);
      }
      if (input.type === "boolean" || input.type === "stack") {
        assert.equal(input.shadow, undefined, `${block.opcode}.${input.name} must not have a shadow`);
      }
    }
    for (const field of block.fields ?? []) {
      if (field.type === "menu") {
        assert.ok(field.menu, `${block.opcode}.${field.name} missing menu`);
        assert.ok(catalog.menus.has(field.menu), `${block.opcode}.${field.name} unknown menu ${field.menu}`);
      }
    }
  }

  for (const [id, menu] of catalog.menus) {
    if (menu.provider) assert.ok(providers.has(menu.provider), `${id} unknown provider ${menu.provider}`);
    if (!menu.provider) {
      assert.ok(menu.options && menu.options.length > 0, `${id} has neither options nor provider`);
    }
  }

  // Spot checks for serialization-sensitive details
  for (const opcode of [
    "event_whenflagclicked",
    "motion_movesteps",
    "looks_sayforsecs",
    "looks_switchcostumeto",
    "control_stop",
    "event_broadcast",
    "event_whenbroadcastreceived",
    "sensing_current",
    "pen_clear",
    "pen_setPenColorToColor",
    "pen_changePenColorParamBy",
    "procedures_definition",
    "procedures_call",
    "argument_reporter_string_number",
    "argument_reporter_boolean",
  ]) {
    assert.ok(catalog.blocks.has(opcode), `missing ${opcode}`);
  }
  assert.equal(catalog.blocks.has("sensing_currentmenu"), false);
  assert.equal(catalog.blocks.get("control_stop")?.mutationRule, "control_stop");
  assert.equal(catalog.blocks.get("control_stop")?.shapeByField?.field, "STOP_OPTION");
  assert.equal(catalog.blocks.get("pen_changePenColorParamBy")?.extension, "pen");
  const penMenuInput = catalog.blocks.get("pen_changePenColorParamBy")?.inputs?.find((i) => i.name === "COLOR_PARAM");
  assert.equal(penMenuInput?.shadow?.field, "colorParam");
  const currentField = catalog.blocks.get("sensing_current")?.fields?.find((f) => f.name === "CURRENTMENU");
  assert.ok(currentField?.menu);
  assert.ok(catalog.menus.get(currentField.menu)?.options?.includes("YEAR"));
  assert.equal(catalog.menus.get(currentField.menu)?.caseInsensitive, true);
  assert.equal(
    catalog.menus.get("looks_changeeffectby__EFFECT")?.caseInsensitive,
    true,
  );
  assert.ok(
    catalog.menus.get("control_stop__STOP_OPTION")?.options?.includes("other scripts in stage"),
  );
  assert.equal(
    catalog.blocks.get("procedures_call")?.special,
    "procedure_call",
  );
});
