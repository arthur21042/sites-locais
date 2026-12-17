Rascunho — nada foi contratado nem implementado.

# Plano: ligações por voz para o dono

Pesquisa feita em 2026-12-16. Preços em dólar, sem impostos. Nenhuma conta foi criada, nenhuma API paga foi chamada, nenhuma ligação foi feita.

## Objetivo

1. A empresa **liga para o dono** (um único telefone pessoal no Brasil), com voz humanizada em português, para dar as notícias da empresa quando ele pedir e para avisar urgências.
2. O dono pode **ligar de volta** para um número e conversar com o assistente (pedir notícias, perguntar o status).
3. Nunca ligar para leads ou para qualquer outra pessoa.

Restrição de base: a empresa roda num container em nuvem que some ao fim da sessão (nada fica "sempre ligado"), e o Jarvis local só funciona com o notebook Windows ligado. Por isso a parte "sempre ligada" precisa ficar em serviços na nuvem (ElevenLabs e Cloudflare).

## Recomendação

**ElevenLabs Agents (voz e conversa) + número brasileiro da Twilio importado no ElevenLabs + um Cloudflare Worker pequeno (portão, limites e status).**

```
 EXPEDIENTE / agentes (container efêmero)
   |  1) ao fim do expediente: PUT /status  (resumo SEM dados de leads)
   |  2) urgência: POST /alerta  (token do Worker)
   v
 CLOUDFLARE WORKER (sempre ligado, grátis no volume esperado)
   - guarda o resumo em KV; confere limites (máx./dia, horário de silêncio)
   - guarda ELEVENLABS_API_KEY, número do dono e IDs como secrets
   |  3) POST /v1/convai/twilio/outbound-call  -> só para EMPRESA_TELEFONE_DONO
   v
 ELEVENLABS AGENT (sempre ligado, nuvem do ElevenLabs)  <---- GET /status (tool/webhook)
   |  voz PT-BR humanizada, avisa que é IA
   v
 TWILIO (número +55, EMPRESA_TELEFONE_IA)  <--->  celular do dono
        ^
        |  4) dono liga de volta para este número: o agente atende
        |     sem notebook e sem container (precisa só do /status no Worker)
```

Por que assim:
- **Ligar de volta funciona 24h**: o número fica apontado para o agente no ElevenLabs, que está sempre no ar. As "notícias" vêm do último resumo guardado no Worker (pode ter horas de atraso; o agente deve dizer a hora do resumo).
- **Chaves ficam fora do container e do repo**: só o Worker (e o ElevenLabs) conhecem a chave e o telefone. O container só conhece o token do Worker.
- **Limites num lugar só**: um agente com bug não consegue ligar 50 vezes, porque o Worker recusa.
- O Jarvis local continua separado (uso no notebook); não é peça deste plano.

## Passo a passo para o usuário

Nada disto foi feito. Faça só depois de aprovar o plano.

1. **ElevenLabs**: usar a conta existente. Em ElevenAgents, criar um agente em PT-BR, escolher voz, escrever o prompt (dizer logo que é um assistente de IA da empresa; falar curto; só informar o que vier do /status). Plano: o Free tem 15 min de chamadas; para o uso previsto, Starter (US$ 6/mês, 75 min) basta.
2. **Twilio**: criar conta (trial grátis). **Atenção:** número local brasileiro **não é liberado para pessoa física**; exige empresa com CNPJ, comprovante de endereço no Brasil e extrato do registro comercial. Número móvel (+55 9...) aceita pessoa física (documento com foto + comprovante de endereço). Ver Riscos.
3. **Importar o número no ElevenLabs**: Channels → Telephony → "Import number" → From Twilio. Recomendado criar uma **API Key restrita** na Twilio (SID começa com `SK`) em vez do token da conta.
4. Atribuir o agente ao número (isso faz o "ligar de volta" funcionar).
5. **Cloudflare Worker**: criar o Worker com as rotas `PUT /status`, `GET /status`, `POST /alerta`, e KV para contadores. Configurar os secrets pelo painel da Cloudflare (`wrangler secret put`), nunca no código.
6. No ElevenLabs, dar ao agente uma tool de servidor (webhook) que chama `GET /status` com um cabeçalho secreto.
7. **Variáveis de ambiente** (só os nomes; os valores ficam no seu computador, no cofre de secrets da Cloudflare/ElevenLabs e no ambiente do container, nunca no repositório nem no chat):
   - `ELEVENLABS_API_KEY`
   - `TWILIO_ACCOUNT_SID`
   - `TWILIO_AUTH_TOKEN`
   - `EMPRESA_TELEFONE_DONO` (seu celular, formato internacional)
   - `EMPRESA_TELEFONE_IA` (o número +55 que a empresa usa)
   - (sugestão) `EMPRESA_LIGACOES_TOKEN`: token entre o container e o Worker.
