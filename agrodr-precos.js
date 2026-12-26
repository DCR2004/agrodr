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
      const regs = new Set(ls.map((x) => x.col + '|' + x.a.id)), seguem = ls.filter((x) => !x.proprio), proprios = ls.filter((x) => x.proprio);
      const nRegs = (xs) => new Set(xs.map((x) => x.col + '|' + x.a.id)).size;
      const vals = [...new Set(ls.map((x) => r4(x.antes) + '→' + r4(x.depois)))];
      const um = vals.length === 1 ? ls[0] : null;
      const d = document.createElement('dialog'); d.id = 'dlgpreco'; d.setAttribute('aria-labelledby', 'dlgpreco-t');
      d.innerHTML = '<form method="dialog" class="dlg-preco">'
        + '<h2 id="dlgpreco-t">Onde vale o novo valor?</h2>'
        + '<p>Mudou ' + titulo + (um ? ' de <b>' + fmt(um.antes) + '</b> para <b>' + fmt(um.depois) + '</b>' + un : '') + '. Esta mudança altera <b>' + regs.size + (regs.size === 1 ? ' registo já feito' : ' registos já feitos') + '</b>.</p>'
        + '<div class="chk-grupo" role="radiogroup">'
        + '<label class="chk"><input type="radio" name="onde" value="futuros" checked> <span><b>Só nos registos futuros</b><br><span class="mut">Os registos já feitos ficam com o valor antigo.</span></span></label>'
        + '<label class="chk"><input type="radio" name="onde" value="feitos"> <span><b>Só nos registos já feitos</b><br><span class="mut">Os registos novos continuam com o valor antigo.</span></span></label>'
        + '<label class="chk"><input type="radio" name="onde" value="ambos"> <span><b>Nos registos futuros e nos já feitos</b></span></label>'
        + '</div>'
        + '<label class="dp-desde">Nos registos já feitos, só a partir de (opcional)<input type="date" name="desde"></label>'
        + (proprios.length ? '<label class="chk dp-prop"><input type="checkbox" name="proprios" checked> <span>Incluir ' + nRegs(proprios) + (nRegs(proprios) === 1 ? ' registo' : ' registos') + ' que têm o valor antigo gravado no próprio registo</span></label>' : '')
        + '<p class="mut dp-nota">' + seguem.length + (seguem.length === 1 ? ' linha segue' : ' linhas seguem') + ' a ficha ou as Definições' + (proprios.length ? ' e ' + proprios.length + (proprios.length === 1 ? ' tem' : ' têm') + ' o valor antigo gravado' : '') + '.</p>'
        + '<div class="row" style="justify-content:flex-end;gap:8px;margin-top:12px"><button type="button" class="b" value="cancelar">Cancelar</button><button type="submit" class="b p" value="ok">Guardar</button></div>'
        + '</form>';
      document.body.appendChild(d);
      const desde = d.querySelector('.dp-desde'), prop = d.querySelector('.dp-prop');
      const mostra = () => { const v = d.querySelector('input[name="onde"]:checked').value; desde.hidden = v === 'futuros'; if (prop) prop.hidden = v === 'futuros'; };
      d.addEventListener('change', mostra); mostra();
      let feito = false;
      const fim = (r) => { if (feito) return; feito = true; try { d.close(); } catch (e) {} d.remove(); ok(r); };
      d.querySelector('button[value="cancelar"]').addEventListener('click', () => fim(null));
      d.addEventListener('cancel', (e) => { e.preventDefault(); fim(null); });
      d.querySelector('form').addEventListener('submit', (e) => { e.preventDefault(); const f = e.target; fim({ onde: f.elements.onde.value, desde: f.elements.desde.value || '', proprios: prop ? f.elements.proprios.checked : false }); });
      d.showModal();
    });
  }

  // ---------- aplicar ----------
  // muda as linhas e os registos; devolve as cópias a gravar (Map col|id -> {col, o})
  function mudar(ls, esc0, M) {
    const { onde, desde, proprios } = esc0;
    const copia = (x) => { const k = x.col + '|' + x.a.id; if (!M.has(k)) M.set(k, { col: x.col, o: JSON.parse(JSON.stringify(x.a)) }); const o = M.get(k).o; return x.lista ? o[x.lista][x.i] : o; };
    ls.forEach((x) => {
      const dentro = !desde || s(x.a.data) >= desde;
      if (onde === 'futuros' || !dentro) { if (!x.proprio) copia(x)[x.campo] = r4(x.antes); return; }
      if (onde === 'feitos') { if (!x.proprio || proprios) copia(x)[x.campo] = r4(x.depois); return; }
      // ambos: as linhas sem valor seguem a ficha; as que têm o valor antigo gravado passam ao novo
      if (x.proprio && proprios) { if (x.campo === 'iva' || x.campo === 'iva_serv') copia(x)[x.campo] = r4(x.depois); else delete copia(x)[x.campo]; }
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
    } catch (e) { console.error(e); return true; }
  };

  // ---------- gravar o IVA em cada registo ----------
  // Ao gravar, cada linha fica com a taxa de IVA em vigor nesse momento.
  AG.carimbarIva = (col, o) => { try { return C.carimbarIva(col, o, C.index(AG.S()), cfgGeral()); } catch (e) { return 0; } };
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
