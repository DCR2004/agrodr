// Teste de ponta a ponta do AgroGestor num navegador real (Playwright).
// Uso: node tests/e2e.mjs [url]   — sem url, serve a pasta do repositório num servidor local.
import { chromium } from 'playwright';
import http from 'node:http';
import { readFile, writeFile, mkdir, access } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
import { execFileSync } from 'node:child_process';
import { extname, join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
const tipos = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png' };
let servidor, base = process.argv[2];
const out = join(raiz, 'tests', 'out');
await mkdir(out, { recursive: true });
// Sem catálogo SIFITO no repositório, o servidor local usa um catálogo pequeno feito da amostra de testes.
let sifitoLocal = null;
if (!base) {
  try { await access(join(raiz, 'dados', 'sifito', 'meta.json')); } catch { sifitoLocal = join(out, 'sifito'); execFileSync(process.execPath, [join(raiz, 'scripts', 'sifito.mjs'), join(raiz, 'tests', 'fixtures', 'sifito-amostra.json')], { env: { ...process.env, SIFITO_DEST: sifitoLocal }, stdio: 'ignore' }); }
  servidor = http.createServer(async (req, res) => {
    const p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    try { const f = sifitoLocal && p.startsWith('/dados/sifito/') ? join(sifitoLocal, p.slice('/dados/sifito/'.length)) : join(raiz, p.endsWith('/') ? p + 'index.html' : p); const b = await readFile(f); res.writeHead(200, { 'Content-Type': tipos[extname(f)] || 'application/octet-stream' }); res.end(b); }
    catch { res.writeHead(404); res.end('não encontrado'); }
  });
  await new Promise((r) => servidor.listen(0, '127.0.0.1', r));
  base = 'http://127.0.0.1:' + servidor.address().port + '/';
}
const erros = [];
let falhas = 0, passos = 0;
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
  await page.waitForSelector('#vtitle');
  ok((await txt('#vtitle')).includes('Bem-vindo'), 'abre vazia com a página de boas-vindas');

  await page.getByRole('button', { name: 'Experimentar com dados de exemplo' }).click();
  await page.waitForFunction(() => document.querySelector('#vtitle').textContent.includes('Painel'));
  const hero = await txt('.hero .big');
  ok(/28\s?465/.test(hero.replace(/ | /g, ' ')), 'painel mostra o resultado da campanha de exemplo (' + hero + ')');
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
  await dlg.locator('#subsel label', { hasText: 'Pomar Sul' }).locator('input').check();
  ok((await dlg.locator('.abas [data-aba]').allInnerTexts()).join('|').replace(/\n/g, '').includes('Produtos'), 'o formulário tem separadores como o Wisecrop (Produtos, Mão de obra, Equipamentos, Serviços, Anexos)');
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
  await dlg.getByRole('button', { name: 'Guardar', exact: true }).click();
  await page.waitForTimeout(300);
  const ultPulv = await page.evaluate(() => AG.L('atv').filter((a) => a.tipo === 'pulverizacao').sort((x, y) => String(y.atualizado).localeCompare(String(x.atualizado)))[0]);
  ok(ultPulv && ultPulv.servico === 50 && (ultPulv.serv || []).length === 1 && ultPulv.cal_bicos === 10, 'grava as linhas de serviços (custo s/ IVA no custo) e a calibração');
  await ir('#stock');
  ok(/1[,.]2\s*L/.test(await page.locator('tr', { hasText: 'Inseticida X' }).first().innerText()), 'o stock desceu com a aplicação (1,5 → 1,2 L)');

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
  await page.getByRole('button', { name: 'Adicionar' }).first().click();
  await page.waitForTimeout(500);
  await page.screenshot({ path: join(out, '4-sifito.png'), fullPage: true });
  await ir('#stock');
  ok((await page.locator('tr', { hasText: 'oxifluorfena' }).count()) >= 1, 'o produto do SIFITO entra nos produtos com a substância ativa');
  await ir('#atividades');
  await page.getByRole('button', { name: '+ Pulverização' }).click();
  await dlg.locator('#subsel label', { hasText: 'Pomar Sul' }).locator('input').check();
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
  ok((await lp2.locator('.lp-usos tbody tr').count()) >= 1 && (await lp2.locator('.lp-usos a[data-c="mot"]').count()) > 3, 'mostra os usos autorizados na cultura da subparcela, com os motivos juntos como no Wisecrop');
  await lp2.locator('.lp-usos a[data-c="mot"]').first().click();
  ok((await lp2.locator('.lp-mot').inputValue()) !== '', 'tocar num motivo preenche o motivo');
  const conc = lp2.locator('.lp-usos a[data-c="conc"], .lp-usos a[data-c="dose"]').first();
  if (await conc.count()) { await conc.click(); ok(Number(await lp2.locator('.lp-q').inputValue()) > 0 || Number(await lp2.locator('.lp-dose').inputValue()) > 0, 'tocar numa dose recomendada preenche a dosagem'); }
  await lp2.locator('.lp-dose').fill('999');
  await page.waitForTimeout(200);
  ok(await lp2.locator('.lp-dose').evaluate((e) => e.classList.contains('lp-fora')), 'a dosagem fora do recomendado fica a laranja');
  await lp2.scrollIntoViewIfNeeded();
  await dlg.screenshot({ path: join(out, '4b-pulverizacao-produto.png') });
  await dlg.getByRole('button', { name: 'Cancelar' }).click();
  // Observação com os separadores Planta e Pragas, doenças e auxiliares (como no Wisecrop).
  await page.getByRole('button', { name: '+ Observação' }).click();
  const abasObs = (await dlg.locator('.abas [data-aba]').evaluateAll((bs) => bs.map((b) => b.dataset.aba))).join(',');
  ok(abasObs === 'registo,planta,pragas,mao,equip,local,anexos', 'a observação tem os separadores Planta, Pragas, Mão de obra, Equipamentos, Localização e Anexos');
  await dlg.locator('#subsel label', { hasText: 'Pomar Sul' }).locator('input').check();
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
  await dlg.getByRole('button', { name: 'Cancelar' }).click();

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
  await page.screenshot({ path: join(out, '5-relatorios.png'), fullPage: true });

  await ir('#rega');
  ok((await page.locator('td', { hasText: 'Setor 1' }).count()) >= 1, 'mostra os setores de rega');
  ok((await page.locator('h2', { hasText: 'Água por subparcela' }).count()) === 1, 'mostra a água aplicada por subparcela');
  ok((await page.locator('.box', { hasText: 'Sistemas de rega ligados' }).count()) === 1, 'o menu Rega mostra os sistemas de rega ligados (RegaDR, Agrónic)');
  // Histórico de rega exportado de outro programador (ex.: Agrónic/VEGGA), em CSV espanhol.
  const csv = join(out, 'historico-agronic.csv');
  await writeFile(csv, 'Fecha;Hora inicio;Sector;Duración (min);Volumen (m3)\n15/12/2026;06:00;Setor 1 – Pomar;45;6,2\n15/12/2026;06:45;Setor 2 – Vinha;30;2,4\n16/12/2026;06:00;Setor 9;20;1\n');
  const antes = await page.evaluate(() => AG.L('atv').filter((a) => a.tipo === 'rega').length);
  await page.setInputFiles('#rega-csv', csv);
  await page.waitForSelector('[data-act="rega-csv-importar"]');
  ok((await page.locator('[data-act="rega-csv-importar"]').innerText()).includes('3 regas'), 'reconhece as colunas do CSV (data, hora, setor, duração, volume)');
  await page.locator('[data-act="rega-csv-importar"]').click();
  await page.waitForTimeout(500);
  const regas = await page.evaluate(() => AG.L('atv').filter((a) => a.tipo === 'rega' && a.fonte === 'Importação de rega'));
  ok(regas.length === 3 && regas.some((a) => a.setor === 'ex-r-s1' && a.horas_rega === 0.75 && a.m3 === 6.2), 'importa o histórico de rega no setor certo, sem duplicados');
  ok((await page.evaluate(() => AG.L('atv').filter((a) => a.tipo === 'rega').length)) === antes + 3, 'cada rega importada entra no caderno de campo');
  await ir('#fitossanidade');
  ok((await page.locator('h2', { hasText: 'Pode colher hoje?' }).count()) === 1, 'mostra o ecrã de fitossanidade');
  await ir('#entidades');
  ok((await page.locator('td', { hasText: 'Central Fruteira' }).count()) >= 1, 'mostra clientes e fornecedores');
  await ir('#definicoes');
  ok((await page.locator('#basedados input[name="url"], #basedados input[name="email"]').count()) >= 1, 'mostra a ligação à base de dados PostgreSQL');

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
  ok((await page.locator('td', { hasText: 'Pereiras B' }).count()) === 1, 'os dados ficam guardados depois de recarregar');

  await ir('#definicoes');
  ok((await page.locator('#github').count()) === 1, 'mostra a sincronização com o GitHub');
  await ir('#comparacao');
  ok((await page.locator('table.cmp tbody tr').count()) >= 18, 'mostra a comparação com o Wisecrop');

  await page.setViewportSize({ width: 390, height: 844 });
  for (const h of ['#painel', '#rentabilidade', '#atividades', '#stock', '#sifito', '#relatorios', '#rega', '#fitossanidade']) {
    await ir(h);
    const w = await page.evaluate(() => document.documentElement.scrollWidth);
    ok(w <= 391, 'sem deslocação lateral no telemóvel em ' + h + ' (' + w + ' px)');
  }
  await ir('#painel');
  await page.screenshot({ path: join(out, '3-telemovel.png'), fullPage: true });

  await page.setViewportSize({ width: 1280, height: 900 });
  await ir('#dados');
  await page.getByRole('button', { name: 'Apagar dados de exemplo' }).click();
  await page.waitForTimeout(300);
  await ir('#exploracao');
  ok((await page.locator('td', { hasText: 'Pomar Norte' }).count()) === 0, 'apaga os dados de exemplo de uma vez');
} catch (e) {
  falhas++; console.log('  ✗ o teste parou: ' + e.message);
  await page.screenshot({ path: join(out, 'erro.png'), fullPage: true }).catch(() => {});
}
ok(erros.length === 0, 'sem erros de JavaScript' + (erros.length ? ': ' + erros.slice(0, 5).join(' | ') : ''));
await browser.close();
if (servidor) servidor.close();
console.log(`\n${passos - falhas} de ${passos} verificações passaram.`);
process.exit(falhas ? 1 : 0);
