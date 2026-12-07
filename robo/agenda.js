// 🕗 Agenda de publicação (edições 10h/19h e agenda automática do estoque) — regras puras, sem internet (dá para testar).
// Baseado no Robô Jararaca. Fuso de Brasília: UTC−3 o ano todo (o Brasil não tem mais horário de verão).
const c = require('./comum');

const MAX_DIAS = 60;
const DIAS_CURTOS = { dom: 0, seg: 1, ter: 2, qua: 3, qui: 4, sex: 5, sab: 6 };

// data em Brasília (ano, mês, dia) + hora:minuto → ISO em UTC
const emBR = (ano, mes, dia, hora, min) => new Date(Date.UTC(ano, mes - 1, dia, hora + 3, min, 0));

// "12h" e "19h": hoje, ou amanhã se já passou
function quandoHora(hora, agora = new Date()) {
  const p = c.partesBR(agora);
  let d = emBR(p.ano, p.mes, p.dia, hora, 0);
  if (d.getTime() <= agora.getTime() + 60000) d = new Date(d.getTime() + 86400000);
  return d.toISOString();
}

// "amanhã 12h" / "amanhã 19h": sempre o dia seguinte em Brasília
function amanhaHora(hora, agora = new Date()) {
  const p = c.partesBR(agora);
  return new Date(emBR(p.ano, p.mes, p.dia, hora, 0).getTime() + 86400000).toISOString();
}

// Edições do canal (decisão de 07/12/2026): duas por dia, todo dia, 10h e 19h (config.yml → edicoes).
// Antes era um horário por dia da semana (12h e 19h alternando).
function edicoes(cfg) {
  const lista = (Array.isArray(cfg.edicoes) && cfg.edicoes.length ? cfg.edicoes : ['10:00', '19:00'])
    .map(h => String(h).trim()).filter(h => /^\d{1,2}:\d{2}$/.test(h));
  return (lista.length ? lista : ['10:00', '19:00']).sort((a, b) => minutos(a) - minutos(b));
}
const minutos = h => { const [a, b] = h.split(':').map(Number); return a * 60 + b; };
const horaDe = h => Number(String(h).split(':')[0]);

// um horário "colado" num vídeo já agendado (menos de 3 h) conta como ocupado: assim um agendamento à mão às 12h
// segura a edição das 10h do mesmo dia, e dois vídeos não saem quase juntos
const FOLGA_MS = 3 * 3600000;

// Próximo horário de edição (10h ou 19h) que ainda não tem vídeo agendado perto dele.
function proximoLivre(cfg, ocupados = [], agora = new Date()) {
  const usados = ocupados.map(iso => Date.parse(iso)).filter(Number.isFinite);
  const p = c.partesBR(agora);
  for (let i = 0; i <= MAX_DIAS; i++) {
    const base = new Date(Date.UTC(p.ano, p.mes - 1, p.dia) + i * 86400000);
    for (const h of edicoes(cfg)) {
      const [hh, mm] = h.split(':').map(Number);
      const d = emBR(base.getUTCFullYear(), base.getUTCMonth() + 1, base.getUTCDate(), hh, mm);
      if (d.getTime() > agora.getTime() + 10 * 60000 && !usados.some(u => Math.abs(u - d.getTime()) < FOLGA_MS)) return d.toISOString();
    }
  }
  return null;
}

// ------------------------------------------------------------------ agenda automática (estoque → 10h/19h)
// ESTOQUE = vídeos aprovados que ainda não foram para nenhuma rede e não estão agendados.
// Ficam de fora: já publicado em alguma rede (Instagram, Facebook) ou já mandado ao Buffer (YouTube/TikTok),
// e os marcados com "fora_da_agenda" por você (cancelou o agendamento). Os curtos também ficam de fora, mas pela
// duração de agora (a marca "curto" serve só para avisar 1 vez): baixando o mínimo no config.yml, eles voltam.
const jaSaiu = p => Object.keys(p.redes || {}).length > 0 || Object.keys(p.buffer_auto || {}).length > 0 || !!p.buffer;
const noEstoque = p => p.status === 'video_aprovado' && !!p.video && !p.agendado && !jaSaiu(p) &&
  !(p.fora_da_agenda && !/^curto/.test(p.fora_da_agenda));
// mínimo da agenda: config.yml → agenda_min_seg (vazio = duracao_min_seg, o mínimo dos vídeos novos)
const minimoAgenda = cfg => Number(cfg.agenda_min_seg != null && cfg.agenda_min_seg !== '' ? cfg.agenda_min_seg : cfg.duracao_min_seg) || 0;
const curto = (p, cfg) => Number(p.video && p.video.duracao) < minimoAgenda(cfg);
const ordemAprovacao = (a, b) => String(a.video.aprovado_em || a.id).localeCompare(String(b.video.aprovado_em || b.id)) || a.id.localeCompare(b.id);

