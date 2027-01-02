/* AgroDR · língua do ecrã: português, inglês, espanhol e francês.
   O sistema está escrito em português; cada texto do ecrã é procurado no dicionário da língua escolhida (linguas/<língua>.json),
   em que «{}» marca o que muda (nomes, números, datas) e «{#}» o que tem de ser um número ou um valor. O que não está no dicionário, como os nomes e as notas de cada
   utilizador, fica como foi escrito, e os registos guardam-se sempre iguais, qualquer que seja a língua.
   A língua é de cada pessoa; a moeda, o imposto e os formatos são da unidade (intl.js) e entram aqui, em português também. */
(() => {
  'use strict';
  if (typeof INTL === 'undefined') return;
  const LINGUAS = [['pt', 'Português'], ['en', 'English'], ['es', 'Español'], ['fr', 'Français']];
  const CONTA = { pt: 'pt-PT', en: 'en', es: 'es', fr: 'fr' };
  const lsLer = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } }, lsPor = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* sem armazenamento */ } };
  // Quem já usava o AgroDR continua em português até escolher outra língua; quem abre pela primeira vez vê a do navegador.
  const primeira = () => {
    let nova = true; try { nova = !Object.keys(localStorage).some((k) => k.startsWith('ag:')); } catch (e) { nova = false; }
    const l = nova ? (navigator.languages || [navigator.language || 'pt']).map((x) => String(x).slice(0, 2).toLowerCase()).find((x) => CONTA[x]) || 'en' : 'pt';
    lsPor('ag:lingua', l); lsPor('ag:lingua_auto', '1'); return l;
  };
  const L = (() => { const q = /[?&]lingua=(pt|en|es|fr)\b/.exec(location.search); if (q) { lsPor('ag:lingua', q[1]); try { const u = new URL(location.href); u.searchParams.delete('lingua'); history.replaceState(history.state, '', u); } catch (e) { /* fica o endereço */ } return q[1]; } const l = lsLer('ag:lingua'); return CONTA[l] ? l : primeira(); })();
  INTL.lingua = L; document.documentElement.lang = L === 'pt' ? 'pt-PT' : L;

  // ---------- dicionário ----------
  const FRACAS = new Set('com para por que não sem dos das nos nas uma uns umas mais este esta esse essa pelo pela aos entre até como ou seu sua são foi ser ter tem'.split(' '));
  const PAL = /[A-Za-zÀ-ÿ]{2,}/g, limpo = (s) => s.replace(/[\s\u00a0]+/g, ' ').trim(), reEsc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const NUMERO = '([^A-Za-zÀ-ÿ:;]*\\d[^A-Za-zÀ-ÿ:;]*(?:\\s?[A-Za-zÀ-ÿ]{0,3}[$£€¥]?(?:/[A-Za-z³]{1,4})?)?|[A-Za-z]{0,3}[$£€¥][^A-Za-zÀ-ÿ:;]*\\d[^A-Za-zÀ-ÿ:;]*)';
  const HORA = '(\\d{1,2}[:.h]\\d{2}(?:\\s?[AP]M)?)'; // {h}: uma hora, «08:00» ou «8:00 AM»
  let EX = new Map(), BALDE = new Map(), MEMO = new Map(), pronto = false;
  function carregar(d) {
    EX = new Map(); BALDE = new Map(); MEMO = new Map();
    for (const k of Object.keys(d)) {
      const v = d[k]; if (!/\{[#h]?\}/.test(k)) { EX.set(k, v); continue; }
      const num = /\{[#h]\}/.test(k), lit = k.split(/\{[#h]?\}/), tipos = k.match(/\{[#h]?\}/g), ps = lit.join(' ').match(PAL) || [], forte = ps.filter((p) => num || (p.length >= 4 && !FRACAS.has(p.toLowerCase()))).sort((a, b) => b.length - a.length)[0];
      if (!forte) continue; // um molde só com palavras curtas apanharia nomes escritos pelo utilizador
      const m = { n: lit.join('').length, re: new RegExp('^' + lit.map((x, i) => reEsc(x) + (i < tipos.length ? (tipos[i] === '{#}' ? NUMERO : tipos[i] === '{h}' ? HORA : '([\\s\\S]*?)') : '')).join('') + '$'), v };
      if (!BALDE.has(forte)) BALDE.set(forte, []); BALDE.get(forte).push(m);
    }
    BALDE.forEach((xs) => xs.sort((a, b) => b.n - a.n)); pronto = true;
  }
  // devolve a tradução ou null quando o texto não é do sistema
  function procurar(s, fundo) {
    const e = EX.get(s); if (e !== undefined) return INTL.rot(e);
    if (fundo && /^[a-zà-ÿ]/.test(s)) { const m = EX.get(s[0].toUpperCase() + s.slice(1)); if (m) return INTL.rot(/^[A-ZÀ-Ý]{2}/.test(m) ? m : m[0].toLowerCase() + m.slice(1)); } // «Editar» + «setor de rega»
    let melhor = null, r = null; const vistas = new Set();
    for (const p of s.match(PAL) || []) { if (vistas.has(p)) continue; vistas.add(p); for (const m of BALDE.get(p) || []) { if (melhor && m.n <= melhor.n) break; const x = m.re.exec(s); if (x) { melhor = m; r = x; break; } } }
    if (melhor) { let i = 0; const h = (x) => (fundo > 4 || !x ? x || '' : dentro(x, fundo + 1)); return INTL.rot(melhor.v).replace(/\{(\d*)\}/g, (_, n) => { const k = n ? Number(n) : ++i; return h(r[k]); }); }
    return null;
  }
  // um bocado de texto: procura-o inteiro e, se não existir, pelas partes que o AgroDR costuma juntar («a · b», «Nome *», «Rótulo:»)
  function dentro(x, fundo) {
    const m = /^([\s\u00a0]*)([\s\S]*?)([\s\u00a0]*)$/.exec(x), s = limpo(m[2]); if (!s || !/[A-Za-zÀ-ÿ€]/.test(s)) return x;
    let t = procurar(s, fundo);
    if (t == null) { const b = /^(\d\d|NA|BBCH \d\d) – ([\s\S]+)$/.exec(s); if (b) { const y = dentro(b[2], fundo + 1); if (y !== b[2]) t = b[1] + ' – ' + y; } } // estado BBCH: «65 – Plena floração»
    if (t == null) { const r = /^([^:]{2,60}): ([\s\S]+)$/.exec(s), e = r && (EX.get(r[1]) || EX.get(r[1] + ':')); if (e) t = INTL.rot(e).replace(/[\s\u00a0]*:$/, '') + (L === 'fr' ? '\u00a0: ' : ': ') + dentro(r[2], fundo + 1); }
    if (t == null && s.includes(' · ')) { const ps = s.split(' · '), q = ps.map((p) => dentro(p, fundo + 1)); if (q.some((y, i) => y !== ps[i])) t = q.join(' · '); }
    if (t == null) { const f = /^([(«"+✓✱○·–—-]*\s*)([\s\S]*?)(\s*[)»":*.…,;›!?·⇅▾▴▲▼]+)?$/.exec(s); if (f && f[2] && (f[1] || f[3])) { let y = procurar(f[2], fundo); if (y != null) t = f[1] + y + (f[3] || ''); else if (f[1] && f[3]) { y = procurar(f[2] + f[3].trimEnd(), fundo); if (y != null) t = f[1] + y; } } }
    if (t == null) { const c = /^([^()]{2,60}) \(([^()]{2,60})\)$/.exec(s); if (c) { const y = c.slice(1).map((p) => procurar(p, fundo + 1) || p); if (y[0] !== c[1] || y[1] !== c[2]) t = y[0] + ' (' + y[1] + ')'; } } // «Pereira (PYUCO)»
    if (t == null) { const c = /^([-−+]?\d[\d\s.,]*) ([a-zà-ÿ][^\d]{2,60})$/.exec(s), y = c && procurar(c[2], fundo + 1); if (y) t = c[1] + ' ' + y; } // «152 palotes»
    for (const j of [', ', ' + ']) if (t == null && s.includes(j) && s.length < 200) { const ps = s.split(j), q = ps.map((p) => (EX.has(p) ? INTL.rot(EX.get(p)) : p)); if (q.some((y, i) => y !== ps[i])) t = q.join(j); }
    return t == null ? x : m[1] + t + m[3];
  }
  // temperaturas e vento nas unidades que a pessoa escolheu em «A minha conta › Preferências» (os registos continuam em °C e km/h)
  let UN = { f: false, ms: false };
  const nTxt = (v, casas) => INTL.dec(Math.round(v * 10 ** casas) / 10 ** casas), nLer = (s) => Number(String(s).replace(',', '.').replace('−', '-'));
  const unidades = (s) => {
    if (UN.f && s.includes('°C')) s = s.replace(/([-−]?\d+(?:[.,]\d+)?)(\s?[–/]\s?)([-−]?\d+(?:[.,]\d+)?)([\s\u00a0]?)°C/g, (_, a, m, b, e) => nTxt(nLer(a) * 1.8 + 32, 0) + m + nTxt(nLer(b) * 1.8 + 32, 0) + e + '°F').replace(/([-−]?\d+(?:[.,]\d+)?)([\s\u00a0]?)°C/g, (_, a, e) => nTxt(nLer(a) * 1.8 + 32, 0) + e + '°F');
    if (UN.ms && s.includes('km/h')) s = s.replace(/(\d+(?:[.,]\d+)?)([\s\u00a0]?)km\/h/g, (_, a, e) => nTxt(nLer(a) / 3.6, 1) + e + 'm/s');
    return s;
  };
  function t(x) {
    if (!ativo || !pronto || typeof x !== 'string' || x.length > 6000) return x;
    const g = MEMO.get(x); if (g !== undefined) return g;
    const pt = INTL.termos(x), y = dentro(pt, 0), r = unidades(y === pt && pt !== x && !EX.has(limpo(pt)) ? x : y);
    if (MEMO.size > 20000) MEMO.clear(); MEMO.set(x, r); return r;
  }
  INTL.t = t;

  // ---------- caixas de escrever com sugestões ----------
  // O que se escolhe nas listas do sistema («Pêra», «Poda») aparece na língua do ecrã e grava-se sempre em português, para que os
  // registos, as contas e os relatórios sejam os mesmos para todas as pessoas da unidade, cada uma na sua língua.
  const VI = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value'), CX = new WeakMap();
  const nome = (v) => { const e = ativo && L !== 'pt' && typeof v === 'string' ? EX.get(limpo(v)) : undefined; return e === undefined ? v : INTL.rot(e); };
  const opcoes = (i) => { const id = i.dataset.dl || i.getAttribute('list') || '', f = window.AGDR && AGDR.comboValores; if (f) return f(id).map((x) => x.v); const d = document.getElementById(id); return d ? [...d.options].map((o) => o.value) : []; };
  const paraPt = (i, cru) => {
    const g = CX.get(i) || {}; if (cru === '' || cru === g.out) return cru === '' ? '' : g.pt; const s = limpo(cru).toLowerCase();
    if (g.cru === cru) return g.pt2; const o = opcoes(i).find((v) => { const n = nome(v); return n !== v && n.toLowerCase() === s; }); g.cru = cru; g.pt2 = o === undefined ? cru : o; CX.set(i, g); return g.pt2;
  };
  function caixa(i) {
    if (L === 'pt' || !ativo || CX.has(i) || i.type !== 'text' || i.closest('[translate="no"]')) return;
    const v = VI.get.call(i); CX.set(i, {});
    Object.defineProperty(i, 'value', { configurable: true, get() { return paraPt(i, VI.get.call(i)); }, set(x) { const n = nome(x == null ? '' : String(x)); CX.set(i, { pt: String(x == null ? '' : x), out: n }); VI.set.call(i, n); } });
    if (v) { const n = nome(v); if (n !== v) i.value = v; }
  }
  const caixas = (r) => { if (r.nodeType !== 1) return; const q = 'input[list],input[data-dl],input.cb-in'; if (r.matches(q)) caixa(r); r.querySelectorAll(q).forEach(caixa); };
  document.addEventListener('formdata', (e) => {
    const f = e.target; if (L === 'pt' || !f || !f.elements) return; const nomes = new Set([...f.elements].filter((i) => CX.has(i) && i.name && VI.get.call(i) !== i.value).map((i) => i.name));
    nomes.forEach((n) => { const es = [...f.elements].filter((i) => i.name === n && !i.disabled && (!/^(checkbox|radio)$/.test(i.type) || i.checked)); if (es.length !== e.formData.getAll(n).length) return; e.formData.delete(n); es.forEach((i) => e.formData.append(n, i.value)); });
  }, true);

  // ---------- página ----------
  const NOS = new WeakMap(), ATRS = new WeakMap(), ATR = ['placeholder', 'title', 'aria-label', 'data-l', 'data-r', 'alt', 'label'];
  const fora = (n) => { const e = n.nodeType === 1 ? n : n.parentElement; return !e || !!e.closest('script,style,textarea,[translate="no"],[contenteditable="true"]'); };
  const no = (n) => {
    const g = NOS.get(n), v = n.data; if (g && g.out === v) return; if (!/[A-Za-zÀ-ÿ€]/.test(v) || fora(n)) return;
    const p = n.parentElement; if (p.tagName === 'OPTION' && !p.hasAttribute('value')) p.setAttribute('value', limpo(v)); // o que se grava é sempre o texto original
    const o = t(v); if (o !== v) { NOS.set(n, { pt: v, out: o }); n.data = o; } else NOS.delete(n);
  };
  const atributos = (e, so) => {
    if (e.closest('[translate="no"]')) return;
    for (const a of so || ATR) { const v = e.getAttribute(a); if (!v || (a === 'data-l' && e.dataset.act)) continue; const g = ATRS.get(e) || {}; if (g[a] && g[a].out === v) continue; const o = t(v); if (o !== v) { g[a] = { pt: v, out: o }; ATRS.set(e, g); e.setAttribute(a, o); } }
    if (e.tagName === 'INPUT' && /^(submit|button|reset)$/.test(e.type) && e.value) { const o = t(e.value); if (o !== e.value) e.value = o; }
  };
  const SEL = ATR.map((a) => '[' + a + ']').join(',') + ',input[type=submit],input[type=button]';
  const arvore = (r) => {
    if (r.nodeType === 3) { no(r); return; } if (r.nodeType !== 1 || /^(SCRIPT|STYLE)$/.test(r.tagName)) return;
    const w = document.createTreeWalker(r, NodeFilter.SHOW_TEXT), xs = []; let n; while ((n = w.nextNode())) xs.push(n); xs.forEach(no);
    if (r.matches(SEL)) atributos(r); r.querySelectorAll(SEL).forEach((e) => atributos(e));
    caixas(r);
  };
  // texto português de um elemento, qualquer que seja a língua do ecrã (para o código que reconhece botões e colunas pelo nome)
  INTL.orig = (e) => { if (!e) return ''; if (!ativo) return e.textContent; let s = ''; const w = document.createTreeWalker(e, NodeFilter.SHOW_TEXT); let n; while ((n = w.nextNode())) s += antes(n); return s; };
  const antes = (n) => { const g = NOS.get(n); return g && g.out === n.data ? g.pt : n.data; };
  // título de uma coluna, para o rótulo de cada célula no telemóvel: as linhas do título separadas, sem as setas de ordenar
  INTL.titulo = (e) => { const o = []; if (!e) return ''; const w = document.createTreeWalker(e, NodeFilter.SHOW_TEXT); let n; while ((n = w.nextNode())) { const v = limpo(ativo ? antes(n) : n.data); if (/[A-Za-zÀ-ÿ%€$£]|^\d{4}(\/\d{4})?$/.test(v)) o.push(v); } return o.join(' · '); };
  let ativo = false, OBS = null;
  // voltar a traduzir tudo a partir do original (a moeda, o país ou as unidades mudaram)
  function repor() { MEMO.clear(); const w = document.createTreeWalker(document.documentElement, NodeFilter.SHOW_TEXT), xs = []; let n; while ((n = w.nextNode())) xs.push(n); xs.forEach((x) => { const g = NOS.get(x); if (g && g.out === x.data) { NOS.delete(x); x.data = g.pt; } }); document.querySelectorAll(SEL).forEach((e) => { const g = ATRS.get(e); if (g) { ATR.forEach((a) => { if (g[a] && g[a].out === e.getAttribute(a)) e.setAttribute(a, g[a].pt); }); ATRS.delete(e); } }); if (ativo) arvore(document.documentElement); }
  const ligar = () => {
    if (OBS) return;
    OBS = new MutationObserver((ms) => { for (const m of ms) { if (m.type === 'characterData') no(m.target); else if (m.type === 'attributes') atributos(m.target, [m.attributeName]); else m.addedNodes.forEach(arvore); } });
    OBS.observe(document.documentElement, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATR });
    ['alert', 'confirm', 'prompt'].forEach((k) => { const f = window[k]; if (f) window[k] = (m, ...r) => f.call(window, t(String(m == null ? '' : m)), ...r); });
    const val = Element.prototype.setCustomValidity ? Element.prototype : null; [val, HTMLInputElement.prototype, HTMLSelectElement.prototype, HTMLTextAreaElement.prototype].filter(Boolean).forEach((p) => { const f = p.setCustomValidity; if (f) p.setCustomValidity = function (m) { return f.call(this, m ? t(m) : m); }; });
  };
  const mostrar = () => document.documentElement.classList.remove('lg-espera');
  let pedido = null;
  const buscar = () => pedido || (pedido = fetch('linguas/' + L + '.json').then((r) => { if (!r.ok) throw new Error('erro ' + r.status); return r.json(); }).then((d) => {
    if (Array.isArray(d)) d = Object.fromEntries(d.map((x) => [x, x])); // português: os textos em que entram a moeda, o imposto ou o país
    if (L !== 'pt') INTL.paises().forEach(([c, n]) => { const p = INTL.nomePais(c, 'pt'); if (!(p in d)) d[p] = n; });
    carregar(d);
  }).catch((e) => { pedido = null; console.warn('língua', e); }));
  const precisa = () => L !== 'pt' || INTL.trocas().length > 0 || !INTL.eDe('PT') || UN.f || UN.ms;
  async function verificar() {
    const p = precisa(); if (!p && !ativo) return;
    if (p && !pronto) await buscar();
    if (!pronto) { mostrar(); return; }
    ativo = p; if (ativo) ligar(); repor(); mostrar();
  }
  INTL.aoMudar.push(verificar);
  if (L !== 'pt') { document.documentElement.classList.add('lg-espera'); document.head.insertAdjacentHTML('beforeend', '<style>html.lg-espera body{visibility:hidden}</style>'); setTimeout(mostrar, 4000); }
  verificar(); if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => { if (ativo) arvore(document.documentElement); });

  // ---------- escolher a língua ----------
  const escolher = async (l) => {
    if (!CONTA[l]) return; lsPor('ag:lingua', l); try { localStorage.removeItem('ag:lingua_auto'); } catch (e) { /* nada */ }
    try { const k = window.AG && AG.bdCli && AG.bdCli(); if (k && k.sessao) await k.guardarPerfil({ idioma: CONTA[l] }); } catch (e) { console.warn('língua na conta', e); }
    location.reload();
  };
  INTL.LINGUAS = LINGUAS; INTL.escolherLingua = escolher;
  INTL.selLingua = (extra) => '<select data-lingua translate="no" aria-label="Língua / Language"' + (extra || '') + '>' + LINGUAS.map(([k, n]) => '<option value="' + k + '"' + (k === L ? ' selected' : '') + '>' + n + '</option>').join('') + '</select>';
  document.addEventListener('change', (e) => { if (e.target.matches && e.target.matches('select[data-lingua]')) { e.stopImmediatePropagation(); escolher(e.target.value); } }, true);
  document.querySelectorAll('[data-lingua-aqui]').forEach((e) => { e.innerHTML = INTL.selLingua(); });
  // preferências guardadas na conta: a língua vale em todos os dispositivos, menos onde a pessoa escolheu outra
  INTL.daConta = (p) => {
    if (!p) return; const f = p.unid_temp === '°F', ms = p.unid_vento === 'm/s'; if (f !== UN.f || ms !== UN.ms) { UN = { f, ms }; verificar(); }
    const l = Object.keys(CONTA).find((k) => CONTA[k] === p.idioma); if (l && l !== L && l !== 'pt' && lsLer('ag:lingua_auto') === '1') { lsPor('ag:lingua', l); location.reload(); }
  };
})();
