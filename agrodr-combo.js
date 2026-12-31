/* AgroDR — caixas de escrever com sugestões (Serviço, Parâmetro, Unidade, Fruta, Variedade, Motivo…).
   Em vez da lista antiga do navegador (<datalist>), mostra uma lista com o design do AgroDR, com pesquisa
   sem acentos e, no fim, «+ Adicionar à lista» para criar novas opções, guardadas na unidade de exploração
   (cfg «listas», chave «dl:<lista>»). Nos produtos, o fim da lista leva a «Registar novo produto». */
(() => {
  const AG = window.AG, AGDR = (window.AGDR = window.AGDR || {});
  if (!AG) return;
  const esc = AG.esc;
  const MAX = 80;
  const norm = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  const chaveDe = (id) => 'dl:' + String(id || '').replace(/-\d+$/, '');
  const listas = () => (AG.ST.data.cfg && AG.ST.data.cfg.get('listas')) || {};
  const GERIR = { 'lp-dl': 'prod' };
  AGDR.comboValores = (id) => {
    const dl = document.getElementById(id), xs = [], vistos = new Set();
    const add = (v, l) => { const k = norm(v); if (!v || vistos.has(k)) return; vistos.add(k); xs.push({ v, l: l && l !== v ? l : '' }); };
    if (dl) for (const o of dl.options) add(o.value, o.label || o.textContent);
    (listas()[chaveDe(id)] || []).forEach((v) => add(v));
    return xs;
  };
  function converter(root) {
    if (!root || !root.querySelectorAll) return;
    const xs = root.matches && root.matches('input[list]') ? [root] : root.querySelectorAll('input[list]');
    xs.forEach((i) => { i.dataset.dl = i.getAttribute('list'); i.removeAttribute('list'); i.setAttribute('autocomplete', 'off'); i.classList.add('cb-in'); i.setAttribute('role', 'combobox'); i.setAttribute('aria-autocomplete', 'list'); i.setAttribute('aria-expanded', 'false'); });
  }
  AGDR.comboConverter = converter;
  new MutationObserver((ms) => { for (const m of ms) { if (m.type === 'attributes') { if (m.target.hasAttribute('list')) converter(m.target); continue; } m.addedNodes.forEach((n) => { if (n.nodeType === 1) converter(n); }); } }).observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['list'] });
  const iniciar = () => converter(document.body);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar); else iniciar();

  let pop = null, alvo = null, ativo = -1, itens = [];
  const fechar = () => { if (pop) pop.remove(); if (alvo) alvo.setAttribute('aria-expanded', 'false'); pop = null; alvo = null; ativo = -1; itens = []; };
  function posicionar() {
    if (!pop || !alvo) return;
    const r = alvo.getBoundingClientRect(), h = Math.min(320, pop.scrollHeight || 320), baixo = window.innerHeight - r.bottom;
    pop.style.left = Math.max(6, Math.min(r.left, window.innerWidth - Math.max(r.width, 240) - 6)) + 'px';
    pop.style.width = Math.max(r.width, 240) + 'px';
    pop.style.top = (baixo < h + 12 && r.top > baixo ? Math.max(6, r.top - h - 4) : r.bottom + 4) + 'px';
  }
  function desenhar() {
    if (!alvo) return;
    const id = alvo.dataset.dl, q = norm(alvo.value), todos = AGDR.comboValores(id);
    const xs = (q ? todos.filter((x) => norm(x.v).includes(q) || norm(x.l).includes(q) || norm(INTL.t(x.v)).includes(q)).sort((a, b) => (norm(a.v).startsWith(q) ? 0 : 1) - (norm(b.v).startsWith(q) ? 0 : 1)) : todos).slice(0, MAX);
    const exato = todos.some((x) => norm(x.v) === q);
    itens = xs.map((x) => ({ t: 'v', v: x.v }));
    let h = xs.map((x, i) => '<div class="cb-op" role="option" data-i="' + i + '">' + esc(x.v) + (x.l ? '<small>' + esc(x.l) + '</small>' : '') + '</div>').join('');
    if (!xs.length) h += '<div class="cb-vz">Sem opções' + (q ? ' com «' + esc(alvo.value.trim()) + '»' : '') + '.</div>';
    const g = GERIR[id];
    if (g && AGDR.GERIR && AGDR.GERIR[g] && alvo.closest('#dlg')) { itens.push({ t: 'g', g }); h += '<div class="cb-op cb-novo" role="option" data-i="' + (itens.length - 1) + '">' + esc(AGDR.GERIR[g].txt) + '</div>'; }
    else if (!g) {
      if (q && !exato) { itens.push({ t: 'n', v: alvo.value.trim().replace(/\s+/g, ' ') }); h += '<div class="cb-op cb-novo" role="option" data-i="' + (itens.length - 1) + '">+ Adicionar «' + esc(alvo.value.trim()) + '» à lista</div>'; }
      else h += '<div class="cb-dica">Para criar uma opção nova, escreva-a e escolha «+ Adicionar à lista».</div>';
    }
    pop.innerHTML = h; ativo = -1; posicionar();
  }
  function abrir(i) {
    if (alvo === i && pop) { desenhar(); return; }
    fechar(); alvo = i;
    pop = document.createElement('div'); pop.className = 'cb-pop'; pop.setAttribute('role', 'listbox');
    (i.closest('dialog') || document.body).appendChild(pop);
    i.setAttribute('aria-expanded', 'true');
    desenhar();
  }
  const disparar = (i) => { i.dispatchEvent(new Event('input', { bubbles: true })); i.dispatchEvent(new Event('change', { bubbles: true })); };
  async function escolher(n) {
    const it = itens[n], i = alvo; if (!it || !i) return;
    if (it.t === 'v') { i.value = it.v; fechar(); disparar(i); return; }
    if (it.t === 'g') { fechar(); AGDR.gerirIr(it.g, i); return; }
    if (it.t === 'n') {
      const k = chaveDe(i.dataset.dl), l = listas();
      const ok = await AG.gravar('cfg', { ...l, id: 'listas', [k]: [...new Set((l[k] || []).concat(it.v))] });
      if (ok === null) return;
      i.value = it.v; fechar(); disparar(i);
      AG.toast('«' + it.v + '» ficou na lista desta unidade de exploração.');
    }
  }
  const marcarAtivo = () => { if (!pop) return; pop.querySelectorAll('.cb-op').forEach((e) => e.classList.toggle('on', Number(e.dataset.i) === ativo)); const e = pop.querySelector('.cb-op.on'); if (e) e.scrollIntoView({ block: 'nearest' }); };
  document.addEventListener('focusin', (e) => { const i = e.target; if (i.classList && i.classList.contains('cb-in')) abrir(i); else if (pop && !(e.target.closest && e.target.closest('.cb-pop'))) fechar(); });
  document.addEventListener('input', (e) => { const i = e.target; if (i.classList && i.classList.contains('cb-in') && e.isTrusted) abrir(i); });
  document.addEventListener('click', (e) => { const i = e.target; if (i.classList && i.classList.contains('cb-in') && !pop) abrir(i); });
  document.addEventListener('mousedown', (e) => {
    if (!pop) return;
    const o = e.target.closest && e.target.closest('.cb-op');
    if (o && pop.contains(o)) { e.preventDefault(); escolher(Number(o.dataset.i)); return; }
    if (e.target.closest && e.target.closest('.cb-pop')) { e.preventDefault(); return; }
    if (e.target !== alvo) fechar();
  }, true);
  document.addEventListener('keydown', (e) => {
    if (!pop || e.target !== alvo) return;
    if (e.key === 'ArrowDown') { e.preventDefault(); ativo = Math.min(itens.length - 1, ativo + 1); marcarAtivo(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); ativo = Math.max(0, ativo - 1); marcarAtivo(); }
    else if (e.key === 'Enter' && ativo >= 0) { e.preventDefault(); e.stopPropagation(); escolher(ativo); }
    else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); fechar(); }
    else if (e.key === 'Tab') fechar();
  }, true);
  document.addEventListener('focusout', (e) => { if (e.target === alvo) setTimeout(() => { if (alvo && document.activeElement !== alvo) fechar(); }, 150); });
  (AGDR.sobrepostos = AGDR.sobrepostos || []).push({ abertos: () => (pop ? [pop] : []), dentro: (t) => t === alvo, fecha: fechar });
  window.addEventListener('resize', posicionar);
  document.addEventListener('scroll', (e) => { if (pop && !(e.target.closest && e.target.closest('.cb-pop'))) posicionar(); }, true);
  const css = '.cb-pop{position:fixed;z-index:80;max-height:320px;overflow:auto;background:var(--bg,#fff);border:1px solid var(--line,#dfe5e1);border-radius:8px;box-shadow:0 8px 24px rgba(0,0,0,.15);padding:6px;font-size:14px}'
    + '.cb-op{padding:7px 8px;border-radius:6px;cursor:pointer;color:var(--ink,#1f2a24);display:flex;flex-direction:column;gap:1px}.cb-op small{color:var(--mut,#6b7a72);font-size:12px}.cb-op:hover,.cb-op.on{background:var(--panel,#f1f5f2)}'
    + '.cb-novo{color:var(--g,#2f8f5b);font-weight:600;border-top:1px solid var(--line,#dfe5e1);margin-top:4px;border-radius:0 0 6px 6px}.cb-vz,.cb-dica{color:var(--mut,#6b7a72);padding:7px 8px;font-size:13px}.cb-dica{border-top:1px solid var(--line,#dfe5e1);margin-top:4px}'
    + 'input.cb-in{background-image:url("data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\' viewBox=\'0 0 24 24\' fill=\'none\' stroke=\'%232f8f5b\' stroke-width=\'2.2\' stroke-linecap=\'round\' stroke-linejoin=\'round\'%3E%3Cpath d=\'M6 9l6 6 6-6\'/%3E%3C/svg%3E");background-repeat:no-repeat;background-position:right 8px center;background-size:16px 16px;padding-right:30px}';
  document.head.insertAdjacentHTML('beforeend', '<style>' + css + '</style>');
})();
