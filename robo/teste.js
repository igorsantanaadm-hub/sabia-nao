// ✅ Testes do Robô Sabia Não? — rodam sem internet e sem chaves. Rodar: npm test
// Se um teste falhar, o workflow para antes de rodar o robô.
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const c = require('./comum');

let n = 0;
const t = (nome, f) => { f(); n++; console.log('✅ ' + nome); };

const cfg = c.lerConfig();

t('config.yml: tem os campos que o robô precisa', () => {
  for (const campo of ['modelo', 'pautas_por_dia', 'categorias', 'horarios', 'duracao_min_seg', 'duracao_max_seg', 'palavras_proibidas'])
    assert.ok(cfg[campo] !== undefined, 'falta "' + campo + '" no config.yml');
  assert.ok(cfg.categorias.length >= 3, 'poucas categorias');
  assert.ok(cfg.duracao_min_seg < cfg.duracao_max_seg, 'duração mínima maior que a máxima');
});

t('config.yml: todo dia da semana tem horário no formato HH:MM', () => {
  for (const dia of c.DIAS) assert.match(String(cfg.horarios[dia]), /^\d{2}:\d{2}$/, 'horário errado em ' + dia);
});

t('horário do dia: segunda 12h, terça 19h (fuso de Brasília)', () => {
  // 16/11/2026 é uma segunda. 02h UTC de terça ainda é segunda à noite em Brasília.
  assert.strictEqual(c.horarioDoDia(cfg, new Date('2026-11-16T15:00:00Z')), '12:00');
  assert.strictEqual(c.horarioDoDia(cfg, new Date('2026-11-17T02:00:00Z')), '12:00');
  assert.strictEqual(c.horarioDoDia(cfg, new Date('2026-11-17T15:00:00Z')), '19:00');
});

t('ID da pauta: padrão S<AAMMDD>-<n> no dia de Brasília', () => {
  assert.strictEqual(c.novoId(2, new Date('2026-11-20T15:00:00Z')), 'S261120-2');
  assert.strictEqual(c.novoId(1, new Date('2026-11-21T01:30:00Z')), 'S261120-1');  // 22h30 do dia 20 em Brasília
  assert.ok(c.ID_VALIDO.test('S261120-12'));
  assert.ok(!c.ID_VALIDO.test('../segredo'));
});

t('datas: formato brasileiro', () => {
  assert.strictEqual(c.dataBR(new Date('2026-11-20T15:00:00Z')), '20/11/2026');
  assert.strictEqual(c.horaBR(new Date('2026-11-20T15:07:00Z')), '12h07');
});

t('JSONL: grava, lê e pula linha estragada sem travar', () => {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'sabia-'));
  const arq = path.join(pasta, 'dados', 'teste.jsonl');
  assert.deepStrictEqual(c.lerJsonl(arq), []);
  c.acrescentarJsonl(arq, { id: 'S261120-1', tema: 'polvo' });
  fs.appendFileSync(arq, '{isso não é json\n');
  c.acrescentarJsonl(arq, { id: 'S261120-2', tema: 'céu azul' });
  const linhas = c.lerJsonl(arq);
  assert.strictEqual(linhas.length, 2);
  assert.strictEqual(linhas[1].tema, 'céu azul');
  fs.rmSync(pasta, { recursive: true, force: true });
});

t('Telegram: mensagem longa é dividida em partes de até 3900 caracteres, sem cortar linha', () => {
  const linha = 'x'.repeat(100);
  const texto = Array(100).fill(linha).join('\n');   // ~10 mil caracteres
  const partes = c.dividirMensagem(texto);
  assert.ok(partes.length >= 3);
  for (const p of partes) assert.ok(p.length <= 3900);
  assert.strictEqual(partes.join('\n'), texto);
  assert.deepStrictEqual(c.dividirMensagem('oi'), ['oi']);
});

t('segredo: falta de segredo dá erro claro (sem mostrar valor nenhum)', () => {
  delete process.env.SEGREDO_QUE_NAO_EXISTE;
  assert.throws(() => c.segredo('SEGREDO_QUE_NAO_EXISTE'), /falta o segredo SEGREDO_QUE_NAO_EXISTE/);
});

// ================================================================== Etapa 2: regras das pautas
const r = require('./regras');

t('sites: Wikipedia e redes sociais não contam como fonte', () => {
  assert.ok(r.naoConta('pt.wikipedia.org'));
  assert.ok(r.naoConta('youtube.com'));
  assert.ok(!r.naoConta('nationalgeographic.com'));
});

t('sites: fonte primária (universidade, órgão oficial, revista científica)', () => {
  for (const d of ['nasa.gov', 'science.nasa.gov', 'harvard.edu', 'jornal.usp.br', 'ox.ac.uk', 'nature.com', 'embrapa.br', 'ibge.gov.br'])
    assert.ok(r.ehPrimaria(d), d + ' deveria ser primária');
  for (const d of ['g1.globo.com', 'superinteressante.com.br', 'nationalgeographic.com'])
    assert.ok(!r.ehPrimaria(d), d + ' não é primária');
});

t('sites: subdomínios do mesmo grupo contam como 1', () => {
  assert.strictEqual(r.grupoSite('g1.globo.com'), r.grupoSite('oglobo.globo.com'));
  assert.strictEqual(r.grupoSite('www.bbc.co.uk'), 'bbc.co.uk');
  assert.notStrictEqual(r.grupoSite('bbc.com'), r.grupoSite('cnn.com'));
});

const fontesTeste = [
  { n: 1, dominio: 'g1.globo.com', titulo: 'Polvo tem três corações', trecho: 'O polvo tem 3 corações e sangue azul.' },
  { n: 2, dominio: 'oglobo.globo.com', titulo: 'Os três corações do polvo', trecho: 'São 3 corações.' },
  { n: 3, dominio: 'pt.wikipedia.org', titulo: 'Polvo', trecho: '3 corações' },
  { n: 4, dominio: 'nationalgeographic.com', titulo: 'Octopus hearts', trecho: 'Octopuses have three hearts and 9 brains.' },
  { n: 5, dominio: 'si.edu', titulo: 'Octopus facts', trecho: 'Three hearts, blue blood.' },
];
const copia = o => JSON.parse(JSON.stringify(o));

t('checagem: mesmo grupo + Wikipedia = 1 fonte só → fato central cai', () => {
  const ch = r.aplicarRegras(copia({ veredito: 'PASSA', afirmacoes: [{ texto: 'polvo tem três corações', status: 'CONFIRMADO', fontes: [1, 2, 3] }] }), fontesTeste);
  assert.strictEqual(ch.afirmacoes[0].status, 'FONTE ÚNICA');
  assert.strictEqual(ch.veredito, 'NÃO PUBLICAR');
});

t('checagem: 2 sites independentes confirmam', () => {
  const ch = r.aplicarRegras(copia({ veredito: 'PASSA', afirmacoes: [{ texto: 'polvo tem três corações', status: 'CONFIRMADO', fontes: [1, 4] }] }), fontesTeste);
  assert.strictEqual(ch.afirmacoes[0].status, 'CONFIRMADO');
  assert.strictEqual(ch.veredito, 'PASSA');
});

t('checagem: 1 fonte primária confirma sozinha; veto da IA é respeitado', () => {
  const ok = r.aplicarRegras(copia({ veredito: 'PASSA', afirmacoes: [{ texto: 'sangue azul', status: 'CONFIRMADO', fontes: [5] }] }), fontesTeste);
  assert.strictEqual(ok.veredito, 'PASSA');
  const veto = r.aplicarRegras(copia({ veredito: 'NÃO PUBLICAR', afirmacoes: [{ texto: 'sangue azul', status: 'CONFIRMADO', fontes: [5, 4] }] }), fontesTeste);
  assert.strictEqual(veto.veredito, 'NÃO PUBLICAR');
});

