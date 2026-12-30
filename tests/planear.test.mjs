// Custos que se repetem, lista de compras, comparar anos, orçamento e azoto. Dados inventados.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const C = require('../calc.js'); globalThis.C = C; require('../fruta.js'); require('../campo.js'); require('../planear.js');
const base = (o) => ({ atv: [], venda: [], doc: [], prod: [], embal: [], setor: [], custo: [], inv: [], fixo: [], orcam: [], rec: [], parc: [], trab: [], maq: [], sub: [{ id: 's1', nome: 'A', parcela: 'Quinta', area_ha: 2, cultura: 'Pereira' }, { id: 's2', nome: 'B', area_ha: 1, cultura: 'Videira' }], compra: [], receita: [], ...o });

test('custos que se repetem: datas certas, também no fim do mês e com data de fim', () => {
  assert.deepEqual(C.fixoDatas({ inicio: '2026-01-31', cada: 'mes' }, '0000-01-01', '2026-04-30'), ['2026-01-31', '2026-02-28', '2026-03-31', '2026-04-30']);
  assert.deepEqual(C.fixoDatas({ inicio: '2024-02-29', cada: 'ano' }, '2025-01-01', '2028-12-31'), ['2025-02-28', '2026-02-28', '2027-02-28', '2028-02-29']);
  assert.deepEqual(C.fixoDatas({ inicio: '2026-01-10', cada: 'tri', fim: '2026-07-10' }, '0000-01-01', '2027-01-01'), ['2026-01-10', '2026-04-10', '2026-07-10']);
  assert.deepEqual(C.fixoDatas({ inicio: '', cada: 'mes' }, '0', '9'), []);
});
test('custos que se repetem: só faltam os que não foram confirmados nem saltados', () => {
  const S = base({ fixo: [{ id: 'f1', desc: 'Renda', valor: 100, inicio: '2026-01-01', cada: 'mes', saltos: ['2026-02-01'] }, { id: 'f2', desc: 'Parado', inicio: '2026-01-01', cada: 'mes', ativo: 'Não' }], custo: [{ id: 'k', fixo: 'f1', fixo_d: '2026-01-01', data: '2026-01-05', valor: 100 }] });
  assert.deepEqual(C.fixosPorConfirmar(S, '2026-04-15').map((x) => x.d), ['2026-03-01', '2026-04-01']); assert.deepEqual(C.fixosProximos(S, '2026-04-15', 60).map((x) => x.d), ['2026-05-01', '2026-06-01']);
  assert.equal(C.fixoAno(S.fixo[0]), 1200); assert.match(C.planearAlertas(S, {}, '2026-04-15', (k) => k === 'fixos')[0].t, /Renda, 2026-03-01/);
});

test('lista de compras: mínimo e recomendações por aplicar, em embalagens inteiras; stock negativo à parte', () => {
  const S = base({ prod: [{ id: 'p1', nome: 'P1', tipo: 'Fitossanitário', unidade: 'L', stock_min: 5, emb_q: 5 }, { id: 'p2', nome: 'P2', tipo: 'Fertilizante', unidade: 'kg' }, { id: 'p3', nome: 'P3', tipo: 'Outro', unidade: 'un' }, { id: 'p4', nome: 'P4', tipo: 'Outro', unidade: 'un', stock_min: 1 }],
    compra: [{ id: 'c1', data: '2026-01-01', prod: 'p1', q: 4, valor: 40, iva: 6, fornecedor: 'X' }, { id: 'c2', data: '2026-01-01', prod: 'p4', q: 9, valor: 9, iva: 23 }], atv: [{ id: 'a', tipo: 'pulverizacao', data: '2026-02-01', subs: ['s1'], prods: [{ p: 'p1', q: 2 }, { p: 'p3', q: 1 }] }],
    rec: [{ id: 'r1', estado: 'Pendente', dados: { prods: [{ p: 'p1', q: 3 }, { p: 'p2', q: 50 }] } }, { id: 'r2', estado: 'Aplicada', dados: { prods: [{ p: 'p2', q: 500 }] } }] });
  const r = C.comprasFalta(S, {}); assert.deepEqual(r.itens.map((x) => [x.p.id, x.falta, x.q, x.n]), [['p1', 6, 10, 2], ['p2', 50, 50, 0]]); assert.deepEqual(r.itens[0].porque, ['rec', 'min']); assert.deepEqual(r.itens[1].porque, ['rec']); assert.equal(r.itens[0].forn, 'X');
  assert.equal(r.itens[0].valor, 100); assert.equal(Math.round(r.itens[0].valor_i), 106); assert.deepEqual(r.negativos.map((x) => x.p.id), ['p3']);
});

const doisAnos = () => base({ sub: [{ id: 's1', nome: 'A', area_ha: 2, cultura: 'Pereira' }], atv: [{ id: 'c1', tipo: 'colheita', data: '2025-08-10', fruta: 'Pera', kg: 20000, lote: 'L25', subs: ['s1'] }, { id: 'c2', tipo: 'colheita', data: '2026-08-10', fruta: 'Pera', kg: 40000, lote: 'L26', subs: ['s1'] }],
  venda: [{ id: 'v1', data: '2025-08-12', fruta: 'Pera', kg: 20000, valor: 8000, iva: 6, lote: 'L25' }, { id: 'v2', data: '2026-08-12', fruta: 'Pera', kg: 40000, valor: 20000, iva: 6, lote: 'L26' }],
  custo: [{ id: 'k1', data: '2025-03-01', cat: 'Serviços', valor: 1000, iva: 0, subs: ['s1'] }, { id: 'k2', data: '2025-11-01', cat: 'Serviços', valor: 2000, iva: 0, subs: ['s1'] }, { id: 'k3', data: '2026-03-01', cat: 'Outros', valor: 500, iva: 23, subs: [] }] });
