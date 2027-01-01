// Dados por completar, previsto de vários anos e limite de aplicações por ciclo cultural. Dados inventados.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const C = require('../calc.js'); globalThis.C = C; require('../campo.js'); require('../completar.js'); const REL = require('../relatorios.js');
const SUB = [{ id: 's1', nome: 'A', parcela: 'Quinta', area_ha: 2, cultura: 'Pereira' }, { id: 's2', nome: 'B', parcela: 'Quinta', area_ha: 1, cultura: 'Pereira' }];
const base = (o) => ({ atv: [], venda: [], compra: [], doc: [], prod: [], embal: [], setor: [], custo: [], inv: [], fixo: [], orcam: [], rec: [], parc: [], trab: [], maq: [], ent: [], tanque: [], acerto: [], sub: SUB, ...o });
const mapa = (gs) => Object.fromEntries(gs.map((g) => [g.k, g.itens.map((x) => x.id)]));

test('registos que precisam de subparcela: a tarefa, a água analisada, o setor de rega e o tanque não precisam', () => {
  for (const t of C.COM_SUB) assert.equal(C.semSub({ tipo: t, subs: ['s1'] }), false, t);
  for (const t of ['pulverizacao', 'operacao', 'colheita', 'observacao', 'rega', 'analise']) assert.equal(C.semSub({ tipo: t }), true, t);
  assert.equal(C.semSub({ tipo: 'tarefa' }), false); assert.equal(C.semSub({ tipo: 'rega', setor: 'x' }), false); assert.equal(C.semSub({ tipo: 'rega', operacao: C.OP_TANQUE }), false);
  assert.equal(C.semSub({ tipo: 'analise', tipo_analise: 'Água' }), false); assert.equal(C.semSub(null), false);
  assert.equal(C.semProd({ tipo: 'fertilizacao', prods: [{ q: 3 }] }), true); assert.equal(C.semProd({ tipo: 'fertilizacao', prods: [{ p: 'p1' }] }), false); assert.equal(C.semProd({ tipo: 'operacao' }), false);
});

test('dados por completar: só entra o que falta mesmo', () => {
  const S = base({
    prod: [{ id: 'p1', nome: 'Com preço', tipo: 'Fertilizante', unidade: 'kg', preco_ref: 2 }, { id: 'p2', nome: 'Sem preço', tipo: 'Fertilizante', unidade: 'kg' }, { id: 'p3', nome: 'Por usar', tipo: 'Fertilizante', unidade: 'kg' }, { id: 'p4', nome: 'Sem ficha' }],
    trab: [{ id: 't1', nome: 'T1', custo_hora: 8 }, { id: 't2', nome: 'T2' }], maq: [{ id: 'm1', nome: 'M1' }],
    atv: [
      { id: 'a1', tipo: 'fertilizacao', data: '2026-03-01', subs: ['s1'], prods: [{ p: 'p1', q: 10 }, { p: 'p2', q: 5 }], trab: [{ t: 't1', h: 2 }, { t: 't2', h: 2 }], maq: [{ m: 'm1', h: 0 }] },
      { id: 'a2', tipo: 'operacao', operacao: 'Poda', data: '2026-04-01', trab: [{ t: 't1', h: 2 }] }, { id: 'a3', tipo: 'tarefa', data: '2026-04-02', trab: [{ t: 't1', h: 1 }] },
      { id: 'a4', tipo: 'pulverizacao', data: '2026-05-01', subs: ['s1'] }, { id: 'a5', tipo: 'colheita', data: '2026-08-01', subs: ['s1'] }, { id: 'a6', tipo: 'colheita', data: '2026-08-02', subs: ['s1'], kg: 100, lote: 'L1', trab: [{ t: 't1', h: 3 }] },
      { id: 'a7', tipo: 'pulverizacao', data: '2020-05-01', prods: [{ p: 'p2', q: 1 }], trab: [{ t: 't1', h: 1 }] }],
    venda: [{ id: 'v1', data: '2026-09-01', fruta: 'Pera', kg: 50, valor: 0, cliente: 'Cliente X' }, { id: 'v2', data: '2026-09-02', fruta: 'Pera', kg: 50, valor: 20, cliente: 'Cliente X' }],
    compra: [{ id: 'c1', data: '2026-02-01', prod: 'p1', q: 5, valor: 0 }], doc: [{ id: 'd1', data: '2026-02-01', codigo: '1' }, { id: 'd2', data: '2026-02-01', codigo: '2', entidade: 'Cliente X' }], ent: [{ id: 'e1', nome: 'Cliente X' }, { id: 'e2', nome: 'Sem uso' }],
  });
  const t = mapa(C.porCompletar(S, {}, { pt: true }));
  assert.deepEqual(t.prod_preco, ['p2']); assert.deepEqual(t.trab_custo, ['t2']); assert.deepEqual(t.sem_horas, ['a1']); assert.deepEqual(t.sem_sub, ['a2', 'a7']); assert.deepEqual(t.sem_prod, ['a4']);
  assert.deepEqual(t.trat_gente, ['a4']); assert.deepEqual(t.colh_kg, ['a5']); assert.deepEqual(t.colh_gente, ['a5']); assert.deepEqual(t.colh_lote, ['a5']); assert.deepEqual(t.venda_valor, ['v1']); assert.deepEqual(t.compra_valor, ['c1']);
  assert.deepEqual(t.doc_ent, ['d1']); assert.deepEqual(t.prod_ficha, ['p4']); assert.deepEqual(t.sub_parc, ['s1', 's2']); assert.deepEqual(t.ent_nif, ['e1'], 'só as entidades usadas');
  const u = mapa(C.porCompletar(S, {}, { per: C.periodo('12m', '2026-12-31') })); assert.deepEqual(u.sem_sub, ['a2'], 'fora das datas escolhidas'); assert.equal(u.sub_parc, undefined, 'o parcelário só existe em Portugal');
  const v = mapa(C.porCompletar(S, {}, { ve: (col) => col !== 'compra' && col !== 'trab' })); assert.ok(!v.prod_preco && !v.trab_custo && !v.compra_valor, 'quem não vê as compras nem as pessoas não recebe esses grupos');
  assert.deepEqual(C.porCompletar(base({ sub: [] }), {}, { pt: true }), []);
});

