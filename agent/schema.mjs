// Formato de public/congressos.json. Usado pelo agente (API) e por scripts/validar.mjs.
import { z } from "zod";
import { readFileSync } from "node:fs";

export const AREAS = JSON.parse(readFileSync(new URL("./areas.json", import.meta.url), "utf8")).areas;
export const ESPECIALIDADES = AREAS.flatMap((a) => a.especialidades);
export const AREA_DE = Object.fromEntries(AREAS.flatMap((a) => a.especialidades.map((e) => [e, a.area])));

const dataISO = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "use AAAA-MM-DD");

export const Congresso = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/).describe("slug curto e estável, ex.: cbc-2027"),
  nome: z.string(),
  sigla: z.string(),
  area: z.enum(AREAS.map((a) => a.area)),
  tema: z.enum(ESPECIALIDADES).describe("especialidade, exatamente como em agent/areas.json"),
  sociedade: z.string().nullable(),
  inicio: dataISO,
  fim: dataISO,
  cidade: z.string(),
  uf: z.string().length(2),
  regiao: z.enum(["Norte", "Nordeste", "Centro-Oeste", "Sudeste", "Sul"]),
  local: z.string().nullable(),
  lat: z.number().min(-34).max(6),
  lng: z.number().min(-74).max(-34),
  aeroporto: z.string().nullable().describe("IATA do aeroporto mais próximo; SAO para São Paulo, RIO para o Rio"),
  site: z.string().nullable(),
  fonte: z.string().url(),
  fonteTipo: z.enum(["oficial", "agregador"]),
  statusData: z.enum(["divulgada", "a_confirmar"]),
  submissao: z.object({
    status: z.enum(["nao_divulgado", "aberto", "encerrado"]),
    prazo: dataISO.nullable(),
    link: z.string().nullable(),
    observacao: z.string().nullable(),
  }),
  inscricaoAcademico: z.number().nullable().describe("menor valor de inscrição para acadêmico, em reais"),
  verificado: z.boolean().default(false),
  atualizadoEm: dataISO.optional(),
});

export const ItemRadar = z.object({
  nome: z.string(), area: z.enum(AREAS.map((a) => a.area)), tema: z.string(), nota: z.string(), site: z.string().nullable(),
});

export const Arquivo = z.object({
  atualizadoEm: z.string(),
  origemDados: z.string(),
  ultimoRodizio: z.enum(["A", "B", "AB"]).optional(),
  congressos: z.array(Congresso),
  radar: z.array(ItemRadar),
}).superRefine((d, ctx) => {
  const ids = new Set();
  d.congressos.forEach((c, i) => {
    if (ids.has(c.id)) ctx.addIssue({ code: "custom", path: ["congressos", i, "id"], message: `id repetido: ${c.id}` });
    ids.add(c.id);
    if (c.fim < c.inicio) ctx.addIssue({ code: "custom", path: ["congressos", i, "fim"], message: "fim antes do início" });
    if (AREA_DE[c.tema] !== c.area) ctx.addIssue({ code: "custom", path: ["congressos", i, "area"], message: `"${c.tema}" pertence a "${AREA_DE[c.tema]}"` });
  });
});
