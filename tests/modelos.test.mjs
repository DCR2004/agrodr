// Modelos agronómicos: frio, graus-dia, bichado, pedrado (Mills), míldio (três 10), oídio (Gubler-Thomas) e balanço hídrico (FAO-56).
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const M = createRequire(import.meta.url)('../agrodr-modelos.js');
const horas = (d, temps, extra) => temps.map((t, i) => ({ t: d + 'T' + String(i).padStart(2, '0') + ':00', temp: t, ...(extra ? extra(i) : {}) }));

test('horas de frio e unidades de Utah', () => {
  const h = horas('2026-12-01', [0, 1, 2, 5, 7, 8, 10, 13, 17, 20]);
  assert.equal(M.horasFrio(h, '2026-11-01'), 5);
  assert.equal(M.utah(1), 0); assert.equal(M.utah(2), 0.5); assert.equal(M.utah(6), 1); assert.equal(M.utah(10), 0.5); assert.equal(M.utah(14), 0); assert.equal(M.utah(17), -0.5); assert.equal(M.utah(20), -1);
  assert.equal(M.unidadesFrio(h, '2026-11-01'), 0 + 0 + 0.5 + 1 + 1 + 1 + 0.5 + 0 - 0.5 - 1);
  // começa depois do máximo negativo do outono (Richardson): 3 horas quentes e depois 4 frias → 4, a contar de 2026-10-02
  const q = [20, 20, 20, 6, 6, 6, 6].map((t, i) => ({ t: (i < 3 ? '2026-10-02' : '2026-11-03') + 'T0' + i + ':00', temp: t }));
  assert.deepEqual(M.frioUtah(q, '2026-10-01'), { total: 4, inicio: '2026-10-02' });
});

test('graus-dia com teto e bichado desde o biofix', () => {
  assert.equal(M.gdDia(30, 14, 10), 12);
  assert.equal(M.gdDia(36, 20, 10, 31.1), 15.55);
  assert.equal(M.gdDia(8, 2, 10), 0);
  const dias = Array.from({ length: 20 }, (_, i) => ({ data: '2026-04-' + String(i + 1).padStart(2, '0'), tmax: 26, tmin: 12 }));
  assert.equal(M.grausDia(dias, '2026-04-11', 10), 90);
  const b = M.bichado(dias, '2026-04-01');
  assert.equal(b.gd, 180); assert.match(b.fase, /já passou o início da eclosão/);
  assert.equal(M.bichado(dias.slice(0, 16), '2026-04-01').fase, 'início da eclosão da 1.ª geração (época de tratar)');
});

test('molhamento e pedrado pela tabela de Mills revista', () => {
  const h = horas('2026-04-10', [10, 11, 12, 12, 13, 13, 14, 14, 13, 12, 12, 11, 11, 10, 18, 19, 20, 21, 20, 19, 18, 17, 16, 15], (i) => ({ hum: i < 14 ? 95 : 60 }));
  const p = M.periodosMolhamento(h);
  assert.equal(p.length, 1); assert.equal(p[0].horas, 14); assert.equal(p[0].tmed, 12);
  assert.deepEqual(M.pedrado(p[0]).nivel, 2); // 12 °C: 8 h ligeira, 12 h moderada, 20 h grave
  assert.equal(M.pedrado({ tmed: 5, horas: 10 }).nivel, 0);
  assert.equal(M.pedrado({ tmed: 18, horas: 16 }).nivel, 3);
  // períodos separados por menos de 8 h secas juntam-se
  const h2 = [...horas('2026-04-11', [12, 12, 12], () => ({ hum: 95 })), ...horas('2026-04-11', [12, 12, 12, 12, 12], () => ({ hum: 70 })).map((x, i) => ({ ...x, t: '2026-04-11T' + String(i + 3).padStart(2, '0') + ':00' })), ...horas('2026-04-11', [12, 12], () => ({ chuva: 1 })).map((x, i) => ({ ...x, t: '2026-04-11T' + String(i + 8).padStart(2, '0') + ':00' }))];
  assert.equal(M.periodosMolhamento(h2).length, 1);
});

test('míldio: regra dos três 10', () => {
  const r = M.mildio310([{ data: '2026-04-01', tmed: 12, chuva: 4 }, { data: '2026-04-02', tmed: 13, chuva: 7 }, { data: '2026-04-03', tmed: 9, chuva: 12 }]);
  assert.deepEqual(r.map((x) => x.favoravel), [false, true, false]);
});

test('oídio: índice de Gubler-Thomas', () => {
  const bom = (d) => horas(d, [15, 16, 18, 22, 23, 24, 25, 26, 27, 25, 20, 18]);
  const mau = (d) => horas(d, [15, 16, 18, 22, 23, 19, 18, 17, 16, 15, 14, 13]);
  const quente = (d) => horas(d, [22, 23, 24, 25, 26, 27, 36, 30, 25]);
  const r = M.oidio([...bom('2026-05-01'), ...mau('2026-05-02'), ...bom('2026-05-03'), ...bom('2026-05-04'), ...bom('2026-05-05'), ...bom('2026-05-06'), ...mau('2026-05-07'), ...quente('2026-05-08')]);
  assert.deepEqual(r.map((x) => x.indice), [20, 0, 20, 40, 60, 80, 70, 80]);
  assert.equal(r[5].risco, 'alto');
});

test('balanço hídrico FAO-56', () => {
  assert.equal(M.grupoKc('Pêra Rocha'), 'pomoideas'); assert.equal(M.grupoKc('Ameixa'), 'prunoideas'); assert.equal(M.grupoKc('Uva'), 'vinha');
  assert.equal(M.kc('Pêra Rocha', '2026-07-10'), 0.9); assert.equal(M.kc('Pêra Rocha', '2026-01-10'), 0);
  const b = M.balanco([{ data: '2026-07-01', et0: 6, chuva: 0 }, { data: '2026-07-02', et0: 6, chuva: 10 }, { data: '2026-07-03', et0: 5, chuva: 0 }], 'Pêra Rocha', { '2026-07-03': 4 }, 60);
  assert.deepEqual(b.map((x) => x.defice), [5.4, 2.8, 3.3]);
});
