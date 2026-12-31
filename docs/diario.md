# Diário de bordo

- 14/11/2026: desenho do sistema fechado no chat do projeto Indústria Digital (fluxo, roteiro, CLAUDE.md). Próximo: Etapa 0.
- 14/11/2026: Etapa 1 (esqueleto): config.yml, robo/comum.js (config, datas de Brasília, JSONL, Telegram, aviso de erro), 8 testes sem internet, workflow manual "Teste do Telegram". Decisão: mensagens sem formatação (texto puro) para não quebrar com caracteres especiais. Horário do dia vem do config.yml por dia da semana.
- 14/11/2026: primeiro teste no Actions falhou com 'chat not found' (bot ainda não recebeu /start ou ID errado). Erro do Telegram agora vem com dica do que conferir.
- 14/11/2026: Etapa 2 (pautas): robo/regras.js (regras puras: fontes, primárias, grupos de site, triagem, travas, descrição), servicos.js (Gemini + Tavily), prompts.js, pautas.js e workflow das 6h07. Decisões: 1 chamada de IA faz ideias+notas (a nota final é calculada pelo código); busca Tavily básica sem limite de data (curiosidade não é notícia); fontes em inglês valem; Wikipedia é só pista. 23 testes.
- 14/11/2026: Etapa 3 (cliques): robo/cliques.js com Aprovar/Ajustar/Guardar/Descartar, submenu de ajuste (novo gancho, mais curto, instrução livre respondendo a mensagem), /tema, /guardadas, /fila, /ajuda. Aprovar grava em dados/fatos.jsonl. Decisão do Igor: repo continua privado e os cliques rodam de 2 em 2 h (9 leituras/dia) para caber nos 2.000 min/mês do GitHub junto com o Jararaca. Pautas e cliques no mesmo grupo de concorrência (nunca rodam juntos). 29 testes.
- 15/11/2026: a rodada das 6h07 falhou com 503 (Google sobrecarregado) nas 4 tentativas. Correções: modelo reserva no config.yml (gemini-3.6-flash) depois de 3 tentativas no principal; repescagem automática às 7h37 e 9h37 (só roda se ainda não houver pautas do dia); removido o ajuste de temperatura, descontinuado pelo Google a partir do Gemini 3.5 Flash-Lite.
- 15/11/2026: kit visual recebido (polvo coral em fundo turquesa, 3 expressões). Mascotes recortados com fundo transparente em assets/marca/ (script de recorte separando o branco dos olhos do fundo).
- 15/11/2026: Etapa 4a (visual): robo/imagens.js (FLUX no Cloudflare, imagem quadrada 1024 + estilo fixo), robo/visual.js (telas 1080×1920 em HTML: título com contorno, cartão da imagem, legenda, polvo espiando no canto do cartão para não cobrir a legenda), fonte Fredoka (OFL) no repo, playwright-core usando o Chrome que já vem no servidor do GitHub (sem baixar navegador). Workflow manual "Quadro de exemplo" manda 3 telas no Telegram para aprovar o visual.
- 15/11/2026: imagem do gancho não mostrava o assunto (vídeo do micro-ondas sem micro-ondas). Roteiro agora traz assunto_visual e uma imagem própria para o gancho; o código garante o assunto na frente da descrição. Regra nova: imagem sempre concreta, nunca conceito abstrato.
- 15/11/2026: roteiro inventou 'bolso da calça' (as 6 fontes só dizem 'bolso'). Regra nova no prompt (nunca acrescentar detalhe; imagem = o que a fala diz) e revisão automática por IA depois de cada roteiro/ajuste: detalhe sem fonte e imagem que não bate com a fala viram alertas ⚠️ na pauta.
- 15/11/2026: Etapa 4 (produção do vídeo) pronta e testada localmente: voz.js + ferramentas/voz.py (Kokoro int8 pt-br, modelo baixado do GitHub e guardado em cache no Actions), video.js (clipe por legenda com zoom contínuo por cena, concat, loudnorm -14 LUFS, fades, checagem técnica), producao.js (orquestra e manda no Telegram com botões). Decisões: kokoro-js descartado (só pronuncia inglês); narração gerada POR FRASE (prosódia) e legenda dividida em pedaços com duração proporcional; legenda nunca termina em preposição/artigo. Teste local: 24 s, 5,4 MB, ~100 s de processamento sem contar as imagens. 36 testes.
- 15/11/2026: primeira produção no Actions falhou só na montagem: o servidor ubuntu-latest não traz mais o ffmpeg. Passo de apt-get install ffmpeg adicionado. Voz (Kokoro) e imagens (Cloudflare) funcionaram de primeira.
- 15/11/2026: Etapa 5 (fila e lote): lote.js (semana seguinte seg–dom, casa vídeos aprovados com dia/hora do config, baixa os MP4 guardados como artefato da produção, manda 1 mensagem por vídeo com título/descrição/hashtags + botão "Lote agendado") e rotina.js (resumo diário 21h37 com "fila: X de 7" e quantos aprovar por dia). Decisão: o MP4 do lote vem do artefato do Actions (30 dias), não do Telegram, para subir no YouTube sem recompressão. 41 testes.
- 20/11/2026: revisão geral. Bug grave achado no Actions: 5 pautas aprovadas (15 e 16/11) nunca viraram vídeo — o GitHub cancelava as produções em fila (várias aprovações seguidas) e a que sobrava baixava o código antigo e falhava ao salvar (conflito no git), depois de já mandar o vídeo. Correções: pedido de produção gravado na pauta (producao_pedida), cliques chamam a produção 1 vez só, produção faz 1 vídeo e chama a próxima, workflows sempre baixam a versão mais nova e avisam no Telegram se o git push falhar.
- 20/11/2026: outras correções: lote com 2+ vídeos trocava os arquivos (unzip na mesma pasta); offset do Telegram salvo a cada novidade; "cena 2: ..." em pauta não aprovada não dispara mais produção; fontes guardam o texto completo (sem alerta falso de número depois de ajuste); envio do vídeo com 3 tentativas; resumo diário avisa pauta aprovada há 3 h sem vídeo; produção sem fila não instala FFmpeg/Python e cache do npm (economiza minutos). 43 testes.
- 20/11/2026: voz "robótica e travada" (Igor). Narração agora é gravada por bloco (gancho, cada cena, fechamento), não frase por frase. Voz principal: Gemini TTS (mesma chave, 1 pedido por vídeo; o áudio único é cortado nos silêncios para sincronizar as legendas). Reserva automática: Kokoro com modelo completo (fp32) e velocidade 1,05. Workflow manual "Amostras de voz" manda o mesmo texto em várias vozes no Telegram. 45 testes.
- 20/11/2026: agendamento igual ao Jararaca (decisão do Igor: opção B). Worker na Cloudflare (copiado do Jararaca) recebe os cliques na hora e é o despertador da agenda; instalado pelo workflow "Instalar a recepção", sem PowerShell. Vídeo aprovado → 📤 Publicar agora · 🕗 Agendar (próximo horário do canal, 12h, 19h, outro). Reels no Instagram e no Facebook pela API da Meta (upload resumable; parte nova, o Jararaca só publica imagem), com conferência "já está no ar?" nas duas redes. YouTube segue no lote. Passo a passo em docs/meta.md. Simulação de ponta a ponta com Meta/Cloudflare/Telegram falsos. 49 testes.
- 20/11/2026: cliques do Igor nas pautas de hoje se perderam (3 leituras com "0 novidades" desde 19/11 0h26). Mesma causa do Jararaca em 16/11: a leitura pedia "a partir do offset X" e o Telegram apagava os cliques novos com número menor. Correção copiada do Jararaca: getUpdates sem offset, confirmação só depois de salvar (passo --confirmar, também sem a recepção), e aviso no Telegram quando há webhook errado ou cliques parados. telegram_offset.json virou só registro.
- 21/11/2026: recepção da Cloudflare instalada pelo Igor (Worker sabia-nao, bot @sabianaobot) e testada: clique chegou por repository_dispatch e foi processado. Rodada de segurança dos cliques passou de 2 em 2 h (9/dia) para 3 em 3 h (8/dia), como no Jararaca. Falta o META_TOKEN (Parte 1 do docs/meta.md) para publicar.
- 21/11/2026: YouTube e TikTok pelo Buffer grátis (decisão do Igor; o Buffer publica pelas APIs oficiais e as nossas ainda pedem auditoria). Lote de sábado agora manda texto no formato do Buffer (título do YouTube + legenda única) e o MP4 original como documento no Telegram, para subir pelo celular. Botão "Lote agendado no Buffer" registra youtube e tiktok em videos.jsonl. Alternativas não oficiais descartadas (regra 2, risco de banimento).
- 21/11/2026: pacote diário do Buffer (pedido do Igor, para não acumular no sábado e respeitar a fila de 10 do plano grátis). Depois de 🕗 Agendar ou 📤 Publicar agora, o robô manda título, legenda, horário e o MP4 original com o botão "✅ Agendado no Buffer"; o lote de sábado só leva o que ficou de fora. Horário mudado depois do Buffer gera aviso para ajustar lá. 50 testes.
- 22/11/2026: guia da auditoria da API do YouTube (docs/youtube-auditoria.md: projeto no Google Cloud, página de privacidade, respostas do formulário). Confirmado na pesquisa: subir privado e mudar depois não serve (YouTube fica "Privado (bloqueado)"; TikTok exige a conta inteira privada), então YouTube e TikTok seguem no Buffer até as auditorias. Receita do próximo canal em docs/novo-canal.md, com o aviso de que conteúdo e formato mudam por tipo de canal.
- 22/11/2026: trilha sonora automática (decisão do Igor: sem aprovar cada música). robo/trilhas.js busca no Openverse só CC0/domínio público, sem voz cantada, corta em 90 s e anota a licença em assets/trilhas/catalogo.json; workflow semanal (seg 4h13), 3 por vez, máximo 25. Produção sorteia sem repetir as 3 últimas e abaixa a música quando a voz fala (sidechain). Não deu para testar o Openverse daqui (rede bloqueada): primeira busca real roda no Actions. 51 testes.
- 22/11/2026: 1ª busca real de trilhas trouxe EFEITOS SONOROS (porta, whoosh, inseto) pelo "plano B" sem categoria. Apagados na hora; agora só entra item com categoria "music" no Openverse, sem plano B. Lição: filtro de conteúdo automático precisa recusar o que não reconhece, não procurar mais longe.
- 22/11/2026: META_TOKEN venceu às 22h de 21/11 (era token de Página tirado de token curto: passo "Estender" pulado) e a publicação agendada de S261121-4 falhou com código 190. Agora o Teste da Meta mostra a validade ("nunca expira" ou a data) e o resumo das 21h37 avisa todo dia enquanto o token não for "nunca expira". docs/meta.md: conferir no Depurador de token antes de gravar. 52 testes.
- 22/11/2026: trilhas próprias compostas por código, como no Jararaca (decisão do Igor). ferramentas/compor.py (utilitários do compor.py do Jararaca + instrumentos novos: marimba, pizzicato, ukulele, sininho, palma, chocalho) em tom maior: curioso, alegre, descoberta, espaco, saltitante (~64 s cada, MP3 de 1 MB). Busca semanal no Openverse pausada (sem música CC0 lá). 52 testes.
- 22/11/2026: Buffer reabriu a API (GraphQL, chave pessoal, todos os planos), corrigindo o que eu tinha dito antes. Etapa 1 do agendamento automático no TikTok: a recepção da Cloudflare ganhou "link público de vídeo" (/midia/, guardado em pedaços de 1 MB no objeto durável, apagado em 15 dias) e robo/buffer.js + workflow "Teste do Buffer" listam canais e consultam o esquema da API (não publica). Docs do Buffer bloqueadas na rede desta sessão: nomes exatos dos campos vêm do teste no Actions. YouTube: canal de marca na conta atual (limite de celular é para conta nova).
- 22/11/2026: etapa 2 do Buffer automático. Teste do Buffer confirmou o esquema (createPost com assets[{video:{url}}], mode customScheduled/shareNow, metadata.tiktok.isAiGenerated, deletePost). Agendar/publicar agora → robô guarda o vídeo na Cloudflare (70 dias) e cria o post no Buffer no mesmo horário do Instagram/Facebook; mudar horário apaga e recria; cancelar apaga. Só posta na conta escrita em config.yml → buffer_auto (proteção: o canal conectado é "igaum05", aguardando confirmação do Igor). Redes em buffer_manual seguem no pacote manual. 53 testes.
- 23/11/2026: TikTok do Sabia conectado no Buffer (canal.sabia.nao; a conta pessoal igaum05 saiu) e ligado em buffer_auto; buffer_manual vazio (YouTube ainda não existe). Instagram também conectado no Buffer, mas fora do automático (o robô publica no Instagram pela Meta; evitar post duplicado). Teste do Buffer agora cria um rascunho real com vídeo e apaga, para validar sem publicar.
- 24/11/2026: legenda por rede (regras.js → legendaRede). Instagram/Facebook/TikTok: título, fato, pergunta para puxar comentário, "Fontes:" só com o nome dos sites (link não abre nessas redes), aviso de IA e hashtags. YouTube: sem repetir o título (vai em campo próprio), fontes com link completo, sem < >. Mesmo site não aparece 2 vezes. Hashtags: até 4 do assunto + #sabianao. Prompt pede a 1ª frase com o fato e palavras de busca (sem "Descubra") e o campo novo "pergunta". Pauta antiga sem checagem usa a descrição de antes. Aviso: 1 teste antigo (caminho /tmp) falha só no Windows; no Actions passa. 54 testes.
- 24/11/2026: YouTube conectado no Buffer ("Canal Sabia Não", visto no Teste do Buffer) e ligado em buffer_auto: agora YouTube e TikTok são agendados sozinhos no mesmo horário do Instagram/Facebook, com título e marcação de IA. Lote de sábado fica sem nada a fazer. Mensagem de aprovação no Telegram não fala mais em "lote de sábado". O rascunho de teste do YouTube ainda não rodou (o teste anterior foi antes de ligar).
- 25/11/2026: categoria do YouTube no post do Buffer (categoryId, config.yml → youtube_categoria: 27 = Educação), mais privacy public e notifySubscribers, como no Jararaca. Alerta veio do Jararaca, onde os Shorts estavam sem categoria. Aqui nada foi recusado: o YouTube automático ainda não chegou à main. Título do YouTube sem < >. Dúvida: isAiGenerated no YouTube não foi confirmado no esquema; o Teste do Buffer valida quando rodar depois do merge.
- 25/11/2026: métricas (item D do debate de conteúdo). robo/metricas.js lê todo dia, antes do resumo das 21h37, os Reels do Instagram e do Facebook dos últimos 30 dias (API oficial da Meta, só leitura) e acrescenta em dados/metricas.jsonl, com categoria, duração, modelo e série, para comparar formatos depois. Com o token atual só saem curtidas e comentários; visualizações e tempo assistido pedem instagram_manage_insights e read_insights (docs/meta.md passo 3), e o resumo avisa enquanto faltar. Nomes das métricas do Facebook não confirmados: o código tenta uma por uma e guarda as que a Meta aceitar. YouTube e TikTok ficam para depois. 55 testes.
- 25/11/2026: modelos de roteiro e séries (debate de conteúdo com o Igor). 6 modelos (mito, porque, escala, historinha, ese, superpoder): a IA escolhe pelo fato, o código evita repetir os 2 últimos. Séries "Arquivo" por categoria (config.yml → series), numeradas na produção: etiqueta coral no gancho e "| Arquivo Bicho #4" no título. Gancho até 3 s (~8 palavras), duração 25–45 s, fala de conversa (alerta para palavras_de_livro), final variado (loop, pergunta ou bônus; "E você, sabia?" vira alerta) com fechamento_tela. A checagem agora guarda também o como/por quê das fontes; sem isso a IA usa outro modelo. Decisões: série do código, não da IA; número dado na produção (descarte depois deixa buraco). 56 testes.
- 26/11/2026: botões de horário direto no vídeo aprovado, como no Jararaca (pedido do Igor): 📤 Publicar agora, 12h, 19h (hoje; se passou, amanhã), amanhã 12h, amanhã 19h, Outro dia/horário; ✖️ Cancelar só aparece com agendamento feito. Novos botões a4/a5 (agenda.amanhaHora, sempre o dia seguinte em Brasília). O menu antigo "🕗 Agendar" segue funcionando nas mensagens velhas. 57 testes.
- 27/11/2026: métricas nunca gravaram nada (25–27/11): robo/metricas.js chamava meta.api, que meta.js não exportava; o erro era só logado e o resumo saía normal. Corrigido o export, teste novo, e aviso no Telegram quando havia posts para ler e nada foi gravado. Metricool não serve para o Sabia (plano grátis com 1 marca, ocupada pelo Jararaca).
- 26/11/2026: legenda palavra por palavra (karaokê), escolhida pelo Igor no debate do visual. Cada trecho de legenda vira uma tela por palavra, com a palavra falada em amarelo e um pequeno salto (ampliar invadia as vizinhas). O tempo de cada palavra é repartido pelo tamanho dentro do trecho (a voz do Gemini não informa o tempo exato). Quadros calculados pelo tempo acumulado, para ~90 clipes curtos não escorregarem do áudio. Desligável em config.yml → legenda_palavra. Não testado com FFmpeg aqui: o 1º vídeo real sai no Actions (produção deve levar 1–3 min a mais). 57 testes.
- 27/11/2026: polvo redesenhado em vetor, em partes (cabeça, olhos, pupilas, sobrancelhas, bochechas, 4 bocas, 5 tentáculos), e animado em Lottie (pedido do Igor, "modo difícil": pode mudar o desenho). ferramentas/polvo_lottie.js gera assets/marca/polvo-animado.json (4 animações com marcadores: parado, falando, surpreso, rindo; 30 fps) e ferramentas/previa-polvo.html. PNG novo em assets/marca/polvo-novo.png. Conferido com o lottie-web no Chrome. Ainda NÃO entra nos vídeos: vai junto com a montagem animada (formato novo: imagem em tela cheia, polvo conforme o vídeo, barra de progresso).
- 27/11/2026: prova da montagem animada (técnica caseira, sem pacote novo; Remotion ficou de lado por enquanto). robo/animacao.js: o vídeo vira uma página que se desenha em qualquer instante (renderAt), o Chrome fotografa 30 quadros/s e o FFmpeg junta com a mesma voz e trilha (video.montarDeQuadros). Formato do Igor: imagem em tela cheia com zoom e deslize, transição entre cenas, título que pula e números contando, karaokê com fundo coral, polvo Lottie (surpreso, falando em cenas alternadas, rindo no fim), etiqueta da série, barra de progresso. Desligado por padrão (config.yml → montagem: classica). Workflow "Prova da montagem animada" refaz uma pauta e manda no Telegram sem mexer em nada. Conferido em quadros soltos no Chrome (67 ms por quadro aqui); o vídeo inteiro só sai no Actions. 60 testes.
- 03/12/2026: pauta sob encomenda (pedido do Igor): `/pauta <assunto>` no Telegram ou "Run workflow" no workflow novo "Pauta sob encomenda" (encomenda.yml) faz UMA pauta na hora, com a mesma pesquisa, checagem, roteiro e botões; sem fonte suficiente, o robô explica o motivo e não faz. robo/encomenda.js monta, o workflow salva no GitHub e só então manda no Telegram. Grupo de concorrência próprio (sabia-encomenda), para nenhum clique cancelar o pedido na fila. Pauta encomendada não conta como "pautas do dia" (a das 6h07 segue). Montagem da pauta separada em pautas.montarPauta. 62 testes. Molde para levar aos outros robôs.
- 03/12/2026: publicação do S261203-4 falhou com código 190 nas duas redes: o META_TOKEN venceu (sessão expirou 02/12 22h PST). Nada a corrigir no código: o token é gerado pelo Igor e gravado no GitHub Secrets (docs/meta.md, Parte 1, passos 1 a 9). Depois de trocar, rodar o Teste da Meta e tocar em 📤 na pauta, que continua pronta.
- 04/12/2026: imagens erradas no S261204-2 (cabras e ovelhas): cabra e ovelha fundidas (duas cabeças) e um cavalo na cena 3. Causa: a IA escrevia "a grazing animal" sem dizer o bicho (o FLUX escolheu cavalo) e pedia dois bichos parecidos colados (o FLUX-schnell, com 4 passos e sem prompt negativo, funde). Correção: roteiro manda nomear o bicho e usar 1 sujeito por cena; regras.promptCena põe o assunto_visual quando a descrição fala de "animal" genérico; estilo pede anatomia normal; cada imagem é conferida pelo Gemini olhando a foto (imagens.gerarConferida) e refeita até 3 vezes (config.yml: conferir_imagens, tentativas_imagem, agora 5); o que não passar vai como aviso 🖼️ no Telegram. Grátis (mesma cota do Gemini e da Cloudflare). 68 testes. Mesmo código de imagem nos outros robôs (E Você?, Jararaca, Giro 60, Varzeiro): levar depois.
- 04/12/2026 (2ª parte, pedido do Igor): reserva de FOTOS DE BANCO. O Pexels não está liberando chave, então o robô usa o Openverse (o mesmo das trilhas: grátis, sem chave), só fotos em domínio público (CC0/PDM, sem crédito). Entra quando a IA não acerta depois de todas as tentativas; a foto também passa pela conferência do Gemini (imagens.fotoDeBanco). config.yml: fotos_banco: true, tentativas_imagem: 5. O revisor do roteiro agora também reescreve descrições de imagem fracas (bicho sem nome, bichos colados, conceito abstrato) direto no roteiro (regras.aplicarImagensCorrigidas). 72 testes. Vídeo pode demorar mais (Igor de acordo).
- 04/12/2026: métricas completas (pedido do Igor, para a aba Métricas da Central). metricas.js agora lê também TikTok e YouTube pelo Buffer (antes de Instagram/Facebook, para um token da Meta vencido não impedir), no formato do Giro 60 ({ numeros, bruto }); o resumo das 21h37 continua só com Instagram/Facebook.
- Novo robo/seguidores.js (igual ao do Giro): seguidores de Instagram/Facebook (Meta) e inscritos do YouTube (chave grátis YOUTUBE_API_KEY, docs/youtube.md) em dados/seguidores.jsonl, 1 vez por dia. TikTok sem fonte grátis por enquanto.
- Post do Buffer sem "metricsUpdatedAt" vira "ainda não recebeu os números" em vez de 0. O teste do "visual" (caminho /tmp/x.jpg) falha só no Windows; no Actions passa.

