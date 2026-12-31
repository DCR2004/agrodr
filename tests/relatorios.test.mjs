// Testes dos relatórios (PDF, Excel, CSV) com a exploração de exemplo.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const C = require('../calc.js'); globalThis.C = C; require('../fruta.js');
const R = require('../relatorios.js');
const XL = require('../xlsx-lite.js');
const cfg = { camp_inicio: '10-01', custo_hora: 7.5, janela_dias: 10, reparticao: 'nao', invest_modo: 'amortizar', auto: {} };
const hoje = '2026-12-15';
const E = C.exemplo(hoje);
const S = {}; ['sub', 'prod', 'compra', 'venda', 'receita', 'custo', 'inv', 'trab', 'maq', 'tarefa', 'atv', 'cfg', 'setor', 'ent'].forEach((k) => { S[k] = E[k] || []; });
const y = C.camp(hoje, cfg) - 1;

// Lê um ZIP sem compressão e devolve { nome: texto }; confirma assinaturas e CRC.
function unzip(b) {
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength); const out = {}; let p = 0;
  const crcT = new Uint32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  while (dv.getUint32(p, true) === 0x04034b50) {
    const crc = dv.getUint32(p + 14, true), tam = dv.getUint32(p + 18, true), nl = dv.getUint16(p + 26, true);
    const nome = new TextDecoder().decode(b.subarray(p + 30, p + 30 + nl)); const d = b.subarray(p + 30 + nl, p + 30 + nl + tam);
    let c = 0xffffffff; for (const x of d) c = crcT[(c ^ x) & 0xff] ^ (c >>> 8); assert.equal((c ^ 0xffffffff) >>> 0, crc, 'CRC de ' + nome);
    out[nome] = new TextDecoder().decode(d); p += 30 + nl + tam;
  }
  assert.equal(dv.getUint32(b.length - 22, true), 0x06054b50, 'fim do ZIP');
  return out;
}

test('todos os relatórios geram-se sem erros', () => {
  for (const [id] of R.LISTA) {
    const rp = R.gerar(id, S, cfg, y, hoje, { agora: '2026-12-15T12:00:00Z' });
    assert.ok(rp.titulo && rp.secoes.length, id);
    rp.secoes.filter((s) => s.cols).forEach((s) => s.rows.forEach((r) => assert.equal(r.length, s.cols.length, id + ' / ' + s.titulo)));
  }
});

test('lucros e prejuízos batem com o cálculo de rentabilidade', () => {
  const r = C.rentab(S, y, cfg);
  const rp = R.gerar('rentabilidade', S, cfg, y, hoje);
  assert.equal(rp.kpis.find((k) => k[0] === 'Resultado sem IVA')[1], r.resultado);
  assert.equal(rp.kpis.find((k) => k[0] === 'Resultado com IVA')[1], r.resultado_i);
  assert.ok(r.despesaTotal_i >= r.despesaTotal);
  const sub = rp.secoes.find((s) => s.titulo === 'Por subparcela');
  const soma = sub.rows.reduce((t, x) => t + x[7], 0);
  assert.ok(Math.abs(soma - r.rows.filter((x) => x.receita || x.despesa || x.area).reduce((t, x) => t + x.resultado_i, 0)) < 0.05, 'os valores do relatório são com IVA');
  assert.ok(rp.subtitulo.endsWith('Valores com IVA'));
  assert.ok(rp.secoes.some((s) => s.tipo === 'grafico' && /hectare, por cultura/.test(s.titulo)));
});

test('caderno de campo traz as aplicações com IS e aplicador', () => {
  const rp = R.gerar('caderno', S, cfg, y, hoje);
  const t = rp.secoes[0];
  assert.equal(t.rows.length, 2);
  const iIS = t.cols.findIndex((c) => c.h.startsWith('IS')), iAp = t.cols.findIndex((c) => c.h === 'Aplicador');
  assert.ok(t.rows.every((r) => r[iIS] > 0));
  assert.ok(t.rows.some((r) => /AP-0000/.test(r[iAp])));
});

test('rega usa o caudal do setor quando falta o volume', () => {
  const rp = R.gerar('rega', S, cfg, y, hoje);
  const reg = rp.secoes.find((s) => s.titulo === 'Registos de rega');
  assert.equal(reg.rows.length, 2);
  assert.equal(reg.rows[0][4], 48); // 6 h × 8 m³/h
});

