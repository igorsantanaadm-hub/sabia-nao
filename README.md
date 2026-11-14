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
| `dados/` | Memória do robô (temas, fatos, vídeos, métricas) | ❌ Não (o robô grava sozinho) |
| `.github/workflows/` | Os horários e passos do robô | Só os horários |

## Segredos (Settings → Secrets and variables → Actions)

- `TELEGRAM_TOKEN`: token do @BotFather
- `TELEGRAM_CHAT_ID`: seu ID no Telegram

## Uso

- **Testar o Telegram:** aba **Actions** → **Teste do Telegram** → **Run workflow**.
- **Deu erro:** chega um aviso no Telegram. Abra a aba Actions, clique na execução com ❌ e veja o passo que falhou.
