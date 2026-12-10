// 📷 FOTO REAL PRIMEIRO (09/12/2026, pedido do Igor; bancos trazidos do Giro 60).
// Antes toda imagem era de IA (FLUX, cota grátis da Cloudflare): o bicho às vezes saía fundido ou com pata a mais,
// o revisor mandava refazer e a cota acabava. Agora, para cada imagem, o robô procura primeiro uma FOTO DE VERDADE
// em bancos grátis, confere com o Gemini se ela mostra o que a cena pede e só usa IA quando nenhuma foto serve
// (cena imaginária, comparação, "e se…").
//
// Bancos (config.yml → ordem_fotos; cada um devolve uma lista de candidatas):
//   wikimedia = Wikimedia Commons (sem chave). Muitas fotos de bichos, plantas, planetas, corpo humano.
//   pixabay   = Pixabay (chave grátis PIXABAY_API_KEY; sem a chave, fica de fora). Licença do Pixabay: uso livre.
//   openverse = Openverse (sem chave; 1.000 pedidos/dia).
//   nasa      = NASA Image Library (sem chave, 10/12/2026). Espaço, planetas, luas, Terra vista de cima. Material da NASA
//               não tem direito autoral (conta como domínio público); foto de terceiros (ESA, agências de notícia,
//               "copyright") fica de fora.
// Licenças aceitas (config.yml → licencas_foto): domínio público (CC0, PDM), CC BY e CC BY-SA. Nunca NC nem ND.
// CC BY e CC BY-SA exigem crédito: vai na legenda das redes ("Imagens: …", regras.legendaRede).
// Nunca derruba o vídeo: sem nada que sirva, devolve null e a cena usa IA, como antes.
const fs = require('fs');
const path = require('path');
const c = require('./comum');

const UA = { 'user-agent': 'robo-sabia-nao/1.0 (imagens de video de curiosidades)' };
const USO = { fotos: 0, reprovadas: 0 };

