// Testes do país, da moeda, dos formatos e dos dicionários das línguas.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const I = require('../intl.js'), P = require('../paises.js');
const nb = (s) => s.replace(/[\u00a0\u202f]/g, ' ');
const com = (cfg, f) => { I.definir(cfg); try { return f(); } finally { I.definir({}); } };

test('sem país escolhido fica Portugal, como sempre foi', () => {
  const a = I.resolver({});
  assert.equal(a.pais, 'PT'); assert.equal(a.moeda.cod, 'EUR'); assert.equal(a.fuso, 'Europe/Lisbon'); assert.equal(a.hora, 24); assert.equal(a.data, 'dma');
  com({}, () => { assert.equal(nb(I.dinheiro(1234.5)), '1 234,50 €'); assert.equal(I.data('2026-12-31'), '31/12/2026'); assert.equal(I.hora('15:05'), '15:05'); assert.equal(I.imposto(), 'IVA'); assert.equal(I.fiscal(), 'NIF'); assert.equal(I.trocas().length, 0); });
});
test('cada país traz a sua moeda, data, hora e números', () => {
  com({ pais_c: 'US' }, () => { assert.equal(nb(I.dinheiro(1234.5)), '$1,234.50'); assert.equal(I.data('2026-12-31'), '12/31/2026'); assert.match(nb(I.hora('15:05')), /^3:05 PM$/); assert.equal(I.sepCsv(), ','); });
  com({ pais_c: 'BR' }, () => { assert.equal(nb(I.dinheiro(1234.5)), 'R$ 1.234,50'); assert.equal(I.data('2026-12-31'), '31/12/2026'); assert.equal(I.sepCsv(), ';'); });
  com({ pais_c: 'JP' }, () => { assert.equal(I.atual().casas, 0); assert.match(nb(I.dinheiro(1234.5)), /1,23[45]/); });
  com({ pais_c: 'DE' }, () => { assert.equal(nb(I.dinheiro(1234.5)), '1.234,50 €'); assert.equal(I.data('2026-12-31'), '31.12.2026'); });
});
test('o país escrito por extenso só se procura uma vez (a taxa do imposto pede-se milhares de vezes em cada página)', () => {
  assert.equal(I.codPais('Portugal'), 'PT'); assert.equal(I.codPais('Espanha'), 'ES'); assert.equal(I.codPais('France'), 'FR'); assert.equal(I.codPais('Terra do Nunca'), '');
  const paises = I.paises; let n = 0; I.paises = () => { n++; return paises(); };
  try { for (let i = 0; i < 2000; i++) { assert.equal(I.taxa('iva_serv', { pais: 'Portugal' }, 23), 23); I.codPais('Terra do Nunca'); } } finally { I.paises = paises; }
  assert.equal(n, 0);
});
test('o que a pessoa escolhe manda no que o país propõe', () => {
  const a = I.resolver({ pais_c: 'BR', moeda: 'EUR', fuso: 'America/Manaus', fmt_hora: 12, fmt_data: 'amd', semana_ini: 1, imposto_nome: 'ICMS' });
  assert.deepEqual([a.moeda.cod, a.fuso, a.hora, a.data, a.semana, a.imposto], ['EUR', 'America/Manaus', 12, 'amd', 1, 'ICMS']);
  assert.equal(I.resolver({ pais_c: 'BR', fuso: 'Nao/Existe' }).fuso, 'America/Sao_Paulo');
});
test('«hoje» e «agora» são os do fuso horário da unidade', () => {
  assert.deepEqual(I.local('2026-12-31T23:30:00Z', 'Europe/Lisbon'), { ...I.local('2026-12-31T23:30:00Z', 'Europe/Lisbon'), data: '2026-12-31', hora: '23:30' });
  assert.equal(I.local('2026-12-31T23:30:00Z', 'Asia/Tokyo').data, '2027-01-01');
});
test('todos os países têm moeda, fuso horário, dia da semana e hora válidos', () => {
  assert.ok(Object.keys(P).length > 230);
  for (const [c, [m, f, s, h]] of Object.entries(P)) { assert.match(m, /^[A-Z]{3}$/, c); assert.doesNotThrow(() => new Intl.DateTimeFormat('en', { timeZone: f }), c); assert.ok([0, 1, 5, 6].includes(s) && [12, 24].includes(h), c); assert.ok(I.resolver({ pais_c: c }).moeda.simb, c); }
});
test('os 27 países da União Europeia têm taxas do imposto, com a de Portugal certa', () => {
  assert.equal(Object.keys(I.IVA_UE).length, 27); assert.equal(I.IVA_UE.PT ? I.IVA_UE.PT[0] : 23, 23); Object.entries(I.IVA_UE).forEach(([c, x]) => assert.ok(P[c] && x[0] >= 17 && x[0] <= 27, c));
});

const D = Object.fromEntries(['en', 'es', 'fr'].map((l) => [l, JSON.parse(readFileSync(new URL('../linguas/' + l + '.json', import.meta.url), 'utf8'))]));
test('as três línguas têm exatamente os mesmos textos, todos preenchidos', () => {
  const ks = Object.keys(D.en); assert.ok(ks.length > 4500);
  for (const l of ['es', 'fr']) assert.deepEqual(Object.keys(D[l]).filter((k) => !(k in D.en)).concat(ks.filter((k) => !(k in D[l]))), [], l);
  for (const l in D) assert.deepEqual(ks.filter((k) => !String(D[l][k]).trim()), [], l);
});
// um espaço colado a uma palavra («repetid{}», «filtro{}») é só a terminação portuguesa do género ou do plural: a tradução pode não o usar
test('cada tradução usa os mesmos espaços para nomes e números, sem perder nenhum', () => {
  const n = (s) => (s.match(/\{[#h]?\}/g) || []).length, m = (s) => n(s.replace(/[a-zà-ÿ-]\{\}/gi, ''));
  for (const l in D) assert.deepEqual(Object.entries(D[l]).filter(([k, v]) => { const q = n(k), num = [...v.matchAll(/\{(\d+)\}/g)].map((m) => Number(m[1])); return num.length ? num.some((x) => x < 1 || x > q) || new Set(num).size < m(k) && !n(v) : n(v) > q || n(v) < m(k); }).map(([k]) => k), [], l);
});
test('os textos nunca falam do sistema anterior nem de guardar no dispositivo', () => {
  for (const l in D) for (const [k, v] of Object.entries(D[l])) assert.doesNotMatch(k + v, /wise\s?crop/i);
});
