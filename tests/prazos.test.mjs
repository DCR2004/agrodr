// Prazos e validades: inspeção, habilitação de aplicador, certificações e faturas vencidas.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const C = require('../calc.js'); globalThis.C = C;
require('../agrodr-prazos.js');

test('avisa antes do fim e quando o prazo já passou', () => {
  const S = {
    maq: [{ id: 'm', nome: 'Pulverizador', inspecao_validade: '2027-01-10' }, { id: 'm2', nome: 'Trator', inspecao_validade: '2028-01-01' }],
    trab: [{ id: 't', nome: 'João', aplicador_validade: '2026-12-01' }],
    cfg: [{ id: 'geral', certificacoes: [{ cert: 'GLOBALG.A.P.', fim: '2027-01-05' }] }],
    doc: [{ id: 'd', mov: 'Entrada', tipo_doc: 'Fatura', codigo: 'FT 1', entidade: 'Agro', data_venc: '2026-12-20', pago: 'Não' }, { id: 'd2', mov: 'Saída', data_venc: '2026-12-01', pago: 'Sim' }],
  };
  const r = C.prazos(S, { prazo_aviso_dias: 30 }, '2026-12-26');
  assert.equal(r.length, 4);
  assert.ok(r.some((x) => x.n === 'erro' && /João/.test(x.t)));
  assert.ok(r.some((x) => /FT 1/.test(x.t) && /paga/.test(x.t)));
  assert.ok(!r.some((x) => /Trator/.test(x.t)));
});
