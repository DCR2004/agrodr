// O criador do sistema é sempre referido como desenvolvedor Diogo Rodrigues.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const ler = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
test('o desenvolvedor aparece em todas as páginas, na apresentação, nos relatórios e na licença', () => {
  assert.match(ler('index.html'), /Desenvolvedor: <b>Diogo Rodrigues<\/b>/);
  assert.match(ler('apresentacao.html'), /Desenvolvedor: <b>Diogo Rodrigues<\/b>/);
  assert.match(ler('relatorios.js'), /desenvolvedor: Diogo Rodrigues/);
  assert.match(ler('LICENSE'), /Copyright \(c\) 2026 Diogo Rodrigues/);
  assert.equal(JSON.parse(ler('package.json')).author, 'Diogo Rodrigues');
  ['index.html', 'apresentacao.html', 'app.js', 'README.md', 'LICENSE'].forEach((f) => assert.doesNotMatch(ler(f).replace(/https:\/\/\S+/g, ''), /DCR2004/, f));
});
