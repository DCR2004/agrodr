// Leitura do boletim de análise (agrodr-analise.js): tipo, laboratório, datas, referência e parâmetros técnicos
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
const A = require('../agrodr-analise.js');
const s = readFileSync(new URL('../agrodr-form.js', import.meta.url), 'utf8');
const i = s.indexOf('const AN = {'), j = s.indexOf('};', i);
const AN = (0, eval)('(' + s.slice(i + 11, j + 1) + ')');

test('boletim de solo: tipo, laboratório registado, datas, referência e parâmetros (com unidades e símbolos)', () => {
  const L = [['Laboratório Agrolab Exemplo, Lda'], ['Boletim de análise de solo'], ['Data de colheita: 12/03/2026', 'Data da análise 20-03-2026'], ['Referência da amostra: S-2026-77'],
    ['pH (H2O)', '6,8'], ['pH (KCl)', '6,1'], ['Matéria orgânica', '%', '2,4'], ['Fósforo extraível (P2O5) mg/kg 45'], ['Potássio (K2O)', 'mg/kg', '<120'], ['Ca de troca', 'cmol/kg', '8,3'], ['Classe textural', 'Franco-arenosa'], ['Areia', '62 %']];
  const r = A.extrair(L, AN, { labs: ['Agrolab Exemplo', 'Outro'] });
  assert.equal(r.tipo, 'Solo'); assert.equal(r.lab, 'Agrolab Exemplo'); assert.equal(r.ref, 'S-2026-77');
  assert.equal(r.data, '2026-03-12'); assert.equal(r.data_analise, '2026-03-20');
  assert.deepEqual(r.valores, { ph_h2o: 6.8, ph_kcl: 6.1, organic_matter: 2.4, ext_phosphorus: 45, ext_potassium: 120, ct_calcium: 8.3, texture: 'Franco-arenosa', sand: 62 });
});

test('boletim foliar e de água: símbolos químicos e sinónimos', () => {
  const f = A.extrair([['Relatório de diagnose foliar'], ['Azoto (N)', '%', '2,45'], ['K', '%', '1,6'], ['Ferro (Fe)', 'mg/kg', '85']], AN);
  assert.equal(f.tipo, 'Foliar'); assert.deepEqual(f.valores, { nitrogen: 2.45, potassium: 1.6, iron: 85 });
  const w = A.extrair([['Análise de água para rega'], ['Condutividade elétrica', 'mS/cm', '0,85'], ['pH', '7,4'], ['SAR', '1,2'], ['SAR ajustado', '1,9']], AN);
  assert.equal(w.tipo, 'Água'); assert.deepEqual(w.valores, { conductivity: 0.85, ph: 7.4, sodium_adsorption_ratio: 1.2, adjusted_sodium_adsorption_ratio: 1.9 });
});

test('boletim de resíduos: substância, resultado e LMR', () => {
  const r = A.extrair([['Pesquisa de multirresíduos em pera'], ['Substância ativa', 'Resultado', 'LMR'], ['Captana', '0,05', '10'], ['Acetamiprida', '<0,01', '0,8']], AN);
  assert.equal(r.tipo, 'Resíduos fitossanitários');
  assert.deepEqual(r.residuos, [{ sa: 'Captana', valor: 0.05, lmr: 10 }, { sa: 'Acetamiprida', valor: 0.01, lmr: 0.8 }]);
});
