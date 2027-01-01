// O AgroDR no telemóvel, com toque: menus, janelas de registo e páginas têm de caber e de responder ao dedo.
// Corre dentro do e2e.mjs ou sozinho: node tests/telemovel.mjs [url]
import { devices } from 'playwright';

const TIPOS = ['observacao', 'operacao', 'rega', 'fertilizacao', 'biologico', 'pulverizacao', 'analise', 'colheita', 'plano_fert', 'contador'];

// o que sai do ecrã (fora das zonas que deslizam de lado) na janela aberta ou na página
const foraDoEcra = () => {
  const W = innerWidth, ds = [...document.querySelectorAll('dialog[open]')], raiz = ds[ds.length - 1] || document.body, fora = new Set();
  const vis = (e) => { const s = getComputedStyle(e), r = e.getBoundingClientRect(); return s.visibility !== 'hidden' && s.display !== 'none' && r.width > 1 && r.height > 1; };
  // só desculpa zonas feitas para deslizar de lado (mapas, tabelas largas e gráficos), nunca o corpo da janela
  const desliza = (e) => { for (let x = e.parentElement; x && x !== raiz; x = x.parentElement) { if (x.matches('.body,form,main')) return false; if (/(auto|scroll)/.test(getComputedStyle(x).overflowX)) return true; } return false; };
  raiz.querySelectorAll('button,a,input,select,textarea,label,h1,h2,h3,td,th,p,b,span').forEach((e) => {
    if (e.closest('.vh,[hidden],.leaflet-container,#side') || !vis(e)) return;
    const r = e.getBoundingClientRect(); if ((r.right > W + 1 || r.left < -1) && !desliza(e)) fora.add((e.innerText || e.name || e.className || e.tagName).toString().trim().slice(0, 30) + ' (' + Math.round(r.right) + ')');
  });
  // texto que não cabe no seu próprio botão, etiqueta ou célula
  [...(raiz === document.body ? document.querySelector('main') || raiz : raiz).querySelectorAll('button,a,td,th,h1,h2,h3,p,label,.chip,.pill,.tag')].forEach((e) => { if (e.offsetParent && e.clientWidth && e.scrollWidth > e.clientWidth + 3 && !e.closest('.leaflet-container,.vh') && !e.matches('.bh h2,.bh h2 a') && !/(auto|scroll|hidden)/.test(getComputedStyle(e).overflowX) && !desliza(e)) fora.add('cortado: ' + e.innerText.trim().slice(0, 30) + ' (' + e.clientWidth + '/' + e.scrollWidth + ')'); });
  // separadores: todos à vista, sem ser preciso deslizar de lado
  raiz.querySelectorAll('.itabs button,.itabs a,.abas button').forEach((e) => { if (e.offsetParent && e.getBoundingClientRect().right > W + 1) fora.add('separador fora: ' + e.innerText.trim().slice(0, 20)); });
  // botões e etiquetas esmagados numa coluna estreita, com o texto letra a letra
  raiz.querySelectorAll('main button,main .b,main .tag,main .pill,dialog .b').forEach((e) => { const r = e.getBoundingClientRect(); if (e.innerText.trim().length > 3 && r.height > 60 && r.height > r.width * 1.8 && vis(e)) fora.add('esmagado: ' + e.innerText.trim().slice(0, 20)); });
  return [...fora];
};
// os botões de baixo da janela e os separadores têm de estar à vista
const janela = () => {
  const ds = [...document.querySelectorAll('dialog[open]')], d = ds[ds.length - 1]; if (!d) return 'sem janela'; const W = innerWidth, H = innerHeight, mal = [];
  const dentro = (e) => { const r = e.getBoundingClientRect(); return r.left >= -1 && r.right <= W + 1 && r.top >= -1 && r.bottom <= H + 1; };
  const bs = [...d.querySelectorAll('footer button')].filter((b) => b.offsetParent); if (!bs.length) mal.push('sem botões'); bs.forEach((b) => { if (!dentro(b)) mal.push('botão «' + b.innerText + '»'); });
  d.querySelectorAll('.abas button').forEach((b) => { if (b.offsetParent && (b.getBoundingClientRect().right > W + 1 || b.scrollWidth > b.clientWidth + 3)) mal.push('separador «' + b.innerText + '»'); });
  return mal.join(', ');
};
const fechar = (p) => p.evaluate(() => document.querySelectorAll('dialog[open]').forEach((d) => { delete d.dataset.sujo; d.close(); }));

