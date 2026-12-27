// Embalagens de quem compra a fruta (palotes, caixas…): não são vendas; vão no registo da venda e contam por empresa. Dados inventados.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const C = require('../calc.js'); globalThis.C = C;
const W = require('../agrodr-wc.js'); globalThis.WCI = W; require('../agrodr-wc2.js');
const RP = require('../repetidos.js'), F = require('../agrodr-fatura.js'), I = require('../agrodr-impia.js');
const PAL = { id: 'p', nome: 'Palotes', tipo: 'Embalagem', unidade: 'palote' };
const pal = (n, o) => ({ p: 'p', produto: 'Palotes', quantidade: n, valor: 0, ...(o || {}) });
const fr = (f, kg, v) => ({ fruta: f, produto: f, quantidade: kg, unidade: 'kg', valor: v });
const base = () => ({
  prod: [PAL], embal: [{ id: 'e', nome: 'Palote' }], ent: [{ id: 'x', nome: 'Frutas Um', nif: '1' }], atv: [], compra: [], receita: [],
  doc: [
    { id: 'wc-doc-1', mov: 'Entrada', data: '2026-06-20', entidade: 'Frutas Um', codigo: 'GT 1/5', tipo_mov: 'Transferência', valor: 0, pago: 'Não', linhas: [pal(60)] },
    { id: 'wc-doc-2', mov: 'Saída', data: '2026-07-01', entidade: 'Frutas Um', codigo: 'F 1', tipo_mov: 'Venda', valor: 400, linhas: [fr('Ameixa', 1000, 400), pal(40)] },
    { id: 'wc-doc-3', mov: 'Saída', data: '2026-08-01', entidade: 'Frutas Um', codigo: 'F 2', tipo_mov: 'Venda', valor: 900, linhas: [fr('Pera', 3000, 900)] },
    { id: 'wc-mov-9', ger: true, mov: 'Saída', data: '2026-08-01', entidade: '', codigo: 'F2', tipo_doc: 'Movimento interno', tipo_mov: 'Outro', linhas: [pal(15, { q_stock: 15 })] },
    { id: 'wc-mov-8', ger: true, mov: 'Saída', data: '2026-09-01', entidade: '', codigo: '', tipo_doc: 'Movimento interno', tipo_mov: 'Outro', linhas: [pal(3, { q_stock: 3 })] },
  ],
  venda: [
    { id: 'wc-venda-2-0', data: '2026-07-01', doc: 'F 1', cliente: 'Frutas Um', fruta: 'Ameixa', kg: 1000, valor: 400 },
    { id: 'wc-venda-2-1', data: '2026-07-01', doc: 'F 1', cliente: 'Frutas Um', fruta: 'Palotes', kg: 40, valor: 0 },
    { id: 'wc-venda-3-0', data: '2026-08-01', doc: 'F 2', cliente: 'Frutas Um', fruta: 'Pera', kg: 3000, valor: 900 },
  ],
});
const aplicar = (S) => { const r = W.arrumarEmbs(S), T = { ...S }; ['doc', 'venda', 'prod'].forEach((c) => { const m = new Map(r[c].map((o) => [o.id, o])); T[c] = S[c].map((o) => m.get(o.id) || o); }); Object.entries(r.apagar).forEach(([c, ids]) => { T[c] = T[c].filter((o) => !ids.includes(o.id)); }); return [T, r]; };

