// Mudança do custo por hora: registos futuros, já feitos ou ambos.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const C = require('../calc.js'); globalThis.C = C;

function montar() {
  const data = {
    trab: new Map([['t1', { id: 't1', nome: 'João', custo_hora: 7 }], ['t2', { id: 't2', nome: 'Rui', custo_hora: '' }]]),
    maq: new Map([['m1', { id: 'm1', nome: 'Trator', custo_hora: 10 }]]),
    oper: new Map([['o1', { id: 'o1', nome: 'Poda', custo_hora: '' }]]),
    prod: new Map(), compra: new Map(), doc: new Map(), venda: new Map(),
    cfg: new Map([['geral', { id: 'geral', custo_hora: 5 }]]),
    atv: new Map([
      ['a1', { id: 'a1', data: '2026-01-10', operacao: 'Poda', trab: [{ t: 't1', h: 2 }, { t: 't2', h: 1 }], maq: [{ m: 'm1', h: 1 }] }],
      ['a2', { id: 'a2', data: '2026-03-10', operacao: 'Colheita', trab: [{ t: 't1', h: 3, ch: 7 }, { t: 't1', h: 1, ch: 9 }] }],
    ]),
  };
  const gravados = [];
  const S = () => Object.fromEntries([...Object.entries(data)].map(([k, m]) => [k, [...m.values()]]));
  globalThis.window = { AG: { ST: { data }, S, esc: (x) => String(x), eur: (v) => v + ' €', toast: () => {}, gravar: async (col, o) => { data[col].set(o.id, o); gravados.push(o.id); } } };
  globalThis.document = undefined;
  delete require.cache[require.resolve('../agrodr-precos.js')];
  require('../agrodr-precos.js');
  return { data, gravados, P: window.AG.precos };
}
const custoMo = (data, id) => { const S = window.AG.S(); return C.custoAtv(data.atv.get(id), C.index(S), C.stock(S), data.cfg.get('geral')).mo; };

test('encontra as linhas que seguem a ficha e as que têm o valor antigo na linha', () => {
  const { data, P } = montar();
  const ls = P.linhasAfetadas('trab', data.trab.get('t1'), { ...data.trab.get('t1'), custo_hora: 8 });
  assert.equal(ls.length, 2);
  assert.deepEqual(ls.map((x) => [x.a.id, x.proprio]), [['a1', false], ['a2', true]]);
});

test('só nos registos futuros: os já feitos ficam com o valor antigo', async () => {
  const { data, P } = montar();
  const velho = data.trab.get('t1'), o = { ...velho, custo_hora: 8 };
  const ls = P.linhasAfetadas('trab', velho, o);
  await P.aplicar('trab', velho, o, ls, { onde: 'futuros', desde: '', proprios: true });
  data.trab.set('t1', o);
  assert.equal(data.atv.get('a1').trab[0].ch, 7);
  assert.equal(custoMo(data, 'a1'), 2 * 7 + 1 * 5);
});

test('só nos registos já feitos: a ficha fica com o valor antigo e as linhas com o novo', async () => {
  const { data, P } = montar();
  const velho = data.trab.get('t1'), o = { ...velho, custo_hora: 8 };
  const ls = P.linhasAfetadas('trab', velho, o);
  await P.aplicar('trab', velho, o, ls, { onde: 'feitos', desde: '', proprios: true });
  assert.equal(o.custo_hora, 7);
  assert.equal(data.atv.get('a1').trab[0].ch, 8);
  assert.equal(data.atv.get('a2').trab[0].ch, 8);
  assert.equal(data.atv.get('a2').trab[1].ch, 9); // valor diferente escrito na linha: não se mexe
});

test('em ambos, a partir de uma data: antes dessa data fica o valor antigo', async () => {
  const { data, P } = montar();
  const velho = data.trab.get('t1'), o = { ...velho, custo_hora: 8 };
  const ls = P.linhasAfetadas('trab', velho, o);
  await P.aplicar('trab', velho, o, ls, { onde: 'ambos', desde: '2026-02-01', proprios: true });
  data.trab.set('t1', o);
  assert.equal(data.atv.get('a1').trab[0].ch, 7);
  assert.equal(data.atv.get('a2').trab[0].ch, undefined);
  assert.equal(custoMo(data, 'a2'), 3 * 8 + 1 * 9);
});

test('custo pré-definido, operação e máquina também são detetados', () => {
  const { data, P } = montar();
  assert.equal(P.linhasAfetadas('cfg', data.cfg.get('geral'), { id: 'geral', custo_hora: 6 }).length, 1);
  assert.equal(P.linhasAfetadas('oper', data.oper.get('o1'), { ...data.oper.get('o1'), custo_hora: 12 }).length, 2);
  assert.equal(P.linhasAfetadas('maq', data.maq.get('m1'), { ...data.maq.get('m1'), custo_hora: 11 }).length, 1);
});

test('o custo da operação passa à frente do custo do trabalhador', () => {
  const S = { trab: [{ id: 't1', custo_hora: 7 }], oper: [{ id: 'o', nome: 'Poda', custo_hora: 12 }], sub: [], prod: [], maq: [], atv: [] };
  const ix = C.index(S);
  assert.equal(C.chTrab({ t: 't1', h: 1 }, { operacao: 'Poda' }, ix, { custo_hora: 5 }), 12);
  assert.equal(C.chTrab({ t: 't1', h: 1, ch: 3 }, { operacao: 'Poda' }, ix, {}), 3);
  assert.equal(C.valTrab({ t: 't1', h: 0, v: 40 }, { operacao: 'X' }, ix, {}), 40);
});
