// Gera o contorno do Brasil (SVG path) a partir do world-atlas. Roda uma vez: node scripts/gerar-mapa.mjs
import { readFileSync, writeFileSync } from "node:fs";
import { feature } from "topojson-client";
const topo = JSON.parse(readFileSync("node_modules/world-atlas/countries-50m.json", "utf8"));
const br = feature(topo, topo.objects.countries).features.find((f) => f.id === "076");
const K = 15, LON0 = -74, LAT0 = 5.5;
const px = ([lon, lat]) => [((lon - LON0) * K).toFixed(1), ((LAT0 - lat) * K).toFixed(1)];
const polys = br.geometry.type === "MultiPolygon" ? br.geometry.coordinates : [br.geometry.coordinates];
let d = "";
for (const poly of polys) for (const ring of poly) {
  if (ring.length < 8) continue; // descarta ilhotas
  d += "M" + ring.map((c) => px(c).join(",")).join("L") + "Z";
}
writeFileSync("public/brasil-path.txt", d);
console.log("path chars:", d.length);