// O que a agenda automática faz agora (puro, testável):
//   curtos: vídeos do estoque abaixo do mínimo ainda não marcados (ficam de fora; marcar e avisar 1 vez)
//   agendar: [{ id, iso }] — do mais antigo aprovado para o mais novo, no próximo horário livre,
//            até ter "agenda_vagas" vídeos agendados no futuro (o Buffer grátis aceita só 10 posts na fila)
//   estoque: quantos sobram esperando vaga
function planoAgenda(pautas, cfg, agora = new Date()) {
  const futuros = pautas.filter(p => p.agendado && Date.parse(p.agendado) > agora.getTime()).map(p => p.agendado);
  const candidatos = pautas.filter(noEstoque);
  const curtos = candidatos.filter(p => curto(p, cfg) && !p.fora_da_agenda).map(p => p.id);
  const fila = candidatos.filter(p => !curto(p, cfg)).sort(ordemAprovacao);
  const vagas = Math.max(0, (Number(cfg.agenda_vagas) || 4) - futuros.length);
  const ocupados = futuros.slice(), agendar = [];
  for (const p of fila.slice(0, vagas)) {
    const iso = proximoLivre(cfg, ocupados, agora);
    if (!iso) break;
    agendar.push({ id: p.id, iso });
    ocupados.push(iso);
  }
  return { curtos, agendar, estoque: fila.length - agendar.length, agendados: futuros.length + agendar.length };
}

// Horário escrito: "19h", "19:30", "hoje 21h", "amanhã 8h", "sex 18h30", "22/11 9h", "22/11/2026 09:00".
// Sem dia: hoje, ou amanhã se a hora já passou. Dia da semana: a próxima vez que ele cair.
// Devolve { iso } ou { erro } (o erro vai direto para o Telegram, então é escrito para gente).
function interpretarHorario(texto, agora = new Date()) {
  let t = String(texto || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim();
  const p = c.partesBR(agora);
  let ano = p.ano, mes = p.mes, dia = p.dia, regra = 'livre';
  const dm = t.match(/\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2}|\d{4}))?\b/);
  if (dm) {
    dia = Number(dm[1]); mes = Number(dm[2]);
    if (dm[3]) ano = Number(dm[3].length === 2 ? '20' + dm[3] : dm[3]);
    regra = 'data'; t = t.replace(dm[0], ' ');
  } else if (/\bhoje\b/.test(t)) regra = 'hoje';
  else if (/\bamanha\b/.test(t)) regra = 'amanha';
  else {
    const ds = t.match(/\b(dom|seg|ter|qua|qui|sex|sab)[a-z-]*/);
    if (ds) { regra = 'semana:' + DIAS_CURTOS[ds[1]]; t = t.replace(ds[0], ' '); }
  }
  const hm = t.match(/\b(\d{1,2})\s*(?:h|:)\s*(\d{2})?\b/);
  if (!hm) return { erro: 'não achei a hora. Escreva com "h" ou ":", por exemplo "19h", "18h30" ou "sex 9:15".' };
  const hora = Number(hm[1]), min = Number(hm[2] || 0);
  if (hora > 23 || min > 59) return { erro: 'hora inválida: ' + hm[0].trim() };
  let d = emBR(ano, mes, dia, hora, min);
  if (regra === 'data') {
    const chk = new Date(Date.UTC(ano, mes - 1, dia));
    if (chk.getUTCMonth() !== mes - 1 || chk.getUTCDate() !== dia) return { erro: 'data inválida: ' + dm[0] };
  }
  if (regra === 'amanha') d = new Date(d.getTime() + 86400000);
  if (regra === 'livre' && d <= agora) d = new Date(d.getTime() + 86400000);
  if (regra.startsWith('semana:')) {
    const alvo = Number(regra.split(':')[1]);
    let mais = (alvo - p.semana + 7) % 7;
    if (mais === 0 && d <= agora) mais = 7;
    d = new Date(d.getTime() + mais * 86400000);
  }
  if (d.getTime() <= agora.getTime() + 60000) return { erro: 'esse horário já passou (' + diaHoraBR(d.toISOString()) + ').' };
  if (d.getTime() > agora.getTime() + MAX_DIAS * 86400000) return { erro: 'só dá para agendar até ' + MAX_DIAS + ' dias à frente.' };
  return { iso: d.toISOString() };
}

// "qui., 26/11, 19:00"
const diaHoraBR = iso => new Intl.DateTimeFormat('pt-BR', { timeZone: c.FUSO, weekday: 'short', day: '2-digit', month: '2-digit',
  hour: '2-digit', minute: '2-digit' }).format(new Date(iso));

module.exports = { quandoHora, amanhaHora, proximoLivre, interpretarHorario, diaHoraBR, MAX_DIAS,
  edicoes, horaDe, noEstoque, jaSaiu, curto, minimoAgenda, planoAgenda };
