# Agenda de Congressos Multivix

Painel para alunos de Medicina da Multivix acompanharem os congressos médicos do Brasil (todas as grandes áreas, ver `agent/areas.json`) no ano atual e no próximo:
distância a partir da cidade do aluno, situação do edital de submissão, estimativa de custo (carro, ônibus, avião, hotel)
e links prontos para passagens, hotéis, ônibus e rota.

## Como funciona

```
Tarefa agendada do Claude (2x/dia)     public/congressos.json        Painel (GitHub Pages)
segue AGENTE.md: busca na web,   ──►   lista de congressos     ──►   public/index.html
valida e faz push na main              (versionada no git)           mapa, filtros, custos
```

- A busca roda como **tarefa agendada na conta do Claude** do responsável, seguindo `AGENTE.md`. Não precisa de chave de API.
- **Rodízio:** a busca da manhã aprofunda as áreas do grupo A e a da noite as do grupo B (`agent/areas.json`).
  As duas conferem os editais de todos os congressos já listados.
- Cada execução valida o arquivo (`node scripts/validar.mjs`) antes de enviar. Cada alteração vira um commit,
  então dá para ver no histórico o que mudou e desfazer.
- **Vigia:** `.github/workflows/vigia.yml` confere todo dia às 9h17 se a busca rodou nas últimas 36 horas. Se não rodou, abre uma issue e o GitHub avisa o dono por e-mail. O painel também mostra um aviso de "sem atualização".
- Se a coordenação marcar um congresso com `"verificado": true`, a busca só pode atualizar o edital e a inscrição dele.

### Alternativa: API da Anthropic

`agent/buscar-congressos.mjs` faz o mesmo trabalho pela API, rodando no GitHub Actions
(`.github/workflows/atualizar-congressos.yml`, hoje sem agendamento). Para usar: crie o segredo `ANTHROPIC_API_KEY`
e descomente o `schedule` do workflow. Custo estimado: US$ 1 a 3 por execução.

## Estrutura

| Arquivo | O que é |
|---|---|
| `public/index.html` | O painel (HTML + JS puro, sem build) |
| `public/congressos.json` | Os dados: congressos com data e a lista "No radar" (ainda sem data) |
| `public/brasil-path.txt` | Contorno do Brasil para o mapa (gerado por `npm run mapa`) |
| `AGENTE.md` | Instruções que a tarefa agendada segue |
| `agent/areas.json` | Áreas e especialidades buscadas, com o rodízio |
| `agent/schema.mjs` + `scripts/validar.mjs` | Formato dos dados e validação |
| `agent/buscar-congressos.mjs` | Versão do agente pela API da Anthropic (opcional) |
| `.github/workflows/atualizar-congressos.yml` | Roda a versão pela API (desligado) |
| `.github/workflows/publicar.yml` | Publica o painel no GitHub Pages |

## Colocar no ar

1. Em **Settings → Pages**, em "Source", escolha **GitHub Actions**.
2. Em **Actions → Publicar painel (GitHub Pages) → Run workflow**, publique a primeira vez.
   Depois disso, todo push na `main` republica o painel.

## Rodar localmente

```bash
npm install
npm run dev          # painel em http://localhost:3000
npm run validar      # confere public/congressos.json
```

## Próximos passos sugeridos

- Login com e-mail institucional da Multivix e favoritos salvos no servidor.
- Alerta por e-mail quando um edital abrir ou estiver a 14 dias de fechar.
- Preço real de passagem e hotel sob demanda (API paga de voos/hotéis) no lugar das estimativas.
- Tela para a coordenação marcar congressos como conferidos.
