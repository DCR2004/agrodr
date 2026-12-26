// Registos repetidos: o que conta como o mesmo registo, a comparação e a junção num só.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const C = require('../calc.js'), RP = require('../repetidos.js');

const S0 = () => ({ sub: [{ id: 's1', nome: 'Pomar', area_ha: 2 }, { id: 's2', nome: 'Vinha', area_ha: 1 }], prod: [{ id: 'p1', nome: 'Cobre', unidade: 'kg' }, { id: 'p2', nome: 'Óleo', unidade: 'L' }], trab: [{ id: 't1', nome: 'Rui', custo_hora: 10 }, { id: 't2', nome: 'Ana' }], maq: [{ id: 'm1', nome: 'Trator', custo_hora: 20 }, { id: 'm2', nome: 'Destroçador' }] });
const d = '2026-05-10';
const par = (col, a, b) => { const r = RP.par(col, { id: 'a', ...a }, { id: 'b', ...b }); assert.equal(RP.par(col, { id: 'b', ...b }, { id: 'a', ...a }), r, 'a regra tem de dar o mesmo nos dois sentidos'); return r; };

test('tratamentos: mesmo dia, uma subparcela e um produto em comum', () => {
  const a = { tipo: 'pulverizacao', operacao: 'Pulverização', data: d, subs: ['s1', 's2'], prods: [{ p: 'p1', q: 2 }, { p: 'p2', q: 1 }] };
  assert.ok(par('atv', a, { ...a, subs: ['s2'], prods: [{ p: 'p1', q: 5 }] }));
  assert.ok(!par('atv', a, { ...a, data: '2026-05-11' }), 'noutro dia não');
  assert.ok(!par('atv', { ...a, subs: ['s1'] }, { ...a, subs: ['s2'] }), 'noutra subparcela não');
  assert.ok(!par('atv', { ...a, prods: [{ p: 'p1', q: 2 }] }, { ...a, prods: [{ p: 'p2', q: 2 }] }), 'com outro produto não');
  assert.ok(!par('atv', a, { ...a, tipo: 'fertilizacao' }), 'de outro tipo não');
});

test('operações: a mesma máquina em horas que se cruzam, ou a mesma pessoa com as mesmas horas', () => {
  const a = { tipo: 'operacao', operacao: 'Triturar', data: d, subs: ['s1', 's2'], hora_ini: '18:00', hora_fim: '19:45', trab: [{ t: 't1', h: 1.75 }], maq: [{ m: 'm1', h: 1.75 }], prods: [] };
  assert.ok(par('atv', a, { ...a, subs: ['s1'], hora_fim: '18:44', trab: [{ t: 't1', h: 0.73 }], maq: [{ m: 'm1', h: 0.73 }], notas: 'Registado no trator' }), 'parte do mesmo trabalho');
  assert.ok(!par('atv', a, { ...a, hora_ini: '08:00', hora_fim: '10:00' }), 'de manhã e à tarde são dois trabalhos');
  assert.ok(!par('atv', a, { ...a, maq: [{ m: 'm2', h: 1.75 }] }), 'outra máquina');
  const p = { tipo: 'operacao', operacao: 'Poda', data: d, subs: ['s1'], hora_ini: '08:00', hora_fim: '17:00', trab: [{ t: 't1', h: 9 }], maq: [] };
  assert.ok(par('atv', p, { ...p }));
  assert.ok(!par('atv', p, { ...p, trab: [{ t: 't2', h: 9 }] }), 'outra pessoa na mesma poda');
  assert.ok(!par('atv', p, { ...p, trab: [{ t: 't1', h: 99 }] }), 'uma poda de vários dias não é a de um dia');
  assert.ok(par('atv', { ...a, trab: [], maq: [], prods: [{ p: 'p1', q: 1 }] }, a), 'o mesmo trabalho com os produtos num registo e as horas noutro');
});

