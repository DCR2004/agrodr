// Pedidos de 01-01-2027: a página de entrada do site é sempre a apresentação; o nome da unidade permite editar,
// abrir outra ou criar uma nova; «Tarefa por fazer» não aparece no «Novo registo».
// Corre dentro do e2e.mjs ou sozinho: node tests/entrada.mjs [url]
import { servidorFalso } from './apoio/servidor-falso.mjs';
const S = 'Pomar-Rocha-2026';

export async function entrada(browser, base, ok, erros) {
  const f = await servidorFalso(); if (!f) { console.log('  (sem PostgreSQL neste computador: a parte da entrada e das unidades não correu)'); return; }
  const orig = new URL(base).origin;
  try {
    await f.conta('eva@x.pt', S, { nome: 'Eva', apelido: 'Pires' });
    const ate = (p, fn, a, ms) => p.waitForFunction(fn, a, { timeout: ms || 12000 }).then(() => true, () => false);
    for (const w of [1280, 390]) {
      const tel = w < 500, nome = tel ? 'telemóvel' : 'computador';
      const c = await browser.newContext({ viewport: { width: w, height: 844 }, hasTouch: tel, isMobile: tel, locale: 'pt-PT', timezoneId: 'Europe/Lisbon', serviceWorkers: 'block' });
      await c.route((u) => u.origin !== orig && !u.href.startsWith(f.url), (r) => r.abort()); await c.route(f.url + '/**', f.rota);
      const p = await c.newPage(); p.setDefaultTimeout(15000); p.on('pageerror', (e) => erros.push('erro na página (entrada, ' + nome + '): ' + e.message));
      await p.goto(base, { waitUntil: 'domcontentloaded' }); ok(await ate(p, () => /apresentacao\.html/.test(location.pathname)), nome + ': sem sessão, o endereço do site abre a apresentação');
      await p.goto(base + 'index.html#entrar'); await p.fill('#fcentrar [name=email]', 'eva@x.pt'); await p.fill('#fcentrar [name=senha]', S); await p.click('#fcentrar [type=submit]');
      if (!tel) {
        await p.waitForSelector('#fun-nova'); await p.fill('#fun-nova [name=nome]', 'Quinta da Eva'); await p.click('#fun-nova [type=submit]');
      }
      await ate(p, () => AG.bdConf().exp && AG.ST.meta.lido && AGDR.minhaUnidade()); await p.waitForTimeout(500);
      // com sessão, o endereço do site continua a abrir a apresentação, que dá para entrar no AgroDR
      const q = await c.newPage(); q.setDefaultTimeout(15000);
      for (const e of ['', 'index.html']) { await q.goto('about:blank'); await q.goto(base + e, { waitUntil: 'domcontentloaded' }); ok((await ate(q, () => /apresentacao\.html/.test(location.pathname) && /Abrir o AgroDR/.test(document.body.innerText))), nome + ': com sessão, «' + (e || '/') + '» abre a apresentação com «Abrir o AgroDR»'); }
      await q.locator('a:has-text("Abrir o AgroDR")').first().click(); ok(await ate(q, () => window.AG && AG.L && /index\.html/.test(location.pathname) && location.hash === '#painel' && document.querySelector('#navlinks a')), nome + ': «Abrir o AgroDR» abre a unidade'); await q.close();
      // dentro da aplicação, atualizar fica na mesma página, mesmo que o endereço fique sem página
      await p.evaluate(() => { location.hash = 'vendas'; }); await p.waitForTimeout(300); await p.reload(); ok(await ate(p, () => window.AG && AG.L && location.hash === '#vendas' && document.querySelector('#navlinks a')), nome + ': atualizar dentro do AgroDR não volta à apresentação');
      await p.evaluate(() => { location.hash = ''; }); await p.waitForTimeout(300); ok(await p.evaluate(() => location.hash === '#painel'), nome + ': o endereço diz sempre a página aberta');
      // nome da unidade: editar, criar
      await ate(p, () => AGDR.minhaUnidade()); await p.waitForTimeout(500); const abre = async () => { if (tel) { await p.click('.hamb'); await p.click('[data-ui="navfarm"]'); } else await p.click('[data-ui="farm"]'); }, M = tel ? '#navfarm' : '#menufarm';
      const aVista = (m) => p.evaluate((m) => { const e = document.querySelector(m), r = e.getBoundingClientRect(), is = [...e.querySelectorAll('button,a')].filter((x) => x.offsetParent); return r.left >= 0 && r.right <= innerWidth + 1 && is.length > 0 && is.every((x) => { const q = x.getBoundingClientRect(); return q.bottom > innerHeight || e.contains(document.elementFromPoint(q.left + q.width / 2, q.top + q.height / 2)); }); }, m);
      await abre(); ok(await p.locator(M + ' [data-act="un-editar"]:visible').count() > 0 && /Criar nova unidade/.test(await p.innerText(M)), nome + ': o nome da unidade dá para editar e para criar outra');
      await p.evaluate(() => AG.render()); await p.waitForTimeout(100); ok(await p.locator(M).isVisible(), nome + ': a lista não se fecha quando chegam dados');
      ok(await aVista(M), nome + ': a lista vê-se toda por cima da página'); // esteve escondida no computador: existia, mas a faixa cortava-a
      await p.locator(M + ' [data-act="un-editar"]:visible').first().click(); await p.waitForSelector('#fexp');
      // a página pode redesenhar-se (dados a chegar) enquanto se escreve: o texto, o campo e o cursor ficam
      { const e = p.locator('#fexp [name=titular]'); await e.fill('Ea'); await e.evaluate((x) => x.setSelectionRange(1, 1)); await p.evaluate(() => AG.render()); await p.keyboard.type('v'); ok((await e.inputValue()) === 'Eva' && await p.evaluate(() => document.activeElement.name === 'titular'), nome + ': quem está a escrever continua no mesmo sítio quando a página se redesenha (' + (await e.inputValue()) + ')'); }
      const nv = tel ? 'Quinta Eva e Filhos' : 'Quinta da Eva (Norte)'; await p.fill('#fexp [name=nome_exploracao]', nv); await p.fill('#fexp [name=titular]', 'Eva Pires'); await p.locator('#fexp [type=submit]').click();
      let srv = ''; for (let i = 0; i < 40 && srv !== nv; i++) { await p.waitForTimeout(150); srv = await f.sql(`select nome from exploracoes order by criado_em limit 1`); } ok(srv === nv && (await ate(p, (n) => document.querySelector('#farm').innerText.includes(n), nv)), nome + ': o nome novo fica guardado e aparece no cabeçalho (' + srv + ')');
      await abre(); await p.locator(M + ' [data-act="un-nova"]').click(); ok(await ate(p, () => location.hash === '#unidades' && document.activeElement && document.activeElement.name === 'nome' && document.activeElement.form.id === 'fun-nova'), nome + ': «Criar nova unidade» abre o formulário pronto a preencher');
      ok(await p.locator('.un-c [data-act="un-editar"]:visible').count() >= 1, nome + ': a página das unidades tem «Editar»');
      if (!tel) {
        await p.fill('#fun-nova [name=nome]', 'Herdade Dois'); await p.click('#fun-nova [type=submit]'); ok(await ate(p, () => (AGDR.minhaUnidade() || {}).nome === 'Herdade Dois'), 'a segunda unidade fica criada e aberta'); await p.waitForTimeout(500);
        await abre(); const l = p.locator('#menufarm .fm-l', { hasText: 'Norte' }); await l.locator('.fm-e').click(); ok(await ate(p, (n) => { const e = document.querySelector('#fexp [name=nome_exploracao]'); return e && e.value === n; }, nv), 'editar outra unidade abre-a primeiro e mostra os dados dela'); await p.click('[data-act="up-cancelar"]');
        await p.click('[data-ui="novo"]'); ok(await aVista('#menunovo'), 'a lista do «Novo registo» vê-se toda'); const n = await p.innerText('#menunovo'); ok(!/Tarefa por fazer/i.test(n) && /\bTarefa\b/.test(n), 'o «Novo registo» tem «Tarefa» e não tem «Tarefa por fazer»'); await p.keyboard.press('Escape');
        await p.evaluate(() => { location.hash = 'tarefas'; }); await p.waitForTimeout(300); ok(await p.locator('[data-act="new"][data-col="tarefa"]:visible').count() === 1, 'a página Tarefas continua a marcar trabalhos por fazer');
      }
      await c.close();
    }
  } finally { await f.fechar(); }
}

