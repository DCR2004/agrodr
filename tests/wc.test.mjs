// Testes da importação completa do Wisecrop (dados inventados com a mesma estrutura da extração).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const C = require('../calc.js'); globalThis.C = C;
const W = require('../agrodr-wc.js');
const X = {
  versao: 'agrodr-wisecrop-1', labels: { crop: { name: 'Nome da Subparcela *', area: 'Área plantada *', plant: 'Cultura *' }, atv_pulverization: { spray_volume: 'Volume de Calda por ha' }, atv_pulverization_linhas: { product_name: 'Produto *', quantity: 'Quantidade *' } },
  config: {
    farm: [{ id: '1', f: { name: 'Quinta Teste', latitude: '39.3', longitude: '-9.04', city: 'Painho' }, t: { admin: 'Ana' } }],
    field: [{ id: '10', f: { name: 'Várzea', area: '1.2' }, t: {}, geo: '[{"lat":39.3,"lng":-9.05},{"lat":39.31,"lng":-9.05},{"lat":39.31,"lng":-9.04}]' }],
    crop: [{ id: '20', f: { name: 'Pereiras A', field: '10', area: '1.0', plant: '5', plant_varieties: ['1'], start_date: '2015-02-01', user_plants_number: '2500', archived: false }, t: { field: 'Várzea (1.2ha)', plant: 'Pereira', plant_varieties: ['Rocha'] } }],
    homo_area: [{ id: '30', f: { name: 'Pêras Rochas', crops: ['20'] }, t: {} }],
    worker: [{ id: '40', f: { name: 'João', cost_per_hour: '7', applicator_code: 'AP-1' }, t: {} }],
    equipment: [{ id: '50', f: { name: 'Trator', type: 'Trator', cost_per_hour: '10' }, t: {} }],
    implement: [{ id: '51', f: { name: 'Pulverizador 600L', type: 'Pulverizador' }, t: {} }],
  },
  atividades: {
    pulverization: [{ id: '100', f: { crops: ['20'], start_date: '2026-05-10 09:00:00', end_date: '2026-05-10 11:00:00', total_volume: '800', operation: '9', exportable: true }, t: { operation: 'Pulverização', wind: 'Sem vento' }, linhas: { 'product_log-0-product_name': 'CAPTANA X', 'product_log-0-quantity': '-2.5', 'product_log-0-value': '20', 'labor_log-0-workers': ['40'], 'labor_log-0-duration_minutes': '120', 'labor_log-0-total_cost': '14', 'equipment_usage_log-0-equipment': '50', 'equipment_usage_log-0-implement': '51', 'equipment_usage_log-0-duration_minutes': '120' }, linhas_t: { 'product_log-0-unit': 'kg' } }],
    harvest: [{ id: '101', f: { crops: ['20'], start_date: '2026-08-20 08:00:00', product_name: 'Pêra', quantity: '30000', lots: 'P-26' }, t: {}, anexos: ['https://exemplo.invalid/settings/farm/#harvest_attachments_pill', 'https://exemplo.invalid/attachment/1/guia.jpg'] }],
  },
  docs: [
    { id: '200', tipo: 'document_output', f: { ref: 'FT 1', date: '2026-08-25 10:00:00', product_log_type: 'sale', value: '12000', 'form-0-product_name': 'Pêra', 'form-0-quantity': '-30000', 'form-0-value': '12000', 'form-0-type': 'sale', 'form-0-lot': 'P-26' }, t: { entity: 'Central X', 'form-0-unit': 'kg' } },
    { id: '201', tipo: 'document_input', f: { ref: 'FC 9', date: '2026-04-01 10:00:00', product_log_type: 'purchase', value: '50', 'form-0-product_name': 'CAPTANA X', 'form-0-quantity': '5', 'form-0-value': '50', 'form-0-type': 'purchase' }, t: { entity: 'Agro Lda', 'form-0-unit': 'kg' }, anexos: ['https://exemplo.invalid/attachment/1/fatura.pdf'] },
  ],
  listas: {
    custos: [
      { id: '300', a: {}, c: ['', '€', 'Detalhes Fitossanitário / Pulverização Produtos', '2026-05-10 09:00', '', '20.00 €', 'Pereiras A', 'CAPTANA X', '-'] },
      { id: '301', a: {}, c: ['', '€', 'Detalhes Pulverização Mão de Obra', '2026-05-10 09:00', '', '14.00 €', 'Pereiras A', 'João', '-'] },
      { id: '302', a: {}, c: ['', '€', 'Detalhes Fitossanitário Produtos', '2026-04-01 10:00', '', 'Valor de aquisição: 50.00 €', '', 'CAPTANA X', 'Agro Lda'] },
      { id: '303', a: {}, c: ['', '€', 'Detalhes Nova Alfaia Equipamentos', '2026-03-01 10:00', '', 'Valor de aquisição: 2 450.00 €', '', 'Pulverizador 600L', ''] },
    ],
    stock: [{ id: '1', c: ['CAPTANA X Fitossanitário', 'Selectis', '2.5 kg', '10.00 €/kg', '25 €'] }],
    catalogo_phytosanitary: [{ id: '400', c: ['Editar', 'CAPTANA X Selectis Detalhes', 'AV 1234 Uso 31-12-2030 Venda 31-12-2029', 'Fungicida', 'WP Captana: 80.0%'] }],
    catalogo_fertilizer: [], catalogo_other: [], entities: [], contactos: [], recomendacoes: [],
    ficheiros: [{ id: '500', a: { 'share-url': 'https://exemplo.invalid/attachment/1/guia.jpg', 'share-text': 'guia.jpg' }, c: ['', '', '- guia.jpg (100.0 KB)', 'Ana', 'Atividades de Campo', '', '2026-08-20 10:00'] }],
  },
};

