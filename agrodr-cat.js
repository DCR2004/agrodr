// AgroDR — Catálogos de produtos (Definições › Catálogos) e mais completos:
//  Fitossanitários (os seus e todo o catálogo SIFITO da DGAV), Fertilizantes, Auxiliares, Armadilhas,
//  Plantas, Sementes e Outros. Ficha do produto com separadores: Produto · Autorização (SIFITO) ·
//  Composição (todos os nutrientes, ácidos orgânicos, baixo teor de cloro) · Doses recomendadas ·
//  Stock e preço (embalagem, últimas compras) · Nomes nas faturas (para a leitura automática) · Anexos.
//  Importação do catálogo extraído do sistema anterior e de ficheiros CSV, exportação em CSV.
(function (C) {
  const AG = window.AG, AGDR = window.AGDR;
  if (!AG || !AGDR || !C) return;
  const { L, esc, $, N, toast, ST, gravar, render, ls } = AG;
  const I = (k, s) => (AGDR.ICON ? AGDR.ICON(k, s || 20) : '');
  const nf = (v, d) => (v === '' || v == null || !Number.isFinite(Number(v)) ? '' : INTL.loc(Number(v), 0, d == null ? 3 : d));

  const CATS = [
    { k: 'fito', t: 'Fitossanitários', um: 'fitossanitário', ic: 'fitossanidade', tipo: 'Fitossanitário' },
    { k: 'fert', t: 'Fertilizantes', um: 'fertilizante', ic: 'fertilizacao', tipo: 'Fertilizante' },
    { k: 'aux', t: 'Auxiliares', um: 'auxiliar', ic: 'biologico', tipo: 'Auxiliar' },
    { k: 'arm', t: 'Armadilhas', um: 'armadilha', ic: 'armadilha', tipo: 'Armadilha' },
    { k: 'planta', t: 'Plantas', um: 'planta', ic: 'planta', tipo: 'Planta' },
    { k: 'semente', t: 'Sementes', um: 'semente', ic: 'semente', tipo: 'Semente' },
    { k: 'outro', t: 'Outros', um: 'outro produto', ic: 'caixa', tipo: 'Outro' },
  ];
  const TIPO_CAT = { 'Fitossanitário': 'fito', Fertilizante: 'fert', Auxiliar: 'aux', Armadilha: 'arm', Planta: 'planta', 'Semente/planta': 'planta', Semente: 'semente' };
  const catDe = (p) => TIPO_CAT[(p || {}).tipo] || 'outro';
  const OUTROS = ['Combustível', 'Lubrificante', 'Embalagem', 'Material de rega', 'Peças e acessórios', 'Equipamento de proteção', 'Material de poda e colheita', 'Material de escritório', 'Outro'];
  const SUB = {
    fito: ['Acaricida', 'Adjuvante', 'Bactericida', 'Bioestimulante', 'Desinfetante do solo', 'Feromona', 'Fungicida', 'Herbicida', 'Inseticida', 'Inseticida / Acaricida', 'Moluscicida', 'Nematodicida', 'Regulador de crescimento', 'Repelente', 'Rodenticida', 'Outro'],
    fert: ['Aminoácidos', 'Azotado', 'Bioativador', 'Bioestimulante', 'Biofertilizante', 'Catalisador de solo', 'Condicionador de solos', 'Corretivo', 'Corretivo mineral', 'Corretivo orgânico', 'Corretor de carências', 'Elemento singular', 'Foliar', 'Fosfatado', 'Granulado', 'Líquido', 'Matéria Orgânica', 'Melhorante', 'Mineral NPK', 'Mistura de micronutrientes', 'NK', 'NP', 'NPK', 'Orgânico NP', 'Orgânico-azotado', 'Organo mineral azotado', 'Organo mineral NK', 'Organo-mineral', 'PK', 'Potássico', 'Produto de ação específica', 'Sólido Solúvel', 'Substrato para cultivo'],
    aux: ['Predador', 'Parasitoide', 'Fungo entomopatogénico', 'Bactéria entomopatogénica', 'Vírus entomopatogénico', 'Nemátodo entomopatogénico', 'Polinizador', 'Outro'],
    arm: ['Delta', 'Funil', 'Cromotrópica amarela', 'Cromotrópica azul', 'Mosqueiro (garrafa)', 'Captura em massa', 'Confusão sexual (difusor)', 'Outra'],
    planta: ['Árvore de fruto', 'Videira', 'Hortícola', 'Pequenos frutos', 'Ornamental', 'Porta-enxerto', 'Outra'],
    semente: ['Cereal', 'Forragem', 'Leguminosa', 'Hortícola', 'Enrelvamento', 'Adubo verde', 'Outra'],
  };
  const FORMAS = ['Líquido', 'Solução', 'Suspensão concentrada', 'Emulsão', 'Gel', 'Pasta', 'Pó', 'Pó molhável', 'Pó solúvel', 'Cristais', 'Cristais hidrossolúveis', 'Microgrânulos', 'Microgrânulos solúveis em água', 'Grânulos', 'Grânulos dispersíveis em água', 'Grânulos solúveis', 'Pepitas', 'Pellets', 'Prills', 'Comprimidos', 'Outro'];
  const FORM_FITO = ['EC', 'SC', 'SL', 'WG', 'WP', 'EW', 'CS', 'OD', 'SE', 'ME', 'SG', 'SP', 'GR', 'DP', 'FS', 'RB', 'AL', 'UL'];
  const UNS = ['L', 'kg', 'g', 'mL', 'un', 'ton', 'm³', 'm', 'cx', 'emb', 'palote', 'Plantas', 'Sementes', '1000un'];
  const USOS = [['pulverizacao', 'Pulverização'], ['fertilizacao', 'Fertilização'], ['biologico', 'Controlo biológico'], ['operacao', 'Operação cultural'], ['colheita', 'Colheita']];
  const NUTR = [['n', 'N'], ['p2o5', 'P₂O₅'], ['k2o', 'K₂O'], ['cao', 'CaO'], ['mgo', 'MgO'], ['so3', 'SO₃'], ['b', 'B'], ['fe', 'Fe'], ['zn', 'Zn'], ['mn', 'Mn'], ['cu', 'Cu'], ['mo', 'Mo'], ['cl', 'Cl'], ['na', 'Na'], ['si', 'Si'], ['co', 'Co'], ['al', 'Al'], ['aa', 'Aminoácidos']];
  const ORG = [['mat_org', 'Matéria orgânica'], ['c_org', 'Carbono orgânico'], ['ac_humicos', 'Ácidos húmicos'], ['ac_fulvicos', 'Ácidos fúlvicos'], ['ac_alginico', 'Ácido algínico']];
  AGDR.CAT = { CATS, catDe, UNS, SUB, OUTROS };

  // ---------- vista ----------
  const VIEWS = AG.VIEWS;
  if (!VIEWS.some((v) => v[0] === 'catalogos')) { const i = VIEWS.findIndex((v) => v[0] === 'stock'); VIEWS.splice(i + 1, 0, ['catalogos', 'Produtos e catálogos']); }
  const CT = { tab: ls.get('cat_tab') || 'fito', q: '', cat: '', ver: '', estF: '', dataEst: '', pag: 0 };
  const catalogos = () => [...new Set(L('prod').flatMap((p) => p.catalogos || []))].sort();
  const stocks = () => C.stock(AG.S());
  const linhaNome = (p) => '<b>' + esc(p.nome) + '</b>' + (AGDR.usoPill ? AGDR.usoPill('prod', p) : '') + (p.titular ? '<br><span class="mut" style="font-size:12px">' + esc(p.titular) + '</span>' : '');
  const tags = (p) => (p.catalogos || []).map((c) => '<span class="pill ok" style="margin:1px">' + esc(c) + '</span>').join(' ');
  const stk = (st, p) => { const r = st[p.id]; if (!r) return ''; const v = r.stock; return '<span class="' + (N(p.stock_min) && v < N(p.stock_min) ? 'neg' : '') + '">' + nf(v) + ' ' + esc(p.unidade || '') + '</span>'; };
  const editar = (p) => '<button class="b s" data-act="cat-edit" data-id="' + esc(p.id) + '">Editar</button>';
  const faixaTxt = (a, b, u) => (N(a) || N(b) ? (nf(N(a) || N(b)) + (N(b) && N(b) !== N(a) && N(a) ? ' - ' + nf(N(b)) : '') + ' ' + (u || '')).trim() : '');
  const faixa = (a, b, u) => esc(faixaTxt(a, b, u));
  const COLS = {
    fito: [['Nome / Fabricante', linhaNome], ['Autorização / Data limite', (p) => esc(p.num_aut || '') + (p.validade_aut ? '<br><span class="' + (p.validade_aut < AG.hoje() ? 'neg' : 'mut') + '" style="font-size:12px">Utilizar até ' + esc(INTL.data(p.validade_aut)) + '</span>' : '')], ['Subtipo', (p) => esc(p.func || '')], ['Formulação / Substâncias ativas', (p) => esc(p.formulacao || '') + (p.substancia ? '<br><span class="mut" style="font-size:12px">' + esc(p.substancia) + '</span>' : '')], ['IS (dias)', (p) => esc(p.is_dias || ''), 1], ['Dose máx./ha', (p) => (p.dose_max_ha ? nf(p.dose_max_ha) + ' ' + esc(p.unidade || '') : ''), 1], ['Stock', null, 1], ['Catálogos', tags]],
    fert: [['Nome', linhaNome], ['Ref.', (p) => esc(p.ref || '')], ['Subtipo', (p) => esc(p.subtipo || '') + (p.tecnologia ? '<br><span class="mut" style="font-size:12px">' + esc(p.tecnologia) + '</span>' : '')], ['N (%)', (p) => nf(p.n), 1], ['P₂O₅ (%)', (p) => nf(p.p2o5), 1], ['K₂O (%)', (p) => nf(p.k2o), 1], ['M.O. (%)', (p) => nf(p.mat_org), 1], ['Dosagem', (p) => faixa(p.dose_min, p.dose_max, p.dose_un) || esc(p.dose_rec || '')], ['Concentração', (p) => faixa(p.conc_min, p.conc_max, p.conc_un) || esc(p.conc_rec || '')], ['Stock', null, 1], ['Catálogos', tags]],
    outro: [['Nome', linhaNome], ['Ref.', (p) => esc(p.ref || '')], ['Tipo', (p) => esc(p.tipo === 'Outro' ? '' : p.tipo || '')], ['Subtipo', (p) => esc(p.subtipo || '')], ['Stock', null, 1], ['Preço ref.', (p) => (N(p.preco_ref) ? AGDR.vIva(N(p.preco_ref), C.comIva(p.preco_ref, C.taxaProd(p, AG.cfg()))) + '/' + esc(p.unidade || 'un') : ''), 1], ['Catálogos', tags]],
  };
  const COLS_G = [['Nome', linhaNome], ['Ref.', (p) => esc(p.ref || '')], ['Subtipo', (p) => esc(p.subtipo || '')], ['Espécie / alvo', (p) => esc([p.especie, p.variedade, p.alvo].filter(Boolean).join(' · '))], ['Stock', null, 1], ['Catálogos', tags]];
  // preço da última compra (ou o de referência), por baixo do stock
  let PC = null; const precoCat = (p) => {
    if (!PC) { const u = new Map(); L('compra').forEach((c) => { if (!N(c.q) || !(N(c.valor) > 0)) return; const x = u.get(c.prod); if (!x || String(c.data) > String(x.data)) u.set(c.prod, c); }); PC = { u, tC: C.taxasCompra(AG.S(), AG.cfg()) }; setTimeout(() => { PC = null; }, 0); }
    const c = PC.u.get(p.id), h = c ? AGDR.precoU(c.valor, C.comIva(c.valor, PC.tC(c)), c.q, p.unidade) : N(p.preco_ref) ? AGDR.precoU(p.preco_ref, C.comIva(p.preco_ref, C.taxaProd(p, AG.cfg())), 1, p.unidade) : '';
    return h ? '<div class="pu mut">' + h + '</div>' : '';
  };
  const filtrar = (xs) => { const q = AGDR.FATURA_NORM(CT.q); return xs.filter((p) => (!CT.cat || (p.catalogos || []).includes(CT.cat)) && (!q || AGDR.FATURA_NORM([p.nome, p.titular, p.substancia, p.ref, p.subtipo, p.func, p.num_aut, ...(p.nomes_fat || [])].join(' ')).includes(q))); };
  AGDR.FATURA_NORM = (s) => (window.FATURA ? window.FATURA.norm(s) : String(s || '').toLowerCase());

  // Fitossanitários: os seus produtos e todo o catálogo SIFITO numa só lista (não é preciso adicionar nada).
  // A ficha de um produto do SIFITO é criada sozinha quando a abre ou quando o usa num registo.
  const SFc = () => window.SF;
  function tabelaFito(meusFito, st) {
    const SIF = AG.SIF; if (!SIF) return '';
    if (SIF.estado === 'por carregar' && AG.sifCarregar) AG.sifCarregar();
    const SFx = SFc(), q = AGDR.FATURA_NORM(CT.q), h = AG.hoje(), dE = CT.dataEst || h;
    const pronto = SIF.estado === 'pronto' && SFx;
    const ligados = new Set(meusFito.map((p) => p.sifito_k).filter(Boolean));
    const linhas = meusFito.filter((p) => !CT.cat || (p.catalogos || []).includes(CT.cat)).map((p) => { const sp = p.sifito_k && pronto ? SIF.idx.get(p.sifito_k) : null; return { meu: p, sp, nome: p.nome, txt: [p.nome, p.titular, p.substancia, p.num_aut, p.func, p.formulacao, ...(p.nomes_fat || [])].join(' '), stock: st[p.id] ? st[p.id].stock : 0 }; });
    if (pronto && !CT.cat && CT.ver !== 'meus') SIF.produtos.forEach((sp) => { if (!ligados.has(sp.k)) linhas.push({ sp, nome: sp.n, txt: [sp.n, sp.tit, sp.sa, sp.t + sp.num, sp.num, sp.func].join(' '), stock: 0 }); });
    let xs = linhas.filter((x) => !q || AGDR.FATURA_NORM(x.txt).includes(q));
    if (CT.ver === 'stock') xs = xs.filter((x) => x.stock > 0.0001);
    const est = (x) => (x.sp && SFx ? SFx.estado(x.sp, dE) : x.meu && x.meu.validade_aut && SFx ? SFx.estado({ lu: x.meu.validade_aut, lc: x.meu.validade_aut }, dE) : null);
    if (CT.estF) xs = xs.filter((x) => { const e = est(x); return e && e.c === CT.estF; });
    xs.sort((a, b) => (b.meu ? 1 : 0) - (a.meu ? 1 : 0) || String(a.nome).localeCompare(String(b.nome), 'pt'));
    const pag = 50, de = Math.min(CT.pag * pag, Math.max(0, xs.length - 1) - (Math.max(0, xs.length - 1) % pag));
    const cnt = { autorizado: 0, escoamento: 0, proibido: 0 }; linhas.forEach((x) => { const e = est(x); if (e) cnt[e.c]++; });
    const filtros = '<div class="row" style="gap:10px;align-items:flex-end;margin-bottom:8px">'
      + '<div class="chips">' + [['', 'Todos'], ['meus', 'Os meus produtos'], ['stock', 'Com stock']].map(([k, t]) => '<button class="chip ' + ((CT.ver || '') === k ? 'on' : '') + '" data-act="cat-ver" data-v="' + k + '">' + t + '</button>').join('') + '</div>'
      + '<label style="min-width:150px">Situação na data<input id="cat-data" type="date" value="' + esc(dE) + '"></label>'
      + '<label style="min-width:220px">Situação<select id="cat-est"><option value="">Todas</option>' + (SFx ? SFx.ESTADOS : []).map(([k, t]) => '<option value="' + k + '"' + (CT.estF === k ? ' selected' : '') + '>' + esc(t) + '</option>').join('') + '</select></label></div>'
      + '<p class="mut" style="margin:4px 0 10px;font-size:13px">' + C.nq(xs.length, 'produto', 'produtos') + (!INTL.eDe('PT') ? '' : pronto ? ' · os seus e os ' + SIF.produtos.length + ' do SIFITO (DGAV)' + (SIF.meta && SIF.meta.atualizado ? ', ' + esc(AG.sifDatas(SIF.meta)) : '') : SIF.estado === 'erro' ? ' · não foi possível ler o SIFITO: ' + esc(SIF.erro) : ' · a carregar o SIFITO…') + '. A ' + esc(INTL.data(dE)) + ': <span class="pill ok">' + cnt.autorizado + ' autorizados</span> <span class="pill warn">' + cnt.escoamento + ' só para aplicar</span> <span class="pill bad">' + cnt.proibido + ' proibidos</span></p>';
    const estHtml = (x) => { const e = est(x); return e ? '<br><span class="pill ' + ({ autorizado: 'ok', escoamento: 'warn', proibido: 'bad' }[e.c]) + '">' + esc(e.t) + '</span>' : ''; };
    const lim = (x) => { if (x.sp && SFx) { const L0 = SFx.limites(x.sp); return '<span class="mut" style="font-size:12px">Venda até ' + esc(INTL.data((L0.venda || '—'))) + ' · aplicar até ' + esc(INTL.data((L0.uso || '—'))) + '</span>'; } return x.meu && x.meu.validade_aut ? '<span class="mut" style="font-size:12px">Utilizar até ' + esc(INTL.data(x.meu.validade_aut)) + '</span>' : ''; };
    const tabela = xs.length ? '<div class="scroll"><table class="stack" data-sem-pag="1"><thead><tr><th>Nome / Titular</th><th>Autorização / Situação</th><th>Função</th><th>Formulação / Substâncias ativas</th><th class="n">IS (dias)</th><th class="n">Stock</th><th></th></tr></thead><tbody>'
      + xs.slice(de, de + pag).map((x) => { const p = x.meu, sp = x.sp;
        return '<tr><td><b>' + esc(x.nome) + '</b>' + (p ? ' <span class="pill ok">meu</span>' : '') + (sp && sp.br ? ' <span class="tag">baixo risco</span>' : '') + '<br><span class="mut" style="font-size:12px">' + esc((p && p.titular) || (sp && sp.tit) || '') + '</span></td>'
          + '<td>' + esc((p && p.num_aut) || (sp ? sp.t + ' ' + sp.num : '')) + '<br>' + lim(x) + estHtml(x) + '</td><td>' + esc((p && p.func) || (sp && sp.func) || '') + '</td>'
          + '<td>' + esc((p && p.formulacao) || (sp ? [sp.f, sp.teor].filter(Boolean).join(' · ') : '')) + '<br><span class="mut" style="font-size:12px">' + esc((p && p.substancia) || (sp && sp.sa) || '') + '</span></td>'
          + '<td class="n">' + esc((p && p.is_dias) || '') + '</td><td class="n">' + (p ? stk(st, p) + precoCat(p) : '<span class="mut">0</span>') + '</td>'
          + '<td class="n">' + (p ? editar(p) : '<button class="b s" data-act="cat-sif-abrir" data-k="' + esc(sp.k) + '">Abrir ficha</button>') + (sp ? ' <button class="b s" data-act="cat-sif-usos" data-k="' + esc(sp.k) + '">Usos</button>' : '') + '</td></tr>'; }).join('')
      + '</tbody></table></div>' + (xs.length > pag ? '<div class="row" style="justify-content:center;margin-top:10px"><button class="b s" data-act="cat-pag" data-d="-1"' + (de ? '' : ' disabled') + '>Anteriores</button><span class="mut">' + (de + 1) + '–' + Math.min(xs.length, de + pag) + ' de ' + xs.length + '</span><button class="b s" data-act="cat-pag" data-d="1"' + (de + pag >= xs.length ? ' disabled' : '') + '>Seguintes</button></div>' : '')
      : AG.vazio('Nenhum produto com estes filtros', 'Mude a procura, a situação ou a data.');
    return filtros + tabela;
  }

  AG.RENDER.catalogos = () => {
    const ps = L('prod'); const por = {}; CATS.forEach((c) => { por[c.k] = []; }); ps.forEach((p) => por[catDe(p)].push(p));
    const cat = CATS.find((c) => c.k === CT.tab) || CATS[0];
    const st = stocks();
    const xs = filtrar(por[cat.k]).sort((a, b) => String(a.nome).localeCompare(String(b.nome), 'pt'));
    const cols = COLS[cat.k] || COLS_G;
    const cs = catalogos();
    const tabela = xs.length ? '<div class="scroll"><table class="stack"><thead><tr>' + cols.map((c) => '<th' + (c[2] ? ' class="n"' : '') + '>' + c[0] + '</th>').join('') + '<th></th></tr></thead><tbody>' + xs.map((p) => '<tr>' + cols.map((c) => '<td' + (c[2] ? ' class="n"' : '') + '>' + (c[1] ? c[1](p) : stk(st, p)) + '</td>').join('') + '<td class="n">' + editar(p) + '</td></tr>').join('') + '</tbody></table></div>'
      : AG.vazio('Sem ' + cat.t.toLowerCase() + (CT.q || CT.cat ? ' com este filtro' : ' no seu catálogo'), cat.k === 'fito' && INTL.eDe('PT') ? 'Escolha «Todo o catálogo SIFITO» para procurar os produtos autorizados em Portugal e adicioná-los com um clique.' : 'Crie a ficha com «+ Novo» ou importe a lista (CSV ou a extração do sistema anterior). As fichas também são criadas sozinhas quando lê uma fatura de compra.');
    return { t: 'Produtos e catálogos', s: C.nq(ps.length, 'produto', 'produtos') + ' nos seus catálogos' + (cs.length ? ' · catálogos: ' + cs.map(esc).join(', ') : '') + (INTL.eDe('PT') ? ' · a lista de fitofármacos vem do SIFITO (DGAV)' : ''),
      ctl: '<label class="b" style="cursor:pointer">' + I('relatorios', 18) + 'Importar<input type="file" id="cat-imp" accept=".csv,.txt,.json,.gz,text/csv,application/json" hidden></label> <button class="b" data-act="cat-exp">Exportar CSV</button> <button class="b p" data-act="cat-novo" data-c="' + cat.k + '">' + I('mais', 18) + (/a$|^sem/.test(cat.um) ? 'Nova ' : 'Novo ') + esc(cat.um) + '</button>',
      h: '<div class="card" style="padding:0"><div class="itabs">' + CATS.map((c) => '<button class="' + (c.k === cat.k ? 'on' : '') + '" data-act="cat-tab" data-v="' + c.k + '">' + I(c.ic, 30) + '<span>' + c.t + '</span><span class="n">' + por[c.k].length + '</span></button>').join('') + '</div><div style="padding:14px 18px">'
        + '<div class="row" style="margin-bottom:12px"><input id="cat-q" type="search" placeholder="Procurar por nome, fabricante, substância, referência…" value="' + esc(CT.q) + '" style="flex:1;min-width:220px">'
        + (cs.length ? '<select id="cat-c" style="max-width:220px"><option value="">Todos os catálogos</option>' + cs.map((c) => '<option' + (c === CT.cat ? ' selected' : '') + '>' + esc(c) + '</option>').join('') + '</select>' : '')
        + '</div>'
        + (cat.k === 'fito' ? tabelaFito(por.fito, st) : tabela) + '</div></div>' };
  };
  AG.ACTS['cat-tab'] = (b) => { CT.tab = b.dataset.v; CT.pag = 0; ls.set('cat_tab', CT.tab); render(); };
  AG.ACTS['cat-ver'] = (b) => { CT.ver = b.dataset.v; CT.pag = 0; render(); };
  AG.ACTS['cat-sif-abrir'] = async (b) => { b.disabled = true; const id = await AG.sifAdicionar(b.dataset.k, true); const p = id && ST.data.prod.get(id); if (p) abrirProd(p); else render(); };
  AG.ACTS['cat-pag'] = (b) => { CT.pag = Math.max(0, CT.pag + Number(b.dataset.d)); render(); };
  AG.ACTS['cat-sif-add'] = async (b) => { b.disabled = true; const id = await AG.sifAdicionar(b.dataset.k); if (id) render(); };
  AG.ACTS['cat-sif-usos'] = (b) => { const p = AG.SIF && AG.SIF.idx && AG.SIF.idx.get(b.dataset.k); if (AG.SIF && p) { AG.SIF.q = p.num || p.n; AG.SIF.sel = p.k; ls.set('sif_q', AG.SIF.q); } location.hash = '#sifito'; };
  const foco = (id) => { const pos = (document.getElementById(id) || {}).selectionStart; render(); const n = document.getElementById(id); if (n) { n.focus(); try { n.setSelectionRange(pos, pos); } catch (e) {} } };
  AG.ON.input.push((e) => { if (e.id !== 'cat-q') return false; CT.q = e.value; CT.pag = 0; clearTimeout(CT.t); CT.t = setTimeout(() => foco('cat-q'), 250); return true; });
  AG.ON.change.push((e) => { if (e.id === 'cat-c') { CT.cat = e.value; render(); return true; } if (e.id === 'cat-data') { CT.dataEst = e.value; CT.pag = 0; render(); return true; } if (e.id === 'cat-est') { CT.estF = e.value; CT.pag = 0; render(); return true; } if (e.id === 'cat-imp') { importar(e.files[0]); e.value = ''; return true; } return false; });

  // ---------- ficha do produto ----------
  let atual = null;
  const campo = (o, [k, lbl, tipo, op]) => {
    const v = o[k] == null ? '' : o[k], cls = op && op.cls ? ' class="' + op.cls + '"' : '';
    // listas com «criar novo» no fim (valores próprios guardados na unidade); op.fixo mantém a lista fechada
    if (tipo === 'sel' && !op.fixo && AGDR.optsLista) { const ch = k === 'unidade' ? 'unidade' : 'cat_' + k; return '<label' + cls + '>' + lbl + '<select name="' + k + '" data-lista="' + ch + '" data-lista-txt="Novo valor para «' + esc(String(lbl).replace(/<[^>]+>/g, '')) + '»">' + AGDR.optsLista(ch, op.l, v, k === 'unidade' || /_un$/.test(k) ? '+ Criar nova unidade…' : '+ Criar novo…') + '</select></label>'; }
    if (tipo === 'sel') return '<label' + cls + '>' + lbl + '<select name="' + k + '"><option value=""></option>' + op.l.map((x) => '<option' + (String(v) === x ? ' selected' : '') + '>' + esc(x) + '</option>').join('') + (v && !op.l.includes(String(v)) ? '<option selected>' + esc(v) + '</option>' : '') + '</select></label>';
    if (tipo === 'dl') return '<label' + cls + '>' + lbl + '<input name="' + k + '" list="' + op.id + '" value="' + esc(v) + '" autocomplete="off"></label>';
    if (tipo === 'area') return '<label class="full">' + lbl + '<textarea name="' + k + '" rows="' + ((op && op.r) || 3) + '">' + esc(Array.isArray(v) ? v.join('\n') : v) + '</textarea></label>';
    if (tipo === 'chk') return '<label class="chk"' + '><input type="checkbox" class="tog" name="' + k + '"' + (v === 'Sim' || v === true ? ' checked' : '') + '> ' + lbl + '</label>';
    if (tipo === 'num') return '<label' + cls + '>' + lbl + '<input name="' + k + '" type="number" step="any" value="' + esc(v) + '"' + (op && op.ph ? ' placeholder="' + esc(op.ph) + '"' : '') + '></label>';
    return '<label' + cls + '>' + lbl + '<input name="' + k + '" type="' + (tipo || 'text') + '" value="' + esc(v) + '"' + (k === 'nome' ? ' required' : '') + '></label>';
  };
  const dl = (id, xs) => '<datalist id="' + id + '">' + [...new Set(xs.filter(Boolean))].sort((a, b) => String(a).localeCompare(String(b), 'pt')).map((x) => '<option value="' + esc(x) + '">').join('') + '</datalist>';
  const tit = (t) => '<div class="full aba-tit">' + t + '</div>';
  function abrirProd(o) {
    const k = o.id ? catDe(o) : o._cat || catDe(o); const cat = CATS.find((c) => c.k === k);
    atual = { ...o }; delete atual._cat; if (!atual.tipo) atual.tipo = cat.tipo;
    const p = atual, st = p.id ? stocks()[p.id] : null;
    const fabricantes = [...L('prod').map((x) => x.titular), ...((AG.SIF && AG.SIF.produtos) || []).slice(0, 4000).map((x) => x.tit)];
    const abas = ['produto', ...(k === 'fito' ? ['aut'] : []), ...(k === 'fert' || k === 'fito' ? ['comp'] : []), ...(k === 'fert' || k === 'aux' || k === 'semente' || k === 'fito' ? ['doses'] : []), 'stock', 'anexos'];
    const NOME = { produto: CATS.find((c) => c.k === k).t.replace(/s$/, '').replace(/ai$/, 'al'), aut: 'Autorização (SIFITO)', comp: 'Composição', doses: 'Doses', stock: 'Stock e preço', anexos: 'Anexos' };
    const ICN = { produto: cat.ic, aut: 'recomendacao', comp: 'analise', doses: 'pulverizacao', stock: 'custos', anexos: 'ficheiros' };
    NOME.produto = { fito: 'Fitossanitário', fert: 'Fertilizante', aux: 'Auxiliar', arm: 'Armadilha', planta: 'Planta', semente: 'Semente', outro: 'Produto' }[k];
    const ESP = {
      aux: [['especie', 'Espécie (organismo auxiliar)'], ['alvo', 'Praga alvo'], ['forma', 'Apresentação', 'sel', { l: ['Frasco', 'Saqueta', 'Blister', 'Cartão', 'Balde', 'Outra'] }]],
      arm: [['atrativo', 'Atrativo / feromona'], ['alvo', 'Praga alvo'], ['duracao_dias', 'Duração do atrativo (dias)', 'num'], ['densidade', 'Armadilhas por hectare', 'num']],
      planta: [['especie', 'Espécie'], ['variedade', 'Variedade'], ['porta_enxerto', 'Porta-enxerto'], ['certificacao', 'Certificação', 'sel', { l: ['Certificada', 'CAC', 'Base', 'Pré-base', 'Sem certificação'] }], ['idade', 'Idade / calibre']],
      semente: [['especie', 'Espécie'], ['variedade', 'Variedade'], ['germinacao', 'Germinação (%)', 'num'], ['pureza', 'Pureza (%)', 'num'], ['peso_mil', 'Peso de mil sementes (g)', 'num'], ['tratamento', 'Tratamento da semente']],
    };
    const usos = new Set(p.usos || []);
    const painel = {
      produto: [campo(p, ['nome', 'Nome comercial'])]
        .concat(k === 'outro' ? [campo(p, ['tipo', 'Tipo', 'sel', { l: OUTROS }])] : [])
        .concat([k === 'fito' ? campo(p, ['func', 'Subtipo (função)', 'dl', { id: 'cat-dl-sub' }]) : campo(p, ['subtipo', 'Subtipo', 'dl', { id: 'cat-dl-sub' }])])
        .concat(k === 'fert' ? [campo(p, ['tecnologia', 'Tecnologia'])] : [])
        .concat([campo(p, ['titular', k === 'planta' ? 'Viveiro / fornecedor' : 'Fabricante / titular', 'dl', { id: 'cat-dl-fab' }]), campo(p, ['ref', 'Referência']), campo(p, ['unidade', 'Unidade', 'sel', { l: UNS }])])
        .concat((ESP[k] || []).map((f) => campo(p, f)))
        .concat(['<div class="full"><span class="mut" style="font-size:14px">Utilizável em</span><div class="chips" style="margin-top:4px">' + USOS.map(([u, t]) => '<label class="chip' + (usos.has(u) ? ' on' : '') + '" style="display:inline-flex;align-items:center;gap:6px"><input type="checkbox" hidden data-uso="' + u + '"' + (usos.has(u) ? ' checked' : '') + '>' + t + '</label>').join('') + '</div></div>',
          '<label class="full">Catálogos (separe por vírgulas)<input name="catalogos" list="cat-dl-cats" value="' + esc((p.catalogos || []).join(', ')) + '" placeholder="Principal"></label>',
          campo(p, ['notas', 'Notas', 'area'])]).join(''),
      aut: [tit('Autorização de venda'), campo(p, ['num_aut', 'N.º de autorização (AV / APV)']), campo(p, ['data_aut', 'Data da autorização', 'date']), campo(p, ['limite_venda', 'Data limite de venda', 'date']), campo(p, ['validade_aut', 'Data limite de utilização', 'date']),
        (window.LIM && LIM.tabela ? LIM.tabela(p) : ''), tit('Composição e utilização'), campo(p, ['substancia', 'Substâncias ativas (e teor)']), campo(p, ['formulacao', 'Formulação', 'dl', { id: 'cat-dl-form' }]), campo(p, ['is_dias', 'Intervalo de segurança (dias)', 'num']), campo(p, ['dose_max_ha', 'Dose máxima por ha', 'num']), campo(p, ['max_apl', 'Máx. aplicações por ciclo cultural', 'num']), campo(p, ['prod_int', 'Permitido em produção integrada', 'chk']), campo(p, ['prod_bio', 'Permitido em modo de produção biológico (MPB)', 'chk']),
        !INTL.eDe('PT') && !p.sifito_k ? '' : '<div class="full row">' + (p.sifito_k ? '<span class="pill ok">Ligado ao SIFITO' + (p.sifito_em ? ' · ' + esc(INTL.data(p.sifito_em)) : '') + '</span> <button type="button" class="b s" data-act="cat-sif-atual">Atualizar com o SIFITO</button>' : '<button type="button" class="b s" data-act="cat-sif-ligar">Procurar no SIFITO e ligar</button><span class="mut" style="font-size:13px">Liga a ficha ao catálogo oficial: autorização, IS, doses e usos autorizados das suas culturas.</span>') + '</div>'].join(''),
      comp: [tit('Composição (%)'), campo(p, ['forma', 'Formulação física', 'dl', { id: 'cat-dl-forma' }]), campo(p, ['densidade', 'Densidade (kg/L)', 'num'])]
        .concat(NUTR.map(([kk, t]) => campo(p, [kk, t + ' (%)', 'num'])), [tit('Matéria orgânica e ácidos (%)')], ORG.map(([kk, t]) => campo(p, [kk, t + ' (%)', 'num'])), [campo(p, ['baixo_cloro', 'Baixo teor de cloro', 'chk'])]).join(''),
      doses: [tit('Dosagem recomendada'), campo(p, ['dose_min', 'Mínima', 'num']), campo(p, ['dose_max', 'Máxima', 'num']), campo(p, ['dose_un', 'Unidade', 'sel', { l: ['L/ha', 'kg/ha', 'g/ha', 'mL/ha', 'un/ha', 'indivíduos/ha', 'kg/árvore', 'g/árvore'] }]),
        tit('Concentração recomendada'), campo(p, ['conc_min', 'Mínima', 'num']), campo(p, ['conc_max', 'Máxima', 'num']), campo(p, ['conc_un', 'Unidade', 'sel', { l: ['L/100L', 'kg/100L', 'g/100L', 'mL/100L', 'g/L', 'mL/L'] }]),
        '<p class="full mut" style="font-size:13px;margin:0">Nos registos, a dose e a concentração ficam a laranja quando saem destes valores' + (INTL.eDe('PT') ? ' (para os fitofármacos ligados ao SIFITO valem os usos autorizados de cada cultura)' : '') + '.</p>'].join(''),
      stock: [tit('Stock'), campo(p, ['stock_inicial', 'Stock inicial', 'num']), campo(p, ['stock_min', 'Stock mínimo (alerta)', 'num']), campo(p, ['preco_ref', 'Preço de referência por unidade sem IVA (€)', 'num']), campo(p, ['emb_q', 'Quantidade por embalagem (' + (p.unidade || 'unidade') + ')', 'num', { ph: 'ex.: 5 para bidões de 5 L' }]),
        st ? '<div class="full"><table class="lp-t stack"><thead><tr><th>Entradas</th><th>Gasto</th><th>Stock</th><th>Preço médio</th><th>Valor</th></tr></thead><tbody><tr><td>' + nf(st.ent) + '</td><td>' + nf(st.sai) + '</td><td><b>' + nf(st.stock) + ' ' + esc(p.unidade || '') + '</b></td><td>' + AGDR.vIva(st.pm, C.comIva(st.pm, C.taxasStock(AG.S(), AG.cfg())(p))) + '</td><td>' + AGDR.vIva(st.valor, C.comIva(st.valor, C.taxasStock(AG.S(), AG.cfg())(p))) + '</td></tr></tbody></table></div>' : '',
        ultimasCompras(p),
        tit('Nomes nas faturas'), '<label class="full">Como o produto aparece nas faturas dos fornecedores (um por linha). A leitura automática das faturas usa e acrescenta estes nomes.<textarea name="nomes_fat" rows="3">' + esc((p.nomes_fat || []).join('\n')) + '</textarea></label>'].join(''),
      anexos: (AG.extraForm ? AG.extraForm('prod', p) : '') || '<p class="mut full">Guarde primeiro a ficha para juntar anexos (ficha técnica, ficha de segurança, rótulo).</p>',
    };
    const subs = SUB[k] || [];
    $('#dlg').innerHTML = '<form method="dialog" id="fprod"><header><h2 id="dlgt">' + (p.id ? 'Editar ' : 'Novo ') + esc(NOME.produto.toLowerCase()) + (p.id ? ': ' + esc(p.nome) : '') + '</h2><button type="button" class="b x" data-act="fechar" aria-label="Fechar" title="Fechar">×</button></header>'
      + '<nav class="abas" role="tablist">' + abas.map((a, i) => '<button type="button" role="tab" data-act="aba" data-aba="' + a + '" class="' + (i ? '' : 'on') + '">' + I(ICN[a], 22) + '<span>' + esc(NOME[a]) + '</span><i class="aba-n"></i></button>').join('') + '</nav>'
      + '<div class="body">' + abas.map((a, i) => '<div class="aba-p" data-aba="' + a + '"' + (i ? ' hidden' : '') + '>' + painel[a] + '</div>').join('') + '</div>'
      + dl('cat-dl-sub', k === 'fito' ? [...subs, ...L('prod').map((x) => x.func)] : [...subs, ...L('prod').filter((x) => catDe(x) === k).map((x) => x.subtipo)]) + dl('cat-dl-fab', fabricantes) + dl('cat-dl-cats', ['Principal', ...catalogos()]) + dl('cat-dl-form', FORM_FITO) + dl('cat-dl-forma', FORMAS)
      + '<footer>' + (p.id ? '<button type="button" class="b d" data-act="cat-del">Apagar</button>' : '') + '<button type="button" class="b" data-act="fechar">Cancelar</button>' + (p.id ? '<button type="button" class="b" data-act="cat-dup">Duplicar</button>' + (AGDR.usoBotao ? AGDR.usoBotao('prod', p, true) : '') : '') + '<button type="submit" class="b p">Guardar</button></footer></form>';
    $('#dlg').showModal();
  }
  function ultimasCompras(p) {
    if (!p.id) return '';
    const cs = L('compra').filter((c) => c.prod === p.id).sort((a, b) => String(b.data).localeCompare(String(a.data))).slice(0, 6);
    if (!cs.length) return '';
    const tC = C.taxasCompra(AG.S(), AG.cfg());
    return '<div class="full"><span class="mut" style="font-size:13px">Últimas compras</span><table class="lp-t stack"><thead><tr><th>Data</th><th>Fornecedor</th><th>Documento</th><th class="n">Qtd.</th><th class="n">Valor</th><th class="n">Preço unitário</th></tr></thead><tbody>' + cs.map((c) => '<tr><td>' + esc(INTL.data(String(c.data || ''))) + '</td><td>' + esc(c.fornecedor || '') + '</td><td>' + esc(c.doc || '') + '</td><td class="n">' + nf(c.q) + '</td><td class="n">' + AGDR.vIva(N(c.valor), C.comIva(c.valor, tC(c))) + '</td><td class="n">' + (N(c.q) ? AGDR.precoU(c.valor, C.comIva(c.valor, tC(c)), c.q, p.unidade) : '') + '</td></tr>').join('') + '</tbody></table></div>';
  }
  // compra e venda registadas à mão: o preço de cada L, kg ou unidade vê-se enquanto se preenche
  const QTD = { compra: 'q', venda: 'kg' };
  const puForm = (col, o) => {
    const q = N(o[QTD[col]]), v = N(o.valor), P = col === 'compra' && ST.data.prod.get(o.prod), un = col === 'venda' ? 'kg' : (P && P.unidade) || 'un'; if (!q || !v) return '';
    return 'Preço unitário: <b>' + (C.vazio(o.iva) ? AGDR.eurU(v / q) + '/' + esc(un) + '</b> sem IVA' : AGDR.precoU(v, C.comIva(v, o.iva), q, un) + '</b>');
  };
  const exC = AG.extraForm;
  AG.extraForm = (col, o) => (QTD[col] ? '<p class="full pu" id="pu-form" data-col="' + col + '" style="margin:0">' + puForm(col, o) + '</p>' : '') + (exC ? exC(col, o) : '');
  const puMuda = (e) => { const x = e.closest && e.closest('#fgen') && $('#pu-form'); if (x) { const o = {}; ['q', 'kg', 'valor', 'iva', 'prod'].forEach((k) => { const c = $('#fgen [name="' + k + '"]'); if (c) o[k] = c.value; }); x.innerHTML = puForm(x.dataset.col, o); } return false; };
  AG.ON.input.push(puMuda); AG.ON.change.push(puMuda);
  const lerProd = (f) => {
    const o = { ...atual };
    f.querySelectorAll('[name]').forEach((e) => { const k = e.name; if (e.type === 'checkbox') o[k] = e.checked ? 'Sim' : ''; else if (e.type === 'number') o[k] = e.value === '' ? '' : Number(e.value); else o[k] = e.value.trim(); });
    o.usos = [...f.querySelectorAll('input[data-uso]:checked')].map((e) => e.dataset.uso);
    o.catalogos = String(o.catalogos || '').split(',').map((s) => s.trim()).filter(Boolean);
    o.nomes_fat = String(o.nomes_fat || '').split('\n').map((s) => s.trim()).filter(Boolean);
    if (N(o.dose_min) || N(o.dose_max)) o.dose_rec = faixaTxt(o.dose_min, o.dose_max, o.dose_un); else if (o.dose_min === '' && o.dose_max === '' && atual.dose_min != null) o.dose_rec = '';
    if (N(o.conc_min) || N(o.conc_max)) o.conc_rec = faixaTxt(o.conc_min, o.conc_max, o.conc_un); else if (o.conc_min === '' && o.conc_max === '' && atual.conc_min != null) o.conc_rec = '';
    return o;
  };
  AG.ON.submit.fprod = async (f) => { const o = lerProd(f); if (!o.nome) { toast('Indique o nome.'); return; } if (AG.antesGravarPreco && (await AG.antesGravarPreco('prod', o)) === false) return; $('#dlg').close(); await gravar('prod', o); toast('Ficha de ' + o.nome + ' guardada.'); };
  AG.ON.change.push((e) => { if (e.matches && e.matches('#fprod input[data-uso]')) { e.closest('.chip').classList.toggle('on', e.checked); return true; } return false; });
  AG.ACTS['cat-novo'] = (b) => abrirProd({ _cat: b.dataset.c || CT.tab, catalogos: catalogos().length === 1 ? catalogos() : [] });
  AG.ACTS['cat-edit'] = (b) => { const p = ST.data.prod.get(b.dataset.id); if (p) abrirProd(p); };
  AG.ACTS['cat-dup'] = () => { const o = lerProd($('#fprod')); abrirProd({ ...o, id: undefined, nome: o.nome + ' (cópia)', sifito_k: undefined, fonte: undefined, stock_inicial: '' }); };
  AG.ACTS['cat-del'] = async () => { const p = atual; if (!p || !p.id) return; const usos = L('atv').filter((a) => (a.prods || []).some((l) => l.p === p.id)).length + L('compra').filter((c) => c.prod === p.id).length; if (usos && !(await AGDR.confirmar('Apagar o produto ' + p.nome + '?', 'Tem registos de aplicações ou compras: ' + usos + '. Esses registos ficam sem produto.'))) return; $('#dlg').close(); await AG.apagar('prod', p.id); };
  AG.ACTS['cat-sif-atual'] = async () => { if (!atual || !atual.sifito_k) return; const o = lerProd($('#fprod')); await gravar('prod', o); await AG.sifAdicionar(atual.sifito_k); const p = ST.data.prod.get(o.id || atual.id); if (p) abrirProd(p); };
  AG.ACTS['cat-sif-ligar'] = async (b) => {
    const SIF = AG.SIF; if (!SIF) return;
    if (SIF.estado !== 'pronto') { if (AG.sifCarregar) await AG.sifCarregar(); }
    if (SIF.estado !== 'pronto') { toast('O catálogo SIFITO ainda não está disponível.'); return; }
    const o = lerProd($('#fprod'));
    const m = window.FATURA ? window.FATURA.casar(o.nome, SIF.produtos.map((x) => ({ id: x.k, nome: x.n }))) : null;
    const x = m && SIF.idx.get(m.id);
    if (!x) { toast('Não encontrei «' + o.nome + '» no SIFITO. Procure-o em «Todo o catálogo SIFITO».'); return; }
    if (!(await AGDR.confirmar('Ligar ao produto do SIFITO?', x.n + ' (' + [((x.t || '') + ' ' + (x.num || '')).trim(), x.tit].filter(Boolean).join(', ') + ')'))) return;
    o.sifito_k = x.k; const id = await gravar('prod', o); await AG.sifAdicionar(x.k); const p = ST.data.prod.get(id); if (p) abrirProd(p);
  };

  // novo/editar produto em qualquer parte da aplicação abre esta ficha
  const ant = { new: AG.ACTS.new, edit: AG.ACTS.edit };
  AGDR.abrirProd = abrirProd;
  AGDR.intercetar = AGDR.intercetar || {};
  AGDR.intercetar.prod = { novo: () => abrirProd({ _cat: CT.tab }), editar: (o) => abrirProd(o) };
  if (!AGDR.intercetarInstalado) {
    AGDR.intercetarInstalado = true;
    AG.ACTS.new = (b) => { const col = b.dataset.col, x = AGDR.intercetar[col]; if (x && x.novo) return x.novo(b); if (ant.new) return ant.new(b); AG.abrirForm(col, ['compra', 'custo', 'venda', 'inv', 'tarefa', 'receita'].includes(col) ? { data: AG.hoje() } : {}); };
    AG.ACTS.edit = (b) => { const col = b.dataset.col, o = ST.data[col] && ST.data[col].get(b.dataset.id); if (!o) return; const x = AGDR.intercetar[col]; if (x && x.editar && x.editar(o) !== false) return; if (col === 'atv') return AG.abrirAtv(o); if (ant.edit) return ant.edit(b); AG.abrirForm(col, o); };
  }

  // ---------- importar e exportar ----------
  const CSV_COLS = [['nome', 'Nome'], ['tipo', 'Tipo'], ['subtipo', 'Subtipo'], ['func', 'Função'], ['titular', 'Fabricante'], ['ref', 'Referência'], ['unidade', 'Unidade'], ['num_aut', 'Autorização'], ['substancia', 'Substâncias ativas'], ['formulacao', 'Formulação'], ['validade_aut', 'Utilizar até'], ['is_dias', 'IS (dias)'], ['dose_max_ha', 'Dose máxima/ha'], ...NUTR, ...ORG, ['dose_min', 'Dose mínima'], ['dose_max', 'Dose máxima'], ['dose_un', 'Unidade da dose'], ['conc_min', 'Concentração mínima'], ['conc_max', 'Concentração máxima'], ['conc_un', 'Unidade da concentração'], ['emb_q', 'Quantidade por embalagem'], ['preco_ref', 'Preço de referência'], ['stock_min', 'Stock mínimo'], ['catalogos', 'Catálogos'], ['notas', 'Notas']];
  AG.ACTS['cat-exp'] = async () => {
    const cat = CATS.find((c) => c.k === CT.tab);
    const xs = filtrar(L('prod').filter((p) => catDe(p) === cat.k));
    const q = (v) => { const s = Array.isArray(v) ? v.join(', ') : v == null ? '' : String(v); return /[;"\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
    const txt = '﻿' + CSV_COLS.map((c) => c[1]).join(INTL.sepCsv()) + '\n' + xs.map((p) => CSV_COLS.map(([k]) => q(typeof p[k] === 'number' ? INTL.dec(p[k]) : p[k])).join(INTL.sepCsv())).join('\n');
    await AG.descarregar('catalogo-' + cat.k + '.csv', new Blob([txt], { type: 'text/csv;charset=utf-8' }));
  };
  const lerCSV = (t) => { const sep = (t.split('\n')[0].match(/;/g) || []).length >= (t.split('\n')[0].match(/,/g) || []).length ? ';' : ','; const rows = []; let r = [''], q = false; for (let i = 0; i < t.length; i++) { const ch = t[i]; if (q) { if (ch === '"') { if (t[i + 1] === '"') { r[r.length - 1] += '"'; i++; } else q = false; } else r[r.length - 1] += ch; } else if (ch === '"') q = true; else if (ch === sep) r.push(''); else if (ch === '\n') { rows.push(r); r = ['']; } else if (ch !== '\r') r[r.length - 1] += ch; } if (r.length > 1 || r[0]) rows.push(r); return rows; };
  async function importar(file) {
    if (!file) return;
    let txt;
    try { txt = /\.gz$/i.test(file.name) ? await new Response(file.stream().pipeThrough(new DecompressionStream('gzip'))).text() : window.IMPF ? IMPF.texto(await file.arrayBuffer()) : await file.text(); } catch (e) { toast('Não consegui ler o ficheiro.'); return; }
    if (/^\s*[{[]/.test(txt)) {
      let X; try { X = JSON.parse(txt); } catch (e) { toast('O ficheiro JSON está danificado.'); return; }
      if (window.WCI && WCI.eCat && WCI.eCat(X)) { const r = WCI.catalogo(X, AG.S()); for (const p of r.lotes.prod) await gravar('prod', p); toast(r.lotes.prod.length + ' fichas do catálogo importadas (' + r.novos + ' novas, ' + (r.lotes.prod.length - r.novos) + ' atualizadas).'); render(); return; }
      if (AG.importarObj) { AG.importarObj(X); location.hash = '#dados'; return; }
    }
    const rows = lerCSV(txt.replace(/^﻿/, '')); if (rows.length < 2) { toast('O CSV não tem linhas.'); return; }
    const cab = rows[0].map((h) => AGDR.FATURA_NORM(h));
    const idx = {}; CSV_COLS.forEach(([k, t]) => { const i = cab.findIndex((h) => h === AGDR.FATURA_NORM(t) || h === k); if (i >= 0) idx[k] = i; });
    if (idx.nome == null) { toast('O CSV precisa de uma coluna «Nome».'); return; }
    const cat = CATS.find((c) => c.k === CT.tab); let n = 0, novos = 0;
    const porNome = new Map(L('prod').map((p) => [AGDR.FATURA_NORM(p.nome), p]));
    for (const r of rows.slice(1)) {
      const nome = (r[idx.nome] || '').trim(); if (!nome) continue;
      const ex = porNome.get(AGDR.FATURA_NORM(nome)); const o = { ...(ex || { tipo: cat.tipo }) };
      Object.entries(idx).forEach(([k, i]) => { const v = (r[i] || '').trim(); if (v === '') return; o[k] = k === 'catalogos' ? v.split(',').map((s) => s.trim()).filter(Boolean) : /^(n|p2o5|k2o|cao|mgo|so3|b|fe|zn|mn|cu|mo|cl|na|si|co|al|aa|mat_org|c_org|ac_\w+|dose_\w+|conc_min|conc_max|emb_q|preco_ref|stock_min|is_dias)$/.test(k) && !/_un$/.test(k) ? ((window.FATURA ? window.FATURA.num(v) : Number(v.replace(',', '.'))) || 0) : v; });
      if (!ex) novos++; await gravar('prod', o); n++;
    }
    toast(C.nq(n, 'produto importado', 'produtos importados') + ' (' + C.nq(novos, 'novo', 'novos') + ').'); render();
  }
  AGDR.catImportar = importar;
})(typeof C !== 'undefined' ? C : null);