if (process.argv[1] && process.argv[1].endsWith('entrada.mjs')) {
  const { chromium } = await import('playwright'), { createServer } = await import('node:http'), { readFileSync } = await import('node:fs'), { join, extname } = await import('node:path'); const raiz = join(new URL('..', import.meta.url).pathname, process.env.RAIZ || '');
  const T = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.svg': 'image/svg+xml' }; let srv = null, base = process.argv[2];
  if (!base) { srv = createServer((q, s) => { try { const u = decodeURIComponent(q.url.split('?')[0]), b = readFileSync(join(raiz, u.endsWith('/') ? u + 'index.html' : u)); s.writeHead(200, { 'content-type': T[extname(u.endsWith('/') ? 'x.html' : u)] || 'application/octet-stream' }); s.end(b); } catch (e) { s.writeHead(404); s.end(); } }).listen(0); await new Promise((r) => srv.on('listening', r)); base = 'http://localhost:' + srv.address().port + '/'; }
  const b = await chromium.launch(), erros = []; let mau = 0; const ok = (c, t) => { if (!c) mau++; console.log((c ? '  ✓ ' : '  ✗ ') + t); };
  await entrada(b, base, ok, erros); if (erros.length) { mau += erros.length; console.log(erros.join('\n')); } await b.close(); if (srv) srv.close(); process.exit(mau ? 1 : 0);
}
