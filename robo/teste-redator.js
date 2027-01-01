// Testes do redator final (robo/redator.js), sem chave e sem internet. IGUAL nos cinco canais; quem chama é o teste.js.
const assert = require('assert'), fs = require('fs'), path = require('path');
const rd = require('./redator');
let n = 0; const ok = nome => { n++; console.log('✅ redator: ' + nome); };
const LIGADO = { redator_final: true, revisor: 'sozinho', revisor_tentativas: 2 };

// 1. limpeza pelo código: os dois primeiros casos foram ao ar (E261212-3 e J261213-2)
assert.strictEqual(rd.limparTexto('Agora e com voce. Comenta sim ou nao.'), 'Agora e com você. Comenta sim ou não.');
assert.strictEqual(rd.limparTexto('ja vale para as novas aplicacoes e acoes'), 'já vale para as novas aplicações e ações');
assert.strictEqual(rd.limparTexto('O preço da da carne subiu , e muito..'), 'O preço da carne subiu, e muito.');
for (const certo of ['Só que tinha um detalhe...', 'moscas tsé tsé', 'Ele disse que que horas são?', 'Veja em www.site.com.br/voce-nao @evoce #nao', 'A conta não para', 'Vacinação contra covid-19: 1.743 casos', 'MEI e NAO', 'R$ 24,5 bi às 19h30', 'O PIB de 2026', 'Assine: linha um\n\nLinha dois'])
  assert.strictEqual(rd.limparTexto(certo), certo, certo);
assert.ok(rd.defeitos('Preço de undefined reais')[0].grave && rd.defeitos('SÃ£o Paulo')[0].grave && !rd.defeitos('A conta não para').length);
ok('a limpeza conserta acento, palavra dobrada e pontuação, e não mexe no que está certo');

// 01/01/2027: cartão da cena (destaque + contexto) e números da tela. Os textos são de vídeos que foram ao ar.
{
  const cena = (destaque, contexto, fala) => ({ cenas: [{ noticia: 1, tela: 'Tela', destaque, contexto, fala }] });
  const a = cena('1 ano', 'libertada apos prisao na Russia', 'Ela passou mais de um ano presa.'); rd.limpar(a);
  assert.strictEqual(a.cenas[0].contexto, 'libertada após prisão na Rússia');
  assert.strictEqual(rd.limparTexto('vitoria pela Premier League'), 'vitória pela Premier League');
  for (const certo of ['Ele publica a noticia que pratica', 'A secretaria analise o caso', 'O jogo varia e a media sobe', 'esta e a hora']) assert.strictEqual(rd.limparTexto(certo), certo, certo);
  ok('o cartão também é lido e ganha os acentos que faltam');

  for (const [t, v] of [['dois mil e vinte e sete', 2027], ['trinta e dois vírgula cinco milhões', 32.5e6], ['R$ 1.743', 1743], ['mil setecentos e quarenta e três', 1743], ['R$ 100 mi', 1e8], ['cem milhões', 1e8], ['sétima colocação', 7], ['R$ 22,9 mil', 22900], ['setenta por cento', 70]])
    assert.deepStrictEqual(rd.numerosDe(t), [v], t);
  const soltos = (d, x, f, fatos = 'O clube perdeu.') => rd.numerosSoltos(cena(d, x, f), fatos).map(s => s.numero);
  assert.deepStrictEqual(soltos('R$ 97 mi', 'impacto nas receitas', 'O impacto será superior a cem milhões de reais.'), [97e6]);
  assert.deepStrictEqual(soltos('R$ 100 mi', 'impacto nas receitas', 'O impacto será superior a cem milhões de reais.'), []);
  assert.deepStrictEqual(soltos('R$ 100 mi', '', 'Serão cem bilhões de reais.'), [1e8], 'a grandeza também conta');
  assert.deepStrictEqual(soltos('31 mil candidatos', '', 'São trinta e um mil seiscentos e oitenta e dois candidatos.'), [], 'arredondar pode');
  assert.deepStrictEqual(soltos('21/12', '', 'A votação é em vinte e um de dezembro.'), []);
  assert.deepStrictEqual(rd.numerosSoltos(cena('97', '', 'Nada.'), ''), [], 'sem fatos não há o que comparar');
  ok('número na tela que não está na fala nem nos fatos é apontado');

  const fatos = 'O Goiás encaminhou a contratação do volante Patrick de Paula, de 27 anos, para a temporada 2027.', on = 'cenas.0.contexto';
  assert.strictEqual(rd.recusa('para a temporada 2027', 'idade do novo volante', fatos, on), '');
  assert.ok(/número novo/.test(rd.recusa('para a temporada 2027', 'idade do volante até 2029', fatos, on)) && /nome novo/.test(rd.recusa('para a temporada 2027', 'idade do volante Neymar', fatos, on)));
  ok('a frase do cartão pode ser trocada, sem número nem nome novo');
}