test('regas, colheitas, contadores, análises e observações', () => {
  const r = { tipo: 'rega', operacao: 'Rega', data: d, subs: ['s1'], setor: 'x', hora_ini: '06:00', horas_rega: 2 };
  assert.ok(par('atv', r, { ...r })); assert.ok(!par('atv', r, { ...r, hora_ini: '20:00' }), 'duas regas no mesmo dia são normais');
  assert.ok(!par('atv', { ...r, regadr: { id: 1 } }, { ...r, regadr: { id: 2 } }), 'as do RegaDR nunca se repetem');
  const c = { tipo: 'colheita', operacao: 'Colheita', data: d, subs: ['s1'], fruta: 'Pera', kg: 900 };
  assert.ok(par('atv', c, { ...c })); assert.ok(!par('atv', c, { ...c, kg: 850 })); assert.ok(!par('atv', { ...c, lote: 'A1' }, { ...c, lote: 'A2' }));
  const k = { tipo: 'contador', data: d, contador_id: 'c1', leitura: 10, subs: [] }; assert.ok(par('atv', k, { ...k })); assert.ok(!par('atv', k, { ...k, contador_id: 'c2' }));
  const n = { tipo: 'analise', operacao: 'Análise', data: d, subs: [], notas: 'Local: 1' }; assert.ok(!par('atv', n, { ...n, notas: 'Local: 2' })); assert.ok(par('atv', n, { ...n }));
  const o = { tipo: 'observacao', operacao: 'Observação', data: d, subs: ['s1'], notas: 'Pedrado' }; assert.ok(par('atv', o, { ...o, notas: ' pedrado ' })); assert.ok(!par('atv', o, { ...o, notas: 'Psila' }));
});

test('documentos: a mesma entidade com o mesmo número', () => {
  const f = { mov: 'Saída', tipo_doc: 'Fatura', codigo: 'FT 2026/12', entidade: 'Central Frutas', nif: '500000000', data: d, linhas: [{ fruta: 'Pera', quantidade: 100, valor: 50, iva: 6 }] };
  assert.ok(par('doc', f, { ...f, codigo: 'ft2026-12', entidade: 'CENTRAL', data: '2026-05-12' }), 'o número escreve-se de várias maneiras');
  assert.ok(!par('doc', f, { ...f, codigo: 'FT 2026/13' })); assert.ok(!par('doc', f, { ...f, tipo_doc: 'Guia de remessa' })); assert.ok(!par('doc', f, { ...f, entidade: 'Outra', nif: '500000001' }));
  assert.ok(par('doc', { ...f, codigo: '' }, f), 'sem número: a mesma data e o mesmo total'); assert.ok(!par('doc', { ...f, codigo: '' }, { ...f, valor_iva: 99 }));
  const m = { mov: 'Saída', tipo_doc: 'Movimento interno', codigo: '17', entidade: 'Rui', data: d, linhas: [{ produto: 'Pera', quantidade: 278 }] };
  assert.ok(!par('doc', m, { ...m, linhas: [{ produto: 'Paletes', quantidade: 40 }] }), 'várias linhas do mesmo movimento'); assert.ok(par('doc', m, { ...m }));
});

test('compras, vendas e custos soltos; as linhas de um documento comparam-se pelo documento', () => {
  const v = { data: d, fruta: 'Pera', kg: 100, valor: 50, cliente: 'Central' };
  assert.ok(par('venda', v, { ...v, doc: 'FT 1' })); assert.ok(!par('venda', v, { ...v, kg: 120 })); assert.ok(!par('venda', { ...v, doc: 'FT 1' }, { ...v, doc: 'FT 2' }));
  assert.ok(!par('venda', { ...v, doc_id: 'x' }, { ...v, doc_id: 'x' })); assert.ok(par('venda', v, { ...v, doc_id: 'x' }), 'a venda escrita à mão e a da fatura');
  assert.ok(!RP.par('venda', { ...v, id: 'wc-venda-1-0' }, { ...v, id: 'wc-venda-2-0' }));
  const c = { data: d, desc: 'Gasóleo', cat: 'Produtos', valor: 25, subs: [] }; assert.ok(par('custo', c, { ...c })); assert.ok(!par('custo', c, { ...c, valor: 26 })); assert.ok(!par('custo', { ...c, valor: 0 }, { ...c, valor: 0 }));
  assert.ok(par('compra', { data: d, prod: 'p1', q: 5, valor: 10 }, { data: d, prod: 'p1', q: 5, fornecedor: 'Loja' }));
});

test('guardar: não se compara consigo próprio, ao editar só conta o que mudou, e o que foi confirmado não se repete', () => {
  const S = S0(), a = { id: 'a', tipo: 'pulverizacao', operacao: 'Pulverização', data: d, subs: ['s1'], prods: [{ p: 'p1', q: 2 }] }, b = { ...a, id: 'b' }; S.atv = [a, b];
  assert.deepEqual(RP.novos(S, 'atv', { ...a, id: undefined }).map((x) => x.id), ['a', 'b']);
  assert.deepEqual(RP.novos(S, 'atv', { ...a, notas: 'x' }, a), [], 'já era igual antes desta alteração');
  assert.deepEqual(RP.novos(S, 'atv', { ...a }, { ...a, data: '2026-05-01' }).map((x) => x.id), ['b'], 'mudou a data e passou a ser igual');
  assert.equal(RP.grupos(S).length, 1); a.rep_ok = ['b']; assert.equal(RP.grupos(S).length, 0); assert.deepEqual(RP.iguais(S, 'atv', b), []);
});

