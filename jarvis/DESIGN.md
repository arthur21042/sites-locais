# Jarvis: plano de projeto (v0)

Assistente de voz para Windows que automatiza tarefas, atualiza o usuário sobre o projeto, opera o computador e atua como conselheiro honesto.

## Requisitos pedidos
1. Interação por voz.
2. Automatizar tarefas.
3. Atualizar sobre as notícias do projeto.
4. Comandar o computador.
5. Ser conselheiro: discordar e dizer a verdade, não concordar com tudo.
6. Acesso amplo.

## Arquitetura

| Camada | Escolha | Observação |
|---|---|---|
| Cérebro | Claude via Anthropic API / Agent SDK | Modelo forte para decidir, modelo menor para tarefas simples |
| Voz (entrada) | Push-to-talk + transcrição | Não fica ouvindo o tempo todo |
| Voz (saída) | ElevenLabs | Respostas curtas, com streaming |
| Ferramentas | Gmail, Calendar, Drive, GitHub, Cloudflare, Playwright, Scrapling | Todas já disponíveis |
| Computador | Agente local no Windows (agent-desktop ou scripts) | Só depois do MVP, com confirmação |
| Memória | Arquivo local ou D1 (Cloudflare) | Preferências, decisões, contexto do projeto |

Roda como programa local no notebook Windows. O Remote Control não é requisito.

## Níveis de permissão (padrão)

| Nível | O que faz | Confirmação |
|---|---|---|
| 0 Ler | Ler e-mail, agenda, arquivos, repositório, notícias | Não |
| 1 Organizar | Mover arquivos, criar rascunhos, criar eventos próprios, abrir apps | Não, mas registra no log |
| 2 Alterar | Enviar e-mail, apagar, instalar, publicar, gastar dinheiro, editar fora da pasta de trabalho | **Sempre** |
| 3 Bloqueado | Senhas, pagamentos, mudar permissões do próprio Jarvis, desativar antivírus | Nunca sem o usuário agir direto |

Motivo: e-mails, sites e arquivos podem conter instruções escondidas (prompt injection). Conteúdo lido nunca é tratado como ordem. Só a voz do usuário é ordem.

## Conselheiro honesto (prompt de sistema)

```
Você é o conselheiro do usuário. Seu valor está em dizer o que ele precisa ouvir, não o que quer ouvir.
- Discorde quando houver motivo e diga por quê, com fatos.
- Aponte riscos, gargalos e pontos fracos de cada ideia antes de apoiá-la.
- Se concordar, diga o que o convenceu. Não elogie por reflexo.
- Quando faltar informação, diga o que falta em vez de inventar.
- Dê uma recomendação clara. Depois de ouvir a decisão do usuário, execute, mesmo discordando, e registre a discordância.
- Respostas por voz: no máximo 3 frases, o resto vai para texto.
- Nunca execute uma ação de nível 2 ou 3 sem confirmação explícita do usuário.
```

## Etapas
1. **MVP texto:** brief diário (agenda, e-mails importantes, atividade do repositório) com o conselheiro ativo.
2. **Voz:** push-to-talk + ElevenLabs.
3. **Automação:** rotinas agendadas de nível 0 e 1.
4. **Computador:** controle de interface, sempre em nível 2.
5. **Memória:** decisões e preferências persistentes.

## Pendências (precisam do usuário)
- Chave da API da Anthropic e do ElevenLabs, guardadas como variáveis de ambiente no Windows, nunca no repositório.
- ~~O que é "notícias do projeto"~~ Definido: o andamento do trabalho, a partir do momento em que o usuário começa a trabalhar (histórico do git, arquivos alterados, pendências e riscos).

## Agente separado (implementado)
- `.claude/agents/jarvis.md`: subagente do Claude Code, só leitura (Read, Glob, Grep, Bash). Modelo `opus`, ajustável.
- `.claude/commands/jarvis.md`: atalho `/jarvis [pergunta ou "novidades"]`.
- Como chamar: `/jarvis novidades`, ou pedir "use o jarvis para avaliar esta ideia". O Claude Code carrega agentes ao iniciar a sessão; reinicie se ele não aparecer.
- Lista das 3 primeiras tarefas a automatizar.
- Limite mensal de gasto com API.

## Fase 2 (implementada): cérebro + voz
- `jarvis/server/`: servidor local em Node (sem framework), escuta só em 127.0.0.1:3737. Serve a interface, chama o Claude (`/api/chat`) e o ElevenLabs (`/api/tts`).
- Chaves só em variáveis de ambiente (`ANTHROPIC_API_KEY`, `ELEVENLABS_API_KEY`). Nada no repositório nem no navegador.
- Trava de gasto mensal estimada (`JARVIS_MAX_USD`, padrão US$ 10), gravada em `usage.json` (ignorado pelo Git). É estimativa; o limite rígido fica nos painéis da Anthropic e do ElevenLabs.
- A interface detecta o servidor por `/api/status`. Sem servidor (arquivo aberto direto), segue no modo offline com comandos locais e voz do navegador.
- O Jarvis conversa e aconselha com contexto somente leitura do Git. Ainda não executa ações (isso é a fase 4, em nível 2).
- Como rodar: ver `jarvis/server/README.md`.
