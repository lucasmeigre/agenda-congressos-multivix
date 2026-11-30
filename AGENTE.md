# Instruções da busca automática de congressos

Este arquivo é lido pela tarefa agendada do Claude, que roda duas vezes por dia (manhã e noite, horário de Brasília).
Cada execução atualiza `public/congressos.json` e envia a mudança para a branch `main`. O GitHub Pages republica o painel sozinho.

## 1. Preparar

```bash
npm ci
node scripts/validar.mjs   # o arquivo atual precisa estar válido antes de começar
```

Descubra o rodízio pela hora em Brasília (`TZ=America/Sao_Paulo date +%H`): antes de 12h é **A**, a partir de 12h é **B**.
As áreas de cada rodízio estão em `agent/areas.json` (campo `rodizio`; "AB" entra nos dois).

## 2. Pesquisar (com busca na web)

Faça nesta ordem, até cerca de 40 buscas no total:

1. **Editais (todo rodízio):** para cada congresso em `public/congressos.json` que ainda não aconteceu, confira se o edital
   de submissão de trabalhos abriu, mudou de prazo ou encerrou, e se saiu o valor de inscrição para acadêmico.
   Comece pelos eventos mais próximos.
2. **Radar (todo rodízio):** confira se os itens de `radar` já têm data e cidade. Se sim, mova-os para `congressos`.
3. **Novos congressos (só as áreas do rodízio):** para cada especialidade, procure o congresso nacional da sociedade
   da especialidade e congressos regionais grandes, principalmente no Sudeste e no Espírito Santo, no ano atual e no próximo.
   Em "Congressos Acadêmicos e de Ligas", procure COBRAMs, congressos médicos universitários (COMUs),
   congressos de ligas acadêmicas e eventos da DENEM, que aceitam trabalhos de estudantes.

Prefira sempre o site oficial do evento ou da sociedade. Use agregadores só para descobrir eventos e depois procure a fonte oficial.

## 3. Atualizar `public/congressos.json`

Siga o formato de `agent/schema.mjs`. Regras:

- **Nunca invente.** Se não achou o prazo do edital ou o valor da inscrição, deixe `null` e `status: "nao_divulgado"`.
- `fonte` é a URL de onde veio a data. `fonteTipo` é `"oficial"` (site do evento ou da sociedade) ou `"agregador"`.
- Data marcada como "a confirmar", ou que só aparece em agregador sem confirmação: `statusData: "a_confirmar"`.
- `tema` é exatamente uma especialidade de `agent/areas.json`, e `area` é a grande área dela.
- `id` é um slug estável (`cbc-2027`). Não troque o `id` de um congresso que já existe.
- `lat`/`lng` do local do evento (ou do centro da cidade); `aeroporto` é o código IATA mais próximo (`SAO` para São Paulo, `RIO` para o Rio).
- Só eventos presenciais no Brasil.
- Congresso com `"verificado": true` foi conferido pela coordenação: altere apenas `submissao` e `inscricaoAcademico`.
- Não apague congressos que ainda vão acontecer. Apague os que terminaram há mais de 60 dias.
- Mantenha a lista `congressos` ordenada por `inicio`.
- Atualize `atualizadoEm` (data e hora ISO com fuso -03:00), `ultimoRodizio` e o `atualizadoEm` de cada congresso alterado.
- Use `radar` para congressos importantes que ainda não têm data ou cidade, com uma `nota` curta.

## 4. Validar e enviar

```bash
node scripts/validar.mjs
git add public/congressos.json
git commit -m "Busca automática (rodízio X): N novos, M atualizados"
git push origin main
```

Se a validação falhar, corrija o arquivo e valide de novo. Nunca envie um arquivo inválido.
Mesmo que nenhum congresso mude, atualize `atualizadoEm` e faça o commit: é assim que o painel e o vigia
(`.github/workflows/vigia.yml`) sabem que a busca rodou.
Se o push for recusado porque a `main` mudou, rode `git pull --rebase origin main`, valide de novo e repita o push.

## 5. Relatório

Ao terminar, envie o relatório com a ferramenta `send_message` (servidor claude-code-remote) para a sessão de
acompanhamento do responsável: `session_01RGUu1SmnwPAtwS9Uc351VM`. Escreva em português, curto, com:

- se o push funcionou e o hash do commit (ou o erro, se falhou);
- o rodízio (A ou B);
- congressos novos: nome, especialidade, cidade/UF e datas;
- congressos alterados e o que mudou em cada um (data, local, edital, inscrição);
- itens que entraram ou saíram do radar;
- editais abertos que fecham em menos de 15 dias;
- dados que precisam de conferência humana.

Se a busca falhar em qualquer etapa, envie a mensagem mesmo assim, dizendo onde falhou.
Termine a execução com o mesmo resumo.
