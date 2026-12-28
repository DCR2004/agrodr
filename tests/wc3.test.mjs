// Testes da terceira passagem da importação: cada campo da ficha original no seu lugar (dados inventados).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const C = require('../calc.js'); globalThis.C = C;
const W = require('../agrodr-wc.js'); globalThis.WCI = W;
require('../agrodr-wc2.js'); require('../agrodr-wc3.js');
const X = {
  config: {
    farm: [{ id: '1', f: { name: 'Quinta Teste', address: 'Rua A', zip_code: '1000-001', city: 'Vila', locality: 'Freguesia B', country: 'PT', subdivision_iso_code: 'PT-11' }, t: { country: 'Portugal', subdivision_iso_code: 'Lisboa' } }],
    crop: [{ id: '20', f: { name: 'Pereiras A', start_date: '2025-02-23', width_row: '2.0', width_row_spacing: '4.0', user_plants_number: '1000.0', user_plants_number_unit: '1', field_rows: '9', soil_type: '3', soil_cover: '2', nursery: false, archived: false, irrigation_system: true }, t: { user_plants_number_unit: 'Plantas/ha', soil_type: 'Argilo-arenoso', soil_cover: 'Enrelvamento natural', agro_system_type: 'Tradicional' } }],
    sector: [{ id: '30', f: { crops: ['20'], width_row: '1.0', rampas_spacing: '3.5', larg_cama: '1.0', user_plants_number: '2000' }, t: { watering_type: 'Gota-a-gota', user_plants_number_unit: 'Plantas/ha', soil_moisture_control_option: 'Normal (Recomendado)' } }],
    worker: [{ id: '40', f: { phone_0: 'PT', applicator_code: '1-A' }, t: {} }],
    equipment: [{ id: '50', f: { name: 'Trator Azul', type: '7', manufacturer: '203', model: 'T5', acquisition_date: '2023-06-09 00:00:00', confirm_amortization_cost_per_hour: 'False' }, t: { type: 'Trator', manufacturer: 'New Holland' } }],
    implement: [{ id: '51', f: { name: 'Alfaia 1', type: '9', manufacturer: '481', capacity: '515.0' }, t: { type: 'Fresa de eixo horizontal/vertical', manufacturer: 'Joper', capacity_units: 'L' } }],
  },
  atividades: {
    pulverization: [{ id: '100', f: { crops: ['20', '21'], start_date: '2026-05-10 09:00', end_date: '2026-05-10 13:00', worked_area: '2', temperature: '', humidity: '' }, t: {}, linhas: {
      'labor_log-0-temp_identifier': 'tabc', 'labor_log-0-workers': ['40'], 'labor_log-0-duration_minutes': '240', 'labor_log-0-break_minutes': '0', 'labor_log-0-start_date': '2026-05-10 09:00', 'labor_log-0-end_date': '2026-05-10 13:00', 'labor_log-0-crops': ['20'], 'labor_log-0-worked_area': '1',
      'equipment_usage_log-0-id': '710', 'equipment_usage_log-0-equipment': '50', 'equipment_usage_log-0-implement': '51', 'equipment_usage_log-0-initial_worker_temp_identifiers': 'tabc-40', 'equipment_usage_log-0-duration_minutes': '240', 'equipment_usage_log-0-start_date': '2026-05-10 09:00', 'equipment_usage_log-0-end_date': '2026-05-10 13:00', 'equipment_usage_log-0-crops': ['20', '21'], 'equipment_usage_log-0-worked_area': '2' }, linhas_t: {} }],
    harvest: [{ id: '200', f: { crops: ['20'], start_date: '2026-08-10 08:00', package_quantity: '3', brix: '12.5', quantity: '900' }, t: { package_type: 'Palote' }, linhas: {} }],
    analysis: [{ id: '300', f: { origin: '' }, t: {}, lista: ['Editar', '05-06-2025 Detalhes', '30-06-2025', 'Solo', 'Pereiras A', '2025-1', '', '1'], linhas: {} }],
  },
  listas: { custos: [{ id: '901', a: { obj_id: '7' }, c: [] }, { id: '902', a: { obj_id: '8' }, c: [] }], recomendacoes: [{ id: '60', c: [], txt: '' }] },
  forms: { entities: [{ id: '70', f: { name: 'Agro - Peças, Lda', vat_number: '500000000', product_provider: true, service_provider: true, sale_authorization: '1-DV' }, t: {} }], inv_movimentos: [{ id: '7', f: { product_name: 'ADUBO X', value: '10', value_with_vat: '0.0', vat_percentage: '0.0' }, t: {} }, { id: '8', f: { product_name: 'Gasóleo', value: '100', value_with_vat: '113', vat_percentage: '13.0' }, t: {} }] },
  docs: [{ id: '80', f: { 'form-0-vat_percentage': '6.0' }, t: {} }],
};
const S0 = () => ({
  sub: [{ id: 'wc-sub-20', nome: 'Pereiras A', area_ha: 0.45, plantas: 1000, compasso: '4.0 x 2.0', solo: 'Argilo-arenoso', data_plantacao: '2025-02-23', arquivado: false, viveiro: '' }, { id: 'wc-sub-21', nome: 'Pereiras B', area_ha: 1, plantas: 10 }],
  setor: [{ id: 'wc-setor-30', nome: 'S1', subs: ['wc-sub-20'], sistema: 'Gota-a-gota', entrelinha: 1, dist_rampas: 3.5, larg_cama: 1, plantas: 2000 }],
  trab: [{ id: 'wc-trab-40', nome: 'Rui', telefone: 'PT', funcao: 'Aplicador' }],
  maq: [{ id: 'wc-maq-50', nome: 'Trator Azul', fabricante: '203', notas: '203 T5', ano: 2023, amortizacao: 'Sim' }, { id: 'wc-alf-51', nome: 'Alfaia 1', classe: 'Alfaia', tipo: 'Alfaia', fabricante: '481', notas: 'Fresa de eixo horizontal/vertical · 481', capacidade: '515 L', amortizacao: 'Sim' }],
  ent: [{ id: 'wc-ent-70', nome: 'Agro - Peças, Lda Portugal 500000000', tipo: 'Outro' }, { id: 'wc-ent-c-9', nome: 'Agro - Peças, Lda', tipo: 'Cliente' }],
  doc: [{ id: 'wc-doc-80', entidade: 'Agro - Peças, Lda [1-DV]', ent: 'wc-ent-c-9' }],
  compra: [{ id: 'wc-compra-80-0', fornecedor: 'Agro - Peças, Lda [1-DV]' }],
  custo: [{ id: 'wc-custo-901', cat: 'Produtos', valor: 10, iva: 23 }, { id: 'wc-custo-902', cat: 'Produtos', valor: 100, iva: 23 }],
  prod: [{ id: 'p1', nome: 'ADUBO X', tipo: 'Fertilizante' }, { id: 'p2', nome: 'Gasóleo', tipo: 'Combustível' }],
  rec: [{ id: 'wc-rec-60', tecnico: 'Quinta Teste', notas: 'Duplicar Atividades de Campo De Ana Silva Pulverização Detalhes Recomendação: Pulverização GR1' }],
  atv: [
    { id: 'wc-atv-pulverization-100', tipo: 'pulverizacao', data: '2026-05-10', subs: ['wc-sub-20', 'wc-sub-21'], temp: 0, hum: 0, alvo: 'Oídio, Oídio', trab: [{ t: 'wc-trab-40', h: 4, ini: '09:00', fim: '13:00', ch: 5 }], maq: [{ m: 'wc-maq-50', h: 4, ini: '09:00', fim: '13:00', ch: 0 }, { m: 'wc-alf-51', h: 4, ini: '09:00', fim: '13:00', ch: 0 }], prods: [] },
    { id: 'wc-atv-harvest-200', tipo: 'colheita', data: '2026-08-10', subs: ['wc-sub-20'], kg: 900, embalagens: '3 Palote', trab: [], maq: [], prods: [] },
    { id: 'wc-atv-analysis-300', tipo: 'analise', data: '2025-06-30', subs: [], notas: 'Local: 47687', trab: [], maq: [], prods: [] },
  ],
});
test('fichas: cada campo no seu lugar, sem códigos no lugar dos nomes', () => {
  const S = S0(); W.acertar(X, S); const s = S.sub[0], st = S.setor[0], m = S.maq[0], al = S.maq[1];
  assert.deepEqual([s.data_plant, s.dist_linha, s.entrelinha, s.plantas_un, s.n_linhas, s.tipo_solo, s.cobertura, s.sistema, s.setor, s.rega, s.arquivado, s.viveiro, s.compasso], ['2025-02-23', 2, 4, 'Plantas/ha', 9, 'Argilo-arenoso', 'Enrelvamento natural', 'Tradicional', 'wc-setor-30', 'Sim', 'Não', 'Não', '4 x 2']);
  assert.equal(s.solo, undefined); assert.equal(s.data_plantacao, undefined);
  assert.equal(C.plantas(s), 450); assert.equal(C.arquivado(s), false);
  assert.deepEqual([st.sistema, st.dist_linha, st.entrelinha, st.larg_planta, st.dist_rampas, st.plantas_un, st.estrategia], ['Gota a gota', 1, 3.5, 1, undefined, 'Plantas/ha', 'Normal (Recomendado)']);
  assert.equal(S.trab[0].telefone, ''); assert.equal(S.trab[0].funcao, 'Aplicador de produtos fitofarmacêuticos');
  assert.deepEqual([m.fabricante, m.notas, m.ano, m.amortizacao], ['New Holland', '', '', 'Não']);
  assert.deepEqual([al.fabricante, al.tipo, al.notas, al.capacidade, al.capacidade_un], ['Joper', 'Fresa', '', 515, 'L']);
});
test('entidades: nome sem país nem NIF, funções, autorização e fichas a mais', () => {
  const S = S0(), r = W.acertar(X, S), e = S.ent[0];
  assert.deepEqual([e.nome, e.funcoes, e.tipo, e.aut_venda], ['Agro - Peças, Lda', 'Fornecedor, Prestador de serviços', 'Fornecedor', '1-DV']);
  assert.deepEqual(r.apagar.ent, ['wc-ent-c-9']); assert.equal(S.doc[0].ent, 'wc-ent-70');
  assert.equal(S.doc[0].entidade, 'Agro - Peças, Lda'); assert.equal(S.compra[0].fornecedor, 'Agro - Peças, Lda'); assert.equal(S.compra[0].iva, 6);
});
test('registos: vazio não é zero, linhas com as suas subparcelas e alfaias ligadas ao trator', () => {
  const S = S0(); W.acertar(X, S); const [a, h, n] = S.atv;
  assert.deepEqual([a.temp, a.hum, a.alvo], ['', '', 'Oídio']);
  assert.deepEqual([a.trab[0].subs, a.trab[0].area], [['wc-sub-20'], 1]);
  assert.deepEqual([a.maq[0].t, a.maq[0].eg, a.maq[1].de, a.maq[1].eg, a.maq[0].subs], ['wc-trab-40', 'wc710', 'wc-maq-50', 'wc710', undefined]);
  assert.deepEqual([h.embalagens, h.emb_tipo, h.brix], [3, 'Palote', 12.5]);
  assert.deepEqual([n.local, n.subs, n.an_ref, n.notas], ['Pereiras A', ['wc-sub-20'], '2025-1', '']);
  assert.deepEqual([S.rec[0].tecnico, S.rec[0].notas], ['Ana Silva', '']);
});
test('IVA dos custos: a taxa escrita na ficha de origem, mesmo quando é 0 %', () => {
  const S = S0(); W.acertar(X, S); assert.deepEqual(S.custo.map((c) => [c.iva, c.prod]), [[0, 'p1'], [13, 'p2']]);
});
test('IVA do que foi importado: mão de obra, máquinas e serviços sem IVA, o resto com a taxa da ficha', () => {
  const S = S0(); S.atv[0].maq.forEach((l) => { l.iva = 23; }); S.atv[0].serv = [{ nome: 'Colheita', custo: 300, iva: 23 }]; S.custo.push({ id: 'wc-custo-903', cat: 'Serviços', valor: 400, iva: 23 }, { id: 'meu', cat: 'Serviços', valor: 50, iva: 23 });
  S.inv = [{ id: 'wc-inv-1', desc: 'Triturador', valor: 1000, iva: 23 }, { id: 'wc-inv-2', desc: 'Armazém', valor: 500, iva: 23 }, { id: 'meu', desc: 'Pulverizador', valor: 1000, iva: 23 }];
  const X1 = { ...X, config: { ...X.config, implement: X.config.implement.concat({ id: '59', f: { name: 'Triturador', cost: '1000.0', vat_percentage: '13.0' }, t: {} }) } };
  W.acertar(X1, S);
  assert.deepEqual(S.atv[0].maq.map((l) => l.iva), [0, 0]); assert.equal(S.atv[0].serv[0].iva, 0); assert.deepEqual(S.custo.map((c) => c.iva), [0, 13, 0, 23]); assert.deepEqual(S.inv.map((c) => c.iva), [13, 0, 23]); assert.equal(S.compra[0].iva, 6);
});
test('IVA igual ao do sistema anterior: 0 % também se copia e as taxas fora do comum não se arredondam', () => {
  const S = S0(), X1 = JSON.parse(JSON.stringify(X)), ficha = X1.atividades.pulverization[0];
  const linha = (i, q, ptr) => Object.assign(ficha.linhas, { ['product_log-' + i + '-product_name']: 'ADUBO X', ['product_log-' + i + '-quantity']: String(q), ['product_log-' + i + '-productlog_ptr']: String(ptr) });
  linha(0, 4, 501); linha(1, 2, 502); linha(2, 3, 503); linha(3, 5, 504);
  X1.forms.inv_movimentos.push({ id: '501', f: { product_name: 'ADUBO X', quantity: '-4', value: '10', value_with_vat: '10.6', vat_percentage: '6.01' }, t: {} }, { id: '502', f: { product_name: 'ADUBO X', quantity: '-2', value: '5', value_with_vat: '5', vat_percentage: '0.0' }, t: {} }, { id: '503', f: { product_name: 'ADUBO X', vat_percentage: '0.0' }, t: {} });
  // linha 0 e 1: a taxa que a importação pôs (6 %); linha 2: taxa que o utilizador mudou para 13 %; linha 3: sem movimento de origem
  S.atv[0].prods = [{ p: 'p1', q: 4, iva: 6 }, { p: 'p1', q: 2, iva: 6 }, { p: 'p1', q: 3, iva: 13 }, { p: 'p1', q: 5, iva: 6 }];
  X1.docs = [{ id: '80', f: { 'form-0-vat_percentage': '0.0' }, t: {} }, { id: '81', f: { 'form-0-vat_percentage': '0.0', 'form-1-vat_percentage': '6.0', 'form-2-vat_percentage': '' }, t: {} }];
  S.venda = [{ id: 'wc-venda-81-0', valor: 100 }, { id: 'wc-venda-81-1', valor: 100 }, { id: 'wc-venda-81-2', valor: 100 }, { id: 'minha', valor: 100 }];
  const r = W.rever(X1, S), novo = (c, id) => r.lotes[c].find((o) => o.id === id);
  assert.deepEqual(novo('atv', 'wc-atv-pulverization-100').prods.map((l) => l.iva), [6.01, 0, 13, 6]);
  assert.equal(novo('compra', 'wc-compra-80-0').iva, 0); assert.deepEqual(r.lotes.venda.map((v) => [v.id, v.iva]), [['wc-venda-81-0', 0], ['wc-venda-81-1', 6]]);
  // o número de linhas mudou no AgroDR: já não se sabe qual é qual, não se mexe
  const S2 = S0(); S2.atv[0].prods = [{ p: 'p1', q: 4, iva: 6 }]; W.acertar(X1, S2); assert.equal(S2.atv[0].prods[0].iva, 6);
});
test('rever: não mexe no original, respeita o que foi mudado no AgroDR e à segunda não muda nada', () => {
  const S = S0(); S.sub[0].tipo_solo = 'Franco'; S.maq[0].notas = 'Nota minha'; const antes = JSON.stringify(S), r = W.rever(X, S);
  assert.equal(JSON.stringify(S), antes);
  const s = r.lotes.sub.find((x) => x.id === 'wc-sub-20'); assert.equal(s.tipo_solo, 'Franco'); assert.ok(r.fica.some((x) => x[2] === 'tipo_solo'));
  assert.equal(r.lotes.maq.find((x) => x.id === 'wc-maq-50').notas, 'Nota minha');
  const S2 = { ...S }; Object.entries(r.lotes).forEach(([c, xs]) => { S2[c] = S[c].map((o) => xs.find((x) => x.id === o.id) || o); }); S2.ent = S2.ent.filter((e) => !r.apagar.ent.includes(e.id));
  const r2 = W.rever(X, S2); assert.deepEqual(r2.lotes, {}); assert.deepEqual(r2.apagar.ent, []);
});
test('custo por subparcela: a linha que é só de uma subparcela não pesa nas outras', () => {
  const S = S0(); W.acertar(X, S); const p = C.partesAtv(S.atv[0]); assert.equal(p.length, 2);
  const r = C.rentabilidade ? C.rentabilidade({ ...S, zona: [], venda: [], inv: [], receita: [], cfg: [] }, { tipo: 'tudo', de: '', ate: '' }, { iva_modo: 'sem' }) : null;
  if (r) { const l = (n) => r.rows.find((x) => x.nome === n); assert.equal(Math.round(l('Pereiras A').mo * 100) / 100, 20); assert.equal(l('Pereiras B').mo, 0); }
});
test('operação sem custo de mão de obra ou de máquinas', () => {
  const ix = C.index({ sub: [], prod: [], trab: [{ id: 't', custo_hora: 6 }], maq: [{ id: 'm', custo_hora: 9 }], oper: [{ nome: 'Observação', custo_mo: 'Não', custo_maq: 'Não' }] }), a = { operacao: 'Observação' };
  assert.equal(C.valTrab({ t: 't', h: 2 }, a, ix, {}), 0); assert.equal(C.valMaq({ m: 'm', h: 2 }, ix, a), 0); assert.equal(C.valTrab({ t: 't', h: 2, ch: 5 }, a, ix, {}), 10); assert.equal(C.valMaq({ m: 'm', h: 2 }, ix, { operacao: 'Poda' }), 18);
});
// ---------- o que só se vê ao comparar com as tarefas e com os itens de custo ----------
const lin = (p, i, o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [p + '-' + i + '-' + k, v]));
const X2 = {
  config: { break_motive: [{ id: '4', f: { name: 'Almoço' }, t: {} }] },
  atividades: { harvest: [
    { id: '1', f: { crops: ['20'], start_date: '2026-08-10 08:00' }, t: {}, linhas: { ...lin('labor_log', 0, { id: 'a1', workers: ['40'], duration_minutes: '540', break_minutes: '0', start_date: '2026-08-10 08:00:00', end_date: '2026-08-10 17:00:00' }), ...lin('equipment_usage_log', 0, { id: 'a2', equipment: '50', duration_minutes: '540', break_minutes: '0', start_date: '2026-08-10 08:00:00', end_date: '2026-08-10 17:00:00' }),
      ...lin('service_log', 0, { id: 'a3', provider: '70', workers_quantity: '6', duration_minutes: '480', break_minutes: '60', cost: '300', cost_by_hour_by_worker: '6.25', start_date: '2026-08-10 08:00:00', end_date: '2026-08-10 17:00:00', crops: ['20'] }) }, linhas_t: {} },
    { id: '2', f: { crops: ['20'], start_date: '2026-08-11 11:41' }, t: {}, linhas: { ...lin('labor_log', 0, { id: 'b1', workers: ['40'], duration_minutes: '334', break_minutes: '54', start_date: '2026-08-11 11:41:00', end_date: '2026-08-11 17:15:00' }), ...lin('labor_log', 1, { id: 'b2', workers: ['41'], duration_minutes: '60', break_minutes: '0', start_date: '2026-08-11 09:00:00', end_date: '2026-08-11 10:00:00' }), ...lin('labor_log', 2, { id: 'b3', workers: ['41'], duration_minutes: '60', break_minutes: '0', start_date: '2026-08-11 11:00:00', end_date: '2026-08-11 12:00:00' }) }, linhas_t: {} },
  ] },
  listas: { custos: [
    { id: '1', a: { obj_id: 'a1' }, c: ['', '', 'Detalhes Colheita Mão de Obra', '', '', '45.00 €', '', 'Rui'] }, { id: '2', a: { obj_id: 't1' }, c: ['', '', 'Detalhes Colheita Mão de Obra', '', '', '45.00 €', '', 'Rui'] },
    { id: '3', a: { obj_id: 'a2' }, c: ['', '', 'Detalhes Colheita Equipamentos', '', '', '9.00 €', '', 'Trator Azul'] }, { id: '4', a: { obj_id: 't1' }, c: ['', '', 'Detalhes Colheita Equipamentos', '', '', '9.00 €', '', 'Trator Azul'] },
    { id: '5', a: { obj_id: 'b3' }, c: ['', '', 'Detalhes Colheita Mão de Obra', '', '', '6.15 €', '', 'Ana'] },
    { id: '6', a: { obj_id: 'zz' }, c: ['', '', 'Detalhes Colheita Mão de Obra', '', '', '45.00 €', '', 'Rui'] }, { id: '7', a: { obj_id: 'a2' }, c: ['', '', 'Detalhes Colheita Equipamentos', '', '', '0.00 €', '', 'Nome antigo'] },
    { id: '8', a: { obj_id: 'yy' }, c: ['', '', 'Detalhes Colheita Mão de Obra', '', '', '12.00 €', '', 'Rui'] },
  ] },
  forms: {
    tarefas: [
      { id: 't1', f: { worker: '40', equipment: '50', implements: [], start_date: '2026-08-10 08:00:00', end_date: '2026-08-10 17:00:00', crops: ['20'], 'duration-input-20': '9.0', total_distance: '2877.0', 'taskexecutionbreakmotive_set-0-break_motive': '4' }, t: {} },
      { id: 't2', f: { worker: '42', implements: [], start_date: '2026-08-12 14:00:00', end_date: '2026-08-12 16:00:00', crops: ['20'], 'duration-input-20': '2.0' }, t: {} },
      { id: 't3', f: { worker: '42', implements: [], start_date: '2026-08-13 08:00:00', end_date: '2026-08-13 12:00:00', crops: ['20'], 'duration-input-20': '4.0' }, t: {} }, { id: 't4', f: { worker: '42', implements: [], start_date: '2026-08-14 08:00:00', end_date: '2026-08-14 12:00:00', crops: ['20'], 'duration-input-20': '4.0' }, t: {} },
    ],
    custos_gerais: [{ id: '90', f: { crops: ['20'], end_date: '2026-05-01', paid: true, quantity: '1' }, t: { quantity_unit: 'un', type: 'Outros', document: '- Produtos Específicos [2026-01-01]' } }],
    inv_movimentos: [1, 2].map((i) => ({ id: 'm' + i, f: {}, t: { product_name: 'BORO LÍQUIDO', unit: 'L' } })).concat({ id: 'm3', f: {}, t: { product_name: 'ADUBO SACO', unit: 'emb' } }),
  },
  docs: [{ id: '7', f: { notes: 'Pago por terceiros' }, t: {} }],
};
const SB2 = () => ({
  sub: [{ id: 'wc-sub-20', nome: 'A', area_ha: 1 }, { id: 'wc-sub-21', nome: 'B', area_ha: 1 }], trab: [{ id: 'wc-trab-40', nome: 'Rui' }, { id: 'wc-trab-41', nome: 'Ana' }, { id: 'wc-trab-42', nome: 'Zé' }], maq: [{ id: 'wc-maq-50', nome: 'Trator Azul' }],
  atv: [
    { id: 'wc-atv-harvest-1', data: '2026-08-10', hora_ini: '08:00', hora_fim: '17:00', subs: ['wc-sub-20'], trab: [{ t: 'wc-trab-40', h: 9, ch: 10, ini: '08:00', fim: '17:00' }], maq: [{ m: 'wc-maq-50', h: 9, ch: 2, ini: '08:00', fim: '17:00' }], serv: [{ nome: 'Colheita', ent: 'wc-ent-70', trab: 6, horas: 7, custo: 300 }] },
    { id: 'wc-atv-harvest-2', data: '2026-08-11', hora_ini: '11:41', hora_fim: '17:15', subs: ['wc-sub-20'], trab: [{ t: 'wc-trab-40', h: 5.57, ch: 0, ini: '11:41', fim: '17:15' }, { t: 'wc-trab-41', h: 1, ch: 0 }], maq: [] },
    { id: 'x1', data: '2026-08-12', hora_ini: '08:00', hora_fim: '17:00', subs: ['wc-sub-20'], trab: [{ t: 'wc-trab-42', h: 2, ch: 5 }], maq: [] },
    { id: 'x2', data: '2026-08-13', data_fim: '2026-08-14', hora_ini: '08:00', hora_fim: '12:00', subs: ['wc-sub-20'], trab: [{ t: 'wc-trab-42', h: 8, ch: 5 }], maq: [] },
  ],
  custo: [{ id: 'wc-custo-90', cat: 'Serviços', valor: 400, subs: [], data: '2026-01-01' }, { id: 'wc-custo-6', cat: 'Mão de obra', valor: 45, data: '2026-08-10', subs: ['wc-sub-20'] }, { id: 'wc-custo-7', cat: 'Equipamentos', valor: 0, data: '2026-08-10' }, { id: 'wc-custo-8', cat: 'Mão de obra', valor: 12, data: '2026-08-10', subs: ['wc-sub-20'] }],
  prod: [{ id: 'wc-prod-1', nome: 'Boro líquido', unidade: 'kg' }, { id: 'wc-prod-2', nome: 'Adubo saco', unidade: 'kg' }, { id: 'p3', nome: 'Boro líquido', unidade: 'kg' }], doc: [{ id: 'wc-doc-7' }],
});
test('o registo fica com o seu custo, sem o da tarefa somado; o da tarefa continua à parte; o custo que faltava volta', () => {
  const S = SB2(), r = W.acertar(X2, S), [a, b] = S.atv;
  assert.equal(a.trab[0].ch, 5); assert.equal(a.maq[0].ch, 1); assert.equal(b.trab[1].ch, 6.15);
  assert.deepEqual(r.apagar.custo, ['wc-custo-7']); // só o de 0 €: os de 45 € e de 12 € existem no sistema anterior e ficam
});
test('pausas, serviços, distância e horas que só a ficha da tarefa tem', () => {
  const S = SB2(); W.acertar(X2, S); const [a, b, c, d] = S.atv;
  assert.equal(b.trab[0].h, 4.67); assert.equal(b.trab[0].pausa, 0.9);
  assert.deepEqual([a.serv[0].horas, a.serv[0].preco_h, a.serv[0].ini, a.serv[0].fim, a.serv[0].pausa, a.serv[0].subs], [8, 6.25, '08:00', '17:00', 1, undefined]);
  assert.equal(a.maq[0].dist, 2877); assert.equal(a.trab[0].pausa_mot, 'Almoço');
  assert.deepEqual([c.trab[0].ini, c.trab[0].fim, c.trab[0].h], ['14:00', '16:00', 2]); assert.equal(d.trab[0].ini, undefined); // dois dias: uma tarefa por dia, nada a mudar
});
test('custo geral com as suas subparcelas, unidade do produto e notas do documento', () => {
  const S = SB2(), r = W.acertar(X2, S), g = S.custo[0];
  assert.deepEqual([g.subs, g.data_fim, g.pago, g.quantidade, g.unidade, g.tipo, g.doc], [['wc-sub-20'], '2026-05-01', 'Sim', 1, 'un', 'Outros', 'Produtos Específicos']);
  assert.deepEqual(S.prod.map((p) => p.unidade), ['L', 'kg', 'kg']); assert.ok(r.fica.some((x) => x[1] === 'wc-prod-2')); assert.equal(S.doc[0].notas, 'Pago por terceiros');
  const S2 = SB2(), v = W.rever(X2, S2); Object.entries(v.lotes).forEach(([c, xs]) => { S2[c] = S2[c].map((o) => xs.find((x) => x.id === o.id) || o); }); S2.custo = S2.custo.filter((c) => !v.apagar.custo.includes(c.id));
  const v2 = W.rever(X2, S2); assert.deepEqual(v2.lotes, {}); assert.deepEqual(v2.apagar.custo, []);
});
test('serviço só de uma subparcela: o custo cai nela', () => {
  const p = C.partesAtv({ subs: ['a', 'b'], servico: 30, serv: [{ custo: 10, subs: ['a'] }, { custo: 20 }] });
  assert.deepEqual(p.map((x) => [x.subs, x.a.servico, x.a.serv.length]), [[['a', 'b'], 20, 1], [['a'], 10, 1]]);
});