test('nutrientes aplicados (N-P-K)', () => {
  const rp = R.gerar('fertilizacao', S, cfg, y, hoje);
  const n = rp.kpis.find((k) => k[0] === 'N aplicado')[1];
  assert.ok(Math.abs(n - (450 + 60) * 0.15) < 0.01, 'N total = (450 + 60) kg × 15 %');
});

test('Excel válido: ZIP, folhas e números', () => {
  const rp = R.gerar('rentabilidade', S, cfg, y, hoje);
  const z = unzip(R.xlsx(rp));
  assert.ok(z['xl/workbook.xml'].includes('<sheet name="Resumo"'));
  const folhas = Object.keys(z).filter((k) => k.startsWith('xl/worksheets/'));
  assert.equal(folhas.length, 1 + rp.secoes.filter((s) => s.cols).length);
  assert.ok(/<c r="B\d+" s="7"><v>-?\d/.test(z['xl/worksheets/sheet1.xml']), 'valores em euros como números');
  const b = XL.livro([{ nome: 'a/b[c]', cols: [{ h: 'x', f: 'txt' }], rows: [['<&>']] }]);
  const z2 = unzip(b);
  assert.ok(z2['xl/workbook.xml'].includes('name="a b c"'));
  assert.ok(z2['xl/worksheets/sheet1.xml'].includes('&lt;&amp;&gt;'));
});

test('CSV com ponto e vírgula e vírgula decimal', () => {
  const semIva = { ...cfg, iva_modo: 'sem' };
  const csv = R.csv(R.gerar('vendas', S, semIva, y, hoje));
  assert.ok(csv.startsWith('﻿'));
  assert.ok(/;9310;|;9310,?\d*;/.test(csv) || csv.includes('9310'));
  assert.ok(!/\d\.\d{2};/.test(csv.split('\r\n').slice(3).join('\n')), 'sem ponto decimal');
});

test('PDF com jsPDF quando disponível', async (t) => {
  let jsPDF, autoTable;
  try { ({ jsPDF } = require('jspdf')); ({ autoTable } = require('jspdf-autotable')); } catch (e) { t.skip('jspdf não instalado'); return; }
  const rp = R.gerar('rentabilidade', S, cfg, y, hoje);
  const doc = R.pdf(rp, jsPDF, autoTable);
  const pdf = Buffer.from(doc.output('arraybuffer'));
  assert.equal(pdf.subarray(0, 5).toString(), '%PDF-');
  assert.ok(doc.internal.getNumberOfPages() >= 1);
  assert.equal(R.limpa('−1 234 €'), '-1 234 €');
});

test('filtro de localização: as partes das subparcelas somam o total', () => {
  const tot = C.rentab(S, y, cfg);
  const subs = S.sub.map((s) => s.id);
  let somaRes = 0;
  subs.forEach((id) => {
    const rp = R.gerar('rentabilidade', S, { ...cfg, loc_gerais: 'nao' }, y, hoje, { loc: { sub: [id] } });
    somaRes += rp.kpis.find((k) => k[0] === 'Resultado sem IVA')[1];
  });
  // sem custos gerais repartidos, a soma das subparcelas = resultado total menos os custos gerais
  assert.ok(Math.abs(somaRes - (tot.resultado + tot.geralTot - tot.outrasGeral)) < 0.05, String(somaRes));
  let somaG = 0;
  subs.forEach((id) => { somaG += R.gerar('rentabilidade', S, cfg, y, hoje, { loc: { sub: [id] } }).kpis.find((k) => k[0] === 'Resultado sem IVA')[1]; });
  assert.ok(Math.abs(somaG - tot.resultado) < 0.05, 'com custos gerais proporcionais: ' + somaG + ' vs ' + tot.resultado);
});

