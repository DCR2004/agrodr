// Supabase Edge Function «avisos»: entrega os avisos do AgroDR no telemóvel ou no computador, com o site fechado.
//  · de hora a hora, o servidor pede («enviar») e a função entrega o que está guardado para esse dia a cada aparelho à hora que a pessoa escolheu;
//  · «chave»: dá a chave pública de que o navegador precisa para ligar os avisos (as chaves são criadas aqui, à primeira vez, e a privada não sai do servidor);
//  · «teste»: envia um aviso de experiência para um aparelho da própria pessoa.
// O texto vai cifrado do servidor até ao aparelho (RFC 8291); o serviço do navegador só faz a entrega (RFC 8030 e RFC 8292).
// Publicar: Supabase › Edge Functions › Deploy a new function › nome «avisos» › colar este ficheiro, com a
// «verificação de JWT» DESLIGADA (o pedido automático não tem sessão; a função confirma a chave ou a sessão).
const BASE = Deno.env.get('SUPABASE_URL')!;
const daLista = (n: string) => { try { const j = JSON.parse(Deno.env.get(n) || '{}'); return String(j.default || Object.values(j)[0] || ''); } catch { return ''; } };
const SECRETA = daLista('SUPABASE_SECRET_KEYS') || Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';
const PUBLICA = daLista('SUPABASE_PUBLISHABLE_KEYS') || Deno.env.get('SUPABASE_ANON_KEY') || '';
const ORIGENS = ['https://dcr2004.github.io', 'http://localhost:8080', 'http://127.0.0.1:8080'];
const SITE = 'https://dcr2004.github.io/agrodr/';
const JS = { 'Content-Type': 'application/json' };

const cors = (o: string | null) => ({
  'Access-Control-Allow-Origin': o && ORIGENS.includes(o) ? o : ORIGENS[0],
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Content-Type': 'application/json',
});
// As chaves novas (sb_secret_…) vão só em «apikey»; as antigas (JWT) também em «Authorization».
const cab = () => ({ ...JS, apikey: SECRETA, ...(SECRETA.startsWith('sb_') ? {} : { Authorization: 'Bearer ' + SECRETA }) });
async function rpc(nome: string, args: unknown = {}, h: Record<string, string> = cab()) {
  const r = await fetch(BASE + '/rest/v1/rpc/' + nome, { method: 'POST', headers: h, body: JSON.stringify(args) }), t = await r.text();
  if (!r.ok) { let m = t; try { m = JSON.parse(t).message || t; } catch { /* texto simples */ } throw new Error(m.slice(0, 300) || 'HTTP ' + r.status); }
  return t ? JSON.parse(t) : null;
}