// lg: língua do ecrã (em inglês, espanhol e francês os textos são mais compridos ou mais curtos do que em português)
export async function telemovel(browser, base, ok, erros, lg = 'pt') {
  const abrir = async (w, h) => {
    const c = await browser.newContext({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true, userAgent: devices['Pixel 7'].userAgent, locale: 'pt-PT', timezoneId: 'Europe/Lisbon', serviceWorkers: 'block' });
    const p = await c.newPage(); p.setDefaultTimeout(15000); p.on('pageerror', (e) => erros.push('erro na página (telemóvel): ' + e.message));
    await p.goto(base + 'index.html?demo=1&lingua=' + lg + '#painel', { waitUntil: 'domcontentloaded' }); await p.waitForFunction(() => window.AG && AG.L && AG.L('sub').length >= 4 && document.querySelector('#navlinks a')); await p.waitForTimeout(500); return { c, p };
  };
  const lados = async (w, h, nome, completo) => {
    const { c, p } = await abrir(w, h);
    // ---------- menu lateral ----------
    await p.tap('.hamb'); await p.waitForTimeout(300);
    const m0 = await p.evaluate(() => { const s = document.getElementById('side').getBoundingClientRect(); return { baixo: s.bottom <= innerHeight + 1, dir: s.right <= innerWidth, un: (document.querySelector('#navun .nav-un') || {}).innerText || '', exp: document.querySelector('.hamb').getAttribute('aria-expanded'), rec: document.querySelector('.recolher').offsetParent === null }; });
    ok(m0.baixo && m0.dir && m0.rec && m0.exp === 'true' && (lg === 'pt' ? /Quinta de Demonstração/ : /Demo|Démo/i).test(m0.un), nome + ': o menu abre inteiro, com o nome da unidade no cimo');
    const secs = await p.evaluate(() => [...document.querySelectorAll('#navlinks a[data-expand]')].map((a) => a.dataset.sec)), h0 = await p.evaluate(() => location.hash); const mal = [];
    for (const s of secs) {
      await p.tap('#navlinks a[data-sec="' + s + '"]'); await p.waitForTimeout(40);
      const r = await p.evaluate((s) => { const sub = document.querySelector('#navlinks a[data-sec="' + s + '"]').parentElement.querySelector('.subm'), as = [...sub.querySelectorAll('a')]; const ult = as[as.length - 1]; ult.scrollIntoView({ block: 'nearest' }); const q = ult.getBoundingClientRect(); return { ab: !sub.hidden, so: document.querySelectorAll('#navlinks .subm:not([hidden])').length === 1, vis: q.top >= 97 && q.bottom <= innerHeight + 1 && document.elementFromPoint(q.left + 60, q.top + q.height / 2) === ult, menu: document.body.classList.contains('menu-aberto'), alt: q.height >= 36 }; }, s);
      if (!(r.ab && r.so && r.vis && r.menu && r.alt)) mal.push(s + ' ' + JSON.stringify(r));
    }
    ok(!mal.length && (await p.evaluate(() => location.hash)) === h0, nome + ': tocar num menu mostra os submenus sem sair da página e chega-se ao último (' + secs.length + ' menus' + (mal.length ? '; ' + mal.join('; ') : '') + ')');
    await p.tap('#navlinks a[data-sec="custos"]'); await p.tap('#navlinks a[href="#vendas"]'); await p.waitForTimeout(350);
    ok(await p.evaluate(() => location.hash === '#vendas' && !document.body.classList.contains('menu-aberto')), nome + ': escolher um submenu abre a página e fecha o menu');
    await p.evaluate(() => scrollTo(0, 400)); await p.waitForTimeout(150); await p.tap('.hamb'); await p.waitForTimeout(250);
    ok(await p.evaluate(() => scrollY > 0 && Math.round(document.querySelector('.topbar').getBoundingClientRect().top) === 0), nome + ': com a página descida, o cabeçalho continua no sítio ao abrir o menu');
    await p.touchscreen.tap(w - 12, h - 20); await p.waitForTimeout(250);
    ok(await p.evaluate(() => !document.body.classList.contains('menu-aberto') && location.hash === '#vendas'), nome + ': tocar fora fecha o menu');
    // ---------- menus «+» e recomendação ----------
    for (const [bt, id] of [['#acts [data-ui="novo"]', 'menunovo'], ['#acts [data-act="nova-rec"]', 'menurec']]) {
      await p.tap(bt); await p.waitForTimeout(150);
      const r = await p.evaluate((id) => { const m = document.getElementById(id), bs = [...m.querySelectorAll('button')], q = m.getBoundingClientRect(); const v = (b) => { const z = b.getBoundingClientRect(); return z.left >= 0 && z.right <= innerWidth && z.top >= 0 && z.bottom <= innerHeight; }; const semDeslizar = bs.filter((b) => !v(b)).length; bs[bs.length - 1].scrollIntoView({ block: 'nearest' }); return { n: bs.length, semDeslizar, fim: v(bs[bs.length - 1]), cabe: q.bottom <= innerHeight && q.right <= innerWidth }; }, id);
      ok(r.cabe && r.fim && (!completo || !r.semDeslizar), nome + ': o menu ' + (id === 'menunovo' ? '«+»' : 'de recomendação') + ' cabe no ecrã' + (completo ? ' com todas as opções à vista' : ' e chega-se à última opção') + ' (' + r.n + ')');
      await p.tap('#secname'); await p.waitForTimeout(100);
    }
    // ---------- registos: cada separador de cada tipo ----------
    const f1 = [];
    for (const t of TIPOS) {
      await p.evaluate((t) => AG.abrirAtv({ tipo: t, data: AG.hoje(), subs: ['ex-s1'], prods: [], trab: [], maq: [] }), t); await p.waitForTimeout(220);
      const j = await p.evaluate(janela); if (j) f1.push(t + ': ' + j);
      for (const a of await p.evaluate(() => [...document.querySelectorAll('#dlg .abas [data-aba]')].map((x) => x.dataset.aba))) {
        await p.evaluate((a) => { document.querySelector('#dlg .abas [data-aba="' + a + '"]').click(); const b = [...document.querySelectorAll('#dlg .aba-p[data-aba="' + a + '"] [data-act="add-ln"],#dlg .aba-p[data-aba="' + a + '"] [data-act="le-add"]')].find((x) => x.offsetParent); if (b) b.click(); }, a); await p.waitForTimeout(50);
        const x = await p.evaluate(foraDoEcra); if (x.length) f1.push(t + '/' + a + ': ' + x.slice(0, 3).join(', '));
      }
      await fechar(p);
    }
    ok(!f1.length, nome + ': os ' + TIPOS.length + ' tipos de registo cabem, com separadores e botões à vista' + (f1.length ? ' — ' + f1.slice(0, 6).join(' | ') : ''));
    // ---------- faturas ----------
    await p.evaluate(() => AGDR.abrirDoc(AGDR.novoDoc('Entrada', {}))); await p.waitForTimeout(250); const f2 = [await p.evaluate(janela)];
    for (const a of ['prod', 'serv']) { await p.evaluate((a) => { document.querySelector('#fdoc .abas [data-aba="' + a + '"]').click(); if (!document.querySelector('#fdoc .aba-p[data-aba="' + a + '"] .dl-l')) document.querySelector('#fdoc .aba-p[data-aba="' + a + '"] [data-act="doc-add"]').click(); }, a); await p.waitForTimeout(120); f2.push(...(await p.evaluate(foraDoEcra)), await p.evaluate(janela)); f2.push(await p.evaluate(() => { const c = [...document.querySelectorAll('#fdoc .aba-p:not([hidden]) .cel')]; return c.length > 7 && c.every((x) => getComputedStyle(x, '::before').content.length > 3) ? '' : 'campos sem nome'; })); }
    ok(!f2.filter(Boolean).length, nome + ': a fatura mostra «Guardar» e o nome de cada campo das linhas' + (f2.filter(Boolean).length ? ' — ' + f2.filter(Boolean).slice(0, 5).join(', ') : '')); await fechar(p);
    // ---------- fichas ----------
    const f3 = []; for (const k of ['sub', 'parc', 'prod', 'trab', 'maq', 'ent', 'custo', 'venda', 'compra', 'inv', 'zona', 'setor', 'regra', 'tarefa']) { await p.evaluate((k) => AG.abrirForm(k, {}), k); await p.waitForTimeout(160); const x = [await p.evaluate(janela), ...(await p.evaluate(foraDoEcra))].filter(Boolean); if (x.length) f3.push(k + ': ' + x.slice(0, 3).join(', ')); await fechar(p); }
    ok(!f3.length, nome + ': as fichas cabem, com «Guardar» à vista' + (f3.length ? ' — ' + f3.join(' | ') : ''));
    // ---------- páginas ----------
    const f4 = [], vs = await p.evaluate(() => Object.keys(AG.RENDER));
    for (const v of vs) { await p.evaluate((x) => { document.querySelectorAll('dialog[open]').forEach((d) => d.close()); location.hash = x; }, v); await p.waitForTimeout(140); const x = await p.evaluate(foraDoEcra), l = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); if (l > 1 || x.length) f4.push(v + ': ' + (l > 1 ? l + ' px a mais ' : '') + x.slice(0, 3).join(', ')); }
    ok(!f4.length, nome + ': as ' + vs.length + ' páginas cabem na largura do ecrã' + (f4.length ? ' — ' + f4.slice(0, 6).join(' | ') : ''));
    // ---------- nomes compridos, como os das explorações a sério ----------
    await p.evaluate(async () => {
      const longo = 'Ameixas (Fonte de Cima / Encosta-Norte-Poente)', forn = 'Comércio de Produtos Agrícolas e Pecuários do Oeste, Unipessoal Lda', S = AG.S();
      for (const o of S.sub) await AG.gravar('sub', { ...o, nome: longo + ' ' + o.nome }); for (const o of S.zona || []) await AG.gravar('zona', { ...o, nome: 'Zona homogénea ' + longo });
      await AG.gravar('ent', { nome: forn, email: 'comercial.encomendas.oeste@produtos-agricolas-exemplo.pt', funcoes: 'Fornecedor' });
      for (const o of S.prod) await AG.gravar('prod', { ...o, substancia: 'ácidos gordos (na forma de sais de potássio) e azadiractina' }); const id = S.prod.find((o) => o.tipo !== 'Fruta').id;
      for (let i = 0; i < 3; i++) await AG.gravar('compra', { data: '2026-0' + (i + 1) + '-10', prod: id, q: 12.5 + i, valor: 1234.56, iva: 6, fornecedor: forn, doc: 'FT 2026/0000' + i + '-LONGA' }); window.__pr = id;
    });
    const f5 = []; for (const v of vs) { await p.evaluate((x) => { document.querySelectorAll('dialog[open]').forEach((d) => d.close()); location.hash = x; }, v); await p.waitForTimeout(140); const x = await p.evaluate(foraDoEcra), l = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); if (l > 1 || x.length) f5.push(v + ': ' + (l > 1 ? l + ' px a mais ' : '') + x.slice(0, 3).join(', ')); }
    await p.evaluate(() => AG.ACTS.edit({ dataset: { col: 'prod', id: window.__pr } })); await p.waitForTimeout(250);
    for (const i of await p.evaluate(() => [...document.querySelectorAll('dialog[open] .abas button')].map((b, i) => (b.offsetParent ? i : -1)).filter((i) => i >= 0))) { const x = await p.evaluate((i) => { document.querySelectorAll('dialog[open] .abas button')[i].click(); }, i).then(() => p.waitForTimeout(80)).then(() => p.evaluate(foraDoEcra)); if (x.length) f5.push('ficha do produto, separador ' + (i + 1) + ': ' + x.slice(0, 3).join(', ')); }
    await fechar(p); ok(!f5.length, nome + ': com nomes compridos nada fica cortado, nas páginas e na ficha do produto' + (f5.length ? ' — ' + f5.slice(0, 8).join(' | ') : ''));
    // ---------- período e relatório ----------
    if (completo) {
      await p.evaluate(() => { location.hash = 'atividades'; scrollTo(0, 0); }); await p.waitForTimeout(300); await p.tap('.b.fil'); await p.waitForTimeout(250);
      const pe = await p.evaluate(() => { const x = document.querySelector('.per-p'), r = x.getBoundingClientRect(); return getComputedStyle(x).position === 'static' && r.right <= innerWidth && r.height > 120; }); await p.tap('.tools [data-act="tool-relm"]'); await p.waitForTimeout(250);
      const rl = await p.evaluate(() => { const b = [...document.querySelectorAll('.rm-pe .b')]; return b.length > 2 && b.every((x) => { const r = x.getBoundingClientRect(); return r.right <= innerWidth && r.bottom <= innerHeight; }); });
      ok(pe && rl, nome + ': o período abre dentro da página sem tapar o resto e o relatório mostra todos os botões');
    }
    await c.close();
  };
  await Promise.all([lados(360, 640, 'telemóvel' + (lg === 'pt' ? '' : ' em ' + lg), true), lados(740, 360, 'telemóvel deitado' + (lg === 'pt' ? '' : ' em ' + lg), false)]);
}

