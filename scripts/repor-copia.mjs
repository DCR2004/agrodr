// Repõe uma cópia de segurança do AgroDR num projeto Supabase novo.
//
//   1. criar o projeto Supabase, correr db/schema.sql no «SQL Editor» e publicar as funções de db/funcoes/;
//   2. SUPABASE_URL=https://….supabase.co SUPABASE_SECRET_KEY=sb_secret_… \
//        node scripts/repor-copia.mjs agrodr-copia-2026-12-27-031000.json.gz [--anexos pasta]
//      (--anexos: a pasta «Anexos» descarregada do Google Drive)
//   3. pôr o endereço e a chave pública do projeto novo em config.js e em copia_config.endereco.
//
// As palavras-passe não estão na cópia: cada pessoa escolhe uma nova em «Esqueci-me da palavra-passe».
// Só escreve num servidor vazio (sem unidades de exploração). A chave secreta nunca fica gravada.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { randomBytes } from 'node:crypto';

const ARGS = process.argv.slice(2), iA = ARGS.indexOf('--anexos'), PASTA = iA >= 0 ? ARGS[iA + 1] : '';
const FICH = ARGS.filter((x, i) => !x.startsWith('--') && !(iA >= 0 && i === iA + 1))[0];
const BASE = String(process.env.SUPABASE_URL || '').replace(/\/+$/, ''), CH = process.env.SUPABASE_SECRET_KEY || '';
if (!FICH || !BASE || !CH) { console.error('Uso: SUPABASE_URL=… SUPABASE_SECRET_KEY=… node scripts/repor-copia.mjs <copia.json.gz> [--anexos pasta]'); process.exit(2); }

const cab = (x = {}) => ({ apikey: CH, ...(CH.startsWith('sb_') ? {} : { Authorization: 'Bearer ' + CH }), ...x });
const pedir = async (c, o = {}) => { const r = await fetch(BASE + c, o), t = await r.text(); let j = null; try { j = t ? JSON.parse(t) : null; } catch { j = t; } if (!r.ok) throw new Error((j && (j.message || j.msg || j.error)) || 'HTTP ' + r.status); return j; };
const post = (c, b) => pedir(c, { method: 'POST', headers: cab({ 'Content-Type': 'application/json' }), body: JSON.stringify(b) });

// os números voltam tal como estavam na base de dados (12.50 não passa a 12.5, nem se perdem algarismos)
const exato = (_k, v, c) => (typeof v === 'number' && JSON.rawJSON && c && c.source !== String(v) ? JSON.rawJSON(c.source) : v);
const bruto = fs.readFileSync(FICH), copia = JSON.parse((bruto[0] === 0x1f ? zlib.gunzipSync(bruto) : bruto).toString('utf8'), exato);
if (copia.formato !== 'agrodr-copia' || !copia.tabelas) { console.error('Este ficheiro não é uma cópia de segurança do AgroDR.'); process.exit(1); }
const T = copia.tabelas;
console.log('Cópia de ' + copia.criada + ': ' + Object.entries(T).map(([k, v]) => v.length + ' ' + k).join(', ') + '.');

const la = await pedir('/rest/v1/exploracoes?select=id&limit=1', { headers: cab() });
if (la.length) { console.error('O servidor de destino já tem unidades de exploração. Só se repõe num servidor vazio.'); process.exit(1); }

let n = 0;
for (const u of T.utilizadores) {
  const banido = u.banido_ate && new Date(u.banido_ate) > new Date() ? { ban_duration: Math.ceil((new Date(u.banido_ate) - Date.now()) / 3600000) + 'h' } : {};
  await post('/auth/v1/admin/users', { id: u.id, email: u.email, email_confirm: !!u.confirmado_em, user_metadata: u.dados || {}, password: randomBytes(24).toString('base64url'), ...banido });
  n++;
}
console.log(n + ' contas criadas (com uma palavra-passe ao acaso).');

const ORDEM = ['perfis', 'exploracoes', 'membros', 'admins', 'registos', 'rega_dispositivos', 'rega_eventos', 'rega_comandos', 'auditoria', 'registo_hist'];
for (const t of ORDEM) {
  const xs = T[t] || []; let k = 0;
  for (let i = 0; i < xs.length; i += 500) k += await post('/rest/v1/rpc/copia_repor', { p_tabela: t, p_linhas: xs.slice(i, i + 500) });
  console.log(t + ': ' + k + ' de ' + xs.length);
  if (k !== xs.length) { console.error('Faltaram linhas em «' + t + '».'); process.exitCode = 1; }
}

if (PASTA) {
  const tipos = { pdf: 'application/pdf', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' };
  let a = 0, mau = 0;
  for (const e of fs.readdirSync(PASTA, { recursive: true, withFileTypes: true })) {
    if (!e.isFile()) continue;
    const f = path.join(e.parentPath, e.name), rel = path.relative(PASTA, f).split(path.sep);
    try { await pedir('/storage/v1/object/anexos/' + rel.map(encodeURIComponent).join('/'), { method: 'POST', headers: cab({ 'Content-Type': tipos[e.name.split('.').pop().toLowerCase()] || 'application/octet-stream', 'x-upsert': 'true' }), body: fs.readFileSync(f) }); a++; } catch (x) { mau++; console.error('anexo por repor: ' + rel.join('/') + ' (' + x.message + ')'); }
  }
  console.log(a + ' anexos repostos' + (mau ? ', ' + mau + ' por repor' : '') + '.'); if (mau) process.exitCode = 1;
}
console.log(process.exitCode ? 'Reposição incompleta: veja os avisos acima.' : 'Reposição completa.');
