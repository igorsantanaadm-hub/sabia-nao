// 🤔 Recepção do Robô Sabia Não? na Cloudflare (copiada do Robô Jararaca v6.0, plano grátis).
// O Telegram entrega cada clique aqui (webhook). O Worker responde "recebido" na hora, guarda o clique
// numa fila e manda o GitHub rodar o robô AGORA. O trabalho pesado (vídeo, IA, publicação) continua no GitHub.
// Também é o despertador dos agendamentos: no minuto marcado, chama o GitHub para publicar.
//
// Rotas:
//   POST /telegram                 ← o Telegram (confere o cabeçalho secreto do webhook)
//   GET  /robo/fila                ← o robô lê os cliques guardados            (Authorization: Bearer ROBO_SECRET)
//   POST /robo/fila/confirmar      ← o robô confirma até um update_id {ate}     (idem)
//   POST /robo/agenda              ← o robô marca/desmarca {id, quando|null}    (idem)
//   GET  /robo/agenda              ← consulta a agenda                          (idem)
//   POST /robo/midia?nome=X.mp4    ← o robô guarda um vídeo (corpo = arquivo)   (idem; some sozinho em 70 dias)
//   GET  /midia/X.mp4              → link PÚBLICO do vídeo (o Buffer busca daqui na hora de publicar)
//   GET  /instalar?chave=…         → liga o webhook do Telegram apontando para cá
//   GET  /desinstalar?chave=…      → desliga o webhook (o robô volta a buscar de 2 em 2 horas)
//
// Segredos (wrangler secret put): TELEGRAM_TOKEN, TELEGRAM_CHAT_ID, GITHUB_TOKEN, ROBO_SECRET, WEBHOOK_SECRET
// Variável (wrangler.toml): GITHUB_REPO = "dono/repositorio"
import { DurableObject } from 'cloudflare:workers';

const json = (obj, status = 200) => new Response(JSON.stringify(obj), { status, headers: { 'content-type': 'application/json; charset=utf-8' } });
const texto = (t, status = 200) => new Response(t, { status, headers: { 'content-type': 'text/plain; charset=utf-8' } });