// ---------- cifra e assinatura ----------
type B = Uint8Array<ArrayBuffer>;
const TX = new TextEncoder();
const de64 = (s: string): B => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const em64 = (b: Uint8Array) => btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const junta = (...xs: Uint8Array[]): B => { const o = new Uint8Array(xs.reduce((t, x) => t + x.length, 0)); let i = 0; for (const x of xs) { o.set(x, i); i += x.length; } return o; };
const hkdf = async (sal: B, chave: B, info: B, n: number): Promise<B> => new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt: sal, info }, await crypto.subtle.importKey('raw', chave, 'HKDF', false, ['deriveBits']), n * 8));
// RFC 8291: só o aparelho consegue ler
async function cifrar(texto: string, p256dh: string, auth: string): Promise<B> {
  const dele = de64(p256dh), par = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']) as CryptoKeyPair;
  const meu = new Uint8Array(await crypto.subtle.exportKey('raw', par.publicKey)), sal = crypto.getRandomValues(new Uint8Array(16));
  const comum = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: await crypto.subtle.importKey('raw', dele, { name: 'ECDH', namedCurve: 'P-256' }, false, []) }, par.privateKey, 256));
  const ikm = await hkdf(de64(auth), comum, junta(TX.encode('WebPush: info\0'), dele, meu), 32);
  const cek = await hkdf(sal, ikm, TX.encode('Content-Encoding: aes128gcm\0'), 16), nonce = await hkdf(sal, ikm, TX.encode('Content-Encoding: nonce\0'), 12);
  const c = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt']), junta(TX.encode(texto), new Uint8Array([2]))));
  return junta(sal, new Uint8Array([0, 0, 16, 0, meu.length]), meu, c); // registo de 4096 octetos
}
let CH: { publica: string; privada: CryptoKey } | null = null;
async function chaves() {
  if (CH) return CH;
  let k = await rpc('avisos_chaves');
  if (!k || !k.publica) {
    const par = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']) as CryptoKeyPair;
    // se dois pedidos as criarem ao mesmo tempo, ficam as primeiras: a resposta traz sempre as que valem
    k = await rpc('avisos_chaves', { p_publica: em64(new Uint8Array(await crypto.subtle.exportKey('raw', par.publicKey))), p_privada: await crypto.subtle.exportKey('jwk', par.privateKey) });
  }
  return (CH = { publica: k.publica, privada: await crypto.subtle.importKey('jwk', k.privada, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']) });
}
const PASSES = new Map<string, { t: string; ate: number }>();
// RFC 8292: prova ao serviço de entrega que o pedido vem do AgroDR
async function passe(origem: string) {
  const agora = Math.floor(Date.now() / 1000), g = PASSES.get(origem); if (g && g.ate > agora + 3600) return g.t;
  const k = await chaves(), ate = agora + 12 * 3600, corpo = em64(TX.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' }))) + '.' + em64(TX.encode(JSON.stringify({ aud: origem, exp: ate, sub: SITE })));
  const t = 'vapid t=' + corpo + '.' + em64(new Uint8Array(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, k.privada, TX.encode(corpo)))) + ', k=' + k.publica;
  PASSES.set(origem, { t, ate }); return t;
}

type Aparelho = { endereco: string; p256dh: string; auth: string };
const SERVICOS = /^https:\/\/([a-z0-9-]+\.)*(googleapis\.com|mozilla\.com|push\.apple\.com|notify\.windows\.com)\//;
async function entregar(a: Aparelho, m: { titulo: string; texto: string; url: string; tag: string }) {
  if (!SERVICOS.test(a.endereco)) return 0;
  const r = await fetch(a.endereco, { method: 'POST', headers: { 'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream', TTL: '43200', Urgency: 'normal', Authorization: await passe(new URL(a.endereco).origin) }, body: await cifrar(JSON.stringify(m), a.p256dh, a.auth), redirect: 'error', signal: AbortSignal.timeout(15000) });
  await r.body?.cancel(); return r.status;
}

// ---------- o que se diz ----------
const curto = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s);
type Unidade = { id: string; nome: string; avisos: { t: string; n: string }[] };
function mensagem(us: Unidade[]) {
  const PESO: Record<string, number> = { erro: 0, aviso: 1, info: 2 }, varias = us.length > 1;
  const xs = us.flatMap((u) => u.avisos.map((a) => ({ ...a, u: u.nome }))).sort((a, b) => (PESO[a.n] ?? 2) - (PESO[b.n] ?? 2));
  return { titulo: varias ? 'AgroDR (' + xs.length + ')' : curto(us[0].nome || 'AgroDR', 60) + (xs.length > 1 ? ' (' + xs.length + ')' : ''), texto: xs.slice(0, 4).map((x) => '• ' + (varias ? curto(x.u, 24) + ': ' : '') + curto(x.t, 140)).join('\n') + (xs.length > 4 ? '\n+' + (xs.length - 4) : ''), url: '#alertas', tag: 'agrodr-dia' };
}
async function enviar() {
  const fim = Date.now() + 50000; let enviados = 0, falhas = 0, fora = 0;
  while (Date.now() < fim) {
    const xs: (Aparelho & { unidades: Unidade[] })[] = await rpc('avisos_tirar', { p_limite: 60 }); if (!xs.length) break;
    await Promise.all(xs.map(async (a) => {
      let st = 0; try { st = await entregar(a, mensagem(a.unidades)); } catch (e) { console.error('entrega', String((e as Error).message || e)); }
      const ok = st >= 200 && st < 300, saiu = st === 404 || st === 410; if (ok) enviados++; else if (saiu) fora++; else falhas++;
      await rpc('avisos_enviado', { p_endereco: a.endereco, p_ok: ok, p_apagar: saiu });
    }));
    if (xs.length < 60) break;
  }
  return { enviados, falhas, fora };
}

Deno.serve(async (req) => {
  const c = cors(req.headers.get('origin')), resp = (x: unknown, st = 200) => new Response(JSON.stringify(x), { status: st, headers: c });
  if (req.method === 'OPTIONS') return new Response('ok', { headers: c });
  try {
    const p = await req.json().catch(() => ({})), acao = String(p.acao || ''), chave = req.headers.get('x-avisos-chave') || '';
    if (chave) return acao === 'enviar' && (await rpc('avisos_autorizar', { p_chave: chave })) === true ? resp(await enviar()) : resp({ erro: 'Sem autorização.' }, 401);
    const sessao = req.headers.get('authorization') || '';
    if (!/^Bearer .{20,}/.test(sessao)) return resp({ erro: 'Sem autorização.' }, 401);
    let meus: { endereco: string }[];
    try { meus = await rpc('avisos_aparelhos_meus', {}, { ...JS, apikey: PUBLICA, Authorization: sessao }); } catch { return resp({ erro: 'Inicie sessão outra vez.' }, 401); }
    if (acao === 'chave') return resp({ chave: (await chaves()).publica });
    if (acao === 'teste') {
      const a = { endereco: String(p.endereco || ''), p256dh: String(p.p256dh || ''), auth: String(p.auth || '') };
      if (!meus.some((x) => x.endereco === a.endereco)) return resp({ erro: 'Ligue primeiro os avisos neste aparelho.' }, 400);
      const st = await entregar(a, { titulo: 'AgroDR', texto: curto(String(p.texto || 'Os avisos estão ligados neste aparelho.'), 200), url: '#alertascfg', tag: 'agrodr-teste' });
      return st >= 200 && st < 300 ? resp({ ok: true }) : resp({ erro: st === 404 || st === 410 ? 'Este aparelho deixou de aceitar avisos. Desligue-os e volte a ligá-los.' : 'O aviso não foi entregue. Tente outra vez daqui a pouco.' }, 502);
    }
    return resp({ erro: 'pedido desconhecido' }, 400);
  } catch (e) {
    console.error(e); return resp({ erro: String((e as Error).message || e) }, 500);
  }
});