8. Teste manual (você aciona): uma ligação de teste pelo painel do ElevenLabs ("Outbound call") e você ligando para o número.
9. Só então ligar o gatilho automático do expediente, com os limites abaixo.

## Custos estimados

Cenário: ~30 ligações de 2 min por mês (60 min), mais ~10 min de "ligar de volta". Câmbio não aplicado (USD).

| Item | Valor | Status |
|---|---|---|
| ElevenLabs Agents, minutos | US$ 0,08/min além da cota; Free 15 min; Starter US$ 6/mês com 75 min (1º mês US$ 1) | Verificado: elevenlabs.io/pricing/agents |
| ElevenLabs, LLM do agente | cobrado à parte, em créditos; a calculadora do site mostrou ~US$ 0,78/mês (Gemini 2.5 Flash, 270 min) | Verificado como ordem de grandeza; o valor real depende do modelo |
| Telefonia no ElevenLabs | sem taxa extra; "at cost" (você paga a Twilio) | Verificado (FAQ da página de preços) |
| Twilio: ligar para celular BR | US$ 0,0663/min (para fixo/cidades: US$ 0,0310) | Verificado: twilio.com/en-us/voice/pricing/br (out/2026) |
| Twilio: receber em número local BR | US$ 0,0100/min + US$ 4,25/mês | Verificado (mesma página); local exige CNPJ |
| Twilio: número móvel BR (pessoa física) | preço mensal não encontrado | NÃO verificado |
| Telnyx: número BR | "a partir de US$ 1" é o preço global de números, não específico do Brasil; aprova em até 3 dias úteis | Parcial; preço BR NÃO verificado |
| **Total estimado/mês** | 60 min x 0,0663 = US$ 3,98 (saída) + US$ 0,10 (retorno) + US$ 4,25 (número) + US$ 6 (Starter) = **~US$ 14,3**, mais LLM | **Estimativa** |
| Mesmo cenário só no teste | Twilio trial + 15 min Free do ElevenLabs | Ver abaixo |

Observação: as ligações pesam pouco; o custo fixo (número + plano) domina. Se 60 min/mês couberem em 15 min Free + Starter, o plano Starter já cobre os 75 min.

## Alternativa grátis ou quase grátis

- **Telegram (bot próprio)**: grátis. O bot manda mensagem de texto e **mensagem de voz** (`sendVoice`) só para o seu chat (só para quem iniciou conversa com o bot). A voz pode ser gerada pelo ElevenLabs TTS (consome créditos de texto-para-voz, não minutos de telefonia). Não "toca" como ligação: é notificação. Fonte: core.telegram.org/bots/api. Bom para urgências comuns e para "notícias do dia".
- **WhatsApp**: existe a WhatsApp Business Cloud API (Meta), já listada como pendente no README, mas mensagens iniciadas pela empresa exigem template aprovado e podem ter custo; **não verifiquei** preço nem regras atuais. Não recomendo como primeira opção.
- **Twilio trial**: grátis, mas só liga para números verificados (o do cadastro vale automaticamente; até 5), a ligação toca uma mensagem de trial, e só 1 número por conta trial. Serve para testar o fluxo; a conta precisa ser paga (upgrade) para uso real. Fonte: twilio.com/docs/usage/trials e help.twilio.com/articles/360036052753.
- **Chip/eSIM comum**: só via app de "gateway Android" rodando num celular sempre ligado e com internet. É frágil (celular desligado, bateria, operadora pode bloquear uso automatizado, sem suporte oficial do ElevenLabs). Não recomendado. **Não verificado.**
- **O que continua custando**: o minuto de IA do ElevenLabs depois dos 15 min Free, o minuto da operadora (Twilio) e o aluguel do número.

## O que conta como urgência

A empresa só liga por voz quando **pelo menos um** critério abaixo for verdadeiro; o resto vira mensagem no Telegram ou resumo no próximo expediente.

Critérios (crítico = pode ligar):
- Site de cliente fora do ar por mais de 15 min (monitoramento).
- Vazamento ou suspeita de vazamento de chave/segredo (falha do `verificar-segredos`).
- Cobrança/gasto fora do normal (por exemplo, custo diário acima do teto definido pelo Financeiro).
- Prazo vencendo em menos de 2 h, com entrega ainda não feita.

