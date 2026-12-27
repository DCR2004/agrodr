// Cópias de segurança: situação mostrada na administração e programa do Google Drive.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { google } from './apoio/google-falso.mjs';
const CP = createRequire(import.meta.url)('../copias.js');
const nome = (d) => 'agrodr-copia-2026-12-' + d + '-031000.json.gz';
const c = (d, x) => ({ nome: nome(d), em: '2026-12-' + d + 'T03:10:00Z', estado: 'pronta', registos: 100, ...x });

test('situação: em dia, atrasada, falhada e com dados em falta', () => {
  const s = (copias, drive, agora = '2026-12-27T12:00:00Z') => CP.situacao({ agora, copias, drive });
  assert.equal(s([]).servidor.t, 'Ainda não há nenhuma cópia');
  assert.equal(s([c('27'), c('26')]).servidor.n, 'ok');
  assert.equal(s([c('25')]).servidor.n, 'no');
  assert.equal(s([c('27', { estado: 'falhou', erro: 'x' }), c('26')]).servidor.t, 'A última cópia já tem mais de um dia');
  assert.equal(s([c('27', { estado: 'falhou', erro: 'x' }), c('26')], {}, '2026-12-27T04:00:00Z').servidor.t, 'A última tentativa falhou');
  assert.equal(s([c('27', { estado: 'a fazer' }), c('26')], {}, '2026-12-27T03:11:00Z').servidor.n, 'ok', 'a cópia que está a ser feita não é uma falha');
  assert.equal(s([c('27', { registos: 40 }), c('26')]).servidor.n, 'av');
  assert.equal(s([c('27')], { ligado: false }).drive.t, 'Por ligar');
  assert.equal(s([c('27')], { ligado: true }).drive.t, 'À espera da primeira cópia');
  assert.equal(s([c('27')], { ligado: true, em: '2026-12-27T05:00:00Z', estado: { ok: true, copias: [nome('27')] } }).drive.n, 'ok');
  assert.equal(s([c('27')], { ligado: true, em: '2026-12-24T05:00:00Z', estado: { ok: true } }).drive.n, 'no');
  assert.equal(s([c('27')], { ligado: true, em: '2026-12-27T05:00:00Z', estado: { ok: false, erro: 'x' } }).drive.n, 'no');
  assert.equal(s([c('27')], { ligado: true, em: '2026-12-27T05:00:00Z', estado: { ok: true, faltam: 1 } }).drive.t, 'Faltam 1 anexo');
});

// Servidor falso: guarda as cópias e os anexos e responde como a função «copia».
function servidor(G, est) {
  const corpo = (n) => Buffer.from('conteúdo de ' + n);
  const sha = (n) => createHash('sha256').update(corpo(n)).digest('hex');
  const resposta = (st, b) => ({ getResponseCode: () => st, getContentText: () => b.toString(), getBlob: () => ({ _b: Buffer.from(b), _n: '', getBytes: () => [...Buffer.from(b)], setName(n) { this._n = n; return this; } }) });
  est.pedidos = [];
  G.http = (url, o = {}) => {
    est.pedidos.push(url);
    if (url.startsWith('dados:')) { const n = url.slice(6); return est.estragado === n ? resposta(200, 'outra coisa') : est.sem === n ? resposta(404, 'não há') : resposta(200, corpo(n)); }
    if (o.headers['x-copia-chave'] !== 'chave') return resposta(401, JSON.stringify({ erro: 'Chave inválida.' }));
    const p = JSON.parse(o.payload);
    if (p.acao === 'drive') return resposta(200, JSON.stringify({ copias: est.copias.map((n) => ({ nome: n, bytes: corpo(n).length, sha256: sha(n), url: 'dados:' + n })), anexos: est.anexos.map((a) => ({ caminho: a, bytes: corpo(a).length })) }));
    if (p.acao === 'anexos') return resposta(200, JSON.stringify({ anexos: p.caminhos.map((a) => ({ caminho: a, url: 'dados:' + a })) }));
    est.estado = p.estado; return resposta(200, '{"ok":true}');
  };
  return est;
}
test('programa do Drive: guarda as cópias, tira as antigas e nunca fica com menos de 3', () => {
  const G = google(), S = servidor(G, { copias: [nome('25'), nome('26'), nome('27')], anexos: ['e1/a.pdf', 'e2/b c.pdf'] });
  G.carregar(CP.programa('https://x/copia', 'chave')); G.correr('instalar');
  const R = 'AgroDR - cópias de segurança', dir = () => G.vivos(G.pasta(R, 'Cópias'));
  assert.deepEqual(dir(), S.copias); assert.deepEqual(G.vivos(G.pasta(R, 'Anexos', 'e2')), ['b c.pdf']);
  assert.deepEqual([S.estado.ok, S.estado.copias.length, S.estado.anexos, S.estado.faltam], [true, 3, 2, 0]);
  S.copias = [nome('26'), nome('27'), nome('28')]; G.correr('copiar'); assert.deepEqual(dir(), S.copias);
  S.copias = [nome('30')]; G.correr('copiar'); // servidor novo, só com uma cópia: as duas anteriores ficam
  assert.deepEqual(dir(), [nome('27'), nome('28'), nome('30')]);
  S.anexos = []; G.correr('copiar'); assert.equal(G.vivos(G.pasta(R, 'Anexos', 'e1')).length, 1, 'os anexos nunca se apagam do Drive');
});
test('programa do Drive: ficheiro estragado, anexo em falta e chave trocada', () => {
  const G = google(), S = servidor(G, { copias: [nome('27')], anexos: ['e1/a.pdf', 'e1/b.pdf'], estragado: nome('27') });
  G.carregar(CP.programa('https://x/copia', 'chave'));
  assert.throws(() => G.correr('copiar'), /chegou estragada/); assert.equal(S.estado.ok, false); assert.equal(G.vivos(G.pasta('AgroDR - cópias de segurança', 'Cópias')).length, 0);
  S.estragado = ''; S.sem = 'e1/b.pdf'; G.correr('copiar');
  assert.deepEqual([S.estado.ok, S.estado.anexos, S.estado.faltam, S.estado.erro], [true, 1, 1, 'Anexo por copiar: e1/b.pdf']);
  assert.equal(G.tarefas.length, 0, 'um anexo que não existe não fica a repetir minuto a minuto');
  const G2 = google(); servidor(G2, { copias: [], anexos: [] }); G2.carregar(CP.programa('https://x/copia', 'chave antiga'));
  assert.throws(() => G2.correr('copiar'), /Chave inválida/);
});
