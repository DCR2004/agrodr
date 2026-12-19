// Testes dos cálculos do AgroGestor: node --test tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';

const require = createRequire(import.meta.url);
const C = require('../calc.js');
const cfg = { camp_inicio: '10-01', custo_hora: 7.5, janela_dias: 10, reparticao: 'nao', invest_modo: 'amortizar' };
const HOJE = '2026-12-15';
const exemplo = () => ({ ...C.exemplo(HOJE), cfg: [] });
const perto = (a, b, tol = 0.01) => assert.ok(Math.abs(a - b) <= tol, `${a} ≠ ${b}`);

test('campanha agrícola de outubro a outubro', () => {
  assert.equal(C.camp('2026-09-30', cfg), 2025);
  assert.equal(C.camp('2026-10-01', cfg), 2026);
  assert.ok(C.inCamp('2026-03-01', 2025, cfg));
  assert.ok(!C.inCamp('2026-10-01', 2025, cfg));
});

test('custo de uma atividade: horas, máquinas e produtos ao preço médio', () => {
  const S = exemplo(); const ix = C.index(S), st = C.stock(S);
  const a = S.atv.find((x) => x.id === 'ex-a2');
  const k = C.custoAtv(a, ix, st, cfg);
  perto(k.mo, 3 * 8);
  perto(k.eq, 3 * 12 + 3 * 4);
  perto(k.pr, 4 * 9.5);
  perto(k.total, 24 + 48 + 38);
});

test('stock desce com cada aplicação', () => {
  const st = C.stock(exemplo());
  perto(st['ex-p1'].stock, 10 - 4 - 3);
  perto(st['ex-p3'].stock, 600 - 450 - 60); // adubação e fertirrega
});

test('receita atribuída por lote e por janela de preço', () => {
  const S = exemplo(); const r = C.rentab(S, 2025, cfg);
  const norte = r.rows.find((x) => x.id === 'ex-s1'), sul = r.rows.find((x) => x.id === 'ex-s2');
  perto(sul.receita, 9310); // ligada pelo lote
  perto(norte.receita, 19780); // venda da mesma fruta 2 dias depois da colheita
  perto(r.receitaVendas, 9310 + 19780 + 2520);
  perto(r.outrasTotal, 900);
  perto(r.semColheita, 0);
});

test('resultado da exploração = receita total − despesa total', () => {
  const r = C.rentab(exemplo(), 2025, cfg);
  perto(r.resultado, r.receitaTotal - r.despesaTotal);
  const somaSub = r.rows.reduce((t, x) => t + x.resultado, 0);
  perto(somaSub - r.geralTot + r.outrasGeral, r.resultado, 0.05);
});

test('custos gerais repartidos por área somam o mesmo', () => {
  const a = C.rentab(exemplo(), 2025, cfg), b = C.rentab(exemplo(), 2025, { ...cfg, reparticao: 'area' });
  perto(a.despesaTotal, b.despesaTotal);
  perto(b.rows.reduce((t, x) => t + x.rep, 0), a.geralTot);
});

test('amortização pela vida útil ou por inteiro', () => {
  const inv = { data: '2025-10-20', valor: 2450, vida: 10, residual: 0 };
  perto(C.amortizacao(inv, 2025, cfg), 245);
  perto(C.amortizacao(inv, 2034, cfg), 245);
  perto(C.amortizacao(inv, 2035, cfg), 0);
  perto(C.amortizacao(inv, 2025, { ...cfg, invest_modo: 'total' }), 2450);
});

test('alertas: intervalo de segurança, validade e colheita dentro do IS', () => {
  const S = exemplo();
  let al = C.alertas(S, cfg, HOJE, null);
  assert.ok(al.some((a) => /Intervalo de segurança de Cobre/.test(a.t)));
  assert.ok(al.some((a) => /validade/.test(a.t)));
  S.atv.push({ id: 'x', tipo: 'colheita', data: C.addDays(HOJE, -1), subs: ['ex-s1'], fruta: 'Pêra', kg: 10 });
  al = C.alertas(S, cfg, HOJE, null);
  assert.ok(al.some((a) => a.n === 'erro' && /dentro do intervalo de segurança/.test(a.t)));
});

test('alertas: dose acima do máximo e stock negativo', () => {
  const S = exemplo();
  S.atv.push({ id: 'y', tipo: 'pulverizacao', data: '2026-11-01', subs: ['ex-s4'], prods: [{ p: 'ex-p2', q: 2 }] });
  const al = C.alertas(S, cfg, HOJE, null);
  assert.ok(al.some((a) => /acima da dose máxima/.test(a.t)));
  assert.ok(al.some((a) => /stock negativo/.test(a.t)));
});

