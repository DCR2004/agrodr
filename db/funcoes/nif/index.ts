// Supabase Edge Function «nif»: consulta um NIF português no VIES (Comissão Europeia) e devolve o nome e a morada.
// O VIES não permite pedidos diretos do navegador (CORS), por isso a consulta passa por aqui.
// Publicar: Supabase › Edge Functions › Deploy a new function › nome «nif» › colar este ficheiro (verificação de JWT ligada).
// Fonte dos dados: VIES, https://ec.europa.eu/taxation_customs/vies/
const ORIGENS = ['https://dcr2004.github.io', 'http://localhost:8080', 'http://127.0.0.1:8080'];
const cab = (o: string | null) => ({
  'Access-Control-Allow-Origin': o && ORIGENS.includes(o) ? o : ORIGENS[0],
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Content-Type': 'application/json',
});
const nifValido = (n: string) => {
  if (!/^[125689]\d{8}$|^(45|70|71|72|74|75|77|79|90|91|98|99)\d{7}$/.test(n)) return false;
  let s = 0; for (let i = 0; i < 8; i++) s += Number(n[i]) * (9 - i);
  const r = 11 - (s % 11); return (r >= 10 ? 0 : r) === Number(n[8]);
};
Deno.serve(async (req) => {
  const o = req.headers.get('origin');
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cab(o) });
  try {
    const { nif } = await req.json();
    const n = String(nif || '').replace(/\D/g, '');
    if (!nifValido(n)) return new Response(JSON.stringify({ valido: false, erro: 'NIF inválido' }), { status: 400, headers: cab(o) });
    const r = await fetch('https://ec.europa.eu/taxation_customs/vies/rest-api/ms/PT/vat/' + n, { headers: { Accept: 'application/json' } });
    if (!r.ok) return new Response(JSON.stringify({ erro: 'O VIES respondeu ' + r.status }), { status: 502, headers: cab(o) });
    const j = await r.json();
    const limpa = (t: unknown) => String(t || '').replace(/^-+$/, '').trim();
    return new Response(JSON.stringify({ valido: !!j.isValid, nome: limpa(j.name), morada: limpa(j.address), fonte: 'VIES (Comissão Europeia)' }), { headers: cab(o) });
  } catch (e) {
    return new Response(JSON.stringify({ erro: String((e as Error).message || e) }), { status: 500, headers: cab(o) });
  }
});
