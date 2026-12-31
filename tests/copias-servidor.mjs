// Ensaio completo das cópias de segurança num Supabase local (não corre no «npm test»):
//   supabase init && supabase start; copiar db/funcoes/copia para supabase/functions/copia;
//   supabase functions serve --no-verify-jwt --env-file <(echo COPIA_ENDERECO_PUBLICO=http://127.0.0.1:54321)
//   DB_URL=… API_URL=… PUBLISHABLE_KEY=… SECRET_KEY=… node tests/copias-servidor.mjs
// ATENÇÃO: apaga tudo o que estiver nessa base de dados. Recusa endereços que não sejam deste computador.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { createRequire } from 'node:module';
import { google } from './apoio/google-falso.mjs';
const require = createRequire(import.meta.url), CP = require('../copias.js');
const { DB_URL, API_URL, PUBLISHABLE_KEY, SECRET_KEY } = process.env;
if (![DB_URL, API_URL].every((u) => /(127\.0\.0\.1|localhost):/.test(u || ''))) { console.error('Só num Supabase deste computador.'); process.exit(2); }
const raizRepo = path.join(import.meta.dirname, '..');
const sql = (q) => execFileSync('psql', [DB_URL, '-v', 'ON_ERROR_STOP=1', '-qAt', '-c', q], { maxBuffer: 1e9 }).toString().trim();
const ficha = (f) => execFileSync('psql', [DB_URL, '-v', 'ON_ERROR_STOP=1', '-q', '-f', path.join(raizRepo, f)], { stdio: ['ignore', 'ignore', 'pipe'] });
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
let feitos = 0; const ok = (c, t) => { assert.ok(c, t); feitos++; console.log('✓ ' + t); };
const api = async (c, o = {}) => { const r = await fetch(API_URL + c, { ...o, headers: { 'Content-Type': 'application/json', ...(o.headers || {}) } }), t = await r.text(); let j; try { j = JSON.parse(t); } catch { j = t; } return { st: r.status, j }; };
const S = { apikey: SECRET_KEY };
const copiaFn = async (corpo, h) => { if (corpo.acao === 'fazer') await espera(1100); /* o nome tem a hora até ao segundo */ return api('/functions/v1/copia', { method: 'POST', headers: { apikey: PUBLISHABLE_KEY, ...h }, body: JSON.stringify(corpo) }); };
const naCaixa = async (b) => (await api('/storage/v1/object/list/' + b, { method: 'POST', headers: S, body: JSON.stringify({ prefix: '', limit: 1000 }) })).j.map((x) => x.name);
const limpar = async () => {
  for (const b of ['copias', 'anexos']) { const xs = sql(`select coalesce(string_agg(name, '|'), '') from storage.objects where bucket_id = '${b}'`).split('|').filter(Boolean); if (xs.length) await api('/storage/v1/object/' + b, { method: 'DELETE', headers: S, body: JSON.stringify({ prefixes: xs }) }); }
  sql('delete from auth.users where true; delete from public.auditoria where true; delete from public.copias where true; update public.copia_config set drive_resumo = null, drive = null, drive_em = null where id');
};
// ---------- preparar ----------
ficha('db/schema.sql'); await limpar();
sql(`update public.copia_config set endereco = 'http://kong:8000/functions/v1/copia' where id`);
const conta = async (email, nome) => (await api('/auth/v1/admin/users', { method: 'POST', headers: S, body: JSON.stringify({ email, password: 'Pomar-Rocha-2026', email_confirm: true, user_metadata: { nome, termos: true } }) })).j.id;
const ana = await conta('ana@exemplo.pt', 'Ana'), rui = await conta('rui@exemplo.pt', 'Rui');
const entrar = async (e) => (await api('/auth/v1/token?grant_type=password', { method: 'POST', headers: { apikey: PUBLISHABLE_KEY }, body: JSON.stringify({ email: e, password: 'Pomar-Rocha-2026' }) })).j.access_token;
const tAna = { Authorization: 'Bearer ' + (await entrar('ana@exemplo.pt')) }, tRui = { Authorization: 'Bearer ' + (await entrar('rui@exemplo.pt')) };
sql(`insert into public.admins (user_id) values ('${ana}');
  update public.perfis set empresa = 'Quinta da Ana', empresa_nif = '501964843' where user_id = '${ana}';
  insert into public.exploracoes (id, nome, criado_por) values ('11111111-1111-4111-8111-111111111111', 'Quinta ação ''€''', '${ana}'), ('22222222-2222-4222-8222-222222222222', 'Quinta do Rui', '${rui}');
  insert into public.membros (exploracao_id, user_id, email, papel) values ('11111111-1111-4111-8111-111111111111', '${rui}', 'rui@exemplo.pt', 'editor');
  insert into public.registos (exploracao_id, colecao, id, dados, atualizado) select '11111111-1111-4111-8111-111111111111', 'atv', 'a' || i, jsonb_build_object('data', '2026-03-01', 'notas', 'Poda «ligeira» \\ "fim" ' || i || E'\\n🍐', 'custo', i * 1.23, 'peso', repeat(md5(i::text), 40)), now() from generate_series(1, 2300) i;
  insert into public.registos (exploracao_id, colecao, id, dados, atualizado, apagado) values ('22222222-2222-4222-8222-222222222222', 'sub', 's1', '{"nome":"Norte"}', now(), false), ('22222222-2222-4222-8222-222222222222', 'sub', 's2', '{}', now(), true);
  insert into public.rega_dispositivos (id, exploracao, nome, token_hash, estado) values ('33333333-3333-4333-8333-333333333333', '11111111-1111-4111-8111-111111111111', 'Casa da rega', 'abc', '{"modo":"auto"}');
  insert into public.rega_eventos (dispositivo, exploracao, chave, tipo, dados, quando) values ('33333333-3333-4333-8333-333333333333', '11111111-1111-4111-8111-111111111111', 'e1', 'rega', '{"m3":12.5}', now());
  insert into public.auditoria (quem, acao) values ('${ana}', 'teste');`);
