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
require('./cotas').CONFIG.ligado = false;   // os testes nunca mexem no dados/cotas.json de verdade

t('fábrica: as medidas viram avisos em português; vídeo bom não avisa nada; falha na medição não atrapalha', () => {
  const f = require('./fabrica');
  const bom = { inicio: { medio: 90, max: 250 }, fim: { medio: 60, max: 250 }, parados: [], lufs: -14.3, pico: -2 };
  assert.deepStrictEqual(f.frases(bom), []);
  const ruim = f.frases({ inicio: { medio: 16, max: 31 }, fim: { medio: 16, max: 16 }, parados: [{ inicio: 3, duracao: 6.5 }], lufs: -20, pico: 0.5 }).join(' | ');
  for (const t of ['começa com a tela preta', 'termina com a tela preta', 'parada por 6,5 s', '-20,0 LUFS', 'estourando']) assert.ok(ruim.includes(t), t);
  // parado até o fim: o ffmpeg só escreve o começo
  assert.deepStrictEqual(f.lerParados('freeze_start: 1\nfreeze_duration: 5.5\nfreeze_end: 6.5\nfreeze_start: 20', 27), [{ inicio: 1, duracao: 5.5 }, { inicio: 20, duracao: 7 }]);
  assert.deepStrictEqual(f.lerParados('freeze_start: 24', 27), [], 'menos de 5 s não conta');
  assert.deepStrictEqual(f.avisos('/nao/existe.mp4'), []);
});
t('config.yml: tem os campos que o robô precisa', () => {
  for (const campo of ['modelo', 'pautas_por_dia', 'categorias', 'edicoes', 'duracao_min_seg', 'duracao_max_seg', 'palavras_proibidas'])
    assert.ok(cfg[campo] !== undefined, 'falta "' + campo + '" no config.yml');
  assert.ok(cfg.categorias.length >= 3, 'poucas categorias');
  assert.ok(cfg.duracao_min_seg < cfg.duracao_max_seg, 'duração mínima maior que a máxima');
});

t('config.yml: edições no formato HH:MM (10h e 19h, todo dia) e revisor com modo válido', () => {
  for (const h of cfg.edicoes) assert.match(String(h), /^\d{2}:\d{2}$/, 'horário errado: ' + h);
  assert.deepStrictEqual(require('./agenda').edicoes(cfg), ['10:00', '19:00']);
  assert.deepStrictEqual(require('./agenda').edicoes({}), ['10:00', '19:00'], 'sem a linha no config: 10h e 19h');
  assert.ok(require('./revisor').MODOS.includes(cfg.revisor), 'revisor: sozinho, sombra ou desligado');
});

t('banco de temas: o arquivo lê, as categorias batem com o config.yml e o rodízio não repete', () => {
  const pt = require('./pautas');
  const banco = pt.lerBanco();
  assert.ok(Object.keys(banco).length, 'banco_temas.yml vazio ou com erro de formato');
  for (const cat of Object.keys(banco)) assert.ok(cfg.categorias.includes(cat), 'categoria "' + cat + '" do banco_temas.yml não existe no config.yml');
  const b = { animais: ['Zebra', 'Preguiça'], comida: ['Cebola'], espaço: ['Lua'] };
  // nada usado: 1 de cada categoria, na ordem do arquivo
  assert.deepStrictEqual(pt.temasDoBanco(b, [], 2), [{ tema: 'Zebra', categoria: 'animais' }, { tema: 'Cebola', categoria: 'comida' }]);
  // animais e comida já saíram: começa pelo espaço (mais tempo sem tema) e pega o próximo bicho; "zébra" = "Zebra"
  const reg = [{ origem: 'banco', tema: 'zébra', categoria: 'animais' }, { origem: 'banco', tema: 'Cebola', categoria: 'comida' }];
  assert.deepStrictEqual(pt.temasDoBanco(b, reg, 2), [{ tema: 'Lua', categoria: 'espaço' }, { tema: 'Preguiça', categoria: 'animais' }]);
  // tema sugerido por /tema com o mesmo nome não conta como usado do banco
  assert.strictEqual(pt.temasDoBanco(b, [{ origem: 'você', tema: 'Zebra' }], 1)[0].tema, 'Zebra');
  assert.strictEqual(pt.temasRestantes(b, reg), 2);
  assert.deepStrictEqual(pt.temasDoBanco(b, [], 0), [], 'banco_por_rodada: 0 desliga');
  assert.deepStrictEqual(pt.temasDoBanco({}, [], 2), [], 'sem banco, segue só com a IA');
});

