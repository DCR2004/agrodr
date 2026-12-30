// Falhas encontradas na simulação completa de 30-12-2026 (sem navegador): uma verificação para cada uma.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const req = createRequire(import.meta.url), C = req('../calc.js'); globalThis.C = C; req('../fruta.js'); globalThis.TT = req('../tempos.js'); const REL = req('../relatorios.js'), IMPF = req('../agrodr-impia.js'), SB = req('../db-supabase.js');
const H = '2026-12-30', dados = () => { const x = C.exemplo(H), S = {}; ['sub', 'parc', 'zona', 'atv', 'prod', 'compra', 'venda', 'receita', 'custo', 'inv', 'trab', 'maq', 'tarefa', 'setor', 'contador', 'ent', 'doc', 'oper', 'presenca', 'acerto', 'cfg'].forEach((k) => { S[k] = (x[k] || []).map((o) => ({ ...o })); }); return S; };
const MAU = /\bundefined\b|\bNaN\b|\[object Object\]|\bInfinity\b|Invalid Date/;

test('uma data inválida ou um tipo em falta não param as contas nem aparecem como «undefined»', () => {
  assert.equal(C.iso(new Date('isto não é uma data')), ''); assert.equal(C.iso(new Date(2026, 0, 5)), '2026-01-05');
  assert.equal(C.tipoNome(undefined), 'Sem tipo'); assert.equal(C.tipoNome('colheita'), 'Colheita');
});

test('todos os relatórios saem com um campo estragado de cada vez', () => {
  const S0 = dados(), y = C.periodo('tudo', H), vistos = new Set(), maus = []; let n = 0;
  for (const col of Object.keys(S0)) S0[col].forEach((o, i) => Object.keys(o).forEach((k) => {
    const ch = col + '.' + (o.tipo && col === 'atv' ? o.tipo + '.' : '') + k; if (k === 'id' || vistos.has(ch)) return; vistos.add(ch);
    for (const v of Array.isArray(o[k]) ? [undefined, null, []] : [undefined, null, '', 'x']) {
      const S = { ...S0, [col]: S0[col].map((x, j) => (j === i ? { ...x, [k]: v } : x)) };
      const [id] = REL.LISTA[n++ % REL.LISTA.length];
      try { const rp = REL.gerar(id, S, {}, y, H, {}), t = REL.csv(rp), m = t.match(MAU); if (m) maus.push(ch + '=' + v + ' em ' + id + ': ' + m[0]); } catch (e) { maus.push(ch + '=' + v + ' em ' + id + ' parou: ' + e.message); }
    }
  }));
  assert.ok(n > 300, 'combinações: ' + n); assert.deepEqual(maus, []);
});

test('o relatório de rega conta a água sem subparcela e a fertirrega que vem do RegaDR', () => {
  const S = dados(); S.atv = [{ id: 'r1', tipo: 'rega', data: '2026-07-01', operacao: 'Rega', m3: 30, subs: [] }, { id: 'r2', tipo: 'rega', data: '2026-07-02', operacao: 'Rega', m3: 10, subs: ['ex-s1'] }, { id: 'r3', tipo: 'fertilizacao', operacao: 'Fertirrega', data: '2026-07-03', m3: 5, subs: ['ex-s1'], prods: [] }];
  const t = REL.csv(REL.gerar('rega', S, {}, C.periodo('tudo', H), H, {})); assert.match(t, /Sem subparcela/); assert.match(t, /Água aplicada;"?40/); assert.match(t, /Fertirregas;1/);
});

test('importar: CSV do Excel em português (Windows-1252), UTF-8, UTF-16 e água de rega', () => {
  const s = 'Data;Produto\n10/03/2023;Produção';
  for (const b of [Buffer.from(s, 'latin1'), Buffer.from(s), Buffer.from('\ufeff' + s), Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(s, 'utf16le')])]) assert.ok(IMPF.texto(b).replace(/^\ufeff/, '').endsWith('Produção'));
  const det = IMPF.detetar([['Data', 'Subparcela', 'Horas', 'Água de rega (m³)', 'Notas'], ['01/07/2026', 'Norte', '5', '40,5', '']]); assert.deepEqual(det.mapa, ['data', 'sub', 'horas', 'm3', 'notas']);
  const [p] = IMPF.propor([['Data', 'Subparcela', 'Horas', 'Água de rega (m³)', 'Notas'], ['01/07/2026', 'Norte', '5', '40,5', '']], det, 'rega'); assert.equal(p.m3, 40.5); assert.equal(p.horas, 5);
  assert.deepEqual(IMPF.detetar([['Data', 'Produto', 'Água'], ['01/07/2026', 'X', '900']]).mapa, ['data', 'produto', 'calda']);
});

test('importar: números negativos no caderno avisam (numa nota de crédito, não) e as mensagens de erro são em português', () => {
  assert.equal(IMPF.negativo({ tipo: 'pulverizacao', q: -3 }), true); assert.equal(IMPF.negativo({ tipo: 'compra', q: -3 }), false); assert.equal(IMPF.negativo({ tipo: 'colheita', kg: 3 }), false);
  assert.match(IMPF.avisos({ tipo: 'colheita', data: '2026-07-01', kg: -1 }, null).join(), /negativo/);
  assert.match(IMPF.erroTxt(new Error('The source image could not be decoded.')), /imagem está danificada/); assert.match(IMPF.erroTxt(new Error('Invalid PDF structure.')), /PDF está danificado/); assert.equal(IMPF.erroTxt(new Error('não encontrei tabelas')), 'não encontrei tabelas');
});

test('sessão: sem Internet ao renovar não se perde a entrada; duas chamadas renovam uma só vez; um 401 volta a tentar', async () => {
  const guardada = { access_token: 'velho', refresh_token: 'r', expires_at: 1, user: { id: 'u' } }; let ls = JSON.parse(JSON.stringify(guardada)), modo = 'rede', renov = 0, recusa = 0;
  const resp = (st, j) => ({ ok: st < 400, status: st, text: async () => JSON.stringify(j), json: async () => j, headers: { get: () => '' } });
  const rede = async (u, o) => {
    if (/auth\/v1\/token/.test(u)) { renov++; if (modo === 'rede') throw new TypeError('Failed to fetch'); if (modo === '500') return resp(500, { message: 'erro' }); await new Promise((r) => setTimeout(r, 5)); return resp(200, { access_token: 'novo' + renov, refresh_token: 'r2', expires_in: 3600, user: { id: 'u' } }); }
    if (recusa > 0) { recusa--; return resp(401, { message: 'JWT expired' }); }
    return resp(200, [{ id: 1, t: (o.headers || {}).Authorization }]);
  };
  const cli = () => SB.criar({ url: 'https://exemplo.supabase.co', chave: 'k', fetch: rede, guarda: { ler: () => ls, gravar: (s) => { ls = s; } } });
  let k = cli(); await assert.rejects(k.rest('registos?select=id')); assert.ok(k.sessao && ls, 'sem rede, a sessão fica');
  modo = '500'; k = cli(); await assert.rejects(k.rest('registos?select=id')); assert.ok(k.sessao && ls, 'servidor em baixo, a sessão fica');
  modo = 'ok'; renov = 0; k = cli(); await Promise.all([k.rest('registos?select=id'), k.rest('membros?select=papel')]); assert.equal(renov, 1, 'renova uma só vez');
  recusa = 1; renov = 0; const r = await k.rest('registos?select=id'); assert.equal(renov, 1); assert.equal(r[0].id, 1);
});
