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
  // opções de uma lista com «criar novo» no fim: base + valores próprios da unidade + o valor atual (o <select> leva data-lista="chave")
  AGDR.optsLista = (chave, base, v, novoTxt, vazio) => {
    const xs = AGDR.listaValores(chave, base || []), s = v == null ? '' : String(v);
    return (vazio === false ? '' : '<option value=""></option>') + xs.map((x) => '<option' + (String(x) === s ? ' selected' : '') + '>' + esc(x) + '</option>').join('')
      + (s && !xs.map(String).includes(s) ? '<option selected>' + esc(s) + '</option>' : '') + '<option value="__novo__">' + esc(novoTxt || '+ Criar novo…') + '</option>';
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
    if (s.value === '__novo__') { e.stopImmediatePropagation(); if (s.dataset.lista === 'ent') novaEntidade(s); else caixa(s); } else s.dataset.prev = s.value;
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
  // ---------- entidades: funções e ficha rápida sem sair do formulário ----------
  AGDR.FUNCOES = ['Cliente', 'Fornecedor', 'Prestador de serviços', 'Empresa de trabalho temporário', 'Técnico', 'Laboratório', 'Transportador', 'Outro'];
  AGDR.funcoesDe = (e) => { if (!e) return []; const xs = String(e.funcoes || '').split(/\s*[,;]\s*/).filter(Boolean); if (e.tipo && !xs.includes(e.tipo)) xs.push(e.tipo); return xs; };
  AGDR.temFuncao = (e, f) => AGDR.funcoesDe(e).some((x) => (f instanceof RegExp ? f.test(x) : x === f));
  const chipsFuncoes = (k, sel) => '<div class="chips ent-fz">' + AGDR.FUNCOES.map((f) => '<label class="chip' + (sel.includes(f) ? ' on' : '') + '"><input type="checkbox" value="' + esc(f) + '"' + (sel.includes(f) ? ' checked' : '') + ' hidden>' + esc(f) + '</label>').join('') + '</div><input type="hidden" name="' + esc(k) + '" value="' + esc(sel.join(', ')) + '">';
  AG.ctlExtra = AG.ctlExtra || {};
  AG.ctlExtra.funcoes = (k, lbl, v, o) => '<div class="full"><span class="lbl2">' + esc(lbl) + '</span>' + chipsFuncoes(k, AGDR.funcoesDe({ funcoes: v, tipo: o && o.tipo })) + '</div>';
  document.addEventListener('change', (e) => { const c = e.target.closest && e.target.closest('.ent-fz'); if (!c) return; const xs = [...c.querySelectorAll('input:checked')].map((i) => i.value); c.querySelectorAll('label').forEach((l) => l.classList.toggle('on', l.querySelector('input').checked)); const h = c.nextElementSibling; if (h) h.value = xs.join(', '); });
  const antes = AG.antesGravarGen;
  // nomes das entidades para as listas de compras, vendas e custos: primeiro as que têm a função pedida, depois as outras
  AGDR.entNomes = (func, so) => { const es = (AG.L('ent') || []).filter((e) => e.nome && !C.arquivado(e)); const tem = (e) => !func || AGDR.temFuncao(e, func); const cmp = (a, b) => String(a.nome).localeCompare(String(b.nome), 'pt'); return [...new Set(es.filter(tem).sort(cmp).concat(so ? [] : es.filter((e) => !tem(e)).sort(cmp)).map((e) => e.nome))]; };
  // lista de entidades com «criar nova» no fim (o valor guardado é o nome, como nos registos antigos)
  AGDR.entSelect = (nome, valor, func, extra, so) => { const xs = AGDR.entNomes(func, so), v = valor || ''; const ys = v && !xs.includes(v) ? xs.concat([v]) : xs; return '<select name="' + nome + '" data-lista="ent" data-ent-val="nome"' + (func ? ' data-ent-func="' + func + '"' : '') + (extra || '') + '><option value=""></option>' + ys.map((x) => '<option' + (x === v ? ' selected' : '') + '>' + AG.esc(x) + '</option>').join('') + '<option value="__novo__">+ Criar nova entidade…</option></select>'; };
  AG.antesGravarGen = (col, o) => { if (antes) antes(col, o); if (col === 'ent') { const xs = AGDR.funcoesDe({ funcoes: o.funcoes }); o.tipo = xs[0] || o.tipo || 'Outro'; } };
  let dlg2 = null, alvo = null;
  function novaEntidade(sel) {
    alvo = sel;
    if (!dlg2) { document.body.insertAdjacentHTML('beforeend', '<dialog id="dlg2" class="dlg2"></dialog>'); dlg2 = document.getElementById('dlg2'); dlg2.addEventListener('close', () => { if (alvo && alvo.value === '__novo__') anterior(alvo); alvo = null; }); }
    const f0 = sel.dataset.entFunc ? [sel.dataset.entFunc] : [];
    dlg2.innerHTML = '<form method="dialog" id="fent2"><header><h2>Nova entidade</h2><button type="button" class="b x" data-ent2="x" aria-label="Fechar">×</button></header><div class="body grid2">'
      + '<label class="full"><span class="lbl">Nome<span class="req"> *</span></span><input name="nome" required maxlength="120"></label>'
      + (AG.ctlExtra.nifbox ? AG.ctlExtra.nifbox('nif', 'NIF', '') : '<label>NIF<input name="nif" inputmode="numeric" maxlength="15"></label>') + '<label>Telefone<input name="telefone" type="tel"></label>'
      + '<label class="full">E-mail<input name="email" type="email"></label>'
      + '<div class="full"><span class="lbl2">Funções (pode ter várias)</span>' + chipsFuncoes('funcoes', f0) + '</div>'
      + '<p class="full mut" style="font-size:13px;margin:0">O registo que estava a preencher continua aberto. Complete a ficha depois em Definições › Entidades.</p>'
      + '</div><footer><button type="button" class="b" data-ent2="x">Cancelar</button><button type="submit" class="b p">Guardar entidade</button></footer></form>';
    dlg2.showModal(); dlg2.querySelector('[name=nome]').focus();
  }
  document.addEventListener('click', (e) => { const b = e.target.closest && e.target.closest('[data-ent2="x"]'); if (b && dlg2) dlg2.close(); });
  document.addEventListener('submit', async (e) => {
    if (e.target.id !== 'fent2') return; e.preventDefault(); e.stopImmediatePropagation();
    const f = e.target, o = {}; f.querySelectorAll('[name]').forEach((i) => { o[i.name] = i.value.trim(); });
    if (!o.nome) return;
    const xs = AGDR.funcoesDe({ funcoes: o.funcoes }); o.tipo = xs[0] || 'Outro';
    const id = await AG.gravar('ent', o); if (!id) return;
    const s = alvo; alvo = null; dlg2.close();
    document.querySelectorAll('select[data-lista="ent"]').forEach((x) => { const nv = x.querySelector('option[value="__novo__"]'); const op = document.createElement('option'); op.value = x.dataset.entVal === 'nome' ? o.nome : id; op.textContent = o.nome; x.insertBefore(op, nv); });
    if (s) { const v = s.dataset.entVal === 'nome' ? o.nome : id; s.value = v; s.dataset.prev = v; s.dispatchEvent(new Event('change', { bubbles: true })); }
    AG.toast('Entidade «' + o.nome + '» criada.');
  }, true);
  const css = '.dlg2{max-width:560px;width:calc(100% - 24px)}.ent-fz label.chip{cursor:pointer}.ent-fz label.chip.on{background:var(--g3);border-color:var(--g);color:var(--g2);font-weight:600}' + '.ln-box{grid-column:1/-1;max-width:520px;display:flex;gap:6px;align-items:center;margin:-4px 0 6px}.ln-box input{flex:1;min-width:0}';
  document.head.insertAdjacentHTML('beforeend', '<style>' + css + '</style>');
})();
