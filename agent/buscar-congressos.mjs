// Agente (via API da Anthropic) que busca congressos médicos no Brasil e atualiza public/congressos.json.
// Alternativa à tarefa agendada do Claude (ver AGENTE.md). Roda pelo GitHub Actions quando houver ANTHROPIC_API_KEY.
// Uso local: ANTHROPIC_API_KEY=... node agent/buscar-congressos.mjs [--dry-run]
//
// Etapa 1 (pesquisa): Claude com a ferramenta de busca na web levanta e confere os congressos.
// Etapa 2 (extração): Claude converte o relatório em JSON validado por um schema (zod).
// Etapa 3 (mesclagem): o script junta com o arquivo atual sem apagar nada e sem
//                      desfazer o que a coordenação marcou como "verificado".

import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod";
import { readFileSync, writeFileSync } from "node:fs";
import { AREAS, ESPECIALIDADES, Arquivo } from "./schema.mjs";

const ARQUIVO = "public/congressos.json";
const MODELO = "claude-opus-5-5";
const DRY_RUN = process.argv.includes("--dry-run");

const client = new Anthropic();
const hoje = new Date().toISOString().slice(0, 10);
const anoAtual = Number(hoje.slice(0, 4));
const atual = JSON.parse(readFileSync(ARQUIVO, "utf8"));

// ---------- Schema da extração (versão sem regex/limites, aceita pelas saídas estruturadas) ----------
const Congresso = z.object({
  id: z.string().describe("slug curto e estável, só letras minúsculas, números e hífen, ex.: cbc-2027"),
  nome: z.string(), sigla: z.string(),
  area: z.enum(AREAS.map((a) => a.area)),
  tema: z.enum(ESPECIALIDADES),
  sociedade: z.string().nullable(),
  inicio: z.string().describe("AAAA-MM-DD"), fim: z.string().describe("AAAA-MM-DD"),
  cidade: z.string(), uf: z.string(),
  regiao: z.enum(["Norte", "Nordeste", "Centro-Oeste", "Sudeste", "Sul"]),
  local: z.string().nullable(), lat: z.number(), lng: z.number(),
  aeroporto: z.string().nullable().describe("IATA; SAO para São Paulo, RIO para o Rio"),
  site: z.string().nullable(), fonte: z.string(),
  fonteTipo: z.enum(["oficial", "agregador"]), statusData: z.enum(["divulgada", "a_confirmar"]),
  submissao: z.object({
    status: z.enum(["nao_divulgado", "aberto", "encerrado"]),
    prazo: z.string().nullable(), link: z.string().nullable(), observacao: z.string().nullable(),
  }),
  inscricaoAcademico: z.number().nullable(),
});
const Resultado = z.object({
  congressos: z.array(Congresso),
  radar: z.array(z.object({ nome: z.string(), area: z.enum(AREAS.map((a) => a.area)), tema: z.string(), nota: z.string(), site: z.string().nullable() })),
});

// Rodízio: a busca da manhã (A) e a da noite (B) aprofundam metades diferentes das áreas.
const horaBrasilia = Number(new Intl.DateTimeFormat("en-US", { timeZone: "America/Sao_Paulo", hour: "numeric", hourCycle: "h23" }).format(new Date()));
const RODIZIO = process.env.RODIZIO || (horaBrasilia < 12 ? "A" : "B");
const areasDaVez = AREAS.filter((a) => a.rodizio.includes(RODIZIO));

// ---------- Etapa 1: pesquisa na web ----------
const conhecidos = atual.congressos
  .map((c) => `- [${c.id}] ${c.sigla} (${c.tema}): ${c.inicio} a ${c.fim}, ${c.cidade}/${c.uf} (fonte: ${c.fonte})`)
  .join("\n");
const radar = atual.radar.map((r) => `- ${r.nome}`).join("\n");

const listaAreas = areasDaVez.map((a) => `- ${a.area}: ${a.especialidades.join(", ")}`).join("\n");
const pedido = `Hoje é ${hoje}. Você mantém um painel para alunos de Medicina da Multivix (Espírito Santo)
que querem ir a congressos médicos no Brasil em ${anoAtual} e ${anoAtual + 1}.

Tarefas:
1. Confira os congressos que já estão no painel (datas, cidade, local, site, edital de submissão) e corrija o que mudou:
${conhecidos}
2. Verifique se os eventos que ainda estavam sem data já divulgaram data e cidade:
${radar}
3. Procure congressos que ainda não estão na lista nestas áreas (rodízio ${RODIZIO}):
${listaAreas}
Priorize o congresso nacional de cada sociedade de especialidade, os grandes congressos regionais
(principalmente Sudeste e ES) e congressos acadêmicos que aceitam trabalhos de estudantes.
4. Para cada congresso, procure o edital de submissão de trabalhos: se está aberto, o prazo final e o link.
Procure também o valor de inscrição para acadêmico/estudante.

Regras:
- Só inclua eventos presenciais no Brasil que terminam em ${hoje} ou depois.
- Para cada informação, diga a URL de onde ela veio. Prefira o site oficial do evento ou da sociedade.
- Se uma data veio só de agregador ou está marcada como "a confirmar", diga isso.
- Não invente dados. Se não achou o prazo do edital ou o valor, diga que não foi divulgado.
Escreva um relatório em texto, um bloco por congresso, dizendo a especialidade de cada um.`;

