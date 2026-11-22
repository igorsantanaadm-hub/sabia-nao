// 🕗 Agenda de publicação (Instagram e Facebook) — regras puras, sem internet (dá para testar).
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

// Próximo horário do canal (config.yml → horarios: 12h e 19h alternando por dia da semana)
// que ainda não tem outro vídeo agendado. Assim o teste 12h × 19h continua valendo.
function proximoLivre(cfg, ocupados = [], agora = new Date()) {
  const usados = new Set(ocupados.map(iso => new Date(iso).toISOString()));
  const p = c.partesBR(agora);
  for (let i = 0; i <= MAX_DIAS; i++) {
    const base = new Date(Date.UTC(p.ano, p.mes - 1, p.dia) + i * 86400000);
    const nome = c.DIAS[base.getUTCDay()];
    const [h, m] = String((cfg.horarios || {})[nome] || '12:00').split(':').map(Number);
    const d = emBR(base.getUTCFullYear(), base.getUTCMonth() + 1, base.getUTCDate(), h, m || 0);
    if (d.getTime() > agora.getTime() + 10 * 60000 && !usados.has(d.toISOString())) return d.toISOString();
  }
  return null;
}

// Dia em Brasília ("2026-11-24") de uma data ISO
function diaBR(iso) {
  const p = c.partesBR(new Date(iso));
  return p.ano + '-' + String(p.mes).padStart(2, '0') + '-' + String(p.dia).padStart(2, '0');
}

// Próximo DIA LIVRE no horário pedido (12h ou 19h): o primeiro dia, a partir de hoje, sem nenhum vídeo
// agendado nem publicado. ocupados = datas ISO dos vídeos agendados e dos já publicados.
function proximoDiaLivre(hora, ocupados = [], agora = new Date()) {
  const dias = new Set(ocupados.filter(Boolean).map(diaBR));
  const p = c.partesBR(agora);
  for (let i = 0; i <= MAX_DIAS; i++) {
    const base = new Date(Date.UTC(p.ano, p.mes - 1, p.dia) + i * 86400000);
    const d = emBR(base.getUTCFullYear(), base.getUTCMonth() + 1, base.getUTCDate(), hora, 0);
    if (d.getTime() > agora.getTime() + 10 * 60000 && !dias.has(diaBR(d.toISOString()))) return d.toISOString();
  }
  return null;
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

// "seg., 24/11" e "12h00" (para a /agenda)
const diaCurtoBR = iso => new Intl.DateTimeFormat('pt-BR', { timeZone: c.FUSO, weekday: 'short', day: '2-digit', month: '2-digit' }).format(new Date(iso));
const horaCurtaBR = iso => { const p = c.partesBR(new Date(iso)); return String(p.hora).padStart(2, '0') + 'h' + String(p.minuto).padStart(2, '0'); };

module.exports = { quandoHora, proximoLivre, proximoDiaLivre, diaBR, interpretarHorario, diaHoraBR, diaCurtoBR, horaCurtaBR, MAX_DIAS };