test('morada da unidade: cada parte no seu campo; o que o utilizador mudou fica', () => {
  const S = { ...S0(), cfg: [{ id: 'geral', morada: 'Rua A, 1000-001, Vila', localidade: 'Vila, Portugal' }] };
  const g = W.rever(X, S).lotes.cfg[0];
  assert.deepEqual([g.morada, g.cp, g.localidade, g.freguesia, g.distrito, g.pais], ['Rua A', '1000-001', 'Vila', 'Freguesia B', 'Lisboa', 'Portugal']);
  assert.equal(W.rever(X, { ...S0(), cfg: [{ ...g, morada: 'Rua Nova' }] }).lotes.cfg, undefined);
});

test('mensagem da recomendação: sem os botões da página, com o texto escrito, o código e a subparcela', () => {
  const m = W.mensagem('Enviado para: Dra X Recomendação TZ1 | Unid. de Prod.: Quinta Teste Pereiras A Obrigado pela requisição da análise. 1 year, 6 months atrás Mensagem ainda não lida Selecionar Ficheiro Nenhum ficheiro selecionado', S0().sub);
  assert.deepEqual([m.num, m.subs, m.notas], ['TZ1', ['wc-sub-20'], 'Obrigado pela requisição da análise.']);
  const n = W.mensagem('Enviado para: Recomendação GR1 | Unid. de Prod.: Quinta Teste Vinha; Vinha Recomendação: Pulverização Ver operação recomendada 6 months, 2 weeks atrás Mensagem ainda não lida Atualizado 6 months atrás', []);
  assert.deepEqual([n.notas, n.texto], ['', 'Recomendação GR1 | Unid. de Prod.: Quinta Teste Vinha; Vinha Recomendação: Pulverização']);
});

