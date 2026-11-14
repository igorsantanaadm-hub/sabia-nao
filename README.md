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
| `robo/regras.js` | Regras de fonte, triagem e travas | ❌ Não |
| `robo/prompts.js` | Instruções que a IA recebe | Com cuidado |
| `pautas/` | Uma pauta por arquivo (o robô grava sozinho) | ❌ Não |
| `dados/` | Memória do robô (temas, fatos, vídeos, métricas) | ❌ Não (o robô grava sozinho) |
| `.github/workflows/` | Os horários e passos do robô | Só os horários |

## Segredos (Settings → Secrets and variables → Actions)

- `TELEGRAM_TOKEN`: token do @BotFather
- `TELEGRAM_CHAT_ID`: seu ID no Telegram
- `GEMINI_API_KEY`: chave do Google AI Studio
- `TAVILY_API_KEY`: chave da Tavily (começa com `tvly-`)

## Uso

- **Pautas:** chegam todo dia às 6h07. Para rodar na hora: **Actions → Pautas do dia → Run workflow**.
- **Cliques:** o robô lê os botões de 2 em 2 horas (7h33 às 23h33). Para ler na hora: **Actions → Cliques do Telegram → Run workflow**.
- **Comandos no Telegram:** /tema <assunto>, /guardadas, /fila, /ajuda. Responder a mensagem de uma pauta = ajuste livre do roteiro.
- **Testar o Telegram:** aba **Actions** → **Teste do Telegram** → **Run workflow**.
- **Deu erro:** chega um aviso no Telegram. Abra a aba Actions, clique na execução com ❌ e veja o passo que falhou.
