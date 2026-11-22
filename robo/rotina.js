// 🗓️ Robô Sabia Não? — RESUMO DIÁRIO (21h37)
// Conta como está a fila, avisa se vai faltar vídeo para o lote de sábado e lembra do que está parado.
const fs = require('fs');
const path = require('path');
const c = require('./comum');

const ESTADOS = [
  ['aguardando', '🕐', 'esperando sua decisão'],
  ['guardada', '💾', 'guardadas'],
  ['aprovada', '⏳', 'em produção de vídeo'],
  ['com_video', '🎬', 'vídeo esperando sua aprovação'],
  ['video_aprovado', '✅', 'prontos para o lote'],
  ['no_lote', '📦', 'no lote desta semana'],
];

// Quantos dias faltam para o próximo sábado (dia do lote)
function diasAteSabado(agora = new Date()) {
  return (6 - c.partesBR(agora).semana + 7) % 7;
}

function resumo(pautas, cfg, agora = new Date()) {
  const conta = e => pautas.filter(p => p.status === e).length;
  const prontos = conta('video_aprovado');
  const alvo = Math.min(7, cfg.fila_alvo || 9);
  const faltam = diasAteSabado(agora);
  const l = ['🌙 Resumo de ' + c.dataBR(agora)];
  for (const [estado, icone, texto] of ESTADOS) { const n = conta(estado); if (n) l.push(icone + ' ' + n + ' ' + texto); }
  l.push('');
  l.push('📦 Fila para o lote: ' + prontos + ' de ' + alvo + (faltam ? ' · faltam ' + faltam + ' dia(s) para o lote' : ' · o lote sai hoje'));
  if (prontos < alvo) {
    const porDia = faltam > 0 ? Math.ceil((alvo - prontos) / faltam) : alvo - prontos;
    l.push(prontos === 0
      ? '👉 Nenhum vídeo pronto ainda. Aprove as pautas da manhã para a produção começar.'
      : '👉 Para fechar o lote: aprovar cerca de ' + porDia + ' vídeo(s) por dia até sábado.');
  } else l.push('🎉 Fila completa para o lote de sábado.');
  // pauta aprovada há mais de 3 horas sem vídeo = a produção travou ou foi cancelada pelo GitHub
  const travadas = pautas.filter(p => p.status === 'aprovada' && !p.video && p.aprovada_em &&
    agora - Date.parse(p.aprovada_em) > 3 * 3600000).map(p => p.id);
  if (travadas.length) l.push('⚠️ Aprovadas há mais de 3 h e ainda sem vídeo: ' + travadas.join(', ') +
    '. Abra a aba Actions → "Produzir vídeo" → "Run workflow" (deixe o campo vazio: ele faz a fila toda, um por vez).');
  // Instagram e Facebook: o que está agendado
  const agendados = pautas.filter(p => p.agendado).sort((a, b) => String(a.agendado).localeCompare(String(b.agendado)));
  if (agendados.length) l.push('📲 ' + agendados.length + ' agendado(s) no Instagram/Facebook · próximo: ' +
    agendados[0].id + ' em ' + require('./agenda').diaHoraBR(agendados[0].agendado));
  // métricas (lidas pouco antes, no mesmo workflow): soma da semana e o melhor vídeo
  const metricas = c.lerJsonl(c.ARQ.metricas);
  if (metricas.length) {
    const semana = require('./relatorio').videosDoPeriodo(pautas, metricas, agora, 7);
    const melhor = semana.slice().sort((a, b) => b.views - a.views)[0];
    if (semana.length) l.push('📈 Últimos 7 dias: ' + semana.reduce((a, v) => a + v.views, 0) + ' visualizações (Instagram + Facebook)' +
      (melhor && melhor.views ? ' · melhor: ' + melhor.id + ' (' + melhor.views + ')' : ''));
  }
  const paradas = pautas.filter(p => p.status === 'aguardando').length;
  if (paradas >= 6) l.push('⚠️ ' + paradas + ' pautas esperando decisão: use 🗑 nas que não quer, para o robô não repetir o assunto.');
  return l.join('\n');
}

async function principal() {
  try {
    const pautas = fs.existsSync(c.ARQ.pautas)
      ? fs.readdirSync(c.ARQ.pautas).filter(a => a.endsWith('.json')).map(a => c.lerJson(path.join(c.ARQ.pautas, a), null)).filter(Boolean)
      : [];
    let texto = resumo(pautas, c.lerConfig());
    // aviso das métricas (gravado pelo robo/metricas.js minutos antes, no mesmo workflow)
    const hoje = c.lerJson(path.join(c.RAIZ, '.metricas-hoje.json'), null);
    if (hoje) {
      const aviso = require('./metricas').textoPermissao(hoje.avisos);
      if (aviso) texto += '\n\n' + aviso;
      if (hoje.erros && hoje.erros.length) texto += '\n⚠️ Métricas com erro: ' + hoje.erros.slice(0, 2).join(' · ');
    }
    // confere todo dia se o token da Meta ainda vale (venceu em 22/11 sem ninguém perceber até a publicação falhar)
    if (process.env.META_TOKEN) {
      const meta = require('./meta');
      const v = await meta.validadeToken();
      const perto = v.valido && !v.nunca && Date.parse(v.vence_em) - Date.now() < 7 * 86400000;
      if (!v.valido || perto || (v.valido && !v.nunca)) texto += '\n\n' + meta.textoValidade(v);
    }
    await c.telegram(texto);
  } catch (e) {
    await c.avisarErro('resumo diário', e);
    process.exit(1);
  }
}

if (require.main === module) principal();
module.exports = { resumo, diasAteSabado };