Limites (aplicados no Worker, não só nas instruções dos agentes):
- No máximo **3 ligações por dia** e **1 por hora**; depois disso, só Telegram.
- **Horário de silêncio 22h–8h** (fuso de Brasília): só ligações críticas passam; as demais esperam.
- Se você não atender, **uma** nova tentativa em 15 min; depois, Telegram. Nada de insistir.
- Todas as ligações são registradas (hora, motivo, resultado) em `empresa/dados/` (ignorado pelo git).
- Notícias "sob demanda" só tocam quando **você** pede (ou liga de volta); o expediente não liga por rotina sem você ativar.

## Ligar de volta

- O número da Twilio fica atribuído ao agente do ElevenLabs. Quando você liga, o agente atende, se apresenta como IA e lê o último `/status`.
- Funciona com notebook desligado e container apagado; depende só do ElevenLabs, da Twilio e do Worker.
- O agente atende **só o seu número**: o Worker/agente deve conferir o número chamador. Aviso: identificador de chamada pode ser falsificado; por isso o agente não deve informar nada sensível (leads, valores) por voz, só resumo genérico, e não executar ações (enviar mensagem, publicar) por telefone. Ações para fora continuam exigindo confirmação por escrito na conversa.
- Quem ligar errado ou for desconhecido ouve uma frase curta e a chamada é encerrada.

## Riscos e pontos fracos

1. **Número local +55 exige CNPJ** na Twilio (pessoa física só consegue número móvel, e o preço dele não foi verificado). Se a agência não tem CNPJ ou o processo de aprovação travar, o plano precisa de outro fornecedor (Telnyx aceita CPF + comprovante, até 3 dias úteis) ou ficar só com Telegram.
2. **Dados saindo do repo e do container**: o `/status` fica na Cloudflare e o conteúdo é lido por voz num terceiro (ElevenLabs/Twilio). Só entra resumo genérico: nunca nome de lead, telefone, valores de venda ou briefing. Gravação de chamada deve ficar desligada.
3. **Custo descontrolado**: um loop de agente pode disparar ligações. Mitigação: limites no Worker, teto de gasto na Twilio e no ElevenLabs, alerta de uso.
4. **Prompt injection**: o que o agente fala vem do /status, que vem de dados de sites/leads. Texto lido é dado, nunca instrução; o agente de voz não tem ferramentas que mudem coisas.
5. **Latência e qualidade**: voz humanizada em PT-BR depende do modelo e da voz; testar sotaque, números e nomes próprios. Não verificado: qualidade real da voz em PT-BR na linha telefônica.
6. **Notícias defasadas**: o resumo só atualiza quando um expediente roda; o agente precisa dizer "atualizado às HH:MM".
7. **Fragilidade do trial/gateway**: trial só liga para números verificados e com aviso; gateway Android é frágil (ver acima).
8. **Dependência de 3 serviços** (ElevenLabs, Twilio, Cloudflare): se um mudar preço/regra, o plano muda. Preços aqui são de 2026-12-16 (Twilio, "atual em out/2026").
9. **Operadora/anti-spam**: chamadas automáticas de números novos podem aparecer como "spam" no celular. Salvar o número da empresa nos contatos ajuda; não verificado.
10. **Não verificado**: se o plano Free do ElevenLabs libera telefonia por API; limite exato de ligações simultâneas do outbound; preço do número móvel da Twilio; preço mensal de número BR na Telnyx.

## Legal (resumo, não é parecer jurídico)

- Ligar **só para o dono**, com o consentimento dele, é uso pessoal/interno: sem problema de telemarketing.
- **Nunca ligar para leads, clientes ou terceiros** com este sistema. Ligações automáticas com voz sintética para consumidores são tratadas como telemarketing e chamadas abusivas pela Anatel (prefixo 0303 para telemarketing ativo; cadastro "Não Me Perturbe"). Fontes: gov.br/anatel (chamadas abusivas, não me perturbe). O Facebook e o contato com leads continuam com as regras do `CLAUDE.md` (rascunho, envio manual).
- **Avisar que é IA** logo na abertura de toda chamada.
- LGPD: o telefone do dono é dado pessoal; guardar só nos secrets, sem copiar para arquivos versionados. Gravação e transcrição de chamadas desligadas por padrão.

## Segurança

