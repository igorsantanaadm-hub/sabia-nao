// ⏱️ Linha do tempo do vídeo — regras puras (sem internet nem navegador), então dá para testar.
// Recebe o roteiro, a duração de cada frase da narração e as imagens, e diz O QUE aparece EM CADA SEGUNDO:
// cenas (com 1 ou 2 imagens e o movimento de cada uma), legendas palavra por palavra e efeitos sonoros.
// Quem desenha é o robo/visual.js (página animada); quem junta o som é o robo/video.js.
const F = require('./formatos');
const voz = require('./voz');

// Movimentos de câmera, um diferente a cada imagem (o vídeo nunca fica parado)
const MOVIMENTOS = ['aproxima', 'esquerda', 'afasta', 'direita', 'sobe'];

// Cores de fundo por categoria (o polvo, a fonte e o resto da marca não mudam)
const PALETAS = {
  padrao: ['#2ED3C6', '#19B5A9', '#109488'],
  animais: ['#2ED3C6', '#19B5A9', '#109488'],
  'espaço': ['#4B3BA8', '#2B1F6B', '#140E3D'],
  'corpo humano': ['#7ED6F2', '#3FB4E0', '#2585B0'],
  'história': ['#E9B872', '#C98E3E', '#9A6524'],
  'objetos do dia a dia': ['#8FA6FF', '#5B74F0', '#3B4FC4'],
  comida: ['#FFB347', '#F28C28', '#C9661A'],
  Brasil: ['#4CD07D', '#1FA65A', '#13783F'],
  'ciência do cotidiano': ['#B07CFF', '#8A4FE0', '#6230B3'],
};

const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
// a legenda repete o título da tela? (aí ela some no gancho, para não mostrar a mesma frase duas vezes)
function repete(a, b) {
  const pa = new Set(norm(a).split(' ').filter(w => w.length > 2)), pb = norm(b).split(' ').filter(w => w.length > 2);
  if (!pa.size || !pb.length) return false;
  return pb.filter(w => pa.has(w)).length / Math.min(pa.size, pb.length) >= 0.7;
}

// Número do formato "numero" para a contagem subir na tela: "1.500.000" → 1500000. Decimal ou estranho → null (só aparece).
function valorNumero(texto) {
  const s = String(texto || '').trim();
  if (/^\d{1,3}(\.\d{3})+$/.test(s)) return Number(s.replace(/\./g, ''));
  if (/^\d+$/.test(s)) return Number(s);
  return null;
}

// blocos: os blocos da narração (producao.montarBlocos), cada frase já com .duracao
// imagens: { gancho: 'caminho.jpg', 'c0a': ..., 'c0b': ... } (chave da cena i: 'c' + i + 'a' / 'b')
function montarLinha(roteiro, blocos, imagens = {}, categoria = '') {
  const k = roteiro;
  const formato = F.FORMATOS[k.formato] ? k.formato : 'fato';
  const cenas = [], legendas = [], efeitos = [];
  let t = 0, nImg = 0, nItem = 0;
  const totalItens = (k.cenas || []).filter(x => x.papel === 'item').length;
  for (const b of blocos) {
    const dur = b.frases.reduce((a, f) => a + f.duracao, 0);
    const cenaRot = b.tipo === 'cena' ? (k.cenas || [])[b.cena] || {} : {};
    const papel = b.tipo === 'cena' ? (cenaRot.papel || 'normal') : b.tipo;   // 'gancho' | 'fechamento' | papel da cena
    const cena = { tipo: b.tipo, papel, inicio: t, fim: t + dur, imagens: [] };
    if (b.tipo === 'gancho') cena.tela = k.gancho_tela;
    else if (b.tipo === 'fechamento') cena.tela = formato === 'quiz' ? 'Acertou? *Comenta* aí!' : 'E você, *sabia*?';
    else cena.tela = cenaRot.tela;
    if (papel === 'item') cena.item = totalItens - nItem++;          // conta 3, 2, 1
    // imagens: gancho 1; cena normal 1 ou 2 (a segunda entra na metade); quiz e contagem sem imagem
    const chaves = b.tipo === 'gancho' ? ['gancho'] : b.tipo === 'cena' && !F.SEM_IMAGEM.includes(papel) ? ['c' + b.cena + 'a', 'c' + b.cena + 'b'] : [];
    const existentes = chaves.filter(ch => imagens[ch]);
    existentes.forEach((ch, i) => {
      const parte = dur / existentes.length;
      cena.imagens.push({ src: imagens[ch], inicio: t + i * parte, fim: t + (i + 1) * parte, mov: MOVIMENTOS[nImg++ % MOVIMENTOS.length] });
    });
    // legendas: cada frase vira pedaços curtos; cada pedaço, palavras com tempo próprio (karaokê)
    let tf = t;
    for (const f of b.frases) {
      const pedacos = voz.dividirLegenda(f.texto);
      const durs = voz.repartirDuracao(pedacos, f.duracao);
      pedacos.forEach((p, i) => {
        const palavras = p.split(/\s+/).filter(Boolean);
        const dp = voz.repartirDuracao(palavras, durs[i]);
        let tp = tf;
        const esconder = b.tipo === 'fechamento' || (b.tipo === 'gancho' && repete(cena.tela, p));
        if (!esconder) legendas.push({ inicio: tf, fim: tf + durs[i], palavras: palavras.map((w, j) => { const x = { texto: w, inicio: tp, fim: tp + dp[j] }; tp += dp[j]; return x; }) });
        tf += durs[i];
      });
    }
    // efeitos sonoros: "whoosh" a cada troca de cena; "pop" nas revelações; tique-taque na contagem
    if (t > 0.05) efeitos.push({ t, tipo: 'whoosh' });
    if (['veredito', 'numero', 'item', 'fechamento'].includes(papel)) efeitos.push({ t: t + 0.12, tipo: 'pop' });
    if (papel === 'resposta') efeitos.push({ t: t + 0.12, tipo: 'acerto' });
    if (papel === 'contagem') for (let i = 0; i < 3; i++) efeitos.push({ t: t + i * dur / 3, tipo: 'tique' });
    cenas.push(cena);
    t += dur;
  }
  const certa = F.LETRAS.indexOf(k.quiz_correta);
  return {
    duracao: t, formato, selo: F.FORMATOS[formato].selo, cores: PALETAS[categoria] || PALETAS.padrao,
    cenas, legendas, efeitos: efeitos.filter(e => e.t < t - 0.1),
    quiz: formato === 'quiz' ? { alternativas: k.quiz_alternativas || [], certa } : null,
    veredito: formato === 'mito' ? k.veredito : null,
    numero: formato === 'numero' ? { texto: String(k.numero_valor || ''), valor: valorNumero(k.numero_valor), rotulo: k.numero_rotulo || '' } : null,
  };
}

module.exports = { montarLinha, PALETAS, MOVIMENTOS, valorNumero, repete };