## 05/12/2026 — [motor] métricas completas, parte 2 (pedido da Central)
- Facebook: além dos plays, pede `post_video_likes_by_reaction_type` e `post_video_social_actions` (só `read_insights`, que o token já tem) e grava curtidas, comentários e compartilhamentos com os nomes que a Central entende.
- YouTube: novo `robo/youtube.js`. Quando o Buffer falha (ex.: VARzeiro "Post not found"), pergunta direto à YouTube Data API (mesma chave grátis dos inscritos, 3 unidades por rodada) e acha o vídeo pelo horário de publicação (até 3 h). Linha marcada com `fonte: "youtube"`.
- `seguidores.js` passou a exportar `idCanalYoutube` (mesma lógica de antes). Testes novos sem internet.
- Ficam de fora: seguidores do TikTok (API oficial exige aprovação do app) e do X (API agora é paga por uso).

## 07/12/2026 — vídeos parados: cota de imagens da Cloudflare esgotada
- Logs do Actions: 19 produções falharam de 05/12 19h a 06/12 21h34 com "HTTP 429 … daily free allocation of 10,000 neurons". S261206-3 (vacina) ficou aprovada sem vídeo. Causa: cada imagem reprovada pelo Gemini era refeita até 5 vezes; 3 vídeos seguidos esgotavam o dia. Pelos horários, a cota parece voltar ~24 h depois, não à meia-noite (não confirmado).
- config.yml: tentativas_imagem 5 → 2 (depois disso entra a foto de banco). Novo pausa_cota_imagens_horas: 4.
- Na falta de cota, producao.js grava dados/cota_imagens.json e avisa 1 vez no Telegram (de novo só após 24 h); --tem-fila e a rede de segurança dos cliques não chamam a produção durante a pausa. Vídeo pronto apaga o arquivo. Teste novo (78 no Actions).
- (2ª parte) Produção manual do S261206-3 às 7h58 falhou de novo: o Giro 60 fez 3 vídeos entre 5h52 e 6h13. Os 4 robôs (Sabia, E Você?, Giro 60, Varzeiro) usam a MESMA conta da Cloudflare, ~170 imagens/dia para todos. Decisão do Igor: conta grátis só do Sabia para as imagens.
- imagens.contaImagens: usa CF_IMAGENS_ACCOUNT_ID + CF_IMAGENS_TOKEN se os dois existirem; senão, a conta antiga. Segredos novos (não troca CF_ACCOUNT_ID, que a recepção dos cliques usa). producao/amostra/prova.yml passam os dois. 78 testes.

