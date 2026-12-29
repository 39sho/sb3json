import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { projectJsonSchema } from "./index.ts";

const outPath = fileURLToPath(new URL("../../schema/sb3json.schema.json", import.meta.url));
mkdirSync(fileURLToPath(new URL("../../schema/", import.meta.url)), { recursive: true });
const json = JSON.stringify(projectJsonSchema(), null, 2) + "\n";
writeFileSync(outPath, json, "utf8");
console.log(`Wrote ${outPath}`);
