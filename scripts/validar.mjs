// Confere se public/congressos.json está no formato certo. Uso: node scripts/validar.mjs
import { readFileSync } from "node:fs";
import { Arquivo } from "../agent/schema.mjs";
const r = Arquivo.safeParse(JSON.parse(readFileSync("public/congressos.json", "utf8")));
if (!r.success) {
  for (const e of r.error.issues) console.error(`✗ ${e.path.join(".")}: ${e.message}`);
  process.exit(1);
}
console.log(`✓ congressos.json válido: ${r.data.congressos.length} congressos, ${r.data.radar.length} no radar`);