t('checagem: fonte que não existe na lista é ignorada', () => {
  const ch = r.aplicarRegras(copia({ veredito: 'PASSA', afirmacoes: [{ texto: 'x', status: 'CONFIRMADO', fontes: [1, 99] }] }), fontesTeste);
  assert.deepStrictEqual(ch.afirmacoes[0].fontes, [1]);
  assert.strictEqual(ch.veredito, 'NÃO PUBLICAR');
});

t('assunto repetido: mesmo fato com outras palavras é barrado; outro fato não', () => {
  assert.ok(r.mesmoAssunto('Polvo tem três corações e sangue azul', 'Os três corações do polvo'));
  assert.ok(!r.mesmoAssunto('Polvo tem três corações', 'Por que o céu é azul'));
});

t('triagem: ordena pela nota, tira repetido e categoria inventada', () => {
  const ideias = [
    { tema: 'Céu azul', categoria: 'ciência do cotidiano', fato: 'o céu é azul pelo espalhamento da luz', nota_surpresa: 6, nota_visual: 8, nota_checavel: 10 },
    { tema: 'Corações do polvo', categoria: 'animais', fato: 'polvo tem três corações', nota_surpresa: 9, nota_visual: 9, nota_checavel: 9 },
    { tema: 'Mel', categoria: 'culinária', fato: 'mel não estraga', nota_surpresa: 8, nota_visual: 8, nota_checavel: 8 },
    { tema: 'Lua', categoria: 'espaço', fato: 'a Lua se afasta da Terra', nota_surpresa: 7, nota_visual: 7, nota_checavel: 7 },
  ];
  const { escolhidas, descartadas } = r.escolherCandidatas(ideias, ['Os três corações do polvo'], cfg.categorias, 5);
  assert.deepStrictEqual(escolhidas.map(i => i.tema), ['Céu azul', 'Lua']);
  assert.ok(descartadas.find(d => d.tema === 'Mel').motivo.includes('categoria'));
  assert.ok(descartadas.find(d => d.tema === 'Corações do polvo').motivo.includes('já usado'));
});

const roteiroBom = {
  gancho_fala: 'Polvo tem três corações?', gancho_tela: 'TRÊS corações',
  assunto_visual: 'an octopus', gancho_imagem_prompt: 'a cute octopus close-up underwater',
  cenas: [
    { fala: 'Sim, e não é exagero. Dois corações bombeiam sangue para as brânquias.', tela: '3 corações', imagem_prompt: 'octopus underwater' },
    { fala: 'O terceiro manda o sangue para o resto do corpo.', tela: 'um para o corpo', imagem_prompt: 'octopus heart diagram' },
    { fala: 'E esse sangue é azul, por causa do cobre.', tela: 'sangue azul', imagem_prompt: 'blue liquid cinematic' },
  ],
  fechamento_fala: 'E você, sabia?', titulo: 'O polvo tem três corações', descricao: 'O polvo tem três corações e sangue azul.',
};

t('roteiro: duração estimada pela quantidade de palavras', () => {
  const d = r.estimarDuracao(roteiroBom);
  assert.ok(d >= 10 && d <= 25, 'estimou ' + d + ' s');
});

t('travas: roteiro certo passa sem alerta de número ou palavra', () => {
  const longo = copia(roteiroBom);
  longo.cenas.push({ fala: 'Cada braço do polvo também tem muitos neurônios e pode reagir sozinho ao que toca, sem esperar o cérebro central decidir.', tela: 'braços espertos', imagem_prompt: 'octopus arm' });
  const alertas = r.travas(longo, fontesTeste, cfg);
  assert.deepStrictEqual(alertas, [], alertas.join(' | '));
});

t('travas: algarismo na fala, número inventado na tela e palavra proibida dão alerta', () => {
  const ruim = copia(roteiroBom);
  ruim.cenas[0].fala = 'Ele tem 3 corações e isso é garantido.';
  ruim.cenas[1].tela = '12 tentáculos';
  const alertas = r.travas(ruim, fontesTeste, cfg).join(' | ');
  assert.ok(alertas.includes('algarismo na fala'), alertas);
  assert.ok(alertas.includes('número 12'), alertas);
  assert.ok(alertas.includes('garantido'), alertas);
  // roteiro curto demais para um mínimo de 40 s dá alerta de duração
  assert.ok(r.travas(ruim, fontesTeste, Object.assign({}, cfg, { duracao_min_seg: 40 })).join(' | ').includes('duração'));
});

t('números: formatos brasileiro e inglês são entendidos', () => {
  assert.ok(r.numeros('1.000 metros').has(1000));
  assert.ok(r.numeros('1,000 meters').has(1000));
  assert.ok(r.numeros('3,5 bilhões').has(3.5));
  assert.ok(r.numeros('70% da Terra').has(70));
});

t('descrição: o código sempre põe as fontes e o aviso de IA', () => {
  const d = r.montarDescricao('O polvo tem três corações.', [fontesTeste[3], fontesTeste[4]].map(f => Object.assign({ url: 'https://' + f.dominio + '/x' }, f)), ['curiosidades', '#polvo']);
  assert.ok(d.includes('Fontes:'));
  assert.ok(d.includes('https://si.edu/x'));
  assert.ok(d.includes('Vídeo feito com IA'));
  assert.ok(d.includes('#curiosidades #polvo'));
});

t('Telegram: mensagem da pauta mostra fato, fontes, roteiro e alertas', () => {
  const { formatarPauta, BOTOES } = require('./pautas');
  const ch = r.aplicarRegras(copia({ veredito: 'PASSA', fato_corrigido: 'O polvo tem três corações.', ressalvas: '',
    afirmacoes: [{ texto: 'polvo tem três corações', status: 'CONFIRMADO', fontes: [1, 4] }] }), fontesTeste);
  const p = { id: 'S261114-1', categoria: 'animais', checagem: ch, fontes: fontesTeste.map(f => Object.assign({ url: 'https://' + f.dominio }, f)),
    roteiro: Object.assign({ produto: '' }, roteiroBom), duracao_estimada: 18, alertas: ['teste de alerta'] };
  const msg = formatarPauta(p, 1, 3);
  for (const trecho of ['PAUTA 1/3', 'S261114-1', 'O polvo tem três corações.', '✅ polvo tem três corações [1, 4]', 'https://si.edu', 'GANCHO:', 'CENA 3:', '⚠️ Alertas:'])
    assert.ok(msg.includes(trecho), 'faltou: ' + trecho);
  const b = BOTOES('S261114-1').inline_keyboard.flat().map(x => x.callback_data);
  assert.deepStrictEqual(b, ['ap|S261114-1', 'aj|S261114-1', 'gu|S261114-1', 'de|S261114-1']);
  for (const x of b) assert.ok(Buffer.byteLength(x) <= 64, 'botão passa de 64 bytes (limite do Telegram)');
});

// ================================================================== Etapa 3: cliques
const k = require('./cliques');
const pautaTeste = () => ({
  id: 'S261114-1', status: 'aguardando', tema: 'Corações do polvo', categoria: 'animais', criada_em: '2026-11-14T09:10:00Z',
  checagem: r.aplicarRegras(copia({ veredito: 'PASSA', fato_corrigido: 'O polvo tem três corações.', ressalvas: '',
    afirmacoes: [{ texto: 'polvo tem três corações', status: 'CONFIRMADO', fontes: [1, 4] }] }), fontesTeste),
  fontes: fontesTeste.map(f => Object.assign({ url: 'https://' + f.dominio + '/x' }, f)),
  roteiro: Object.assign({ hashtags: ['polvo'] }, copia(roteiroBom)), alertas: [], historico: [], telegram_msg: 50, mensagens: [48, 50],
});

t('cliques: só aceita botões no formato certo', () => {
  assert.deepStrictEqual(k.lerCallback('ap|S261114-1'), { acao: 'ap', id: 'S261114-1' });
  assert.strictEqual(k.lerCallback('ap|../../segredo'), null);
  assert.strictEqual(k.lerCallback('xx|S261114-1'), null);
});