if (process.argv[1] && process.argv[1].endsWith('telemovel.mjs')) {
  const { chromium } = await import('playwright'); const { default: http } = await import('node:http'); const { readFile } = await import('node:fs/promises'); const { join, extname, dirname } = await import('node:path'); const { fileURLToPath } = await import('node:url');
  const raiz = join(dirname(fileURLToPath(import.meta.url)), '..'), tp = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.svg': 'image/svg+xml' }; let sv, base = process.argv[2];
  if (!base) { sv = http.createServer(async (q, r) => { const f = decodeURIComponent(new URL(q.url, 'http://x').pathname); try { const b = await readFile(join(raiz, f.endsWith('/') ? f + 'index.html' : f)); r.writeHead(200, { 'content-type': tp[extname(f)] || 'application/octet-stream' }); r.end(b); } catch { r.writeHead(404); r.end(); } }); await new Promise((x) => sv.listen(0, '127.0.0.1', x)); base = 'http://127.0.0.1:' + sv.address().port + '/'; }
  const b = await chromium.launch(), erros = []; let falhas = 0; await telemovel(b, base, (c, m) => { if (!c) falhas++; console.log((c ? '  ✓ ' : '  ✗ ') + m); }, erros, process.env.LINGUA || 'pt'); if (erros.length) { falhas++; console.log('  ✗ ' + [...new Set(erros)].join(' | ')); } await b.close(); if (sv) sv.close(); process.exit(falhas ? 1 : 0);
}
