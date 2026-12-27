// Dois separadores do AgroDR no mesmo navegador, com uma base de dados simulada: nenhum pode apagar nem esconder
// o que o outro guardou, nem misturar duas unidades de exploração.
// Corre dentro do e2e.mjs ou sozinho: node tests/separadores.mjs [url]
const E1 = '11111111-1111-4111-8111-111111111111', E2 = '22222222-2222-4222-8222-222222222222', U = '99999999-9999-4999-8999-999999999999';

export async function separadores(browser, base, ok, erros) {
  // base de dados simulada: só aceita uma alteração se for mais recente, como a verdadeira
  const linhas = new Map(); let relogio = Date.parse('2026-12-01T00:00:00Z'), pausa = null;
  const por = (exp, colecao, id, dados, atualizado, apagado) => { const k = exp + '|' + colecao + '|' + id, v = linhas.get(k); if (v && v.atualizado >= atualizado) return; relogio += 1000; linhas.set(k, { exploracao_id: exp, colecao, id, dados, atualizado, apagado: !!apagado, servidor_em: new Date(relogio).toISOString() }); };
  por(E1, 'cfg', 'geral', { nome_exploracao: 'Unidade Um' }, '2026-12-01T00:00:00.000Z'); por(E2, 'cfg', 'geral', { nome_exploracao: 'Unidade Dois' }, '2026-12-01T00:00:00.000Z');
  for (let i = 1; i <= 3; i++) { por(E1, 'trab', 'um' + i, { nome: 'Pessoa ' + i }, '2026-12-01T00:00:00.000Z'); por(E2, 'trab', 'dois' + i, { nome: 'Outra ' + i }, '2026-12-01T00:00:00.000Z'); }
  const c = await browser.newContext({ viewport: { width: 1200, height: 800 }, locale: 'pt-PT', timezoneId: 'Europe/Lisbon', serviceWorkers: 'block' });
  await c.route((u) => u.hostname.endsWith('.supabase.co') || /^\/(rest|auth|storage|functions)\/v1\//.test(u.pathname), async (r) => {
    const q = r.request(), u = new URL(q.url()), j = (x) => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(x) });
    if (q.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' } });
    if (/\/rest\/v1\/registos$/.test(u.pathname)) {
      if (q.method() === 'POST') { if (pausa) await pausa(); q.postDataJSON().forEach((l) => por(l.exploracao_id, l.colecao, l.id, l.dados, l.atualizado, l.apagado)); return j([]); }
      const exp = (u.searchParams.get('exploracao_id') || '').replace('eq.', ''), desde = (u.searchParams.get('servidor_em') || '').replace('gt.', ''), off = Number(u.searchParams.get('offset') || 0);
      return j([...linhas.values()].filter((l) => l.exploracao_id === exp && (!desde || l.servidor_em > desde)).sort((a, b) => a.servidor_em.localeCompare(b.servidor_em)).slice(off, off + 1000));
    }
    if (/\/rest\/v1\/exploracoes/.test(u.pathname)) return j([{ id: E1, nome: 'Unidade Um', dono: U }, { id: E2, nome: 'Unidade Dois', dono: U }]);
    return j(/meu_perfil/.test(u.pathname) ? { nome: 'Ana', id: U } : /e_admin/.test(u.pathname) ? false : []);
  });
  await c.route((u) => !['localhost', '127.0.0.1'].includes(u.hostname) && !u.hostname.endsWith('.supabase.co') && u.origin !== new URL(base).origin, (r) => r.abort());
  await c.addInitScript(([e1, u]) => { if (localStorage.getItem('ag:sb_sess')) return; localStorage.setItem('ag:sb_sess', JSON.stringify({ access_token: 'x', refresh_token: 'y', expires_at: 4102444800, user: { id: u, email: 'ana@exemplo.pt' } })); localStorage.setItem('ag:sb_conf', JSON.stringify({ exp: e1 })); localStorage.setItem('ag:local_exp', JSON.stringify(e1)); }, [E1, U]);
  const pronto = (p) => p.waitForFunction(() => window.AG && AG.ST.mode === 'local' && AG.L('trab').length === 3, null, { timeout: 20000 });
  const abrir = async () => { const p = await c.newPage(); p.setDefaultTimeout(15000); p.on('pageerror', (e) => erros.push('erro na página (separadores): ' + e.message)); await p.goto(base + 'index.html#recursos'); await pronto(p); return p; };
  const nome = (p, id) => p.evaluate((x) => (AG.ST.data.trab.get(x) || {}).nome || '', id), srv = (e, id) => ((linhas.get(e + '|trab|' + id) || {}).dados || {}).nome || '';
  const muda = (p, id, n) => p.evaluate(([i, x]) => AG.gravar('trab', { ...AG.ST.data.trab.get(i), nome: x }), [id, n]), ate = async (f) => { const t = Date.now(); while (Date.now() - t < 9000) { if (await f()) return true; await new Promise((r) => setTimeout(r, 100)); } return false; };

  const a = await abrir(), b = await abrir();
  // 1. o que se guarda num separador chega ao outro, e uma escrita do outro não o desfaz ao recarregar
  await muda(a, 'um1', 'Pessoa 1 corrigida'); const s1 = await ate(() => srv(E1, 'um1') === 'Pessoa 1 corrigida'); await a.waitForTimeout(400);
  // o primeiro sincroniza outra vez (acontece ao mudar de menu): já recebeu de volta o que enviou
  await a.evaluate(() => AG.bdSync(true)); await a.waitForTimeout(300);
  await b.evaluate(() => AG.gravar('cfg', { id: 'meteo', em: 'b' })); await b.waitForTimeout(500); const v1 = await ate(async () => (await nome(b, 'um1')) === 'Pessoa 1 corrigida');
  await b.evaluate(() => AG.gravar('cfg', { id: 'meteo', em: 'b2' })); await b.waitForTimeout(500);
  await a.reload(); await pronto(a); await a.waitForTimeout(2500); const r1 = await nome(a, 'um1');
  ok(s1 && v1 && r1 === 'Pessoa 1 corrigida', 'dois separadores: a alteração feita num aparece no outro e mantém-se depois de atualizar a página (' + [s1, v1, r1].join(', ') + ')');
  // 2. o mesmo registo mudado outra vez enquanto a primeira alteração ainda vai a caminho
  let solta; pausa = () => new Promise((f) => { solta = f; }); await muda(a, 'um2', 'Pessoa 2 a'); const foi = await ate(() => !!solta); await muda(a, 'um2', 'Pessoa 2 b'); pausa = null; if (solta) solta();
  ok(foi && await ate(() => srv(E1, 'um2') === 'Pessoa 2 b'), 'o registo mudado outra vez durante o envio também chega à base de dados');
  // 3. apagar num separador apaga no outro e não volta
  await a.evaluate(() => AG.apagar('trab', 'um3', true)); const ap = await ate(async () => !(await nome(b, 'um3'))); await b.evaluate(() => AG.gravar('cfg', { id: 'meteo', em: 'b3' })); await b.waitForTimeout(500); await a.reload(); await a.waitForFunction(() => window.AG && AG.ST.mode === 'local' && AG.L('trab').length); await a.waitForTimeout(2500);
  ok(ap && !(await nome(a, 'um3')) && linhas.get(E1 + '|trab|um3').apagado, 'dois separadores: o que se apaga num sai do outro e não volta');
  // 4. abrir outra unidade num separador: o outro envia o que é seu para a unidade certa e muda também
  await a.bringToFront(); await muda(b, 'um1', 'Pessoa 1 do outro separador'); await a.evaluate((e) => AG.trocarUnidade(e), E2); await pronto(a);
  const mud = await ate(async () => { try { return (await nome(b, 'dois1')) === 'Outra 1' && !(await nome(b, 'um1')); } catch (e) { return false; } });
  const mist = [...linhas.values()].filter((l) => (l.exploracao_id === E2 && /^um/.test(l.id)) || (l.exploracao_id === E1 && /^dois/.test(l.id))).length, est = await a.evaluate(() => AG.L('trab').map((t) => t.id).sort().join());
  ok(mud && !mist && est === 'dois1,dois2,dois3' && srv(E1, 'um1') === 'Pessoa 1 do outro separador', 'mudar de unidade num separador muda o outro, sem misturar as duas unidades nem perder o que faltava enviar (' + [mud, mist, est, srv(E1, 'um1')].join('; ') + ')');
  await c.close();
}