t('cliques: aprovar grava o fato no banco (com fontes) e fecha a pauta', () => {
  const p = pautaTeste();
  const res = k.aplicarAcao(p, 'ap', '08h33', '2026-11-14T11:33:00Z');
  assert.strictEqual(p.status, 'aprovada');
  assert.strictEqual(res.botoes, 'nenhum');
  const fato = res.registros.find(x => x.arquivo === 'fatos').dados;
  assert.strictEqual(fato.fato, 'O polvo tem três corações.');
  assert.deepStrictEqual(fato.fontes.map(f => f.site), ['g1.globo.com', 'nationalgeographic.com']);
  assert.strictEqual(res.registros.find(x => x.arquivo === 'temas').dados.status, 'aprovada');
  // clicar de novo não faz nada
  const de = k.aplicarAcao(p, 'de', '09h00');
  assert.strictEqual(p.status, 'aprovada');
  assert.ok(!de.salvar);
});

t('cliques: guardar mantém os botões; depois dá para aprovar', () => {
  const p = pautaTeste();
  assert.strictEqual(k.aplicarAcao(p, 'gu', '08h33').botoes, 'principal');
  assert.strictEqual(p.status, 'guardada');
  k.aplicarAcao(p, 'ap', '10h33');
  assert.strictEqual(p.status, 'aprovada');
});

t('cliques: descartar registra o motivo; ajustar abre o submenu e pede reescrita', () => {
  const p = pautaTeste();
  assert.strictEqual(k.aplicarAcao(pautaTeste(), 'aj', '08h33').botoes, 'submenu');
  assert.ok(k.aplicarAcao(pautaTeste(), 'gc', '08h33').reescrever.includes('gancho'));
  assert.ok(k.aplicarAcao(pautaTeste(), 'en', '08h33').reescrever.includes('curto'));
  const res = k.aplicarAcao(p, 'de', '08h33');
  assert.strictEqual(p.status, 'descartada');
  assert.strictEqual(res.registros[0].dados.motivo, 'você descartou');
});

t('cliques: pauta que não existe dá aviso, sem quebrar', () => {
  assert.ok(k.aplicarAcao(null, 'ap', '08h33').aviso.includes('não encontrada'));
});

t('comandos: /tema, /fila e resposta a mensagem da pauta', () => {
  assert.deepStrictEqual(k.lerComando('/tema por que o mar é salgado'), { comando: 'tema', resto: 'por que o mar é salgado' });
  assert.deepStrictEqual(k.lerComando('/fila@RoboSabiaBot'), { comando: 'fila', resto: '' });
  assert.strictEqual(k.lerComando('mais engraçado'), null);
  const ps = [pautaTeste()];
  assert.strictEqual(k.pautaDaMensagem(ps, 48).id, 'S261114-1');
  assert.strictEqual(k.pautaDaMensagem(ps, 999), null);
  assert.ok(k.resumoFila(ps).includes('1 esperando'));
});

t('imagem do gancho: se a descrição esquecer o assunto, o código põe na frente', () => {
  assert.ok(r.promptGancho({ assunto_visual: 'a microwave oven', gancho_imagem_prompt: 'a vintage lab in 1945' }).startsWith('Close-up of a microwave oven'));
  assert.strictEqual(r.promptGancho({ assunto_visual: 'a microwave oven', gancho_imagem_prompt: 'a shiny microwave oven glowing' }), 'a shiny microwave oven glowing');
  assert.ok(r.promptGancho({ cenas: [{ imagem_prompt: 'an octopus' }] }).includes('octopus'));   // pauta antiga
});

// ================================================================== Etapa 4: visual (página animada)
const v = require('./visual');
const ln = require('./linha');
t('visual: a página animada leva o texto como dado (nunca vira HTML) e as cores da categoria', () => {
  const linha = ln.montarLinha({ formato: 'fato', gancho_tela: 'Polvo </script><b>', cenas: [{ papel: 'normal', fala: 'x', tela: 'y' }] },
    [{ tipo: 'gancho', cena: -1, frases: [{ texto: 'tem <script>', duracao: 1 }] }], { gancho: '/tmp/x.jpg' }, 'espaço');
  const h = v.htmlAnimacao(linha);
  assert.ok(!h.includes('</script><b>') && !h.includes('<script>alert'), 'texto da IA virou HTML');
  assert.ok(h.includes('polvo-rindo.png') && h.includes('polvo-surpreso.png'));
  assert.ok(h.includes(ln.PALETAS['espaço'][1]));
  assert.ok(h.includes('window.desenhar'));
});

// ================================================================== Etapa 4: voz, segmentos e vídeo
const vz = require('./voz');
const pr = require('./producao');

t('voz: separa frases e corta a legenda em lugar natural (nunca termina em "de", "que"…)', () => {
  assert.deepStrictEqual(vz.frases('Primeira frase. Segunda frase! Terceira?'), ['Primeira frase.', 'Segunda frase!', 'Terceira?']);
  const pedacos = vz.dividirLegenda('Ele percebeu de repente que uma barra de chocolate em seu bolso havia derretido por completo.');
  assert.ok(pedacos.length >= 3);
  assert.strictEqual(pedacos.join(' ').replace(/\s+/g, ' '), 'Ele percebeu de repente que uma barra de chocolate em seu bolso havia derretido por completo.');
  for (const p2 of pedacos.slice(0, -1)) {
    const ultima = p2.split(' ').pop().toLowerCase().normalize('NFD').replace(/[^a-z]/g, '');
    assert.ok(!['de', 'da', 'do', 'que', 'em', 'por', 'com', 'a', 'o', 'e'].includes(ultima), 'legenda termina em "' + ultima + '": ' + p2);
  }
  assert.deepStrictEqual(vz.dividirLegenda('Frase curta.'), ['Frase curta.']);
});

t('voz: a soma das legendas dá exatamente a duração da frase', () => {
  const d = vz.repartirDuracao(['abc', 'defghij', 'kl'], 5);
  assert.strictEqual(Math.round(d.reduce((a, b) => a + b, 0) * 1000) / 1000, 5);
  assert.ok(d[1] > d[0] && d[0] > d[2]);
});

t('linha do tempo: cenas em sequência, 2 imagens com movimentos diferentes, legenda palavra por palavra', () => {
  const frases = pr.montarFrases(roteiroBom);
  assert.strictEqual(frases[0].tipo, 'gancho');
  assert.strictEqual(frases[frases.length - 1].tipo, 'fechamento');
  assert.ok(frases.filter(f => f.tipo === 'cena').length >= 3);
  const k2 = copia(roteiroBom); k2.cenas[0].imagem_prompt_2 = 'octopus heart close-up';
  const blocos = pr.montarBlocos(k2);
  blocos.forEach(b => b.frases.forEach(f => { f.duracao = 2; }));
  const imgs = {}; pr.pedidosDeImagem(k2).forEach(x => { imgs[x.chave] = '/tmp/' + x.chave + '.jpg'; });
  assert.ok(imgs.c0b, 'a segunda imagem da cena 1 não foi pedida');
  const L = ln.montarLinha(k2, blocos, imgs, 'animais');
  const total = blocos.reduce((a, b) => a + b.frases.length * 2, 0);
  assert.ok(Math.abs(L.duracao - total) < 1e-9);
  for (let i = 1; i < L.cenas.length; i++) assert.ok(Math.abs(L.cenas[i].inicio - L.cenas[i - 1].fim) < 1e-9, 'buraco entre cenas');
  const c1 = L.cenas.find(x => x.tipo === 'cena');
  assert.strictEqual(c1.imagens.length, 2);
  assert.notStrictEqual(c1.imagens[0].mov, c1.imagens[1].mov);
  assert.ok(Math.abs(c1.imagens[1].inicio - (c1.inicio + c1.fim) / 2) < 1e-9);   // a segunda imagem entra na metade
  // cada palavra tem tempo, em ordem, dentro do seu pedaço de legenda
  for (const lg of L.legendas) {
    assert.ok(lg.palavras.length <= vz.PALAVRAS_MAX);
    assert.ok(Math.abs(lg.palavras[lg.palavras.length - 1].fim - lg.fim) < 1e-6);
  }
  assert.ok(!L.legendas.some(lg => lg.inicio >= L.cenas[L.cenas.length - 1].inicio), 'fechamento não leva legenda');
  assert.ok(L.efeitos.filter(e => e.tipo === 'whoosh').length === L.cenas.length - 1);
});

