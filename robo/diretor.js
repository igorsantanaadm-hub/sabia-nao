// 🎬 Diretor de cena: lê o roteiro pronto e pede à IA a RECEITA de cada cena do palco. [motor] arquivo IGUAL na fábrica e no robô.
//   1. a IA escreve as receitas (1 pedido para o vídeo inteiro);
//   2. o código confere e conserta (palco-receita.js); se sobrou erro, a IA corrige (1 pedido);
//   3. se der para fotografar as cenas, a IA OLHA o resultado como um editor e refaz só as fracas (1 pedido).
// Quem chama entrega as funções: perguntar(sistema, texto, imagens) → JSON e fotografar(receitas) → [{ mime, base64 }].
const { conferirReceita, figuras, HUMORES, TOM, CATALOGO: K } = require('./palco-receita');

// regras = o que é só do canal (assunto, o que não pode); proibir.especiais = peças que nem são oferecidas à IA
const instrucao = (humores, regras = '', proibir = {}) => { const fora = proibir.especiais || []; return TEXTO(humores).split('\n')
  .filter(l => humores.length || !/^ "mascote":|^12\. MASCOTE/.test(l)).filter(l => !fora.some(x => l.startsWith('- ' + x + ' '))).join('\n')
  .replace(/ ?· (balao|selo|termometro|multidao) [^·\n]*/g, (t, x) => (fora.includes(x) ? '' : t)).replace('|tentaculos', t => (humores.length ? t : '')) + (regras ? '\n\nREGRAS DESTE CANAL (valem mais que as de cima):\n' + regras : ''); };
const TEXTO = humores => `Você é diretor de animação de Shorts de curiosidades. Recebe um roteiro em cenas e inventa, para CADA cena, uma
pequena história visual que EXPLICA o que a fala diz. Quem assiste sem som tem que entender a ideia. Responda só JSON:
{"cenas":[receita, receita, ...]} com uma receita por cena, na mesma ordem.

O PALCO: tela vertical. x vai de 0 (esquerda) a 100 (direita). "tam" é a largura do objeto em % da tela (de 12 a 60; o
principal de 34 a 55, os secundários de 14 a 28). apoio "chao" = em pé no chão; "ar" = no ar, com altura de 0 (chão) a 100 (topo).
O texto fica no topo e a legenda embaixo: não repita em objeto o que o título já diz.

RECEITA de uma cena:
{"mensagem":"o fato que a fala conta, em poucas palavras",
 "ideia":"em uma frase, o que a pessoa VÊ acontecer e por que isso explica a mensagem",
 "cenario": um de ${K.CENARIOS.join('|')},
 "cenario_depois": {"qual": outro cenário, "quando": palavra} (só se a fala muda de lugar, época ou clima),
 "elementos":[{"id":"nome curto","representa":"o que da fala este objeto mostra","peca": nome EXATO da lista de figuras, "x":0-100,"tam":12-60,"apoio":"chao|ar","altura":0-100,
   "entra": ${K.ENTRADAS.join('|')}, "quando": palavra da fala em que ele aparece (vazio = logo no começo),
   "quantos":1-12,"forma":"${K.FORMAS.join('|')}", "vira":true (espelha), "camada":-2 a 2 (na frente = maior),
   "acoes":[{"faz": ${K.ACOES.join('|')}, "quando": palavra, "para_x":0-100 (anda), "para_altura":0-90 (sobe/desce)}]}],
 "efeitos":[{"tipo": ${K.EFEITOS.join('|')}, "em": id do elemento de onde sai, "quando": palavra}],
 "fluxos":[{"de": id,"para": id,"peca": figura pequena que viaja (ou "gas": um dos gases, ou "cor":"#rrggbb"),"curva":"cima|baixo","quando": palavra}] (algo indo de um objeto ao outro),
 "camera":{"faz": ${K.CAMERAS.join('|')}, "em": id, "quando": palavra},
 "mascote":{"humor": como ele começa, "quando": palavra em que ele reage, "depois": como ele fica a partir dela, "lugar":"esquerda|centro|direita"} (o narrador, embaixo; humores: ${humores.join('|')}),
 "passagem": ${K.PASSAGENS.join('|')} (como a tela troca para a próxima cena)}

PEÇAS ESPECIAIS (desenhadas; NÃO use "peca", use "especial" com o nome dela. Ex.: {"id":"cal","especial":"calendario","texto":"1932","x":30,"tam":34}):
- calendario {texto: ano ou data} · balao {texto: fala de um bicho} · selo {texto, tom:"bom|ruim"} (carimbo) — texto com no máximo 12 letras
- contador {de, ate, sufixo} (número correndo) · termometro {de, ate: 0 a 100} · grafico {sentido:"sobe|desce"}
- barras {itens:[{rotulo, valor}]} · multidao {peca, destaque: quantos de 10 acendem} (proporções)
- gas {gas: ${K.GASES.join('|')}} (nuvem de gás; a fórmula aparece sozinha). Todo gás, ar, oxigênio ou vapor é ESTA peça ou um fluxo com "gas", nunca gota, nuvem de chuva ou figura com rosto
- lupa {dentro: ${K.DENTRO.join('|')}, pecas:[até 3 figuras]} (mostra por dentro ou o muito pequeno)

REGRAS:
1. "quando" é UMA palavra copiada exatamente da fala daquela cena. Amarre cada aparição e ação à palavra certa.
2. Cada cena tem AÇÃO com causa e efeito (algo cai e outro treme; a nuvem tapa e o sol some), não só objetos parados. De 2 a 5 elementos.
3. Varie: não repita cenário em cenas seguidas, nem passagem, nem a mesma peça especial mais de uma vez no vídeo. Mude tamanho e posição.
4. Nada que a fala não sustente: sem número, data ou detalhe inventado. Todo número escrito na tela tem de estar na fala.
5. Não ponha objetos um em cima do outro, a não ser que a ação peça (nuvem na frente do sol: use camada maior e "anda").
6. Na primeira cena, o assunto do vídeo já está grande na tela desde o começo (sem "quando"). Ela é a capa.
7. Figuras só da lista. Se não houver o bicho ou objeto exato, use o mais honesto (ex.: bagre → fish) ou conte com outra coisa; nunca troque por um bicho diferente.
8. A cena começa JÁ com o objeto principal (sem "quando"); os outros entram nas palavras certas, e pelo menos uma ação acontece na segunda metade da fala.
9. Poses das figuras: sloth está pendurada num galho (use apoio "ar"); chicken, frog, bear, lion, panda, fox, wolf, cow, pig e parecidos são só a cabeça. Prefira rooster, turkey, leopard, elephant e outros de corpo inteiro quando servir. Quase todos olham para a esquerda (leopard olha para a direita): use "vira" para um encarar o outro. Pessoas: use as profissões (cook, scientist, astronaut, farmer) ou busts-in-silhouette.
10. TOM: humor leve e carinhoso em fato curioso. Em fala séria (morte, doença, perigo, tragédia) mostre o fato com respeito: nada de rosto sorrindo, festa ou mascote rindo. Perigo e morte se mostram pela ameaça ou pela ausência (o predador chega, o bicho sai de cena, o gráfico, a cena escurece), nunca com fantasma, caveira ou sangue.
11. SENTIDO: cada objeto representa uma palavra ou ideia da fala ("representa"). Se alguém perguntasse "por que isso está aí?" e a resposta não estivesse na fala, tire. Nada de símbolo vago (rosto amarelo, interrogação, lâmpada) quando dá para mostrar a coisa de verdade.
12. MASCOTE: ele sente o que a pessoa sente. Use pelo menos 4 humores diferentes no vídeo e nunca a mesma dupla em cenas seguidas. A reação cai na palavra da surpresa.
13. Lugar e bicho combinam: cada um no ambiente dele. Fato que acontece na Terra não vai para o cenário espaco, a não ser para mostrar o planeta inteiro.`;

