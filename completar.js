// AgroDR · dados por completar: o que falta em registos e fichas e o que isso muda nas contas (sem ecrã; testado em tests/completar.test.mjs).
(function (C) {
  'use strict';
  if (!C) return;
  const N = C.N, vz = C.vazio, tx = (v) => String(v == null ? '' : v).trim();
  // registos do caderno que só fazem sentido numa subparcela (a tarefa é o registo para trabalhos gerais)
  C.COM_SUB = ['pulverizacao', 'biologico', 'fertilizacao', 'colheita', 'operacao', 'observacao', 'plano_fert', 'analise', 'rega'];
  C.semSub = (a) => {
    if (!a || !C.COM_SUB.includes(a.tipo) || (a.subs || []).length) return false;
    if (a.tipo === 'rega') return !a.setor && a.operacao !== C.OP_TANQUE; // a rega pode ser de um setor inteiro; o tanque serve vários
    if (a.tipo === 'analise') return !/^(água|agua)$/i.test(tx(a.tipo_analise)); // a água de um furo não é de uma subparcela
    return true;
  };
  C.COM_PROD = ['pulverizacao', 'fertilizacao', 'biologico'];
  C.semProd = (a) => !!a && C.COM_PROD.includes(a.tipo) && !(a.prods || []).some((l) => l && l.p);
  // Grupos com o que falta. o: { per: datas a ver (null = todas), vê(col, registo): a pessoa pode ver, pt: unidade em Portugal }
  // Só entram grupos cujas coleções a pessoa pode ver por inteiro: quem não vê as compras não recebe «produtos sem preço».
  C.porCompletar = (S, cfg, o) => {
    o = o || {}; const ve = o.ve || (() => true), dentro = (x) => !o.per || C.inCamp(x.data, o.per, cfg), ix = C.index(S), st = C.stock(S), out = [];
    const atv = (S.atv || []).filter((a) => a.data && dentro(a) && ve('atv', a)).sort((a, b) => String(b.data).localeCompare(String(a.data)));
    const grupo = (k, col, itens) => { if (itens.length) out.push({ k, col, itens }); };
    const usos = (campo, f) => { const m = new Map(); atv.forEach((a) => (a[campo] || []).forEach((l) => { const id = f(l, a); if (!id) return; const g = m.get(id) || { id, n: 0, ult: '' }; g.n++; if (a.data > g.ult) g.ult = a.data; m.set(id, g); })); return [...m.values()].sort((a, b) => b.n - a.n); };
    const verCustos = ve('compra', {}) && ve('custo', {}), fichas = (xs, col) => xs.map((g) => ({ ...g, o: (S[col] || []).find((x) => x.id === g.id) })).filter((g) => g.o);
    // custos que contam zero
    if (verCustos) grupo('prod_preco', 'prod', fichas(usos('prods', (l, a) => { const p = ix.prod[l.p]; return p && p.tipo !== 'Embalagem' && N(l.q) > 0 && vz(l.pu) && !a.wc_custos && !(C.valProd(l, a, st, cfg) > 0) ? l.p : ''; }), 'prod'));
    if (ve('trab', {})) grupo('trab_custo', 'trab', fichas(usos('trab', (l, a) => { const t = ix.trab && ix.trab[l.t]; return t && vz(t.custo_hora) && vz(l.ch) && vz(l.v) && !a.wc_custos ? l.t : ''; }), 'trab'));
    grupo('maq_custo', 'maq', fichas(usos('maq', (l, a) => { const m = ix.maq && ix.maq[l.m]; return m && vz(l.ch) && vz(l.v) && !a.wc_custos && !(C.custoHoraMaq(m) > 0) ? l.m : ''; }), 'maq'));
    const reg = (f) => atv.filter(f).map((a) => ({ id: a.id, o: a }));
    grupo('sem_horas', 'atv', reg((a) => !a.wc_custos && [...(a.trab || []), ...(a.maq || [])].some((l) => (l.t || l.m) && !N(l.h) && vz(l.v))));
    // caderno de campo
    grupo('sem_sub', 'atv', reg(C.semSub));
    grupo('sem_prod', 'atv', reg(C.semProd));
    const colh = (f) => reg((a) => a.tipo === 'colheita' && f(a));
    grupo('trat_gente', 'atv', reg((a) => (a.tipo === 'pulverizacao' || a.tipo === 'biologico') && !(a.trab || []).length && !(a.serv || []).length && !N(a.servico) && !tx(a.prestador)));
    grupo('colh_kg', 'atv', colh((a) => !(N(a.kg) > 0)));
    grupo('colh_gente', 'atv', colh((a) => !(a.trab || []).length && !(a.serv || []).length && !N(a.servico) && !tx(a.prestador)));
    grupo('colh_lote', 'atv', colh((a) => !tx(a.lote)));
    // vendas, compras e documentos
    const lista = (col, f) => (S[col] || []).filter((x) => dentro(x) && ve(col, x) && f(x)).sort((a, b) => String(b.data || '').localeCompare(String(a.data || ''))).map((x) => ({ id: x.id, o: x }));
    const E = C.embIx ? C.embIx(S) : null;
    grupo('venda_valor', 'venda', lista('venda', (v) => !(N(v.valor) > 0) && !(N(v.valor_iva) > 0) && !(E && C.embVenda(v, E))));
    grupo('compra_valor', 'compra', lista('compra', (v) => N(v.q) > 0 && !(N(v.valor) > 0) && (ix.prod[v.prod] || {}).tipo !== 'Embalagem'));
    grupo('doc_ent', 'doc', lista('doc', (d) => !tx(d.entidade)));
    // fichas
    const ativa = (x) => !C.arquivado(x), fic = (col, f) => (S[col] || []).filter((x) => ativa(x) && ve(col, x) && f(x)).sort((a, b) => String(a.nome || '').localeCompare(String(b.nome || ''), 'pt', { numeric: true })).map((x) => ({ id: x.id, o: x }));
    grupo('prod_ficha', 'prod', fic('prod', (p) => !tx(p.unidade) || !tx(p.tipo)));
    grupo('sub_area', 'sub', fic('sub', (s) => !(N(s.area_ha) > 0)));
    if (o.pt) grupo('sub_parc', 'sub', fic('sub', (s) => { const p = (S.parc || []).find((x) => x.nome === s.parcela) || {}; return !tx(s.parcelario) && !tx(p.parcelario); }));
    if (ve('doc', {}) && ve('ent', {})) { const us = new Set(); ['doc', 'venda', 'compra', 'custo'].forEach((col) => (S[col] || []).filter(dentro).forEach((x) => [x.entidade, x.cliente, x.fornecedor].forEach((n) => { if (tx(n)) us.add(tx(n).toLowerCase()); }))); grupo('ent_nif', 'ent', fic('ent', (e) => !tx(e.nif) && us.has(tx(e.nome).toLowerCase()))); }
    return out;
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = C;
})(typeof C !== 'undefined' ? C : typeof require !== 'undefined' ? require('./calc.js') : null);
