// ✅ Testes do Robô Sabia Não? — rodam sem internet e sem chaves. Rodar: npm test
// Se um teste falhar, o workflow para antes de rodar o robô.
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const c = require('./comum');

let n = 0;
const t = (nome, f) => { f(); n++; console.log('✅ ' + nome); };

const cfg = c.lerConfig();

t('config.yml: tem os campos que o robô precisa', () => {
  for (const campo of ['modelo', 'pautas_por_dia', 'categorias', 'horarios', 'duracao_min_seg', 'duracao_max_seg', 'palavras_proibidas'])
    assert.ok(cfg[campo] !== undefined, 'falta "' + campo + '" no config.yml');
  assert.ok(cfg.categorias.length >= 3, 'poucas categorias');
  assert.ok(cfg.duracao_min_seg < cfg.duracao_max_seg, 'duração mínima maior que a máxima');
});

t('config.yml: todo dia da semana tem horário no formato HH:MM', () => {
  for (const dia of c.DIAS) assert.match(String(cfg.horarios[dia]), /^\d{2}:\d{2}$/, 'horário errado em ' + dia);
});

t('horário do dia: segunda 12h, terça 19h (fuso de Brasília)', () => {
  // 16/11/2026 é uma segunda. 02h UTC de terça ainda é segunda à noite em Brasília.
  assert.strictEqual(c.horarioDoDia(cfg, new Date('2026-11-16T15:00:00Z')), '12:00');
  assert.strictEqual(c.horarioDoDia(cfg, new Date('2026-11-17T02:00:00Z')), '12:00');
  assert.strictEqual(c.horarioDoDia(cfg, new Date('2026-11-17T15:00:00Z')), '19:00');
});

t('ID da pauta: padrão S<AAMMDD>-<n> no dia de Brasília', () => {
  assert.strictEqual(c.novoId(2, new Date('2026-11-20T15:00:00Z')), 'S261120-2');
  assert.strictEqual(c.novoId(1, new Date('2026-11-21T01:30:00Z')), 'S261120-1');  // 22h30 do dia 20 em Brasília
  assert.ok(c.ID_VALIDO.test('S261120-12'));
  assert.ok(!c.ID_VALIDO.test('../segredo'));
});

t('datas: formato brasileiro', () => {
  assert.strictEqual(c.dataBR(new Date('2026-11-20T15:00:00Z')), '20/11/2026');
  assert.strictEqual(c.horaBR(new Date('2026-11-20T15:07:00Z')), '12h07');
});

t('JSONL: grava, lê e pula linha estragada sem travar', () => {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'sabia-'));
  const arq = path.join(pasta, 'dados', 'teste.jsonl');
  assert.deepStrictEqual(c.lerJsonl(arq), []);
  c.acrescentarJsonl(arq, { id: 'S261120-1', tema: 'polvo' });
  fs.appendFileSync(arq, '{isso não é json\n');
  c.acrescentarJsonl(arq, { id: 'S261120-2', tema: 'céu azul' });
  const linhas = c.lerJsonl(arq);
  assert.strictEqual(linhas.length, 2);
  assert.strictEqual(linhas[1].tema, 'céu azul');
  fs.rmSync(pasta, { recursive: true, force: true });
});

t('Telegram: mensagem longa é dividida em partes de até 3900 caracteres, sem cortar linha', () => {
  const linha = 'x'.repeat(100);
  const texto = Array(100).fill(linha).join('\n');   // ~10 mil caracteres
  const partes = c.dividirMensagem(texto);
  assert.ok(partes.length >= 3);
  for (const p of partes) assert.ok(p.length <= 3900);
  assert.strictEqual(partes.join('\n'), texto);
  assert.deepStrictEqual(c.dividirMensagem('oi'), ['oi']);
});

t('segredo: falta de segredo dá erro claro (sem mostrar valor nenhum)', () => {
  delete process.env.SEGREDO_QUE_NAO_EXISTE;
  assert.throws(() => c.segredo('SEGREDO_QUE_NAO_EXISTE'), /falta o segredo SEGREDO_QUE_NAO_EXISTE/);
});

console.log('\n' + n + ' testes passaram.');