t('linha do tempo: quiz sem imagem nas alternativas; Top 3 conta 3, 2, 1; número sobe até o valor', () => {
  const quiz = { formato: 'quiz', gancho_fala: 'Quantos?', gancho_tela: 'O coração do polvo', quiz_alternativas: ['1', '2', '3'], quiz_correta: 'C',
    cenas: [{ papel: 'alternativas', fala: 'A, B ou C?', imagem_prompt: 'x' }, { papel: 'contagem', fala: 'Três, dois, um!', imagem_prompt: 'x' },
      { papel: 'resposta', fala: 'Letra C!', imagem_prompt: 'x' }, { papel: 'normal', fala: 'Explicação.', imagem_prompt: 'x' }], fechamento_fala: 'Acertou?' };
  assert.deepStrictEqual(pr.pedidosDeImagem(quiz).map(x => x.chave), ['gancho', 'c3a']);   // alternativas, contagem e resposta: sem imagem
  const bq = pr.montarBlocos(quiz); bq.forEach(b => b.frases.forEach(f => { f.duracao = 1.5; }));
  const Lq = ln.montarLinha(quiz, bq, { c3a: '/tmp/a.jpg' });
  assert.strictEqual(Lq.quiz.certa, 2);
  assert.strictEqual(Lq.selo, 'QUIZ');
  assert.strictEqual(Lq.efeitos.filter(e => e.tipo === 'tique').length, 3);
  assert.ok(Lq.efeitos.some(e => e.tipo === 'acerto'));
  const top = { formato: 'top3', gancho_fala: 'Três coisas!', gancho_tela: 'Polvos', cenas: ['a', 'b', 'c'].map(x => ({ papel: 'item', fala: x + '.', tela: x })), fechamento_fala: 'Sabia?' };
  const bt = pr.montarBlocos(top); bt.forEach(b => b.frases.forEach(f => { f.duracao = 1; }));
  assert.deepStrictEqual(ln.montarLinha(top, bt).cenas.filter(x => x.papel === 'item').map(x => x.item), [3, 2, 1]);
  assert.strictEqual(ln.valorNumero('1.500.000'), 1500000);
  assert.strictEqual(ln.valorNumero('300'), 300);
  assert.strictEqual(ln.valorNumero('4,5'), null);
  // gancho: se a legenda repete o título da tela, ela some
  assert.ok(ln.repete('Tubarão não tem osso?', 'Tubarão não tem osso?'));
  assert.ok(!ln.repete('O esqueleto secreto', 'Tubarão não tem osso?'));
});

t('cliques: botões do vídeo (aprovar, refazer, descartar)', () => {
  assert.deepStrictEqual(k.lerCallback('va|S261114-1'), { acao: 'va', id: 'S261114-1' });
  const p3 = pautaTeste(); p3.status = 'com_video'; p3.video = { duracao: 24 };
  const ap = k.aplicarAcao(p3, 'va', '09h00');
  assert.strictEqual(p3.status, 'video_aprovado');
  assert.strictEqual(ap.registros[0].arquivo, 'videos');
  const p4 = pautaTeste(); p4.status = 'com_video'; p4.video = { duracao: 24 };
  assert.ok(k.aplicarAcao(p4, 'vr', '09h00').produzir, 'refazer deveria disparar a produção');
  assert.ok(k.aplicarAcao(pautaTeste(), 'va', '09h00').aviso.includes('ainda não tem vídeo'));
});

t('cliques: aprovar a pauta dispara a produção; "cena 2: ..." troca só aquela imagem', () => {
  assert.ok(k.aplicarAcao(pautaTeste(), 'ap', '09h00').produzir);
  const p5 = pautaTeste();
  p5.roteiro.cenas = [{ imagem_prompt: 'a' }, { imagem_prompt: 'b' }];
  assert.ok(k.trocarImagem(p5, 'cena 2: um micro-ondas antigo').includes('cena 2'));
  assert.strictEqual(p5.roteiro.cenas[1].imagem_prompt, 'um micro-ondas antigo');
  assert.strictEqual(p5.roteiro.cenas[0].imagem_prompt, 'a');
  assert.ok(k.trocarImagem(p5, 'gancho: um polvo').includes('gancho'));
  assert.ok(k.trocarImagem(p5, 'cena 9: x').includes('não achei'));
  assert.strictEqual(k.trocarImagem(p5, 'deixa mais engraçado'), null);
});

// ================================================================== Etapa 5: fila e lote semanal
const lt = require('./lote');
const rt = require('./rotina');

t('lote: a semana começa na segunda seguinte, mesmo rodando no sábado', () => {
  const dias = lt.semanaSeguinte(new Date('2026-11-21T12:07:00Z'));   // sábado 21/11, 9h07 de Brasília
  assert.strictEqual(dias.length, 7);
  assert.strictEqual(lt.dataBr(dias[0]), '23/11/2026');
  assert.strictEqual(lt.dataBr(dias[6]), '29/11/2026');
  assert.strictEqual(lt.nomeDia(dias[0]), 'segunda');
  assert.strictEqual(lt.nomeDia(dias[6]), 'domingo');
});

t('lote: casa os vídeos aprovados com dia e horário (12h e 19h alternando)', () => {
  const pautas = [1, 2, 3].map(i => {
    const p2 = pautaTeste();
    p2.id = 'S26111' + i + '-1'; p2.status = 'video_aprovado';
    p2.video = { aprovado_em: '2026-11-1' + i + 'T10:00:00Z', duracao: 24 };
    p2.roteiro.titulo = 'Título número ' + i;
    return p2;
  });
  pautas.push(Object.assign(pautaTeste(), { id: 'S261119-9', status: 'aguardando' }));   // não entra
  const fila = lt.montarFila(pautas, cfg, new Date('2026-11-21T12:07:00Z'));
  assert.strictEqual(fila.length, 3);
  assert.deepStrictEqual(fila.map(f => f.hora), ['12:00', '19:00', '12:00']);
  assert.deepStrictEqual(fila.map(f => f.posicao), [1, 2, 3]);
  assert.strictEqual(fila[0].arquivo, '1-seg-12h00-titulo-numero-1.mp4');
  const msg = lt.mensagemDoVideo(fila[0]);
  assert.ok(msg.includes('23/11/2026') && msg.includes('12:00') && msg.includes('TÍTULO DO YOUTUBE') && msg.includes('Buffer') && msg.includes('TikTok'));
});

t('lote: nome de arquivo sem acento nem espaço', () => {
  const nome = lt.nomeArquivo(1, { semana: 1 }, '12:00', 'Você sabia? O polvo é incrível!');
  assert.match(nome, /^1-seg-12h00-[a-z0-9-]+\.mp4$/);
});

t('resumo diário: conta a fila e diz quantos faltam por dia', () => {
  const pautas = [];
  for (let i = 0; i < 3; i++) pautas.push(Object.assign(pautaTeste(), { id: 'S2611' + (10 + i) + '-1', status: 'video_aprovado', video: {} }));
  pautas.push(Object.assign(pautaTeste(), { id: 'S261120-2', status: 'com_video', video: {} }));
  const texto = rt.resumo(pautas, cfg, new Date('2026-11-18T23:00:00Z'));   // quarta
  assert.ok(texto.includes('3 de 7'), texto);
  assert.ok(texto.includes('vídeo esperando sua aprovação'));
  assert.ok(/aprovar cerca de \d+ v/.test(texto), texto);
  assert.strictEqual(rt.diasAteSabado(new Date('2026-11-18T23:00:00Z')), 3);
  const cheio = [];
  for (let i = 0; i < 7; i++) cheio.push(Object.assign(pautaTeste(), { id: 'S2611' + (10 + i) + '-1', status: 'video_aprovado', video: {} }));
  assert.ok(rt.resumo(cheio, cfg, new Date('2026-11-18T23:00:00Z')).includes('Fila completa'));
});

