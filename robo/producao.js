// 🎬 Robô Sabia Não? — PRODUÇÃO DO VÍDEO (Etapa 4)
// Pauta aprovada → narração (Kokoro) + imagens (FLUX) + telas (HTML) + montagem (FFmpeg) → Telegram.
// Com o revisor em modo "sozinho" (config.yml), o editor assiste e aprova, refaz ou descarta; senão, o vídeo chega para você aprovar.
const fs = require('fs');
const os = require('os');
const path = require('path');
const c = require('./comum');
const r = require('./regras');
const im = require('./imagens');
const v = require('./visual');
const voz = require('./voz');
const video = require('./video');
const acervo = require('./acervo');

const BOTOES_VIDEO = id => ({ inline_keyboard: [
  [{ text: '✅ Aprovar vídeo', callback_data: 'va|' + id }],
  [{ text: '🔁 Refazer', callback_data: 'vr|' + id }, { text: '🗑 Descartar', callback_data: 'vd|' + id }],
] });

// ------------------------------------------------------------------ roteiro → frases e segmentos
// FRASE = um pedaço de narração (áudio). SEGMENTO = uma legenda na tela.
// Uma frase longa vira 2 ou 3 segmentos, repartindo a duração do áudio dela.
function montarFrases(roteiro) {
  const lista = [];
  const add = (tipo, cena, tela, texto) => voz.frases(texto).forEach(f => lista.push({ tipo, cena, tela, texto: f }));
  add('gancho', -1, roteiro.gancho_tela, roteiro.gancho_fala);
  (roteiro.cenas || []).forEach((cena, i) => add('cena', i, cena.tela, cena.fala));
  add('fechamento', -2, roteiro.fechamento_tela || 'E você, *sabia*?', roteiro.fechamento_fala);
  return lista;
}

// BLOCO = um trecho de narração gravado de uma vez (gancho, cada cena, fechamento): a fala sai corrida.
// Cada bloco guarda as frases dele, que depois ganham a duração repartida pelo tamanho.
function montarBlocos(roteiro) {
  const blocos = [];
  for (const f of montarFrases(roteiro)) {
    const ultimo = blocos[blocos.length - 1];
    if (ultimo && ultimo.tipo === f.tipo && ultimo.cena === f.cena) { ultimo.frases.push(f); ultimo.texto += ' ' + f.texto; }
    else blocos.push({ tipo: f.tipo, cena: f.cena, texto: f.texto, frases: [f] });
  }
  return blocos;
}

// Depois que as frases ganham duração, viram os segmentos (legendas) do vídeo.
// porPalavra (karaokê): cada legenda vira uma tela por palavra, com a palavra falada acesa (ativa).
// O tempo de cada palavra é repartido pelo tamanho dela dentro do trecho (a voz não diz o tempo exato de cada palavra).
function montarSegmentos(frases, porPalavra = false) {
  const segs = [];
  for (const f of frases) {
    const pedacos = voz.dividirLegenda(f.texto);
    const durs = voz.repartirDuracao(pedacos, f.duracao);
    pedacos.forEach((legenda, i) => {
      if (!porPalavra) { segs.push({ tipo: f.tipo, cena: f.cena, tela: f.tela, legenda, duracao: durs[i] }); return; }
      const palavras = legenda.trim().split(/\s+/).filter(Boolean);
      const dp = voz.repartirDuracao(palavras, durs[i]);
      palavras.forEach((_, j) => segs.push({ tipo: f.tipo, cena: f.cena, tela: f.tela, legenda, ativa: j, duracao: dp[j] }));
    });
  }
  return segs;
}

// Quadros de cada clipe pelo tempo ACUMULADO: cada clipe termina no quadro mais perto do fim certo.
// Assim os arredondamentos não se somam e a legenda não escorrega da voz (importante com ~90 clipes curtos).
function quadrosAcumulados(segs, fps) {
  let t = 0;
  for (const s of segs) {
    const inicio = Math.round(t * fps);
    t += s.duracao;
    s.quadros = Math.max(1, Math.round(t * fps) - inicio);
  }
  return segs;
}

// Zoom contínuo dentro de cada cena (e alternando o sentido, para variar)
function calcularZoom(segs) {
  const porCena = new Map();
  for (const s of segs) porCena.set(s.cena, (porCena.get(s.cena) || 0) + s.duracao);
  const andado = new Map();
  segs.forEach(s => {
    const total = porCena.get(s.cena) || s.duracao;
    const antes = andado.get(s.cena) || 0;
    andado.set(s.cena, antes + s.duracao);
    const paraFora = s.cena % 2 === 1;   // cenas ímpares afastam, pares aproximam
    const a = antes / total, b = (antes + s.duracao) / total;
    s.zoomInicio = paraFora ? 1 - a : a;
    s.zoomFim = paraFora ? 1 - b : b;
  });
  return segs;
}

