// 🕺 Montagem PALITO: a história encenada por bonecos de palito num papel quadriculado, com o polvo narrando embaixo (28/12/2026).
// É o palco (palco.js) com atores: usa o mesmo relógio da fala, os mesmos objetos e a mesma página; muda a receita (bonecos que
// AGEM) e entra palito-kit.js para desenhá-los. Sem imagem gerada, sem programa novo, sem custo. Falhou? producao.js tenta o palco.
// Ligar: config.yml → montagem: alternar e pôr palito na lista "alternar".
const R = require('./palco-receita'), D = require('./diretor'), P = require('./palco');

const ACOES = ['parado', 'anda', 'corre', 'empurra', 'puxa', 'abraca', 'aponta', 'pensa', 'coca', 'boceja', 'explica', 'da_de_ombros', 'acena', 'comemora', 'pula', 'susto', 'segura', 'cai', 'dorme', 'triste'];
const CARAS = ['neutro', 'feliz', 'rindo', 'susto', 'triste', 'bravo', 'pensativo', 'bocejo', 'dormindo'];
const ACESSORIOS = ['cabelo_longo', 'cabelo_curto', 'coroa', 'capacete', 'capacete_obra', 'chapeu', 'cartola', 'bone', 'oculos', 'bigode', 'laco', 'gravata'];
const ENTRADAS = ['ja_esta', 'esquerda', 'direita', 'cai', 'pula'], ANDAM = ['anda', 'corre', 'empurra', 'puxa'];
const PAPEIS = ['papel', 'papel_azul', 'papel_amarelo', 'papel_rosa', 'papel_verde'];
// gente é boneco, nunca figura pronta (bicho e lua com cara podem)
const GENTE = /(^|-)(person|man|woman|men|women|people|busts?|boy|girl|family|cook|scientist|astronaut|farmer|firefighter|detective|guard|ninja|prince|princess|student|teacher|judge|pilot|artist|singer|mechanic|baby|child|adult)(-|$)|^(?!.*(cat|dog|cow|pig|horse|monkey|tiger|rabbit|mouse|dragon|wolf|fox|bear|moon|sun|wind|hamster|frog)).*-face(-|$)/;

const REGRAS = `ESTE VÍDEO É DE BONECOS DE PALITO num papel quadriculado. Quem conta a história são os BONECOS, agindo; os objetos só ajudam.
Ignore "cenario", "cenario_depois" e "camera" (o fundo é sempre papel). Cada receita ganha um campo novo, obrigatório, de 1 a 3 bonecos:
"bonecos":[{"id":"nome curto","x":10-90,"tamanho":"normal|pequeno" (pequeno = criança),"rotulo":"quem ele é, 1 palavra que está na fala, ou vazio",
  "acessorio": um de ${ACESSORIOS.join('|')} ou vazio,"cara": ${CARAS.join('|')},"entra": ${ENTRADAS.join('|')},"quando": palavra em que entra (vazio = logo),
  "acoes":[{"faz": ${ACOES.join('|')},"quando": palavra da fala,"para_x":10-90 (só anda, corre, empurra, puxa),"alvo": id do objeto ou boneco para quem ele se vira,"cara": opcional}]}]
- Todo boneco faz pelo menos 1 ação, amarrada à palavra certa; pelo menos uma acontece na segunda metade da fala.
- CAUSA E EFEITO entre eles: um faz, o outro reage (um boceja e o do lado boceja; um empurra e o outro cai; um explica e o outro coça a cabeça).
- O boneco ocupa uns 20% da largura. Deixe espaço: no máximo 2 objetos com 2 bonecos, e 1 objeto com 3. Objetos com "tam" de 14 a 34.
- "empurra" e "puxa" com "alvo" num objeto levam o objeto junto.
- Gente é sempre boneco: não use figura de pessoa nem de rosto. Bicho continua sendo figura. O boneco nunca é uma pessoa real com nome.
- O mesmo personagem mantém o mesmo acessório no vídeo inteiro. Mude o número de bonecos e as ações de uma cena para a outra.
- Fala séria: nada de comemorar, rir ou cair de palhaçada.`;
const CRITICO = `Você é o editor-chefe de um canal de curiosidades e vai olhar as cenas de um Short de bonecos de palito antes de ele ser montado.
Cada linha da imagem é uma cena, com 3 momentos: começo, meio e fim da fala. O título, a legenda, o papel e o polvo são do programa. O traço simples é de propósito.
Dê uma nota de 0 a 10 para cada cena, pensando em quem assiste SEM SOM: o que os bonecos fazem explica a fala? algum objeto engana ou não tem a ver? alguém está
cortado, tapado ou em cima de outro? muda alguma coisa entre o começo e o fim? o tom combina com a fala?
Só as cenas com nota menor que 7 precisam de receita nova, completa, no mesmo formato (com "bonecos"), que resolva o defeito.
Responda só JSON: {"cenas":[{"cena":1,"nota":8,"defeito":"","receita":null}, ...]}, uma entrada por cena.`;