## 07/12/2026 — editor sozinho, publicação 10h/19h e menos mensagens (pedido do Igor)
- Agente revisor portado do Giro 60 (robo/revisor.js), adaptado a curiosidade: aprova/descarta pautas pela checagem, nota, travas (palavras proibidas e de livro) e uma leitura final da IA; pede até `revisor_tentativas` correções; na dúvida, fica de fora. Assiste o vídeo pronto (Gemini, File API; sem Groq aqui: se a IA falhar, vale a checagem técnica) e aprova, refaz trocando imagens ou descarta. `config.yml → revisor: sozinho` (sombra/desligado = botões como antes). Rodada das 6h07 aprova no máximo `revisor_por_rodada: 2`; o resto fica guardado. Encomenda: a decisão é anotada e os cliques aplicam (evita gravar dados/ fora do grupo sabia-dados).
- Publicação automática todo dia às 10h e 19h (`edicoes`, no lugar de `horarios` por dia da semana). Estoque = vídeos aprovados sem rede e sem agendamento; o robô agenda o próximo horário livre (folga de 3 h de agendamentos à mão), do mais antigo aprovado ao mais novo, até `agenda_vagas: 4` à frente (Buffer grátis: 10 por canal), usando o despertador do Worker e o Buffer automático. Curtos (< `agenda_min_seg`, vazio = 25 s) ficam de fora: no estoque de hoje são 12 (não 5: os de 20-24 s de novembro também caem). Cancelar um agendamento tira o vídeo da agenda automática.
- Saíram: "🚀 no ar", "📊 Uso desta rodada", o resumo das 21h37 (vira alerta só com problema: token da Meta, permissão, produção travada, agenda vazia; as métricas continuam gravadas) e o "📦 Lote… nada a fazer". Falha de rede continua com ⚠️.
- Teste do visual que falhava só no Windows (caminho /tmp) corrigido. 88 testes.

