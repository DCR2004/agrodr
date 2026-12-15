// Teste de ponta a ponta do AgroGestor num navegador real (Playwright).
// Uso: node tests/e2e.mjs [url]   — sem url, serve a pasta do repositório num servidor local.
import { chromium } from 'playwright';
import http from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { extname, join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
const tipos = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png' };
let servidor, base = process.argv[2];
if (!base) {
  servidor = http.createServer(async (req, res) => {
    const p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    try { const f = join(raiz, p.endsWith('/') ? p + 'index.html' : p); const b = await readFile(f); res.writeHead(200, { 'Content-Type': tipos[extname(f)] || 'application/octet-stream' }); res.end(b); }
    catch { res.writeHead(404); res.end('não encontrado'); }
  });
  await new Promise((r) => servidor.listen(0, '127.0.0.1', r));
  base = 'http://127.0.0.1:' + servidor.address().port + '/';
}
const out = join(raiz, 'tests', 'out');
await mkdir(out, { recursive: true });
const erros = [];
let falhas = 0, passos = 0;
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
  ok(/28\s?498/.test(hero.replace(/ | /g, ' ')), 'painel mostra o resultado da campanha de exemplo (' + hero + ')');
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
  await dlg.getByRole('button', { name: '+ Produto' }).click();
  await dlg.locator('.ln select').first().selectOption('ex-p2');
  await dlg.locator('.ln input').first().fill('1');
  await page.waitForTimeout(200);
  ok((await dlg.locator('#warnbox').innerText()).includes('acima do máximo'), 'avisa dose acima do máximo ao escrever');
  await dlg.locator('.ln input').first().fill('0.3');
  await dlg.locator('input[name="vento"]').fill('6');
  await page.waitForTimeout(200);
  ok(!(await dlg.locator('#warnbox').innerText()).includes('acima do máximo'), 'o aviso desaparece com a dose certa');
  ok((await dlg.locator('#calcbox').innerText()).includes('IS 14 dias'), 'mostra o intervalo de segurança e a data de colheita');
  await dlg.getByRole('button', { name: 'Guardar' }).click();
  await ir('#stock');
  ok(/1[,.]2\s*L/.test(await page.locator('tr', { hasText: 'Inseticida X' }).first().innerText()), 'o stock desceu com a aplicação (1,5 → 1,2 L)');

  await ir('#alertas');
  ok((await page.locator('.al', { hasText: 'Inseticida X' }).count()) >= 1, 'o novo tratamento cria um alerta de intervalo de segurança');

  await ir('#tarefas');
  await page.getByRole('button', { name: 'Feita' }).first().click();
  await page.waitForTimeout(300);
  ok((await page.locator('tbody tr', { hasText: 'Verificar armadilhas' }).count()) === 2, 'tarefa recorrente volta a aparecer na data seguinte');

  await ir('#dados');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Caderno de campo (tratamentos)' }).click()]);
  ok(/caderno-de-campo/.test(dl.suggestedFilename()), 'exporta o caderno de campo em CSV (' + dl.suggestedFilename() + ')');
  const [dl2] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Entradas e saídas de dinheiro' }).click()]);
  ok(/transacoes/.test(dl2.suggestedFilename()), 'exporta as entradas e saídas de dinheiro');
  await page.setInputFiles('#impfile', join(raiz, 'tests', 'fixtures', 'wisecrop-exemplo.json'));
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
  for (const h of ['#painel', '#rentabilidade', '#atividades', '#stock']) {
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