t('cliques: botão do lote marca todas as pautas daquele lote', () => {
  assert.deepStrictEqual(k.lerCallback('lt|S261114-1'), { acao: 'lt', id: 'S261114-1' });
  const p6 = pautaTeste(); p6.status = 'no_lote'; p6.publicacao = { lote: '23/11/2026 a 29/11/2026' };
  const res = k.aplicarAcao(p6, 'lt', '10h00');
  assert.strictEqual(res.lote, '23/11/2026 a 29/11/2026');
  assert.ok(k.aplicarAcao(pautaTeste(), 'lt', '10h00').aviso.includes('não está num lote'));
});

// ================================================================== fila de produção (correção de 20/11)
t('produção: fila pega aprovadas sem vídeo e pedidos de refazer; nada se perde', () => {
  const pr = require('./producao');
  const ap = Object.assign(pautaTeste(), { id: 'S261115-4', status: 'aprovada', aprovada_em: '2026-11-16T01:59:00Z' });
  const ag = Object.assign(pautaTeste(), { id: 'S261119-1', status: 'aguardando' });
  const ok = Object.assign(pautaTeste(), { id: 'S261115-3', status: 'com_video', video: { produzido_em: '2026-11-15T15:02:00Z' } });
  const refazer = Object.assign(pautaTeste(), { id: 'S261116-1', status: 'com_video', aprovada_em: '2026-11-16T10:00:00Z',
    video: { produzido_em: '2026-11-16T12:00:00Z' }, producao_pedida: '2026-11-16T13:00:00Z' });
  const desc = Object.assign(pautaTeste(), { id: 'S261116-2', status: 'descartada', producao_pedida: '2026-11-16T13:00:00Z' });
  assert.deepStrictEqual(pr.filaDeProducao([refazer, ag, ok, ap, desc]).map(p => p.id), ['S261115-4', 'S261116-1']);
  // clicar em aprovar e em refazer grava o pedido na própria pauta
  const p1 = pautaTeste(); k.aplicarAcao(p1, 'ap', '09h00', '2026-11-20T12:00:00Z');
  assert.ok(pr.precisaVideo(p1));
  const p2 = Object.assign(pautaTeste(), { status: 'com_video', video: { produzido_em: '2026-11-20T10:00:00Z' } });
  assert.ok(!pr.precisaVideo(p2));
  k.aplicarAcao(p2, 'vr', '09h00', '2026-11-20T12:00:00Z');
  assert.ok(pr.precisaVideo(p2), 'refazer deveria pôr a pauta de volta na fila');
});

t('resumo diário: avisa quando uma pauta aprovada ficou sem vídeo', () => {
  const travada = Object.assign(pautaTeste(), { id: 'S261115-4', status: 'aprovada', aprovada_em: '2026-11-18T10:00:00Z' });
  assert.ok(rt.resumo([travada], cfg, new Date('2026-11-18T23:00:00Z')).includes('S261115-4'));
  const recente = Object.assign(pautaTeste(), { id: 'S261118-1', status: 'aprovada', aprovada_em: '2026-11-18T22:00:00Z' });
  assert.ok(!rt.resumo([recente], cfg, new Date('2026-11-18T23:00:00Z')).includes('sem vídeo'));
});

// ================================================================== voz em blocos (20/11)
t('voz: roteiro vira blocos (gancho, cada cena, fechamento) gravados de uma vez', () => {
  const pr2 = require('./producao');
  const bl = pr2.montarBlocos({ gancho_fala: 'Sabia disso?', cenas: [{ fala: 'Primeira frase. Segunda frase.', tela: 'x' }, { fala: 'Outra.', tela: 'y' }], fechamento_fala: 'E você?' });
  assert.deepStrictEqual(bl.map(b => b.tipo + b.cena), ['gancho-1', 'cena0', 'cena1', 'fechamento-2']);
  assert.strictEqual(bl[1].texto, 'Primeira frase. Segunda frase.');
  assert.strictEqual(bl[1].frases.length, 2);
});

t('voz do Gemini: o áudio único é cortado nos silêncios mais perto de cada divisa', () => {
  const v2 = require('./voz');
  const sil = v2.lerSilencios('[silencedetect] silence_start: 2.1\n[silencedetect] silence_end: 2.5 | silence_duration: 0.4\n' +
    'silence_start: 5.0\nsilence_end: 5.2\nsilence_start: 9.8\nsilence_end: 10.2\n');
  assert.deepStrictEqual(sil, [{ inicio: 2.1, fim: 2.5 }, { inicio: 5, fim: 5.2 }, { inicio: 9.8, fim: 10.2 }]);
  // 3 blocos de tamanhos 20, 60, 20 num áudio de 12 s: divisas esperadas em 2,4 s e 9,6 s
  assert.deepStrictEqual(v2.escolherCortes(sil, 12, [20, 60, 20]), [2.3, 10]);
  // sem silêncio nenhum: corta pela proporção do texto
  assert.deepStrictEqual(v2.escolherCortes([], 10, [50, 50]), [5]);
});

// ================================================================== formatos
const F = require('./formatos');
t('formatos: config tem meta por formato e só formatos conhecidos', () => {
  for (const f of Object.keys(cfg.formatos)) assert.ok(F.FORMATOS[f], 'formato desconhecido no config.yml: ' + f);
  assert.ok(Object.values(cfg.formatos).some(n => n > 0), 'todos os formatos estão em 0');
});

t('formatos: Top 3 só com 3 afirmações confirmadas; Número só com número checado', () => {
  const um = { fato_corrigido: 'O polvo tem cérebro nos braços.', afirmacoes: [{ texto: 'a', status: 'CONFIRMADO' }] };
  assert.deepStrictEqual(F.elegiveis(um), ['fato', 'mito', 'quiz']);
  const tres = { fato_corrigido: 'O polvo tem 3 corações.', afirmacoes: ['a', 'b', 'c'].map(x => ({ texto: x, status: 'CONFIRMADO' })) };
  assert.deepStrictEqual(F.elegiveis(tres), ['fato', 'mito', 'quiz', 'top3', 'numero']);
});

t('formatos: preferência segue o que falta na semana, varia no dia e corta 3 iguais seguidos', () => {
  const meta = { formatos: { fato: 3, mito: 1, quiz: 1, top3: 0, numero: 1 }, formato_max_seguido: 3 };
  const agora = new Date('2026-11-26T12:00:00Z');   // quinta; semana começa seg 23/11
  const ap = (f, dia) => ({ status: 'video_aprovado', aprovada_em: dia, roteiro: { formato: f } });
  const eleg = ['fato', 'mito', 'quiz', 'top3', 'numero'];
  // semana com 2 fatos e 1 quiz: falta 1 fato, 1 mito, 1 número; top3 desligado
  const sem = [ap('fato', '2026-11-23T12:00:00Z'), ap('quiz', '2026-11-24T12:00:00Z'), ap('fato', '2026-11-25T12:00:00Z')];
  const o = F.ordemDePreferencia(meta, sem, eleg, [], agora);
  assert.ok(!o.includes('top3'));
  assert.strictEqual(o[o.length - 1], 'quiz');                 // quiz já bateu a meta: vai para o fim
  // mito já saiu numa pauta de hoje: as outras pautas do dia preferem outro
  assert.notStrictEqual(F.ordemDePreferencia(meta, sem, eleg, ['fato', 'mito'], agora)[0], 'mito');
  // 3 fatos seguidos: fato sai da lista
  const tres = sem.concat([ap('fato', '2026-11-20T12:00:00Z')]).map(x => x).concat([ap('fato', '2026-11-26T10:00:00Z')]);
  tres[1].roteiro.formato = 'fato';
  assert.ok(!F.ordemDePreferencia(meta, tres, eleg, [], agora).includes('fato'));
  // aprovação da semana passada não conta na meta desta semana
  assert.strictEqual(F.semanaDe('2026-11-29T23:00:00Z'), '2026-11-23');   // domingo 20h de Brasília ainda é esta semana
});

