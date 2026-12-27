// Supabase Edge Function «copia»: cópia de segurança diária do AgroDR.
//  · lê todos os dados numa só vez (função copia_dados), comprime-os e grava-os no contentor privado «copias»;
//  · volta a ler o ficheiro gravado e compara a impressão digital (SHA-256) antes de dar a cópia por boa;
//  · apaga as cópias antigas (ficam as últimas 3, uma por dia);
//  · entrega as cópias e os anexos ao programa do Google Drive do administrador, por ligações que duram 15 minutos.
// Quem pode pedir: o pedido automático (chave de uso único), o programa do Drive (chave própria, só de leitura)
// e os administradores do site (com a sua sessão).
// Publicar: Supabase › Edge Functions › Deploy a new function › nome «copia» › colar este ficheiro, com a
// «verificação de JWT» DESLIGADA (o pedido automático e o Drive não têm sessão; a função confirma as chaves).
const BASE = Deno.env.get('SUPABASE_URL')!;
const daLista = (n: string) => { try { const j = JSON.parse(Deno.env.get(n) || '{}'); return String(j.default || Object.values(j)[0] || ''); } catch { return ''; } };
const SECRETA = daLista('SUPABASE_SECRET_KEYS') || Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';
// endereço visto de fora, para as ligações de descarga (só muda no ensaio local)
const BASE_PUBLICA = Deno.env.get('COPIA_ENDERECO_PUBLICO') || BASE;
const PUBLICA = daLista('SUPABASE_PUBLISHABLE_KEYS') || Deno.env.get('SUPABASE_ANON_KEY') || '';
const ORIGENS = ['https://dcr2004.github.io', 'http://localhost:8080', 'http://127.0.0.1:8080'];
const DURA = 900; // segundos que dura cada ligação para descarregar

const cors = (o: string | null) => ({
  'Access-Control-Allow-Origin': o && ORIGENS.includes(o) ? o : ORIGENS[0],
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Content-Type': 'application/json',
});
// As chaves novas (sb_secret_…) vão só em «apikey»; as antigas (JWT) também em «Authorization».
const cab = (x: Record<string, string> = {}) => ({ apikey: SECRETA, ...(SECRETA.startsWith('sb_') ? {} : { Authorization: 'Bearer ' + SECRETA }), ...x });
const JS = { 'Content-Type': 'application/json' };

async function pedir(caminho: string, o: RequestInit = {}) {
  const r = await fetch(BASE + caminho, o);
  if (!r.ok) { const t = await r.text(); let m = t; try { const j = JSON.parse(t); m = j.message || j.error || t; } catch { /* texto simples */ } throw new Error(m.slice(0, 300) || 'HTTP ' + r.status); }
  return r;
}
async function rpc(nome: string, args: unknown = {}) {
  const t = await (await pedir('/rest/v1/rpc/' + nome, { method: 'POST', headers: cab(JS), body: JSON.stringify(args) })).text();
  return t ? JSON.parse(t) : null;
}
const sha256 = async (b: Uint8Array) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', b as BufferSource))].map((x) => x.toString(16).padStart(2, '0')).join('');
const lisboa = (d: Date) => d.toLocaleString('sv-SE', { timeZone: 'Europe/Lisbon' }); // AAAA-MM-DD HH:MM:SS
const assinar = async (contentor: string, caminhos: string[]) => {
  const xs = await (await pedir('/storage/v1/object/sign/' + contentor, { method: 'POST', headers: cab(JS), body: JSON.stringify({ expiresIn: DURA, paths: caminhos }) })).json();
  // o Supabase devolve o caminho tal como está; aqui vai codificado, porque os nomes podem ter espaços, «&» ou «?»
  return xs.map((x: { path: string; signedURL?: string; signedUrl?: string }) => {
    const senha = String(x.signedURL || x.signedUrl || '').split('?token=').pop();
    return { caminho: x.path, url: senha && (x.signedURL || x.signedUrl) ? BASE_PUBLICA + '/storage/v1/object/sign/' + contentor + '/' + x.path.split('/').map(encodeURIComponent).join('/') + '?token=' + senha : '' };
  });
};

