// Um registo com vários produtos (ou várias frutas) é um só registo nos relatórios: aparece uma vez, com todas as linhas dele.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const C = require('../calc.js'), R = require('../relatorios.js');
const hoje = '2026-12-26', y = C.periodo('tudo', hoje), G = (id, S, o) => R.gerar(id, S, { camp_inicio: '01-01' }, y, hoje, o || {});
const sec = (rp, t) => rp.secoes.find((s) => s.titulo === t), col = (s, h) => s.cols.findIndex((c) => c.h === h);
const P = (id, o) => ({ id, nome: 'Produto ' + id, tipo: 'Fitossanitário', unidade: 'L', num_aut: 'AV ' + id, substancia: 'sa ' + id, is_dias: 7, ...o });
const S = {
  sub: [{ id: 's1', nome: 'Pomar A', cultura: 'Pereira', area_ha: 1, parcela: 'Norte' }, { id: 's2', nome: 'Pomar B', cultura: 'Pereira', area_ha: 1, parcela: 'Norte' }, { id: 's3', nome: 'Vinha', cultura: 'Videira', area_ha: 2, parcela: 'Sul' }],
  parc: [{ id: 'pa', nome: 'Norte', parcelario: '111' }, { id: 'pb', nome: 'Sul', parcelario: '222' }], trab: [{ id: 't1', nome: 'Pessoa', num_aplicador: 'AP-1' }], maq: [],
  prod: [P('a', { dose_max_ha: 1 }), P('b'), P('c'), { id: 'n', nome: 'Adubo N', tipo: 'Fertilizante', unidade: 'kg', n: 10 }, { id: 'k', nome: 'Adubo K', tipo: 'Fertilizante', unidade: 'kg', k2o: 20 }],
  atv: [
    { id: 'x1', tipo: 'pulverizacao', data: '2026-05-01', hora_ini: '08:00', subs: ['s1', 's2'], alvo: 'Pedrado', calda: 800, prods: [{ p: 'a', q: 4 }, { p: 'b', q: 1, mot: 'Psila' }, { p: 'n', q: 5 }], trab: [{ t: 't1', h: 2 }] },
    { id: 'x2', tipo: 'pulverizacao', data: '2026-05-01', hora_ini: '08:00', subs: ['s3'], alvo: 'Míldio', calda: 400, prods: [{ p: 'c', q: 2 }] },
    { id: 'x3', tipo: 'fertilizacao', data: '2026-06-01', subs: ['s1'], prods: [{ p: 'n', q: 100 }, { p: 'k', q: 50 }] },
  ],
  doc: [
    { id: 'd1', mov: 'Entrada', tipo_mov: 'Compra', data: '2026-04-01', codigo: 'FT 1', entidade: 'Casa do Agro', linhas: [{ p: 'a', quantidade: 2, valor: 20 }, { p: 'b', quantidade: 1, valor: 10 }] },
    { id: 'd2', mov: 'Saída', tipo_mov: 'Venda', data: '2026-09-01', codigo: 'FT 2', entidade: 'Central', linhas: [{ fruta: 'Pera', quantidade: 900 }, { fruta: 'Maçã', quantidade: 700 }] },
  ],
  venda: [{ id: 'v1', doc_id: 'd2', data: '2026-09-01', doc: 'FT 2', cliente: 'Central', fruta: 'Pera', kg: 900, valor: 450, pago: 'Sim' }, { id: 'v2', doc_id: 'd2', data: '2026-09-01', doc: 'FT 2', cliente: 'Central', fruta: 'Maçã', kg: 700, valor: 300, pago: 'Sim' }],
};

test('caderno de campo: cada aplicação é um grupo com todos os produtos e conta uma vez', () => {
  const rp = G('caderno', S), s = rp.secoes[0], gs = R.grupos(s);
  assert.equal(rp.kpis.find((k) => k[0] === 'Aplicações')[1], '2'); assert.deepEqual(gs.map((g) => g.length), [3, 1]);
  assert.deepEqual(gs[0].map((r) => r[col(s, 'Produto comercial')]), ['Produto a', 'Produto b', 'Adubo N']); assert.ok(gs[0].every((r) => r[0] === 1) && gs[1][0][0] === 2, 'n.º da aplicação');
  assert.ok(s.cols.every((c, i) => c.l || R.trocos(gs[0], i, c).length === 1), 'o que é da aplicação é igual em todas as linhas');
  assert.deepEqual(gs[0].map((r) => r[col(s, 'Alvo')]), ['Pedrado', 'Psila', 'Pedrado'], 'o inimigo de cada produto, ou o da aplicação'); assert.equal(gs[1][0][col(s, 'Alvo')], 'Míldio');
});

test('conformidade: conta aplicações e junta as subparcelas com o mesmo resultado', () => {
  const rp = G('conformidade', S), s = sec(rp, 'Todos os tratamentos'), k = Object.fromEntries(rp.kpis.map((x) => [x[0], x[1]]));
  assert.equal(k['Tratamentos verificados'], '2'); assert.equal(k['Dose acima da máxima'], '1', 'uma aplicação, mesmo com duas subparcelas');
  const g = R.grupos(s).find((x) => x[0].gr === 'x1'); assert.deepEqual(g.map((r) => [r[col(s, 'Produto')], r[col(s, 'Subparcelas')]]), [['Produto a', 'Pomar A + Pomar B'], ['Produto b', 'Pomar A + Pomar B']]);
  assert.deepEqual(R.grupos(sec(rp, 'A confirmar')).map((x) => x.length), [1]);
});