## 08/12/2026 — erros da produção de vídeo (imagens da Cloudflare)
- S261119-1 (morango) caiu porque o filtro da Cloudflare barrou "morango cortado ao meio" como impróprio (código 8007). Agora, descrição barrada → tenta uma descrição simples do assunto do vídeo → foto de banco; se nada servir, erro claro pedindo "cena N: ...".
- "Cota esgotada" na conta só do Sabia às 01h36 sem nenhum vídeo antes no dia: provavelmente 429 de servidor cheio, não de cota (o log não guardava a resposta). Agora só o código 4006 (cota do dia) pausa a produção; o 3040 espera 30 s e tenta de novo. O log passa a mostrar a resposta da Cloudflare.
- Cota esgotada de verdade não deixa mais ❌ no Actions (já avisa no Telegram e tenta sozinho). 90 testes.

## 08/12/2026 — menos falha na produção, sem aviso de tentativa e estoque limpo (pedido do Igor)
- Causa das falhas de 05-07/12: o robô produzia todo vídeo aprovado (26 parados no estoque) e a cota grátis de imagens da Cloudflare acabava. Agora `estoque_max: 3`: com 3 vídeos prontos sem horário, as pautas aprovadas esperam a vez.
- Tentativa que falhou não manda mais mensagem (nem cota, nem "refazendo"): espera `espera_falha_horas` e tenta de novo; na 3ª falha (`falhas_producao_max`) a pauta vai para /guardadas. Erro no log e no histórico da pauta.
- Estoque limpo: os 26 vídeos aprovados sem horário foram descartados e as pautas viraram "guardada" (vídeo antigo em `videos_descartados`). Os 4 já agendados ficaram. 92 testes.

## 09/12/2026 — produção parada: o revisor refazia vídeo curto e regerava todas as imagens
- 08/12 à tarde: 8 vídeos feitos e todos mandados refazer pelo revisor ("curto demais" e imagem com defeito); cada refazer gerava TODAS as imagens e a cota da Cloudflare (conta só do Sabia) acabou. Nenhum vídeo pronto desde então; o estoque acabava no post de 09/12 19h.
- `video.conferir`: o mínimo agora é `agenda_min_seg` (10 s, decisão do Igor de 08/12), não mais 25 s.
- `revisor.decidirVideo`: problema só de arquivo (curto, sem áudio...) não refaz (decide já). Refazer só quando há imagem para trocar.
- Novo `robo/acervo.js` (trazido do Giro 60): imagem aprovada fica no cache do Actions (`.acervo/`, `acervo_dias: 3`); o refazer reaproveita e só gera a trocada ou a com defeito. Defeito visto sem indicar a cena → gera todas. 94 testes.

## 09/12/2026 — foto real primeiro (pedido do Igor)
- Em 31 vídeos nenhuma foto de banco tinha entrado: a reserva (Openverse, só domínio público, mínimo 700 px nos dois lados) quase nunca achava. Toda imagem era de IA, com bicho deformado, refazer e cota esgotada.
- Novo `robo/fotos.js` (bancos do Giro 60): para cada imagem, procura antes uma foto em Wikimedia Commons, Pixabay (só com PIXABAY_API_KEY) e Openverse; o Gemini confere contra a descrição da cena (até `fotos_conferencias: 4`); nenhuma serviu → IA, como antes. A mesma foto não repete no vídeo.
- Licenças: domínio público, CC BY e CC BY-SA (`licencas_foto`); as CC BY entram com crédito na legenda ("Imagens: …"). Conferência: reprova foto com rosto de pessoa real, marca de água ou marca. `foto_primeiro: false` volta a ser só IA.
- Teste real: 5 de 6 assuntos acharam foto (Hyperion e polvo no Wikimedia, urso-polar, morango e grilo no Openverse). 99 testes.