const num = (v, pad, a, b) => Math.min(b, Math.max(a, Number.isFinite(+v) && v !== '' && v != null ? +v : pad));
// ---------------------------------------------------------------- conferência da receita de UMA cena (pura, testável)
// Os objetos passam pela conferência do palco (figura que existe, número que ninguém falou, tom sério...); aqui, só os bonecos.
function conferir(rec, fala, { primeira = false, tela = '' } = {}) {
  const r = rec && typeof rec === 'object' ? rec : {}, prob = [], serio = R.TOM(fala) === 'serio', ditas = String(fala || '').split(/\s+/).map(R.norm).filter(Boolean);
  const gente = e => !e.especial && GENTE.test(String((e || {}).peca || '').toLowerCase().replace(/[\s_]+/g, '-'));
  const els = (Array.isArray(r.elementos) ? r.elementos : []).filter(e => e && typeof e === 'object').filter(e => { if (gente(e)) prob.push(`"${e.peca}" é gente: use um boneco`); return !gente(e); }).slice(0, 3);
  const base = R.conferirReceita(Object.assign({}, r, { cenario: 'quadro', cenario_depois: null, camera: null, elementos: els }), fala, { primeira, tela });
  const out = base.receita; prob.push(...base.problemas.filter(x => !/sem nenhum elemento/.test(x)));
  const um = (v, lista, pad, oque) => { if (lista.includes(v)) return v; if (v) prob.push(`${oque} "${v}" não existe`); return pad; };
  const quando = (v, oque) => { if (!v) return ''; const q = R.norm(String(v).split(/\s+/)[0]), w = q && (ditas.find(x => x.startsWith(q)) || (q.length > 4 && ditas.find(x => x.includes(q)))); if (w) return w; prob.push(`${oque}: a palavra "${v}" não está na fala`); return ''; };
  const cara = (v, pad, oque) => { const c = um(v, CARAS, pad, oque); if (serio && ['feliz', 'rindo'].includes(c)) { prob.push(`${oque}: a fala é séria, sem cara alegre`); return 'neutro'; } return c; };
  const ids = new Set(out.elementos.map(e => e.id)), conhecidas = ditas.concat(String(tela).split(/\s+/).map(R.norm));
  out.bonecos = (Array.isArray(r.bonecos) ? r.bonecos : []).filter(b => b && typeof b === 'object').slice(0, 3).map((b, n) => {
    const o = { id: String(b.id || 'b' + n).replace(/\W/g, '') || 'b' + n, n }; while (ids.has(o.id)) o.id += n; ids.add(o.id);
    o.x = num(b.x, [30, 70, 50][n], 12, 88); o.tamanho = b.tamanho === 'pequeno' ? 'pequeno' : 'normal'; o.acessorio = um(b.acessorio, ACESSORIOS, '', 'acessório');
    // a plaquinha só repete o que a fala ou o título já dizem: nada de cargo ou nome inventado
    const rot = String(b.rotulo || '').trim(), partes = rot.split(/\s+/).map(R.norm).filter(Boolean); o.rotulo = '';
    if (rot) { if (rot.length <= 14 && partes.every(w => conhecidas.some(d => d === w || (w.length > 3 && d.slice(0, -1) === w) || (w.length > 3 && w.slice(0, -1) === d)))) o.rotulo = rot.toUpperCase(); else prob.push(`rótulo "${rot}" não está na fala`); }
    o.cara = cara(b.cara, 'neutro', o.id + '.cara'); o.quando = quando(b.quando, o.id); o.entra = um(b.entra, ENTRADAS, 'pula', 'entrada');
    if (primeira && !o.quando) o.entra = 'ja_esta'; if (o.quando && o.entra === 'ja_esta') o.entra = 'pula';
    o.acoes = (Array.isArray(b.acoes) ? b.acoes : []).slice(0, 4).map(a => { a = a || {};
      if (!ACOES.includes(a.faz)) { prob.push(`ação "${a.faz}" não existe`); return null; }
      if (serio && a.faz === 'comemora') { prob.push('ninguém comemora numa fala séria'); return null; }
      const x = { faz: a.faz, quando: quando(a.quando, o.id + '.' + a.faz) }; if (a.cara) x.cara = cara(a.cara, undefined, o.id + '.cara');
      if (ANDAM.includes(a.faz)) x.para_x = num(a.para_x, o.x < 50 ? 74 : 26, 12, 88); if (a.alvo) x.alvo = String(a.alvo).replace(/\W/g, ''); return x; }).filter(Boolean);
    if (!o.acoes.length) { prob.push(`o boneco "${o.id}" não faz nada`); o.acoes = [{ faz: 'explica', quando: '' }]; }
    return o; });
  if (!out.bonecos.length) prob.push('a cena ficou sem boneco');
  for (const b of out.bonecos) for (const a of b.acoes) if (a.alvo && (!ids.has(a.alvo) || a.alvo === b.id)) delete a.alvo;
  // alguém tem de estar em cena desde o começo (na 1ª cena, já no quadro da capa)
  const cedo = b => !b.quando || ditas.indexOf(b.quando) <= 1; if (out.bonecos.length && !out.bonecos.some(cedo)) out.bonecos[0].quando = '';
  if (primeira && out.bonecos.length && !out.bonecos.some(b => b.entra === 'ja_esta')) Object.assign(out.bonecos[0], { entra: 'ja_esta', quando: '' });
  arrumar(out); return { receita: out, problemas: prob };
}
// abre espaço: boneco não fica em cima de boneco nem de objeto parado (quem vai até o outro pode encostar)
function arrumar(r) {
  const meia = o => (o.acoes && o.tamanho ? (o.tamanho === 'pequeno' ? 7 : 10) : o.tam / 2 * (o.quantos > 1 && o.forma === 'fila' ? o.quantos * .92 : 1));
  const lados = o => (o.tamanho ? [12, 88] : [meia(o) + 1, (o.especial ? 88 : 99) - meia(o)]), solto = o => o.quantos > 1 && o.forma !== 'fila';
  r.elementos.forEach(e => { e.tam = Math.min(e.tam, r.bonecos.length > 1 ? 34 : 42); });
  const todos = r.bonecos.concat(r.elementos.filter(e => !solto(e)));
  for (let v = 0; v < 60; v++) todos.forEach((a, i) => todos.slice(i + 1).forEach(b => {
    const falta = meia(a) + meia(b) - Math.abs(a.x - b.x); if (falta <= 1) return; const s = a.x <= b.x ? 1 : -1, d = Math.min(2, falta / 2);
    [[a, -s], [b, s]].forEach(([o, q]) => { const [m, n] = lados(o); o.x = Math.min(n, Math.max(m, o.x + q * d)); if (v > 25 && o.tam) o.tam = Math.max(13, o.tam * .97); }); }));
}
// receita de reserva: um boneco pensando, com uma interrogação
const reserva = i => ({ ideia: 'reserva', bonecos: [{ id: 'eu', x: 32, cara: 'pensativo', entra: 'esquerda', acoes: [{ faz: i % 2 ? 'coca' : 'pensa', alvo: 'p' }] }], elementos: [{ id: 'p', peca: i % 2 ? 'light-bulb' : 'red-question-mark', x: 70, tam: 30, apoio: 'ar', altura: 50, acoes: [{ faz: 'balanca' }] }] });

