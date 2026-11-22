# Roteiro de construção — Robô Sabia Não?

Cada etapa termina com algo que **você testa** antes de seguir. Uma etapa por sessão de Claude Code.
Para começar uma sessão, cole no Claude Code:

> Leia o CLAUDE.md e o docs/roteiro.md. Vamos fazer a Etapa N. Me explique o plano antes de começar.

---

## Etapa 0 — Contas e chaves (você, sem código) · ~1 h
Crie e guarde num bloco de notas (depois tudo vai para GitHub → Settings → Secrets and variables → Actions):

| Item | Onde | Segredo no GitHub |
|---|---|---|
| Repositório privado `sabia-nao` | github.com → New repository | — |
| Bot do Telegram | @BotFather → /newbot | `TELEGRAM_TOKEN` |
| Seu ID no Telegram | @userinfobot | `TELEGRAM_CHAT_ID` |
| Chave do Gemini | aistudio.google.com → Get API key | `GEMINI_API_KEY` |
| Chave da Tavily | tavily.com (plano grátis) | `TAVILY_API_KEY` |
| Cloudflare Workers AI | dash.cloudflare.com → AI → Workers AI → token | `CF_ACCOUNT_ID`, `CF_API_TOKEN` |
| YouTube Data API (só leitura) | console.cloud.google.com → API key | `YOUTUBE_API_KEY` |

✅ **Pronto quando:** todos os segredos estão cadastrados no repo.
(Meta/Facebook fica para a Etapa 7.)

## Etapa 1 — Esqueleto · 1 sessão
- Estrutura de pastas, `package.json`, `config.yml` (categorias, horários, palavras proibidas), `CLAUDE.md`, `docs/diario.md`, `docs/custos.md`, `.gitignore`.
- Biblioteca comum: ler e gravar JSONL, mandar mensagem e botões no Telegram, avisar erro.
- `npm test` funcionando (sem chaves).
- Workflow `teste.yml` manual que manda "Olá, sou o Robô Sabia Não?" no Telegram.

✅ **Pronto quando:** você clica em Run workflow e a mensagem chega no seu Telegram.

## Etapa 2 — Pautas · 1–2 sessões
`pautas.yml` (6h07): ideias → triagem → pesquisa (Tavily) → checagem (regra de fontes) → roteiro em JSON → travas → Telegram.
- Reaproveitar do Jararaca: chamada ao Gemini com schema, Tavily, travas, memória anti-repetição.
- Grava `pautas/<id>.json` e uma linha em `dados/temas.jsonl` para cada ideia (aprovada pela triagem ou não).

✅ **Pronto quando:** chegam 3 pautas no Telegram, cada uma com fato, fontes clicáveis, gancho e roteiro, e você concorda que estão certas.

## Etapa 3 — Cliques · 1 sessão
`cliques.yml` (de meia em meia hora, 7h–23h): ✅ Aprovar · ✏️ Ajustar · 💾 Guardar · 🗑 Descartar. Comando `/tema X`.
- No ✅ da pauta: grava o fato em `dados/fatos.jsonl` e dispara `producao.yml`. Até a Etapa 4 ficar pronta, o disparo só registra.
- Teste offline dos cliques (como o `teste-cliques.js` do Jararaca).

✅ **Pronto quando:** você aprova, descarta e guarda pautas, e o repo mostra os arquivos atualizados.

## Etapa 4 — Produção do vídeo · 3–4 sessões (a parte grande)
- **4a Voz:** Kokoro pf_dora gera o áudio e o tempo de cada frase (para a legenda).
- **4b Imagens:** FLUX no Cloudflare, 1 por cena, 1080×1920. Teste com pauta de exemplo fixa.
- **4c Cenas e montagem:** templates HTML da marca → Playwright → FFmpeg (zoom suave, legendas, trilha, transições). Reaproveitar o que servir do `fabrica-videos`.
- **4d Checagem técnica e entrega:** resolução, duração, volume, legenda na área segura, menor que 50 MB → Telegram com ✅ Aprovar · 🔁 Refazer · 🗑 Descartar. Grava em `dados/videos.jsonl`.

✅ **Pronto quando:** você aprova uma pauta de manhã e recebe o vídeo pronto no Telegram, sem fazer mais nada.
📏 Medir: tempo de produção e cota da Cloudflare gasta por vídeo (anotar em `docs/custos.md`).

## Etapa 5 — Fila e lote semanal do YouTube · 1 sessão
- Fila dos aprovados com dia e horário (12h/19h alternando). Resumo diário às 21h37 com "fila: X de 9".
- `lote.yml` (sábado 9h07): zip com os 7 MP4 como artefato do Actions + 1 mensagem por vídeo (data, hora, título, descrição, hashtags) + botão ✅ Lote agendado.

✅ **Pronto quando:** você baixa o zip, agenda os 7 no YouTube Studio em até 15 min e toca em "Lote agendado".

## 🚀 Estreia
Junte o **primeiro lote completo (7 vídeos)** e estreie numa segunda-feira. Nas primeiras semanas, Instagram e Facebook podem ser postados à mão com o mesmo pacote, até a Etapa 7.

## Etapa 6 — Métricas e relatórios · 1 sessão (feita em 23/11/2026 para Instagram e Facebook)
- Rotina diária (21h37): lê pela API da Meta os números de cada Reel publicado e os seguidores, grava `dados/metricas.jsonl`.
- Relatório de domingo 20h07: melhores vídeos e ganchos, formato, 12h vs 19h, faixa de duração, categoria.
- Falta: YouTube e TikTok (quando o YouTube existir e a auditoria da API sair; o TikTok pelo Buffer, se a API dele der números).

✅ **Pronto quando:** o primeiro relatório semanal chega com números reais.

## Etapa 7 — Publicação automática Instagram + Facebook · 1–2 sessões
- Você (passo a passo guiado): criar a Página do Facebook do Sabia Não?, ligar o Instagram @canal.sabia.nao, criar o app da Meta em modo de desenvolvimento, adicionar sua conta como testadora e gerar o token.
- `publicar.yml` às 12h07/19h07: Reels no Instagram e no Facebook (upload resumable), com rótulo de IA. Tokens renovados automaticamente.

✅ **Pronto quando:** um vídeo aprovado sai sozinho nas duas redes no horário.

## Etapa 8 — Página de links + afiliados · 1 sessão
- `site/index.html` no GitHub Pages (rascunho já existe), Pix com chave aleatória, APOIA.se.
- Na pauta com produto: campo de link Shopee; o robô atualiza a página ao aprovar.

✅ **Pronto quando:** o link da bio abre a página e um produto novo aparece sozinho depois da aprovação.

## Depois da validação (não fazer agora)
TikTok em modo rascunho · pedido de auditoria da API do YouTube · vídeo longo semanal · canal no Telegram · PDF do banco de fatos · Pinterest · outros canais.
