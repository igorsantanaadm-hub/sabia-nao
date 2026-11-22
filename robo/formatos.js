// 🎞️ Formatos dos vídeos do Sabia Não? — regras puras (sem internet), então dá para testar.
// Cada pauta sai num formato. Quem escolhe a ORDEM de preferência é o código (meta da semana no config.yml,
// o que combina com o fato, nada de mais de N iguais seguidos). A IA escolhe o melhor da lista para o fato.
// Depois, o código confere se o roteiro seguiu a estrutura do formato; se veio quebrado, vira "fato" e avisa.
const c = require('./comum');

// papel de cada cena (o visual muda conforme o papel)
const PAPEIS = ['normal', 'alternativas', 'contagem', 'resposta', 'veredito', 'item', 'numero'];
// cenas que não usam imagem gerada (a tela é só texto: alternativas do quiz, contagem)
const SEM_IMAGEM = ['alternativas', 'contagem', 'resposta'];

const FORMATOS = {
  fato: { nome: '🤔 Fato surpreendente', selo: '' },
  mito: { nome: '❓ Mito ou Verdade?', selo: 'MITO OU VERDADE?' },
  quiz: { nome: '🧠 Quiz A, B ou C', selo: 'QUIZ' },
  top3: { nome: '🏆 Top 3', selo: 'TOP 3' },
  numero: { nome: '🔢 Número absurdo', selo: 'NÚMERO ABSURDO' },
};
// códigos dos botões do Telegram (2 letras, para caber no limite de 64 bytes)
const BOTAO = { ft: 'fato', fi: 'mito', fq: 'quiz', f3: 'top3', fn: 'numero' };

const confirmadas = checagem => ((checagem && checagem.afirmacoes) || []).filter(a => a.status === 'CONFIRMADO');

// Quais formatos combinam com este fato? Top 3 precisa de 3 afirmações confirmadas; Número absurdo, de um número confirmado.
function elegiveis(checagem) {
  const lista = ['fato', 'mito', 'quiz'];
  const conf = confirmadas(checagem);
  if (conf.length >= 3) lista.push('top3');
  if (/\d/.test(conf.map(a => a.texto).join(' ') + ' ' + ((checagem && checagem.fato_corrigido) || ''))) lista.push('numero');
  return lista;
}

// Segunda-feira (AAAA-MM-DD em Brasília) da semana de uma data: a meta é contada de segunda a domingo
function semanaDe(data) {
  const p = c.partesBR(new Date(data));
  const seg = new Date(Date.UTC(p.ano, p.mes - 1, p.dia) - ((p.semana + 6) % 7) * 86400000);
  return seg.toISOString().slice(0, 10);
}
const formatoDa = p => (p.roteiro && p.roteiro.formato) || 'fato';

// Ordem de preferência dos formatos para a próxima pauta.
// pautas: todas as pautas (conta as APROVADAS desta semana) · hojeJa: formatos das outras pautas de hoje (para variar as 3 opções)
function ordemDePreferencia(cfg, pautas, eleg, hojeJa = [], agora = new Date()) {
  const meta = Object.assign({}, cfg.formatos || { fato: 1 });
  const semana = semanaDe(agora);
  const aprovadas = (pautas || []).filter(p => p.aprovada_em && p.status !== 'descartada').sort((a, b) => String(a.aprovada_em).localeCompare(String(b.aprovada_em)));
  const usados = {};
  for (const p of aprovadas) if (semanaDe(p.aprovada_em) === semana) usados[formatoDa(p)] = (usados[formatoDa(p)] || 0) + 1;
  // nunca mais que N iguais seguidos (padrão 3)
  const max = Number(cfg.formato_max_seguido || 3);
  const ultimos = aprovadas.slice(-max).map(formatoDa);
  const cansado = ultimos.length >= max && ultimos.every(f => f === ultimos[0]) ? ultimos[0] : null;
  let lista = eleg.filter(f => FORMATOS[f] && Number(meta[f] || 0) > 0 && f !== cansado);
  if (!lista.length) lista = eleg.includes('fato') && cansado !== 'fato' ? ['fato'] : eleg.slice(0, 1);
  const falta = f => Number(meta[f] || 0) - (usados[f] || 0);
  return lista.sort((a, b) => (hojeJa.includes(a) - hojeJa.includes(b)) || (falta(b) - falta(a)) || (Number(meta[b] || 0) - Number(meta[a] || 0)));
}

