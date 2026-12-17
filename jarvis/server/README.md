# Jarvis: servidor local (cérebro Claude + voz ElevenLabs)

Este servidor roda no seu computador, liga a interface do Jarvis ao Claude (cérebro) e ao ElevenLabs (voz). As chaves ficam só em variáveis de ambiente da sua máquina. Nunca no repositório, nunca no navegador.

## Passo a passo (Windows)

1. Instale o Node.js versão LTS em https://nodejs.org (instalador padrão, "Next" até o fim).
2. Crie as chaves:
   - Anthropic: https://console.anthropic.com, menu de chaves de API. (Alternativa: `ant auth login`; nesse caso o painel pode mostrar a IA como desligada, mas costuma funcionar. Se não funcionar, use a chave.)
   - ElevenLabs: https://elevenlabs.io, clique no seu perfil, Profile, API Keys.
3. Abra o PowerShell e rode (troque pelos valores reais):

   ```
   setx ANTHROPIC_API_KEY "sua-chave-aqui"
   setx ELEVENLABS_API_KEY "sua-chave-aqui"
   ```

4. Feche o terminal e abra de novo (o Windows só carrega as variáveis em terminais novos).
5. Dê dois cliques em `iniciar-jarvis.bat`. Na primeira vez ele instala as dependências e abre o navegador.
6. Se não abrir sozinho, acesse http://localhost:3737 no Chrome ou Edge.

Nunca cole suas chaves em chats, mensagens ou arquivos dentro do repositório.

Sem chaves o Jarvis ainda abre, só que no modo antigo: comandos fixos e voz do navegador.

## Variáveis opcionais

| Variável | Padrão | Para que serve |
|---|---|---|
| `JARVIS_MODEL` | `claude-opus-5-5` | Modelo do Claude. Use `claude-sonnet-5-5` para gastar menos. |
| `JARVIS_EFFORT` | `low` | Esforço de raciocínio (low, medium, high). Mais alto, mais lento e mais caro. |
| `JARVIS_VOICE_ID` | `JBFqnCBsd6RMkjVDRZzb` (George) | Voz do ElevenLabs. |
| `JARVIS_TTS_MODEL` | `eleven_multilingual_v2` | Modelo de voz do ElevenLabs. |
| `JARVIS_MAX_USD` | `10` | Limite mensal estimado de gasto, em dólares. |
| `JARVIS_TTS_USD_PER_1K_CHARS` | `0.30` | Custo estimado da voz por 1.000 caracteres. |
| `JARVIS_PORT` | `3737` | Porta local. |

Use `setx NOME "valor"` e reabra o terminal, como nas chaves.

## Custos

- Claude Opus 5.5: US$ 4 por milhão de tokens de entrada e US$ 20 por milhão de saída. Para respostas curtas de voz, em geral centavos por dia de uso. Com `JARVIS_MODEL=claude-sonnet-5-5` fica mais barato.
- O contador "GASTO MÊS" e o limite `JARVIS_MAX_USD` são uma estimativa feita pelo próprio servidor, não a conta real. O arquivo `usage.json` guarda o total do mês; apagar o arquivo zera o contador.
- Defina também um limite rígido no Console da Anthropic e no painel do ElevenLabs. Esses são os que realmente protegem seu bolso.
- Ao atingir o limite, o Jarvis recusa novas respostas e voz até o mês virar ou você aumentar `JARVIS_MAX_USD`.

## Trocar a voz

No ElevenLabs, abra a Voice Library, escolha uma voz, copie o `voice_id` e configure `setx JARVIS_VOICE_ID "id-copiado"`. Reabra o terminal. A padrão é a George (voz masculina britânica, madura e calma).

## Limitações

- O Jarvis só conversa. Não controla o computador, não lê e-mails e não altera arquivos. Para isso, use o Claude Code.
- Não há memória entre reinicializações: a conversa fica só na página aberta e some ao recarregar.
- Ele enxerga os 10 últimos commits e o estado do Git do repositório (somente leitura), atualizado a cada 5 minutos.
- O reconhecimento de fala do Chrome envia o áudio para o Google. O texto do que você fala vai para a Anthropic, e as respostas para o ElevenLabs.
- O servidor só escuta em localhost (127.0.0.1): outros computadores da rede não conseguem acessá-lo.
