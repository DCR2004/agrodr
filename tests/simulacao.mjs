// Falhas encontradas na simulação completa de 30-12-2026, no navegador: uma verificação para cada uma.
// A primeira parte usa a demonstração; a segunda, um servidor de ensaio com o db/schema.sql verdadeiro (precisa do PostgreSQL).
// Corre dentro do e2e.mjs ou sozinho: node tests/simulacao.mjs [url]
import { servidorFalso } from './apoio/servidor-falso.mjs';
const S = 'Pomar-Rocha-2026';

export async function simulacaoDemo(browser, base, ok, erros) {
  const c = await browser.newContext({ viewport: { width: 1280, height: 860 }, locale: 'pt-PT', timezoneId: 'Europe/Lisbon', serviceWorkers: 'block', acceptDownloads: true });
  await c.route((u) => u.origin !== new URL(base).origin, (r) => r.abort());
  const p = await c.newPage(); p.setDefaultTimeout(12000); p.on('pageerror', (e) => erros.push('erro na página (simulação): ' + e.message));
  await p.goto(base + 'index.html?demo=1#atividades'); await p.waitForFunction(() => window.AG && AG.L && AG.L('sub').length >= 4 && document.querySelector('#navlinks a')); await p.waitForTimeout(300);
  const fecha = () => p.evaluate(() => { document.querySelectorAll('dialog[open]').forEach((d) => { delete d.dataset.sujo; d.close(); }); AG.toast(''); }), aviso = () => p.evaluate(() => document.querySelector('#toast').innerText);
  const espera = (rx, ms) => p.waitForFunction((r) => new RegExp(r).test(document.querySelector('#toast').innerText), rx, { timeout: ms || 6000 }).then(() => true, () => false);

  // um campo por corrigir noutro separador: «Guardar» leva até ele e diz qual é
  await p.evaluate(() => AG.abrirAtv({ tipo: 'operacao', data: AG.hoje(), subs: [AG.L('sub')[0].id] })); await p.waitForSelector('dialog[open] .abas'); await p.fill('dialog[open] [name="data"]', '31/02/2026'); await p.keyboard.press('Tab');
  await p.click('dialog[open] .abas [data-aba="mao"]'); await p.click('dialog[open] button[type="submit"]'); await espera('data no formato');
  ok(await p.evaluate(() => document.querySelector('dialog[open] [name="data"]').offsetParent !== null && document.activeElement.name === 'data'), 'guardar com um erro noutro separador da janela: abre esse separador e diz o que falta (' + (await aviso()).slice(0, 60) + ')');
  await p.fill('dialog[open] [name="data"]', ''); await p.keyboard.press('Tab'); await p.click('dialog[open] .abas [data-aba="mao"]'); await p.evaluate(() => AG.toast('')); await p.click('dialog[open] button[type="submit"]'); ok(await espera('reencha este campo'), 'um campo por preencher é pedido em português, mesmo num navegador em inglês (' + (await aviso()) + ')');
  // datas trocadas e números negativos
  await fecha(); const n0 = await p.evaluate(() => AG.L('atv').length);
  await p.evaluate(() => AG.abrirAtv({ tipo: 'operacao', data: '2026-10-05', data_fim: '2026-10-01', subs: [AG.L('sub')[0].id] })); await p.waitForSelector('dialog[open] .abas'); await p.click('dialog[open] button[type="submit"]');
  ok((await espera('fim é anterior')) && (await p.evaluate(() => AG.L('atv').length)) === n0, 'uma atividade não acaba antes de começar');
  await fecha(); const min = await p.evaluate(() => { const o = {}; for (const [col, k, v] of [['setor', 'area_ha', {}], ['trab', 'custo_hora', {}], ['parc', 'lat', {}], ['trab', 'custo_hora', { custo_hora: -2 }]]) { AG.abrirForm(col, v); o[col + '.' + k + (v[k] ? v[k] : '')] = document.querySelector('#fgen [name="' + k + '"]').min; document.querySelector('#dlg').close(); } return o; });
  ok(min['setor.area_ha'] === '0' && min['trab.custo_hora'] === '0' && min['parc.lat'] === '-90' && min['trab.custo_hora-2'] === '', 'áreas e preços não aceitam negativos; um registo antigo fora do limite continua a poder guardar-se ' + JSON.stringify(min));
  // documento: o NIF de outra entidade não a troca ao guardar
  await p.evaluate(async () => { for (const [i, n] of [['ex-e1', '999999990'], ['ex-e2', '123456789']]) await AG.gravar('ent', { ...AG.ST.data.ent.get(i), nif: n }); AG.ACTS['doc-novo']({ dataset: {} }); });
  await p.selectOption('#fdoc [name="entidade"]', 'Agro Exemplo'); await p.selectOption('#fdoc [name="entidade"]', 'Central Fruteira (exemplo)');
  ok((await p.inputValue('#fdoc [name="nif"]')) === '999999990', 'documento: ao trocar a entidade, o NIF passa a ser o dela'); await fecha();
  // desfazer: o registo volta com a data de criação que tinha
  const cr = await p.evaluate(async () => { const id = await AG.gravar('tarefa', { titulo: 'Ensaio', criado: '2026-01-02T03:04:05.000Z', estado: 'aberta' }); const o = { ...AG.ST.data.tarefa.get(id) }; await AG.apagar('tarefa', id); return [o.criado, id]; });
  await p.locator('#toast button').click(); await p.waitForTimeout(200); ok((await p.evaluate((id) => (AG.ST.data.tarefa.get(id) || {}).criado, cr[1])) === cr[0], 'desfazer um apagar repõe o registo com a data em que foi criado');
  // um registo sem nome não para as páginas
  await p.evaluate(() => { AG.ST.data.sub.set('z', { id: 'z' }); AG.ST.data.prod.set('z', { id: 'z' }); AG.ST.data.trab.set('z', { id: 'z' }); AG.ST.data.atv.set('z', { id: 'z', data: 'sem data' }); });
  const maus = await p.evaluate(async () => { const o = []; for (const v of Object.keys(AG.RENDER)) { if (v === 'assistente') continue; location.hash = v; await new Promise((r) => setTimeout(r, 10)); try { AG.render(); } catch (e) { o.push(v + ' parou: ' + e.message); continue; } const m = document.querySelector('main').innerText.match(/.{0,30}(\bundefined\b|\bNaN\b|\[object Object\]|Invalid Date|Erro ao ).{0,30}/); if (m) o.push(v + ': ' + m[0]); } for (const [c] of [['sub'], ['prod'], ['trab'], ['atv']]) AG.ST.data[c].delete('z'); return o; });
  ok(!maus.length, 'todas as páginas abrem com registos sem nome, sem tipo e com a data estragada' + (maus.length ? ' — ' + maus.slice(0, 4).join(' | ') : ''));
  // nomes muito compridos e sem espaços: nenhuma página fica mais larga do que o ecrã
  const largas = await p.evaluate(async (x) => {
    const c = JSON.stringify(AG.L('trab').concat(AG.L('sub'), AG.L('maq'), AG.L('prod')).map((o) => [o.id, o.nome])), n = new Map(JSON.parse(c)), o = [], g = AG.cfg().nome_exploracao, h = location.hash;
    for (const k of ['trab', 'sub', 'maq', 'prod']) AG.L(k).forEach((r) => { r.nome = x; }); AG.cfg().nome_exploracao = x;
    for (const v of Object.keys(AG.RENDER)) { if (v === 'assistente') continue; location.hash = v; await new Promise((r) => setTimeout(r, 15)); AG.render(); const d = document.documentElement; if (d.scrollWidth > d.clientWidth + 1) o.push(v + ' ' + d.scrollWidth); }
    for (const k of ['trab', 'sub', 'maq', 'prod']) AG.L(k).forEach((r) => { r.nome = n.get(r.id); }); AG.cfg().nome_exploracao = g; location.hash = h || 'painel'; await new Promise((r) => setTimeout(r, 60)); AG.render(); return o;
  }, 'Pulverizador'.repeat(14)); ok(!largas.length, 'nomes muito compridos: nenhuma página fica mais larga do que o ecrã' + (largas.length ? ' (' + largas.join(', ') + ')' : ''));
  // abrir muitas vezes o Início e as janelas não deixa mapas nem listas antigas na memória
  const cdp = await p.context().newCDPSession(p); await cdp.send('Performance.enable');
  const medir = async () => { await p.waitForTimeout(400); await p.evaluate(() => document.body.click()); await cdp.send('HeapProfiler.collectGarbage'); const m = Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map((x) => [x.name, x.value])); return [m.Nodes, m.JSEventListeners]; };
  const repetir = (n) => p.evaluate(async (k) => { const t = (ms) => new Promise((r) => setTimeout(r, ms)); for (let i = 0; i < k; i++) { location.hash = 'painel'; await t(40); AG.render(); await t(20); location.hash = 'atividades'; await t(20); AG.abrirAtv({ tipo: 'operacao', data: AG.hoje(), subs: [AG.L('sub')[0].id] }); await t(60); document.querySelectorAll('dialog[open]').forEach((d) => { delete d.dataset.sujo; d.close(); }); } }, n);
  await repetir(3); const m0 = await medir(); await repetir(8); const m1 = await medir(), dn = m1[0] - m0[0], dl = m1[1] - m0[1];
  ok(dn < 1500 && dl < 100, 'abrir o Início e o formulário do caderno muitas vezes não enche a memória (mais ' + dn + ' elementos e ' + dl + ' ouvintes em 8 vezes)');
  // aviso com um nome muito comprido
  await p.evaluate(() => AG.toast('Documento ' + 'x'.repeat(3000) + ' guardado.')); const q = await p.evaluate(() => { const r = document.querySelector('#toast').getBoundingClientRect(); return [r.left, r.right, r.height]; }); ok(q[0] >= 0 && q[1] <= 1280 && q[2] < 260, 'um aviso com um nome muito comprido não sai do ecrã nem o tapa');
  // opções do relatório que têm de ficar guardadas
  await p.evaluate(() => { location.hash = 'relatorios'; }); await p.waitForTimeout(400); if (!(await p.locator('[data-relf]').count())) await p.locator('[data-act="rel-abrir"]').click(); await p.waitForSelector('[data-relf]'); const q2 = p.locator('.chip[data-act="rel-ver"][data-id="custos"]'); await q2.click(); await p.locator('[data-relo="locGerais"]').selectOption('nao'); await p.waitForTimeout(150);
  ok((await p.evaluate(() => JSON.parse(AG.ls.get('rel_opc')).locGerais)) === 'nao' && /locGerais: OPC0\.locGerais/.test(await p.evaluate(() => fetch('modulos.js').then((r) => r.text()))), 'relatórios: «Custos sem subparcela» fica guardado e volta ao abrir');
  // importar: CSV do Excel português, área trabalhada, água da rega, linha sem data
  await p.evaluate(() => { location.hash = 'importar'; }); await p.waitForSelector('#imp-file', { state: 'attached' });
  await p.setInputFiles('#imp-file', { name: 'excel.csv', mimeType: 'text/csv', buffer: Buffer.from('Data;Subparcela;Operação;Área (ha);Horas;Água de rega (m³)\n10/03/2023;Pomar Norte;Rega;;5;40,5\n11/03/2023;Pomar Norte;Poda de formação;0,7;6;\n;Pomar Norte;Monda;;;\n31/02/2023;Pomar Norte;Monda;;;\n', 'latin1') }); await p.waitForSelector('[data-act="imp-gravar"]');
  ok((await p.evaluate(() => AGDR.IMP_ST.props.map((x) => x.operacao).join())) === 'Rega,Poda de formação,Monda,Monda', 'importar: os acentos de um CSV do Excel em português leem-se bem');
  await p.evaluate(() => AG.toast('')); await p.locator('[data-act="imp-gravar"]').click(); ok(await espera('Falta a data em 1 linha'), 'importar: não grava linhas sem data (' + (await aviso()) + ')');
  await p.locator('[data-imp-r="3"][data-k="on"]').uncheck(); await p.waitForTimeout(100); await p.locator('[data-act="imp-gravar"]').click(); await espera('importados');
  const im = await p.evaluate(() => AG.L('atv').filter((a) => a.imp && a.imp.ficheiro === 'excel.csv').map((a) => [a.tipo, a.horas_rega, a.m3, a.area_trab, a.setor || ''].join('/')).sort().join(' ')); ok(/rega\/5\/40\.5\/\/ex-r-s1/.test(im) && /operacao\/\/\/0\.7\//.test(im), 'importar: a área e a água da rega ficam nos campos que as contas usam (' + im + ')');
  // cópia: guardar, esvaziar e importar devolve os mesmos registos
  const volta = await p.evaluate(async () => { const f = () => AG.COLS.map((k) => k + AG.L(k).map((o) => o.id).sort().join()).join('|'), a = f(), J = JSON.parse(JSON.stringify(Object.fromEntries(AG.COLS.map((k) => [k, AG.L(k)])))); AG.importarObj({ versao: 1, dados: J }); return [a, f(), AG.ST.imp && AG.ST.imp.msg]; }); ok(volta[0] === volta[1] && /\d+ subparcelas/.test(volta[2] || '') && !/ atv\b| prod\b/.test(volta[2] || ''), 'importar uma cópia diz o que traz com os nomes dos registos (' + String(volta[2]).slice(0, 80) + ')');
  await c.close();
}

