// AgroDR · mudança de preços, custos por hora e taxas de IVA
// Quando o operador muda um valor que entra nas contas dos registos já feitos, o AgroDR pergunta onde vale:
//   • só nos registos futuros (os registos já feitos ficam com o valor antigo);
//   • só nos registos já feitos (os registos novos continuam com o valor antigo);
//   • em ambos.
// Vale para: custo por hora do trabalhador, da operação, da máquina ou alfaia (escrito ou calculado),
// custo por hora pré-definido da mão de obra, preço de referência do produto e todas as taxas de IVA
// (Definições › Custos e IVA, IVA da máquina e do produto). Pode escolher-se uma data a partir da qual vale.
// Só se pergunta quando há registos cujo valor muda.
(function () {
  'use strict';
  const AG = window.AG; if (!AG || typeof C === 'undefined') return;
  const N = (x) => C.N(x), vazio = (x) => C.vazio(x);
  const r4 = (x) => Math.round(x * 10000) / 10000;
  const igual = (a, b) => Math.abs(N(a) - N(b)) < 0.00005;
  const eur = (v) => (AG.eur2 || AG.eur)(v);
  const pct = (v) => String(r4(N(v))).replace('.', ',') + ' %';
  const esc = AG.esc;
  const cfgGeral = () => (AG.ST.data.cfg && AG.ST.data.cfg.get('geral')) || {};
  const s = (x) => String(x == null ? '' : x);
  // campos que mudam o custo por hora de uma máquina ou alfaia
  const CAMPOS_MAQ = ['custo_hora', 'alugado', 'prestacao', 'horas_ano', 'preco_aquisicao', 'valor_residual', 'vida_anos', 'amortizacao', 'consumo', 'preco_comb'];
  const IVA_KEYS = Object.keys(C.IVA_PADRAO || {});
  const NOME_IVA = { iva_fito: 'produtos fitofarmacêuticos', iva_fert: 'adubos, fertilizantes e corretivos', iva_sem: 'sementes e plantas', iva_prod: 'outros produtos', iva_maq: 'máquinas e alfaias', iva_serv: 'serviços', iva_mo: 'mão de obra', iva_custo: 'outros custos', iva_inv: 'investimentos', iva_venda: 'vendas de fruta', iva_receita: 'outras receitas' };

  function comNovo(S, col, o) { const T = { ...S }; if (col !== 'cfg') T[col] = (S[col] || []).filter((x) => x.id !== o.id).concat([o]); return T; }

  // item afetado: { col, a (registo), lista, i, campo, antes, depois, proprio }
  // proprio = a linha tem o valor antigo gravado nela (escrito à mão, importado ou taxa de IVA gravada)
  const item = (out, col, a, lista, i, campo, atual, antes, depois) => {
    if (igual(antes, depois)) return;
    if (vazio(atual)) out.push({ col, a, lista, i, campo, antes, depois, proprio: false });
    else if (igual(atual, antes)) out.push({ col, a, lista, i, campo, antes, depois, proprio: true });
    // custo ou preço diferente do da ficha gravado na linha (importado ou escrito à mão): só muda se o operador o pedir
    else if ((campo === 'ch' || campo === 'pu') && !igual(atual, depois)) out.push({ col, a, lista, i, campo, antes, depois, proprio: true, outro: true, atual: N(atual) });
  };

  // ---------- custos por hora e preços ----------
  function linhasAfetadas(col, velho, novo) {
    const S = AG.S(), cfgA = cfgGeral(), cfgN = col === 'cfg' ? novo : cfgA;
    const ixA = C.index(S), ixN = C.index(comNovo(S, col, novo));
    const out = [];
    const nomeOpV = col === 'oper' ? s(velho && velho.nome).trim().toLowerCase() : '', nomeOpN = col === 'oper' ? s(novo.nome).trim().toLowerCase() : '';
    let stA = null, stN = null;
    if (col === 'prod') { stA = C.stock(S); stN = C.stock(comNovo(S, col, novo)); }
    (S.atv || []).forEach((a) => {
      const op = s(a.operacao).trim().toLowerCase();
      if (col === 'trab' || col === 'cfg' || col === 'oper') {
        if (col === 'oper' && op !== nomeOpV && op !== nomeOpN) return;
        (a.trab || []).forEach((l, i) => {
          if (col === 'trab' && l.t !== novo.id) return;
          const sem = { ...l, ch: undefined };
          item(out, 'atv', a, 'trab', i, 'ch', l.ch, C.chTrab(sem, a, ixA, cfgA), C.chTrab(sem, a, ixN, cfgN));
        });
      }
      if (col === 'maq') (a.maq || []).forEach((l, i) => { if (l.m === novo.id) item(out, 'atv', a, 'maq', i, 'ch', l.ch, C.custoHoraMaq(ixA.maq[l.m]), C.custoHoraMaq(ixN.maq[l.m])); });
      if (col === 'prod') (a.prods || []).forEach((l, i) => { if (l.p !== novo.id) return; const sem = { ...l, pu: undefined }; item(out, 'atv', a, 'prods', i, 'pu', l.pu, C.puProd(sem, a, stA, cfgA), C.puProd(sem, a, stN, cfgA)); });
    });
    return out;
  }

  // ---------- taxas de IVA ----------
  // uma lista de itens por taxa que mudou: [{ chave, nome, itens }]
  function ivaAfetado(col, velho, novo) {
    const S = AG.S(), cfgA = cfgGeral(), cfgN = col === 'cfg' ? novo : cfgA;
    const ixA = C.index(S), ixN = C.index(comNovo(S, col, novo));
    const grupos = [];
    const grupo = (chave, nome) => { const g = { chave, nome, itens: [] }; grupos.push(g); return g.itens; };
    if (col === 'cfg') {
      IVA_KEYS.forEach((k) => {
        if (igual(C.taxaIva(k, cfgA), C.taxaIva(k, cfgN))) return;
        const it = grupo(k, 'a taxa de IVA de ' + NOME_IVA[k]), tA = C.taxaIva(k, cfgA), tN = C.taxaIva(k, cfgN);
        (S.atv || []).forEach((a) => {
          if (k === 'iva_mo') (a.trab || []).forEach((l, i) => item(it, 'atv', a, 'trab', i, 'iva', l.iva, tA, tN));
          if (k === 'iva_maq') (a.maq || []).forEach((l, i) => { const m = ixA.maq[l.m]; if (!m || vazio(m.iva)) item(it, 'atv', a, 'maq', i, 'iva', l.iva, tA, tN); });
          if (/^iva_(fito|fert|sem|prod)$/.test(k)) (a.prods || []).forEach((l, i) => { const p = ixA.prod[l.p]; const ea = C.taxaProd(p, cfgA), en = C.taxaProd(p, cfgN); if (!igual(ea, en)) item(it, 'atv', a, 'prods', i, 'iva', l.iva, ea, en); });
          if (k === 'iva_serv') { (Array.isArray(a.serv) ? a.serv : []).forEach((x, i) => item(it, 'atv', a, 'serv', i, 'iva', x.iva, tA, tN)); if (N(a.servico) && !(Array.isArray(a.serv) && a.serv.length)) item(it, 'atv', a, null, null, 'iva_serv', a.iva_serv, tA, tN); }
        });
        const reg = (c, f) => (S[c] || []).forEach((o) => { if (f(o)) item(it, c, o, null, null, 'iva', o.iva, tA, tN); });
        if (k === 'iva_venda') reg('venda', () => true);
        if (k === 'iva_receita') reg('receita', () => true);
        if (k === 'iva_inv') reg('inv', () => true);
        if (k === 'iva_custo') reg('custo', (o) => o.cat !== 'Mão de obra' && !(N(o.valor_iva) > 0));
        if (k === 'iva_mo') reg('custo', (o) => o.cat === 'Mão de obra' && !(N(o.valor_iva) > 0));
      });
    }
    if (col === 'maq') {
      const tA = C.ivaMaqL({ m: novo.id }, ixA, cfgA), tN = C.ivaMaqL({ m: novo.id }, ixN, cfgA);
      if (!igual(tA, tN)) { const it = grupo('iva', 'a taxa de IVA de «' + s(novo.nome) + '»'); (S.atv || []).forEach((a) => (a.maq || []).forEach((l, i) => { if (l.m === novo.id) item(it, 'atv', a, 'maq', i, 'iva', l.iva, tA, tN); })); }
    }
    if (col === 'prod') {
      const tA = C.taxaProd(ixA.prod[novo.id], cfgA), tN = C.taxaProd(ixN.prod[novo.id], cfgA);
      if (!igual(tA, tN)) { const it = grupo('iva', 'a taxa de IVA de «' + s(novo.nome) + '»'); (S.atv || []).forEach((a) => (a.prods || []).forEach((l, i) => { if (l.p === novo.id) item(it, 'atv', a, 'prods', i, 'iva', l.iva, tA, tN); })); }
    }
    return grupos.filter((g) => g.itens.length);
  }

  // ---------- pergunta ----------
  function perguntar(titulo, ls, fmt, un) {
    return new Promise((ok) => {
      const base = ls.filter((x) => !x.outro), outros = ls.filter((x) => x.outro), seguem = base.filter((x) => !x.proprio), proprios = base.filter((x) => x.proprio);
      const nRegs = (xs) => new Set(xs.map((x) => x.col + '|' + x.a.id)).size;
      const nb = nRegs(base), no = nRegs(outros), va = outros.map((x) => x.atual), v0 = Math.min(...va), v1 = Math.max(...va);
      const vals = [...new Set(ls.map((x) => r4(x.antes) + '→' + r4(x.depois)))];
      const um = vals.length === 1 ? ls[0] : null;
      const d = document.createElement('dialog'); d.id = 'dlgpreco'; d.setAttribute('aria-labelledby', 'dlgpreco-t');
      const op = (v, t, n, on) => '<label class="dp-op"><input type="radio" name="onde" value="' + v + '"' + (on ? ' checked' : '') + '><span><b>' + t + '</b><small>' + n + '</small></span></label>';
      d.innerHTML = '<form method="dialog">'
        + '<header><h2 id="dlgpreco-t">Onde vale o novo valor?</h2></header>'
        + '<div class="dp-corpo"><p>Mudou ' + titulo + (um ? ' de <b>' + fmt(um.antes) + '</b> para <b>' + fmt(um.depois) + '</b>' + un : '') + '. ' + (nb ? 'Há <b>' + nb + (nb === 1 ? ' registo já feito' : ' registos já feitos') + '</b> com o valor antigo' + (no ? ' e <b>' + no + '</b> com outro valor gravado' : '') + '.' : 'Há <b>' + no + (no === 1 ? ' registo já feito' : ' registos já feitos') + '</b>, com outro valor gravado.') + '</p>'
        + '<div class="dp-ops" role="radiogroup" aria-labelledby="dlgpreco-t">'
        + op('futuros', 'Só nos registos futuros', 'Os registos já feitos ficam com o valor antigo.', true)
        + op('feitos', 'Só nos registos já feitos', 'Os registos novos continuam com o valor antigo.')
        + op('ambos', 'Nos registos futuros e nos já feitos', 'O valor antigo deixa de ser usado.')
        + '</div>'
        + '<label class="dp-desde">Mudar os registos já feitos só a partir de (opcional)<input type="date" name="desde"></label>'
        + (proprios.length && seguem.length ? '<label class="dp-op dp-prop"><input type="checkbox" name="proprios" checked><span>Incluir ' + nRegs(proprios) + (nRegs(proprios) === 1 ? ' registo que tem' : ' registos que têm') + ' o valor antigo gravado no próprio registo</span></label>' : '')
        + (no ? '<label class="dp-op dp-outros"><input type="checkbox" name="outros"' + (nb ? '' : ' checked') + '><span>' + (nb ? 'Mudar também ' : 'Mudar ') + no + (no === 1 ? ' registo que tem' : ' registos que têm') + ' outro valor gravado (' + (igual(v0, v1) ? fmt(v0) : 'entre ' + fmt(v0) + ' e ' + fmt(v1)) + ')</span></label>' : '')
        + '</div><footer><button type="button" class="b" value="cancelar">Cancelar</button><button type="submit" class="b p" value="ok">Guardar</button></footer>'
        + '</form>';
      document.body.appendChild(d);
      const desde = d.querySelector('.dp-desde'), prop = d.querySelector('.dp-prop'), outr = d.querySelector('.dp-outros');
      const mostra = () => { const v = d.querySelector('input[name="onde"]:checked').value; desde.hidden = v === 'futuros'; [prop, outr].forEach((x) => { if (x) x.hidden = v === 'futuros'; }); };
      d.addEventListener('change', mostra); mostra();
      let feito = false;
      const fim = (r) => { if (feito) return; feito = true; try { d.close(); } catch (e) {} d.remove(); ok(r); };
      d.querySelector('button[value="cancelar"]').addEventListener('click', () => fim(null));
      d.addEventListener('cancel', (e) => { e.preventDefault(); fim(null); });
      d.querySelector('form').addEventListener('submit', (e) => { e.preventDefault(); const f = e.target; fim({ onde: f.elements.onde.value, desde: f.elements.desde.value || '', proprios: prop ? f.elements.proprios.checked : true, outros: outr ? f.elements.outros.checked : false }); });
      d.showModal();
    });
  }

  document.head.insertAdjacentHTML('beforeend', '<style>#dlgpreco{width:min(560px,96vw)}#dlgpreco .dp-corpo{padding:16px 20px;overflow:auto;display:flex;flex-direction:column;gap:14px}#dlgpreco p{margin:0}'
    + '#dlgpreco .dp-ops{display:flex;flex-direction:column;border:1px solid var(--line,#e5ebe7);border-radius:8px}#dlgpreco .dp-ops .dp-op{padding:11px 14px;border-bottom:1px solid var(--line,#e5ebe7)}#dlgpreco .dp-ops .dp-op:last-child{border-bottom:0}'
    + '#dlgpreco .dp-op{flex-direction:row;align-items:flex-start;gap:12px;font-size:15px;color:var(--ink);cursor:pointer}#dlgpreco .dp-op input{width:18px;height:18px;min-height:0;flex:none;margin:2px 0 0;padding:0;accent-color:var(--g,#2f8f5b)}#dlgpreco .dp-op b{display:block;font-weight:600}#dlgpreco .dp-op small{font-size:13px;color:var(--mut,#6b7a72);font-weight:400}#dlgpreco [hidden]{display:none!important}</style>');

  // ---------- aplicar ----------
  // muda as linhas e os registos; devolve as cópias a gravar (Map col|id -> {col, o})
  function mudar(ls, esc0, M) {
    const { onde, desde, proprios, outros } = esc0;
    const copia = (x) => { const k = x.col + '|' + x.a.id; if (!M.has(k)) M.set(k, { col: x.col, o: JSON.parse(JSON.stringify(x.a)) }); const o = M.get(k).o; return x.lista ? o[x.lista][x.i] : o; };
    ls.forEach((x) => {
      if (x.outro && !outros) return;
      const dentro = !desde || s(x.a.data) >= desde;
      if (onde === 'futuros' || !dentro) { if (!x.proprio) copia(x)[x.campo] = r4(x.antes); return; }
      if (onde === 'feitos') { if (!x.proprio || proprios || x.outro) copia(x)[x.campo] = r4(x.depois); return; }
      // ambos: as linhas sem valor seguem a ficha; as que têm o valor antigo gravado passam ao novo
      if (x.proprio && (proprios || x.outro)) { if (x.campo === 'iva' || x.campo === 'iva_serv') copia(x)[x.campo] = r4(x.depois); else delete copia(x)[x.campo]; }
      else if (!x.proprio && (x.campo === 'iva' || x.campo === 'iva_serv')) copia(x)[x.campo] = r4(x.depois); // o IVA fica sempre gravado
    });
    return M;
  }
  async function gravarTodos(M) { for (const { col, o } of M.values()) await AG.gravar(col, o); return M.size; }
  // compatível com os testes: aplica uma mudança de custo por hora ou preço
  async function aplicar(col, velho, o, ls, esc0) {
    const M = mudar(ls, esc0, new Map());
    if (esc0.onde === 'feitos') repor(col, velho, o, 'preco');
    return gravarTodos(M);
  }
  // em «só nos já feitos», a ficha (ou as Definições) fica com o valor antigo, para os registos novos
  function repor(col, velho, o, tipo, chave) {
    if (tipo === 'iva') { if (col === 'cfg') o[chave] = velho ? velho[chave] : ''; else o.iva = velho ? velho.iva : ''; if (col === 'prod' && velho) o.tipo = velho.tipo; return; }
    if (col === 'maq') CAMPOS_MAQ.forEach((k) => { if (velho && k in velho) o[k] = velho[k]; else delete o[k]; });
    else if (col === 'prod') o.preco_ref = velho ? velho.preco_ref : '';
    else o.custo_hora = velho ? velho.custo_hora : '';
  }

  const NOMES = { trab: 'o custo por hora do trabalhador', oper: 'o custo por hora da operação', maq: 'o custo por hora', cfg: 'o custo por hora pré-definido da mão de obra', prod: 'o preço de referência do produto' };

  // chamado antes de gravar uma ficha ou as Definições; devolve false para não gravar
  AG.antesGravarPreco = async (col, o) => {
    try {
      if (!['trab', 'oper', 'maq', 'prod', 'cfg'].includes(col)) return true;
      if (col === 'cfg' && o.id !== 'geral') return true;
      const velho = col === 'cfg' ? cfgGeral() : AG.ST.data[col] && o.id && AG.ST.data[col].get(o.id);
      if (!velho) return true; // ficha nova: não há registos com ela
      const M = new Map(), msgs = [];
      // 1) custo por hora ou preço
      const mudou = col === 'maq' ? CAMPOS_MAQ.some((k) => s(velho[k]) !== s(o[k]))
        : col === 'prod' ? s(velho.preco_ref) !== s(o.preco_ref)
          : s(velho.custo_hora) !== s(o.custo_hora) || (col === 'oper' && velho.nome !== o.nome);
      if (mudou) {
        const ls = linhasAfetadas(col, velho, o);
        if (ls.length) {
          const nome = col === 'cfg' ? '' : ' «' + esc(o.nome || '') + '»';
          const r = await perguntar(NOMES[col] + nome, ls, eur, (col === 'prod' ? ' por unidade' : ' por hora') + ' (sem IVA)');
          if (!r) { AG.toast('Não guardei: a mudança foi cancelada.'); return false; }
          mudar(ls, r, M); if (r.onde === 'feitos') repor(col, velho, o, 'preco');
          msgs.push(r.onde);
        }
      }
      // 2) taxas de IVA
      if (col === 'cfg' || col === 'maq' || col === 'prod') {
        for (const g of ivaAfetado(col, velho, o)) {
          const r = await perguntar(esc(g.nome), g.itens, pct, '');
          if (!r) { AG.toast('Não guardei: a mudança foi cancelada.'); return false; }
          mudar(g.itens, r, M); if (r.onde === 'feitos') repor(col, velho, o, 'iva', g.chave);
          msgs.push(r.onde);
        }
      }
      if (!M.size && !msgs.length) return true;
      const n = await gravarTodos(M);
      AG.toast(n ? (n === 1 ? '1 registo já feito atualizado.' : n + ' registos já feitos atualizados.') : 'O novo valor vale para os registos futuros.');
      return true;
    } catch (e) { console.error(e); AG.toast('Não guardei: não consegui ver que registos mudam com o novo valor. Tente outra vez.'); return false; }
  };

  // ---------- gravar o IVA em cada registo ----------
  // Ao gravar, cada linha fica com a taxa de IVA em vigor nesse momento.
  // Ao gravar de novo um registo que já existia, as taxas que ele tinha mantêm-se (mesmo que as Definições já tenham mudado).
  AG.carimbarIva = (col, o, velho) => {
    try {
      if (velho) {
        // venda antiga com o IVA por indicar: fica por indicar até o operador o escrever
        if (col === 'venda' && vazio(velho.iva) && vazio(o.iva)) return 0;
        C.manterIva(col, o, velho);
      }
      return C.carimbarIva(col, o, C.index(AG.S()), cfgGeral());
    } catch (e) { return 0; }
  };
  // Registos antigos sem taxa gravada: grava-a uma vez, com as taxas atuais (as que estes registos já usavam).
  AG.ivaEmTodos = async () => {
    const S = AG.S(), ix = C.index(S), cfg = cfgGeral(); let n = 0;
    for (const col of ['atv', 'venda', 'receita', 'inv', 'custo']) {
      for (const o0 of S[col] || []) { const o = JSON.parse(JSON.stringify(o0)); if (C.carimbarIva(col, o, ix, cfg)) { await AG.gravar(col, o); n++; } }
    }
    return n;
  };
  AG.precos = { linhasAfetadas, ivaAfetado, aplicar, mudar };
})();