// ------------------------------------------------------------------ narração em partes (compilado da semana, 16/12/2026)
// Grupos de blocos (puro, testável): [[0,1,2],[3,4,5],[6]] para 7 blocos de 3 em 3
function gruposDeBlocos(total, porVez) {
  const grupos = [];
  for (let i = 0; i < total; i += porVez) grupos.push(Array.from({ length: Math.min(porVez, total - i) }, (_, j) => i + j));
  return grupos;
}
// Vídeo longo (robo/semana.js): o Gemini grava de "porVez" em "porVez" blocos, cada grupo numa subpasta (os arquivos têm
// o mesmo nome). Um pedido só com 5 minutos de fala é arriscado (corte, voz cansada no fim).
// Se UMA parte falhar no Gemini, o vídeo inteiro vai com o Kokoro: nunca duas vozes diferentes no mesmo vídeo.
async function narrarEmPartes(blocos, cfg, pasta, porVez) {
  if ((cfg.voz_motor || 'gemini') === 'gemini') {
    try {
      const audios = [];
      for (const [g, idx] of gruposDeBlocos(blocos.length, porVez).entries()) {
        const sub = path.join(pasta, 'voz-parte' + g);
        fs.mkdirSync(sub, { recursive: true });
        audios.push(...await voz.gerarGemini(idx.map(i => blocos[i]), cfg, sub));
      }
      return { audios, motor: 'Gemini (' + (cfg.voz_gemini || 'Kore') + ', em partes)' };
    } catch (e) {
      c.log('voz do Gemini falhou numa parte, gravando tudo com o Kokoro: ' + e.message);
      const sub = path.join(pasta, 'voz-kokoro');
      fs.mkdirSync(sub, { recursive: true });
      return { audios: await voz.gerarKokoro(blocos, cfg, sub), motor: 'Kokoro (reserva: ' + e.message.slice(0, 120) + ')' };
    }
  }
  return voz.gerar(blocos, cfg, pasta);
}

// ------------------------------------------------------------------ alternância de montagem (25/12/2026, pedido do Igor)
// config.yml → montagem: alternar = uma montagem por vídeo, na ordem da lista "alternar" (sem lista: palco, animada). 28/12: entrou palito.
// Olha a montagem do último vídeo produzido. Refazer mantém a da própria pauta. Sem cota de imagem, vai no palco (não usa imagem).
function montagemDaVez(cfg, pauta, pautas, semCota = false) {
  if (cfg.montagem !== 'alternar') return cfg.montagem;
  const existe = m => ['palco', 'palito', 'animada'].includes(m), pedida = [].concat(cfg.alternar || []).filter(existe), lista = pedida.length ? pedida : ['palco', 'animada'];
  if (semCota) return lista.find(m => m !== 'animada') || 'palco';
  const de = p => (existe(((p || {}).video || {}).montagem) ? p.video.montagem : '');
  if (de(pauta)) return de(pauta);
  const ultimo = pautas.filter(p => p.id !== pauta.id && de(p))
    .sort((a, b) => String(b.video.produzido_em || '').localeCompare(String(a.video.produzido_em || '')))[0];
  return lista[(lista.indexOf(de(ultimo)) + 1) % lista.length];
}

