// Corre uma parte dos ensaios no navegador sem o e2e.mjs: abre um servidor de ficheiros, o navegador e conta o que falhou.
import { join, dirname, extname } from 'node:path';
export async function sozinho(parte, ...mais) {
  const { chromium } = await import('playwright'), { createServer } = await import('node:http'), { readFileSync } = await import('node:fs'), raiz = join(dirname(new URL(import.meta.url).pathname), '..', '..');
  const M = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/json', '.wasm': 'application/wasm', '.gz': 'application/gzip' };
  let base = process.argv.slice(2).find((x) => /^http/.test(x)) || '', srv = null; if (!base) { srv = createServer((q, s) => { try { const u = decodeURIComponent(q.url.split('?')[0]), b = readFileSync(join(raiz, u.endsWith('/') ? u + 'index.html' : u)); s.writeHead(200, { 'content-type': M[extname(u)] || (u.endsWith('/') ? 'text/html' : 'application/octet-stream') }); s.end(b); } catch { s.writeHead(404); s.end(); } }); await new Promise((r) => srv.listen(0, '127.0.0.1', r)); base = 'http://127.0.0.1:' + srv.address().port + '/'; }
  let mau = 0; const t0 = Date.now(), erros = [], b = await chromium.launch(), ok = (c, t) => { if (!c) mau++; console.log((c ? '  ✓ ' : '  ✗ ') + t); };
  try { await parte(b, base, ok, erros, ...mais); } catch (e) { mau++; console.log('  ✗ parou: ' + e.message); } if (erros.length) { mau += erros.length; console.log([...new Set(erros)].join('\n')); } console.log(Math.round((Date.now() - t0) / 1000) + ' s'); await b.close(); if (srv) srv.close(); process.exit(mau ? 1 : 0);
}