// Contas, permissões, unidades e administração com um servidor de ensaio.
export async function simulacaoServidor(browser, base, ok, erros) {
  const f = await servidorFalso(); if (!f) { console.log('  (sem PostgreSQL neste computador: a parte das contas e permissões não correu)'); return; }
  const orig = new URL(base).origin;
  try {
    const pessoa = async (n) => { const c = await browser.newContext({ viewport: { width: 1280, height: 860 }, locale: 'pt-PT', timezoneId: 'Europe/Lisbon', serviceWorkers: 'block' }); await c.route((u) => u.origin !== orig && !u.href.startsWith(f.url), (r) => r.abort()); await c.route(f.url + '/**', f.rota); const p = await c.newPage(); p.setDefaultTimeout(12000); p.on('pageerror', (e) => erros.push('erro na página (' + n + '): ' + e.message)); return p; };
    const ate = async (p, fn, a, ms) => p.waitForFunction(fn, a, { timeout: ms || 9000 }).then(() => true, () => false), aviso = (p) => p.evaluate(() => (document.querySelector('#toast') || {}).innerText || '');
    const entrar = async (p, e, s) => { await p.goto(base + 'index.html#entrar'); await p.fill('#fcentrar [name=email]', e); await p.fill('#fcentrar [name=senha]', s || S); await p.click('#fcentrar [type=submit]'); };
    const [, R] = [await f.conta('ana@x.pt', S, { nome: 'Ana', apelido: 'Reis' }), await f.conta('rui@x.pt', S, { nome: 'Rui', apelido: 'Dias' })];
    const ana = await pessoa('ana'), rui = await pessoa('rui');
    await entrar(ana, 'ana@x.pt'); await ana.waitForSelector('#fun-nova'); await ana.fill('#fun-nova [name=nome]', 'Quinta da Ana'); await ana.click('#fun-nova [type=submit]'); await ate(ana, () => AG.bdConf().exp && AG.ST.meta.lido);
    await ana.evaluate(async () => { const s = await AG.gravar('sub', { nome: 'Norte', cultura: 'Ameixeira', area_ha: 1.5 }); await AG.gravar('venda', { data: '2026-07-02', fruta: 'Ameixa', kg: 900, valor: 500, iva: 6 }); await AG.gravar('custo', { data: '2026-04-01', desc: 'Luz', valor: 50, iva: 23 }); await AG.gravar('atv', { tipo: 'colheita', data: '2026-07-01', fruta: 'Ameixa', kg: 900, subs: [s] }); await AG.bdSync(true); });
    const E = await f.sql('select id from exploracoes'), papel = (x) => f.sql(`insert into membros(exploracao_id,user_id,papel,permissoes) values ('${E}','${R}','editor',${x ? `'${JSON.stringify(x)}'::jsonb` : 'null'}) on conflict (exploracao_id,user_id) do update set papel=excluded.papel, permissoes=excluded.permissoes`);
    const tem = (p, t, ms) => ate(p, (x) => window.AG && AG.ST && AG.ST.data && AG.ST.data.atv && ['atv', 'venda', 'custo'].map((k) => AG.ST.data[k].size).join() === x, t, ms);
    // sincronizar sem nada de novo: não volta a gravar a cópia inteira no navegador nem a desenhar a página
    await ana.waitForTimeout(600); const parada = await ana.evaluate(async () => {
      let g = 0, d = 0; const put = IDBObjectStore.prototype.put, h = location.hash; IDBObjectStore.prototype.put = function (v, k) { if (k === 'local') g++; return put.call(this, v, k); };
      location.hash = 'vendas'; await new Promise((r) => setTimeout(r, 900)); const R = AG.RENDER.vendas; AG.RENDER.vendas = (...x) => { d++; return R(...x); }; g = 0;
      for (let i = 0; i < 3; i++) { await AG.bdSync(true); await new Promise((r) => setTimeout(r, 250)); } const a = [g, d];
      AG.RENDER.vendas = R; IDBObjectStore.prototype.put = put; location.hash = h || 'painel'; return a;
    }); ok(parada.join() === '0,0', 'sincronizar sem nada de novo não grava nem desenha outra vez (' + parada.join(' gravações, ') + ' desenhos)');
    await f.sql(`update registos set dados = dados || '{"kg":950}'::jsonb, atualizado = now() + interval '1 second' where exploracao_id='${E}' and colecao='venda'`); await ana.evaluate(() => AG.bdSync(true)); ok(await ate(ana, () => AG.L('venda')[0].kg === 950, null, 3000) && (await ate(ana, async () => { const g = await AG.IDB.get('local'); return Object.values(g.venda)[0].kg === 950; }, null, 3000)), 'uma alteração feita noutro computador chega e fica guardada');
    // permissões que mudam com os dados já no navegador
    await papel(null); await entrar(rui, 'rui@x.pt'); ok(await tem(rui, '1,1,1'), 'quem tem acesso a tudo recebe o caderno, as vendas e os custos');
    await papel({ atividades: 've' }); await rui.reload(); ok(await tem(rui, '1,0,0'), 'ao perder permissões, as vendas e os custos saem do navegador');
    await papel(null); await rui.reload(); ok(await tem(rui, '1,1,1'), 'ao ganhá-las outra vez, volta a receber os registos antigos');
    await f.sql(`delete from membros where user_id='${R}'`); await rui.evaluate(async () => { await AG.gravar('tarefa', { titulo: 'Já sem acesso', estado: 'aberta' }); AG.bdSync(true); }); const fora = await tem(rui, '0,0,0'); ok(fora && (await ate(rui, () => /Já não tem acesso à unidade/.test(document.querySelector('#toast').innerText), null, 3000)), 'acesso retirado com a página aberta: os registos saem do navegador e a página diz porquê (' + fora + ', ' + (await aviso(rui)).slice(0, 70) + ')');
    // nome da unidade: muda também na lista de unidades
    await ana.evaluate(() => { location.hash = 'exploracao'; }); await ana.click('[data-act="expl-tab"][data-v="up"]'); await ana.locator('#view [data-act="up-editar"]:visible, #vctl [data-act="up-editar"]:visible').first().click(); await ana.fill('#fexp [name=nome_exploracao]', 'Quinta Nova'); await ana.locator('#fexp [type=submit]').first().click();
    let nome = ''; for (let i = 0; i < 30 && nome !== 'Quinta Nova'; i++) { await ana.waitForTimeout(150); nome = await f.sql(`select nome from exploracoes where id='${E}'`); } ok(nome === 'Quinta Nova', 'mudar o nome da unidade muda-o também no servidor');
    // sessão a renovar sem Internet: continua dentro
    f.falhar = (m, u) => u.pathname.includes('/auth/v1/token'); await ana.evaluate(() => { const s = AG.ls.get('sb_sess'); s.expires_at = 1; AG.ls.set('sb_sess', s); }); await ana.reload(); await ana.waitForTimeout(1800); ok(await ana.evaluate(() => !!AG.ls.get('sb_sess')), 'se a Internet falhar ao renovar a sessão, a pessoa continua dentro'); f.falhar = null;
    // unidade apagada pelo proprietário: sai de quem lá estava e da lista
    await papel(null); await rui.reload(); const la = await tem(rui, '1,1,1'); await f.sql(`update exploracoes set apagada_em = now() where id='${E}'`); await rui.evaluate(async () => { await AG.gravar('tarefa', { titulo: 'Unidade já apagada', estado: 'aberta' }); AG.bdSync(true); }); ok(la && (await tem(rui, '0,0,0')), 'unidade apagada: os registos saem do navegador dos outros membros');
    await f.sql(`update exploracoes set apagada_em = null where id='${E}'`); await ana.reload(); await tem(ana, '1,1,1');
    // apagar a conta: nada fica no navegador
    await ana.evaluate(() => { location.hash = 'conta'; }); await ana.click('[data-act="conta-aba"][data-v="seguranca"]'); await ana.waitForSelector('#fcapagar'); const cs = await ana.evaluate(() => [...document.querySelectorAll('#fcapagar [name]')].map((e) => [e.name, e.type])); for (const [k, t] of cs) await ana.fill('#fcapagar [name="' + k + '"]', t === 'password' ? S : 'ana@x.pt'); await ana.click('#fcapagar [type=submit]');
    if (await ana.waitForSelector('.conf [data-r="1"]', { timeout: 4000 }).catch(() => null)) await ana.click('.conf [data-r="1"]'); ok(await ate(ana, () => !AG.ls.get('sb_sess') && (!AG.ST.data.atv || !AG.ST.data.atv.size)), 'apagar a conta tira os registos do navegador e termina a sessão');
    await entrar(ana, 'ana@x.pt'); await ana.waitForTimeout(900); ok(!/banned/i.test(await ana.innerText('body')) && !(await ana.evaluate(() => !!AG.ls.get('sb_sess'))), 'uma conta apagada não entra e a mensagem é em português');
    await ana.context().close(); await rui.context().close();
  } finally { await f.fechar(); }
}

if (process.argv[1] && process.argv[1].endsWith('simulacao.mjs')) {
  const { chromium } = await import('playwright'); const http = await import('node:http'), fs = await import('node:fs'), path = await import('node:path'); const raiz = path.join(path.dirname(new URL(import.meta.url).pathname), '..');
  const T = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.svg': 'image/svg+xml' }; const srv = http.createServer((q, s) => fs.readFile(path.join(raiz, decodeURIComponent(q.url.split('?')[0])), (e, d) => { if (e) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': T[path.extname(q.url.split('?')[0])] || 'application/octet-stream' }); s.end(d); })).listen(0); await new Promise((r) => srv.on('listening', r));
  const base = process.argv[2] || 'http://localhost:' + srv.address().port + '/', b = await chromium.launch(), erros = []; let mau = 0; const ok = (c, t) => { if (!c) { mau++; } console.log((c ? '  ✓ ' : '  ✗ ') + t); };
  await Promise.all([simulacaoDemo(b, base, ok, erros), simulacaoServidor(b, base, ok, erros)]); if (erros.length) { mau += erros.length; console.log(erros.join('\n')); } await b.close(); srv.close(); process.exit(mau ? 1 : 0);
}