for (let i = 0; i < 23; i++) await fetch(API_URL + '/storage/v1/object/anexos/11111111-1111-4111-8111-111111111111/' + encodeURIComponent((i % 3 ? 'fatura ' + i : 'fatura (' + i + ') & recibo + 50? = 1') + '.pdf'), { method: 'POST', headers: { ...S, 'Content-Type': 'application/pdf' }, body: Buffer.from('%PDF ' + 'x'.repeat(i * 100)) });
const TABS = ['perfis', 'admins', 'exploracoes', 'membros', 'registos', 'rega_dispositivos', 'rega_eventos', 'rega_comandos', 'registo_hist'];
const retrato = () => Object.fromEntries(TABS.map((t) => [t, sql(`select coalesce(md5(string_agg(l, chr(10) order by l)), '') || ' ' || count(*) from (select (to_jsonb(x) - 'servidor_em' - 'atualizado_em')::text l from public.${t} x) z`)]));
const antes = retrato();

// ---------- quem pode pedir ----------
ok((await copiaFn({ acao: 'fazer' })).st === 401, 'sem sessão nem chave, a função recusa');
ok((await copiaFn({ acao: 'fazer' }, tRui)).st === 403, 'um utilizador que não é administrador é recusado');
ok((await copiaFn({ acao: 'drive' }, { 'x-copia-chave': 'rdr_' + 'x'.repeat(43) })).st === 401, 'uma chave inventada é recusada');
ok((await api('/rest/v1/rpc/copia_dados', { method: 'POST', headers: { apikey: PUBLISHABLE_KEY, ...tAna }, body: '{"p_nome":"x"}' })).st >= 400 && (await api('/rest/v1/copias?select=*', { headers: { apikey: PUBLISHABLE_KEY, ...tAna } })).st >= 400, 'nem o administrador lê os dados ou a tabela das cópias diretamente');
ok((await api('/storage/v1/object/list/copias', { method: 'POST', headers: { apikey: PUBLISHABLE_KEY, ...tAna }, body: '{"prefix":""}' })).j.length === 0, 'o contentor das cópias não se vê com a sessão de uma pessoa');

