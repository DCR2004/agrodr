// Teste de ponta a ponta do AgroGestor num navegador real (Playwright).
// Uso: node tests/e2e.mjs [url]   — sem url, serve a pasta do repositório num servidor local (com RAIZ=site, a pasta que se publica).
import { chromium } from 'playwright';
import http from 'node:http';
import { readFile, writeFile, mkdir, access } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
import { execFileSync } from 'node:child_process';
import { extname, join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { telemovel } from './telemovel.mjs';
import { separadores } from './separadores.mjs';
import { linguas } from './linguas.mjs';
import { simulacaoDemo, simulacaoServidor } from './simulacao.mjs';
import { novidades } from './novidades.mjs';
import { listas } from './listas.mjs';
import { datas } from './datas.mjs';
import { registo } from './registo.mjs';
import { ficha as relatorioRegisto } from './ficha.mjs';
import { entrada } from './entrada.mjs';
import { arquivo } from './arquivo.mjs';
import { agrupar } from './agrupar.mjs';
import { revisao } from './revisao.mjs';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
const pasta = process.env.RAIZ ? resolve(process.env.RAIZ) : raiz;
const tipos = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.mjs': 'text/javascript', '.pdf': 'application/pdf', '.gz': 'application/gzip', '.wasm': 'application/wasm', '.svg': 'image/svg+xml', '.css': 'text/css' };
let servidor, base = process.argv[2];
const out = join(raiz, 'tests', 'out');
await mkdir(out, { recursive: true });
// Sem catálogo SIFITO no repositório, o servidor local usa um catálogo pequeno feito da amostra de testes.
let sifitoLocal = null;
if (!base) {
  try { await access(join(pasta, 'dados', 'sifito', 'meta.json')); } catch { sifitoLocal = join(out, 'sifito'); execFileSync(process.execPath, [join(raiz, 'scripts', 'sifito.mjs'), join(raiz, 'tests', 'fixtures', 'sifito-amostra.json')], { env: { ...process.env, SIFITO_DEST: sifitoLocal }, stdio: 'ignore' }); }
  servidor = http.createServer(async (req, res) => {
    const p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    try { const f = sifitoLocal && p.startsWith('/dados/sifito/') ? join(sifitoLocal, p.slice('/dados/sifito/'.length)) : join(pasta, p.endsWith('/') ? p + 'index.html' : p); const b = await readFile(f); res.writeHead(200, { 'Content-Type': tipos[extname(f)] || 'application/octet-stream' }); res.end(b); }
    catch { res.writeHead(404); res.end('não encontrado'); }
  });
  await new Promise((r) => servidor.listen(0, '127.0.0.1', r));
  base = 'http://127.0.0.1:' + servidor.address().port + '/';
}
const erros = [];
let falhas = 0, passos = 0;
async function marcarSub(dlg, nome) {
  const w = dlg.locator('.msel', { has: dlg.page().locator('#subsel') }).first();
  if (await w.count()) { await w.locator('.msel-campo').click(); }
  await dlg.locator('#subsel label', { hasText: nome }).locator('input').check();
  if (await w.count()) { await w.locator('.msel-ok').click(); }
}
async function escolherProduto(dlg, texto, i) {
  const campo = dlg.locator('.lp .lp-busca').nth(i || 0);
  const v = (await dlg.page().locator('#lp-dl option').evaluateAll((os) => os.map((o) => o.value))).find((x) => x === texto || x.startsWith(texto));
  await campo.fill(v || texto);
  await campo.dispatchEvent('change');
  await dlg.page().waitForTimeout(300);
}
const ok = (cond, msg) => { passos++; if (cond) console.log('  ✓ ' + msg); else { falhas++; console.log('  ✗ ' + msg); } };

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, acceptDownloads: true, locale: 'pt-PT', timezoneId: 'Europe/Lisbon' });
const page = await ctx.newPage();
page.on('pageerror', (e) => erros.push('erro na página: ' + e.message));
page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|fonts\.g/.test(m.text())) erros.push('consola: ' + m.text()); });
page.on('dialog', (d) => d.dismiss());
const txt = (sel) => page.locator(sel).first().innerText();
const ir = async (h) => { await page.evaluate((x) => { location.hash = x; }, h); await page.waitForTimeout(250); };