// ------------------------------------------------------------------ principal
// opcoes (todas opcionais): imagensProntas { índice: arquivo } · fotosProntas { índice: crédito da foto pronta }
// · narracao (já gravada: { audios, motor }) · perguntar (IA de mentira, nos testes) · blocosPorVoz (narração em partes, vídeo longo) · semAcervo · semTrilha · montagem
const ESTILO_SEM_IMAGEM = 'palco';   // desenho animado criado pela fala (fabrica/robos/estilos.js)
async function produzir(pauta, pasta, opcoes = {}) {
  // redator final (29/12/2026): limpeza pelo código logo antes da voz; pega também texto ajustado à mão, placar e história
  const rd = require('./redator');
  if (rd.ligado(c.lerConfig())) { const f = rd.limpar(pauta.roteiro); if (f.length) c.log('redator final (código): ' + f.map(x => '"' + x.antes.slice(0, 60) + '" → "' + x.depois.slice(0, 60) + '"').join(' | ')); }
  const k = pauta.roteiro;
  const blocos = montarBlocos(k);

  // 1. narração: uma gravação por bloco (define a duração de tudo)
  c.log('1/4 narração: ' + blocos.length + ' blocos');
  const narr = opcoes.narracao || (opcoes.blocosPorVoz ? await narrarEmPartes(blocos, c.lerConfig(), pasta, opcoes.blocosPorVoz) : await voz.gerar(blocos, c.lerConfig(), pasta));
  // corte zero (config.yml → corte_zero): o vídeo começa na 1ª palavra. Só no Short; falhou, segue com o áudio como veio
  if (c.lerConfig().corte_zero === true && !opcoes.blocosPorVoz) try {
    const a = require('./cortes').tirarSilencioInicial(narr.audios[0], pasta);
    narr.audios[0] = { destino: a.destino, duracao: a.duracao }; c.log('corte zero: tirei ' + a.tirado.toFixed(2) + ' s de silêncio do começo');
  } catch (e) { c.log('corte zero falhou, o começo fica como veio: ' + String(e.message).slice(0, 160)); }
  const serie = k.serie && pauta.serie_numero ? k.serie + ' #' + pauta.serie_numero : '';

  // montagem PALCO (24/12): cenas desenhadas pela IA a partir do roteiro, sem imagem gerada. Só no Short (o compilado da semana
  // continua com as imagens). Se falhar, segue para a montagem animada com a MESMA narração: o vídeo não deixa de sair.
  const cfgMontagem = c.lerConfig();
  let montagem = opcoes.montagem || montagemDaVez(cfgMontagem, pauta, lerPautas(), !!pausaDaCota(c.lerJson(ARQ_COTA, null), Date.now(), cfgMontagem.pausa_cota_imagens_horas)), avisoPalco = '';
  c.log('montagem deste vídeo: ' + montagem);
  if (['palco', 'palito'].includes(montagem)) {
    // bonecos de palito falharam? Tenta o palco com a mesma narração, antes da animada
    const tentar = montagem === 'palito' ? ['palito', 'palco'] : ['palco'];
    montagem = 'animada';
    if (!opcoes.blocosPorVoz) for (const m of tentar) try {
      const res = await require('./palco').produzir(pauta, blocos, narr, pasta, c.lerConfig(), { serie, semTrilha: opcoes.semTrilha, perguntar: opcoes.perguntar,
        modo: m === 'palito' ? require('./palito').MODO : undefined, recentes: require('./palco').cenariosRecentes(lerPautas(), pauta.id) });
      return avisoPalco ? Object.assign(res, { avisoPalco }) : res;
    } catch (e) { avisoPalco += (avisoPalco ? ' · ' : '') + m + ' falhou, saiu na montagem ' + (m === 'palito' ? 'palco' : 'animada') + ': ' + String(e.message).slice(0, 200); c.log(avisoPalco); }
  }
  const frases = [];
  blocos.forEach((b, i) => {
    const durs = voz.repartirDuracao(b.frases.map(f => f.texto), narr.audios[i].duracao);
    b.frases.forEach((f, j) => { f.duracao = durs[j]; frases.push(f); });
  });
  // config.yml → legenda_palavra: true = karaokê (palavra por palavra); false = legenda em blocos, como antes
  // 29/12/2026: cada legenda entra na hora em que a palavra é dita (robo/palavras.js)
  const horas = require('./palavras').medir(blocos.map(b => b.texto), narr.audios.map(a => a.destino), pasta);
  const legendas = blocos.flatMap((b, i) => require('./palavras').acertar(montarSegmentos(b.frases, c.lerConfig().legenda_palavra !== false), horas[i], narr.audios[i].duracao));
  const segs = quadrosAcumulados(calcularZoom(legendas), video.FPS);

  // 2. imagens: uma para o gancho e uma por cena (reaproveitadas se já existirem).
  // Cada imagem é conferida pelo Gemini e refeita se vier com bicho errado ou deformado (imagens.gerarConferida);
  // se a IA não acertar, entra uma foto de banco em domínio público (Openverse), também conferida.
  // sem pedido de texto escrito: o gerador erra número e letra, e o texto certo já vai por cima (11/12, S261121-1)
  const semTexto = require('./revisor').semTextoNaImagem;
  let animada = montagem === 'animada';
  const prompts = [r.promptGancho(k)].concat((k.cenas || []).map(x => r.promptCena(k, x.imagem_prompt))).map(semTexto);
  const imagens = [];
  let precisaDesenho = false;   // alguma imagem ficou sem conferência ou foi reprovada até o fim (28/12/2026)
  const avisosImagem = [];   // imagens que continuaram com defeito depois de todas as tentativas
  const fotosBanco = [];     // fotos de banco que entraram no lugar da IA (guardadas na pauta, com o link)
  const fotosUsadas = new Set();   // 09/12: a mesma foto real não aparece duas vezes no vídeo
  for (const [i, p] of prompts.entries()) {
    const destino = path.join(pasta, 'img' + i + '.jpg');
    const pronta = (opcoes.imagensProntas || {})[i];
    if (pronta && fs.existsSync(pronta)) {
      fs.copyFileSync(pronta, destino); imagens.push(destino);
      // foto real pronta (compilado da semana): o crédito do autor vem junto
      const foto = (opcoes.fotosProntas || {})[i];
      if (foto) fotosBanco.push(Object.assign({}, foto, { imagem: i ? 'cena ' + i : 'gancho' }));
      continue;
    }
    // acervo (09/12): imagem já aprovada desta pauta com a mesma descrição é reaproveitada (não gasta cota)
    const chave = acervo.chave(i, p);
    const guardada = !opcoes.semAcervo && acervo.ler(pauta.id, chave, destino);
    if (guardada) {
      c.log('2/4 imagem ' + (i + 1) + '/' + prompts.length + ': do acervo');
      imagens.push(guardada.arquivo);
      if (guardada.foto) fotosBanco.push(Object.assign({ imagem: i ? 'cena ' + i : 'gancho' }, guardada.foto));
      continue;
    }
    c.log('2/4 imagem ' + (i + 1) + '/' + prompts.length);
    // no compilado da semana cada cena tem o próprio assunto (de outra curiosidade): a busca de foto usa o da cena
    const busca = (i ? ((k.cenas || [])[i - 1] || {}).assunto_visual : k.gancho_assunto_visual) || k.assunto_visual;
    const feita = await im.gerarConferida(p, destino, { busca, evitar: fotosUsadas });
    imagens.push(feita.arquivo);
    if (feita.foto) fotosBanco.push(Object.assign({ imagem: i ? 'cena ' + i : 'gancho' }, feita.foto));
    if (feita.semConferencia || feita.problemas.length) precisaDesenho = true;
    if (feita.semConferencia) continue;   // não vai para o acervo: ninguém aprovou
    if (feita.problemas.length) avisosImagem.push((i ? 'cena ' + i : 'gancho') + ': ' + feita.problemas.join(', '));
    else acervo.guardar(pauta.id, chave, feita.arquivo, feita.foto ? { foto: feita.foto } : {});   // só a aprovada fica guardada
  }
  // estilo visual (24/12/2026, robo/estilos.js): redesenha as imagens num estilo diferente a cada vídeo; falhou, ficam as naturais.
  const est = require('./estilos'), sequencias = {};
  // sem conferência, sem imagem (28/12/2026): as cenas são DESENHADAS pela fala (estilo que cria a cena) e nenhuma foto aparece
  if (precisaDesenho) { montagem = 'animada'; animada = true; }
  if (animada) {
    const fotos = [...new Set(imagens)].map(arquivo => { const i = imagens.indexOf(arquivo), x = i ? k.cenas[i - 1] || {} : {}; return { arquivo, fala: i ? x.fala : k.gancho_fala, tela: i ? x.tela : k.gancho_tela }; });
    pauta.estilo = await est.estilizarFotos(fotos, precisaDesenho ? ESTILO_SEM_IMAGEM : est.decidir(c.lerConfig(), pauta, c.ARQ.pautas, { rapido: !!opcoes.blocosPorVoz }), pasta,
      { id: pauta.id, texto: est.textoDaPauta(pauta), abrirNavegador: v.abrirNavegador, log: c.log, cfg: c.lerConfig(),
        ia: (sistema, pedido, esquema) => require('./servicos').gemini(c.lerConfig(), sistema, pedido, esquema, null, 'diretor de cena') });
    if (precisaDesenho && pauta.estilo === 'natural') throw new Error('imagens sem conferência e o desenho das cenas falhou: o vídeo não sai com imagem que ninguém olhou');
    if (precisaDesenho && avisosImagem.length) c.log('2/4 reprovadas que não aparecem (cenas desenhadas): ' + avisosImagem.splice(0).join(' · '));
    for (const f of fotos) if (f.quadros) {
      sequencias[f.arquivo] = { quadros: f.quadros, laco: f.laco, fps: f.quadros_fps, inteira: f.inteira };
      imagens.forEach((a, i) => { if (a === f.original) imagens[i] = f.arquivo; });
    }
  }
  const imagemDoSegmento = s => s.tipo === 'gancho' ? imagens[0] : imagens[Math.min(s.cena + 1, imagens.length - 1)];

  // montagem ANIMADA (prova de 27/11): config.yml → montagem: animada, ou opcoes.montagem = 'animada'
  if (montagem === 'animada') {
    const anim = require('./animacao');
    const filme = anim.montarFilme(segs, imagens, { serie, sequencias });
    c.log('3/4 quadros: ' + Math.ceil(filme.total * anim.FPS) + ' (' + filme.total.toFixed(1) + ' s)');
    const q = await anim.fotografar(filme, pasta);
    c.log('4/4 montagem');
    const trilha = opcoes.semTrilha ? null : video.acharTrilha();
    const mp4 = video.montarDeQuadros(q.padrao, narr.audios.map(a => a.destino), pasta, path.join(pasta, pauta.id + '.mp4'), trilha);
    return { mp4, segs, frases, prompts, imagens, avisosImagem, fotosBanco, voz: narr.motor, trilha: trilha && trilha.info, montagem: 'animada', avisoPalco,
      checagem: video.conferir(mp4, c.lerConfig()) };
  }

  // 3. telas (uma por legenda)
  c.log('3/4 telas: ' + segs.length);
  await v.renderizar(segs.map((s, i) => ({
    html: v.htmlTela(s.tipo, { tela: s.tela, legenda: s.legenda, ativa: s.ativa, imagem: s.tipo === 'fechamento' ? null : imagemDoSegmento(s),
      // etiqueta da série só no gancho: "ARQUIVO BICHO #4"
      serie: s.tipo === 'gancho' && k.serie && pauta.serie_numero ? k.serie + ' #' + pauta.serie_numero : '' }),
    destino: (s.tela_png = path.join(pasta, 'tela' + String(i).padStart(3, '0') + '.png')),
  })));
  segs.forEach(s => { s.tela = s.tela_png; });

  // 4. montagem
  c.log('4/4 montagem');
  const trilha = opcoes.semTrilha ? null : video.acharTrilha();
  const mp4 = video.montar(segs, narr.audios.map(a => a.destino), pasta, path.join(pasta, pauta.id + '.mp4'), trilha);
  return { mp4, segs, frases, prompts, imagens, avisosImagem, fotosBanco, voz: narr.motor, trilha: trilha && trilha.info, checagem: video.conferir(mp4, c.lerConfig()) };
}

