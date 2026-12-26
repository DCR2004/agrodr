// Limites do SIFITO por cultura: ficha do produto, alertas e nomes das culturas.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const C = require('../calc.js'), SF = require('../sifito-core.js'); globalThis.C = C; globalThis.SF = SF;
const LIM = require('../agrodr-limites.js');

const uso = (cultura, inimigo, dose, max, is, lim = '') => ({ cultura, inimigo, dose, concentracao: '', is_dias: SF.isDias(is), max_n: SF.maxAplic(max), lim_util: lim });
const usos = [uso('Pereira', 'Pedrado', '- 2 kg/ha', '3 / 7', '28 / -'), uso('Pomóideas', 'Moniliose', '1,5 kg/ha', '2 / 7', '14 / -'), uso('Ameixeira', 'Moniliose', '1 kg/ha', '- / -', '7 / -'), uso('Tomateiro', 'Míldio', '9 kg/ha', '9 / 7', '3 / -')];
const subs = [{ id: 'p', nome: 'Pera A', cultura: 'Pereira', area_ha: 1 }, { id: 'a', nome: 'Ameixa B', cultura: 'Ameixeira', area_ha: 1 }, { id: 'v', nome: 'Vinha C', cultura: 'Videira', cultura_sifito: 'Vinha', area_ha: 1 }];
const nomes = ['Ameixeira', 'Pereira', 'Tomateiro', 'Videira', 'Laranjeira', 'Citrinos (laranjeira, limoeiro, lima, toranjeira, pomelo e tangerineira)'];
const chaves = LIM.chaves(subs, nomes);
const novo = (o) => LIM.ficha({ id: 'x', nome: 'Fungicida', unidade: 'kg', sifito_k: 'AV1', ...o }, usos, chaves, '2026-12-26', '2026-12-21');

test('os nomes das culturas da unidade passam para os do SIFITO', () => {
  assert.deepEqual(chaves, [{ k: 'Ameixeira', s: 'Ameixeira' }, { k: 'Pereira', s: 'Pereira' }, { k: 'Vinha', s: 'Videira' }]);
  assert.equal(SF.culturaSifito({ cultura: 'Laranjeira' }, nomes), 'Laranjeira');
  assert.ok(SF.compat('Laranjeira').some((x) => /^Citrinos/.test(x)));
  assert.equal(SF.culturaSifito({ cultura: 'Pêras', cultura_sifito: 'Pereira' }), 'Pereira');
});
test('a ficha fica com os limites de cada cultura', () => {
  const p = novo({});
  assert.deepEqual(p.lim.c.Pereira, { s: 'Pereira', is: 28, n: 3, ha: 2 });
  assert.deepEqual(p.lim.c.Ameixeira, { s: 'Ameixeira', is: 7, n: '', ha: 1 }); // um uso sem n.º de aplicações: não há limite a verificar
  assert.equal(p.lim.c.Vinha.nao, 1);
  assert.equal(p.is_dias, 28); assert.equal(p.dose_max_ha, 2); assert.equal(p.max_apl || '', '');
  assert.equal(LIM.ficha(p, usos, chaves, '2026-12-26', '2026-12-28'), p, 'sem mudanças devolve a mesma ficha');
});
test('o valor escrito à mão só vale se for mais exigente', () => {
  const d = (o, s, k) => C.limDe(novo(o), subs.find((x) => x.id === s), k);
  assert.equal(d({}, 'a', 'is'), 7); assert.equal(d({}, 'p', 'is'), 28);
  assert.equal(d({ is_dias: 35 }, 'a', 'is'), 35); assert.equal(d({ is_dias: 10 }, 'p', 'is'), 28);
  assert.equal(d({ dose_max_ha: 1.2 }, 'p', 'ha'), 1.2); assert.equal(d({ dose_max_ha: 5 }, 'p', 'ha'), 2);
  assert.equal(d({ max_apl: 1 }, 'a', 'n'), 1); assert.equal(d({ max_apl: 1 }, 'v', 'n'), 1);
  assert.equal(novo({ is_dias: 35 }).is_dias, 35, 'não altera o valor escrito à mão');
  assert.equal(d({}, 'v', 'ha'), 0); assert.equal(d({}, 'v', 'is'), 0, 'o IS de outra cultura não se aplica'); assert.equal(d({ is_dias: 30 }, 'v', 'is'), 30);
  assert.equal(C.limDe({ is_dias: 21 }, subs[0], 'is'), 21, 'produto sem ligação ao SIFITO usa a ficha');
  assert.equal(C.isSubs(novo({}), ['p', 'a'], C.index({ sub: subs })), 28);
});
test('quando o catálogo muda, o valor posto pelo sistema acompanha', () => {
  const p = novo({}), u2 = usos.map((u) => (u.cultura === 'Pereira' ? { ...u, is_dias: 35 } : u));
  const q = LIM.ficha(p, u2, chaves, '2026-12-26', '2026-12-28');
  assert.equal(q.is_dias, 35); assert.equal(q.lim.c.Pereira.is, 35);
  assert.equal(LIM.ficha({ ...p, is_dias: 40 }, u2, chaves, '2026-12-26', '2026-12-28').is_dias, 40);
});
test('alertas por cultura: IS, colheita dentro do IS, dose pela área trabalhada e n.º de aplicações', () => {
  const p = novo({}), S = { sub: subs, prod: [p], atv: [
    { id: '1', tipo: 'pulverizacao', data: '2026-12-10', subs: ['p', 'a'], prods: [{ p: 'x', q: 2 }] },
    { id: '2', tipo: 'colheita', data: '2026-12-20', subs: ['p', 'a'], kg: 10 },
    { id: '3', tipo: 'pulverizacao', data: '2026-10-01', subs: ['a'], area_trab: 0.5, prods: [{ p: 'x', q: 0.9 }] },
  ] };
  const t = C.alertas(S, { auto: {}, camp_inicio: '01-01' }, '2026-12-26').filter((x) => x.a === 'Fitossanidade').map((x) => x.t);
  assert.ok(t.some((x) => /não colher em Pera A antes de 2027-01-07/.test(x)), t.join('\n'));
  assert.ok(t.some((x) => /Colheita de 2026-12-20 em Pera A feita dentro/.test(x)));
  assert.ok(!t.some((x) => /Colheita.*Ameixa B/.test(x)), 'a ameixa já tinha passado os 7 dias');
  assert.ok(t.some((x) => /1,80 kg\/ha em 2026-10-01/.test(x)));
  const M = { ...S, atv: [1, 2, 3, 4].map((i) => ({ id: 'm' + i, tipo: 'pulverizacao', data: '2026-0' + i + '-01', subs: ['p', 'a'], prods: [{ p: 'x', q: 1 }] })) };
  const m = C.alertas(M, { auto: {}, camp_inicio: '01-01' }, '2026-12-26').filter((x) => /vezes em/.test(x.t)).map((x) => x.t);
  assert.equal(m.length, 1); assert.match(m[0], /4 vezes em Pera A.*máximo 3/);
});