// 2. a guarda: a IA conserta português, não conteúdo
const f = 'Segundo a Anvisa, dois lotes do remédio não podem ser vendidos em São Paulo.';
assert.strictEqual(rd.recusa('Os morador reclama da fila no posto.', 'Os moradores reclamam da fila no posto.', ''), '');
for (const [novo, motivo] of [[f.replace('dois', 'três'), /número/], [f.replace('não podem', 'podem'), /negação/], [f.replace('Segundo a Anvisa, dois', 'Dois'), /ressalva|nome/], [f.replace('São Paulo', 'Campinas'), /nome/], ['', /vazio/], ['Remédio perigoso some das farmácias e deixa todo mundo sem saber o que fazer agora na capital.', /./]])
  assert.ok(motivo.test(rd.recusa(f, novo, '')), novo + ' → ' + rd.recusa(f, novo, ''));
assert.ok(/destaque/.test(rd.recusa('Preço *sobe*', 'Preço sobe', '', 'cenas.0.tela')) && /tamanho/.test(rd.recusa('Preço sobe', 'Preço do gás sobe hoje', '', 'cenas.0.tela')));
ok('correção que mexe em número, nome, negação, ressalva ou destaque é recusada');

// 3. só entram os textos que o público vê ou ouve
const roteiro = () => ({ gancho_fala: 'O gás subiu.', gancho_tela: '*Gás* sobe', titulo: 'Gás sobe', descricao: 'O gás subiu hoje.', descricao_final: 'O gás subiu hoje.\n\nFontes:\n• g1', pergunta: 'E aí?',
  cenas: [{ noticia: 1, fala: 'O gás esta mais caro desde hoje.', tela: 'Gás *caro*', imagem_prompt: 'gas nao', imagens: ['nao'], placar: { titulo: 'nao' } }, { noticia: 2, fala: 'A prefeitura abriu a fila.', tela: 'Fila *aberta*' }], fechamento_fala: 'Até já.' });
assert.ok(!rd.camposDe(roteiro()).some(x => /imagem|placar|descricao_final/.test(x.onde)));

