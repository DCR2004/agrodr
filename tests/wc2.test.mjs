// Testes da segunda versão da importação completa (dados inventados com a estrutura da extração).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const C = require('../calc.js'); globalThis.C = C;
const W = require('../agrodr-wc.js'); globalThis.WCI = W;
require('../agrodr-wc2.js');
const X = {
  versao: 'agrodr-wisecrop-2', labels: {},
  config: {
    farm: [{ id: '1', f: { name: 'Quinta Teste' }, t: {} }],
    field: [{ id: '10', f: { name: 'Várzea', area: '1.2' }, t: {} }],
    crop: [{ id: '20', f: { name: 'Pereiras A', field: '10', area: '1.0', plant: '5' }, t: { field: 'Várzea (1.2ha)', plant: 'Pereira' } }],
    worker: [{ id: '40', f: { name: 'João', cost_per_hour: '7', color: '#ff0000', phone_0: '910000000' }, t: {} }, { id: '41', f: { name: 'Rui', cost_per_hour: '6' }, t: {} }],
    equipment: [{ id: '50', f: { name: 'Trator Azul', type: 'tractor', manufacturer: 'Marca', model: 'T5', license_plate: 'AA-00-AA', fuel_cost: '1.2', work_hours_per_year: '500' }, t: { type: 'Trator', fuel_type: 'Gasóleo agrícola' } }],
    implement: [{ id: '51', f: { name: 'Pulverizador 600L', cost: '2450', amortization_years: '10' }, t: { type: 'Pulverizador' } }],
    operation: [{ id: '60', f: { name: 'Ripar', color: '#00ff00', visible: true }, t: { type: 'Operação geral' } }],
    justification: [{ id: '61', f: { name: 'Doença' }, t: {} }],
    break_motive: [{ id: '62', f: { name: 'Almoço' }, t: {} }],
    package_type: [{ id: '63', f: { name: 'Palote', capacity: '300' }, t: { unit: 'kg' } }],
  },
  atividades: {
    pulverization: [{ id: '100', f: { crops: ['20'], start_date: '2026-05-10 09:00:00', end_date: '2026-05-10 11:00:00', worked_area: '1.0' }, t: { operation: 'Pulverização' },
      linhas: { 'labor_log-0-id': '700', 'labor_log-0-workers': ['40', '41'], 'labor_log-0-duration_minutes': '120', 'labor_log-0-break_minutes': '0', 'labor_log-0-start_date': '2026-05-10 09:00:00', 'labor_log-0-end_date': '2026-05-10 11:00:00', 'labor_log-0-total_cost': '0.0',
        'equipment_usage_log-0-id': '710', 'equipment_usage_log-0-equipment': '50', 'equipment_usage_log-0-implement': '51', 'equipment_usage_log-0-duration_minutes': '120', 'equipment_usage_log-0-start_date': '2026-05-10 09:00:00',
        'product_log-0-productlog_ptr': '720', 'product_log-0-product_name': 'CAPTANA X', 'product_log-0-quantity': '2', 'product_log-0-value': '0.0' },
      linhas_t: { 'labor_log-0-workers': ['João', 'Rui'], 'product_log-0-unit': 'kg' } }],
  },
  docs: [{ id: '201', tipo: 'document_input', f: { ref: 'FC 9', date: '2026-04-01 10:00:00', product_log_type: 'purchase', value: '50', 'form-0-id': '730', 'form-0-product_name': 'CAPTANA X', 'form-0-quantity': '5', 'form-0-value': '50', 'form-0-type': 'purchase' }, t: { entity: 'Agro Lda', 'form-0-unit': 'kg' } }],
  listas: {
    custos: [
      { id: '300', a: { obj_id: '700' }, c: ['', '€', 'Detalhes Pulverização Mão de Obra', '2026-05-10 09:00', '', '14.00 €', 'Pereiras A', 'João', '-'] },
      { id: '301', a: { obj_id: '700' }, c: ['', '€', 'Detalhes Pulverização Mão de Obra', '2026-05-10 09:00', '', '12.00 €', 'Pereiras A', 'Rui', '-'] },
      { id: '302', a: { obj_id: '710' }, c: ['', '€', 'Detalhes Pulverização Equipamentos', '2026-05-10 09:00', '', '20.00 €', 'Pereiras A', 'Trator Azul', '-'] },
      { id: '303', a: { obj_id: '710' }, c: ['', '€', 'Detalhes Pulverização Equipamentos', '2026-05-10 09:00', '', '6.00 €', 'Pereiras A', 'Pulverizador 600L', '-'] },
      { id: '304', a: { obj_id: '720' }, c: ['', '€', 'Detalhes Fitossanitário / Pulverização Produtos', '2026-05-10 09:00', '', '20.00 €', 'Pereiras A', 'CAPTANA X', '-'] },
      { id: '305', a: { obj_id: '800' }, c: ['', '€', 'Detalhes Ripar Mão de Obra', '2026-06-01 08:00', '', '7.00 €', 'Pereiras A', 'João', '-'] },
      { id: '306', a: { obj_id: '800' }, c: ['', '€', 'Detalhes Ripar Equipamentos', '2026-06-01 08:00', '', '10.00 €', 'Pereiras A', 'Trator Azul', '-'] },
      { id: '307', a: { obj_id: '999' }, c: ['', '€', 'Detalhes Outros custos Outros', '2026-06-02 08:00', '', '33.00 €', '', 'Seguro', '-'] },
      { id: '308', a: { obj_id: '901' }, c: ['', '€', 'Detalhes Combustível Produtos', '2026-06-03 08:00', '', '12.00 €', '', 'Gasóleo agrícola', '-'] },
    ],
    tarefas: [{ id: '800', a: { source: 'tractors' }, c: ['', 'Detalhes 2026-06-0108:00 - 09:00', '01h00 | 01h00', 'João', 'Ripar', 'Pereiras A (01h00) Divisão por Área', 'Trator Azul', '1.00 ha'] }],
    inv_movimentos: [{ id: '901', a: { type: 'product_output_log' }, c: [] }, { id: '902', a: { type: 'product_input_log' }, c: [] }],
    stock: [{ id: 's1', c: ['CAPTANA X', '', '3', '10'] }, { id: 's2', c: ['Gasóleo agrícola', '', '90', '1.2'] }],
  },
  forms: { inv_movimentos: [
    { id: '901', f: { type: 'refueling', product_name: 'Gasóleo agrícola', quantity: '-10', unit: 'L', value: '12', date: '2026-06-03 08:00:00' }, t: {} },
    { id: '902', f: { type: 'stock_adjustment', product_name: 'Gasóleo agrícola', quantity: '100', unit: 'L', value: '120', date: '2026-01-01 08:00:00' }, t: {} },
  ] },
};
test('custos ficam nas linhas dos registos e não se repetem', () => {
  const E = { custo: [{ id: 'wc-custo-300' }, { id: 'wc-custo-307' }] };
  const r = W.converter(X, E), L = r.lotes;
  const a = L.atv.find((x) => x.id === 'wc-atv-pulverization-100');
  assert.equal(a.wc_custos, undefined);
  assert.deepEqual(a.trab.map((t) => [t.t, t.h, t.ch]), [['wc-trab-40', 2, 7], ['wc-trab-41', 2, 6]]);
  assert.deepEqual(a.maq.map((m) => [m.m, m.ch]), [['wc-maq-50', 10], ['wc-alf-51', 3]]);
  assert.equal(a.prods[0].pu, 10);
  assert.deepEqual(L.custo.map((c) => c.id).sort(), ['wc-custo-307', 'wc-custo-308']);
  assert.ok(r.apagar.custo.includes('wc-custo-300'));
  const t = L.atv.find((x) => x.id === 'wc-atv-trator-800');
  assert.equal(t.operacao, 'Ripar'); assert.deepEqual(t.subs, ['wc-sub-20']); assert.equal(t.trab[0].ch, 7); assert.equal(t.maq[0].ch, 10);
});
test('fichas novas e movimentos manuais', () => {
  const L = W.converter(X, {}).lotes;
  assert.equal(L.oper[0].nome, 'Ripar'); assert.equal(L.justif.length, 2); assert.equal(L.embal[0].capacidade, 300);
  const m = L.maq.find((x) => x.id === 'wc-maq-50'); assert.equal(m.matricula, 'AA-00-AA'); assert.equal(m.combustivel, 'Gasóleo agrícola');
  assert.equal(L.trab.find((x) => x.id === 'wc-trab-40').telefone, '910000000');
  const ab = L.doc.find((d) => d.id === 'wc-mov-901'); assert.equal(ab.tipo_mov, 'Abastecimento de combustível'); assert.equal(ab.mov, 'Saída'); assert.equal(ab.ger, true);
  assert.equal(L.doc.find((d) => d.id === 'wc-mov-902').tipo_mov, 'Acerto de stock');
});
test('a verificação confirma custos e stock iguais ao sistema anterior', () => {
  const L = W.converter(X, {}).lotes;
  const R = W.verificar(X, L, {});
  assert.deepEqual(R.dif, []);
  assert.ok(R.ok.some((x) => /Custos totais: 134 €/.test(x)), R.ok.join('\n'));
  assert.ok(R.ok.some((x) => /Stock igual em 2 de 2/.test(x)));
});
test('junta ao que já existe sem perder o que foi preenchido cá', () => {
  const E = { parc: [{ id: 'wc-parc-10', nome: 'Várzea', geo: '[1,2]' }], prod: [{ id: 'wc-prod-captana-x', nome: 'CAPTANA X', tipo: 'Fitossanitário', num_aut: 'APV 1' }] };
  const L = W.converter(X, E).lotes;
  assert.equal(L.parc[0].geo, '[1,2]');
  assert.equal(L.prod.find((p) => p.id === 'wc-prod-captana-x').num_aut, 'APV 1');
});

