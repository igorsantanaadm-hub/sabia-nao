# Receita: criar o próximo canal a partir do Robô Sabia Não?

Escrita em 22/11/2026, com o Sabia Não? ainda em validação. **Não é para usar antes de o Sabia estar validado**
(regra do CLAUDE.md: um canal só por enquanto). Quando chegar a hora, esta receita vira um repositório modelo.

> ⚠️ **Nem tudo vale para qualquer canal.** O "motor" (fila, aprovação no Telegram, publicação, agendamento,
> avisos de erro) é o mesmo para qualquer canal de vídeo curto. Já a **criação do conteúdo e o formato** dependem
> do tipo de canal e podem mudar bastante no caminho: de onde vêm as pautas, se precisa de checagem de fatos,
> duração, voz, estilo das imagens, legendas e até se o vídeo é montado a partir de imagens. Trate a parte 3 como
> ponto de partida, não como regra.

Tempo estimado: **cerca de 1 dia** de configuração (contas e segredos), mais o ajuste do conteúdo, que depende do canal.

---

## 1. O que se reaproveita sem mudar

| Peça | Arquivos |
|---|---|
| Funções comuns: Telegram, datas de Brasília, JSONL, avisos de erro | `robo/comum.js` |
| Cliques (aprovar, ajustar, guardar, descartar), fila de produção, leitura sem perder clique | `robo/cliques.js` |
| Recepção na Cloudflare (clique na hora + despertador da agenda), instalada por botão | `cloudflare/`, `.github/workflows/recepcao.yml` |
| Agendamento (próximo horário do canal, 12h/19h, horário escrito) | `robo/agenda.js` |
| Publicação de Reels no Instagram e no Facebook | `robo/meta.js`, `.github/workflows/meta.yml` |
| Pacote diário do Buffer (TikTok; o YouTube vai direto, ver parte 2, item 5) e lote de sábado como rede de segurança | `robo/cliques.js`, `robo/lote.js` |
| Voz (Gemini + Kokoro de reserva), montagem com FFmpeg, checagem técnica | `robo/voz.js`, `ferramentas/voz.py`, `robo/video.js` |
| Resumo diário, workflows com testes antes, aviso quando o git push falha | `robo/rotina.js`, `.github/workflows/` |
| Testes sem internet | `robo/teste.js` (ajustar os que citam o Sabia) |

## 2. Contas e segredos (na ordem)

Contas que **já existem e servem de novo**: GitHub, Cloudflare (imagens e Workers), app da Meta (o mesmo do
Jararaca e do Sabia), Google AI Studio (Gemini), Tavily, Buffer (cada plano grátis tem 3 canais).

Novas para cada canal:
1. **Repositório** novo no GitHub (privado), copiado deste.
2. **Bot do Telegram** novo (@BotFather) → `TELEGRAM_TOKEN`; mande /start para ele → `TELEGRAM_CHAT_ID`.
3. **E-mail:** `industria.digital.go+NOMEDOCANAL@gmail.com` (cai na mesma caixa).
4. **Página do Facebook + Instagram profissional** ligados entre si → `META_TOKEN` (token da Página **nova**,
   tirado de `me/accounts`; marcar todas as Páginas antigas também, senão os outros robôs param). Ver `docs/meta.md`.
5. **YouTube:** canal de marca na conta do Google (não precisa de celular novo). **Padrão desde 26/12/2026: o robô sobe
   direto no YouTube, não pelo Buffer** (o Buffer grátis só aceita 1 vídeo por dia no YouTube). Faça logo na criação do canal:
   - Precisa de **computador** (uns 15 min, grátis). Passo a passo: `docs/youtube-automatico.md`.
   - Pode usar o **mesmo app do Google** dos outros robôs (mesmo ID do cliente e mesma chave secreta): pule a parte 1.
   - A **autorização é uma por canal**: rode `node ferramentas/youtube-autorizar.js` e escolha o canal **novo**.
   - Grave no GitHub do repositório novo: `YOUTUBE_CLIENT_ID`, `YOUTUBE_CLIENT_SECRET` e `YOUTUBE_REFRESH_TOKEN`.
   - No código, os vídeos curtos precisam da parte "YouTube direto" do E Você? (PR 26 do `e-voce`: `youtube_direto` no
     `config.yml` e `enviarYoutube` no `robo/cliques.js`). O Sabia Não? ainda não tem essa parte.
