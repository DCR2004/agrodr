// Testes da ligação à base de dados (Supabase): junção de registos e pedidos à API.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const SB = require('../db-supabase.js');

test('juntar: vence o registo mais recente e os apagados', () => {
  const dados = { sub: new Map([['s1', { id: 's1', nome: 'Local', atualizado: '2026-12-02T00:00:00Z' }], ['s2', { id: 's2', nome: 'Velho', atualizado: '2026-12-01T00:00:00Z' }]]), atv: new Map() };
  const tomb = {};
  const n = SB.juntar([
    { colecao: 'sub', id: 's1', dados: { nome: 'Servidor antigo' }, atualizado: '2026-12-01T00:00:00Z', apagado: false },
    { colecao: 'sub', id: 's2', dados: {}, atualizado: '2026-12-03T00:00:00Z', apagado: true },
    { colecao: 'atv', id: 'a1', dados: { data: '2026-03-01' }, atualizado: '2026-12-01T00:00:00Z', apagado: false },
    { colecao: 'xxx', id: 'z', dados: {}, atualizado: '2026-12-01T00:00:00Z' },
  ], dados, tomb, ['sub', 'atv']);
  assert.equal(n, 2);
  assert.equal(dados.sub.get('s1').nome, 'Local');
  assert.ok(!dados.sub.has('s2'));
  assert.equal(tomb.sub.s2, '2026-12-03T00:00:00Z');
  assert.equal(dados.atv.get('a1').data, '2026-03-01');
});

test('pendentes: registos alterados e apagados', () => {
  const dados = { sub: new Map([['s1', { id: 's1', nome: 'A', atualizado: '2026-12-02T00:00:00Z' }]]) };
  const p = SB.pendentes(new Set(['sub|s1', 'sub|s9', 'sub|nada']), dados, { sub: { s9: '2026-12-05T00:00:00Z' } });
  assert.equal(p.length, 2);
  assert.deepEqual(p[0], { colecao: 'sub', id: 's1', dados: { nome: 'A', atualizado: '2026-12-02T00:00:00Z' }, atualizado: '2026-12-02T00:00:00Z', apagado: false });
  assert.deepEqual(p[1], { colecao: 'sub', id: 's9', dados: {}, atualizado: '2026-12-05T00:00:00Z', apagado: true });
});

test('cliente: entrar, puxar por páginas, empurrar e renovar a sessão', async () => {
  const pedidos = []; let sessao = null; const agora = Math.floor(Date.now() / 1000);
  const fetch = async (url, o) => {
    pedidos.push({ url, o });
    const json = (j, s = 200) => ({ ok: s < 300, status: s, json: async () => j, text: async () => JSON.stringify(j) });
    if (url.includes('/auth/v1/token?grant_type=password')) return json({ access_token: 't1', refresh_token: 'r1', expires_at: agora + 5, user: { id: 'u1', email: 'a@b.pt' } });
    if (url.includes('/auth/v1/token?grant_type=refresh_token')) return json({ access_token: 't2', refresh_token: 'r2', expires_in: 3600 });
    if (url.includes('/rest/v1/registos?select=')) { const off = Number(new URL(url).searchParams.get('offset')); return json(Array.from({ length: off === 0 ? 1000 : 3 }, (_, i) => ({ colecao: 'sub', id: 'x' + (off + i), dados: {}, atualizado: '2026-01-01', servidor_em: '2026-01-02' }))); }
    if (url.includes('/rest/v1/registos?on_conflict=')) return { ok: true, status: 201, json: async () => null, text: async () => '' };
    return json({ message: 'não previsto' }, 404);
  };
  const k = SB.criar({ url: 'https://exemplo.supabase.co/', chave: 'pub', fetch, guarda: { ler: () => sessao, gravar: (s) => { sessao = s; } } });
  await k.entrar('a@b.pt', 'segredo');
  assert.equal(sessao.user.email, 'a@b.pt');
  const linhas = await k.puxar('e1', '2026-01-01T00:00:00Z');
  assert.equal(linhas.length, 1003);
  const pReg = pedidos.filter((p) => p.url.includes('/rest/v1/registos?select='));
  assert.equal(pReg.length, 2);
  assert.equal(pReg[0].o.headers.Authorization, 'Bearer t2', 'renovou a sessão que estava a expirar');
  assert.equal(pReg[0].o.headers.apikey, 'pub');
  assert.ok(pReg[0].url.includes('servidor_em=gt.2026-01-01T00%3A00%3A00Z'));
  await k.empurrar('e1', Array.from({ length: 501 }, (_, i) => ({ colecao: 'sub', id: 's' + i, dados: { a: i }, atualizado: '2026-01-01' })));
  const pE = pedidos.filter((p) => p.url.includes('on_conflict'));
  assert.equal(pE.length, 2);
  assert.equal(JSON.parse(pE[0].o.body).length, 500);
  assert.equal(pE[0].o.headers.Prefer, 'resolution=merge-duplicates,return=minimal');
  assert.equal(JSON.parse(pE[1].o.body)[0].exploracao_id, 'e1');
});

test('fundir: traz da cópia do navegador só o que o outro separador tem de mais recente', () => {
  const dados = { sub: new Map([['s1', { id: 's1', nome: 'Meu', atualizado: '2026-12-02' }], ['s2', { id: 's2', nome: 'Velho', atualizado: '2026-12-01' }], ['s3', { id: 's3', nome: 'Apagado no outro', atualizado: '2026-12-01' }]]) };
  const tomb = SB.fundirTomb({ sub: { s4: '2026-12-01', s5: '2026-12-09' } }, { sub: { s3: '2026-12-05', s4: '2026-12-08' } });
  assert.deepEqual(tomb, { sub: { s3: '2026-12-05', s4: '2026-12-08', s5: '2026-12-09' } });
  const n = SB.fundir({ _meta: { exp: 'e' }, sub: { s1: { nome: 'Antigo', atualizado: '2026-12-01' }, s2: { nome: 'Novo', atualizado: '2026-12-03' }, s4: { nome: 'Apagado aqui', atualizado: '2026-12-07' }, s6: { nome: 'Criado no outro', atualizado: '2026-12-04' } } }, dados, tomb, ['sub']);
  assert.equal(n, 3);
  assert.deepEqual([...dados.sub.values()].map((o) => o.id + ' ' + o.nome).sort(), ['s1 Meu', 's2 Novo', 's6 Criado no outro']);
});