t('formatos: código confere a estrutura e devolve para "fato" quando vem quebrado', () => {
  const quiz = { formato: 'quiz', quiz_alternativas: ['Um', 'Dois', 'Três corações'], quiz_correta: 'c',
    cenas: [{ papel: 'alternativas', fala: 'É A, B ou C?' }, { papel: 'contagem', fala: 'Três, dois, um!' },
      { papel: 'resposta', fala: 'Resposta certa: letra C! Três corações.' }, { papel: 'normal', fala: 'x' }] };
  assert.deepStrictEqual(F.validar(quiz, ['quiz']), []);
  assert.strictEqual(quiz.quiz_correta, 'C');
  const ruim = { formato: 'quiz', quiz_alternativas: ['Um', 'Dois'], cenas: [{ papel: 'resposta', fala: 'x' }] };
  const al = F.validar(ruim, ['quiz']);
  assert.strictEqual(ruim.formato, 'fato');
  assert.ok(al[0].includes('incompleto'));
  assert.strictEqual(ruim.cenas[0].papel, 'normal');
  const mito = { formato: 'mito', veredito: 'mito', cenas: [{ papel: 'contagem', fala: 'Pensa aí' }, { papel: 'veredito', fala: 'É verdade!' }] };
  assert.ok(F.validar(mito, ['mito']).some(a => a.includes('não diz "mito"')));
  const top = { formato: 'top3', cenas: [{ papel: 'item' }, { papel: 'item' }, { papel: 'esquisito' }] };
  F.validar(top, ['top3']);
  assert.strictEqual(top.formato, 'fato');
  // número do formato "numero" tem de estar nas fontes; alternativa ERRADA do quiz não precisa
  const k2 = Object.assign(copia(roteiroBom), { formato: 'numero', numero_valor: '9.999', cenas: roteiroBom.cenas.map(x => Object.assign({}, x)) });
  assert.ok(r.travas(k2, fontesTeste, cfg).some(a => a.includes('9999')));
  const k3 = Object.assign(copia(roteiroBom), { formato: 'quiz', quiz_alternativas: ['77 corações', '3 corações', '5'], quiz_correta: 'B' });
  assert.ok(!r.travas(k3, fontesTeste, cfg).some(a => a.includes('77')));
});

t('formatos: botão 🔄 Trocar formato pede o roteiro no formato escolhido', () => {
  const p = pautaTeste();
  assert.strictEqual(k.aplicarAcao(p, 'fm', '08h00').botoes, 'formatos');
  assert.deepStrictEqual(k.lerCallback('fq|S261114-1'), { acao: 'fq', id: 'S261114-1' });
  const res = k.aplicarAcao(p, 'fq', '08h00');
  assert.strictEqual(res.formato, 'quiz');
  assert.ok(res.reescrever.includes('quiz'));
  assert.ok(k.aplicarAcao(p, 'f3', '08h00').aviso.includes('não combina'));   // só 1 afirmação: sem Top 3
  assert.ok(k.SUBMENU('S261114-1').inline_keyboard.flat().some(b => b.callback_data === 'fm|S261114-1'));
  // "cena 1b:" troca a segunda imagem
  assert.ok(k.trocarImagem(p, 'cena 1b: um polvo de perto').includes('Segunda imagem'));
  assert.strictEqual(p.roteiro.cenas[0].imagem_prompt_2, 'um polvo de perto');
});

// ================================================================== agenda e publicação (Instagram + Facebook)
const agd = require('./agenda');
t('agenda: entende horário escrito no fuso de Brasília', () => {
  const agora = new Date('2026-11-20T15:00:00Z');   // sexta 20/11, 12h00 de Brasília
  assert.strictEqual(agd.interpretarHorario('19h', agora).iso, '2026-11-20T22:00:00.000Z');
  assert.strictEqual(agd.interpretarHorario('9h', agora).iso, '2026-11-21T12:00:00.000Z');          // já passou: amanhã
  assert.strictEqual(agd.interpretarHorario('amanhã 8h30', agora).iso, '2026-11-21T11:30:00.000Z');
  assert.strictEqual(agd.interpretarHorario('seg 12h', agora).iso, '2026-11-23T15:00:00.000Z');
  assert.strictEqual(agd.interpretarHorario('25/12 9:15', agora).iso, '2026-12-25T12:15:00.000Z');
  assert.ok(agd.interpretarHorario('qualquer hora', agora).erro);
  assert.ok(agd.interpretarHorario('31/02 9h', agora).erro);
  assert.ok(agd.interpretarHorario('20/11/2026 10h', agora).erro, 'horário no passado');
});

t('agenda: "próximo horário do canal" segue o 12h/19h do config e pula o que já está agendado', () => {
  const agora = new Date('2026-11-20T15:30:00Z');   // sexta 12h30: o 12h de sexta já passou
  const sab = agd.proximoLivre(cfg, [], agora);
  assert.strictEqual(sab, '2026-11-21T22:00:00.000Z');                 // sábado 19h
  assert.strictEqual(agd.proximoLivre(cfg, [sab], agora), '2026-11-22T15:00:00.000Z');   // domingo 12h
  assert.strictEqual(agd.quandoHora(12, agora), '2026-11-21T15:00:00.000Z');
  assert.strictEqual(agd.quandoHora(19, agora), '2026-11-20T22:00:00.000Z');
});

t('agenda: próximo DIA LIVRE às 12h ou 19h pula dia com vídeo agendado ou publicado', () => {
  const agora = new Date('2026-11-23T13:00:00Z');   // seg 23/11, 10h em Brasília
  // segunda já tem publicação às 19h (qualquer hora ocupa o dia); terça tem agendado às 12h
  const ocup = ['2026-11-23T22:00:00.000Z', '2026-11-24T15:00:00.000Z'];
  assert.strictEqual(agd.proximoDiaLivre(12, ocup, agora), '2026-11-25T15:00:00.000Z');   // qua 12h
  assert.strictEqual(agd.proximoDiaLivre(19, ocup, agora), '2026-11-25T22:00:00.000Z');   // qua 19h
  assert.strictEqual(agd.proximoDiaLivre(12, [], agora), '2026-11-23T15:00:00.000Z');     // hoje 12h ainda dá
  assert.strictEqual(agd.proximoDiaLivre(12, [], new Date('2026-11-23T15:30:00Z')), '2026-11-24T15:00:00.000Z');  // 12h30: amanhã
  // 23h de Brasília já é outro dia em UTC: conta o dia de Brasília
  assert.strictEqual(agd.diaBR('2026-11-24T02:00:00.000Z'), '2026-11-23');
});

