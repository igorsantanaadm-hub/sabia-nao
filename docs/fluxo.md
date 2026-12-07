# Sabia Não? — fluxo diário e armazenamento (v4, 14/11/2026 — desenho fechado)

Base: padrão do Robô Jararaca (GitHub Actions + Telegram + JSON no repo). Ordem de construção em `docs/roteiro.md`.

> **Atualização de 07/12/2026** (vale mais que o desenho original abaixo): o **agente revisor** (`robo/revisor.js`,
> `config.yml → revisor: sozinho`) aprova ou descarta pautas e vídeos sem o Igor; a publicação é **automática todo dia
> às 10h e às 19h** (`config.yml → edicoes`), do estoque de vídeos aprovados, do mais antigo para o mais novo; o
> resumo das 21h37 virou só **alerta quando há problema** (as métricas continuam sendo gravadas). O lote de sábado
> só manda algo se houver rede no pacote manual (`buffer_manual`).

## Decisões fechadas
- Canal em validação: **Sabia Não?** (curiosidades), voz Kokoro pf_dora, 1 vídeo por dia.
- Plataformas: **YouTube + Instagram + Facebook**. TikTok depois de confirmar o modo rascunho da API.
- Repositório: **novo, `sabia-nao`** (privado), aproveitando do `fabrica-videos` só templates, montagem e voz.
- Duração: **variável, de 20 a 60 s**, escolhida pelo fato.
- Horários: **12h e 19h alternando dia a dia**, iguais nas 3 redes. Comparação no relatório semanal.
- YouTube: **lote semanal**, agendado à mão no Studio aos sábados (~15 min).
- Instagram e Facebook: **publicação automática** pela Graph API (app da Meta em modo de desenvolvimento).
- Categorias iniciais: animais, corpo humano, espaço, história, objetos do dia a dia, comida, Brasil, ciência do cotidiano.

## 0. Quem gera o vídeo
O próprio robô, dentro do GitHub Actions. Não há "IA de vídeo": o vídeo é **montado** a partir de peças geradas separadamente.
- Roteiro e textos: Gemini (grátis), com regras checadas por código.
- Imagens: FLUX.1-schnell no Cloudflare Workers AI (cota grátis diária).
- Voz: Kokoro-82M, rodando no próprio servidor do Actions.
- Cenas: templates HTML da marca, renderizados pelo Playwright.
- Montagem: FFmpeg (zoom, legendas sincronizadas, trilha, transições).
- Custo: zero. Tempo estimado: 5 a 15 min por vídeo (a medir).

## 1. Regra de ouro dos tokens
**Quem guarda é o código, não a IA.** A IA só propõe, checa e escreve. Registros, livro, relatório e curso saem de código e scripts.

## 2. Arquivos de memória do robô (pasta `dados/`, formato JSONL)

| Arquivo | Uma linha por… | Campos principais |
|---|---|---|
| `temas.jsonl` | ideia de tema | id, data, tema, categoria, origem, status, motivo |
| `fatos.jsonl` | fato checado e aprovado | id, fato, explicação, categoria, tags, fontes [{veículo, url, data}], data_checagem, video_id |
| `videos.jsonl` | vídeo produzido | video_id, duração, gancho, horário (12h/19h), data e hora agendadas, status, urls por rede, produto_afiliado |
| `metricas.jsonl` | leitura diária de um vídeo | video_id, rede, data, views, likes, comentários |
| `memoria.json` | assunto já usado | igual ao Jararaca |

O MP4 não fica no repo: fica no Telegram (`file_id`) e, no lote, como artefato do Actions.

## 3. Livro (e-book) a partir do banco de fatos
Script lê o `fatos.jsonl` por categoria e gera o PDF (Playwright). A IA entra no máximo 1 vez por livro (introdução). Cada fato sai com a fonte.

## 4. Diário de bordo (material do curso)
Commits em português + `docs/diario.md` (até 5 linhas por sessão) + `docs/prints/` + `docs/custos.md`.

## 5. Fluxo

### Diário
| Hora | Workflow | O que acontece | Seu tempo |
|---|---|---|---|
| 06h07 | `pautas.yml` | 3 pautas checadas → Telegram | — |
| quando puder | — | Aprovar 1 (ou guardar) | ~3 min |
| a cada 30 min, 7h–23h | `cliques.yml` | Lê os botões; pauta aprovada dispara a produção | — |
| ~20 min depois | `producao.yml` | Vídeo pronto → Telegram | — |
| quando puder | — | Aprovar o vídeo → fila da semana | ~2 min |
| 12h07 ou 19h07 | `publicar.yml` | Instagram + Facebook automáticos | 0 |
| 21h37 | `rotina.yml` | Métricas + resumo ("fila: X de 9") | — |

### Semanal
| Quando | O quê | Seu tempo |
|---|---|---|
| sábado 9h07 | `lote.yml`: zip com 7 MP4 (artefato do Actions) + 1 mensagem por vídeo com data, hora, título, descrição e hashtags | — |
| sábado ou domingo | Agendar os 7 no YouTube Studio e tocar em ✅ Lote agendado | ~10–15 min |
| domingo 20h07 | Relatório: ganchos, temas, 12h vs 19h, duração vs retenção | ~5 min |

**Estoque (PCP):** a fila deve ter 7 vídeos aprovados + 2 de segurança. Antes da estreia, juntar o primeiro lote completo.

### 5.1 Pautas
Cerca de 10 ideias (categorias + memória + guardados + termômetro como inspiração + `/tema X`) → triagem 0–10 → 5 melhores → pesquisa e checagem (2 fontes independentes ou 1 primária; sem fonte, cai) → roteiro JSON (20–60 s, gancho de até 2 s, números por extenso na fala e em algarismos na tela, prompts de imagem, título, descrição com fontes, "link no perfil" quando houver produto) → travas → Telegram (✅ · ✏️ · 💾 · 🗑).

### 5.2 Produção
Imagens → voz → cenas → montagem → checagem técnica (1080×1920, duração, volume, área segura, menor que 50 MB) → Telegram (✅ · 🔁 · 🗑).

### 5.3 Publicação
| Rede | Como |
|---|---|
| Instagram Reels | Automático: Graph API, app da Meta em modo de desenvolvimento, conta própria como testadora, upload resumable direto do Actions |
| Facebook Reels | Automático: mesmo app, Página do Facebook do Sabia Não? |
| YouTube Shorts | Lote semanal manual com agendamento. Pedir a auditoria da API em paralelo; se aprovada, o lote vira automático |
| TikTok | Depois: API em modo Upload (rascunho no app). Falta confirmar a aprovação para conta própria |
| Kwai / Pinterest | Fora da validação |

Rótulo de IA em todas as redes que oferecem o campo. Plano B sem código: Metricool grátis (20 publicações por mês).

### 5.4 Página de links
`site/index.html` no GitHub Pages, com um bloco de dados que o robô atualiza. Pix com chave aleatória e APOIA.se (13% na modalidade mensal). Rascunho publicado como artefato "Sabia Não? — links".