// ------------------------------------------------------------------ fila de produção
// Uma pauta precisa de vídeo quando foi aprovada e ainda não tem vídeo, ou quando você pediu para
// refazer (🔁 ou "cena 2: ...") depois do último vídeo. O pedido fica gravado na pauta (producao_pedida),
// então nenhum clique se perde mesmo que o GitHub cancele uma execução.
function precisaVideo(p, agora = Date.now()) {
  if (!p || !['aprovada', 'com_video'].includes(p.status)) return false;
  if (p.proxima_tentativa && Date.parse(p.proxima_tentativa) > agora) return false;   // falhou há pouco: espera um pouco
  if (p.status === 'aprovada' && !p.video) return true;
  return !!p.producao_pedida && (!p.video || String(p.video.produzido_em || '') < String(p.producao_pedida));
}
// cfg (opcional) liga o limite do estoque (08/12): com estoque_max vídeos prontos esperando horário, não produz mais.
// Produzir além do que a agenda usa só gastava a cota de imagens (chegou a 26 vídeos parados) e fazia o vídeo do dia falhar.
// Vídeo que o editor mandou refazer continua (já estava em produção).
function filaDeProducao(pautas, cfg) {
  const fila = pautas.filter(p => precisaVideo(p)).sort((a, b) => String(a.producao_pedida || a.aprovada_em || a.id)
    .localeCompare(String(b.producao_pedida || b.aprovada_em || b.id)));
  if (!estoqueCheio(pautas, cfg)) return fila;
  return fila.filter(p => p.revisor_video);
}
function estoqueCheio(pautas, cfg) {
  const max = Number(cfg && cfg.estoque_max);
  if (!(max > 0)) return false;
  const ag = require('./agenda');   // curto nunca entra na agenda: não conta como estoque
  return pautas.filter(p => ag.noEstoque(p) && !ag.curto(p, cfg)).length >= max;
}

