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
| `robo/formatos.js` | Formatos (fato, mito ou verdade, quiz, top 3, número) e a escolha da semana | ❌ Não |
| `robo/linha.js` | Linha do tempo do vídeo: cenas, imagens, legenda palavra por palavra, efeitos | ❌ Não |
| `robo/visual.js` | Página animada do vídeo (fotografada 30 vezes por segundo) | Com cuidado |
| `robo/imagens.js` | Imagens pela IA da Cloudflare | ❌ Não |
| `robo/video.js` | Montagem com FFmpeg e checagem técnica | ❌ Não |
| `robo/lote.js` | Lote semanal do YouTube (Etapa 5) | ❌ Não |
| `robo/rotina.js` | Resumo diário no Telegram | ❌ Não |
| `robo/metricas.js` | Lê os números de cada Reel (Instagram e Facebook) todo dia | ❌ Não |
| `robo/relatorio.js` | Relatório de domingo: melhores vídeos, formato, horário, duração | ❌ Não |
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

## Como é a semana

| Quando | O quê | Seu tempo |
|---|---|---|
| todo dia 6h07 | 3 pautas checadas chegam no Telegram | ~3 min para aprovar 1 |
| até 2 h depois | o vídeo da pauta aprovada chega para você aprovar | ~2 min |
| todo dia 21h37 | métricas do dia + resumo da fila ("fila: X de 7") | — |
| sábado 9h07 | lote da semana: zip + textos de cada vídeo | ~15 min para agendar no Studio |
| domingo 20h07 | relatório da semana: melhores vídeos, formato, 12h × 19h, duração | ~5 min para ler |

## Uso

- **Pautas:** chegam todo dia às 6h07. Para rodar na hora: **Actions → Pautas do dia → Run workflow**.
- **Cliques:** o robô lê os botões de 2 em 2 horas (7h33 às 23h33). Para ler na hora: **Actions → Cliques do Telegram → Run workflow**.
- **Comandos no Telegram:** /tema <assunto>, /guardadas, /fila, /agenda, /ajuda. Responder a mensagem de uma pauta = ajuste livre do roteiro.
- **/agenda:** mostra o que sai nos próximos dias (rede por rede), os dias vazios e botões 🗓️ para pôr um vídeo pronto no próximo dia livre às 12h ou às 19h.
- **Formatos:** cada pauta vem num formato (🤔 fato, ❓ mito ou verdade, 🧠 quiz, 🏆 top 3, 🔢 número). A meta da semana fica em `config.yml` → `formatos`. Para trocar: ✏️ Ajustar → 🔄 Trocar formato.
- **Vídeo:** aprovar uma pauta já dispara a produção. Para rodar na mão: **Actions → Produzir vídeo → Run workflow**.
- **Trocar uma imagem do vídeo:** responda a mensagem do vídeo com `cena 2: o que você quer ver` (ou `gancho: ...`).
- **Lote do YouTube:** sai no sábado às 9h07. Baixe o zip em **Actions → Lote semanal → Artifacts → lote-da-semana**.
- **Resumo diário:** chega às 21h37 com o tamanho da fila e as visualizações dos últimos 7 dias.
- **Relatório:** domingo às 20h07. Para ver na hora: **Actions → Relatório da semana → Run workflow**.
- **Testar o Telegram:** aba **Actions** → **Teste do Telegram** → **Run workflow**.
- **Deu erro:** chega um aviso no Telegram. Abra a aba Actions, clique na execução com ❌ e veja o passo que falhou.
