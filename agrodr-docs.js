// AgroDR — documentos de compra e de venda (faturas, notas de crédito, guias), como os «Documento - Entrada»
// e «Documento - Saída» do sistema anterior, e mais:
//  · vários produtos e serviços no mesmo documento (uma fatura = um registo), com IVA, desconto e lote;
//  · a fatura em PDF ou fotografia fica anexada ao documento;
//  · «Ler a fatura»: o AgroDR lê o código QR da AT e o texto (PDF ou OCR da fotografia) e preenche
//    fornecedor, NIF, número, ATCUD, data, vencimento, produtos, quantidades, preços, IVA e totais;
//    reconhece os produtos do catálogo (e aprende os nomes usados por cada fornecedor);
//  · ao guardar cria e mantém as compras (stock e preço médio), as vendas, as outras receitas e os custos
//    dos serviços, ligados ao documento; apagar o documento apaga-os.
(function (C) {
  const AG = window.AG, AGDR = window.AGDR, F = window.FATURA;
  if (!AG || !AGDR || !C || !F) return;
  const { L, esc, $, N, toast, ST, gravar, render, uid, hoje } = AG;
  const I = (k, s) => (AGDR.ICON ? AGDR.ICON(k, s || 20) : '');
  const nf = (v, d) => (v === '' || v == null || !Number.isFinite(Number(v)) ? '' : Number(v).toLocaleString('pt-PT', { maximumFractionDigits: d == null ? 3 : d }));
  const eur2 = AG.eur2;
  const r2 = (v) => Math.round(v * 100) / 100, r4 = (v) => Math.round(v * 10000) / 10000;
  const dt = (s) => String(s || '').slice(0, 10).split('-').reverse().join('-');

  const MOV = { Entrada: ['Compra', 'Nota de crédito', 'Transferência', 'Acerto de stock', 'Colheita', 'Outro'], 'Saída': ['Venda', 'Venda (Indústria)', 'Revenda', 'Remessa ao comprador', 'Nota de crédito', 'Desperdício', 'Transferência', 'Acerto de stock', 'Roubo', 'Abastecimento de combustível', 'Outro'] };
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
  const casarProd = (txt) => (txt ? F.casar(txt, produtos()) : null);
  const frutas = () => [...new Set([...L('sub').map((s) => s.cultura), ...L('venda').map((v) => v.fruta)].filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pt'));
  const entPorNif = (nif) => { const n = String(nif || '').replace(/\D/g, ''); return n ? L('ent').find((e) => String(e.nif || '').replace(/\D/g, '') === n) : null; };
  const entPorNome = (nm) => { const n = F.norm(nm); return n ? L('ent').find((e) => F.norm(e.nome) === n) : null; };
  // quantidade da linha na unidade do produto (kg↔g↔ton, L↔mL, embalagens pela quantidade por embalagem)
  const embDe = (P, desc) => { if (N(P.emb_q)) return N(P.emb_q); const e = F.embalagem(desc) || F.embalagem(P.nome); if (!e) return 0; const pu = P.unidade; return e.un === pu ? e.q : e.un === 'kg' && pu === 'g' ? e.q * 1000 : e.un === 'L' && pu === 'mL' ? e.q * 1000 : 0; };
  const paraUnidade = (q, un, P, desc) => {
    q = N(q); if (!P) return q; const pu = P.unidade || un;
    if (!un || un === pu) return q;
    const K = { 'g>kg': 0.001, 'kg>g': 1000, 'ton>kg': 1000, 'kg>ton': 0.001, 'mL>L': 0.001, 'L>mL': 1000, 'g>ton': 0.000001 };
    if (K[un + '>' + pu]) return q * K[un + '>' + pu];
    if (/^(un|emb|cx|palote)$/.test(un) && /^(L|kg|g|mL)$/.test(pu)) { const e = embDe(P, desc); if (e) return q * e; }
    return q;
  };
  const kgDe = (l) => { const q = N(l.quantidade); return l.unidade === 'ton' ? q * 1000 : l.unidade === 'g' ? q / 1000 : q; };

  // ---------- documento a editar ----------
  let D = null, PEND = [], LIDA = null, ABA = 'doc', aLer = false;
  const novoDoc = (mov, extra) => ({ mov, data: hoje(), tipo_doc: 'Fatura', tipo_mov: MOV[mov][0], pago: 'Não', linhas: [], servicos: [], ...(extra || {}) });
  const linhaVazia = () => ({ produto: '', p: '', quantidade: '', unidade: '', preco: '', desconto: '', iva: 23, valor: '', valor_iva: '', lote: '', validade: '' });
  function abrirDoc(o, opts) {
    D = JSON.parse(JSON.stringify(o)); D.linhas = D.linhas || []; D.servicos = D.servicos || [];
    D.linhas.forEach((l) => {
      if (l.preco == null && N(l.quantidade)) l.preco = r4(N(l.valor) / N(l.quantidade));
      if (l.valor_iva == null) l.valor_iva = r2(N(l.valor) * (1 + N(l.iva) / 100));
      if (!l.p && l.produto && D.mov === 'Entrada') { const m = casarProd(l.produto); if (m) l.p = m.id; }
    });
    if (!D.linhas.length && !D.servicos.length) D.linhas.push(linhaVazia());
    PEND = []; LIDA = null; ABA = (opts && opts.aba) || 'doc';
    desenhar(); $('#dlg').showModal();
    if (opts && opts.ficheiro) lerFatura(opts.ficheiro);
  }
  AGDR.abrirDoc = abrirDoc; AGDR.novoDoc = novoDoc;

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
      + (gs.length ? '<div class="row" style="gap:6px;margin-top:6px;flex-wrap:wrap">' + gs.map((g) => '<button type="button" class="b s' + (ja.has(g.id) ? ' on' : '') + '" data-act="doc-guia" data-id="' + esc(g.id) + '">' + I('mais', 14) + esc((g.codigo || 'Guia') + ' · ' + dt(g.data) + ' · ' + Math.round(g.falta).toLocaleString('pt-PT') + ' kg' + (D.entidade ? '' : ' · ' + g.cliente)) + '</button>').join('') + '</div>' : '<div class="mut" style="font-size:13px;margin-top:4px">Todas as guias juntas já estão faturadas.</div>') + '</div>';
  }
  AG.ACTS['doc-guia'] = (b) => {
    lerDOM(); const g = ST.data.doc.get(b.dataset.id); if (!g || !D) return;
    const S = { doc: L('doc').map((d) => (d.id === D.id ? D : d)), atv: [], venda: [] };
    const R = C.remessas(S).guias.find((x) => x.id === g.id); if (!R) return;
    D.linhas = D.linhas.filter((l) => l.produto || N(l.quantidade) || N(l.valor));
    R.linhas.filter((l) => l.falta > 0).forEach((l) => { const o = (g.linhas || [])[l.i] || {}; D.linhas.push({ ...linhaVazia(), produto: l.fruta, fruta: l.fruta, quantidade: l.falta, unidade: 'kg', iva: o.iva != null && o.iva !== '' ? o.iva : 6, lote: l.lote, sub: o.sub || '', guia: g.id, guia_l: l.i }); });
    if (!D.entidade) { D.entidade = g.entidade || ''; D.nif = D.nif || g.nif || ''; }
    D.guias = [...new Set([...(D.guias || []), g.id])];
    if (!D.destino && g.destino) D.destino = g.destino;
    const ref = 'Guia ' + (g.codigo || dt(g.data)); if (!String(D.notas || '').includes(ref)) D.notas = [D.notas, ref].filter(Boolean).join(' · ');
    ABA = 'prod'; desenhar(); toast('Linhas da guia ' + (g.codigo || '') + ' juntas à fatura. Indique o preço por kg.');
  };
  AGDR.faturarGuias = (ids) => {
    const gs = ids.map((id) => ST.data.doc.get(id)).filter(Boolean); if (!gs.length) return;
    abrirDoc(novoDoc('Saída', { tipo_mov: 'Venda', entidade: gs[0].entidade || '', nif: gs[0].nif || '' }), { aba: 'prod' });
    gs.forEach((g) => AG.ACTS['doc-guia']({ dataset: { id: g.id } }));
  };
  AGDR.novaGuia = () => abrirDoc(novoDoc('Saída', { tipo_doc: 'Guia de remessa', tipo_mov: 'Remessa ao comprador', pago: '' }), { aba: 'prod' });
  function desenhar() {
    const ent = D.mov === 'Entrada';
    const nP = D.linhas.filter((l) => l.produto || N(l.valor)).length, nS = D.servicos.filter((s) => s.desc || N(s.valor)).length;
    const anx = D.id ? AGDR.ANX.de('doc', D.id) : [];
    const abas = [['doc', 'Documento', 'fatura', ''], ['prod', 'Produtos', ent ? 'fertilizacao' : 'colheita', nP || ''], ['serv', ent ? 'Serviços e equipamentos' : 'Serviços prestados', 'custos', nS || ''], ['anx', 'Anexos', 'ficheiros', anx.length + PEND.length || '']];
    const cab = [
      fld('tipo_doc', 'Tipo de documento', '<select name="tipo_doc">' + opt(TIPO_DOC, D.tipo_doc) + '</select>'),
      fld('codigo', 'N.º do documento', inp('codigo', 'text', ' placeholder="FT 2026/123"')),
      fld('data', 'Data', inp('data', 'date', ' required')),
      fld('entidade', ent ? 'Fornecedor' : 'Cliente', AGDR.entSelect('entidade', D.entidade, ent ? 'Fornecedor' : 'Cliente')),
      fld('nif', 'NIF', inp('nif', 'text', ' inputmode="numeric" maxlength="12"')),
      fld('tipo_mov', 'Tipo de movimento', '<select name="tipo_mov">' + opt(MOV[D.mov], D.tipo_mov) + '</select>'),
      fld('atcud', 'ATCUD', inp('atcud')),
      fld('data_venc', 'Vencimento', inp('data_venc', 'date')),
      fld('pago', ent ? 'Pago' : 'Recebido', '<select name="pago">' + opt(['Sim', 'Não'], D.pago) + '</select>'),
      fld('data_pag', ent ? 'Data do pagamento' : 'Data do recebimento', inp('data_pag', 'date')),
      fld('meio_pag', 'Meio de pagamento', '<select name="meio_pag" data-lista="meio_pag" data-lista-txt="Novo meio de pagamento">' + opt(AGDR.listaValores ? AGDR.listaValores('meio_pag', PAG) : PAG, D.meio_pag) + '<option value="__novo__">+ Criar novo meio de pagamento…</option></select>'),
      ent ? '' : fld('origem', 'Local de carga (o seu armazém)', inp('origem', 'text', ' placeholder="ex.: armazém da exploração"')),
      ent ? '' : fld('destino', 'Local de descarga (armazém do comprador)', inp('destino')),
      ent ? '' : fld('matricula', 'Matrícula da viatura', inp('matricula', 'text', ' maxlength="12"')),
      '<label class="full">Notas<textarea name="notas" rows="2">' + esc(D.notas || '') + '</textarea></label>',
    ].join('');
    const linhasP = guiasHTML(ent) + '<div class="full"><div class="dl-tab' + (ent ? '' : ' saida') + '"><div class="dl-cab"><span>' + (ent ? 'Produto' : 'Produto ou fruta') + '</span><span>Qtd.</span><span>Un.</span><span>Preço s/ IVA</span><span>Desc. %</span><span>IVA %</span><span>Total s/ IVA</span><span>Total c/ IVA</span><span>Lote</span><span>' + (ent ? 'Validade' : 'Subparcela') + '</span><span></span></div>'
      + D.linhas.map((l, i) => linhaP(l, i, ent)).join('') + '</div><div class="row" style="margin-top:6px"><button type="button" class="b s" data-act="doc-add" data-t="linhas">' + I('mais', 16) + 'Produto</button>' + (D.linhas.length > 1 ? '<span class="mut" style="font-size:13px">' + nP + ' linhas</span>' : '') + '</div></div>';
    const linhasS = '<div class="full"><div class="dl-tab serv"><div class="dl-cab"><span>Categoria</span><span>Descrição</span><span>Qtd.</span><span>Un.</span><span>Valor s/ IVA</span><span>IVA %</span><span>Valor c/ IVA</span><span>Subparcelas</span><span>Início</span><span>Fim</span><span></span></div>'
      + D.servicos.map((s, i) => linhaS(s, i)).join('') + '</div><div class="row" style="margin-top:6px"><button type="button" class="b s" data-act="doc-add" data-t="servicos">' + I('mais', 16) + 'Serviço</button><span class="mut" style="font-size:13px">' + (ent ? 'Os serviços entram nos custos (por subparcela, se as indicar); escolha «Investimento: equipamento» para um trator, um pulverizador ou outra máquina, que entra nos investimentos e é amortizado (10 anos por omissão).' : 'Os serviços prestados entram nas outras receitas.') + '</span></div></div>';
    const anexos = '<div class="full"><div class="anx" style="margin:6px 0">' + anx.map((a) => '<a href="#" data-act="anx-abrir" data-id="' + esc(a.id) + '"><span class="fi">' + I('ficheiros', 30) + '</span>' + esc(a.nome || 'anexo') + '</a>').join('') + PEND.map((f, i) => '<span class="anx-p"><span class="fi">' + I('fatura', 30) + '</span>' + esc(f.name) + ' <i class="mut">(a juntar ao guardar)</i> <button type="button" class="b s" data-act="doc-pend-rm" data-i="' + i + '">Retirar</button></span>').join('') + (!anx.length && !PEND.length ? '<span class="mut" style="font-size:13px">Sem anexos. A fatura que ler fica aqui.</span>' : '') + '</div><label class="b s" style="cursor:pointer">' + I('ficheiros', 16) + 'Juntar ficheiro<input type="file" id="doc-anx" multiple hidden></label></div>';
    $('#dlg').innerHTML = '<form method="dialog" id="fdoc"><header><h2 id="dlgt">' + (D.id ? 'Documento ' : 'Novo documento ') + (ent ? 'de compra (entrada)' : 'de venda (saída)') + '</h2>'
      + (D.id ? '' : '<div class="chips"><button type="button" class="chip' + (ent ? ' on' : '') + '" data-act="doc-mov" data-v="Entrada">Compra</button><button type="button" class="chip' + (!ent ? ' on' : '') + '" data-act="doc-mov" data-v="Saída">Venda</button></div>')
      + '<button type="button" class="b x" data-act="fechar" aria-label="Fechar" title="Fechar">×</button></header>'
      + '<div class="fat-drop" id="fat-drop">' + I('ler', 34) + '<div class="fat-t"><b>Ler a fatura automaticamente</b><span id="fat-est" class="mut">' + estadoTxt() + '</span></div><label class="b p s" style="cursor:pointer">PDF ou fotografia<input type="file" id="fat-file" accept="application/pdf,image/*" hidden></label><label class="b s fat-cam" style="cursor:pointer">Fotografar<input type="file" id="fat-cam" accept="image/*" capture="environment" hidden></label><button type="button" class="b s" data-act="fat-qr">' + I('ler', 16) + 'Ler o código QR</button></div>'
      + '<nav class="abas" role="tablist">' + abas.map(([k, t, ic, n]) => '<button type="button" role="tab" data-act="aba" data-aba="' + k + '" class="' + (k === ABA ? 'on' : '') + '">' + I(ic, 22) + '<span>' + esc(t) + '</span><i class="aba-n">' + n + '</i></button>').join('') + '</nav>'
      + '<div class="body">' + '<div class="aba-p" data-aba="doc"' + (ABA === 'doc' ? '' : ' hidden') + '>' + cab + '</div><div class="aba-p" data-aba="prod"' + (ABA === 'prod' ? '' : ' hidden') + '>' + linhasP + '</div><div class="aba-p" data-aba="serv"' + (ABA === 'serv' ? '' : ' hidden') + '>' + linhasS + '</div><div class="aba-p" data-aba="anx"' + (ABA === 'anx' ? '' : ' hidden') + '>' + anexos + '</div></div>'
      + '<div class="doc-tot" id="doc-tot">' + totaisHTML() + '</div>'
      + '<datalist id="doc-dl-prod">' + (ent ? [] : frutas().map((f) => '<option value="' + esc(f) + '" label="Fruta">')).join('') + L('prod').sort((a, b) => String(a.nome).localeCompare(String(b.nome), 'pt')).map((p) => '<option value="' + esc(p.nome) + '" label="' + esc([p.tipo, p.unidade].filter(Boolean).join(' · ')) + '">').join('') + '</datalist>'
      + '<footer>' + (D.id ? '<button type="button" class="b d" data-act="doc-del">Apagar</button>' : '') + (AG.swExp ? AG.swExp(D) : '') + '<button type="button" class="b" data-act="fechar">Cancelar</button><button type="submit" class="b" data-novo="1">Guardar e novo</button><button type="submit" class="b p">Guardar</button></footer></form>';
  }
  const estadoTxt = () => (LIDA && LIDA.camara ? 'Código QR lido com a câmara. Confirme os campos a amarelo e indique os produtos antes de guardar.' : LIDA ? 'Lido de «' + esc(LIDA.ficheiro) + '» (' + esc(LIDA.fonte) + '). Confirme os campos a amarelo antes de guardar.' : 'Escolha a fatura em PDF ou tire uma fotografia: o AgroDR lê o código QR e as linhas e preenche o documento. A fatura fica anexada.');
  function linhaP(l, i, ent) {
    const P = l.p && ST.data.prod.get(l.p);
    const sub = L('sub').sort((a, b) => a.nome.localeCompare(b.nome, 'pt'));
    return '<div class="dl-l' + (l._lida ? ' lida' : '') + '" data-t="linhas" data-i="' + i + '">'
      + '<input data-k="produto" list="doc-dl-prod" value="' + esc(l.produto || (P && P.nome) || '') + '" placeholder="' + (ent ? 'Produto' : 'Fruta ou produto') + '" autocomplete="off">'
      + '<input data-k="quantidade" type="number" step="any" value="' + esc(l.quantidade) + '">'
      + '<select data-k="unidade" data-lista="unidade" data-lista-txt="Nova unidade">' + (AGDR.optsLista ? AGDR.optsLista('unidade', UNS, l.unidade || (P && P.unidade) || (ent ? '' : 'kg'), '+ Criar nova unidade…') : opt(UNS, l.unidade || (P && P.unidade) || (ent ? '' : 'kg'))) + '</select>'
      + '<input data-k="preco" type="number" step="any" value="' + esc(l.preco) + '">'
      + '<input data-k="desconto" type="number" step="any" value="' + esc(l.desconto) + '">'
      + '<input data-k="iva" type="number" step="any" value="' + esc(l.iva) + '">'
      + '<input data-k="valor" type="number" step="any" value="' + esc(l.valor) + '">'
      + '<input data-k="valor_iva" type="number" step="any" value="' + esc(l.valor_iva) + '">'
      + '<input data-k="lote" value="' + esc(l.lote || '') + '">'
      + (ent ? '<input data-k="validade" type="date" value="' + esc(l.validade || '') + '">' : '<select data-k="sub"><option value=""></option>' + sub.map((s) => '<option value="' + esc(s.id) + '"' + (l.sub === s.id ? ' selected' : '') + '>' + esc(s.nome) + '</option>').join('') + '</select>')
      + '<button type="button" class="b s d" data-act="doc-rm" data-t="linhas" data-i="' + i + '" title="Retirar a linha">×</button>'
      + '<div class="dl-info">' + infoLinha(l, ent) + '</div></div>';
  }
  function infoLinha(l, ent) {
    const P = l.p && ST.data.prod.get(l.p);
    const partes = [];
    if (l.desc_fat && (!P || F.norm(l.desc_fat) !== F.norm(P.nome))) partes.push('Na fatura: «' + esc(l.desc_fat) + '»');
    if (P) {
      const st = C.stock(AG.S())[P.id];
      partes.push('<span class="pill ok">' + esc(P.tipo || 'Produto') + '</span> stock ' + nf(st ? st.stock : 0) + ' ' + esc(P.unidade || ''));
      const qs = paraUnidade(l.quantidade, l.unidade, P, l.desc_fat || l.produto);
      if (N(l.quantidade) && l.unidade && P.unidade && l.unidade !== P.unidade) partes.push(embDe(P, l.desc_fat || l.produto) || /^(g|kg|ton|mL|L)$/.test(l.unidade) ? '= ' + nf(qs) + ' ' + esc(P.unidade) + ' no stock' : '<span class="wrn">indique a quantidade por embalagem na ficha para converter em ' + esc(P.unidade) + '</span>');
      const ult = L('compra').filter((c) => c.prod === P.id && N(c.q) > 0 && c.doc_id !== (D && D.id)).sort((a, b) => String(b.data).localeCompare(String(a.data)))[0];
      if (ult && ent) { const pu = N(ult.valor) / N(ult.q), agora = N(l.valor) / Math.max(1e-9, qs); partes.push('última compra ' + eur2(pu) + '/' + esc(P.unidade || 'un') + (N(l.valor) && qs && Math.abs(agora / pu - 1) > 0.1 ? ' <span class="wrn">(' + (agora > pu ? '+' : '') + nf((agora / pu - 1) * 100, 0) + '%)</span>' : '')); }
    } else if (l.produto && ent) {
      const sif = AG.SIF && AG.SIF.estado === 'pronto' ? F.casar(l.produto, AG.SIF.produtos.map((x) => ({ id: x.k, nome: x.n }))) : null;
      partes.push('<span class="pill av">Produto novo</span> será criada a ficha como <select data-k="novo_tipo">' + opt(TIPOS_NOVO, l.novo_tipo || (sif ? 'Fitossanitário' : /\d+-\d+-\d+|adubo|fertiliz|nitrato|sulfato de am|ureia|superfosf/i.test(l.produto) ? 'Fertilizante' : /gas[óo]leo|gasolina|combust/i.test(l.produto) ? 'Combustível' : /palote|caixa|embalag|saco/i.test(l.produto) ? 'Embalagem' : 'Outro')).replace('<option value=""></option>', '') + '</select>' + (sif ? ' com a ficha do SIFITO (' + esc(sif.nome) + ')' : ''));
    } else if (!ent && l.produto) partes.push('<span class="pill ok">Fruta</span> entra nas vendas' + (l.unidade && l.unidade !== 'kg' ? ' (' + nf(kgDe(l)) + ' kg)' : ''));
    return partes.join(' · ');
  }
  function linhaS(s, i) {
    const sel = new Set(s.subs || []);
    return '<div class="dl-l' + (s._lida ? ' lida' : '') + '" data-t="servicos" data-i="' + i + '">'
      + '<select data-k="cat">' + opt(CAT_S, s.cat || 'Serviços').replace('<option value=""></option>', '') + '</select>'
      + '<input data-k="desc" value="' + esc(s.desc || '') + '" placeholder="Descrição">'
      + '<input data-k="quantidade" type="number" step="any" value="' + esc(s.quantidade) + '">'
      + '<select data-k="unidade" data-lista="unidade_serv" data-lista-txt="Nova unidade">' + (AGDR.optsLista ? AGDR.optsLista('unidade_serv', UNS_S, s.unidade, '+ Criar nova unidade…') : opt(UNS_S, s.unidade)) + '</select>'
      + '<input data-k="valor" type="number" step="any" value="' + esc(s.valor) + '">'
      + '<input data-k="iva" type="number" step="any" value="' + esc(s.iva == null ? 23 : s.iva) + '">'
      + '<input data-k="valor_iva" type="number" step="any" value="' + esc(s.valor_iva) + '">'
      + '<details class="dl-subs"><summary>' + (sel.size ? sel.size + ' subparcelas' : 'Geral') + '</summary><div>' + L('sub').sort((a, b) => a.nome.localeCompare(b.nome, 'pt')).map((x) => '<label><input type="checkbox" data-sub="' + esc(x.id) + '"' + (sel.has(x.id) ? ' checked' : '') + '>' + esc(x.nome) + '</label>').join('') + '</div></details>'
      + '<input data-k="data_ini" type="date" value="' + esc(s.data_ini || '') + '">'
      + '<input data-k="data_fim" type="date" value="' + esc(s.data_fim || '') + '">'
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
    return '<span>Base s/ IVA <b>' + eur2(t.base) + '</b></span><span>IVA <b>' + eur2(t.iva) + '</b></span><span>Total <b>' + eur2(t.total) + '</b></span>' + chk;
  }
  // DOM → D (sem redesenhar)
  function lerDOM() {
    const f = $('#fdoc'); if (!f || !D) return;
    f.querySelectorAll('[name]').forEach((e) => { D[e.name] = e.value.trim ? e.value.trim() : e.value; });
    f.querySelectorAll('.dl-l').forEach((r) => {
      const arr = D[r.dataset.t]; const o = arr && arr[Number(r.dataset.i)]; if (!o) return;
      r.querySelectorAll('[data-k]').forEach((e) => { const k = e.dataset.k; o[k] = e.type === 'number' ? (e.value === '' ? '' : Number(e.value)) : e.value; });
      if (r.dataset.t === 'servicos') o.subs = [...r.querySelectorAll('input[data-sub]:checked')].map((x) => x.dataset.sub);
    });
  }
  function recalcLinha(r, campo) {
    const g = (k) => r.querySelector('[data-k="' + k + '"]'); const v = (k) => N((g(k) || {}).value);
    const s = (k, x) => { const e = g(k); if (e && document.activeElement !== e) e.value = Number.isFinite(x) ? String(Math.round(x * (k === 'preco' ? 10000 : 100)) / (k === 'preco' ? 10000 : 100)) : ''; };
    const serv = r.dataset.t === 'servicos';
    const q = serv ? (v('quantidade') || 1) : v('quantidade'), d = serv ? 0 : v('desconto'), iva = v('iva');
    if (campo === 'valor') { if (!serv && q) s('preco', v('valor') / (q * (1 - d / 100))); s('valor_iva', v('valor') * (1 + iva / 100)); }
    else if (campo === 'valor_iva') { const b = v('valor_iva') / (1 + iva / 100); s('valor', b); if (!serv && q) s('preco', b / (q * (1 - d / 100))); }
    else if (serv) { if (campo === 'iva') s('valor_iva', v('valor') * (1 + iva / 100)); }
    else if (['quantidade', 'preco', 'desconto', 'iva'].includes(campo)) { if (g('preco').value !== '') { const b = q * v('preco') * (1 - d / 100); s('valor', b); s('valor_iva', b * (1 + iva / 100)); } else if (campo === 'iva') s('valor_iva', v('valor') * (1 + iva / 100)); }
  }
  AG.ON.input.push((e) => {
    if (!e.closest || !e.closest('#fdoc')) return false;
    const r = e.closest('.dl-l');
    if (r && e.dataset.k && e.type === 'number') recalcLinha(r, e.dataset.k);
    lerDOM(); const t = $('#doc-tot'); if (t) t.innerHTML = totaisHTML();
    return true;
  });
  AG.ON.change.push((e) => {
    if (!e.closest || !e.closest('#fdoc')) return false;
    if (e.id === 'fat-file' || e.id === 'fat-cam') { const f = e.files[0]; e.value = ''; if (f) lerFatura(f); return true; }
    if (e.id === 'doc-anx') { lerDOM(); PEND.push(...e.files); e.value = ''; desenhar(); return true; }
    lerDOM();
    const r = e.closest('.dl-l');
    if (r && e.dataset.k === 'produto') {
      const l = D[r.dataset.t][Number(r.dataset.i)]; const P = L('prod').find((p) => F.norm(p.nome) === F.norm(e.value)) || (D.mov === 'Entrada' ? null : null);
      l.p = P ? P.id : ''; if (P && !l.unidade) l.unidade = P.unidade || '';
      if (P && l.preco === '' && N(P.preco_ref) && D.mov === 'Entrada') l.preco = N(P.preco_ref);
      desenhar(); const nr = document.querySelector('#fdoc .dl-l[data-t="linhas"][data-i="' + r.dataset.i + '"] [data-k="quantidade"]'); if (nr && !nr.value) nr.focus(); return true;
    }
    if (r && (e.dataset.k === 'unidade' || e.dataset.sub)) { if (e.dataset.sub) { const s = r.querySelector('summary'); const n = r.querySelectorAll('input[data-sub]:checked').length; if (s) s.textContent = n ? n + ' subparcelas' : 'Geral'; } else { const inf = r.querySelector('.dl-info'); if (inf) inf.innerHTML = infoLinha(D.linhas[Number(r.dataset.i)], D.mov === 'Entrada'); } return true; }
    if (e.name === 'entidade') { const x = entPorNome(e.value); if (x && x.nif && !D.nif) { D.nif = x.nif; const n = $('#fdoc [name="nif"]'); if (n) n.value = x.nif; } return true; }
    if (e.name === 'nif') { const x = entPorNif(e.value); if (x && !D.entidade) { D.entidade = x.nome; const n = $('#fdoc [name="entidade"]'); if (n) n.value = x.nome; } return true; }
    if (e.name === 'tipo_doc') { if (/recibo|simplificada/i.test(e.value) && D.pago !== 'Sim') { D.pago = 'Sim'; const n = $('#fdoc [name="pago"]'); if (n) n.value = 'Sim'; } if (/nota de cr/i.test(e.value)) { D.tipo_mov = 'Nota de crédito'; const n = $('#fdoc [name="tipo_mov"]'); if (n) n.value = 'Nota de crédito'; } return true; }
    return true;
  });
  AG.ACTS['doc-add'] = (b) => { lerDOM(); D[b.dataset.t].push(b.dataset.t === 'linhas' ? linhaVazia() : { cat: 'Serviços', desc: '', quantidade: 1, unidade: 'un', valor: '', iva: 23, valor_iva: '', subs: [] }); ABA = b.dataset.t === 'linhas' ? 'prod' : 'serv'; desenhar(); const rs = document.querySelectorAll('#fdoc .dl-l[data-t="' + b.dataset.t + '"]'); const u = rs[rs.length - 1]; if (u) { const x = u.querySelector('input'); if (x) x.focus(); } };
  AG.ACTS['doc-rm'] = (b) => { lerDOM(); D[b.dataset.t].splice(Number(b.dataset.i), 1); desenhar(); };
  AG.ACTS['doc-mov'] = (b) => { lerDOM(); D.mov = b.dataset.v; D.tipo_mov = MOV[D.mov][0]; desenhar(); };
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
    try { r = await F.ler(file, (t) => estado(t)); } catch (e) { aLer = false; estado('Não consegui ler a fatura: ' + (e.message || e) + '. Preencha à mão; o ficheiro fica anexado.', 'neg'); desenhar(); return; }
    aLer = false;
    if (!$('#fdoc')) return;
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
  function aplicar(r, nome) {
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
      const iva = l.iva != null ? l.iva : ivaUnico != null ? ivaUnico : 23;
      const base = { quantidade: l.quantidade, preco: l.preco, desconto: l.desconto || '', iva, valor: l.valor, valor_iva: r2(l.valor * (1 + iva / 100)), _lida: true };
      const m = D.mov === 'Entrada' ? casarProd(l.desc) : (frutas().find((f) => F.norm(l.desc).includes(F.norm(f))) ? null : casarProd(l.desc));
      if (!m && SERV_RX.test(l.desc) && D.mov === 'Entrada') { servs.push({ cat: /m[ãa]o[- ]de[- ]obra/i.test(l.desc) ? 'Mão de obra' : /aluguer|m[áa]quina|trator/i.test(l.desc) ? 'Equipamentos' : 'Serviços', desc: l.desc, quantidade: l.quantidade, unidade: F.unidade(l.unidade) || l.unidade || 'un', subs: [], ...base }); return; }
      const P = m && ST.data.prod.get(m.id);
      const fr = D.mov === 'Saída' && !P ? frutas().find((f) => F.norm(l.desc).includes(F.norm(f))) : '';
      novas.push({ ...linhaVazia(), ...base, produto: P ? P.nome : fr || l.desc, p: P ? P.id : '', desc_fat: l.desc, unidade: l.unidade || (P && P.unidade) || '', lote: l.lote || '', validade: l.validade || '' });
    });
    // sem linhas legíveis: uma linha por taxa de IVA do código QR, para escolher o produto
    if (!novas.length && !servs.length && q && q.taxas.length) q.taxas.forEach((t) => novas.push({ ...linhaVazia(), produto: '', quantidade: 1, preco: t.base, iva: t.taxa, valor: t.base, valor_iva: r2(t.base + t.iva), _lida: true }));
    const vazia = (l) => !l.produto && !N(l.valor) && !N(l.quantidade);
    if (novas.length) D.linhas = [...D.linhas.filter((l) => !vazia(l)), ...novas];
    if (servs.length) D.servicos = [...D.servicos.filter((s) => s.desc || N(s.valor)), ...servs];
    if (!D.linhas.length) D.linhas.push(linhaVazia());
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
      const m = F.casar(nome, AG.SIF.produtos.map((x) => ({ id: x.k, nome: x.n })));
      if (m && m.sc >= 0.8) { const id = await AG.sifAdicionar(m.id, true); if (id) return id; }
    }
    const e = F.embalagem(nome);
    const un = e ? e.un : /^(L|kg|g|mL|un|ton)$/.test(l.unidade) ? (l.unidade === 'g' ? 'kg' : l.unidade === 'mL' ? 'L' : l.unidade) : 'un';
    const o = { nome, tipo, unidade: un, catalogos: [], fonte: 'Fatura' };
    if (e && /^(un|emb|cx)$/.test(l.unidade || 'un')) o.emb_q = e.q;
    return gravar('prod', o);
  }
  async function guardarDoc() {
    lerDOM();
    const ent = D.mov === 'Entrada';
    const id = D.id || uid();
    // entidade (fornecedor ou cliente): procura pelo NIF e pelo nome; cria se não existir
    let E = entPorNif(D.nif) || entPorNome(D.entidade);
    if (!E && (D.entidade || '').trim()) { const eid = await gravar('ent', { nome: D.entidade.trim(), nif: String(D.nif || '').replace(/\s/g, ''), tipo: ent ? 'Fornecedor' : 'Cliente', notas: 'Criado ao registar o documento ' + (D.codigo || '') }); E = ST.data.ent.get(eid); }
    else if (E && D.nif && !E.nif) await gravar('ent', { ...E, nif: String(D.nif).replace(/\s/g, '') });
    // linhas de produtos
    const linhas = [];
    for (const l0 of D.linhas) {
      const l = { ...l0 }; delete l._lida;
      if (!String(l.produto || '').trim() && !N(l.valor) && !N(l.quantidade)) continue;
      let P = l.p && ST.data.prod.get(l.p);
      if (P && F.norm(P.nome) !== F.norm(l.produto) && l.produto) P = null;
      if (!P && l.produto) { const ex = L('prod').find((p) => F.norm(p.nome) === F.norm(l.produto)); if (ex) P = ex; }
      const fruta = !ent && !P;
      if (!P && ent && l.produto) { const pid = await criarProduto(l); P = ST.data.prod.get(pid); }
      if (P) {
        l.p = P.id; l.produto = P.nome; delete l.novo_tipo;
        l.q_stock = r4(paraUnidade(l.quantidade, l.unidade, P, l.desc_fat || l.produto));
        // aprende o nome usado nesta fatura
        if (l.desc_fat && F.norm(l.desc_fat) !== F.norm(P.nome) && !(P.nomes_fat || []).some((x) => F.norm(x) === F.norm(l.desc_fat))) await gravar('prod', { ...P, nomes_fat: [...(P.nomes_fat || []), l.desc_fat] });
        if (ent && /^(Compra)$/.test(D.tipo_mov || 'Compra') && N(l.valor) > 0 && l.q_stock > 0 && !N(P.preco_ref)) await gravar('prod', { ...ST.data.prod.get(P.id), preco_ref: r4(N(l.valor) / l.q_stock) });
      } else { l.p = ''; if (fruta) l.fruta = l.produto; }
      linhas.push(l);
    }
    const servicos = D.servicos.filter((s) => s.desc || N(s.valor)).map((s) => { const o = { ...s }; delete o._lida; return o; });
    const t = (() => { const ls = [...linhas, ...servicos]; const base = r2(ls.reduce((x, l) => x + N(l.valor), 0)), tot = r2(ls.reduce((x, l) => x + (l.valor_iva !== '' && l.valor_iva != null ? N(l.valor_iva) : N(l.valor) * (1 + N(l.iva) / 100)), 0)); return { base, total: tot }; })();
    const doc = { ...D, id, entidade: (E && E.nome) || D.entidade || '', ent: E ? E.id : '', nif: String(D.nif || '').replace(/\s/g, ''), linhas, servicos, valor: t.base, valor_iva: t.total, iva_total: r2(t.total - t.base), ger: 1 };
    if (LIDA) doc.lido = { ficheiro: LIDA.ficheiro, fonte: LIDA.fonte, total_fatura: LIDA.total, em: new Date().toISOString() };
    delete doc._col;
    emCurso.add(id);
    try { await gravar('doc', doc); await sincronizar(doc); } finally { emCurso.delete(id); }
    for (const f of PEND) { try { await AGDR.ANX.adicionar(f, 'doc', id, 'Custos'); } catch (e) { toast('Não consegui anexar ' + f.name + '.'); } }
    PEND = [];
    return doc;
  }
  AG.ON.submit.fdoc = async (f, ev) => {
    lerDOM();
    const sw = f && f.querySelector('#sw-exp'); if (sw) D.exportavel = sw.checked ? 'Sim' : 'Não';
    if (!D.data) { toast('Indique a data do documento.'); return; }
    const novo = ev && ev.submitter && ev.submitter.dataset.novo;
    if (AG.antesRepetido && !(await AG.antesRepetido('doc', D))) return;
    const doc = await guardarDoc();
    $('#dlg').close();
    const n = doc.linhas.length + doc.servicos.length;
    toast('Documento ' + (doc.codigo || '') + ' guardado: ' + n + ' linha' + (n === 1 ? '' : 's') + ', ' + eur2(doc.valor_iva) + ' com IVA.');
    render();
    if (novo) abrirDoc(novoDoc(doc.mov, { entidade: doc.entidade, nif: doc.nif, tipo_doc: doc.tipo_doc, tipo_mov: doc.tipo_mov }));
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
    let cur = null; const poe = (x) => { if (cur && cur.iva !== undefined && cur.iva !== '' && cur.iva !== null && x[1].iva == null) x[1].iva = N(cur.iva); out.push(x); };
    (doc.linhas || []).forEach((l, i) => {
      cur = l;
      if (ent) {
        if (!/^(Compra|Nota de crédito)$/.test(tm) || !l.p) return; // os outros movimentos contam no stock pelo próprio documento
        poe(['compra', { id: pre.c + i, data: l.data_rec || doc.data, prod: l.p, q: sinal * N(l.q_stock != null && l.q_stock !== '' ? l.q_stock : l.quantidade), valor: r2(sinal * N(l.valor)), fornecedor: doc.entidade || '', doc: doc.codigo || '', lote: l.lote || '', validade: l.validade || '', pago: doc.pago || 'Não', doc_id: doc.id }]);
      } else {
        if (!/^(Venda|Venda \(Indústria\)|Revenda|Nota de crédito)$/.test(tm)) return;
        if (l.p) { const P = ST.data.prod.get(l.p); poe(['receita', { id: doc.id + '-r' + i, data: doc.data, desc: 'Venda de ' + ((P && P.nome) || l.produto || 'produto') + (doc.codigo ? ' (' + doc.codigo + ')' : ''), tipo: 'Venda de material', valor: r2(sinal * N(l.valor)), subs: [], pago: doc.pago || 'Não', doc_id: doc.id }]); }
        else if (C.ehGuia && C.ehGuia(doc)) return; // a guia de remessa só leva a fruta para o comprador: a venda nasce da fatura
        else if (l.fruta || l.produto) poe(['venda', { id: pre.v + i, guia: l.guia || '', guia_l: l.guia ? l.guia_l : '', data: doc.data, doc: doc.codigo || '', cliente: doc.entidade || '', fruta: l.fruta || l.produto, kg: r4(sinal * kgDe(l)), valor: r2(sinal * N(l.valor)), lote: l.lote || '', sub: l.sub || '', pago: doc.pago || 'Não', tipo_venda: tm, doc_id: doc.id }]);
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
    for (const [col, o] of quer) { const ex = ST.data[col].get(o.id); if (ex && igual(ex, o)) continue; await gravar(col, { ...(ex || {}), ...o }); }
  }
  AGDR.docLigados = ligados;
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
    const ds0 = todos.filter((d) => (!FL.mov || d.mov === FL.mov) && (!FL.pago || (FL.pago === 'nao' ? d.pago !== 'Sim' : d.pago === 'Sim')) && (!q || F.norm([d.codigo, d.entidade, d.nif, ...(d.linhas || []).map((l) => l.produto)].join(' ')).includes(q))).sort((a, b) => String(b.data).localeCompare(String(a.data)) || String(b.codigo).localeCompare(String(a.codigo)));
    const ds = window.AGF ? AGF.aplicar('doc', ds0, DD) : ds0;
    const soma = (xs, k) => xs.reduce((t, d) => t + (ehNC(d) ? -1 : 1) * Math.abs(N(d[k] != null && d[k] !== '' ? d[k] : d.valor)), 0);
    const ent = todos.filter((d) => d.mov === 'Entrada'), sai = todos.filter((d) => d.mov === 'Saída');
    const porPagar = ent.filter((d) => d.pago !== 'Sim'), porReceber = sai.filter((d) => d.pago !== 'Sim');
    const nAnx = (d) => AGDR.ANX.de('doc', d.id).length;
    const linha = (d) => { const ls = d.linhas || []; const itens = ls.map((l) => l.produto).filter(Boolean); const tot = N(d.valor_iva) || N(d.valor); return '<tr><td class="d">' + dt(d.data) + '</td><td><b>' + esc(d.codigo || '—') + '</b><br><span class="mut" style="font-size:12px">' + esc(d.tipo_doc || (d.mov === 'Entrada' ? 'Documento de entrada' : 'Documento de saída')) + '</span></td><td>' + esc(d.entidade || '') + (d.nif ? '<br><span class="mut" style="font-size:12px">NIF ' + esc(d.nif) + '</span>' : '') + '</td><td><span class="pill ' + (d.mov === 'Entrada' ? 'av' : 'ok') + '">' + esc(d.tipo_mov || d.mov || '') + '</span></td><td>' + esc(itens.slice(0, 3).join(', ')) + (itens.length > 3 ? ' <span class="mut">+' + (itens.length - 3) + '</span>' : '') + ((d.servicos || []).length ? '<br><span class="mut" style="font-size:12px">' + d.servicos.length + ' serviço(s)</span>' : '') + '</td><td class="n">' + eur2(N(d.valor)) + '</td><td class="n">' + eur2(tot) + '</td><td>' + (d.pago === 'Sim' ? '<span class="pill ok">' + (d.mov === 'Entrada' ? 'Pago' : 'Recebido') + '</span>' : '<span class="pill no">' + (d.mov === 'Entrada' ? 'Por pagar' : 'Por receber') + '</span>' + (d.data_venc ? '<br><span class="' + (d.data_venc < hoje() ? 'neg' : 'mut') + '" style="font-size:12px">até ' + dt(d.data_venc) + '</span>' : '')) + '</td><td class="n">' + (nAnx(d) ? I('ficheiros', 16) + nAnx(d) : '') + ' <button class="b s" data-act="doc-abrir" data-id="' + esc(d.id) + '">Abrir</button></td></tr>'; };
    return { t: 'Faturas e documentos', s: ent.length + ' de compra e ' + sai.length + ' de venda ' + C.label(y) + ' · cada documento guarda vários produtos e serviços e a fatura anexada',
      ctl: AG.campSelect() + ' <label class="b" style="cursor:pointer">' + I('ler', 18) + 'Ler fatura<input type="file" id="doc-ler-f" accept="application/pdf,image/*" hidden></label> <button class="b" data-act="doc-qr">Ler código QR</button> <button class="b" data-act="doc-novo" data-mov="Saída">+ Venda</button> <button class="b p" data-act="doc-novo" data-mov="Entrada">+ Compra</button>',
      h: '<div class="kpis">' + AG.kpi('Compras', eur2(soma(ent, 'valor')), 'sem IVA · ' + ent.length + ' documentos') + AG.kpi('Vendas', eur2(soma(sai, 'valor')), 'sem IVA · ' + sai.length + ' documentos') + AG.kpi('Por pagar', eur2(soma(porPagar, 'valor_iva')), porPagar.length + ' faturas de fornecedores') + AG.kpi('Por receber', eur2(soma(porReceber, 'valor_iva')), porReceber.length + ' faturas a clientes') + '</div>'
        + '<div class="card"><div class="row" style="margin-bottom:12px"><div class="chips">' + [['', 'Todos'], ['Entrada', 'Compras'], ['Saída', 'Vendas']].map(([v, t]) => '<button class="chip ' + (FL.mov === v ? 'on' : '') + '" data-act="doc-f" data-k="mov" data-v="' + v + '">' + t + '</button>').join('') + '</div><div class="chips">' + [['', 'Todos'], ['nao', 'Por pagar/receber'], ['sim', 'Pagos']].map(([v, t]) => '<button class="chip ' + (FL.pago === v ? 'on' : '') + '" data-act="doc-f" data-k="pago" data-v="' + v + '">' + t + '</button>').join('') + '</div><input id="doc-q" type="search" placeholder="Procurar por n.º, entidade, NIF ou produto" value="' + esc(FL.q) + '" style="flex:1;min-width:200px"></div>'
        + (window.AGF ? AGF.barra('doc', ds0, DD, { semTexto: 1, total: ds.length + ' de ' + todos.length + ' documentos' }) : '')
        + (ds.length ? '<div class="scroll"><table class="stack"><thead><tr><th>Data</th><th>Documento</th><th>Entidade</th><th>Movimento</th><th>Produtos e serviços</th><th class="n">Base</th><th class="n">Total</th><th>Pagamento</th><th></th></tr></thead><tbody>' + ds.map(linha).join('') + '</tbody></table></div>'
          : AG.vazio('Sem documentos' + (FL.mov || FL.pago || FL.q ? ' com este filtro' : ' neste período'), 'Registe uma fatura de compra com vários produtos de uma vez, ou use «Ler fatura» para a preencher a partir do PDF ou de uma fotografia.')) + '</div>' };
  };
  AG.ACTS['doc-f'] = (b) => { FL[b.dataset.k] = b.dataset.v; render(); };
  AG.ON.input.push((e) => { if (e.id !== 'doc-q') return false; FL.q = e.value; clearTimeout(FL.t); FL.t = setTimeout(() => { const pos = e.selectionStart; render(); const n = $('#doc-q'); if (n) { n.focus(); try { n.setSelectionRange(pos, pos); } catch (x) {} } }, 300); return true; });
})(typeof C !== 'undefined' ? C : null);