// ---------- pedido automático ----------
ok(sql('select public.copia_pedir()') === 'pedida', 'o pedido diário chama a função do servidor');
for (let i = 0; i < 40 && sql(`select count(*) from public.copias where estado = 'pronta'`) !== '1'; i++) await espera(500);
let c = JSON.parse(sql('select to_jsonb(x) from public.copias x'));
ok(c.estado === 'pronta' && c.origem === 'diaria' && c.registos === 2301 && c.bytes > 10000 && /^[0-9a-f]{64}$/.test(c.sha256), 'a cópia diária fica pronta, com 2301 registos e a impressão digital (' + c.bytes + ' bytes)');
ok(sql('select pedido_resumo is null from public.copia_config') === 't', 'a chave do pedido só serve uma vez');
ok(/já está feita/.test(sql('select public.copia_pedir()')), 'as tentativas seguintes do mesmo dia não repetem a cópia');
ok((await naCaixa('copias')).join() === c.nome, 'o ficheiro está no contentor privado');

// ---------- administrador ----------
let r = await copiaFn({ acao: 'fazer' }, tAna); if (r.st !== 200) console.log(r);
ok(r.st === 200 && r.j.ficam.length === 1 && r.j.nome !== c.nome, 'o administrador faz uma cópia agora e ela substitui a do mesmo dia');
ok((await naCaixa('copias')).join() === r.j.nome, 'a cópia substituída sai do contentor');
r = await copiaFn({ acao: 'descarregar', nome: r.j.nome }, tAna);
const gz = Buffer.from(await (await fetch(r.j.url)).arrayBuffer()), dados = JSON.parse(zlib.gunzipSync(gz));
ok(dados.formato === 'agrodr-copia' && dados.tabelas.registos.length === 2302 && dados.tabelas.utilizadores.length === 2, 'a cópia descarregada tem todos os registos e as duas contas');
ok(!/encrypted_password|\$2a\$/.test(JSON.stringify(dados.tabelas.utilizadores)), 'a cópia não leva palavras-passe');

// ---------- só as últimas 3 ----------
const velha = async (dias, registos) => { const nome = sql(`select 'agrodr-copia-' || to_char((now() - interval '${dias} days') at time zone 'Europe/Lisbon', 'YYYY-MM-DD-HH24MISS') || '.json.gz'`); sql(`insert into public.copias (nome, em, estado, registos, bytes, sha256) values ('${nome}', now() - interval '${dias} days', 'pronta', ${registos}, ${gz.length}, '${'0'.repeat(64)}')`); await fetch(API_URL + '/storage/v1/object/copias/' + nome, { method: 'POST', headers: { ...S, 'Content-Type': 'application/gzip' }, body: gz }); return nome; };
const v = []; for (const d of [1, 2, 3, 4]) v.push(await velha(d, 2300));
r = await copiaFn({ acao: 'fazer' }, tAna);
ok(r.j.ficam.length === 3 && r.j.ficam.includes(v[0]) && r.j.ficam.includes(v[1]) && !r.j.ficam.includes(v[2]) && (await naCaixa('copias')).length === 3, 'com cinco dias de cópias ficam só as últimas 3, na lista e no contentor');
sql(`delete from public.copias where nome = any (array['${v[0]}', '${v[1]}'])`);
const perdas = []; for (const d of [1, 2]) perdas.push(await velha(d, 10)); const boa = await velha(6, 9000);
sql(`update public.registos set apagado = true where id like 'a%' and id <> 'a1'`);
r = await copiaFn({ acao: 'fazer' }, tAna);
ok(r.j.ficam.length === 4 && r.j.ficam.includes(boa), 'se os dados desaparecerem de repente, a última cópia boa não se apaga');
sql(`update public.registos set apagado = false where id like 'a%'; delete from public.copias where true`);

