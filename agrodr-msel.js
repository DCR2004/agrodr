// Seletor múltiplo em lista suspensa (subparcelas, setores, zonas homogéneas…).
// Transforma qualquer caixa ".subsel" de um formulário numa caixa compacta com etiquetas removíveis;
// ao abrir mostra pesquisa, "Selecionar todas" e o botão Ok. As caixas de seleção originais continuam no
// formulário (escondidas na lista), por isso a gravação e os cálculos funcionam como antes.
(() => {
  'use strict';
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const MAX_CHIPS = 6;
  const nomeDe = (lab) => { const c = lab.cloneNode(true); c.querySelectorAll('input,.mut').forEach((x) => x.remove()); return c.textContent.trim(); };
  const avisa = (inp) => inp.dispatchEvent(new Event('change', { bubbles: true }));

  function montar(box, rotulo) {
    if (box.dataset.msel) return null;
    box.dataset.msel = '1';
    const w = document.createElement('div'); w.className = 'msel';
    w.innerHTML = '<div class="msel-campo" tabindex="0" role="button" aria-haspopup="listbox"><span class="msel-chips"></span><span class="msel-seta" aria-hidden="true">▾</span></div>'
      + '<div class="msel-pop" hidden><div class="msel-topo"><input type="search" class="msel-proc" placeholder="Pesquisar" aria-label="Pesquisar"><button type="button" class="b s p msel-ok">Ok</button></div>'
      + '<label class="msel-todas"><input type="checkbox"> Selecionar todas</label></div>';
    if (rotulo) w.dataset.rotulo = rotulo;
    box.parentNode.insertBefore(w, box);
    w.querySelector('.msel-pop').appendChild(box);
    const campo = w.querySelector('.msel-campo'), pop = w.querySelector('.msel-pop'), proc = w.querySelector('.msel-proc'), todas = w.querySelector('.msel-todas input');
    const labs = () => [...box.querySelectorAll(':scope > label')];
    let assin = '';
    const desenhar = () => {
      const ls = labs(), sel = ls.filter((l) => l.querySelector('input').checked);
      const s = sel.map((l) => l.querySelector('input').value).join('|');
      if (s === assin && w.dataset.feito) return; assin = s; w.dataset.feito = '1';
      const todosVer = w.dataset.todos === '1';
      const mostra = todosVer ? sel : sel.slice(0, MAX_CHIPS);
      w.querySelector('.msel-chips').innerHTML = (sel.length ? '' : '<span class="msel-ph">Selecionar…</span>')
        + mostra.map((l) => '<span class="msel-chip" data-v="' + esc(l.querySelector('input').value) + '">' + esc(nomeDe(l)) + '<button type="button" class="msel-x" aria-label="Remover" title="Remover">×</button></span>').join('')
        + (sel.length > MAX_CHIPS ? '<button type="button" class="msel-mais">' + (todosVer ? 'Mostrar menos ▲' : 'Mostrar todos (' + sel.length + ') ▼') + '</button>' : '');
      todas.checked = ls.length > 0 && sel.length === ls.length;
      todas.indeterminate = sel.length > 0 && sel.length < ls.length;
    };
    const abrir = () => { document.querySelectorAll('.msel-pop:not([hidden])').forEach((p) => { if (p !== pop) p.hidden = true; }); pop.hidden = false; w.classList.add('aberto'); proc.value = ''; filtrar(); proc.focus(); };
    const fechar = () => { pop.hidden = true; w.classList.remove('aberto'); desenhar(); };
    const filtrar = () => { const q = proc.value.trim().toLowerCase(); labs().forEach((l) => { l.hidden = !!q && !l.textContent.toLowerCase().includes(q); }); };
    campo.addEventListener('click', (e) => {
      const x = e.target.closest('.msel-x');
      if (x) { const v = x.parentElement.dataset.v; const i = [...box.querySelectorAll('input')].find((k) => k.value === v); if (i) { i.checked = false; avisa(i); } desenhar(); e.stopPropagation(); return; }
      if (e.target.closest('.msel-mais')) { w.dataset.todos = w.dataset.todos === '1' ? '' : '1'; assin = '-'; desenhar(); e.stopPropagation(); return; }
      if (pop.hidden) abrir(); else fechar();
    });
    campo.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowDown') { e.preventDefault(); abrir(); } });
    proc.addEventListener('input', filtrar);
    proc.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); fechar(); } if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); fechar(); campo.focus(); } });
    w.querySelector('.msel-ok').addEventListener('click', fechar);
    todas.addEventListener('change', () => { const marcar = todas.checked; labs().filter((l) => !l.hidden).forEach((l) => { const i = l.querySelector('input'); if (i.checked !== marcar) { i.checked = marcar; avisa(i); } }); desenhar(); });
    box.addEventListener('change', desenhar);
    w._fechar = fechar; // tocar fora, Esc ou passar para outro campo: ver «sobrepostos» em agrodr-ui.js
    w._desenhar = desenhar;
    desenhar();
    return w;
  }

  // Zonas homogéneas por cima das subparcelas do registo (como no programa de referência): escolher uma zona marca as suas subparcelas.
  function zonas(box) {
    const AG = window.AG; if (!AG || !AG.L || box.id !== 'subsel' || box.dataset.zonas) return;
    const ha = new Set([...box.querySelectorAll('input[type=checkbox]')].map((e) => e.value)); // só as subparcelas que se podem escolher
    const zs = AG.usaveis('zona').map((z) => ({ id: z.id, nome: z.nome, subs: (z.subs || []).filter((s) => ha.has(s)) })).filter((z) => z.subs.length);
    // subparcelas com "Grupo (zona homogénea)" preenchido contam também como zona
    const grp = {}; AG.L('sub').forEach((s) => { if (s.grupo && ha.has(s.id)) (grp[s.grupo] = grp[s.grupo] || []).push(s.id); });
    Object.keys(grp).forEach((g) => { if (!zs.some((z) => z.nome === g)) zs.push({ id: 'grupo:' + g, nome: g, subs: grp[g] }); });
    zs.sort((a, b) => String(a.nome).localeCompare(String(b.nome)));
    box.dataset.zonas = '1';
    if (!zs.length) return;
    const marc = new Set([...box.querySelectorAll('input:checked')].map((i) => i.value));
    const zbox = document.createElement('div'); zbox.className = 'subsel msel-zonas';
    zbox.innerHTML = zs.map((z) => '<label><input type="checkbox" value="' + esc(z.id) + '"' + ((z.subs || []).every((s) => marc.has(s)) ? ' checked' : '') + '>' + esc(z.nome) + '</label>').join('');
    const bloco = document.createElement('div'); bloco.className = 'msel-par';
    const pai = box.closest('.msel') || box;
    const cel = pai.parentElement; // div.full que contém o título e a caixa
    const c1 = document.createElement('div'), c2 = document.createElement('div');
    c1.innerHTML = '<span class="mut msel-lb">Zonas homogéneas</span>'; c2.innerHTML = '<span class="mut msel-lb">' + (AG.edit && AG.edit.tipo === 'tarefa' ? 'Subparcelas (opcional)' : 'Subparcelas *') + '</span>';
    cel.insertBefore(bloco, pai); c1.appendChild(zbox); bloco.append(c1, c2); c2.appendChild(pai);
    const wz = montar(zbox);
    zbox.addEventListener('change', (e) => {
      const z = zs.find((x) => x.id === e.target.value); if (!z) return;
      const ids = new Set(z.subs || []);
      box.querySelectorAll('input').forEach((i) => { if (ids.has(i.value) && i.checked !== e.target.checked) { i.checked = e.target.checked; avisa(i); } });
      e.stopPropagation(); // a caixa das zonas não é um campo do registo
      const ws = box.closest('.msel'); if (ws && ws._desenhar) ws._desenhar();
    });
    zbox.querySelectorAll('input').forEach((i) => i.removeAttribute('name'));
    if (wz) wz.dataset.campo = 'zonas';
  }

  function tratar(raiz) {
    (raiz || document).querySelectorAll('dialog .subsel:not([data-msel])').forEach((box) => {
      if (box.classList.contains('msel-zonas')) return;
      montar(box);
      zonas(box);
      // os atalhos antigos de grupos ficam substituídos por "Selecionar todas" e pelas zonas
      if (box.id === 'subsel') { const cel = box.closest('.full'); const row = cel && cel.querySelector(':scope > .row'); if (row && cel.querySelector('.msel-zonas')) row.hidden = true; }
    });
  }
  // Marcações feitas pelo próprio formulário (setor, contador, grupo…) não disparam eventos: atualizar as etiquetas a cada instante.
  setInterval(() => { const d = document.getElementById('dlg'); if (d && d.open) d.querySelectorAll('.msel').forEach((w) => w._desenhar && w._desenhar()); }, 400);
  const iniciar = () => {
    const d = document.getElementById('dlg'); if (!d) return;
    new MutationObserver(() => tratar(d)).observe(d, { childList: true, subtree: true });
    tratar(d);
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar); else iniciar();
  window.AGDR = window.AGDR || {}; window.AGDR.msel = { montar, tratar };
  (AGDR.sobrepostos = AGDR.sobrepostos || []).push({ abertos: () => document.querySelectorAll('.msel.aberto'), fecha: (w) => { const f = w.contains(document.activeElement); w._fechar(); if (f) w.querySelector('.msel-campo').focus({ preventScroll: true }); } });
})();
