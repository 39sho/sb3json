import { coreBlockSpecs, coreExtensionIds, coreMenuSpecs } from "./generated.ts";
import { procedureBlockSpecs } from "./procedures.ts";
import type { BlockSpec, Catalog, MenuSpec } from "./types.ts";

const blocks = new Map<string, BlockSpec>();
for (const spec of [...coreBlockSpecs, ...procedureBlockSpecs]) {
  blocks.set(spec.opcode, spec);
}

const menus = new Map<string, MenuSpec>(
  Object.entries(coreMenuSpecs).map(([id, spec]) => [id, { ...spec }]),
);

// The VM lowercases these dropdown values before matching; older SB3 files
// commonly contain lowercase variants (e.g. "ghost", "pitch").
for (const id of [
  "event_whengreaterthan__WHENGREATERTHANMENU",
  "looks_changeeffectby__EFFECT",
  "operator_mathop__OPERATOR",
  "sensing_current__CURRENTMENU",
  "sound_effect__EFFECT",
]) {
  const menu = menus.get(id);
  if (menu) menu.caseInsensitive = true;
}

// The VM accepts the legacy stage variant for "stop other scripts".
const stopMenu = menus.get("control_stop__STOP_OPTION");
if (stopMenu?.options && !stopMenu.options.includes("other scripts in stage")) {
  stopMenu.options = [...stopMenu.options, "other scripts in stage"];
}

const extensions = new Set<string>(coreExtensionIds);

/** Built-in catalog: Scratch 3 standard blocks + procedures + pen extension. */
export const catalog: Catalog = { blocks, menus, extensions };