// comparação sem vazar tempo (evita adivinhar o segredo letra por letra)
function igual(a, b) {
  a = String(a || '').trim(); b = String(b || '').trim();   // segredo colado com Enter/espaço no fim não pode quebrar tudo
  if (!a || !b || a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

async function tg(env, metodo, corpo) {
  const r = await fetch('https://api.telegram.org/bot' + String(env.TELEGRAM_TOKEN || '').trim() + '/' + metodo, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(corpo) });
  return r.json().catch(() => ({ ok: false, description: 'HTTP ' + r.status }));
}

// manda o GitHub rodar o workflow "Cliques do Telegram" (evento repository_dispatch)
async function disparar(env, tipo) {
  const r = await fetch('https://api.github.com/repos/' + env.GITHUB_REPO + '/dispatches', {
    method: 'POST',
    headers: { authorization: 'Bearer ' + String(env.GITHUB_TOKEN || '').trim(), accept: 'application/vnd.github+json',
      'x-github-api-version': '2022-11-28', 'user-agent': 'sabia-nao-worker', 'content-type': 'application/json' },
    body: JSON.stringify({ event_type: tipo }) });
  if (r.status !== 204) throw new Error('GitHub respondeu ' + r.status + ': ' + (await r.text()).slice(0, 200));
}

// quem mandou o update (clique ou mensagem)
const autor = u => String(((u.callback_query || u.message || {}).from || {}).id || '');

export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url);
    const central = env.SABIA.get(env.SABIA.idFromName('sabia'));

    // ---- o Telegram entregando um clique
    if (url.pathname === '/telegram' && req.method === 'POST') {
      if (!igual(req.headers.get('x-telegram-bot-api-secret-token'), env.WEBHOOK_SECRET)) return texto('não', 401);
      const u = await req.json().catch(() => null);
      if (!u || typeof u.update_id !== 'number') return texto('ok');
      // só o dono manda no robô; clique de outra pessoa só tem o reloginho apagado
      if (autor(u) !== String(env.TELEGRAM_CHAT_ID || '').trim()) {
        if (u.callback_query) ctx.waitUntil(tg(env, 'answerCallbackQuery', { callback_query_id: u.callback_query.id }));
        return texto('ok');
      }
      // diferente do Jararaca: o Sabia também entende comandos escritos (/tema, /fila…), então guarda toda mensagem sua
      // guarda ANTES de responder: se falhar, devolve erro e o Telegram entrega de novo
      await central.fetch('https://central/guardar', { method: 'POST', body: JSON.stringify(u) });
      if (u.callback_query) ctx.waitUntil(tg(env, 'answerCallbackQuery', { callback_query_id: u.callback_query.id, text: '⏳ recebido — o robô responde em 1 a 2 min' })
        .then(r => console.log('recebido ' + u.update_id + ': ' + (r.ok ? 'ok' : 'RECUSADO — ' + r.description))));
      // se o GitHub não atender agora, o clique continua na fila e a rodada de segurança pega
      ctx.waitUntil(disparar(env, 'telegram').then(() => console.log('GitHub chamado (' + u.update_id + ')'), e => console.log('disparo falhou: ' + e.message)));
      return texto('ok');
    }

    // ---- o robô (GitHub Actions) conversando com a fila e a agenda
    // ---- link público de um vídeo guardado (o Buffer e as redes baixam daqui)
    if (url.pathname.startsWith('/midia/') && (req.method === 'GET' || req.method === 'HEAD')) {
      const r = await central.fetch('https://central/midia/ler?nome=' + encodeURIComponent(url.pathname.slice(7)));
      return req.method === 'HEAD' ? new Response(null, { status: r.status, headers: r.headers }) : r;
    }

    if (url.pathname.startsWith('/robo/')) {
      if (!String(env.ROBO_SECRET || '').trim() || !igual(req.headers.get('authorization'), 'Bearer ' + String(env.ROBO_SECRET).trim())) return json({ ok: false, erro: 'sem autorização' }, 401);
      // vídeo: o corpo é binário (não pode virar texto)
      if (url.pathname === '/robo/midia' && req.method === 'POST')
        return central.fetch('https://central/midia/guardar' + url.search, { method: 'POST', body: await req.arrayBuffer() });
      return central.fetch('https://central' + url.pathname.slice(5), { method: req.method, body: req.method === 'POST' ? await req.text() : undefined });
    }

    // ---- ligar / desligar o webhook (abre no navegador uma vez)
    if (url.pathname === '/instalar' || url.pathname === '/desinstalar') {
      if (!igual(url.searchParams.get('chave'), env.ROBO_SECRET)) return texto('chave errada', 401);
      // diz SEMPRE em qual bot está mexendo: um token trocado ligaria o webhook no bot errado (aconteceu na instalação)
      const eu = await tg(env, 'getMe', {});
      const bot = eu.ok ? '@' + eu.result.username + ' (' + eu.result.first_name + ')' : '⚠️ token não aceito pelo Telegram: ' + eu.description;
      if (url.pathname === '/desinstalar') {
        const r = await tg(env, 'deleteWebhook', { drop_pending_updates: false });
        return texto('Bot: ' + bot + '\n' + (r.ok ? '✅ webhook desligado. O robô volta a buscar os cliques sozinho — apague o arquivo cloudflare/endereco.txt no GitHub.' : '⚠️ ' + r.description));
      }
      const r = await tg(env, 'setWebhook', { url: url.origin + '/telegram', secret_token: String(env.WEBHOOK_SECRET || '').trim(),
        allowed_updates: ['callback_query', 'message'], drop_pending_updates: false, max_connections: 5 });
      const info = await tg(env, 'getWebhookInfo', {});
      return texto('Bot: ' + bot + '\n' + (r.ok ? '✅ webhook ligado: ' + url.origin + '/telegram\nCliques esperando no Telegram: ' + ((info.result || {}).pending_update_count || 0) + ' (chegam aqui em seguida).' : '⚠️ ' + r.description));
    }

    return texto('🤔 Sabia Não?: recepção no ar.');
  }
};

// A "central": um único objeto durável guarda a fila de cliques e a agenda, com consistência forte
// (o que foi gravado aparece na leitura seguinte) e um despertador (alarm) para os agendamentos.
export class Central extends DurableObject {
  async fetch(req) {
    const caminho = new URL(req.url).pathname;
    const st = this.ctx.storage;
    // ---- vídeos (antes de ler o corpo como JSON: aqui ele é binário)
    if (caminho === '/midia/guardar') return this.guardarMidia(new URL(req.url).searchParams.get('nome'), await req.arrayBuffer());
    if (caminho === '/midia/ler') return this.lerMidia(new URL(req.url).searchParams.get('nome'));
    const corpo = req.method === 'POST' ? await req.json().catch(() => ({})) : {};

    if (caminho === '/guardar') {
      // chave com zeros à esquerda: a listagem sai na ordem dos cliques
      await st.put('u:' + String(corpo.update_id).padStart(16, '0'), corpo);
      return json({ ok: true });
    }
    if (caminho === '/fila') {
      const fila = await st.list({ prefix: 'u:', limit: 100 });
      return json({ ok: true, result: [...fila.values()] });
    }
    if (caminho === '/fila/confirmar') {
      const ate = Number(corpo.ate);
      if (!Number.isFinite(ate)) return json({ ok: false, erro: 'faltou "ate"' }, 400);
      const fila = await st.list({ prefix: 'u:' });
      const apagar = [...fila.entries()].filter(([, u]) => u.update_id <= ate).map(([k]) => k);
      for (let i = 0; i < apagar.length; i += 128) await st.delete(apagar.slice(i, i + 128));
      return json({ ok: true, apagados: apagar.length });
    }
    if (caminho === '/agenda') {
      const agenda = (await st.get('agenda')) || {};
      if (req.method === 'POST') {
        if (!/^S\d{6}-\d+$/.test(String(corpo.id || ''))) return json({ ok: false, erro: 'id inválido' }, 400);
        if (corpo.quando && Number.isFinite(Date.parse(corpo.quando))) agenda[corpo.id] = new Date(corpo.quando).toISOString();
        else delete agenda[corpo.id];
        await st.put('agenda', agenda);
        await this.programar(agenda);
      }
      return json({ ok: true, agenda, despertador: await st.getAlarm() });
    }
    return json({ ok: false, erro: 'rota desconhecida' }, 404);
  }