## 10/12/2026 — Instagram recusou o S261126-3 ("Request processing failed")
- O post das 19h de 09/12 saiu só às 11h49 de 10/12: o disparo das 22h00 UTC ficou na fila atrás das produções e o GitHub o cancelou (só 1 execução espera por grupo `sabia-dados`). Não corrigido aqui: fica anotado.
- Facebook publicou; o envio do MP4 ao Instagram (rupload) falhou 3 vezes com ProcessingFailedError. Os 22 Reels anteriores foram pelo mesmo código; causa da Meta não confirmada.
- Plano B em `cliques.publicarPauta`: se o Instagram falhar e o Facebook já estiver no ar, o Instagram baixa o vídeo pelo link do Reel do Facebook (`video_url`, API oficial). O log agora guarda o tipo do erro e o status do contêiner. 100 testes.

## 10/12/2026 — publicação cancelada na fila do GitHub (pedido do Igor)
- Causa: o grupo `sabia-dados` deixa só 1 execução esperando. Cada produção chama a próxima ao terminar, e essa chamada cancela a publicação que esperava (09/12 22h00 UTC; também em 06, 07 e 08/12).
- Agora a produção, antes de olhar a fila, roda `node robo/cliques.js --vencidos` e publica os agendamentos que já passaram da hora (atraso máximo ≈ 1 produção, ~6 min). Falha nesse passo não para a produção. 101 testes.

## 10/12/2026 — 📤 repetiu TikTok e YouTube do S261126-3
- O 📤 publicou o Instagram normalmente (o plano B nem foi usado: a falha da Meta era passageira). Mas também apagou no Buffer os posts de TikTok/YouTube de 09/12 19h, que já tinham saído, e mandou de novo "agora": vídeo provavelmente repetido nas duas redes (conferir e apagar à mão).
- `cliques.jaSaiuNoBuffer`: post do Buffer com horário passado (ou "agora") conta como publicado; o 📤 e o reagendar não apagam nem reenviam. 102 testes.
## 10/12/2026 — vigia de riscos: o robô anota as próprias cotas em `dados/cotas.json`
- Em 05-09/12 a cota de imagens acabava e a Central mostrava tudo verde (a falha por cota não marca ❌ no Actions de propósito). Agora o robô grava `dados/cotas.json` (formato em `central/docs/formatos.md` → "Vigia de riscos") e a Central avisa antes.
- Novo `robo/cotas.js`: conta imagens (neurons, 58 por imagem, limite 10 mil/dia), Gemini texto e voz (pedidos), Tavily (créditos/mês) e Pixabay; anota `esgotada_em` quando o serviço diz que acabou (Cloudflare 4006, Google "PerDay", Tavily 432). Grava sozinho no fim de cada rodada; o commit já existente (`git add dados`) leva junto.
- `producao`: vídeo montado zera as falhas; toda falha soma em `falhas_seguidas`, inclusive cota esgotada. "conta" é um apelido (serviço + 6 letras embaralhadas da chave), nunca a chave. `dados/cota_imagens.json` continua igual. 104 testes.

## 10/12/2026 — cota da Cloudflare: a IA punha bicho em toda imagem
- 09/12 18h35–20h09: 12 vídeos feitos e o revisor mandou refazer todos ("lua Hyperion com peixes", "medições com animais"). Cada um gerava ~5 imagens de IA: a cota de 10 mil neurons acabou e hoje não saiu vídeo.
- Causa: o estilo colado em toda descrição dizia "anatomically correct animals... single head"; o FLUX desenha o que lê. Agora fala de "subjects" e nunca cita animais (teste novo). 102 testes.
- Cloudflare de imagens nos robôs: Sabia, Giro 60 e Varzeiro (CF_IMAGENS_* opcional) e E Você? (conta antiga); Central só Pages/Workers.
- (2ª parte, pedido do Igor) A regra também entrou na criação das descrições (prompts.ROTEIRO e REVISAO): cena sem bicho na fala não tem palavra de bicho; nada de montagem impossível ("lua numa banheira") nem coisa abstrata ("medições científicas"), para a foto real ter chance.
- Novo banco de fotos: NASA Image Library (sem chave; `ordem_fotos: [wikimedia, nasa, pixabay, openverse]`). Só domínio público da NASA; foto de terceiros (ESA, agência, copyright) fica de fora. Pexels fora (API indisponível para o Igor). Não testado ao vivo daqui (a rede desta sessão bloqueia a NASA). 104 testes.

## 10/12/2026 — reserva de imagens e estoque maior (pedido do Igor)
- Antes, cota da Cloudflare esgotada no meio do vídeo = vídeo inteiro parado. Agora (`imagens.gerarComReserva`): depois do 1º "acabou a cota", as cenas seguintes nem chamam a Cloudflare; usam a reserva do Gemini (`imagem_reserva_modelo`, vazio até o teste passar) e, sem ela, uma FOTO MAIS SOLTA (confere só o assunto da cena, até `fotos_conferencias_solta: 8`). Com a reserva ligada, falta de cota não pausa a produção.
- Novo workflow "Teste de imagem do Gemini": lista os modelos de imagem da chave, gera 1 maçã de teste e manda o resultado no Telegram (nada é publicado).
- Estoque: `estoque_max` 3 → 6 (3 dias de folga + 4 agendados). O assunto não envelhece; o limite existia por causa da cota, agora com reserva. 112 testes.

## 11/12/2026 — vídeo aprovado pelo editor não chegava ao Telegram
- S261119-2 (crocodilo) foi aprovado pelo revisor às 01h08 e às 04h49, mas a produção falhou 2 vezes: "can't parse reply keyboard markup". Sem botões (aprovado sozinho), o código mandava o texto "undefined" no lugar deles. Foi o 1º vídeo aprovado pelo editor desde 07/12 (os outros foram todos refeitos).
- `comum.camposDoFormulario` (igual ao Giro 60, Varzeiro e E Você?, corrigidos em 02/12): campo vazio não vai no envio. 113 testes.

## 11/12/2026 — teste do Gemini e segunda conta da Cloudflare (pedido do Igor)
- Teste de imagem do Gemini: os 4 modelos de imagem (2.5-flash-image, 3-pro-image, 3.1-flash-image…) deram 429 "exceeded your current quota": a chave grátis não gera imagem. `imagem_reserva_modelo` fica vazio.
- Segunda conta: `imagens.contasImagens` usa CF_IMAGENS2_ACCOUNT_ID + CF_IMAGENS2_TOKEN (opcionais). A 1ª conta disse "acabou a cota" → as próximas imagens vão para a 2ª; as duas esgotadas → foto mais solta → pausa, como antes. producao/amostra/prova.yml passam os segredos. 114 testes.

## 11/12/2026 — teste de botão das contas de imagem
- Igor criou os segredos CF_IMAGENS2_* (conta industria digital). Como a 2ª conta só entra quando a 1ª esgota, um token
  errado só apareceria no dia do aperto. Novo workflow manual "Teste das contas de imagem" (`imagens.js --teste-contas`):
  gera 1 imagem em cada conta (~58 neurons cada) e manda ✅/❌ no Telegram. Nada é publicado.
- 11/12/2026: fila de 15 pautas parada desde 18/11: o vídeo aprovado sozinho pelo editor ia ao Telegram com reply_markup inválido (corrigido de manhã, a8b3552); fila disparada de novo e S261119-2 saiu. Achado no caminho: quando o revisor reclamava de número desenhado errado na imagem, a troca pedia o número na imagem ("with text 5400 graus Celsius", S261121-1), e o FLUX erra de novo. Agora a troca nunca pede texto (regra no prompt do revisor + limpeza por código em revisor.semTextoNaImagem, aplicada também na hora de gerar as imagens, o que limpa o que já estava gravado). 114 testes.
- 11/12/2026: revisor do vídeo lendo errado o texto da tela (S261209-1: viu "HD 10930 b" e "27 anos-luz" onde a tela, escrita pelo código a partir do roteiro, dizia "HD 189733 b" e "63 anos-luz"). Refazer não muda esse texto: só gastava tentativa e cota, e no limite "diferente das afirmações" descartava vídeo certo. Agora reclamação do conteúdo do texto da tela que cita número inexistente em toda tela do roteiro vira aviso (revisor.leituraErradaDaTela); cortado/ilegível/português e número que está mesmo na tela continuam valendo. Prompt do revisor lembra que a tela é o campo "tela" do roteiro.