test('nomes: singular, plural e o que é embalagem', () => {
  const E = C.embIx({ prod: [PAL, { id: 'z', nome: 'Caixa de inseticida', tipo: 'Fitossanitário' }], embal: [{ nome: 'Palote' }] });
  assert.equal(C.embTxt([{ tipo: 'Palote', n: 1 }]), '1 palote'); assert.equal(C.embTxt([{ tipo: 'Palote', n: 48 }, { tipo: 'Contentor', n: 2 }]), '48 palotes + 2 contentores');
  assert.equal(C.embK('Palotes'), C.embK('palote')); assert.equal(C.embNome('bins', null), 'Bin'); assert.equal(C.embNome('Embalagens', null), 'Embalagem');
  assert.ok(C.ehEmb('PALOTES', E)); assert.ok(!C.ehEmb('Caixa de inseticida', E)); assert.ok(!C.ehEmb('Ameixa', E));
});
test('as vendas de palotes a 0 € passam para a venda da fruta, sem mudar valores, quilos nem stock', () => {
  const S = base(), [T, r] = aplicar(S);
  assert.deepEqual(r.apagar.venda, ['wc-venda-2-1']); assert.deepEqual(r.apagar.doc, ['wc-mov-9']); // o movimento solto com o número da fatura junta-se a ela
  assert.deepEqual(T.venda.map((v) => [v.id, C.embTxt(v.embs)]), [['wc-venda-2-0', '40 palotes'], ['wc-venda-3-0', '15 palotes']]);
  const g = T.doc.find((d) => d.id === 'wc-doc-1'); assert.deepEqual([g.tipo_mov, g.tipo_doc, g.pago, g.linhas.length, g.embs[0].n], ['Embalagens recebidas', 'Guia de transporte', '', 0, 60]);
  assert.deepEqual(T.doc.find((d) => d.id === 'wc-doc-2').linhas.map((l) => l.fruta), ['Ameixa']);
  const soma = (xs, k) => xs.reduce((t, v) => t + C.N(v[k]), 0), fruta = S.venda.filter((v) => v.fruta !== 'Palotes'); assert.equal(soma(T.venda, 'valor'), soma(fruta, 'valor')); assert.equal(soma(T.venda, 'kg'), soma(fruta, 'kg'));
  assert.equal(C.stock(T).p.stock, -18); // antes: só contavam os dois movimentos feitos no AgroDR (−15 e −3)
  const m = T.doc.find((d) => d.id === 'wc-mov-8'); assert.deepEqual([m.entidade, m.ent, m.emb_sug], ['Frutas Um', 'x', 1]); assert.match(m.notas, /indicada pelo AgroDR/);
  assert.equal(T.prod[0].stock_inicial, -20);
});
test('correr outra vez não muda mais nada, e um valor em euros impede a mudança', () => {
  const [T] = aplicar(base()), r = W.arrumarEmbs(T); assert.deepEqual([r.doc, r.venda, r.prod, r.apagar], [[], [], [], { doc: [], venda: [], compra: [], receita: [] }]);
  const S = base(); S.doc[1].linhas[1].valor = 80; S.venda[1].valor = 80; const q = W.arrumarEmbs(S); assert.ok(!q.apagar.venda.length); assert.ok(!q.doc.some((d) => d.id === 'wc-doc-2'));
});
test('conta por empresa: recebidas, entregues com a fruta e por devolver, com o saldo do ano anterior', () => {
  const [T] = aplicar(base()), [c] = C.embContas(T, null, {}); assert.deepEqual([c.empresa, c.tipo, c.rec, c.fruta, c.vazias, c.saldo, c.ult], ['Frutas Um', 'Palote', 60, 55, 3, 2, '2026-09-01']);
  const D = { doc: [{ id: 'a', mov: 'Entrada', data: '2025-06-01', entidade: 'E', embs: [{ tipo: 'Palote', n: 10 }], tipo_mov: 'Embalagens recebidas' }, { id: 'b', mov: 'Saída', data: '2026-07-01', entidade: 'E', linhas: [fr('Uva', 900, 1)], embs: [{ tipo: 'Palotes', n: 4 }] }], venda: [{ id: 'v', data: '2026-07-02', cliente: 'e', fruta: 'Uva', kg: 10, valor: 1, emb_n: 1, emb_tipo: 'Palote' }] };
  const [k] = C.embContas(D, 2025, {}); assert.deepEqual([k.ant, k.rec, k.fruta, k.saldo], [10, 0, 5, 5]); // campanha 2025: outubro de 2025 a setembro de 2026
  const [a] = C.embContas(D, 2024, {}); assert.deepEqual([a.ant, a.rec, a.saldo], [0, 10, 10]);
});
test('avisos: saíram mais do que entraram, e a fatura repetida é apontada', () => {
  const d = (id, n) => ({ id, mov: 'Saída', data: '2026-07-0' + n, entidade: 'E', codigo: 'F 7', linhas: [fr('Uva', 900, 1)], embs: [{ tipo: 'Palote', n: 9 }] });
  const S = { prod: [], doc: [{ id: 'a', mov: 'Entrada', data: '2026-06-01', entidade: 'E', embs: [{ tipo: 'Palote', n: 10 }], tipo_mov: 'Embalagens recebidas' }, d('b', 1)], venda: [] };
  assert.equal(C.embAlertas(S, {}, '2026-07-20').length, 0); assert.match(C.embAlertas(S, {}, '2026-12-01')[0].t, /tem 1 palote por devolver/);
  S.doc.push(d('c', 2)); const [x] = C.embAlertas(S, {}, '2026-07-20'); assert.equal(x.n, 'aviso'); assert.match(x.t, /saíram mais 8 palotes do que entraram\. O documento F 7 está registado mais do que uma vez/);
  assert.ok(!C.alertas({ ...S, atv: [], sub: [], compra: [] }, { auto: { embal: false } }, '2026-07-20').some((z) => z.ir === '#embalagens'));
});
test('uma linha por venda, com as frutas e as embalagens; a guia de remessa não conta duas vezes', () => {
  const S = { doc: [{ id: 'g', mov: 'Saída', tipo_doc: 'Guia de remessa', codigo: 'GR 1', data: '2026-08-01', entidade: 'E', linhas: [fr('Pera', 4000, 0)], embs: [{ tipo: 'Palote', n: 13 }] }, { id: 'f', mov: 'Saída', tipo_doc: 'Fatura', codigo: 'FT 1', data: '2026-08-09', entidade: 'E', linhas: [fr('Pera', 4000, 1600), fr('Uva', 500, 300)], embs: [{ tipo: 'Caixa', n: 20 }] }],
    venda: [{ id: 'f-v0', doc_id: 'f', guia: 'g', data: '2026-08-09', doc: 'FT 1', cliente: 'E', fruta: 'Pera', kg: 4000, valor: 1600, embs: [{ tipo: 'Caixa', n: 20 }] }, { id: 'f-v1', doc_id: 'f', data: '2026-08-09', fruta: 'Uva', kg: 500, valor: 300, embs: [] }, { id: 's', data: '2026-08-10', fruta: 'Uva', kg: 100, valor: 50, emb_n: 2, emb_tipo: 'Palote' }] };
  const g = C.vendasJuntas(S.venda, S); assert.equal(g.length, 2); assert.deepEqual([g[0].vs.length, g[0].kg, g[0].valor, C.embTxt(g[0].todas), g[0].guias[0].codigo], [2, 4500, 1900, '20 caixas + 13 palotes', 'GR 1']); assert.equal(C.embTxt(g[1].todas), '2 palotes');
  const c = C.embContas(S, null, {}); assert.deepEqual(c.map((x) => [x.tipo, x.saldo]).sort(), [['Caixa', -20], ['Palote', -13], ['Palote', -2]].sort());
  const R = C.remessas(S); assert.equal(R.guias[0].embs[0].n, 13); assert.equal(R.guias[0].kg, 4000);
});
test('guia só de embalagens: não é guia de remessa, não tem fruta por faturar nem valor em stock', () => {
  const S = { prod: [PAL], compra: [], atv: [], venda: [], doc: [{ id: 'a', mov: 'Saída', tipo_doc: 'Guia de transporte', tipo_mov: 'Embalagens entregues', data: '2026-08-01', entidade: 'E', embs: [{ tipo: 'Palote', n: 5 }], linhas: [] }] };
  assert.ok(C.ehDocEmb(S.doc[0], C.embIx(S))); assert.equal(C.remessas(S).guias.length, 0); assert.equal(C.stock(S).p.stock, -5);
});
test('faturas: «Palotes 64» é lido como embalagem e não estraga a descrição da fruta', () => {
  const ler = (t) => F.embalagens(F.linhasDeTexto(t)).map((e) => [e.tipo.toLowerCase(), e.n]);
  assert.deepEqual(ler('PALOTES  64'), [['palotes', 64]]); assert.deepEqual(ler('PAL  Palotes  UN  64,000  0,00  0,00  23%'), [['palotes', 64]]); assert.deepEqual(ler('Entrega de 40 palotes em 12-05-2026'), [['palotes', 40]]);
  assert.deepEqual(ler('Palotes  2  un  45,00  90,00'), []); assert.deepEqual(ler('Ameixa em palotes  8230  kg  0,50  4115,00'), []); assert.deepEqual(ler('Caixa Geral de Depósitos 1234'), []);
  const r = F.analisar(F.linhasDeTexto('Descrição  Qtd  Un  Preço  Total\nAmeixa  8000  kg  0,50  4000,00\nPalotes  40\nTotal  4000,00')); assert.equal(r.linhas.length, 1); assert.equal(r.linhas[0].desc, 'Ameixa'); assert.deepEqual(r.embs.map((e) => e.n), [40]);
});
test('importar ficheiros: a linha dos palotes junta-se à fruta do mesmo documento', () => {
  const [t] = I.lerCSV('Data;Cliente;Documento;Fruta;Quilos;Valor\n2026-07-01;X;F1;Palotes;40;0\n2026-07-01;X;F1;Ameixa;1000;400\n2026-07-02;X;F2;Palotes;5;0\n');
  const ps = I.propor(t.linhas, I.detetar(t.linhas)); assert.deepEqual(ps.map((p) => [p.fruta, p.emb_n, !!p.soEmb]), [['Ameixa', 40, false], ['Palotes', 5, true]]); assert.match(I.avisos(ps[1])[0], /só embalagens/);
  assert.equal(I.campoDe('N.º de embalagens'), 'emb_n'); assert.equal(I.campoDe('Tipo de embalagem'), 'emb_tipo');
});
test('registos repetidos: a mesma guia de embalagens sem número, e as embalagens na comparação', () => {
  const g = (id, n, o) => ({ id, mov: 'Entrada', data: '2026-06-01', entidade: 'E', tipo_doc: 'Guia de transporte', tipo_mov: 'Embalagens recebidas', linhas: [], embs: [{ tipo: 'Palote', n }], ...(o || {}) });
  assert.equal(RP.grupos({ doc: [g('a', 10), g('b', 10)] }).length, 1); assert.equal(RP.grupos({ doc: [g('a', 10), g('b', 12)] }).length, 0); assert.equal(RP.grupos({ doc: [g('a', 10, { codigo: 'G1' }), g('b', 10, { codigo: 'G2' })] }).length, 0);
  const l = RP.comparar('doc', [g('a', 10), { ...g('b', 0), embs: [], linhas: [pal(10)] }], {}, {}).find((x) => x.l === 'Embalagens'); assert.deepEqual([l.v, l.dif], [['10 palotes', '10 palotes'], false]);
});