  // Vídeos guardados em pedaços de 1 MB (cada valor guardado aceita no máximo 2 MB) e apagados depois de 70 dias
  // (o agendamento vai até 60 dias à frente e o Buffer baixa o vídeo só na hora de publicar).
  async guardarMidia(nome, dados) {
    if (!/^[A-Za-z0-9._-]{1,80}$/.test(String(nome || ''))) return json({ ok: false, erro: 'nome inválido' }, 400);
    if (!dados || !dados.byteLength) return json({ ok: false, erro: 'arquivo vazio' }, 400);
    if (dados.byteLength > 60 * 1024 * 1024) return json({ ok: false, erro: 'arquivo maior que 60 MB' }, 400);
    const st = this.ctx.storage;
    await this.limparMidia(nome);
    const PEDACO = 1024 * 1024, partes = Math.ceil(dados.byteLength / PEDACO);
    for (let i = 0; i < partes; i++) await st.put('m:' + nome + ':' + i, dados.slice(i * PEDACO, (i + 1) * PEDACO));
    await st.put('mm:' + nome, { partes, tamanho: dados.byteLength, criado: Date.now() });
    // faxina: apaga o que passou de 70 dias
    const meta = await st.list({ prefix: 'mm:' });
    for (const [k, m] of meta) if (Date.now() - m.criado > 70 * 86400000) await this.limparMidia(k.slice(3));
    return json({ ok: true, nome, tamanho: dados.byteLength });
  }
  async limparMidia(nome) {
    const st = this.ctx.storage;
    const m = await st.get('mm:' + nome);
    if (!m) return;
    for (let i = 0; i < m.partes; i++) await st.delete('m:' + nome + ':' + i);
    await st.delete('mm:' + nome);
  }
  async lerMidia(nome) {
    const st = this.ctx.storage;
    const m = /^[A-Za-z0-9._-]{1,80}$/.test(String(nome || '')) ? await st.get('mm:' + nome) : null;
    if (!m) return texto('não encontrado', 404);
    const saida = new Uint8Array(m.tamanho);
    let pos = 0;
    for (let i = 0; i < m.partes; i++) { const p = new Uint8Array(await st.get('m:' + nome + ':' + i)); saida.set(p, pos); pos += p.byteLength; }
    const tipo = /\.mp4$/i.test(nome) ? 'video/mp4' : /\.jpe?g$/i.test(nome) ? 'image/jpeg' : /\.png$/i.test(nome) ? 'image/png' : 'application/octet-stream';
    return new Response(saida, { headers: { 'content-type': tipo, 'content-length': String(m.tamanho), 'cache-control': 'public, max-age=3600' } });
  }

  // acorda no horário mais cedo da agenda
  async programar(agenda) {
    const horas = Object.values(agenda).map(Date.parse).filter(Number.isFinite);
    if (horas.length) await this.ctx.storage.setAlarm(Math.min(...horas));
    else await this.ctx.storage.deleteAlarm();
  }

  async alarm() {
    const st = this.ctx.storage;
    const agenda = (await st.get('agenda')) || {};
    const agora = Date.now();
    const vencidas = Object.keys(agenda).filter(id => Date.parse(agenda[id]) <= agora + 5000);
    if (vencidas.length) {
      try {
        await disparar(this.env, 'agendada');   // o robô publica tudo o que venceu (lê o horário na própria pauta)
        for (const id of vencidas) delete agenda[id];
        await st.put('agenda', agenda);
      } catch (e) {
        console.log('disparo do agendamento falhou: ' + e.message + ' — tento de novo em 2 min');
        await st.setAlarm(agora + 120000);
        return;
      }
    }
    await this.programar(agenda);
  }
}
