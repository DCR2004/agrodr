// Prepara a pasta «site», que é o que se publica. O navegador recebe o programa num só ficheiro mais pequeno (agrodr-tudo.js) em vez de
// cerca de 70, por isso o AgroDR abre mais depressa. A ordem é a do index.html e o código no repositório não muda.
// O endereço leva uma marca do conteúdo (?v=…): enquanto não houver versão nova, o ficheiro guardado no aparelho serve sem voltar a descarregar.
// Uso: node scripts/site.mjs   (precisa do esbuild, que vem com «npm install»; sem ele junta os ficheiros sem os encolher)
import { readFileSync, writeFileSync, rmSync, mkdirSync, cpSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = fileURLToPath(new URL('../', import.meta.url)), site = join(raiz, 'site'), ler = (f) => readFileSync(join(raiz, f), 'utf8');
const html = ler('index.html'), RE = /<script src="([\w./-]+\.js)"><\/script>\n?/g;
const todos = [...html.matchAll(RE)].map((m) => m[1]), junta = todos.filter((f) => f !== 'config.js'); // o config.js fica à parte: é onde se liga a base de dados
if (junta.length < 50) throw new Error('só encontrei ' + junta.length + ' ficheiros no index.html');
let codigo = junta.map((f) => ler(f)).join('\n;\n');
try {
  const { transform } = await import('esbuild');
  codigo = (await transform(codigo, { minify: true, charset: 'utf8', target: 'es2020', legalComments: 'none', logLevel: 'error' })).code;
} catch (e) { if (e.code !== 'ERR_MODULE_NOT_FOUND') throw e; console.log('Sem esbuild: os ficheiros ficam juntos, mas não encolhidos.'); }
const marca = createHash('sha256').update(codigo).digest('hex').slice(0, 12), tudo = 'agrodr-tudo.js?v=' + marca;
codigo += '\n/* agrodr ' + marca + ' */\n';

rmSync(site, { recursive: true, force: true }); mkdirSync(join(site, 'db'), { recursive: true });
['apresentacao.html', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'favicon.svg', ...todos].forEach((f) => cpSync(join(raiz, f), join(site, f)));
['vendor', 'linguas', 'regadr-ligacao', 'dados'].forEach((d) => { if (existsSync(join(raiz, d))) cpSync(join(raiz, d), join(site, d), { recursive: true }); });
cpSync(join(raiz, 'db', 'schema.sql'), join(site, 'db', 'schema.sql')); writeFileSync(join(site, '.nojekyll'), '');
writeFileSync(join(site, 'agrodr-tudo.js'), codigo);

let posto = false;
writeFileSync(join(site, 'index.html'), html.replace(RE, (t, f) => { if (f === 'config.js') return t; if (posto) return ''; posto = true; return '<script src="' + tudo + '"></script>\n'; }));

const sw = ler('sw.js'), lista = /const FICHEIROS = \[([^\]]*)\];/.exec(sw); if (!lista) throw new Error('não encontrei a lista de ficheiros no sw.js');
const fora = new Set(junta.map((f) => "'./" + f + "'")), ficam = lista[1].split(', ').filter((x) => !fora.has(x));
const novo = sw.replace(lista[0], 'const FICHEIROS = [' + ["'./" + tudo + "'", ...ficam].join(', ') + '];').replace(/const VERSAO = '([^']+)'/, (_, v) => "const VERSAO = '" + v + '-' + marca + "'").replace(/const TUDO = '';/, "const TUDO = '" + marca + "';");
if (!novo.includes("TUDO = '" + marca) || !novo.includes("-" + marca + "'")) throw new Error('o sw.js não tem as marcas esperadas'); writeFileSync(join(site, 'sw.js'), novo);
console.log(junta.length + ' ficheiros juntos em agrodr-tudo.js (' + Math.round(codigo.length / 1024) + ' KB), marca ' + marca);