test('reconhece a extração completa', () => { assert.ok(W.e(X)); assert.ok(!W.e({ subparcelas: [] })); });

test('converte configurações, registos, documentos, custos e anexos', () => {
  const r = W.converter(X, { cfg: [{ id: 'geral', localidade: 'Lisboa, Portugal' }], custo: [{ id: 'wc-c-2025-1-Produtos' }] });
  const L = r.lotes;
  assert.equal(L.cfg[0].nome_exploracao, 'Quinta Teste');
  assert.equal(L.cfg[0].localidade, 'Painho, Portugal');
  assert.equal(L.parc[0].nome, 'Várzea');
  assert.ok(L.parc[0].geo);
  const s = L.sub[0];
  assert.equal(s.id, 'wc-sub-20'); assert.equal(s.parcela, 'Várzea'); assert.equal(s.cultura, 'Pêras Rochas'); assert.equal(s.cultura_sifito, 'Pereira'); assert.equal(s.variedade, 'Rocha'); assert.equal(s.plantas, 2500);
  assert.equal(s.wc['Nome da Subparcela'], 'Pereiras A', 'guarda os campos com as etiquetas do Wisecrop');
  assert.deepEqual(L.zona[0].subs, ['wc-sub-20']);
  const p = L.atv.find((a) => a.tipo === 'pulverizacao');
  assert.equal(p.data, '2026-05-10'); assert.equal(p.hora_ini, '09:00'); assert.equal(p.calda, 800);
  assert.equal(p.prods[0].q, 2.5); assert.equal(p.trab[0].h, 2); assert.equal(p.maq.length, 2);
  assert.ok(p.wc_custos);
  const prod = L.prod.find((x) => x.nome === 'CAPTANA X');
  assert.equal(prod.num_aut, 'AV 1234'); assert.equal(prod.sifito_k, 'AV1234'); assert.equal(prod.validade_aut, '2030-12-31'); assert.equal(prod.substancia, 'Captana');
  assert.equal(L.venda[0].valor, 12000); assert.equal(L.venda[0].lote, 'P-26'); assert.equal(L.venda[0].cliente, 'Central X');
  assert.equal(L.compra[0].q, 5); assert.equal(L.compra[0].fornecedor, 'Agro Lda');
  assert.equal(L.custo.length, 2, 'as compras («valor de aquisição») não contam como custo');
  assert.equal(L.inv[0].valor, 2450);
  assert.equal(L.doc.length, 2);
  const an = L.anexo.find((a) => a.nome === 'guia.jpg'); assert.equal(an.col, 'atv'); assert.ok(an.rid.includes('harvest'));
  assert.ok(L.anexo.some((a) => a.col === 'doc'), 'anexos dos documentos');
  assert.ok(L.anexo.some((a) => a.col === 'atv') && !L.anexo.some((a) => /#/.test(a.url_ext)), 'as ligações aos separadores do formulário não entram como anexos');
  assert.deepEqual(r.apagar.custo, ['wc-c-2025-1-Produtos'], 'substitui a importação antiga do relatório de custos');
  // stock final igual ao do Wisecrop: 5 comprados − 2,5 aplicados + inicial = 2,5
  const S = { ...L }; const st = C.stock(S); assert.ok(Math.abs(st[prod.id].stock - 2.5) < 1e-9);
  // rentabilidade: o custo vem dos itens importados, não do cálculo da atividade
  const cfg = { camp_inicio: '10-01', invest_modo: 'total', reparticao: 'nao' };
  const rr = C.rentab(S, 2025, cfg);
  assert.equal(rr.receitaTotal, 12000);
  assert.ok(Math.abs(rr.despesaTotal - (20 + 14 + 2450)) < 0.01);
});