## 15/12/2026 — banco de temas
- `banco_temas.yml` (novo): temas escritos com antecedência, por categoria. A cada rodada `pautas.js` pega até `banco_por_rodada` (2) que ainda não saíram, um por categoria, começando pela que está há mais tempo sem tema do banco.
- Entram como sugestão do dono (mesmo caminho do /tema, +3 na nota) e a checagem continua valendo; o uso fica em `dados/temas.jsonl` com `origem: "banco"`. O log mostra quantos ainda restam.
- Banco inicial com 46 temas, mais pesado em "objetos do dia a dia" e "animais" (melhores na análise de 10/12); evitados assuntos já usados. +1 teste (115).
- O banco se alimenta sozinho (`robo/banco.js`): sobrando menos de `banco_minimo` (10), a rodada pede à IA um lote de `banco_lote` (24) em `dados/banco_auto.yml`. Quantos por categoria o CÓDIGO decide pela média de visualizações (`metricas.jsonl`, maior número de cada rede somado; mínimo 1 por categoria); os títulos que mais renderam vão de exemplo. O código confere (categoria, tamanho, repetição, palavras proibidas). Falhou? A rodada segue. `banco_temas.yml` nunca é reescrito e sai primeiro. +2 testes (117).

## 16/12/2026 — alerta falso "aprovadas sem vídeo"
- O alerta da noite avisava "Aprovadas há mais de 3 h e ainda sem vídeo" (S261215-1/2, S261216-1/2), mas nada tinha travado: o estoque estava cheio (6 de 6) e a produção espera de propósito (`estoque_max`, 08/12).
- Agora `rotina.alertas` só conta as pautas que estão de fato na fila de produção (`producao.filaDeProducao`): estoque cheio ou espera depois de falha não avisam. Travamento de verdade continua avisando. 117 testes.

## 16/12/2026 — compilado da semana: vídeo longo no YouTube
- Pedido do Igor (plano de vídeos longos, depois do VARzeiro). `robo/semana.js` + `semana.yml` (domingo 13h37): junta as curiosidades que FORAM AO AR nos últimos 7 dias (1º horário já passado em redes/Buffer/agendado; o estoque sem horário não conta) e faz um capítulo por curiosidade. Registro `semana/C<AAMMDD>.json` (o S já é das pautas).
- Decisão: a narração e as telas de cada capítulo são as do Short, sem mudar uma palavra (gancho do Short abre o capítulo; o fechamento sai). A IA só escreve a costura (abertura, ordem, títulos, ponte curta, título/descrição/capa); trava ou revisor apontou → a peça volta ao texto padrão do código. Alerta herdado do Short (já foi ao ar) vira aviso.
- Vídeo deitado por composição (`robo/horizontal.js`, portado do VARzeiro com a marca do Sabia): vídeo em pé à esquerda + painel de capítulos (cenas da mesma curiosidade agrupadas). Cenas juntadas até 3 imagens por capítulo e imagens reaproveitadas do acervo dos Shorts (economia de cota); narração em partes de 8 blocos (falhou uma parte → tudo no Kokoro, nunca duas vozes).
- Envio direto pela API do YouTube (`robo/youtube_envio.js`, `ferramentas/youtube-autorizar.js`, trava de canal "sabia" e de repetido). Sem os 3 segredos, imagem com defeito ou problema: Telegram + artefato. +9 testes (126); seleção real: 10 curiosidades para 20/12 (~4 min). Falta: rodar de verdade no GitHub e criar os segredos.

## 17/12/2026 — [motor] cliques parados: nome da conta da Cloudflare mudou
- Por volta das 19h os "Cliques do Telegram" dos 4 robôs falharam juntos com `recepção da Cloudflare (/fila): fetch failed` (o código já tenta 3 vezes).
- Causa: o Igor trocou o nome da conta na Cloudflare (para o nome dele não aparecer no navegador). Esse nome faz parte do endereço `*.workers.dev`, e os robôs e o webhook do Telegram continuavam no endereço antigo, que deixou de existir.
- Conserto: "Instalar a recepção (Cloudflare)" rodado nos 4 robôs; o `cloudflare/endereco.txt` passou para o endereço novo e o webhook foi religado sem apagar os cliques pendentes. Cliques testados logo depois: verdes nos 4.
- Regra: mudou o nome da conta (subdomínio) da Cloudflare → rodar "Instalar a recepção" em cada robô na hora.


## 20/12/2026 — [motor] salvar no repositório com 4 tentativas
- 30 workflows dos 4 robôs (e-voce, giro60, sabia-nao, varzeiro) salvavam com `git pull --rebase && git push` UMA vez só: se outro robô salvasse no meio ou a rede do GitHub caísse (fafito, 18/12: "GnuTLS recv error"), o trabalho da rodada se perdia.
- Agora são até 4 tentativas (espera 5, 10, 15, 20 s; desfaz rebase com conflito antes de tentar de novo). Se as 4 falharem, o aviso no Telegram sai como antes.

## 21/12/2026 — [motor] proteções da fábrica no vídeo pronto (só avisam)
- `robo/fabrica.js`, igual em todos os canais: primeiro/último quadro preto, imagem parada por 5 s ou mais, volume e pico medidos no MP4. ~10 s por vídeo.
- Não barra nada: vira a linha "🏭 Só aviso" no Telegram e `avisos_fabrica` na pauta. Depois de uma semana de medidas, decidir o que passa a refazer o vídeo.
- Calibrado com 6 Reels reais do Jararaca (nenhum alarme) e 3 vídeos com defeito de propósito (todos pegos); zoom lento não conta como parado.

## 22/12/2026 — [motor] Telegram fora do ar não joga fora o vídeo pronto
- A V261222-5 do VARzeiro ficou pronta e aprovada, mas a mensagem do Telegram falhou ("sem conexão") e o vídeo se perdeu.
- Com o editor aprovando sozinho, o robô anota no log e segue: guarda o vídeo no GitHub e agenda. Se é o Igor que aprova, o erro continua (precisa do botão).

## 24/12/2026 — [motor] estilos visuais em rodízio
- Pedido do Igor: mais tipos de vídeo e imagem em todos os canais. `robo/estilos.js` escolhe um estilo por vídeo (o que está há mais tempo sem sair) e redesenha as fotos e os vídeos de fundo: jornal, risografia, pixel, cordel, giz, quadrinho, planta, gravura, aquarela, camadas, colagem e papel 3D (a lista de cada canal fica no config.yml, `estilos`).
- Papel 3D (`robo/papel3d/`, papercraft + three, MIT, grátis): ~1,3 min por foto, só com mais de `folga_papel3d_min` até a publicação. Limite da produção: 45 → 110 min.
- Notícia triste: só estilos sóbrios. Foto de agência (Agência Brasil, Senado, Câmara): sempre natural. Editor mandou refazer ou o estilo falhou: fotos naturais.