// ------------------------------------------------------------------ conferência do roteiro
const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
const LETRAS = ['A', 'B', 'C'];

// Confere a estrutura do formato. Devolve a lista de alertas. Se a estrutura estiver quebrada,
// o roteiro volta para "fato" (todas as cenas normais) — o vídeo nunca sai com tela quebrada.
function validar(roteiro, permitidos) {
  const k = roteiro;
  const alertas = [];
  k.cenas = k.cenas || [];
  for (const cena of k.cenas) if (!PAPEIS.includes(cena.papel)) cena.papel = 'normal';
  if (!FORMATOS[k.formato]) k.formato = 'fato';
  if (permitidos && permitidos.length && !permitidos.includes(k.formato))
    alertas.push('a IA escolheu o formato ' + k.formato + ', que não estava na lista desta pauta');
  const papeis = k.cenas.map(x => x.papel);
  const idx = p => papeis.indexOf(p);
  let quebrado = '';
  if (k.formato === 'quiz') {
    const alt = (k.quiz_alternativas || []).map(x => String(x || '').trim()).filter(Boolean);
    if (alt.length !== 3) quebrado = 'o quiz precisa de 3 alternativas';
    else if (!LETRAS.includes(String(k.quiz_correta || '').toUpperCase())) quebrado = 'o quiz não disse qual é a alternativa certa';
    else if (idx('alternativas') < 0 || idx('resposta') < idx('alternativas')) quebrado = 'o quiz precisa da cena de alternativas antes da resposta';
    else {
      k.quiz_correta = String(k.quiz_correta).toUpperCase();
      const certa = alt[LETRAS.indexOf(k.quiz_correta)];
      const fala = norm(k.cenas[idx('resposta')].fala);
      const chaves = norm(certa).split(' ').filter(w => w.length > 3);
      if (!fala.includes('letra ' + k.quiz_correta.toLowerCase()) && !(chaves.length && chaves.some(w => fala.includes(w))))
        alertas.push('a fala da resposta do quiz não diz a alternativa certa (' + k.quiz_correta + ': ' + certa + '): confira');
    }
  } else if (k.formato === 'mito') {
    k.veredito = String(k.veredito || '').toUpperCase();
    if (!['MITO', 'VERDADE'].includes(k.veredito)) quebrado = 'faltou dizer se é MITO ou VERDADE';
    else if (idx('veredito') < 0) quebrado = 'faltou a cena do veredito';
    else if (!norm(k.cenas[idx('veredito')].fala).includes(norm(k.veredito)))
      alertas.push('a fala do veredito não diz "' + k.veredito.toLowerCase() + '": confira');
  } else if (k.formato === 'top3') {
    if (papeis.filter(p => p === 'item').length !== 3) quebrado = 'o Top 3 precisa de exatamente 3 cenas de item';
  } else if (k.formato === 'numero') {
    if (!/\d/.test(String(k.numero_valor || ''))) quebrado = 'faltou o número em algarismos';
    else if (idx('numero') < 0) quebrado = 'faltou a cena do número';
  }
  if (quebrado) {
    alertas.push('formato ' + FORMATOS[k.formato].nome + ' veio incompleto (' + quebrado + '): o vídeo sai como fato surpreendente');
    k.formato = 'fato';
  }
  if (k.formato === 'fato') for (const cena of k.cenas) cena.papel = 'normal';
  return alertas;
}

// Texto curto do formato para a mensagem da pauta no Telegram
function resumoFormato(k) {
  const f = FORMATOS[k.formato] || FORMATOS.fato;
  const l = ['🎞️ Formato: ' + f.nome];
  if (k.formato === 'quiz') (k.quiz_alternativas || []).forEach((a, i) => l.push('   ' + LETRAS[i] + ') ' + a + (LETRAS[i] === k.quiz_correta ? ' ✅' : '')));
  if (k.formato === 'mito') l.push('   Veredito: ' + k.veredito);
  if (k.formato === 'numero') l.push('   Número: ' + k.numero_valor + ' ' + (k.numero_rotulo || ''));
  return l.join('\n');
}

module.exports = { FORMATOS, PAPEIS, SEM_IMAGEM, BOTAO, LETRAS, elegiveis, semanaDe, ordemDePreferencia, validar, resumoFormato };
