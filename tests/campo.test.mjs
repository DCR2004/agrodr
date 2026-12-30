// Lote na venda, várias regas, embalagens vazias e colheita prevista. Dados inventados.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const C = require('../calc.js'); globalThis.C = C; require('../fruta.js'); require('../campo.js');
let n = 0;
const col = (data, fruta, kg, o) => ({ id: 'a' + ++n, tipo: 'colheita', data, fruta, kg, subs: ['s1'], ...(o || {}) });
const ven = (data, fruta, kg, o) => ({ id: 'v' + ++n, data, fruta, kg, valor: kg / 2, ...(o || {}) });
const base = (o) => ({ atv: [], venda: [], doc: [], prod: [], embal: [], setor: [], entrega: [], sub: [{ id: 's1', nome: 'A', area_ha: 1, cultura: 'Pereira', variedade: 'Rocha' }, { id: 's2', nome: 'B', area_ha: 1, cultura: 'Pereira', variedade: 'Rocha' }, { id: 's3', nome: 'C', area_ha: 1, cultura: 'Videira' }], compra: [], receita: [], ...o });

test('lote proposto: a colheita mais perto da venda com quilos que cheguem, sem os já vendidos', () => {
  const S = base({ atv: [col('2026-07-08', 'Ameixa', 5000, { lote: 'L1' }), col('2026-07-10', 'Ameixa', 5000, { lote: 'L2' }), col('2026-07-10', 'Pera', 9000, { lote: 'P1' }), col('2026-05-01', 'Ameixa', 5000, { lote: 'L0' })], venda: [ven('2026-07-10', 'ameixa', 4000, { lote: 'L2' })] });
  const r = C.lotesPara(S, { data: '2026-07-11', fruta: 'Ameixa', kg: 3000 }, {});
  assert.deepEqual(r.map((x) => x.lote), ['L1', 'L2']); assert.equal(r[0].disp, 5000); assert.equal(r[1].disp, 1000); assert.equal(r[1].chega, false);
  // ao editar a própria venda, os quilos dela não contam como já vendidos
  assert.equal(C.lotesPara(S, { id: S.venda[0].id, data: '2026-07-10', fruta: 'Ameixa', kg: 4000 }, {})[0].lote, 'L2');
  assert.equal(C.lotesPara(S, { data: '2026-09-11', fruta: 'Ameixa', kg: 3000 }, {}).length, 0);
});
test('colheita sem lote: propõe o nome com a fruta e o dia', () => {
  const S = base({ atv: [col('2026-07-14', 'Pera', 5000), col('2026-07-14', 'Pera', 4000), col('2026-07-15', 'Pera', 100)] });
  const r = C.lotesPara(S, { data: '2026-07-15', fruta: 'Pera', kg: 8800 }, {});
  assert.equal(r[0].lote, 'Pera 2026-07-14'); assert.equal(r[0].sem, true); assert.equal(r[0].kg, 9000); assert.equal(r[0].ids.length, 2);
});
test('vendas sem lote: cada proposta gasta os quilos do lote, por ordem de data', () => {
  const S = base({ atv: [col('2026-07-08', 'Ameixa', 5000, { lote: 'L1' }), col('2026-07-09', 'Ameixa', 5000, { lote: 'L2' })], venda: [ven('2026-07-09', 'Ameixa', 4500), ven('2026-07-10', 'Ameixa', 4500), ven('2026-07-10', 'Uva', 10), ven('2026-07-10', 'Ameixa', 10, { lote: 'X' })] });
  const r = C.lotesFalta(S, {}); assert.equal(r.length, 2); assert.equal(r[0].ops[0].lote, 'L2'); assert.equal(r[1].ops[0].lote, 'L1');
});

const setor = [{ id: 'r1', nome: 'R1', subs: ['s1'], caudal_m3h: 8 }, { id: 'r2', nome: 'R2', subs: ['s2'], emissores: 1000, debito_lh: 2 }];
test('várias regas: uma por setor e por dia, com horas e água', () => {
  const S = base({ setor }), r = C.regasVarias(S, { setores: ['r1', 'r2'], de: '2026-07-01', ate: '2026-07-07', horas: 2, hora: '06:00' });
  assert.equal(r.regs.length, 14); assert.equal(r.dias, 7); assert.equal(r.horas, 28); assert.equal(r.m3, 7 * (16 + 4)); assert.equal(r.erro, '');
  assert.deepEqual(r.regs[0], { tipo: 'rega', data: '2026-07-01', operacao: 'Rega', setor: 'r1', subs: ['s1'], prods: [], trab: [], maq: [], horas_rega: 2, m3: '', hora_ini: '06:00' });
});
test('várias regas: de 3 em 3 dias, só alguns dias da semana, e sem repetir as que já existem', () => {
  const S = base({ setor, atv: [{ id: 'x', tipo: 'rega', data: '2026-07-04', setor: 'r1', subs: ['s1'] }] });
  const a = C.regasVarias(S, { setores: ['r1'], de: '2026-07-01', ate: '2026-07-10', horas: 1, cada: 3 }); assert.deepEqual(a.regs.map((x) => x.data), ['2026-07-01', '2026-07-07', '2026-07-10']); assert.equal(a.repetidas, 1);
  const b = C.regasVarias(S, { subs: ['s2'], de: '2026-07-01', ate: '2026-07-14', horas: 1, semana: [1, 4] }); assert.deepEqual(b.regs.map((x) => x.data), ['2026-07-02', '2026-07-06', '2026-07-09', '2026-07-13']);
});
test('várias regas: diz o que falta e trava os enganos', () => {
  const S = base({ setor }), e = (o) => C.regasVarias(S, { setores: ['r1'], de: '2026-07-01', ate: '2026-07-02', horas: 1, ...o }).erro;
  assert.match(e({ ate: '' }), /primeiro e o último/); assert.match(e({ ate: '2026-06-01' }), /anterior/); assert.match(e({ setores: [] }), /setor/); assert.match(e({ horas: 0 }), /horas/); assert.match(e({ ate: '2036-07-01' }), /mais de 400/); assert.equal(e({}), '');
  assert.deepEqual(C.regasVarias({ ...S, setor: [{ id: 'r9', nome: 'R9', subs: ['s1'] }] }, { setores: ['r9'], de: '2026-07-01', ate: '2026-07-01', horas: 1 }).semCaudal, ['R9']);
});