// ---------------------------------------------------------------- diretor: escreve, conserta e olha (até 3 pedidos, como no palco)
async function dirigir(roteiro, { perguntar, fotografar = null, recado = '' }) {
  const falas = roteiro.cenas.map(x => x.fala), lista = Object.keys(R.figuras()).filter(n => !GENTE.test(n)).join(' '), rel = { pedidos: 0, consertos: [], notas: [], refeitas: [], reserva: [] };
  const cenasTxt = roteiro.cenas.map((x, i) => `CENA ${i + 1}: fala "${x.fala}" | título na tela "${x.tela}"${R.TOM(x.fala) === 'serio' ? ' | FALA SÉRIA' : ''}${x.pedido ? ` | PEDIDO OBRIGATÓRIO para esta cena: mostre "${x.pedido}"` : ''}`).join('\n');
  const sis = D.instrucao(R.HUMORES, REGRAS), pedido = `FIGURAS DISPONÍVEIS:\n${lista}\n\n${recado ? 'RECADO DO REVISOR sobre a versão anterior deste vídeo (resolva):\n' + recado + '\n\n' : ''}ROTEIRO "${roteiro.titulo}":\n${cenasTxt}`;
  const conf = (r, i) => conferir(r, falas[i], { primeira: i === 0, tela: roteiro.cenas[i].tela }), pedir = async (...a) => { rel.pedidos++; return perguntar(...a); }, da = (d, i) => conf(d && d.cenas && d.cenas[i], i);
  let cenas = null;
  try {
    const d = await pedir(sis, pedido); cenas = falas.map((_, i) => da(d, i)); rel.consertos = cenas.flatMap((x, i) => x.problemas.map(q => `cena ${i + 1}: ${q}`));
    if (rel.consertos.length) try {
      const e = await pedir(sis, pedido + '\n\nSUA PRIMEIRA RESPOSTA:\n' + JSON.stringify(d) + '\n\nA CONFERÊNCIA ACHOU PROBLEMAS:\n- ' + rel.consertos.join('\n- ') + '\nDevolva o JSON inteiro de novo, corrigindo só isso.');
      cenas = cenas.map((x, i) => { const n = da(e, i); return n.receita.bonecos.length && n.problemas.length <= x.problemas.length ? n : x; });
    } catch (e) { rel.aviso = 'correção: ' + e.message; }
  } catch (e) { rel.erro = e.message; }
  const receitas = falas.map((_, i) => { if (cenas && cenas[i].receita.bonecos.length) return cenas[i].receita; rel.reserva.push(i + 1); return conf(reserva(i), i).receita; });
  D.variar(receitas, falas);
  if (fotografar && !rel.erro) try {
    const v = await pedir(sis + '\n\n=== AGORA O SEU PAPEL É OUTRO ===\n' + CRITICO, pedido + '\n\nRECEITAS ATUAIS:\n' + JSON.stringify(receitas), await fotografar(receitas));
    for (const x of (v && v.cenas) || []) { const i = Number(x.cena) - 1; if (!receitas[i]) continue; rel.notas[i] = Number(x.nota); if (!(Number(x.nota) < 7) || !x.receita) continue;
      const n = conf(x.receita, i); if (!n.receita.bonecos.length || n.problemas.length > 1) continue;
      receitas[i] = n.receita; rel.refeitas.push(`cena ${i + 1} (nota ${x.nota}): ${String(x.defeito || '').slice(0, 160)}`); rel.reserva = rel.reserva.filter(k => k !== i + 1); }
    D.variar(receitas, falas);
  } catch (e) { rel.aviso = 'olhada final: ' + e.message; }
  return { receitas, relatorio: rel };
}