test('uma recomendação do sistema anterior não entra no caderno como trabalho feito', () => {
  const X2 = JSON.parse(JSON.stringify(X)); const feito = X2.atividades.pulverization[0];
  feito.f.recommended_activity = '99'; feito.f.recommendation_number = 'GR1'; feito.lista = ['', '2026-05-10'];
  const rl = JSON.parse(JSON.stringify(feito.linhas)); Object.keys(rl).forEach((k) => { if (/-(id|productlog_ptr)$/.test(k)) rl[k] = '9' + rl[k]; });
  X2.atividades.pulverization.push({ id: '99', lista: ['', '2026-05-09 Em progresso: 100 %'], f: { ...feito.f, recommended_activity: '', start_date: '2026-05-09 09:00:00' }, t: feito.t, linhas: rl, linhas_t: feito.linhas_t });
  const r = W.converter(X2, {}), L = r.lotes;
  assert.deepEqual(L.atv.filter((a) => /pulverization/.test(a.id)).map((a) => a.id), ['wc-atv-pulverization-100']);
  const rec = L.rec.find((x) => x.wc_atv === 'wc-atv-pulverization-99');
  assert.ok(rec && rec.dados.prods.length === 1 && rec.dados.trab.length === 2 && rec.atv === 'wc-atv-pulverization-100' && rec.estado === 'Aplicada');
  assert.equal(rec.dados.trab[0].ch, undefined);
  assert.equal(L.atv.find((a) => a.id === 'wc-atv-pulverization-100').rec_id, rec.id);
  // o stock e os custos ficam iguais aos do sistema anterior, com ou sem a recomendação
  const s = (l) => C.stock({ prod: l.prod, compra: l.compra, atv: l.atv, doc: l.doc, venda: l.venda }), base = W.converter(X, {}).lotes;
  const p = L.prod.find((x) => /CAPTANA/.test(x.nome)); assert.equal(s(L)[p.id].stock, s(base)[p.id].stock); assert.equal(p.stock_inicial, base.prod.find((x) => x.id === p.id).stock_inicial);
  // e numa unidade onde já entrou como trabalho feito, passa para Recomendações sem mudar o stock de hoje
  const mau = { ...rec.dados, id: 'wc-atv-pulverization-99', rec_num: rec.num }, prodMau = L.prod.map((x) => (x.id === p.id ? { ...x, stock_inicial: x.stock_inicial + 2 } : x));
  const S = { ...L, atv: L.atv.concat(mau), prod: prodMau, rec: [{ id: rec.id, num: rec.num, estado: 'Aplicada' }] };
  const m = W.passarRecs(X2, S); assert.deepEqual(m.apagar, ['wc-atv-pulverization-99']); assert.equal(m.rec[0].dados.prods.length, 1);
  assert.equal(m.prod.length, 1); assert.equal(m.prod[0].stock_inicial, p.stock_inicial);
});