6. **TikTok** (conta comercial se o Buffer pedir) e conexão no Buffer (o Buffer fica só para o TikTok).
7. Segredos reaproveitados: `GEMINI_API_KEY`, `TAVILY_API_KEY`, `CF_ACCOUNT_ID`, `CF_API_TOKEN`, `CF_WORKERS_TOKEN`.
8. Segredos novos da recepção: `SABIA_PAT` (renomear) com acesso **só ao repositório novo**, e uma senha nova
   em `SABIA_WORKER_SECRET` (renomear).
9. Rodar, nesta ordem: Teste do Telegram → Teste da Meta → Instalar a recepção (conferir no log a linha
   **Bot: @…** com o bot **novo**) → tocar num botão para testar.

## 3. O que muda no código (o que costuma mudar por canal)

| O quê | Onde | Observação |
|---|---|---|
| Nome do Worker e repositório | `cloudflare/wrangler.toml` (`name`, `GITHUB_REPO`) | Um Worker por canal, na mesma conta. |
| Prefixo do ID (S → outra letra) | `robo/comum.js` (`novoId`, `ID_VALIDO`), `robo/cliques.js` (regex do callback), `cloudflare/worker.js` (regex da agenda) | Hoje está fixo em "S". |
| Categorias, horários, duração, voz, palavras proibidas | `config.yml` | |
| Tom e regras do roteiro | `robo/prompts.js` | **Muda muito conforme o canal.** |
| Pautas e checagem de fatos | `robo/pautas.js`, `robo/regras.js` | Canal de curiosidade precisa de fontes; outro tipo de canal pode não precisar (ou precisar de outra regra). |
| Visual (cores, fonte, mascote, posição das legendas) | `robo/visual.js`, `assets/marca/`, `assets/fontes/` | Formato da tela pode mudar (ex.: sem cartão de imagem). |
| Estilo das imagens | `robo/imagens.js` (`ESTILO`) | |
| Textos de "Sabia Não?" nas mensagens | busca por "Sabia" em `robo/` | |
| Dados do canal anterior | apagar `pautas/*.json`, `dados/*.jsonl`, `telegram_offset.json`, `cloudflare/endereco.txt` | Começar zerado. |

## 4. Armadilhas que já encontramos (não repetir)

- **Produção perdida:** várias chamadas seguidas ao mesmo workflow fazem o GitHub cancelar as que esperam.
  Solução já no código: pedido gravado na pauta (`producao_pedida`) e produção em fila.
- **Código antigo:** todo workflow que grava no repositório precisa de `ref: ${{ github.ref_name }}` no checkout.
- **Cliques sumindo:** ler o Telegram sem `offset` e confirmar só depois de salvar (já no código).
- **Bot errado no webhook:** conferir a linha "Bot: @…" ao instalar a recepção.
- **Token errado:** o token de Página publica na Página dele; nunca reaproveitar o de outro canal.
- **Voz robótica:** gravar por bloco (cena inteira), não frase por frase.
- **Imagem que não mostra o assunto / roteiro que inventa detalhe:** manter a revisão automática e o
  `assunto_visual` (ou o equivalente do novo formato).
- **Buffer e YouTube (26/12/2026):** o plano grátis só aceita 1 vídeo por dia no YouTube, e a recusa podia derrubar também o
  TikTok. Por isso o YouTube vai direto pela API oficial (parte 2, item 5).
- **Cron na hora cheia atrasa:** usar minutos quebrados (ex.: 7, 33, 37).
- **Minutos do GitHub:** 2.000/mês somando todos os robôs privados da conta. Cada canal novo come uma parte:
  conferir em Settings → Billing antes de criar o próximo.

## 5. Custos (tudo no grátis, mas com limites somados entre canais)
Gemini, Tavily, Cloudflare (imagens e Workers) e minutos do GitHub são **por conta**, não por canal: dois canais
dividem a mesma cota. Ver `docs/custos.md` e medir o uso do Sabia antes de abrir o segundo.