const prod = [{ id: 'p1', nome: 'F1', tipo: 'Fitossanitário', unidade: 'L', is_dias: 21, emb_q: 5 }, { id: 'p2', nome: 'F2', tipo: 'Fitossanitário', unidade: 'kg' }, { id: 'p3', nome: 'Adubo', tipo: 'Fertilizante', unidade: 'kg' }];
const pul = (data, ps, subs) => ({ id: 't' + ++n, tipo: 'pulverizacao', data, subs: subs || ['s1'], prods: ps.map(([p, q]) => ({ p, q })) });
test('embalagens vazias: só fitofármacos usados depois da última entrega, arredondadas para cima', () => {
  const S = base({ prod, atv: [pul('2025-03-01', [['p1', 5]]), pul('2026-03-01', [['p1', 6], ['p3', 100]]), pul('2026-04-01', [['p1', 6], ['p2', 3]])], entrega: [{ id: 'e1', data: '2025-12-01' }] });
  const v = C.vazias(S, '2026-06-01'); assert.equal(v.ult, '2025-12-01'); assert.deepEqual(v.prods.map((x) => [x.p.id, x.q, x.n]), [['p1', 12, 3], ['p2', 3, null]]); assert.equal(v.n, 3); assert.equal(v.sem, 1);
  assert.equal(C.vazias({ ...S, entrega: [] }, '2026-06-01').ini, '2025-03-01');
  const on = (k) => k === 'vazias'; assert.equal(C.campoAlertas(S, {}, '2026-06-01', on).length, 0); assert.match(C.campoAlertas({ ...S, entrega: [] }, {}, '2026-06-01', on)[0].t, /nenhuma entrega/); assert.match(C.campoAlertas(S, {}, '2026-12-20', on)[0].t, /última entrega foi a 2025-12-01/);
});

test('colheita prevista: a data da ficha; senão a média dos últimos 3 anos; senão a de quem tem a mesma cultura', () => {
  const S = base({ atv: [col('2022-01-01', 'Pera', 1), col('2023-08-10', 'Pera', 1), col('2024-08-20', 'Pera', 1), col('2024-09-01', 'Pera', 1), col('2025-08-15', 'Pera', 1)] });
  assert.deepEqual(C.colheitaPrev(S, 's1', '2026-03-01'), { data: '2026-08-15', de: 'historico', anos: 3 });
  assert.equal(C.colheitaPrev(S, 's2', '2026-03-01').de, 'cultura'); assert.equal(C.colheitaPrev(S, 's3', '2026-03-01'), null);
  S.sub[0].prev_colheita = '2025-07-01'; assert.deepEqual(C.colheitaPrev(S, 's1', '2026-03-01'), { data: '2026-07-01', de: 'ficha', anos: 0 });
  assert.equal(C.colheitaPrev(S, 's1', '2026-07-10').data, '2026-07-10', 'atrasada até 21 dias: pode ser a qualquer momento'); assert.equal(C.colheitaPrev(S, 's1', '2026-09-10').data, '2027-07-01');
});
test('aviso de colheita: só quando o intervalo de segurança passa do início previsto', () => {
  const S = base({ prod, atv: [col('2024-08-15', 'Pera', 1), col('2025-08-15', 'Pera', 1)] });
  assert.equal(C.avisoColheita(S, pul('2026-07-20', [['p1', 1]])).length, 0);
  const x = C.avisoColheita(S, pul('2026-08-01', [['p1', 1], ['p2', 1]], ['s1', 's2'])); assert.equal(x.length, 2); assert.equal(x[0].fim, '2026-08-22'); assert.equal(x[0].dias, 7);
  assert.deepEqual(C.avisoColheitaTxt(x), ['O intervalo de segurança de F1 acaba a 2026-08-22, depois da colheita prevista de A, B (2026-08-15).']);
  // depois de a colheita ter começado, a próxima é a do ano seguinte
  S.atv.push(col('2026-08-14', 'Pera', 1)); assert.equal(C.avisoColheita(S, pul('2026-08-20', [['p1', 1]])).length, 0);
});
test('últimos dias para tratar antes da colheita', () => {
  const S = base({ prod, atv: [col('2025-08-15', 'Pera', 1)] }), r = C.ultimosDias(S, '2026-07-01', 90, prod.slice(0, 2));
  assert.equal(r.length, 2); assert.equal(r[0].faltam, 45); assert.deepEqual(r[0].prods.map((x) => [x.p.id, x.ate]), [['p1', '2026-07-25']]);
});