test('janelas de pulverização e necessidade de rega', () => {
  const m = { dias: [{ data: '2026-12-16', tmin: 4, tmax: 14, chuva_mm: 0, vento_kmh: 8, et0: 1 }, { data: '2026-12-17', tmin: -1, tmax: 10, chuva_mm: 6, vento_kmh: 25, et0: 0.5 }] };
  const j = C.janelas(m, { vento_max: 15, temp_max: 28 });
  assert.equal(j[0].ok, true);
  assert.deepEqual(j[1].motivos, ['chuva', 'vento']);
  const r = C.rega(exemplo(), m, HOJE).find((x) => x.id === 'ex-s1');
  perto(r.mm, Math.max(0, 1.5 * 0.95 - 0.8 * 6));
  assert.ok(C.alertas(exemplo(), cfg, HOJE, m).some((a) => /geada/.test(a.t)));
});

test('importação da extração do Wisecrop (ficheiro sintético)', () => {
  const W = JSON.parse(readFileSync(new URL('./fixtures/wisecrop-exemplo.json', import.meta.url)));
  const L = C.fromRelatorio(W);
  assert.equal(L.sub.length, 3);
  const g = L.atv.find((a) => a.id === 'wc-colh-900');
  assert.equal(g.subs.length, 2); // colheita registada num grupo
  assert.equal(L.venda.length, 2); // só vendas de fruta
  assert.ok(!L.custo.some((c) => c.cat === 'Equipamentos' && !c.subs.length)); // alfaias passam a investimento
  assert.equal(L.inv.length, 1);
  const S = { ...L, cfg: [] };
  const r = C.rentab(S, 2025, cfg);
  perto(r.receitaVendas, 1000 + 450);
  perto(r.despesaTotal, 300 + 200 + 50 + 3000 / 10);
});

test('datas escolhidas pelo operador em vez de campanhas', () => {
  const h = '2026-12-17';
  const tudo = C.periodo('tudo', h);
  assert.equal(C.label(tudo), 'em todo o período');
  assert.ok(C.inCamp('1999-05-01', tudo) && C.inCamp('2030-01-01', tudo));
  const ano = C.periodo('ano', h);
  assert.deepEqual([ano.de, ano.ate], ['2026-01-01', '']);
  assert.ok(C.inCamp('2026-01-01', ano) && !C.inCamp('2025-12-31', ano));
  const m = C.periodo('datas', h, '2026-03-01', '2026-03-31');
  assert.equal(C.label(m), 'de 01-03-2026 a 31-03-2026');
  assert.ok(C.inCamp('2026-03-31', m) && !C.inCamp('2026-04-01', m));
  assert.deepEqual(C.range(m), ['2026-03-01', '2026-04-01']);
  assert.deepEqual(C.limites(tudo, { atv: [{ data: '2024-02-03' }] }, h), ['2024-02-03', h]);
  // amortização: a parte anual que cabe no período
  const inv = { data: '2025-01-01', valor: 1000, vida: 10 };
  assert.equal(C.amortizacao(inv, C.periodo('ano_ant', h)), 100);
  perto(C.amortizacao({ ...inv, data: '2025-07-02' }, C.periodo('ano_ant', h)), 50.14); // 183 dias
  assert.equal(C.amortizacao(inv, C.periodo('datas', h, '2010-01-01', '2010-12-31')), 0);
  assert.equal(C.amortizacao(inv, C.periodo('datas', h, '2025-01-01', '2040-12-31')), 1000);
});

test('produto gasto ao preço da última compra feita até à data da aplicação', () => {
  const S = { prod: [{ id: 'p', nome: 'P', preco_ref: 1 }], compra: [{ prod: 'p', data: '2026-01-10', q: 10, valor: 100 }, { prod: 'p', data: '2026-03-01', q: 10, valor: 150 }], atv: [], trab: [], maq: [], sub: [] };
  const ix = C.index(S), st = C.stock(S);
  perto(C.custoAtv({ data: '2026-02-01', prods: [{ p: 'p', q: 2 }] }, ix, st, cfg).pr, 20);
  perto(C.custoAtv({ data: '2026-04-01', prods: [{ p: 'p', q: 2 }] }, ix, st, cfg).pr, 30);
  perto(C.custoAtv({ data: '2025-12-01', prods: [{ p: 'p', q: 2 }] }, ix, st, cfg).pr, 20);
  perto(C.custoAtv({ data: '2026-04-01', prods: [{ p: 'p', q: 2 }] }, ix, st, { ...cfg, preco_prod: 'medio' }).pr, 25);
});

test('alertas: fertirrega do RegaDR sem litros pede os litros até serem indicados', () => {
  const atv = { id: 'f1', tipo: 'fertilizacao', data: '2026-12-18', subs: [], regadr: { litros_pendentes: true, setor: 'Setor 1', deposito: 'Depósito 2' } };
  const al = C.alertas({ atv: [atv], sub: [], prod: [], compra: [], venda: [], tarefa: [], maq: [], rec: [] }, {}, '2026-12-19');
  assert.ok(al.some((x) => /Fertirrega sem litros/.test(x.t) && x.edit && x.edit.id === 'f1'));
  const al2 = C.alertas({ atv: [{ ...atv, litros_sol: 30 }], sub: [], prod: [], compra: [], venda: [], tarefa: [], maq: [], rec: [] }, {}, '2026-12-19');
  assert.ok(!al2.some((x) => /Fertirrega sem litros/.test(x.t)));
});