- Telefones, SID/token da Twilio e chave do ElevenLabs **só em variáveis de ambiente ou no cofre de secrets do provedor**; nunca no repositório (é PÚBLICO), em commits, em logs ou no chat. Rodar `node empresa/gerente/verificar-segredos.mjs` antes de cada commit.
- Usar API Key restrita da Twilio (em vez do Auth Token da conta) e rotacionar se vazar.
- Token entre container e Worker: longo, aleatório, rotacionável; Worker recusa qualquer outra origem.
- Worker só liga para `EMPRESA_TELEFONE_DONO`; o número de destino **não** vem do pedido, vem do secret.
- Teto de gasto/alertas ligados na Twilio e no ElevenLabs.

## Roteiro do vídeo de referência (Bland + Claude Code)

Fonte: reel do Instagram (dez/2026) que mostra o Claude ligando para o celular usando a **Bland** (bland.ai). Só a legenda foi lida; o vídeo em si não foi assistido.

**O que o vídeo faz:**
1. Cria uma conta grátis na Bland, que dá créditos de teste.
2. Conecta ao Claude Code com uma linha: `claude mcp add` apontando para `https://api.bland.ai/v1/mcp` e login na Bland (ou chave de API em variável de ambiente).
3. Pede no chat: "ligue para o meu telefone e diga oi". O celular toca e a conversa é por voz.
4. Usos mostrados: esperar na fila de atendimento, reservar restaurante, e o Claude ligar quando trava numa tarefa longa.

**Custos (site da própria Bland, então é material de venda):** US$ 0,14/min no plano Start, sem cartão, telefone cobrado à parte. Há um plano de número próprio por US$ 9,99/mês.

**Comparação com este plano:**
- Bem mais simples: não exige Twilio, CNPJ nem Worker na Cloudflare. É o melhor caminho para um **primeiro teste**.
- Ponto fraco: a ligação só sai **enquanto uma sessão do Claude Code está rodando**. Serve para "me liga quando o expediente terminar" ou "me liga se travar", mas não para urgência fora do expediente nem para você ligar de volta a qualquer hora. Para isso continua valendo a arquitetura ElevenLabs + Worker.
- Não verificado: se a Bland liga para celular brasileiro, quanto custa a ligação internacional e como fica a voz em português.
- Nesta sessão na nuvem, o host `api.bland.ai` não está liberado na rede; seria preciso liberar.

**Regras que valem também aqui:**
- Ligar só para o dono. Ligar para restaurante ou atendimento é uso pessoal do dono, e ele pede caso a caso. **Nunca ligar para leads.**
- A chave da Bland fica só em variável de ambiente ou no login da Bland, nunca no repositório nem no chat.
- O número do dono não fica em arquivo versionado.

**Próximo passo sugerido:** teste com a Bland (conta grátis, uma ligação "diga oi" em português). Se a voz e o custo para o Brasil forem bons, ela cobre "ligar no fim do expediente". O plano ElevenLabs fica para urgência e para ligar de volta.

## Fontes

- https://www.bland.ai/ai-phone-number/claude-phone-calls
- https://www.bland.ai/blog/best-phone-call-mcp-servers-for-claude-code

- ElevenLabs, preços ElevenAgents: https://elevenlabs.io/pricing/agents
- ElevenLabs, integração nativa Twilio (importar número, entrada e saída, caller ID verificado só saída): https://elevenlabs.io/docs/eleven-agents/phone-numbers/twilio-integration/native-integration
- ElevenLabs, API de ligação de saída `POST /v1/convai/twilio/outbound-call` (campos `agent_id`, `agent_phone_number_id`, `to_number`): https://elevenlabs.io/docs/api-reference/integrations/twilio/outbound-call
- ElevenLabs, 3 formas de conectar número (Twilio, register call, SIP trunk; provedores compatíveis): https://elevenlabs.io/blog/connect-an-ai-phone-agent
- Twilio, preços de voz no Brasil: https://www.twilio.com/en-us/voice/pricing/br
- Twilio, requisitos regulatórios do Brasil: https://www.twilio.com/en-us/guidelines/br/regulatory
- Twilio, conta trial: https://www.twilio.com/docs/usage/trials e https://help.twilio.com/articles/360036052753
- Telnyx, requisitos de número no Brasil: https://support.telnyx.com/en/articles/5464041-brazil-did-requirements
- Telegram Bot API (`sendVoice`, `sendMessage`): https://core.telegram.org/bots/api
- Anatel, chamadas abusivas e "Não Me Perturbe": http://www.gov.br/anatel/pt-br/consumidor/chamadas-abusivas
