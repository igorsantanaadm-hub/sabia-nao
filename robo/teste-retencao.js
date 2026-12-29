// Testes da retenção (robo/retencao.js), sem internet nem chave. Chamado pelo teste.js.
const assert = require('assert');
const rt = require('./retencao');

module.exports = (async () => {
  assert.deepStrictEqual([rt.segundos('PT1M5S'), rt.segundos('PT45S'), rt.segundos('x')], [65, 45, null]);
  const curva = Array.from({ length: 100 }, (_, i) => ({ elapsedVideoTimeRatio: (i + 1) / 100, audienceWatchRatio: 1.2 - i / 100 }));
  assert.deepStrictEqual(rt.pontos(curva, 30), { aos_3s: 111, metade: 71, fim: 26 });
  assert.deepStrictEqual(rt.pontos([], 30), {});
  assert.ok(rt.faltaPermissao('403 Request had insufficient authentication scopes.') && !rt.faltaPermissao('500 backend'));
  const pedidos = [], salvos = [], cab = (...n) => n.map(name => ({ name }));
  const buscar = async u => { pedidos.push(decodeURIComponent(u)); const j = /elapsed/.test(u) ? { columnHeaders: cab('elapsedVideoTimeRatio', 'audienceWatchRatio'), rows: curva.map(Object.values) }
    : /v2\/reports/.test(u) ? { columnHeaders: cab('video', 'views', 'averageViewDuration', 'averageViewPercentage'), rows: [['a', 90, 12, 40.4], ['sumiu', 5, 1, 1]] }
      : { items: [{ id: 'a', snippet: { title: 'T', publishedAt: '2026-12-20' }, contentDetails: { duration: 'PT30S' } }] };
    return { ok: true, status: 200, text: async () => JSON.stringify(j) }; };
  const l = await rt.coletar({ token: 'x', buscar, agora: Date.parse('2026-12-28T12:00:00Z'), salvar: x => salvos.push(x) });
  assert.strictEqual(l.length, 1); assert.deepStrictEqual(salvos, l);
  assert.deepStrictEqual([l[0].views, l[0].assistido_pct, l[0].aos_3s, l[0].duracao], [90, 40, 111, 30]);
  assert.ok(pedidos[0].includes('startDate=2026-11-30') && pedidos.filter(p => p.includes('filters=video==a')).length === 1, 'a curva é pedida um vídeo por vez');
  await assert.rejects(rt.coletar({ token: 'x', buscar: async () => ({ ok: false, status: 403, text: async () => '{"error":{"message":"insufficient"}}' }) }), /403 insufficient/);
  assert.ok(/ainda não há/.test(rt.relatorio([Object.assign({}, l[0], { views: 3 })])) && /111% ficam aos 3 s/.test(rt.relatorio(l)));
  console.log('✅ retenção no YouTube: 3 s, metade e fim; sem permissão, só avisa');
})().catch(e => { console.error('❌ retenção:', e); process.exitCode = 1; });