(async () => {
  // 4. a leitura com a IA: aplica no trecho, atualiza a descrição montada, recusa o que não pode e desfaz o que cria alerta
  const k = roteiro(), campo = o => rd.camposDe(k).findIndex(x => x.onde === o) + 1;
  const r1 = await rd.passar(k, { cfg: LIGADO, fatos: 'O gás subiu.', travas: q => /barato/.test(q.titulo) ? ['título: isca'] : [], ia: async (s, p) => { assert.ok(p.includes('[cenas.0.fala]') && !p.includes('gas nao'));
    return { correcoes: [{ n: campo('cenas.0.fala'), errado: 'esta mais', certo: 'está mais', motivo: 'acento' }, { n: campo('descricao'), errado: 'subiu hoje', certo: 'subiu, hoje', motivo: 'x' }, { n: campo('titulo'), errado: 'sobe', certo: 'barato', motivo: 'x' },
      { n: campo('cenas.1.fala'), errado: 'não existe', certo: 'x', motivo: 'x' }, { n: 99, errado: 'a', certo: 'b', motivo: 'x' }], barrar: [{ n: campo('cenas.1.fala'), trecho: 'texto que não está lá', tipo: 'contradiz_fatos', motivo: 'x' }] }; } });
  assert.strictEqual(k.cenas[0].fala, 'O gás está mais caro desde hoje.'); assert.strictEqual(k.titulo, 'Gás sobe');
  assert.strictEqual(k.descricao_final, 'O gás subiu, hoje.\n\nFontes:\n• g1'); assert.strictEqual(r1.feitas.length, 2); assert.strictEqual(r1.recusadas.length, 2); assert.strictEqual(r1.graves.length, 0);
  ok('a IA conserta só o trecho; o que cria alerta é desfeito; citação inventada não barra ninguém');

  // 5. IA fora do ar: vale a limpeza do código. Desligado ou sem a linha no config: não faz nada
  const q = { titulo: 'Voce viu?' }, r2 = await rd.passar(q, { cfg: LIGADO, ia: async () => { throw new Error('503'); } });
  assert.strictEqual(q.titulo, 'Você viu?'); assert.ok(/só pelo código/.test(r2.avisos[0]) && !r2.graves.length);
  for (const cfg of [{}, { redator_final: false }]) { const z = { titulo: 'Voce' }; await rd.passar(z, { cfg, ia: async () => { throw new Error('não era para chamar'); } }); assert.strictEqual(z.titulo, 'Voce'); }
  assert.ok(rd.ligado(require('js-yaml').load(fs.readFileSync(path.join(__dirname, '..', 'config.yml'), 'utf8'))), 'config.yml: redator_final ligado');
  ok('IA fora do ar não derruba a pauta; desligado, nada muda');

  // 6. o caminho inteiro do editor (nos canais que têm revisarPauta)
  let rv = null; try { rv = require('./revisor'); } catch (e) { /* sem revisor */ }
  if (rv && rv.revisarPauta) {
    const s = require('./servicos'), pa = require('./pautas'), c = require('./comum'), guarda = [s.gemini, pa.refazerRoteiro, c.log, pa.revisar];
    const chamadas = []; let barra = 1, refez = 0, queixas = 0; c.log = () => {}; pa.revisar = async () => [];
    s.gemini = async (cfg, sis, ped, esq, t, rotulo) => { chamadas.push(rotulo); if (rotulo !== 'Redator final') return { problemas: queixas-- > 0 ? ['revisor: abertura: cena 2 contradiz a forma'] : [] };
      return { correcoes: [], barrar: barra-- > 0 ? [{ n: Number(ped.match(/(\d+)\. \[cenas\.1\.fala\]/)[1]), trecho: 'abriu a fila', tipo: 'contradiz_fatos', motivo: 'a fila fechou' }] : [] }; };
    pa.refazerRoteiro = async (cfg, p, ins) => { refez++; assert.ok(/cena 2/.test(ins) && /contradiz/.test(ins), ins); };
    const noticia = i => ({ n: i, assunto: 'a' + i, manchete: 'm', link: '', veiculo: 'g1', checagem: { fato_central: 'O gás subiu. A prefeitura abriu a fila.', afirmacoes: [], numeros: [] }, fontes: [] });
    const pauta = () => ({ id: 'T1', alertas: [], historico: [], noticias: [noticia(1), noticia(2)], fontes: [], nota: 9, edicao: {}, checagem: { veredito: 'PASSA', afirmacoes: [{ status: 'CONFIRMADO', texto: 'O gás subiu.' }] }, roteiro: roteiro() });
    const cfg = Object.assign({}, c.lerConfig(), LIGADO);
    try {
      const p1 = pauta(), d1 = await rv.revisarPauta(cfg, p1);
      assert.strictEqual(d1.acao, 'aprovar'); assert.strictEqual(refez, 1); assert.strictEqual(p1.redator.vez, 2); assert.strictEqual(chamadas.filter(x => x === 'Redator final').length, 2);
      assert.ok(!(d1.avisos || []).length, String(d1.avisos));
      // o editor já gastou as 2 correções dele: o redator ainda dá uma chance antes de cortar ou descartar
      queixas = 2; barra = 1; refez = 0; const d0 = await rv.revisarPauta(cfg, pauta()); assert.strictEqual(d0.acao, 'aprovar'); assert.strictEqual(refez, 3); queixas = 0;
      barra = 9; refez = 0; const p2 = pauta(), d2 = await rv.revisarPauta(Object.assign({}, cfg, { noticias_minimo: 2 }), p2);
      assert.strictEqual(d2.acao, 'descartar', 'contradiz os fatos duas vezes: não vai ao ar'); assert.strictEqual(refez, 1);
      chamadas.length = 0; const d3 = await rv.revisarPauta(Object.assign({}, cfg, { redator_final: false }), pauta());
      assert.strictEqual(d3.acao, 'aprovar'); assert.ok(!chamadas.includes('Redator final'));
    } finally { [s.gemini, pa.refazerRoteiro, c.log, pa.revisar] = guarda; }
    ok('o editor pede correção do que contradiz os fatos e, se insistir, a pauta não sai');
  }
  // 7. história do E Você?: a correção na 1ª cena chega à abertura, e a lei, a fonte e o número de cenas ficam como estavam
  if (fs.existsSync(path.join(__dirname, 'historias.js'))) {
    const h = require('./historias'), k7 = { template: 'x', titulo: 'T', lei: { texto: 'nao', fonte: 'planalto' }, gancho_fala: 'Voce viu?', cenas: [{ tipo: 'fala', texto: 'Voce viu?' }, { tipo: 'cartela', texto: 'Lei' }] };
    const c7 = require('./comum'), log7 = c7.log; c7.log = () => {};
    try { await h.redatorDaHistoria(Object.assign({}, c7.lerConfig(), LIGADO), k7, 'x', null, async () => ({ correcoes: [], barrar: [] })); } finally { c7.log = log7; }
    assert.strictEqual(k7.cenas[0].texto, 'Você viu?'); assert.strictEqual(k7.gancho_fala, 'Você viu?'); assert.strictEqual(k7.cenas.length, 2); assert.deepStrictEqual(k7.lei, { texto: 'nao', fonte: 'planalto' });
    ok('na história, a abertura acompanha a cena corrigida e a lei não muda');
  }
  // 8. Jararaca: o texto pronto passa pela leitura e o alerta chega ao editor
  if (fs.existsSync(path.join(__dirname, 'diario.js'))) assert.strictEqual(typeof require('./diario').redatorFinal, 'function');
  console.log('✅ redator final: ' + n + ' grupos de testes passaram');
})().catch(e => { console.error('❌ redator final:', e); process.exitCode = 1; });