test('linha com várias pessoas: quem não tinha custo próprio fica a zero; o custo que só a tarefa tem não entra no registo', () => {
  const X3 = {
    config: {}, atividades: { harvest: [{ id: '5', f: { crops: ['20'], start_date: '2026-08-10 10:00' }, t: {}, linhas: {
      ...lin('labor_log', 0, { id: 'c1', workers: ['40', '41'], duration_minutes: '90', break_minutes: '0', start_date: '2026-08-10 10:00:00', end_date: '2026-08-10 11:30:00' }),
      ...lin('equipment_usage_log', 0, { id: 'c2', equipment: '50', duration_minutes: '90', break_minutes: '0', start_date: '2026-08-10 10:00:00', end_date: '2026-08-10 11:30:00' }) }, linhas_t: {} }] },
    listas: { custos: [{ id: '1', a: { obj_id: 'c1' }, c: ['', '', 'Detalhes Colheita Mão de Obra', '', '', '7.50 €', '', 'Rui'] }, { id: '2', a: { obj_id: 'c2' }, c: ['', '', 'Detalhes Colheita Equipamentos', '', '', '0.00 €', '', 'Trator Azul'] }, { id: '3', a: { obj_id: 't9' }, c: ['', '', 'Detalhes Colheita Equipamentos', '', '', '3.00 €', '', 'Trator Azul'] }] },
    forms: { tarefas: [{ id: 't9', f: { worker: '40', equipment: '50', implements: [], start_date: '2026-08-10 10:00:00', end_date: '2026-08-10 11:30:00', crops: ['20'], 'duration-input-20': '1.5' }, t: {} }] }, docs: [],
  };
  const S = { ...SB2(), custo: [], atv: [{ id: 'wc-atv-harvest-5', data: '2026-08-10', hora_ini: '10:00', hora_fim: '11:30', subs: ['wc-sub-20'], trab: [{ t: 'wc-trab-40', h: 1.5, ch: 5 }, { t: 'wc-trab-41', h: 1.5, ch: 0 }], maq: [{ m: 'wc-maq-50', h: 1.5, ch: 2 }] }] };
  W.acertar(X3, S);
  assert.deepEqual(S.atv[0].trab.map((x) => x.ch), [5, 0]); assert.equal(S.atv[0].maq[0].ch, 0);
});

