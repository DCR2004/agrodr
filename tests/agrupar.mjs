// Um registo com vários produtos, várias frutas ou várias pessoas aparece uma só vez nas páginas e nos relatórios, com todas as linhas dele.
// Corre dentro do e2e.mjs ou sozinho: node tests/agrupar.mjs [url]
export async function agrupar(browser, base, ok, erros) {
  const corre = async (w) => {
    const tel = w < 500, c = await browser.newContext({ viewport: { width: w, height: tel ? 844 : 900 }, hasTouch: tel, isMobile: tel, locale: 'pt-PT', timezoneId: 'Europe/Lisbon', serviceWorkers: 'block' }); await c.route((u) => u.origin !== new URL(base).origin, (r) => r.abort());
    const p = await c.newPage(); p.setDefaultTimeout(10000); p.on('pageerror', (e) => erros.push('erro na página (agrupar, ' + w + '): ' + e.message)); const falhas = []; let n = 0; const v = (x, t) => { n++; if (!x) falhas.push(t); };
    await p.goto(base + 'index.html?demo=1#painel', { timeout: 30000 }); await p.waitForFunction(() => window.AG && AG.L && AG.L('sub').length >= 4 && document.querySelector('#navlinks a'), null, { timeout: 30000 }); await p.waitForTimeout(400);
    await p.evaluate(async () => {
      const g = (k, o) => AG.gravar(k, o), h = AG.hoje(), ss = AG.L('sub').map((x) => x.id), cf = AG.ST.data.cfg.get('geral') || {}; await g('cfg', { ...cf, id: 'geral', auto: { ...(cf.auto || {}), repet: false } });
      for (const [i, t] of [['zg1', 'Fitossanitário'], ['zg2', 'Fitossanitário'], ['zg3', 'Fitossanitário'], ['zga', 'Fertilizante'], ['zgb', 'Fertilizante']]) await g('prod', { id: i, nome: 'ZZ' + i, tipo: t, unidade: 'L', is_dias: 7, substancia: 'sa ' + i, n: 10, num_aut: 'AV ' + i });
      const ts = []; for (const i of ['Ana', 'Rui', 'Eva']) { await g('trab', { id: 'zt' + i, nome: 'ZZ' + i, ativo: 'Sim' }); ts.push('zt' + i); }
      const um = { id: 'zr1', tipo: 'pulverizacao', operacao: 'Tratamento', data: h, subs: ss.slice(0, 2), alvo: 'ZZALVO', calda: 600, temp: 18, prods: ['zg1', 'zg2', 'zg3'].map((x, k) => ({ p: x, q: k + 1 })), trab: ts.map((t, k) => ({ t, h: k + 1 })) };
      await g('atv', um); await g('atv', { id: 'zr2', tipo: 'fertilizacao', operacao: 'Adubação', data: h, subs: [ss[0]], prods: [{ p: 'zga', q: 10 }, { p: 'zgb', q: 20 }], trab: [] });
      await g('atv', { id: 'zr3', tipo: 'colheita', data: C.addDays(h, 0), subs: [ss[0]], kg: 100, fruta: 'Pera', lote: 'ZZLOTE' }); AG.render();
    });
    const vai = async (h) => { await p.evaluate((k) => { document.querySelectorAll('dialog[open]').forEach((d) => d.close()); location.hash = k; }, h); await p.waitForTimeout(450); };
    const larga = () => p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
    // linhas da tabela em que aparece cada texto, e quantos produtos tem a primeira
    const ver = (titulo, txts) => p.evaluate(([t, xs]) => { const s = [...document.querySelectorAll('#view section, #view .card')].find((e) => [...e.querySelectorAll('h2')].some((h) => h.textContent.trim().startsWith(t))); if (!s) return null; const tr = [...s.querySelectorAll('tbody > tr')], de = xs.map((x) => tr.filter((r) => r.textContent.includes(x))); return { n: de.map((d) => d.length), mesma: de.every((d) => d[0] === de[0][0]), pg: de[0][0] ? de[0][0].querySelectorAll('.pg').length : 0, menu: de[0][0] ? de[0][0].querySelectorAll('[data-act="atv-menu"]').length : 0 }; }, [titulo, txts]);

    await vai('fitossanidade'); let r = await ver('Tratamentos registados', ['ZZzg1', 'ZZzg2', 'ZZzg3']); v(r && r.mesma && r.n.every((x) => x === 1) && r.pg === 3 && r.menu === 1, 'Fitossanidade: uma linha com os três produtos ' + JSON.stringify(r)); v(!(await larga()), 'Fitossanidade sem largura a mais');
    await p.evaluate(() => { const l = document.querySelector('#view tr.reg-l[data-id="zr1"] .bdet'); l.scrollIntoView({ block: 'center' }); l.click(); }); await p.waitForSelector('#dlg[open]'); v((await p.evaluate(() => AG.edit && AG.edit.id)) === 'zr1', '«Detalhes» abre o registo');
    await vai('fertilizacao'); r = await ver('Fertilizações', ['ZZzga', 'ZZzgb']); v(r && r.mesma && r.n.every((x) => x === 1) && r.pg === 2, 'Fertilização: uma linha com os dois adubos ' + JSON.stringify(r)); v(!(await larga()), 'Fertilização sem largura a mais');
    await vai('maodeobra'); r = await ver('Horas de trabalho › Histórico', ['ZZAna', 'ZZRui', 'ZZEva']); v(r && r.mesma && r.n.every((x) => x === 1) && r.menu === 1, 'Mão de obra: um trabalho de três pessoas é uma linha ' + JSON.stringify(r)); v(await p.evaluate(() => { const l = [...document.querySelectorAll('#view tbody tr')].find((x) => x.dataset.id === 'zr1'); return /6h00/.test(l.textContent) && /1h00/.test(l.textContent) && /3h00/.test(l.textContent); }), 'com o total e as horas de cada pessoa'); v(!(await larga()), 'Mão de obra sem largura a mais');
    await vai('rastreio'); await p.evaluate(() => { const s = document.querySelector('#lote'); s.value = 'ZZLOTE'; s.dispatchEvent(new Event('change', { bubbles: true })); }); await p.waitForTimeout(300); r = await ver('Tratamentos nas subparcelas', ['ZZzg1', 'ZZzg2', 'ZZzg3']); v(r && r.mesma && r.n.every((x) => x === 1) && r.pg === 3, 'Rastreabilidade: uma linha com os três produtos ' + JSON.stringify(r)); v(!(await larga()), 'Rastreabilidade sem largura a mais');

    // relatórios: o que se vê na página é o que sai nos ficheiros
    for (const [id, t] of [['caderno', 'Registo de aplicações'], ['conformidade', 'Todos os tratamentos'], ['registoue', 'Tratamento de superfícies']]) {
      await p.evaluate((i) => { document.querySelector('#view').innerHTML = AG.relHtml(AG.relGerar(i)); }, id); await p.waitForTimeout(150); r = await ver(t, ['ZZzg1', 'ZZzg2', 'ZZzg3']);
      v(r && r.mesma && r.n.every((x) => x === 1) && r.pg >= 3 && r.menu === 1, 'relatório ' + id + ': uma linha com os três produtos ' + JSON.stringify(r)); v(!(await larga()), 'relatório ' + id + ' sem largura a mais');
      const fora = await p.evaluate(() => [...document.querySelectorAll('#view .pg-c .pg > span')].filter((e) => e.scrollWidth > e.clientWidth + 1).map((e) => e.textContent + ' ' + e.scrollWidth + '>' + e.clientWidth)); v(!fora.length, 'relatório ' + id + ': texto por cima da coluna do lado: ' + fora.slice(0, 4).join(', '));
    }
    const f = await p.evaluate(async () => { const rp = AG.relGerar('caderno'), [J, at] = await AG.libsPdf(rp), d = REL.pdf(rp, J, at), pg = d.internal.pages.slice(1).map((x) => x.join('\n')), on = (t) => pg.map((x, i) => (x.includes(t) ? i : -1)).filter((i) => i >= 0); return { alvo: on('ZZALVO').length, vezes: pg.join('\n').split('ZZALVO').length - 1, subs: on('ZZzg1').length, mesma: ['ZZzg1', 'ZZzg2', 'ZZzg3'].every((x) => on(x).includes(on('ZZALVO')[0])), kpi: rp.kpis[0][1], nr: new Set(rp.secoes[0].rows.map((x) => x.gr)).size }; });
    v(f.alvo === 1 && f.vezes === 1 && f.mesma && f.subs === 1, 'PDF do caderno: o alvo igual uma vez, ao lado dos três produtos ' + JSON.stringify(f)); v(Number(f.kpi) === f.nr, 'o número de aplicações conta registos');
    await c.close(); ok(!falhas.length, 'registos com várias linhas (' + w + ' px): ' + (n - falhas.length) + ' de ' + n + (falhas.length ? '; FALHAM: ' + falhas.join(' | ') : ''));
  };
  await Promise.all([1280, 390].map((w) => corre(w).catch((e) => ok(false, 'registos com várias linhas (' + w + '): parou: ' + e.message.split('\n').slice(0, 4).join(' ')))));
}
if (process.argv[1] && process.argv[1].endsWith('agrupar.mjs')) { const { sozinho } = await import('./apoio/sozinho.mjs'); await sozinho(agrupar); }
