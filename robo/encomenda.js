// 🤔 Robô Sabia Não? — PAUTA SOB ENCOMENDA
// Você manda o assunto (pelo /pauta no Telegram ou pelo botão "Run workflow" do GitHub) e o robô faz UMA pauta com ele:
// pesquisa → checagem → roteiro → travas → Telegram com os botões de sempre (✅ ✏️ 💾 🗑).
// As regras não afrouxam: se o fato não tiver fonte suficiente, o robô explica o motivo e não faz a pauta.
//
// Roda em dois tempos (workflow "Pauta sob encomenda"):
//   node robo/encomenda.js           → monta a pauta e grava em pautas/<id>.json
//   (o workflow salva no GitHub)
//   node robo/encomenda.js --enviar  → manda no Telegram. Só depois de salvar: assim, quando você clicar, a pauta já está lá.
const fs = require('fs');
const path = require('path');
const c = require('./comum');
const r = require('./regras');
const s = require('./servicos');
const P = require('./prompts');
const pautas = require('./pautas');

const LIMITE = 1000;   // tamanho máximo do pedido (caracteres)

// Limpa o texto do pedido. Devolve '' se não sobrou nada.
function limparPedido(texto) {
  return String(texto || '').replace(/\s+/g, ' ').trim().slice(0, LIMITE);
}

// A IA transforma o seu texto em uma ideia no mesmo formato da rodada normal
async function virarIdeia(cfg, pedido) {
  const schema = { type: 'OBJECT', properties: {
    tema: { type: 'STRING' }, categoria: { type: 'STRING', enum: cfg.categorias }, fato: { type: 'STRING' },
    por_que_surpreende: { type: 'STRING' }, busca: { type: 'STRING' },
    nota_surpresa: { type: 'INTEGER' }, nota_visual: { type: 'INTEGER' }, nota_checavel: { type: 'INTEGER' },
  }, required: ['tema', 'categoria', 'fato', 'por_que_surpreende', 'busca', 'nota_surpresa', 'nota_visual', 'nota_checavel'] };
  const ideia = await s.gemini(cfg, P.ENCOMENDA, 'CATEGORIAS: ' + cfg.categorias.join(', ') + '\nPAUTA DO DONO: ' + pedido, schema, 0.4, 'Encomenda');
  ideia.nota = Math.round(((+ideia.nota_surpresa || 0) + (+ideia.nota_visual || 0) + (+ideia.nota_checavel || 0)) / 3 * 10) / 10;
  ideia.origem = 'você (encomenda)';
  return ideia;
}

// ------------------------------------------------------------------ 1º tempo: montar a pauta
async function montar() {
  const cfg = c.lerConfig();
  const pedido = limparPedido(process.env.PAUTA);
  if (!pedido) { await c.telegram('⚠️ Pauta sob encomenda: o pedido veio vazio. Ex.: /pauta por que o mar é salgado'); return; }
  const agora = new Date();
  const hoje = agora.toISOString();
  let passo = 'entender o pedido';
  try {
    c.log('pedido: ' + pedido);
    const ideia = await virarIdeia(cfg, pedido);
    c.log('→ ' + ideia.tema + ' (' + ideia.categoria + ')');

    passo = 'pesquisa';
    const fontes = await pautas.pesquisarFontes(ideia);
    if (!fontes.length) {
      await c.telegram('🤔 Pauta sob encomenda: "' + pedido.slice(0, 200) + '"\n❌ Não achei nenhuma fonte que conte (Wikipedia e redes sociais não contam). ' +
        'Tente escrever o fato de outro jeito, ou com mais detalhe (nome, número, lugar).');
      return;
    }
    passo = 'checagem';
    const checagem = await pautas.checar(cfg, ideia, fontes);
    if (checagem.veredito !== 'PASSA') {
      await c.telegram('🤔 Pauta sob encomenda: "' + pedido.slice(0, 200) + '"\n❌ Não passou na checagem, então não virou pauta.\n' +
        'Fato testado: ' + ideia.fato + '\nMotivo: ' + checagem.motivo +
        (checagem.ressalvas ? '\nO que as fontes dizem: ' + checagem.ressalvas : '') +
        '\n\nSe quiser, mande de novo com o fato do jeito que as fontes sustentam.');
      return;
    }

    passo = 'roteiro';
    const existentes = fs.readdirSync(c.ARQ.pautas).filter(a => a.endsWith('.json'))
      .map(a => c.lerJson(path.join(c.ARQ.pautas, a), null)).filter(Boolean);
    const evitar = r.modelosRecentes(existentes).slice(-2);
    const pauta = await pautas.montarPauta(cfg, ideia, fontes, checagem, c.novoId(pautas.proximoNumero(agora), agora), hoje, evitar);
    pauta.encomenda = { pedido, origem: process.env.ORIGEM || 'github', pedida_em: hoje };
    // você pediu, então o robô não barra assunto repetido: só avisa
    if (pautas.assuntosUsados(cfg).some(u => r.mesmoAssunto(ideia.tema + ' ' + ideia.fato, u)))
      pauta.alertas.unshift('assunto parecido com um que já saiu nos últimos dias');
    c.salvarJson(path.join(c.ARQ.pautas, pauta.id + '.json'), pauta);
    c.log('pauta ' + pauta.id + ' gravada; vai para o Telegram depois de salvar no GitHub');
  } catch (e) {
    await c.avisarErro('pauta sob encomenda — ' + passo, e);
    process.exitCode = 1;
  }
}

// ------------------------------------------------------------------ 2º tempo: mandar no Telegram
async function enviar() {
  const pendentes = fs.readdirSync(c.ARQ.pautas).filter(a => a.endsWith('.json'))
    .map(a => c.lerJson(path.join(c.ARQ.pautas, a), null))
    .filter(p => p && p.encomenda && !(p.mensagens || []).length && p.status === 'aguardando');
  for (const p of pendentes) {
    try {
      const texto = '📝 PAUTA SOB ENCOMENDA — você pediu: "' + p.encomenda.pedido.slice(0, 200) + '"\n\n' + pautas.formatarPauta(p, 1, 1);
      const ids = await c.telegram(texto, pautas.BOTOES(p.id));
      p.telegram_msg = ids[ids.length - 1];
      p.mensagens = ids;
      c.salvarJson(path.join(c.ARQ.pautas, p.id + '.json'), p);
      c.log('pauta ' + p.id + ' enviada');
    } catch (e) {
      await c.avisarErro('pauta sob encomenda — Telegram (' + p.id + ')', e);
      process.exitCode = 1;
    }
  }
}

if (require.main === module) (process.argv.includes('--enviar') ? enviar() : montar());
module.exports = { limparPedido, LIMITE };
