// A função «avisos» do servidor (db/funcoes/avisos/index.ts), tal como se publica, a correr neste computador contra o servidor de ensaio;
// e um aparelho de ensaio, que recebe e decifra os avisos como o navegador (RFC 8291) e confirma a assinatura (RFC 8292).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { webcrypto as W } from 'node:crypto';
import { transformSync } from 'esbuild';

const SERVICO = 'sb_secret_ensaio', em64 = (b) => Buffer.from(b).toString('base64url'), de64 = (s) => new Uint8Array(Buffer.from(s, 'base64url')), TX = new TextEncoder();
const hkdf = async (sal, chave, info, n) => new Uint8Array(await W.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt: sal, info }, await W.subtle.importKey('raw', chave, 'HKDF', false, ['deriveBits']), n * 8));

export async function aparelho(endereco) {
  const par = await W.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']), pub = new Uint8Array(await W.subtle.exportKey('raw', par.publicKey)), auth = W.getRandomValues(new Uint8Array(16));
  return {
    endereco, p256dh: em64(pub), auth: em64(auth), recebidos: [], responde: 201,
    async abrir(corpo) {
      const b = new Uint8Array(corpo), sal = b.slice(0, 16), n = b[20], dele = b.slice(21, 21 + n), c = b.slice(21 + n);
      const comum = new Uint8Array(await W.subtle.deriveBits({ name: 'ECDH', public: await W.subtle.importKey('raw', dele, { name: 'ECDH', namedCurve: 'P-256' }, false, []) }, par.privateKey, 256));
      const ikm = await hkdf(auth, comum, Buffer.concat([TX.encode('WebPush: info\0'), pub, dele]), 32), cek = await hkdf(sal, ikm, TX.encode('Content-Encoding: aes128gcm\0'), 16), iv = await hkdf(sal, ikm, TX.encode('Content-Encoding: nonce\0'), 12);
      const t = new Uint8Array(await W.subtle.decrypt({ name: 'AES-GCM', iv }, await W.subtle.importKey('raw', cek, 'AES-GCM', false, ['decrypt']), c)); if (t[t.length - 1] !== 2) throw new Error('falta o fim do registo');
      return JSON.parse(new TextDecoder().decode(t.slice(0, -1)));
    },
  };
}
async function assinatura(h, origem) {
  const m = /^vapid t=([\w-]+)\.([\w-]+)\.([\w-]+), k=([\w-]+)$/.exec(h || ''); if (!m) return 'cabeçalho';
  const k = await W.subtle.importKey('raw', de64(m[4]), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']); if (!(await W.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, k, de64(m[3]), TX.encode(m[1] + '.' + m[2])))) return 'assinatura';
  const p = JSON.parse(Buffer.from(m[2], 'base64url')), s = p.exp - Date.now() / 1000; return p.aud !== origem ? 'destino' : s < 60 || s > 86400 ? 'prazo' : !/^https:/.test(p.sub) ? 'contacto' : '';
}
// F: servidor de ensaio. Devolve { chamar(corpo, cabeçalhos), aparelhos } e publica a função nele.
export function funcaoAvisos(raiz, F) {
  const js = transformSync(readFileSync(join(raiz, 'db/funcoes/avisos/index.ts'), 'utf8'), { loader: 'ts', format: 'esm' }).code; let trata = null; const X = { aparelhos: [], problemas: [] };
  const busca = async (u, o = {}) => {
    const url = String(u), h = Object.fromEntries(Object.entries(o.headers || {}).map(([k, v]) => [k.toLowerCase(), v]));
    if (url.startsWith(F.url + '/rest/v1/rpc/')) {
      const n = url.split('/').pop(); if (h.apikey !== SERVICO) { const r = await F.pedir('POST', '/rest/v1/rpc/' + n, h, o.body); return new Response(r.body || '', { status: r.status === 204 ? 200 : r.status }); }
      const val = (v) => (v == null ? 'null' : typeof v === 'object' ? "'" + JSON.stringify(v).replace(/'/g, "''") + "'::jsonb" : typeof v === 'string' ? "'" + v.replace(/'/g, "''") + "'" : String(v)), args = Object.entries(JSON.parse(o.body || '{}')).map(([k, v]) => k + ' => ' + val(v)).join(', ');
      const conj = await F.sql(`select proretset from pg_proc where proname = '${n}' and pronamespace = 'public'::regnamespace limit 1`), q = conj === 't' ? `select coalesce(json_agg(x), '[]') from public.${n}(${args}) x` : `select to_json(public.${n}(${args}))`;
      try { return new Response((await F.sql('begin; set local role service_role; ' + q + '; commit;')) || 'null', { status: 200 }); } catch (e) { return new Response(JSON.stringify({ message: e.message }), { status: 400 }); }
    }
    const a = X.aparelhos.find((x) => x.endereco === url); if (!a) return new Response('', { status: 404 });
    const mal = await assinatura(h.authorization, new URL(url).origin); if (mal || h['content-encoding'] !== 'aes128gcm' || !h.ttl) X.problemas.push(mal || 'cabeçalhos'); if (a.responde < 300) a.recebidos.push(await a.abrir(o.body));
    return new Response('', { status: a.responde });
  };
  const Deno = { env: { get: (k) => ({ SUPABASE_URL: F.url, SUPABASE_SERVICE_ROLE_KEY: SERVICO, SUPABASE_ANON_KEY: 'sb_publishable_ensaio' })[k] }, serve: (f) => { trata = f; } };
  new Function('Deno', 'fetch', 'crypto', js)(Deno, busca, W);
  X.chamar = async (corpo, h) => { const r = await trata(new Request('http://x/avisos', { method: 'POST', headers: { 'content-type': 'application/json', ...(h || {}) }, body: JSON.stringify(corpo || {}) })); return { st: r.status, j: await r.json() }; };
  X.pedirHora = async () => { const k = 'k'.repeat(48) + Math.random().toString(36).slice(2); await F.sql(`update avisos_config set pedido_resumo = rega_resumo('${k}'), pedido_ate = now() + interval '5 minutes'`); return X.chamar({ acao: 'enviar' }, { 'x-avisos-chave': k }); };
  return X;
}
