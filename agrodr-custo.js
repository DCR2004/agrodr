// AgroDR — registo de custos por itens.
// Novo custo: escolher o tipo de registo (documento de entrada ou itens), a categoria (cartões com ícone)
// e o tipo; depois um formulário com valor sem IVA, IVA e valor com IVA ligados, quantidade e unidade,
// datas de início e fim, zonas homogéneas e subparcelas associadas e notas. Vários itens de uma vez
// («Adicionar item»), «Guardar e duplicar» e confirmação ao sair sem guardar.
(function () {
  const AG = window.AG, AGDR = window.AGDR;
  if (!AG || !AGDR) return;
  const { L, esc, $, N, toast, gravar, hoje, ST } = AG;
  const I = (k, s) => AGDR.ICON(k, s);
  const r2 = (x) => Math.round(N(x) * 100) / 100;

  // categorias e tipos de custo
  const CATS = [
    ['Produtos', 'fertilizacao', null],
    ['Mão de obra', 'maodeobra', ['Horas extra', 'Prémios', 'Segurança social', 'Seguro de acidentes de trabalho', 'Formação', 'Outros']],
    ['Equipamentos', 'operacao', ['Combustível', 'Impostos', 'Inspeções', 'Manutenções', 'Outros', 'Reparações', 'Revisões', 'Seguros']],
    ['Infraestrutura', 'casa', ['Manutenções', 'Outros', 'Reparações', 'Seguros']],
    ['Serviços', 'servicos', ['Agrometeorologia', 'Água', 'Análises', 'Certificações', 'Comunicações', 'Consultoria', 'Contabilidade', 'Energia', 'Gás', 'Imagens aéreas', 'Outros', 'Recursos humanos', 'Renda', 'Seguros', 'Software', 'Transportes']],
    ['Outros', 'pontos', ['Combustível', 'Consumíveis', 'Empréstimos', 'Impostos', 'Licenças', 'Manutenções', 'Material de escritório', 'Outros', 'Quotas']],
  ];
  const TIPOS = Object.fromEntries(CATS.filter((c) => c[2]).map((c) => [c[0], c[2]]));
  const UNID = ['un', 'h', 'dia', 'mês', 'ano', 'ha', 'kg', 'ton', 'L', 'm³', 'kWh', 'km', 'm', 'serviço'];

  let ITENS = [], EDIT = null, CAT = '';

  // ---------- escolha ----------
  function cabeca(t, voltar) {
    return '<header><h2>' + (voltar ? '<button type="button" class="b x cc-volta" data-act="cc-voltar" data-v="' + voltar + '" aria-label="Voltar" title="Voltar">‹</button> ' : '') + esc(t) + '</h2><button type="button" class="b x" data-act="fechar" aria-label="Fechar" title="Fechar">×</button></header>';
  }
  function escolherRegisto() {
    $('#dlg').innerHTML = '<form method="dialog" id="fccesc">' + cabeca('Novo registo de custo') + '<div class="cc-body"><p class="mut">Como quer registar o custo?</p><div class="cc-grid cc-2">'
      + '<button type="button" class="cc-card" data-act="cc-doc">' + I('fatura', 40) + '<b>Documento de entrada</b><span>Fatura ou guia de um fornecedor, com produtos (entram no stock) e serviços</span></button>'
      + '<button type="button" class="cc-card" data-act="cc-cats">' + I('custos', 40) + '<b>Itens de custo</b><span>Rendas, seguros, energia, combustível, reparações, impostos… sem documento ou com o número dele</span></button>'
      + '</div></div><footer><button type="button" class="b" data-act="fechar">Fechar</button></footer></form>';
    if (!$('#dlg').open) $('#dlg').showModal();
  }
  function escolherCategoria() {
    $('#dlg').innerHTML = '<form method="dialog" id="fccesc">' + cabeca('Escolher categoria', 'reg') + '<div class="cc-body"><div class="cc-grid">'
      + CATS.map(([n, ic]) => '<button type="button" class="cc-card' + (CAT === n ? ' on' : '') + '" data-act="cc-cat" data-c="' + esc(n) + '">' + I(ic, 40) + '<b>' + esc(n) + '</b></button>').join('')
      + '</div>' + (CAT && TIPOS[CAT] ? '<div class="cc-sub"><p class="mut">Tipo de custo em <b>' + esc(CAT) + '</b></p><div class="cc-grid cc-t">' + TIPOS[CAT].map((t) => '<button type="button" class="cc-tipo" data-act="cc-tipo" data-t="' + esc(t) + '">' + esc(t) + '</button>').join('') + '</div></div>' : '')
      + '</div><footer><button type="button" class="b" data-act="fechar">Fechar</button></footer></form>';
    if (!$('#dlg').open) $('#dlg').showModal();
    const sub = $('#dlg .cc-sub'); if (sub) sub.scrollIntoView({ block: 'nearest' });
  }

  // ---------- formulário ----------
  const itemVazio = (cat, tipo) => ({ cat: cat || 'Outros', tipo: tipo || '', desc: '', data: hoje(), data_fim: hoje(), valor: '', iva: '', valor_iva: '', quantidade: 1, unidade: 'un', subs: [], zonas: [], notas: '' });
  function abrir(itens, o) {
    EDIT = o || null; ITENS = itens; desenhar();
    if (!$('#dlg').open) $('#dlg').showModal();
  }
  const opt = (xs, v) => xs.map((x) => '<option' + (String(v) === String(x) ? ' selected' : '') + '>' + esc(x) + '</option>').join('');
  function bloco(it, i) {
    const subs = L('sub').sort((a, b) => String(a.nome).localeCompare(String(b.nome), 'pt'));
    const zonas = L('zona').filter((z) => z.visivel !== 'Não').sort((a, b) => String(a.nome).localeCompare(String(b.nome), 'pt'));
    const sel = new Set(it.subs || []), zs = new Set(it.zonas || []);
    const tipos0 = TIPOS[it.cat] || ['Outros'], kT = 'custo_tipo:' + (it.cat || ''), tipos = AGDR.listaValores ? AGDR.listaValores(kT, tipos0) : tipos0;
    const req = (t) => '<span class="lbl">' + t + '<span class="req"> *</span></span>';
    return '<div class="cc-item" data-i="' + i + '">' + (ITENS.length > 1 ? '<div class="cc-n">Item ' + (i + 1) + '</div>' : '')
      + '<label>' + req('Categoria') + '<select name="cat" required>' + opt(CATS.filter((c) => c[2]).map((c) => c[0]).concat(TIPOS[it.cat] || !it.cat ? [] : [it.cat]), it.cat) + '</select></label>'
      + '<label>' + req('Tipo') + '<select name="tipo" required data-lista="' + esc(kT) + '" data-lista-txt="Novo tipo de custo"><option value=""></option>' + opt(tipos.includes(it.tipo) || !it.tipo ? tipos : tipos.concat(it.tipo), it.tipo) + '<option value="__novo__">+ Criar novo tipo…</option></select></label>'
      + '<label class="cc-w2">Descrição<input name="desc" value="' + esc(it.desc || '') + '" placeholder="ex.: renda do armazém, gasóleo do trator"></label>'
      + '<label>' + req('Data de início') + '<input type="date" name="data" value="' + esc(it.data || '') + '" required></label>'
      + '<label>' + req('Data de fim') + '<input type="date" name="data_fim" value="' + esc(it.data_fim || it.data || '') + '" required></label>'
      + '<label>' + req('Quantidade') + '<span class="cc-u"><input type="number" step="any" inputmode="decimal" name="quantidade" value="' + esc(it.quantidade == null ? '' : it.quantidade) + '" required><select name="unidade" data-lista="unidade" data-lista-txt="Nova unidade (ex.: palete)">' + opt((AGDR.listaValores ? AGDR.listaValores('unidade', UNID) : UNID).concat(UNID.includes(it.unidade) || !it.unidade ? [] : [it.unidade]), it.unidade || 'un') + '<option value="__novo__">+ Criar nova unidade…</option></select></span></label>'
      + '<label>' + req('Valor sem IVA') + '<span class="cc-u"><input type="number" step="any" inputmode="decimal" name="valor" value="' + esc(it.valor === '' || it.valor == null ? '' : it.valor) + '" required placeholder="0,00"><i>€</i></span></label>'
      + '<label>' + req('IVA') + '<span class="cc-u"><input type="number" step="any" inputmode="decimal" name="iva" min="0" max="100" value="' + esc(it.iva == null ? '' : it.iva) + '" list="dl-taxas" placeholder="ex.: 6"' + (EDIT && EDIT.id && C.vazio(EDIT.iva) ? '' : ' required') + '><i>%</i></span></label>'
      + '<label>' + req('Valor com IVA') + '<span class="cc-u"><input type="number" step="any" inputmode="decimal" name="valor_iva" value="' + esc(it.valor_iva === '' || it.valor_iva == null ? '' : it.valor_iva) + '" placeholder="0,00"><i>€</i></span></label>'
      + (zonas.length ? '<div class="full"><span class="mut cc-lb">Zonas homogéneas associadas</span><div class="chips cc-z">' + zonas.map((z) => '<button type="button" class="chip' + (zs.has(z.id) ? ' on' : '') + '" data-act="cc-zona" data-z="' + esc(z.id) + '">' + esc(z.nome) + '</button>').join('') + '</div></div>' : '')
      + '<div class="full"><span class="mut cc-lb">Subparcelas associadas <i>(nenhuma = custo geral, repartido pela área)</i></span><div class="subsel cc-subs" data-name="subs">' + subs.map((s) => '<label><input type="checkbox" value="' + esc(s.id) + '"' + (sel.has(s.id) ? ' checked' : '') + '>' + esc(s.nome) + '</label>').join('') + '</div></div>'
      + '<label class="full">Notas<textarea name="notas">' + esc(it.notas || '') + '</textarea></label>'
      + (ITENS.length > 1 ? '<div class="full cc-rm"><button type="button" class="b s d" data-act="cc-rm" data-i="' + i + '">Remover</button></div>' : '')
      + '</div>';
  }
  function desenhar() {
    const g = ITENS[0] || {};
    const ents = L('ent').filter((e) => (AGDR.funcoesDe ? AGDR.funcoesDe(e).some((f) => f !== 'Cliente') || !AGDR.funcoesDe(e).length : e.tipo !== 'Cliente')).map((e) => e.nome).filter(Boolean).sort((a, b) => a.localeCompare(b, 'pt'));
    $('#dlg').innerHTML = '<form method="dialog" id="fcusto">' + cabeca(EDIT ? 'Registo - Custo (editar)' : 'Registo - Custo', EDIT ? '' : 'cat')
      + '<div class="body cc-form">'
      + '<div class="full cc-doc"><label>Fornecedor' + AGDR.entSelect('fornecedor', g.fornecedor || '', 'Fornecedor') + '</label><label>N.º do documento<input name="doc" value="' + esc(g.doc || '') + '"></label>'
      + '<label class="cc-pago"><input type="checkbox" class="tog" name="pago"' + (g.pago === 'Sim' ? ' checked' : '') + '> Pago</label></div>'
      + '<datalist id="dl-cc-ent">' + ents.map((n) => '<option value="' + esc(n) + '">').join('') + '</datalist>'
      + ITENS.map(bloco).join('')
      + (EDIT ? '' : '<div class="full"><button type="button" class="b s" data-act="cc-add">' + I('mais', 16) + 'Adicionar item</button></div>')
      + '<p class="full req-nota">Campos obrigatórios <span class="req">*</span></p>'
      + '<p class="full mut" id="cc-tot" style="margin:0"></p>'
      + '</div><footer>' + (EDIT && EDIT.id ? '<button type="button" class="b d" data-act="cc-del">Apagar</button>' : '') + (AG.swExp ? AG.swExp(EDIT || {}) : '') + '<button type="button" class="b" data-act="fechar">Cancelar</button>' + (EDIT ? '' : '<button type="submit" class="b" data-dup="1">Guardar e duplicar</button>') + '<button type="submit" class="b p">Guardar</button></footer></form>';
    total();
  }
  function ler() {
    const f = $('#fcusto'); if (!f) return;
    const g = { fornecedor: f.elements.fornecedor.value.trim(), doc: f.elements.doc.value.trim(), pago: f.elements.pago.checked ? 'Sim' : 'Não' };
    f.querySelectorAll('.cc-item').forEach((b) => {
      const it = ITENS[Number(b.dataset.i)]; if (!it) return;
      b.querySelectorAll('[name]').forEach((e) => { it[e.name] = e.type === 'number' ? (e.value === '' ? '' : Number(e.value)) : e.value; });
      it.subs = [...b.querySelectorAll('.cc-subs input:checked')].map((x) => x.value);
      it.zonas = [...b.querySelectorAll('.cc-z .chip.on')].map((x) => x.dataset.z);
      Object.assign(it, g);
    });
  }
  function total() {
    const p = $('#cc-tot'); if (!p) return;
    const f = $('#fcusto'); let s = 0, c = 0;
    f.querySelectorAll('.cc-item').forEach((b) => { s += N(b.querySelector('[name=valor]').value); c += N(b.querySelector('[name=valor_iva]').value); });
    const falta = [...f.querySelectorAll('.cc-item')].some((b) => N(b.querySelector('[name=valor]').value) && !b.querySelector('[name=valor_iva]').value);
    p.textContent = ITENS.length > 1 ? 'Total: ' + (falta ? 'indique a taxa de IVA de cada custo' : AG.eur2(c) + ' com IVA') + ' · ' + AG.eur2(s) + ' sem IVA' : '';
  }

  // valores ligados: sem IVA × (1 + IVA) = com IVA
  AG.ON.input.push((e) => {
    const b = e.closest && e.closest('#fcusto .cc-item'); if (!b) return false;
    const v = b.querySelector('[name=valor]'), iv = b.querySelector('[name=iva]'), c = b.querySelector('[name=valor_iva]');
    const sem = iv.value === ''; // sem taxa indicada não há valor com IVA
    if (e === iv && !sem && v.value === '' && c.value !== '') v.value = r2(N(c.value) / (1 + N(iv.value) / 100));
    else if (e === v || e === iv) { if (v.value !== '') c.value = sem ? '' : r2(N(v.value) * (1 + N(iv.value) / 100)); }
    else if (e === c) { if (c.value !== '' && !sem) v.value = r2(N(c.value) / (1 + N(iv.value) / 100)); }
    if (e.name === 'data') { const fim = b.querySelector('[name=data_fim]'); if (fim && (!fim.value || fim.value < e.value)) fim.value = e.value; }
    total(); return true;
  });
  AG.ON.change.push((e) => {
    const b = e.closest && e.closest('#fcusto .cc-item'); if (!b) return false;
    if (e.name === 'cat') { ler(); const it = ITENS[Number(b.dataset.i)]; it.tipo = ''; desenhar(); sujo(); return true; }
    return false;
  });

  const sujo = () => { const f = $('#fcusto'); if (f) f.dataset.sujo = '1'; };
  // ---------- ações ----------
  const A = AG.ACTS;
  A['cc-doc'] = () => { if (AGDR.abrirDoc && AGDR.novoDoc) AGDR.abrirDoc(AGDR.novoDoc('Entrada')); else AG.abrirForm('compra', { data: hoje() }); };
  A['cc-cats'] = () => { CAT = ''; escolherCategoria(); };
  A['cc-voltar'] = (b) => { if (b.dataset.v === 'reg') escolherRegisto(); else escolherCategoria(); };
  A['cc-cat'] = (b) => {
    const c = b.dataset.c;
    if (c === 'Produtos') { if (AGDR.abrirDoc && AGDR.novoDoc) AGDR.abrirDoc(AGDR.novoDoc('Entrada'), { aba: 'prod' }); toast('Os produtos registam-se com o documento de compra: entram no stock e o custo conta quando são aplicados.'); return; }
    CAT = c; escolherCategoria();
  };
  A['cc-tipo'] = (b) => abrir([itemVazio(CAT, b.dataset.t)]);
  A['cc-add'] = () => { ler(); const u = ITENS[ITENS.length - 1] || {}; ITENS.push({ ...itemVazio(u.cat, ''), data: u.data, data_fim: u.data_fim, subs: [...(u.subs || [])], zonas: [...(u.zonas || [])] }); desenhar(); sujo(); const its = document.querySelectorAll('#fcusto .cc-item'); const z = its[its.length - 1]; if (z) { z.scrollIntoView({ block: 'start' }); const t = z.querySelector('[name=tipo]'); if (t) t.focus(); } };
  A['cc-rm'] = (b) => { ler(); ITENS.splice(Number(b.dataset.i), 1); desenhar(); sujo(); };
  A['cc-zona'] = (b) => {
    b.classList.toggle('on');
    const z = ST.data.zona.get(b.dataset.z); const box = b.closest('.cc-item').querySelector('.cc-subs');
    if (z && box) (z.subs || []).forEach((id) => { const x = box.querySelector('input[value="' + CSS.escape(id) + '"]'); if (x) x.checked = b.classList.contains('on'); });
    const f = $('#fcusto'); if (f) f.dataset.sujo = '1';
  };
  A['cc-del'] = async () => {
    if (!EDIT || !EDIT.id) return;
    if (AGDR.confirmar && !(await AGDR.confirmar('Apagar custo', 'Tem a certeza de que quer apagar este custo?'))) return;
    $('#dlg').close(); await AG.apagar('custo', EDIT.id); toast('Custo apagado.');
  };

  AG.ON.submit.fcusto = async (f, ev) => {
    ler();
    const dup = ev && ev.submitter && ev.submitter.dataset.dup;
    for (const it of ITENS) {
      if (!it.tipo) { toast('Escolha o tipo de custo.'); return; }
      if (it.data_fim && it.data && it.data_fim < it.data) { toast('A data de fim não pode ser antes da data de início.'); return; }
      if (it.valor === '' && it.valor_iva === '') { toast('Indique o valor.'); return; }
    }
    const feitos = [], prontos = [];
    for (const it of ITENS) {
      const o = { ...(EDIT || {}), ...it };
      const sw = f && f.querySelector('#sw-exp'); if (sw) o.exportavel = sw.checked ? 'Sim' : 'Não';
      o.valor = r2(o.valor === '' ? N(o.valor_iva) / (1 + N(o.iva) / 100) : o.valor);
      if (C.vazio(o.iva)) delete o.valor_iva; else o.valor_iva = r2(o.valor_iva === '' ? o.valor * (1 + N(o.iva) / 100) : o.valor_iva);
      if (!o.desc) o.desc = o.tipo + (o.cat && o.cat !== 'Outros' ? ' (' + o.cat.toLowerCase() + ')' : '');
      delete o._col;
      const rep = AG.perguntaRepetido ? await AG.perguntaRepetido('custo', o) : 'guardar';
      if (rep === 'voltar') return;
      if (rep === 'guardar') prontos.push(o); // «é o mesmo» deixa este item de fora e guarda os outros
    }
    for (const o of prontos) { await gravar('custo', o); feitos.push(o); }
    if (f) f.dataset.sujo = '';
    if (!feitos.length) { delete $('#dlg').dataset.sujo; $('#dlg').close(); toast('Não guardei: já existia um custo igual.'); return; }
    toast(feitos.length > 1 ? feitos.length + ' custos guardados.' : 'Custo guardado.');
    if (dup) { const b = feitos[feitos.length - 1]; abrir([{ ...itemVazio(b.cat, b.tipo), ...b, id: undefined, rep_ok: undefined, iva: '', valor_iva: '' }]); EDIT = null; toast('Guardado. Esta é a cópia: mude o que for diferente e guarde.'); return; }
    $('#dlg').close();
  };

  // novo e editar custo em qualquer parte da aplicação
  AGDR.intercetar = AGDR.intercetar || {};
  AGDR.intercetar.custo = {
    novo: () => escolherRegisto(),
    editar: (o) => {
      const d = o.doc_id && ST.data.doc && ST.data.doc.get(o.doc_id);
      if (d && AGDR.abrirDoc) { AGDR.abrirDoc(d, { aba: 'serv' }); return true; }
      abrir([{ ...itemVazio(o.cat, o.tipo), ...o, tipo: o.tipo || 'Outros', data_fim: o.data_fim || o.data, valor_iva: o.valor_iva == null ? (C.vazio(o.iva) ? '' : r2(N(o.valor) * (1 + N(o.iva) / 100))) : o.valor_iva, iva: C.vazio(o.iva) ? '' : o.iva }], o);
      return true;
    },
  };
  AGDR.CUSTO_CATS = CATS;
})();
