# CLAUDE.md — Robô Sabia Não?

## O que é este repositório
Robô que produz 1 Short de curiosidades por dia para o canal **Sabia Não?** (YouTube, Instagram, Facebook).
Feito 100% com IA: sem rosto, sem voz humana, sem edição manual. Desde 07/12/2026 o agente revisor (`robo/revisor.js`)
aprova pautas e vídeos no lugar do Igor (`config.yml → revisor`) e o robô publica sozinho às 10h e às 19h.
Fase atual: **validação de um canal só**. Não adicione multi-canal nem recursos "para o futuro".
**Compilado da semana** (16/12/2026, pedido do Igor): todo domingo às 13h37, um vídeo LONGO e DEITADO (16:9, ~4 a 10 min)
para o YouTube com as curiosidades que foram ao ar na semana, um capítulo por curiosidade (`robo/semana.js`,
`robo/horizontal.js`, `semana.yml`). Sobe direto pela API do YouTube (`robo/youtube_envio.js`; o Buffer só publica Shorts).

Documento de referência: `docs/roteiro.md` (etapas de construção) e `docs/fluxo.md` (fluxo completo).

## Quem é o dono
Igor: pouca experiência com programação, constrói com IA. Portanto:
- Explique em português simples o que você vai fazer **antes** de fazer, e o que ele precisa clicar, passo a passo.
- Código simples, com comentários em português. Prefira 1 arquivo claro a 5 abstrações.
- Antes de adicionar **qualquer serviço, conta ou dependência nova**, pergunte e diga se tem custo ou limite grátis.

## Regras que não se quebram
1. **Custo zero.** Nada que exija cartão de crédito. Cotas grátis anotadas em `docs/custos.md`.
2. **Só APIs oficiais** para publicar e para ler dados. Nada de robô que imita gente, nada de baixar vídeo de outras redes.
3. **A operação não usa a API da Anthropic.** IA da operação: Gemini (reserva: Groq).
4. **Segredos só no GitHub Secrets.** Nunca escreva uma chave em arquivo, log ou commit. Nunca imprima variáveis de ambiente.
5. **Testes rodam sem chaves nem internet** (`npm test`). Todo workflow roda os testes antes; se falhar, o robô não roda.
6. **Nada é publicado sem aprovação** — do Igor ou do agente revisor (`config.yml → revisor`, decisão do Igor em 07/12/2026).
   No modo `sozinho` o editor decide por regras de código (checagem, nota, travas, palavras proibidas/de livro, checagem
   técnica do vídeo) com a IA só apontando problemas; **na dúvida, fica de fora**. Em `sombra`/`desligado` vale o clique do Igor.
7. **Originalidade:** nunca copiar roteiro de outro criador. O termômetro de tendências só inspira tema.

## Regras de conteúdo (checadas por código, não só por prompt)
- Todo fato tem fonte: 2 fontes independentes **ou** 1 fonte primária (artigo científico, órgão oficial, museu, universidade). Wikipedia não conta como fonte. Post de rede social nunca conta.
- Números: por extenso na fala, em algarismos na tela.
- Duração variável, de 25 a 45 s. Gancho de até 3 s (decisão de 25/11).
- Roteiro em um de 6 modelos (mito, porque, escala, historinha, ese, superpoder), escolhido pela IA; o código não deixa repetir o das 2 últimas pautas.
- Séries "Arquivo" por categoria (`config.yml → series`), numeradas na produção. Fala de conversa, sem final fixo ("E você, sabia?").
- Imagens sem marcas registradas, logotipos, pessoas reais ou personagens conhecidos.
- Trilha só sem direitos autorais (pasta `assets/trilhas/` com a licença anotada).
- Descrição sempre com as fontes e a frase "Fatos checados antes da publicação." (30/12/2026: sem "Vídeo feito com IA"; a marcação oficial de IA das plataformas continua SEMPRE ligada).

## Arquitetura (padrão do Robô Jararaca)
- **GitHub Actions** faz tudo: `pautas.yml`, `cliques.yml`, `producao.yml`, `publicar.yml`, `lote.yml`, `rotina.yml`, `semana.yml` (compilado).
- **Telegram** é a interface: botões lidos por `getUpdates` com offset (sem webhook, sem servidor).
- **Estado em arquivos no repo**, gravados pelo próprio workflow (commit automático):
  - `dados/temas.jsonl`, `dados/fatos.jsonl`, `dados/videos.jsonl`, `dados/metricas.jsonl` (uma linha JSON por registro, só acrescentar)
  - `dados/memoria.json` (anti-repetição), `pautas/<id>.json`, `telegram_offset.json`
