# Custos e limites grátis

| Serviço | Plano | Limite grátis | Anotado em |
|---|---|---|---|
| Telegram (bot) | grátis | sem limite prático para 1 chat | 14/11/2026 |
| Gemini (Google AI Studio) | grátis | cota por minuto e por dia do modelo; robô usa ~15–20 chamadas/dia nas pautas + ~5–15 por vídeo na conferência das imagens, até ~45 no pior caso com 5 tentativas (04/12) | 14/11/2026 |
| Tavily | Researcher (grátis) | 1.000 créditos/mês; robô usa ~5–10/dia (busca básica = 1) | 14/11/2026 |
| GitHub Actions | grátis (repo privado) | 2.000 min/mês POR CONTA (soma com o Jararaca; acima disso os robôs param, sem cobrança). Pautas ~5 min/dia, cliques 9×~1 min/dia | 14/11/2026 |
| Cloudflare Workers AI (FLUX.1-schnell) | grátis, conta só do Sabia (segredos CF_IMAGENS_*, 07/12) | 10.000 neurons por dia (zera 21h de Brasília), ~58 por imagem 1024×1024 com 4 passos = ~170 imagens/dia. Antes a conta era dividida com E Você?, Giro 60 e Varzeiro; em 06/12 3 vídeos com até 5 tentativas por imagem esgotaram a cota. Desde 07/12: até 2 tentativas e pausa de 4 h ao esgotar | 15/11/2026 |
| Kokoro-82M (voz reserva) | grátis | roda no servidor do Actions; modelo completo (fp32) de 310 MB guardado em cache | 20/11/2026 |
| Gemini TTS (voz principal, gemini-3.1-flash-tts-preview) | grátis, mesma chave do Gemini | cota não publicada pelo Google (relatos de ~10 pedidos/dia); robô usa 1 pedido por vídeo; se acabar, usa o Kokoro | 20/11/2026 |
| Meta Graph API (Reels no Instagram e no Facebook) | grátis, app do Jararaca em modo de desenvolvimento | Instagram: até 50 publicações por 24 h por conta; robô usa ~1/dia | 20/11/2026 |
| Cloudflare Workers + Durable Objects (recepção dos cliques e agenda) | grátis (mesma conta das imagens) | 100 mil chamadas/dia; robô usa algumas dezenas | 20/11/2026 |
| Buffer (YouTube e TikTok, agendamento manual com o lote de sábado) | Free | 3 canais, 10 posts na fila por canal; sem cartão | 21/11/2026 |
| Openverse (trilhas e, desde 04/12, fotos de reserva em domínio público) | grátis, sem chave | limite anônimo por dia/minuto; trilhas ~10 buscas por semana + fotos só quando a IA erra (1–2 buscas e até 4 downloads por imagem) | 22/11/2026 |
| YouTube Data API v3 (inscritos do canal, 1 consulta/dia, desde 04/12/2026) | grátis, sem cartão (chave YOUTUBE_API_KEY) | 10.000 unidades/dia | 04/12/2026 |
| YouTube Data API v3 (envio do compilado da semana, OAuth, 16/12/2026) | grátis, sem cartão (app próprio no Google Cloud; segredos `YOUTUBE_CLIENT_ID`, `YOUTUBE_CLIENT_SECRET` e `YOUTUBE_REFRESH_TOKEN`) | 100 envios/dia; 10.000 unidades/dia (cada envio ~1.600); robô usa 1 envio por semana + 2 consultas. O compilado também gasta ~30 imagens (menos as que vêm do acervo), ~4 pedidos de voz do Gemini e ~3 pedidos de texto no domingo | 16/12/2026 |
| Fotos reais (09/12): Wikimedia Commons e Openverse | grátis, sem chave | Openverse ~1.000 pedidos/dia; Wikimedia sem limite prático para esse uso | 09/12/2026 |
| Pixabay (fotos) | grátis, chave PIXABAY_API_KEY (opcional; a mesma do Giro 60) | 100 pedidos/minuto | 09/12/2026 |
| NASA Image Library (fotos de espaço, 10/12) | grátis, sem chave nem conta | sem limite publicado; robô faz no máximo 2 buscas por imagem | 10/12/2026 |
| Gemini gerando imagem | NÃO é grátis: teste de 11/12 deu 429 nos 4 modelos de imagem (só plano pago) | reserva desligada (`imagem_reserva_modelo` vazio) | 11/12/2026 |
| Cloudflare Workers AI — segunda conta (reserva, 11/12) | grátis, segredos CF_IMAGENS2_ACCOUNT_ID e CF_IMAGENS2_TOKEN (opcionais) | mais 10.000 neurons/dia (~170 imagens); só usada quando a 1ª esgota | 11/12/2026 |
| Fluent Emoji, da Microsoft (figuras do palco, 24/12) | grátis, licença MIT (uso comercial livre), sem conta nem chave | sem limite; ~100 MB baixados do npm só quando o palco é usado | 24/12/2026 |
| Gemini de texto no palco (`palco_modelo`, 24/12) | grátis, mesma chave | 1 a 3 pedidos por vídeo, só com `montagem: palco` | 24/12/2026 |
| Gemini de texto no vídeo longo (`semana.montagem: palco`, 25/12) | grátis, mesma chave | 2 a 3 pedidos por lote de até 10 cenas; medido em 25/12: ~30 num compilado de 14 curiosidades (78 cenas); passou do limite do modelo principal e o reserva completou, 1 vez por semana | 25/12/2026 |

**faster-whisper (29/12/2026, hora de cada palavra da legenda).** Grátis, sem conta e sem chave: roda no servidor do GitHub (modelo "base", ~145 MB, guardado no cache). Gasta cerca de 1 min do Actions por vídeo.