test('grupos: três registos iguais ficam no mesmo grupo e os documentos juntam-se por número, mesmo em datas diferentes', () => {
  const S = S0(), a = { tipo: 'operacao', operacao: 'Poda', data: d, subs: ['s1'], trab: [{ t: 't1', h: 9 }], criado: '2026-05-12' };
  S.atv = [{ ...a, id: '3' }, { ...a, id: '1', criado: '2026-05-10' }, { ...a, id: '2', criado: '2026-05-11' }, { ...a, id: '4', data: '2026-05-20' }];
  const f = { mov: 'Entrada', tipo_doc: 'Fatura', codigo: 'A1', entidade: 'Loja', valor_iva: 10 }; S.doc = [{ ...f, id: 'x', data: d }, { ...f, id: 'y', data: '2026-06-01' }];
  const g = RP.grupos(S); assert.equal(g.length, 2); assert.deepEqual(g.find((x) => x.col === 'atv').rs.map((o) => o.id), ['1', '2', '3']); assert.equal(g.find((x) => x.col === 'doc').rs.length, 2);
});

test('juntar num só: completa o que falta, junta as notas e não soma duas vezes', () => {
  const S = S0(), a = { id: 'a', tipo: 'operacao', operacao: 'Frezar', data: d, subs: ['s1'], prods: [{ p: 'p1', q: 2 }], trab: [], maq: [], notas: 'Terreno seco', fonte: 'Importação', wc: 7 };
  const b = { ...a, id: 'b', prods: [], trab: [{ t: 't1', h: 2 }], maq: [{ m: 'm1', h: 2 }], notas: 'Registado no trator', servico: 30, serv: [{ nome: 'Aluguer', custo: 30 }], por: 'Rui', rep_ok: ['z'] };
  const j = RP.juntar(a, [b]);
  assert.equal(j.id, 'a'); assert.equal(j.prods.length, 1); assert.equal(j.trab.length, 1); assert.equal(j.maq[0].h, 2); assert.equal(j.servico, 30); assert.equal(j.serv.length, 1); assert.equal(j.notas, 'Terreno seco · Registado no trator'); assert.equal(j.por, undefined); assert.equal(j.rep_ok, undefined);
  const ix = C.index({ ...S, atv: [a, b] }), st = C.stock({ ...S, atv: [a, b], compra: [] }); const k = (o) => C.custoAtv(o, ix, st, {}).total; assert.ok(Math.abs(k(j) - k(a) - k(b)) < 1e-9, 'registos que se completam: o custo não muda');
  const i = RP.juntar(b, [{ ...b, id: 'c' }]); assert.equal(i.trab.length, 1); assert.equal(i.servico, 30); assert.equal(i.notas, 'Registado no trator'); assert.equal(a.trab.length, 0, 'não mexe no original');
});

test('comparação lado a lado: nomes em vez de códigos e diferenças assinaladas', () => {
  const S = S0(), ix = C.index({ ...S, atv: [] }), a = { id: 'a', tipo: 'pulverizacao', operacao: 'Pulverização', data: d, hora_ini: '08:00', hora_fim: '10:00', subs: ['s1'], prods: [{ p: 'p1', q: 2 }], por: 'Rui', criado: '2026-05-10T10:00:00Z' };
  const t = RP.comparar('atv', [a, { ...a, id: '', prods: [{ p: 'p1', q: 3 }] }], ix, { valor: () => '10,00 €' }), de = (l) => t.find((x) => x.l === l);
  assert.deepEqual(de('Data').v, ['10/05/2026 08:00–10:00', '10/05/2026 08:00–10:00']); assert.deepEqual(de('Produtos').v, ['Cobre 2 kg', 'Cobre 3 kg']); assert.ok(de('Produtos').dif && !de('Subparcelas').dif); assert.equal(de('Custo com IVA').v[0], '10,00 €'); assert.equal(de('Área trabalhada').v[0], '2 ha'); assert.deepEqual(de('Inserido').v, ['Rui, 10/05/2026', 'a guardar agora']); assert.ok(!de('Colheita'));
});