## 24/12/2026 — [motor] estilos que criam a cena pela fala
- Pedido do Igor: estilo é código no robô, não cena pronta. Três estilos novos (`robo/encena/`) criam uma cena NOVA pela fala de cada parte: bonecos em cenário 3D, desenho animado e peças 3D (painel, dominó, balança, contador, mergulho, placar).
- 1 pedido de IA grátis por vídeo; o código confere a receita (texto na tela só se estiver no roteiro). IA fora do ar: a cena sai pelas palavras da fala. Leva menos de 1 min por 2 cenas.
- Notícia triste não usa esses estilos. Falhou: fotos naturais. Cores e faixa livre de texto: `config.yml` → `estilos` → `cena`.

## 24/12/2026 — Montagem "palco": cenas desenhadas pela IA a partir do roteiro (DESLIGADA; pedido do Igor)
- Novo valor em `config.yml → montagem: palco`. A IA escreve a receita de cada cena, olha as fotos e refaz as fracas (`diretor.js`); o robô desenha (`palco.js`). Não gasta a Cloudflare. Falhou? Sai na `animada`, com a mesma narração.
- Travas novas em código: figura alegre em fala séria, número que ninguém falou, fórmula de gás sem o nome na fala. Polvo em partes, com 9 humores e boca que segue a voz.
- `sincronia.js` ouve a narração e acha as pausas para acertar a hora de cada palavra. Só o palco usa. O compilado da semana segue na `animada`.
- Testar com o workflow "Prova da montagem" (vai só para o Telegram). Ainda não rodou no servidor: o ensaio foi local, com a narração de vídeos já publicados.

## 24/12/2026 — Montagem "palco" ligada (decisão do Igor)
- `config.yml → montagem: palco`. A prova da S261223-2 no Actions saiu no palco (6,2 min, checagem técnica limpa), sem cair no plano B.
- O Gemini deu 503 na olhada das cenas e o modelo reserva assumiu. Vale para os próximos vídeos produzidos; os já prontos não mudam.
- Para voltar: `montagem: animada`.

## 24/12/2026 — Palco: foto da última cena sem o começo do vídeo por cima
- Na olhada das cenas, a última foto caía na emenda do fim com o começo e a IA refazia uma cena boa (prova da S261223-2, nota 5).
- `palco.instantesDasFotos` para a foto antes da emenda. Teste novo. O vídeo em si não muda.

## 25/12/2026 — Vídeo longo com as cenas desenhadas pela IA (teste, DESLIGADO; pedido do Igor)
- `robo/palco-longo.js`: tela deitada inteira, faixa em cada capítulo e barra de progresso. Fala comprida vira uma cena por frase; a IA cria as cenas em lotes de até 10.
- Liga em `config.yml → semana.montagem: palco`. Se falhar, sai no formato de sempre com a mesma narração. Teste: "Compilado da semana" → Run workflow → "Só testar" + `palco`.
- Motivo: em 20/12, 7 imagens saíram com defeito. O palco não usa foto nem imagem gerada.
- Ensaio local com 6 das 14 curiosidades de 20/12 e a voz reserva (Kokoro). Não rodou no Actions.

## 25/12/2026 — [motor] filtro de assunto sério ampliado nos estilos
- Pedido do Igor: o filtro só pegava morte e tragédia; "homem é baleado" ou "casos de câncer" podiam sair com bonecos coloridos.
- `estilos.assuntoSerio` agora pega também violência, crime, doença, preconceito, desaparecimento, demissão em massa e fome. Nesses, só os estilos sóbrios da lista do canal.
- Ficam de fora de propósito: "tiro de meta", "presa" (bicho), técnico demitido. Mesmo `robo/estilos.js` nos cinco canais. Teste novo.

## 25/12/2026 — Compilado de domingo com o visual novo LIGADO (ok do Igor)
- `config.yml → semana.montagem: palco`, a partir de 27/12. Um vídeo longo por semana. Para voltar: `animada`. Se o palco falhar, sai no formato antigo sozinho.

## 25/12/2026 — Vídeo longo: conferência do 1º teste completo no Actions (não publicado)
- Funcionou: 7min15, 14 curiosidades, 78 cenas, voz do Gemini, som em −13,9 LUFS, 65 min de servidor. Nenhum lote caiu no formato antigo.
- Capa corrigida: era um quadro do vídeo (verme cortado, cérebro virou um risco). Agora é só a figura principal da 1ª curiosidade, parada (`cenaDaCapa`).
- Gemini recusou muitos pedidos (429). Se for a cota do DIA, o robô agora passa direto para o modelo reserva, sem esperar ~1min40 por pedido. O log também passa a dizer.
- Resposta quebrada da IA: até 5 tentativas por lote (dois lotes tinham chegado à 3ª, que era a última).

## 2026-12-25 — Palco: o "mil" que faltava e regras por canal **[motor]**
- O visual do vídeo longo foi para Giro 60, VARzeiro e E Você? (`robo/longo` de lá). `palco-receita.js` e `diretor.js` continuam iguais aos da fábrica.
- Conserto que vale aqui: contador com "265" numa fala de "duzentos e sessenta e cinco mil" agora mostra "265 mil".
- O diretor aceita regras e peças proibidas por canal; aqui nada muda (o texto enviado à IA é o mesmo).

## 25/12/2026 — [motor] fase 1: peças iguais vêm da fábrica
- Pedido do Igor: passar os canais antigos para o esquema novo. `cotas`, `aviso`, `youtube`, `fabrica`, `estilos`, `encena` e `papel3d` saíram daqui e moram em `fabrica/robos/`; aqui ficou só a ligação.
- O `npm ci` baixa a fábrica presa a um commit (`package.json`). Mudança lá só chega aqui quando esse commit for trocado; voltar atrás = commit antigo.
- Conferido: os 15 estilos e a conferência do MP4 saem idênticos, byte a byte, aos de antes. Falta ver rodando no Actions.
- Cuidado: não fechar o repositório `fabrica` sem dar chave de leitura aos robôs; o `npm ci` falha e o robô para.

## 25/12/2026 — Sabia Não alterna entre o palco e os estilos visuais (pedido do Igor)
- Com `montagem: palco`, os estilos do rodízio (bonecos, desenho animado, peças 3D, cordel, pixel...) só apareciam quando o palco falhava.
- Novo valor `config.yml → montagem: alternar`: um vídeo no palco, o seguinte num estilo do rodízio (`producao.montagemDaVez`). Refazer mantém a montagem da pauta.
- Os vídeos de estilo voltam a gastar a cota de imagens da Cloudflare. Sem cota, a vez passa para o palco, e a produção não para.
- O compilado de domingo não muda (`semana.montagem`). Para voltar: `montagem: palco`. Teste novo. Ainda não rodou no Actions.

## 25/12/2026 — sem tela preta e sem tela parada
- Causa da tela preta: a montagem escurecia 0,25 s no começo e no fim (`robo/video.js`). O Giro 60 já tinha tirado. O 1º quadro é a capa nas redes.
- A abertura nasce com o título na tela (quadro 0), em vez de ele entrar depois.

## 25/12/2026 — melhorias que vêm da fábrica
- Conserto (`fabrica/robos/conserto`): tela preta, imagem parada e volume são arrumados no vídeo pronto. O que sobrar refaz o vídeo 1 vez; depois ele sai com aviso.
- Aprender (`fabrica/robos/aprender`, `config.yml` → `aprender`): a escolha do assunto e a abertura recebem o que rendeu mais e menos. Só desempata. Horário não muda sozinho.

## 26/12/2026 — Sabia Não só no palco (pedido do Igor)
- `config.yml → montagem: palco` (antes `alternar`). Os 16 estilos do rodízio ficam guardados: para voltar, `montagem: alternar`.
- Se o palco falhar num vídeo, ele ainda sai na `animada`, para o canal não ficar sem vídeo. O compilado de domingo já era `palco`.