try {
  console.log('Página: ' + base);
  await page.goto(base);
  await page.waitForURL(/apresentacao\.html/, { timeout: 15000 }).catch(() => {});
  ok(/apresentacao\.html/.test(page.url()) && (await page.locator('h1').count()) === 1, 'sem sessão, ao abrir o site aparece a apresentação do sistema');
  ok((await page.locator('header a[href="index.html#entrar"]').count()) === 1, 'a apresentação tem «Entrar» no cabeçalho');
  await Promise.all([page.waitForURL(/#entrar/), page.locator('header a[href="index.html#entrar"]').first().click()]);
  await page.waitForSelector('#fcentrar', { timeout: 20000 }).catch(async () => console.log('    (diagnóstico) ' + page.url() + ' · ' + (await page.locator('#vtitle').innerText().catch(() => '?')) + ' · ' + (await page.evaluate(() => document.body.className))));
  ok((await txt('#vtitle')).includes('Bem-vindo') && (await page.locator('#fcentrar').count()) === 1 && (await page.locator('#side:visible').count()) === 0, '«Entrar» na apresentação abre a página de entrada (entrar, criar conta), sem os menus');
  ok((await page.locator('a[href="apresentacao.html"]').count()) >= 1, 'a entrada liga de volta à apresentação');
  await page.evaluate(() => { location.hash = 'criar'; }); await page.waitForTimeout(300);
  ok((await page.locator('#fccriar').count()) === 1, '«Criar conta» na apresentação abre o formulário de criar conta');
  await Promise.all([page.waitForURL(/demo=1/), page.getByRole('button', { name: 'Ver a demonstração' }).click()]);
  await page.waitForFunction(() => { const t = document.querySelector('#vtitle'); return t && t.textContent.includes('Painel') && window.AG && AG.L('sub').length >= 4 && AG.L('atv').length >= 10; }, null, { timeout: 20000 });
  ok(/demonstração/i.test(await txt('#banner')) && (await page.locator('#avatar:visible').count()) === 0 && (await page.locator('.demo-x:visible').count()) === 1, 'a demonstração abre a unidade de demonstração, avisa e não mostra sessão iniciada no cabeçalho');
  // o estado de produção desenha-se depois dos dados: se ainda não apareceu, volta a desenhar o painel e espera outra vez
  const temFrutos = () => page.waitForFunction(() => { const t = (document.querySelector('.crops') || {}).innerText || ''; return /Ameixa/.test(t) && /Pera/.test(t); }, null, { timeout: 15000 }).then(() => true).catch(() => false);
  if (!(await temFrutos())) { await page.evaluate(() => AG.render()); await temFrutos(); }
  ok((await page.locator('.hero').count()) === 0 && /Ameixa/.test(await txt('.crops')) && /Pera/.test(await txt('.crops')), 'painel sem resultados da campanha e com os nomes dos frutos no estado de produção');
  ok((await page.locator('.al').count()) >= 3, 'painel mostra alertas automáticos');
  await page.screenshot({ path: join(out, '1-painel.png'), fullPage: true });

  await ir('#rentabilidade');
  ok((await page.locator('table').filter({ hasText: 'Pomar Norte' }).count()) > 0, 'rentabilidade lista as subparcelas');
  ok((await page.locator('h2', { hasText: 'Previsto e real' }).count()) === 1, 'mostra previsto e real');
  await page.selectOption('#reparticao', 'area');
  await page.waitForTimeout(300);
  ok((await page.locator('.legend').count()) === 1, 'repartir custos gerais por área recalcula a página');
  await page.screenshot({ path: join(out, '2-rentabilidade.png'), fullPage: true });

  await ir('#atividades');
  await page.getByRole('button', { name: '+ Pulverização' }).click();
  const dlg = page.locator('#dlg');
  const descartar = async () => { const c = page.locator('.conf-w button[data-r="1"]'); if (await c.isVisible().catch(() => false)) { await c.click(); await page.waitForTimeout(200); } };
  await marcarSub(dlg, 'Pomar Sul');
  ok((await dlg.locator('.abas [data-aba]').allInnerTexts()).join('|').replace(/\n/g, '').includes('Produtos'), 'o formulário tem separadores (Produtos, Mão de obra, Equipamentos, Serviços, Anexos)');
  await dlg.locator('.abas [data-aba="produtos"]').click();
  await dlg.getByRole('button', { name: '+ Produto' }).click();
  await escolherProduto(dlg, 'Inseticida X');
  await dlg.locator('.lp .lp-q').first().fill('1');
  await page.waitForTimeout(200);
  ok((await dlg.locator('#warnbox').innerText()).includes('acima do máximo'), 'avisa dose acima do máximo ao escrever');
  await dlg.locator('.lp .lp-q').first().fill('0.3');
  ok((await dlg.locator('.lp .lp-dose').first().inputValue()) !== '', 'a dosagem por hectare acompanha a quantidade');
  await dlg.locator('.abas [data-aba="registo"]').click();
  await dlg.locator('input[name="vento"]').fill('6');
  await dlg.locator('.abas [data-aba="serv"]').click();
  await dlg.locator('[data-act="le-add"][data-le="serv"]').click();
  await dlg.locator('.le[data-le="serv"] .le-l input[data-c="nome"]').first().fill('Pulverização com atomizador');
  await dlg.locator('.le[data-le="serv"] .le-l input[data-c="custo"]').first().fill('50');
  await dlg.locator('.le[data-le="serv"] .le-l input[data-c="iva"]').first().fill('23');
  await dlg.locator('.abas [data-aba="equip"]').click();
  await dlg.locator('input[name="cal_bicos"]').fill('10');
  await dlg.locator('input[name="cal_debito"]').fill('1.2');
  await dlg.locator('input[name="cal_largura"]').fill('4');
  await dlg.locator('input[name="cal_vel"]').fill('6');
  await page.waitForTimeout(150);
  ok((await dlg.locator('#cal-res').innerText()).includes('300 L/ha'), 'a calibração do pulverizador calcula o volume de calda (10 bicos × 1,2 L/min, 4 m, 6 km/h → 300 L/ha)');
  await dlg.locator('.abas [data-aba="registo"]').click();
  await page.waitForTimeout(200);
  ok(!(await dlg.locator('#warnbox').innerText()).includes('acima do máximo'), 'o aviso desaparece com a dose certa');
  ok((await dlg.locator('#calcbox').innerText()).includes('IS 14 dias'), 'mostra o intervalo de segurança e a data de colheita');
  const stIns = () => page.evaluate(() => C.stock(AG.S())['ex-p2'].stock), stIns0 = await stIns();
  await dlg.getByRole('button', { name: 'Guardar', exact: true }).click();
  await page.waitForTimeout(300);
  const ultPulv = await page.evaluate(() => AG.L('atv').filter((a) => a.tipo === 'pulverizacao').sort((x, y) => String(y.atualizado).localeCompare(String(x.atualizado)))[0]);
  ok(ultPulv && ultPulv.servico === 50 && (ultPulv.serv || []).length === 1 && ultPulv.cal_bicos === 10, 'grava as linhas de serviços (custo s/ IVA no custo) e a calibração');
  await ir('#stock');
  { const st = await stIns(), t = await page.locator('tr', { hasText: 'Inseticida X' }).first().innerText(); ok(Math.abs(stIns0 - st - 0.3) < 1e-6 && new RegExp(String(Math.round(st * 100) / 100).replace('.', '[,.]') + '\\s*L').test(t), 'o stock desceu 0,3 L com a aplicação (' + stIns0 + ' → ' + st + ' L)'); }

  await ir('#alertas');
  ok((await page.locator('.al', { hasText: 'Inseticida X' }).count()) >= 1, 'o novo tratamento cria um alerta de intervalo de segurança');

  // Catálogo SIFITO: procurar, ver os usos e adicionar aos produtos.
  await ir('#sifito');
  await page.waitForSelector('#sif-q', { timeout: 15000 });
  ok((await page.locator('#vsub').innerText()).includes('usos autorizados'), 'o catálogo SIFITO carrega');
  await page.fill('#sif-q', '2382');
  await page.waitForTimeout(500);
  ok((await page.locator('#view tbody tr').count()) === 1, 'procura um produto pelo n.º de autorização');
  await page.getByRole('button', { name: 'Usos' }).first().click();
  await page.waitForSelector('#sif-det table', { timeout: 10000 });
  ok((await page.locator('#sif-det tbody tr').count()) > 3, 'mostra os usos autorizados do produto');
  ok(/Autorizado|Pode ser aplicado|Não pode/.test(await page.locator('#view tbody tr', { hasText: 'ficha' }).first().innerText()), 'mostra a situação do produto (venda e aplicação)');
  await page.fill('#sif-q', '');
  await page.locator('#sif-data').fill('2099-01-01'); await page.locator('#sif-data').dispatchEvent('change');
  await page.waitForTimeout(400);
  await page.selectOption('#sif-est', 'proibido');
  await page.waitForTimeout(400);
  const nProib = await page.locator('#view tbody tr', { hasText: 'ficha' }).count();
  ok(nProib > 0 && /Não pode ser aplicado nem vendido/.test(await page.locator('#view tbody tr', { hasText: 'ficha' }).first().innerText()), 'filtro por data e situação: em 2099 os produtos estão proibidos');
  await page.selectOption('#sif-est', ''); await page.locator('#sif-data').fill(''); await page.locator('#sif-data').dispatchEvent('change');
  await page.fill('#sif-q', '2382'); await page.waitForTimeout(500);
  await page.getByRole('button', { name: /Abrir ficha|Atualizar ficha/ }).first().click();
  await page.waitForTimeout(500);
  await page.screenshot({ path: join(out, '4-sifito.png'), fullPage: true });
  await ir('#stock');
  ok((await page.locator('tr', { hasText: 'oxifluorfena' }).count()) >= 1, 'o produto do SIFITO entra nos produtos com a substância ativa');
  await ir('#atividades');
  await page.getByRole('button', { name: '+ Pulverização' }).click();
  await marcarSub(dlg, 'Pomar Sul');
  await dlg.locator('.abas [data-aba="produtos"]').click();
  await dlg.getByRole('button', { name: '+ Produto' }).click();
  await escolherProduto(dlg, (await page.locator('#lp-dl option').evaluateAll((os) => os.map((o) => o.value + '|' + o.label))).find((v) => /2382/.test(v) && /Os meus produtos/.test(v)).split('|')[0]);
  await dlg.locator('.lp .lp-q').first().fill('1');
  await page.waitForTimeout(1500);
  const avisos = await dlg.locator('#warnbox').innerText();
  ok(/Ameixeira: Dose de 1,25 L\/ha acima da maior autorizada/.test(avisos), 'verifica a dose contra o SIFITO para a cultura da subparcela');
  ok((await dlg.locator('#calcbox').innerText()).includes('(SIFITO)'), 'mostra os alvos autorizados nessa cultura');
  // Como no Wisecrop: um produto escolhido diretamente do catálogo SIFITO mostra o titular, o n.º AV/APV e os usos autorizados.
  await dlg.getByRole('button', { name: '+ Produto' }).click();
  const outro = (await page.locator('#lp-dl option').evaluateAll((os) => os.map((o) => o.value + '|' + o.label))).find((v) => /SIFITO/.test(v) && /FENFEN/.test(v));
  ok(!!outro, 'a lista de produtos inclui o catálogo SIFITO completo');
  await escolherProduto(dlg, outro.split('|')[0], 1);
  await page.waitForSelector('#lprods .lp:nth-child(2) .lp-usos', { timeout: 10000 });
  const lp2 = dlg.locator('#lprods .lp').nth(1);
  ok((await lp2.locator('.lp-t').first().innerText()).includes('AV'), 'mostra titular, n.º de autorização e data limite');
  ok((await lp2.locator('.lp-usos tbody tr').count()) >= 1 && (await lp2.locator('.lp-usos a[data-c="mot"]').count()) > 3, 'mostra os usos autorizados na cultura da subparcela, com os motivos juntos');
  await lp2.locator('.lp-usos a[data-c="mot"]').first().click();
  ok((await lp2.locator('.lp-mot').inputValue()) !== '', 'tocar num motivo preenche o motivo');
  const conc = lp2.locator('.lp-usos a[data-c="conc"], .lp-usos a[data-c="dose"]').first();
  if (await conc.count()) { await conc.click(); ok(Number(await lp2.locator('.lp-q').inputValue()) > 0 || Number(await lp2.locator('.lp-dose').inputValue()) > 0, 'tocar numa dose recomendada preenche a dosagem'); }
  await lp2.locator('.lp-dose').fill('999');
  await page.waitForTimeout(200);
  ok(await lp2.locator('.lp-dose').evaluate((e) => e.classList.contains('lp-fora')), 'a dosagem fora do recomendado fica a laranja');
  await lp2.scrollIntoViewIfNeeded();
  await dlg.screenshot({ path: join(out, '4b-pulverizacao-produto.png') });
  await dlg.getByRole('button', { name: 'Cancelar' }).click(); await descartar();
  // Observação com os separadores Planta e Pragas, doenças e auxiliares (como no Wisecrop).
  await page.getByRole('button', { name: '+ Observação' }).click();
  const abasObs = (await dlg.locator('.abas [data-aba]').evaluateAll((bs) => bs.map((b) => b.dataset.aba))).join(',');
  ok(abasObs === 'registo,planta,pragas,mao,equip,local,anexos', 'a observação tem os separadores Planta, Pragas, Mão de obra, Equipamentos, Localização e Anexos');
  await marcarSub(dlg, 'Pomar Sul');
  await dlg.locator('.abas [data-aba="planta"]').click();
  await dlg.locator('input[name="estado_pct"]').fill('60');
  await dlg.locator('select[name="carencia"]').selectOption('Boro (B)');
  await dlg.locator('.abas [data-aba="pragas"]').click();
  await dlg.locator('[data-act="le-add"][data-le="pragas"]').click();
  await dlg.locator('.le[data-le="pragas"] input[data-c="nome"]').first().fill('Psila-da-pereira');
  await dlg.locator('.le[data-le="pragas"] select[data-c="nivel"]').first().selectOption('2 – médio');
  await dlg.locator('.abas [data-aba="local"]').click();
  await dlg.locator('input[name="geo_lat"]').fill('39.4012');
  await dlg.locator('input[name="geo_lon"]').fill('-9.1345');
  await dlg.getByRole('button', { name: 'Guardar', exact: true }).click();
  await page.waitForTimeout(300);
  const obs = await page.evaluate(() => AG.L('atv').filter((a) => a.tipo === 'observacao').sort((x, y) => String(y.atualizado).localeCompare(String(x.atualizado)))[0]);
  ok(obs && obs.carencia === 'Boro (B)' && obs.estado_pct === 60 && obs.pragas && obs.pragas[0].nome === 'Psila-da-pereira' && obs.geo_lat === 39.4012, 'grava a planta, as pragas por linha e a localização da observação');
  // Análise: os parâmetros mudam com o tipo (solo, água, foliar, seiva, resíduos, fruto).
  await page.getByRole('button', { name: '+ Análise' }).click();
  ok((await dlg.locator('input[name="an_ph_h2o"]').count()) === 1, 'a análise de solo tem os parâmetros do Wisecrop (pH, MO, P₂O₅, K₂O, CTC…)');
  await dlg.locator('select[name="tipo_analise"]').selectOption('Água');
  await page.waitForTimeout(150);
  ok((await dlg.locator('input[name="an_sodium_adsorption_ratio"]').count()) === 1 && (await dlg.locator('input[name="an_ph_h2o"]').count()) === 0, 'a análise de água mostra os seus parâmetros (SAR, bicarbonatos…)');
  await dlg.getByRole('button', { name: 'Cancelar' }).click(); await descartar();

  // Relatórios em PDF, Excel e CSV.
  await ir('#relatorios');
  ok((await page.locator('.chip').count()) >= 12, 'lista os relatórios');
  ok((await page.locator('section.card h2').filter({ hasText: /^Por subparcela$/ }).count()) === 1, 'mostra os lucros e prejuízos no ecrã');
  const baixar = async (nome) => { const [d] = await Promise.all([page.waitForEvent('download', { timeout: 30000 }), page.getByRole('button', { name: nome, exact: true }).first().click()]); const f = join(out, d.suggestedFilename()); await d.saveAs(f); return { nome: d.suggestedFilename(), b: await readFile(f) }; };
  const pdf = await baixar('PDF');
  ok(/\.pdf$/.test(pdf.nome) && pdf.b.subarray(0, 5).toString() === '%PDF-' && pdf.b.length > 5000, 'gera o PDF dos lucros e prejuízos (' + pdf.nome + ', ' + pdf.b.length + ' bytes)');
  const xl = await baixar('Excel');
  ok(/\.xlsx$/.test(xl.nome) && xl.b[0] === 0x50 && xl.b[1] === 0x4b, 'gera o Excel (' + xl.nome + ')');
  await page.getByRole('button', { name: 'Caderno de campo (tratamentos fitossanitários)' }).click();
  await page.waitForTimeout(300);
  const pdf2 = await baixar('PDF');
  ok(/Caderno de campo/.test(pdf2.nome), 'gera o caderno de campo em PDF (' + pdf2.nome + ')');
  await page.getByRole('button', { name: 'Lucros e prejuízos', exact: true }).click(); await page.waitForTimeout(300);
  await page.locator('[data-act="rel-abrir"]').click(); await page.waitForTimeout(300);
  ok((await page.locator('.relf legend', { hasText: /^Parcelas/ }).count()) === 1 && (await page.locator('.relf legend', { hasText: 'Subparcelas' }).count()) === 1 && (await page.locator('.relf legend', { hasText: 'Culturas' }).count()) === 1, 'o relatório tem filtros por parcela, cultura e subparcela');
  const resAntes = await page.locator('.kpi').first().innerText();
  await page.locator('.relf input[data-k="sub"]').first().check(); await page.waitForTimeout(400);
  ok(/Subparcelas:/.test(await page.locator('#view').innerText()) && (await page.locator('.kpi').first().innerText()) !== resAntes, 'filtrar por subparcela muda o relatório e o subtítulo');
  const pdf3 = await baixar('PDF');
  ok(pdf3.b.subarray(0, 5).toString() === '%PDF-', 'gera o PDF filtrado por subparcela');
  const nSec = await page.locator('#view section.card').count();
  await page.locator('.relf input[data-relf="sec"]').first().uncheck(); await page.waitForTimeout(400);
  ok((await page.locator('#view section.card').count()) === nSec - 1, 'escolher as secções a incluir');
  await page.locator('.relf input[data-relf="sec"]').first().check(); await page.waitForTimeout(300);
  await page.locator('[data-act="rel-limpar"]').click(); await page.waitForTimeout(300);
  await ir('#rega');
  ok((await page.locator('#navlinks a[href="#relatorios"], #navlinks a[href="#ficheiros"]').count()) === 0, 'o menu lateral não tem Relatórios nem Ficheiros');
  await page.locator('#tools [data-act="tool-relm"]').click(); await page.waitForTimeout(400);
  ok((await page.locator('.rm-w #rm-ver').count()) === 1 && /Rega/.test(await page.locator('#rm-ver optgroup').first().getAttribute('label')) && (await page.locator('#rm-ver optgroup').first().locator('option').count()) >= 2, 'o ícone «Relatório» abre «Requisitar relatório» com as versões desse menu');
  ok(/Filtro/.test(await page.locator('.rm').innerText()) && /Formatação/.test(await page.locator('.rm').innerText()) && /Partilhar/.test(await page.locator('.rm').innerText()) && (await page.locator('.rm-dt button').count()) >= 6 && (await page.locator('.rm-pe button').count()) === 4, 'a janela tem Filtro, Data, Formatação, Partilhar e os botões Cancelar, Pré-visualizar, E-mail e Requisitar');
  await page.locator('.rm-dt button', { hasText: 'Personalizar' }).click(); await page.waitForTimeout(200);
  ok((await page.locator('#rm-de').count()) === 1, 'Personalizar mostra as datas de início e fim');
  await page.locator('.rm-fmt button', { hasText: 'Excel' }).click(); await page.waitForTimeout(200);
  const [dlRM] = await Promise.all([page.waitForEvent('download', { timeout: 15000 }), page.locator('[data-act="rm-pedir"]').click()]);
  ok(/\.xlsx$/.test(dlRM.suggestedFilename()), 'Requisitar gera o ficheiro no formato escolhido');
  await page.locator('.rm-fmt button', { hasText: 'PDF' }).click(); await page.waitForTimeout(100);
  await page.locator('.rm-pe [data-act="rm-fechar"]').click(); await page.waitForTimeout(200);
  ok((await page.locator('.rm-w').count()) === 0, 'Cancelar fecha a janela');
  await ir('#rega');
  await page.locator('#tools [data-act="tool-anx"]').click(); await page.waitForTimeout(400);
  ok(page.url().endsWith('#ficheiros') && /Anexos · Rega/.test(await page.locator('#vtitle').innerText()), 'o ícone «Anexos» abre os anexos desse menu');
  await page.evaluate(() => AG.ACTS['rel-grupo']({ dataset: { g: '' } }));  await page.waitForTimeout(300);
  await page.screenshot({ path: join(out, '5-relatorios.png'), fullPage: true });

  await ir('#rega');
  ok((await page.locator('td', { hasText: 'Setor 1' }).count()) >= 1, 'mostra os setores de rega');
  ok((await page.locator('h2', { hasText: 'Água por subparcela' }).count()) === 1, 'mostra a água aplicada por subparcela');
  ok((await page.locator('#rega-csv').count()) === 0 && (await page.locator('[data-act="rega-novo"]').count()) === 0, 'o menu Rega não tem configurações (passaram para Definições › Rega)');
  await ir('#cfgrega');
  ok((await page.locator('td', { hasText: 'Setor 1' }).count()) >= 1 && (await page.locator('.box', { hasText: 'Ligação ao RegaDR' }).count()) === 1 && (await page.locator('td', { hasText: 'Contador geral do furo' }).count()) === 1, 'Definições › Rega tem os setores, os contadores e a ligação ao RegaDR');
  // Pedido de 18-12 13h: menus como no programa de referência.
  {
    const menu = await page.evaluate(() => AGDR.MENU.map((m) => m[0] + ':' + m[2].join(',')).join('|'));
    ok(!/(^|\|)catalogos:/.test(menu) && /definicoes:[^|]*catalogos,sifito/.test(menu), 'Catálogos só aparecem nas Definições');
    await ir('#atividades'); await page.getByRole('button', { name: '+ Operação cultural' }).click(); await page.waitForTimeout(300);
    const d = page.locator('#dlg');
    ok((await d.locator('#subsel').isVisible()) === false && (await d.locator('.msel-campo').count()) >= 2, 'subparcelas e zonas homogéneas em listas suspensas (fechadas ao abrir)');
    await d.locator('.msel', { has: page.locator('.msel-zonas') }).locator('.msel-campo').click();
    await d.locator('.msel-zonas label').first().locator('input').check(); await d.locator('.msel-ok').first().click(); await page.waitForTimeout(500);
    ok((await d.locator('#subsel input:checked').count()) >= 1 && (await d.locator('.msel-chip').count()) >= 2, 'escolher uma zona marca as suas subparcelas e mostra etiquetas');
    await d.locator('.msel-chip .msel-x').last().click(); await page.waitForTimeout(450);
    const n1 = await d.locator('#subsel input:checked').count();
    await d.locator('.abas [data-aba="mao"]').click();
    await d.locator('[data-act="add-ln"][data-l="trab"]').click(); await page.waitForTimeout(300);
    const lt = d.locator('.lt').last();
    await lt.locator('.msel-campo').click(); await lt.locator('.lt-trab label').nth(0).locator('input').check(); await lt.locator('.lt-trab label').nth(1).locator('input').check(); await lt.locator('.msel-ok').click();
    await lt.locator('.lt-dias').fill('2'); await lt.locator('.lt-pausa').fill('1');
    await lt.locator('.lt-seg [data-ch="un"]').click(); await lt.locator('.lt-chv').fill('10'); await page.waitForTimeout(300);
    ok(/2 trabalhadores · 28,0 h · 280/.test(await lt.locator('.lt-res').innerText()), 'linha de mão de obra: vários trabalhadores, dias, pausa e custo por hora único (' + (await lt.locator('.lt-res').innerText()) + ')');
    await d.locator('.abas [data-aba="registo"]').click();
    await d.locator('[name="operacao"]').selectOption('__novo__'); await page.waitForTimeout(200);
    await d.locator('.ln-box input').fill('Teste mão de obra'); await d.locator('.ln-box [data-ln="ok"]').click(); await page.waitForTimeout(400);
    ok((await d.locator('[name="operacao"]').inputValue()) === 'Teste mão de obra', 'nova operação escolhida na lista');
    ok(await page.evaluate(() => AG.L('oper').some((o) => o.nome === 'Teste mão de obra' && o.tipo === 'Operação geral')), '«criar nova operação» fica nas operações da unidade');
    await d.locator('footer button[type="submit"]').click(); await page.waitForTimeout(700);
    const a = await page.evaluate(() => AG.L('atv').find((x) => x.operacao === 'Teste mão de obra'));
    ok(a && a.subs.length === n1 && a.trab.length === 2 && a.trab.every((l) => l.h === 14 && l.ch === 10 && l.g === a.trab[0].g), 'grava uma linha por trabalhador com as horas, o custo e o grupo da linha');
    await page.evaluate((id) => AG.abrirAtv(AG.ST.data.atv.get(id)), a.id); await page.waitForTimeout(400);
    ok((await d.locator('.lt').count()) === 1 && (await d.locator('.lt .lt-trab input:checked').count()) === 2, 'ao reabrir, os trabalhadores voltam à mesma linha');
    await d.locator('footer [data-act="fechar"]').first().click(); await page.waitForTimeout(200);
    await page.evaluate((id) => AG.apagar('atv', id), a.id);
    await ir('#recursos'); await page.waitForTimeout(300);
    ok((await page.locator('.mo-abas button').allInnerTexts()).join('|') === 'Trabalhadores|Operações|Justificações|Equipamentos|Colheita|Configurações', 'Definições › Mão de obra com os mesmos separadores');
    await page.locator('.mo-abas [data-aba="cfg"]').click(); await page.waitForTimeout(300);
    ok((await page.locator('#fmocfg [name="mo_horas_dia"]').count()) === 1 && (await page.locator('#fmocfg [name="mo_sobrepor"]').count()) === 1, 'configurações da mão de obra (horário, pausa, extras, sobreposição)');
    await page.locator('.mo-abas [data-aba="trab"]').click(); await page.waitForTimeout(200);
    await ir('#vendas'); await page.waitForTimeout(300);
    const nv = page.locator('[data-act="new"][data-col="venda"]:visible').first();
    if (await nv.count()) { await nv.click(); await page.waitForTimeout(300); ok((await d.locator('footer #sw-exp').count()) === 1, 'as vendas também têm «Incluir no relatório»'); await d.locator('footer [data-act="fechar"]').first().click(); await page.waitForTimeout(200); await descartar(); }
    const custoSab = await page.evaluate(() => { const ix = C.index(AG.S()); return [C.custoAtv({ data: '2026-12-19', trab: [{ t: 'x', h: 10, ch: 10 }] }, ix, {}, { mo_extra_sab: 50 }).mo, C.custoAtv({ data: '2026-12-18', trab: [{ t: 'x', h: 10, ch: 10 }] }, ix, {}, { mo_extra_sab: 50 }).mo]; });
    ok(custoSab[0] === 150 && custoSab[1] === 100, 'horas ao sábado pagam o extra definido');

    await ir('#atividades'); await page.waitForTimeout(300);
    await page.evaluate(() => window.scrollTo(0, 3000)); await page.waitForTimeout(200);
    ok(await page.evaluate(() => Math.abs(document.querySelector('.topbar').getBoundingClientRect().top) < 1 && document.querySelector('.subbar').getBoundingClientRect().top > 40), 'o cabeçalho fica no ecrã ao fazer scroll');
    // uma extensão do navegador que solta os <header> do cimo não pode levar a barra de cima
    const solta = await page.addStyleTag({ content: 'header{position:relative!important}' }); await page.waitForTimeout(100);
    ok(await page.evaluate(() => { const c = document.querySelector('.topbar').getBoundingClientRect(), s = document.querySelector('.subbar').getBoundingClientRect(); return window.scrollY > 100 && Math.abs(c.top) < 1 && Math.abs(s.top - c.bottom) < 1; }), 'a barra de cima fica no sítio mesmo com uma extensão que solta os cabeçalhos');
    await solta.evaluate((e) => e.remove());
    await page.evaluate(() => window.scrollTo(0, 0));
    const nReg = await page.evaluate(() => AG.L('atv').length);
    ok((await page.locator('#view table.reg tbody tr').count()) === Math.min(10, nReg) && (await page.locator('#atv-por option').allInnerTexts()).join(',') === '10,25,50,100', 'as listas mostram 10 registos, com escolha de 25, 50 ou 100');
    await page.selectOption('#atv-por', '25'); await page.waitForTimeout(300);
    ok((await page.locator('#view table.reg tbody tr').count()) === Math.min(25, nReg), 'mudar para 25 mostra mais registos');
    await page.selectOption('#atv-por', '10'); await page.waitForTimeout(200);
    await ir('#fertilizacao'); await page.waitForTimeout(400);
    ok((await page.locator('.rel-reg td.ac .bdet').count()) >= 1 && (await page.locator('.rel-reg .tag').count()) >= 1, 'Fertilizações e fertirregas com ⋮, «Detalhes», ícone do tipo e subparcelas em etiquetas');
    await ir('#fitossanidade'); await page.waitForTimeout(400);
    ok((await page.locator('h2', { hasText: 'Tratamentos registados' }).count()) === 1 && (await page.locator('.rel-reg td.ac').count()) >= 1, 'Fitossanidade lista os tratamentos registados com «Detalhes»');
    await ir('#painel'); await page.waitForTimeout(400);
    const abertos = () => page.evaluate(() => [...document.querySelectorAll('#navlinks .subm')].filter((x) => !x.hidden).map((x) => x.parentElement.querySelector('.top-l').dataset.sec).join(','));
    const a0 = await abertos();
    await page.locator('#navlinks a.top-l[data-sec="custos"]').click(); await page.waitForTimeout(500); const a1 = await abertos();
    await page.locator('#navlinks a.top-l[data-sec="atividades"]').click(); await page.waitForTimeout(500); const a2 = await abertos();
    ok(a0 === '' && a1 === 'custos' && a2 === 'atividades', 'menu lateral: só o menu aberto mostra os submenus (' + [a0, a1, a2].join(' / ') + ')');
    await ir('#maodeobra'); await page.waitForTimeout(500);
    ok((await page.locator('.mo-tabs button').count()) === 4 && /Total/.test(await page.locator('.mo-painel').innerText()), 'Mão de obra: horas por trabalhadores, subparcelas, operações e equipamentos, com média e total');
    ok((await page.locator('h2', { hasText: 'Histórico' }).count()) === 1 && (await page.locator('#view td.ac .bdet').count()) >= 1 && /Divisão por área/.test(await page.locator('#view').innerText()), 'histórico de tarefas com as horas repartidas pelas subparcelas');
    await page.locator('[data-act="mo-hist"][data-v="dias"]').click(); await page.waitForTimeout(400);
    const temDias = /Horas extra/.test(await page.locator('#view').innerText());
    ok(temDias && (await page.locator('[data-act="mo-val"]').count()) === 0 && (await page.locator('[data-ui="novotrab"]').count()) === 1, 'dias de trabalho com pausa, falta, horas extra, fim de semana e banco de horas, sem validação; botão «Novo registo de trabalho»');
    await page.locator('[data-ui="novotrab"]').click(); await page.locator('#menutrab [data-tipo="colheita"]').click(); await page.waitForTimeout(500);
    ok((await page.locator('#dlg[open] button[data-aba="mao"].on').count()) === 1, 'o registo de trabalho abre o registo do caderno de campo no separador «Mão de obra»');
    await page.locator('#dlg[open] [data-act="fechar"]').first().click(); await page.waitForTimeout(200);
    await page.locator('[data-act="mo-hist"][data-v="tarefas"]').click(); await page.waitForTimeout(200);
    // com muitos registos só se escrevem as linhas da página aberta: a lista abre depressa e as outras aparecem ao mudar de página
    const lz = await page.evaluate(async () => {
      const D = AG.ST.data.atv, t = [...AG.ST.data.trab.keys()][0], espera = () => new Promise((r) => setTimeout(r, 150)); for (let i = 0; i < 40; i++) D.set('lz' + i, { id: 'lz' + i, tipo: 'operacao', operacao: 'Teste das páginas', data: '2001-01-0' + (1 + i % 9), subs: [], trab: [{ t, h: 1 }], maq: [], prods: [] });
      AG.render(); await espera(); const linhas = () => [...document.querySelectorAll('table[data-lz="mo-tarefas"] tbody tr:not(.tot)')], ids = () => linhas().map((r) => r.dataset.id + '|' + r.innerText), a = ids(), txt = document.querySelector('.pag-nav').innerText;
      document.querySelector('.pag-nav [data-d="1"]').click(); await espera(); const b = ids(), det = linhas()[0].querySelectorAll('.bdet').length;
      for (let i = 0; i < 40; i++) D.delete('lz' + i); AG.render(); return { a: a.length, b: b.length, outros: b.every((x) => !a.includes(x)), n: Number((txt.match(/de (\d+)/) || [])[1]), det };
    });
    ok(lz.a === 10 && lz.b === 10 && lz.outros && lz.n >= 40 && lz.det === 1, 'histórico de horas com muitos registos: escreve só as 10 linhas à vista e muda de página (' + JSON.stringify(lz) + ')');
    await ir('#cfgrega'); await page.waitForTimeout(400);
  }
  ok((await page.locator('#rega-csv').count()) === 0 && !(await page.locator('#view').innerText()).includes('Agrónic'), 'Definições › Rega só liga o RegaDR (sem outros sistemas nem importação de rega)');
  await ir('#fitossanidade');
  ok((await page.locator('h2', { hasText: 'Pode colher hoje?' }).count()) === 1, 'mostra o ecrã de fitossanidade');
  await ir('#entidades');
  ok((await page.locator('td', { hasText: 'Central Fruteira' }).count()) >= 1, 'mostra clientes e fornecedores');
  await ir('#definicoes');
  ok((await page.locator('#basedados input[name="url"], #basedados input[name="email"]').count()) === 0, 'na demonstração não mostra a conta nem a ligação à base de dados');
  ok(await page.evaluate(() => !/#conta"|#admin"|#importados"|#dados"/.test(document.querySelector('nav.side').innerHTML)), 'na demonstração o menu não mostra a conta, a administração nem as cópias');

  await ir('#tarefas');
  await page.getByRole('button', { name: 'Feita' }).first().click();
  await page.waitForTimeout(300);
  ok((await page.locator('tbody tr', { hasText: 'Verificar armadilhas' }).count()) === 2, 'tarefa recorrente volta a aparecer na data seguinte');

  await ir('#dados');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Caderno de campo (tratamentos)' }).click()]);
  ok(/caderno-de-campo/.test(dl.suggestedFilename()), 'exporta o caderno de campo em CSV (' + dl.suggestedFilename() + ')');
  const [dl2] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Entradas e saídas de dinheiro' }).click()]);
  ok(/transacoes/.test(dl2.suggestedFilename()), 'exporta as entradas e saídas de dinheiro');
  // A extração vai comprimida (.json.gz), como as extrações grandes do Wisecrop.
  const gz = join(out, 'wisecrop-exemplo.json.gz');
  await writeFile(gz, gzipSync(await readFile(join(raiz, 'tests', 'fixtures', 'wisecrop-exemplo.json'))));
  await page.setInputFiles('#impfile', gz);
  await page.getByRole('button', { name: /Importar \d+ registos/ }).click();
  await page.getByRole('button', { name: /Importação concluída/ }).waitFor({ timeout: 15000 });
  await ir('#exploracao');
  ok((await page.locator('td', { hasText: 'Pereiras B' }).count()) === 1, 'importa subparcelas da extração do Wisecrop');

  await page.reload();
  await page.waitForSelector('#vtitle');
  await ir('#exploracao');
  await page.waitForFunction(() => window.AG && AG.L('sub').length >= 4, null, { timeout: 15000 }).catch(() => {});
  ok((await page.locator('td', { hasText: 'Pereiras B' }).count()) === 0 && (await page.evaluate(() => AG.L('sub').some((s) => s.id === 'ex-s1' && s.cultura === 'Pereira'))), 'na demonstração, atualizar a página apaga as alterações e repõe a unidade de demonstração (culturas com o nome da planta)');

  // análise da imagem aérea (o serviço da DGT é simulado: sem rede no teste)
  await page.evaluate(() => { AG.abrirForm('sub', Object.assign({}, AG.L('sub')[0], { geo: JSON.stringify({ type: 'Polygon', coordinates: [[[-9.16, 39.32], [-9.159, 39.32], [-9.159, 39.321], [-9.16, 39.321], [-9.16, 39.32]]] }) })); });
  await page.waitForSelector('#des-mapa.leaflet-container', { timeout: 15000 }).catch(() => {}); await page.waitForTimeout(300);
  await page.evaluate(() => { AGDR.satAnalisar = async (a) => { const cv = document.createElement('canvas'); cv.width = 60; cv.height = 40; return { entrelinha: 3.5, dist: 1.5, n_linhas: 12, comp_medio: 80, comp_total: 960, plantas: 640, azimute: 10, confianca: 30, ano: 2025, res: 0.25, W: 60, H: 40, pts: a[0], img: cv, xy: () => [0, 0], linhasPx: [5, 10], t: 0 }; }; });
  await page.locator('[data-act="des-sat"]').click();
  await page.locator('[data-sat="aplicar"]').click();
  ok(await page.evaluate(() => ['entrelinha', 'dist_linha', 'n_linhas', 'comp_linha', 'plantas'].map((k) => document.querySelector('#fgen [name="' + k + '"]').value).join(' ') === '3.5 1.5 12 80 640'), 'a análise da imagem aérea preenche entrelinha, distância, n.º e comprimento das linhas e plantas');
  // ao guardar a análise, o sentido encontrado passa para as linhas do mapa
  ok(await page.evaluate(() => document.querySelector('[data-lp="sentido"]').value === '10' && document.querySelector('[data-lp="larg"]').value === '3,5'), 'o sentido e a entrelinha da imagem aérea passam para as linhas do mapa');
  await page.evaluate(() => { const d = document.querySelector('#dlg'); if (d && d.open) d.close(); });
  // abrir outra subparcela no mesmo instante em que as linhas da anterior ainda se estão a desenhar: a nova fica em branco
  await page.evaluate(() => { AG.abrirForm('sub', Object.assign({}, AG.L('sub')[0], { geo: JSON.stringify({ type: 'Polygon', coordinates: [[[-9.16, 39.32], [-9.159, 39.32], [-9.159, 39.321], [-9.16, 39.321], [-9.16, 39.32]]] }) })); });
  await page.waitForSelector('#des-mapa.leaflet-container', { timeout: 15000 }); await page.waitForTimeout(200);
  const nova = await page.evaluate(async () => {
    document.querySelector('[data-lp="linhas"]').click(); document.querySelector('[data-act="lp-melhor"]').click(); const r = document.querySelector('[data-lp="sentidoR"]'); r.value = 20; r.dispatchEvent(new Event('input', { bubbles: true }));
    AG.abrirForm('sub', {}); await new Promise((f) => requestAnimationFrame(() => requestAnimationFrame(f)));
    const v = () => ['n_linhas', 'comp_linha', 'area_ha', 'geo', 'des_linhas'].map((k) => (document.querySelector('#fgen [name="' + k + '"]') || {}).value || '').join('|'); const antes = v(); await new Promise((f) => setTimeout(f, 400)); return antes + ' / ' + v();
  });
  ok(nova === '|||| / ||||', 'uma subparcela nova nunca recebe as linhas nem o contorno da que estava aberta antes (' + nova + ')');
  // ---------- linhas, bordadura e manobras ao desenhar uma subparcela ----------
  await page.evaluate(() => AG.abrirForm('sub', {})); await page.waitForSelector('#des-mapa.leaflet-container', { timeout: 15000 }); await page.waitForTimeout(300);
  await page.locator('#des-q').fill('39.2430, -9.1030'); await page.locator('[data-act="des-procurar"]').click(); await page.waitForTimeout(400);
  await page.locator('#des-mapa').scrollIntoViewIfNeeded(); await page.waitForTimeout(150);
  const noMapa = async (x, y) => { const b = await page.locator('#des-mapa').boundingBox(); await page.mouse.click(b.x + b.width * x, b.y + b.height * y); };
  const ficha = () => page.evaluate(() => Object.fromEntries(['area_ha', 'entrelinha', 'n_linhas', 'comp_linha', 'plantas'].map((k) => [k, document.querySelector('#fgen [name="' + k + '"]').value])));
  await noMapa(0.3, 0.7); await noMapa(0.3, 0.3); await page.locator('#des-comp').fill('100'); await page.locator('#des-comp').press('Enter'); await page.waitForTimeout(100);
  ok(await page.evaluate(() => document.querySelector('#dlg').open && document.querySelector('#des-comp').value === '100'), 'o comprimento de um troço escreve-se em metros');
  await page.locator('[data-act="des-modo"][data-v="1"]').click(); await noMapa(0.55, 0.2); await page.locator('[data-act="des-modo"][data-v=""]').click(); await noMapa(0.6, 0.7);
  // o último toque pode ainda não estar desenhado quando se lê: espera até 3 s e, se falhar, mostra o que estava no ecrã
  let f0, inf0, bem0 = false; const t00 = Date.now(); do { f0 = await ficha(); inf0 = await page.locator('#des-info').innerText(); bem0 = Number(f0.area_ha) > 0 && !f0.n_linhas && /linhas de exemplo/.test(inf0); if (!bem0) { console.log('    (à espera do desenho, ' + (Date.now() - t00) + ' ms: ' + JSON.stringify(f0) + ' ' + inf0 + ')'); await page.waitForTimeout(250); } } while (!bem0 && Date.now() - t00 < 3000);
  ok(bem0, 'as linhas aparecem durante o desenho e só entram na ficha depois de indicar a entrelinha');
  await page.locator('.des-pt.fecha').click(); await page.waitForTimeout(150);
  await page.locator('[data-lp="larg"]').fill('4,5'); await page.locator('[data-lp="larg"]').press('Enter'); await page.locator('#fgen [name="dist_linha"]').fill('1.5'); await page.locator('#fgen [name="dist_linha"]').blur(); await page.waitForTimeout(150);
  const f1 = await ficha(); ok(f1.entrelinha === '4.5' && Number(f1.n_linhas) > 3 && Number(f1.comp_linha) > 10 && Math.abs(Number(f1.plantas) - Number(f1.n_linhas) * (Number(f1.comp_linha) / 1.5 + 0.5)) < Number(f1.n_linhas), 'a entrelinha preenche o n.º de linhas, o comprimento médio e as plantas (' + JSON.stringify(f1) + ')');
  await page.locator('#des-mapa').scrollIntoViewIfNeeded(); const rh = await page.locator('.des-rot .h.a').boundingBox(); await page.mouse.move(rh.x + 13, rh.y + 13); await page.mouse.down(); await page.mouse.move(rh.x + 55, rh.y + 40, { steps: 4 }); await page.mouse.up(); await page.waitForTimeout(150);
  const gr = Number(await page.locator('[data-lp="sentido"]').inputValue()); ok(gr > 15 && gr < 90 && (await page.locator('.des-rot b').innerText()) === gr + '°', 'arrastar o símbolo do centro roda as linhas (' + gr + '°)');
  await page.locator('[data-act="des-desfazer"]').click(); ok((await page.locator('[data-lp="sentido"]').inputValue()) === '0', '«Desfazer» volta atrás na rotação');
  await page.locator('[data-act="lp-manobras"]').click(); await page.waitForSelector('.lp-w[open]'); ok((await page.locator('.lp-w .lp-op').count()) === 2 && /Lâmpada[\s\S]*Botinha/.test(await page.locator('.lp-w').innerText()), 'gerar manobras pergunta se é lâmpada ou botinha');
  await page.locator('[data-lpj="sim"]').click(); await page.waitForTimeout(200);
  ok(/manobras saem da subparcela/.test(await page.locator('.des-av').innerText()), 'avisa quando a bordadura não chega para o trator dar a volta');
  await page.locator('[data-act="lp-bordK"]').click(); await page.waitForTimeout(200);
  ok(!(await page.locator('.des-av').isVisible()) && /ha, \d+ linhas, \d+ bordaduras e \d+ manobras/.test(await page.locator('#des-info').innerText()) && (await page.locator('.des-et.ini').count()) === 1 && (await page.locator('.des-et.fim').count()) === 1, 'com a bordadura certa, o percurso fica dentro da subparcela, com o início e o fim (' + (await page.locator('#des-info').innerText()) + ')');
  await page.locator('[data-act="des-cheio"]').click(); await page.waitForTimeout(150); await page.keyboard.press('Escape'); await page.waitForTimeout(150);
  ok(await page.evaluate(() => document.querySelector('#dlg').open && !document.querySelector('.des').classList.contains('cheio')), 'sair do ecrã inteiro com Esc não fecha a ficha');
  await page.locator('#fgen [name="nome"]').fill('Linhas de ensaio'); await page.evaluate(() => { const f = document.querySelector('#fgen'); f.querySelector('[name="parcela"]').selectedIndex = 1; f.querySelector('[name="cultura"]').value = 'Pereira'; }); await page.locator('#fgen button[type="submit"]').click(); await page.waitForTimeout(700);
  const lg = await page.evaluate(() => { const s = AG.L('sub').find((x) => x.nome === 'Linhas de ensaio'); return s && { l: s.linhas, g: JSON.parse(s.geo).coordinates[0].length, x: Object.keys(s).filter((k) => /leaflet|des_/.test(k)).length, n: s.n_linhas, t: AGDR.linhasTxt(s) }; });
  ok(lg && lg.l.manobra === 'lampada' && lg.l.pts.length === 4 && lg.l.n === lg.n && lg.g > 8 && lg.x === 0 && /4,5 m/.test(lg.t), 'as linhas ficam guardadas na subparcela (' + (lg && lg.t) + ')');
  await page.evaluate(() => AG.abrirForm('sub', AG.L('sub').find((x) => x.nome === 'Linhas de ensaio'))); await page.waitForSelector('#des-mapa.leaflet-container'); await page.waitForTimeout(400);
  ok((await page.locator('.des-pt:not(.meio)').count()) === 4 && (await page.locator('.des-et.ini').count()) === 1, 'ao voltar a abrir, o desenho tem os mesmos pontos, linhas e manobras');
  await page.evaluate(async () => { const d = document.querySelector('#dlg'); if (d && d.open) d.close(); await AG.apagar('sub', AG.L('sub').find((x) => x.nome === 'Linhas de ensaio').id, true); });
  // atalhos do rato e do teclado
  await page.evaluate(() => AG.abrirForm('parc', {})); await page.waitForSelector('#des-mapa.leaflet-container'); await page.waitForTimeout(300); await page.locator('#des-q').fill('39.2430, -9.1030'); await page.locator('[data-act="des-procurar"]').click(); await page.waitForTimeout(400); await page.locator('#des-mapa').scrollIntoViewIfNeeded(); await page.waitForTimeout(150);
  const rato = async (x, y) => { const b = await page.locator('#des-mapa').boundingBox(); await page.mouse.move(b.x + b.width * x, b.y + b.height * y, { steps: 3 }); await page.waitForTimeout(80); };
  await noMapa(0.3, 0.7); await rato(0.3, 0.4); await page.keyboard.press('8'); await page.keyboard.type('0'); await page.keyboard.press('Enter'); await page.waitForTimeout(100);
  await rato(0.6, 0.4); ok((await page.locator('#des-comp').inputValue()) === '80' && (await page.locator('.des-pt').count()) === 2 && (await page.locator('#des-mapa path').count()) > 1, 'escrever os metros marca o próximo troço na direção do rato, e as linhas acompanham o rato');
  await page.keyboard.press('s'); await noMapa(0.6, 0.4); await rato(0.6, 0.6); await page.keyboard.press('s'); await noMapa(0.6, 0.7); await rato(0.5, 0.5); await page.keyboard.press('c'); await page.waitForTimeout(150);
  ok((await page.locator('.des-pt.curvo').count()) === 1 && (await page.locator('.des-rot').count()) === 1 && (await page.locator('[data-act="lp-usar"]').count()) === 0, 'S muda entre reto e curvo e C fecha o contorno, também numa parcela');
  await page.evaluate(() => { const d = document.querySelector('#dlg'); if (d && d.open) d.close(); });
  // ---------- catálogos ----------
  await ir('#catalogos');
  ok((await page.locator('.itabs button').count()) === 7, 'catálogos com os 7 separadores do Wisecrop');
  ok((await page.locator('#view tr', { hasText: 'Cobre 50' }).count()) === 1, 'fitossanitários do catálogo próprio');
  await page.locator('.itabs button', { hasText: 'Fertilizantes' }).click();
  await page.waitForTimeout(200);
  await page.getByRole('button', { name: 'Novo fertilizante' }).click();
  const fp = page.locator('#fprod');
  await fp.locator('[name="nome"]').fill('Adubo teste 20-10-10');
  await fp.locator('[name="subtipo"]').fill('NPK');
  await fp.locator('.abas [data-aba="comp"]').click();
  await fp.locator('[name="n"]').fill('20'); await fp.locator('[name="p2o5"]').fill('10'); await fp.locator('[name="k2o"]').fill('10');
  await fp.locator('.abas [data-aba="doses"]').click();
  await fp.locator('[name="dose_min"]').fill('100'); await fp.locator('[name="dose_max"]').fill('200'); await fp.locator('[name="dose_un"]').selectOption('kg/ha');
  await fp.getByRole('button', { name: 'Guardar' }).click();
  await page.waitForTimeout(400);
  const linhaAdubo = await page.locator('#view tr', { hasText: 'Adubo teste' }).first().innerText();
  ok(/20/.test(linhaAdubo) && /100 - 200 kg\/ha/.test(linhaAdubo), 'ficha do fertilizante com composição e doses (' + linhaAdubo.replace(/\s+/g, ' ') + ')');
  await page.locator('.itabs button', { hasText: 'Fitossanitários' }).click();
  await page.waitForTimeout(500);
  ok((await page.locator('#view tbody tr').count()) > 3 && (await page.locator('#view').innerText()).includes('do SIFITO'), 'os fitossanitários mostram os seus produtos e todo o catálogo SIFITO sem ter de adicionar');
  const nAntes = await page.locator('#view tbody tr').count();
  await page.locator('#view .chip', { hasText: 'Os meus produtos' }).click(); await page.waitForTimeout(300);
  ok((await page.locator('#view tbody tr').count()) < nAntes, '«Os meus produtos» mostra só os seus');
  await page.locator('#view .chip', { hasText: 'Todos' }).click(); await page.waitForTimeout(300);
  await page.locator('#view [data-act="cat-sif-abrir"]').first().click(); await page.waitForTimeout(600);
  ok(await page.locator('#fprod').count() === 1, 'abrir um produto do SIFITO abre logo a ficha');
  await page.locator('#fprod').getByRole('button', { name: /Cancelar|Fechar/ }).first().click().catch(() => page.keyboard.press('Escape'));
  await page.waitForTimeout(300);
  await page.screenshot({ path: join(out, '5-catalogos.png'), fullPage: true });

  // ---------- fatura de compra com vários produtos, lida do PDF ----------
  await ir('#documentos');
  await page.getByRole('button', { name: '+ Compra' }).click();
  const fd = page.locator('#fdoc');
  await fd.locator('#fat-file').setInputFiles(join(raiz, 'tests', 'fixtures', 'fatura-exemplo.pdf'));
  await page.waitForFunction(() => document.querySelectorAll('#fdoc .dl-l.lida').length >= 3, null, { timeout: 30000 });
  const vv = async (k) => fd.locator('[name="' + k + '"]').evaluate((e) => e.value);
  ok((await vv('codigo')) === 'FT A2026/77' && (await vv('nif')) === '501964843' && (await vv('data')) === '2026-12-05' && (await vv('atcud')) === 'ABCD1234-77', 'lê o código QR: número, NIF, data e ATCUD');
  ok(/AGRO EXEMPLO/.test(await vv('entidade')) && (await vv('data_venc')) === '2027-01-04', 'lê o fornecedor e o vencimento do texto');
  const prodsLidos = await fd.locator('.dl-l[data-t="linhas"] [data-k="produto"]').evaluateAll((xs) => xs.map((x) => x.value));
  ok(prodsLidos.length === 2 && /Cobre 50/.test(prodsLidos[0]) && /Inseticida X/.test(prodsLidos[1]), 'reconhece os produtos do catálogo (' + prodsLidos.join(' | ') + ')');
  ok((await fd.locator('.dl-l[data-t="linhas"]').first().locator('[data-k="lote"]').inputValue()) === 'CB2611', 'lê o lote');
  ok((await fd.locator('.dl-l[data-t="servicos"] [data-k="desc"]').inputValue()) === 'Portes de envio', 'separa os serviços (portes)');
  ok(/Confere com a fatura/.test(await fd.locator('#doc-tot').innerText()), 'o total confere com o código QR');
  ok(/fatura-exemplo\.pdf/.test(await fd.locator('.aba-p[data-aba="anx"]').innerText()), 'a fatura fica para anexar');
  await page.screenshot({ path: join(out, '6-fatura-produtos.png') });
  await fd.locator('.abas [data-aba="doc"]').click();
  await page.screenshot({ path: join(out, '6-fatura-documento.png') });
  const stock0 = await page.evaluate(() => C.stock(AG.S())['ex-p1'].stock);
  await fd.getByRole('button', { name: 'Guardar', exact: true }).click();
  await page.waitForTimeout(1200);
  const r = await page.evaluate((s0) => { const d = AG.L('doc').find((x) => x.codigo === 'FT A2026/77'); const cs = AG.L('compra').filter((c) => c.doc_id === d.id); return { cs: cs.length, stock: C.stock(AG.S())['ex-p1'].stock - s0, custo: AG.L('custo').filter((c) => c.doc_id === d.id).map((c) => c.valor), anx: AGDR.ANX.de('doc', d.id).length, ent: AG.L('ent').some((e) => e.nif === '501964843'), alias: (AG.S().prod.find((p) => p.id === 'ex-p1').nomes_fat || []).join('|'), id: d.id }; }, stock0);
  ok(r.cs === 2 && r.stock === 50, 'cria as compras do documento e o stock sobe (2 sacos de 25 kg = ' + r.stock + ' kg)');
  ok(r.custo.join() === '10' && r.anx === 1 && r.ent, 'cria o custo dos portes, o fornecedor e anexa a fatura');
  ok(/Cobre 50 - saco 25 kg/.test(r.alias), 'aprende o nome do produto usado pelo fornecedor');
  ok((await page.locator('#view tr', { hasText: 'FT A2026/77' }).count()) === 1, 'documento na lista (todas as datas)');
  // escolher as datas à mão: um intervalo sem o documento esconde-o, e «Sempre» volta a mostrá-lo
  await page.locator('#topctl [data-act="per-abrir"], [data-act="per-abrir"]').first().click(); await page.waitForTimeout(300);
  ok((await page.locator('.per-p .seg button', { hasText: 'Último ano' }).count()) === 1, 'o ícone de filtros abre as datas rápidas (Hoje, Ontem, Última semana, Último mês, Último ano, Sempre)');
  await page.locator('#per-de').fill('2001-01-01'); await page.locator('#per-ate').fill('2001-12-31'); await page.locator('#per-ate').dispatchEvent('change'); await page.waitForTimeout(300);
  ok((await page.locator('#view tr', { hasText: 'FT A2026/77' }).count()) === 0 && /De 01\/01\/2001 a 31\/12\/2001/.test(await page.locator('.per-l').first().textContent()), 'datas escolhidas à mão filtram a lista');
  await page.locator('.per-p .seg button', { hasText: 'Sempre' }).click(); await page.waitForTimeout(300);
  ok((await page.locator('#view tr', { hasText: 'FT A2026/77' }).count()) === 1, '«Sempre» mostra todos os registos');
  await page.screenshot({ path: join(out, '7-documentos.png') });
  await page.evaluate((id) => AGDR.abrirDoc(AG.ST.data.doc.get(id)), r.id);
  await page.locator('#fdoc').getByRole('button', { name: 'Apagar' }).click();
  await page.waitForTimeout(800);
  ok(await page.evaluate((id) => !AG.L('compra').some((c) => c.doc_id === id) && !AG.ST.data.doc.get(id), r.id), 'apagar o documento apaga as compras que criou');
  await page.getByRole('button', { name: 'Desfazer' }).click();
  await page.waitForTimeout(800);
  ok(await page.evaluate((id) => AG.L('compra').filter((c) => c.doc_id === id).length === 2, r.id), '«Desfazer» repõe o documento e as compras');

  // a mesma fatura em fotografia: código QR e OCR no dispositivo
  await page.getByRole('button', { name: '+ Compra' }).click();
  const t0 = Date.now();
  await page.locator('#fdoc #fat-file').setInputFiles(join(raiz, 'tests', 'fixtures', 'fatura-exemplo.png'));
  await page.waitForFunction(() => document.querySelectorAll('#fdoc .dl-l.lida').length >= 2 || /Não consegui/.test((document.querySelector('#fat-est') || {}).textContent || ''), null, { timeout: 180000 });
  const fot = await page.evaluate(() => ({ cod: document.querySelector('#fdoc [name="codigo"]').value, ps: [...document.querySelectorAll('#fdoc .dl-l[data-t="linhas"] [data-k="produto"]')].map((x) => x.value) }));
  ok(fot.cod === 'FT A2026/77' && fot.ps.some((p) => /Cobre 50/.test(p)) && fot.ps.some((p) => /Inseticida X/.test(p)), 'lê a fotografia da fatura (QR e OCR em ' + Math.round((Date.now() - t0) / 1000) + ' s): ' + fot.ps.join(' | '));
  await page.locator('#fdoc').getByRole('button', { name: 'Cancelar' }).click(); await descartar();

  // ---------- menus que faltavam do Wisecrop: bioclimáticos, balanço hídrico, NDVI, armadilhas, painel/mapa/Gantt, distribuição de custos, performance ----------
  {
    const ctx3 = await browser.newContext({ viewport: { width: 1280, height: 900 }, locale: 'pt-PT', timezoneId: 'Europe/Lisbon', serviceWorkers: 'block' }); // no site publicado o service worker escaparia às respostas simuladas
    const hojeISO = new Date().toISOString().slice(0, 10);
    const dia = (n) => new Date(Date.parse(hojeISO + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);
    const tempo = () => {
      const H = { time: [], temperature_2m: [], relative_humidity_2m: [], precipitation: [], wind_speed_10m: [], vapour_pressure_deficit: [], et0_fao_evapotranspiration: [], leaf_wetness_probability: [] }, D = { time: [], temperature_2m_max: [], temperature_2m_min: [], temperature_2m_mean: [], precipitation_sum: [], et0_fao_evapotranspiration: [], wind_speed_10m_max: [] };
      for (let k = -92; k < 7; k++) {
        const d = dia(k), ts = [];
        for (let h = 0; h < 24; h++) {
          let t = 15 + 7 * Math.sin(((h - 9) / 24) * 2 * Math.PI), rh = 70, pr = 0;
          if (k === -12 && h < 14) { t = 12; rh = 96; }
          if (k === -7 && h >= 6 && h < 18) { pr = 1; rh = 92; }
          if (k <= -40 && k >= -60) t -= 9;
          H.time.push(d + 'T' + String(h).padStart(2, '0') + ':00'); H.temperature_2m.push(Math.round(t * 10) / 10); H.relative_humidity_2m.push(rh); H.precipitation.push(pr); H.wind_speed_10m.push(8); H.vapour_pressure_deficit.push(0.8); H.et0_fao_evapotranspiration.push(h > 7 && h < 19 ? 0.3 : 0); H.leaf_wetness_probability.push(rh >= 90 ? 80 : 5); ts.push(t);
        }
        D.time.push(d); D.temperature_2m_max.push(Math.max(...ts)); D.temperature_2m_min.push(Math.min(...ts)); D.temperature_2m_mean.push(ts.reduce((a, b) => a + b, 0) / 24); D.precipitation_sum.push(k === -7 ? 12 : 0); D.et0_fao_evapotranspiration.push(3.3); D.wind_speed_10m_max.push(12);
      }
      return { hourly: H, daily: D };
    };
    await ctx3.route(/https:\/\/(api|archive-api)\.open-meteo\.com\/.*/, (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(/archive-api/.test(route.request().url()) ? { hourly: { time: [] }, daily: { time: [] } } : tempo()) }));
    const p4 = await ctx3.newPage(); p4.on('pageerror', (e) => erros.push('erro na página (menus novos): ' + e.message));
    await p4.goto(base + '?demo=1'); await p4.waitForSelector('#vtitle'); await p4.waitForFunction(() => window.AG && AG.L('sub').length > 0, null, { timeout: 20000 }); await p4.waitForTimeout(500);
    await p4.evaluate(async () => { const g = AG.ST.data.cfg.get('geral') || { id: 'geral' }; await AG.gravar('cfg', { ...g, id: 'geral', lat: 39.3, lon: -9.04 }); const d0 = C.addDays(AG.hoje(), -20); await AG.gravar('atv', { tipo: 'observacao', data: d0, subs: [AG.L('sub')[0].id], armadilhas: [{ armadilha: 'Delta 1', tipo: 'Leitura', praga: 'Bichado', leitura: 7 }, { armadilha: 'Delta 2', tipo: 'Leitura', praga: 'Bichado', leitura: 2 }] }); });
    const irp = async (h2) => { await p4.evaluate((x) => { location.hash = x; }, h2); await p4.waitForTimeout(700); };
    await irp('#bioclima'); await p4.waitForSelector('svg.graf', { timeout: 10000 });
    ok((await p4.locator('svg.graf').count()) >= 4, 'Clima › Bioclimáticos: monitorização com temperatura, chuva/ET0, humidade/folha molhada e vento/VPD');
    ok((await p4.locator('#navlinks, nav, body').first().innerText()).includes('Bioclimáticos e riscos'), 'o submenu novo aparece no menu Clima');
    await p4.getByRole('button', { name: 'Frio e graus-dia' }).click(); await p4.waitForTimeout(300);
    const frio = await p4.locator('#view .kpis').innerText();
    ok(/Horas de frio/.test(frio) && /Unidades de frio/.test(frio) && /Graus-dia/.test(frio), 'horas de frio, unidades de Utah e calculadora de graus-dia');
    await p4.getByRole('button', { name: 'Riscos de doenças e pragas' }).click(); await p4.waitForTimeout(300);
    const risco = await p4.locator('#view').innerText();
    ok(/infeção moderada|infeção grave|ligeira|moderada|grave/.test(risco) && /14/.test(risco), 'pedrado: deteta o período de molhamento de 14 h pela tabela de Mills');
    ok(/regra dos três 10/i.test(risco) && /12 mm/.test(risco), 'míldio: deteta o dia com 12 mm e mais de 10 °C');
    ok(/Gubler-Thomas/.test(risco) && /Bichado/.test(risco) && /°C-dia/.test(risco), 'oídio (índice de Gubler-Thomas) e bichado pelos graus-dia desde o biofix (1.ª captura)');
    await p4.screenshot({ path: join(out, '11-bioclimaticos.png'), fullPage: true });
    await irp('#balanco');
    const bal = await p4.locator('#view').innerText();
    ok(/Défice hoje/.test(bal) && /Sugestão de rega/.test(bal) && (await p4.locator('#view table tbody tr').count()) >= 3, 'Rega › Balanço hídrico por subparcela (FAO-56)');
    ok(/Kc \(coeficiente cultural\)/.test(bal) && (await p4.locator('#view .glossario dt').count()) >= 5, 'o balanço hídrico explica no rodapé o que é Kc, ET0, ETc, défice e reserva');
    await p4.locator('#view .glossario').screenshot({ path: join(out, 'glossario-kc.png') }).catch(() => {});
    await irp('#ndvi');
    ok((await p4.locator('#view a[href*="browser.dataspace.copernicus.eu"], #topctl a[href*="browser.dataspace.copernicus.eu"]').count()) >= 1, 'Fertilização › NDVI liga ao Copernicus Browser');
    await irp('#armadilhas');
    const arm = await p4.locator('#view').innerText();
    ok(/Delta 1/.test(arm) && /Bichado/.test(arm) && (await p4.locator('#view svg.graf').count()) === 1, 'Fitossanidade › Armadilhas: capturas por armadilha e semana');
    await irp('#atvpainel');
    ok(/Atividades por mês/.test(await p4.locator('#view').innerText()), 'Atividades › Painel');
    await p4.getByRole('button', { name: 'Gantt' }).click(); await p4.waitForTimeout(300);
    ok((await p4.locator('table.gantt tbody tr').count()) >= 3 && (await p4.locator('table.gantt .pt').count()) >= 3, 'Atividades › Gantt por subparcela e mês');
    await p4.getByRole('button', { name: 'Mapa' }).click(); await p4.waitForTimeout(500);
    ok((await p4.locator('#ap-mapa').count()) === 1, 'Atividades › Mapa');
    await irp('#distcustos');
    ok(/Custos aplicados/.test(await p4.locator('#view').innerText()), 'Custos › Distribuição de custos');
    await p4.getByRole('button', { name: 'Trabalhador' }).click(); await p4.waitForTimeout(300);
    ok(/Trabalhador A/.test(await p4.locator('#view').innerText()), 'distribuição por trabalhador');
    await p4.getByRole('button', { name: 'Tipo de produto' }).click(); await p4.waitForTimeout(300);
    ok(/Fitossanitário/.test(await p4.locator('#view').innerText()), 'distribuição por tipo de produto');
    await irp('#performance');
    ok(/Fruta colhida/.test(await p4.locator('#view').innerText()), 'Mão de Obra › Performance na colheita');
    await p4.getByRole('button', { name: 'Receção de fruta' }).click(); await p4.waitForTimeout(300);
    ok((await p4.locator('#view tbody tr').count()) >= 1, 'receção de fruta');
    await p4.screenshot({ path: join(out, '12-performance.png'), fullPage: true });
    await p4.setViewportSize({ width: 390, height: 844 });
    for (const h2 of ['#bioclima', '#balanco', '#armadilhas', '#atvpainel', '#distcustos', '#performance', '#ndvi']) { await irp(h2); const w = await p4.evaluate(() => document.documentElement.scrollWidth); ok(w <= 391, 'sem deslocação lateral no telemóvel em ' + h2 + ' (' + w + ' px)'); }
    await ctx3.close();
  }

  // ---------- contas, administração e modo de apoio (Supabase simulado) ----------
  {
    const EXP = '0f0e0d0c-0b0a-4999-8888-777766665555';
    const nomeCop = (d) => 'agrodr-copia-2026-12-' + d + '-031000.json.gz';
    const cop = { agora: '2026-12-27T12:00:00Z', agendada: true, endereco: 'https://ierdewnspoxfmbzdhzxc.supabase.co/functions/v1/copia', anexos: 122, drive: { ligado: false },
      copias: ['25', '24', '23'].map((d) => ({ nome: nomeCop(d), em: '2026-12-' + d + 'T03:10:00Z', origem: 'diaria', estado: 'pronta', registos: 1850, resumo: { exploracoes: 2, utilizadores: 3 }, bytes: 412000 })) };
    const chamadas = [];
    let perfil = { email: 'ana@x.pt', nome: '', apelido: '', admin: true, trocar_senha: false, exploracoes: [{ id: EXP, nome: 'Quinta Teste', papel: 'dono' }] };
    const users = [
      { id: 'u-1', email: 'ana@x.pt', criado_em: '2026-12-01T10:00:00Z', ultimo_acesso: '2026-12-17T09:00:00Z', confirmado: true, admin: true, suspenso: false, trocar_senha: false, perfil: { nome: 'Ana', apelido: 'Silva' }, exploracoes: [{ id: EXP, nome: 'Quinta Teste', papel: 'dono' }] },
      { id: 'u-2', email: 'rui@x.pt', criado_em: '2026-12-02T10:00:00Z', ultimo_acesso: null, confirmado: false, admin: false, suspenso: false, trocar_senha: false, perfil: { nome: 'Rui', telefone: '912345678', empresa: 'Quinta do Rui', empresa_nif: '501964843' }, exploracoes: [] },
    ];
    const ctx2 = await browser.newContext({ viewport: { width: 1280, height: 900 }, locale: 'pt-PT', serviceWorkers: 'block' });
    await ctx2.route('https://ierdewnspoxfmbzdhzxc.supabase.co/**', async (route) => {
      const rq = route.request(), u = new URL(rq.url()), pth = u.pathname + u.search; let corpo = null; try { corpo = rq.postDataJSON(); } catch (e) {}
      chamadas.push({ m: rq.method(), p: pth, corpo });
      const j = (x, st) => route.fulfill({ status: st || 200, contentType: 'application/json', body: JSON.stringify(x) });
      const sess = { access_token: 'tok', refresh_token: 'ref', expires_in: 3600, user: { id: 'u-1', email: 'ana@x.pt' } };
      if (/\/functions\/v1\/copia/.test(pth)) {
        if (corpo.acao === 'descarregar') return j({ caminho: corpo.nome, url: 'https://ierdewnspoxfmbzdhzxc.supabase.co/storage/v1/object/sign/copias/' + corpo.nome + '?token=t' });
        cop.copias = [{ ...cop.copias[0], nome: nomeCop('27'), em: '2026-12-27T11:59:00Z', origem: 'pedido', registos: 1853 }, ...cop.copias].slice(0, 3); return j({ nome: nomeCop('27'), bytes: 413000 });
      }
      if (/\/auth\/v1\/(signup|token)/.test(pth)) return j(sess);
      if (/\/auth\/v1\/user/.test(pth)) return j({ id: 'u-1', email: 'ana@x.pt' });
      if (/\/auth\/v1\/recover/.test(pth)) return j({});
      const rpc = /\/rest\/v1\/rpc\/(\w+)/.exec(pth);
      if (rpc) {
        const n = rpc[1];
        if (n === 'meu_perfil') return j(perfil);
        if (n === 'e_admin' || n === 'ha_admin') return j(true);
        if (n === 'admin_utilizadores') return j(users);
        if (n === 'admin_exploracoes') return j([{ id: EXP, nome: 'Quinta Teste', criado_em: '2026-12-01T10:00:00Z', dono: 'ana@x.pt', membros: 1, registos: 3, ultima_alteracao: '2026-12-17T09:00:00Z' }]);
        if (n === 'admin_sistema') return j({ utilizadores: 2, confirmados: 1, ativos_30d: 1, suspensos: 0, admins: 1, exploracoes: 1, registos: 3, registos_7d: 3, apagados: 0, por_colecao: { sub: 2, atv: 1 }, anexos: { ficheiros: 1, bytes: 204800 }, rega_dispositivos: 0, tamanho_bd: 12582912, versao_pg: '17.4', agora: '2026-12-17T10:00:00Z' });
        if (n === 'admin_copias') return j(cop);
        if (n === 'admin_copia_drive_chave') { cop.drive = { ligado: true }; return j('rdr_chave-de-teste'); }
        if (n === 'admin_copia_drive_desligar') { cop.drive = { ligado: false }; return j('Desligado.'); }
        if (n === 'admin_auditoria') return j([{ em: '2026-12-17T09:30:00Z', quem: 'ana@x.pt', acao: 'modo de apoio', alvo: null, exploracao: 'Quinta Teste', detalhe: {} }]);
        if (n === 'equipa') return j([{ user_id: 'u-1', email: 'ana@x.pt', papel: 'dono', nome: 'Ana Silva', telefone: '', profissao: 'Produtor', ultimo_acesso: '2026-12-17T09:00:00Z' }]);
        return j('Feito.');
      }
      if (/\/rest\/v1\/perfis/.test(pth) && rq.method() === 'PATCH') { perfil = { ...perfil, ...corpo }; return j([perfil]); }
      let doApoio = false; try { doApoio = /apoio=/.test(rq.frame().url()); } catch (e) {}
      if (/\/rest\/v1\/registos\?select=/.test(pth) && !doApoio) return j([]);
      if (/\/rest\/v1\/registos\?select=/.test(pth)) return j([{ colecao: 'sub', id: 'apoio-s1', dados: { nome: 'Parcela do Rui', area_ha: 2 }, atualizado: '2026-12-17T08:00:00Z', apagado: false, servidor_em: '2026-12-17T08:00:00Z' }]);
      if (/\/rest\/v1\/registos/.test(pth)) return route.fulfill({ status: 201, body: '' });
      if (/\/rest\/v1\/exploracoes/.test(pth)) return j([{ id: EXP, nome: 'Quinta Teste', criado_em: '2026-12-01T10:00:00Z' }]);
      return j([]);
    });
    const p2 = await ctx2.newPage();
    p2.on('pageerror', (e) => erros.push('erro na página (contas): ' + e.message));
    p2.on('dialog', (d) => d.accept());
    await p2.goto(base + '#conta'); await p2.waitForSelector('#vtitle');
    await p2.waitForSelector('#fcentrar', { timeout: 20000 }).catch(() => {});
    ok((await p2.locator('#fcentrar').count()) === 1, 'a página da conta mostra entrar, criar conta e recuperar a palavra-passe');
    await p2.getByRole('button', { name: 'Criar conta' }).first().click();
    const fc = p2.locator('#fccriar');
    await fc.locator('[name="nome"]').fill('Ana'); await fc.locator('[name="apelido"]').fill('Silva'); await fc.locator('[name="email"]').fill('ana@x.pt'); await fc.locator('[name="telefone"]').fill('912000000');
    await fc.locator('[name="senha"]').fill('abc'); await fc.locator('[name="senha"]').dispatchEvent('input');
    ok(/Fraca/.test(await fc.locator('.pw-m').innerText()), 'mede a força da palavra-passe');
    await fc.locator('[name="senha"]').fill('Pomar-Rocha-2026'); await fc.locator('[name="senha2"]').fill('Pomar-Rocha-2026'); await fc.locator('[name="termos"]').check();
    await fc.getByRole('button', { name: 'Criar conta' }).click();
    // administrador do site: escolhe entre a administração e as unidades de exploração
    await p2.waitForSelector('.esc-c', { timeout: 10000 }).catch(() => {});
    ok((await p2.locator('.esc-c').count()) === 2 && (await p2.locator('nav.side:visible').count()) === 0, 'o administrador, ao entrar, escolhe entre a administração do site e as unidades de exploração');
    await p2.locator('[data-act="modo-admin"]').first().click(); await p2.waitForTimeout(600);
    ok((await p2.evaluate(() => document.body.classList.contains('modo-admin'))) && (await p2.locator('nav.side:visible').count()) === 0 && (await p2.locator('[data-act="adm-admin"]').count()) >= 1, 'na administração não aparecem os menus da unidade e pode promover ou despromover administradores');
    await p2.evaluate(() => { AG.definirModo('unid'); location.hash = '#conta'; }); await p2.waitForTimeout(400);
    await p2.waitForSelector('.conta-cab', { timeout: 10000 });
    const reg = chamadas.find((c) => /signup/.test(c.p));
    ok(reg && reg.corpo.data && reg.corpo.data.nome === 'Ana' && reg.corpo.data.termos === true && reg.corpo.password === 'Pomar-Rocha-2026', 'cria a conta com os dados pessoais e a aceitação dos termos');
    ok((await p2.locator('.itabs button').count()) === 6, 'a conta tem Perfil, Empresa, Segurança, Preferências, Equipa e Histórico');
    await p2.locator('.itabs button', { hasText: 'A minha empresa' }).click();
    await p2.locator('#fcempresa [name="empresa"]').fill('Quinta da Ana'); await p2.locator('#fcempresa [name="empresa_nif"]').fill('501964844');
    await p2.locator('#fcempresa').getByRole('button', { name: 'Guardar' }).click(); await p2.waitForTimeout(300);
    ok(!chamadas.some((c) => c.m === 'PATCH'), 'recusa um NIF com o dígito de controlo errado');
    await p2.locator('#fcempresa [name="empresa_nif"]').fill('501964843');
    await Promise.all([p2.waitForRequest((r) => r.method() === 'PATCH' && /perfis/.test(r.url()), { timeout: 10000 }).catch(() => null), p2.locator('#fcempresa').getByRole('button', { name: 'Guardar' }).click()]);
    await p2.waitForTimeout(200);
    const pt = chamadas.find((c) => c.m === 'PATCH' && /perfis\?user_id=eq\.u-1/.test(c.p));
    ok(pt && pt.corpo.empresa === 'Quinta da Ana' && pt.corpo.empresa_nif === '501964843' && !('ativo' in pt.corpo), 'guarda os dados da empresa no perfil (sem campos de controlo)' + (pt && pt.corpo.empresa === 'Quinta da Ana' ? '' : ': ' + JSON.stringify(chamadas.filter((c) => c.m === 'PATCH').map((c) => c.corpo)).slice(0, 300)));
    await p2.locator('.itabs button', { hasText: 'Equipa' }).click(); await p2.waitForTimeout(300);
    await p2.evaluate((e) => AG.trocarUnidade(e, { semIr: true }), EXP); await p2.waitForTimeout(400);
    await p2.evaluate(() => { location.hash = '#unidades'; }); await p2.waitForTimeout(500);
    ok((await p2.locator('.un-c').count()) >= 1 && (await p2.locator('#fun-nova').count()) === 1, 'a lista das unidades de exploração mostra as unidades da conta e permite criar outra');
    await p2.evaluate(() => { location.hash = '#conta'; }); await p2.waitForTimeout(300);
    await p2.locator('.itabs button', { hasText: 'Equipa' }).click(); await p2.waitForTimeout(800);
    ok(/Ana Silva/.test(await p2.locator('#view').innerText()), 'mostra a equipa da exploração');
    await p2.screenshot({ path: join(out, '8-conta.png') });
    // administração
    await p2.evaluate(() => { AG.definirModo('admin'); location.hash = '#admin'; }); await p2.waitForTimeout(800);
    ok((await p2.locator('#view tbody tr', { hasText: 'rui@x.pt' }).count()) === 1 && /Quinta do Rui/.test(await p2.locator('#view').innerText()), 'o administrador vê os utilizadores com os dados pessoais');
    await p2.locator('#view tr', { hasText: 'rui@x.pt' }).getByRole('button', { name: 'Ficha' }).click();
    await p2.locator('#fadmuser .abas [data-aba="seguranca"]').click();
    const bt = p2.locator('#fadmuser').getByRole('button', { name: 'Dar uma palavra-passe temporária' });
    await bt.click(); await p2.locator('#fadmuser').getByRole('button', { name: /Confirmar: gerar/ }).click(); await p2.waitForTimeout(600);
    const st = chamadas.find((c) => /admin_senha_temporaria/.test(c.p));
    ok(st && st.corpo.alvo === 'u-2' && st.corpo.senha.length >= 14 && /Palavra-passe temporária/.test(await p2.locator('#fadmuser').innerText()), 'dá uma palavra-passe temporária forte e mostra-a uma vez');
    await p2.screenshot({ path: join(out, '9-admin-ficha.png') });
    await p2.locator('#fadmuser').getByRole('button', { name: 'Fechar' }).first().click();
    await p2.getByRole('button', { name: /Auditoria/ }).click(); await p2.waitForTimeout(400);
    ok(/modo de apoio/.test(await p2.locator('#view').innerText()), 'mostra a auditoria');
    // cópias de segurança
    ok((await p2.locator('#cop-aviso').count()) === 1 && /mais de um dia/.test(await p2.locator('#cop-aviso').innerText()), 'a administração avisa quando a última cópia de segurança já tem mais de um dia');
    await p2.locator('#cop-aviso [data-act="adm-tab"]').click(); await p2.waitForTimeout(300);
    ok((await p2.locator('[data-act="cop-baixar"]').count()) === 3 && (await p2.locator('#cop-aviso').count()) === 0, 'o separador mostra as últimas 3 cópias');
    await p2.locator('[data-act="cop-fazer"]').click(); await p2.waitForTimeout(500);
    ok(/1853/.test((await p2.locator('#view').innerText()).replace(/[\s.\u00a0]/g, '')) && /Em dia/.test(await p2.locator('#view').innerText()) && (await p2.locator('[data-act="cop-baixar"]').count()) === 3, '«Fazer cópia agora» acrescenta a cópia de hoje e continuam a ser 3');
    await ctx2.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: new URL(base).origin });
    await p2.locator('[data-act="cop-ligar"]').click(); await p2.waitForTimeout(400);
    ok((await p2.locator('.cop-passos li').count()) === 5, 'ligar ao Google Drive mostra os passos');
    await p2.locator('[data-act="cop-copiar"]').click(); await p2.waitForTimeout(300);
    const prog = await p2.evaluate(() => navigator.clipboard.readText());
    ok(/function instalar\(\)/.test(prog) && prog.includes('rdr_chave-de-teste') && prog.includes('/functions/v1/copia'), 'copia o programa já com o endereço e a chave');
    await p2.screenshot({ path: join(out, 'copias-ligar.png'), fullPage: true });
    cop.drive = { ligado: true, em: '2026-12-27T12:00:00Z', estado: { ok: true, copias: cop.copias.map((x) => x.nome), anexos: 122, faltam: 0, pasta: 'https://drive.google.com/drive/folders/x' } };
    await p2.locator('[data-act="cop-verificar"]').click(); await p2.waitForTimeout(400);
    ok((await p2.locator('.cop-passos').count()) === 0 && (await p2.locator('td .pill.ok', { hasText: 'Guardada' }).count()) === 3, 'depois de ligado, mostra que as 3 cópias também estão no Drive');
    await p2.screenshot({ path: join(out, 'copias.png'), fullPage: true });
    await p2.setViewportSize({ width: 390, height: 844 }); await p2.waitForTimeout(300); await p2.screenshot({ path: join(out, 'copias-telemovel.png'), fullPage: true });
    ok((await p2.evaluate(() => document.documentElement.scrollWidth)) <= 391, 'as cópias de segurança cabem no telemóvel');
    // todos os separadores da administração no telemóvel: nada sai do ecrã sem se poder deslizar até lá
    await p2.setViewportSize({ width: 360, height: 740 }); const admF = [];
    for (const v of await p2.evaluate(() => [...document.querySelectorAll('[data-act="adm-tab"]')].map((x) => x.dataset.v))) { await p2.locator('[data-act="adm-tab"][data-v="' + v + '"]').click(); await p2.waitForTimeout(350); await p2.screenshot({ path: join(out, 'admin-tel-' + v + '.png'), fullPage: true }); const x = await p2.evaluate(() => { const des = (e) => { for (let y = e.parentElement; y && y !== document.body; y = y.parentElement) if (/(auto|scroll)/.test(getComputedStyle(y).overflowX)) return true; return false; }; return (document.documentElement.scrollWidth > innerWidth + 1 ? ['página larga ' + document.documentElement.scrollWidth] : []).concat([...document.querySelectorAll('main button,main a,main td,main h2,main input,main select,main label')].filter((e) => e.offsetParent && e.getBoundingClientRect().right > innerWidth + 1 && !des(e)).slice(0, 3).map((e) => (e.innerText || e.name || e.tagName).slice(0, 24))); }); if (x.length) admF.push(v + ': ' + x.join(', ')); }
    ok(!admF.length, 'todos os separadores da administração cabem no telemóvel' + (admF.length ? ' — ' + admF.join(' | ') : '')); await p2.setViewportSize({ width: 1280, height: 900 }); await p2.locator('[data-act="adm-tab"][data-v="copias"]').click(); await p2.waitForTimeout(300);
    // modo de apoio: dados à parte dos deste dispositivo
    const local0 = await p2.evaluate(() => AG.L('sub').length);
    const p3 = await ctx2.newPage(); p3.on('pageerror', (e) => erros.push('erro na página (apoio): ' + e.message));
    await p3.goto(base + '?apoio=' + EXP + '#exploracao'); await p3.waitForSelector('#vtitle'); await p3.waitForTimeout(2500);
    ok(/Modo de apoio/.test(await p3.locator('#banner').innerText()) && chamadas.some((c) => /registar_apoio/.test(c.p)), 'modo de apoio com aviso e registo na auditoria');
    ok((await p3.locator('td', { hasText: 'Parcela do Rui' }).count()) === 1, 'o modo de apoio mostra os dados da exploração do utilizador');
    await p3.screenshot({ path: join(out, '10-apoio.png') });
    await p3.close();
    await p2.reload(); await p2.waitForSelector('#vtitle'); await p2.waitForTimeout(500);
    ok((await p2.evaluate(() => AG.L('sub').length)) === local0 && !(await p2.evaluate(() => AG.L('sub').some((x) => x.id === 'apoio-s1'))), 'os dados do apoio não se misturam com os deste dispositivo');
    await ctx2.close();
  }

  await ir('#definicoes');
  ok((await page.locator('#github').count()) === 0 && !/supabase\.co/.test(await page.locator('#view').innerText()), 'os operadores não veem informação técnica (GitHub, endereço da base de dados)');
  // Leitura de contador como no registo de referência: contador, última leitura, leitura anterior e variação.
  await page.evaluate(() => AG.abrirAtv({ tipo: 'contador', data: AG.hoje(), subs: [], prods: [], trab: [], maq: [] })); await page.waitForTimeout(400);
  if (await page.locator('[name="contador_id"]').count()) {
    await page.selectOption('[name="contador_id"]', { label: 'Contador geral do furo (CT-01)' }).catch(() => {});
    await page.fill('[name="leitura"]', '1700'); await page.waitForTimeout(200);
    ok(/1612/.test(await txt('#ct-ant')) && /88/.test(await txt('#ct-var')) && (await page.locator('#fatv [name="area_trab"]').isVisible()) === false, 'leitura de contador: leitura anterior, variação e campos próprios');
    await page.locator('#dlg [data-act="fechar"]').first().click(); await page.waitForTimeout(200);
  } else ok(false, 'leitura de contador: o formulário tem o contador de rega');
  if (await page.locator('.conf-w').count()) await descartar();
  // Colheita → armazém → guia de remessa (sem preço) → fatura a partir da guia.
  await ir('#vendas');
  ok(/Fruta no armazém/.test(await page.locator('#view').innerText()) && (await page.locator('#view tr', { hasText: 'GR 2026/1 (exemplo)', has: page.locator('[data-act="doc-abrir"]') }).count()) === 1, 'Vendas mostra a fruta no armazém e as guias de remessa');
  await page.locator('#view [data-act="guia-nova"]').first().click(); await page.waitForTimeout(400);
  const gd = page.locator('#fdoc');
  ok((await gd.locator('[name="tipo_doc"]').inputValue()) === 'Guia de remessa', 'a nova guia de remessa abre como documento de saída do tipo «Guia de remessa»');
  await gd.locator('.dl-l[data-t="linhas"] [data-k="produto"]').first().fill('Ameixa');
  await gd.locator('.dl-l[data-t="linhas"] [data-k="quantidade"]').first().fill('1200');
  await gd.locator('.abas [data-aba="doc"]').click();
  await gd.locator('[name="codigo"]').fill('GR 2026/99'); await gd.locator('[name="entidade"]').selectOption('Central Fruteira (exemplo)'); await gd.locator('[name="destino"]').fill('Armazém do comprador');
  await gd.getByRole('button', { name: 'Guardar', exact: true }).click(); await page.waitForTimeout(1000);
  const rg = await page.evaluate(() => { const g = AG.L('doc').find((d) => d.codigo === 'GR 2026/99'); return { g: !!g, vendas: AG.L('venda').filter((v) => v.doc_id === (g && g.id)).length, al: C.alertas(AG.S(), {}, AG.hoje()).some((a) => /Guia de remessa por faturar: GR 2026\/99/.test(a.t)) }; });
  ok(rg.g && rg.vendas === 0 && rg.al, 'a guia não cria venda (ainda sem preço) e fica com alerta «por faturar»');
  await ir('#vendas');
  await page.locator('#view tr', { hasText: 'GR 2026/99' }).locator('[data-act="guia-faturar"]').click(); await page.waitForTimeout(600);
  const fq = await page.evaluate(() => [...document.querySelectorAll('#fdoc .dl-l[data-t="linhas"]')].map((r) => r.querySelector('[data-k="produto"]').value + ':' + r.querySelector('[data-k="quantidade"]').value).join('|'));
  ok(fq === 'Ameixa:1200' && (await page.locator('#fdoc [name="entidade"]').inputValue()) === 'Central Fruteira (exemplo)', 'faturar a guia abre a fatura com o cliente e os quilos da guia');
  await page.locator('#fdoc .dl-l[data-t="linhas"] [data-k="quantidade"]').first().fill('1000');
  await page.locator('#fdoc .dl-l[data-t="linhas"] [data-k="preco"]').first().fill('0.5');
  ok((await page.locator('#fdoc .dl-l[data-t="linhas"] [data-k="iva"]').first().inputValue()) === '' && /Falta o IVA/.test(await page.locator('#fdoc').innerText()), 'o IVA abre sempre em branco e a fatura avisa que falta indicá-lo');
  await page.locator('#fdoc').getByRole('button', { name: 'Guardar', exact: true }).click(); await page.waitForTimeout(500);
  ok((await page.locator('#fdoc').isVisible()) && !(await page.evaluate(() => AG.L('venda').some((x) => x.valor === 500 && x.kg === 1000))), 'sem a taxa de IVA o documento não é guardado');
  await page.locator('#fdoc .dl-l[data-t="linhas"] [data-k="iva"]').first().fill('6');
  await page.locator('#fdoc .abas [data-aba="doc"]').click(); await page.locator('#fdoc [name="codigo"]').fill('FT 2026/99');
  await page.locator('#fdoc').getByRole('button', { name: 'Guardar', exact: true }).click(); await page.waitForTimeout(1200);
  const rf = await page.evaluate(() => { const g = AG.L('doc').find((d) => d.codigo === 'GR 2026/99'); const R = C.remessas(AG.S()).guias.find((x) => x.id === g.id); const v = AG.L('venda').find((x) => x.guia === g.id); return { estado: R.estado, falta: R.falta, v: v && v.kg, valor: v && v.valor }; });
  ok(rf.estado === 'Faturada em parte' && rf.falta === 200 && rf.v === 1000 && rf.valor === 500, 'a fatura fatura parte da guia (1000 de 1200 kg) e cria a venda com o valor; faltam 200 kg');
  // Embalagens de quem compra a fruta: guia de palotes recebidos, venda da fruta com os palotes no mesmo registo e conta por empresa.
  {
    const EX = 'Central Fruteira (exemplo)', f = page.locator('#fdoc'), guardar = async () => { await f.getByRole('button', { name: 'Guardar', exact: true }).click(); await page.waitForTimeout(1000); }, info = () => page.locator('#emb-info').innerText().catch(() => '');
    const conta = () => page.evaluate((e) => { const c = C.embContas(AG.S(), null, AG.cfg()).find((x) => x.empresa === e && x.tipo === 'Palote'); return [c.rec, c.fruta, c.vazias, c.saldo].join('|'); }, EX);
    await ir('#embalagens'); const v0 = await page.locator('#view').innerText();
    ok(/Conta por empresa/.test(v0) && (await conta()) === '220|215|0|5' && /Central Fruteira/.test(v0) && /300 kg em cada|303 kg em cada/.test(v0), 'a página Embalagens mostra a conta de cada empresa e os movimentos');
    await page.screenshot({ path: join(out, '20-embalagens.png'), fullPage: true });
    await page.locator('#view [data-act="emb-guia"][data-mov="Entrada"]').last().click(); await page.waitForTimeout(400);
    ok((await page.locator('#dlgt').innerText()) === 'Guia de embalagens recebidas' && (await f.locator('.abas [data-aba]').count()) === 2 && (await f.locator('[name="pago"]').count()) === 0 && (await f.locator('[data-t="linhas"]').count()) === 0, 'a guia de palotes não pede preços, produtos nem pagamento');
    await f.locator('[name="entidade"]').selectOption(EX); await f.locator('[name="codigo"]').fill('GT E/1'); await f.locator('.emb-l [data-e="n"]').fill('100'); await page.waitForTimeout(150);
    ok(/Tem consigo 5 palotes de Central Fruteira \(exemplo\); com esta guia fica com 105 palotes/.test(await info()), 'a guia diz com quantos palotes da empresa fica');
    await page.screenshot({ path: join(out, '20-guia-palotes.png') }); await guardar();
    const g1 = await page.evaluate(() => { const d = AG.L('doc').find((x) => x.codigo === 'GT E/1'); return { t: d.tipo_mov, p: d.pago, e: JSON.stringify(d.embs), c: AG.L('compra').filter((c) => c.doc_id === d.id).length }; });
    ok(g1.t === 'Embalagens recebidas' && g1.p === '' && g1.e === '[{"tipo":"Palote","n":100}]' && g1.c === 0 && (await conta()) === '320|215|0|105', 'os palotes recebidos entram na conta da empresa e não criam compras');
    // venda: fruta e palotes num só registo
    const nv = await page.evaluate(() => [AG.L('venda').length, AG.L('receita').length]);
    await ir('#vendas'); await page.locator('[data-act="new"][data-col="venda"]:visible').first().click(); await page.waitForTimeout(400);
    await f.locator('[name="entidade"]').selectOption(EX); await f.locator('[name="codigo"]').fill('FT E/1'); await f.locator('.abas [data-aba="prod"]').click(); await page.waitForTimeout(200);
    await f.locator('.dl-l[data-t="linhas"] [data-k="produto"]').first().fill('Pera'); await f.locator('.dl-l[data-t="linhas"] [data-k="quantidade"]').first().fill('14400'); await f.locator('.dl-l[data-t="linhas"] [data-k="preco"]').first().fill('0.4');
    ok((await f.locator('.emb-l').count()) === 1 && /palote/i.test(await f.locator('.emb-l [data-e="tipo"]').inputValue()), 'a venda nova traz a linha das embalagens pronta, com o tipo mais usado');
    const iv0 = await f.locator('.dl-l[data-t="linhas"] [data-k="iva"]').first().inputValue(); await f.locator('[data-act="doc-iva"][data-v="6"]').click(); await page.waitForTimeout(250);
    ok(iv0 === '' && (await f.locator('.dl-l[data-t="linhas"] [data-k="iva"]').first().inputValue()) === '6' && (await f.locator('.dl-l[data-t="linhas"] [data-k="valor_iva"]').first().inputValue()) === '6105.6', 'na venda nova o IVA vem em branco; ao escolher 6 %, o valor com IVA aparece');
    await f.locator('.emb-l [data-e="n"]').fill('48'); await page.waitForTimeout(200); const i1 = await info();
    ok(/Tem consigo 105 palotes/.test(i1) && /fica com 57 palotes/.test(i1) && /300 kg de fruta por palote/.test(i1), 'ao indicar os palotes, diz quantos ficam por devolver e o peso médio de cada um');
    await page.screenshot({ path: join(out, '20-venda-palotes.png') });
    // «Palotes» escrito como produto passa para o seu lugar
    await f.locator('[data-act="doc-add"][data-t="linhas"]').click(); await page.waitForTimeout(250);
    const nl = await f.locator('.dl-l[data-t="linhas"]').count();
    if (nl > 1) { const p2 = f.locator('.dl-l[data-t="linhas"] [data-k="produto"]').nth(1); await p2.fill('Caixas'); await p2.dispatchEvent('change'); await page.waitForTimeout(300); }
    ok(nl > 1 && (await f.locator('.dl-l[data-t="linhas"]').count()) === 1 && (await f.locator('.emb-l').count()) === 2 && /caixa/i.test(await f.locator('.emb-l [data-e="tipo"]').nth(1).inputValue()), 'uma embalagem escrita como produto da venda passa para as embalagens');
    // «criar novo» sem perder o que já está preenchido
    await f.locator('.emb-l [data-e="tipo"]').nth(1).selectOption('__novo__'); await page.waitForTimeout(300);
    await f.locator('.ln-box input').fill('Contentor azul'); await f.locator('.ln-box [data-ln="ok"]').click(); await page.waitForTimeout(400);
    ok((await f.locator('.emb-l [data-e="tipo"]').nth(1).inputValue()) === 'Contentor azul' && (await f.locator('.emb-l [data-e="n"]').first().inputValue()) === '48' && (await f.locator('.dl-l[data-t="linhas"] [data-k="quantidade"]').first().inputValue()) === '14400', '«Criar novo tipo de embalagem» guarda o tipo sem perder a venda');
    await f.locator('.emb-l [data-act="emb-rm"]').nth(1).click(); await page.waitForTimeout(200); await guardar();
    const v1 = await page.evaluate(() => { const d = AG.L('doc').find((x) => x.codigo === 'FT E/1'), vs = AG.L('venda').filter((v) => v.doc_id === d.id); return { n: vs.length, f: vs[0].fruta, kg: vs[0].kg, v: vs[0].valor, e: C.embTxt(vs[0].embs), t: [AG.L('venda').length, AG.L('receita').length] }; });
    ok(v1.n === 1 && v1.f === 'Pera' && v1.kg === 14400 && v1.v === 5760 && v1.e === '48 palotes' && v1.t[0] === nv[0] + 1 && v1.t[1] === nv[1], 'fica um só registo de venda: a fruta, os quilos e os 48 palotes, sem outra venda nem receita');
    await ir('#vendas'); const lin = page.locator('#view table tr', { hasText: 'FT E/1' });
    ok((await lin.count()) === 1 && /48 palotes/.test(await lin.innerText()) && /300 kg em cada/.test(await lin.innerText()) && (await conta()) === '320|263|0|57', 'a lista de vendas mostra uma linha com a fruta e os palotes entregues');
    await page.screenshot({ path: join(out, '20-vendas-palotes.png'), fullPage: true });
    ok(!/palote/i.test(await page.evaluate(() => C.alertas(AG.S(), AG.cfg(), AG.hoje()).filter((a) => /sem valor/i.test(a.t)).map((a) => a.t).join())), 'os palotes não aparecem como venda sem valor');
    // lista de documentos: guia de palotes sem valor nem pagamento
    await ir('#documentos'); await page.locator('#view [data-act="doc-f"][data-v="emb"]').click(); await page.waitForTimeout(300);
    const dg = await page.locator('#view tr', { hasText: 'GT E/1' }).innerText(), dv = await page.locator('#view tr', { hasText: 'FT E/1' }).innerText();
    ok(/100 palotes/.test(dg) && /não se aplica/.test(dg) && !/€|Por pagar/.test(dg) && /48 palotes/.test(dv) && /€/.test(dv), 'nos documentos, a guia de palotes não tem valor nem fica por pagar');
    // acerto de stock: mexe no stock, não é compra nem fica por pagar, e o formulário não pergunta pelo pagamento
    await page.locator('#view [data-act="doc-f"][data-k="mov"][data-v=""]').click(); await page.waitForTimeout(200);
    const kp = () => page.locator('#view .kpis').innerText(), k0 = await kp();
    await page.locator('[data-act="doc-novo"][data-mov="Entrada"]:visible').first().click(); await page.waitForTimeout(400);
    const pg0 = await f.locator('[name="pago"]').count(); await f.locator('[name="tipo_mov"]').selectOption('Acerto de stock'); await page.waitForTimeout(300);
    const pg1 = await f.locator('[name="pago"],[name="data_venc"],[name="meio_pag"]').count(); await f.locator('[name="tipo_mov"]').selectOption('Compra'); await page.waitForTimeout(300);
    const pg2 = await f.locator('[name="pago"]').inputValue(); await f.locator('[name="tipo_mov"]').selectOption('Acerto de stock'); await page.waitForTimeout(300);
    ok(pg0 === 1 && pg1 === 0 && pg2 === 'Não', 'num acerto de stock o formulário não pede pagamento, e volta a pedir numa compra');
    await page.locator('#dlg [data-act="fechar"]').first().click(); await page.waitForTimeout(250); if (await page.locator('.conf-w').count()) await descartar();
    const stk = await page.evaluate(async () => { const p = AG.L('prod').find((x) => x.tipo !== 'Embalagem'), a = C.stock(AG.S())[p.id].stock; await AG.gravar('doc', { id: 'e2e-ac', ger: true, mov: 'Entrada', data: AG.hoje(), tipo_mov: 'Acerto de stock', codigo: 'AC E/1', valor: 90, valor_iva: 90, pago: 'Não', linhas: [{ p: p.id, produto: p.nome, quantidade: 7, valor: 90 }], servicos: [] }); return [p.nome, C.stock(AG.S())[p.id].stock - a]; });
    await ir('#painel'); await ir('#documentos'); const k1 = await kp(); await page.locator('#view [data-act="doc-f"][data-v="stock"]').click(); await page.waitForTimeout(300);
    const dac = await page.locator('#view tr', { hasText: 'AC E/1' }).innerText();
    ok(stk[1] === 7 && k0 === k1 && /não se aplica/.test(dac) && !/Por pagar/.test(dac), 'o acerto de stock mexe no stock, mas não nas compras nem no que está por pagar');
    await page.locator('#view [data-act="doc-f"][data-k="mov"][data-v="Entrada"]').click(); await page.waitForTimeout(300); ok(!(await page.locator('#view tr', { hasText: 'AC E/1' }).count()), 'a lista de compras não mostra acertos de stock');
    const rs = await page.evaluate(() => { const g = (k) => REL.gerar(k, AG.S(), AG.cfg(), AG.campanhaAtual(), AG.hoje(), {}), t = (r) => JSON.stringify(r.secoes); return [t(g('stock')).includes('AC E/1'), t(g('compras')).includes('AC E/1')]; });
    ok(rs[0] && !rs[1], 'o acerto aparece nos movimentos do relatório de stock e não no das compras'); await page.evaluate(() => AG.apagar('doc', 'e2e-ac', true));
    await page.locator('#view [data-act="doc-f"][data-k="mov"][data-v=""]').click();
    // faturar uma guia que já levou os palotes não os pede outra vez
    await page.evaluate(() => AGDR.faturarGuias(['ex-gr1'])); await page.waitForTimeout(500); await f.locator('.abas [data-aba="prod"]').click().catch(() => {}); await page.waitForTimeout(200);
    const fg = await f.innerText(); ok(!(await f.locator('.emb-l').count()) || /já foram 152 palotes/.test(fg), 'ao faturar uma guia de remessa, os palotes que já foram com ela não se repetem');
    await page.locator('#dlg [data-act="fechar"]').first().click(); await page.waitForTimeout(250); if (await page.locator('.conf-w').count()) await descartar();
    // relatório e telemóvel
    const rl = await page.evaluate(() => { const r = REL.gerar('embalagens', AG.S(), AG.cfg(), AG.campanhaAtual(), AG.hoje(), {}); const w = REL.gerar('vendas', AG.S(), AG.cfg(), AG.campanhaAtual(), AG.hoje(), {}); return { s: r.secoes.map((x) => x.titulo).join('|'), v: w.secoes.find((x) => x.titulo === 'Vendas').cols.some((c) => c.t === 'Embalagens entregues' || c.h === 'Embalagens entregues') }; });
    ok(rl.s === 'Conta por empresa|Movimentos' && rl.v, 'há um relatório de embalagens e o de vendas tem a coluna das embalagens entregues');
    const vp = page.viewportSize(); await page.setViewportSize({ width: 390, height: 844 }); await ir('#embalagens'); await page.waitForTimeout(300);
    ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'a página Embalagens cabe no telemóvel'); await page.screenshot({ path: join(out, '20-embalagens-telemovel.png'), fullPage: true }); await page.setViewportSize(vp);
    // apagar a venda na lista apaga o documento inteiro, com a entrega dos palotes
    await ir('#vendas'); const idv = await page.evaluate(() => AG.L('venda').find((v) => v.doc === 'FT E/1').id);
    await page.evaluate((id) => { const b = document.createElement('button'); b.dataset.col = 'venda'; b.dataset.id = id; AG.ACTS['gen-apagar'] ? AG.ACTS['gen-apagar'](b) : 0; }, idv); await page.waitForTimeout(400);
    const cf = await page.locator('.conf-w').innerText().catch(() => ''); await descartar(); await page.waitForTimeout(900);
    ok(/48 palotes/.test(cf) && (await page.evaluate(() => !AG.L('doc').some((d) => d.codigo === 'FT E/1') && !AG.L('venda').some((v) => v.doc === 'FT E/1'))) && (await conta()) === '320|215|0|105', 'apagar a venda apaga o documento inteiro e devolve os palotes à conta');
    await page.evaluate(async () => { const d = AG.L('doc').find((x) => x.codigo === 'GT E/1'); if (d) await AG.apagar('doc', d.id, true); });
  }
  // Colheita e vendas: conferir os quilos e fechar a colheita.
  {
    const ids = await page.evaluate(async () => { const s = AG.L('sub')[0].id, o = []; for (const [d, f, k] of [['2023-07-12', 'Ameixa', 9500], ['2023-09-02', 'Uva', 4200]]) o.push(await AG.gravar('atv', { tipo: 'colheita', data: d, fruta: f, kg: k, subs: [s] })); return o; });
    const idv = await page.evaluate(async () => { const v = AG.L('venda').find((x) => x.fruta === 'Uva' && x.doc); return AG.gravar('venda', { data: v.data, doc: v.doc, cliente: v.cliente, fruta: 'Uva', kg: 3000, valor: 900, iva: 6 }); });
    await ir('#vendas'); await page.waitForTimeout(400); const cx = page.locator('#fr-conf'), a23 = cx.locator('details[data-ano="2023"]'), t0 = await cx.innerText();
    ok(/vendido a mais/i.test(t0) && /tem mais de uma venda desta fruta/.test(t0) && /Pode faltar uma colheita/.test(t0), 'Vendas mostra a fruta vendida a mais e onde pode estar a diferença');
    { const topo = () => page.evaluate(() => [document.querySelector('.topbar'), document.querySelector('nav.side')].map((e) => Math.round(e.getBoundingClientRect().top)).join()); await page.evaluate(() => scrollTo(0, 300)); await page.waitForTimeout(150); const t1 = await topo(); await a23.locator('[data-act="fr-fechar"]').evaluate((b) => b.click()); await page.waitForTimeout(250); const t2 = await topo(), y = await page.evaluate(() => scrollY); await page.locator('#dlg [data-act="fechar"]').first().click(); await page.evaluate(() => scrollTo(0, 0)); ok(y > 0 && t1 === '0,98' && t2 === t1, 'o cabeçalho e o menu lateral continuam no sítio com uma janela aberta (' + t1 + ' · ' + t2 + ')'); }
    ok(await page.evaluate(() => { const h = [...document.querySelectorAll('#view .card h2')].map((x) => x.innerText); return h.indexOf('Colheita e vendas') >= 0 && h.indexOf('Colheita e vendas') < h.indexOf('Fruta no armazém'); }), 'o quadro «Colheita e vendas» vem antes da fruta no armazém');
    const al = await page.evaluate(() => C.alertas(AG.S(), AG.cfg(), AG.hoje()).filter((x) => /^Colheita de /.test(x.t)).map((x) => x.t).join('|')); ok(/2023 por fechar/.test(al) && /Uva: vendidos mais/.test(al) && (await page.evaluate(() => !C.alertas(AG.S(), { ...AG.cfg(), auto: { fruta: false } }, AG.hoje()).some((x) => /^Colheita de /.test(x.t)))), 'os avisos da colheita aparecem e desligam-se em Automatismos');
    await a23.locator('[data-act="fr-fechar"]').click(); const f = page.locator('#ffruta'), s1 = f.locator('.ff-f').first(); await f.waitFor();
    ok((await f.locator('.ff-f').count()) === 2 && (await s1.locator('[data-f="kg"]').inputValue()) === '9500' && (await s1.locator('select option').last().getAttribute('value')) === '__novo__', 'fechar a colheita traz cada fruta com os quilos que faltam e a lista de motivos acaba em «criar novo»');
    await s1.locator('[data-f="kg"]').fill('9000'); await s1.locator('[data-ff="mais"]').click(); ok((await s1.locator('[data-f="kg"]').nth(1).inputValue()) === '500' && /Tudo explicado/.test(await s1.locator('.ff-r').innerText()), 'uma segunda linha fica com os quilos que sobram');
    await s1.locator('select').first().selectOption('Vendida, mas sem venda registada'); await s1.locator('select').nth(1).selectOption('__novo__'); await s1.locator('.ln-box input').fill('Roubo'); await s1.locator('[data-ln="ok"]').click(); await page.waitForTimeout(300);
    await f.locator('button[type="submit"]').click(); await page.waitForTimeout(200); ok(await page.locator('#dlg').evaluate((d) => d.open), 'sem motivo não fecha');
    await f.locator('.ff-f').nth(1).locator('select').selectOption('Perda ou refugo'); await f.locator('button[type="submit"]').click(); await page.waitForTimeout(500);
    const fe = await page.evaluate(() => { const y = C.frutaAnos(AG.S(), AG.cfg()).find((x) => x.ano === 2023); return y.frutas.map((x) => x.estado + x.dif).join() + '|' + AG.L('acerto').map((x) => x.motivo + x.kg).sort().join() + '|' + AG.L('atv').filter((x) => /^2023/.test(x.data) && x.tipo === 'colheita').reduce((t, x) => t + x.kg, 0); });
    ok(fe === 'Fechado0,Fechado0|Perda ou refugo4200,Roubo500,Vendida, mas sem venda registada9000|13700', 'a colheita fica fechada com três acertos e as colheitas não mudam');
    await a23.evaluate((d) => { d.open = true; }); await page.screenshot({ path: join(out, '20-colheita-vendas.png'), fullPage: true }); await a23.locator('[data-col="acerto"]').first().click(); await page.waitForTimeout(300);
    ok(/acerto de colheita/i.test(await page.locator('#dlgt').innerText()) && (await page.locator('#dlg [data-act="del-gen"]').count()) === 1, 'cada acerto pode ser editado ou apagado'); await page.locator('#dlg [data-act="fechar"]').first().click(); await page.waitForTimeout(200);
    const vp = page.viewportSize(); await page.setViewportSize({ width: 390, height: 844 }); await page.waitForTimeout(200); ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'o quadro da colheita e das vendas cabe no telemóvel'); await page.setViewportSize(vp);
    await page.evaluate(async ([a, v]) => { for (const x of AG.L('acerto')) await AG.apagar('acerto', x.id, true); for (const x of a) await AG.apagar('atv', x, true); await AG.apagar('venda', v, true); }, [ids, idv]);
  }
  // Registo de tempos de trabalho: mês, folha de um trabalhador, correção de um dia e ficheiros.
  {
    const r = await page.evaluate(async () => { const s = AG.L('sub')[0].id, t = AG.L('trab')[0].id, o = []; for (const x of [{ data: '2023-07-03', hora_fim: '17:00', trab: [{ t, h: 8, pausa: 1, dias: 1, hd: 9 }] }, { data: '2023-07-04', hora_fim: '17:00', trab: [{ t, h: 9 }] }, { data: '2023-07-05', hora_fim: '12:00', trab: [{ t, h: 4 }] }]) o.push(await AG.gravar('atv', { tipo: 'operacao', operacao: 'Poda', subs: [s], hora_ini: '08:00', ...x })); return { t, o }; });
    await ir('#tempos'); await page.locator('#tp-mes').fill('2023-07'); await page.waitForTimeout(400); const v = page.locator('#view');
    ok(/21h00/.test(await v.innerText()) && /artigo 202/.test(await v.innerText()) && (await page.locator('[data-act="tp-ver"][data-id="' + r.t + '"]').count()) >= 1, 'o registo de tempos soma o mês de cada trabalhador e cita a lei');
    await page.locator('#tp-trab').selectOption(r.t); await page.waitForTimeout(300); const fo = await v.innerText(); ok(/Semana 27/.test(fo) && /Intervalo sem hora/.test(fo) && /Sem intervalo/.test(fo), 'a folha mostra as semanas e o que falta em cada dia'); await page.screenshot({ path: join(out, '21-registo-de-tempos.png'), fullPage: true });
    await page.locator('[data-act="tp-dia"][data-d="2023-07-04"]').click(); const f = page.locator('#ftempo'); await f.waitFor(); ok((await f.locator('[data-t="f"]').first().inputValue()) === '17:00' && /horas seguidas/.test(await f.innerText()) && (await f.locator('select[name="trab"] option').last().getAttribute('value')) === '__gerir__', 'corrigir um dia abre com o horário do caderno, e a lista de trabalhadores acaba em «criar novo»');
    await f.locator('[data-t="f"]').first().fill('12:00'); await f.locator('[data-tp="mais"]').click(); await f.locator('[data-t="i"]').nth(1).fill('11:00'); await f.locator('[data-t="f"]').nth(1).fill('17:30'); await f.locator('button[type="submit"]').click(); await page.waitForTimeout(200); ok(await page.locator('#dlg').evaluate((d) => d.open), 'períodos à mesma hora não se guardam');
    await f.locator('[data-t="i"]').nth(1).fill('13:00'); ok(/8h30.*1h00/.test(await f.locator('.tp-r').innerText()), 'o total do dia conta sem o intervalo'); await f.locator('button[type="submit"]').click(); await page.waitForTimeout(500);
    const cr = await page.evaluate(({ t, o }) => { const x = TT.registo(AG.S(), AG.cfg(), '2023-07-04', '2023-07-04').get(t).get('2023-07-04'), a = AG.L('atv').find((y) => y.id === o[1]); return [x.horas, x.origem, x.avisos.length, a.trab[0].h].join('|'); }, r); ok(cr === '510|Corrigido|0|9', 'a correção vale no registo de tempos e o caderno fica igual');
    for (const [k, rx] of [['pdf', /^registo-de-tempos-2023-07-.+\.pdf$/], ['xlsx', /^registo-de-tempos-2023-07-.+\.xlsx$/]]) { const [d] = await Promise.all([page.waitForEvent('download'), page.locator('[data-act="tp-fich"][data-f="' + k + '"]').click()]); ok(rx.test(d.suggestedFilename()), 'o registo de tempos sai em ' + k); }
    const vp = page.viewportSize(); await page.setViewportSize({ width: 390, height: 844 }); await page.waitForTimeout(200); ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'o registo de tempos cabe no telemóvel'); await page.setViewportSize(vp);
    await page.locator('#tp-trab').selectOption(''); await page.waitForTimeout(200); await page.evaluate(async ({ o }) => { for (const x of o) await AG.apagar('atv', x, true); for (const p of AG.L('presenca')) if (/^2023-07/.test(p.data)) await AG.apagar('presenca', p.id, true); }, r);
  }
  // Ler só o código QR da fatura (com a câmara): preenche o documento.
  await ir('#documentos');
  await page.locator('[data-act="doc-novo"][data-mov="Entrada"]:visible').first().click(); await page.waitForTimeout(400);
  const qv = await page.evaluate(() => { AGDR.usarQR('A:501964843*B:999999990*C:PT*D:FT*E:N*F:20261205*G:FT 2026A/123*H:JJ3MVMKB-123*I1:PT*I3:10.00*I4:0.60*I7:100.00*I8:23.00*N:23.60*O:133.60*Q:Ab1c*R:1234'); return ['codigo', 'data', 'atcud', 'nif'].map((k) => document.querySelector('#fdoc [name="' + k + '"]').value).join('|') + '|' + document.querySelectorAll('#fdoc .dl-l[data-t="linhas"]').length; });
  ok(qv === 'FT 2026A/123|2026-12-05|JJ3MVMKB-123|501964843|2' && (await page.locator('#fdoc [data-act="fat-qr"]').count()) === 1, 'o código QR da fatura (lido com a câmara) preenche número, data, ATCUD, NIF e uma linha por taxa de IVA');
  await page.locator('#dlg [data-act="fechar"]').first().click(); await page.waitForTimeout(200);
  if (await page.locator('.conf-w').count()) await descartar();
  // Subparcela como no registo de referência: um só campo «Cultura» (lista do SIFITO), variedades da cultura e valores por omissão.
  await ir('#exploracao');
  await page.evaluate(() => AG.ACTS.new({ dataset: { col: 'sub' } })); await page.waitForTimeout(800);
  const sf = page.locator('#fgen');
  ok((await sf.locator('[name="cultura_sifito"]').count()) === 0 && (await sf.locator('[name="protecao"]').inputValue()) === 'Ar livre' && (await sf.locator('[name="sistema"]').inputValue()) === 'Tradicional', 'a subparcela nova tem um só campo «Cultura» e vem com ar livre e sistema tradicional');
  await sf.locator('[name="nome"]').fill('Pereiras de teste'); await sf.locator('[name="parcela"]').selectOption('__novo__'); await sf.locator('.ln-box input').fill('Parcela teste'); await sf.locator('.ln-box [data-ln="ok"]').click(); await page.waitForTimeout(300);
  ok((await sf.locator('[name="parcela"]').inputValue()) === 'Parcela teste' && (await page.evaluate(() => AG.L('parc').some((p) => p.nome === 'Parcela teste'))), '«criar nova parcela» na lista da subparcela cria a parcela e escolhe-a'); await sf.locator('[name="area_ha"]').fill('0.5');
  await sf.locator('[name="cultura"]').fill('Pereira'); await sf.locator('[name="cultura"]').dispatchEvent('change'); await page.waitForTimeout(200);
  const nVar = await page.evaluate(() => document.querySelectorAll('#dl-var option').length);
  await sf.locator('.var-q').fill('Rocha'); await sf.locator('.var-q').press('Enter'); await page.waitForTimeout(200);
  ok(nVar >= 20 && (await sf.locator('.var-c').count()) === 1, 'escolhida a cultura, aparecem as variedades dessa cultura (' + nVar + ') e escolhe-se uma ou várias');
  ok((await sf.locator('[name="nome"]').evaluate((i) => !!i.closest('label').querySelector('.req'))) && (await sf.locator('#des-q').count()) === 1, 'campos obrigatórios marcados e pesquisa de localização no mapa');
  await sf.getByRole('button', { name: 'Guardar', exact: true }).click(); await page.waitForTimeout(800);
  const ns = await page.evaluate(() => { const s = AG.L('sub').find((x) => x.nome === 'Pereiras de teste'); return s ? [s.cultura, s.cultura_sifito, s.variedade, s.protecao].join('|') : ''; });
  ok(ns === 'Pereira|Pereira|Rocha|Ar livre', 'guarda a cultura (também para o SIFITO), a variedade e a proteção (' + ns + ')');
  // Datas com calendário e hora, como no registo de referência: data de início e de fim, cada uma com a sua hora.
  await page.evaluate(() => AG.abrirAtv({ tipo: 'operacao', data: '2026-03-10', subs: [], prods: [], trab: [], maq: [] })); await page.waitForTimeout(400);
  await page.locator('#fatv [name="data"]').click(); await page.waitForTimeout(200);
  const dp = await page.evaluate(() => { const p = document.querySelector('.dp-pop'); return p ? { mes: p.querySelector('.dp-m').selectedOptions[0].textContent, ano: p.querySelector('.dp-a').value, dias: p.querySelectorAll('.dp-d').length, dom: p.querySelector('.dp-g b').textContent, hora: !!p.querySelector('.dp-hh') } : null; });
  ok(dp && dp.mes === 'março' && dp.ano === '2026' && dp.dias === 42 && dp.dom === 'Do' && dp.hora, 'o campo de data abre um calendário (mês, ano, semana a começar ao domingo) com a hora');
  await page.locator('.dp-pop [data-dp-d="2026-03-12"]').click(); await page.selectOption('.dp-pop .dp-hh', '07'); await page.selectOption('.dp-pop .dp-mm', '30'); await page.locator('.dp-pop [data-dp-x="ok"]').click(); await page.waitForTimeout(200);
  ok((await page.locator('#fatv [name="data"]').evaluate((i) => i.value)) === '2026-03-12' && (await page.locator('#fatv [name="hora_ini"]').evaluate((i) => i.value)) === '07:30' && (await page.locator('.dp-pop').count()) === 0, 'escolher o dia e a hora no calendário preenche a data e a hora de início');
  await page.fill('#fatv [name="data_fim"]', '13/03/2026'); await page.locator('#fatv [name="data_fim"]').blur();
  ok((await page.locator('#fatv [name="data_fim"]').evaluate((i) => i.value)) === '2026-03-13' && (await page.locator('#fatv [name="hora_fim"]').count()) === 1, 'a data também se escreve à mão (dd/mm/aaaa) e há hora de fim');
  await page.locator('#dlg [data-act="fechar"]').first().click(); await page.waitForTimeout(200);
  if (await page.locator('.conf-w').count()) await descartar();
  // Desenhar uma subparcela no mapa e a área ser calculada logo.
  const areaCalc = await page.evaluate(() => AGDR.areaM2([[39, -9], [39, -8.99], [39.01, -8.99], [39.01, -9]]));
  ok(Math.abs(areaCalc / 10000 - 96.1) < 1.5, 'área geodésica de um polígono desenhado (' + Math.round(areaCalc / 100) / 100 + ' ha)');

  // Permissões por menu ao partilhar a unidade de exploração
  {
    const r = await page.evaluate(() => { const d = document.createElement('div'); d.innerHTML = AGDR.permEditor('t', { rega: 've', custos: 'v' }, 'editor'); document.body.appendChild(d); const a = AGDR.permLer(d.querySelector('.perm')); d.querySelector('[data-perm-tudo]').checked = true; const b = AGDR.permLer(d.querySelector('.perm')); d.remove(); return { a, b, m: [AGDR.menuDe('atv', { tipo: 'pulverizacao' }), AGDR.menuDe('custo', {}), AGDR.menuDe('atv', { tipo: 'colheita' }), AGDR.menuDe('presenca', {})] }; });
    ok(r.a && r.a.rega === 've' && r.a.custos === 'v' && !r.a.clima && r.b === null, 'o editor de permissões lê os menus e o que pode fazer em cada um (ver, editar, exportar)');
    ok(r.m.join() === 'fitossanidade,custos,atividades,maodeobra', 'cada registo pertence a um menu, como nas regras da base de dados');
  }

  // Página de apresentação para futuros operadores
  {
    const pa = await ctx.newPage(); pa.on('pageerror', (e) => erros.push('erro na apresentação: ' + e.message));
    await pa.goto(base + 'apresentacao.html'); await pa.waitForTimeout(300);
    ok((await pa.locator('h1').count()) === 1 && (await pa.locator('.ic svg').count()) >= 9 && (await pa.locator('a[href="index.html#entrar"]').count()) >= 1 && (await pa.locator('a[href="index.html#criar"]').count()) >= 2 && (await pa.locator('#funcionalidades, #como, #seguranca, #perguntas').count()) === 4, 'a página de apresentação mostra funcionalidades, como começar, segurança e perguntas, com ligações para entrar e criar conta');
    await pa.setViewportSize({ width: 390, height: 844 }); ok((await pa.evaluate(() => document.documentElement.scrollWidth)) <= 391, 'a apresentação cabe no telemóvel');
    await pa.close();
  }

  // Filtros de pesquisa nas listas
  {
    await ir('#atividades');
    const linhas = async () => { const t = await page.locator('#view .pag-nav').first().innerText().catch(() => ''); const m = /de (\d+)/.exec(t); return m ? Number(m[1]) : page.locator('#view table tbody tr').count(); };
    const n0 = await linhas();
    await page.locator('[data-act="f-abrir"][data-fch="atv"]').click(); await page.waitForTimeout(200);
    const grupos = await page.locator('.fpainel .fgrp legend').allInnerTexts();
    ok(['Parcela', 'Subparcela', 'Cultura', 'Trabalhador', 'Produto'].every((g) => grupos.some((x) => x.startsWith(g))), 'o caderno de campo tem filtros por parcela, subparcela, cultura, trabalhador, produto… (' + grupos.map((x) => x.replace(/\s*\d+$/, '')).join(', ') + ')');
    await page.locator('.fpainel .fgrp', { hasText: 'Subparcela' }).locator('label', { hasText: 'Pomar Sul' }).locator('input').check(); await page.waitForTimeout(300);
    const n1 = await linhas();
    ok(n1 > 0 && n1 < n0 && (await page.locator('.fbar .chip', { hasText: 'Pomar Sul' }).count()) === 1, 'filtrar por subparcela reduz a lista (' + n0 + ' → ' + n1 + ') e mostra a etiqueta do filtro');
    await page.locator('.ftxt[data-fch="atv"]').fill('zzz-nada-assim'); await page.waitForTimeout(500);
    ok((await page.locator('#view table tbody tr').count()) === 0, 'a procura por texto filtra a lista');
    await page.locator('[data-act="f-limpar"][data-fch="atv"]').click(); await page.waitForTimeout(300);
    ok((await linhas()) === n0, '«Limpar filtros» repõe a lista');
    await page.locator('[data-act="f-abrir"][data-fch="atv"]').click();
    for (const [v, ch] of [['#vendas', 'venda'], ['#custos', 'custo'], ['#stock', 'stock'], ['#documentos', 'doc'], ['#tarefas', 'tarefa'], ['#exploracao', 'subs']]) { await ir(v); ok((await page.locator('.fbar [data-act="f-abrir"][data-fch="' + ch + '"]').count()) === 1, 'filtros também em ' + v); }
  }

  // Todos os menus e submenus: abrem sem erros, com título, sem textos partidos e sem o nome de outro sistema.
  {
    const vistas = await page.evaluate(() => AG.VIEWS.filter((v) => v[0] !== 'g').map((v) => v[0]));
    const maus = [];
    for (const v of vistas) {
      const errosAntes = erros.length;
      await ir('#' + v); await page.waitForTimeout(150);
      const r = await page.evaluate(() => ({ t: document.querySelector('#vtitle').textContent.trim(), txt: document.querySelector('#main, main, body').innerText, w: document.documentElement.scrollWidth }));
      const p = [];
      if (!r.t || /A carregar/.test(r.t)) p.push('sem título');
      if (/\bundefined\b|\bNaN\b|\[object Object\]|Infinity/.test(r.txt)) p.push('texto partido: ' + (r.txt.match(/.{0,40}(\bundefined\b|\bNaN\b|\[object Object\]|Infinity).{0,40}/) || [''])[0].replace(/\s+/g, ' '));
      if (new RegExp(['w', 'i', 's', 'e', 'c', 'r', 'o', 'p'].join(''), 'i').test(r.txt)) p.push('refere outro sistema');
      if (/campanha/i.test(r.txt)) p.push('fala em campanha: ' + (r.txt.match(/.{0,40}campanha.{0,40}/i) || [''])[0].replace(/\s+/g, ' '));
      if (erros.length > errosAntes) p.push('erro de JavaScript');
      if (p.length) maus.push(v + ' → ' + p.join('; '));
    }
    ok(!maus.length, 'os ' + vistas.length + ' menus e submenus abrem bem' + (maus.length ? ':\n      ' + maus.join('\n      ') : ''));
  }

  await page.setViewportSize({ width: 390, height: 844 });
  // todas as páginas: datas à portuguesa (menos o exemplo do formato ano-mês-dia, em País, hora e moeda), sem valores partidos e sem nomes de sistemas de fora
  const pgs = await page.evaluate(async () => { const maus = [], antes = location.hash; for (const h of Object.keys(AG.RENDER).filter((x) => x !== 'admin')) { document.querySelectorAll('dialog[open]').forEach((d) => d.close()); location.hash = h; await new Promise((r) => setTimeout(r, 120)); const t = document.getElementById('view').innerText.replace('ano-mês-dia (2026-12-31)', ''), m = t.match(/\b20\d\d-\d\d-\d\d\b|undefined|\bNaN\b|\[object|wisecrop|github|supabase/i); if (m) maus.push(h + ': ' + m[0]); } location.hash = antes; return maus; });
  ok(pgs.length === 0, 'todas as páginas mostram datas à portuguesa e valores completos' + (pgs.length ? ' (' + pgs.join(', ') + ')' : ''));
  for (const h of ['#painel', '#rentabilidade', '#atividades', '#stock', '#sifito', '#relatorios', '#rega', '#fitossanidade', '#catalogos', '#documentos']) {
    await ir(h);
    const w = await page.evaluate(() => document.documentElement.scrollWidth);
    ok(w <= 391, 'sem deslocação lateral no telemóvel em ' + h + ' (' + w + ' px)');
  }
  await ir('#painel');
  await page.screenshot({ path: join(out, '3-telemovel.png'), fullPage: true });

  await page.setViewportSize({ width: 1280, height: 900 });
  // registo de custo: tipo de registo, categoria, tipo e valores com IVA ligados; dois itens de uma vez
  await ir('#custos');
  await page.locator('#topctl button[data-act="new"][data-col="custo"], button.b.p[data-col="custo"]').first().click();
  await dlg.locator('[data-act="cc-cats"]').click();
  ok((await dlg.locator('.cc-card').count()) === 6, 'o custo abre a escolha de categoria com 6 cartões');
  await dlg.locator('[data-act="cc-cat"][data-c="Serviços"]').click();
  ok((await dlg.locator('.cc-tipo', { hasText: 'Energia' }).count()) === 1, 'cada categoria mostra os seus tipos de custo');
  await dlg.locator('.cc-tipo', { hasText: 'Energia' }).click();
  const ivc = await dlg.locator('.cc-item [name="iva"]').first().inputValue(); await dlg.locator('.cc-item [name="iva"]').first().fill('23');
  await dlg.locator('.cc-item [name="valor"]').first().fill('100');
  ok((await dlg.locator('.cc-item [name="valor_iva"]').first().inputValue()) === '123' && ivc === '', 'num custo novo o IVA vem em branco; depois de o indicar (23 %), o valor com IVA calcula-se sozinho');
  await dlg.locator('[data-act="cc-add"]').click();
  const it2 = dlg.locator('.cc-item').nth(1);
  await it2.locator('[name="tipo"]').selectOption('Água');
  ok((await it2.locator('[name="iva"]').inputValue()) === '', 'o segundo item também começa sem taxa de IVA'); await it2.locator('[name="iva"]').fill('23');
  await it2.locator('[name="valor_iva"]').fill('61.5');
  ok((await it2.locator('[name="valor"]').inputValue()) === '50', 'valor sem IVA calcula-se a partir do valor com IVA');
  await dlg.locator('footer .b.p').click();
  await page.waitForTimeout(400);
  ok((await page.locator('#view td', { hasText: 'Energia' }).count()) >= 1 && (await page.locator('#view td', { hasText: 'Água' }).count()) >= 1, 'os dois itens de custo ficam na lista com o tipo');
  // venda de fruta sem valor: alerta que fica até se inserir o valor
  await page.evaluate(() => AG.gravar('venda', { data: AG.hoje(), cliente: 'Cliente teste', fruta: 'Pêra', kg: 1000, valor: '' }));
  await ir('#painel');
  ok((await page.locator('.al', { hasText: 'Venda sem valor' }).count()) >= 1, 'venda sem valor fica com alerta no painel');
  await page.locator('.al', { hasText: 'Venda sem valor' }).first().locator('[data-act="edit"]').click();
  await dlg.locator('[name="valor"]').fill('450'); if (await dlg.locator('[name="iva"]').count()) await dlg.locator('[name="iva"]').fill('6'); else await dlg.locator('[data-act="doc-iva"][data-v="6"]').click().catch(() => {});
  await dlg.locator('footer .b.p').click();
  await page.waitForTimeout(400);
  ok((await page.locator('.al', { hasText: 'Venda sem valor' }).count()) === 0, 'o alerta desaparece quando se insere o valor');
  // Ordens de trabalho (quiosque): criar, iniciar, pausar, retomar e terminar; a ordem passa a atividade com as horas.
  await ir('#ordens');
  await page.locator('[data-act="ot-novo"]').first().click(); await page.waitForTimeout(300);
  await page.fill('#ot-op', 'Monda de teste');
  await page.evaluate(() => { document.querySelector('.ot-novo [data-ot="subs"] input').checked = true; const t = document.querySelector('.ot-novo [data-ot="trab"] input'); if (t) t.checked = true; });
  await page.locator('[data-act="ot-criar"]').click(); await page.waitForTimeout(400);
  ok((await page.locator('.ot-c', { hasText: 'Monda de teste' }).count()) === 1, 'cria uma ordem de trabalho');
  for (const b of ['ot-inicio', 'ot-pausa', 'ot-retoma']) { await page.locator('.ot-c', { hasText: 'Monda de teste' }).locator('[data-act="' + b + '"]').click(); await page.waitForTimeout(400); }
  await page.locator('.ot-c', { hasText: 'Monda de teste' }).locator('[data-act="ot-fim"]').click(); await page.waitForTimeout(200);
  await page.locator('.conf [data-r="1"]').click(); await page.waitForTimeout(600);
  const atvOT = await page.evaluate(() => AG.L('atv').filter((a) => a.ordem && a.operacao === 'Monda de teste').map((a) => ({ n: (a.trab || []).length, subs: (a.subs || []).length })));
  ok(atvOT.length === 1 && atvOT[0].subs === 1, 'ao terminar, a ordem passa a uma atividade com as subparcelas e a equipa');
  await ir('#dados');
  ok((await page.getByRole('button', { name: 'Apagar os registos de exemplo antigos' }).count()) === 0 && /Está agora na unidade de demonstração/.test(await page.locator('#view').innerText()), 'na unidade de demonstração, Importar e cópias não oferece apagar os registos de exemplo');
  // mudar o custo por hora de um trabalhador: pergunta onde vale; e o IVA fica gravado em cada registo
  {
    await page.evaluate(() => AG.gravar('atv', { id: 'tst-pr', tipo: 'operacao', operacao: 'Teste de preços', data: AG.hoje(), subs: ['ex-s1'], prods: [], maq: [{ m: 'ex-m1', h: 1 }], trab: [{ t: 'ex-t1', h: 2 }] }));
    const custo = () => page.evaluate(() => { const Sx = AG.S(); return C.custoAtv(AG.ST.data.atv.get('tst-pr'), C.index(Sx), C.stock(Sx), AG.cfg()).mo; });
    const linha = () => page.evaluate(() => { const a = AG.ST.data.atv.get('tst-pr'); return { ch: a.trab[0].ch, ivaT: a.trab[0].iva, ivaM: a.maq[0].iva, ficha: AG.ST.data.trab.get('ex-t1').custo_hora }; });
    const l0 = await linha(), c0 = await custo();
    ok(l0.ivaT === 0 && l0.ivaM === 23, 'um registo novo grava a taxa de IVA de cada linha');
    const mudar = async (v) => { await page.evaluate(() => AG.abrirForm('trab', AG.ST.data.trab.get('ex-t1'))); await page.waitForSelector('#fgen [name="custo_hora"]'); await page.fill('#fgen [name="custo_hora"]', String(v)); await page.locator('#dlg button[type="submit"]').first().click(); await page.waitForSelector('#dlgpreco[open]'); };
    await mudar(l0.ficha + 2);
    const larg = await page.locator('#dlgpreco input[type="radio"]').first().evaluate((e) => e.getBoundingClientRect().width);
    ok(larg < 30 && (await page.locator('#dlgpreco input[type="radio"]').count()) === 3, 'mudar o custo por hora pergunta: futuros, já feitos ou ambos');
    await page.screenshot({ path: join(out, 'preco-dialogo.png') });
    await page.locator('#dlgpreco button[value="cancelar"]').click(); await page.waitForTimeout(200);
    ok((await linha()).ficha === l0.ficha && (await page.locator('#dlg[open]').count()) === 1, 'cancelar não muda nada e a ficha continua aberta');
    await page.locator('#dlg button[type="submit"]').first().click(); await page.waitForSelector('#dlgpreco[open]');
    await page.locator('#dlgpreco button[value="ok"]').click(); await page.waitForTimeout(500);
    const l1 = await linha();
    ok(l1.ficha === l0.ficha + 2 && l1.ch === l0.ficha && Math.abs((await custo()) - c0) < 0.001, 'só nos futuros: a ficha muda e o registo antigo mantém o custo');
    await mudar(l0.ficha + 5); await page.check('#dlgpreco input[value="feitos"]');
    if (await page.locator('#dlgpreco input[name="outros"]').count()) await page.check('#dlgpreco input[name="outros"]');
    await page.screenshot({ path: join(out, 'preco-dialogo2.png') });
    await page.locator('#dlgpreco button[value="ok"]').click(); await page.waitForTimeout(500);
    const l2 = await linha(); ok(l2.ficha === l0.ficha + 2 && l2.ch === l0.ficha + 5, 'só nos já feitos, incluindo os que têm outro valor: o registo muda e a ficha fica como estava');
    // o Estado muda a taxa: o registo antigo fica com a dele, mesmo depois de reaberto e gravado
    await page.evaluate(() => AG.gravar('cfg', { ...(AG.ST.data.cfg.get('geral') || {}), id: 'geral', iva_maq: 21 }));
    await page.evaluate(() => AG.abrirAtv(AG.ST.data.atv.get('tst-pr'))); await page.waitForTimeout(600);
    const guardou = await page.evaluate(async () => { const o = AG.lerAtv(); await AG.gravar('atv', o); return AG.ST.data.atv.get('tst-pr').maq[0].iva; });
    ok(guardou === 23, 'reabrir e gravar um registo antigo não troca a taxa de IVA que ele tinha');
    await page.evaluate(() => { document.querySelector('#dlg').close(); }); 
    await page.evaluate(async (f) => { await AG.gravar('cfg', { ...AG.ST.data.cfg.get('geral'), iva_maq: 23 }); await AG.gravar('trab', { ...AG.ST.data.trab.get('ex-t1'), custo_hora: f }); await AG.apagar('atv', 'tst-pr', true); }, l0.ficha);
  }
  // limites do SIFITO: um produto ligado recebe sozinho o IS, a dose e o n.º de aplicações de cada cultura
  {
    await page.evaluate(async () => { document.querySelectorAll('dialog[open]').forEach((d) => d.close()); await AG.gravar('prod', { id: 'tst-lim', nome: 'Afinto teste', tipo: 'Fitossanitário', unidade: 'kg', sifito_k: 'AV1791', num_aut: 'AV 1791' }); });
    await page.evaluate(() => LIM.correr());
    const lp = await page.evaluate(() => { const p = AG.ST.data.prod.get('tst-lim'), s = AG.L('sub').find((x) => x.cultura === 'Pereira'), a = AG.L('sub').find((x) => x.cultura === 'Ameixeira'); return { lim: !!p.lim, is: p.is_dias, ps: C.limDe(p, s, 'is'), as: C.limDe(p, a, 'is'), ap: p.max_apl }; });
    ok(lp.lim && lp.is > 0 && lp.ps > 0 && lp.as > 0 && lp.ap > 0, 'os limites do SIFITO entram sozinhos na ficha (pereira ' + lp.ps + ' dias, ameixeira ' + lp.as + ' dias)');
    ok((await page.evaluate(() => LIM.correr())) === 0, 'sem novidades no catálogo não volta a gravar');
    await page.evaluate(() => AG.gravar('atv', { id: 'tst-lima', tipo: 'pulverizacao', data: AG.hoje(), subs: [AG.L('sub').find((x) => x.cultura === 'Pereira').id], prods: [{ p: 'tst-lim', q: 0.05 }], trab: [], maq: [] }));
    ok(await page.evaluate(() => C.alertas(AG.S(), AG.cfg(), AG.hoje()).some((x) => /Intervalo de segurança de Afinto teste/.test(x.t))), 'e o alerta do intervalo de segurança passa a aparecer');
    await ir('#catalogos'); await page.evaluate(() => { const b = document.createElement('button'); b.dataset.id = 'tst-lim'; AG.ACTS['cat-edit'](b); }); await page.waitForSelector('#fprod');
    await page.locator('#fprod .abas [data-aba="aut"]').click(); await page.waitForTimeout(200);
    ok(/Limites oficiais nas suas culturas/.test(await page.locator('#fprod .aba-p[data-aba="aut"]').innerText()), 'a ficha mostra os limites de cada cultura');
    await page.screenshot({ path: join(out, 'limites-ficha.png') });
    await page.evaluate(async () => { document.querySelector('#dlg').close(); await AG.apagar('atv', 'tst-lima', true); await AG.apagar('prod', 'tst-lim', true); });
  }
  // registo eletrónico dos tratamentos (UE 2023/564): OEPP e BBCH no formulário, página com o que falta e Excel no modelo da DGAV
  {
    await page.evaluate(async () => {
      document.querySelectorAll('dialog[open]').forEach((d) => d.close()); RU.mapa = { Pereira: 'PYUCO', Ameixeira: 'PRNDO', Videira: 'VITVI' };
      AG.abrirAtv({ tipo: 'pulverizacao', data: AG.hoje(), subs: ['ex-s1'], prods: [{ p: 'ex-p2', q: 0.3, mot: 'Psila' }], trab: [], maq: [] });
    });
    await page.waitForTimeout(500); const d = page.locator('#dlg');
    ok(/PYUCO/.test(await d.locator('#ru-box').innerText()), 'o tratamento mostra o código OEPP da cultura e pede o estado BBCH');
    ok(/falta .*estado BBCH/.test(await d.locator('#ru-falta').innerText()), 'o formulário diz o que falta para o registo eletrónico');
    await d.locator('[name="bbch__Pereira"]').selectOption({ label: '59 – Balão: a maioria das flores em forma de balão' });
    await marcarSub(d, 'Pomar Sul'); await page.waitForTimeout(300);
    ok((await d.locator('#ru-box select').count()) === 2 && (await d.locator('[name="bbch__Pereira"]').inputValue()).startsWith('59'), 'com outra cultura aparece outro estado e o primeiro mantém-se');
    await d.locator('[name="bbch__Ameixeira"]').selectOption('__novo__'); await d.locator('.ln-box input').fill('66 – 60 % das flores abertas'); await d.locator('.ln-box [data-ln="ok"]').click(); await page.waitForTimeout(300);
    ok((await d.locator('[name="bbch__Ameixeira"]').inputValue()).startsWith('66'), '«criar novo» junta um estado BBCH à lista sem perder o registo');
    await page.screenshot({ path: join(out, 'registo-ue-form.png') });
    await d.locator('footer button[type="submit"]').click(); await page.waitForTimeout(500);
    const f = await page.evaluate(() => { const a = AG.L('atv').find((x) => x.fit && Object.values(x.fit).some((y) => y.b === '66')); return a ? { id: a.id, fit: a.fit, sobra: Object.keys(a).some((k) => k.startsWith('bbch__')) } : null; });
    ok(f && f.fit['ex-s1'].b === '59' && f.fit['ex-s1'].o === 'PYUCO' && f.fit['ex-s2'].o === 'PRNDO' && !f.sobra, 'a cultura, o código OEPP e o BBCH ficam gravados no tratamento');
    await ir('#registoue'); await page.waitForTimeout(300);
    const t = await page.locator('#view').innerText();
    ok(/por completar/.test(t) && /O que falta nas fichas/.test(t) && /N.º de autorização do estabelecimento/.test(t), 'a página do registo eletrónico mostra o que falta nas fichas e nos tratamentos');
    await page.screenshot({ path: join(out, 'registo-ue.png'), fullPage: true });
    const s1 = page.locator('select[data-ru="ex-a10"]').first(); await s1.selectOption({ label: '00 – Repouso: gomos fechados' }); await page.waitForTimeout(500);
    ok((await page.evaluate(() => AG.ST.data.atv.get('ex-a10').fit['ex-s1'].b)) === '00', 'o estado BBCH pode ser preenchido na própria lista');
    const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('[data-act="rel-fich"][data-id="registoue"][data-f="xlsx"]').first().click()]);
    const cam = join(out, 'registo-ue.xlsx'); await dl.saveAs(cam); const bytes = await readFile(cam); ok(bytes.length > 3000 && bytes.includes('Tratamento de superf') && bytes.includes('PYUCO'), 'o Excel sai no modelo da DGAV, com os códigos OEPP');
    await page.evaluate((id) => AG.apagar('atv', id, true), f && f.id);
  }
  // registos repetidos: pergunta ao guardar, com os dois lado a lado, e página para rever os que já existem
  {
    const n = (c) => page.evaluate((x) => AG.L(x).length, c), base = { tipo: 'operacao', operacao: 'Triturar', data: '2025-03-04', hora_ini: '09:00', hora_fim: '11:00', subs: ['ex-s1'], prods: [], trab: [{ t: 'ex-t1', h: 2 }], maq: [{ m: 'ex-m1', h: 2 }] };
    await page.evaluate(async (o) => { document.querySelectorAll('dialog[open]').forEach((d) => d.close()); await AG.gravar('atv', { ...o, id: 'tst-r1' }); AG.abrirAtv({ ...o, notas: 'outra vez' }); }, base); await page.waitForTimeout(500);
    const n0 = await n('atv'), g = page.locator('#dlg footer button[type="submit"]'), rep = page.locator('#dlgrep');
    await g.click(); await rep.waitFor(); const tx = await rep.innerText();
    ok(/Já existe um registo igual/.test(tx) && /Triturar/.test(tx) && /09:00–11:00/.test(tx) && (await rep.locator('tr.rep-dif').count()) === 1, 'ao guardar um registo igual, mostra os dois lado a lado e assinala a diferença');
    await page.screenshot({ path: join(out, 'repetido-pergunta.png') });
    await rep.locator('[data-r="voltar"]').click(); await page.waitForTimeout(200);
    ok((await n('atv')) === n0 && (await page.locator('#dlg [name="notas"]').inputValue()) === 'outra vez', '«Voltar ao formulário» não guarda nem perde o que estava escrito');
    await g.click(); await rep.locator('[data-r="nao"]').click(); await page.waitForTimeout(300);
    ok((await n('atv')) === n0 && !(await page.evaluate(() => document.getElementById('dlg').open)), '«É o mesmo» fecha sem guardar');
    await page.evaluate((o) => AG.abrirAtv({ ...o }), base); await page.waitForTimeout(400); await g.click(); await rep.locator('[data-r="guardar"]').click(); await page.waitForTimeout(500);
    ok((await n('atv')) === n0 + 1 && (await page.evaluate(() => RP.grupos(AG.S()).filter((x) => x.rs.some((o) => o.id === 'tst-r1')).length)) === 0, '«É diferente» guarda e não volta a perguntar pelo mesmo par');
    await page.evaluate(async () => { for (const a of AG.L('atv').filter((x) => x.operacao === 'Triturar' && x.data === '2025-03-04')) await AG.apagar('atv', a.id, true); });
    // documento com o mesmo número
    await page.evaluate(async () => { await AG.gravar('doc', { id: 'tst-rd', mov: 'Entrada', tipo_doc: 'Fatura', tipo_mov: 'Compra', codigo: 'FT R/1', entidade: 'Loja repetida', data: '2025-03-01', linhas: [], servicos: [{ desc: 'Oficina', cat: 'Serviços', valor: 10, iva: 23, valor_iva: 12.3 }], valor_iva: 12.3, ger: 1 }); AGDR.abrirDoc(AGDR.novoDoc('Entrada', { entidade: 'loja repetida', codigo: 'ft r1', servicos: [{ desc: 'Oficina', cat: 'Serviços', valor: 10, iva: 23, valor_iva: 12.3 }] })); }); await page.waitForTimeout(400);
    const nd = await n('doc'); await page.locator('#fdoc footer button[type="submit"]').last().click(); await rep.waitFor();
    ok(/Já existe um documento igual/.test(await rep.innerText()) && /12,30/.test(await rep.innerText()), 'a mesma fatura com o número escrito de outra maneira é reconhecida, com o total com IVA');
    await rep.locator('[data-r="nao"]').click(); await page.waitForTimeout(300); ok((await n('doc')) === nd, 'o documento repetido não fica guardado');
    // custo repetido
    await page.evaluate(async () => { await AG.gravar('custo', { id: 'tst-rc', data: '2025-03-01', desc: 'Seguro do trator', cat: 'Outros', tipo: 'Outros', valor: 100, iva: 0, valor_iva: 100, subs: [] }); AGDR.intercetar.custo.editar({ data: '2025-03-01', desc: 'Seguro do trator', cat: 'Outros', tipo: 'Outros', valor: 100, iva: 0, valor_iva: 100, subs: [] }); }); await page.waitForTimeout(400);
    const nc = await n('custo'); await page.locator('#fcusto footer button[type="submit"]').last().click(); await rep.waitFor(); await rep.locator('[data-r="nao"]').click(); await page.waitForTimeout(300); ok((await n('custo')) === nc && !(await page.evaluate(() => document.getElementById('dlg').open)), 'o custo repetido não fica guardado');
    // página: juntar num só, desfazer e confirmar que são diferentes
    await page.evaluate(async (o) => { await AG.gravar('atv', { ...o, id: 'tst-j1', trab: [], maq: [], prods: [{ p: 'ex-p1', q: 2 }] }); await AG.gravar('atv', { ...o, id: 'tst-j2', notas: 'Do trator' }); await AG.gravar('anexo', { id: 'tst-ja', col: 'atv', rid: 'tst-j2', nome: 'foto.jpg' }); await AG.gravar('doc', { ...AG.ST.data.doc.get('tst-rd'), id: 'tst-rd2' }); }, base);
    await ir('#repetidos'); await page.waitForTimeout(400); const cj = page.locator('.rep-g[data-ids*="tst-j1"]');
    ok((await cj.count()) === 1 && /completam-se/.test(await cj.innerText()) && /FT R\/1/.test(await page.locator('#view').innerText()) && /Compras a mais/i.test(await page.locator('#view').innerText()), 'a página mostra os repetidos do caderno e dos documentos e o que contam a mais');
    await page.screenshot({ path: join(out, 'repetidos.png'), fullPage: true });
    await cj.locator('[data-act="edit"][data-col="atv"]').first().click(); await page.waitForTimeout(400);
    ok(await page.evaluate(() => { const d = document.querySelector('#dlg'), sim = d.open && !!d.querySelector('[name="data"]'); delete d.dataset.sujo; if (d.open) d.close(); return sim; }), 'em Registos repetidos, «Abrir» mostra o registo de campo');
    ok(await page.evaluate(() => C.alertas(AG.S(), AG.cfg(), AG.hoje(), null).some((a) => a.ir === '#repetidos')), 'o sino avisa que há repetidos por rever');
    await cj.locator('[data-act="rep-juntar"]').click(); await page.locator('.conf-w [data-r="1"]').click(); await page.waitForTimeout(700);
    const j = await page.evaluate(() => ({ a: AG.ST.data.atv.get('tst-j1'), b: !!AG.ST.data.atv.get('tst-j2'), x: AG.ST.data.anexo.get('tst-ja').rid }));
    ok(j.a.prods.length === 1 && j.a.trab.length === 1 && j.a.maq.length === 1 && j.a.notas === 'Do trator' && !j.b && j.x === 'tst-j1', '«Juntar num só» completa o registo que fica e passa-lhe os anexos');
    await page.locator('#toast button').click(); await page.waitForTimeout(700);
    ok(await page.evaluate(() => { const a = AG.ST.data.atv.get('tst-j1'); return a.trab.length === 0 && !a.notas && !!AG.ST.data.atv.get('tst-j2') && AG.ST.data.anexo.get('tst-ja').rid === 'tst-j2'; }), '«Desfazer» repõe os dois registos e os anexos');
    await page.locator('.rep-g[data-ids*="tst-j1"] [data-act="rep-ok"]').click(); await page.waitForTimeout(500); ok((await page.locator('.rep-g[data-ids*="tst-j1"]').count()) === 0, '«São diferentes» tira o caso da lista e mantém os dois');
    await page.locator('.rep-g[data-ids*="tst-rd2"] [data-act="rep-apagar"]').last().click(); await page.locator('.conf-w [data-r="1"]').click(); await page.waitForTimeout(600); ok((await page.evaluate(() => ['tst-rd', 'tst-rd2'].filter((i) => AG.ST.data.doc.get(i)).length)) === 1, '«Apagar este» apaga só o escolhido');
    await page.evaluate((o) => AG.gravar('atv', { ...o, id: 'tst-j3' }), base); await page.setViewportSize({ width: 390, height: 800 }); await page.waitForTimeout(400); await page.screenshot({ path: join(out, 'repetidos-telemovel.png'), fullPage: true }); ok((await page.evaluate(() => document.documentElement.scrollWidth)) <= 391, 'a página dos repetidos cabe no telemóvel'); await page.evaluate((o) => AG.abrirAtv({ ...o }), base); await page.waitForTimeout(400); await page.locator('#dlg footer button[type="submit"]').click(); await rep.waitFor(); await page.screenshot({ path: join(out, 'repetido-telemovel.png') });
    ok(await rep.evaluate((d) => d.getBoundingClientRect().right <= innerWidth + 1 && d.querySelector('footer').getBoundingClientRect().bottom <= innerHeight + 1), 'a pergunta cabe no telemóvel'); await rep.locator('[data-r="nao"]').click(); await page.setViewportSize({ width: 1280, height: 900 });
    await page.evaluate(async () => { for (const [c, i] of [['atv', 'tst-j1'], ['atv', 'tst-j2'], ['atv', 'tst-j3'], ['anexo', 'tst-ja'], ['doc', 'tst-rd'], ['doc', 'tst-rd2'], ['custo', 'tst-rc']]) if (AG.ST.data[c].get(i)) await AG.apagar(c, i, true); });
  }
  // os repetidos aparecem sozinhos: janela ao abrir, aviso nas listas, marca em cada linha e fichas repetidas
  {
    const jan = page.locator('#dlgcasos'), y = new Date().getFullYear(), d1 = y + '-02-10';
    await page.evaluate(async (d) => { document.querySelectorAll('dialog[open]').forEach((x) => x.close()); AG.REP_ESPERA = 300; const v = { data: d, fruta: 'Ameixa', kg: 1200, valor: 600, iva: 6, cliente: 'Cooperativa de teste', doc: 'FT 77' };
      await AG.gravar('venda', { ...v, id: 'tst-v1' }); await AG.gravar('venda', { ...v, id: 'tst-v2', lote: 'L9' });
      await AG.gravar('ent', { id: 'tst-e1', nome: 'Viveiros Teste, Lda.', nif: '501234567', email: 'a@teste.pt', tipo: 'Fornecedor' }); await AG.gravar('ent', { id: 'tst-e2', nome: 'VIVEIROS TESTE', nif: 'PT 501234567', email: 'b@teste.pt', tipo: 'Outro' }); await AG.gravar('custo', { id: 'tst-ec', data: d, desc: 'Estacas', cat: 'Outros', valor: 50, iva: 6, valor_iva: 53, fornecedor: 'VIVEIROS TESTE', subs: [] }); }, d1);
    await ir('#vendas'); await jan.waitFor({ timeout: 4000 }); const t1 = await jan.innerText();
    ok(/Parecem repetidos: 1 de 2/.test(t1) && /Ameixa/.test(t1) && /636,00/.test(t1) && /não apaga nada sozinho/.test(t1), 'os repetidos aparecem sozinhos ao utilizador, primeiro os que mexem mais dinheiro, com o valor com IVA');
    await page.screenshot({ path: join(out, 'repetidos-janela.png') });
    await jan.locator('[data-r="seg"]').click(); ok(/Viveiros/i.test(await jan.innerText()) && /ficam divididos/.test(await jan.innerText()), 'na mesma janela aparece a entidade criada duas vezes com o mesmo NIF');
    await jan.locator('footer [data-r="fechar"]').click(); await page.waitForTimeout(700); await page.evaluate(() => AG.render()); await page.waitForTimeout(900);
    ok((await jan.count()) === 0, '«Mais tarde» não volta a abrir a janela pelos mesmos casos');
    ok(/Há uma venda que parece repetida/.test(await page.locator('.rep-av').innerText()) && /636,00/.test(await page.locator('.rep-av').innerText()) && (await page.locator('#view tbody .rep-p:visible').count()) === 2, 'a lista de vendas tem o aviso no cimo e a marca «Repetido?» nas duas linhas');
    await page.screenshot({ path: join(out, 'repetidos-vendas.png') });
    await page.locator('#view tbody .rep-p:visible').first().click(); await jan.waitFor(); ok(/Parece repetido/.test(await jan.innerText()) && /L9/.test(await jan.innerText()), 'a marca abre os dois registos lado a lado');
    await jan.locator('[data-act="rep-apagar"]').last().click(); await jan.locator('.conf-w [data-r="1"]').click(); await page.waitForTimeout(700);
    ok((await page.evaluate(() => ['tst-v1', 'tst-v2'].filter((i) => AG.ST.data.venda.get(i)).length)) === 1 && (await jan.count()) === 0 && (await page.locator('.rep-av').count()) === 0 && (await page.locator('#toast button').isVisible()), 'apagar um deles na janela resolve o caso, tira os avisos e deixa «Desfazer»');
    await page.locator('#toast button').click(); await page.waitForTimeout(900); ok((await page.locator('.rep-av').count()) === 1, '«Desfazer» repõe a venda e o aviso');
    await ir('#entidades'); await page.waitForTimeout(500); await page.locator('.rep-av [data-act="rep-comparar"]').click(); await jan.waitFor(); await jan.locator('[data-act="rep-ficha"]').click(); await jan.locator('.conf-w [data-r="1"]').click(); await page.waitForTimeout(900);
    const e = await page.evaluate(() => { const xs = AG.L('ent').filter((x) => /viveiros teste/i.test(x.nome)); return { n: xs.length, x: xs[0], f: AG.ST.data.custo.get('tst-ec').fornecedor }; });
    ok(e.n === 1 && e.f === e.x.nome && /Fornecedor/.test(e.x.funcoes || e.x.tipo) && JSON.stringify(e.x).includes('a@teste.pt') && JSON.stringify(e.x).includes('b@teste.pt'), 'juntar as fichas passa os registos para a que fica e guarda os dois contactos');
    await page.locator('#toast button').click(); await page.waitForTimeout(900); ok(await page.evaluate(() => AG.L('ent').filter((x) => /viveiros teste/i.test(x.nome)).length === 2 && AG.ST.data.custo.get('tst-ec').fornecedor === 'VIVEIROS TESTE'), '«Desfazer» repõe as duas fichas e o custo');
    await page.setViewportSize({ width: 390, height: 800 }); await ir('#painel'); await page.waitForTimeout(500); await page.locator('.rep-av [data-act="rep-comparar"]').click(); await jan.waitFor(); await page.waitForTimeout(200); await page.screenshot({ path: join(out, 'repetidos-janela-telemovel.png') });
    ok(await jan.evaluate((d) => d.getBoundingClientRect().right <= innerWidth + 1 && d.querySelector('footer').getBoundingClientRect().bottom <= innerHeight + 1) && (await page.evaluate(() => document.documentElement.scrollWidth)) <= 391, 'a janela e o aviso do Início cabem no telemóvel');
    await jan.locator('footer [data-r="fechar"]').click(); await page.setViewportSize({ width: 1280, height: 900 });
    await page.evaluate(async () => { for (const [c, i] of [['venda', 'tst-v1'], ['venda', 'tst-v2'], ['ent', 'tst-e1'], ['ent', 'tst-e2'], ['custo', 'tst-ec']]) if (AG.ST.data[c].get(i)) await AG.apagar(c, i, true); delete AG.REP_ESPERA; });
  }
  // horas sobrepostas: a mesma pessoa em dois trabalhos à mesma hora
  {
    const y = new Date().getFullYear(), d = y + '-02-12', ler = () => page.evaluate(() => ['tst-h1', 'tst-h2'].map((i) => AG.ST.data.atv.get(i).trab[0].h).join());
    await page.evaluate(async (d) => { const a = { tipo: 'operacao', operacao: 'Poda', data: d, hora_ini: '08:00', hora_fim: '12:00', subs: ['ex-s1'], prods: [], trab: [{ t: 'ex-t1', h: 4 }], maq: [] }; await AG.gravar('atv', { ...a, id: 'tst-h1' }); await AG.gravar('atv', { ...a, id: 'tst-h2', operacao: 'Monda' }); }, d);
    await ir('#maodeobra'); await page.waitForTimeout(500); ok(/Há um dia com horas sobrepostas/.test(await page.locator('.rep-av').first().innerText()) && /4 h a mais|4,0 h a mais/.test(await page.locator('.rep-av').first().innerText()), 'a Mão de obra avisa quando a mesma pessoa está em dois trabalhos à mesma hora');
    await page.locator('.rep-av [data-act="rep-horas"]').click(); await page.waitForTimeout(600); const c = page.locator('.rep-h[data-ids*="tst-h1"]'); await page.screenshot({ path: join(out, 'horas-sobrepostas.png'), fullPage: true });
    ok((await c.count()) === 1 && /08:00–12:00/.test(await c.innerText()) && /com IVA/.test(await c.innerText()), 'mostra o dia, os dois trabalhos e o custo a mais com IVA');
    await c.locator('[data-act="rep-hdiv"]').click(); await page.locator('.conf-w [data-r="1"]').click(); await page.waitForTimeout(700); ok((await ler()) === '2,2' && (await c.count()) === 0, '«Repartir as horas» deixa em cada trabalho as horas que lhe cabem');
    await page.locator('#toast button').click(); await page.waitForTimeout(700); ok((await ler()) === '4,4' && (await c.count()) === 1, '«Desfazer» repõe as horas');
    await c.locator('[data-act="rep-hok"]').click(); await page.waitForTimeout(600); ok((await c.count()) === 0 && (await ler()) === '4,4', '«Está certo assim» deixa as horas e não volta a avisar');
    await page.evaluate(async () => { for (const i of ['tst-h1', 'tst-h2']) await AG.apagar('atv', i, true); });
    // um de manhã e outro à tarde: a linha da manhã ficou com o dia inteiro
    await page.evaluate(async (d) => { const a = { tipo: 'operacao', operacao: 'Poda', data: d, prods: [], maq: [] }; await AG.gravar('atv', { ...a, id: 'tst-h1', subs: ['ex-s1'], hora_ini: '08:00', hora_fim: '12:00', trab: [{ t: 'ex-t1', h: 9, ini: '08:00', fim: '17:00' }] }); await AG.gravar('atv', { ...a, id: 'tst-h2', subs: ['ex-s2'], hora_ini: '14:00', hora_fim: '18:00', trab: [{ t: 'ex-t1', h: 4, ini: '14:00', fim: '18:00' }] }); AG.render(); }, d); await page.waitForTimeout(500);
    ok(/horas diferentes/.test(await page.locator('.rep-hc[data-causa="horario"]').innerText()) && /9,0 → 4,0 h/.test(await c.innerText()) && /5,0 h de mão de obra a mais/.test(await c.innerText()), 'separa os trabalhos de manhã e de tarde em que uma linha ficou com o dia inteiro e mostra as horas certas');
    await page.setViewportSize({ width: 390, height: 800 }); await page.waitForTimeout(300); await page.screenshot({ path: join(out, 'horas-horario-telemovel.png'), fullPage: true }); ok((await page.evaluate(() => document.documentElement.scrollWidth)) <= 391, 'as horas sobrepostas cabem no telemóvel'); await page.setViewportSize({ width: 1280, height: 900 });
    await c.locator('[data-act="rep-hdiv"]').click(); await page.locator('.conf-w [data-r="1"]').click(); await page.waitForTimeout(700); ok((await ler()) === '4,4' && (await c.count()) === 0, '«Acertar pelo horário» deixa em cada registo as horas que ele durou');
    // tarefas do trator que repetem um registo: juntam-se todas de uma vez, com desfazer
    await page.evaluate(async (d) => { for (const [i, h] of [['1', '09:00'], ['2', '15:00']]) { const b = { data: d, hora_ini: h, hora_fim: h.replace(/^\d+/, (x) => String(+x + 2).padStart(2, '0')), operacao: 'Pulverização', subs: ['ex-s1'] }; await AG.gravar('atv', { ...b, id: 'tst-c' + i, tipo: 'pulverizacao', prods: [{ p: 'ex-p1', q: 1 }], trab: [], maq: [] }); await AG.gravar('atv', { ...b, id: 'tst-t' + i, tipo: 'operacao', origem: 'trator', prods: [], trab: [{ t: 'ex-t2', h: 2, ch: 0 }], maq: [{ m: 'ex-m1', h: 2, ch: 5, iva: 23 }], notas: 'Registado no trator.' }); } }, d);
    await page.evaluate(() => AG.ACTS['rep-ver']({ dataset: { v: '' } })); await page.waitForTimeout(500); await page.locator('#view [data-act="rep-trator"]').click(); ok(/O custo não muda/.test(await page.locator('.conf-w').innerText()), 'juntar as tarefas do trator diz que o custo não muda'); await page.locator('.conf-w [data-r="1"]').click(); await page.waitForTimeout(1000);
    const tr = () => page.evaluate(() => { const a = AG.ST.data.atv.get('tst-c1'), b = AG.ST.data.atv.get('tst-c2'); return [a.trab.length, a.maq.length, b.trab.length, a.origem || '', ['tst-t1', 'tst-t2'].filter((i) => AG.ST.data.atv.get(i)).length].join(); });
    ok((await tr()) === '1,1,1,,0', 'as tarefas do trator passam para os seus registos, com as horas e o custo'); await page.locator('#toast button').click(); await page.waitForTimeout(1000); ok((await tr()) === '0,0,0,,2', '«Desfazer» repõe as tarefas do trator');
    await page.evaluate(async () => { for (const i of ['tst-h1', 'tst-h2', 'tst-c1', 'tst-c2', 'tst-t1', 'tst-t2']) if (AG.ST.data.atv.get(i)) await AG.apagar('atv', i, true); });
    // no formulário, as horas de uma linha nova são as do horário do registo e acompanham a mudança
    await page.evaluate((d) => { document.querySelectorAll('dialog[open]').forEach((x) => x.close()); AG.abrirAtv({ tipo: 'operacao', operacao: 'Poda', data: d, hora_ini: '08:00', hora_fim: '12:00', subs: ['ex-s1'], prods: [], trab: [], maq: [] }); }, d); await page.waitForTimeout(500);
    const hd = await page.evaluate(async () => { const f = document.getElementById('fatv'), b = document.getElementById('ltrab'), l = AGDR.addTrab(b), v = () => l.querySelector('.lt-hd').value, r = [v()], muda = (n, x) => { const i = f.querySelector('[name="' + n + '"]'); i.dispatchEvent(new FocusEvent('focusin', { bubbles: true })); i.value = x; i.dispatchEvent(new Event('change', { bubbles: true })); }; muda('hora_fim', '11:00'); r.push(v()); muda('hora_fim', '18:00'); r.push(v()); l.querySelector('.lt-hd').value = '5'; muda('hora_fim', '10:00'); r.push(v()); const m = AGDR.addTrab(b, { t: 'ex-t1', h: 27, ini: '08:00', fim: '17:00', dia: '2025-03-05', dia_fim: '2025-03-07' }); r.push(m.querySelector('.lt-dias').value + 'x' + m.querySelector('.lt-hd').value); const d = document.getElementById('dlg'); delete d.dataset.sujo; d.close(); return r.join(); });
    ok(hd === '4,3,8,5,3x9', 'num registo só de manhã, a mão de obra leva as horas da manhã, acompanha o horário e não mexe no que foi escrito (' + hd + ')');
  }
  // equipamentos (trabalhador, máquina e alfaias), serviço com entidade nova sem perder o registo, anexo antes de guardar
  await page.evaluate(() => AG.abrirAtv({ tipo: 'pulverizacao', data: AG.hoje(), subs: ['ex-s1'], prods: [], trab: [], maq: [] })); await page.waitForTimeout(500);
  const dq = page.locator('#dlg');
  await dq.locator('.abas [data-aba="equip"]').click(); await dq.locator('[data-act="add-ln"][data-l="maq"]').click(); await page.waitForTimeout(200);
  const lm = dq.locator('.lm').last();
  await lm.locator('.le-t').selectOption('ex-t1'); await lm.locator('.le-m').selectOption('ex-m1'); await lm.locator('.le-h').fill('2'); await lm.locator('.le-a').first().selectOption('ex-m2');
  await dq.locator('.abas [data-aba="serv"]').click(); await dq.locator('[data-act="le-add"][data-le="serv"]').click(); await page.waitForTimeout(200);
  await dq.locator('.le-l input[data-c="nome"]').last().fill('Pulverização contratada'); await dq.locator('.le-l select[data-c="ent"]').last().selectOption('__novo__'); await page.waitForTimeout(300);
  await page.locator('#dlg2 [name="nome"]').fill('Prestador de teste'); await page.locator('#fent2 button[type="submit"]').click(); await page.waitForTimeout(400);
  ok((await dq.locator('.le-l select[data-c="ent"]').last().evaluate((s) => s.options[s.selectedIndex].text)) === 'Prestador de teste' && (await page.evaluate(() => document.getElementById('dlg').open)), 'criar uma entidade nova no serviço não fecha o registo e escolhe-a');
  await dq.locator('.le-l input[data-c="custo"]').last().fill('50');
  ok((await dq.locator('.le-l [data-c="iva"]').last().inputValue()) === '', 'o IVA do serviço abre em branco');
  await dq.locator('.le-l [data-c="iva"]').last().fill('23');
  await dq.locator('.abas [data-aba="anexos"]').click();
  await dq.locator('input[type=file][data-pend]').setInputFiles({ name: 'nota.txt', mimeType: 'text/plain', buffer: Buffer.from('teste') }); await page.waitForTimeout(300);
  await dq.locator('footer button[type="submit"]').click(); await page.waitForTimeout(400);
  ok(/Guardar sem produtos\?/.test(await page.locator('.conf-w').innerText()) && (await page.evaluate(() => !AG.L('atv').some((x) => (x.serv || []).some((s) => s.nome === 'Pulverização contratada')))), 'um tratamento sem produto pergunta antes de guardar');
  await page.locator('.conf-w [data-r="1"]').click(); await page.waitForTimeout(900);
  const rq = await page.evaluate(() => { const a = AG.L('atv').find((x) => (x.serv || []).some((s) => s.nome === 'Pulverização contratada')); const e = AG.L('ent').find((x) => x.nome === 'Prestador de teste'); return a && { maq: a.maq, ent: e && e.funcoes, servEnt: a.serv[0].ent === (e && e.id), anx: AG.L('anexo').filter((n) => n.rid === a.id).length }; });
  ok(rq && rq.maq.length === 2 && rq.maq[0].t === 'ex-t1' && rq.maq[1].de === 'ex-m1' && rq.maq[1].h === 2, 'equipamento grava a máquina com o trabalhador e a alfaia ligada à máquina');
  ok(rq && rq.servEnt && /Prestador de serviços/.test(rq.ent || ''), 'a entidade criada no serviço fica com a função de prestador de serviços');
  ok(rq && rq.anx === 1, 'o anexo escolhido antes de guardar junta-se ao registo gravado');
  // Anexos que ficaram só neste dispositivo: seguem para a conta depois de sincronizar; sem rede ficam à espera; recusados dizem porquê
  const av = await page.evaluate(async () => {
    const A = AGDR.ANX, cli = AG.bdCli, conf = AG.bdConf, demo = AG.DEMO, enviados = []; let modo = 'rede'; AG.DEMO = false;
    for (const x of AG.L('anexo').filter((a) => a.idb && !a.sb)) await AG.apagar('anexo', x.id, true);
    for (let i = 0; i < 3; i++) { await AG.IDB.set('f-tst' + i, new Blob(['fatura ' + i], { type: 'application/pdf' }), 'ficheiros'); await AG.gravar('anexo', { id: 'tst-av' + i, nome: 'Fatura n.º ' + i + '.pdf', mime: 'application/pdf', idb: 'f-tst' + i, col: 'doc', rid: 'x', data: '2026-01-0' + (i + 1) }); }
    await AG.gravar('anexo', { id: 'tst-av9', nome: 'De outro dispositivo.pdf', idb: 'f-nao-existe', data: '2026-01-09' });
    AG.bdConf = () => ({ exp: 'exp-1' });
    AG.bdCli = () => ({ sessao: {}, rpc: async () => null, enviarFicheiro: async (c, b, t) => { if (modo === 'rede') throw new TypeError('Failed to fetch'); if (/f-tst2/.test(c)) throw Object.assign(new Error('ficheiro demasiado grande'), { status: 413 }); enviados.push([c, b.size, t]); return c; } });
    const semRede = await A.enviarPendentes(), porEnviar = A.porEnviar().length; modo = 'ok';
    const [r, dupla] = await Promise.all([A.enviarPendentes(), A.enviarPendentes()]), repetir = await A.enviarPendentes();
    location.hash = 'ficheiros'; await new Promise((f) => setTimeout(f, 500));
    const o = { semRede, porEnviar, r, dupla, repetir, enviados, sb: [0, 1, 2].map((i) => AG.ST.data.anexo.get('tst-av' + i).sb || ''), pagina: document.getElementById('view').innerText };
    AG.bdCli = cli; AG.bdConf = conf; AG.DEMO = demo; A.recusados.clear(); for (const i of [0, 1, 2, 9]) await AG.apagar('anexo', 'tst-av' + i, true);
    return o;
  });
  ok(av.semRede.n === 0 && av.semRede.f === 0 && av.porEnviar === 4, 'sem rede, os anexos ficam à espera e não se perdem');
  ok(av.r.n === 2 && av.r.f === 2 && av.dupla.total === 0 && av.repetir.total === 0 && av.enviados.length === 2 && av.sb[0] === 'exp-1/f-tst0-Fatura_n._0.pdf' && av.sb[1] && !av.sb[2], 'com rede, os anexos deste dispositivo seguem para a conta uma só vez cada');
  ok(/2 anexos não seguiram para a sua conta: /.test(av.pagina) && /ficheiro demasiado grande/.test(av.pagina) && /no equipamento onde o ficheiro foi escolhido/.test(av.pagina) && !/base de dados|servidor|neste dispositivo/.test(av.pagina), 'a página Anexos diz quais não seguiram e porquê, sem falar do dispositivo nem de termos técnicos');
  // Sem acesso à Internet: um ecrã por cima de tudo diz que não é possível aceder ao site; ao voltar, o formulário continua aberto
  await page.evaluate(() => AG.abrirAtv({ tipo: 'observacao', data: AG.hoje(), subs: ['ex-s1'] })); await page.waitForTimeout(400);
  await page.evaluate(() => { document.querySelector('#dlg [name="notas"]').value = 'a meio'; });
  await ctx.setOffline(true); await page.waitForSelector('#semrede[open]', { timeout: 8000 });
  await page.screenshot({ path: join(out, 'sem-internet.png') });
  await page.keyboard.press('Escape'); await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  ok(await page.evaluate(() => { const d = document.getElementById('semrede'), r = d.getBoundingClientRect(), p = document.elementFromPoint(innerWidth / 2, 20); return d.open && r.width >= innerWidth - 1 && r.height >= innerHeight - 1 && (p === d || d.contains(p)) && /Sem acesso à Internet/.test(d.innerText) && /Não é possível aceder ao site/.test(d.innerText) && !/dispositivo/.test(d.innerText); }), 'sem Internet, um ecrã por cima de tudo diz que não é possível aceder ao site');
  await ctx.setOffline(false); await page.waitForFunction(() => !document.getElementById('semrede').open, null, { timeout: 12000 });
  ok(await page.evaluate(() => document.getElementById('dlg').open && document.querySelector('#dlg [name="notas"]').value === 'a meio'), 'quando a Internet volta, o ecrã sai sozinho e o formulário continua como estava');
  await page.locator('#dlg [data-act="fechar"]').first().click(); await page.waitForTimeout(300);
  { // com ligação à rede mas sem resposta do site (router sem Internet)
    await page.route('**/config.js?rede=*', (r) => r.abort());
    const antes = await page.evaluate(async () => { const c = SB.criar({ url: 'https://exemplo.invalid', chave: 'x', fetch: async () => { throw new TypeError('Failed to fetch'); } }); return c.entrar('a@b.pt', 'x').catch((e) => e.message); });
    await page.waitForSelector('#semrede[open]', { timeout: 8000 });
    await page.unroute('**/config.js?rede=*'); await page.locator('#semrede button').click(); await page.waitForFunction(() => !document.getElementById('semrede').open, null, { timeout: 12000 });
    ok(antes === 'sem acesso à Internet', 'um pedido sem resposta também mostra o ecrã, e «Tentar de novo» volta ao site');
    const pa = await ctx.newPage(); await pa.goto(base + 'apresentacao.html'); await ctx.setOffline(true); await pa.waitForSelector('#semrede[open]', { timeout: 8000 }); await ctx.setOffline(false); await pa.waitForFunction(() => !document.getElementById('semrede').open, null, { timeout: 12000 });
    ok(true, 'a página de apresentação também avisa quando não há Internet'); await pa.close();
  }
  // Nova recomendação com o menu e o formulário do «Novo registo»; aplicar abre o registo preenchido
  await page.evaluate(() => AG.gravar('trab', { nome: 'Técnico de teste', funcao: 'Técnico', ativo: 'Sim' }));
  await page.locator('#acts [data-act="nova-rec"]').click(); await page.waitForTimeout(200);
  ok((await page.locator('#menurec [data-act="rec-nova-tipo"]').count()) >= 8, '«Nova recomendação» abre o mesmo menu de atividades do «Novo registo»');
  await page.locator('#menurec [data-tipo="pulverizacao"]').click(); await page.waitForTimeout(600);
  ok(/^Recomendação - Pulverização/.test(await page.locator('#dlgt').innerText()) && (await page.locator('#fatv .rec-cab').count()) === 1, 'a recomendação usa o formulário do registo, com n.º, técnico, prazo e estado');
  ok(await page.locator('#fatv select.rec-tec option', { hasText: '+ Novo técnico' }).count() === 1, 'a lista de técnicos tem «+ Novo técnico» no fim');
  await page.locator('#fatv .rec-tec').selectOption('Técnico de teste');
  await page.locator('#fatv footer button[type="submit"]').click(); await page.waitForTimeout(500);
  const rid = await page.evaluate(async () => { const r = AG.L('rec').find((x) => x.tecnico === 'Técnico de teste' && x.dados); if (!r) return null; await AG.gravar('rec', { ...r, dados: { ...r.dados, subs: ['ex-s1'], prods: [{ p: 'ex-p1', q: 2 }] } }); return r.id; });
  ok(!!rid, 'a recomendação fica gravada com os dados do formulário');
  await page.evaluate((id) => AG.ACTS['rec-aplicar']({ dataset: { id } }), rid); await page.waitForTimeout(700);
  ok(/^Registo - Pulverização/.test(await page.locator('#dlgt').innerText()) && (await page.locator('#lprods .ln').count()) === 1 && (await page.locator('#fatv [name="rec_num"]').inputValue()) !== '', 'aplicar a recomendação abre o registo novo já preenchido (produtos, subparcelas, n.º) para alterar e guardar');
  await page.locator('#dlg footer [data-act="fechar"]').first().click(); await page.waitForTimeout(300);
  // Importar registos antigos de um ficheiro: propostas para confirmar, importar e desfazer
  await page.evaluate(() => { location.hash = 'importar'; }); await page.waitForTimeout(800);
  const icsv = join(out, 'tratamentos-antigos.csv');
  await writeFile(icsv, 'Data;Parcela;Operação;Produto;Quantidade;Un.;Praga\n10/03/2023;Pomar Norte;Tratamento fungicida;Produto Antigo X;4;L;Pedrado\n02/04/2023;Vinha Velha;Adubação;Adubo Antigo Y;300;kg;\n');
  await page.setInputFiles('#imp-file', icsv); await page.waitForTimeout(1200);
  const ip = await page.evaluate(() => AGDR.IMP_ST.props.map((p) => p.tipo + ':' + p.data).join(','));
  ok(ip === 'pulverizacao:2023-03-10,fertilizacao:2023-04-02', 'importar ficheiro: reconhece as colunas e propõe um tratamento e uma fertilização (' + ip + ')');
  await page.locator('[data-act="imp-gravar"]').click(); await page.waitForTimeout(1000);
  const ia = await page.evaluate(() => AG.L('atv').filter((a) => a.imp && a.imp.ficheiro === 'tratamentos-antigos.csv').map((a) => a.subs.length + '/' + a.prods.length).join(','));
  ok(ia === '1/1,1/1', 'importar ficheiro: grava os registos confirmados com subparcela e produto (' + ia + ')');
  await page.setInputFiles('#imp-file', icsv); await page.waitForTimeout(1200);
  ok((await page.evaluate(() => AGDR.IMP_ST.props.map((p) => p.on).join(','))) === 'false,false' && (await page.locator('.imp-t', { hasText: 'já existe um registo igual' }).count()) === 1, 'importar o mesmo ficheiro outra vez: as linhas que já existem ficam por marcar');
  await page.locator('[data-act="imp-desfazer"]').first().click(); await page.waitForTimeout(300); await page.locator('.conf [data-r="1"]').click(); await page.waitForTimeout(800);
  ok((await page.evaluate(() => AG.L('atv').filter((a) => a.imp).length + AG.L('prod').filter((p) => p.imp).length)) === 0, 'importar ficheiro: «Desfazer» apaga os registos e os produtos criados');
  // Alertas: «Resolver» tira da contagem e o alerta continua na lista; «Reabrir» volta a contar
  await page.evaluate(() => { location.hash = 'alertas'; }); await page.waitForTimeout(800);
  const c0 = Number(await page.locator('#bellcnt').textContent()) || 0;
  await page.locator('.al [data-act="al-resolver"]').first().click(); await page.waitForTimeout(500);
  const c1 = Number(await page.locator('#bellcnt').textContent()) || 0, nf = await page.locator('.al.al-feito').count();
  await page.locator('.al.al-feito [data-act="al-reabrir"]').first().click(); await page.waitForTimeout(500);
  const c2 = Number(await page.locator('#bellcnt').textContent()) || 0;
  ok(c0 > 0 && c1 === c0 - 1 && nf === 1 && c2 === c0, 'alertas: resolver tira da contagem, fica na lista, reabrir volta a contar (' + [c0, c1, nf, c2].join('/') + ')');
  // Recomendação atribuída a pessoas: e-mails da ficha do trabalhador e outros, relatório com produtos, máquinas e previsão
  const rm = await page.evaluate(async () => { const t = AG.L('trab')[0]; await AG.gravar('trab', { ...t, email: 'pessoa@exemplo.pt' }); const id = await AG.gravar('rec', { num: 'R99', data: AG.hoje(), tipo: 'Pulverização', tipo_k: 'pulverizacao', estado: 'Pendente', subs: ['ex-s1'], dados: { prods: [{ p: 'ex-p1', q: 3 }], maq: [{ m: 'ex-m1', h: 2 }] }, atribuidos: [t.id], emails_extra: 'outra@exemplo.pt' }); const r = AG.ST.data.rec.get(id); const rp = AGDR.recRelatorio(r); return AGDR.recEmails(r).join(',') + '|' + rp.secoes.map((s) => s.titulo.split(' ')[0]).join(','); });
  ok(rm === 'pessoa@exemplo.pt,outra@exemplo.pt|Recomendação,Subparcelas,Produtos,Máquinas,Previsão,Pessoas', 'recomendação atribuída: destinatários e relatório com produtos, máquinas, previsão e pessoas (' + rm + ')');
  // Folha de horas em branco: trabalhadores × dias do mês, com fins de semana sombreados
  const fh = await page.evaluate(async () => { const rp = AGDR.folhaHoras('2027-02', AG.L('trab').map((t) => t.id), 2, true); const [J, at] = await AG.libsPdf(); const d = REL.pdf(rp, J, at); return rp.secoes[0].cols.length + '/' + rp.secoes[0].rows.length + '/' + rp.secoes[0].sombra.length + '/' + (d.output('arraybuffer').byteLength > 2000); });
  ok(fh === '30/' + (await page.evaluate(() => AG.L('trab').length + 2)) + '/8/true', 'folha de horas em branco: 28 dias + nome + total, trabalhadores e linhas extra, 8 dias de fim de semana (' + fh + ')');
  // «Registar nova máquina» no registo: vai à gestão de máquinas e volta ao registo com tudo o que já estava escrito
  await page.evaluate(() => { const d = document.querySelector('#dlg'); if (d.open) d.close(); AG.abrirAtv({ tipo: 'pulverizacao', prods: [], trab: [], maq: [], subs: [] }); }); await page.waitForTimeout(600);
  await page.locator('#fatv [name="notas"]').fill('NOTA GUARDADA');
  await page.evaluate(() => { [...document.querySelectorAll('#fatv [data-act=aba]')].find((x) => /Equipamento/.test(x.textContent)).click(); [...document.querySelectorAll('#fatv [data-act=add-ln]')].find((x) => /equipamento/.test(x.textContent)).click(); }); await page.waitForTimeout(300);
  await page.locator('#fatv select.le-m').last().selectOption('__gerir__'); await page.waitForTimeout(900);
  ok((await page.evaluate(() => location.hash)) === '#recursos' && (await page.locator('#fgen [name="classe"]').inputValue()) === 'Maquinaria', '«Registar nova máquina» abre a ficha na gestão de máquinas e alfaias');
  await page.locator('#fgen [name="nome"]').fill('Trator novo de teste'); await page.locator('#fgen footer button[type="submit"]').click(); await page.waitForTimeout(1200);
  ok((await page.locator('#fatv [name="notas"]').inputValue()) === 'NOTA GUARDADA' && (await page.evaluate(() => { const s = [...document.querySelectorAll('#fatv select.le-m')].pop(); return s.options[s.selectedIndex].text; })) === 'Trator novo de teste', 'volta ao registo sem perder dados, com a máquina nova escolhida');
  await page.evaluate(() => { const d = document.querySelector('#dlg'); delete d.dataset.sujo; d.close(); });
  // ---------- telemóvel, com toque: menus, janelas e páginas, ao alto e deitado ----------
  await telemovel(browser, base, ok, erros);
  // ---------- em inglês, espanhol e francês, no computador e no telemóvel, e noutros países ----------
  await linguas(browser, base, ok, erros); await Promise.all(['en', 'es', 'fr'].map((l) => telemovel(browser, base, ok, erros, l)));
  // ---------- dois separadores do mesmo navegador, com uma base de dados simulada ----------
  await separadores(browser, base, ok, erros);
  // ---------- falhas encontradas na simulação completa (30-12-2026): demonstração e servidor de ensaio ----------
  await Promise.all([simulacaoDemo(browser, base, ok, erros), simulacaoServidor(browser, base, ok, erros)]);
  // ---------- funções juntas a 30-12-2026, no computador e no telemóvel, e a parte do servidor ----------
  await novidades(browser, base, ok, erros);
  await listas(browser, base, ok, erros);
  await datas(browser, base, ok, erros);
  await registo(browser, base, ok, erros);
  await relatorioRegisto(browser, base, ok, erros);

  // ---------- revisão completa de 01-01-2027 ----------
  await revisao(browser, base, ok, erros);
  // ---------- entrada do site, menu da unidade, fichas arquivadas e registos com vários produtos ----------
  await Promise.all([entrada(browser, base, ok, erros), agrupar(browser, base, ok, erros)]);
  await arquivo(browser, base, ok, erros);
} catch (e) {
  falhas++; console.log('  ✗ o teste parou: ' + e.message);
  await page.screenshot({ path: join(out, 'erro.png'), fullPage: true }).catch(() => {});
}
ok(erros.length === 0, 'sem erros de JavaScript' + (erros.length ? ': ' + erros.slice(0, 5).join(' | ') : ''));
await browser.close();
if (servidor) servidor.close();
console.log(`\n${passos - falhas} de ${passos} verificações passaram.`);
process.exit(falhas ? 1 : 0);