test('rentabilidade: o previsto da ficha é de um ano e conta uma vez por cada ano com colheita', () => {
  const S = base({ sub: [{ ...SUB[0], prev_kg_ha: 1000, prev_preco: 0.5 }], atv: [{ id: 'a', tipo: 'colheita', data: '2024-08-01', subs: ['s1'], kg: 1500 }, { id: 'b', tipo: 'colheita', data: '2025-08-01', subs: ['s1'], kg: 1700 }, { id: 'c', tipo: 'operacao', data: '2023-08-01', subs: ['s1'] }] });
  const r = C.rentab(S, C.periodo('tudo', '2026-01-01'), {}); assert.equal(r.prev_anos, 2); assert.equal(r.prev_kg, 4000); assert.equal(r.prev_rec, 2000);
  const um = C.rentab(S, { de: '2025-01-01', ate: '2025-12-31' }, {}); assert.equal(um.prev_anos, 1); assert.equal(um.prev_kg, 2000); assert.equal(C.rentab(S, { de: '2022-01-01', ate: '2022-12-31' }, {}).prev_kg, 2000, 'sem colheitas: o previsto de um ano');
});

test('tratamentos: o máximo é por ciclo cultural, não pelo total das datas', () => {
  const p = { id: 'p1', nome: 'Cobre X', tipo: 'Fitossanitário', unidade: 'kg', substancia: 'cobre', max_apl: 2, is_dias: 7 }, at = (id, data, q) => ({ id, tipo: 'pulverizacao', data, subs: ['s1'], prods: [{ p: 'p1', q: q || 1 }] });
  const faz = (atv, per) => REL.gerar('fitossanidade', base({ prod: [p], atv }), {}, per || C.periodo('tudo', '2026-12-31'), '2026-12-31', {}).secoes[0];
  const a = faz([at('1', '2025-03-01'), at('2', '2025-04-01'), at('3', '2026-03-01'), at('4', '2026-04-01')]); assert.deepEqual(a.rows[0].slice(0, 6), ['A', 'cobre', 'Cobre X', 4, 2, 2]); assert.equal(a.rows[0][8], 'Pode colher', '2 em cada ciclo não passa o máximo');
  const b = faz([at('1', '2026-03-01'), at('2', '2026-04-01'), at('3', '2026-05-01')]); assert.match(b.rows[0][8], /Acima do máximo/);
  const c = faz([at('1', '2026-03-01'), at('2', '2026-03-01'), at('3', '2026-05-01')]); assert.equal(c.rows[0][4], 2, 'dois registos no mesmo dia são uma aplicação');
  const d = faz([at('1', '2026-03-01'), at('2', '2026-04-01'), at('3', '2026-05-01')], { de: '2026-05-01', ate: '2026-05-31' }); assert.equal(d.rows[0][3], 1); assert.equal(d.rows[0][4], 3, 'conta o ciclo inteiro, mesmo fora das datas'); assert.match(d.rows[0][8], /Acima do máximo/);
});