test('relatório de conformidade e alertas juntos por produto', () => {
  const R = require('../relatorios.js'), p = { ...novo({}), tipo: 'Fitossanitário' };
  const S = { sub: subs, prod: [p], atv: [
    { id: '1', tipo: 'pulverizacao', data: '2026-05-01', subs: ['p'], prods: [{ p: 'x', q: 3 }] }, { id: '2', tipo: 'pulverizacao', data: '2026-06-01', subs: ['p', 'v'], prods: [{ p: 'x', q: 5 }] },
    { id: '3', tipo: 'pulverizacao', data: '2026-06-01', subs: ['p'], prods: [{ p: 'x', q: 0.5 }] }, { id: '4', tipo: 'colheita', data: '2026-06-20', subs: ['p'], kg: 1 }, { id: '5', tipo: 'pulverizacao', data: '2024-05-01', subs: ['p'], prods: [{ p: 'x', q: 9 }] },
  ] };
  const t = C.alertas(S, { auto: {}, camp_inicio: '01-01' }, '2026-12-26').filter((x) => /dose máxima/.test(x.t)).map((x) => x.t);
  assert.equal(t.length, 1); assert.match(t[0], /2 aplicações acima da dose máxima nos últimos 12 meses \(a maior, 3,00 kg\/ha em 2026-05-01, para um máximo de 2\)/);
  const n = C.alertas(S, { auto: {}, camp_inicio: '01-01' }, '2026-12-26').filter((x) => /não consta dos usos/.test(x.t)); assert.equal(n.length, 1); assert.match(n[0].t, /aplicado a 2026-06-01 em Videira/);
  const rp = R.gerar('conformidade', S, { camp_inicio: '01-01' }, 2026, '2026-12-26', {});
  const res = rp.secoes[1].rows.map((r) => [r[0], r[1], r[8], r[13]]);
  assert.deepEqual(res, [
    ['2026-06-01', 'Pera A', 2, 'Colhido dentro do IS'], ['2026-06-01', 'Vinha C', 1, 'Cultura sem uso autorizado no SIFITO'], ['2026-06-01', 'Pera A', 2, 'Dose acima da máxima · Colhido dentro do IS'], ['2026-05-01', 'Pera A', 1, 'Dose acima da máxima'],
  ]);
});

test('a data limite de utilização acompanha o SIFITO, mas não uma data escrita à mão', () => {
  const f = (p, lu) => LIM.ficha({ id: 'x', nome: 'F', unidade: 'kg', sifito_k: 'AV1', ...p }, usos, chaves, '2026-12-26', '2026-12-26', { lu });
  const a = f({}, '2028-01-31'); assert.equal(a.validade_aut, '2028-01-31');
  const b = f(a, '2027-06-30'); assert.equal(b.validade_aut, '2027-06-30'); assert.equal(LIM.ficha(b, usos, chaves, '2026-12-27', '2026-12-27', { lu: '2027-06-30' }), b, 'sem novidades a ficha não é gravada outra vez');
  assert.equal(f(b, '').validade_aut, '');
  assert.equal(f({ ...b, validade_aut: '2027-01-15' }, '2027-06-30').validade_aut, '2027-01-15');
});
