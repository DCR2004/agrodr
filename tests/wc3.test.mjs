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
    farm: [{ id: '1', f: { name: 'Quinta Teste' }, t: {} }],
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
test('IVA dos custos: a taxa da ficha de origem ou a do produto', () => {
  const S = S0(); W.acertar(X, S); assert.deepEqual(S.custo.map((c) => [c.iva, c.prod]), [[6, 'p1'], [13, 'p2']]);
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