// ---------------------------------------------------------------- receita + horários da fala → o que a página desenha
function preparar(linha, receitas) {
  return linha.map((x, i) => {
    const r = conferir(receitas[i], x.fala, { primeira: i === 0, tela: x.tela }).receita;
    const seg = (w, pad) => { const q = w && x.palavras.find(p => R.norm(p.p) === w); return q ? +(q.ini - x.ini - 0.08).toFixed(3) : pad; };
    const figs = R.marcarTempos(r, x.dur, seg, i), onde = id => { const o = r.bonecos.concat(r.elementos).find(q => q.id === id); return o ? o.x : null; };
    r.bonecos.forEach((b, n) => { b.em = b.quando ? seg(b.quando, .3) : b.entra === 'ja_esta' ? 0 : .12 + n * .25; let pos = b.x, antes = b.em + (b.entra === 'ja_esta' ? .1 : .5);
      b.acoes.forEach((a, k) => { a.em = Math.max(a.quando ? seg(a.quando, 1) : antes + (k ? 1 : 0), antes); antes = a.em + .35; if (a.alvo) a.alvo_x = onde(a.alvo);
        const outros = r.bonecos.filter(o => o !== b);
        if (['cai', 'dorme'].includes(a.faz)) { const livre = l => Math.min(l > 0 ? 97 - pos : pos - 3, ...outros.concat(r.elementos.filter(o => o.apoio !== 'ar')).filter(o => (o.x - pos) * l > 0).map(o => Math.abs(o.x - pos) - 6)); a.lado = livre(1) >= livre(-1) ? 1 : -1; }
        if (a.para_x == null) return;
        // chega perto, mas não para em cima de outro boneco
        const fica = o => o.acoes.reduce((x, q) => (q.para_x == null ? x : q.para_x), o.x), perto = outros.find(o => Math.abs(fica(o) - a.para_x) < 17); if (perto) a.para_x = num(fica(perto) + (pos <= fica(perto) ? -17 : 17), pos, 12, 88);
        a.dura = +Math.max(.45, Math.min(a.faz === 'corre' ? Math.abs(a.para_x - pos) / 75 : Math.abs(a.para_x - pos) / 34, Math.max(.5, x.dur - a.em - .3))).toFixed(2);
        // o objeto empurrado ou puxado vai junto, encostado nas mãos
        const e = a.alvo && ['empurra', 'puxa'].includes(a.faz) && r.elementos.find(q => q.id === a.alvo);
        if (e) { const d = a.para_x >= pos ? 1 : -1, lado = a.faz === 'empurra' ? d : -d, m = 9 + e.tam / 2; a.para_x = Math.min(88, Math.max(12, a.para_x)); const vai = Math.min(99 - e.tam / 2, Math.max(1 + e.tam / 2, a.para_x + lado * m)); a.para_x = Math.min(88, Math.max(12, vai - lado * m)); e.acoes = e.acoes.filter(q => q.faz !== 'quique').concat({ faz: 'anda', em: a.em, para_x: vai, dura: a.dura }); }
        pos = a.para_x; antes = a.em + a.dura; });
      // ritmo: quem ficou parado no fim da cena volta a gesticular
      const ult = b.acoes[b.acoes.length - 1]; if (ult.para_x != null && x.dur - antes > 1.2) b.acoes.push({ faz: 'explica', em: antes + .15 }); });
    r.cenario = PAPEIS[i % PAPEIS.length]; r.falas = x.palavras.map(p => [+(p.ini - x.ini).toFixed(2), +(p.fim - x.ini).toFixed(2)]);
    Object.assign(r.mascote, { desenho: 'palito', momentos: { bonecos: r.bonecos, dur: x.dur, humores: r.mascote.momentos } });
    Object.assign(r, { primeira: i === 0, ultima: i === linha.length - 1, passagem_antes: i ? receitas[i - 1].passagem : '' });
    return { tipo: x.tipo, ini: x.ini, dur: x.dur, tela: x.tela, receita: r, figs, legendas: P.legendas(x.palavras) };
  });
}
// o que palco.produzir precisa para fazer o vídeo com bonecos
const MODO = { nome: 'palito', dirigir, preparar, scripts: ['palito-kit.js'] };
module.exports = { MODO, conferir, dirigir, preparar, reserva, ACOES, ACESSORIOS, CARAS, PAPEIS, GENTE };