- **MP4 nunca no repo.** Fica no Telegram (`file_id`) e, no lote semanal, como artefato do Actions.
- Node 22. Dependências mínimas. FFmpeg pela linha de comando. Playwright para cenas (e para gerar PDF no futuro).
- `config.yml` editável pelo site do GitHub: categorias, nº de pautas, edições (10h/19h), agenda, revisor, palavras proibidas, modelo da IA.
- **Montagens** (`config.yml → montagem`): `palco` (ligada; 26/12, Igor: só ela por enquanto), `alternar` (um vídeo em cada montagem da lista `alternar`: palco, palito, animada).
  `palito` (28/12) = o palco com bonecos de palito que agem (`robo/palito.js` confere e dirige, `robo/palito-kit.js` desenha; só deste canal). Falhou? Tenta o palco, depois a animada. O `palco` são cenas desenhadas pela IA (`robo/palco.js`) e `animada` (imagens; plano B do palco e compilado).
  `palco-kit.js`, `palco-polvo.js`, `palco-receita.js`, `palco-figuras.txt` e `diretor.js` são cópias da `fabrica` (pasta `motor/`): mude lá e copie.
  Vídeo longo (25/12, ligado): `config.yml → semana.montagem: palco` usa `robo/palco-longo.js` (tela deitada inteira, capítulos); `animada` = vídeo em pé + painel.
- **Agente revisor** (`robo/revisor.js`, portado do Giro 60): pautas (`pautas.js`/`encomenda.js`), vídeo (`producao.js`, o
  Gemini assiste o MP4; sem reserva Groq aqui). **Agenda automática** (`agenda.planoAgenda` + `cliques.completarAgenda`).

## Fluxo do compilado da semana (`robo/semana.js`)
Pautas `video_aprovado` que FORAM AO AR nos últimos 7 dias (1º horário já passado em `redes`, `buffer_auto` ou `agendado`;
estoque sem horário não conta), sem repetir assunto → mínimo 5, senão avisa e não sai → cada curiosidade vira um capítulo com
a narração e as telas do Short SEM MUDAR (gancho do Short + cenas, juntadas até `imagens_por_capitulo`; o fechamento sai) →
a IA só escreve a costura (abertura, ordem, títulos, ponte curta, título/descrição/capa) → travas + revisor na costura; o que
for apontado volta ao texto padrão do código (alerta herdado do Short vira aviso) → longo demais tira os últimos capítulos →
`producao.produzir` (narração em partes, imagens do acervo dos Shorts) → `horizontal.js` (vídeo em pé à esquerda + painel de
capítulos, 1920×1080, capa 1280×720) → YouTube (público, marcado como IA, categoria 27) só se tudo limpo e com os segredos;
senão, Telegram + artefato. Registro em `semana/C<AAMMDD>.json` (C de compilado; o S é das pautas).

## Peças da fábrica (fase 1, 25/12/2026)
`robo/{cotas,aviso,youtube,fabrica,estilos}.js` e, na fase 2, `robo/{voz,video,meta,buffer,youtube_envio}.js` são só ligações: o código mora em `github.com/igorsantanaadm-hub/fabrica`, pasta `robos/`
(com `encena/` e `papel3d/`), e o `npm ci` baixa a versão presa ao commit do `package.json`. Para mudar uma peça, leia o `robos/README.md` de lá.

## Convenções
- Fuso: `America/Sao_Paulo`. Cron em UTC e **fora da hora cheia** (ex.: `7 9 * * *` = 6h07).
- IDs: pauta `S<AAMMDD>-<n>` (ex.: `S261120-2`); vídeo = mesmo id da pauta; compilado da semana `C<AAMMDD>` (pasta `semana/`).
- Horários de publicação: duas edições por dia, todo dia, **10h e 19h** (`config.yml → edicoes`, desde 07/12; antes 12h/19h
  alternando). O estoque de vídeos aprovados é agendado do mais antigo para o mais novo, até `agenda_vagas` à frente.
- Erros: avisar no Telegram com o nome do passo que falhou. Exceção (pedido do Igor, 08/12): **tentativa de produção que
  falhou não manda mensagem** (nem cota esgotada, nem "refazendo"); a pauta espera `espera_falha_horas` e tenta de novo, e
  depois de `falhas_producao_max` falhas vai para /guardadas. O erro fica no log do Actions e no histórico da pauta.
- Produção limitada ao estoque (`estoque_max`, 08/12): não produzir vídeo que a agenda não vai usar (gasta a cota de imagens).
- **Mensagens enxutas (07/12):** nada de "deu certo" (sem "🚀 no ar", "📊 Uso desta rodada", resumo noturno, "Lote… nada a
  fazer"). Telegram é para decisões e alertas; sucesso fica no log do Actions.
- **Quem guarda é o código, não a IA:** registros são escritos por código; a IA só propõe, checa e escreve.

## Diário de bordo (obrigatório)
Ao terminar cada tarefa: acrescente em `docs/diario.md` uma entrada com data, o que foi feito,
decisões e problemas (máximo 5 linhas). Mensagens de commit em português, explicando o porquê.
Se usou um serviço novo, anote em `docs/custos.md` (serviço, plano, limite grátis).

## Redator final (29/12/2026)
`robo/redator.js` (igual nos 5 canais, testes em `robo/teste-redator.js`): última leitura do texto antes da voz ou da arte. Limpeza pelo código + 1 pedido
à IA, que devolve só trechos. O código recusa troca de número, nome, negação ou ressalva; o que contradiz os fatos volta para o editor (`revisor.js`).
Mudou aqui? Leve o mesmo arquivo para os outros canais (`[motor]`). Desliga em `config.yml` → `redator_final`.