// ------------------------------------------------------------------ tentativa que falhou (08/12, pedido do Igor)
// Não manda mensagem: anota na pauta e tenta de novo daqui a espera_falha_horas. Depois de falhas_producao_max
// falhas seguidas, a pauta vai para as guardadas (não é descartada: dá para aprovar de novo pelo /guardadas).
// Puro, testável. Devolve { desistiu }.
function registrarFalha(pauta, erro, cfg, agora = new Date()) {
  const max = Number(cfg && cfg.falhas_producao_max) || 3;
  const horas = Number(cfg && cfg.espera_falha_horas) || 1;
  pauta.falhas_producao = (pauta.falhas_producao || 0) + 1;
  pauta.ultimo_erro_producao = String(erro && erro.message || erro).slice(0, 300);
  (pauta.historico = pauta.historico || []).push({ ts: agora.toISOString(), acao: 'produção falhou (' + pauta.falhas_producao + 'ª vez): ' + pauta.ultimo_erro_producao.slice(0, 120) });
  if (pauta.falhas_producao >= max) {
    pauta.status = 'guardada';
    delete pauta.proxima_tentativa;
    pauta.historico.push({ ts: agora.toISOString(), acao: 'guardada depois de ' + max + ' falhas na produção' });
    return { desistiu: true };
  }
  pauta.proxima_tentativa = new Date(agora.getTime() + horas * 3600000).toISOString();
  return { desistiu: false };
}
// ------------------------------------------------------------------ cota de imagens esgotada (correção de 07/12)
// Quando a Cloudflare diz "acabou a cota" (HTTP 429), o robô anota em dados/cota_imagens.json e
// ninguém chama a produção de novo durante algumas horas (config: pausa_cota_imagens_horas).
// Antes, cada leitura dos cliques chamava a produção, que falhava em 1 minuto e mandava outro aviso:
// foram 19 tentativas inúteis entre 05/12 e 07/12.
const ARQ_COTA = path.join(c.RAIZ, 'dados', 'cota_imagens.json');
const ehFaltaDeCota = e => /Cloudflare: HTTP 429/.test(String(e && e.message || e));

// a pausa ainda vale? devolve a hora em que termina (Date) ou null
function pausaDaCota(estado, agora, horas) {
  if (!estado || !estado.esgotada_em) return null;
  const fim = Date.parse(estado.esgotada_em) + (horas || 4) * 3600000;
  return fim > agora ? new Date(fim) : null;
}
function cotaPausada(agora = Date.now(), cfg = c.lerConfig()) {
  // 10/12: com a reserva do Gemini ligada (imagem_reserva_modelo), a falta de cota da Cloudflare não pausa a produção
  if (String(cfg.imagem_reserva_modelo || '').trim()) return null;
  if (['palco', 'alternar'].includes(cfg.montagem)) return null;   // o palco não usa imagem gerada; no alternar, sem cota a vez é dele
  return pausaDaCota(c.lerJson(ARQ_COTA, null), agora, cfg.pausa_cota_imagens_horas);
}
// grava a falta de cota; diz se é preciso avisar no Telegram (só 1 aviso a cada 24 h)
function marcarCota(estado, agoraIso) {
  const avisar = !estado || !estado.avisado_em || Date.parse(agoraIso) - Date.parse(estado.avisado_em) >= 24 * 3600000;
  return { novo: { esgotada_em: agoraIso, avisado_em: avisar ? agoraIso : estado.avisado_em }, avisar };
}

