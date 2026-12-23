// ✍️ Corretor ortográfico (23/12/2026): acha palavra que não existe antes de o roteiro virar voz.
// Motivo: o editor (IA) aprovou "dezoitocentos e dezesseis" (S261218-2) e "destruíravam" (S261221-3).
// Usa o hunspell com o dicionário pt_BR, instalado pelo workflow: grátis, sem chave, sem cota e sem internet na hora de usar.
// O corretor só APONTA: nome próprio e termo técnico também ficam fora do dicionário ("petricor", "repressurizado"),
// então quem diz se é erro é a leitura final do editor. A exceção é o número inventado, que é sempre erro (regra de código).
const { spawnSync } = require('child_process');
const c = require('./comum');

// "dezoitocentos", "dezenovecentos", "onzecentos"...: não existe em português (o certo é "mil oitocentos")
const CENTENA = { onze: 'cem', doze: 'duzentos', treze: 'trezentos', quatorze: 'quatrocentos', catorze: 'quatrocentos', quinze: 'quinhentos',
  dezesseis: 'seiscentos', dezessete: 'setecentos', dezoito: 'oitocentos', dezenove: 'novecentos' };
const INVENTADO = new RegExp('(?<!\\p{L})(' + Object.keys(CENTENA).join('|') + ')[ -]?(?:centos|centas)(?!\\p{L})', 'giu');
function numerosInventados(texto) {
  return [...new Set([...String(texto || '').matchAll(INVENTADO)].map(m => m[0].toLowerCase()))]
    .map(p => 'número que não existe: "' + p + '" (o certo é "mil ' + CENTENA[p.match(/^\p{L}+?(?=[ -]?cent)/u)[0]] + '")');
}

// Tudo o que a pessoa ouve ou lê (as descrições de imagem são em inglês e ficam de fora)
function textoPublico(k) {
  return [k.gancho_fala, k.gancho_tela].concat((k.cenas || []).flatMap(x => [x.fala, x.tela]), [k.fechamento_fala, k.fechamento_tela, k.titulo, k.pergunta, k.descricao])
    .filter(Boolean).join('\n').replace(/\*/g, '');   // *asteriscos* marcam o destaque na tela
}

// Palavras em minúscula que o dicionário não conhece. Sem o hunspell instalado: lista vazia (o robô segue como antes).
let avisou = false;
function palavrasEstranhas(roteiro, comando = 'hunspell') {
  const x = spawnSync(comando, ['-d', 'pt_BR', '-i', 'UTF-8', '-l'], { input: textoPublico(roteiro || {}), encoding: 'utf8', timeout: 20000 });
  if (x.error || x.status !== 0) {
    if (!avisou) c.log('corretor ortográfico não rodou (' + String((x.error && x.error.message) || x.stderr).trim().slice(0, 120) + '): segue sem ele');
    avisou = true;
    return [];
  }
  return [...new Set(x.stdout.split('\n').map(p => p.trim()).filter(p => /^\p{Ll}/u.test(p)))];
}

module.exports = { numerosInventados, textoPublico, palavrasEstranhas };