test('dois trabalhos com o mesmo número de recomendação ficam em duas fichas', () => {
  const X3 = { atividades: { operation: [{ id: '1', lista: ['Em progresso: 100 %'], f: {} }, { id: '2', lista: ['Em progresso: 0 %'], f: {} }, { id: '3', lista: ['Em progresso: 50 %'], f: {} }] } };
  const at = (n, subs) => ({ id: 'wc-atv-operation-' + n, tipo: 'operacao', data: '2026-04-18', rec_num: 'GR7', subs, prods: [], trab: [], maq: [] });
  const r = W.passarRecs(X3, { atv: [at(1, ['a']), at(2, ['b', 'c']), at(3, ['d'])], rec: [{ id: 'r1', num: 'GR7', subs: ['c', 'b'] }, { id: 'r2', num: 'GR7', subs: ['a'] }], prod: [] });
  assert.deepEqual(r.rec.map((x) => [x.id, x.wc_atv.slice(-1)]), [['r2', '1'], ['r1', '2'], ['wc-rec-de-operation-3', '3']]);
});

test('os palotes de uma venda não passam a venda: ficam na venda da fruta, e a guia de palotes não é uma compra', () => {
  const X4 = JSON.parse(JSON.stringify(X));
  const ln = (i, nome, q, v, tipo) => ({ ['form-' + i + '-id']: '8' + i, ['form-' + i + '-product_name']: nome, ['form-' + i + '-quantity']: String(q), ['form-' + i + '-value']: String(v), ['form-' + i + '-type']: tipo });
  X4.docs.push({ id: '301', tipo: 'document_input', f: { ref: 'GT 1/1', date: '2026-06-20 10:00:00', product_log_type: 'transfer', value: '0', ...ln(0, 'Palotes', 60, 0, 'transfer') }, t: { entity: 'Frutas Um', product_log_type: 'Transferência', 'form-0-unit': 'palote' } });
  X4.docs.push({ id: '302', tipo: 'document_output', f: { ref: 'F 1', date: '2026-07-01 10:00:00', product_log_type: 'sale', value: '400', ...ln(0, 'Palotes', 40, 0, 'sale'), ...ln(1, 'Ameixa', 1000, 400, 'sale') }, t: { entity: 'Frutas Um', product_log_type: 'Venda', 'form-0-unit': 'palote', 'form-1-unit': 'kg' } });
  const r = W.converter(X4, { venda: [{ id: 'wc-venda-302-0', fruta: 'Palotes', kg: 40, valor: 0 }], doc: [{ id: 'wc-doc-302', linhas: [{ produto: 'Palotes', quantidade: 40, valor: 0 }, { produto: 'Ameixa', quantidade: 1000, valor: 400 }] }] }), L = r.lotes;
  assert.deepEqual(L.venda.map((v) => [v.fruta, v.kg, v.valor, C.embTxt(v.embs)]), [['Ameixa', 1000, 400, '40 palotes']]); assert.deepEqual(r.apagar.venda, ['wc-venda-302-0']);
  const d = L.doc.find((x) => x.id === 'wc-doc-302'); assert.deepEqual(d.linhas.map((l) => l.produto), ['Ameixa']); assert.equal(d.embs[0].n, 40);
  const g = L.doc.find((x) => x.id === 'wc-doc-301'); assert.deepEqual([g.tipo_mov, g.pago, g.linhas.length], ['Embalagens recebidas', '', 0]);
  assert.ok(!L.compra.some((c) => /301/.test(c.id)));
  const [c] = C.embContas(L, null, {}); assert.deepEqual([c.empresa, c.rec, c.fruta, c.saldo], ['Frutas Um', 60, 40, 20]);
  assert.deepEqual(W.verificar(X4, L, {}).dif, []);
});