async function fazer(origem: string) {
  const nome = 'agrodr-copia-' + lisboa(new Date()).replace(' ', '-').replace(/:/g, '') + '.json.gz';
  try {
    const r = await pedir('/rest/v1/rpc/copia_dados', { method: 'POST', headers: cab(JS), body: JSON.stringify({ p_nome: nome, p_origem: origem }) });
    let fim = 0; // último carácter: uma leitura cortada a meio não acaba em «}»
    const ver = new TransformStream<Uint8Array, Uint8Array>({ transform(c, k) { for (let i = c.length - 1; i >= 0; i--) if (c[i] > 32) { fim = c[i]; break; } k.enqueue(c); } });
    const gz = new Uint8Array(await new Response(r.body!.pipeThrough(ver).pipeThrough(new CompressionStream('gzip') as unknown as ReadableWritablePair<Uint8Array, Uint8Array>)).arrayBuffer());
    if (fim !== 125) throw new Error('a leitura dos dados ficou a meio');
    const h = await sha256(gz);
    await pedir('/storage/v1/object/copias/' + nome, { method: 'POST', headers: cab({ 'Content-Type': 'application/gzip', 'x-upsert': 'true' }), body: gz });
    const lido = new Uint8Array(await (await pedir('/storage/v1/object/copias/' + nome, { headers: cab() })).arrayBuffer());
    if (await sha256(lido) !== h) throw new Error('o ficheiro gravado não é igual ao original');
    const ficam: string[] = await rpc('copia_concluir', { p_nome: nome, p_bytes: gz.length, p_sha256: h });
    // limpa as antigas; se falhar, tenta outra vez na próxima cópia
    try {
      const xs: { name: string }[] = await (await pedir('/storage/v1/object/list/copias', { method: 'POST', headers: cab(JS), body: JSON.stringify({ prefix: '', limit: 1000 }) })).json();
      const fora = xs.map((x) => x.name).filter((n) => n.startsWith('agrodr-copia-') && !ficam.includes(n) && n < nome);
      if (fora.length) await pedir('/storage/v1/object/copias', { method: 'DELETE', headers: cab(JS), body: JSON.stringify({ prefixes: fora }) });
    } catch (e) { console.error('limpeza das cópias antigas', e); }
    return { nome, bytes: gz.length, sha256: h, ficam };
  } catch (e) {
    const m = String((e as Error).message || e);
    try { await rpc('copia_falhou', { p_nome: nome, p_origem: origem, p_erro: m }); } catch (x) { console.error('copia_falhou', x); }
    throw new Error('A cópia de segurança falhou: ' + m);
  }
}

Deno.serve(async (req) => {
  const c = cors(req.headers.get('origin')), resp = (x: unknown, st = 200) => new Response(JSON.stringify(x), { status: st, headers: c });
  if (req.method === 'OPTIONS') return new Response('ok', { headers: c });
  try {
    const p = await req.json().catch(() => ({})), acao = String(p.acao || '');
    const chave = req.headers.get('x-copia-chave') || '';
    if (chave) {
      const quem = await rpc('copia_autorizar', { p_chave: chave });
      if (quem === 'diaria' && acao === 'fazer') return resp(await fazer('diaria'));
      if (quem !== 'drive') return resp({ erro: 'Chave inválida. Crie uma nova em AgroDR › Administração › Cópias de segurança.' }, 401);
      if (acao === 'drive') {
        let xs = await rpc('copia_lista');
        const hoje = lisboa(new Date()).slice(0, 10);
        if (!xs.length || lisboa(new Date(xs[0].em)).slice(0, 10) !== hoje) { await fazer('drive'); xs = await rpc('copia_lista'); }
        const urls = await assinar('copias', xs.map((x: { nome: string }) => x.nome));
        return resp({ copias: xs.map((x: { nome: string }) => ({ ...x, url: (urls.find((u: { caminho: string }) => u.caminho === x.nome) || {}).url })), anexos: await rpc('copia_anexos') });
      }
      if (acao === 'anexos') return resp({ anexos: await assinar('anexos', (Array.isArray(p.caminhos) ? p.caminhos : []).slice(0, 100).map(String)) });
      if (acao === 'drive_estado') {
        const n = (x: unknown) => Math.max(0, Math.round(Number(x) || 0)), e = p.estado || {};
        await rpc('copia_drive_estado', { p_estado: { ok: e.ok === true, copias: (Array.isArray(e.copias) ? e.copias : []).slice(0, 10).map((x: unknown) => String(x).slice(0, 80)), anexos: n(e.anexos), faltam: n(e.faltam), erro: String(e.erro || '').slice(0, 300), pasta: /^https:\/\/drive\.google\.com\//.test(String(e.pasta || '')) ? String(e.pasta).slice(0, 200) : '' } });
        return resp({ ok: true });
      }
      return resp({ erro: 'pedido desconhecido' }, 400);
    }
    // administrador, com a sua sessão
    const sessao = req.headers.get('authorization') || '';
    if (!/^Bearer .{40,}/.test(sessao)) return resp({ erro: 'Sem autorização.' }, 401);
    const nome = p.nome ? String(p.nome) : null;
    const ok = await fetch(BASE + '/rest/v1/rpc/admin_copia_pedido', { method: 'POST', headers: { ...JS, apikey: PUBLICA, Authorization: sessao }, body: JSON.stringify({ p_acao: acao, p_nome: nome }) });
    if (!ok.ok) return resp({ erro: 'Só um administrador pode fazer isto.' }, 403);
    if (acao === 'fazer') return resp(await fazer('pedido'));
    if (!nome || !/^agrodr-copia-[\d-]+\.json\.gz$/.test(nome)) return resp({ erro: 'cópia desconhecida' }, 400);
    return resp((await assinar('copias', [nome]))[0]);
  } catch (e) {
    return resp({ erro: String((e as Error).message || e) }, 500);
  }
});
