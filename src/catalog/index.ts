import { coreBlockSpecs, coreExtensionIds, coreMenuSpecs } from "./generated.ts";
import type { BlockSpec, Catalog, MenuSpec } from "./types.ts";

const blocks = new Map<string, BlockSpec>();
for (const spec of coreBlockSpecs) {
  blocks.set(spec.opcode, spec);
}

const menus = new Map<string, MenuSpec>(Object.entries(coreMenuSpecs));
const extensions = new Set<string>(coreExtensionIds);

/** Built-in catalog: Scratch 3 standard blocks + pen extension. */
export const catalog: Catalog = { blocks, menus, extensions };