test('dois custos na mesma linha somam-se, como no sistema anterior; o de uma linha de outro registo com o mesmo número não entra', () => {
  const it = (id, obj, tp, v, n) => ({ id, a: { obj_id: obj }, c: ['', '', 'Detalhes Colheita ' + tp, '', '', v + ' €', '', n] }), h = { duration_minutes: '240', break_minutes: '0', start_date: '2026-08-10 08:00:00', end_date: '2026-08-10 12:00:00' };
  const X4 = { config: {}, docs: [], forms: { tarefas: [] }, atividades: { harvest: [
    { id: '6', f: { crops: ['20'], start_date: '2026-08-10 08:00' }, t: {}, linhas: { ...lin('labor_log', 0, { id: 'd1', workers: ['40'], ...h }), ...lin('equipment_usage_log', 0, { id: 'd2', equipment: '50', ...h }) }, linhas_t: {} },
    { id: '7', f: { crops: ['20'], start_date: '2026-08-10 08:00' }, t: {}, linhas: { ...lin('equipment_usage_log', 0, { id: 'd1', equipment: '50', ...h }) }, linhas_t: {} }] },
  listas: { custos: [it('1', 'd1', 'Mão de Obra', '20.00', 'Rui'), it('2', 'd1', 'Mão de Obra', '20.00', 'Rui'), it('3', 'd1', 'Equipamentos', '9.12', 'Trator Azul'), it('4', 'd2', 'Equipamentos', '13.68', 'Trator Azul')] } };
  const S = { ...SB2(), custo: [], atv: [{ id: 'wc-atv-harvest-6', data: '2026-08-10', hora_ini: '08:00', hora_fim: '12:00', subs: ['wc-sub-20'], trab: [{ t: 'wc-trab-40', h: 4, ch: 10 }], maq: [{ m: 'wc-maq-50', h: 4, ch: 5.7 }] }, { id: 'wc-atv-harvest-7', data: '2026-08-10', hora_ini: '08:00', hora_fim: '12:00', subs: ['wc-sub-20'], trab: [], maq: [{ m: 'wc-maq-50', h: 4, ch: 0 }] }] };
  W.acertar(X4, S);
  assert.equal(S.atv[0].trab[0].ch, 10); assert.equal(S.atv[0].maq[0].ch, 3.42); assert.equal(S.atv[1].maq[0].ch, 2.28);
});