if (process.argv[1] && process.argv[1].endsWith('separadores.mjs')) {
  const { chromium } = await import('playwright'); const { default: http } = await import('node:http'); const { readFile } = await import('node:fs/promises'); const { join, extname, dirname } = await import('node:path'); const { fileURLToPath } = await import('node:url');
  const raiz = process.env.RAIZ || join(dirname(fileURLToPath(import.meta.url)), '..'), tp = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.svg': 'image/svg+xml' }; let sv, base = process.argv[2];
  if (!base) { sv = http.createServer(async (q, r) => { const f = decodeURIComponent(new URL(q.url, 'http://x').pathname); try { const b = await readFile(join(raiz, f.endsWith('/') ? f + 'index.html' : f)); r.writeHead(200, { 'content-type': tp[extname(f)] || 'application/octet-stream' }); r.end(b); } catch { r.writeHead(404); r.end(); } }); await new Promise((x) => sv.listen(0, '127.0.0.1', x)); base = 'http://127.0.0.1:' + sv.address().port + '/'; }
  const b = await chromium.launch(), erros = []; let falhas = 0; await separadores(b, base, (c, m) => { if (!c) falhas++; console.log((c ? '  ✓ ' : '  ✗ ') + m); }, erros); if (erros.length) { falhas++; console.log('  ✗ ' + [...new Set(erros)].join(' | ')); } await b.close(); if (sv) sv.close(); process.exit(falhas ? 1 : 0);
}