test('filtro por parcela, cultura e escolha de secções', () => {
  const p0 = S.sub[0].parcela;
  const ids = C.subsDaEscolha(S, { parcela: [p0] });
  assert.deepEqual(ids, S.sub.filter((s) => s.parcela === p0).map((s) => s.id));
  assert.equal(C.subsDaEscolha(S, {}), null);
  const rp = R.gerar('caderno', S, cfg, y, hoje, { loc: { cultura: ['Videira'] } });
  rp.secoes.filter((s) => s.cols).forEach((s) => s.rows.forEach((r) => assert.ok(!String(r[1]).includes('Pomar'), 'só a vinha')));
  const full = R.gerar('custos', S, cfg, y, hoje);
  const menos = R.gerar('custos', S, cfg, y, hoje, { semSecoes: [full.secoes[0].titulo], semKpis: true });
  assert.equal(menos.secoes.length, full.secoes.length - 1);
  assert.equal(menos.kpis.length, 0);
  assert.deepEqual(menos.secoesDisp, full.secoesDisp);
});
test('novos relatórios: presenças, registo diário, análises e NDVI', () => {
  const S = { atv: [{ id: '1', tipo: 'analise', data: '2026-03-01', subs: [], tipo_analise: 'Solo', resultados: 'pH 6' }, { id: '2', tipo: 'operacao', operacao: 'Poda', data: '2026-03-02', trab: [{ t: 't1', h: 4 }], subs: [] }], trab: [{ id: 't1', nome: 'Ana', custo_hora: 5 }], presenca: [{ data: '2026-03-02', trab: 't1', entrada: '08:00', saida: '17:00', pausa_min: 60 }], parc: [{ nome: 'P1', area_ha: 2, ndvi: [{ d: '2026-02-01', v: 0.7 }, { d: '2026-03-01', v: 0.35 }] }], sub: [], prod: [], compra: [], doc: [], cfg: [] };
  const y = C.periodo('tudo', '2026-12-18');
  const p = R.gerar('presencas', S, {}, y, '2026-12-18', {}); assert.equal(p.secoes[1].rows[0][5], 8);
  const d = R.gerar('diario', S, {}, y, '2026-12-18', {}); assert.deepEqual(d.secoes[0].rows[0].slice(1), ['Ana', 'Poda', 'Geral', 4, 20]);
  const a = R.gerar('analises', S, {}, y, '2026-12-18', {}); assert.equal(a.secoes[0].rows[0][4], 'pH 6');
  const n = R.gerar('ndvi', S, {}, y, '2026-12-18', {}); assert.equal(n.secoes[1].rows[0][3], 0.35); assert.equal(n.secoes[1].rows[0][4], 'Vigor baixo');
});

test('a rentabilidade com IVA soma o IVA de cada categoria', () => {
  const r = C.rentab(S, y, cfg), v = C.rentabCom(r), K = ['pr', 'mo', 'eq', 'sv', 'inf', 'out', 'am'];
  v.rows.forEach((x, i) => {
    assert.ok(Math.abs(K.reduce((t, k) => t + x[k], 0) + x.rep - r.rows[i].despesa_i) < 0.01, x.nome);
    assert.ok(Math.abs(x.receita + x.outras - r.rows[i].receita_i) < 0.01);
  });
  assert.ok(Math.abs(v.despesaTotal - (v.rows.reduce((t, x) => t + x.direta, 0) + v.geralTot)) < 0.01);
  assert.equal(C.rentabVer(S, y, { ...cfg, iva_modo: 'sem' }).despesaTotal, C.rentab(S, y, { ...cfg, iva_modo: 'sem' }).despesaTotal);
});

test('stock e compras com IVA: a taxa da compra, a da linha do documento ou a do produto', () => {
  const S2 = { cfg: [], sub: [], trab: [], maq: [], atv: [], venda: [], custo: [], inv: [], receita: [], embal: [],
    prod: [{ id: 'p1', nome: 'Adubo', tipo: 'Fertilizante', unidade: 'kg' }, { id: 'p2', nome: 'Calda', tipo: 'Fitossanitário', unidade: 'kg' }],
    doc: [{ id: 'wc-doc-9', mov: 'Entrada', linhas: [{ produto: 'Adubo', quantidade: 10, valor: 100, iva: 6 }] }],
    compra: [{ id: 'wc-compra-9-0', data: '2026-02-01', prod: 'p1', q: 10, valor: 100 }, { id: 'c2', data: '2026-02-02', prod: 'p2', q: 1, valor: 50, iva: 13 }] };
  const tx = C.taxasCompra(S2, {}), ts = C.taxasStock(S2, {});
  assert.deepEqual(S2.compra.map(tx), [6, 13]);
  assert.deepEqual(S2.prod.map(ts), [6, 13]);
  const rp = R.gerar('stock', S2, {}, C.periodo('tudo', '2026-12-27'), '2026-12-27', {});
  assert.deepEqual(rp.secoes[0].rows.map((x) => [x[0], x[8], x[9]]), [['Adubo', 10.6, 106], ['Calda', 56.5, 56.5]]);
  assert.deepEqual(rp.secoes[1].rows.map((x) => [x[5], x[6]]), [[10.6, 106], [56.5, 56.5]]); // preço unitário e valor
});

