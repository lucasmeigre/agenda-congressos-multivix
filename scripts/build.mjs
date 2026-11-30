// Gera dist/ para publicar (GitHub Pages etc.): envolve public/index.html num documento HTML completo.
import { mkdirSync, readFileSync, writeFileSync, copyFileSync } from "node:fs";
mkdirSync("dist", { recursive: true });
const corpo = readFileSync("public/index.html", "utf8");
writeFileSync("dist/index.html", `<!doctype html>\n<html lang="pt-BR">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">\n</head>\n<body>\n${corpo}\n</body>\n</html>\n`);
for (const f of ["congressos.json", "brasil-path.txt"]) copyFileSync(`public/${f}`, `dist/${f}`);
console.log("dist/ pronto");