test('rever: a hora antiga da linha não entra quando faria aparecer um aviso de horas a mais', () => {
  const h = (i, f, m) => ({ duration_minutes: String(m), break_minutes: '0', start_date: '2026-08-10 ' + i + ':00', end_date: '2026-08-10 ' + f + ':00' });
  const X5 = { config: {}, docs: [], listas: { custos: [] }, atividades: { harvest: [] }, forms: { tarefas: [
    { id: 'u1', f: { worker: '40', implements: [], start_date: '2026-08-10 08:00:00', end_date: '2026-08-10 12:30:00', crops: ['20'], 'duration-input-20': '4.5' }, t: {} },
    { id: 'u2', f: { worker: '40', implements: [], start_date: '2026-08-10 12:00:00', end_date: '2026-08-10 12:30:00', crops: ['20'], 'duration-input-20': '0.5' }, t: {} },
    { id: 'u3', f: { worker: '41', implements: [], start_date: '2026-08-10 14:00:00', end_date: '2026-08-10 15:00:00', crops: ['20'], 'duration-input-20': '1.0' }, t: {} }] } };
  const S = { ...SB2(), custo: [], atv: [{ id: 'y1', tipo: 'colheita', data: '2026-08-10', hora_ini: '08:00', hora_fim: '12:30', subs: ['wc-sub-20'], trab: [{ t: 'wc-trab-40', h: 4.5, ch: 5 }], maq: [] }, { id: 'y2', tipo: 'colheita', data: '2026-08-10', hora_ini: '16:00', hora_fim: '18:00', subs: ['wc-sub-21'], trab: [{ t: 'wc-trab-40', h: 0.5, ch: 5 }, { t: 'wc-trab-41', h: 1, ch: 5 }], maq: [] }] };
  const r = W.rever(X5, S), y2 = (r.lotes.atv || []).find((a) => a.id === 'y2');
  assert.equal(y2.trab[0].ini, undefined); assert.equal(y2.trab[1].ini, '14:00'); assert.equal(r.mudou.some((m) => m[2] === 'linha.ini' && m[4] === '12:00'), false);
});
