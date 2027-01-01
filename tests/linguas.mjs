// O AgroDR noutras línguas e noutros países: textos traduzidos, registos iguais em qualquer língua, moeda, datas e relatórios.
// Corre dentro do e2e.mjs ou sozinho: node tests/linguas.mjs [url]
import { readFile } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
const pronto = (p) => p.waitForFunction(() => window.AG && AG.L && AG.L('sub').length >= 4 && document.querySelector('#navlinks a') && !document.documentElement.classList.contains('lg-espera'));

export async function linguas(browser, base, ok, erros) {
  const abrir = async (locale, url, antes) => {
    const c = await browser.newContext({ viewport: { width: 1280, height: 900 }, locale, timezoneId: 'Europe/Lisbon', serviceWorkers: 'block', acceptDownloads: true }); if (antes) await c.addInitScript(antes);
    const p = await c.newPage(); p.setDefaultTimeout(15000); p.on('pageerror', (e) => erros.push('erro na página (' + locale + '): ' + e.message)); p.on('dialog', (d) => d.accept());
    await p.goto(base + url, { waitUntil: 'domcontentloaded' }); await pronto(p); await p.waitForTimeout(300); return { c, p };
  };
  // ---------- que língua aparece na primeira vez ----------
  const primeira = async () => {
    const xs = [['pt-PT', 'pt'], ['pt-BR', 'pt'], ['en-GB', 'en'], ['es-ES', 'es'], ['fr-FR', 'fr'], ['de-DE', 'en']];
    const r = await Promise.all(xs.map(async ([l, q]) => { const { c, p } = await abrir(l, 'index.html?demo=1#painel'); const x = await p.evaluate(() => INTL.lingua); await c.close(); return x === q ? '' : l + ' abriu em ' + x; }));
    const { c, p } = await abrir('en-GB', 'index.html?demo=1#painel', () => { if (!localStorage.getItem('ag:lingua')) localStorage.setItem('ag:campanha', '""'); }); const v = await p.evaluate(() => INTL.lingua); await c.close();
    ok(!r.some(Boolean) && v === 'pt', 'na primeira visita aparece a língua do navegador (ou inglês) e quem já usava o AgroDR continua em português' + r.filter(Boolean).join(', '));
  };
  // ---------- textos por traduzir: nenhum texto do ecrã pode ser igual a uma entrada do dicionário que tem tradução ----------
  const ecras = async (l) => {
    const D = JSON.parse(await readFile(join(raiz, 'linguas', l + '.json'), 'utf8')), saida = new Set(Object.values(D)), falta = Object.keys(D).filter((k) => !/\{/.test(k) && D[k] !== k && !saida.has(k));
    const { c, p } = await abrir(l, 'index.html?demo=1&lingua=' + l + '#painel'); await p.evaluate((x) => { window.__f = new Set(x); }, falta); const vs = await p.evaluate(() => Object.keys(AG.RENDER)), mal = new Set();
    const ver = () => p.evaluate(() => { const o = [], w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); let n; while ((n = w.nextNode())) { const t = n.data.replace(/[\s\u00a0]+/g, ' ').trim(); if (window.__f.has(t) && !n.parentElement.closest('script,style,textarea,[translate="no"]')) o.push(t); } document.querySelectorAll('[placeholder],[title],[aria-label]').forEach((e) => ['placeholder', 'title', 'aria-label'].forEach((a) => { const t = e.getAttribute(a); if (t && window.__f.has(t) && !e.closest('[translate="no"]')) o.push(t); })); return o; });
    for (const v of vs) { await p.evaluate((x) => { location.hash = x; }, v); await p.waitForTimeout(110); (await ver()).forEach((t) => mal.add(v + ': ' + t)); }
    for (const t of ['observacao', 'operacao', 'rega', 'fertilizacao', 'biologico', 'pulverizacao', 'analise', 'colheita', 'plano_fert', 'contador']) { await p.evaluate((x) => AG.abrirAtv({ tipo: x, data: AG.hoje(), subs: ['ex-s1'], prods: [], trab: [], maq: [] }), t); await p.waitForTimeout(110); (await ver()).forEach((x) => mal.add(t + ': ' + x)); await p.evaluate(() => document.querySelectorAll('dialog[open]').forEach((d) => { delete d.dataset.sujo; d.close(); })); }
    for (const k of ['sub', 'parc', 'prod', 'trab', 'maq', 'ent', 'custo', 'venda', 'compra', 'inv', 'zona', 'setor', 'regra', 'tarefa']) { await p.evaluate((x) => AG.abrirForm(x, {}), k); await p.waitForTimeout(90); (await ver()).forEach((x) => mal.add(k + ': ' + x)); await p.evaluate(() => document.querySelectorAll('dialog[open]').forEach((d) => { delete d.dataset.sujo; d.close(); })); }
    ok(!mal.size, l + ': as ' + vs.length + ' páginas e os formulários aparecem traduzidos' + (mal.size ? ' — ' + [...mal].slice(0, 8).join(' | ') : ''));
    // escolher um nome traduzido numa caixa de sugestões grava o nome português
    await p.evaluate(() => AG.abrirForm('sub', {})); await p.waitForTimeout(200);
    const s = await p.evaluate(() => { const i = document.querySelector('dialog[open] [name="cultura"]'), v = 'Pereira', n = INTL.t(v); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(i, n); i.dispatchEvent(new Event('input', { bubbles: true })); return { n, lido: i.value, form: new FormData(i.form).get('cultura') }; });
    ok(s.n !== 'Pereira' && s.lido === 'Pereira' && s.form === 'Pereira', l + ': escolher «' + s.n + '» grava «' + s.form + '»'); await c.close();
  };
  // ---------- abrir e guardar cada registo tem de dar o mesmo resultado em qualquer língua ----------
  const guardar = async (l) => {
    const { c, p } = await abrir(l === 'pt' ? 'pt-PT' : l, 'index.html?demo=1&lingua=' + l + '#painel');
    const o = await p.evaluate(async () => {
      const dorme = (ms) => new Promise((r) => setTimeout(r, ms)), out = {};
      for (const [col, id] of AG.COLS.filter((x) => x !== 'cfg').flatMap((x) => AG.L(x).map((y) => [x, y.id]))) {
        document.querySelectorAll('dialog[open]').forEach((d) => d.close()); const b = document.createElement('button'); b.dataset.act = col === 'atv' ? 'edit-atv' : 'edit'; b.dataset.col = col; b.dataset.id = id; document.getElementById('view').append(b); b.click(); b.remove(); await dorme(120);
        const d = document.querySelector('dialog[open]'), s = d && [...d.querySelectorAll('button')].find((x) => INTL.orig(x).trim() === 'Guardar'); if (!s) { out[col + '/' + id] = 'sem janela'; continue; } s.click();
        for (let i = 0; i < 12 && document.querySelector('dialog[open]'); i++) { await dorme(50); const q = [...document.querySelectorAll('button')].find((x) => /^É diferente/.test(INTL.orig(x).trim()) && x.offsetParent); if (q) q.click(); }
        out[col + '/' + id] = JSON.stringify(AG.ST.data[col].get(id), (k, v) => (/^(g|eg|criado|atualizado|_.*)$/.test(k) ? undefined : v));
      } return out;
    }); await c.close(); return o;
  };
  const iguais = async () => {
    const [a, ...r] = await Promise.all(['pt', 'en', 'es', 'fr'].map(guardar)), ks = Object.keys(a), mal = ks.filter((k) => r.some((x) => x[k] !== a[k]));
    ok(ks.length > 40 && !mal.length, 'abrir e guardar os ' + ks.length + ' registos dá o mesmo resultado nas quatro línguas' + (mal.length ? ' — ' + mal.slice(0, 5).join(', ') : ''));
    ok(!ks.some((k) => /"ltch-/.test(a[k])), 'os botões do custo por hora não ficam gravados no registo');
  };
  // ---------- país, moeda, hora e relatórios ----------
  const pais = async () => {
    const { c, p } = await abrir('en-GB', 'index.html?demo=1&lingua=en#cfgpais'); await p.waitForSelector('#fpais');
    await p.locator('#fpais [name="pais_c"]').evaluate((e) => { e.value = 'US'; e.dispatchEvent(new Event('change', { bubbles: true })); }); await p.waitForTimeout(200);
    const como = await p.locator('.pm-como').innerText(); await p.locator('#fpais button[type="submit"]').click(); await p.waitForTimeout(500);
    const g = await p.evaluate(() => ({ c: AG.cfg().pais_c, n: AG.cfg().pais, d: INTL.dinheiro(1234.5), t: INTL.data('2026-12-31'), h: INTL.hora('15:05') }));
    ok(/\$1,234\.50/.test(como) && g.c === 'US' && g.n === 'Estados Unidos' && g.d === '$1,234.50' && g.t === '12/31/2026' && /3:05\s?PM/i.test(g.h), 'mudar o país para os Estados Unidos muda a moeda, os números, a data e a hora (' + [g.d, g.t, g.h].join(', ') + ')');
    await p.evaluate(() => { location.hash = 'vendas'; }); await p.waitForTimeout(400); const v = await p.locator('#view').innerText(); ok(/\$[\d,]+/.test(v) && !v.includes('€'), 'com dólares, nenhum valor das vendas aparece em euros');
    const baixar = async (id, f) => { const [d] = await Promise.all([p.waitForEvent('download'), p.evaluate(([i, x]) => { const b = document.createElement('button'); b.dataset.act = 'rel-fich'; b.dataset.id = i; b.dataset.f = x; document.getElementById('view').append(b); b.click(); b.remove(); }, [id, f])]); return { nome: d.suggestedFilename(), b: await readFile(await d.path()) }; };
    const x = await baixar('vendas', 'csv'), t = x.b.toString('utf8'); ok(x.nome === 'Sales and income.csv' && /"\$[\d,]+\.\d\d"/.test(t) && !/Vendas|Fruta/.test(t), 'o relatório das vendas sai em inglês e em dólares (' + x.nome + ')');
    await p.evaluate(async () => { await AG.gravar('cfg', { ...AG.cfg(), id: 'geral', pais_c: 'PL' }); }); const q = await baixar('vendas', 'pdf'); ok(q.b.subarray(0, 5).toString() === '%PDF-' && q.b.includes('DejaVu'), 'em zlótis, o PDF leva a letra que tem o símbolo zł');
    // escolher a língua no ecrã
    await p.evaluate(() => { location.hash = 'cfgpais'; }); await p.waitForTimeout(400); await Promise.all([p.waitForNavigation(), p.locator('#view select[data-lingua]').first().selectOption('fr')]); await pronto(p);
    ok(await p.evaluate(() => INTL.lingua === 'fr' && document.documentElement.lang === 'fr'), 'escolher Français em Definições muda logo a língua'); await c.close();
  };
  await Promise.all([primeira(), pais(), iguais()]); await Promise.all(['en', 'es', 'fr'].map(ecras));
}

if (process.argv[1] && process.argv[1].endsWith('linguas.mjs')) {
  const { chromium } = await import('playwright'); const { default: http } = await import('node:http'); const { extname } = await import('node:path');
  const tp = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.svg': 'image/svg+xml' }; let sv, base = process.argv[2];
  if (!base) { sv = http.createServer(async (q, r) => { const f = decodeURIComponent(new URL(q.url, 'http://x').pathname); try { const b = await readFile(join(raiz, f.endsWith('/') ? f + 'index.html' : f)); r.writeHead(200, { 'content-type': tp[extname(f)] || 'application/octet-stream' }); r.end(b); } catch { r.writeHead(404); r.end(); } }); await new Promise((x) => sv.listen(0, '127.0.0.1', x)); base = 'http://127.0.0.1:' + sv.address().port + '/'; }
  const b = await chromium.launch(), erros = []; let falhas = 0; await linguas(b, base, (c, m) => { if (!c) falhas++; console.log((c ? '  ✓ ' : '  ✗ ') + m); }, erros); if (erros.length) { falhas++; console.log('  ✗ ' + [...new Set(erros)].join(' | ')); } await b.close(); if (sv) sv.close(); process.exit(falhas ? 1 : 0);
}