t('agenda: botões 🗓️ dia livre 12h/19h agendam e a /agenda mostra dias vazios e redes', () => {
  const agora = '2026-11-23T13:00:00.000Z';
  assert.deepStrictEqual(k.lerCallback('a5|S261120-1'), { acao: 'a5', id: 'S261120-1' });
  const p = Object.assign(pautaTeste(), { id: 'S261120-1', status: 'video_aprovado', video: {} });
  const r1 = k.aplicarAcao(p, 'a5', '10h00', agora, { cfg, dias: ['2026-11-23T15:00:00.000Z'] });
  assert.strictEqual(p.agendado, '2026-11-24T22:00:00.000Z');   // ter 19h (segunda ocupada)
  assert.strictEqual(r1.agenda, p.agendado);
  const r2 = k.aplicarAcao(p, 'am', '10h00', agora, { cfg });
  assert.strictEqual(r2.botoesMensagem, 'agenda');
  assert.ok(k.AGENDA('S261120-1').inline_keyboard.flat().some(b => b.callback_data === 'a4|S261120-1'));
  // /agenda: um publicado hoje, um agendado amanhã, um pronto sem data
  const publicada = Object.assign(pautaTeste(), { id: 'S261119-1', status: 'video_aprovado', video: {},
    redes: { instagram: { quando: '2026-11-23T15:00:00.000Z' }, facebook: { quando: '2026-11-23T15:00:00.000Z' } } });
  const pronta = Object.assign(pautaTeste(), { id: 'S261121-1', status: 'video_aprovado', video: {} });
  const a = k.montarAgenda([p, publicada, pronta], Object.assign({}, cfg, { buffer_manual: ['tiktok'], buffer_auto: {} }), new Date(agora));
  assert.ok(a.texto.startsWith('📅 AGENDA'));
  assert.ok(a.texto.includes('S261119-1') && a.texto.includes('Instagram ✅ no ar'));
  assert.ok(a.texto.includes('S261120-1') && a.texto.includes('19h00'));
  assert.ok(a.texto.includes('TikTok (Buffer) ⚠️ falta agendar'));
  assert.ok(a.texto.includes('(vazio)'));
  assert.ok(a.texto.includes('Prontos sem data: 1 (S261121-1)'));
  const botoes = a.teclado.inline_keyboard.flat().map(b => b.callback_data);
  assert.ok(botoes.includes('a4|S261121-1') && botoes.includes('a5|S261121-1') && botoes.includes('am|S261120-1') && botoes.includes('agenda'));
  for (const b of botoes) assert.ok(Buffer.byteLength(b) <= 64);
});

t('publicação: só depois do vídeo aprovado; publicar, agendar e cancelar', () => {
  assert.deepStrictEqual(k.lerCallback('a3|S261120-1'), { acao: 'a3', id: 'S261120-1' });
  const semVideo = Object.assign(pautaTeste(), { status: 'com_video', video: { duracao: 24 } });
  assert.ok(k.aplicarAcao(semVideo, 'pb', '12h00').aviso.includes('aprove o vídeo'));
  const va = k.aplicarAcao(semVideo, 'va', '12h00');
  assert.strictEqual(va.botoesMensagem, 'pronta');
  assert.ok(va.mensagem.includes('LEGENDA'));
  assert.ok(k.aplicarAcao(semVideo, 'pb', '12h00').publicar);
  const agora = '2026-11-20T15:30:00.000Z';
  const r3 = k.aplicarAcao(semVideo, 'a3', '12h30', agora, { cfg, ocupados: [] });
  assert.strictEqual(semVideo.agendado, '2026-11-21T22:00:00.000Z');
  assert.strictEqual(r3.agenda, semVideo.agendado);
  assert.ok(r3.mensagem.includes('agendada'));
  const r0 = k.aplicarAcao(semVideo, 'a0', '12h30', agora);
  assert.strictEqual(semVideo.agendado, undefined);
  assert.strictEqual(r0.agenda, null);
  // no lote do YouTube ainda pode ir para o Instagram; já publicada nas duas, não
  const noLote = Object.assign(pautaTeste(), { status: 'no_lote', video: {} });
  assert.ok(k.aplicarAcao(noLote, 'pb', '12h00').publicar);
  noLote.redes = { instagram: { id: 1 }, facebook: { id: 2 } };
  assert.ok(k.aplicarAcao(noLote, 'pb', '12h00').aviso.includes('já está'));
  assert.ok(k.aplicarAcao(Object.assign(pautaTeste(), { status: 'descartada', video: {} }), 'pb', '12h00').aviso.includes('aprove'));
});

t('publicação: resposta "🕗 horário para S…" e legenda com o aviso de IA', () => {
  const m = { text: 'amanhã 12h', reply_to_message: { text: '🕗 horário para S261120-1\n\nResponda ESTA mensagem…' } };
  assert.deepStrictEqual(k.lerHorarioEscrito(m), { id: 'S261120-1', texto: 'amanhã 12h' });
  assert.strictEqual(k.lerHorarioEscrito({ text: 'oi', reply_to_message: { text: 'outra coisa' } }), null);
  const meta = require('./meta');
  const p = pautaTeste();
  p.roteiro.descricao_final = r.montarDescricao('O polvo tem três corações.', [{ dominio: 'nhm.ac.uk', url: 'https://nhm.ac.uk/x' }], ['polvo']);
  const leg = meta.legendaDaPauta(p);
  assert.ok(leg.startsWith(p.roteiro.titulo) && leg.includes('Vídeo feito com IA') && leg.includes('nhm.ac.uk') && leg.length <= 2200);
  assert.ok(meta.mesmaLegenda('a  b\nc', 'a b c') && !meta.mesmaLegenda('', ''));
});

t('Buffer: pacote com horário, título e legenda; "Agendado no Buffer" tira o vídeo do lote de sábado', () => {
  const p = Object.assign(pautaTeste(), { id: 'S261120-1', status: 'video_aprovado', video: {}, agendado: '2026-11-21T22:00:00.000Z' });
  const txt = k.textoBuffer(p, p.agendado);
  assert.ok(txt.includes('19:00') && txt.includes('TÍTULO DO YOUTUBE') && txt.includes(p.roteiro.titulo));
  assert.ok(k.textoBuffer(p, null).includes('agora'));
  assert.deepStrictEqual(k.lerCallback('bf|S261120-1'), { acao: 'bf', id: 'S261120-1' });
  const r1 = k.aplicarAcao(p, 'bf', '10h00', '2026-11-21T13:00:00.000Z');
  assert.strictEqual(p.buffer.publica_em, '2026-11-21T22:00:00.000Z');
  assert.deepStrictEqual(r1.registros.map(x => x.dados.rede), ['youtube', 'tiktok']);
  assert.ok(k.aplicarAcao(p, 'bf', '10h00').aviso.includes('já estava'));
  // mesmo com IG e FB publicados, dá para marcar o Buffer
  const p2 = Object.assign(pautaTeste(), { id: 'S261120-2', status: 'video_aprovado', video: {}, redes: { instagram: {}, facebook: {} } });
  assert.ok(k.aplicarAcao(p2, 'bf', '10h00').salvar);
  const outro = Object.assign(pautaTeste(), { id: 'S261119-1', status: 'video_aprovado', video: { aprovado_em: '2026-11-19T10:00:00Z' } });
  const fila = lt.montarFila([p, p2, outro], cfg, new Date('2026-11-21T12:07:00Z'));
  assert.deepStrictEqual(fila.map(f => f.pauta.id), ['S261119-1']);
});

t('trilhas: só domínio público, sem voz cantada, duração certa; sorteio não repete as últimas', () => {
  const tr = require('./trilhas');
  const base = { url: 'https://x/a.mp3', duration: 60000, mature: false, title: 'Happy Ukulele', tags: [], category: 'music' };
  const res = tr.filtrarResultados([
    Object.assign({}, base, { id: 'a', license: 'cc0' }),
    Object.assign({}, base, { id: 'b', license: 'by' }),                       // exige crédito: fora
    Object.assign({}, base, { id: 'c', license: 'pdm', title: 'Song with vocals' }),   // voz cantada: fora
    Object.assign({}, base, { id: 'd', license: 'cc0', duration: 10000 }),     // curta demais: fora
    Object.assign({}, base, { id: 'e', license: 'cc0' }),                      // já está na biblioteca: fora
    Object.assign({}, base, { id: 'f', license: 'cc0', duration: null }),      // sem duração: confere depois de baixar
  ], new Set(['e']));
  assert.deepStrictEqual(res.map(r => r.id), ['a', 'f']);
  assert.strictEqual(tr.motivoRecusa(Object.assign({}, base, { id: 'g', license: 'by' })), 'licença by');
  assert.ok(tr.motivoRecusa(Object.assign({}, base, { id: 'h', license: 'cc0', category: 'sound_effect', title: 'door knock' })).startsWith('não é música'));
  const fs2 = require('fs');
  const pasta = fs2.mkdtempSync(path.join(os.tmpdir(), 'trilhas-'));
  const orig = tr.PASTA;
  // sorteio usa a pasta real: confere só a regra de não repetir com um catálogo de arquivos que existem
  const cat = fs2.readdirSync(orig).filter(a => a.endsWith('.mp3')).map(a => ({ arquivo: a }));
  if (cat.length >= 2) {
    const ultima = cat[0].arquivo;
    for (let i = 0; i < 20; i++) assert.notStrictEqual(tr.sortearTrilha(cat, [ultima]).arquivo, ultima);
  }
  assert.strictEqual(tr.sortearTrilha([], []), null);
  fs2.rmSync(pasta, { recursive: true, force: true });
});