const CRITICO = `Você é o editor-chefe de um canal de curiosidades e vai olhar as cenas de um Short antes de ele ser montado.
Cada linha da imagem é uma cena, com 3 momentos: começo, meio e fim da fala. O título no topo e a legenda são do programa.
Dê uma nota de 0 a 10 para cada cena, pensando em quem assiste SEM SOM:
- a imagem explica a fala, ou é só enfeite? algum objeto não tem nada a ver com a fala, ou engana?
- o tom combina? (fato sério com figura alegre é erro grave)
- dá para reconhecer cada objeto? algo está cortado, tapado, escondido atrás de outro ou pequeno demais?
- acontece alguma coisa entre o começo e o fim?
Só as cenas com nota menor que 7 precisam de receita nova, completa e no mesmo formato, que resolva o defeito apontado.
Responda só JSON: {"cenas":[{"cena":1,"nota":8,"defeito":"","receita":null}, ...]}, uma entrada por cena.`;

// receita de reserva: simples, sempre funciona
const RESERVA = ['raios', 'quadro', 'sala', 'dia', 'noite'];
const reserva = i => ({ ideia: 'reserva', cenario: RESERVA[i % RESERVA.length], elementos: [{ id: 'p', peca: i ? 'light-bulb' : 'red-question-mark', x: 50, tam: 42, apoio: 'ar', altura: 50, entra: 'pula', acoes: [{ faz: 'balanca' }] }],
  efeitos: [{ tipo: 'brilhos', em: 'p' }], passagem: K.PASSAGENS[i % 5] });

// o código garante a variação que a IA esquece: humor do mascote e passagem não se repetem em cenas seguidas (puro, testável)
function variar(receitas, falas, humores = HUMORES) {
  const TROCA = { leve: ['curioso', 'animado', 'pensando', 'surpreso', 'desconfiado', 'rindo'], serio: ['pensando', 'preocupado', 'assustado', 'triste', 'desconfiado'] };
  receitas.forEach((r, i) => {
    const ant = receitas[i - 1]; if (!ant) return;
    if (r.passagem === ant.passagem) r.passagem = K.PASSAGENS[(K.PASSAGENS.indexOf(r.passagem) + 1 + i % 3) % K.PASSAGENS.length];
    const m = r.mascote, a = ant.mascote; if (!m || !a || humores.length < 4) return;
    const op = TROCA[TOM(falas[i])].filter(h => humores.includes(h)), fim = a.depois || a.humor, outro = (...nao) => op.map((_, k) => op[(k + i) % op.length]).find(h => !nao.includes(h));
    if (m.humor === fim) m.humor = outro(fim, m.depois) || m.humor;
    if (m.depois && m.depois === a.depois) m.depois = outro(a.depois, m.humor) || m.depois;
  });
  return receitas;
}