async function pesquisar() {
  const messages = [{ role: "user", content: pedido }];
  for (let tentativa = 0; tentativa < 6; tentativa++) {
    const stream = client.beta.messages.stream({
      model: MODELO,
      max_tokens: 64000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default", // se o modelo recusar, a API refaz a chamada em outro modelo
      thinking: { type: "adaptive" },
      output_config: { effort: "high" },
      tools: [{ type: "web_search_20260209", name: "web_search", max_uses: 40, user_location: { type: "approximate", country: "BR", city: "Vitória", region: "Espírito Santo" } }],
      messages,
    });
    const resp = await stream.finalMessage();
    if (resp.stop_reason === "refusal") throw new Error("A pesquisa foi recusada pelo modelo.");
    if (resp.stop_reason === "pause_turn") {
      // o servidor pausou a busca; reenviar para ele continuar de onde parou
      messages.splice(1, messages.length - 1, { role: "assistant", content: resp.content });
      continue;
    }
    return resp.content.filter((b) => b.type === "text").map((b) => b.text).join("\n");
  }
  throw new Error("A pesquisa não terminou depois de 6 continuações.");
}

// ---------- Etapa 2: extração estruturada ----------
async function extrair(relatorio) {
  const resp = await client.messages.parse({
    model: MODELO,
    max_tokens: 32000,
    output_config: { effort: "medium", format: zodOutputFormat(Resultado) },
    messages: [{
      role: "user",
      content: `Converta o relatório abaixo para o formato pedido.
- "congressos": só eventos com data e cidade definidas. Use as coordenadas do local do evento (ou do centro da cidade).
- "radar": eventos importantes que ainda não têm data ou cidade.
- Mantenha os mesmos "id" destes eventos já conhecidos quando for o mesmo congresso: ${atual.congressos.map((c) => c.id).join(", ")}.
- Não acrescente nenhum dado que não esteja no relatório.

RELATÓRIO:
${relatorio}`,
    }],
  });
  if (!resp.parsed_output) throw new Error(`Extração sem resultado (stop_reason: ${resp.stop_reason}).`);
  return resp.parsed_output;
}

// ---------- Etapa 3: mesclagem ----------
function mesclar(novo) {
  const porId = new Map(atual.congressos.map((c) => [c.id, c]));
  let adicionados = 0, alterados = 0;
  for (const c of novo.congressos) {
    if (c.fim < hoje) continue;
    const antigo = porId.get(c.id);
    if (!antigo) {
      porId.set(c.id, { ...c, verificado: false, atualizadoEm: hoje });
      adicionados++;
      continue;
    }
    // Registro verificado pela coordenação: o agente só pode atualizar o edital.
    const atualizado = antigo.verificado
      ? { ...antigo, submissao: c.submissao, inscricaoAcademico: c.inscricaoAcademico ?? antigo.inscricaoAcademico }
      : { ...antigo, ...c, verificado: false };
    if (JSON.stringify(atualizado) !== JSON.stringify(antigo)) {
      atualizado.atualizadoEm = hoje;
      alterados++;
    }
    porId.set(c.id, atualizado);
  }
  const nomes = new Set([...porId.values()].map((c) => c.nome.toLowerCase()));
  const radarNovo = novo.radar.filter((r) => !nomes.has(r.nome.toLowerCase()));
  const dados = {
    atualizadoEm: new Date().toISOString(),
    origemDados: `Atualizado automaticamente pelo agente (${MODELO} com busca na web).`,
    congressos: [...porId.values()].sort((a, b) => a.inicio.localeCompare(b.inicio)),
    radar: radarNovo.length ? radarNovo : atual.radar,
    ultimoRodizio: RODIZIO,
  };
  return { dados: Arquivo.parse(dados), adicionados, alterados };
}

const relatorio = await pesquisar();
const novo = await extrair(relatorio);
const { dados, adicionados, alterados } = mesclar(novo);
console.log(`Congressos: ${dados.congressos.length} (novos: ${adicionados}, alterados: ${alterados}); radar: ${dados.radar.length}`);
if (DRY_RUN) console.log(JSON.stringify(dados, null, 2));
else writeFileSync(ARQUIVO, JSON.stringify(dados, null, 2) + "\n");
