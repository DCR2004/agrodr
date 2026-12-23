/* AgroDR — listas predefinidas com «criar novo» no fim.
   Um <select data-lista="chave"> com a opção value="__novo__" abre, logo abaixo, uma caixa para escrever o novo valor.
   O valor fica guardado na unidade de exploração:
   - data-lista="oper": nova operação em Definições › Mão de obra › Operações (tipo em data-oper-tipo);
   - outra chave: lista própria da unidade em cfg «listas» (AGDR.listaValores(chave, base) devolve base + próprios). */
(() => {
  const AG = window.AG, AGDR = (window.AGDR = window.AGDR || {});
  if (!AG) return;
  const esc = AG.esc;
  const listas = () => (AG.ST.data.cfg && AG.ST.data.cfg.get('listas')) || {};
  AGDR.listaValores = (chave, base) => {
    const prop = (listas()[chave] || []).filter(Boolean);
    return [...new Set((base || []).concat(prop))];
  };
  const fechar = (box) => { if (box) box.remove(); };
  const caixa = (sel) => {
    const lbl = sel.closest('label') || sel;
    let box = lbl.nextElementSibling && lbl.nextElementSibling.classList.contains('ln-box') ? lbl.nextElementSibling : null;
    if (box) { box.querySelector('input').focus(); return; }
    const txt = sel.dataset.listaTxt || (sel.dataset.lista === 'oper' ? 'Nome da nova operação' : sel.dataset.lista === 'parc' ? 'Nome da nova parcela (complete-a depois em Parcelas)' : 'Novo valor');
    lbl.insertAdjacentHTML('afterend', '<div class="ln-box' + (lbl.classList.contains('full') ? ' full' : '') + '"><input type="text" maxlength="80" placeholder="' + esc(txt) + '" aria-label="' + esc(txt) + '"><button type="button" class="b p s" data-ln="ok">Adicionar</button><button type="button" class="b s" data-ln="x">Cancelar</button></div>');
    box = lbl.nextElementSibling; box._sel = sel;
    const i = box.querySelector('input'); i.focus();
    i.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); box.querySelector('[data-ln=ok]').click(); } if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); box.querySelector('[data-ln=x]').click(); } });
  };
  const anterior = (sel) => { const v = sel.dataset.prev; const o = [...sel.options].find((x) => x.value === v && v !== '__novo__'); sel.value = o ? v : (sel.options[0] ? sel.options[0].value : ''); };
  document.addEventListener('focusin', (e) => { const s = e.target; if (s.tagName === 'SELECT' && s.dataset.lista && s.value !== '__novo__') s.dataset.prev = s.value; });
  document.addEventListener('change', (e) => {
    const s = e.target;
    if (s.tagName !== 'SELECT' || !s.dataset.lista) return;
    if (s.value === '__novo__') { e.stopImmediatePropagation(); caixa(s); } else s.dataset.prev = s.value;
  }, true);
  document.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-ln]'); if (!b) return;
    const box = b.closest('.ln-box'), sel = box && box._sel; if (!sel) return;
    e.preventDefault();
    if (b.dataset.ln === 'x') { anterior(sel); fechar(box); sel.focus(); return; }
    const v = box.querySelector('input').value.trim().replace(/\s+/g, ' ');
    if (!v) { box.querySelector('input').focus(); return; }
    const ja = [...sel.options].find((o) => o.value.toLowerCase() === v.toLowerCase() && o.value !== '__novo__');
    if (!ja) {
      const k = sel.dataset.lista;
      let ok;
      if (k === 'oper') ok = await AG.gravar('oper', { nome: v, tipo: sel.dataset.operTipo || 'Operação geral', visivel: 'Sim' });
      else if (k === 'parc') ok = await AG.gravar('parc', { nome: v, visivel: 'Sim', arquivado: 'Não', cor: '#f5b400' });
      else { const l = listas(); ok = await AG.gravar('cfg', { ...l, id: 'listas', [k]: [...new Set((l[k] || []).concat(v))] }); }
      if (ok === null) return;
      const nv = sel.querySelector('option[value="__novo__"]');
      const o = document.createElement('option'); o.textContent = v; o.value = v;
      sel.insertBefore(o, nv);
      AG.toast('«' + v + '» ficou na lista desta unidade de exploração.');
    }
    sel.value = ja ? ja.value : v; sel.dataset.prev = sel.value;
    fechar(box);
    sel.dispatchEvent(new Event('change', { bubbles: true }));
    sel.focus();
  });
  // não deixa gravar com «criar novo» escolhido sem o valor escrito
  document.addEventListener('submit', (e) => { const s = e.target.querySelector && e.target.querySelector('select[data-lista]'); const ss = e.target.querySelectorAll ? [...e.target.querySelectorAll('select[data-lista]')].filter((x) => x.value === '__novo__') : []; if (s && ss.length) { e.preventDefault(); e.stopImmediatePropagation(); caixa(ss[0]); AG.toast('Escreva o novo valor e carregue em «Adicionar».'); } }, true);
  // duração em horas:minutos (seletor de hora) guardada em horas decimais no campo escondido
  const durSync = (e) => { const t = e.target; if (!t.dataset || !t.dataset.dur) return; const h = t.form && t.form.querySelector('[name="' + t.dataset.dur + '"]'); if (!h) return; const m = String(t.value || '').match(/^(\d{1,2}):(\d{2})$/); h.value = m ? Math.round((+m[1] + +m[2] / 60) * 10000) / 10000 : ''; h.dispatchEvent(new Event('input', { bubbles: true })); };
  document.addEventListener('change', durSync); document.addEventListener('input', durSync);
  const css = '.ln-box{grid-column:1/-1;max-width:520px;display:flex;gap:6px;align-items:center;margin:-4px 0 6px}.ln-box input{flex:1;min-width:0}';
  document.head.insertAdjacentHTML('beforeend', '<style>' + css + '</style>');
})();
