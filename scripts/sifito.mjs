// Descarrega o catálogo público do SIFITO (DGAV) e grava-o em dados/sifito/ num formato compacto.
// Uso: node scripts/sifito.mjs            (descarrega de sifito.dgav.pt)
//      node scripts/sifito.mjs ficheiro.json  (usa uma extração local {produtos, usos}, para testes)
//      --se-preciso: não faz nada se o catálogo já foi verificado hoje (dia de Portugal). É o que a tarefa diária usa nas repetições.
import { createRequire } from 'node:module';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const require = createRequire(import.meta.url);
const SF = require('../sifito-core.js');
const RAIZ = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const DEST = process.env.SIFITO_DEST ? path.resolve(process.env.SIFITO_DEST) : path.join(RAIZ, 'dados', 'sifito');
const PAGINA = 10000;
const ARGS = process.argv.slice(2), LOCAL = ARGS.find((a) => !a.startsWith('--'));
const diaPT = (d) => new Date(d).toLocaleDateString('sv-SE', { timeZone: 'Europe/Lisbon' });

async function pedir(rota, pagina) {
  for (let tent = 1; tent <= 4; tent++) {
    try {
      const r = await fetch(SF.FONTE + rota, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8', 'X-Requested-With': 'XMLHttpRequest', 'User-Agent': 'AgroGestor (catalogo SIFITO; github.com)' },
        body: new URLSearchParams({ sort: '', page: String(pagina), pageSize: String(PAGINA), group: '', filter: '' }).toString(),
        signal: AbortSignal.timeout(180000),
      });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const j = await r.json();
      if (!Array.isArray(j.Data)) throw new Error('resposta sem Data');
      return j;
    } catch (e) {
      console.error(`  ${rota} página ${pagina}: ${e.message} (tentativa ${tent})`);
      if (tent === 4) throw e;
      await new Promise((ok) => setTimeout(ok, 5000 * tent));
    }
  }
}
async function tudo(rota) {
  const primeira = await pedir(rota, 1);
  const linhas = primeira.Data.slice();
  const paginas = Math.ceil(primeira.Total / PAGINA);
  for (let p = 2; p <= paginas; p++) { const j = await pedir(rota, p); linhas.push(...j.Data); }
  console.log(`${rota}: ${linhas.length} de ${primeira.Total}`);
  if (linhas.length < primeira.Total) throw new Error(`${rota}: faltam linhas (${linhas.length} de ${primeira.Total})`);
  return linhas;
}
const ler = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };
const gravar = (f, o) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify(o)); };

// --resumo: só acrescenta o resumo dos filtros (locais, usos menores, IS, alvos) ao catálogo já gravado.
if (ARGS.includes('--resumo')) {
  const lista = ler(path.join(DEST, 'produtos.json')), inim = ler(path.join(DEST, 'inimigos.json')) || [];
  const usosK = {}; for (const p of lista) { const f = ler(path.join(DEST, 'u', p.k.replace(/[^A-Za-z0-9_-]/g, '_') + '.json')); if (f) usosK[p.k] = f; }
  const alvos = SF.resumir(lista, usosK, inim);
  gravar(path.join(DEST, 'produtos.json'), lista); gravar(path.join(DEST, 'alvos.json'), alvos);
  console.log('Resumo gravado: ' + lista.length + ' produtos, ' + alvos.filter((a) => a.length).length + ' alvos.');
  process.exit(0);
}
const antes = ler(path.join(DEST, 'meta.json'));
if (ARGS.includes('--se-preciso') && antes && antes.verificado && diaPT(antes.verificado) === diaPT(Date.now())) { console.log('O catálogo já foi verificado hoje (' + antes.verificado + ').'); process.exit(0); }
let produtos, usos;
if (LOCAL) { const x = JSON.parse(fs.readFileSync(LOCAL, 'utf8')); produtos = x.produtos; usos = x.usos; }
else { produtos = await tudo(SF.PRODUTOS); usos = await tudo(SF.USOS); }

const cat = SF.compactar(produtos, usos), verificado = new Date().toISOString();
if (antes && !LOCAL && (cat.meta.produtos < antes.produtos * 0.6 || cat.meta.usos < antes.usos * 0.6)) {
  console.error(`Recusado: o SIFITO devolveu muito menos registos do que a última vez (${cat.meta.produtos}/${antes.produtos} produtos, ${cat.meta.usos}/${antes.usos} usos).`);
  process.exit(1);
}
const hash = createHash('sha256').update(JSON.stringify([cat.produtos, cat.culturas, cat.usos])).digest('hex').slice(0, 16);
if (antes && antes.hash === hash && fs.existsSync(path.join(DEST, 'alvos.json'))) {
  gravar(path.join(DEST, 'meta.json'), { ...antes, verificado }); // fica registado que foi verificado, mesmo sem novidades
  console.log('Catálogo sem alterações desde ' + antes.atualizado + '.'); process.exit(0);
}

const dirU = path.join(DEST, 'u');
fs.mkdirSync(dirU, { recursive: true });
const ficheiro = (k) => k.replace(/[^A-Za-z0-9_-]/g, '_') + '.json';
const ficam = new Set();
for (const [k, f] of Object.entries(cat.usos)) { ficam.add(ficheiro(k)); gravar(path.join(dirU, ficheiro(k)), f); }
for (const f of fs.readdirSync(dirU)) if (!ficam.has(f)) fs.unlinkSync(path.join(dirU, f));
gravar(path.join(DEST, 'produtos.json'), cat.produtos);
gravar(path.join(DEST, 'culturas.json'), cat.culturas);
gravar(path.join(DEST, 'inimigos.json'), cat.inimigos);
gravar(path.join(DEST, 'alvos.json'), cat.alvos);
gravar(path.join(DEST, 'meta.json'), { ...cat.meta, hash, verificado });
console.log(`Gravado: ${cat.meta.produtos} produtos, ${cat.meta.usos} usos, ${cat.meta.culturas} culturas.`);
