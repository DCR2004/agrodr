// Testes da conversão do catálogo SIFITO e da verificação das aplicações.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync, mkdtempSync, statSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
const require = createRequire(import.meta.url);
const SF = require('../sifito-core.js');
const amostra = JSON.parse(readFileSync(new URL('./fixtures/sifito-amostra.json', import.meta.url)));

test('leitura dos campos de texto do SIFITO', () => {
  assert.equal(SF.isDias('21 / 48 h'), 21);
  assert.equal(SF.isDias('* / 35'), '');
  assert.equal(SF.maxAplic('3 / 7 - 10'), 3);
  assert.deepEqual(SF.dose('0,75 - 1 L/ha'), { min: 0.75, max: 1, un: 'L', base: 'ha' });
  assert.deepEqual(SF.dose('150 mL/hL'), { min: 150, max: 150, un: 'mL', base: 'hl' });
  assert.equal(SF.conv(500, 'mL', 'L'), 0.5);
  assert.equal(SF.conv(1, 'kg', 'L'), null);
  assert.equal(SF.local('A + P'), 'ar livre e protegido');
});

test('compactar mantém todos os produtos e usos', () => {
  const cat = SF.compactar(amostra.produtos, amostra.usos, '2026-12-15T00:00:00Z');
  assert.equal(cat.meta.produtos, amostra.produtos.length);
  assert.equal(cat.meta.usos, amostra.usos.length);
  const total = Object.values(cat.usos).reduce((t, f) => t + f.usos.length, 0);
  assert.equal(total, amostra.usos.length);
  const p = cat.produtos.find((x) => x.k === 'AV2257');
  assert.equal(p.n, 'BASAMID GRANULADO');
  assert.equal(p.sa, 'dazomete');
  assert.ok(!('cl' in p), 'a classificação vai para a ficha de usos, não para a lista');
  const u = SF.expandir(cat.usos.AV2257);
  assert.ok(u.length > 0 && u.every((x) => x.cultura));
  assert.equal(cat.culturas.nomes.length, cat.meta.culturas);
});

test('mapa de culturas e grupos (pomóideas, prunóideas)', () => {
  assert.equal(SF.culturaSifito({ cultura: 'Pêra Rocha' }), 'Pereira');
  assert.equal(SF.culturaSifito({ cultura: 'Ameixa' }), 'Ameixeira');
  assert.equal(SF.culturaSifito({ cultura: 'Uva' }), 'Videira');
  assert.equal(SF.culturaSifito({ cultura: 'Pêra', cultura_sifito: 'Pereira-nashi' }), 'Pereira-nashi');
  assert.ok(SF.compat('Pereira').includes('Pomóideas'));
  assert.ok(SF.compat('Ameixeira').includes('Prunóideas'));
});

test('verificar dose, número de aplicações, alvo e cultura', () => {
  const cat = SF.compactar(amostra.produtos, amostra.usos);
  const k = Object.keys(cat.usos).find((x) => SF.expandir(cat.usos[x]).some((u) => u.cultura === 'Ameixeira' && SF.dose(u.dose)));
  const us = SF.expandir(cat.usos[k]);
  const u = us.find((x) => x.cultura === 'Ameixeira' && SF.dose(x.dose));
  const d = SF.dose(u.dose);
  const un = /^m?l$/i.test(d.un) ? 'L' : 'kg';
  const max = Math.max(...us.filter((x) => x.cultura === 'Ameixeira').map((x) => SF.dose(x.dose)).filter((x) => x && x.base === 'ha').map((x) => SF.conv(x.max, x.un, un)));
  const bom = SF.verificar(us, 'Ameixeira', { ha: max, un }, 1, '2026-01-01');
  assert.deepEqual(bom.av, []);
  const alto = SF.verificar(us, 'Ameixeira', { ha: max * 2, un }, 1, '2026-01-01');
  assert.ok(alto.av.some((a) => /acima/.test(a)));
  const fora = SF.verificar(us, 'Cultura inventada', { ha: 1, un }, 1, '2026-01-01');
  assert.ok(fora.av.some((a) => /Não está autorizado/.test(a)));
  const maxN = Math.max(...us.filter((x) => x.cultura === 'Ameixeira').map((x) => x.max_n || 0));
  if (maxN) assert.ok(SF.verificar(us, 'Ameixeira', { ha: max, un }, maxN + 1, '2026-01-01').av.some((a) => /máximo autorizado/.test(a)));
  assert.ok(SF.verificar(us, 'Ameixeira', { ha: max, un }, 1, '2026-01-01', 'alvo que não existe').av.some((a) => /não consta/.test(a)));
  assert.ok(SF.verificar(us, 'Ameixeira', { ha: max, un }, 1, '2099-01-01').av.some((a) => /prazo de utilização/.test(a)));
});
test('resumo para os filtros: locais, usos menores, maior IS e produtos por alvo', () => {
  const cat = SF.compactar(amostra.produtos, amostra.usos);
  assert.equal(cat.alvos.length, cat.inimigos.length);
  cat.produtos.forEach((p) => { assert.match(p.al, /^[AIP]*$/); assert.ok(p.um === 0 || p.um === 1); assert.ok(typeof p.ism === 'number'); });
  const comIS = cat.produtos.find((p) => p.ism > 0);
  if (comIS) { const us = SF.expandir(cat.usos[comIS.k]); assert.equal(comIS.ism, Math.max(...us.map((u) => Number(u.is_dias) || 0))); }
  const i = cat.alvos.findIndex((a) => a.length);
  if (i >= 0) { const k = cat.alvos[i][0]; assert.ok(SF.expandir(cat.usos[k]).some((u) => u.inimigo === cat.inimigos[i])); }
});

test('a verificação diária guarda a hora mesmo sem novidades e só corre uma vez por dia', () => {
  const dest = mkdtempSync(join(tmpdir(), 'sif-')), aqui = (f) => fileURLToPath(new URL(f, import.meta.url)), meta = () => JSON.parse(readFileSync(join(dest, 'meta.json')));
  const correr = (...a) => execFileSync(process.execPath, [aqui('../scripts/sifito.mjs'), ...a], { env: { ...process.env, SIFITO_DEST: dest }, encoding: 'utf8' });
  correr(aqui('./fixtures/sifito-amostra.json')); const m1 = meta(); assert.ok(m1.verificado >= m1.atualizado);
  writeFileSync(join(dest, 'meta.json'), JSON.stringify({ ...m1, verificado: '2026-01-01T00:00:00.000Z' }));
  const lista = statSync(join(dest, 'produtos.json')).mtimeMs;
  assert.match(correr(aqui('./fixtures/sifito-amostra.json'), '--se-preciso'), /sem alterações/);
  const m2 = meta(); assert.equal(m2.atualizado, m1.atualizado); assert.ok(m2.verificado > '2026-01-02'); assert.equal(statSync(join(dest, 'produtos.json')).mtimeMs, lista);
  assert.match(correr(aqui('./fixtures/sifito-amostra.json'), '--se-preciso'), /já foi verificado hoje/);
});

test('o catálogo traz o código OEPP e o nome científico de cada cultura', () => {
  const c = SF.compactar(amostra.produtos, amostra.usos).culturas;
  assert.equal(c.oepp.length, c.nomes.length); assert.equal(c.cient.length, c.nomes.length);
  assert.equal(c.oepp[c.nomes.indexOf('Ameixeira')], 'PRNDO'); assert.equal(c.cient[c.nomes.indexOf('Ameixeira')], 'Prunus domestica');
});
