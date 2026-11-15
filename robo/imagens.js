// 🖼️ Imagens geradas por IA: FLUX.1-schnell no Cloudflare Workers AI (cota grátis diária).
// Sai uma imagem quadrada (1024×1024) em JPG. O estilo fixo é acrescentado pelo código, para todas as cenas combinarem.
const fs = require('fs');
const path = require('path');
const c = require('./comum');

const MODELO = '@cf/black-forest-labs/flux-1-schnell';
const ESTILO = ', vibrant colorful digital illustration, soft lighting, clean simple composition, high detail, ' +
  'no text, no letters, no words, no logos, no watermark, no real people';

const USO = { imagens: 0 };

async function gerarImagem(prompt, destino, { seed, passos } = {}) {
  passos = passos || c.lerConfig().passos_imagem || 4;
  const url = 'https://api.cloudflare.com/client/v4/accounts/' + c.segredo('CF_ACCOUNT_ID') + '/ai/run/' + MODELO;
  const corpo = { prompt: String(prompt).slice(0, 1700) + ESTILO, steps: passos };
  if (seed) corpo.seed = seed;
  let ultimo = '';
  for (let t = 1; t <= 3; t++) {
    USO.imagens++;
    const r = await c.buscar(url, {
      method: 'POST', headers: { authorization: 'Bearer ' + c.segredo('CF_API_TOKEN'), 'content-type': 'application/json' },
      body: JSON.stringify(corpo),
    }, 120000).catch(e => ({ ok: false, status: 0, text: async () => e.message }));
    if (r.ok) {
      const j = await r.json();
      const b64 = j.result && j.result.image;
      if (!b64) throw new Error('Cloudflare: resposta sem imagem');
      fs.mkdirSync(path.dirname(destino), { recursive: true });
      fs.writeFileSync(destino, Buffer.from(b64, 'base64'));
      return destino;
    }
    ultimo = 'HTTP ' + r.status + ' ' + String(await r.text()).slice(0, 200);
    if (r.status === 401 || r.status === 403) throw new Error('Cloudflare: ' + ultimo + ' → confira os segredos CF_API_TOKEN e CF_ACCOUNT_ID');
    if (r.status === 429) throw new Error('Cloudflare: ' + ultimo + ' → acabou a cota grátis de hoje (volta amanhã)');
    await c.dormir(5000 * t);
  }
  throw new Error('Cloudflare: ' + ultimo);
}

module.exports = { gerarImagem, USO, ESTILO };