t('Meta: aviso claro quando o token não é "nunca expira"', () => {
  const meta = require('./meta');
  assert.ok(meta.textoValidade({ valido: true, nunca: true }).includes('nunca expira'));
  assert.ok(meta.textoValidade({ valido: true, nunca: false, vence_em: new Date(Date.now() + 3600000).toISOString() }).includes('VENCE'));
  assert.ok(meta.textoValidade({ valido: false, erro: 'Session has expired' }).includes('vencido'));
});

t('Buffer automático: post agendado com marcação de IA; só rede com conta configurada', () => {
  const b = require('./buffer');
  const e = b.montarEntrada({ canalId: 'c1', servico: 'tiktok', texto: 'oi', titulo: 'T', videoUrl: 'https://w/midia/x.mp4', quando: '2026-11-23T22:00:00.000Z' });
  assert.strictEqual(e.mode, 'customScheduled');
  assert.strictEqual(e.dueAt, '2026-11-23T22:00:00.000Z');
  assert.deepStrictEqual(e.assets, [{ video: { url: 'https://w/midia/x.mp4' } }]);
  assert.deepStrictEqual(e.metadata, { tiktok: { isAiGenerated: true } });
  const agora = b.montarEntrada({ canalId: 'c1', servico: 'youtube', texto: 'oi', titulo: 'x'.repeat(150), videoUrl: 'u', quando: null });
  assert.strictEqual(agora.mode, 'shareNow');
  assert.strictEqual(agora.dueAt, undefined);
  assert.strictEqual(agora.metadata.youtube.title.length, 100);
  assert.ok(agora.metadata.youtube.isAiGenerated);
  assert.deepStrictEqual(b.redesAutomaticas({ buffer_auto: { tiktok: '', youtube: ' canal ' } }), [{ servico: 'youtube', nome: 'canal' }]);
  assert.deepStrictEqual(b.redesAutomaticas({}), []);
  const p = Object.assign(pautaTeste(), { id: 'S261120-1' });
  const txt = k.textoBuffer(p, null, ['tiktok']);
  assert.ok(txt.includes('(TikTok)') && !txt.includes('YouTube'));
});

// ================================================================== métricas e relatório
const mt = require('./metricas');
const rel = require('./relatorio');
t('métricas: lê todo dia até 14 dias, depois 1 vez por semana até 60', () => {
  const agora = new Date('2026-12-01T00:37:00Z');
  const ha = d => new Date(agora - d * 864e5 - 3600000).toISOString();
  assert.ok(mt.precisaLer(ha(1), agora) && mt.precisaLer(ha(14), agora));
  assert.ok(!mt.precisaLer(ha(15), agora) && mt.precisaLer(ha(21), agora) && !mt.precisaLer(ha(61), agora));
  assert.ok(!mt.precisaLer(undefined, agora));
});

t('métricas: entende a resposta da Meta e usa os mesmos nomes no Instagram e no Facebook', () => {
  const ig = mt.lerInsights({ data: [{ name: 'views', values: [{ value: 1234 }] }, { name: 'ig_reels_avg_watch_time', total_value: { value: 8350 } }, { name: 'x', values: [] }] });
  assert.deepStrictEqual(ig, { views: 1234, ig_reels_avg_watch_time: 8350 });
  assert.deepStrictEqual(mt.traduzir(ig, { views: 'views', ig_reels_avg_watch_time: 'tempo_medio_ms' }), { views: 1234, tempo_medio_s: 8.4 });
  assert.strictEqual(mt.textoPermissao([]), '');
  assert.ok(mt.textoPermissao(['read_insights']).includes('read_insights'));
  const meta = require('./meta');
  assert.ok(meta.textoMetricas({ valido: true, permissoes: ['instagram_basic'] }).includes('instagram_manage_insights'));
  assert.ok(meta.textoMetricas({ valido: true, permissoes: ['instagram_manage_insights', 'read_insights'] }).includes('✅'));
});

// teste assíncrono (simula a Meta): roda junto, e se falhar o npm test falha também
(async () => {
  // simula a Meta: recusa o nome "ruim" (código 100) e responde as outras uma a uma
  const api = async (cam, p) => {
    if (p.metric.includes('ruim')) throw Object.assign(new Error('invalid metric'), { codigo: 100 });
    return { data: [{ name: p.metric, values: [{ value: 7 }] }] };
  };
  assert.deepStrictEqual(await mt.insights(api, '/1/insights', ['views', 'ruim', 'reach']), { views: 7, reach: 7 });
  const semPerm = async (cam, p) => { if (cam.includes('insights')) throw Object.assign(new Error('(#10) permission'), { codigo: 10 }); return { like_count: 3, comments_count: 1 }; };
  const avisos = new Set();
  assert.deepStrictEqual(await mt.lerVideo(semPerm, 'instagram', '1', avisos), { curtidas: 3, comentarios: 1 });
  assert.deepStrictEqual([...avisos], ['instagram_manage_insights']);
  console.log('✅ métricas: métrica com nome recusado é pulada; falta de permissão é avisada, não quebra');
})().catch(e => { console.error('❌ teste assíncrono das métricas:', e); process.exit(1); });

t('relatório: melhores vídeos, seguidores da semana e comparação por formato e horário', () => {
  const agora = new Date('2026-11-29T23:07:00Z');   // domingo 20h07
  const pub = (id, dias, hora, formato, dur) => ({ id, categoria: 'animais', tema: id, video: { duracao: dur },
    roteiro: { titulo: 'T ' + id, gancho_fala: 'G ' + id, formato },
    redes: { instagram: { id: 'i' + id, quando: new Date(agora - dias * 864e5).toISOString().slice(0, 11) + hora + ':00:00.000Z' } } });
  const pautas = [pub('S1', 6, '15', 'quiz', 18), pub('S2', 5, '22', 'fato', 25), pub('S3', 4, '15', 'quiz', 16), pub('S4', 1, '22', 'fato', 40)];
  const m = (id, views, tempo) => ({ tipo: 'video', video_id: id, rede: 'instagram', data: agora.toISOString(), views, comentarios: 2, tempo_medio_s: tempo });
  const metricas = [m('S1', 900, 12), m('S2', 300, 10), m('S3', 1500, 14), m('S4', 50, 5),
    { tipo: 'conta', rede: 'instagram', data: new Date(agora - 8 * 864e5).toISOString(), seguidores: 100 },
    { tipo: 'conta', rede: 'instagram', data: agora.toISOString(), seguidores: 130 }];
  const txt = rel.relatorio(pautas, metricas, agora);
  assert.ok(txt.includes('130 seguidores (+30 na semana)'), txt);
  assert.ok(txt.includes('1. S3'), txt);
  assert.ok(/Formato:\n• 🧠 Quiz A, B ou C: 1,2 mil views/.test(txt), txt);    // quiz (1500+900)/2 na frente
  assert.ok(txt.includes('• 12h:') && txt.includes('• 19h:'), txt);
  assert.ok(txt.includes('3 vídeos com 2+ dias'), 'S4 (1 dia no ar) não pode entrar nas comparações');
  assert.ok(rel.relatorio([], [], agora).includes('Ainda não há métricas'));
});

console.log('\n' + n + ' testes passaram.');
