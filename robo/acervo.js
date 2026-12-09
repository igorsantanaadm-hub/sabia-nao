// 🗄️ Acervo das imagens APROVADAS (09/12/2026, trazido do Giro 60).
// Por quê: cada "refazer vídeo" do revisor gerava TODAS as imagens de novo. Em 08/12 o revisor mandou refazer
// 8 vídeos seguidos e a cota grátis da Cloudflare acabou sem nenhum vídeo pronto. Agora a imagem que passou na
// conferência fica guardada por pauta + descrição; o refazer reaproveita e só gera a que mudou (trocar a descrição
// da cena muda a chave) ou a que saiu com defeito (essa nunca é guardada).
//
// Onde fica: pasta .acervo/ (fora do git), que o workflow "Produzir vídeo" traz e leva com o actions/cache
// (grátis, até 10 GB por repositório, some sozinho depois de 7 dias sem uso).
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const c = require('./comum');

const PASTA = path.join(c.RAIZ, '.acervo');

// Chave de uma imagem (pura, testável): posição + descrição completa. Descrição nova = imagem nova.
function chave(i, prompt) {
  return 'i' + i + '-' + crypto.createHash('sha1').update(String(prompt || '')).digest('hex').slice(0, 12);
}

// Imagem guardada: copia para "destino" e devolve os dados dela, ou null.
function ler(pautaId, k, destino, pasta = PASTA) {
  const meta = c.lerJson(path.join(pasta, pautaId, k + '.json'), null);
  if (!meta || !meta.arquivo) return null;
  const origem = path.join(pasta, pautaId, meta.arquivo);
  if (!fs.existsSync(origem)) return null;
  fs.mkdirSync(path.dirname(destino), { recursive: true });
  fs.copyFileSync(origem, destino);
  return Object.assign({}, meta.dados || {}, { arquivo: destino, do_acervo: true });
}

// Guarda uma imagem aprovada (dados = { foto } quando é foto de banco, para manter o crédito).
function guardar(pautaId, k, arquivo, dados = {}, pasta = PASTA) {
  if (!arquivo || !fs.existsSync(arquivo)) return false;
  const dir = path.join(pasta, pautaId);
  fs.mkdirSync(dir, { recursive: true });
  const nome = k + (path.extname(arquivo) || '.jpg');
  fs.copyFileSync(arquivo, path.join(dir, nome));
  c.salvarJson(path.join(dir, k + '.json'), { arquivo: nome, dados, guardada_em: new Date().toISOString() });
  return true;
}

// Apaga as pautas guardadas há mais de "dias". Devolve quantas apagou.
function limpar(dias = 3, agora = Date.now(), pasta = PASTA) {
  if (!fs.existsSync(pasta)) return 0;
  let apagados = 0;
  for (const nome of fs.readdirSync(pasta)) {
    const dir = path.join(pasta, nome);
    const st = fs.statSync(dir);
    if (st.isDirectory() && agora - st.mtimeMs > dias * 86400000) { fs.rmSync(dir, { recursive: true, force: true }); apagados++; }
  }
  return apagados;
}

module.exports = { PASTA, chave, ler, guardar, limpar };
