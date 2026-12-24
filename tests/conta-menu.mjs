// Teste do menu da conta (ícone do utilizador no cabeçalho), da escolha do ícone em «A minha conta › Perfil»
// e da página de entrada com a rede lenta. Navegador real (Playwright) com um servidor local e um Supabase falso.
// Uso: node tests/conta-menu.mjs
import { chromium } from 'playwright';
import http from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { extname, join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = process.env.RAIZ || join(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(raiz, 'tests', 'out');
await mkdir(out, { recursive: true });
const tipos = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml' };
// scripts que se carregam depois de app.js: com «lento», o servidor demora a entregá-los (como a rede no site publicado)
let lento = 0;
const DEPOIS_APP = /^\/(modulos|agrodr-(culturas|prod|rega|form|cat|docs|remessa|custo|contas|admin|mais|filtros|atualizar|msel|mao|listas|equip|ent|impia|recmail|gerir|combo|iva|sat|pro|unidades|parcelas)|agrodr)\.js$/;
const servidor = http.createServer(async (req, res) => {
  const p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  try {
    const b = await readFile(join(raiz, p.endsWith('/') ? p + 'index.html' : p));
    if (lento && DEPOIS_APP.test(p)) await new Promise((r) => setTimeout(r, lento));
    res.writeHead(200, { 'Content-Type': tipos[extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); res.end(b);
  } catch { res.writeHead(404); res.end('não encontrado'); }
});
await new Promise((r) => servidor.listen(0, '127.0.0.1', r));
const base = 'http://127.0.0.1:' + servidor.address().port + '/';
const cfgTxt = await readFile(join(raiz, 'config.js'), 'utf8');
const SB_URL = (cfgTxt.match(/url:\s*'([^']+)'/) || [])[1], SB_CHAVE = (cfgTxt.match(/chave:\s*'([^']+)'/) || [])[1];
const EXP = '11111111-2222-3333-4444-555555555555', UID = 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee';

let falhas = 0, passos = 0;
const ok = (cond, msg, extra) => { passos++; if (cond) console.log('  ✓ ' + msg); else { falhas++; console.log('  ✗ ' + msg + (extra !== undefined ? ' — ' + String(extra).slice(0, 300) : '')); } };
const browser = await chromium.launch();
const erros = [];
// Supabase falso: perfil, unidade, metadados da conta (o ícone) e o fim da sessão
function supabaseFalso(estado) {
  return async (route) => {
    const r = route.request(), u = new URL(r.url()), c = u.pathname;
    const json = (o, st) => route.fulfill({ status: st || 200, contentType: 'application/json', body: JSON.stringify(o) });
    if (c === '/auth/v1/user' && r.method() === 'GET') return json({ id: UID, email: 'daniel@exemplo.pt', user_metadata: estado.meta });
    if (c === '/auth/v1/user' && r.method() === 'PUT') { const b = JSON.parse(r.postData() || '{}'); estado.puts.push(b); if (b.data) estado.meta = { ...estado.meta, ...b.data }; return json({ id: UID, email: 'daniel@exemplo.pt', user_metadata: estado.meta }); }
    if (c === '/auth/v1/logout') { estado.logout++; return route.fulfill({ status: 204, body: '' }); }
    if (c === '/rest/v1/rpc/meu_perfil') return json({ user_id: UID, email: 'daniel@exemplo.pt', nome: 'Daniel', apelido: 'Rodrigues', admin: estado.admin, exploracoes: estado.exps || [{ id: EXP, nome: 'Quinta do Teste', papel: 'dono' }] });
    if (c === '/rest/v1/rpc/e_admin') return json(estado.admin);
    if (c === '/rest/v1/exploracoes') return json((estado.exps || [{ id: EXP, nome: 'Quinta do Teste' }]).map((x) => ({ id: x.id, nome: x.nome, criado_em: '2026-01-01T00:00:00Z' })));
    if (c === '/rest/v1/membros') return json([{ user_id: UID, papel: 'dono', email: 'daniel@exemplo.pt' }]);
    if (/^\/rest\/v1\/rpc\//.test(c)) return json(null);
    return json([]);
  };
}
async function nova(opc) {
  const ctx = await browser.newContext({ viewport: opc.vp || { width: 1366, height: 800 }, locale: 'pt-PT', timezoneId: 'Europe/Lisbon' });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => erros.push((opc.nome || '') + ': ' + e.message));
  page.on('dialog', (d) => d.dismiss());
  await page.route(/fonts\.g|open-meteo|ipma\.pt|nominatim|vies/, (r) => r.abort());
  if (opc.estado) await page.route(SB_URL + '/**', supabaseFalso(opc.estado)); else await page.route(SB_URL + '/**', (r) => r.abort());
  if (opc.sessao) {
    await page.goto(base + 'apresentacao.html');
    await page.evaluate(({ exp, uid, url, chave, cache }) => {
      localStorage.setItem('ag:sb_sess', JSON.stringify({ access_token: 'tok', refresh_token: 'ref', expires_at: Math.floor(Date.now() / 1000) + 3600, user: { id: uid, email: 'daniel@exemplo.pt' } }));
      localStorage.setItem('ag:sb_conf', JSON.stringify({ url, chave, ...(exp ? { exp } : {}) }));
      if (cache) localStorage.setItem('ag:avatar_' + uid, JSON.stringify(cache));
    }, { exp: opc.unidade === false ? '' : EXP, uid: UID, url: SB_URL, chave: SB_CHAVE, cache: opc.cache || null });
  }
  return { ctx, page };
}
const vis = (page, sel) => page.locator(sel).first().isVisible().catch(() => false);
const itens = (page) => page.$$eval('#menuconta a, #menuconta button', (xs) => xs.map((x) => x.textContent.trim()));

try {
  // ---------- 1. a página de entrada com a rede lenta (o que se via no site publicado) ----------
  console.log('Entrada com a rede lenta');
  lento = 1500;
  { const { ctx, page } = await nova({ nome: 'lento' });
    await page.goto(base + 'index.html#entrar');
    await page.waitForSelector('#fcentrar', { timeout: 30000 }).catch(() => {});
    await page.waitForTimeout(400);
    ok((await page.locator('#fcentrar').count()) === 1 && await page.evaluate(() => document.body.classList.contains('portao')) && !(await vis(page, '#side')), 'sem sessão e com os scripts a chegar devagar, #entrar mostra a página de entrada (e não a exploração local)', await page.locator('#vtitle').innerText().catch(() => '?'));
    ok(!(await vis(page, '#avatar')) && !(await page.locator('#banner').innerText()).includes('só neste dispositivo'), '…sem o ícone do utilizador nem o aviso «Os registos ficam guardados só neste dispositivo»');
    await page.screenshot({ path: join(out, 'conta-1-entrada-lenta.png') });
    await ctx.close(); }
  lento = 0;

  // ---------- 2. com sessão: o ícone e o menu ----------
  console.log('Menu da conta');
  const est = { meta: { nome: 'Daniel', avatar: { t: 'icone', i: 'planta', c: '#1565c0' } }, puts: [], logout: 0, admin: false };
  { const { ctx, page } = await nova({ nome: 'menu', estado: est, sessao: true });
    await page.goto(base + 'index.html#painel');
    await page.waitForFunction(() => window.AGDR && AGDR.contaPerfil && AGDR.contaPerfil(), null, { timeout: 20000 }).catch(() => {});
    await page.waitForTimeout(800);
    const av = await page.evaluate(() => { const a = document.getElementById('avatar'); return { svg: !!a.querySelector('svg'), fundo: getComputedStyle(a).backgroundColor, vis: a.offsetParent !== null, pop: a.getAttribute('aria-haspopup') }; });
    ok(av.vis && av.svg && av.fundo === 'rgb(21, 101, 192)' && av.pop === 'menu', 'o ícone guardado na conta (desenho da planta, azul) aparece no cabeçalho', JSON.stringify(av));
    ok(!(await vis(page, '#menuconta')), 'o menu começa fechado');
    await page.click('#avatar'); await page.waitForTimeout(200);
    ok(await vis(page, '#menuconta') && /#painel$/.test(page.url()), 'clicar no ícone abre o menu (e não muda de página)');
    const cab = await page.locator('#menuconta .cm-cab').innerText();
    ok(/Daniel Rodrigues/.test(cab) && /daniel@exemplo\.pt/.test(cab), 'o menu mostra o nome e o e-mail', cab);
    const xs = await itens(page);
    ok(JSON.stringify(xs) === JSON.stringify(['A minha conta', 'Alterar o ícone', 'Definições', 'Mudar de unidade de exploração', 'Conhecer o AgroDR', 'Terminar sessão']), 'opções: A minha conta, Alterar o ícone, Definições, Mudar de unidade, Conhecer o AgroDR e Terminar sessão', JSON.stringify(xs));
    const hDef = await page.locator('#menuconta a', { hasText: 'Definições' }).getAttribute('href');
    ok(hDef === '#exploracao', '«Definições» abre a primeira página das Definições (Unidade de produção)', hDef);
    const caixa = await page.locator('#menuconta').boundingBox();
    ok(caixa && caixa.x >= 0 && caixa.x + caixa.width <= 1366 && caixa.y < 120, 'o menu fica junto ao ícone, dentro do ecrã', JSON.stringify(caixa));
    await page.screenshot({ path: join(out, 'conta-2-menu.png') });
    await page.keyboard.press('ArrowDown');
    const foco = await page.evaluate(() => document.activeElement && document.activeElement.textContent.trim());
    ok(foco === 'Alterar o ícone', 'as setas do teclado andam pelas opções', foco);
    await page.keyboard.press('Escape'); await page.waitForTimeout(100);
    ok(!(await vis(page, '#menuconta')) && await page.evaluate(() => document.activeElement && document.activeElement.id === 'avatar'), 'Esc fecha o menu e volta ao ícone');
    await page.click('#avatar'); await page.click('#view', { position: { x: 20, y: 20 } }); await page.waitForTimeout(100);
    ok(!(await vis(page, '#menuconta')), 'clicar fora fecha o menu');
    await page.click('#avatar'); await page.click('#avatar'); await page.waitForTimeout(100);
    ok(!(await vis(page, '#menuconta')), 'clicar outra vez no ícone fecha o menu');
    await page.click('#avatar'); await page.locator('#menuconta a', { hasText: 'Definições' }).click(); await page.waitForTimeout(400);
    ok(/#exploracao$/.test(page.url()) && !(await vis(page, '#menuconta')), '«Definições» vai para as Definições e fecha o menu');
    await page.click('#avatar'); await page.locator('#menuconta a', { hasText: 'A minha conta' }).click(); await page.waitForTimeout(500);
    ok(/#conta$/.test(page.url()) && (await page.locator('#fcperfil').count()) === 1, '«A minha conta» abre a conta no Perfil');

    // ---------- 3. alterar o ícone ----------
    console.log('Alterar o ícone');
    await page.evaluate(() => { location.hash = 'painel'; }); await page.waitForTimeout(300);
    await page.click('#avatar'); await page.locator('#menuconta a', { hasText: 'Alterar o ícone' }).click(); await page.waitForTimeout(700);
    ok(/#conta$/.test(page.url()) && await vis(page, '#av-escolha'), '«Alterar o ícone» abre A minha conta › Perfil na escolha do ícone');
    const nIc = await page.locator('#av-escolha .av-ic').count(), nCor = await page.locator('#av-escolha .av-cor').count();
    ok(nIc === 10 && nCor === 10 && (await page.locator('#av-escolha .av-ic.on[data-v="planta"]').count()) === 1, 'tem 10 desenhos e 10 cores, com o escolhido marcado', nIc + ' / ' + nCor);
    await page.screenshot({ path: join(out, 'conta-3-icone.png') });
    await page.locator('#av-escolha [data-act="av-tipo"][data-v="iniciais"]').click(); await page.waitForTimeout(150);
    ok((await page.locator('#avatar').innerText()).trim() === 'DR', '«Iniciais»: o cabeçalho passa a mostrar DR (Daniel Rodrigues)', await page.locator('#avatar').innerText());
    await page.locator('#av-escolha .av-cor[data-v="#c62828"]').click(); await page.waitForTimeout(150);
    ok(await page.evaluate(() => getComputedStyle(document.getElementById('avatar')).backgroundColor) === 'rgb(198, 40, 40)', 'a cor vermelha aparece logo no cabeçalho');
    ok(await page.evaluate(() => getComputedStyle(document.querySelector('#av-escolha .av-prev')).backgroundColor) === 'rgb(198, 40, 40)' && /DR/.test(await page.locator('#av-escolha .av-prev').innerText()), '…e na pré-visualização');
    await page.waitForTimeout(1200);
    const ult = est.puts[est.puts.length - 1];
    ok(est.puts.length === 1 && ult && ult.data && ult.data.avatar && ult.data.avatar.t === 'iniciais' && ult.data.avatar.c === '#c62828', 'guarda na conta uma só vez, depois de escolher (metadados: iniciais, vermelho)', JSON.stringify(est.puts));
    await page.locator('#av-escolha [data-act="av-tipo"][data-v="icone"]').click(); await page.locator('#av-escolha .av-ic[data-v="colheita"]').click(); await page.waitForTimeout(1200);
    ok(est.meta.avatar.t === 'icone' && est.meta.avatar.i === 'colheita' && est.meta.avatar.c === '#c62828' && await page.evaluate(() => !!document.querySelector('#avatar svg')), 'desenho «Colheita» guardado (mantém a cor)', JSON.stringify(est.meta.avatar));
    await page.evaluate(() => localStorage.removeItem('ag:avatar_aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee'));
    await page.reload(); await page.waitForFunction(() => window.AGDR && AGDR.contaPerfil && AGDR.contaPerfil(), null, { timeout: 20000 }).catch(() => {}); await page.waitForTimeout(800);
    ok(await page.evaluate(() => !!document.querySelector('#avatar svg') && getComputedStyle(document.getElementById('avatar')).backgroundColor === 'rgb(198, 40, 40)'), 'noutro dispositivo (sem a cópia local), o ícone vem da conta');
    // um ícone inválido vindo da conta não parte nada
    est.meta.avatar = { t: 'icone', i: '<img src=x onerror=alert(1)>', c: 'url(javascript:alert(1))' };
    await page.evaluate(() => localStorage.removeItem('ag:avatar_aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee'));
    await page.reload(); await page.waitForTimeout(2500);
    ok(await page.evaluate(() => { const a = document.getElementById('avatar'); return !a.querySelector('img') && a.style.background === ''; }), 'um ícone estranho na conta é ignorado (fica o desenho por omissão, sem cor)');
    est.meta.avatar = { t: 'icone', i: 'colheita', c: '#c62828' };

    // ---------- 4. terminar sessão pelo menu ----------
    console.log('Terminar sessão');
    await page.evaluate(() => { location.hash = 'painel'; }); await page.waitForTimeout(300);
    await page.click('#avatar');
    await Promise.all([page.waitForURL(/apresentacao\.html/, { timeout: 10000 }), page.locator('#menuconta button', { hasText: 'Terminar sessão' }).click()]);
    await page.waitForTimeout(500);
    const ls = await page.evaluate(() => ({ s: localStorage.getItem('ag:sb_sess'), c: JSON.parse(localStorage.getItem('ag:sb_conf') || '{}') }));
    ok(est.logout === 1 && (!ls.s || ls.s === 'null') && !ls.c.exp, '«Terminar sessão» anula a sessão no servidor, esquece-a neste dispositivo e fecha a unidade', JSON.stringify({ logout: est.logout, ...ls }));
    await Promise.all([page.waitForURL(/#entrar/), page.locator('header a[href="index.html#entrar"]').first().click()]);
    await page.waitForSelector('#fcentrar', { timeout: 20000 }).catch(() => {});
    ok((await page.locator('#fcentrar').count()) === 1 && !(await vis(page, '#side')), 'depois de sair, «Entrar» abre a página de entrada');
    await ctx.close(); }

  // ---------- 5. «Terminar sessão» na apresentação ----------
  { const e2 = { meta: {}, puts: [], logout: 0, admin: false };
    const { ctx, page } = await nova({ nome: 'apresentação', estado: e2, sessao: true });
    await page.goto(base + 'apresentacao.html'); await page.waitForTimeout(300);
    ok(await vis(page, '.sessao button'), 'a apresentação, com sessão, oferece «Terminar sessão»');
    await page.locator('.sessao button').click();
    await page.waitForURL(/apresentacao\.html/, { timeout: 15000 }); await page.waitForTimeout(800);
    const r = await page.evaluate(() => ({ s: localStorage.getItem('ag:sb_sess'), c: JSON.parse(localStorage.getItem('ag:sb_conf') || '{}'), bar: !!document.querySelector('.sessao') }));
    ok(e2.logout === 1 && (!r.s || r.s === 'null') && !r.c.exp && !r.bar, '…termina como no menu (servidor, dispositivo e unidade) e volta à apresentação sem sessão', JSON.stringify({ logout: e2.logout, ...r }));
    await ctx.close(); }

  // ---------- 6. administrador e página das unidades ----------
  { const e3 = { meta: {}, puts: [], logout: 0, admin: true };
    const { ctx, page } = await nova({ nome: 'admin', estado: e3, sessao: true });
    await page.goto(base + 'index.html#painel');
    await page.waitForFunction(() => window.AGDR && AGDR.contaPerfil && AGDR.contaPerfil(), null, { timeout: 20000 }).catch(() => {}); await page.waitForTimeout(800);
    if (await page.locator('[data-act="modo-unid"]').count()) { await page.locator('.esc-c[data-act="modo-unid"]').click().catch(() => {}); await page.waitForTimeout(800); }
    await page.click('#avatar').catch(() => {}); await page.waitForTimeout(200);
    const xs = await itens(page);
    ok(xs.includes('Administração do site') && xs.includes('Terminar sessão') && /administrador/.test(await page.locator('#menuconta .cm-cab').innerText()), 'administrador: o menu tem «Administração do site» e a marca «administrador»', JSON.stringify(xs));
    await ctx.close(); }
  { const e4 = { meta: {}, puts: [], logout: 0, admin: false, exps: [{ id: EXP, nome: 'Quinta do Teste', papel: 'dono' }, { id: '99999999-2222-3333-4444-555555555555', nome: 'Herdade Dois', papel: 'editor' }] };
    const { ctx, page } = await nova({ nome: 'unidades', estado: e4, sessao: true, unidade: false });
    await page.goto(base + 'index.html#unidades');
    await page.waitForFunction(() => window.AGDR && AGDR.contaPerfil && AGDR.contaPerfil(), null, { timeout: 20000 }).catch(() => {}); await page.waitForTimeout(800);
    ok(await page.evaluate(() => document.body.classList.contains('unid')) && await vis(page, '#avatar'), 'na escolha da unidade (antes de abrir uma), o ícone aparece: é possível terminar a sessão', await page.evaluate(() => document.body.className + ' | ' + localStorage.getItem('ag:sb_conf') + ' | ' + document.querySelector('#vtitle').textContent));
    await page.click('#avatar'); await page.waitForTimeout(200);
    const xs = await itens(page);
    ok(JSON.stringify(xs) === JSON.stringify(['Conhecer o AgroDR', 'Terminar sessão']), '…com só o que faz sentido ali (Conhecer o AgroDR e Terminar sessão)', JSON.stringify(xs));
    await ctx.close(); }

  // ---------- 7. telemóvel ----------
  { const e5 = { meta: {}, puts: [], logout: 0, admin: false };
    const { ctx, page } = await nova({ nome: 'telemóvel', estado: e5, sessao: true, vp: { width: 390, height: 780 } });
    await page.goto(base + 'index.html#painel');
    await page.waitForFunction(() => window.AGDR && AGDR.contaPerfil && AGDR.contaPerfil(), null, { timeout: 20000 }).catch(() => {}); await page.waitForTimeout(800);
    await page.click('#avatar'); await page.waitForTimeout(200);
    const cx = await page.locator('#menuconta').boundingBox();
    ok(cx && cx.x >= 0 && cx.x + cx.width <= 390 + 0.5, 'no telemóvel o menu cabe no ecrã', JSON.stringify(cx));
    await page.screenshot({ path: join(out, 'conta-4-telemovel.png') });
    await ctx.close(); }
} catch (e) { falhas++; console.log('  ✗ o teste parou: ' + (e && e.stack)); }
ok(erros.length === 0, 'sem erros de JavaScript' + (erros.length ? ': ' + erros.slice(0, 5).join(' | ') : ''));
await browser.close(); servidor.close();
console.log(`\n${passos - falhas} de ${passos} verificações passaram.`);
process.exit(falhas ? 1 : 0);