test('comparar anos: kg/ha, €/ha e custo por quilo, em ano civil ou em ciclo cultural', () => {
  const S = doisAnos(), r = C.anosComparar(S, {}, [2026, 2025], 'civil', '2026-12-01'), v = r.rows[0].v;
  assert.equal(v[2025].kg_ha, 10000); assert.equal(v[2026].kg_ha, 20000); assert.equal(v[2025].desp_ha, 1500); assert.equal(v[2025].custo_kg, 0.15); assert.equal(v[2026].despesa, 0); assert.ok(Math.abs(r.tot[2026].geral - 615) < 1e-9);
  const c = C.anosComparar(S, {}, [2026, 2025], 'ciclo', '2026-12-01').rows[0].v; assert.equal(c[2025].despesa, 1000); assert.equal(c[2026].despesa, 2000); assert.equal(c[2026].custo_kg, 0.05);
  assert.deepEqual(C.anosCom(S, 'civil', {}), [2026, 2025]); assert.equal(C.varia(20, 10), 100); assert.equal(C.varia(5, 0), null); assert.deepEqual(C.anoPer(2026, 'ciclo', {}, 'x'), { tipo: 'datas', de: '2025-10-01', ate: '2026-09-30', hoje: 'x' });
});
test('orçamento: gasto real por cultura e categoria, custos gerais à parte e aviso a partir de 90 %', () => {
  const S = doisAnos(); S.orcam = [{ id: 'o1', ano: 2025, cultura: 'pereira', sv: 3200, out: 100, receita: 9000 }];
  const o = C.orcamento(S, {}, 2025, '2026-12-01'); assert.equal(o.rows.length, 1); assert.equal(o.rows[0].orc, 3300); assert.equal(o.rows[0].real, 3000); assert.equal(Math.round(o.rows[0].pct), 91); assert.equal(o.rows[0].rec, 8480);
  const p = C.orcamento(S, {}, 2026, '2026-12-01').rows; assert.deepEqual(p.map((x) => x.nome), ['Pereira', C.ORC_GERAL]); assert.equal(Math.round(p[1].real), 615); assert.equal(p[1].pct, null);
  const av = (h) => C.planearAlertas(S, {}, h, (k) => k === 'orcam'); assert.match(av('2025-12-01')[0].t, /91 % do orçamento de 2025/); assert.equal(av('2026-12-01').length, 0);
});

test('azoto: valores da Portaria 259/2012 para cada cultura', () => {
  const v = (c, x) => { const r = C.azotoRef({ cultura: c, variedade: x || '' }); return r && [r.nome, r.prod, r.n, r.max, r.por]; };
  assert.deepEqual(v('Pereira'), ['Pomóideas', 40, 55, 80, 1.5]); assert.deepEqual(v('Ameixeira'), ['Ameixeira', 20, 55, 100, 1.5]); assert.deepEqual(v('Videira'), ['Uva de vinho', 10, 45, 90, 5]); assert.deepEqual(v('Videira', 'Uva de mesa'), ['Uva de mesa', 20, 70, 130, 5]); assert.deepEqual(v('Pessegueiro'), ['Pessegueiro', 30, 80, 120, 2]); assert.equal(v('Viveiro'), null); assert.deepEqual(v('Oliveira'), ['Oliveira', 4, 55, 120, 7]);
});
test('azoto: aplicado, recomendado depois do solo e da água, e máximo', () => {
  const S = base({ sub: [{ id: 's1', nome: 'A', parcela: 'Quinta', area_ha: 2, cultura: 'Pereira', prev_kg_ha: 50000, setor: 'r1' }, { id: 's2', nome: 'B', area_ha: 1, cultura: 'Viveiro' }], parc: [{ id: 'q', nome: 'Quinta', zona_vuln: 'Sim' }], prod: [{ id: 'n', nome: 'N27', tipo: 'Fertilizante', unidade: 'kg', n: 27 }], setor: [{ id: 'r1', caudal_m3h: 10, sistema: 'Gota a gota', subs: ['s1'] }],
    atv: [{ id: 'f', tipo: 'fertilizacao', data: '2026-03-01', subs: ['s1'], prods: [{ p: 'n', q: 400 }] }, { id: 'so', tipo: 'analise', tipo_analise: 'Solo', data: '2025-01-01', subs: ['s1'], an_organic_matter: 2, an_texture: 'Franco-arenosa' }, { id: 'ag', tipo: 'analise', tipo_analise: 'Água', data: '2025-01-01', an_nitrates: 50 }, { id: 'r', tipo: 'rega', data: '2026-07-01', setor: 'r1', subs: ['s1'], horas_rega: 400 }] });
  const z = C.azoto(S, {}, 2026, '2026-12-01'), a = z.rows[0];
  assert.equal(a.apl, 54); assert.equal(a.nec, 70); assert.equal(a.Ns, 17.5); assert.equal(a.tex, 'grosseira'); assert.equal(a.agua, 2000); assert.equal(a.Na, 20.34); assert.equal(a.rec, 32.16); assert.equal(a.estado, 'rec'); assert.equal(z.registo, true); assert.equal(z.zona, 'Sim');
  assert.equal(z.rows[1].estado, 'ref'); S.atv[0].prods[0].q = 700; assert.equal(C.azoto(S, {}, 2026, '2026-12-01').rows[0].estado, 'max'); assert.match(C.planearAlertas(S, {}, '2026-12-01', (k) => k === 'azoto')[0].t, /94,5 kg de azoto por hectare .* máximo de 80/);
  S.sub[0].prev_kg_ha = 90000; assert.equal(C.azoto(S, {}, 2026, '2026-12-01').rows[0].nec, 80, 'nunca passa do máximo');
});
