# 🤔 Robô Sabia Não?

Robô que produz 1 Short de curiosidades por dia (YouTube, Instagram, Facebook), com aprovação humana pelo Telegram.

- **Regras do projeto:** `CLAUDE.md`
- **Etapas de construção:** `docs/roteiro.md`
- **Fluxo completo:** `docs/fluxo.md`
- **Diário de bordo:** `docs/diario.md`

## Arquivos

| Arquivo | Para que serve | Pode mexer? |
|---|---|---|
| `config.yml` | Categorias, horários, duração, palavras proibidas, modelo da IA | ✅ Sim (pelo site, no lápis ✏️) |
| `robo/comum.js` | Funções comuns: configuração, dados, Telegram, avisos de erro | ❌ Não |
| `robo/teste.js` | Testes das regras (rodam antes do robô) | ❌ Não |
| `robo/ola.js` | Teste do Telegram (Etapa 1) | ❌ Não |
| `robo/pautas.js` | Pautas do dia: ideias, checagem, roteiro (Etapa 2) | ❌ Não |
| `robo/cliques.js` | Botões e comandos do Telegram (Etapa 3) | ❌ Não |
| `robo/producao.js` | Produção do vídeo: voz + imagens + telas + montagem (Etapa 4) | ❌ Não |
| `robo/voz.js` + `ferramentas/voz.py` | Narração com Kokoro (roda no servidor, sem API) | ❌ Não |
| `robo/visual.js` | Telas do vídeo (HTML → PNG) | Com cuidado |
| `robo/imagens.js` | Imagens pela IA da Cloudflare | ❌ Não |
| `robo/video.js` | Montagem com FFmpeg e checagem técnica | ❌ Não |
| `robo/lote.js` | Lote semanal do YouTube (Etapa 5) | ❌ Não |
| `robo/rotina.js` | Resumo diário no Telegram | ❌ Não |
| `robo/regras.js` | Regras de fonte, triagem e travas | ❌ Não |
| `assets/marca/` | Kit visual (polvo, logo) | ✅ Trocar mantendo os nomes |
| `assets/trilhas/` | Trilha de fundo opcional (ver o LEIA-ME de lá) | ✅ Sim |
| `robo/prompts.js` | Instruções que a IA recebe | Com cuidado |
| `pautas/` | Uma pauta por arquivo (o robô grava sozinho) | ❌ Não |
| `dados/` | Memória do robô (temas, fatos, vídeos, métricas) | ❌ Não (o robô grava sozinho) |
| `.github/workflows/` | Os horários e passos do robô | Só os horários |

## Segredos (Settings → Secrets and variables → Actions)

- `TELEGRAM_TOKEN`: token do @BotFather
- `TELEGRAM_CHAT_ID`: seu ID no Telegram
- `GEMINI_API_KEY`: chave do Google AI Studio
- `TAVILY_API_KEY`: chave da Tavily (começa com `tvly-`)
- `CF_ACCOUNT_ID` e `CF_API_TOKEN`: Cloudflare Workers AI (imagens)
- `CF_IMAGENS_ACCOUNT_ID` e `CF_IMAGENS_TOKEN` (opcionais, desde 07/12): conta da Cloudflare só do Sabia para as imagens. Se existirem, as imagens saem dela; a recepção dos cliques continua na conta antiga

## Como é a semana

| Quando | O quê | Seu tempo |
|---|---|---|
| todo dia 6h07 | 3 pautas checadas chegam no Telegram | ~3 min para aprovar 1 |
| até 2 h depois | o vídeo da pauta aprovada chega para você aprovar | ~2 min |
| todo dia 21h37 | resumo da fila ("fila: X de 7") | — |
| sábado 9h07 | lote da semana: zip + textos de cada vídeo | ~15 min para agendar no Studio |

## Uso

- **Pautas:** chegam todo dia às 6h07. Para rodar na hora: **Actions → Pautas do dia → Run workflow**.
- **Cliques:** o robô lê os botões de 2 em 2 horas (7h33 às 23h33). Para ler na hora: **Actions → Cliques do Telegram → Run workflow**.
- **Comandos no Telegram:** /pauta <assunto> (faz uma pauta com esse assunto na hora: workflow "Pauta sob encomenda", que também roda pelo botão "Run workflow"), /tema <assunto>, /guardadas, /fila, /ajuda. Responder a mensagem de uma pauta = ajuste livre do roteiro.
- **Vídeo:** aprovar uma pauta já dispara a produção. Para rodar na mão: **Actions → Produzir vídeo → Run workflow**.
- **Trocar uma imagem do vídeo:** responda a mensagem do vídeo com `cena 2: o que você quer ver` (ou `gancho: ...`).
- **Lote do YouTube:** sai no sábado às 9h07. Baixe o zip em **Actions → Lote semanal → Artifacts → lote-da-semana**.
- **Resumo diário:** chega às 21h37 com o tamanho da fila.
- **Testar o Telegram:** aba **Actions** → **Teste do Telegram** → **Run workflow**.
- **Deu erro:** chega um aviso no Telegram. Abra a aba Actions, clique na execução com ❌ e veja o passo que falhou.