// roteiro = { titulo, cenas: [{ fala, tela, sugestao? }] } (1ª = gancho, última = fechamento)
// Devolve { receitas, relatorio }. relatorio.reserva lista as cenas que ficaram com a receita simples.
async function dirigir(roteiro, { perguntar, fotografar = null, humores = HUMORES, evitar = [], recado = '', regras = '', proibir = {} }) {
  const falas = roteiro.cenas.map(c => c.fala), lista = Object.keys(figuras()).join(' ');
  const cenasTxt = roteiro.cenas.map((c, i) => `CENA ${i + 1}: fala "${c.fala}" | título na tela "${c.tela}"${TOM(c.fala) === 'serio' ? ' | FALA SÉRIA' : ''}${c.sugestao ? ` | ideia de imagem (opcional): ${c.sugestao}` : ''}${c.pedido ? ` | PEDIDO OBRIGATÓRIO para esta cena: mostre "${c.pedido}"` : ''}`).join('\n');
  const pedido = `FIGURAS DISPONÍVEIS:\n${lista}\n\n${evitar.length ? 'EVITE como cenário da primeira cena (usados nos últimos vídeos): ' + evitar.join(', ') + '\n\n' : ''}${recado ? 'RECADO DO REVISOR sobre a versão anterior deste vídeo (resolva):\n' + recado + '\n\n' : ''}ROTEIRO "${roteiro.titulo}":\n${cenasTxt}`;
  const rel = { pedidos: 0, consertos: [], notas: [], refeitas: [], reserva: [] }, sis = instrucao(humores, regras, proibir);
  const conf = (r, i) => conferirReceita(r, falas[i], { primeira: i === 0, humores, tela: roteiro.cenas[i].tela, proibir });
  const pedir = async (...a) => { rel.pedidos++; return perguntar(...a); };
  let cenas = null;
  try {
    const d = await pedir(sis, pedido); cenas = falas.map((_, i) => conf(d && d.cenas && d.cenas[i], i));
    rel.consertos = cenas.flatMap((c, i) => c.problemas.map(p => `cena ${i + 1}: ${p}`));
    if (rel.consertos.length) try {   // uma segunda chance, com a lista do que saiu errado
      const e = await pedir(sis, pedido + '\n\nSUA PRIMEIRA RESPOSTA:\n' + JSON.stringify(d) + '\n\nA CONFERÊNCIA ACHOU PROBLEMAS:\n- ' + rel.consertos.join('\n- ') + '\nDevolva o JSON inteiro de novo, corrigindo só isso.');
      cenas = cenas.map((c, i) => { const n = conf(e && e.cenas && e.cenas[i], i); return n.receita.elementos.length && n.problemas.length <= c.problemas.length ? n : c; });
    } catch (e) { rel.aviso = 'correção: ' + e.message; }
    rel.sobraram = cenas.flatMap((c, i) => c.problemas.map(p => `cena ${i + 1}: ${p}`));
  } catch (e) { rel.erro = e.message; }
  let receitas = falas.map((f, i) => { if (cenas && cenas[i].receita.elementos.length) return cenas[i].receita; rel.reserva.push(i + 1); return conf(reserva(i), i).receita; });
  variar(receitas, falas, humores);
  if (fotografar && !rel.erro) try {      // o editor olha as cenas prontas
    const fotos = await fotografar(receitas);
    const v = await pedir(sis + '\n\n=== AGORA O SEU PAPEL É OUTRO ===\n' + CRITICO, 'FIGURAS DISPONÍVEIS:\n' + lista + '\n\nROTEIRO "' + roteiro.titulo + '":\n' + cenasTxt + '\n\nRECEITAS ATUAIS:\n' + JSON.stringify(receitas), fotos);
    for (const x of (v && v.cenas) || []) {
      const i = Number(x.cena) - 1; if (!receitas[i]) continue; rel.notas[i] = Number(x.nota);
      if (!(Number(x.nota) < 7) || !x.receita) continue;
      const n = conf(x.receita, i); if (!n.receita.elementos.length || n.problemas.length > 1) continue;      // só entra se passar na conferência
      receitas[i] = n.receita; rel.refeitas.push(`cena ${i + 1} (nota ${x.nota}): ${String(x.defeito || '').slice(0, 160)}`); rel.reserva = rel.reserva.filter(k => k !== i + 1);
    }
    variar(receitas, falas, humores);
  } catch (e) { rel.aviso = 'olhada final: ' + e.message; }
  return { receitas, relatorio: rel };
}
module.exports = { dirigir, variar, instrucao };
