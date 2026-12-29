// Registo de tempos de trabalho: início, intervalos, fim, horas por dia e por semana, e o que falta. Dados inventados.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const C = require('../calc.js'); globalThis.C = C; const TT = require('../tempos.js');
let n = 0;
const reg = (data, trab, o) => ({ id: 'a' + ++n, tipo: 'operacao', data, hora_ini: '08:00', hora_fim: '17:00', trab: trab.map((l) => ({ t: 'ana', ...l })), ...(o || {}) });
const S = (atv, o) => ({ atv, ordem: [], presenca: [], ...(o || {}) });
const um = (s, d, t, cfg) => TT.registo(s, cfg || {}, d, d).get(t || 'ana').get(d);
const cod = (x) => x.avisos.map((a) => a.c).join();

test('horário do registo, com a pausa sem hora indicada', () => {
  const x = um(S([reg('2026-07-06', [{ h: 8, hd: 9, pausa: 1, dias: 1 }])]), '2026-07-06');
  assert.equal(TT.iniTxt(x), '08:00'); assert.equal(TT.fimTxt(x), '17:00'); assert.equal(x.horas, 480); assert.equal(x.sem, 60); assert.equal(cod(x), 'pausa'); assert.equal(x.origem, 'Caderno de campo');
});
test('com o início da pausa nas definições, o intervalo fica com horas', () => {
  const x = um(S([reg('2026-07-06', [{ h: 8, pausa: 1, dias: 1 }])]), '2026-07-06', 'ana', { mo_pausa_ini: '12:00' });
  assert.deepEqual(x.turnos, [{ i: 480, f: 720 }, { i: 780, f: 1020 }]); assert.deepEqual(TT.pausasTxt(x, (h) => h), ['12:00–13:00']); assert.equal(x.horas, 480); assert.equal(cod(x), '');
});
test('manhã e tarde em registos diferentes: o tempo entre os dois é o intervalo', () => {
  const x = um(S([reg('2026-07-06', [{ h: 5, ini: '13:00', fim: '18:00' }]), reg('2026-07-06', [{ h: 4, ini: '08:00', fim: '12:00' }])]), '2026-07-06');
  assert.equal(x.horas, 540); assert.deepEqual(x.pausas, [{ i: 720, f: 780 }]); assert.equal(cod(x), '');
});
test('o mesmo período em dois registos conta uma vez e fica assinalado', () => {
  const x = um(S([reg('2026-07-06', [{ h: 8, pausa: 1, dias: 1 }]), reg('2026-07-06', [{ h: 9 }])]), '2026-07-06');
  assert.equal(x.horas, 480); assert.equal(cod(x), 'pausa,sobre'); assert.equal(x.avisos[1].m, 1020); assert.equal(x.regs.size, 2);
});
test('mais de 5 horas seguidas sem intervalo; 6 horas quando o dia passa das 10', () => {
  assert.equal(cod(um(S([reg('2026-07-06', [{ h: 9 }])]), '2026-07-06')), 'seguidas');
  assert.equal(cod(um(S([reg('2026-07-06', [{ h: 5 }], { hora_fim: '13:00' })]), '2026-07-06')), '');
  assert.equal(cod(um(S([reg('2026-07-06', [{ h: 6, ini: '06:00', fim: '12:00' }, { h: 5, ini: '13:00', fim: '18:00' }])]), '2026-07-06')), '');
});
test('sem horas de início e de fim: as horas contam, mas falta o horário', () => {
  const x = um(S([reg('2026-07-06', [{ h: 7.5 }], { hora_ini: '', hora_fim: '' })]), '2026-07-06');
  assert.equal(x.horas, 450); assert.equal(x.turnos.length, 0); assert.equal(cod(x), 'hora');
});
test('vários dias: cada dia com o seu horário; assinala quando não se sabe em que dias foi', () => {
  const R = TT.registo(S([reg('2026-07-06', [{ h: 24, dias: 3, hd: 8 }], { data_fim: '2026-07-08' })]), {}, '2026-07-01', '2026-07-31').get('ana');
  assert.deepEqual([...R.keys()], ['2026-07-06', '2026-07-07', '2026-07-08']); assert.equal(R.get('2026-07-07').horas, 480); assert.equal(cod(R.get('2026-07-07')), 'pausa');
  const Q = TT.registo(S([reg('2026-07-06', [{ h: 16, dias: 2, hd: 8 }], { data_fim: '2026-07-10' })]), {}, '2026-07-01', '2026-07-31').get('ana');
  assert.equal(Q.size, 2); assert.match(cod(Q.get('2026-07-06')), /dias/);
  const Z = TT.registo(S([reg('2026-07-06', [{ h: 45 }], { data_fim: '2026-07-10' })]), {}, '2026-07-01', '2026-07-31').get('ana');
  assert.equal(Z.size, 5); assert.equal(Z.get('2026-07-10').horas, 540);
});
test('uma linha de outro dia conta no dia dela', () => {
  const R = TT.registo(S([reg('2026-07-06', [{ h: 4, ini: '08:00', fim: '12:00', dia: '2026-07-07' }], { data_fim: '2026-07-09' })]), {}, '2026-07-01', '2026-07-31').get('ana');
  assert.deepEqual([...R.keys()], ['2026-07-07']); assert.equal(R.get('2026-07-07').horas, 240);
});
test('mais horas no caderno do que no horário: vale o horário, com aviso', () => {
  const x = um(S([reg('2026-07-06', [{ h: 10 }], { hora_fim: '12:00' })]), '2026-07-06'); assert.equal(x.horas, 240); assert.equal(cod(x), 'mais');
});
test('trabalho de noite: acaba no dia seguinte e conta no dia em que começou', () => {
  const x = um(S([reg('2026-07-06', [{ h: 4 }], { hora_ini: '22:00', hora_fim: '02:00' })]), '2026-07-06');
  assert.equal(x.horas, 240); assert.equal(TT.fimTxt(x), '02:00'); assert.equal(TT.diaSeg(x), true);
});
test('ordem de trabalho: vale o que a equipa marcou, na hora da unidade', () => {
  const o = { id: 'o1', estado: 'terminada', eventos: [{ t: 'inicio', em: '2026-07-06T07:00:00Z' }, { t: 'pausa', em: '2026-07-06T11:00:00Z' }, { t: 'retoma', em: '2026-07-06T12:00:00Z' }, { t: 'fim', em: '2026-07-06T16:00:00Z' }] };
  const x = um(S([reg('2026-07-06', [{ h: 8 }, { t: 'rui', h: 8 }], { ordem: 'o1', hora_ini: '08:00', hora_fim: '' })], { ordem: [o] }), '2026-07-06', 'rui');
  assert.equal(TT.iniTxt(x), '08:00'); assert.equal(TT.fimTxt(x), '17:00'); assert.deepEqual(TT.pausasTxt(x, (h) => h), ['12:00–13:00']); assert.equal(x.horas, 480); assert.equal(x.origem, 'Ordem de trabalho'); assert.equal(cod(x), '');
  const e = um(S([], { ordem: [{ id: 'o2', estado: 'pausa', trab: ['ana'], eventos: o.eventos.slice(0, 2) }] }), '2026-07-06'); assert.equal(e.horas, 240);
});
test('a correção de um dia manda sobre o caderno; uma falta fica no registo', () => {
  const s = S([reg('2026-07-06', [{ h: 9 }])], { presenca: [{ id: 'p', data: '2026-07-06', trab: 'ana', turnos: [{ i: '07:30', f: '12:00' }, { i: '13:00', f: '16:00' }] }, { id: 'q', data: '2026-07-07', trab: 'ana', justificacao: 'Férias' }, { id: 'z', data: '2026-07-08', trab: 'ana', entrada: '08:00', saida: '17:00', pausa_min: 60 }] });
  const x = um(s, '2026-07-06'); assert.equal(x.horas, 450); assert.equal(x.origem, 'Corrigido'); assert.equal(cod(x), ''); assert.equal(x.corr_id, 'p');
  const f = um(s, '2026-07-07'); assert.equal(f.just, 'Férias'); assert.equal(f.horas, 0);
  assert.equal(um(s, '2026-07-08').horas, 480);
});
test('folha do mês: semanas de segunda a domingo, com os dias de outro mês', () => {
  assert.equal(TT.seg('2026-07-05'), '2026-06-29'); assert.equal(TT.semana('2026-07-01'), 27); assert.equal(TT.semana('2027-01-01'), 53); assert.equal(TT.fimMes('2028-02'), '2028-02-29');
  const s = S(['2026-06-30', '2026-07-01', '2026-07-06'].map((d) => reg(d, [{ h: 4 }], { hora_fim: '12:00' }))), f = TT.folha(s, {}, 'ana', '2026-07');
  assert.equal(f.nd, 2); assert.equal(f.min, 480); assert.deepEqual(f.semanas.map((w) => [w.n, w.min, w.fora]), [[27, 480, 240], [28, 240, 0]]);
  assert.equal(TT.mes(s, {}, '2026-07').length, 1); assert.deepEqual(TT.meses(s), ['2026-07', '2026-06']);
});
test('durações escritas em horas e minutos', () => { assert.equal(TT.dur(510), '8h30'); assert.equal(TT.hhmm(1500), '01:00'); });
