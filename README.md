# 🤔 Robô Sabia Não?

Robô que produz Shorts de curiosidades (YouTube, TikTok, Instagram, Facebook) e publica sozinho todo dia às 10h e às 19h.
Desde 07/12/2026 um agente revisor (o "editor", `config.yml → revisor`) aprova ou descarta pautas e vídeos; o Telegram
recebe mensagens curtas e alertas quando algo dá errado.

- **Regras do projeto:** `CLAUDE.md`
- **Etapas de construção:** `docs/roteiro.md`
- **Fluxo completo:** `docs/fluxo.md`
- **Diário de bordo:** `docs/diario.md`

## Arquivos

| Arquivo | Para que serve | Pode mexer? |
|---|---|---|
| `config.yml` | Categorias, edições (10h/19h), agenda, revisor, duração, palavras proibidas, modelo da IA | ✅ Sim (pelo site, no lápis ✏️) |
| `robo/revisor.js` | Agente revisor (o editor): aprova/descarta pautas, assiste o vídeo, manda refazer | ❌ Não |
| `robo/agenda.js` | Horários e agenda automática (estoque → 10h/19h) | ❌ Não |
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
| `robo/rotina.js` | Alertas da noite (token da Meta, permissões, produção travada, agenda vazia) | ❌ Não |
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
| todo dia 6h07 | 3 pautas checadas; o editor aprova até 2 e manda um resumo curto | — |
| até 2 h depois | o editor assiste o vídeo e aprova (ou refaz, ou descarta) | — |
| todo dia 10h e 19h | publica 1 vídeo do estoque (Instagram, Facebook, YouTube e TikTok) | — |
| todo dia 21h37 | grava as métricas; mensagem só se houver problema | — |
| sábado 9h07 | lote da semana: só se houver rede no pacote manual (`buffer_manual`) | — |

Com `revisor: sombra` ou `revisor: desligado` no `config.yml`, volta o fluxo com botões (você aprova cada pauta e cada vídeo).

## Uso

- **Pautas:** chegam todo dia às 6h07. Para rodar na hora: **Actions → Pautas do dia → Run workflow**.
- **Cliques:** chegam na hora pela recepção da Cloudflare; a rodada de segurança roda de 3 em 3 horas. Para ler na hora: **Actions → Cliques do Telegram → Run workflow**.
- **Publicação:** automática, 10h e 19h. O robô mantém as próximas 4 agendadas (`agenda_vagas`) e completa a cada rodada. Vídeo mais curto que `agenda_min_seg` (vazio = `duracao_min_seg`) fica de fora; /fila mostra agendados, estoque e quem ficou de fora.
- **Comandos no Telegram:** /pauta <assunto> (faz uma pauta com esse assunto na hora: workflow "Pauta sob encomenda", que também roda pelo botão "Run workflow"), /tema <assunto>, /guardadas, /fila, /ajuda. Responder a mensagem de uma pauta = ajuste livre do roteiro.
- **Vídeo:** aprovar uma pauta já dispara a produção. Para rodar na mão: **Actions → Produzir vídeo → Run workflow**.
- **Trocar uma imagem do vídeo:** responda a mensagem do vídeo com `cena 2: o que você quer ver` (ou `gancho: ...`).
- **Lote do YouTube:** só se houver rede em `buffer_manual` (hoje vazio: YouTube e TikTok vão sozinhos pelo Buffer).
- **Alertas da noite (21h37):** só chegam se o META_TOKEN estiver inválido ou vencendo, faltar permissão de insights, a produção travar ou a agenda ficar vazia.
- **Testar o Telegram:** aba **Actions** → **Teste do Telegram** → **Run workflow**.
- **Deu erro:** chega um aviso no Telegram. Abra a aba Actions, clique na execução com ❌ e veja o passo que falhou.