// ---------- Google Drive ----------
const chave = (await api('/rest/v1/rpc/admin_copia_drive_chave', { method: 'POST', headers: { apikey: PUBLISHABLE_KEY, ...tAna }, body: '{}' })).j;
ok(/^rdr_.{43}$/.test(chave) && !sql('select drive_resumo from public.copia_config').includes(chave), 'a chave do Drive mostra-se uma vez e na base de dados só fica o resumo');
ok((await api('/rest/v1/rpc/admin_copia_drive_chave', { method: 'POST', headers: { apikey: PUBLISHABLE_KEY, ...tRui }, body: '{}' })).st >= 400, 'só o administrador cria a chave');
const G = google(); G.carregar(CP.programa(API_URL + '/functions/v1/copia', chave)); G.correr('instalar');
const P = ['AgroDR - cópias de segurança'];
ok(G.tarefas.length === 1 && G.tarefas[0].f === 'copiar' && G.tarefas[0].dias === 1, 'o programa marca uma tarefa diária na conta Google');
ok(G.vivos(G.pasta(...P, 'Cópias')).length === 1 && G.vivos(G.pasta(...P, 'Anexos', '11111111-1111-4111-8111-111111111111')).length === 23, 'a primeira cópia e os 23 anexos ficam no Drive');
const admin = async () => (await api('/rest/v1/rpc/admin_copias', { method: 'POST', headers: { apikey: PUBLISHABLE_KEY, ...tAna }, body: '{}' })).j;
let sit = CP.situacao(await admin());
ok(sit.servidor.n === 'ok' && sit.drive.n === 'ok' && sit.noDrive(sit.ultima.nome), 'a página de administração mostra tudo em dia, no servidor e no Drive');
const np = G.pedidos.length; G.correr('copiar');
ok(G.pedidos.length - np === 2, 'na vez seguinte não volta a descarregar o que já lá está');
// quatro dias depois
sql(`update public.copias set em = em - interval '1 day' where true`); const nomes4 = [];
for (const d of [2, 3]) nomes4.push(await velha(d, 2300)); sql(`update public.copias set sha256 = '${dados && (await import('node:crypto')).createHash('sha256').update(gz).digest('hex')}' where nome = any (array['${nomes4.join("','")}'])`);
G.correr('copiar');
ok(G.vivos(G.pasta(...P, 'Cópias')).length === 3 && G.vivos(G.pasta(...P, 'Cópias')).join() === (await naCaixa('copias')).sort().join(), 'no Drive também ficam só as últimas 3; as outras vão para o lixo');
ok((await copiaFn({ acao: 'fazer' }, { 'x-copia-chave': chave })).st === 400, 'a chave do Drive só lê: não faz nem apaga cópias a pedido');
await api('/rest/v1/rpc/admin_copia_drive_desligar', { method: 'POST', headers: { apikey: PUBLISHABLE_KEY, ...tAna }, body: '{}' });
assert.throws(() => G.correr('copiar'), /Chave inválida/); ok(true, 'depois de desligar, a chave antiga deixa de funcionar');
ok(G.vivos(G.pasta(...P, 'Cópias')).length === 3, 'e as cópias que já estavam no Drive continuam lá');

// ---------- reposição ----------
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'repor-')), boaD = G.pasta(...P, 'Cópias').fs.filter((f) => !f.lixo).sort((a, b) => (a.n < b.n ? 1 : -1))[0];
fs.writeFileSync(path.join(dir, boaD.n), boaD.b);
for (const e of G.pasta(...P, 'Anexos').ps) { fs.mkdirSync(path.join(dir, 'Anexos', e.n), { recursive: true }); e.fs.forEach((f) => fs.writeFileSync(path.join(dir, 'Anexos', e.n, f.n), f.b)); }
const repor = () => execFileSync('node', [path.join(raizRepo, 'scripts/repor-copia.mjs'), path.join(dir, boaD.n), '--anexos', path.join(dir, 'Anexos')], { env: { ...process.env, SUPABASE_URL: API_URL, SUPABASE_SECRET_KEY: SECRET_KEY }, stdio: 'pipe' }).toString();
assert.throws(repor, /servidor vazio/); ok(true, 'a reposição recusa um servidor que já tem dados');
await limpar(); ok(sql('select count(*) from public.registos') === '0' && sql('select count(*) from auth.users') === '0', 'servidor vazio (como se o disco tivesse avariado)');
const saida = repor(); console.log(saida.trim().split('\n').map((l) => '    ' + l).join('\n'));
const depois = retrato();
TABS.forEach((t) => assert.equal(depois[t], antes[t], 'tabela ' + t)); ok(true, 'depois de repor, todas as tabelas ficam iguais ao que eram, linha a linha');
ok(sql(`select count(*) from storage.objects where bucket_id = 'anexos'`) === '23', 'os 23 anexos voltaram');
ok(sql('select tgenabled from pg_trigger where tgname = \'registo_antes\'') === 'O', 'as regras de gravação ficaram ligadas');
ok(sql(`select count(*) from public.auditoria where acao = 'teste'`) === '1', 'a auditoria voltou');
fs.rmSync(dir, { recursive: true });
console.log(feitos + ' verificações passaram.');
