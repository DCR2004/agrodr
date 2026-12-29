// Colheita e vendas da fruta: ano da colheita, diferenças, pistas, acertos e avisos. Dados inventados.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const C = require('../calc.js'); globalThis.C = C; require('../fruta.js');
let n = 0;
const col = (data, fruta, kg, o) => ({ id: 'a' + ++n, tipo: 'colheita', data, fruta, kg, subs: ['s1'], ...(o || {}) });
const ven = (data, fruta, kg, o) => ({ id: 'v' + ++n, data, fruta, kg, valor: kg / 2, ...(o || {}) });
const base = (o) => ({ atv: [], venda: [], doc: [], prod: [], embal: [], acerto: [], sub: [{ id: 's1', nome: 'A', area_ha: 1 }, { id: 's2', nome: 'B', area_ha: 1 }], compra: [], receita: [], ...o });
const um = (S, ano, f) => C.frutaAnos(S, {}).find((y) => y.ano === ano).frutas.find((x) => x.k === C.frutaK(f));

test('colhido igual ao vendido está certo; uma pequena diferença de balança também', () => {
  const S = base({ atv: [col('2025-07-10', 'Ameixa', 28933)], venda: [ven('2025-07-11', 'Ameixa', 28935)] });
  const x = um(S, 2025, 'ameixa'); assert.equal(x.dif, -2); assert.equal(x.estado, 'Certo');
  assert.equal(C.frutaAlertas(S, {}, '2026-06-01').length, 0);
});
test('a fruta vendida na primavera conta na colheita do ano anterior; com colheita nova, na do próprio ano', () => {
  const S = base({ atv: [col('2024-08-20', 'Pêra', 1000), col('2025-08-20', 'Pera', 2000)], venda: [ven('2025-03-01', 'Pera', 600), ven('2025-08-10', 'pêra', 500), ven('2025-10-01', 'Pêra', 1500)] });
  assert.equal(um(S, 2024, 'Pera').vendido, 600); assert.equal(um(S, 2024, 'Pera').dif, 400); assert.equal(um(S, 2025, 'Pera').vendido, 2000);
});
test('sem colheita no ano nem no anterior, a venda fica no seu ano e aparece a mais', () => {
  const x = um(base({ atv: [col('2022-08-20', 'Uva', 1000)], venda: [ven('2025-09-01', 'Uva', 300)] }), 2025, 'uva');
  assert.equal(x.colhido, 0); assert.equal(x.estado, 'Vendido a mais');
});
test('uma venda com lote conta no ano da colheita desse lote', () => {
  const S = base({ atv: [col('2024-09-01', 'Uva', 1000, { lote: 'L24' }), col('2025-09-01', 'Uva', 500, { lote: 'L25' })], venda: [ven('2025-10-01', 'Uva', 400, { lote: 'L24' })] });
  assert.equal(um(S, 2024, 'uva').vendido, 400); assert.equal(um(S, 2025, 'uva').vendido, 0);
});
test('as embalagens não são fruta vendida; as guias por faturar já saíram do armazém', () => {
  const S = base({ atv: [col('2026-07-01', 'Ameixa', 1000)], venda: [ven('2026-07-02', 'Palotes', 60, { valor: 0 })], doc: [{ id: 'g', mov: 'Saída', tipo_doc: 'Guia de remessa', data: '2026-07-02', linhas: [{ fruta: 'Ameixa', quantidade: 1000, unidade: 'kg' }] }] });
  const y = C.frutaAnos(S, {})[0]; assert.equal(y.frutas.length, 1); assert.equal(y.frutas[0].faturar, 1000); assert.equal(y.frutas[0].estado, 'Certo');
});
test('vendido a mais: aponta o documento repetido e o primeiro dia em que faltou colheita', () => {
  const S = base({ atv: [col('2026-07-14', 'Pêra', 5000), col('2026-07-15', 'Pêra', 4000), col('2026-08-01', 'Pêra', 9000)], venda: [ven('2026-07-15', 'Pêra', 9000, { doc: 'FT 1' }), ven('2026-07-16', 'Pêra', 8000, { doc: 'FT 2' }), ven('2026-08-02', 'Pêra', 5000, { doc: 'FT 3' }), ven('2026-08-02', 'Pêra', 4000, { doc: 'ft-3' })] });
  const x = um(S, 2026, 'pera'); assert.equal(x.dif, -8000); assert.equal(x.estado, 'Vendido a mais');
  assert.deepEqual(x.causas.dia, { data: '2026-07-16', vendido: 17000, colhido: 9000 }); assert.equal(x.causas.docs.length, 1); assert.equal(x.causas.docs[0].vs.length, 2);
  const a = C.frutaAlertas(S, {}, '2026-08-03'); assert.equal(a.length, 1); assert.match(a[0].t, /Pêra: vendidos mais 8.?000 kg/); assert.equal(a[0].ir, '#vendas');
});
test('por fechar: avisa só depois do prazo e uma vez por ano; o acerto fecha a campanha', () => {
  const S = base({ atv: [col('2024-07-10', 'Ameixa', 9000), col('2024-09-10', 'Uva', 1000)] });
  assert.equal(C.frutaAlertas(S, {}, '2024-10-01').length, 0);
  const a = C.frutaAlertas(S, {}, '2025-03-01'); assert.equal(a.length, 1); assert.match(a[0].t, /2024 por fechar: 10.?000 kg/);
  S.acerto = [{ id: 'x', ano: 2024, fruta: 'ameixa', kg: 9000, sentido: 'Saída', motivo: 'Perda ou refugo' }, { id: 'z', ano: '2024', fruta: 'Uva', kg: 1000, sentido: 'Saída', motivo: 'Oferta' }];
  assert.equal(um(S, 2024, 'Ameixa').estado, 'Fechado'); assert.equal(C.frutaAlertas(S, {}, '2025-03-01').length, 0);
  assert.deepEqual(C.remessas(S).armazem.map((q) => q.saldo), [0, 0]);
});
test('um acerto de entrada explica a fruta vendida a mais; uma venda registada depois do fecho volta a avisar', () => {
  const S = base({ atv: [col('2025-07-10', 'Ameixa', 1000)], venda: [ven('2025-07-11', 'Ameixa', 1500)], acerto: [{ id: 'e', ano: 2025, fruta: 'Ameixa', kg: 500, sentido: 'Entrada' }] });
  assert.equal(um(S, 2025, 'ameixa').estado, 'Fechado');
  const T = base({ atv: [col('2024-07-10', 'Ameixa', 1000)], venda: [ven('2024-07-20', 'Ameixa', 1000)], acerto: [{ id: 'q', ano: 2024, fruta: 'Ameixa', kg: 1000, sentido: 'Saída' }] });
  const x = um(T, 2024, 'ameixa'); assert.equal(x.estado, 'Vendido a mais'); assert.equal(x.causas.acerto, 1000);
});
test('a rentabilidade deixa de assinalar os quilos com destino; com uma localização, só a parte dela', () => {
  const S = base({ atv: [col('2024-07-10', 'Ameixa', 1000), col('2024-07-11', 'Ameixa', 3000, { subs: ['s2'] })] });
  const tudo = { tipo: 'tudo', de: '', ate: '' }, sv = (X) => C.receitas(X, tudo, {}, C.index(X)).semVenda;
  assert.equal(sv(S).kg, 4000);
  S.acerto = [{ id: 'x', ano: 2024, fruta: 'Ameixa', kg: 2000, sentido: 'Saída' }]; assert.equal(sv(S).kg, 2000); assert.deepEqual(sv(S).anos, [2024]);
  assert.equal(C.filtrarLoc(S, ['s1'], {}).acerto[0].kg, 500);
  S.acerto[0].kg = 4000; assert.deepEqual(sv(S), { kg: 0, anos: [] });
});
test('colheitas sem fruta ou sem quilos ficam assinaladas', () => {
  const y = C.frutaAnos(base({ atv: [col('2024-06-26', '', 0), col('2024-07-01', 'Uva', '')] }), {})[0];
  assert.equal(y.semFruta.length, 1); assert.equal(y.semKg.length, 1); assert.equal(y.frutas.length, 0); assert.equal(y.aberto, false);
});
test('a diferença aceite muda nas definições', () => {
  const S = base({ atv: [col('2025-07-10', 'Ameixa', 10000)], venda: [ven('2025-07-11', 'Ameixa', 10300)] });
  assert.equal(um(S, 2025, 'ameixa').estado, 'Vendido a mais');
  assert.equal(C.frutaAnos(S, { fruta_tol: 5 })[0].frutas[0].estado, 'Certo');
});
