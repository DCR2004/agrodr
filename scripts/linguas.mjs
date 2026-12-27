// Junta traduções aos dicionários linguas/en.json, es.json e fr.json, e refaz o pt.json (os textos portugueses em que entram a moeda,
// o imposto, o número fiscal ou nomes que só existem em Portugal). Cada linha do ficheiro: português|inglês|espanhol|francês («{}» marca o
// que muda). Uso: node scripts/linguas.mjs [ficheiro…]; sem ficheiros, só ordena e confere.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
const DIR = new URL('../linguas/', import.meta.url).pathname, LG = ['en', 'es', 'fr'];
export const limpo = (s) => s.replace(/[\s\u00a0]+/g, ' ').trim();
const D = Object.fromEntries(LG.map((l) => [l, existsSync(DIR + l + '.json') ? JSON.parse(readFileSync(DIR + l + '.json', 'utf8')) : {}]));
let n = 0;
for (const f of process.argv.slice(2)) for (const linha of readFileSync(f, 'utf8').split('\n')) {
  if (!linha.trim() || linha.startsWith('#')) continue; const p = linha.split('|'); if (p.length !== 4) throw new Error('linha com ' + p.length + ' partes: ' + linha);
  const k = limpo(p[0]); LG.forEach((l, i) => { D[l][k] = p[i + 1].trim(); }); n++;
}
const ordem = (o) => Object.fromEntries(Object.keys(o).sort((a, b) => (a < b ? -1 : 1)).map((k) => [k, o[k]]));
LG.forEach((l) => writeFileSync(DIR + l + '.json', JSON.stringify(ordem(D[l]), null, 0).replace(/","/g, '",\n"') + '\n'));
writeFileSync(DIR + 'pt.json', JSON.stringify(Object.keys(D.en).filter((k) => /€|\bEUR\b|\bIVA\b|\bNIF\b|IFAP|parcelário|^Distrito$|N\.º (oficial|de agricultor)|^Dados oficiais|^Região ou estado/.test(k)).sort(), null, 0).replace(/","/g, '",\n"') + '\n');
console.log(n, 'linhas juntas;', Object.keys(D.en).length, 'textos em cada língua');