test('acertos, abastecimentos e movimentos internos não são compras nem vendas por pagar', () => {
  const m = (tipo_mov, tipo_doc, o) => C.ehMovStock({ mov: 'Saída', tipo_mov, tipo_doc, linhas: [], ...(o || {}) });
  ['Acerto de stock', 'Transferência', 'Abastecimento de combustível', 'Desperdício', 'Roubo', 'Colheita'].forEach((t) => assert.ok(m(t), t));
  assert.ok(m('Outro', 'Movimento interno')); assert.ok(m('', 'Movimento interno'));
  ['Venda', 'Compra', 'Revenda', 'Nota de crédito', 'Remessa ao comprador', 'Outro', ''].forEach((t) => assert.ok(!m(t, 'Fatura'), t));
  assert.ok(!m('Venda', 'Movimento interno')); assert.ok(!m('Embalagens entregues', 'Movimento interno')); assert.ok(!C.ehMovStock(null));
  assert.ok(!m('Transferência', 'Fatura', { servicos: [{ desc: 'Transporte', valor: 50 }] })); // com um serviço há uma despesa a pagar
});
test('o vencimento de um acerto de stock não dá aviso de pagamento em falta', () => {
  globalThis.window = globalThis.window || globalThis; require('../agrodr-prazos.js');
  const d = (o) => ({ mov: 'Entrada', data: '2026-01-01', data_venc: '2026-02-01', pago: 'Não', codigo: 'X1', ...o });
  assert.equal(C.prazos({ doc: [d({ tipo_mov: 'Acerto de stock' })] }, {}, '2026-03-01').length, 0);
  assert.equal(C.prazos({ doc: [d({ tipo_mov: 'Compra' })] }, {}, '2026-03-01').length, 1);
});