test('o custo das máquinas no relatório é o das linhas dos registos', () => {
  const S3 = { cfg: [], sub: [], trab: [], prod: [], maq: [{ id: 'm1', nome: 'Trator', tipo: 'Trator', custo_hora: 20 }], atv: [{ id: 'a1', tipo: 'operacao', data: '2026-03-01', subs: [], trab: [], prods: [], maq: [{ m: 'm1', h: 2, ch: 10, iva: 0 }] }] };
  assert.equal(R.gerar('maquinas', S3, {}, C.periodo('tudo', '2026-12-27'), '2026-12-27', {}).secoes[0].rows[0][3], 20);
});

test('colheita e vendas: anos, pistas e acertos; não usa a localização', () => {
  const D = { ...S, atv: S.atv.concat({ id: 'k1', tipo: 'colheita', data: '2024-07-10', fruta: 'Ameixa', kg: 1000, subs: [S.sub[0].id] }), venda: S.venda.concat({ ...S.venda.find((v) => /pera/i.test(v.fruta)), id: 'kv', kg: 5000 }), acerto: [{ id: 'k2', ano: 2024, fruta: 'Ameixa', kg: 400, sentido: 'Saída', motivo: 'Oferta' }] };
  const tudo = { tipo: 'tudo', de: '', ate: '' }, rp = R.gerar('fruta', D, cfg, tudo, hoje, { loc: { sub: [S.sub[0].id] } });
  const l = rp.secoes[0].rows.find((r) => r[0] === '2024'); assert.deepEqual(l.slice(1), ['Ameixa', 1000, 0, 0, -400, 600, 'Por vender']);
  assert.ok(rp.secoes.some((x) => x.titulo === 'Onde pode estar a diferença' && x.rows.length >= 1)); assert.equal(rp.secoes[rp.secoes.length - 1].rows[0][2], -400);
  const dec = R.gerar('fruta', { ...S, venda: [], atv: [{ id: 'd1', tipo: 'colheita', data: '2024-08-10', fruta: 'Pera', kg: 100.22, subs: [] }], acerto: [{ id: 'd2', ano: 2024, fruta: 'Pera', kg: 50.1, sentido: 'Saída' }] }, cfg, tudo, hoje).secoes[0];
  assert.equal(dec.cols[2].f, 'n2'); assert.deepEqual(dec.rows[0].slice(2, 7), [100.22, 0, 0, -50.1, 50.12]); assert.equal(rp.secoes[0].cols[2].f, 'n0'); // com decimais, as contas batem certo
  assert.equal(rp.avisos.length, 1); assert.equal(R.gerar('fruta', D, cfg, { tipo: 'datas', de: '2024-01-01', ate: '2024-12-31' }, hoje).secoes[0].rows.length, 1);
});
test('registo de tempos: uma folha por trabalhador e mês, com totais da semana e lugar para assinar', () => {
  const t = S.trab[0].id, D = { ...S, ordem: [], presenca: [], atv: [{ id: 't1', tipo: 'operacao', data: '2026-07-01', subs: [], hora_ini: '08:00', hora_fim: '12:00', trab: [{ t, h: 4 }, { t: S.trab[1].id, h: 4 }] }, { id: 't2', tipo: 'operacao', data: '2026-07-01', subs: [], hora_ini: '13:00', hora_fim: '17:00', trab: [{ t, h: 4 }] }, { id: 't3', tipo: 'operacao', data: '2026-06-30', subs: [], hora_ini: '08:00', hora_fim: '12:00', trab: [{ t, h: 4 }] }] };
  const per = { tipo: 'datas', de: '2026-07-01', ate: '2026-07-31' }, rp = R.gerar('tempos', D, cfg, per, hoje, { trab: [t] }), s = rp.secoes[0];
  assert.equal(rp.secoes.length, 1); assert.equal(s.folha, true); assert.equal(s.visto.length, 2); assert.deepEqual([s.rows[0][0], s.rows[0][2], s.rows[0][3], s.rows[0][4], s.rows[0][5]], ['2026-07-01', '08:00', '12:00–13:00', '17:00', 8]);
  assert.equal(s.rows[1][4], 'Semana 27'); assert.equal(s.rows[1][5], 12); assert.equal(s.tot[5], 8); assert.match(rp.nota, /202\.º/);
  assert.equal(R.gerar('tempos', D, cfg, per, hoje, {}).secoes.length, 3);
});