const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const semHtml = s => String(s || '').replace(/<[^>]*>/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#0?39;/g, "'")
  .replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();

// ------------------------------------------------------------------ licenças (puro, testável)
// tipos: "pd" (CC0/PDM/domínio público), "by" e "by-sa". O config diz quais valem.
function tipoLicenca(lic) {
  const l = norm(lic).trim().replace(/[\s_]+/g, '-');
  if (!l || /(^|-)(nc|nd)(-|$)|noncommercial|noderiv/.test(l)) return null;
  if (/^(cc0|pdm|pd|public-?domain|dominio-publico)(-[\d.]+)?$/.test(l)) return 'pd';
  const m = l.match(/^(?:cc-)?(by(?:-sa)?)(-[\d.]+)?(-[a-z]{2,3})?$/);
  return m ? m[1] : null;
}
function licencaAceita(lic, cfg) {
  const t = tipoLicenca(lic);
  const aceitas = (cfg && cfg.licencas_foto) || ['pd', 'by', 'by-sa'];
  return !!t && aceitas.includes(t);
}
function nomeLicenca(lic, versao) {
  const l = norm(lic).trim().replace(/[\s_]+/g, '-');
  if (/^cc0/.test(l)) return 'CC0';
  if (/^(pdm|pd|public-?domain|dominio-publico)/.test(l)) return 'domínio público';
  const m = l.match(/^(?:cc-)?(by(?:-sa)?)(?:-([\d.]+))?/);
  if (!m) return String(lic || '');
  return 'CC ' + m[1].toUpperCase() + ((versao || m[2]) ? ' ' + (versao || m[2]) : '');
}
// "Fulano / CC BY 2.0" (autor curto, sem HTML)
function credito(autor, licenca) {
  let a = semHtml(autor);
  if (a.length > 40) a = a.slice(0, 38).replace(/\s+\S*$/, '') + '…';
  return [a, licenca].filter(Boolean).join(' / ');
}

// ------------------------------------------------------------------ busca (puro, testável)
// palavras que não dizem o assunto (não ajudam a busca)
const GENERICAS = new Set(('a an the of and with in on at to from showing shows next side by close up view scene ' +
  'image photo picture illustration detailed realistic small big large giant tiny single one two three').split(' '));
// Termos de busca: o assunto inteiro e, se for longo, só as 2 primeiras palavras que dizem o assunto
function termosDeBusca(assunto) {
  const t = String(assunto || '').replace(/[^\p{L}\p{N} -]/gu, ' ').replace(/\s+/g, ' ').trim();
  if (!t) return [];
  const nucleo = t.split(' ').filter(w => !GENERICAS.has(norm(w)));
  return [...new Set([nucleo.join(' '), nucleo.slice(0, 2).join(' ')].filter(Boolean))];
}
// A candidata fala do assunto? (título/etiquetas têm pelo menos uma palavra do termo). Economiza conferência da IA.
function combina(texto, termo) {
  const palavras = new Set(norm(texto).split(/[^a-z0-9]+/).filter(Boolean));
  const raiz = w => w.replace(/(es|s)$/, '');
  return norm(termo).split(/[^a-z0-9]+/).filter(w => w.length >= 3 && !GENERICAS.has(w))
    .some(w => [...palavras].some(p => raiz(p) === raiz(w) || (p.length >= 4 && p.startsWith(raiz(w)))));
}

// ------------------------------------------------------------------ bancos
// candidata = { id, banco, url (a foto grande), miniatura (para a conferência), licenca, credito, pagina, titulo }
async function wikimedia(termo, cfg) {
  const r = await c.buscar('https://commons.wikimedia.org/w/api.php?action=query&format=json&formatversion=2&generator=search' +
    '&gsrsearch=' + encodeURIComponent('filetype:bitmap ' + termo) + '&gsrnamespace=6&gsrlimit=20&prop=imageinfo' +
    '&iiprop=url|extmetadata|mime|size&iiurlwidth=1600&iiextmetadatafilter=LicenseShortName|License|Artist|Restrictions', { headers: UA }, 30000);
  if (!r.ok) throw new Error('Wikimedia HTTP ' + r.status);
  const paginas = (((await r.json()).query || {}).pages || []).sort((a, b) => (a.index || 0) - (b.index || 0));
  const lista = [];
  for (const p of paginas) {
    const i = (p.imageinfo || [])[0];
    if (!i || !/image\/(jpeg|png|webp)/.test(i.mime || '') || Math.max(i.width || 0, i.height || 0) < 1000) continue;
    const m = i.extmetadata || {};
    const lic = (m.License && m.License.value) || (m.LicenseShortName && m.LicenseShortName.value) || '';
    if (!licencaAceita(lic, cfg) || semHtml(m.Restrictions && m.Restrictions.value)) continue;   // restrição (marca, insígnia…) = fora
    const titulo = String(p.title || '').replace(/^File:/i, '').replace(/\.\w+$/, '');
    if (!combina(titulo, termo)) continue;
    const url = i.thumburl || i.url;
    lista.push({ id: 'wikimedia:' + p.title, banco: 'wikimedia', url, miniatura: url.replace(/\/\d+px-/, '/640px-'), titulo,
      licenca: nomeLicenca(lic), credito: credito(m.Artist && m.Artist.value, nomeLicenca(lic)), pagina: i.descriptionurl || '' });
  }
  return lista;
}

async function pixabay(termo) {
  const r = await c.buscar('https://pixabay.com/api/?key=' + process.env.PIXABAY_API_KEY + '&q=' + encodeURIComponent(termo) +
    '&image_type=photo&safesearch=true&per_page=30', {}, 30000);
  require('./cotas').contar('pixabay', 1, require('./cotas').apelido('pixabay', process.env.PIXABAY_API_KEY));   // vigia de riscos (10/12)
  if (!r.ok) throw new Error('Pixabay HTTP ' + r.status);
  return ((await r.json()).hits || []).filter(x => combina(x.tags || '', termo))
    .map(f => ({ id: 'pixabay:' + f.id, banco: 'pixabay', url: f.largeImageURL || f.webformatURL, miniatura: f.webformatURL || f.largeImageURL,
      titulo: f.tags || '', licenca: 'Pixabay', credito: 'Pixabay' + (f.user ? ' / ' + f.user : ''), pagina: f.pageURL || '' }));
}

async function openverse(termo, cfg) {
  const r = await c.buscar('https://api.openverse.org/v1/images/?q=' + encodeURIComponent(termo) +
    '&license=cc0,pdm,by,by-sa&mature=false&page_size=20', { headers: UA }, 30000);
  if (!r.ok) throw new Error('Openverse HTTP ' + r.status);
  return ((await r.json()).results || [])
    .filter(x => x.url && licencaAceita(x.license, cfg) && (!x.width || Math.max(x.width, x.height || 0) >= 1000) &&
      combina((x.title || '') + ' ' + (x.tags || []).map(t => t.name).join(' '), termo))
    .map(x => ({ id: 'openverse:' + x.id, banco: 'openverse', url: x.url, miniatura: x.thumbnail || x.url, titulo: x.title || '',
      licenca: nomeLicenca(x.license, x.license_version), credito: credito(x.creator || x.source, nomeLicenca(x.license, x.license_version)),
      pagina: x.foreign_landing_url || '' }));
}

// NASA Image Library (images-api.nasa.gov, sem chave). Cada item: data[0] = { nasa_id, title, keywords, description,
// center, photographer, secondary_creator } e links[0].href = miniatura (…~thumb.jpg). Tamanhos: ~medium.jpg e ~large.jpg.
// Foto de terceiros não é domínio público: sai quem cita copyright, ©, ESA, Getty, AP, Reuters ou AFP.
const TERCEIROS = /copyright|©|\besa\b|getty|associated press|\bap photo|reuters|\bafp\b/i;
function lerNasa(json, termo, cfg) {
  if (!licencaAceita('pd', cfg)) return [];
  const itens = ((json && json.collection) || {}).items || [];
  const lista = [];
  for (const it of itens) {
    const d = (it.data || [])[0] || {};
    const link = ((it.links || []).find(l => /~(thumb|small|medium)\.jpg$/i.test(l.href || '')) || {}).href;
    if (!d.nasa_id || d.media_type !== 'image' || !link) continue;
    const autor = [d.photographer, d.secondary_creator].filter(Boolean).join(' ');
    if (TERCEIROS.test(autor + ' ' + (d.description || '').slice(0, 2000))) continue;
    const titulo = semHtml(d.title);
    if (!combina(titulo + ' ' + (d.keywords || []).join(' '), termo)) continue;
    lista.push({ id: 'nasa:' + d.nasa_id, banco: 'nasa', url: link.replace(/~\w+\.jpg$/i, '~large.jpg'),
      miniatura: link.replace(/~\w+\.jpg$/i, '~medium.jpg'), titulo, licenca: 'domínio público (NASA)',
      credito: credito('NASA' + (d.center ? ' ' + d.center : ''), 'domínio público'),
      pagina: 'https://images.nasa.gov/details/' + encodeURIComponent(d.nasa_id) });
  }
  return lista;
}
async function nasa(termo, cfg) {
  const r = await c.buscar('https://images-api.nasa.gov/search?media_type=image&page_size=20&q=' + encodeURIComponent(termo),
    { headers: UA }, 30000);
  if (!r.ok) throw new Error('NASA HTTP ' + r.status);
  return lerNasa(await r.json(), termo, cfg);
}

const BANCOS = { wikimedia, pixabay, openverse, nasa };
const disponivel = nome => !!BANCOS[nome] && (nome !== 'pixabay' || !!process.env.PIXABAY_API_KEY);
const ordemDosBancos = cfg => ((cfg && cfg.ordem_fotos) || ['wikimedia', 'nasa', 'pixabay', 'openverse']).filter(disponivel);

async function baixar(url, destino, maxMB = 25) {
  const r = await c.buscar(url, { headers: UA }, 60000).catch(() => null);
  if (!r || !r.ok) return false;
  const buf = Buffer.from(await r.arrayBuffer());
  if (buf.length < 15000 || buf.length > maxMB * 1048576) return false;
  fs.mkdirSync(path.dirname(destino), { recursive: true });
  fs.writeFileSync(destino, buf);
  return true;
}
const mimeDe = url => /\.png(\?|$)/i.test(url) ? 'image/png' : /\.webp(\?|$)/i.test(url) ? 'image/webp' : 'image/jpeg';

// ------------------------------------------------------------------ foto conferida
// Procura nos bancos, confere cada candidata com a IA (a mesma conferência das imagens de IA, contra a descrição da cena)
// e baixa a primeira aprovada para "destino". evitar = ids já usados neste vídeo (a mesma foto não aparece duas vezes).
// No máximo cfg.fotos_conferencias (padrão 4) conferências por imagem: cada uma é 1 pedido ao Gemini.
// Devolve { arquivo, foto: { titulo, autor, licenca, pagina, acervo, credito } } ou null.
// "conferir" e "bancos" podem ser trocados nos testes (rodam sem internet). Se a conferência der erro, ela é lançada
// (quem chama decide: sem conferir, não dá para usar foto).
async function fotoConferida(assunto, destino, prompt, cfg, { conferir, evitar = new Set(), bancos = BANCOS, baixarFn = baixar } = {}) {
  const max = Number(cfg && cfg.fotos_conferencias) || 4;
  let feitas = 0;
  const ordem = ((cfg && cfg.ordem_fotos) || ['wikimedia', 'nasa', 'pixabay', 'openverse']).filter(n => bancos === BANCOS ? disponivel(n) : !!bancos[n]);
  for (const termo of termosDeBusca(assunto)) {
    for (const nome of ordem) {
      let lista;
      try { lista = await bancos[nome](termo, cfg); } catch (e) { c.log('fotos ' + nome + ' "' + termo + '": ' + e.message); continue; }
      for (const cand of lista.filter(x => !evitar.has(x.id)).slice(0, 2)) {
        if (feitas >= max) return null;
        const amostra = destino + '.amostra';
        if (!(await baixarFn(cand.miniatura || cand.url, amostra))) { evitar.add(cand.id); continue; }
        feitas++;
        const v = await conferir(amostra, prompt, cfg, mimeDe(cand.miniatura || cand.url));
        fs.rmSync(amostra, { force: true });
        evitar.add(cand.id);
        if (!v.aprovada) { USO.reprovadas++; c.log('  foto ' + nome + ' reprovada: ' + (v.problemas || []).join('; ').slice(0, 140)); continue; }
        if (!(await baixarFn(cand.url, destino))) continue;
        USO.fotos++;
        c.log('  foto real (' + nome + ', ' + cand.licenca + '): ' + (cand.pagina || cand.url));
        return { arquivo: destino, foto: { titulo: cand.titulo || '', autor: cand.credito, licenca: cand.licenca, pagina: cand.pagina || cand.url,
          acervo: nome, credito: cand.credito } };
      }
    }
  }
  return null;
}

// Créditos para a legenda (puro, testável): só as fotos que pedem crédito (CC BY e CC BY-SA), sem repetir.
function creditosDaLegenda(fotos) {
  const lista = (fotos || []).filter(f => f && /^CC BY/.test(f.licenca || '') && f.credito).map(f => f.credito);
  return [...new Set(lista)];
}

module.exports = { fotoConferida, creditosDaLegenda, lerNasa, termosDeBusca, combina, tipoLicenca, licencaAceita, nomeLicenca, credito,
  ordemDosBancos, BANCOS, USO };