test('totais dos documentos: a venda sem taxa conta com a das Definições, e o que já tem IVA fica igual', () => {
  const S = { venda: [{ id: 'wc-venda-1-0', valor: 100 }, { id: 'v2', doc_id: 'b', valor: 100, iva: 0 }, { id: 'v3', doc_id: 'c', valor: 100, iva: 6 }] }, T = C.docTotais(S, { iva_venda: 6 });
  assert.deepEqual(T({ id: 'wc-doc-1', valor: 100, valor_iva: 100 }), { base: 100, iva: 6, total: 106, semTaxa: true });
  assert.deepEqual(T({ id: 'b', valor: 100, valor_iva: 100 }), { base: 100, iva: 0, total: 100, semTaxa: false }); // taxa 0 % indicada
  assert.deepEqual(T({ id: 'c', valor: 100, valor_iva: 106 }), { base: 100, iva: 6, total: 106, semTaxa: false });
  assert.deepEqual(T({ id: 'd', linhas: [{ valor: 10, iva: 23 }], servicos: [{ valor: 10, valor_iva: 10.6 }] }), { base: 20, iva: 2.9, total: 22.9, semTaxa: false });
  assert.deepEqual(T({ id: 'e' }), { base: 0, iva: 0, total: 0, semTaxa: false });
});
test('relatório de compras: uma compra importada com documento conta uma só vez', () => {
  const R = require('../relatorios.js'), S = { prod: [{ id: 'g', nome: 'Gasóleo', tipo: 'Combustível', unidade: 'L' }], doc: [{ id: 'wc-doc-5', mov: 'Entrada', data: '2026-03-01', tipo_mov: 'Compra', entidade: 'P', codigo: 'F9', valor: 50, valor_iva: 61.5, pago: 'Sim', linhas: [{ p: 'g', produto: 'Gasóleo', quantidade: 40, valor: 50, iva: 23 }] }], compra: [{ id: 'wc-compra-5-0', data: '2026-03-01', prod: 'g', q: 40, valor: 50, fornecedor: 'P' }, { id: 'solta', data: '2026-03-02', prod: 'g', q: 1, valor: 2, fornecedor: 'P' }], venda: [], cfg: [] };
  const r = R.gerar('compras', S, {}, C.campanhaDe ? C.campanhaDe('2026-03-01', {}) : 2025, '2026-04-01', {}), k = Object.fromEntries(r.kpis.map((x) => [x[0], x[1]]));
  assert.equal(Math.round(k['Compras (entradas)'] * 100) / 100, 63.96); assert.equal(k.Documentos, 2);
});