## 26/12/2026 — revisor compara a imagem com o fato
- Pedido do Igor: a ararinha-azul saiu rosa na S261226-1 e o revisor aprovou (ele era avisado para não reclamar do desenho).
- O revisor agora responde à parte `contra_fato`: cor, espécie, lugar ou tom. Refaz o vídeo; cor, espécie ou lugar ainda errados depois das tentativas = descarta. Tom só refaz.
- No refazer do palco, o diretor é avisado para não usar a figura de cor ou espécie errada (as figuras não mudam de cor).
- A pauta S261226-1 foi para guardada (pedido do Igor). Falta ver com o Gemini de verdade: a chave da sessão foi recusada. Não cobre fato desatualizado (as aves foram recapturadas em 11/2025).

## 26/12/2026 — vídeo com estilo pontilhado não passa mais do tamanho
- No Giro 60, "risografia" e "jornal em retícula" deram 96 e 56 MB (o limite do Telegram é 50). O robô refazia no visual natural: perdia o estilo e gastava o dobro.
- A montagem final agora tem teto de tamanho (`fabrica` → `tetoDeTamanho`). Vídeo leve sai igual.

## 28/12/2026 — [motor] YouTube: API primeiro, Buffer de reserva (veio do E Você?)
- Pedido do Igor: o Buffer grátis só aceita 1 vídeo por dia no YouTube, e o Sabia publica 2. Agora o curto sobe pela API oficial (`youtube_direto: true`, `cliques.js → enviarYoutube`), logo depois do horário; a produção (`--vencidos`) também envia.
- O Buffer fica de reserva: sem os 3 segredos, vai por ele como antes; API recusou (token, canal, cota) ou falhou 3 vezes → Buffer na hora; Buffer recusou → pacote à mão. Uma rede recusada no Buffer não derruba mais a outra.
- Números do vídeo que subiu direto: direto do YouTube (`metricas.js`). Falta: o Igor criar os 3 segredos (`docs/youtube-automatico.md`). +1 teste.

## 28/12/2026 — [motor] fonte única confiável aprova
- Pedido do Igor: "se tiver uma fonte única e ela for confiável, pode aprovar". Antes, fato com 1 site só (sem fonte primária) era rebaixado e o fato central derrubava a pauta.
- Agora vale se o site for de confiança: Britannica, National Geographic, Smithsonian, Scientific American, New Scientist, Science News e BBC (`regras.js → FONTES_UNICAS_CONFIAVEIS`; mais nomes em `config.yml → fontes_unicas_confiaveis`).
- Sites comuns e Wikipedia continuam precisando de um 2º site; o veto da IA continua valendo. +1 teste.
- 28/12/2026: [motor] evitar imagem fora do assunto. Pedido do Igor. Conferência fora do ar ou imagem reprovada até o fim: as cenas são DESENHADAS pela fala (estilo palco) e nenhuma foto aparece. Antes a imagem ia ao ar sem ninguém olhar, ou com defeito e aviso. O desenho funciona mesmo sem a IA. Se ele falhar, a produção dá erro e avisa, em vez de publicar imagem não conferida.

## 28/12/2026 — [motor] voz sem áudio e quadro preto (conserto de 25/12 trazido para a versão de hoje)
- O Gemini às vezes responde "ok" sem áudio, e o vídeo saía com a voz de reserva à toa: `voz.js` pede mais 1 vez antes. Vale para todo vídeo.
- Palco: fotos de ensaio antes da primeira, para não abrir com 1 quadro preto. Aqui o palco está ligado, no vídeo do dia e no compilado de domingo.
- Falta ver no Actions: o quadro preto só aparece lá.
- 28/12/2026: montagem com bonecos de palito (pedido do Igor; nasceu do protótipo do Jararaca de 11/12). Os bonecos agem na palavra certa da fala, em papel quadriculado, e o polvo narra embaixo. São 20 ações, 9 caras e 12 acessórios (`robo/palito.js` e `robo/palito-kit.js`). Usa o relógio, os objetos e a página do palco; sem imagem gerada, sem programa novo e sem custo. Entra DESLIGADA: para ligar, `montagem: alternar` (lista `alternar: [palco, palito]`). Se falhar, tenta o palco e depois a animada. Falta ver com a IA de verdade escrevendo as cenas; a prévia usou cenas escritas à mão. A opção no workflow "Prova da montagem" também falta (o acesso usado não muda workflows).

## 29/12/2026 — Redator final: a última leitura do texto antes da voz **[motor]**
- Pedido do Igor: um passo de redator/editor final em todos os canais, para prevenir erro. O editor apontava o defeito, mas quem consertava era a reescrita do roteiro inteiro; se o defeito voltava, saía com "ficou assim". Foi ao ar, no E Você?, "Agora e com voce", sem nenhum acento.
- `robo/redator.js` (igual nos 5 canais): 1) limpeza pelo código (acento que falta, palavra dobrada, pontuação), que roda também logo antes de gravar a voz (pega placar, história e ajuste à mão); 2) 1 pedido à IA por pauta, que devolve só o trecho errado e o certo. O código recusa correção que mexa em número, nome, negação ou "segundo/investigado", e desfaz a que cria alerta.
- O que contradiz os fatos volta para o editor: 1 chance de corrigir; insistiu, vale a regra de sempre (corta ou descarta).
- Fica gravado em `pauta.redator` o que ele mudou, recusou e barrou. IA fora do ar: vale a limpeza do código. Desliga em `config.yml → redator_final`. Testes em `robo/teste-redator.js`.

## 29/12/2026 — [motor] legenda na hora da fala
- O Igor viu no E Você? (E261229-1): legenda fora da voz. O corte entre os trechos caía na pausinha de uma vírgula, e a 1ª palavra de um trecho ia parar no anterior. `voz.escolherCortes`: a pausa comprida vale mais que a mais perto, sem saltar para uma longe.
- A hora de cada palavra era aproximada: pelas pausas no palco (erro de uns 0,14 s) e pelo tamanho na montagem animada. Agora o faster-whisper (grátis, no próprio servidor) escuta cada trecho: `robo/palavras.js` + `ferramentas/palavras.py`. O texto na tela segue sendo o do roteiro.
- Falhou o faster-whisper: usa as pausas do áudio (`sincronia.js`), e o vídeo sai igual. +2 testes. Falta ver o primeiro vídeo no Actions.

## 30/12/2026 — sai "Vídeo feito com IA" das descrições
- Pedido do Igor: a frase saiu das legendas de todas as redes e do compilado. Fica "Fatos checados antes da publicação." e as fontes (`regras.js → AVISO_FATOS`, um lugar só).
- A marcação oficial de IA continua: `containsSyntheticMedia` no YouTube e `isAiGenerated` no Buffer. No Instagram e no Facebook o robô não manda marcação nenhuma: lá a frase era o único aviso.
- 51 pautas ainda não publicadas foram limpas; vídeos no ar não mudaram. No Buffer ficaram 4 posts do TikTok com o texto antigo (S261227-1, S261229-1, S261229-2, S261230-2): não foram recriados, para não duplicar.
- `docs/youtube-auditoria.md` corrigido: se o formulário já foi enviado, o Igor precisa avisar o Google.

## 31/12/2026 — tela dos vídeos longos sem "narração por IA"
- Pedido do Igor: a frase saiu da tela dos vídeos longos, como já tinha saído das legendas. A marcação oficial de IA do YouTube continua ligada.

## 31/12/2026 — voz, montagem e publicação vêm da fábrica
- `voz.js`, `video.js`, `meta.js`, `buffer.js` e `youtube_envio.js` viraram ligações: o código mora na fábrica (pasta `robos/`). Aqui fica só o que é do Sabia Não.
- Conferido sem publicar nada: todos os testes e 39 situações com internet simulada, código antigo contra novo (áudios e MP4 saíram idênticos).
- Só entra na vez dele: Giro 60, VARzeiro, E Você?, Sabia Não, com 3 dias de teste em cada. **Se der problema:** botão "Revert" do PR.
