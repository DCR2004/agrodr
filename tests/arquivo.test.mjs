// Fichas arquivadas: regras em calc.js (C.emUso, C.foraNovas, C.semFora, C.foraDesde) e o que muda nas contas e nos alertas.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url), C = require('../calc.js');
if (!C.regasVarias) { globalThis.C = C; require('../campo.js'); }
const base = () => ({
  parc: [{ id: 'p1', nome: 'Norte' }, { id: 'p2', nome: 'Sul', arquivado: 'Sim', arquivado_em: '2026-06-01' }],
  sub: [{ id: 'a', nome: 'A', parcela: 'Norte', area_ha: 1, cultura: 'Pereira' }, { id: 'b', nome: 'B', parcela: ' sul ', area_ha: 1, cultura: 'Pereira' }, { id: 'c', nome: 'C', parcela: 'Norte', area_ha: 2, arquivado: 'Sim' }, { id: 'd', nome: 'D', area_ha: 1, arquivado: 'Não' }],
  prod: [{ id: 'x', nome: 'X', stock_min: 5, tipo: 'Fitossanitário', is_dias: 3, arquivado: true }, { id: 'y', nome: 'Y', tipo: 'Fitossanitário', is_dias: 3 }], trab: [{ id: 't', nome: 'T', ativo: 'Não' }], maq: [{ id: 'm', nome: 'M', visivel: 'Não' }],
  setor: [{ id: 's', nome: 'S', subs: ['a', 'b'] }, { id: 's2', nome: 'S2', subs: ['a'], data_remocao: '2026-01-10' }], ent: [{ id: 'e1', nome: 'Adubos', arquivado: 'Sim' }, { id: 'e2', nome: 'Loja', arquivado: 'Sim' }, { id: 'e3', nome: 'Loja' }], atv: [], compra: [], venda: [], custo: [], tarefa: [], rec: [], cfg: [], inv: [], receita: [], doc: [], contador: [], zona: [], oper: [],
});
test('em uso: arquivada, inativa, escondida, removida ou com a parcela arquivada deixa de estar', () => {
  const S = base(), u = (c, i) => C.emUso(S, c, S[c].find((x) => x.id === i), '2027-01-01');
  assert.deepEqual(['a', 'b', 'c', 'd'].map((i) => u('sub', i)), [true, false, false, true]);
  assert.deepEqual([u('prod', 'x'), u('prod', 'y'), u('trab', 't'), u('maq', 'm'), u('setor', 's'), u('setor', 's2')], [false, true, false, false, true, false]);
  assert.equal(C.emUso(S, 'setor', S.setor[1], '2026-01-01'), true, 'antes do dia da remoção ainda se usa');
  assert.deepEqual(C.usaveis(S, 'sub').map((x) => x.id), ['a', 'd']); assert.deepEqual(C.usaveis(S, 'sub', ['c']).map((x) => x.id), ['a', 'c', 'd'], 'a que o registo já tinha continua na lista');
});
test('registo novo: recusa o que está arquivado; o antigo guarda o que já tinha e não ganha outro', () => {
  const S = base(), n = (c, o, v) => C.foraNovas(S, c, o, v).map((x) => x.o.nome).sort();
  assert.deepEqual(n('atv', { subs: ['a', 'b', 'c'], prods: [{ p: 'x' }, { p: 'y' }], trab: [{ t: 't', h: 1 }], maq: [{ m: 'm', t: 't' }] }), ['B', 'C', 'M', 'T', 'X']);
  assert.deepEqual(n('atv', { subs: ['a', 'c'], prods: [{ p: 'x' }] }, { subs: ['c'], prods: [] }), ['X']);
  assert.deepEqual(n('compra', { prod: 'x', fornecedor: 'Adubos' }), ['Adubos', 'X']); assert.deepEqual(n('compra', { prod: 'y', fornecedor: 'Loja' }), [], 'há outra entidade com o mesmo nome em uso');
  assert.deepEqual(n('sub', { nome: 'Nova', parcela: 'Sul' }), ['Sul']); assert.deepEqual(n('doc', { linhas: [{ p: 'x' }], servicos: [{ subs: ['c'] }] }), ['C', 'X']); assert.deepEqual(n('rec', { subs: ['a'], dados: { subs: ['c'] } }), ['C']); assert.deepEqual(n('cfg', { subs: ['c'] }), []);
});
test('cópia para um registo novo: sai o que já não se usa, o resto fica igual', () => {
  const S = base(), o = { tipo: 'operacao', subs: ['a', 'c'], trab: [{ t: 't', h: 8 }], maq: [{ m: 'z', t: 't', h: 2 }], prods: [{ p: 'y', q: 3 }], setor: 's2', notas: 'n' }, r = C.semFora(S, 'atv', o);
  assert.deepEqual(r.o, { tipo: 'operacao', subs: ['a'], trab: [], maq: [{ m: 'z', t: '', h: 2 }], prods: [{ p: 'y', q: 3 }], setor: '', notas: 'n' }); assert.deepEqual(r.nomes.sort(), ['C', 'S2', 'T']); assert.deepEqual(o.subs, ['a', 'c'], 'o original não muda');
});
test('desde quando: a data da ficha, a da parcela, ou «?» quando não se sabe', () => {
  const S = base(); assert.equal(C.foraDesde(S, 'sub', S.sub[0]), ''); assert.equal(C.foraDesde(S, 'sub', S.sub[1]), '2026-06-01'); assert.equal(C.foraDesde(S, 'sub', S.sub[2]), '?'); assert.equal(C.usavaSe(S, 'sub', S.sub[1], '2026-05-31'), true); assert.equal(C.usavaSe(S, 'sub', S.sub[1], '2026-06-01'), false);
});
test('alertas, rega prevista, várias regas e custos gerais deixam de contar com o que está arquivado', () => {
  const S = base(); S.tarefa = [{ id: 1, titulo: 'só C', subs: ['c'], data: '2026-01-01' }, { id: 2, titulo: 'A e C', subs: ['a', 'c'], data: '2026-01-01' }]; S.atv = [{ id: 'k', tipo: 'pulverizacao', data: '2026-12-31', subs: ['a', 'c'], prods: [{ p: 'y', q: 1 }, { p: 'x', q: 1 }] }]; S.compra = [{ id: 'q', prod: 'y', q: 10, valor: 1, data: '2026-01-01' }];
  const al = C.alertas(S, {}, '2027-01-01', null).map((x) => x.t); assert.ok(al.some((t) => /A e C/.test(t)) && !al.some((t) => /só C/.test(t)), 'tarefa em atraso'); assert.ok(!al.some((t) => /^X:/.test(t)), 'stock de um produto arquivado'); assert.ok(al.some((t) => /não colher em A antes/.test(t)), 'intervalo de segurança só na que está em uso');
  assert.deepEqual(C.rega(S, { dias: [{ data: '2027-01-02', et0: 5 }] }, '2027-01-01').map((x) => x.id), ['a', 'd']);
  assert.deepEqual(C.regasVarias(S, { setores: ['s', 's2'], de: '2027-01-01', ate: '2027-01-01', horas: 1 }).regs.map((x) => [x.setor, x.subs]), [['s', ['a']]]);
  S.custo = [{ id: 'g', data: '2026-07-10', valor: 100, cat: 'Outros', iva: 0, subs: [] }]; const rep = (de, ate) => Object.fromEntries(C.rentab(S, { tipo: 'datas', de, ate }, { reparticao: 'area' }).rows.map((x) => [x.id, Math.round(x.rep)]));
  assert.deepEqual(rep('2026-07-01', '2026-12-31'), { a: 25, b: 0, c: 50, d: 25 }, 'B foi arquivada a 1 de junho: já não leva custos gerais de julho; de C não se sabe a data'); assert.equal(rep('2026-01-01', '2026-12-31').b, 20);
});
