# A empresa

Agência de sites operada por agentes do Claude Code. Fase 1: estrutura, agentes, comando de início, painel financeiro e proteção de segredos. Nada aqui envia mensagens, publica ou gasta dinheiro.

Para começar: diga "hora de trabalhar" ou rode `/hora-de-trabalhar` (aceita um setor: `/hora-de-trabalhar marketing`).

## Organograma

- **Gerente**: coordena e cuida da segurança.
  - **Espião**: pesquisa de concorrentes e tendências.
  - **Marketing**: leads, abordagens, rascunhos, briefings.
  - **Industrial**: constrói os sites.
  - **Financeiro**: vendas e custo de tokens.

## Fluxo

espião -> marketing -> briefing -> industrial -> gerente revisa -> usuário aprova -> entrega

## Onde fica cada saída

Tudo que é dado do negócio fica em `empresa/dados/` (ignorado pelo git; o repositório é público).

| O quê | Onde |
|---|---|
| Relatórios do espião | `empresa/dados/espiao/AAAA-MM-DD.md` |
| Leads | `empresa/dados/leads/leads.csv` |
| Rascunhos de mensagem | `empresa/dados/leads/rascunhos/` |
| Briefings | `empresa/dados/briefings/pendentes/` e `feitos/` |
| Modelo de briefing (versionado) | `empresa/briefings/MODELO.md` |
| Vendas | `empresa/dados/vendas.csv` (modelo: `empresa/financeiro/vendas.exemplo.csv`) |
| Tokens | `empresa/dados/tokens.json` |
| Boletins do dia | `empresa/dados/boletins/AAAA-MM-DD.md` |
| Sites | `sites/<slug>/` |

## Painel financeiro

Windows: `empresa/financeiro/abrir-painel.bat`. Qualquer sistema: `node empresa/financeiro/coletar-tokens.mjs` e depois `node empresa/financeiro/servir.mjs`, abrindo `http://127.0.0.1:3838`.
Variáveis opcionais: `EMPRESA_PORTA` (3838), `EMPRESA_LIMITE_USD` (50), `EMPRESA_DOLAR` (5.5). O custo é estimativa, não é a fatura.

## Segurança

- Verificar segredos: `node empresa/gerente/verificar-segredos.mjs` (`--staged`, `--tudo`).
- Hook de pre-commit que bloqueia commits com chaves. Cada clone precisa ativar UMA vez:
  `git config core.hooksPath .githooks`
- Se uma chave vazar (inclusive só no histórico), revogue e gere outra. Apagar do arquivo não desfaz um push.

## Níveis de permissão

- **0, ler:** livre.
- **1, organizar** em `empresa/dados/`: livre.
- **2, alterar/enviar/publicar:** sempre confirmar com o usuário.
- **3, bloqueado:** apagar fora do projeto, mexer no sistema, gastar sem limite, expor chaves.

## O que ainda NÃO existe

- **WhatsApp:** não conectado. Precisa da WhatsApp Business Cloud API (Meta), de um serviço de webhook (por exemplo um Cloudflare Worker) e de templates aprovados. Mensagens iniciadas pela empresa exigem opt-in; abordagem fria pode banir o número. Política de resposta em `.claude/agents/marketing.md`.
- **Integração com o Jarvis (voz).**
- **Habblaud:** site só de visualização, onde a empresa "fica" e dá para ver os agentes trabalhando. Não envia comandos aos agentes. Para mostrar o que está acontecendo, vai precisar de um registro de eventos dos setores (quem começou o quê, quando terminou). Como os dados de lá vêm de `empresa/dados/`, o site não pode ser público sem filtrar leads, vendas e mensagens.
- **Integração de pagamento/vendas:** vendas são registradas à mão em `vendas.csv`.
