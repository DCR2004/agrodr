// AgroDR — documentos de compra e de venda (faturas, notas de crédito, guias), como os «Documento - Entrada»
// e «Documento - Saída» do sistema anterior, e mais:
//  · vários produtos e serviços no mesmo documento (uma fatura = um registo), com IVA, desconto e lote;
//  · a fatura em PDF ou fotografia fica anexada ao documento;
//  · «Ler a fatura»: o AgroDR lê o código QR da AT e o texto (PDF ou OCR da fotografia) e preenche
//    fornecedor, NIF, número, ATCUD, data, vencimento, produtos, quantidades, preços, IVA e totais;
//    reconhece os produtos do catálogo (e aprende os nomes usados por cada fornecedor);
//  · as embalagens (palotes, caixas…) que vão com a fruta, ou que chegam vazias com a guia de quem a compra, ficam
//    à parte das linhas com valor: não são uma venda, contam na conta de embalagens de cada empresa;
//  · ao guardar cria e mantém as compras (stock e preço médio), as vendas, as outras receitas e os custos
//    dos serviços, ligados ao documento; apagar o documento apaga-os.
(function (C) {
  const AG = window.AG, AGDR = window.AGDR, F = window.FATURA;
  if (!AG || !AGDR || !C || !F) return;
  const { L, esc, $, N, toast, ST, gravar, render, uid, hoje } = AG;
  const I = (k, s) => (AGDR.ICON ? AGDR.ICON(k, s || 20) : '');
  const nf = (v, d) => (v === '' || v == null || !Number.isFinite(Number(v)) ? '' : INTL.loc(Number(v), 0, d == null ? 3 : d));
  const eur2 = AG.eur2, eurU = (v) => AGDR.eurU(v);
  const r2 = (v) => Math.round(v * 100) / 100, r4 = (v) => Math.round(v * 10000) / 10000;
  const dt = (s) => INTL.data(String(s || '').slice(0, 10));

  const MOV = { Entrada: ['Compra', 'Nota de crédito', 'Transferência', 'Embalagens recebidas', 'Acerto de stock', 'Colheita', 'Outro'], 'Saída': ['Venda', 'Venda (Indústria)', 'Revenda', 'Remessa ao comprador', 'Nota de crédito', 'Embalagens entregues', 'Desperdício', 'Transferência', 'Acerto de stock', 'Roubo', 'Abastecimento de combustível', 'Outro'] };
  const TIPO_DOC = ['Fatura', 'Fatura-recibo', 'Fatura simplificada', 'Nota de crédito', 'Nota de débito', 'Guia de transporte', 'Guia de remessa', 'Recibo', 'Outro'];
  const UNS = (AGDR.CAT && AGDR.CAT.UNS) || ['L', 'kg', 'g', 'mL', 'un', 'ton', 'm³', 'm', 'cx', 'emb', 'palote'];
  const UNS_S = ['un', 'h', 'dia', 'ha', 'km', 'm³', 'kWh', 'L', 'kg', 'mês', 'ano', 'serviço'];
  const CAT_S = ['Serviços', 'Equipamentos', 'Infraestrutura', 'Mão de obra', 'Outros', 'Investimento: equipamento', 'Investimento: infraestrutura'];
  const ehInv = (s) => /^Investimento/i.test(s.cat || '');
  const PAG = ['Transferência bancária', 'Multibanco', 'Numerário', 'Cheque', 'Débito direto', 'Cartão', 'Compensação', 'Outro'];
  const TIPOS_NOVO = ['Fitossanitário', 'Fertilizante', 'Combustível', 'Embalagem', 'Semente', 'Planta', 'Auxiliar', 'Armadilha', 'Outro'];
  const SERV_RX = /transporte|portes|frete|m[ãa]o[- ]de[- ]obra|servi[cç]o|aluguer|reparac|repara[cç][ãa]o|manuten|an[áa]lise|desloca|consultoria|assist[eê]ncia|taxa|presta[cç]/i;
  const ehNC = (d) => /nota de cr/i.test(d.tipo_mov || '') || /nota de cr/i.test(d.tipo_doc || '');

  // ---------- produtos e entidades ----------
  const produtos = () => L('prod').map((p) => ({ id: p.id, nome: p.nome, nomes: p.nomes_fat || [] }));
  // o n.º de autorização escrito na fatura («AV.0904») diz com certeza qual é o produto; sem ele, compara-se o nome
  const autK = (p) => { if (p.sifito_k) return p.sifito_k; const n = String(p.num_aut || '').trim(), a = F.autProduto(/^\d{3,5}$/.test(n) ? 'AV ' + n : n); return a ? a.k : ''; };
  const casarProd = (txt) => {
    if (!txt) return null; const a = F.autProduto(txt), meus = a ? L('prod').filter((p) => autK(p) === a.k) : [];
    if (meus.length) { const m = meus.length > 1 ? F.casar(txt, meus.map((p) => ({ id: p.id, nome: p.nome, nomes: p.nomes_fat || [] }))) : null, p = m ? ST.data.prod.get(m.id) : meus[0]; return { id: p.id, nome: p.nome, sc: 1, aut: 1 }; }
    const m = F.casar(txt, produtos()); if (!m || !a) return m;
    const k = autK(ST.data.prod.get(m.id) || {}); // nome parecido mas com outra autorização: é outro produto (se a lista oficial o confirmar)
    return k && k !== a.k && sifDe(txt, true) ? null : m;
  };
  // o produto na lista oficial (SIFITO): pelo n.º de autorização, se o nome também condisser, ou só pelo nome
  const sifDe = (txt, soAut) => {
    const X = AG.SIF; if (!txt || !X || X.estado !== 'pronto') return null; const a = F.autProduto(txt), sp = a && X.idx && X.idx.get(a.k);
    if (sp && F.casar(txt, [{ id: sp.k, nome: sp.n }])) return { id: sp.k, nome: sp.n, sc: 1, aut: sp.t + ' ' + sp.num };
    return soAut ? null : F.casar(txt, X.produtos.map((x) => ({ id: x.k, nome: x.n })));
  };
  const frutas = () => [...new Set([...L('sub').map((s) => s.cultura), ...L('venda').map((v) => v.fruta)].filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pt'));
  const entPorNif = (nif) => { const n = String(nif || '').replace(/\D/g, ''); return n ? emUso1(L('ent').filter((e) => String(e.nif || '').replace(/\D/g, '') === n)) : null; };
  const entPorNome = (nm) => { const n = F.norm(nm); return n ? emUso1(L('ent').filter((e) => F.norm(e.nome) === n)) : null; };
  const emUso1 = (xs) => xs.find((e) => AG.emUso('ent', e)) || xs[0]; // entre fichas iguais, conta a que está em uso
  // quantidade da linha na unidade do produto (kg↔g↔ton, L↔mL, embalagens pela quantidade por embalagem)
  // o tamanho escrito na fatura manda; depois o da ficha e, por fim, o que está no nome do produto
  const embDe = (P, desc, un) => {
    const t = (txt) => { const e = F.embalagem(txt), q = e && F.converte(e.q, e.un, P.unidade); return q ? q * (un === 'cx' && e.n ? e.n : 1) : 0; };
    return (desc && F.norm(desc) !== F.norm(P.nome) && t(desc)) || N(P.emb_q) || t(P.nome);
  };
  AGDR.embTam = (P) => (P ? embDe(P, '') : 0); // quantidade de cada embalagem de um produto (0: não se sabe)
  const paraUnidade = (q, un, P, desc) => {
    q = N(q); if (!P) return q; const pu = P.unidade || un;
    if (!un || un === pu) return q;
    const K = { 'g>kg': 0.001, 'kg>g': 1000, 'ton>kg': 1000, 'kg>ton': 0.001, 'mL>L': 0.001, 'L>mL': 1000, 'g>ton': 0.000001 };
    if (K[un + '>' + pu]) return q * K[un + '>' + pu];
    if (/^(un|emb|cx|palote)$/.test(un) && /^(L|kg|g|mL)$/.test(pu)) { const e = embDe(P, desc, un); if (e) return q * e; }
    return q;
  };
  // último preço pago por L ou kg (para perceber se a fatura conta embalagens ou litros)
  const ultCompra = (P) => L('compra').filter((c) => c.prod === P.id && N(c.q) > 0 && N(c.valor) > 0 && c.doc_id !== (D && D.id)).sort((a, b) => String(b.data).localeCompare(String(a.data)))[0];
  // «1 UN de SCORE 5 LT a 188,00 €» entra como 5 L a 37,60 €/L, com o mesmo total da fatura
  function emMedida(l, P, un, desc) {
    const u = P ? ultCompra(P) : null, m = F.porMedida({ ...l, desc }, un, { ficha: P ? N(P.emb_q) || embDe(P, '') : 0, ref: u ? N(u.valor) / N(u.q) : 0 });
    if (!m) return l;
    const { outra, modo, ...o } = m, n = { ...l, ...o }; if (outra) { const { modo: mm, ...x } = outra; n._outra = x; } if (modo === 'med') { delete n.emb_cx; delete n.emb_preco; }
    return n;
  }
  const kgDe = (l) => { const q = N(l.quantidade); return l.unidade === 'ton' ? q * 1000 : l.unidade === 'g' ? q / 1000 : q; };

  // ---------- embalagens que vão com a fruta ou chegam vazias ----------
  const EIX = () => C.embIx(AG.S());
  const cheia = (l) => !!String(l.produto || l.desc || '').trim() || !!N(l.valor);
  // documento só de embalagens: sem preços, sem pagamento e sem serviços
  const soEmb = (d) => C.EMB_MOV.test(d.tipo_mov || '') && !(d.linhas || []).some(cheia) && !(d.servicos || []).some(cheia);
  const ehVendaFruta = (d) => d.mov === 'Saída' && /^(Venda|Venda \(Indústria\)|Remessa ao comprador)$/.test(d.tipo_mov || 'Venda');
  const embCheias = (d) => (d.embs || []).filter((e) => N(e.n) > 0);
  // o tipo mais usado nos últimos documentos aparece já escolhido
  const embHab = () => { const d = L('doc').filter((x) => (x.embs || []).length).sort((a, b) => String(b.data).localeCompare(String(a.data)))[0], xs = C.embTipos(AG.S()); return d ? d.embs[0].tipo : xs.find((x) => C.embK(x) === 'palote') || xs[0] || 'Palote'; };
  const guiasEmb = () => { const E = EIX(), ids = new Set((D.linhas || []).map((l) => l.guia).filter(Boolean)); return [...ids].map((id) => ST.data.doc.get(id)).filter(Boolean).map((g) => ({ g, es: C.embsDoc(g, E) })).filter((x) => x.es.length); };
  const novaEmb = () => ({ tipo: embHab(), n: '' });
  // ao abrir: as embalagens dos documentos antigos (uma linha a 0 €) passam para o seu lugar, e a venda nova traz uma linha pronta a preencher
  const prepararEmb = () => { const E = EIX(); if (D.tipo_mov !== 'Revenda') D = C.embArruma(D, E); D.embs = (D.embs || []).map((e) => ({ ...e })); if (!D.embs.length && (soEmb(D) || (!D.id && ehVendaFruta(D) && !guiasEmb().length))) D.embs.push(novaEmb()); };

  // ---------- documento a editar ----------
  let D = null, PEND = [], LIDA = null, ABA = 'doc', aLer = false;
  const novoDoc = (mov, extra) => ({ mov, data: hoje(), tipo_doc: 'Fatura', tipo_mov: MOV[mov][0], pago: 'Não', linhas: [], servicos: [], ...(extra || {}) });
  // o IVA de cada linha nova abre em branco: quem regista é que o indica (ou vem escrito na fatura lida). Só as linhas com valor o pedem
  const comIvaL = (l) => (C.vazio(l.valor) || C.vazio(l.iva) ? '' : r2(N(l.valor) * (1 + N(l.iva) / 100)));
  const pedeIva = (l) => !!N(l.valor) && C.vazio(l.iva) && !l._semiva && !!D && !C.ehMovStock(D) && !C.ehGuia(D);
  const linhaVazia = () => ({ produto: '', p: '', quantidade: '', unidade: '', preco: '', desconto: '', iva: '', valor: '', valor_iva: '', lote: '', validade: '' });
  function abrirDoc(o, opts) {
    D = JSON.parse(JSON.stringify(o)); D.linhas = D.linhas || []; D.servicos = D.servicos || [];
    // venda antiga ainda sem a taxa indicada: o IVA mostra-se em branco, para quem regista o confirmar
    const pend = !!D.id && C.docTotais(AG.S(), AG.cfg())(D).semTaxa; [...D.linhas, ...D.servicos].forEach((l) => { if (pend && !N(l.iva)) l.iva = l.valor_iva = ''; if (D.id && C.vazio(l.iva)) l._semiva = 1; });
    D.linhas.forEach((l) => {
      if (l.preco == null && N(l.quantidade)) l.preco = r4(N(l.valor) / N(l.quantidade));
      if (l.valor_iva == null) l.valor_iva = comIvaL(l);
      if (!l.p && l.produto && D.mov === 'Entrada') { const m = casarProd(l.produto); if (m) l.p = m.id; }
    });
    prepararEmb();
    if (!D.linhas.length && !D.servicos.length && !soEmb(D)) D.linhas.push(linhaVazia());
    PEND = []; LIDA = null; ABA = (opts && opts.aba) || 'doc';
    desenhar(); $('#dlg').showModal();
    if (opts && opts.ficheiro) lerFatura(opts.ficheiro);
  }
  AGDR.abrirDoc = abrirDoc; AGDR.novoDoc = novoDoc;
  // guia de quem compra a fruta (embalagens vazias que chegam) ou embalagens que saem sem fruta
  AGDR.novaGuiaEmb = (mov, extra) => abrirDoc(novoDoc(mov || 'Entrada', { tipo_doc: 'Guia de transporte', tipo_mov: C.EMB_NOME_MOV[mov || 'Entrada'], pago: '', ...(extra || {}) }));
  AG.ACTS['emb-guia'] = (b) => AGDR.novaGuiaEmb(b.dataset.mov, b.dataset.ent ? { entidade: b.dataset.ent } : {});

  const opt = (xs, v) => '<option value=""></option>' + xs.map((x) => '<option' + (String(v) === x ? ' selected' : '') + '>' + esc(x) + '</option>').join('') + (v && !xs.includes(String(v)) ? '<option selected>' + esc(v) + '</option>' : '');
  const lida = (k) => (LIDA && LIDA.campos.has(k) ? ' lida' : '');
  const fld = (k, lbl, html) => '<label class="' + lida(k).trim() + '">' + lbl + html + '</label>';
  const inp = (k, tipo, extra) => '<input name="' + k + '" type="' + (tipo || 'text') + '"' + (tipo === 'number' ? ' step="any"' : '') + ' value="' + esc(D[k] == null ? '' : D[k]) + '"' + (extra || '') + '>';
  // ---------- guias de remessa a faturar (só nas faturas de venda) ----------
  function guiasHTML(ent) {
    if (ent || !C.remessas || C.ehGuia(D)) return '';
    const S = { doc: L('doc').map((d) => (d.id === D.id ? D : d)), atv: [], venda: [] };
    const nE = F.norm(D.entidade || '');
    const gs = C.remessas(S).guias.filter((g) => g.falta > 0 && (!nE || F.norm(g.cliente) === nE));
    const ja = new Set(D.linhas.filter((l) => l.guia).map((l) => l.guia));
    if (!gs.length && !ja.size) return '';
    return '<div class="full guias-f"><b>Guias de remessa por faturar' + (D.entidade ? ' de ' + esc(D.entidade) : '') + '</b> <span class="mut" style="font-size:13px">Junte uma ou várias guias: as linhas passam para a fatura com os quilos que faltam faturar; indique o preço.</span>'
      + (gs.length ? '<div class="row" style="gap:6px;margin-top:6px;flex-wrap:wrap">' + gs.map((g) => '<button type="button" class="b s' + (ja.has(g.id) ? ' on' : '') + '" data-act="doc-guia" data-id="' + esc(g.id) + '">' + I('mais', 14) + esc((g.codigo || 'Guia') + ' · ' + dt(g.data) + ' · ' + INTL.loc(Math.round(g.falta)) + ' kg' + (D.entidade ? '' : ' · ' + g.cliente)) + '</button>').join('') + '</div>' : '<div class="mut" style="font-size:13px;margin-top:4px">Todas as guias juntas já estão faturadas.</div>') + '</div>';
  }
  AG.ACTS['doc-guia'] = (b) => {
    lerDOM(); const g = ST.data.doc.get(b.dataset.id); if (!g || !D) return;
    const S = { doc: L('doc').map((d) => (d.id === D.id ? D : d)), atv: [], venda: [] };
    const R = C.remessas(S).guias.find((x) => x.id === g.id); if (!R) return;
    D.linhas = D.linhas.filter((l) => l.produto || N(l.quantidade) || N(l.valor));
    R.linhas.filter((l) => l.falta > 0).forEach((l) => { const o = (g.linhas || [])[l.i] || {}; D.linhas.push({ ...linhaVazia(), produto: l.fruta, fruta: l.fruta, quantidade: l.falta, unidade: 'kg', lote: l.lote, sub: o.sub || '', guia: g.id, guia_l: l.i }); });
    if (!D.entidade) { D.entidade = g.entidade || ''; D.nif = D.nif || g.nif || ''; }
    D.guias = [...new Set([...(D.guias || []), g.id])];
    if (!D.destino && g.destino) D.destino = g.destino;
    const ref = 'Guia ' + (g.codigo || dt(g.data)); if (!String(D.notas || '').includes(ref)) D.notas = [D.notas, ref].filter(Boolean).join(' · ');
    if (guiasEmb().length) D.embs = embCheias(D); // já foram com a guia: não se repetem na fatura
    ABA = 'prod'; desenhar(); toast('Linhas da guia ' + (g.codigo || '') + ' juntas à fatura. Indique o preço por kg.');
  };
  AGDR.faturarGuias = (ids) => {
    const gs = ids.map((id) => ST.data.doc.get(id)).filter(Boolean); if (!gs.length) return;
    abrirDoc(novoDoc('Saída', { tipo_mov: 'Venda', entidade: gs[0].entidade || '', nif: gs[0].nif || '' }), { aba: 'prod' });
    gs.forEach((g) => AG.ACTS['doc-guia']({ dataset: { id: g.id } }));
  };
  AGDR.novaGuia = () => abrirDoc(novoDoc('Saída', { tipo_doc: 'Guia de remessa', tipo_mov: 'Remessa ao comprador', pago: '' }), { aba: 'prod' });
  function desenhar() {
    const ent = D.mov === 'Entrada', se = soEmb(D); if (se && ABA !== 'anx') ABA = 'doc';
    const nP = D.linhas.filter((l) => l.produto || N(l.valor)).length, nS = D.servicos.filter((s) => s.desc || N(s.valor)).length;
    const anx = D.id ? AGDR.ANX.de('doc', D.id) : [];
    const abas = [['doc', 'Documento', 'fatura', ''], ['prod', 'Produtos', ent ? 'fertilizacao' : 'colheita', nP || ''], ['serv', ent ? 'Serviços e equipamentos' : 'Serviços prestados', 'custos', nS || ''], ['anx', 'Anexos', 'ficheiros', anx.length + PEND.length || '']].filter(([k]) => !se || k === 'doc' || k === 'anx');
    const cab = se ? cabEmb(ent) : [
      fld('tipo_doc', 'Tipo de documento', '<select name="tipo_doc">' + opt(TIPO_DOC, D.tipo_doc) + '</select>'),
      fld('codigo', 'N.º do documento', inp('codigo', 'text', ' placeholder="FT ' + AG.hoje().slice(0, 4) + '/123"')),
      fld('data', 'Data', inp('data', 'date', ' required')),
      fld('entidade', ent ? 'Fornecedor' : 'Cliente', AGDR.entSelect('entidade', D.entidade, ent ? 'Fornecedor' : 'Cliente')),
      fld('nif', 'NIF', inp('nif', 'text', (INTL.eDe('PT') ? ' inputmode="numeric"' : '') + ' maxlength="20"')),
      fld('tipo_mov', 'Tipo de movimento', '<select name="tipo_mov">' + opt(MOV[D.mov], D.tipo_mov) + '</select>'),
      fld('atcud', 'ATCUD', inp('atcud')),
      ...(C.ehMovStock(D) ? [] : [fld('data_venc', 'Vencimento', inp('data_venc', 'date')),
      fld('pago', ent ? 'Pago' : 'Recebido', '<select name="pago">' + opt(['Sim', 'Não'], D.pago) + '</select>'),
      fld('data_pag', ent ? 'Data do pagamento' : 'Data do recebimento', inp('data_pag', 'date')),
      fld('meio_pag', 'Meio de pagamento', '<select name="meio_pag" data-lista="meio_pag" data-lista-txt="Novo meio de pagamento">' + opt(AGDR.listaValores ? AGDR.listaValores('meio_pag', PAG) : PAG, D.meio_pag) + '<option value="__novo__">+ Criar novo meio de pagamento…</option></select>')]), // um acerto, uma transferência ou um abastecimento não se paga
      ent ? '' : fld('origem', 'Local de carga (o seu armazém)', inp('origem', 'text', ' placeholder="ex.: armazém da exploração"')),
      ent ? '' : fld('destino', 'Local de descarga (armazém do comprador)', inp('destino')),
      ent ? '' : fld('matricula', 'Matrícula da viatura', inp('matricula', 'text', ' maxlength="12"')),
      '<label class="full">Notas<textarea name="notas" rows="2">' + esc(D.notas || '') + '</textarea></label>', histB(),
    ].join('');
    const linhasP = guiasHTML(ent) + '<div class="full"><div class="dl-tab' + (ent ? '' : ' saida') + '"><div class="dl-cab"><span>' + (ent ? 'Produto' : 'Produto ou fruta') + '</span><span>Qtd.</span><span>Un.</span><span>Preço s/ IVA</span><span>Desc. %</span><span>IVA %</span><span>Total s/ IVA</span><span>Total c/ IVA</span><span>Lote</span><span>' + (ent ? 'Validade' : 'Subparcela') + '</span><span></span></div>'
      + D.linhas.map((l, i) => linhaP(l, i, ent)).join('') + '</div><div class="row" style="margin-top:6px"><button type="button" class="b s" data-act="doc-add" data-t="linhas">' + I('mais', 16) + 'Produto</button>' + (D.linhas.length > 1 ? '<span class="mut" style="font-size:13px">' + nP + ' linhas</span>' : '') + '</div></div>' + embHTML(ent);
    const linhasS = '<div class="full"><div class="dl-tab serv"><div class="dl-cab"><span>Categoria</span><span>Descrição</span><span>Qtd.</span><span>Un.</span><span>Valor s/ IVA</span><span>IVA %</span><span>Valor c/ IVA</span><span>Subparcelas</span><span>Início</span><span>Fim</span><span></span></div>'
      + D.servicos.map((s, i) => linhaS(s, i)).join('') + '</div><div class="row" style="margin-top:6px"><button type="button" class="b s" data-act="doc-add" data-t="servicos">' + I('mais', 16) + 'Serviço</button><span class="mut" style="font-size:13px">' + (ent ? 'Os serviços entram nos custos (por subparcela, se as indicar); escolha «Investimento: equipamento» para um trator, um pulverizador ou outra máquina, que entra nos investimentos e é amortizado (10 anos por omissão).' : 'Os serviços prestados entram nas outras receitas.') + '</span></div></div>';
    const anexos = '<div class="full"><div class="anx" style="margin:6px 0">' + anx.map((a) => '<a href="#" data-act="anx-abrir" data-id="' + esc(a.id) + '"><span class="fi">' + I('ficheiros', 30) + '</span>' + esc(a.nome || 'anexo') + '</a>').join('') + PEND.map((f, i) => '<span class="anx-p"><span class="fi">' + I('fatura', 30) + '</span>' + esc(f.name) + ' <i class="mut">(a juntar ao guardar)</i> <button type="button" class="b s" data-act="doc-pend-rm" data-i="' + i + '">Retirar</button></span>').join('') + (!anx.length && !PEND.length ? '<span class="mut" style="font-size:13px">Sem anexos. A fatura que ler fica aqui.</span>' : '') + '</div><label class="b s" style="cursor:pointer">' + I('ficheiros', 16) + 'Juntar ficheiro<input type="file" id="doc-anx" multiple hidden></label></div>';
    $('#dlg').innerHTML = '<form method="dialog" id="fdoc"><header><h2 id="dlgt">' + (se ? (ent ? 'Guia de embalagens recebidas' : 'Entrega de embalagens vazias') : (D.id ? 'Documento ' : 'Novo documento ') + (ent ? 'de compra (entrada)' : 'de venda (saída)')) + '</h2>'
      + (D.id || se ? '' : '<div class="chips"><button type="button" class="chip' + (ent ? ' on' : '') + '" data-act="doc-mov" data-v="Entrada">Compra</button><button type="button" class="chip' + (!ent ? ' on' : '') + '" data-act="doc-mov" data-v="Saída">Venda</button></div>')
      + '<button type="button" class="b x" data-act="fechar" aria-label="Fechar" title="Fechar">×</button></header>'
      + '<div class="fat-drop" id="fat-drop">' + I('ler', 34) + '<div class="fat-t"><b>' + (se ? 'Ler a guia automaticamente' : 'Ler a fatura automaticamente') + '</b><span id="fat-est" class="mut">' + estadoTxt() + '</span></div><label class="b p s" style="cursor:pointer">PDF ou fotografia<input type="file" id="fat-file" accept="application/pdf,image/*" hidden></label><label class="b s fat-cam" style="cursor:pointer">Fotografar<input type="file" id="fat-cam" accept="image/*" capture="environment" hidden></label><button type="button" class="b s" data-act="fat-qr">' + I('ler', 16) + 'Ler o código QR</button></div>'
      + '<nav class="abas" role="tablist">' + abas.map(([k, t, ic, n]) => '<button type="button" role="tab" data-act="aba" data-aba="' + k + '" class="' + (k === ABA ? 'on' : '') + '">' + I(ic, 22) + '<span>' + esc(t) + '</span><i class="aba-n">' + n + '</i></button>').join('') + '</nav>'
      + '<div class="body">' + '<div class="aba-p" data-aba="doc"' + (ABA === 'doc' ? '' : ' hidden') + '>' + cab + '</div>' + (se ? '' : '<div class="aba-p" data-aba="prod"' + (ABA === 'prod' ? '' : ' hidden') + '>' + linhasP + '</div><div class="aba-p" data-aba="serv"' + (ABA === 'serv' ? '' : ' hidden') + '>' + linhasS + '</div>') + '<div class="aba-p" data-aba="anx"' + (ABA === 'anx' ? '' : ' hidden') + '>' + anexos + '</div></div>'
      + (se ? '' : '<div class="doc-tot" id="doc-tot">' + totaisHTML() + '</div>')
      + '<datalist id="doc-dl-prod">' + (ent ? [] : frutas().map((f) => '<option value="' + esc(f) + '" label="Fruta">')).join('') + AG.usaveis('prod').map((p) => '<option value="' + esc(p.nome) + '" label="' + esc([p.tipo, p.unidade].filter(Boolean).join(' · ')) + '">').join('') + '</datalist>'
      + '<footer>' + (D.id ? '<button type="button" class="b d" data-act="doc-del">Apagar</button>' : '') + (AG.swExp ? AG.swExp(D) : '') + '<button type="button" class="b" data-act="fechar">Cancelar</button><button type="submit" class="b" data-novo="1">Guardar e novo</button><button type="submit" class="b p">Guardar</button></footer></form>';
  }
  const histB = () => (D.id && AGDR.histBotao ? AGDR.histBotao('doc', D.id) : '');
  // guia só de embalagens: quem, quando, quantas
  const cabEmb = (ent) => [
    fld('tipo_doc', 'Tipo de documento', '<select name="tipo_doc">' + opt(TIPO_DOC, D.tipo_doc) + '</select>'),
    fld('codigo', 'N.º da guia', inp('codigo', 'text', ' placeholder="GT ' + AG.hoje().slice(0, 4) + '/123"')),
    fld('data', 'Data', inp('data', 'date', ' required')),
    fld('entidade', ent ? 'Empresa que entregou as embalagens' : 'Empresa que recebe as embalagens', AGDR.entSelect('entidade', D.entidade, 'Cliente')),
    fld('nif', 'NIF', inp('nif', 'text', (INTL.eDe('PT') ? ' inputmode="numeric"' : '') + ' maxlength="20"')),
    fld('matricula', 'Matrícula da viatura', inp('matricula', 'text', ' maxlength="12"')),
    embHTML(ent),
    '<label class="full">Notas<textarea name="notas" rows="2">' + esc(D.notas || '') + '</textarea></label>', histB(),
  ].join('');
  // bloco das embalagens. Numa compra só aparece quando as há (ou pelo botão)
  function embHTML(ent) {
    const se = soEmb(D), tem = (D.embs || []).length > 0, mostra = se || tem || ehVendaFruta(D);
    if (!mostra) return D.tipo_mov === 'Revenda' || ehNC(D) ? '' : '<div class="full"><button type="button" class="b s" data-act="emb-add">' + I('mais', 16) + (ent ? 'Também trouxe embalagens vazias' : 'Embalagens') + '</button></div>';
    const tipos = C.embTipos(AG.S());
    return '<div class="full emb-bl"><h3>' + (ent ? 'Embalagens recebidas' : se ? 'Embalagens entregues' : 'Embalagens que vão com a fruta') + '</h3>'
      + (ent ? '<p class="mut">Palotes, caixas ou outras embalagens que a empresa entrega vazias. Não são uma compra: voltam para ela com a fruta.</p>' : se ? '' : '<p class="mut">Palotes, caixas ou outras embalagens que seguem com a fruta. Não são uma venda e não têm valor.</p>')
      + (D.embs || []).map((e, i) => '<div class="emb-l" data-i="' + i + '"><label>Tipo<select data-e="tipo" data-lista="emb_tipo" data-lista-txt="Nome do novo tipo de embalagem">' + AGDR.optsLista('emb_tipo', tipos, tipos.find((t) => C.embK(t) === C.embK(e.tipo)) || e.tipo, '+ Criar novo tipo de embalagem…', false) + '</select></label><label>Quantidade<input data-e="n" type="number" min="0" step="1" inputmode="numeric" value="' + esc(e.n) + '"></label><button type="button" class="b s d" data-act="emb-rm" data-i="' + i + '" title="Retirar" aria-label="Retirar esta embalagem">×</button></div>').join('')
      + '<div class="row"><button type="button" class="b s" data-act="emb-add">' + I('mais', 16) + (tem ? 'Outro tipo' : 'Embalagens') + '</button></div><div id="emb-info" class="mut">' + embInfo() + '</div></div>';
  }
  // conta da empresa antes e depois deste documento, e o peso médio de cada embalagem
  function embInfo() {
    const E = EIX(), ent = D.mov === 'Entrada', es = C.embsDoc({ embs: D.embs }, E), out = [], nome = String(D.entidade || '').trim(), q = (t, n) => '<b>' + nf(n, 0) + ' ' + esc(C.embPl(t, n)) + '</b>';
    guiasEmb().forEach(({ g, es: x }) => out.push('Com a guia ' + esc(g.codigo || dt(g.data)) + ' já foram <b>' + esc(C.embTxt(x)) + '</b>: não os repita aqui.'));
    if (!nome) return out.concat(es.length ? ['Escolha a empresa para ver quantas embalagens dela tem consigo.'] : []).join('<br>');
    const S0 = AG.S(), cs = C.embContas({ ...S0, doc: (S0.doc || []).filter((d) => d.id !== D.id), venda: (S0.venda || []).filter((v) => !D.id || C.docDaVenda(v) !== D.id) }, null, null, E).filter((g) => F.norm(g.empresa) === F.norm(nome));
    const tipos = [...new Map(es.map((e) => [C.embK(e.tipo), e.tipo]).concat(cs.map((g) => [C.embK(g.tipo), g.tipo]))).entries()];
    tipos.forEach(([k, t]) => {
      const g = cs.find((x) => C.embK(x.tipo) === k), a = g ? g.saldo : 0, n = (es.find((e) => C.embK(e.tipo) === k) || {}).n || 0, d = a + (ent ? n : -n);
      if (!n && !a) return;
      out.push((a >= 0 ? 'Tem consigo ' + q(t, a) : 'A conta está com ' + q(t, -a) + ' entregues a mais') + ' de ' + esc(nome) + (n ? (ent ? '; com esta guia ' : '; depois desta entrega ') + (d >= 0 ? 'fica com ' + q(t, d) + '.' : '<span class="wrn">saem mais ' + nf(-d, 0) + ' do que entraram: confirme o número, ou registe a guia de entrega que falta.</span>') : '.'));
    });
    const kg = (D.linhas || []).filter((l) => !l.p).reduce((s, l) => s + C.kgLinha(l), 0);
    if (!ent && es.length === 1 && kg > 0) out.push('Média: ' + nf(kg / es[0].n, 0) + ' kg de fruta por ' + esc(C.embPl(es[0].tipo, 1)) + '.');
    return out.join('<br>');
  }
  const atualizaEmb = () => { const e = $('#emb-info'); if (e) e.innerHTML = embInfo(); };
  AG.ACTS['emb-add'] = () => { lerDOM(); D.embs.push(novaEmb()); desenhar(); const xs = document.querySelectorAll('#fdoc .emb-l [data-e="n"]'); if (xs.length) xs[xs.length - 1].focus(); };
  AG.ACTS['emb-rm'] = (b) => { lerDOM(); D.embs.splice(Number(b.dataset.i), 1); desenhar(); };
  const estadoTxt = () => (LIDA && LIDA.camara ? 'Código QR lido com a câmara. Confirme os campos a amarelo e indique os produtos antes de guardar.' : LIDA ? 'Lido de «' + esc(LIDA.ficheiro) + '» (' + esc(LIDA.fonte) + '). Confirme os campos a amarelo antes de guardar.' + (D && D._aut_venda ? ' A autorização de venda do fornecedor (' + esc(D._aut_venda) + ') fica na ficha dele.' : '') : 'Escolha a fatura em PDF ou tire uma fotografia: o AgroDR lê o código QR e as linhas e preenche o documento. A fatura fica anexada.').replace(...(soEmb(D) ? [/Escolha a fatura(.*)A fatura fica anexada/, 'Escolha a guia$1A guia fica anexada'] : ['', '']));
  // cada campo leva o seu nome: no computador está no cabeçalho da tabela, no telemóvel aparece por cima do campo
  const cel = (n, h) => '<span class="cel" data-l="' + n + '">' + h + '</span>';
  function linhaP(l, i, ent) {
    const P = l.p && ST.data.prod.get(l.p);
    const sub = AG.usaveis('sub', l.sub);
    return '<div class="dl-l' + (l._lida ? ' lida' : '') + '" data-t="linhas" data-i="' + i + '">'
      + '<input data-k="produto" list="doc-dl-prod" value="' + esc(l.produto || (P && P.nome) || '') + '" placeholder="' + (ent ? 'Produto' : 'Fruta ou produto') + '" autocomplete="off">'
      + cel('Quantidade', '<input data-k="quantidade" type="number" step="any" value="' + esc(l.quantidade) + '">')
      + cel('Unidade', '<select data-k="unidade" data-lista="unidade" data-lista-txt="Nova unidade">' + (AGDR.optsLista ? AGDR.optsLista('unidade', UNS, l.unidade || (P && P.unidade) || (ent ? '' : 'kg'), '+ Criar nova unidade…') : opt(UNS, l.unidade || (P && P.unidade) || (ent ? '' : 'kg'))) + '</select>')
      + cel('Preço sem IVA', '<input data-k="preco" type="number" step="any" value="' + esc(l.preco) + '">')
      + cel('Desconto (%)', '<input data-k="desconto" type="number" step="any" value="' + esc(l.desconto) + '">')
      + cel('IVA (%)', '<input data-k="iva" type="number" step="any" min="0" max="100" list="dl-taxas" placeholder="%" aria-label="IVA (%)" value="' + esc(l.iva) + '">')
      + cel('Total sem IVA', '<input data-k="valor" type="number" step="any" value="' + esc(l.valor) + '">')
      + cel('Total com IVA', '<input data-k="valor_iva" type="number" step="any" value="' + esc(l.valor_iva) + '">')
      + cel('Lote', '<input data-k="lote" value="' + esc(l.lote || '') + '">')
      + cel(ent ? 'Validade' : 'Subparcela', ent ? '<input data-k="validade" type="date" value="' + esc(l.validade || '') + '">' : '<select data-k="sub"><option value=""></option>' + sub.map((s) => '<option value="' + esc(s.id) + '"' + (l.sub === s.id ? ' selected' : '') + '>' + esc(s.nome) + '</option>').join('') + '</select>')
      + '<button type="button" class="b s d" data-act="doc-rm" data-t="linhas" data-i="' + i + '" title="Retirar a linha">×</button>'
      + '<div class="dl-info">' + infoLinha(l, ent) + '</div></div>';
  }
  function infoLinha(l, ent) {
    const P = l.p && ST.data.prod.get(l.p);
    const partes = [];
    if (l.desc_fat && (!P || F.norm(l.desc_fat) !== F.norm(P.nome))) { const e = embDiz(l); partes.push('Na fatura: «' + esc(l.desc_fat) + '»' + (e ? ', ' + e : '')); }
    if (P) {
      const st = C.stock(AG.S())[P.id];
      partes.push('<span class="pill ok">' + esc(P.tipo || 'Produto') + '</span> stock ' + nf(st ? st.stock : 0) + ' ' + esc(P.unidade || ''));
      const qs = paraUnidade(l.quantidade, l.unidade, P, l.desc_fat || l.produto);
      if (N(l.quantidade) && l.unidade && P.unidade && l.unidade !== P.unidade) partes.push(embDe(P, l.desc_fat || l.produto) || /^(g|kg|ton|mL|L)$/.test(l.unidade) ? '= ' + nf(qs) + ' ' + esc(P.unidade) + ' no stock' : '<span class="wrn">indique a quantidade por embalagem na ficha para converter em ' + esc(P.unidade) + '</span>');
      const ult = ultCompra(P);
      if (ult && ent) { const pu = N(ult.valor) / N(ult.q), agora = N(l.valor) / Math.max(1e-9, qs); partes.push(INTL.t('última compra ' + (C.ivaOn(AG.cfg()) ? eurU(C.comIva(pu, C.taxasCompra(AG.S(), AG.cfg())(ult))) + '/' + esc(P.unidade || 'un') + ' com IVA' : eurU(pu) + '/' + esc(P.unidade || 'un'))) + (N(l.valor) && qs && Math.abs(agora / pu - 1) > 0.1 ? ' <span class="wrn">(' + (agora > pu ? '+' : '') + nf((agora / pu - 1) * 100, 0) + '%)</span>' : '')); }
    } else if (l.produto && ent) {
      const sif = l.sif && AG.SIF && AG.SIF.idx && AG.SIF.idx.get(l.sif) ? sifDe(l.desc_fat) : sifDe(l.produto);
      partes.push('<span class="pill av">Produto novo</span> será criada a ficha como <select data-k="novo_tipo">' + opt(TIPOS_NOVO, l.novo_tipo || (sif ? 'Fitossanitário' : /\d+-\d+-\d+|adubo|fertiliz|nitrato|sulfato de am|ureia|superfosf/i.test(l.produto) ? 'Fertilizante' : /gas[óo]leo|gasolina|combust/i.test(l.produto) ? 'Combustível' : /palote|caixa|embalag|saco/i.test(l.produto) ? 'Embalagem' : 'Outro')).replace('<option value=""></option>', '') + '</select>' + (sif ? ' com a ficha do SIFITO (' + esc(sif.nome) + (sif.aut ? ' · ' + esc(sif.aut) : '') + ')' : ''));
    } else if (!ent && l.produto) partes.push('<span class="pill ok">Fruta</span> entra nas vendas' + (l.unidade && l.unidade !== 'kg' ? ' (' + nf(kgDe(l)) + ' kg)' : ''), AGDR.loteInfo ? AGDR.loteInfo(D, l, D.linhas.indexOf(l), kgDe(l)) : '');
    const pu = precoLinha(l, P), tr = embTroca(l); if (pu) partes.unshift(pu); if (tr) partes.push(tr);
    return partes.filter(Boolean).join(' · ');
  }
  // preço de cada L, kg ou unidade, já com o desconto
  function precoLinha(l, P) {
    const un = (P && P.unidade) || l.unidade || (D && D.mov !== 'Entrada' ? 'kg' : 'un'), q = P ? paraUnidade(l.quantidade, l.unidade, P, l.desc_fat || l.produto) : N(l.quantidade);
    if (!(q > 0) || !N(l.valor)) return '';
    return '<span class="pu">Preço unitário: <b>' + (C.vazio(l.iva) && !l._semiva ? eurU(N(l.valor) / q) + '/' + esc(un) + '</b> sem IVA' : AGDR.precoU(N(l.valor), C.vazio(l.valor_iva) ? comIvaL(l) : N(l.valor_iva), q, un) + '</b>') + '</span>';
  }
  // o que a fatura diz («1 embalagem de 5 L a 188,00 €») e o botão para trocar, se afinal já vinha em litros ou quilos
  const nEmb = (n) => nf(n) + ' ' + (N(n) === 1 ? 'embalagem' : 'embalagens') + ' de ';
  const embDiz = (l) => (N(l.emb_n) && N(l.emb_q) && !C.vazio(l.emb_preco) ? nEmb(l.emb_n) + (N(l.emb_cx) ? nf(l.emb_cx) + ' × ' : '') + nf(l.emb_q) + ' ' + esc(l.unidade || '') + ' a ' + eur2(l.emb_preco) + ' sem IVA' : '');
  function embTroca(l) {
    const o = l._outra, i = D ? D.linhas.indexOf(l) : -1, un = esc(l.unidade || ''); if (!o || i < 0) return '';
    return '<button type="button" class="b s" data-act="doc-emb" data-i="' + i + '">' + (embDiz(l) ? 'Não são embalagens: pôr ' : (N(o.emb_n) === 1 ? 'É ' : 'São ') + nEmb(o.emb_n) + nf(o.emb_q) + ' ' + un + ': pôr ') + nf(o.quantidade) + ' ' + un + '</button>';
  }
  AG.ACTS['doc-emb'] = (b) => {
    lerDOM(); const l = D.linhas[Number(b.dataset.i)], o = l && l._outra; if (!o) return;
    const agora = {}; ['quantidade', 'unidade', 'preco', 'emb_n', 'emb_q', 'emb_cx', 'emb_preco'].forEach((k) => { agora[k] = l[k]; delete l[k]; }); Object.assign(l, o); l._outra = agora;
    const f = $('#dlg'); if (f) f.dataset.sujo = '1'; desenhar();
  };
  function linhaS(s, i) {
    const sel = new Set(s.subs || []);
    return '<div class="dl-l' + (s._lida ? ' lida' : '') + '" data-t="servicos" data-i="' + i + '">'
      + cel('Categoria', '<select data-k="cat">' + opt(CAT_S, s.cat || 'Serviços').replace('<option value=""></option>', '') + '</select>')
      + cel('Descrição', '<input data-k="desc" value="' + esc(s.desc || '') + '" placeholder="Descrição">')
      + cel('Quantidade', '<input data-k="quantidade" type="number" step="any" value="' + esc(s.quantidade) + '">')
      + cel('Unidade', '<select data-k="unidade" data-lista="unidade_serv" data-lista-txt="Nova unidade">' + (AGDR.optsLista ? AGDR.optsLista('unidade_serv', UNS_S, s.unidade, '+ Criar nova unidade…') : opt(UNS_S, s.unidade)) + '</select>')
      + cel('Valor sem IVA', '<input data-k="valor" type="number" step="any" value="' + esc(s.valor) + '">')
      + cel('IVA (%)', '<input data-k="iva" type="number" step="any" min="0" max="100" list="dl-taxas" placeholder="%" aria-label="IVA (%)" value="' + esc(s.iva) + '">')
      + cel('Valor com IVA', '<input data-k="valor_iva" type="number" step="any" value="' + esc(s.valor_iva) + '">')
      + cel('Subparcelas', '<details class="dl-subs"><summary>' + (sel.size ? C.nq(sel.size, 'subparcela', 'subparcelas') : 'Geral') + '</summary><div>' + AG.usaveis('sub', [...sel]).map((x) => '<label><input type="checkbox" data-sub="' + esc(x.id) + '"' + (sel.has(x.id) ? ' checked' : '') + '>' + esc(x.nome) + '</label>').join('') + '</div></details>')
      + cel('Início', '<input data-k="data_ini" type="date" value="' + esc(s.data_ini || '') + '">')
      + cel('Fim', '<input data-k="data_fim" type="date" value="' + esc(s.data_fim || '') + '">')
      + '<button type="button" class="b s d" data-act="doc-rm" data-t="servicos" data-i="' + i + '" title="Retirar">×</button></div>';
  }
  const totais = () => {
    const ls = [...D.linhas, ...D.servicos];
    const base = r2(ls.reduce((t, l) => t + N(l.valor), 0)), tot = r2(ls.reduce((t, l) => t + (l.valor_iva !== '' && l.valor_iva != null ? N(l.valor_iva) : N(l.valor) * (1 + N(l.iva) / 100)), 0));
    return { base, iva: r2(tot - base), total: tot };
  };
  function totaisHTML() {
    const t = totais();
    let chk = '';
    const alvo = LIDA && LIDA.total != null ? LIDA.total : null;
    if (alvo != null && Math.abs(alvo) > 0) { const dif = r2(Math.abs(t.total) - Math.abs(alvo)); chk = Math.abs(dif) <= 0.05 ? '<span class="pill ok">Confere com a fatura (' + eur2(alvo) + ')</span>' : '<span class="pill no">A fatura diz ' + eur2(alvo) + ': diferença de ' + eur2(dif) + '</span>'; }
    const falta = [...D.linhas, ...D.servicos].filter((l) => N(l.valor) && C.vazio(l.iva) && !C.ehMovStock(D) && !C.ehGuia(D)).length;
    const pede = falta ? '<span class="doc-iva"><b class="neg">Falta o IVA em ' + falta + (falta === 1 ? ' linha' : ' linhas') + '</b>' + AGDR.TAXAS_IVA.map((x) => '<button type="button" class="chip" data-act="doc-iva" data-v="' + x + '">' + x + ' %</button>').join('') + '</span>' : '';
    return '<span>Base s/ IVA <b>' + eur2(t.base) + '</b></span><span>IVA <b>' + (falta ? 'por indicar' : eur2(t.iva)) + '</b></span><span>Total <b>' + (falta ? '—' : eur2(t.total)) + '</b></span>' + pede + chk;
  }
  AGDR.TAXAS_IVA = INTL.taxas(AG.ST.data.cfg.get('geral'));
  document.body.insertAdjacentHTML('beforeend', '<datalist id="dl-taxas">' + AGDR.TAXAS_IVA.map((x) => '<option value="' + x + '">').join('') + '</datalist>');
  // a taxa escolhida por quem regista passa para as linhas ainda em branco (as que já têm taxa não mudam)
  AG.ACTS['doc-iva'] = (b) => { lerDOM(); [...D.linhas, ...D.servicos].forEach((l) => { if (N(l.valor) && C.vazio(l.iva)) { l.iva = Number(b.dataset.v); l.valor_iva = comIvaL(l); } }); const f = $('#dlg'); if (f) f.dataset.sujo = '1'; desenhar(); };
  // DOM → D (sem redesenhar)
  function lerDOM() {
    const f = $('#fdoc'); if (!f || !D) return;
    f.querySelectorAll('[name]').forEach((e) => { D[e.name] = e.value.trim ? e.value.trim() : e.value; });
    f.querySelectorAll('.dl-l').forEach((r) => {
      const arr = D[r.dataset.t]; const o = arr && arr[Number(r.dataset.i)]; if (!o) return;
      r.querySelectorAll('[data-k]').forEach((e) => { const k = e.dataset.k; o[k] = e.type === 'number' ? (e.value === '' ? '' : Number(e.value)) : e.value; });
      if (r.dataset.t === 'servicos') o.subs = [...r.querySelectorAll('input[data-sub]:checked')].map((x) => x.dataset.sub);
    });
    f.querySelectorAll('.emb-l').forEach((r) => { const o = D.embs[Number(r.dataset.i)]; if (!o) return; const t = r.querySelector('[data-e="tipo"]').value, n = r.querySelector('[data-e="n"]').value; if (t !== '__novo__') o.tipo = t; o.n = n === '' ? '' : Number(n); });
  }
  function recalcLinha(r, campo) {
    const g = (k) => r.querySelector('[data-k="' + k + '"]'); const v = (k) => N((g(k) || {}).value);
    const s = (k, x) => { const e = g(k); if (e && document.activeElement !== e) e.value = Number.isFinite(x) ? String(Math.round(x * (k === 'preco' ? 10000 : 100)) / (k === 'preco' ? 10000 : 100)) : ''; };
    const serv = r.dataset.t === 'servicos';
    const q = serv ? (v('quantidade') || 1) : v('quantidade'), d = serv ? 0 : v('desconto'), semT = !g('iva') || g('iva').value === '', iva = semT ? NaN : v('iva'); // sem taxa não há valor com IVA
    if (campo === 'iva' && !semT && g('valor').value === '' && g('valor_iva').value !== '') campo = 'valor_iva'; // só tinha o valor com IVA
    if (campo === 'valor') { if (!serv && q) s('preco', v('valor') / (q * (1 - d / 100))); s('valor_iva', v('valor') * (1 + iva / 100)); }
    else if (campo === 'valor_iva') { if (semT) return; const b = v('valor_iva') / (1 + iva / 100); s('valor', b); if (!serv && q) s('preco', b / (q * (1 - d / 100))); }
    else if (serv) { if (campo === 'iva') s('valor_iva', v('valor') * (1 + iva / 100)); }
    else if (['quantidade', 'preco', 'desconto', 'iva'].includes(campo)) { if (g('preco').value !== '') { const b = q * v('preco') * (1 - d / 100); s('valor', b); s('valor_iva', b * (1 + iva / 100)); } else if (campo === 'iva') s('valor_iva', v('valor') * (1 + iva / 100)); }
  }
  AG.ON.input.push((e) => {
    if (!e.closest || !e.closest('#fdoc')) return false;
    const r = e.closest('.dl-l');
    if (r && e.dataset.k && e.type === 'number') recalcLinha(r, e.dataset.k);
    lerDOM(); const t = $('#doc-tot'); if (t) t.innerHTML = totaisHTML(); atualizaEmb();
    if (r && r.dataset.t === 'linhas' && D.linhas[Number(r.dataset.i)]) { const x = r.querySelector('.dl-info .pu'), l = D.linhas[Number(r.dataset.i)], h = precoLinha(l, l.p && ST.data.prod.get(l.p)); if (x) x.outerHTML = h || '<span class="pu"></span>'; else if (h) { const i = r.querySelector('.dl-info'); if (i) i.innerHTML = infoLinha(l, D.mov === 'Entrada'); } }
    if (D.mov !== 'Entrada' && AGDR.loteInfo && ((r && /^(quantidade|lote)$/.test(e.dataset.k || '')) || e.name === 'data')) document.querySelectorAll('#fdoc .dl-l[data-t="linhas"]').forEach((x) => { const i = x.querySelector('.dl-info'), l = D.linhas[Number(x.dataset.i)]; if (i && l && !l.p) i.innerHTML = infoLinha(l, false); });
    return true;
  });
  AG.ON.change.push((e) => {
    if (!e.closest || !e.closest('#fdoc')) return false;
    if (e.id === 'fat-file' || e.id === 'fat-cam') { const f = e.files[0]; e.value = ''; if (f) lerFatura(f); return true; }
    if (e.id === 'doc-anx') { lerDOM(); PEND.push(...e.files); e.value = ''; desenhar(); return true; }
    lerDOM(); atualizaEmb();
    if (e.closest('.emb-bl')) return true;
    const r = e.closest('.dl-l'); if (r && !(D[r.dataset.t] || [])[Number(r.dataset.i)]) return true; // a linha acabou de sair
    // «Palotes» numa linha de venda: são a embalagem da fruta, passam para o seu lugar
    if (r && e.dataset.k === 'produto' && (ehVendaFruta(D) || C.EMB_MOV.test(D.tipo_mov || '')) && C.embLinha(D.linhas[Number(r.dataset.i)], EIX())) {
      const l = D.linhas.splice(Number(r.dataset.i), 1)[0], tipo = C.embNome(l.produto, EIX()), vaga = D.embs.find((x) => !N(x.n));
      if (vaga) { vaga.tipo = tipo; vaga.n = l.quantidade; } else D.embs.push({ tipo, n: l.quantidade });
      if (!D.linhas.length && !soEmb(D)) D.linhas.push(linhaVazia());
      desenhar(); const xs = [...document.querySelectorAll('#fdoc .emb-l [data-e="n"]')], x = xs.find((i) => !i.value) || xs[xs.length - 1]; if (x) x.focus();
      toast('As embalagens vão com a fruta: indique aqui quantas. Para as vender com preço, escolha o movimento «Revenda».'); return true;
    }
    if (r && e.dataset.k === 'produto') {
      const l = D[r.dataset.t][Number(r.dataset.i)]; const P = L('prod').find((p) => F.norm(p.nome) === F.norm(e.value)) || (D.mov === 'Entrada' ? null : null);
      l.p = P ? P.id : ''; if (P && !l.unidade) l.unidade = P.unidade || '';
      if (P && l.preco === '' && N(P.preco_ref) && D.mov === 'Entrada') l.preco = N(P.preco_ref);
      desenhar(); const nr = document.querySelector('#fdoc .dl-l[data-t="linhas"][data-i="' + r.dataset.i + '"] [data-k="quantidade"]'); if (nr && !nr.value) nr.focus(); return true;
    }
    if (r && e.dataset.k === 'novo_tipo') return true;
    if (r && (e.dataset.k === 'unidade' || e.dataset.sub)) { if (e.dataset.sub) { const s = r.querySelector('summary'); const n = r.querySelectorAll('input[data-sub]:checked').length; if (s) s.textContent = n ? C.nq(n, 'subparcela', 'subparcelas') : 'Geral'; } else { const inf = r.querySelector('.dl-info'); if (inf) inf.innerHTML = infoLinha(D.linhas[Number(r.dataset.i)], D.mov === 'Entrada'); } return true; }
    if (e.name === 'entidade') { const x = entPorNome(e.value), y = entPorNif(D.nif); /* o NIF de outra entidade não pode ficar: ao guardar, o documento passava para ela */ if (x && (!D.nif || (y && y.id !== x.id))) { D.nif = x.nif || ''; const n = $('#fdoc [name="nif"]'); if (n) n.value = D.nif; } return true; }
    if (e.name === 'tipo_mov') { if (C.EMB_MOV.test(e.value) || ehVendaFruta(D)) { D.embs = D.embs || []; if (soEmb(D)) { D.pago = ''; if (/^(Fatura|Fatura-recibo|Fatura simplificada)$/.test(D.tipo_doc || '')) D.tipo_doc = 'Guia de transporte'; } if (!D.embs.length && !guiasEmb().length) D.embs.push(novaEmb()); } else D.embs = embCheias(D); if (!D.pago && !soEmb(D) && !C.ehGuia(D)) D.pago = 'Não'; if (!D.linhas.length && !soEmb(D)) D.linhas.push(linhaVazia()); desenhar(); return true; }
    if (e.name === 'nif') { const x = entPorNif(e.value); if (x && x.nome !== D.entidade) { if (D.entidade) toast('Este NIF é de «' + x.nome + '»: o documento passou para essa entidade.'); D.entidade = x.nome; const n = $('#fdoc [name="entidade"]'); if (n) n.value = x.nome; atualizaEmb(); } return true; }
    if (e.name === 'tipo_doc') { if (/recibo|simplificada/i.test(e.value) && D.pago !== 'Sim') { D.pago = 'Sim'; const n = $('#fdoc [name="pago"]'); if (n) n.value = 'Sim'; } if (/nota de cr/i.test(e.value)) { D.tipo_mov = 'Nota de crédito'; const n = $('#fdoc [name="tipo_mov"]'); if (n) n.value = 'Nota de crédito'; } return true; }
    return true;
  });
  AG.ACTS['doc-add'] = (b) => { lerDOM(); D[b.dataset.t].push(b.dataset.t === 'linhas' ? linhaVazia() : { cat: 'Serviços', desc: '', quantidade: 1, unidade: 'un', valor: '', iva: '', valor_iva: '', subs: [] }); ABA = b.dataset.t === 'linhas' ? 'prod' : 'serv'; desenhar(); const rs = document.querySelectorAll('#fdoc .dl-l[data-t="' + b.dataset.t + '"]'); const u = rs[rs.length - 1]; if (u) { const x = u.querySelector('input'); if (x) x.focus(); } };
  AG.ACTS['doc-lote'] = (b) => { lerDOM(); const l = D.linhas[Number(b.dataset.i)]; if (l) l.lote = b.dataset.v; desenhar(); };
  AG.ACTS['doc-rm'] = (b) => { lerDOM(); D[b.dataset.t].splice(Number(b.dataset.i), 1); desenhar(); };
  AG.ACTS['doc-mov'] = (b) => { lerDOM(); D.mov = b.dataset.v; D.tipo_mov = MOV[D.mov][0]; D.embs = embCheias(D); if (ehVendaFruta(D) && !D.embs.length) D.embs.push(novaEmb()); desenhar(); };
  AG.ACTS['doc-pend-rm'] = (b) => { lerDOM(); PEND.splice(Number(b.dataset.i), 1); desenhar(); };
  // a aba escolhida fica lembrada ao redesenhar
  document.addEventListener('click', (ev) => { const b = ev.target.closest && ev.target.closest('#fdoc .abas [data-aba]'); if (b) ABA = b.dataset.aba; }, true);

  // ---------- ler a fatura ----------
  const estado = (t, cls) => { const e = $('#fat-est'); if (e) { e.innerHTML = esc(t); e.className = cls || 'mut'; } const z = $('#fat-drop'); if (z) z.classList.toggle('a-ler', aLer); };
  async function lerFatura(file) {
    if (aLer) return; aLer = true; lerDOM();
    if (!PEND.includes(file)) PEND.push(file);
    estado('A ler «' + file.name + '»…');
    let r;
    try { r = await F.ler(file, (t) => estado(t)); } catch (e) { aLer = false; estado('Não consegui ler a fatura: ' + (window.IMPF ? IMPF.erroTxt(e) : e.message || e) + '. Preencha à mão; o ficheiro fica anexado.', 'neg'); desenhar(); return; }
    aLer = false;
    if (!$('#fdoc')) return;
    // a lista oficial de fitofármacos confirma o produto pelo n.º de autorização escrito na fatura
    if ((r.linhas || []).some((l) => F.autProduto(l.desc)) && AG.SIF && AG.SIF.estado !== 'pronto' && AG.sifCarregar) { try { await AG.sifCarregar(); } catch (e) { /* sem a lista, compara-se o nome */ } if (!$('#fdoc')) return; }
    lerDOM(); aplicar(r, file.name); desenhar();
    const n = D.linhas.filter((l) => l._lida).length + D.servicos.filter((s) => s._lida).length;
    toast(r.qr || n ? 'Fatura lida: ' + (r.qr ? 'código QR' : 'cabeçalho') + (n ? ' e ' + n + ' linha' + (n > 1 ? 's' : '') : '') + '. Confirme e guarde.' : 'Não encontrei dados nesta fatura. Preencha à mão; o ficheiro fica anexado.');
  }
  // ---------- ler o código QR da fatura com a câmara (sem tirar fotografia) ----------
  let CAM = null;
  function pararCam() { if (!CAM) return; CAM.fim = true; try { CAM.stream.getTracks().forEach((t) => t.stop()); } catch (e) {} if (CAM.box) CAM.box.remove(); CAM = null; }
  async function lerQRCamara() {
    if (CAM) return;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { toast('Este dispositivo não deixa usar a câmara aqui. Use «PDF ou fotografia».'); return; }
    let stream;
    try { stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false }); }
    catch (e) { toast('Não consegui abrir a câmara (' + (e.name === 'NotAllowedError' ? 'sem autorização' : 'indisponível') + '). Use «PDF ou fotografia».'); return; }
    const box = document.createElement('div'); box.className = 'qr-cam'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', 'Ler o código QR da fatura');
    box.innerHTML = '<div class="qr-cam-c"><b>Aponte a câmara para o código QR da fatura</b><div class="qr-cam-v"><video playsinline muted autoplay></video><span class="qr-cam-m" aria-hidden="true"></span></div><p class="mut" style="margin:6px 0 0;font-size:13px">O código QR das faturas portuguesas tem o NIF, a data, o número, o ATCUD e os valores por taxa de IVA. Nada sai do seu dispositivo.</p><div class="row" style="justify-content:flex-end;margin-top:8px"><button type="button" class="b" data-act="fat-qr-x">Cancelar</button></div></div>';
    ($('#dlg') || document.body).appendChild(box);
    const v = box.querySelector('video'); v.srcObject = stream;
    CAM = { stream, box, fim: false };
    const cv = document.createElement('canvas');
    const ciclo = async () => {
      if (!CAM || CAM.fim) return;
      if (v.readyState >= 2 && v.videoWidth) {
        const k = Math.min(1, 1000 / Math.max(v.videoWidth, v.videoHeight)); cv.width = Math.round(v.videoWidth * k); cv.height = Math.round(v.videoHeight * k);
        cv.getContext('2d', { willReadFrequently: true }).drawImage(v, 0, 0, cv.width, cv.height);
        let txt = null; try { txt = await F.lerQR(cv); } catch (e) {}
        if (txt && CAM && !CAM.fim) { pararCam(); usarQR(txt); return; }
      }
      setTimeout(ciclo, 250);
    };
    ciclo();
  }
  function usarQR(txt) {
    if (!$('#fdoc') || !D) return;
    lerDOM(); const r = F.analisar([], txt); r.fonte = '';
    aplicar(r, 'câmara'); if (LIDA) LIDA.camara = true; desenhar();
    toast('Código QR lido: ' + [D.codigo, D.entidade || D.nif].filter(Boolean).join(' · ') + '. Indique os produtos e guarde.');
  }
  AGDR.usarQR = usarQR;
  AG.ACTS['fat-qr'] = () => lerQRCamara();
  AG.ACTS['fat-qr-x'] = () => pararCam();
  AG.ACTS['doc-qr'] = () => { abrirDoc(novoDoc('Entrada')); lerQRCamara(); };
  document.addEventListener('close', (e) => { if (e.target && e.target.id === 'dlg') pararCam(); }, true);
  function aplicar(r, nome) { { const f = $('#dlg'); if (f) f.dataset.sujo = '1'; } // a leitura já é trabalho por guardar
   
    const q = r.qr, c = r.cab, campos = new Set();
    const meu = String(AG.cfg().nif || '').replace(/\D/g, '');
    const put = (k, v) => { if (v == null || v === '') return; if (D[k] && D[k] !== v && campos.has(k)) return; D[k] = v; campos.add(k); };
    // compra ou venda: quem emitiu a fatura?
    let emit = q ? q.nif_emitente : '', adq = q ? q.nif_adquirente : '';
    if (!q && c.nifs.length) { const outros = c.nifs.filter((n) => n !== meu); emit = c.nifs[0]; adq = c.nifs.find((n) => n !== emit) || ''; if (meu && emit === meu) adq = outros[0] || adq; }
    if (!D.id && meu) { if (emit === meu && D.mov !== 'Saída') { D.mov = 'Saída'; D.tipo_mov = 'Venda'; } else if (adq === meu && D.mov !== 'Entrada') { D.mov = 'Entrada'; D.tipo_mov = 'Compra'; } }
    const nifEnt = D.mov === 'Entrada' ? emit : adq !== '999999990' ? adq : '';
    if (nifEnt) put('nif', nifEnt);
    const e = nifEnt && entPorNif(nifEnt);
    if (e) put('entidade', e.nome); else if (D.mov === 'Entrada' && c.emitente && !D.entidade) put('entidade', c.emitente);
    const tipoNome = q ? q.tipo_nome : F.TIPOS_DOC[c.tipo] || '';
    if (tipoNome && TIPO_DOC.includes(tipoNome)) put('tipo_doc', tipoNome);
    put('codigo', (q && q.numero) || c.numero); put('data', (q && q.data) || c.data); put('atcud', (q && q.atcud) || c.atcud); put('data_venc', c.vencimento);
    if (/recibo|simplificada/i.test(D.tipo_doc || '')) { D.pago = 'Sim'; campos.add('pago'); if (!D.data_pag) D.data_pag = D.data; }
    if (/nota de cr/i.test(D.tipo_doc || '')) { D.tipo_mov = 'Nota de crédito'; campos.add('tipo_mov'); }
    // linhas: produtos e serviços
    const ivaUnico = q && q.taxas.length === 1 ? q.taxas[0].taxa : null;
    const novas = [], servs = [];
    (r.linhas || []).forEach((l) => {
      const m = D.mov === 'Entrada' ? casarProd(l.desc) : (frutas().find((f) => F.norm(l.desc).includes(F.norm(f))) ? null : casarProd(l.desc));
      const iva = l.iva != null ? l.iva : ivaUnico != null ? ivaUnico : ''; // só o que está escrito na fatura; o resto fica para quem regista
      const base = { quantidade: l.quantidade, preco: l.preco, desconto: l.desconto || '', iva, valor: l.valor, valor_iva: iva === '' ? '' : r2(l.valor * (1 + iva / 100)), _lida: true };
      if (!m && SERV_RX.test(l.desc) && D.mov === 'Entrada') { servs.push({ cat: /m[ãa]o[- ]de[- ]obra/i.test(l.desc) ? 'Mão de obra' : /aluguer|m[áa]quina|trator/i.test(l.desc) ? 'Equipamentos' : 'Serviços', desc: l.desc, quantidade: l.quantidade, unidade: F.unidade(l.unidade) || l.unidade || 'un', subs: [], ...base }); return; }
      const P = m && ST.data.prod.get(m.id), sif = !P && D.mov === 'Entrada' ? sifDe(l.desc) : null;
      const fr = D.mov === 'Saída' && !P ? frutas().find((f) => F.norm(l.desc).includes(F.norm(f))) : '';
      const nl = { ...linhaVazia(), ...base, produto: P ? P.nome : fr || (sif && (sif.aut || sif.sc >= 0.8) ? sif.nome : D.mov === 'Entrada' ? F.nomeProduto(l.desc) : l.desc), p: P ? P.id : '', desc_fat: l.desc, unidade: l.unidade || (P && P.unidade) || '', lote: l.lote || '', validade: l.validade || '' };
      if (sif && (sif.aut || sif.sc >= 0.8)) nl.sif = sif.id;
      const e = F.embalagem(l.desc); novas.push(fr || D.mov !== 'Entrada' ? nl : emMedida(nl, P, P ? P.unidade : e ? e.un : '', l.desc));
    });
    // sem linhas legíveis: uma linha por taxa de IVA do código QR, para escolher o produto
    if (!novas.length && !servs.length && q && q.taxas.length) q.taxas.forEach((t) => novas.push({ ...linhaVazia(), produto: '', quantidade: 1, preco: t.base, iva: t.taxa, valor: t.base, valor_iva: r2(t.base + t.iva), _lida: true }));
    const vazia = (l) => !l.produto && !N(l.valor) && !N(l.quantidade);
    // embalagens escritas na fatura ou na guia, sem valor: «Palotes 40»
    const Ex = EIX(), semV = novas.filter((l) => D.tipo_mov !== 'Revenda' && C.embLinha(l, Ex)); semV.forEach((l) => novas.splice(novas.indexOf(l), 1));
    const embs = C.embsDoc({ embs: semV.map((l) => ({ tipo: l.produto, n: l.quantidade })).concat(ehVendaFruta(D) || soEmb(D) || (!novas.length && !servs.length) ? r.embs || [] : []).filter((e, i, xs) => xs.findIndex((x) => C.embK(x.tipo) === C.embK(e.tipo)) === i) }, Ex);
    if (embs.length) D.embs = embCheias(D).filter((e) => !embs.some((x) => C.embK(x.tipo) === C.embK(e.tipo))).concat(embs);
    if (embs.length && !novas.length && !servs.length && !(q && N(q.total)) && !D.linhas.some((l) => !vazia(l))) { D.tipo_mov = C.EMB_NOME_MOV[D.mov]; D.linhas = []; D.pago = ''; if (/^Fatura/.test(D.tipo_doc || '')) D.tipo_doc = 'Guia de transporte'; }
    if (novas.length) D.linhas = [...D.linhas.filter((l) => !vazia(l)), ...novas];
    if (servs.length) D.servicos = [...D.servicos.filter((s) => s.desc || N(s.valor)), ...servs];
    if (!D.linhas.length && !soEmb(D)) D.linhas.push(linhaVazia());
    if (D.mov === 'Entrada' && c.aut_venda) { const E1 = entPorNif(D.nif) || entPorNome(D.entidade); if (!E1 || !E1.aut_venda) D._aut_venda = c.aut_venda; }
    LIDA = { ficheiro: nome, fonte: [q ? 'código QR' : '', r.fonte].filter(Boolean).join(' + '), total: q ? q.total : c.total, campos };
    ABA = novas.length || servs.length ? 'prod' : 'doc';
    if (!novas.length && servs.length) ABA = 'serv';
  }

  // ---------- guardar ----------
  const igual = (a, b) => Object.keys(b).every((k) => JSON.stringify(a[k]) === JSON.stringify(b[k]));
  const emCurso = new Set();
  async function criarProduto(l) {
    const nome = String(l.produto || '').trim(); if (!nome) return '';
    const tipo = l.novo_tipo || 'Outro';
    if (tipo === 'Fitossanitário' && AG.SIF && AG.SIF.estado === 'pronto' && AG.sifAdicionar) {
      const m = l.sif ? { id: l.sif, sc: 1 } : F.casar(nome, AG.SIF.produtos.map((x) => ({ id: x.k, nome: x.n })));
      if (m && m.sc >= 0.8) { const id = await AG.sifAdicionar(m.id, true, /^(L|kg)$/.test(l.unidade) ? l.unidade : ''); if (id) return id; }
    }
    const e = F.embalagem(l.desc_fat) || F.embalagem(nome);
    const un = e ? e.un : /^(L|kg|g|mL|un|ton)$/.test(l.unidade) ? (l.unidade === 'g' ? 'kg' : l.unidade === 'mL' ? 'L' : l.unidade) : 'un';
    const o = { nome, tipo, unidade: un, catalogos: [], fonte: 'Fatura' };
    if (e) o.emb_q = e.q;
    return gravar('prod', o);
  }
  // a taxa de IVA é sempre de quem regista: enquanto faltar numa linha com valor, o documento não se guarda e o formulário fica como está
  function faltaIva() {
    const semT = D.linhas.concat(D.servicos).filter(pedeIva); if (!semT.length) return false;
    ABA = D.linhas.some(pedeIva) ? 'prod' : 'serv'; const t = ABA === 'prod' ? 'linhas' : 'servicos', i = D[t].findIndex(pedeIva); desenhar(); const x = document.querySelector('#fdoc .dl-l[data-t="' + t + '"][data-i="' + i + '"] [data-k="iva"]'); if (x) x.focus();
    toast('Indique a taxa de IVA ' + (semT.length === 1 ? 'da linha que falta' : 'das ' + semT.length + ' linhas que faltam') + ' (0 se não tiver IVA).'); return true;
  }
  // produtos, subparcelas ou entidade arquivados: avisa antes de criar seja o que for (o documento que já os tinha guarda-os)
  function forade() {
    const E = entPorNif(D.nif) || entPorNome(D.entidade), so = (l) => { const p = l.p && ST.data.prod.get(l.p), m = p && (!l.produto || F.norm(p.nome) === F.norm(l.produto)) ? p : l.produto ? porNome(l.produto) : null; return { ...l, p: m ? m.id : '' }; };
    const arr = (d, ent) => ({ ...d, entidade: ent, linhas: (d.linhas || []).map(so) }), velho = D.id && ST.data.doc.get(D.id);
    return AG.recusaFora('doc', arr(D, E ? E.nome : D.entidade), velho ? arr(velho, velho.entidade) : null);
  }
  // com dois produtos do mesmo nome, conta o que está em uso
  const porNome = (nome) => { const xs = L('prod').filter((p) => F.norm(p.nome) === F.norm(nome)); return xs.find((p) => AG.emUso('prod', p)) || xs[0] || null; };
  async function guardarDoc() {
    lerDOM();
    if (D.tipo_mov !== 'Revenda') D = C.embArruma(D, EIX());
    D.embs = C.embsDoc({ embs: D.embs }, EIX());
    if (D.embs.length && !D.linhas.some(cheia) && !D.servicos.some(cheia)) { D.tipo_mov = C.EMB_NOME_MOV[D.mov]; D.pago = ''; }
    if (C.ehMovStock(D)) D.pago = D.data_venc = D.data_pag = D.meio_pag = '';
    const ent = D.mov === 'Entrada', se = soEmb(D);
    const id = D.id || uid();
    // entidade (fornecedor ou cliente): procura pelo NIF e pelo nome; cria se não existir
    let E = entPorNif(D.nif) || entPorNome(D.entidade);
    if (!E && (D.entidade || '').trim()) { const eid = await gravar('ent', { nome: D.entidade.trim(), nif: String(D.nif || '').replace(/\s/g, ''), tipo: ent && !se ? 'Fornecedor' : 'Cliente', ...(ent && D._aut_venda ? { aut_venda: D._aut_venda } : {}), notas: 'Criado ao registar o documento ' + (D.codigo || '') }); E = ST.data.ent.get(eid); }
    else if (E && ((D.nif && !E.nif) || (ent && D._aut_venda && !E.aut_venda))) await gravar('ent', { ...E, nif: E.nif || String(D.nif || '').replace(/\s/g, ''), aut_venda: E.aut_venda || (ent && D._aut_venda) || '' });
    delete D._aut_venda;
    // linhas de produtos
    const linhas = [];
    for (const l0 of D.linhas) {
      const l = { ...l0 }; delete l._lida; delete l._semiva; delete l._outra;
      if (!String(l.produto || '').trim() && !N(l.valor) && !N(l.quantidade)) continue;
      let P = l.p && ST.data.prod.get(l.p);
      if (P && F.norm(P.nome) !== F.norm(l.produto) && l.produto) P = null;
      if (!P && l.produto) P = porNome(l.produto);
      const fruta = !ent && !P;
      if (!P && ent && l.produto) { const pid = await criarProduto(l); P = ST.data.prod.get(pid); }
      if (P) {
        l.p = P.id; l.produto = P.nome; delete l.novo_tipo; delete l.sif;
        l.q_stock = r4(paraUnidade(l.quantidade, l.unidade, P, l.desc_fat || l.produto));
        // aprende o nome usado nesta fatura
        if (l.desc_fat && F.norm(l.desc_fat) !== F.norm(P.nome) && !(P.nomes_fat || []).some((x) => F.norm(x) === F.norm(l.desc_fat))) await gravar('prod', { ...P, nomes_fat: [...(P.nomes_fat || []), l.desc_fat] });
        if (ent && !N(P.emb_q) && N(l.emb_q) > 0 && l.unidade === P.unidade) await gravar('prod', { ...ST.data.prod.get(P.id), emb_q: r4(l.emb_q) }); // a ficha fica a saber o tamanho da embalagem
        if (ent && /^(Compra)$/.test(D.tipo_mov || 'Compra') && N(l.valor) > 0 && l.q_stock > 0 && !N(P.preco_ref)) await gravar('prod', { ...ST.data.prod.get(P.id), preco_ref: r4(N(l.valor) / l.q_stock) });
      } else { l.p = ''; if (fruta) l.fruta = l.produto; }
      linhas.push(l);
    }
    const servicos = D.servicos.filter((s) => s.desc || N(s.valor)).map((s) => { const o = { ...s }; delete o._lida; delete o._semiva; return o; });
    const t = (() => { const ls = [...linhas, ...servicos]; const base = r2(ls.reduce((x, l) => x + N(l.valor), 0)), tot = r2(ls.reduce((x, l) => x + (l.valor_iva !== '' && l.valor_iva != null ? N(l.valor_iva) : N(l.valor) * (1 + N(l.iva) / 100)), 0)); return { base, total: tot }; })();
    const doc = { ...D, id, entidade: (E && E.nome) || D.entidade || '', ent: E ? E.id : '', nif: String(D.nif || '').replace(/\s/g, ''), linhas, servicos, valor: t.base, valor_iva: t.total, iva_total: r2(t.total - t.base), ger: 1 };
    if (LIDA) doc.lido = { ficheiro: LIDA.ficheiro, fonte: LIDA.fonte, total_fatura: LIDA.total, em: new Date().toISOString() };
    delete doc._col;
    emCurso.add(id);
    try { await gravar('doc', doc, { repor: 1 }); await sincronizar(doc); } finally { emCurso.delete(id); }
    for (const f of PEND) { try { await AGDR.ANX.adicionar(f, 'doc', id, 'Custos'); } catch (e) { toast('Não consegui anexar ' + f.name + '.'); } }
    PEND = [];
    return doc;
  }
  AG.ON.submit.fdoc = async (f, ev) => {
    lerDOM();
    const sw = f && f.querySelector('#sw-exp'); if (sw) D.exportavel = sw.checked ? 'Sim' : 'Não';
    if (!D.data) { toast('Indique a data do documento.'); return; }
    if (AG.recusaDatas && AG.recusaDatas(f, D, 'doc')) return;
    if (soEmb(D) && !embCheias(D).length) { toast('Indique quantas embalagens.'); return; }
    if (soEmb(D) && !String(D.entidade || '').trim()) { toast('Indique a empresa: a conta das embalagens faz-se por empresa.'); return; }
    if (!D.id && !String(D.codigo || '').trim() && !String(D.entidade || '').trim() && !String(D.nif || '').trim() && !embCheias(D).length && !PEND.length && !D.linhas.some(cheia) && !D.servicos.some(cheia)) { toast('O documento está vazio: indique o número, a entidade, uma linha ou um anexo.'); return; }
    if (faltaIva() || forade()) return;
    const novo = ev && ev.submitter && ev.submitter.dataset.novo;
    if (AG.antesRepetido && !(await AG.antesRepetido('doc', D))) return;
    const doc = await guardarDoc();
    $('#dlg').close();
    const n = doc.linhas.length + doc.servicos.length;
    if (soEmb(doc)) toast((doc.codigo ? 'Guia ' + doc.codigo + ' guardada: ' : 'Guardado: ') + C.embTxt(doc.embs) + (doc.mov === 'Entrada' ? ' recebidos de ' : ' entregues a ') + doc.entidade + '.');
    else toast('Documento ' + (doc.codigo || '') + ' guardado: ' + n + ' linha' + (n === 1 ? '' : 's') + ', ' + eur2(doc.valor_iva) + ' com IVA' + (doc.embs.length ? ' e ' + C.embTxt(doc.embs) : '') + '.');
    render();
    if (novo) abrirDoc(novoDoc(doc.mov, { ...(soEmb(doc) ? { pago: '' } : {}), entidade: doc.entidade, nif: doc.nif, tipo_doc: doc.tipo_doc, tipo_mov: doc.tipo_mov }));
  };
  AG.ACTS['doc-del'] = async () => {
    if (!D || !D.id) return;
    const id = D.id;
    $('#dlg').close();
    await apagarDoc(id);
  };
  // apaga o documento e as compras, vendas, receitas e custos que dele nasceram («Desfazer» repõe tudo)
  async function apagarDoc(id) {
    const old = ST.data.doc.get(id);
    // documentos importados passam a ser do AgroDR, para que «Desfazer» refaça também as compras e vendas
    if (old && !old.ger) { const o = JSON.parse(JSON.stringify(old)); o.linhas = (o.linhas || []).map((l) => { const m = !l.p && l.produto && o.mov === 'Entrada' ? casarProd(l.produto) : null; return m ? { ...l, p: m.id, q_stock: N(l.quantidade) } : l; }); o.ger = 1; ST.data.doc.set(id, o); }
    await sincronizar({ id }, true);
    await AG.apagar('doc', id);
  }
  AGDR.apagarDoc = apagarDoc;

  // ---------- registos ligados ao documento ----------
  const prefWc = (id) => { const m = /^wc-doc-(.+)$/.exec(id || ''); return m ? { c: 'wc-compra-' + m[1] + '-', v: 'wc-venda-' + m[1] + '-' } : null; };
  function ligadosExistentes(id) {
    const w = prefWc(id); const out = [];
    ['compra', 'venda', 'receita', 'custo', 'inv'].forEach((col) => L(col).forEach((o) => { if (o.doc_id === id || (w && ((col === 'compra' && o.id.startsWith(w.c)) || (col === 'venda' && o.id.startsWith(w.v))))) out.push([col, o]); }));
    return out;
  }
  function ligados(doc) {
    const out = [], ent = doc.mov === 'Entrada', w = prefWc(doc.id), sinal = ehNC(doc) ? -1 : 1;
    const pre = w || { c: doc.id + '-c', v: doc.id + '-v' };
    const tm = doc.tipo_mov || (ent ? 'Compra' : 'Venda');
    // a taxa de IVA de cada linha do documento passa para a compra, venda, receita, custo ou investimento que dela nasce
    const Ex = EIX(), embs = C.embsDoc(doc, Ex); let comEmb = false; // as embalagens ficam na primeira fruta do documento
    let cur = null; const poe = (x) => { if (cur && cur.iva !== undefined && cur.iva !== '' && cur.iva !== null && x[1].iva == null) x[1].iva = N(cur.iva); out.push(x); };
    (doc.linhas || []).forEach((l, i) => {
      cur = l;
      if (C.embLinha(l, Ex)) return; // embalagem sem valor: não é compra nem venda
      if (ent) {
        if (!/^(Compra|Nota de crédito)$/.test(tm) || !l.p) return; // os outros movimentos contam no stock pelo próprio documento
        poe(['compra', { id: pre.c + i, data: l.data_rec || doc.data, prod: l.p, q: sinal * N(l.q_stock != null && l.q_stock !== '' ? l.q_stock : l.quantidade), valor: r2(sinal * N(l.valor)), fornecedor: doc.entidade || '', doc: doc.codigo || '', lote: l.lote || '', validade: l.validade || '', pago: doc.pago || 'Não', doc_id: doc.id }]);
      } else {
        if (!/^(Venda|Venda \(Indústria\)|Revenda|Nota de crédito)$/.test(tm)) return;
        if (l.p) { const P = ST.data.prod.get(l.p); poe(['receita', { id: doc.id + '-r' + i, data: doc.data, desc: 'Venda de ' + ((P && P.nome) || l.produto || 'produto') + (doc.codigo ? ' (' + doc.codigo + ')' : ''), tipo: 'Venda de material', valor: r2(sinal * N(l.valor)), subs: [], pago: doc.pago || 'Não', doc_id: doc.id }]); }
        else if (C.ehGuia && C.ehGuia(doc)) return; // a guia de remessa só leva a fruta para o comprador: a venda nasce da fatura
        else if (l.fruta || l.produto) poe(['venda', { id: pre.v + i, guia: l.guia || '', guia_l: l.guia ? l.guia_l : '', data: doc.data, doc: doc.codigo || '', cliente: doc.entidade || '', fruta: l.fruta || l.produto, kg: r4(sinal * kgDe(l)), valor: r2(sinal * N(l.valor)), lote: l.lote || '', sub: l.sub || '', pago: doc.pago || 'Não', tipo_venda: tm, embs: comEmb ? [] : embs, doc_id: doc.id }]), comEmb = true;
      }
    });
    (doc.servicos || []).forEach((s, i) => {
      cur = s;
      if (!N(s.valor) && !s.desc) return;
      if (ent && ehInv(s)) poe(['inv', { id: doc.id + '-i' + i, data: s.data_ini || doc.data, desc: s.desc || 'Equipamento', cat: /infra/i.test(s.cat) ? 'Infraestrutura' : 'Equipamento', valor: r2(sinal * N(s.valor)), vida: N(s.vida) || 10, residual: '', subs: s.subs || [], fornecedor: doc.entidade || '', doc_id: doc.id }]);
      else if (ent) poe(['custo', { id: doc.id + '-s' + i, data: s.data_ini || doc.data, desc: s.desc || s.cat || 'Serviço', cat: C.CATS.includes(s.cat) ? s.cat : 'Serviços', valor: r2(sinal * N(s.valor)), subs: s.subs || [], fornecedor: doc.entidade || '', pago: doc.pago || 'Não', doc_id: doc.id }]);
      else poe(['receita', { id: doc.id + '-rs' + i, data: doc.data, desc: s.desc || 'Serviço prestado', tipo: 'Serviço prestado', valor: r2(sinal * N(s.valor)), subs: s.subs || [], pago: doc.pago || 'Não', doc_id: doc.id }]);
    });
    // documento fora dos relatórios: as compras, vendas, receitas e custos que dele nascem também ficam de fora
    if (doc.exportavel === 'Não') out.forEach((x) => { x[1].exportavel = 'Não'; });
    return out;
  }
  async function sincronizar(doc, apagado) {
    const quer = apagado ? [] : ligados(doc);
    const ids = new Set(quer.map(([c, o]) => c + '|' + o.id));
    for (const [col, o] of ligadosExistentes(doc.id)) if (!ids.has(col + '|' + o.id)) await AG.apagar(col, o.id, true);
    for (const [col, o] of quer) { const ex = ST.data[col].get(o.id); if (ex && igual(ex, o)) continue; await gravar(col, { ...(ex || {}), ...o }, { repor: 1 }); } // o documento já foi conferido ao guardar
  }
  AGDR.docLigados = ligados;
  // a linha do documento de onde nasceu uma venda
  AGDR.docLinhaVenda = (v) => { const id = C.docDaVenda(v), d = id && ST.data.doc.get(id); if (!d) return null; const x = ligados(d).filter(([c]) => c === 'venda').findIndex(([, o]) => o.id === v.id); if (x < 0) return { d, i: -1 }; const w = prefWc(d.id), n = Number(v.id.slice((w ? w.v : d.id + '-v').length)); return { d, i: Number.isInteger(n) && (d.linhas || [])[n] ? n : -1 }; };
  AG.HOOK.gravou.push((col, id, apagado) => {
    if (col !== 'doc' || emCurso.has(id)) return;
    if (apagado) { if (ligadosExistentes(id).some(([, o]) => o.doc_id === id)) sincronizar({ id }, true); return; }
    const d = ST.data.doc.get(id); if (d && d.ger) sincronizar(d);
  });

  // ---------- abrir documentos a partir de compras e vendas ----------
  const docDe = (o) => { if (o.doc_id && ST.data.doc.get(o.doc_id)) return ST.data.doc.get(o.doc_id); const m = /^wc-(?:compra|venda)-(.+)-\d+$/.exec(o.id || ''); return m ? ST.data.doc.get('wc-doc-' + m[1]) : null; };
  AGDR.intercetar = AGDR.intercetar || {};
  AGDR.intercetar.doc = { novo: () => abrirDoc(novoDoc('Entrada')), editar: (o) => abrirDoc(o) };
  AGDR.intercetar.compra = { novo: () => abrirDoc(novoDoc('Entrada')), editar: (o) => { const d = docDe(o); if (!d) return false; abrirDoc(d, { aba: 'prod' }); } };
  AGDR.intercetar.venda = { novo: () => abrirDoc(novoDoc('Saída', { tipo_mov: 'Venda' })), editar: (o) => { const d = docDe(o); if (!d) return false; abrirDoc(d, { aba: 'prod' }); } };
  // apagar uma compra ou uma venda que veio de um documento: apaga o documento inteiro (senão ficava a fatura sem a venda)
  const apagarLig = async (o) => {
    const d = docDe(o); if (!d) return false;
    const outros = ligadosExistentes(d.id).filter(([, x]) => x.id !== o.id && !(x.fruta && C.embVenda(x, EIX()))).length, embs = C.embsDoc(d, EIX());
    const txt = 'Vai apagar o documento ' + (d.codigo ? '«' + d.codigo + '» ' : '') + 'de ' + dt(d.data) + (d.entidade ? ', ' + d.entidade : '') + ', com tudo o que tem' + (outros ? ' (mais ' + outros + (outros === 1 ? ' registo' : ' registos') + ')' : '') + (embs.length ? ' e a entrega de ' + C.embTxt(embs) : '') + '. Para tirar só uma linha, abra o documento. Pode desfazer.';
    if (AGDR.confirmar && !(await AGDR.confirmar('Apagar o documento', txt, 'Apagar'))) return true;
    await apagarDoc(d.id); return true;
  };
  AGDR.intercetar.compra.apagar = apagarLig; AGDR.intercetar.venda.apagar = apagarLig;
  AG.ACTS['doc-novo'] = (b) => abrirDoc(novoDoc(b.dataset.mov || 'Entrada'));
  AG.ACTS['doc-abrir'] = (b) => { const d = ST.data.doc.get(b.dataset.id); if (d) abrirDoc(d); };
  // «Ler fatura» fora do formulário: abre um documento novo já com a leitura
  const escolher = (mov) => { const i = document.createElement('input'); i.type = 'file'; i.accept = 'application/pdf,image/*'; i.onchange = () => { if (i.files[0]) abrirDoc(novoDoc(mov || 'Entrada'), { ficheiro: i.files[0] }); }; i.click(); };
  AG.ACTS['doc-ler'] = (b) => escolher(b.dataset.mov);
  AG.ON.change.push((e) => { if (e.id !== 'doc-ler-f') return false; const f = e.files[0]; e.value = ''; if (f) abrirDoc(novoDoc('Entrada'), { ficheiro: f }); return true; });

  // ---------- lista de documentos ----------
  const FL = { mov: '', pago: '', q: '' };
  AG.RENDER.documentos = (c) => {
    const y = AG.campanhaAtual();
    const todos = L('doc').filter((d) => C.inCamp(d.data, y, c));
    const q = F.norm(FL.q);
    const DD = ['entidade', 'pago', 'prod'];
    const E = EIX(), guiaE = new Set(todos.filter((d) => C.ehDocEmb(d, E)).map((d) => d.id)); // só embalagens: não é compra nem venda, não tem valor nem pagamento
    const movS = new Set(todos.filter((d) => !guiaE.has(d.id) && C.ehMovStock(d)).map((d) => d.id)), semPag = (d) => guiaE.has(d.id) || movS.has(d.id) || C.ehGuia(d); // acertos, abastecimentos e guias de remessa também não se pagam
    const ds0 = todos.filter((d) => (!FL.mov || (FL.mov === 'emb' ? C.embsDoc(d, E).length > 0 : FL.mov === 'stock' ? movS.has(d.id) : d.mov === FL.mov && !guiaE.has(d.id) && !movS.has(d.id))) && (!FL.pago || !semPag(d)) && (!FL.pago || (FL.pago === 'nao' ? d.pago !== 'Sim' : d.pago === 'Sim')) && (!q || F.norm([d.codigo, d.entidade, d.nif, ...(d.linhas || []).map((l) => l.produto), C.embTxt(C.embsDoc(d, E))].join(' ')).includes(q))).sort((a, b) => String(b.data).localeCompare(String(a.data)) || String(b.codigo).localeCompare(String(a.codigo)));
    const ds = window.AGF ? AGF.aplicar('doc', ds0, DD) : ds0;
    const totD = C.docTotais(AG.S(), AG.cfg()), soma = (xs, k) => xs.reduce((t, d) => t + (ehNC(d) ? -1 : 1) * Math.abs(totD(d)[k]), 0), nd = (n) => n + (n === 1 ? ' documento' : ' documentos'), nfa = (n, q) => n + (n === 1 ? ' fatura ' : ' faturas ') + q;
    const val = todos.filter((d) => !semPag(d)), ent = val.filter((d) => d.mov === 'Entrada'), sai = val.filter((d) => d.mov === 'Saída');
    const porPagar = ent.filter((d) => d.pago !== 'Sim'), porReceber = sai.filter((d) => d.pago !== 'Sim');
    const nAnx = (d) => AGDR.ANX.de('doc', d.id).length;
    // quantidade na medida do produto e preço de cada L, kg ou unidade
    const precoItem = (l, td) => {
      const P = l.p && ST.data.prod.get(l.p), st = P && !C.vazio(l.q_stock), q = st ? N(l.q_stock) : N(l.quantidade), un = (st && P.unidade) || l.unidade || (P && P.unidade) || ''; if (!q) return '';
      const com = !C.vazio(l.valor_iva) ? N(l.valor_iva) : C.vazio(l.iva) ? (td.base ? N(l.valor) * td.total / td.base : N(l.valor)) : C.comIva(l.valor, l.iva);
      return ' <span class="pu mut">' + nf(q) + '\u00a0' + esc(un) + (N(l.valor) ? ' × ' + AGDR.precoU(l.valor, com, q, un) : '') + '</span>';
    };
    const linha = (d) => { const g = guiaE.has(d.id), es = C.embsDoc(d, E), ls = (d.linhas || []).filter((l) => !C.embLinha(l, E)); const itens = ls.map((l) => l.produto).filter(Boolean); const td = totD(d), tot = td.total; return '<tr><td class="d">' + dt(d.data) + '</td><td><b>' + esc(d.codigo || '—') + '</b><br><span class="mut" style="font-size:12px">' + esc(d.tipo_doc || (d.mov === 'Entrada' ? 'Documento de entrada' : 'Documento de saída')) + '</span></td><td>' + esc(d.entidade || '') + (d.nif ? '<br><span class="mut" style="font-size:12px">NIF ' + esc(d.nif) + '</span>' : '') + '</td><td><span class="pill ' + (d.mov === 'Entrada' ? 'av' : 'ok') + '">' + esc(g ? C.EMB_NOME_MOV[d.mov] : d.tipo_mov || d.mov || '') + '</span></td><td>' + ls.filter((l) => l.produto).slice(0, 3).map((l) => '<div class="dl-i">' + esc(l.produto) + precoItem(l, td) + '</div>').join('') + (itens.length > 3 ? '<span class="mut">+' + (itens.length - 3) + '</span>' : '') + ((d.servicos || []).length ? '<br><span class="mut" style="font-size:12px">' + d.servicos.length + ' serviço(s)</span>' : '') + (es.length ? (itens.length || (d.servicos || []).length ? '<div class="mut" style="font-size:12px">' + esc(C.embTxt(es)) + '</div>' : '<b>' + esc(C.embTxt(es)) + '</b>') : '') + '</td><td class="n">' + (g || (semPag(d) && !N(d.valor)) ? '—' : eur2(N(d.valor))) + '</td><td class="n">' + (g || (semPag(d) && !tot) ? '—' : eur2(tot)) + (td.semTaxa ? '<br><span class="pill warn" title="Esta venda não tem a taxa de IVA gravada: a conta usa a das Definições. Abra a venda, confirme a taxa e guarde.">IVA por indicar</span>' : '') + '</td><td>' + (semPag(d) ? '<span class="mut">não se aplica</span>' : d.pago === 'Sim' ? '<span class="pill ok">' + (d.mov === 'Entrada' ? 'Pago' : 'Recebido') + '</span>' : '<span class="pill no">' + (d.mov === 'Entrada' ? 'Por pagar' : 'Por receber') + '</span>' + (d.data_venc ? '<br><span class="' + (d.data_venc < hoje() ? 'neg' : 'mut') + '" style="font-size:12px">até ' + dt(d.data_venc) + '</span>' : '')) + '</td><td class="n">' + (nAnx(d) ? I('ficheiros', 16) + nAnx(d) : '') + ' <button class="b s" data-act="doc-abrir" data-id="' + esc(d.id) + '">Abrir</button></td></tr>'; };
    return { t: 'Faturas e documentos', s: ent.length + ' de compra e ' + sai.length + ' de venda ' + C.label(y) + (guiaE.size ? ', ' + guiaE.size + (guiaE.size === 1 ? ' guia' : ' guias') + ' só de embalagens' : '') + (movS.size ? ', ' + movS.size + (movS.size === 1 ? ' movimento' : ' movimentos') + ' de stock' : '') + ' · cada documento guarda vários produtos e serviços e a fatura anexada',
      ctl: AG.campSelect() + ' <label class="b" style="cursor:pointer">' + I('ler', 18) + 'Ler fatura<input type="file" id="doc-ler-f" accept="application/pdf,image/*" hidden></label> <button class="b" data-act="doc-qr">Ler código QR</button> <button class="b" data-act="doc-novo" data-mov="Saída">+ Venda</button> <button class="b p" data-act="doc-novo" data-mov="Entrada">+ Compra</button>',
      h: '<div class="kpis">' + AG.kpi('Compras', AGDR.vIva(soma(ent, 'base'), soma(ent, 'total')), nd(ent.length)) + AG.kpi('Vendas', AGDR.vIva(soma(sai, 'base'), soma(sai, 'total')), nd(sai.length)) + AG.kpi('Por pagar', eur2(soma(porPagar, 'total')), nfa(porPagar.length, 'de fornecedores')) + AG.kpi('Por receber', eur2(soma(porReceber, 'total')), nfa(porReceber.length, 'a clientes')) + '</div>'
        + '<div class="card"><div class="row" style="margin-bottom:12px"><div class="chips">' + [['', 'Todos'], ['Entrada', 'Compras'], ['Saída', 'Vendas'], ['emb', 'Embalagens'], ['stock', 'Movimentos de stock']].map(([v, t]) => '<button class="chip ' + (FL.mov === v ? 'on' : '') + '" data-act="doc-f" data-k="mov" data-v="' + v + '">' + t + '</button>').join('') + '</div><div class="chips">' + [['', 'Todos'], ['nao', 'Por pagar/receber'], ['sim', 'Pagos']].map(([v, t]) => '<button class="chip ' + (FL.pago === v ? 'on' : '') + '" data-act="doc-f" data-k="pago" data-v="' + v + '">' + t + '</button>').join('') + '</div><input id="doc-q" type="search" placeholder="Procurar por n.º, entidade, NIF ou produto" value="' + esc(FL.q) + '" style="flex:1;min-width:200px"></div>'
        + (window.AGF ? AGF.barra('doc', ds0, DD, { semTexto: 1, total: ds.length + ' de ' + todos.length + ' documentos' }) : '')
        + (ds.length ? '<div class="scroll"><table class="stack"><thead><tr><th>Data</th><th>Documento</th><th>Entidade</th><th>Movimento</th><th>Produtos e serviços</th><th class="n">Base</th><th class="n">Total</th><th>Pagamento</th><th></th></tr></thead><tbody>' + ds.map(linha).join('') + '</tbody></table></div>'
          : AG.vazio('Sem documentos' + (FL.mov || FL.pago || FL.q ? ' com este filtro' : ' neste período'), 'Registe uma fatura de compra com vários produtos de uma vez, ou use «Ler fatura» para a preencher a partir do PDF ou de uma fotografia.')) + '</div>' };
  };
  AG.ACTS['doc-f'] = (b) => { FL[b.dataset.k] = b.dataset.v; render(); };
  AG.ON.input.push((e) => { if (e.id !== 'doc-q') return false; FL.q = e.value; clearTimeout(FL.t); FL.t = setTimeout(() => { const pos = e.selectionStart; render(); const n = $('#doc-q'); if (n) { n.focus(); try { n.setSelectionRange(pos, pos); } catch (x) {} } }, 300); return true; });
})(typeof C !== 'undefined' ? C : null);
