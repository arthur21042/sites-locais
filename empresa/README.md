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
| Fila do Facebook | `empresa/dados/leads/facebook/AAAA-MM-DD.md` |
| Já contatados (guardado para sempre) | `empresa/dados/leads/contatados.csv` |
| Briefings | `empresa/dados/briefings/pendentes/` e `feitos/` |
| Modelo de briefing (versionado) | `empresa/briefings/MODELO.md` |
| Vendas | `empresa/dados/vendas.csv` (modelo: `empresa/financeiro/vendas.exemplo.csv`) |
| Tokens | `empresa/dados/tokens.json` |
| Boletins do dia | `empresa/dados/boletins/AAAA-MM-DD.md` |
| Sites | `sites/<slug>/` |

## Painel financeiro

Windows: `empresa/financeiro/abrir-painel.bat` (coleta, sobe o servidor e abre o navegador; se já estiver rodando, só abre). Qualquer sistema: `node empresa/financeiro/servir.mjs` e abrir `http://127.0.0.1:3838`. O servidor coleta os tokens ao abrir e a cada 5 minutos.
Páginas: `/` visão geral, `/clientes`, `/vendas`, `/lucro`, `/tokens` (dia, semana, mês), `/abordagens`. A tela se atualiza sozinha a cada 30 s.
Dados lidos de `empresa/dados/`: `vendas.csv` (modelo: `empresa/financeiro/vendas.exemplo.csv`), `despesas.csv` (modelo: `despesas.exemplo.csv`), `leads/acompanhamento.csv`, `tokens-historico.json` (histórico permanente, gerado pelo coletor) e `tokens-nuvem-*.json` (somado uma vez). Arquivo ausente aparece como "nenhum registro", nunca como número inventado; linha inválida aparece como aviso com o número da linha.
Lucro = recebido (pago/concluído) menos despesas reais. O custo de tokens é estimativa, não é a fatura, e não entra no lucro.
Variáveis opcionais: `EMPRESA_PORTA` (3838), `EMPRESA_LIMITE_USD` (50), `EMPRESA_DADOS_DIR` (outra pasta de dados, para testes).

## Lista de leads

Diga "leads" ou rode `node empresa/marketing/listar-leads.mjs` (`--arquivo` grava em `empresa/dados/leads/`): só leads sem site e com WhatsApp, por ramo em ordem alfabética. Usa a coluna `whatsapp` de `leads.csv` (`confirmado`, `provavel`, `nao` ou vazio).

## Fila do Facebook

Todo expediente, o marketing prepara no máximo 5 mensagens para páginas públicas do Facebook de leads que ainda não foram contatados. **O envio é manual**: você manda da sua própria página/perfil e depois avisa a sessão quais foram enviados; o agente então marca `contatado_facebook` em `leads.csv` e registra em `contatados.csv`. Nenhum agente entra no Facebook nem automatiza o navegador lá.

Por quê: DMs automatizadas violam os termos da Meta e levam ao banimento da conta, seja qual for o volume. O limite de 5 por dia é de qualidade e ritmo, não um jeito de driblar detecção. Quem já recebeu mensagem ou pediu para parar nunca é recontatado.

## Retenção semanal

`node empresa/gerente/limpar-leads.mjs` (o gerente roda no início do expediente; `--simular` só mostra o que sairia):

- Leads com mais de 7 dias saem de `leads.csv`. Os que foram contatados (`contatado*`) ou pediram para parar (`nao_contatar`) vão antes para `contatados.csv` (`nome,cidade,fonte_url,status,data_contato`), que fica para sempre, com o mínimo de dados, para ninguém ser contatado duas vezes.
- Arquivos com mais de 7 dias em `rascunhos/` e `facebook/` são apagados.
- O script só mexe dentro de `empresa/dados/`.
- Atenção: o contêiner na nuvem pode ser apagado antes disso, perdendo `empresa/dados/`. Armazenamento persistente ainda está pendente.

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

- **Ligações por voz para o dono** (notícias e urgências, e ligar de volta): plano em `empresa/planos/ligacoes.md`.
- **WhatsApp:** não conectado. Precisa da WhatsApp Business Cloud API (Meta), de um serviço de webhook (por exemplo um Cloudflare Worker) e de templates aprovados. Mensagens iniciadas pela empresa exigem opt-in; abordagem fria pode banir o número. Política de resposta em `.claude/agents/marketing.md`.
- **Integração com o Jarvis (voz).** A vaga da chave já está reservada: a variável de ambiente `EMPRESA_JARVIS_TOKEN`, que vai liberar o Jarvis a falar com a empresa. Ainda não existe código que a use.
  - Gere a chave no seu próprio Windows (PowerShell), nunca aqui no chat:
    `setx EMPRESA_JARVIS_TOKEN ([guid]::NewGuid().ToString("N") + [guid]::NewGuid().ToString("N"))`
  - Na hora de conectar, mande o código do Jarvis (ou diga onde ele está), nunca o valor da chave. A conexão lê a chave da variável de ambiente.
  - Se a chave aparecer num arquivo, num commit ou numa mensagem, gere outra.
- **Habblaud** (github.com/marmottajr/habblaud): escritório visual onde dá para ver os agentes trabalhando. O usuário escolheu a versão **completa**, que também aprova permissões e manda mensagens aos agentes pelo navegador. Ela roda no notebook do usuário (WSL + Docker), não neste repositório. Riscos conhecidos (revisão de 17/12/2026, v1.0.11):
  - A API em `localhost:4747` não tem senha. Qualquer programa do notebook pode aprovar um pedido de permissão ou mandar mensagem a um agente.
  - Mostra as conversas inteiras de todos os projetos. As chaves só são mascaradas por aproximação.
  - Manter `HABBLAUD_BIND=127.0.0.1` (padrão) e `HABBLAUD_WORLD=0`. Nunca rodar `npm run remote:setup` sem revisar.
  - Desinstalar: `npm run mod:uninstall`, `npm run codex:uninstall` e `npm run docker:down`.
- **Integração de pagamento/vendas:** vendas são registradas à mão em `vendas.csv`.