test('registo eletrónico: os produtos do mesmo tratamento seguidos e cada subparcela só com a sua área', () => {
  const s = sec(G('registoue', S), 'Tratamento de superfícies'), gs = R.grupos(s); assert.deepEqual(gs.map((g) => g[0].gr), ['x1', 'x2']); assert.equal(gs[0].length, 4);
  const ia = s.cols.findIndex((c) => /^Área/.test(c.h)); assert.deepEqual(R.trocos(gs[0], ia, s.cols[ia]), [[0, 2], [2, 2]], 'a área não se junta à da subparcela seguinte, mesmo sendo igual');
  assert.equal(s.tela.rows.length, s.rows.length);
});

test('fertilizações, compras e vendas: um registo, várias linhas', () => {
  const f = sec(G('fertilizacao', S), 'Fertilizações e fertirregas'); assert.deepEqual(R.grupos(f).map((g) => g.length), [2]);
  const u = sec(G('fertilizacao', S), 'Unidades fertilizantes por subparcela'); assert.equal(u.rows.find((r) => r[0] === 'Pomar A')[col(u, 'Aplicações')], 2, 'a calda com adubo e a fertilização com dois adubos: duas aplicações');
  assert.deepEqual(R.grupos(sec(G('compras', S), 'Produtos de cada documento')).map((g) => g.length), [2]);
  const v = sec(G('vendas', S), 'Vendas'); assert.deepEqual(R.grupos(v).map((g) => g.map((r) => r[col(v, 'Fruta')])), [['Pera', 'Maçã']]); assert.equal(v.tot[col(v, 'Quilos')], 1600);
});

test('CSV com o número da aplicação; Excel com as células do registo juntas', () => {
  const rp = G('caderno', S), l = R.csv(rp).split('\r\n').filter((x) => /Produto [abc]|Adubo N/.test(x) && /Pomar|Vinha/.test(x)); assert.deepEqual(l.map((x) => x.split(';')[0]), ['1', '1', '1', '2']);
  const x = Buffer.from(R.xlsx(rp)), t = x.toString('latin1'); // o livro é guardado sem compressão
  const juntas = [...t.matchAll(/<mergeCell ref="([A-Z]+)(\d+):([A-Z]+)(\d+)"/g)]; assert.ok(juntas.length >= 8 && juntas.every((m) => m[1] === m[3] && m[4] - m[2] === 2), 'três linhas juntas em cada coluna da aplicação');
  const folha = t.slice(t.lastIndexOf('<worksheet', t.indexOf('<mergeCells')), t.indexOf('</worksheet>', t.indexOf('<mergeCells'))); assert.ok(!folha.includes('<autoFilter')); assert.equal(folha.split('Pomar A + Pomar B').length, 2, 'as subparcelas escrevem-se uma só vez');
});

test('PDF: uma aplicação nunca se parte entre duas páginas e as células do registo aparecem uma vez', (t) => {
  let jsPDF, autoTable; try { ({ jsPDF } = require('jspdf')); ({ autoTable } = require('jspdf-autotable')); } catch (e) { t.skip('jspdf não instalado'); return; }
  const muitos = { ...S, prod: [], atv: [] }; for (let i = 0; i < 60; i++) { const n = 1 + i % 5; for (let k = 0; k < n; k++) muitos.prod.push(P('z' + i + 'k' + k, { nome: 'ZZ' + i + 'K' + k + 'Z' })); muitos.atv.push({ id: 'r' + String(i).padStart(2, '0'), tipo: 'pulverizacao', data: C.addDays('2026-01-01', i), subs: ['s1'], alvo: 'QQ' + i + 'Q', prods: Array.from({ length: n }, (_, k) => ({ p: 'z' + i + 'k' + k, q: 1 })) }); }
  const pag = (S2) => { const doc = R.pdf(G('caderno', S2), jsPDF, autoTable); return doc.internal.pages.slice(1).map((p) => p.join('\n')); }, ps = pag(muitos); assert.ok(ps.length >= 4);
  for (let i = 0; i < 60; i++) { const onde = ps.map((p, j) => (p.includes('QQ' + i + 'Q') ? j : -1)).filter((j) => j >= 0); assert.equal(onde.length, 1, 'alvo ' + i); assert.equal(ps[onde[0]].split('QQ' + i + 'Q').length, 2, 'uma só vez'); for (let k = 0; k < 1 + i % 5; k++) assert.ok(ps[onde[0]].includes('ZZ' + i + 'K' + k + 'Z'), 'produto ' + k + ' da aplicação ' + i + ' na mesma página'); }
  ps.forEach((p, j) => assert.ok(p.includes('(Data)') || p.includes('Data'), 'cabeçalho na página ' + (j + 1)));
  // um registo maior do que uma página continua na seguinte, sem perder linhas
  const g = { ...S, prod: Array.from({ length: 90 }, (_, k) => P('g' + k, { nome: 'GG' + k + 'G' })), atv: [{ id: 'g', tipo: 'pulverizacao', data: '2026-01-01', subs: ['s1'], alvo: 'GRANDE', prods: Array.from({ length: 90 }, (_, k) => ({ p: 'g' + k, q: 1 })) }] }, pg = pag(g).join('\n'); for (let k = 0; k < 90; k++) assert.equal(pg.split('GG' + k + 'G').length, 2, 'produto ' + k);
});