function lerPautas() {
  if (!fs.existsSync(c.ARQ.pautas)) return [];
  return fs.readdirSync(c.ARQ.pautas).filter(a => a.endsWith('.json')).sort()
    .map(a => c.lerJson(path.join(c.ARQ.pautas, a), null)).filter(Boolean);
}
function escolherPauta() {
  const pedida = (process.env.PAUTA || '').trim();
  const todas = lerPautas();
  if (pedida) { const p = todas.find(x => x.id === pedida); if (!p) throw new Error('pauta ' + pedida + ' não existe'); return p; }
  const fila = filaDeProducao(todas, c.lerConfig());
  return fila[0] || null;   // nada a fazer (fila vazia, estoque cheio ou esperando depois de uma falha)
}

// Ainda tem pauta esperando vídeo? Pede a próxima produção (ela começa quando esta terminar de salvar).
// Um vídeo por execução: assim cada vídeo fica guardado como artefato com o próprio nome.
async function chamarProxima() {
  const resto = filaDeProducao(lerPautas(), c.lerConfig());
  if (resto.length) {
    c.log('ainda há ' + resto.length + ' na fila de produção: chamando a próxima');
    await c.dispararWorkflow('producao.yml', {});
  }
}

async function principal() {
  // Modo "só olhar a fila": o workflow usa para não instalar FFmpeg/Python à toa quando não há nada a fazer.
  if (process.argv.includes('--tem-fila')) {
    let tem = (process.env.PAUTA || '').trim() || filaDeProducao(lerPautas(), c.lerConfig()).length ? 'sim' : 'nao';
    // cota de imagens esgotada há pouco: nem tenta (quem pede uma pauta pelo "Run workflow" passa mesmo assim)
    const pausa = cotaPausada();
    if (tem === 'sim' && pausa && !(process.env.PAUTA || '').trim()) {
      c.log('cota de imagens da Cloudflare esgotada: produção em espera até ' + c.horaBR(pausa));
      tem = 'nao';
    }
    c.log('fila de produção: ' + tem);
    if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, 'tem=' + tem + '\n');
    return;
  }
  let pauta;
  try {
    pauta = escolherPauta();
    if (!pauta) { c.log('nada para produzir agora (fila vazia, estoque cheio ou esperando depois de uma falha)'); return; }
    const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'video-'));
    pauta.serie_numero = r.numeroDaSerie(lerPautas(), pauta);   // "Arquivo Bicho #4": o número é dado aqui, na produção
    c.log('produzindo ' + pauta.id + ' — ' + pauta.tema + (pauta.serie_numero ? ' (' + pauta.roteiro.serie + ' #' + pauta.serie_numero + ')' : ''));
    const inicio = Date.now();
    acervo.limpar(Number(c.lerConfig().acervo_dias) || 3);
    // o revisor viu defeito no vídeo sem dizer qual imagem trocar: não dá para saber qual guardada está ruim, gera todas
    const res = await produzir(pauta, pasta, { semAcervo: !!(pauta.revisor_video && pauta.revisor_video.sem_acervo) });
    require('./cotas').producao(true);   // vídeo montado: zera as falhas seguidas em dados/cotas.json (a Central lê)
    const minutos = ((Date.now() - inicio) / 60000).toFixed(1);

    // agente revisor (config.yml → revisor): o editor ASSISTE o vídeo e decide no lugar do Igor (sozinho) ou só opina (sombra)
    const cfg = c.lerConfig();
    const rv = require('./revisor');
    const modoRev = rv.modo(cfg);
    let decisao = null;
    if (modoRev !== 'desligado') {
      c.log('revisor: assistindo o vídeo');
      const visao = await rv.assistirVideo(cfg, pauta, res.mp4, res.segs, res.montagem);
      decisao = rv.decidirVideo(pauta, res, cfg, visao);
      c.log('revisor do vídeo: ' + decisao.acao + (decisao.motivos.length ? ' — ' + decisao.motivos.join(' | ').slice(0, 300) : ''));
    }
    if (fs.existsSync(ARQ_COTA)) fs.unlinkSync(ARQ_COTA);   // a cota voltou: fim da espera
    const sozinho = modoRev === 'sozinho' && decisao;
    const lista = l => (l || []).map(m => '• ' + m).join('\n');
    if (sozinho && decisao.acao === 'refazer') {
      // o vídeo com defeito nem é mandado: troca as imagens que o editor apontou e refaz (até revisor_tentativas vezes)
      const k = require('./cliques');
      const trocadas = (decisao.trocas || []).map(t => k.trocarImagem(pauta, t)).filter(x => x && /trocada/.test(x));
      pauta.revisor_video = { refeitos: ((pauta.revisor_video && pauta.revisor_video.refeitos) || 0) + 1, motivos: decisao.motivos, trocas: decisao.trocas || [],
        sem_acervo: rv.precisaTodasImagens(decisao) };
      pauta.producao_pedida = new Date().toISOString();
      (pauta.historico = pauta.historico || []).push({ ts: pauta.producao_pedida, acao: 'revisor: refazer vídeo (' + decisao.motivos.join(' · ').slice(0, 150) + ')' });
      c.salvarJson(path.join(c.ARQ.pautas, pauta.id + '.json'), pauta);
      // 08/12: sem mensagem de "saiu com problema, refazendo" (o Igor não quer aviso de tentativa); fica no log
      c.log('refazendo ' + pauta.id + ' (' + pauta.revisor_video.refeitos + 'ª vez)' + (trocadas.length ? ': ' + trocadas.join(' ') : ''));
      await c.dispararWorkflow('producao.yml', {});
      return;
    }
    if (sozinho && decisao.acao === 'descartar') {
      // na dúvida, fica de fora: o vídeo não vai ao ar
      pauta.status = 'descartada';
      (pauta.historico = pauta.historico || []).push({ ts: new Date().toISOString(), acao: 'vídeo descartado pelo agente revisor' });
      c.salvarJson(path.join(c.ARQ.pautas, pauta.id + '.json'), pauta);
      c.acrescentarJsonl(c.ARQ.videos, { video_id: pauta.id, data: new Date().toISOString(), status: 'descartado', via: 'revisor',
        motivo: decisao.motivos.join(' · ').slice(0, 300) });
      await c.telegram('🤖 Editor descartou o vídeo de ' + pauta.id + ' (' + r.tituloFinal(pauta) + '), na dúvida fica de fora:\n' + lista(decisao.motivos).slice(0, 1500));
      await chamarProxima();
      return;
    }

    const aprovaSozinho = sozinho && decisao.acao === 'aprovar';
    const legenda = aprovaSozinho
      // sozinho: legenda curta, sem botões
      ? ['🤖 Editor aprovou o vídeo de ' + pauta.id + ': entra na agenda automática (10h e 19h).', '📌 ' + r.tituloFinal(pauta),
        '⏱️ ' + res.checagem.duracao.toFixed(1) + ' s', (res.checagem.avisos || []).length ? '🏭 Só aviso: ' + res.checagem.avisos.join(' · ') : '', (decisao.avisos || []).length ? 'ℹ️ ' + decisao.avisos.join(' · ') : ''].filter(Boolean).join('\n')
      : [decisao ? rv.textoDecisao(decisao, modoRev) : '', '🎬 ' + pauta.id + ' · ' + pauta.categoria,
        '📌 ' + r.tituloFinal(pauta),
        '⏱️ ' + res.checagem.duracao.toFixed(1) + ' s · ' + res.checagem.tamanho_mb + ' MB · feito em ' + minutos + ' min',
        '🎙️ Voz: ' + res.voz + (res.trilha ? ' · 🎵 ' + res.trilha.titulo : ' · sem trilha'),
        res.checagem.problemas.length ? '⚠️ ' + res.checagem.problemas.join(' · ') : '✅ Checagem técnica: tudo certo',
        (res.checagem.avisos || []).length ? '🏭 Só aviso: ' + res.checagem.avisos.join(' · ') : '',
        (res.avisosImagem || []).length ? '🖼️ Imagem ainda com defeito: ' + res.avisosImagem.join(' · ') + ' (troque respondendo "cena 2: ...")' : '',
        (res.fotosBanco || []).length ? '📷 Foto de banco (domínio público) no lugar da IA: ' + res.fotosBanco.map(f => f.imagem).join(', ') : '',
        (pauta.alertas || []).length ? '⚠️ Da pauta: ' + pauta.alertas.join(' · ') : '',
        '', 'Para trocar uma imagem, responda esta mensagem: "cena 2: um micro-ondas antigo"'].filter(Boolean).join('\n');
    const msg = await c.videoNoTelegram({ caption: legenda.slice(0, 1000), supports_streaming: true, width: v.LARGURA, height: v.ALTURA,
      duration: Math.round(res.checagem.duracao), reply_markup: aprovaSozinho ? undefined : BOTOES_VIDEO(pauta.id) }, res.mp4, aprovaSozinho);

    pauta.status = 'com_video';
    delete pauta.falhas_producao; delete pauta.proxima_tentativa; delete pauta.ultimo_erro_producao;
    pauta.video = {
      produzido_em: new Date().toISOString(), duracao: res.checagem.duracao, tamanho_mb: res.checagem.tamanho_mb,
      file_id: msg.video && msg.video.file_id, telegram_msg: msg.message_id, prompts: res.prompts,
      minutos_producao: Number(minutos), voz: res.voz, trilha: res.trilha || null, problemas: res.checagem.problemas, avisos_fabrica: res.checagem.avisos || [], consertos_fabrica: res.checagem.consertos || [], avisos_imagem: res.avisosImagem || [], montagem: res.montagem || '', palco: res.palco, aviso_palco: res.avisoPalco || undefined, fotos_banco: res.fotosBanco || [], versao: (pauta.video ? pauta.video.versao : 0) + 1,
    };
    if (msg.message_id) (pauta.mensagens = pauta.mensagens || []).push(msg.message_id);
    (pauta.historico = pauta.historico || []).push({ ts: new Date().toISOString(), acao: 'vídeo produzido' });
    c.salvarJson(path.join(c.ARQ.pautas, pauta.id + '.json'), pauta);
    c.acrescentarJsonl(c.ARQ.videos, {
      video_id: pauta.id, data: new Date().toISOString(), status: 'aguardando_aprovacao', categoria: pauta.categoria,
      duracao: res.checagem.duracao, gancho: pauta.roteiro.gancho_fala, titulo: pauta.roteiro.titulo,
      cenas: (pauta.roteiro.cenas || []).length, imagens: res.imagens.length, minutos_producao: Number(minutos),
      trilha: res.trilha ? res.trilha.arquivo : null,
    });
    // conta ao workflow onde está o arquivo, para ele guardar como artefato
    if (process.env.GITHUB_ENV) fs.appendFileSync(process.env.GITHUB_ENV, 'VIDEO_ID=' + pauta.id + '\nVIDEO_MP4=' + res.mp4 + '\n');
    // aprovado pelo editor: o mesmo caminho do ✅ Aprovar vídeo. O vídeo entra no estoque e os cliques agendam
    // (lá estão as chaves da Meta e do Buffer) no próximo horário livre das 10h/19h.
    if (aprovaSozinho) {
      const ap = require('./cliques').aplicarAcao(pauta, 'va', c.horaBR(), new Date().toISOString());
      if (ap.salvar) {
        pauta.historico.push({ ts: new Date().toISOString(), acao: 'vídeo aprovado pelo agente revisor' });
        c.salvarJson(path.join(c.ARQ.pautas, pauta.id + '.json'), pauta);
        for (const reg of ap.registros || []) c.acrescentarJsonl(c.ARQ[reg.arquivo], reg.dados);
        // os cliques começam quando esta produção terminar de salvar (mesmo grupo "sabia-dados")
        if (!(await c.dispararWorkflow('cliques.yml', {}))) c.log('não consegui chamar os cliques: a agenda completa na rodada de segurança (até 3 h)');
      } else await c.telegram('⚠️ ' + pauta.id + ': o editor aprovou o vídeo, mas a pauta não aceitou (' + ap.aviso + '). Aprove você.', BOTOES_VIDEO(pauta.id));
    }
    c.log('pronto: ' + res.checagem.duracao.toFixed(1) + ' s, ' + res.checagem.tamanho_mb + ' MB, ' + im.USO.imagens + ' imagens');
    await chamarProxima();
  } catch (e) {
    // Vigia de riscos (10/12): toda falha conta em dados/cotas.json, inclusive a cota esgotada que aqui termina sem ❌.
    // Assim a Central vê "produções seguidas falhando" mesmo quando o Actions fica verde.
    require('./cotas').producao(false, ehFaltaDeCota(e) ? 'cota grátis de imagens da Cloudflare esgotada' : e);
    if (ehFaltaDeCota(e)) {
      // não é defeito do robô: a cota grátis acabou. Anota (o workflow salva no repo) e avisa só uma vez.
      const { novo, avisar } = marcarCota(c.lerJson(ARQ_COTA, null), new Date().toISOString());
      c.salvarJson(ARQ_COTA, novo);
      const horas = c.lerConfig().pausa_cota_imagens_horas || 4;
      // 08/12: sem mensagem no Telegram (o Igor não quer aviso de tentativa); o robô tenta de novo sozinho
      c.log('cota de imagens esgotada (' + String(e.message).slice(0, 200) + '): produção em espera por ' + horas + ' h');
      // não é defeito: termina sem ❌ no Actions (o passo de salvar grava a espera no repositório)
      process.exit(0);
    }
    if (pauta && pauta.id) {
      // tentativa que falhou: anota e tenta de novo mais tarde, sem mensagem (o erro fica no log do Actions)
      const arq = path.join(c.ARQ.pautas, pauta.id + '.json');
      const fresca = c.lerJson(arq, null) || pauta;   // a versão salva, sem o que a produção mexeu no meio
      const { desistiu } = registrarFalha(fresca, e, c.lerConfig());
      c.salvarJson(arq, fresca);
      if (desistiu) c.acrescentarJsonl(c.ARQ.temas, { data: new Date().toISOString(), id: fresca.id, tema: fresca.tema, categoria: fresca.categoria,
        fato: (fresca.checagem || {}).fato_corrigido, status: 'guardada', motivo: 'produção falhou ' + fresca.falhas_producao + ' vezes' });
      c.log('produção de ' + fresca.id + ' falhou (' + fresca.falhas_producao + 'ª vez): ' + fresca.ultimo_erro_producao +
        (desistiu ? ' → guardada (aprove de novo pelo /guardadas)' : ' → tenta de novo depois de ' + c.horaBR(new Date(fresca.proxima_tentativa))));
      process.exit(0);
    }
    await c.avisarErro('produção do vídeo', e);
    process.exit(1);
  }
}

if (require.main === module) principal();
module.exports = { montagemDaVez, gruposDeBlocos, narrarEmPartes, montarFrases, montarBlocos, montarSegmentos, quadrosAcumulados, calcularZoom, produzir, precisaVideo, filaDeProducao, estoqueCheio, registrarFalha, BOTOES_VIDEO,
  pausaDaCota, cotaPausada, marcarCota, ehFaltaDeCota };
