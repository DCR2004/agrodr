// Lista os textos do ecrã que estão no código (para as traduções).
// Cada texto é um modelo: onde o código junta uma variável fica «{}». Uso: node scripts/textos.mjs [--json]
import { readFileSync, readdirSync } from 'node:fs';
import { parse } from 'acorn';
import { parseFragment } from 'parse5';

const H = '\uFFFC';
const FORA = new Set(['agrodr-wc.js', 'agrodr-wc2.js', 'agrodr-wc3.js', 'config.js', 'sw.js', 'intl.js', 'paises.js', 'db-supabase.js', 'agrodr-admin.js', 'agrodr-copias.js', 'copias.js', 'sifito-core.js', 'exemplo.js']);
const ATR = new Set(['placeholder', 'title', 'aria-label', 'alt', 'data-dica', 'data-lista-txt']);
// palavras minúsculas soltas que aparecem no ecrã (as outras são chaves do código)
const SOLTAS = new Set(['e', 'a', 'às']);
export const limpo = (s) => s.replace(/[\s\u00a0]+/g, ' ').trim();
// só conta como texto do ecrã o que parece uma frase ou um rótulo
const eTexto = (s) => {
  const t = limpo(s).split(H).join('').trim();
  if (!/[A-Za-zÀ-ÿ]{2}/.test(t)) return false;
  if (/^[a-z0-9_\-.:#/[\]="'(),*+>~ ]*$/.test(t) && !/ [a-z]{2,} /.test(' ' + t + ' ')) return false; // chaves, classes, seletores
  if (/^(https?:|data:|#|\.|\/|--|@media|M\d|application\/|text\/|image\/)/.test(t)) return false;
  if (/[{};]\s*[a-z-]+:|:\s*(var|calc|rgba?)\(|^\[|\]$|=>|^\w+\(|\bpx\b|&&|\|\|/.test(t)) return false;
  return true;
};
export function textos(dir, mais = []) {
  const T = new Map();
  const junta = (s, f, o) => { const t = limpo(s).split(H).join('{}').replace(/(\{\}\s*)+$/, (m) => m).trim(); if (!T.has(t)) T.set(t, { f: new Set(), o: new Set() }); T.get(t).f.add(f); T.get(t).o.add(o); };
  const anda = (n, f) => { // árvore HTML
    if (n.nodeName === '#text') { if (eTexto(n.value)) junta(n.value, f, 'html'); return; }
    if (/^(style|script|svg|path)$/.test(n.nodeName)) return;
    (n.attrs || []).forEach((a) => { if (ATR.has(a.name) && eTexto(a.value)) junta(a.value, f, 'atr'); });
    (n.childNodes || []).forEach((c) => anda(c, f)); if (n.content) anda(n.content, f);
  };
  const cadeia = (s, f, html) => { if (/<\/?[a-z!][^>]*>?|<[a-z]/i.test(s) || html) { anda(parseFragment(s), f); } else if (eTexto(s) || SOLTAS.has(limpo(s))) junta(s.replace(/&nbsp;/g, ' '), f, /^\s|\s$/.test(s) ? 'esp' : 'str'); };
  for (const f of readdirSync(dir).filter((x) => x.endsWith('.js') && !FORA.has(x)).concat(mais)) {
    const fonte = readFileSync(dir + '/' + f, 'utf8');
    if (f.endsWith('.html')) { anda(parseFragment(fonte.replace(/<script[\s\S]*?<\/script>/g, '').replace(/<style[\s\S]*?<\/style>/g, '')), f); continue; }
    const visita = (n, pai, chave) => {
      if (!n || typeof n !== 'object') return;
      if (Array.isArray(n)) { n.forEach((x) => visita(x, pai, chave)); return; }
      if (!n.type) return;
      if ((n.type === 'Property' || n.type === 'MemberExpression') && !n.computed) { visita(n.type === 'Property' ? n.value : n.object, n); return; }
      if (n.type === 'BinaryExpression' && /^[=!]==?$/.test(n.operator)) { [n.left, n.right].forEach((x) => { if (x.type !== 'Literal') visita(x, n); }); return; }
      if (n.type === 'Literal') { if (typeof n.value === 'string') cadeia(n.value, f); return; }
      if (n.type === 'TemplateLiteral' || (n.type === 'BinaryExpression' && n.operator === '+')) {
        let s = ''; const resto = [];
        const abre = (x) => {
          if (x.type === 'BinaryExpression' && x.operator === '+') { abre(x.left); abre(x.right); } else if (x.type === 'Literal' && typeof x.value === 'string') s += x.value; else if (x.type === 'TemplateLiteral') x.quasis.forEach((q, i) => { s += q.value.cooked; if (x.expressions[i]) abre(x.expressions[i]); }); else { s += H; resto.push(x); }
        };
        abre(n); if (s.split(H).join('').trim()) cadeia(s, f); resto.forEach((x) => visita(x, n)); return;
      }
      if (n.type === 'CallExpression' && n.callee.type === 'MemberExpression' && /^(querySelector|querySelectorAll|closest|matches|getItem|setItem|addEventListener|createElement|includes|startsWith|endsWith|split|getAttribute|setAttribute|hasAttribute|test|exec|match|replace)$/.test(n.callee.property.name || '')) { visita(n.callee.object, n); n.arguments.forEach((x) => { if (x.type !== 'Literal') visita(x, n); }); return; }
      for (const k of Object.keys(n)) if (k !== 'type' && k !== 'start' && k !== 'end') visita(n[k], n, k);
    };
    visita(parse(fonte, { ecmaVersion: 'latest', sourceType: 'script', allowReturnOutsideFunction: true }), null);
  }
  return T;
}
if (process.argv[1] && process.argv[1].endsWith('textos.mjs')) {
  const T = textos(new URL('..', import.meta.url).pathname.replace(/\/$/, ''), ['index.html', 'apresentacao.html']);
  if (process.argv.includes('--json')) console.log(JSON.stringify(Object.fromEntries([...T].map(([k, v]) => [k, [[...v.f].join(' '), [...v.o].join(' ')]]))));
  else { const l = [...T.keys()]; console.log(l.length, 'textos,', l.join(' ').length, 'caracteres'); }
}