t('banco de temas: desempenho por vídeo, cotas por categoria e conferência do que a IA propõe', () => {
  const bc = require('./banco');
  // métricas são fotos ao longo do tempo: vale o maior número de cada rede, somando as redes
  const met = [
    { video_id: 'A', rede: 'instagram', categoria: 'animais', titulo: 'Caracol', views: 50 },
    { video_id: 'A', rede: 'instagram', categoria: 'animais', titulo: 'Caracol', views: 300 },
    { video_id: 'A', rede: 'youtube', categoria: 'animais', titulo: 'Caracol', numeros: { visualizacoes: 700 } },
    { video_id: 'B', rede: 'facebook', categoria: 'espaço', titulo: 'Lua', fb_reels_total_plays: 10 },
    { video_id: 'C', rede: 'tiktok', categoria: 'espaço', titulo: 'Sol', erro: 'ainda não saiu' },
  ];
  const vids = bc.desempenhoPorVideo(met);
  assert.deepStrictEqual(vids.map(v => [v.id, v.views]), [['A', 1000], ['B', 10]]);
  // quem rende mais ganha mais; todas ganham pelo menos 1; categoria sem dado entra pela média geral; a soma bate
  const cotas = bc.cotasPorCategoria(vids, ['animais', 'espaço', 'comida'], 12);
  assert.strictEqual(Object.values(cotas).reduce((s, x) => s + x, 0), 12);
  assert.ok(cotas.animais > cotas.comida && cotas.comida > cotas.espaço && cotas.espaço >= 1, JSON.stringify(cotas));
  assert.deepStrictEqual(bc.cotasPorCategoria([], ['a', 'b'], 4), { a: 2, b: 2 }, 'sem métricas: divide igual');
  // o código confere: categoria, tamanho, repetição (com e sem acento), palavra proibida e cota
  const aceitos = bc.filtrarNovos([
    { categoria: 'animais', tema: 'Por que o tatu vira uma bola' },
    { categoria: 'animais', tema: 'Por que o tatú vira uma bola' },
    { categoria: 'animais', tema: 'O sapo que congela no inverno e volta a viver' },
    { categoria: 'animais', tema: 'Terceiro bicho que passaria da cota' },
    { categoria: 'futebol', tema: 'Categoria que não existe no canal' },
    { categoria: 'comida', tema: 'curto' },
    { categoria: 'comida', tema: 'Comida que cura a gripe em um dia' },
    { categoria: 'comida', tema: 'Por que a zebra tem listras' },
  ], { categorias: ['animais', 'comida'], cotas: { animais: 2, comida: 5 }, jaExistem: ['Por que a zebra tem listras'], proibidas: ['cura'] });
  assert.deepStrictEqual(aceitos.map(x => x.tema), ['Por que o tatu vira uma bola', 'O sapo que congela no inverno e volta a viver']);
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

t('Telegram: campo vazio não vai no envio de arquivo (vídeo aprovado pelo editor ia com botões "undefined", 11/12)', () => {
  const campos = c.camposDoFormulario({ caption: 'oi', duration: 48, reply_markup: undefined, thumb: null,
    teclado: { inline_keyboard: [[{ text: 'ok', callback_data: 'x' }]] } });
  assert.deepStrictEqual(campos.map(x => x[0]), ['caption', 'duration', 'teclado']);
  assert.strictEqual(campos[1][1], '48');
  assert.ok(!campos.some(([, v]) => v === 'undefined' || v === 'null'));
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

t('checagem: fonte única confiável aprova (28/12/2026); site comum sozinho não; veto da IA vale', () => {
  const ok = r.aplicarRegras(copia({ veredito: 'PASSA', afirmacoes: [{ texto: 'nove cérebros', status: 'FONTE ÚNICA', fontes: [4] }] }), fontesTeste);
  assert.strictEqual(ok.veredito, 'PASSA'); assert.strictEqual(ok.afirmacoes[0].fonte_unica_confiavel, 'nationalgeographic.com');
  const comum = r.aplicarRegras(copia({ veredito: 'PASSA', afirmacoes: [{ texto: 'x', status: 'CONFIRMADO', fontes: [1] }] }), fontesTeste);
  assert.strictEqual(comum.veredito, 'NÃO PUBLICAR');
  assert.strictEqual(r.aplicarRegras(copia({ veredito: 'PASSA', afirmacoes: [{ texto: 'x', status: 'CONFIRMADO', fontes: [1] }] }), fontesTeste, ['globo.com']).veredito, 'PASSA', 'nome a mais no config.yml vale');
  assert.strictEqual(r.aplicarRegras(copia({ veredito: 'NÃO PUBLICAR', afirmacoes: [{ texto: 'x', status: 'CONFIRMADO', fontes: [4] }] }), fontesTeste).veredito, 'NÃO PUBLICAR');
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
  fechamento_fala: 'Qual bicho você acha que tem mais?', titulo: 'O polvo tem três corações', descricao: 'O polvo tem três corações e sangue azul.',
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
  assert.ok(alertas.includes('duração'), alertas);   // roteiro curto demais para o mínimo de 20 s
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
  assert.ok(d.includes('Fatos checados antes da publicação.') && !/feito com IA/i.test(d));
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

t('pauta sob encomenda: /pauta lido, pedido limpo e cortado no limite', () => {
  const e = require('./encomenda');
  assert.deepStrictEqual(k.lerComando('/pauta o coração\ndo polvo'), { comando: 'pauta', resto: 'o coração\ndo polvo' });
  assert.strictEqual(e.limparPedido('  o coração\n\n  do polvo '), 'o coração do polvo');
  assert.strictEqual(e.limparPedido(''), '');
  assert.strictEqual(e.limparPedido(undefined), '');
  assert.strictEqual(e.limparPedido('x'.repeat(5000)).length, e.LIMITE);
  assert.ok(fs.readFileSync(path.join(__dirname, 'cliques.js'), 'utf8').includes("'/pauta <assunto>"), 'falta /pauta no /ajuda');
});

t('pauta sob encomenda: não conta como "pautas do dia" (a rodada das 6h07 continua rodando)', () => {
  const pt = require('./pautas');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sabia-'));
  const antes = c.ARQ.pautas;
  c.ARQ.pautas = dir;
  try {
    const dia = new Date('2026-12-03T15:00:00Z');
    assert.strictEqual(pt.jaTemPautasDoDia(dia), false);
    c.salvarJson(path.join(dir, 'S261203-1.json'), { id: 'S261203-1', encomenda: { pedido: 'x' } });
    assert.strictEqual(pt.jaTemPautasDoDia(dia), false);
    assert.strictEqual(pt.proximoNumero(dia), 2);   // mas o número não repete
    c.salvarJson(path.join(dir, 'S261203-2.json'), { id: 'S261203-2' });
    assert.strictEqual(pt.jaTemPautasDoDia(dia), true);
  } finally { c.ARQ.pautas = antes; fs.rmSync(dir, { recursive: true, force: true }); }
});

t('imagem do gancho: se a descrição esquecer o assunto, o código põe na frente', () => {
  assert.ok(r.promptGancho({ assunto_visual: 'a microwave oven', gancho_imagem_prompt: 'a vintage lab in 1945' }).startsWith('Close-up of a microwave oven'));
  assert.strictEqual(r.promptGancho({ assunto_visual: 'a microwave oven', gancho_imagem_prompt: 'a shiny microwave oven glowing' }), 'a shiny microwave oven glowing');
  assert.ok(r.promptGancho({ cenas: [{ imagem_prompt: 'an octopus' }] }).includes('octopus'));   // pauta antiga
});

t('imagem das cenas: bicho genérico ganha o nome do assunto (04/12: cavalo num vídeo de cabras)', () => {
  const k = { assunto_visual: 'a goat with horizontal pupils' };
  const vago = 'An outdoor landscape view representing a very wide field of vision around a grazing animal';
  assert.ok(r.promptCena(k, vago).includes('The animal in this image is a goat with horizontal pupils'));
  // já cita o assunto, ou não fala de bicho nenhum: fica como está
  assert.strictEqual(r.promptCena(k, 'A goat grazing in a meadow'), 'A goat grazing in a meadow');
  assert.strictEqual(r.promptCena(k, 'A wide green meadow at sunrise'), 'A wide green meadow at sunrise');
  assert.strictEqual(r.promptCena({}, 'a creature in the dark'), 'a creature in the dark');   // pauta sem assunto_visual
});

t('conferência da imagem: só aprova quando a IA diz "aprovada" com todas as letras', () => {
  const im = require('./imagens');
  assert.deepStrictEqual(im.lerVeredito({ aprovada: true, problemas: [] }), { aprovada: true, problemas: [], busca: '' });
  assert.deepStrictEqual(im.lerVeredito({ aprovada: false, problemas: ['cabra com duas cabeças'] }).problemas, ['cabra com duas cabeças']);
  assert.strictEqual(im.lerVeredito({ aprovada: false, problemas: [] }).problemas.length, 1);   // reprovou sem dizer por quê
  assert.strictEqual(im.lerVeredito(null).aprovada, false);
  assert.strictEqual(im.lerVeredito({ aprovada: 'sim' }).aprovada, false);
  assert.ok(im.ESTILO.includes('single head'), 'o estilo pede anatomia normal');
  // 10/12: citar "animals" no estilo fazia o FLUX pôr bicho em toda cena (lua com peixes) → refazer e cota esgotada
  assert.ok(!/animal/i.test(im.ESTILO + im.REFORCO), 'estilo e reforço não podem citar animais');
  assert.strictEqual(im.lerVeredito({ aprovada: false, problemas: ['x'], busca_foto: ' goat! ' }).busca, 'goat');
});

t('fotos de banco: só domínio público, sem conteúdo adulto, formato comum e tamanho bom', () => {
  const im = require('./imagens');
  const boa = { url: 'https://x/a.jpg', license: 'cc0', filetype: 'jpg', width: 1200, height: 900 };
  const lista = [boa,
    Object.assign({}, boa, { license: 'by' }),             // pede crédito: fora
    Object.assign({}, boa, { mature: true }),
    Object.assign({}, boa, { filetype: 'gif', url: 'https://x/a.gif' }),
    Object.assign({}, boa, { width: 400 }),
    { url: 'https://x/b.png', license: 'PDM' }];            // sem tamanho informado e tipo pela extensão: serve
  assert.deepStrictEqual(im.filtrarFotos(lista).map(f => f.url), ['https://x/a.jpg', 'https://x/b.png']);
});

t('revisor: descrições de imagem reescritas entram no roteiro (só cena que existe)', () => {
  const k = { gancho_imagem_prompt: 'old', cenas: [{ imagem_prompt: 'a grazing animal' }, { imagem_prompt: 'two goats' }] };
  const trocadas = r.aplicarImagensCorrigidas(k, [
    { cena: 1, imagem_prompt: 'A single goat grazing in a meadow' },
    { cena: 0, imagem_prompt: 'Close-up of a goat eye with a horizontal pupil' },
    { cena: 9, imagem_prompt: 'cena que não existe aqui' }, { cena: 2, imagem_prompt: '' }]);
  assert.deepStrictEqual(trocadas, ['cena 1', 'gancho']);
  assert.strictEqual(k.cenas[0].imagem_prompt, 'A single goat grazing in a meadow');
  assert.strictEqual(k.cenas[1].imagem_prompt, 'two goats');
  assert.deepStrictEqual(r.aplicarImagensCorrigidas(k, undefined), []);
});

// ================================================================== Etapa 4: visual
const v = require('./visual');
t('visual: telas têm o texto, a imagem e o polvo certo; texto perigoso é neutralizado', () => {
  const g = v.htmlTela('gancho', { tela: 'Polvo tem 3 corações', legenda: 'tem <script>', imagem: '/tmp/x.jpg' });
  assert.ok(g.includes('polvo-surpreso.png') && /x.jpg/.test(g));
  assert.ok(g.includes('<b class="am">3 </b>') || g.includes('<b class="am">3</b>'), 'número deveria ficar em amarelo');
  assert.ok(!g.includes('<script>tem') && g.includes('&lt;script&gt;'));
  assert.ok(v.htmlTela('cena', { tela: 'x', imagem: '/tmp/x.jpg' }).includes('polvo-curioso.png'));
  assert.ok(v.htmlTela('fechamento', {}).includes('polvo-rindo.png'));
  const fs2 = require('fs');
  for (const a of ['marca/polvo-surpreso.png', 'marca/polvo-curioso.png', 'marca/polvo-rindo.png', 'marca/logo-texto.png', 'fontes/fredoka-latin-700-normal.woff2'])
    assert.ok(fs2.existsSync(path.join(__dirname, '..', 'assets', a)), 'falta assets/' + a);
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

t('produção: roteiro vira frases (áudio) e segmentos (legendas) com zoom contínuo', () => {
  const frases = pr.montarFrases(roteiroBom);
  assert.strictEqual(frases[0].tipo, 'gancho');
  assert.strictEqual(frases[frases.length - 1].tipo, 'fechamento');
  assert.ok(frases.filter(f => f.tipo === 'cena').length >= 3);
  frases.forEach(f => { f.duracao = 2; });
  const segs = pr.calcularZoom(pr.montarSegmentos(frases));
  assert.ok(segs.length >= frases.length);
  // dentro da mesma cena o zoom é contínuo: onde um termina, o outro começa
  for (let i = 1; i < segs.length; i++) if (segs[i].cena === segs[i - 1].cena)
    assert.ok(Math.abs(segs[i].zoomInicio - segs[i - 1].zoomFim) < 0.001, 'zoom pula entre segmentos');
  for (const s2 of segs) { assert.ok(s2.zoomInicio >= 0 && s2.zoomInicio <= 1 && s2.zoomFim >= 0 && s2.zoomFim <= 1); }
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

t('lote: casa os vídeos aprovados com dia e horário (10h e 19h, duas por dia)', () => {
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
  assert.deepStrictEqual(fila.map(f => f.hora), ['10:00', '19:00', '10:00']);
  assert.deepStrictEqual(fila.map(f => lt.dataBr(f.data)), ['23/11/2026', '23/11/2026', '24/11/2026']);
  assert.deepStrictEqual(fila.map(f => f.posicao), [1, 2, 3]);
  assert.strictEqual(fila[0].arquivo, '1-seg-10h00-titulo-numero-1.mp4');
  const msg = lt.mensagemDoVideo(fila[0]);
  assert.ok(msg.includes('23/11/2026') && msg.includes('10:00') && msg.includes('TÍTULO DO YOUTUBE') && msg.includes('Buffer') && msg.includes('TikTok'));
});

t('lote: nome de arquivo sem acento nem espaço', () => {
  const nome = lt.nomeArquivo(1, { semana: 1 }, '12:00', 'Você sabia? O polvo é incrível!');
  assert.match(nome, /^1-seg-12h00-[a-z0-9-]+\.mp4$/);
});

t('alertas da noite: sem problema não manda nada; token, permissão, produção travada e agenda vazia avisam', () => {
  const agora = new Date('2026-12-07T23:00:00Z');
  const pronto = Object.assign(pautaTeste(), { id: 'S261201-1', status: 'video_aprovado', video: { duracao: 30, aprovado_em: '2026-12-01T10:00:00Z' } });
  assert.deepStrictEqual(rt.alertas([pronto], cfg, {}, { valido: true, nunca: true }, agora), []);   // tudo certo: silêncio
  const travada = Object.assign(pautaTeste(), { id: 'S261207-1', status: 'aprovada', aprovada_em: '2026-12-07T12:00:00Z' });
  const l = rt.alertas([pronto, travada], cfg, { falta_permissao: true }, { valido: false, erro: 'Session has expired' }, agora);
  assert.strictEqual(l.length, 3, l.join('\n'));
  assert.ok(/META_TOKEN inválido/.test(l[0]) && /instagram_manage_insights/.test(l[1]) && /S261207-1/.test(l[2]));
  assert.ok(/VENCE/.test(rt.alertas([pronto], cfg, {}, { valido: true, nunca: false, vence_em: '2026-12-20T00:00:00Z' }, agora)[0]));
  // nada agendado e nada no estoque
  assert.ok(/estoque está vazio/.test(rt.alertas([], cfg, {}, null, agora)[0]));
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

t('imagens: usa a conta só do Sabia quando os 2 segredos novos existem; senão, a antiga (07/12)', () => {
  const im = require('./imagens');
  const nova = im.contaImagens({ CF_IMAGENS_ACCOUNT_ID: 'contaNova', CF_IMAGENS_TOKEN: 'tokNovo', CF_ACCOUNT_ID: 'velha', CF_API_TOKEN: 'tokVelho' });
  assert.strictEqual(nova.conta, 'contaNova'); assert.strictEqual(nova.token, 'tokNovo');
  // só um dos dois segredos novos: não arrisca, fica na conta antiga
  const salvo = { a: process.env.CF_ACCOUNT_ID, b: process.env.CF_API_TOKEN };
  process.env.CF_ACCOUNT_ID = 'velha'; process.env.CF_API_TOKEN = 'tokVelho';
  try {
    const velha = im.contaImagens({ CF_IMAGENS_ACCOUNT_ID: 'contaNova' });
    assert.strictEqual(velha.conta, 'velha'); assert.strictEqual(velha.token, 'tokVelho');
  } finally {
    if (salvo.a === undefined) delete process.env.CF_ACCOUNT_ID; else process.env.CF_ACCOUNT_ID = salvo.a;
    if (salvo.b === undefined) delete process.env.CF_API_TOKEN; else process.env.CF_API_TOKEN = salvo.b;
  }
});

t('estoque cheio: não produz mais vídeo; refazer continua (08/12)', () => {
  const pr = require('./producao');
  const pronto = id => ({ id, status: 'video_aprovado', video: { duracao: 30 } });
  const esperando = { id: 'S261208-1', status: 'aprovada' };
  const refazendo = { id: 'S261208-2', status: 'aprovada', revisor_video: { refeitos: 1 } };
  const cfgE = { estoque_max: 2, agenda_min_seg: 10 };
  assert.deepStrictEqual(pr.filaDeProducao([pronto('a'), esperando], cfgE).map(p => p.id), ['S261208-1']);
  assert.deepStrictEqual(pr.filaDeProducao([pronto('a'), pronto('b'), esperando, refazendo], cfgE).map(p => p.id), ['S261208-2']);
  // curto não entra na agenda, então não conta como estoque
  const curto = Object.assign(pronto('c'), { video: { duracao: 5 } });
  assert.deepStrictEqual(pr.filaDeProducao([pronto('a'), curto, esperando], cfgE).map(p => p.id), ['S261208-1']);
  // sem config ou estoque_max 0: sem limite
  assert.strictEqual(pr.filaDeProducao([pronto('a'), pronto('b'), esperando]).length, 1);
  assert.strictEqual(pr.filaDeProducao([pronto('a'), pronto('b'), esperando], { estoque_max: 0 }).length, 1);
});

t('produção que falhou: sem aviso, tenta de novo depois e, na 3ª falha, guarda a pauta (08/12)', () => {
  const pr = require('./producao');
  const p = { id: 'S261208-3', status: 'aprovada' };
  const agora = new Date('2026-12-08T12:00:00Z');
  const cfgF = { falhas_producao_max: 3, espera_falha_horas: 1 };
  assert.deepStrictEqual(pr.registrarFalha(p, new Error('Cloudflare: HTTP 500'), cfgF, agora), { desistiu: false });
  assert.strictEqual(p.proxima_tentativa, '2026-12-08T13:00:00.000Z');
  assert.ok(!pr.precisaVideo(p, Date.parse('2026-12-08T12:30:00Z')), 'espera antes de tentar de novo');
  assert.ok(pr.precisaVideo(p, Date.parse('2026-12-08T13:01:00Z')));
  pr.registrarFalha(p, new Error('x'), cfgF, agora);
  assert.deepStrictEqual(pr.registrarFalha(p, new Error('y'), cfgF, agora), { desistiu: true });
  assert.strictEqual(p.status, 'guardada');
  assert.strictEqual(p.falhas_producao, 3);
  assert.ok(!pr.precisaVideo(p));
});

t('cota de imagens esgotada: produção espera algumas horas e avisa uma vez só (07/12)', () => {
  const pr = require('./producao');
  // reconhece o erro da Cloudflare
  assert.ok(pr.ehFaltaDeCota(new Error('Cloudflare: HTTP 429 {"errors":[...]} → acabou a cota')));
  assert.ok(!pr.ehFaltaDeCota(new Error('Cloudflare: HTTP 500 erro interno')));
  // a pausa vale por N horas a partir da última falta de cota
  const est = { esgotada_em: '2026-12-07T00:35:00Z', avisado_em: '2026-12-07T00:35:00Z' };
  assert.ok(pr.pausaDaCota(est, Date.parse('2026-12-07T03:00:00Z'), 4), 'deveria estar em espera');
  assert.strictEqual(pr.pausaDaCota(est, Date.parse('2026-12-07T05:00:00Z'), 4), null);
  assert.strictEqual(pr.pausaDaCota(null, Date.now(), 4), null);
  // 1ª falta: avisa. Nova tentativa 4 h depois, ainda sem cota: não repete o aviso
  const a = pr.marcarCota(null, '2026-12-07T00:35:00Z');
  assert.ok(a.avisar);
  const b = pr.marcarCota(a.novo, '2026-12-07T04:40:00Z');
  assert.ok(!b.avisar);
  assert.strictEqual(b.novo.esgotada_em, '2026-12-07T04:40:00Z');
  assert.strictEqual(b.novo.avisado_em, '2026-12-07T00:35:00Z');
  // mais de 24 h sem cota: avisa de novo
  assert.ok(pr.marcarCota(b.novo, '2026-12-08T01:00:00Z').avisar);
});

t('alertas da noite: avisa quando uma pauta aprovada ficou sem vídeo', () => {
  const travada = Object.assign(pautaTeste(), { id: 'S261115-4', status: 'aprovada', aprovada_em: '2026-11-18T10:00:00Z' });
  assert.ok(rt.alertas([travada], cfg, {}, null, new Date('2026-11-18T23:00:00Z')).join(' ').includes('S261115-4'));
  const recente = Object.assign(pautaTeste(), { id: 'S261118-1', status: 'aprovada', aprovada_em: '2026-11-18T22:00:00Z' });
  assert.ok(!rt.alertas([recente], cfg, {}, null, new Date('2026-11-18T23:00:00Z')).join(' ').includes('sem vídeo'));
  // estoque cheio (16/12): a pauta espera de propósito, não é produção travada
  const pronto = id => ({ id, status: 'video_aprovado', video: { duracao: 30 } });
  const cfgE = Object.assign({}, cfg, { estoque_max: 2, agenda_min_seg: 10 });
  assert.ok(!rt.alertas([pronto('a'), pronto('b'), travada], cfgE, {}, null, new Date('2026-11-18T23:00:00Z')).join(' ').includes('sem vídeo'));
  assert.ok(rt.alertas([pronto('a'), travada], cfgE, {}, null, new Date('2026-11-18T23:00:00Z')).join(' ').includes('S261115-4'));
  // esperando a nova tentativa depois de uma falha: também não é travada
  const esperando = Object.assign({}, travada, { proxima_tentativa: new Date(Date.now() + 3600000).toISOString() });
  assert.ok(!rt.alertas([esperando], cfg, {}, null, new Date('2026-11-18T23:00:00Z')).join(' ').includes('sem vídeo'));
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

// ================================================================== agenda e publicação (Instagram + Facebook)
const agd = require('./agenda');
t('voz: o corte entre as falas cai na pausa de verdade, não na pausinha da vírgula [motor]', () => {
  const corta = require('./voz').escolherCortes;
  const sil = [[3.3, 5.36], [5.6, 5.75], [6.72, 7.06], [9.44, 11.49], [12.43, 13.63], [15.65, 17.87]].map(([inicio, fim]) => ({ inicio, fim }));
  assert.deepStrictEqual(corta(sil, 21.7, [64, 63, 65, 76]), [4.33, 10.465, 16.76]);
  assert.deepStrictEqual(corta([{ inicio: 31, fim: 31.2 }, { inicio: 35.8, fim: 36.6 }], 58, [50, 50]), [31.1], 'não salta para uma pausa longe');
});

t('legenda: cada palavra acende na hora em que é dita [motor]', () => {
  const { acertar } = require('./palavras');
  const h = [['Não', 0.2, 0.4], ['importa,', 0.4, 1], ['Marcos!', 1.6, 2]].map(([p, ini, fim]) => ({ p, ini, fim }));
  const s = acertar([{ legenda: 'Não importa,', duracao: 1 }, { legenda: 'Marcos!', duracao: 1.5 }], h, 2.5);
  assert.deepStrictEqual(s.map(x => Number(x.duracao.toFixed(3))), [1.6, 0.9], 'a 2ª legenda entra com a palavra dela');
  assert.deepStrictEqual(s[0].palavras, [{ p: 'Não', inicio: 0.2, fim: 0.4 }, { p: 'importa,', inicio: 0.4, fim: 1.6 }]);
  const k = acertar([0, 1, 2].map(ativa => ({ legenda: 'Não importa, Marcos!', ativa, duracao: 1 })), h, 2.5);
  assert.deepStrictEqual(k.map(x => Number(x.duracao.toFixed(3))), [0.4, 1.2, 0.9], 'karaokê: um trecho por palavra');
  assert.strictEqual(acertar([{ legenda: 'outro texto bem maior', duracao: 1 }], h, 2.5)[0].duracao, 1, 'texto que não bate: não mexe');
});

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

t('agenda: "próximo horário do canal" segue as edições 10h/19h e pula o que já está agendado (folga de 3 h)', () => {
  const agora = new Date('2026-11-20T15:30:00Z');   // sexta 12h30: o 10h de sexta já passou
  const sex = agd.proximoLivre(cfg, [], agora);
  assert.strictEqual(sex, '2026-11-20T22:00:00.000Z');                 // sexta 19h
  assert.strictEqual(agd.proximoLivre(cfg, [sex], agora), '2026-11-21T13:00:00.000Z');   // sábado 10h
  // agendado à mão sábado 12h: segura o 10h de sábado (menos de 3 h), não o 19h
  assert.strictEqual(agd.proximoLivre(cfg, [sex, '2026-11-21T15:00:00.000Z'], agora), '2026-11-21T22:00:00.000Z');
  assert.strictEqual(agd.quandoHora(12, agora), '2026-11-21T15:00:00.000Z');
  assert.strictEqual(agd.quandoHora(19, agora), '2026-11-20T22:00:00.000Z');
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
  assert.strictEqual(semVideo.agendado, '2026-11-20T22:00:00.000Z');   // sexta 19h (edições 10h e 19h)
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
  const leg = meta.legendaDaPauta(p);
  const site = r.fontesUsadas(p.checagem, p.fontes)[0].dominio;
  assert.ok(leg.startsWith(p.roteiro.titulo) && leg.includes('Fatos checados antes da publicação.') && !/feito com IA/i.test(leg) && leg.includes(site) && leg.length <= 2200);
  assert.ok(meta.mesmaLegenda('a  b\nc', 'a b c') && !meta.mesmaLegenda('', ''));
});

t('legenda por rede: nome do site no Instagram/TikTok, link completo no YouTube, sem título repetido', () => {
  const p = { roteiro: { titulo: 'Por que o sol faz espirrar?', descricao: 'Até 1 em cada 3 pessoas espirra ao ver o sol.',
    pergunta: 'Você espirra no sol? 👇', hashtags: ['#espirro', 'genética', 'curiosidades', 'corpo humano', 'extra', 'SabiaNao'] },
    checagem: { afirmacoes: [{ status: 'CONFIRMADO', fontes: [1, 2, 3] }] },
    fontes: [{ n: 1, dominio: 'blog.lifedna.com', url: 'https://blog.lifedna.com/a' }, { n: 2, dominio: 'lifedna.com', url: 'https://lifedna.com/a' },
      { n: 3, dominio: 'www.nature.com', url: 'https://www.nature.com/<x>' }] };
  const ig = r.legendaRede(p, 'instagram'), yt = r.legendaRede(p, 'youtube'), tt = r.legendaRede(p, 'tiktok');
  assert.ok(ig.startsWith(p.roteiro.titulo) && tt.startsWith(p.roteiro.titulo) && !yt.includes(p.roteiro.titulo));
  assert.ok(ig.includes('Fontes: blog.lifedna.com, nature.com') && !ig.includes('https://'));
  assert.ok(yt.includes('https://blog.lifedna.com/a') && !yt.includes('https://lifedna.com/a') && !/[<>]/.test(yt));
  for (const l of [ig, yt, tt]) assert.ok(l.includes(r.AVISO_FATOS) && !/feito com IA/i.test(l) && l.includes('Você espirra no sol?'));
  assert.deepStrictEqual(r.hashtagsFinais(p.roteiro.hashtags), ['#espirro', '#genética', '#curiosidades', '#corpohumano', '#SabiaNao']);
  assert.deepStrictEqual(r.hashtagsFinais(['polvo']), ['#polvo', '#sabianao']);
  // pauta antiga sem checagem guardada: continua funcionando
  const antiga = r.legendaRede({ roteiro: { titulo: 'T', descricao_final: 'D' } }, 'facebook');
  assert.strictEqual(antiga, 'T\n\nD');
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
  // sem categoria o YouTube recusa o post: padrão 27 (Educação); o config.yml pode trocar
  assert.strictEqual(agora.metadata.youtube.categoryId, '27');
  assert.strictEqual(b.montarEntrada({ servico: 'youtube', titulo: 'a <b>', categoria: 28 }).metadata.youtube.categoryId, '28');
  assert.strictEqual(b.montarEntrada({ servico: 'youtube', titulo: 'a <b>' }).metadata.youtube.title, 'a b');
  assert.ok(/^\d+$/.test(String(cfg.youtube_categoria)), 'config.yml precisa de youtube_categoria (número)');
  assert.deepStrictEqual(b.redesAutomaticas({ buffer_auto: { tiktok: '', youtube: ' canal ' } }), [{ servico: 'youtube', nome: 'canal' }]);
  assert.deepStrictEqual(b.redesAutomaticas({}), []);
  const p = Object.assign(pautaTeste(), { id: 'S261120-1' });
  const txt = k.textoBuffer(p, null, ['tiktok']);
  assert.ok(txt.includes('(TikTok)') && !txt.includes('YouTube'));
});

t('métricas: só posts dos últimos 30 dias; tenta uma por uma quando a Meta recusa; resumo legível', () => {
  const m = require('./metricas');
  const agora = new Date('2026-11-25T23:00:00Z');
  const pautas = [
    { id: 'A', redes: { instagram: { id: '1', quando: '2026-11-25T15:00:00+0000' }, facebook: { id: '2', quando: '2026-11-25T15:01:00Z' } } },
    { id: 'B', redes: { instagram: { id: '3', quando: '2026-10-01T15:00:00Z' } } },   // velho demais
    { id: 'C' },                                                                          // não publicado
  ];
  const itens = m.paraColetar(pautas, agora);
  assert.deepStrictEqual(itens.map(i => i.pauta.id + i.rede + i.horas), ['Ainstagram8', 'Afacebook8']);
  const v = {}; m.juntar({ data: [{ name: 'views', values: [{ value: 120 }] }, { name: 'reach', total_value: { value: 90 } }] }, v);
  assert.deepStrictEqual(v, { views: 120, reach: 90 });
  const reg = m.registro(itens[0], v, agora);
  assert.ok(reg.video_id === 'A' && reg.rede === 'instagram' && reg.views === 120 && 'modelo' in reg && 'serie' in reg);
  assert.ok(m.semPermissao([{ metrica: 'views', erro: 'x', codigo: 10 }]) && !m.semPermissao([]));
  const txt = m.textoResumo([reg, Object.assign({}, reg, { rede: 'facebook', fb_reels_total_plays: 40, post_video_avg_time_watched: 7400 })]);
  assert.ok(txt.includes('IG 120 views') && txt.includes('FB 40 plays') && txt.includes('7,4 s'));
  assert.strictEqual(m.textoResumo([]), '');
});

t('métricas: TikTok e YouTube pelo Buffer (04/12) — só posts que já saíram; nomes do Buffer viram os da central', () => {
  const m = require('./metricas');
  const agora = new Date('2026-12-04T23:00:00Z');
  const pautas = [
    { id: 'A', buffer_auto: { tiktok: { id: 'b1', quando: '2026-12-03T22:00:00.000Z' }, youtube: { id: 'b2', quando: null, criado_em: '2026-12-04T12:00:00Z' } } },
    { id: 'B', buffer_auto: { tiktok: { id: 'b3', quando: '2026-12-05T15:00:00.000Z' } } },   // ainda vai sair
    { id: 'C', buffer_auto: { youtube: { id: 'b4', quando: '2026-10-01T15:00:00Z' } } },      // velho demais
    { id: 'D', buffer_auto: { tiktok: { erro: 'falhou' } } },                                  // não foi agendado
  ];
  assert.deepStrictEqual(m.paraColetarBuffer(pautas, agora).map(i => i.pauta.id + i.rede + i.horas), ['Atiktok25', 'Ayoutube11']);
  // nomes reais devolvidos pelo Buffer (vistos no Giro 60 em 04/12/2026)
  const r = m.numerosBuffer([{ name: 'Reactions', value: 3 }, { name: 'Comments', value: 1 }, { name: 'Video Views', value: 142 },
    { name: 'Shares', value: 2 }, { name: 'Reach', value: 90 }, { name: 'Avg. Watch Time (sec)', value: 12.34 }, { name: 'Eng. Rate', value: 2.8 }]);
  assert.deepStrictEqual(r.numeros, { visualizacoes: 142, alcance: 90, curtidas: 3, comentarios: 1, compartilhamentos: 2, tempo_medio_s: 12.3 });
  assert.strictEqual(r.bruto['Eng. Rate'], 2.8);
  // o resumo do Telegram continua só com Instagram/Facebook e ignora linhas de erro
  assert.strictEqual(m.textoResumo([{ video_id: 'A', rede: 'tiktok', idade_horas: 1, numeros: {} }, { video_id: 'A', rede: 'instagram', erro: 'x' }]), '');
});

// ================================================================== seguidores (04/12)
const sg = require('./seguidores');
t('métricas: Facebook ganha curtidas, comentários e compartilhamentos (05/12)', () => {
  const m = require('./metricas');
  assert.ok(m.FB_METRICAS.includes('post_video_likes_by_reaction_type') && m.FB_METRICAS.includes('post_video_social_actions'));
  assert.deepStrictEqual(m.facebookSociais({ post_video_likes_by_reaction_type: { REACTION_LIKE: 3, REACTION_LOVE: 1 },
    post_video_social_actions: { SHARE: 2, COMMENT: 5 } }), { likes: 4, comments: 5, shares: 2 });
  assert.deepStrictEqual(m.facebookSociais({ post_video_social_actions: {} }), { comments: 0, shares: 0 }, '{} = ninguém comentou');
  assert.deepStrictEqual(m.facebookSociais({ blue_reels_play_count: 4 }), {}, 'sem as métricas, não inventa zero');
});

t('YouTube direto (05/12): acha o vídeo pelo horário e traduz os números', () => {
  const y = require('./youtube');
  const videos = [{ id: 'v1', publicado: '2026-12-04T15:31:10Z' }, { id: 'v2', publicado: '2026-12-04T22:00:05Z' }];
  assert.strictEqual(y.escolherVideo(videos, '2026-12-04T15:30:00.000Z').id, 'v1');
  assert.strictEqual(y.escolherVideo(videos, '2026-12-04T21:00:00.000Z').id, 'v2');
  assert.strictEqual(y.escolherVideo(videos, '2026-12-05T09:00:00.000Z'), null, 'longe demais: não chuta');
  assert.strictEqual(y.escolherVideo(videos, null), null);
  assert.deepStrictEqual(y.numerosYoutube({ viewCount: '73', likeCount: '2', commentCount: '0', favoriteCount: '0' }),
    { visualizacoes: 73, curtidas: 2, comentarios: 0 });
  assert.deepStrictEqual(y.numerosYoutube({ viewCount: '5' }), { visualizacoes: 5 }, 'curtidas escondidas: não inventa zero');
  assert.strictEqual(typeof sg.idCanalYoutube, 'function');
});

t('seguidores: dia de Brasília, não grava duas vezes no mesmo dia, só aceita número de verdade', () => {
  assert.strictEqual(sg.diaBR(new Date('2026-12-05T01:17:00Z')), '2026-12-04', '22h17 de Brasília ainda é o dia 04');
  const linhas = [{ dia: '2026-12-04', rede: 'instagram', n: 10 }, { dia: '2026-12-03', rede: 'facebook', n: 5 }, { dia: '2026-12-04', rede: 'youtube', erro: 'x' }];
  assert.deepStrictEqual([...sg.jaGravadas(linhas, '2026-12-04')], ['instagram']);
  assert.deepStrictEqual([sg.numero(12), sg.numero('340'), sg.numero(0), sg.numero(null), sg.numero('abc'), sg.numero(-1), sg.numero(undefined)],
    [12, 340, 0, null, null, null, null]);
});
t('seguidores: acha o canal do YouTube no Buffer pelo nome do config.yml', () => {
  const canais = [{ service: 'tiktok', name: 'canal', serviceId: 't1' }, { service: 'youtube', name: 'Outro', serviceId: 'UCa' }, { service: 'youtube', name: 'Meu canal', serviceId: 'UCb' }];
  assert.strictEqual(sg.canalYoutube(canais, 'Meu canal'), 'UCb');
  assert.strictEqual(sg.canalYoutube(canais, 'Não existe'), '', 'com 2 canais e nome errado, não chuta');
  assert.strictEqual(sg.canalYoutube([canais[1]], 'Nome velho'), 'UCa', 'com 1 canal só, usa ele');
});

t('modelos e séries: não repete modelo, número da série, título numerado, travas de fala e final', () => {
  const ps = [{ id: 'S261124-2', roteiro: { modelo: 'porque' } }, { id: 'S261124-10', roteiro: { modelo: 'mito' } },
    { id: 'S261125-1', roteiro: { modelo: 'escala' } }, { id: 'S261123-1', roteiro: {} }];
  assert.deepStrictEqual(r.modelosRecentes(ps), ['mito', 'escala']);   // "-10" vem depois de "-2"
  assert.strictEqual(r.serieDaCategoria(cfg, 'animais'), 'Arquivo Bicho');
  assert.strictEqual(r.serieDaCategoria(cfg, 'inexistente'), null);
  const outras = [{ id: 'A', roteiro: { serie: 'Arquivo Bicho' }, serie_numero: 3 }, { id: 'B', roteiro: { serie: 'Arquivo Corpo' }, serie_numero: 9 }];
  const p = { id: 'C', roteiro: { serie: 'Arquivo Bicho', titulo: 'O golfinho que não pode dormir' } };
  assert.strictEqual(r.numeroDaSerie(outras, p), 4);
  assert.strictEqual(r.numeroDaSerie(outras, { id: 'D', roteiro: { serie: 'Arquivo Cósmico' } }), 1);
  assert.strictEqual(r.numeroDaSerie(outras, { id: 'E', roteiro: {} }), null);
  assert.strictEqual(r.tituloFinal(p), 'O golfinho que não pode dormir');          // ainda sem número
  p.serie_numero = 4;
  assert.strictEqual(r.tituloFinal(p), 'O golfinho que não pode dormir | Arquivo Bicho #4');
  // travas
  const base = Object.assign(copia(roteiroBom), { modelo: 'mito', gancho_fala: 'Se um golfinho dormir, ele morre',
    gancho_tela: 'Golfinho não dorme', fechamento_fala: 'E você, sabia?' });
  base.cenas[0].fala = 'Esse indivíduo possui um cérebro adequado.';
  const al = r.travas(base, [], cfg, ['mito']).join(' | ');
  assert.ok(al.includes('repetido') && al.includes('final batido') && al.includes('"indivíduo"') && al.includes('"possui"'), al);
  assert.ok(!al.includes('gancho longo'), al);   // 7 palavras cabem em 3 s
  base.gancho_fala = 'um dois três quatro cinco seis sete oito nove';
  base.gancho_tela = base.gancho_fala;
  const al2 = r.travas(base, [], cfg).join(' | ');
  assert.ok(al2.includes('gancho longo') && al2.includes('repete a fala') && !al2.includes('repetido das'), al2);
  // etiqueta da série só aparece quando vem
  const v = require('./visual');
  assert.ok(v.htmlTela('gancho', { tela: 'x', serie: 'Arquivo Bicho #4' }).includes('ARQUIVO BICHO #4'));
  assert.ok(!v.htmlTela('gancho', { tela: 'x' }).includes('ARQUIVO'));
});

t('Meta: erro do envio do vídeo mostra o tipo do rupload (ProcessingFailedError, S261126-3 em 10/12)', () => {
  const m = require('./meta');
  const txt = m.erroDoEnvio({ debug_info: { type: 'ProcessingFailedError', message: 'Request processing failed', retriable: false } }, 400);
  assert.ok(txt.includes('Request processing failed') && txt.includes('ProcessingFailedError') && txt.includes('sem repetição') && txt.includes('HTTP 400'));
  assert.ok(m.erroDoEnvio({}, 500).includes('HTTP 500'));
  assert.strictEqual(typeof m.publicarInstagramPorLink, 'function');
  assert.strictEqual(typeof m.linkDoVideoFacebook, 'function');
});

t('produção publica o que passou da hora antes de produzir (post de 09/12 19h cancelado na fila)', () => {
  const yml = fs.readFileSync(path.join(__dirname, '..', '.github', 'workflows', 'producao.yml'), 'utf8');
  const pub = yml.indexOf('node robo/cliques.js --vencidos'), fila = yml.indexOf('node robo/producao.js --tem-fila');
  assert.ok(pub > 0 && pub < fila, 'o passo de publicar vencidos precisa vir antes de olhar a fila');
  assert.ok(fs.readFileSync(path.join(__dirname, 'cliques.js'), 'utf8').includes("'--vencidos'"));
});

t('Buffer: post que já saiu não é reenviado pelo 📤 (S261126-3 repetido no TikTok/YouTube em 10/12)', () => {
  const { jaSaiuNoBuffer } = require('./cliques');
  const agora = Date.parse('2026-12-10T16:00:00Z');
  assert.ok(jaSaiuNoBuffer({ id: 'x', quando: '2026-12-09T22:00:00.000Z' }, agora));
  assert.ok(jaSaiuNoBuffer({ id: 'x', quando: null }, agora));
  assert.ok(!jaSaiuNoBuffer({ id: 'x', quando: '2026-12-10T22:00:00.000Z' }, agora));
  assert.ok(!jaSaiuNoBuffer(undefined, agora));
});

t('fotos: NASA Image Library (10/12) — domínio público, sem foto de terceiros, só o que combina com o termo', () => {
  const f = require('./fotos');
  const item = (id, title, extra = {}) => ({ data: [Object.assign({ nasa_id: id, media_type: 'image', title, keywords: ['Saturn'],
    center: 'JPL', description: 'Cassini view' }, extra)], links: [{ href: 'https://images-assets.nasa.gov/image/' + id + '/' + id + '~thumb.jpg' }] });
  const json = { collection: { items: [
    item('PIA1', 'Hyperion moon of Saturn'),
    item('PIA2', 'Hyperion close-up', { description: 'Image copyright ESA' }),       // terceiros: fora
    item('PIA3', 'Mars rover'),                                                      // não combina com o termo: fora
    item('PIA4', 'Hyperion video', { media_type: 'video' }),                         // não é imagem: fora
  ] } };
  const lista = f.lerNasa(json, 'Hyperion', { licencas_foto: ['pd', 'by'] });
  assert.deepStrictEqual(lista.map(x => x.id), ['nasa:PIA1']);
  assert.ok(lista[0].url.endsWith('PIA1~large.jpg') && lista[0].miniatura.endsWith('PIA1~medium.jpg'));
  assert.strictEqual(f.tipoLicenca('pd'), 'pd');
  assert.deepStrictEqual(f.lerNasa(json, 'Hyperion', { licencas_foto: ['by'] }), [], 'sem domínio público aceito, a NASA fica de fora');
  assert.ok(f.BANCOS.nasa && f.ordemDosBancos({}).includes('nasa'));
});

t('roteiro: cena sem bicho não cita bicho nem pede montagem impossível (10/12, lua com peixes)', () => {
  const p = require('./prompts');
  assert.ok(p.ROTEIRO.includes('NENHUMA palavra de bicho') && p.ROTEIRO.includes('FOTO de verdade'));
  assert.ok(p.REVISAO.includes('montagem impossível'));
});

t('Gemini imagem (10/12): acha a imagem na resposta e reconhece PNG pelos bytes', () => {
  const im = require('./imagens');
  assert.deepStrictEqual(im.imagemDaResposta({ candidates: [{ content: { parts: [{ text: 'ok' }, { inlineData: { mimeType: 'image/png', data: 'AAA' } }] } }] }),
    { mimeType: 'image/png', data: 'AAA' });
  assert.strictEqual(im.imagemDaResposta({ candidates: [{ content: { parts: [{ text: 'sem imagem' }] } }] }), null);
  assert.strictEqual(im.mimePelosBytes(Buffer.from([0x89, 0x50, 0x4e, 0x47])), 'image/png');
  assert.strictEqual(im.mimePelosBytes(Buffer.from([0xff, 0xd8, 0xff])), 'image/jpeg');
});

t('produção: com a reserva do Gemini ligada, falta de cota da Cloudflare não pausa (10/12)', () => {
  const pr = require('./producao');
  assert.strictEqual(pr.cotaPausada(Date.now(), { imagem_reserva_modelo: 'gemini-img' }), null);
});

t('métricas: o coletor encontra a função da API da Meta (bug de 25–27/11: "meta.api is not a function")', () => {
  assert.strictEqual(typeof require('./meta').api, 'function');
});

t('publicação: horários direto no botão (10h, 19h, amanhã 10h, amanhã 19h, outro) e cancelar só quando agendado', () => {
  const agd = require('./agenda');
  const agora = '2026-11-26T21:00:00.000Z';   // quinta, 18h em Brasília
  assert.strictEqual(agd.amanhaHora(12, new Date(agora)), '2026-11-27T15:00:00.000Z');
  assert.strictEqual(agd.amanhaHora(19, new Date(agora)), '2026-11-27T22:00:00.000Z');
  // 23h30 em Brasília já é outro dia em UTC: "amanhã" continua sendo o dia seguinte em Brasília
  assert.strictEqual(agd.amanhaHora(12, new Date('2026-11-27T02:30:00.000Z')), '2026-11-27T15:00:00.000Z');
  const p = Object.assign(pautaTeste(), { status: 'video_aprovado', video: { duracao: 30 } });
  assert.strictEqual(k.aplicarAcao(p, 'a2', '18h00', agora).agenda, '2026-11-26T22:00:00.000Z');   // hoje 19h
  assert.strictEqual(k.aplicarAcao(p, 'a5', '18h00', agora).agenda, '2026-11-27T22:00:00.000Z');   // amanhã 19h
  assert.strictEqual(k.aplicarAcao(p, 'a4', '18h00', agora).agenda, '2026-11-27T13:00:00.000Z');   // amanhã 10h
  assert.strictEqual(k.aplicarAcao(p, 'a1', '18h00', agora).agenda, '2026-11-27T13:00:00.000Z');   // 10h (hoje já passou)
  assert.deepStrictEqual(k.PRONTA('S261126-1').inline_keyboard[1].map(b => b.text), ['🕙 10h', '🕖 19h']);
  // cancelar tira o vídeo da agenda automática (ele não volta sozinho)
  const cancelado = k.aplicarAcao(p, 'a0', '18h00', agora);
  assert.ok(cancelado.salvar && p.fora_da_agenda && !p.agendado);
  assert.deepStrictEqual(k.lerCallback('a5|S261126-1'), { acao: 'a5', id: 'S261126-1' });
  const sem = k.PRONTA('S261126-1').inline_keyboard.flat().map(b => b.callback_data.split('|')[0]);
  assert.deepStrictEqual(sem, ['pb', 'a1', 'a2', 'a4', 'a5', 'ah']);
  const com = k.PRONTA('S261126-1', '2026-11-27T15:00:00.000Z').inline_keyboard.flat().map(b => b.callback_data.split('|')[0]);
  assert.ok(com.includes('a0') && !sem.includes('a0') && !sem.includes('ag'));
});

t('legenda palavra por palavra: uma tela por palavra, tempos somam certo e quadros não escorregam', () => {
  const frases = pr.montarFrases(roteiroBom);
  frases.forEach(f => { f.duracao = 2.37; });
  const blocos = pr.montarSegmentos(frases);
  const palavra = pr.calcularZoom(pr.montarSegmentos(frases, true));
  const nPalavras = blocos.reduce((s, b) => s + b.legenda.trim().split(/\s+/).length, 0);
  assert.strictEqual(palavra.length, nPalavras);
  // cada trecho: ativa vai de 0 até a última palavra, com a mesma legenda
  assert.strictEqual(palavra[0].ativa, 0);
  assert.strictEqual(palavra[0].legenda, blocos[0].legenda);
  const soma = a => a.reduce((s, x) => s + x.duracao, 0);
  assert.ok(Math.abs(soma(palavra) - soma(blocos)) < 1e-6, 'a duração total mudou');
  // quadros pelo tempo acumulado: o total bate com a duração (no máximo meio quadro de diferença)
  pr.quadrosAcumulados(palavra, 30);
  const quadros = palavra.reduce((s, x) => s + x.quadros, 0);
  assert.ok(Math.abs(quadros - soma(palavra) * 30) <= 0.5, quadros + ' quadros para ' + soma(palavra) * 30);
  assert.ok(palavra.every(x => x.quadros >= 1));
  // tela: só a palavra ativa fica amarela
  const v = require('./visual');
  const h = v.htmlTela('cena', { tela: 'x', legenda: 'o polvo tem três corações', ativa: 1 });
  assert.ok(h.includes('<span class="ativa">polvo</span>') && !h.includes('<span class="ativa">tem'));
  assert.ok(!v.htmlTela('cena', { tela: 'x', legenda: 'o polvo' }).includes('class="ativa"'));
});

t('montagem animada: cenas, trechos de legenda, palavras com tempo e polvo por cena', () => {
  const an = require('./animacao');
  const frases = pr.montarFrases(roteiroBom);
  frases.forEach(f => { f.duracao = 2; });
  const segs = pr.montarSegmentos(frases, true);
  const imgs = ['g.jpg', 'c1.jpg', 'c2.jpg', 'c3.jpg'];
  const f = an.montarFilme(segs, imgs, { serie: 'Arquivo Bicho #2' });
  assert.ok(Math.abs(f.total - frases.length * 2) < 1e-6, 'o filme tem que durar o mesmo que a narração');
  assert.strictEqual(f.cenas[0].tipo, 'gancho');
  assert.strictEqual(f.cenas[0].imagem, 'g.jpg');
  assert.strictEqual(f.cenas[1].imagem, 'c1.jpg');
  assert.strictEqual(f.cenas[f.cenas.length - 1].tipo, 'fechamento');
  assert.strictEqual(f.cenas[f.cenas.length - 1].imagem, null);
  assert.strictEqual(f.cenas[0].polvo, 'surpreso');
  assert.strictEqual(f.cenas[f.cenas.length - 1].polvo, 'rindo');
  // cenas encostadas uma na outra, sem buraco
  for (let i = 1; i < f.cenas.length; i++) assert.ok(Math.abs(f.cenas[i].inicio - f.cenas[i - 1].fim) < 1e-9);
  // cada trecho tem as palavras em ordem, a primeira começando junto com o trecho
  for (const tr of f.trechos) {
    assert.strictEqual(tr.palavras[0].i, 0);
    assert.ok(Math.abs(tr.palavras[0].inicio - tr.inicio) < 1e-9);
    assert.strictEqual(tr.palavras.length, tr.legenda.trim().split(/\s+/).length);
  }
  assert.ok(an.htmlFilme(f).includes('Arquivo Bicho #2'));
});

t('montagem alternar: um vídeo no palco, o seguinte nos estilos; refazer não troca; sem cota vai no palco', () => {
  const pr = require('./producao'), alt = { montagem: 'alternar' };
  const p = (id, montagem, quando) => ({ id, video: { montagem, produzido_em: quando } });
  const nova = { id: 'S261226-1' };
  assert.strictEqual(pr.montagemDaVez(alt, nova, []), 'palco');
  assert.strictEqual(pr.montagemDaVez(alt, nova, [p('A', 'palco', '2026-12-25')]), 'animada');
  // vale a ordem de produção, não a do id
  assert.strictEqual(pr.montagemDaVez(alt, nova, [p('B', 'animada', '2026-12-25'), p('Z', 'palco', '2026-12-24')]), 'palco');
  assert.strictEqual(pr.montagemDaVez(alt, p('C', 'palco', '2026-12-25'), [p('A', 'palco', '2026-12-24')]), 'palco');
  assert.strictEqual(pr.montagemDaVez(alt, nova, [p('A', 'palco', '2026-12-25')], true), 'palco');
  assert.strictEqual(pr.montagemDaVez({ montagem: 'animada' }, nova, [], true), 'animada');
  assert.strictEqual(pr.cotaPausada(Date.now(), alt), null);
  // 16 vídeos seguidos: metade em cada montagem, nunca duas iguais em sequência
  const feitos = [];
  for (let i = 0; i < 16; i++) feitos.push(p('V' + i, pr.montagemDaVez(alt, { id: 'V' + i }, feitos), new Date(Date.UTC(2026, 11, 26 + i)).toISOString()));
  feitos.forEach((v, i) => assert.ok(!i || v.video.montagem !== feitos[i - 1].video.montagem));
});

// ================================================================== montagem palco (24/12/2026)
const PR = require('./palco-receita'), pal = require('./palco'), sin = require('./sincronia'), dir = require('./diretor');
const receitaBoa = { cenario: 'dia', elementos: [{ id: 'a', peca: 'sloth', x: 50, tam: 40 }], passagem: 'onda', mascote: { humor: 'curioso', depois: 'surpreso' } };
const palavras = (txt, passo = 0.4) => txt.split(' ').map((p, i) => ({ p, ini: i * passo, fim: (i + 1) * passo - 0.05 }));

t('palco: receita quebrada nunca derruba, e número que ninguém falou não vai para a tela', () => {
  for (const x of [null, {}, 'x', { elementos: 3 }, { elementos: [{ peca: 'blorg' }] }]) assert.ok(PR.conferirReceita(x, 'O polvo tem três corações.').problemas.length);
  assert.deepStrictEqual(PR.numerosInventados(['1815'], 'Em mil oitocentos e quinze, o vulcão'), []);
  assert.deepStrictEqual(PR.numerosInventados(['17.000 poros'], 'entre sete mil e dezessete mil.'), []);
  assert.deepStrictEqual(PR.numerosInventados(['1932'], 'Em mil oitocentos e quinze'), ['1932']);
  const r = PR.conferirReceita({ cenario: 'dia', elementos: [{ id: 'a', peca: 'sloth', x: 30, tam: 30 }, { id: 'c', especial: 'calendario', texto: '1999', x: 70, tam: 30 }] }, 'Uma vez por semana.');
  assert.strictEqual(r.receita.elementos.length, 1); assert.ok(r.problemas.some(p => /1999/.test(p)));
});
t('palco: em fala séria não entra figura alegre nem polvo rindo', () => {
  const r = PR.conferirReceita({ cenario: 'dia', elementos: [{ id: 'a', peca: 'sloth', x: 30, tam: 30 }, { id: 'b', peca: 'party-popper', x: 70, tam: 30 }], efeitos: [{ tipo: 'confete' }], mascote: { humor: 'rindo', depois: 'animado' } }, 'Uma grande parcela da mortalidade delas acontece aqui.');
  assert.deepStrictEqual(r.receita.elementos.map(e => e.peca), ['sloth']); assert.strictEqual(r.receita.efeitos.length, 0);
  assert.ok(!['rindo', 'animado'].includes(r.receita.mascote.humor) && !['rindo', 'animado'].includes(r.receita.mascote.depois));
  assert.strictEqual(PR.TOM('O polvo tem três corações.'), 'leve');
});
t('palco: fórmula do gás só aparece se a fala disser o nome dele', () => {
  const g = f => PR.conferirReceita({ cenario: 'dia', elementos: [{ id: 'g', especial: 'gas', gas: 'oxigenio', x: 50, tam: 30 }] }, f).receita.elementos[0].texto;
  assert.strictEqual(g('O oxigênio entra.'), 'O₂'); assert.strictEqual(g('Ele respira fundo.'), undefined);
});
t('palco: polvo não repete a dupla de humores nem a passagem em cenas seguidas', () => {
  const rs = Array.from({ length: 6 }, () => PR.conferirReceita(receitaBoa, 'O polvo tem três corações.').receita); dir.variar(rs, Array(6).fill('O polvo tem três corações.'));
  for (let i = 1; i < 6; i++) { assert.notStrictEqual(rs[i].passagem, rs[i - 1].passagem); assert.notStrictEqual(rs[i].mascote.depois, rs[i - 1].mascote.depois); assert.notStrictEqual(rs[i].mascote.humor, rs[i].mascote.depois); }
});
t('sincronia: a pausa cai na pontuação, as palavras vêm em ordem e cobrem a fala toda', () => {
  const h = sin.encaixar('Um ovo parece fechado, mas não é.'.split(' '), { ini: 0.2, fim: 3.2, pausas: [{ a: 1.7, b: 2.2 }] });
  assert.strictEqual(h.length, 7); assert.ok(Math.abs(h[3].fim - 1.7) < 0.01 && Math.abs(h[4].ini - 2.2) < 0.01, JSON.stringify(h));
  for (let i = 1; i < 7; i++) assert.ok(h[i].ini >= h[i - 1].fim - 0.002); assert.ok(Math.abs(h[0].ini - 0.2) < 0.01 && Math.abs(h[6].fim - 3.2) < 0.01);
  // volume: silêncio, fala, pausa, fala
  const s = sin.acharPausas([].concat(Array(20).fill(0.001), Array(60).fill(0.2), Array(30).fill(0.001), Array(60).fill(0.2), Array(10).fill(0.001)));
  assert.strictEqual(s.pausas.length, 1); assert.ok(Math.abs(s.pausas[0].a - 0.8) < 0.05 && Math.abs(s.pausas[0].b - 1.1) < 0.05);
});
t('palco: legenda tem todas as palavras, na ordem, em pedaços curtos', () => {
  const w = palavras('A casca de um ovo de galinha comum tem milhares de poros microscópicos.'), l = pal.legendas(w);
  assert.strictEqual(l.flatMap(x => x.w.map(y => y.p)).join(' '), w.map(x => x.p).join(' ')); assert.ok(l.every(x => x.w.length <= 5));
  for (let i = 1; i < l.length; i++) assert.ok(l[i].ini >= l[i - 1].fim - 1e-9);
});
t('palco: roteiro vira linha do tempo sem buraco, e "cena 2: ..." vira pedido obrigatório', () => {
  const blocos = pr.montarBlocos(roteiroBom), linha = pal.linhaDoTempo(blocos, blocos.map(() => 4), blocos.map(b => palavras(b.texto, 0.2)));
  for (let i = 1; i < linha.length; i++) assert.ok(Math.abs(linha[i].ini - linha[i - 1].ini - linha[i - 1].dur) < 1e-9);
  const pauta = { roteiro: JSON.parse(JSON.stringify(roteiroBom)) }, a = pal.roteiroDoDiretor(pauta, linha);
  assert.ok(a.cenas.every(x => !x.pedido)); pauta.video = { palco: { sugestoes: a.sugestoes } };
  require('./cliques').trocarImagem(pauta, 'cena 2: um micro-ondas antigo'); const b = pal.roteiroDoDiretor(pauta, linha);
  assert.deepStrictEqual(b.cenas.map(x => x.pedido).filter(Boolean), ['um micro-ondas antigo']);
  const cenas = pal.prepararCenas(linha, blocos.map(() => receitaBoa)); assert.ok(cenas[0].receita.primeira && cenas[cenas.length - 1].receita.ultima);
  assert.ok(pal.html(cenas, { serie: 'Arquivo Bicho #2' }).includes('Arquivo Bicho #2'));
});
t('palito: receita da IA é conferida: gente vira boneco, plaquinha só com palavra da fala, ação que não existe sai', () => {
  const pt = require('./palito'), fala = 'O vínculo com os amigos faz você bocejar mais.';
  for (const x of [null, {}, 'x', { bonecos: 3 }, { bonecos: [null] }, { bonecos: [{ acoes: 5 }], elementos: 'x' }]) assert.ok(pt.conferir(x, fala).problemas.length);
  const q = pt.conferir({ bonecos: [{ id: 'a', x: 50, rotulo: 'amigo', acoes: [{ faz: 'boceja', quando: 'bocejar' }, { faz: 'voa' }] }, { id: 'b', x: 52, rotulo: 'presidente', acoes: [{ faz: 'aponta', alvo: 'zzz' }] }],
    elementos: [{ id: 'h', peca: 'busts-in-silhouette', x: 50, tam: 40 }, { id: 'c', peca: 'brain', x: 50, tam: 40 }] }, fala, { primeira: true });
  assert.deepStrictEqual(q.receita.bonecos.map(b => b.rotulo), ['AMIGO', '']); assert.deepStrictEqual(q.receita.elementos.map(e => e.peca), ['brain']);
  assert.ok(['voa', 'presidente', 'busts'].every(x => q.problemas.some(y => y.includes(x))) && !q.receita.bonecos[1].acoes[0].alvo);
  assert.ok(Math.abs(q.receita.bonecos[0].x - q.receita.bonecos[1].x) >= 18, 'um boneco não fica em cima do outro'); assert.strictEqual(q.receita.bonecos[0].entra, 'ja_esta', 'a capa já tem alguém');
  assert.ok(pt.GENTE.test('grinning-face') && pt.GENTE.test('woman-scientist') && !pt.GENTE.test('dog-face') && !pt.GENTE.test('full-moon-face') && !pt.GENTE.test('mantelpiece-clock'));
  const s = pt.conferir({ bonecos: [{ cara: 'rindo', acoes: [{ faz: 'comemora' }, { faz: 'triste' }] }] }, 'Muitas pessoas morreram na guerra.'); assert.strictEqual(s.receita.bonecos[0].cara, 'neutro'); assert.deepStrictEqual(s.receita.bonecos[0].acoes.map(a => a.faz), ['triste']);
});
t('palito: ações na hora da palavra, objeto empurrado vai junto, e o catálogo é o mesmo que a página desenha', () => {
  const pt = require('./palito'), fala = 'Ele empurra a caixa pesada até o outro lado da sala.', w = palavras(fala), linha = [{ tipo: 'gancho', cena: -1, fala, tela: 'Força', ini: 0, dur: 4.6, palavras: w }];
  const r = pt.conferir({ bonecos: [{ id: 'a', x: 20, acoes: [{ faz: 'empurra', quando: 'empurra', alvo: 'c', para_x: 60 }] }], elementos: [{ id: 'c', peca: 'package', x: 40, tam: 20 }] }, fala, { primeira: true }).receita;
  const e = pt.preparar(linha, [r])[0].receita, a = e.bonecos[0].acoes[0], m = e.elementos[0].acoes.find(x => x.faz === 'anda');
  assert.ok(Math.abs(a.em - 0.4) < 0.15, 'na palavra "empurra"'); assert.ok(m && m.em === a.em && m.dura === a.dura && m.para_x > a.para_x); assert.ok(e.bonecos[0].acoes.length > 1, 'não fica parado depois');
  // quem cai vai para o lado vazio, e quem anda não para em cima do outro
  const g = pt.preparar(linha, [pt.conferir({ bonecos: [{ id: 'a', x: 20, acoes: [{ faz: 'anda', para_x: 72 }] }, { id: 'b', x: 72, acoes: [{ faz: 'cai' }] }] }, fala, { primeira: true }).receita])[0].receita.bonecos;
  assert.ok(g[0].acoes[0].para_x <= 56); assert.strictEqual(g[1].acoes[0].lado, -1); assert.strictEqual(pt.preparar(linha, [pt.conferir({ bonecos: [{ id: 'a', x: 40, acoes: [{ faz: 'pensa' }] }, { id: 'b', x: 62, acoes: [{ faz: 'cai' }] }] }, fala).receita])[0].receita.bonecos[1].acoes[0].lado, 1);
  const win = { PALCO: { CEN: {} }, PALCO_MASCOTES: { polvo: {} } }; new Function('window', fs.readFileSync(path.join(__dirname, 'palito-kit.js'), 'utf8'))(win);
  assert.deepStrictEqual(win.PALITO.ACOES.slice().sort(), pt.ACOES.slice().sort()); assert.deepStrictEqual(win.PALITO.ACESSORIOS.slice().sort(), pt.ACESSORIOS.slice().sort()); assert.ok(pt.PAPEIS.every(x => win.PALCO.CEN[x]));
  assert.ok(pal.html(pt.preparar(linha, [r]), { scripts: pt.MODO.scripts }).includes('PALCO_MASCOTES.palito') && !pal.html(pal.prepararCenas(linha, [receitaBoa])).includes('PALCO_MASCOTES.palito'));
});
t('palito: alternar segue a lista do config, e refazer mantém a montagem', () => {
  const pr = require('./producao'), cf = { montagem: 'alternar', alternar: ['palco', 'palito'] }, p = (id, m, d) => ({ id, video: { montagem: m, produzido_em: d } }), n = { id: 'N' };
  assert.strictEqual(pr.montagemDaVez(cf, n, []), 'palco'); assert.strictEqual(pr.montagemDaVez(cf, n, [p('A', 'palco', '2026-12-28')]), 'palito'); assert.strictEqual(pr.montagemDaVez(cf, n, [p('A', 'palito', '2026-12-28')]), 'palco');
  assert.strictEqual(pr.montagemDaVez(cf, p('N', 'palito', '2026-12-27'), [p('A', 'palito', '2026-12-28')]), 'palito'); assert.strictEqual(pr.montagemDaVez({ montagem: 'alternar', alternar: ['palito'] }, n, [p('A', 'palito', '2026-12-28')]), 'palito');
  assert.ok([].concat(cfg.alternar).every(m => ['palco', 'palito', 'animada'].includes(m)), 'config.yml → alternar');
});
t('corte zero: tira o silêncio e o estalo do começo, sem comer a consoante fraca', () => {
  const ct = require('./cortes'), mudo = n => Array(n).fill(0.0005), fala = n => Array(n).fill(0.2);
  assert.ok(Math.abs(ct.inicioDaFala(mudo(30).concat(fala(100))) - (0.3 - ct.FOLGA)) < 0.011);
  // "s" fraquinho por 0,08 s antes da vogal: o corte fica antes dele
  assert.ok(ct.inicioDaFala(mudo(30).concat(Array(8).fill(0.012), fala(100))) <= 0.3);
  // estalo aos 0,05 s não conta como fala
  assert.ok(ct.inicioDaFala(mudo(5).concat([0.2], mudo(24), fala(100))) > 0.2);
  assert.strictEqual(ct.inicioDaFala(fala(100)), 0); assert.strictEqual(ct.inicioDaFala(mudo(0)), 0); assert.strictEqual(ct.inicioDaFala(Array(50).fill(0)), 0);
});
t('corte em J: desligado não muda nada; ligado, a imagem troca depois da voz e a soma continua igual', () => {
  const ct = require('./cortes'), blocos = pr.montarBlocos(roteiroBom), linha = pal.linhaDoTempo(blocos, blocos.map(() => 6), blocos.map(b => palavras(b.texto, 0.2).map(p => ({ p: p.p, ini: p.ini + 0.2, fim: p.fim + 0.2 }))));
  assert.strictEqual(ct.segundosDoJ({}), 0); assert.strictEqual(ct.segundosDoJ({ corte_j_seg: 0 }), 0); assert.strictEqual(ct.segundosDoJ({ corte_j_seg: 3 }), 0.5); assert.strictEqual(ct.segundosDoJ({ corte_j_seg: 0.4 }), 0.4);
  assert.strictEqual(ct.atrasarImagem(linha, 0), linha);
  const j = ct.atrasarImagem(linha, 0.4), fim = l => l[l.length - 1].ini + l[l.length - 1].dur;
  assert.strictEqual(j[0].ini, 0); assert.ok(Math.abs(fim(j) - fim(linha)) < 1e-6);
  for (let i = 1; i < j.length; i++) { assert.ok(Math.abs(j[i].ini - j[i].palavras[0].ini - 0.4) < 0.002); assert.ok(Math.abs(j[i].ini - j[i - 1].ini - j[i - 1].dur) < 1e-6); assert.deepStrictEqual(j[i].palavras, linha[i].palavras, 'a voz não sai do lugar'); }
  // em qualquer instante, a legenda na tela é a mesma com e sem o corte em J, e a boca segue a voz
  for (const m of [pal.prepararCenas, require('./palito').preparar]) {
    const rec = blocos.map(() => receitaBoa), a = m(linha, rec), b = m(j, rec), na = (cs, q) => { const x = cs.find(y => q < y.ini + y.dur); const l = x && x.legendas.find(z => q >= z.ini - 0.04 && q < z.fim - 0.04); return l ? l.w.map(w => w.p).join(' ') : ''; };
    for (let q = 0; q < fim(linha) - 0.01; q += 0.05) { const falando = linha.some(x => x.palavras.some(w => q >= w.ini && q < w.fim)); if (falando) assert.strictEqual(na(b, q), na(a, q), 'legenda em ' + q.toFixed(2) + ' s'); }
    assert.ok(b[0].receita.falas.length > a[0].receita.falas.length);
    b.forEach(x => x.receita.elementos.forEach(e => assert.ok(e.em >= 0)));
  }
});
t('corte em J: cena curta atrasa menos e nunca some; a última guarda tempo para a volta ao começo', () => {
  const ct = require('./cortes'), cena = (ini, dur) => ({ ini, dur, palavras: [{ p: 'oi', ini: ini + 0.1, fim: ini + 0.5 }] });
  const j = ct.atrasarImagem([cena(0, 3), cena(3, 1.7), cena(4.7, 1), cena(5.7, 2.4)], 0.5);
  assert.ok(Math.abs(j[1].ini - 3.2) < 0.002); assert.strictEqual(j[2].ini, 4.7); assert.ok(Math.abs(j[3].ini - 5.9) < 0.002); assert.ok(j[3].dur >= ct.ULTIMA_MIN - 1e-6 && j.every(x => x.dur > 0));
});
t('palco: a foto da última cena não pega a volta para o começo do vídeo', () => {
  const cenas = [{ ini: 0, dur: 3 }, { ini: 3, dur: 4 }, { ini: 7, dur: 3.5 }], f = pal.instantesDasFotos(cenas);
  assert.strictEqual(f.length, 9); assert.ok(Math.max(...f) < 10.5 - pal.LOOP, String(f));
  for (let i = 1; i < 9; i++) assert.ok(f[i] > f[i - 1]);
});
t('palco longo: cena comprida vira uma cena por frase, sem perder palavra nem tempo', () => {
  const pl = require('./palco-longo'), txt = 'A baleia não joga água do mar. Muita gente acha que o jato guarda água. O que sai é ar quente.';
  const linha = [{ tipo: 'cena', cena: 0, cap: 0, tela: 'x', fala: txt, ini: 5, dur: 12, palavras: palavras(txt, 0.6).map(p => ({ p: p.p, ini: p.ini + 5, fim: p.fim + 5 })) }], q = pl.partirCenas(linha);
  assert.strictEqual(q.length, 3); assert.strictEqual(q.map(x => x.fala).join(' '), txt); assert.ok(q.every(x => x.dur >= 3));
  assert.ok(Math.abs(q.reduce((a, x) => a + x.dur, 0) - 12) < 1e-9); assert.strictEqual(pl.partirCenas([{ dur: 5 }]).length, 1);
});
t('palco longo: lotes não separam um capítulo e cobrem todas as cenas; barra soma o vídeo todo', () => {
  const pl = require('./palco-longo'), linha = [-1, 0, 0, 0, 0, 1, 1, 1, 1, 1, 2, 2, 3, 3, 3, -2].map((cap, i) => ({ cap, ini: i * 4, dur: 4 })), l = pl.lotes(linha);
  assert.deepStrictEqual(l.flat(), linha.map((_, i) => i)); assert.ok(l.every(x => x.length <= 10));
  l.slice(1).forEach(x => assert.notStrictEqual(linha[x[0]].cap, linha[x[0] - 1].cap));
  const caps = pl.capitulosDaLinha(linha, ['a', 'b', 'c', 'd']); assert.strictEqual(caps.length, 6); assert.strictEqual(caps.reduce((a, k) => a + k.fim - k.ini, 0), 64);
});
t('palco longo: a capa mostra só a figura principal da 1ª curiosidade, parada', () => {
  const pl = require('./palco-longo'), rec = els => ({ elementos: els, efeitos: [{}], fluxos: [{}], mascote: {}, cenario: 'mata' });
  const x = pl.cenaDaCapa([{ cap: -1, receita: rec([{ peca: 'cat' }]) }, { cap: 0, receita: rec([{ especial: 'numero' }]) }, { cap: 0, receita: rec([{ especial: 'numero' }, { peca: 'worm', x: 20, acoes: [{ faz: 'gira' }] }, { peca: 'brain' }]) }]).receita;
  assert.strictEqual(x.elementos.length, 1); assert.strictEqual(x.elementos[0].peca, 'worm'); assert.strictEqual(x.elementos[0].acoes.length, 0);
  assert.strictEqual(x.mascote, null); assert.strictEqual(x.efeitos.length, 0);
});
t('palco: ligado no config, a falta de cota de imagens não segura a produção; desligado, segura', () => {
  const agora = Date.parse('2026-12-24T12:00:00Z'); assert.strictEqual(pr.cotaPausada(agora, { montagem: 'palco' }), null);
  assert.ok(['animada', 'palco', 'alternar'].includes(cfg.montagem), 'config.yml → montagem');
});

// Testes que esperam (async): a conferência das imagens, com gerador e conferente de mentira (sem internet)
// ================================================================== agente revisor (07/12/2026)
const rv = require('./revisor');
const cfgSozinho = Object.assign({}, cfg, { revisor: 'sozinho', revisor_tentativas: 2, revisor_nota_minima: 0 });

t('revisor: modo vem do config; sem a linha (ou com valor errado) fica desligado', () => {
  assert.strictEqual(rv.modo({ revisor: 'sozinho' }), 'sozinho');
  assert.strictEqual(rv.modo({ revisor: 'sombra' }), 'sombra');
  assert.strictEqual(rv.modo({}), 'desligado');
  assert.strictEqual(rv.modo({ revisor: 'aprovar tudo' }), 'desligado');
  assert.strictEqual(rv.tentativasMax({}), 2);
  assert.strictEqual(rv.tentativasMax({ revisor_tentativas: 0 }), 0);
});

t('revisor da pauta: sem problema aprova; com problema pede correção; esgotou → conteúdo descarta, forma aprova', () => {
  const limpa = Object.assign(pautaTeste(), { nota: 8, revisor: { problemas: [] } });
  assert.strictEqual(rv.decidirPauta(limpa, 0, cfgSozinho).acao, 'aprovar');
  // problema de forma (palavra de livro): corrige 2 vezes, depois aprova contando o que ficou
  const forma = Object.assign(pautaTeste(), { alertas: ['fala com cara de livro: "possui"'] });
  const d1 = rv.decidirPauta(forma, 0, cfgSozinho);
  assert.strictEqual(d1.acao, 'ajustar');
  assert.ok(d1.instrucao.includes('possui'));
  assert.strictEqual(rv.decidirPauta(forma, 1, cfgSozinho).acao, 'ajustar');
  const d3 = rv.decidirPauta(forma, 2, cfgSozinho);
  assert.strictEqual(d3.acao, 'aprovar');
  assert.ok(d3.avisos[0].includes('forma'));
  // problema de conteúdo (palavra proibida, detalhe sem fonte, isca): depois das correções, na dúvida fica de fora
  for (const m of ['palavra proibida: "cura"', 'detalhe sem fonte: bolso da calça', 'revisor: título: promete algo que os fatos não dizem (isca)']) {
    const d = rv.decidirPauta(Object.assign(pautaTeste(), { alertas: [m] }), 2, cfgSozinho);
    assert.strictEqual(d.acao, 'descartar', m);
  }
  // a IA da revisão não respondeu: valem as travas do código (aprova, avisando)
  const semIA = rv.decidirPauta(Object.assign(pautaTeste(), { alertas: ['revisão automática não rodou (503): confira o roteiro com atenção'] }), 0, cfgSozinho);
  assert.strictEqual(semIA.acao, 'aprovar');
  assert.ok(semIA.avisos.some(a => /travas do código/.test(a)));
});

t('revisor da pauta: critérios objetivos (checagem, afirmação confirmada, nota mínima) descartam sem gastar IA', () => {
  const barrada = pautaTeste(); barrada.checagem.veredito = 'NÃO PUBLICAR'; barrada.checagem.motivo = 'fonte única';
  assert.strictEqual(rv.decidirPauta(barrada, 0, cfgSozinho).acao, 'descartar');
  const semConfirmada = pautaTeste(); semConfirmada.checagem.afirmacoes.forEach(a => { a.status = 'FONTE ÚNICA'; });
  assert.strictEqual(rv.decidirPauta(semConfirmada, 0, cfgSozinho).acao, 'descartar');
  const fraca = Object.assign(pautaTeste(), { nota: 4 });
  assert.strictEqual(rv.decidirPauta(fraca, 0, Object.assign({}, cfgSozinho, { revisor_nota_minima: 6 })).acao, 'descartar');
  assert.strictEqual(rv.decidirPauta(fraca, 0, cfgSozinho).acao, 'aprovar');   // 0 = não usa a nota
  // revisor quebrou: decide pelas travas
  assert.strictEqual(rv.decidirSemRevisor(Object.assign(pautaTeste(), { alertas: ['palavra proibida: "milagre"'] }), cfgSozinho).acao, 'descartar');
  assert.strictEqual(rv.decidirSemRevisor(Object.assign(pautaTeste(), { alertas: ['gancho longo (12 palavras)'] }), cfgSozinho).acao, 'aprovar');
});

t('revisor: na rodada, só as N de nota maior viram vídeo; o resto fica guardado', () => {
  const lista = [['S261207-1', 6], ['S261207-2', 9], ['S261207-3', 7]].map(([id, nota]) => ({ pauta: { id, nota }, decisao: { acao: 'aprovar' } }));
  lista.push({ pauta: { id: 'S261207-4', nota: 10 }, decisao: { acao: 'descartar' } });
  assert.deepStrictEqual(rv.excedentes(lista, 2), ['S261207-1']);
  assert.deepStrictEqual(rv.excedentes(lista, 0), [], '0 = sem limite');
});

t('revisor do vídeo: limpo aprova; com problema refaz até o limite; depois, quebrado ou grave descarta e o resto vai', () => {
  const p = pautaTeste();
  const limpo = { checagem: { problemas: [], duracao: 30 }, avisosImagem: [] };
  assert.strictEqual(rv.decidirVideo(p, limpo, cfgSozinho, { problemas: [], trocas: [], avisos: [] }).acao, 'aprovar');
  const visto = { problemas: ['no vídeo: cena 2 mostra outro bicho (cavalo no lugar da cabra) aos 12 s'], trocas: ['cena 2: a single goat in a field'], avisos: [] };
  const r1 = rv.decidirVideo(p, limpo, cfgSozinho, visto);
  assert.strictEqual(r1.acao, 'refazer');
  assert.deepStrictEqual(r1.trocas, ['cena 2: a single goat in a field']);
  p.revisor_video = { refeitos: 2 };
  assert.strictEqual(rv.decidirVideo(p, limpo, cfgSozinho, visto).acao, 'descartar');   // na dúvida, fica de fora
  const leve = { problemas: ['no vídeo: música um pouco alta no fim'], trocas: [], avisos: [] };
  const r3 = rv.decidirVideo(p, limpo, cfgSozinho, leve);
  assert.strictEqual(r3.acao, 'aprovar');
  assert.ok(r3.avisos.some(a => a.includes('ficou assim')));
  // vídeo quebrado (checagem técnica do código) nunca vai ao ar
  assert.strictEqual(rv.decidirVideo(p, { checagem: { problemas: ['vídeo sem áudio'] } }, cfgSozinho, null).acao, 'descartar');
  // a IA não conseguiu assistir: valem só os critérios objetivos (aprova se a checagem técnica passou)
  const naoViu = { problemas: [], trocas: [], avisos: ['o revisor não conseguiu assistir o vídeo (HTTP 503): decidido pela checagem técnica'] };
  const r4 = rv.decidirVideo(pautaTeste(), limpo, cfgSozinho, naoViu);
  assert.strictEqual(r4.acao, 'aprovar');
  assert.ok(r4.avisos[0].includes('não conseguiu assistir'));
  // imagem que continuou com defeito depois da conferência conta como problema técnico
  assert.strictEqual(rv.decidirVideo(pautaTeste(), { checagem: { problemas: [] }, avisosImagem: ['cena 1: cabra com duas cabeças'] }, cfgSozinho, naoViu).acao, 'refazer');
});

t('revisor do vídeo (26/12): imagem contra o fato refaz e, no limite, não vai ao ar (ararinha-azul rosa)', () => {
  const k = { cenas: [{}, {}] };
  const l = rv.contraFato([{ parte: 0, tipo: 'cor', fato: 'ararinha-azul é azul', aparece: 'papagaio rosa e amarelo' }, { parte: 3, tipo: 'tom', fato: 'extinção', aparece: 'festa' },
    { parte: 9, tipo: 'cor', fato: 'x', aparece: 'y' }, { parte: 1, tipo: 'gosto', fato: 'x', aparece: 'y' }, { parte: 1, tipo: 'cor', fato: '', aparece: 'y' }], k);
  assert.strictEqual(l.length, 2);
  assert.ok(/gancho contra o fato \(cor\).*azul.*rosa/.test(l[0]) && /fim contra o fato \(tom\)/.test(l[1]));
  const limpo = { checagem: { problemas: [], duracao: 30 }, avisosImagem: [] }, visao = p => ({ problemas: [p], trocas: [], avisos: [] });
  assert.strictEqual(rv.decidirVideo(pautaTeste(), limpo, cfgSozinho, visao(l[0])).acao, 'refazer');
  const p = Object.assign(pautaTeste(), { revisor_video: { refeitos: 2 } });
  assert.strictEqual(rv.decidirVideo(p, limpo, cfgSozinho, visao(l[0])).acao, 'descartar');
  assert.strictEqual(rv.decidirVideo(p, limpo, cfgSozinho, visao(l[1])).acao, 'aprovar', 'tom errado não descarta');
  assert.deepStrictEqual(rv.contraFato(undefined, k), []);
});

t('revisor do vídeo (09/12): problema só de arquivo não refaz (refazer não muda a duração e gasta a cota)', () => {
  // curto demais sozinho: decide já, sem refazer (antes refazia 2 vezes e esgotava a cota de imagens)
  assert.strictEqual(rv.decidirVideo(pautaTeste(), { checagem: { problemas: ['curto demais: 15.9 s'] }, avisosImagem: [] }, cfgSozinho, null).acao, 'descartar');
  // curto + imagem com defeito: refaz (a imagem pode melhorar)
  assert.strictEqual(rv.decidirVideo(pautaTeste(), { checagem: { problemas: ['curto demais: 15.9 s'] }, avisosImagem: ['cena 1: patas extras'] }, cfgSozinho, null).acao, 'refazer');
  // defeito visto sem dizer qual imagem trocar: o refazer não usa o acervo
  assert.strictEqual(rv.precisaTodasImagens({ motivos: ['no vídeo: inseto amarelo no lugar do grilo'], trocas: [] }), true);
  assert.strictEqual(rv.precisaTodasImagens({ motivos: ['no vídeo: inseto amarelo'], trocas: ['cena 1: a cricket'] }), false);
  assert.strictEqual(rv.precisaTodasImagens({ motivos: ['imagem com defeito depois da conferência: cena 1: patas'], trocas: [] }), false);
});

t('acervo (09/12): imagem aprovada é guardada por pauta + descrição e volta no refazer', () => {
  const ac = require('./acervo');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sabia-acervo-'));
  try {
    const img = path.join(dir, 'img1.jpg');
    fs.writeFileSync(img, 'IMAGEM');
    const k = ac.chave(1, 'a goat in a field');
    assert.notStrictEqual(k, ac.chave(1, 'a single goat'), 'descrição nova = chave nova');
    assert.notStrictEqual(k, ac.chave(2, 'a goat in a field'), 'outra posição = chave nova');
    const pasta = path.join(dir, 'acervo');
    assert.ok(ac.guardar('S261208-1', k, img, { foto: { licenca: 'cc0' } }, pasta));
    const destino = path.join(dir, 'saida', 'img1.jpg');
    const lida = ac.ler('S261208-1', k, destino, pasta);
    assert.strictEqual(fs.readFileSync(destino, 'utf8'), 'IMAGEM');
    assert.strictEqual(lida.foto.licenca, 'cc0');
    assert.strictEqual(ac.ler('S261208-1', ac.chave(1, 'outra'), destino, pasta), null);
    assert.strictEqual(ac.limpar(3, Date.now() + 4 * 86400000, pasta), 1);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

t('revisor do vídeo: linha do tempo por parte e pedidos de troca de imagem no formato "cena N: ..."', () => {
  const segs = [{ tipo: 'gancho', cena: -1, duracao: 2.5 }, { tipo: 'cena', cena: 0, duracao: 4 }, { tipo: 'cena', cena: 0, duracao: 3 },
    { tipo: 'cena', cena: 1, duracao: 5 }, { tipo: 'fechamento', cena: -2, duracao: 3 }];
  assert.deepStrictEqual(rv.linhaDoTempo(segs), ['GANCHO (parte 0): 0s a 3s', 'CENA 1: 3s a 10s', 'CENA 2: 10s a 15s', 'FIM: 15s a 18s']);
  const k2 = { cenas: [{}, {}] };
  assert.deepStrictEqual(rv.trocasValidas([{ parte: 0, descricao: 'an octopus' }, { parte: 2, descricao: 'a goat' }, { parte: 7, descricao: 'x' }, { parte: 1, descricao: ' ' }], k2),
    ['gancho: an octopus', 'cena 2: a goat']);
  // 11/12: revisor que lê errado o texto da tela (escrito pelo código) não manda refazer nem descarta (S261209-1)
  const kt = { gancho_tela: 'HD 189733 b', cenas: [{ tela: '63 anos-luz' }, { tela: '5.400 graus Celsius' }, { tela: '21 horas' }] };
  assert.ok(rv.leituraErradaDaTela('no vídeo: No segundo 3, o texto na tela mostra HD 10930 b com número incorreto em vez de HD 189733 b.', kt));
  assert.ok(rv.leituraErradaDaTela('no vídeo: No segundo 12, o texto na tela mostra 27 anos-luz incorretamente em vez de 63 anos-luz.', kt));
  assert.ok(rv.leituraErradaDaTela('no vídeo: No segundo 3, o texto na tela mostra 4969 graus Celsius, o que difere das afirmações confirmadas.', kt));
  assert.ok(rv.leituraErradaDaTela('no vídeo: No gancho (0s), o texto na tela começa errôneo exibindo 19 horas antes de corrigir para 21 horas', kt));
  assert.ok(!rv.leituraErradaDaTela('no vídeo: No segundo 12, o texto na tela 63 anos-luz difere das afirmações confirmadas', kt));   // está mesmo na tela
  assert.ok(!rv.leituraErradaDaTela('no vídeo: No segundo 5, o texto na tela 5400 graus está cortado', kt));                       // defeito de desenho
  assert.ok(!rv.leituraErradaDaTela('no vídeo: A cena 1 aos 2s mostra um inseto que parece um louva-a-deus', kt));                // não é do texto
  const pt = Object.assign(pautaTeste(), { roteiro: Object.assign(pautaTeste().roteiro, kt) });
  const so = rv.decidirVideo(pt, { checagem: { problemas: [], duracao: 30 } }, cfgSozinho,
    { problemas: ['no vídeo: No segundo 12, o texto na tela mostra 27 anos-luz incorretamente em vez de 63 anos-luz.'], trocas: [], avisos: [] });
  assert.strictEqual(so.acao, 'aprovar');
  assert.ok(/leu errado/.test(so.avisos.join(' ')));
  // 11/12: troca nunca pede texto na imagem (S261121-1 voltou com "with text 5400 graus Celsius")
  assert.deepStrictEqual(rv.trocasValidas([
    { parte: 1, descricao: 'A cross section of the Earth showing the glowing inner core at the center with text 5400 graus Celsius' },
    { parte: 2, descricao: 'A map of the Bering Strait labeled "Russia" and "USA", top view' },
    { parte: 0, descricao: 'with the number 21 hours' }], k2),
    ['cena 1: A cross section of the Earth showing the glowing inner core at the center', 'cena 2: A map of the Bering Strait, top view']);
  assert.strictEqual(rv.semTextoNaImagem('a single cricket on a leaf, close-up'), 'a single cricket on a leaf, close-up');
  assert.strictEqual(rv.semTextoNaImagem('the Sun surface showing bright plasma'), 'the Sun surface showing bright plasma');
  // a troca entra no roteiro pelo mesmo caminho da resposta "cena 2: ..."
  const p = pautaTeste();
  assert.ok(/trocada/.test(k.trocarImagem(p, 'cena 1: a single goat')));
  assert.strictEqual(p.roteiro.cenas[0].imagem_prompt, 'a single goat');
});

t('revisor: textos curtos para o Telegram (sozinho e sombra)', () => {
  assert.ok(rv.textoDecisao({ acao: 'aprovar', motivos: [], avisos: [] }, 'sozinho').startsWith('🤖 Editor aprovou'));
  assert.ok(rv.textoDecisao({ acao: 'descartar', motivos: ['palavra proibida: "cura"'] }, 'sozinho').includes('🤖 Editor descartou'));
  assert.ok(rv.textoDecisao({ acao: 'aprovar', motivos: [] }, 'sombra').includes('eu APROVARIA'));
});

// ================================================================== agenda automática 10h/19h (07/12/2026)
// os testes da agenda usam o mínimo padrão (duracao_min_seg), qualquer que seja o agenda_min_seg do config.yml
const cfgAgenda = Object.assign({}, cfg, { agenda_min_seg: '' });
t('agenda automática: estoque do mais antigo para o mais novo, até 4 agendados, curtos ficam de fora', () => {
  const agora = new Date('2026-12-07T16:00:00Z');   // segunda 13h em Brasília
  const vid = (id, aprovado, duracao, extra) => Object.assign(pautaTeste(), { id, status: 'video_aprovado',
    video: { aprovado_em: aprovado, duracao } }, extra || {});
  const pautas = [
    vid('S261126-1', '2026-11-26T12:00:00Z', 31.9),
    vid('S261115-4', '2026-12-07T13:59:51Z', 18.1),                                  // curto: fora
    vid('S261205-2', '2026-12-05T10:00:00Z', 35.3),
    vid('S261124-1', '2026-11-24T11:00:00Z', 28.5),
    vid('S261127-1', '2026-11-27T11:00:00Z', 25.7),
    vid('S261128-1', '2026-12-07T13:59:51Z', 34.1),
    vid('S261201-3', '2026-12-01T11:00:00Z', 29.9, { agendado: '2026-12-08T15:00:00.000Z' }),   // já agendado à mão (ter 12h)
    vid('S261202-1', '2026-12-03T16:00:00Z', 22.9, { redes: { instagram: {}, facebook: {} } }),   // já publicado
    vid('S261201-2', '2026-12-02T21:00:00Z', 25.8, { buffer_auto: { tiktok: { id: 'x' } } }),    // já foi pelo Buffer
    vid('S261203-3', '2026-12-03T12:00:00Z', 31.7, { fora_da_agenda: 'você cancelou o agendamento' }),
    Object.assign(pautaTeste(), { id: 'S261207-1', status: 'com_video', video: { duracao: 30 } }),   // ainda não aprovado
  ];
  const plano = agd.planoAgenda(pautas, cfgAgenda, agora);
  assert.deepStrictEqual(plano.curtos, ['S261115-4']);
  // 1 já agendado → sobram 3 vagas; seg 19h, (ter 10h está a 2 h do agendado das 12h) ter 19h, qua 10h
  assert.deepStrictEqual(plano.agendar, [
    { id: 'S261124-1', iso: '2026-12-07T22:00:00.000Z' },
    { id: 'S261126-1', iso: '2026-12-08T22:00:00.000Z' },
    { id: 'S261127-1', iso: '2026-12-09T13:00:00.000Z' },
  ]);
  assert.strictEqual(plano.estoque, 2);     // S261205-2 e S261128-1 esperam vaga
  assert.strictEqual(plano.agendados, 4);
  // com 4 agendados no futuro, não agenda mais nada (Buffer grátis: 10 posts na fila)
  const cheio = pautas.concat([1, 2, 3].map(i => vid('S26113' + i + '-9', '2026-11-30T10:00:00Z', 30, { agendado: '2026-12-1' + i + 'T13:00:00.000Z' })));
  assert.deepStrictEqual(agd.planoAgenda(cheio, cfgAgenda, agora).agendar, []);
  assert.deepStrictEqual(agd.planoAgenda(pautas, Object.assign({}, cfgAgenda, { agenda_vagas: 2 }), agora).agendar.map(x => x.id), ['S261124-1']);
});

t('agenda automática: /fila mostra agendados, estoque e quem ficou de fora; aprovação fala da agenda', () => {
  const agora = new Date('2026-12-07T16:00:00Z');
  const ps = [Object.assign(pautaTeste(), { id: 'S261124-1', status: 'video_aprovado', video: { duracao: 30 }, agendado: '2026-12-07T22:00:00.000Z' }),
    Object.assign(pautaTeste(), { id: 'S261126-1', status: 'video_aprovado', video: { duracao: 30 } }),
    Object.assign(pautaTeste(), { id: 'S261115-4', status: 'video_aprovado', video: { duracao: 5 }, fora_da_agenda: 'curto' })];   // 5 s: curto com qualquer agenda_min_seg do config.yml
  const txt = k.resumoFila(ps, agora);
  assert.ok(txt.includes('1 agendado(s)') && txt.includes('S261124-1') && txt.includes('estoque: 1') && txt.includes('fora da agenda: S261115-4'), txt);
  const p = Object.assign(pautaTeste(), { status: 'com_video', video: { duracao: 30 } });
  assert.ok(k.aplicarAcao(p, 'va', '12h00').mensagem.includes('agenda automática'));
});

t('agenda automática: curto marcado volta se o mínimo da agenda baixar; cancelado por você não volta sozinho', () => {
  const agora = new Date('2026-12-07T16:00:00Z');
  const curto = Object.assign(pautaTeste(), { id: 'S261122-1', status: 'video_aprovado', video: { duracao: 20, aprovado_em: '2026-11-22T10:00:00Z' },
    fora_da_agenda: 'curto: 20.0 s (mínimo 25 s)' });
  const cancelado = Object.assign(pautaTeste(), { id: 'S261122-2', status: 'video_aprovado', video: { duracao: 30, aprovado_em: '2026-11-22T10:00:00Z' },
    fora_da_agenda: 'você cancelou o agendamento' });
  const p25 = agd.planoAgenda([curto, cancelado], cfgAgenda, agora);
  assert.deepStrictEqual([p25.curtos, p25.agendar], [[], []], 'já marcado: não avisa de novo');
  const p20 = agd.planoAgenda([curto, cancelado], Object.assign({}, cfgAgenda, { agenda_min_seg: 20 }), agora);
  assert.deepStrictEqual(p20.agendar.map(x => x.id), ['S261122-1']);
  assert.strictEqual(agd.minimoAgenda(cfgAgenda), cfgAgenda.duracao_min_seg);
});

// ------------------------------------------------------------------ vigia de riscos (10/12/2026): dados/cotas.json
t('cotas: soma o uso do dia, zera na hora certa e guarda quando acabou', () => {
  const q = require('./cotas');
  const agora = new Date('2026-12-10T15:00:00Z');
  // primeira vez: arquivo vazio, 2 imagens e a cota do Gemini acabou
  const uso = { imagens: { usado: 116, esgotada_em: null, conta: 'cloudflare-abc123' }, gemini: { usado: 3, esgotada_em: '2026-12-10T14:00:00.000Z', conta: 'gemini-def456' } };
  const a = q.mesclar({}, uso, null, agora);
  assert.strictEqual(a.atualizado_em, '2026-12-10T15:00:00.000Z');
  const img = a.cotas.find(x => x.nome === 'Imagens (Cloudflare)');
  assert.deepStrictEqual(img, { nome: 'Imagens (Cloudflare)', usado: 116, limite: 10000, unidade: 'neurons',
    zera_em: '2026-12-11T00:00:00.000Z', esgotada_em: null, conta: 'cloudflare-abc123' });
  assert.strictEqual(a.cotas.find(x => x.nome === 'Texto (Gemini)').esgotada_em, '2026-12-10T14:00:00.000Z');
  assert.strictEqual(a.cotas.find(x => x.nome === 'Texto (Gemini)').zera_em, '2026-12-11T08:00:00.000Z', 'meia-noite na Califórnia (inverno: UTC-8)');
  assert.ok(!a.cotas.find(x => x.nome === 'Busca (Tavily)'), 'cota nunca usada não aparece');
  assert.deepStrictEqual(a.producao, { ultima_ok: null, falhas_seguidas: 0, ultimo_erro: '' });
  // mesma tarde: soma; a hora em que acabou continua lá
  const b = q.mesclar(a, { imagens: { usado: 58 } }, null, new Date('2026-12-10T20:00:00Z'));
  assert.strictEqual(b.cotas.find(x => x.nome === 'Imagens (Cloudflare)').usado, 174);
  assert.strictEqual(b.cotas.find(x => x.nome === 'Texto (Gemini)').usado, 3);
  assert.strictEqual(b.cotas.find(x => x.nome === 'Imagens (Cloudflare)').conta, 'cloudflare-abc123');
  // passou da meia-noite UTC (21h de Brasília): a Cloudflare zera, o Gemini (Califórnia) ainda não
  const d = q.mesclar(b, { imagens: { usado: 58 } }, null, new Date('2026-12-11T01:00:00Z'));
  assert.strictEqual(d.cotas.find(x => x.nome === 'Imagens (Cloudflare)').usado, 58);
  assert.strictEqual(d.cotas.find(x => x.nome === 'Texto (Gemini)').usado, 3);
  // Tavily: zera no dia 1º do mês
  assert.strictEqual(q.zeraEm('mes', agora), '2027-01-01T00:00:00.000Z');
  // serviço sem hora de zerar conhecida (Pixabay): conta por dia UTC
  const p1 = q.mesclar({}, { pixabay: { usado: 5 } }, null, agora);
  assert.strictEqual(p1.cotas[0].zera_em, null);
  assert.strictEqual(q.mesclar(p1, { pixabay: { usado: 1 } }, null, new Date('2026-12-10T22:00:00Z')).cotas[0].usado, 6);
  assert.strictEqual(q.mesclar(p1, { pixabay: { usado: 1 } }, null, new Date('2026-12-11T09:00:00Z')).cotas[0].usado, 1);
});

t('cotas: produção conta falhas seguidas (até as escondidas do Actions) e zera quando um vídeo fica pronto', () => {
  const q = require('./cotas');
  let e = q.mesclar({}, {}, { ok: false, erro: 'cota grátis de imagens da Cloudflare esgotada' }, new Date('2026-12-10T10:00:00Z'));
  e = q.mesclar(e, {}, { ok: false, erro: new Error('Gemini: HTTP 503') }, new Date('2026-12-10T11:00:00Z'));
  assert.strictEqual(e.producao.falhas_seguidas, 2);
  assert.strictEqual(e.producao.ultimo_erro, 'Gemini: HTTP 503');
  e = q.mesclar(e, {}, null, new Date('2026-12-10T12:00:00Z'));   // rodada sem produção (pautas): não mexe
  assert.strictEqual(e.producao.falhas_seguidas, 2);
  e = q.mesclar(e, {}, { ok: true }, new Date('2026-12-10T13:00:00Z'));
  assert.deepStrictEqual(e.producao, { ultima_ok: '2026-12-10T13:00:00.000Z', falhas_seguidas: 0, ultimo_erro: '' });
});

t('cotas: nunca grava chave (apelido da conta e erro limpo)', () => {
  const q = require('./cotas');
  const chave = 'AIzaSyD-exemploDeChaveFalsa1234567890abc';
  const ap = q.apelido('gemini', chave);
  assert.match(ap, /^gemini-[0-9a-f]{6}$/);
  assert.strictEqual(ap, q.apelido('gemini', chave), 'mesma chave, mesmo apelido (assim a Central vê cota dividida)');
  assert.notStrictEqual(ap, q.apelido('gemini', chave + 'x'));
  assert.strictEqual(q.apelido('pixabay', ''), 'pixabay-sem-chave');
  const sujo = q.limparErro('falhou https://pixabay.com/api/?key=12345-abcdef&q=bode com ' + chave + ' e Bearer tok.en.123');
  assert.ok(!sujo.includes(chave) && !sujo.includes('12345-abcdef') && !sujo.includes('tok.en.123'), sujo);
  assert.ok(q.limparErro('x'.repeat(10) + ' ' + 'y '.repeat(200)).length <= 120);
});

t('cotas: neurons por imagem e "429" que é cota do dia (Google, Cloudflare, Groq)', () => {
  const q = require('./cotas');
  assert.strictEqual(q.neuronsFlux(4), 58);
  assert.ok(q.ehCotaDiariaGoogle('HTTP 429 {"quotaId": "GenerateRequestsPerDayPerProjectPerModel-FreeTier"}'));
  assert.ok(q.ehCotaDiariaGoogle('Quota exceeded for metric: generativelanguage.googleapis.com/generate_requests_per_model_per_day'));
  assert.ok(!q.ehCotaDiariaGoogle('HTTP 429 GenerateRequestsPerMinutePerProjectPerModel-FreeTier'));
  assert.ok(q.ehCotaDiariaCloudflare('{"errors":[{"message":"you have used up your daily free allocation of 10,000 neurons","code":4006}]}'));
  assert.ok(!q.ehCotaDiariaCloudflare('{"errors":[{"message":"Capacity temporarily exceeded","code":3040}]}'));
  assert.ok(q.ehCotaDiariaGroq('Rate limit reached for model gpt-oss-120b on requests per day (RPD): Limit 1000, Used 1000'));
  assert.ok(!q.ehCotaDiariaGroq('Rate limit reached on tokens per minute (TPM): Limit 8000'));
});

t('cotas: grava dados/cotas.json no fim da rodada (arquivo de teste) e não grava sem nada anotado', () => {
  const q = require('./cotas');
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'cotas-'));
  const antes = Object.assign({}, q.CONFIG);
  try {
    Object.assign(q.CONFIG, { arquivo: path.join(pasta, 'dados', 'cotas.json'), ligado: true });
    assert.strictEqual(q.salvar(), null, 'nada anotado: não grava');
    q.contar('imagens', 58, 'cloudflare-abc123');
    q.esgotou('imagens', 'cloudflare-abc123', new Date('2026-12-10T12:00:00Z'));
    q.producao(false, 'cota grátis de imagens da Cloudflare esgotada');
    q.salvar(new Date('2026-12-10T12:00:01Z'));
    const lido = JSON.parse(fs.readFileSync(q.CONFIG.arquivo, 'utf8'));
    assert.strictEqual(lido.cotas[0].esgotada_em, '2026-12-10T12:00:00.000Z');
    assert.strictEqual(lido.producao.falhas_seguidas, 1);
    assert.strictEqual(q.salvar(), null, 'depois de gravar, a rodada começa do zero');
  } finally { Object.assign(q.CONFIG, antes); fs.rmSync(pasta, { recursive: true, force: true }); }
});

// ================================================================== compilado da semana (16/12/2026)
{
  const sm = require('./semana');
  const hz = require('./horizontal');
  const yt = require('./youtube_envio');
  const agora = new Date('2026-12-20T16:37:00Z');   // domingo, 13h37 de Brasília
  const fonteT = (n, dominio) => ({ n, dominio, url: 'https://' + dominio + '/a' + n, titulo: 't', trecho: 'mil', completo: '' });
  const curi = (id, tema, extra = {}) => Object.assign({ id, status: 'video_aprovado', tema, categoria: 'animais', criada_em: '2026-12-01T10:00:00Z',
    checagem: { fato_corrigido: tema, afirmacoes: [{ texto: tema, status: 'CONFIRMADO', fontes: [1] }] }, fontes: [fonteT(1, id.toLowerCase() + '.org')],
    video: { duracao: 30 },
    roteiro: { titulo: 'Título de ' + tema, gancho_fala: 'Gancho ' + id + '?', gancho_tela: 'Tela gancho', assunto_visual: 'a cat',
      gancho_imagem_prompt: 'a cat close up', cenas: [1, 2, 3, 4].map(j => ({ fala: 'Fala ' + j + ' de ' + id + '.', tela: 'Tela ' + j, imagem_prompt: 'a cat number ' + j })),
      fechamento_fala: 'Pergunta do Short?' } }, extra);
  const pautas = [
    curi('S261201-1', 'Polvo tem três corações', { redes: { instagram: { quando: '2026-12-14T13:01:02+0000' } } }),
    curi('S261202-1', 'Planeta onde chove vidro', { buffer_auto: { youtube: { quando: '2026-12-15T22:00:00.000Z' } } }),
    curi('S261203-1', 'O verme que regenera o cérebro', { agendado: '2026-12-18T13:00:00.000Z' }),
    curi('S261204-1', 'Agendado para depois de domingo', { agendado: '2026-12-21T13:00:00.000Z' }),
    curi('S261205-1', 'Saiu há duas semanas', { redes: { facebook: { quando: '2026-12-06T13:00:00.000Z' } } }),
    curi('S261206-1', 'Estoque sem horário'),
    curi('S261207-1', 'Descartado depois de agendado', { status: 'descartada', agendado: '2026-12-16T13:00:00.000Z' }),
    curi('S261208-1', 'Polvo tem três corações e sangue azul', { agendado: '2026-12-19T22:00:00.000Z' }),
  ];

  t('compilado: id C<AAMMDD> (o S é das pautas), período e "foi ao ar" pelo 1º horário já passado', () => {
    assert.strictEqual(sm.idCompilado(agora), 'C261220');
    assert.ok(!c.ID_VALIDO.test(sm.idCompilado(agora)), 'não pode parecer id de pauta');
    assert.strictEqual(sm.rotuloSemana(agora, 7), '14 a 20/12');
    assert.strictEqual(sm.quandoFoiAoAr(pautas[0], agora), Date.parse('2026-12-14T13:01:02Z'), 'horário do Instagram com +0000');
    assert.strictEqual(sm.quandoFoiAoAr(pautas[3], agora), null, 'agendado para o futuro: ainda não foi ao ar');
    assert.strictEqual(sm.quandoFoiAoAr(pautas[5], agora), null, 'no estoque, sem horário');
    assert.strictEqual(sm.quandoFoiAoAr(pautas[6], agora), null, 'descartado não conta');
  });

  t('compilado: curiosidades da semana (dentro da janela, sem repetir assunto: fica a mais nova), em ordem de data', () => {
    const cs = sm.curiosidadesDaSemana(pautas, agora, 7);
    assert.deepStrictEqual(cs.map(x => x.pauta.id), ['S261202-1', 'S261203-1', 'S261208-1'], 'o polvo de 14/12 sai: voltou em 19/12');
    assert.deepStrictEqual(cs.map(x => x.n), [1, 2, 3]);
    const bloco = sm.blocoParaIA(cs);
    assert.ok(bloco.includes('CURIOSIDADE 2 [animais] · foi ao ar na sexta, 18/12') && bloco.includes('Narração do Short: "Gancho S261203-1? Fala 1 de S261203-1.'));
    assert.ok(bloco.includes('foi ao ar no sábado, 19/12'), '"no sábado", "no domingo"');
  });

  t('compilado: cada curiosidade vira um capítulo com a fala do Short intacta, juntando cenas até 3 imagens', () => {
    assert.deepStrictEqual(sm.dividir(5, 3), [[0, 1], [2, 3], [4]]);
    assert.deepStrictEqual(sm.dividir(2, 3), [[0], [1]]);
    const cenas = sm.cenasDoCapitulo(pautas[2], 4, 3);
    assert.strictEqual(cenas.length, 3);
    assert.ok(cenas.every(cn => cn.capitulo_n === 4));
    assert.strictEqual(cenas[0].fala_short, 'Gancho S261203-1? Fala 1 de S261203-1.', 'o gancho do Short abre o capítulo');
    assert.strictEqual(cenas.map(cn => cn.fala_short).join(' '), 'Gancho S261203-1? ' + [1, 2, 3, 4].map(j => 'Fala ' + j + ' de S261203-1.').join(' '),
      'nenhuma palavra muda e o fechamento do Short fica de fora');
    assert.deepStrictEqual(cenas.map(cn => cn.tela), ['Tela gancho', 'Tela 2', 'Tela 4']);
    assert.deepStrictEqual(cenas[1].origem, { pauta: 'S261203-1', imagem: 2, prompt: 'a cat number 2' }, 'origem para achar a imagem no acervo');
    assert.strictEqual(cenas[0].assunto_visual, 'a cat');
  });

  t('compilado: o roteiro aceita só curiosidades que existem, põe as esquecidas no fim e confere pontes e títulos', () => {
    const cs = sm.curiosidadesDaSemana(pautas, agora, 7);
    const k = sm.montarCompilado({ ordem: [3, 3, 9, 1], gancho_fala: 'Um verme e um planeta estranho.', gancho_tela: 'A semana', titulo: 'Verme e vidro',
      capa_texto: '*Chove vidro*', pergunta: 'Qual dessas você não sabia? 👇', hashtags: ['curiosidades'],
      capitulos: [{ curiosidade: 3, titulo: 'Polvo de sangue azul', ponte: 'Começando forte.' }, { curiosidade: 1, titulo: '', ponte: 'Agora, o espaço' },
        { curiosidade: 2, titulo: 'Verme', ponte: 'Essa tem 3 partes.' }] }, cs, Object.assign({}, sm.PADRAO));
    assert.deepStrictEqual(k.capitulos.map(x => x.curiosidade), [3, 1, 2], 'repetida e inventada saem; a esquecida (2) vai para o fim');
    assert.strictEqual(k.capitulos[0].ponte, '', 'o 1º capítulo não tem ponte');
    assert.strictEqual(k.capitulos[1].ponte, 'Agora, o espaço.', 'ganha ponto final');
    assert.strictEqual(k.capitulos[2].ponte, '', 'ponte com algarismo fica de fora');
    assert.strictEqual(k.capitulos[1].titulo, 'Título de Planeta onde chove vidro', 'sem título da IA: o do Short');
    const primeira = k.cenas.find(cn => cn.capitulo_n === 1);
    assert.strictEqual(primeira.fala, 'Agora, o espaço. Gancho S261202-1? Fala 1 de S261202-1.', 'a ponte entra antes da fala do Short');
    assert.strictEqual(k.titulo, 'Verme e vidro | Sabia Não?');
    assert.strictEqual(k.capa_texto, 'Chove vidro');
    assert.strictEqual(k.gancho_origem.pauta, 'S261203-1', 'imagem da abertura: a do último capítulo');
    assert.ok(k.fechamento_fala.endsWith('conta nos comentários: qual dessas você não sabia?') && !/\d|👇/u.test(k.fechamento_fala));
    assert.deepStrictEqual(sm.origensDasImagens(k).length, 1 + k.cenas.length);
  });

  t('compilado: travas só travam o que a IA escreveu; o herdado do Short vira aviso; na dúvida a costura sai', () => {
    const cs = sm.curiosidadesDaSemana(pautas, agora, 7);
    const k = sm.montarCompilado({ gancho_fala: 'São 3 curiosidades', capitulos: [{ curiosidade: 2, titulo: 'X', ponte: 'Agora outra.' }] }, cs, sm.PADRAO);
    k.cenas[0].fala_short += ' Tem 5 pernas.';   // algarismo "antigo" no Short
    const fontes = [].concat(...cs.map(x => x.pauta.fontes));
    const { graves } = sm.separarAlertas(sm.travasNovas(sm.costurar(k), fontes, cfg, sm.PADRAO));
    assert.strictEqual(graves.length, 1, 'só o algarismo da abertura da IA');
    assert.ok(graves[0].includes('São 3 curiosidades'));
    const resto = sm.tirarApontados(k, ['detalhe sem fonte: CENA 2 diz "outra"', 'detalhe sem fonte: o título fala de vidro', 'detalhe sem fonte: algo solto']);
    assert.strictEqual(k.capitulos[1].ponte, '', 'cena 2 da costura = capítulo 2: a ponte sai');
    assert.strictEqual(k.titulo, 'Curiosidades da semana | Sabia Não?');
    assert.deepStrictEqual(resto, ['detalhe sem fonte: algo solto']);
    sm.semCostura(k);
    assert.ok(k.capitulos.every(x => !x.ponte && x.titulo === x.titulo_original));
    assert.ok(!/\d/.test(k.gancho_fala), 'abertura padrão por extenso: ' + k.gancho_fala);
  });

  t('compilado: longo demais tira os últimos capítulos, sem passar do mínimo', () => {
    const cs = sm.curiosidadesDaSemana(pautas, agora, 7);
    const k = sm.montarCompilado({}, cs, sm.PADRAO);
    const cortados = sm.cortarExcesso(k, Object.assign({}, sm.PADRAO, { duracao_max_seg: 10, curiosidades_min: 2 }));
    assert.deepStrictEqual(cortados, [3]);
    assert.strictEqual(k.capitulos.length, 2);
    assert.ok(k.cenas.every(cn => cn.capitulo_n < 2));
  });

  t('compilado: capítulos juntam as cenas da mesma curiosidade (painel e YouTube, 0:00, nada abaixo de 10 s)', () => {
    const roteiro = { capitulos: [{ titulo: 'Polvo' }, { titulo: 'Vidro' }, { titulo: 'Verme' }],
      cenas: [{ capitulo_n: 0 }, { capitulo_n: 0 }, { capitulo_n: 1 }, { capitulo_n: 2 }, { capitulo_n: 2 }] };
    const segs = [{ tipo: 'gancho', cena: -1, duracao: 5 }, { tipo: 'cena', cena: 0, duracao: 12 }, { tipo: 'cena', cena: 1, duracao: 14 },
      { tipo: 'cena', cena: 2, duracao: 6 }, { tipo: 'cena', cena: 3, duracao: 20 }, { tipo: 'cena', cena: 4, duracao: 15 }, { tipo: 'fechamento', cena: -2, duracao: 8 }];
    const caps = hz.capitulos(segs, roteiro);
    assert.deepStrictEqual(caps.painel.map(p => [p.tipo, p.cap, p.inicio, p.fim]),
      [['gancho', null, 0, 5], ['cena', 0, 5, 31], ['cena', 1, 31, 37], ['cena', 2, 37, 72], ['fechamento', null, 72, 80]]);
    assert.deepStrictEqual(caps.youtube, [{ inicio: 0, titulo: 'Polvo' }, { inicio: 31, titulo: 'Vidro e Verme' }]);
    assert.strictEqual(hz.textoCapitulos(caps.youtube), '0:00 Polvo\n0:31 Vidro e Verme');
    assert.strictEqual(hz.tempo(3725), '1:02:05');
    assert.strictEqual(hz.bitratePrevia(10), 1500);
    assert.strictEqual(hz.bitratePrevia(5000), 250);
    const painel = hz.htmlPainel({ semana: '14 a 20/12', titulos: ['Polvo', 'Vidro'], atual: 1 });
    assert.ok(painel.includes('Capítulo 2 de 2') && painel.includes('Compilado da semana') && painel.includes('logo-texto.png'));
  });

  t('compilado: descrição do YouTube (capítulos, fontes com link, créditos, aviso de IA) e envio (público, IA, Educação)', () => {
    const d = sm.descricaoYoutube({ descricao: 'Tudo da semana.', pergunta: 'Qual? 👇', hashtags: ['curiosidades'] }, '0:00 Polvo',
      sm.fontesDoCompilado([pautas[0], pautas[1], pautas[1]]), ['Ana / CC BY 2.0']);
    assert.ok(d.startsWith('Tudo da semana.') && d.includes('Capítulos:\n0:00 Polvo') && d.includes('• s261202-1.org — https://s261202-1.org/a1'));
    assert.strictEqual(d.split('s261202-1.org/a1').length, 2, 'fonte repetida entra uma vez');
    assert.ok(d.includes('Imagens: Ana / CC BY 2.0') && d.includes(r.AVISO_FATOS) && !/feito com IA/i.test(d) && d.includes('#sabianao'));
    const longa = sm.descricaoYoutube({ descricao: 'x' }, '', Array.from({ length: 40 }, (_, i) => ({ dominio: 'a.org', url: 'https://a.org/' + 'x'.repeat(200) + i })), []);
    assert.ok(longa.length <= 5000 && longa.includes(r.AVISO_FATOS), 'cabe em 5.000 sem perder a frase dos fatos');
    const m = yt.metadados({ titulo: 'Compilado <da> semana', descricao: 'x', tags: ['curiosidades'] });
    assert.strictEqual(m.snippet.title, 'Compilado da semana');
    assert.strictEqual(m.snippet.categoryId, '27');
    assert.strictEqual(m.status.privacyStatus, 'public');
    assert.strictEqual(m.status.containsSyntheticMedia, true);
    assert.strictEqual(sm.cfgSemana(cfg).curiosidades_min >= 1, true, 'config.yml → semana lê');
  });

  t('compilado: narração em partes (vídeo longo)', () => {
    assert.deepStrictEqual(pr.gruposDeBlocos(7, 3), [[0, 1, 2], [3, 4, 5], [6]]);
    assert.deepStrictEqual(pr.gruposDeBlocos(2, 8), [[0, 1]]);
  });
}

async function testesAssincronos() {
  const im = require('./imagens');
  const ta = async (nome, f) => { await f(); n++; console.log('✅ ' + nome); };
  const cfgImg = extra => Object.assign({}, cfg, { conferir_imagens: true, tentativas_imagem: 3, fotos_banco: false, foto_primeiro: false }, extra);
  await ta('imagens sem cota (10/12): Cloudflare acabou → reserva do Gemini se houver; senão foto mais solta; senão erro de cota', async () => {
    const im = require('./imagens');
    const semCota = async () => { throw new Error('Cloudflare: HTTP 429 x → acabou a cota grátis de imagens (volta em até 24 h)'); };
    // com reserva: usa o Gemini e as próximas cenas nem chamam a Cloudflare
    im.COTA_CF.esgotada = false;
    let chamadasCf = 0;
    const cf = async (...a) => { chamadasCf++; return semCota(...a); };
    const arq = await im.gerarComReserva('a goat', '/tmp/x.png', {}, { cloudflare: cf, reserva: async (p, d) => d, cfg: { imagem_reserva_modelo: 'gemini-img' } });
    assert.strictEqual(arq, '/tmp/x.png');
    await im.gerarComReserva('a cow', '/tmp/y.png', {}, { cloudflare: cf, reserva: async (p, d) => d, cfg: { imagem_reserva_modelo: 'gemini-img' } });
    assert.strictEqual(chamadasCf, 1, 'depois do 1º "acabou a cota" a Cloudflare não é chamada de novo');
    // sem reserva: erro marcado como cota
    await assert.rejects(im.gerarComReserva('a goat', '/tmp/x.png', {}, { cloudflare: cf, cfg: {} }), e => e.cota === true && /acabou a cota/.test(e.message));
    // gerarConferida: sem cota, a foto mais solta salva a cena (confere contra o ASSUNTO, com mais candidatas)
    const pedidos = [];
    const fotoReal = async (busca, destino, prompt, cfg) => { pedidos.push({ prompt, max: cfg.fotos_conferencias });
      return /clear real photo/.test(prompt) ? { arquivo: destino, foto: { acervo: 'nasa' } } : null; };
    const conferir = async () => ({ aprovada: true, problemas: [] });
    im.CONFERENCIA.desligada = false;
    const r = await im.gerarConferida('Hyperion moon close up', '/tmp/h.jpg', { cfg: { foto_primeiro: true }, busca: 'Hyperion moon',
      gerar: async () => { const e = new Error('Cloudflare: HTTP 429 acabou a cota'); e.cota = true; throw e; }, conferir, fotoReal });
    assert.strictEqual(r.foto.acervo, 'nasa');
    assert.deepStrictEqual(pedidos[1], { prompt: 'a clear real photo of Hyperion moon', max: 8 });
    // foto solta desligada: o erro de cota sobe (a produção pausa como antes)
    await assert.rejects(im.gerarConferida('x', '/tmp/h.jpg', { cfg: { foto_solta_sem_cota: false }, busca: 'x',
      gerar: async () => { const e = new Error('Cloudflare: HTTP 429'); e.cota = true; throw e; }, conferir, fotoReal: async () => null }), e => e.cota);
    im.COTA_CF.esgotada = false;
  });
  await ta('Cloudflare (11/12): 1ª conta sem cota → passa para a segunda conta; as duas sem cota → erro de cota', async () => {
    const contas = im.contasImagens({ CF_IMAGENS_ACCOUNT_ID: 'c1', CF_IMAGENS_TOKEN: 't1', CF_IMAGENS2_ACCOUNT_ID: 'c2', CF_IMAGENS2_TOKEN: 't2' });
    assert.deepStrictEqual(contas.map(x => x.conta), ['c1', 'c2']);
    assert.strictEqual(im.contasImagens({ CF_IMAGENS_ACCOUNT_ID: 'c1', CF_IMAGENS_TOKEN: 't1', CF_IMAGENS2_ACCOUNT_ID: 'c2' }).length, 1, 'sem o token, só a 1ª');
    im.CONTAS_ESGOTADAS.clear();
    const usadas = [];
    const naConta = async cf => { usadas.push(cf.conta); if (cf.conta === 'c1') throw new Error('Cloudflare: HTTP 429 → acabou a cota grátis'); return 'ok-' + cf.conta; };
    assert.strictEqual(await im.gerarImagem('a goat', '/tmp/x.jpg', {}, { contas, naConta }), 'ok-c2');
    assert.strictEqual(await im.gerarImagem('a cow', '/tmp/y.jpg', {}, { contas, naConta }), 'ok-c2');
    assert.deepStrictEqual(usadas, ['c1', 'c2', 'c2'], 'a conta esgotada não é chamada de novo');
    const semNada = async () => { throw new Error('Cloudflare: HTTP 429 → acabou a cota grátis'); };
    await assert.rejects(im.gerarImagem('a', '/tmp/z.jpg', {}, { contas, naConta: semNada }), /acabou a cota/);
    // erro que não é de cota (ex.: token errado) não troca de conta
    im.CONTAS_ESGOTADAS.clear();
    await assert.rejects(im.gerarImagem('a', '/tmp/z.jpg', {}, { contas, naConta: async () => { throw new Error('Cloudflare: HTTP 403'); } }), /403/);
    im.CONTAS_ESGOTADAS.clear();
  });
  const falso = respostas => {
    const pedidos = []; let i = 0;
    return { pedidos, gerar: async (p, d) => { pedidos.push(p); return d; },
      conferir: async () => { const r = respostas[i++]; if (r instanceof Error) throw r; return r; } };
  };

  await ta('imagem reprovada é gerada de novo, com reforço de anatomia, até passar', async () => {
    im.CONFERENCIA.desligada = false;
    const f = falso([{ aprovada: false, problemas: ['cabra com duas cabeças'] }, { aprovada: true, problemas: [] }]);
    const res = await im.gerarConferida('a goat', 'x.jpg', { cfg: cfgImg(), gerar: f.gerar, conferir: f.conferir });
    assert.strictEqual(res.tentativas, 2);
    assert.deepStrictEqual(res.problemas, []);
    assert.strictEqual(f.pedidos[0], 'a goat');
    assert.strictEqual(f.pedidos[1], 'a goat' + im.REFORCO);
  });
  await ta('imagem que nunca passa: para nas tentativas do config e avisa o defeito', async () => {
    im.CONFERENCIA.desligada = false;
    const ruim = { aprovada: false, problemas: ['cavalo no lugar da cabra'] };
    const f = falso([ruim, ruim, ruim, ruim]);
    const res = await im.gerarConferida('a goat', 'x.jpg', { cfg: cfgImg(), gerar: f.gerar, conferir: f.conferir });
    assert.strictEqual(f.pedidos.length, 3);
    assert.deepStrictEqual(res.problemas, ['cavalo no lugar da cabra']);
  });
  await ta('conferência fora do ar (cota, internet): a imagem volta marcada para ser desenhada e para de tentar conferir', async () => {
    im.CONFERENCIA.desligada = false;
    const f = falso([new Error('HTTP 429')]);
    const res = await im.gerarConferida('a goat', 'x.jpg', { cfg: cfgImg(), gerar: f.gerar, conferir: f.conferir });
    assert.deepStrictEqual(res.problemas, []);
    assert.strictEqual(res.semConferencia, true, '28/12/2026: sem conferência, sem imagem');
    assert.ok(require('./estilos').CATALOGO.palco.cria, 'o estilo que entra no lugar desenha a cena, sem mostrar a imagem');
    assert.strictEqual(im.CONFERENCIA.desligada, true);
    const f2 = falso([]);   // próxima imagem: nem chama a conferência
    await im.gerarConferida('a sheep', 'y.jpg', { cfg: cfgImg(), gerar: f2.gerar, conferir: f2.conferir });
    assert.strictEqual(f2.pedidos.length, 1);
    im.CONFERENCIA.desligada = false;
  });
  await ta('descrição barrada pelo filtro da Cloudflare (morango, 08/12): tenta descrição simples do assunto', async () => {
    im.CONFERENCIA.desligada = false;
    const pedidos = [];
    const barrar = () => { const e = new Error('Cloudflare: HTTP 400 NSFW'); e.impropria = true; return e; };
    const gerar = async (p, d) => { pedidos.push(p); if (pedidos.length === 1) throw barrar(); return d; };
    const res = await im.gerarConferida('a strawberry cut in half', 'x.jpg', { cfg: cfgImg(), busca: 'strawberry', gerar, conferir: async () => ({ aprovada: true, problemas: [] }) });
    assert.deepStrictEqual(res.problemas, []);
    assert.strictEqual(pedidos[1], im.descricaoSimples('strawberry'));
    // barrada de novo e sem foto de banco: erro claro (não fica vídeo sem imagem)
    const sempre = async p => { throw barrar(); };
    await assert.rejects(im.gerarConferida('a strawberry', 'x.jpg', { cfg: cfgImg(), busca: 'strawberry', gerar: sempre }), /filtro da Cloudflare/);
    // com foto de banco que sirva: usa a foto
    const foto = { pagina: 'https://exemplo/foto' };
    const r2 = await im.gerarConferida('a strawberry', 'x.jpg', { cfg: cfgImg({ fotos_banco: true }), busca: 'strawberry', gerar: sempre, banco: async () => foto });
    assert.strictEqual(r2.foto, foto);
  });
  await ta('erros da Cloudflare: cota do dia (4006) é diferente de servidor cheio (3040) e de filtro (8007)', async () => {
    assert.ok(im.ehCotaDoDia('{"errors":[{"message":"you have used up your daily free allocation of 10,000 neurons","code":4006}]}'));
    assert.ok(!im.ehCotaDoDia('{"errors":[{"message":"Capacity temporarily exceeded","code":3040}]}'));
    assert.ok(im.ehBarradaComoImpropria('{"errors":[{"message":"AiError: Input prompt contains NSFW content.","code":8007}]}'));
    assert.ok(!im.ehBarradaComoImpropria('{"errors":[{"code":3040}]}'));
  });
  await ta('conferir_imagens: false no config = gera uma vez e não confere', async () => {
    const f = falso([]);
    const res = await im.gerarConferida('a goat', 'x.jpg', { cfg: cfgImg({ conferir_imagens: false }), gerar: f.gerar, conferir: f.conferir });
    assert.strictEqual(res.tentativas, 1);
    assert.strictEqual(f.pedidos.length, 1);
  });
  await ta('IA não acertou: entra a foto de banco, buscada pelo termo da conferência e depois pelo assunto', async () => {
    im.CONFERENCIA.desligada = false;
    const ruim = { aprovada: false, problemas: ['cavalo no lugar da cabra'], busca: 'goat' };
    const f = falso([ruim, ruim]);
    const termos = [];
    const banco = async termo => { termos.push(termo); return termo === 'a goat with horizontal pupils' ? { pagina: 'https://x/foto', licenca: 'cc0' } : null; };
    const res = await im.gerarConferida('a goat', 'x.jpg', { cfg: cfgImg({ tentativas_imagem: 2, fotos_banco: true }),
      busca: 'a goat with horizontal pupils', gerar: f.gerar, conferir: f.conferir, banco });
    assert.deepStrictEqual(termos, ['goat', 'a goat with horizontal pupils']);
    assert.deepStrictEqual(res.problemas, []);
    assert.strictEqual(res.foto.licenca, 'cc0');
  });
  await ta('foto de banco: baixa, confere e só troca a imagem da IA se a foto passar', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sabia-foto-'));
    try {
      const destino = path.join(dir, 'img1.jpg');
      fs.writeFileSync(destino, 'IMAGEM-DA-IA');
      const achadas = [
        { url: 'https://x/1.jpg', license: 'cc0', filetype: 'jpg', width: 1600, height: 1200, title: 'horse' },
        { url: 'https://x/2.jpg', license: 'pdm', filetype: 'jpg', width: 1600, height: 1200, title: 'goat', creator: 'Fulano', foreign_landing_url: 'https://x/pag2' },
      ];
      const baixar = async (url, dest) => fs.writeFileSync(dest, 'FOTO ' + url);
      const conferir = async arq => fs.readFileSync(arq, 'utf8').includes('2.jpg') ? { aprovada: true, problemas: [] } : { aprovada: false, problemas: ['cavalo'] };
      const foto = await im.fotoDeBanco('goat', destino, 'a goat', cfg, { buscar: async () => achadas, baixar, conferir });
      assert.strictEqual(foto.pagina, 'https://x/pag2');
      assert.strictEqual(fs.readFileSync(destino, 'utf8'), 'FOTO https://x/2.jpg');
      assert.ok(!fs.existsSync(destino + '.banco'), 'arquivo temporário apagado');
      // nenhuma passa: a imagem da IA fica onde estava
      fs.writeFileSync(destino, 'IMAGEM-DA-IA');
      const nada = await im.fotoDeBanco('goat', destino, 'a goat', cfg, { buscar: async () => achadas.slice(0, 1), baixar, conferir });
      assert.strictEqual(nada, null);
      assert.strictEqual(fs.readFileSync(destino, 'utf8'), 'IMAGEM-DA-IA');
    } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  });
}

// ------------------------------------------------------------------ foto real primeiro (09/12)
async function testesFotos() {
  const ft = require('./fotos');
  const im = require('./imagens');
  const ta = async (nome, f) => { await f(); n++; console.log('✅ ' + nome); };
  t('fotos: licenças livres (domínio público, CC BY, CC BY-SA); NC e ND nunca', () => {
    assert.strictEqual(ft.tipoLicenca('cc0'), 'pd');
    assert.strictEqual(ft.tipoLicenca('Public domain'), 'pd');
    assert.strictEqual(ft.tipoLicenca('CC BY-SA 4.0'), 'by-sa');
    assert.strictEqual(ft.tipoLicenca('cc-by-2.0'), 'by');
    assert.strictEqual(ft.tipoLicenca('CC BY-NC 2.0'), null);
    assert.strictEqual(ft.tipoLicenca('by-nd'), null);
    assert.ok(!ft.licencaAceita('CC BY-SA 4.0', { licencas_foto: ['pd'] }), 'config pode aceitar só domínio público');
    assert.strictEqual(ft.nomeLicenca('cc-by-sa-4.0'), 'CC BY-SA 4.0');
    assert.deepStrictEqual(ft.creditosDaLegenda([{ licenca: 'CC BY 2.0', credito: 'Ana / CC BY 2.0' }, { licenca: 'CC0', credito: 'x' },
      { licenca: 'CC BY 2.0', credito: 'Ana / CC BY 2.0' }]), ['Ana / CC BY 2.0'], 'só CC BY pede crédito, sem repetir');
  });
  t('fotos: termos de busca e etiqueta que fala do assunto', () => {
    assert.deepStrictEqual(ft.termosDeBusca('the moon Hyperion'), ['moon Hyperion']);
    assert.deepStrictEqual(ft.termosDeBusca('a giant polar bear cub'), ['polar bear cub', 'polar bear']);
    assert.ok(ft.combina('Polar bears on ice', 'polar bear'));
    assert.ok(!ft.combina('Brown horse in field', 'goat'));
  });
  await ta('fotos: confere cada candidata, pula a reprovada e a já usada no vídeo, e para no limite', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sabia-fotos-'));
    try {
      const bancos = {
        wikimedia: async () => [{ id: 'w1', url: 'https://w/1.jpg', licenca: 'CC BY 2.0', credito: 'Ana / CC BY 2.0' }, { id: 'w2', url: 'https://w/2.jpg', licenca: 'CC0', credito: 'Bia / CC0' }],
        openverse: async () => { throw new Error('fora do ar'); },
      };
      const baixarFn = async (url, dest) => { fs.writeFileSync(dest, 'FOTO ' + url); return true; };
      const conferidas = [];
      const conferir = async arq => { const u = fs.readFileSync(arq, 'utf8'); conferidas.push(u); return u.includes('2.jpg') ? { aprovada: true, problemas: [] } : { aprovada: false, problemas: ['cavalo'] }; };
      const cfgF = { ordem_fotos: ['openverse', 'wikimedia'], fotos_conferencias: 4 };
      const destino = path.join(dir, 'img1.jpg');
      const evitar = new Set();
      const r = await ft.fotoConferida('goat', destino, 'a goat', cfgF, { conferir, evitar, bancos, baixarFn });
      assert.strictEqual(fs.readFileSync(destino, 'utf8'), 'FOTO https://w/2.jpg');
      assert.strictEqual(r.foto.acervo, 'wikimedia');
      assert.strictEqual(conferidas.length, 2, 'banco fora do ar não derruba; reprovada pula');
      // próxima imagem do mesmo vídeo: as duas já foram vistas, não repete
      assert.strictEqual(await ft.fotoConferida('goat', destino, 'a goat', cfgF, { conferir, evitar, bancos, baixarFn }), null);
      // limite de conferências
      const nunca = async () => ({ aprovada: false, problemas: ['x'] });
      assert.strictEqual(await ft.fotoConferida('goat', destino, 'a goat', { ordem_fotos: ['wikimedia'], fotos_conferencias: 1 }, { conferir: nunca, bancos, baixarFn }), null);
    } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  });
  await ta('foto real primeiro: com foto aprovada a IA nem é chamada; sem foto, segue com a IA', async () => {
    im.CONFERENCIA.desligada = false;
    const cfgF = Object.assign({}, cfg, { conferir_imagens: true, tentativas_imagem: 2, fotos_banco: false, foto_primeiro: true });
    let geradas = 0;
    const gerar = async (p, d) => { geradas++; return d; };
    const ok = async () => ({ aprovada: true, problemas: [] });
    const foto = { credito: 'Ana / CC BY 2.0', licenca: 'CC BY 2.0' };
    const r1 = await im.gerarConferida('a goat', 'x.jpg', { cfg: cfgF, busca: 'goat', gerar, conferir: ok, fotoReal: async () => ({ arquivo: 'x.jpg', foto }) });
    assert.strictEqual(r1.foto, foto);
    assert.strictEqual(geradas, 0, 'não gastou cota de imagem');
    const r2 = await im.gerarConferida('a goat flying', 'x.jpg', { cfg: cfgF, busca: 'goat', gerar, conferir: ok, fotoReal: async () => null });
    assert.strictEqual(geradas, 1);
    assert.ok(!r2.foto);
    // conferência fora do ar na busca de foto: segue com a IA sem conferir
    const r3 = await im.gerarConferida('a goat', 'x.jpg', { cfg: cfgF, busca: 'goat', gerar, conferir: ok, fotoReal: async () => { throw new Error('HTTP 429'); } });
    assert.deepStrictEqual(r3.problemas, []);
    im.CONFERENCIA.desligada = false;
  });
  t('legenda: crédito das fotos CC BY entra em "Imagens:"', () => {
    const p = pautaTeste();
    p.video = { fotos_banco: [{ licenca: 'CC BY-SA 4.0', credito: 'Ana / CC BY-SA 4.0' }] };
    if (p.checagem && p.fontes) assert.ok(r.legendaRede(p, 'instagram').includes('Imagens: Ana / CC BY-SA 4.0'));
  });
}

async function testesBancoAuto() {
  const bc = require('./banco');
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'banco-'));
  const seu = path.join(pasta, 'seu.yml'), auto = path.join(pasta, 'auto.yml');
  fs.writeFileSync(seu, 'animais:\n  - Por que a zebra tem listras\n');
  fs.writeFileSync(auto, 'animais:\n  - Tema velho do robo que ja saiu\n  - Tema do robo ainda guardado\n');
  const registros = [{ origem: 'banco', tema: 'Tema velho do robo que ja saiu', categoria: 'animais' }];
  const cfgB = { categorias: ['animais', 'comida'], banco_minimo: 5, banco_lote: 4, palavras_proibidas: [] };
  let pedidos = 0, pedidoTexto = '';
  const gemini = async (cfgX, sistema, pedido) => { pedidos++; pedidoTexto = pedido;
    return { temas: [{ categoria: 'animais', tema: 'O sapo que congela no inverno' }, { categoria: 'comida', tema: 'Por que a cebola faz chorar' },
      { categoria: 'comida', tema: 'Por que a zebra tem listras' }] }; };
  const r1 = await bc.reabastecer(cfgB, { registros, metricas: [], gemini, arquivo: seu, arquivoAuto: auto });
  assert.strictEqual(pedidos, 1, 'sobraram 2 (< 5): pediu um lote');
  assert.ok(pedidoTexto.includes('animais: 2') && pedidoTexto.includes('Por que a zebra tem listras'), 'pedido leva as cotas e o que já existe');
  assert.deepStrictEqual(r1.novos.map(x => x.tema), ['O sapo que congela no inverno', 'Por que a cebola faz chorar'], 'repetido do seu banco não entra');
  const gravado = bc.lerArquivo(auto);
  assert.deepStrictEqual(gravado, { animais: ['Tema do robo ainda guardado', 'O sapo que congela no inverno'], comida: ['Por que a cebola faz chorar'] },
    'tira o que já saiu e acrescenta os novos');
  assert.strictEqual(fs.readFileSync(seu, 'utf8'), 'animais:\n  - Por que a zebra tem listras\n', 'o seu arquivo nunca muda');
  assert.deepStrictEqual(bc.lerBanco(seu, auto).animais[0], 'Por que a zebra tem listras', 'os seus saem primeiro');
  // banco cheio: não chama a IA
  await bc.reabastecer(Object.assign({}, cfgB, { banco_minimo: 2 }), { registros, metricas: [], gemini, arquivo: seu, arquivoAuto: auto });
  await bc.reabastecer(Object.assign({}, cfgB, { banco_minimo: 0 }), { registros, metricas: [], gemini, arquivo: seu, arquivoAuto: auto });
  assert.strictEqual(pedidos, 1, 'banco com o suficiente (ou banco_minimo: 0): não gasta IA');
  fs.rmSync(pasta, { recursive: true, force: true });
  n++; console.log('✅ banco de temas: reabastece sozinho quando acaba, sem mexer no seu arquivo');
}

// ------------------------------------------------------------------ estilos visuais (24/12/2026)
{
  const est = require('./estilos'), assertE = require('assert');
  const cfgE = { estilos: { ativo: true, lista: ['natural', 'jornal', 'cordel', 'pixel', 'papel3d'], folga_papel3d_min: 90 } };
  t('estilos: o rodízio só repete depois de passar por todos', () => {
    const lista = ['a', 'b', 'c', 'd'], usados = [];
    for (let i = 0; i < 8; i++) { const e = est.rodizio(lista, usados, 'P' + i); assertE.ok(!usados.slice(0, 3).includes(e), e + ' repetiu cedo'); usados.unshift(e); }
    assertE.strictEqual(new Set(usados.slice(0, 4)).size, 4);
  });
  t('estilos: notícia triste só leva estilo sóbrio, e desligado é sempre natural', () => {
    for (let i = 0; i < 20; i++) assertE.ok(['natural', 'jornal'].includes(est.escolher(cfgE, { id: 'P' + i, texto: 'Acidente deixa dois mortos na estrada' })));
    for (let i = 0; i < 20; i++) assertE.strictEqual(est.escolher({ estilos: { ativo: false, lista: ['pixel'] } }, { id: 'P' + i, texto: 'x' }), 'natural');
  });
  t('estilos: assunto sério (violência, crime, doença, preconceito, desaparecimento, demissão em massa, fome) só leva estilo sóbrio', () => {
    for (const x of ['Homem é baleado no Rio', 'Tiroteio deixa feridos', 'Violência contra a mulher cresce', 'Casos de câncer aumentam', 'Jogador sofre racismo', 'Criança desaparecida', 'Agressão em escola',
      'Empresa demite mil pessoas', 'Fome avança no país', 'Epidemia de dengue', 'Prisão por tráfico', 'Ex-prefeito é preso em Goiás', 'Jovem morre em acidente']) {
      assertE.ok(est.assuntoSerio(x), 'escapou: ' + x);
      for (let i = 0; i < 10; i++) assertE.ok(['natural', 'jornal'].includes(est.escolher({ estilos: { ativo: true, lista: ['bonecos', 'natural', 'quadrinho', 'jornal', 'palco'] } }, { id: 'P' + i, texto: x })));
    }
    for (const x of ['O goleiro cobra o tiro de meta', 'As cabras são presas fáceis para o leão', 'Técnico demitido após a derrota', 'Plantas utilizam a luz', 'O gasto do Senado subiu', 'Remédio para prisão de ventre', ''])
      assertE.ok(!est.assuntoSerio(x), 'barrou à toa: ' + x);
  });
  t('estilos: foto de agência de notícias nunca é redesenhada', () => {
    assertE.strictEqual(est.podeAdaptar({ banco: 'agencias' }), false);
    assertE.strictEqual(est.podeAdaptar({ banco: 'wikimedia' }), true);
    assertE.strictEqual(est.podeAdaptar(null), false);
  });
  t('estilos: o cenário do papel 3D sai do assunto e o crédito avisa que a imagem foi adaptada', () => {
    const { cenarioDe } = require('fabrica/robos/papel3d/papel3d');
    assertE.strictEqual(cenarioDe('Flamengo vence no estádio'), 'estadio');
    assertE.strictEqual(cenarioDe('Dólar cai e juros sobem'), 'dinheiro');
    assertE.strictEqual(cenarioDe('Salário mínimo sobe em janeiro'), 'dinheiro');   // já caiu no mar: "salá" + "rio"
    assertE.strictEqual(cenarioDe('Navio encalha na praia'), 'mar');
    assertE.ok(/imagem adaptada/.test(est.creditoModificado('Autor / CC BY 4.0')));
    assertE.ok(!est.creditoModificado(''));
  });
  t('estilos: a capa do vídeo já começa com a imagem pronta', () => {
    assertE.strictEqual(est.inicioDaSequencia('gancho', { laco: 12, quadros_fps: 12 }, 0), -1);
    assertE.strictEqual(est.inicioDaSequencia('cena', { laco: 12, quadros_fps: 12 }, 3), 3);
  });
}

// ------------------------------------------------------------------ cenas criadas pela fala (24/12/2026): bonecos, palco e peças 3D
{
  const d = require('fabrica/robos/encena/diretor'), est = require('./estilos'), assertC = require('assert');
  const ITENS = [{ fala: 'O salário mínimo sobe para 1.743 reais em janeiro.', tela: 'Salário *sobe*' }, { fala: 'O Flamengo venceu o Santos por 3 a 2 no estádio.', tela: 'Virada' }];
  t('cenas: texto na tela só se estiver no roteiro, e com o acento do roteiro', () => {
    assertC.strictEqual(d.textoDito('SALARIO', ITENS[0], 12), 'Salário'); assertC.strictEqual(d.textoDito('1.743', ITENS[0], 12), '1.743');
    assertC.strictEqual(d.textoDito('salário dobra', ITENS[0], 20), ''); assertC.strictEqual(d.conferirBonecos({ lugar: 'rua', placa: 'GOLPE' }, ITENS[0]).placa, '');
  });
  t('cenas: placar só com times e resultado ditos na fala, na ordem certa', () => {
    const r = d.conferirPecas({ peca: 'placar', lado_a: 'Santos', lado_b: 'Flamengo' }, ITENS[1]);
    assertC.deepStrictEqual([r.casa, r.fora, r.gols[0]], ['FLAMENGO', 'SANTOS', [0, 3, 2]]);
    assertC.strictEqual(d.conferirPecas({ peca: 'placar', lado_a: 'Santos', lado_b: 'Flamengo' }, { fala: 'Ontem o Flamengo perdeu do Santos por 3 a 2.', tela: 'Derrota' }).peca, 'painel');
    assertC.strictEqual(d.conferirPecas({ peca: 'placar', lado_a: 'salário', lado_b: 'janeiro' }, ITENS[0]).peca, 'painel');
  });
  t('cenas: a balança fica equilibrada no canal que não toma partido', () => {
    const it = { fala: 'Você reclama ou aguenta?', tela: '' }, r = { peca: 'balanca', lado_a: 'reclama', lado_b: 'aguenta', pesa: 'a' };
    assertC.strictEqual(d.conferirPecas(r, it, { neutro: true }).pesos, 3); assertC.deepStrictEqual(d.conferirPecas(r, it).pesos, [4, 2]);
  });
  t('cenas: tudo que o diretor pode pedir existe no desenho, e as figuras existem', () => {
    const src = fs.readFileSync(require.resolve('fabrica/robos/encena/bonecos.js'), 'utf8'), palco = fs.readFileSync(require.resolve('fabrica/robos/encena/palco.js'), 'utf8'), kit = fs.readFileSync(require.resolve('fabrica/robos/encena/pecas3d.js'), 'utf8');
    d.LUGARES.concat(d.PAPEIS, d.ACOES, d.HUMORES).forEach(x => assertC.ok(new RegExp('\\b' + x + ':').test(src), x));
    d.CENARIOS.forEach(x => assertC.ok(new RegExp('\\b' + x + ':').test(palco), x)); d.PECAS.forEach(x => assertC.ok(kit.includes('CENAS.' + x + ' ='), x));
    const lugares = src.slice(src.indexOf('const LUGARES')), pecas = [...lugares.matchAll(/tem: \[([^\]]+)\]/g)].flatMap(m => m[1].replace(/'/g, '').split(', ')); pecas.forEach(x => assertC.ok(new RegExp('\\b' + x + '\\(G\\)').test(src), x));
    d.PISTAS.concat([[0, 'rua', 'dia', 'pessoa', 'speech-balloon'], [0, 'rua', 'dia', 'pessoa', 'eyes'], [0, 'rua', 'dia', 'pessoa', 'megaphone'], [0, 'rua', 'dia', 'pessoa', 'newspaper']]).forEach(x => {   // a reserva só pode usar o que existe
      assertC.ok(d.LUGARES.includes(x[1]) && d.CENARIOS.includes(x[2]) && d.PAPEIS.includes(x[3]), String(x)); assertC.strictEqual(d.acharFigura(x[4]), x[4]); });
    ['', 'oi', 'a burocracia quer controlar a sua tela'].forEach(fala => assertC.ok(d.conferirPalco(null, { fala, tela: '' }, 7).elementos.length, fala));
    ['money-bag', 'soccer-ball', 'octopus', 'red-heart'].forEach(x => assertC.strictEqual(d.acharFigura(x), x)); assertC.strictEqual(d.acharFigura('constructor'), '');
  });
  t('cenas: não entram em notícia triste nem quando o editor mandou refazer; a abertura começa do 1º quadro', () => {
    const cfg = { estilos: { ativo: true, lista: ['natural', 'bonecos', 'palco', 'pecas3d'] } };
    for (let i = 0; i < 12; i++) assertC.strictEqual(est.escolher(cfg, { id: 'T' + i, texto: 'Incêndio deixa dois mortos' }), 'natural');
    assertC.strictEqual(est.decidir(cfg, { id: 'P', estilo: 'bonecos', roteiro: {}, revisor_video: { refeitos: 1 } }, '/nao-existe'), 'natural');
    assertC.strictEqual(est.inicioDaSequencia('gancho', { laco: 60, inteira: true }, 0), 0);
  });
}
async function testeCenasSemIA() {
  const d = require('fabrica/robos/encena/diretor'), assertC = require('assert'), ITENS = [{ fala: 'O salário mínimo sobe para 1.743 reais em janeiro.', tela: 'Salário *sobe*' }, { fala: 'O Flamengo venceu o Santos por 3 a 2 no estádio.', tela: 'Virada' }];
    for (const ia of [null, async () => { throw new Error('fora do ar'); }, async () => ({ partes: [{ lugar: 'xis', pessoas: 'oi' }, null] })]) {
      const b = await d.receitas('bonecos', ITENS, { id: 'P1', ia }), p = await d.receitas('palco', ITENS, { id: 'P1', ia }), k = await d.receitas('pecas3d', ITENS, { id: 'P1', ia });
      assertC.deepStrictEqual(b.map(r => r.lugar), ['escritorio', 'estadio']); assertC.ok(b.every(r => r.pessoas.length + r.objetos.length));
      assertC.ok(p.every(r => r.elementos.length && r.elementos[0].entra === 'ja_esta')); assertC.notStrictEqual(p[0].elementos[0].peca, p[1].elementos[0].peca);
      assertC.ok(k.every(r => r.peca === 'painel' && r.linhas.every(l => l.length <= 9)));
    }
  n++; console.log('✅ cenas: sem IA (ou com a IA fora do ar) a cena sai das palavras da fala, e dois assuntos dão cenas diferentes');
}

// 25/12/2026: nada de tela preta no começo/fim, e o título do gancho já nasce na tela (quadro 0 = capa nas redes)
async function testeAberturaPronta() {
  const an = require('./animacao'), video = require('./video');
  assert.ok(!/fade/.test(video.filtroImagem()), 'a imagem não escurece no começo nem no fim');
  const html = an.htmlFilme(an.montarFilme([{ tipo: 'gancho', cena: -1, tela: 'Peixe com *3* corações', legenda: 'um peixe', duracao: 2 }], ['/nao/existe.png'], {}));
  let nav; try { nav = await require('./visual').abrirNavegador(); } catch (e) { console.log('   (sem Chrome aqui: a abertura é conferida no GitHub)'); return; }
  try {
    const p = await nav.newPage({ viewport: { width: 1080, height: 1920 } });
    await p.setContent(html); await p.waitForFunction(() => document.body.dataset.pronto === '1', null, { timeout: 30000 });
    const t = await p.evaluate(() => { const el = document.querySelector('#titulo'); return [Number(getComputedStyle(el).opacity), el.textContent]; });
    assert.ok(t[0] === 1 && /3 corações/.test(t[1]), 'título pronto no quadro 0: ' + t);
  } finally { await nav.close(); }
  n++; console.log('✅ vídeo: título pronto no quadro 0 e sem escurecer');
}

// 25/12/2026: melhorias que vêm da fábrica (conserto do vídeo, aprender com os números)
function testeMelhorias() {
  const rv = require('./revisor'), cfg0 = Object.assign({}, c.lerConfig(), { revisor: 'sozinho' });
  const pauta = refeitos => ({ id: 'X1', status: 'aprovada', roteiro: { cenas: [{ noticia: 1, fala: 'a', tela: 'b' }] }, noticias: [], revisor_video: { refeitos } });
  const res = refazer => ({ checagem: { problemas: [], avisos: refazer, refazer } });
  assert.strictEqual(rv.decidirVideo(pauta(0), res([]), cfg0).acao, 'aprovar');
  const d = rv.decidirVideo(pauta(0), res(['imagem parada por 9,0 s (a partir de 3,0 s)']), cfg0);
  assert.ok(d.acao === 'refazer' && /conserto não resolveu/.test(d.motivos[0]), 'defeito que ficou refaz o vídeo');
  assert.strictEqual(rv.decidirVideo(pauta(1), res(['imagem parada por 9,0 s (a partir de 3,0 s)']), cfg0).acao, 'aprovar', 'só refaz uma vez: depois publica com aviso');
  assert.strictEqual(typeof c.lerConfig().aprender, 'boolean');
  const texto = fs.readFileSync(path.join(__dirname, 'pautas.js'), 'utf8');
  for (const para of ['tema', 'abertura']) assert.ok(texto.includes("licoesDoRobo(c, '" + para + "'"), 'a IA recebe o que rendeu: ' + para);
  assert.strictEqual(typeof require('fabrica/robos/aprender').licoesDoRobo(c, 'tema', { log: () => {} }), 'string');
  n++; console.log('✅ melhorias: defeito que sobra refaz uma vez, e a IA recebe o que rendeu no canal');
}

// 22/12/2026: vídeo pronto e aprovado não se perde porque o Telegram caiu
async function testeVideoSemTelegram() {
  testeMelhorias();
  await testeAberturaPronta();
  await testeCenasSemIA();
  await testeYoutubeDireto();
  const caiu = async () => { throw new Error('Telegram (sendVideo): sem conexão (fetch failed)'); };
  assert.deepStrictEqual(await c.videoNoTelegram({}, 'v.mp4', true, caiu), {}, 'aprovado pelo editor: o vídeo segue');
  await assert.rejects(c.videoNoTelegram({}, 'v.mp4', false, caiu), /sem conexão/, 'quem aprova é o Igor: sem mensagem não há botão');
  assert.strictEqual((await c.videoNoTelegram({}, 'v.mp4', true, async (m, x, a) => ({ message_id: m === 'sendVideo' && a.video === 'v.mp4' ? 7 : 0 }))).message_id, 7);
  n++; console.log('✅ produção: Telegram fora do ar não joga fora o vídeo aprovado');
}

testesAssincronos().then(testesBancoAuto).then(testesFotos).then(testeVideoSemTelegram).then(() => console.log('\n' + n + ' testes passaram.'))
  .catch(e => { console.error('❌ ' + ((e && e.stack) || e)); process.exit(1); });

// 28/12/2026: YouTube pela API primeiro, Buffer de reserva (veio do E Você?)
async function testeYoutubeDireto() {
  const k = require('./cliques'), avisos = [], enviados = [], reg = [];
  const nova = x => Object.assign(pautaTeste(), { id: 'X261226-9', status: 'video_aprovado', video: { duracao: 40 }, vence_em: '2026-12-27T03:00:00Z', roteiro: Object.assign({}, pautaTeste().roteiro, { titulo: 'Curiosidade de teste' }) }, x);
  const base = { salvar: () => {}, avisar: async t => avisos.push(t), registrar: d => reg.push(d), buscarVideo: async () => ({ arquivo: 'v.mp4' }) };
  const antesJ = c.acrescentarJsonl; c.acrescentarJsonl = () => {};
  try {
    // o YouTube recusado pelo Buffer não impede o TikTok
    let p = nova();
    const buffer = { canais: async () => [{ id: 'y', service: 'youtube', name: 'Y' }, { id: 't', service: 'tiktok', name: 'T' }], linkPublico: async () => 'u',
      criarPost: async d => { if (d.servico === 'youtube') throw new Error('LimitReachedError (1)'); return { id: 'tt' }; } };
    const rec = await k.bufferAutomatico(p, '2026-12-26T22:00:00Z', [{ servico: 'youtube', nome: 'Y' }, { servico: 'tiktok', nome: 'T' }], false, Object.assign({ buffer }, base));
    assert.deepStrictEqual(rec.map(x => x.servico), ['youtube']); assert.strictEqual(p.buffer_auto.tiktok.id, 'tt'); assert.ok(!p.buffer_auto.youtube);
    // marca o horário; o que já está no Buffer nesse horário fica lá; mudou o horário, sai do Buffer
    p = nova({ buffer_auto: { youtube: { id: 'a', quando: '2026-12-26T15:00:00Z' } } }); const apagados = [], apagar = async id => apagados.push(id);
    assert.strictEqual(await k.marcarYoutube(p, '2026-12-26T15:00:00Z', apagar), false); assert.ok(!p.youtube_pendente);
    assert.strictEqual(await k.marcarYoutube(p, '2026-12-26T22:00:00Z', async () => { throw new Error('caiu'); }), false, 'não apagou: não duplica');
    assert.strictEqual(await k.marcarYoutube(p, '2026-12-26T22:00:00Z', apagar), true); assert.deepStrictEqual(apagados, ['a']);
    // antes da hora não vai; na hora vai uma vez só
    const m = Object.assign({ pautas: [p], publicar: async d => { enviados.push(d); return { id: 'yt1', url: 'https://youtu.be/yt1' }; } }, base);
    await k.enviarYoutube(cfg, new Date('2026-12-26T21:00:00Z'), m); assert.strictEqual(enviados.length, 0);
    await k.enviarYoutube(cfg, new Date('2026-12-26T22:01:00Z'), m); await k.enviarYoutube(cfg, new Date('2026-12-26T22:30:00Z'), m);
    assert.strictEqual(enviados.length, 1); assert.strictEqual(p.redes.youtube.id, 'yt1'); assert.ok(enviados[0].descricao.length > 20);
    assert.strictEqual(reg[0].via, 'youtube_api');
    // API falhou: tenta de novo e, na 3ª, vai pelo Buffer; erro sem jeito vai na 1ª; Buffer recusou, pacote à mão
    const reservas = [], manuais = [];
    const falha = (msg, extra) => Object.assign({}, m, { publicar: async () => { throw new Error(msg); }, pacoteManual: async (pp, qq, redes) => manuais.push(redes),
      reservaBuffer: async pp => { reservas.push(pp.id); return { ok: true }; } }, extra);
    const q = nova({ youtube_pendente: { quando: '2026-12-26T22:00:00Z' } }); avisos.length = 0;
    for (let i = 0; i < 7; i++) await k.enviarYoutube(cfg, new Date('2026-12-26T22:05:00Z'), falha('caiu', { pautas: [q] }));
    assert.strictEqual(reservas.length, 1); assert.ok(!q.youtube_pendente); assert.strictEqual(avisos.length, 2); assert.ok(/Buffer, publicando agora/.test(avisos[1]));
    const q2 = nova({ youtube_pendente: { quando: '2026-12-26T22:00:00Z' } }); reservas.length = 0;
    await k.enviarYoutube(cfg, new Date('2026-12-26T22:05:00Z'), falha('login no Google: 400 invalid_grant', { pautas: [q2] }));
    assert.strictEqual(reservas.length, 1);
    const q3 = nova({ youtube_pendente: { quando: '2026-12-26T22:00:00Z', falhas: 2 } });
    await k.enviarYoutube(cfg, new Date('2026-12-26T22:05:00Z'), falha('caiu', { pautas: [q3], reservaBuffer: async () => ({ ok: false, motivo: 'LimitReachedError' }) }));
    assert.deepStrictEqual(manuais, [['youtube']]);
    assert.ok(k.semJeitoNaApi('envio: 403 quotaExceeded') && !k.semJeitoNaApi('fetch failed'));
    // a reserva de verdade publica agora só o YouTube
    const criados = [], bufOk = Object.assign({}, buffer, { criarPost: async d => { criados.push(d); return { id: 'yb' }; } });
    const res = await k.youtubePeloBuffer(nova(), { buffer_auto: { youtube: 'Y', tiktok: 'T' } }, Object.assign({ buffer: bufOk }, base));
    assert.ok(res.ok); assert.strictEqual(criados.length, 1); assert.strictEqual(criados[0].quando, null);
    // cancelou o agendamento: o YouTube direto também não sai
    const s = nova({ agendado: '2026-12-26T22:00:00Z', youtube_pendente: { quando: '2026-12-26T22:00:00Z' } });
    k.aplicarAcao(s, 'a0', '09h00', '2026-12-26T12:00:00Z'); assert.ok(!s.youtube_pendente);
  } finally { c.acrescentarJsonl = antesJ; }
  // números: o vídeo que subiu direto entra na coleta, marcado para ir ao YouTube (não ao Buffer)
  const col = require('./metricas').paraColetarBuffer([{ id: 'S1', redes: { youtube: { id: 'v1', quando: '2026-12-26T22:01:00Z', via: 'youtube' } } }], new Date('2026-12-27T12:00:00Z'));
  assert.ok(col.length === 1 && col[0].direto && col[0].rede === 'youtube');
  n++; console.log('✅ YouTube direto: API primeiro, uma vez só; API recusou → Buffer; Buffer recusou → pacote à mão');
}
// diretor do palito com IA de mentira: resposta boa entra, resposta quebrada cai na reserva sem derrubar
(async () => {
  const pt = require('./palito'), rot = { titulo: 'T', cenas: [{ fala: 'Você boceja sempre.', tela: 'Bocejo' }, { fala: 'O amigo boceja também.', tela: 'Amigo' }] }, b = q => ({ bonecos: [{ id: 'a', x: 30, acoes: [{ faz: 'boceja', quando: q }] }] });
  let sis = ''; const bom = await pt.dirigir(rot, { perguntar: async x => { sis = x; return { cenas: [b('boceja'), b('amigo')] }; } });
  assert.ok(bom.relatorio.pedidos === 1 && !bom.relatorio.reserva.length && /BONECOS DE PALITO/.test(sis)); assert.notStrictEqual(bom.receitas[0].passagem, bom.receitas[1].passagem);
  const ruim = await pt.dirigir(rot, { perguntar: async () => { throw new Error('fora do ar'); } }); assert.ok(ruim.relatorio.erro && ruim.receitas.every(x => x.bonecos.length));
  console.log('✅ palito: diretor aceita a receita boa e não cai com a IA fora do ar');
})().catch(e => { console.error('❌ palito (diretor):', e); process.exitCode = 1; });
require('./teste-redator');   // redator final (29/12/2026)
