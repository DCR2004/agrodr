// AgroGestor — relatórios. Cada relatório é um objeto com secções (tabelas e gráficos);
// o mesmo objeto é escrito em PDF (jsPDF), Excel (xlsx-lite) ou CSV.
(function (raiz, Cg) {
  const C = Cg || (typeof require !== 'undefined' ? require('./calc.js') : null);
  const XL = raiz.XL || (typeof require !== 'undefined' ? require('./xlsx-lite.js') : null);
  const RUm = () => raiz.RU || (typeof require !== 'undefined' ? require('./registo-ue.js') : null);
  const SFm = () => raiz.SF || (typeof require !== 'undefined' ? require('./sifito-core.js') : null);
  const TTm = () => raiz.TT || (typeof require !== 'undefined' ? require('./tempos.js') : null);
  const R = {};
  const N = (v) => C.N(v);
  const r2 = (v) => Math.round(N(v) * 100) / 100;
  const r3 = (v) => Math.round(N(v) * 1000) / 1000;
  const pUn = (v, q) => (typeof v === 'number' && v && N(q) ? Math.round(Math.abs(v / N(q)) * 100) / 100 : ''); // preço de cada L, kg ou unidade
  const vI = (cfg, v, taxa) => (C.ivaOn(cfg) ? C.comIva(v, taxa) : N(v)); // valor com IVA (ou sem, se for essa a escolha em Definições)
  const soma = (rows, i) => rows.reduce((t, r) => t + (typeof r[i] === 'number' ? r[i] : 0), 0);
  // a linha de uma tabela guarda (sem aparecer no PDF/Excel) o registo de onde vem, para o ecrã mostrar ⋮ e «Detalhes»
  const comId = (r, a) => { if (r && a && a.id) Object.defineProperty(r, 'id', { value: a.id, enumerable: false }); return r; };
  // linhas do mesmo registo (uma aplicação com vários produtos, um documento com vários artigos) formam um grupo:
  // as colunas «l» são de cada linha; as outras são do registo e aparecem uma só vez («jr»: da linha, mas juntam-se nos ficheiros quando se repetem)
  const doGrupo = (r, g) => { if (r && g) Object.defineProperty(r, 'gr', { value: String(g), enumerable: false }); return r; };
  R.doGrupo = doGrupo;
  R.juntas = (s) => !!(s.cols && s.cols.some((c) => c.l));
  R.grupos = (s) => { const out = []; (s.rows || []).forEach((r) => { const u = out[out.length - 1]; if (u && r.gr && u[0].gr === r.gr) u.push(r); else out.push([r]); }); return out; };
  // troços seguidos com o mesmo valor numa coluna do registo: [[primeira linha, quantas]]; vazio depois de um valor é o mesmo valor
  // (uma coluna «sg» é da subparcela: não se junta à da subparcela seguinte, mesmo que o valor seja igual)
  R.trocos = (g, i, c) => { const out = []; g.forEach((r, k) => { const u = out[out.length - 1]; if (u && !(c && c.sg && r.sg !== g[u[0]].sg) && (r[i] === g[u[0]][i] || r[i] === '' || r[i] == null)) u[1]++; else out.push([k, 1]); }); return out; };
  const nomesSubs = (ids, ix) => (ids || []).map((s) => (ix.sub[s] || {}).nome || '?').join(' + ');
  const porData = (a, b) => String(a.data || '').localeCompare(String(b.data || ''));
  const mes = (d) => String(d || '').slice(0, 7);
  const tot = (cols, rows, rotulo, quais) => cols.map((c, i) => (i === 0 ? rotulo || 'Total' : (quais ? quais.includes(i) : ['eur', 'n0', 'n1', 'n2', 'n3'].includes(c.f) && !c.semTotal) ? (c.f === 'n0' ? Math.round(soma(rows, i)) : r3(soma(rows, i))) : ''));
  const T = (h, f, extra) => ({ h, f: f || 'txt', ...(extra || {}) });

  // Catálogo de relatórios: id -> [título, descrição].
  R.LISTA = [
    ['caderno', 'Caderno de campo (tratamentos fitossanitários)', 'Registo obrigatório das aplicações: produto, n.º de autorização, substância ativa, dose, cultura, área, alvo, IS, aplicador e equipamento.'],
    ['rentabilidade', 'Lucros e prejuízos', 'Resultado por hectare, por cultura e por subparcela, com gráficos e o detalhe da despesa.'],
    ['custos', 'Custos de produção', 'Despesa por categoria e subparcela, custos gerais e amortizações.'],
    ['atividades', 'Atividades de campo', 'Todas as atividades do período com horas, produtos e custo calculado.'],
    ['colheitas', 'Colheitas e produção', 'Quilos por subparcela e por hectare, lotes e qualidade.'],
    ['vendas', 'Vendas e receitas', 'Vendas por fruta e por cliente, outras receitas e valores por receber.'],
    ['embalagens', 'Embalagens de quem compra a fruta', 'Palotes, caixas e outras embalagens recebidas com guia, entregues com a fruta e por devolver a cada empresa.'],
    ['stock', 'Inventário e movimentos', 'Stock atual, valor em armazém e movimentos de entrada e saída de produtos.'],
    ['fertilizacao', 'Nutrientes aplicados', 'Unidades de N, P₂O₅ e K₂O por hectare em cada subparcela (fertilização e fertirrega).'],
    ['fitossanidade', 'Fitossanidade', 'Substâncias ativas aplicadas, número de aplicações e intervalos de segurança em curso.'],
    ['registoue', 'Registo eletrónico dos tratamentos', 'Registo legal das aplicações com o código OEPP da cultura e o estado BBCH (Regulamento de Execução (UE) 2023/564 e Lei n.º 26/2013). O Excel segue o modelo da DGAV e pode ser lido por outros programas.'],
    ['conformidade', 'Conformidade dos tratamentos', 'Cada tratamento comparado com os limites da cultura: dose por hectare, número de aplicações e intervalo de segurança até à colheita.'],
    ['rega', 'Rega', 'Água aplicada por setor e subparcela (m³ e mm) e fertirregas.'],
    ['maodeobra', 'Mão de obra', 'Horas e custo por trabalhador, por mês, por operação e por subparcela.'],
    ['maquinas', 'Máquinas e alfaias', 'Horas de trabalho, custo e próxima manutenção de cada máquina.'],
    ['observacoes', 'Observações e estado fenológico', 'Estados fenológicos, pragas, doenças, auxiliares, armadilhas e perdas observadas em cada subparcela.'],
    ['compras', 'Compras e documentos', 'Faturas e documentos de compra e venda por fornecedor e por produto, com IVA e estado de pagamento.'],
    ['fruta', 'Colheita e vendas', 'Em cada ano de colheita e fruta: quilos colhidos, vendidos, acertos, diferença e onde ela pode estar.'],
    ['tempos', 'Registo de tempos de trabalho', 'Uma folha por trabalhador e por mês: início, intervalos e fim de cada dia, horas por dia e por semana, com lugar para assinar.'],
    ['presencas', 'Relatório de presenças', 'Entradas, saídas, pausas e justificações de cada trabalhador, com o total de dias e de horas.'],
    ['diario', 'Registo diário de trabalhadores', 'Horas, operações, subparcelas e custo de cada trabalhador em cada dia.'],
    ['analises', 'Análises', 'Análises de solo, água, folhas, seiva, fruto e resíduos, com os valores do laboratório.'],
    ['ndvi', 'Índice de vegetação (NDVI)', 'Leituras de NDVI registadas em cada parcela e vigor da última leitura.'],
    ['parcelas', 'Parcelas e subparcelas', 'Ficha de cada parcela, subparcela e zona homogénea: área, cultura, variedade, plantas, compasso e ano de plantação.'],
  ];

  // cabeçalho e rodapé: nome, NIF, logótipo e certificações em vigor da unidade de exploração
  R.cab = (geral, cfg, exp, o) => { geral = geral || {}; cfg = cfg || {}; o = o || {}; const h = String(o.agora || new Date().toISOString()).slice(0, 10); return { exploracao: exp || geral.nome_exploracao || cfg.nome_exploracao || '', titular: geral.titular || cfg.titular || '', nif: geral.nif || cfg.nif || '', morada: geral.morada || cfg.morada || '', utilizador: o.utilizador || '', logo: geral.logo || cfg.logo || '', logo_r: Number(geral.logo_r || cfg.logo_r) || 1, certs: (geral.certificacoes || cfg.certificacoes || []).filter((c) => c && c.cert && (!c.fim || c.fim >= h)).map((c) => c.cert) }; };
  R.gerar = (id, S, cfg, y, hoje, opc) => {
    let o = opc || {}; const st = C.stock(S), lbl = C.label(y);
    // estes comparam a unidade inteira (a fruta vendida não diz de que subparcela veio; as horas são da pessoa)
    const semLoc = R.SEM_LOC.has(id) && !!o.loc; if (semLoc) o = { ...o, loc: null, locTxt: '' };
    // Filtros do operador: localização (parcelas, subparcelas, zonas, culturas) e registos (tipo, operação, produto, pessoa, máquina).
    const ids = o.loc ? C.subsDaEscolha(S, o.loc) : null;
    if (ids) S = C.filtrarLoc(S, ids, cfg);
    const ix = C.index(S);
    const geral = (S.cfg || []).find((x) => x.id === 'geral') || {};
    const exp = (o.exploracao || geral).nome_exploracao || o.nomeExploracao || '';
    const base = { id, titulo: (R.LISTA.find((x) => x[0] === id) || [])[1] || id, subtitulo: (exp ? exp + ' · ' : '') + (C.ePer(y) ? C.titulo(y) : 'Ano agrícola ' + lbl + ' (' + C.range(y, cfg).map((d) => INTL.data(d)).join(' a ') + ')'), gerado: o.agora || new Date().toISOString(), kpis: [], secoes: [],
      // cabeçalho e rodapé das páginas
      cab: R.cab(geral, cfg, exp, o) };
    if (o.locTxt) base.subtitulo += ' · ' + o.locTxt;
    if (o.regTxt) base.subtitulo += ' · ' + o.regTxt;
    // Registos marcados «não incluir no relatório» ficam de fora (menos no relatório de um só registo).
    if (!o.incluirNaoExp) { const fora = (a) => a && (a.exportavel === 'Não' || a.exportavel === false); const S2 = { ...S }; Object.keys(S2).forEach((k) => { if (Array.isArray(S2[k]) && S2[k].some(fora)) S2[k] = S2[k].filter((a) => !fora(a)); }); S = S2; }
    const atvs = (S.atv || []).filter((a) => C.inCamp(a.data, y, cfg) && (!o.atvFiltro || o.atvFiltro(a))).sort(porData);
    if (o.atvFiltro) S = { ...S, atv: (S.atv || []).filter((a) => o.atvFiltro(a)) };
    const F = R.FAZ[id]; if (!F) throw new Error('Relatório desconhecido: ' + id);
    F(base, { S, cfg, y, hoje, ix, st, atvs, o });
    // todos os valores em euros saem com IVA (ou sem, se for essa a escolha em Definições); as colunas que fogem à regra dizem-no no título
    if (base.kpis.some((k) => k[2] === 'eur') || base.secoes.some((x) => (x.cols || []).some((c) => c.f === 'eur'))) base.subtitulo += ' · Valores ' + (C.ivaOn(cfg) ? 'com' : 'sem') + ' IVA';
    if (semLoc) (base.avisos = base.avisos || []).push('Este relatório é de toda a unidade de exploração: não usa a localização escolhida.');
    if (ids) {
      base.avisos = base.avisos || [];
      if (!ids.length) base.avisos.push('Nenhuma subparcela corresponde à localização escolhida.');
      else if (S._loc && S._loc.fGeral > 0 && /^(rentabilidade|custos)$/.test(id)) base.avisos.push('Custos sem subparcela entram com a parte proporcional à área escolhida (' + Math.round(S._loc.fGeral * 1000) / 10 + ' % da área). Registos partilhados com outras subparcelas entram só com a parte da área escolhida.');
      if (id === 'vendas') base.avisos.push('Com uma localização escolhida, a lista mostra as vendas ligadas a essas subparcelas, aos seus lotes ou às suas frutas.');
    }
    base.secoesDisp = base.secoes.map((x) => x.titulo);
    if (o.semSecoes && o.semSecoes.length) base.secoes = base.secoes.filter((x) => !o.semSecoes.includes(x.titulo));
    if (o.semGraficos) base.secoes = base.secoes.filter((x) => x.tipo !== 'grafico');
    if (o.semKpis) base.kpis = [];
    if (o.semTotais) base.secoes.forEach((x) => { delete x.tot; });
    if (o.orientacao) base.orientacao = o.orientacao;
    return base;
  };
  R.FAZ = {};
  R.SEM_LOC = new Set(['fruta', 'tempos']);

  // inimigo a combater: o da aplicação; quando os produtos têm inimigos diferentes, diz qual é o de cada um
  const alvoDe = (a, ls, ix) => { const ms = ls.map((l) => String(l.mot || a.alvo || '').trim()), u = [...new Set(ms.filter(Boolean))]; return u.length < 2 ? u[0] || '' : u.map((m) => m + ' (' + ls.filter((l, i) => ms[i] === m).map((l) => (ix.prod[l.p] || {}).nome || '?').join(', ') + ')').join('; '); };
  R.FAZ.caderno = (rp, { S, ix, atvs, hoje, o }) => {
    const cols = [T('N.º', 'n0', { semTotal: 1, fich: 1, w: 8 }), T('Data', 'data'), T('Subparcela(s)'), T('Cultura', 'txt', { sob: 1 }), T('Área (ha)', 'n3', { sob: 1 }), T('Alvo'), T('Calda (L)', 'n0', { sob: 1 }), T('Produto comercial', 'txt', { l: 2.2, mw: 27 }), T('N.º autorização', 'txt', { l: 1, sob: 1 }), T('Substância ativa', 'txt', { l: 1, sob: 1 }), T('Quantidade', 'n3', { l: 1.1 }), T('Un.', 'txt', { l: 1, cola: 1 }), T('Dose/ha', 'n3', { l: 1 }), T('IS (dias)', 'n0', { semTotal: 1, l: 0.8 }), T('Colher a partir de', 'data', { l: 1.35 }), T('Aplicador', 'txt', { mw: 22 }), T('Equipamento', 'txt', { sob: 1 }), T('Condições', 'txt', { sob: 1 })];
    const rows = [];
    let n = 0;
    atvs.filter((a) => (a.prods || []).some((l) => { const p = ix.prod[l.p]; return a.tipo === 'pulverizacao' || a.tipo === 'biologico' || (p && p.tipo === 'Fitossanitário'); })).forEach((a) => {
      const area = C.areaSubs(a.subs, ix);
      const cult = [...new Set((a.subs || []).map((s) => (ix.sub[s] || {}).cultura).filter(Boolean))].join(', ');
      // adubos e outros produtos na mesma aplicação só ficam de fora numa fertilização
      const ls = (a.prods || []).filter((l) => a.tipo !== 'fertilizacao' || (ix.prod[l.p] || {}).tipo === 'Fitossanitário'), alvo = alvoDe(a, ls, ix); if (!ls.length) return; n++;
      ls.forEach((l) => {
        const p = ix.prod[l.p] || {}, isd = C.isSubs(p, a.subs, ix);
        rows.push(comId(doGrupo([n, a.data, nomesSubs(a.subs, ix), cult, r3(area), alvo, a.calda ? Math.round(N(a.calda)) : '', p.nome || '?', p.num_aut || '', p.substancia || '', r3(l.q), p.unidade || '', area ? r3(N(l.q) / area) : '', isd || '', isd ? C.addDays(a.data, isd) : '',
          (a.trab || []).map((t) => { const w = ix.trab[t.t] || {}; return (w.nome || '?') + (w.num_aplicador ? ' (' + w.num_aplicador + ')' : ''); }).join(', '),
          (a.maq || []).map((m) => (ix.maq[m.m] || {}).nome || '?').join(', '), [a.temp !== '' && a.temp != null ? a.temp + ' °C' : '', a.vento !== '' && a.vento != null ? a.vento + ' km/h' : '', a.hum !== '' && a.hum != null ? a.hum + ' % HR' : ''].filter(Boolean).join(' · ')], a.id), a));
      });
    });
    rp.orientacao = 'l';
    rp.kpis = [['Aplicações', String(n)], ['Produtos diferentes', String(new Set(rows.map((r) => r[7])).size)], ['Substâncias ativas', String(new Set(rows.flatMap((r) => String(r[9]).split(/[,+]/).map((x) => x.trim()).filter(Boolean))).size)]];
    rp.secoes.push({ titulo: 'Registo de aplicações de produtos fitofarmacêuticos', nota: 'Cada aplicação aparece uma vez, com todos os produtos que foram na mesma calda. O n.º de autorização vem do catálogo SIFITO quando o produto foi adicionado a partir dele.', cols, rows });
    const op = (S.trab || []).filter((t) => t.num_aplicador);
    if (op.length) rp.secoes.push({ titulo: 'Aplicadores habilitados', cols: [T('Nome'), T('N.º de aplicador'), T('Função')], rows: op.map((t) => [t.nome, t.num_aplicador, t.funcao || '']) });
    rp.assinatura = o.responsavel || '';
  };

  R.FAZ.rentabilidade = (rp, { S, cfg, y }) => {
    const r0 = C.rentab(S, y, cfg);
    const comI = C.ivaOn(cfg), soCom = cfg && cfg.iva_modo === 'so_com', r = comI ? C.rentabCom(r0) : r0;
    rp.kpis = comI ? [['Receita com IVA', r.receitaTotal, 'eur'], ['Despesa com IVA', r.despesaTotal, 'eur'], ['Resultado com IVA', r.resultado, 'eur']].concat(soCom ? [] : [['Receita sem IVA', r0.receitaTotal, 'eur'], ['Despesa sem IVA', r0.despesaTotal, 'eur'], ['Resultado sem IVA', r0.resultado, 'eur']]).concat([['Área', r.area, 'ha'], ['Margem', r.margem, 'pct']]) : [['Receita', r.receitaTotal, 'eur'], ['Despesa', r.despesaTotal, 'eur'], ['Resultado', r.resultado, 'eur'], ['Resultado por ha', r.res_ha, 'eur'], ['Área', r.area, 'ha'], ['Margem', r.margem, 'pct']];
    const subs = r.rows.filter((x) => x.receita || x.despesa || x.area).sort((a, b) => b.res_ha - a.res_ha);
    rp.secoes.push({ tipo: 'grafico', titulo: 'Lucro ou prejuízo por hectare, por subparcela', itens: subs.map((x) => [x.nome, x.res_ha]), un: INTL.simb() + '/ha' });
    rp.secoes.push({ tipo: 'grafico', titulo: 'Lucro ou prejuízo por hectare, por cultura', itens: r.culturas.filter((x) => x.receita || x.despesa).map((x) => [x.cultura, x.res_ha]), un: INTL.simb() + '/ha' });
    rp.secoes.push({ tipo: 'grafico', titulo: 'Resultado por subparcela', itens: subs.slice().sort((a, b) => b.resultado - a.resultado).map((x) => [x.nome, x.resultado]), un: INTL.simb() });
    const cs = [T('Cultura'), T('Subparcelas', 'n0'), T('Área (ha)', 'n3'), T('Colhido (kg)', 'n0'), T('Receita', 'eur'), T('Despesa', 'eur'), T('Resultado', 'eur'), T('Resultado/ha', 'eur', { semTotal: 1 }), T('Custo €/kg', 'n3', { semTotal: 1 })];
    const rc = r.culturas.map((g) => [g.cultura, g.n, r3(g.area), Math.round(g.kg), r2(g.receita + g.outras), r2(g.despesa), r2(g.resultado), r2(g.res_ha), g.kg ? r3(g.custo_kg) : '']);
    const tc = tot(cs, rc); tc[7] = r.area ? r2(rc.reduce((t, x) => t + x[6], 0) / rc.reduce((t, x) => t + x[2], 0)) : '';
    rp.secoes.push({ titulo: 'Por cultura', cols: cs, rows: rc, tot: tc });
    const c2 = [T('Subparcela'), T('Cultura'), T('Área (ha)', 'n3'), T('kg'), T('kg/ha', 'n0', { semTotal: 1 }), T('Receita', 'eur'), T('Despesa', 'eur'), T('Resultado', 'eur'), T('Resultado/ha', 'eur', { semTotal: 1 }), T('Custo €/kg', 'n3', { semTotal: 1 }), T('Venda €/kg', 'n3', { semTotal: 1 })];
    c2[3].f = 'n0';
    const rs = subs.map((x) => [x.nome, x.cultura, r3(x.area), Math.round(x.kg), Math.round(x.kg_ha), r2(x.receita + x.outras), r2(x.despesa), r2(x.resultado), r2(x.res_ha), x.kg ? r3(x.custo_kg) : '', x.kg ? r3(x.rec_kg) : '']);
    rp.secoes.push({ titulo: 'Por subparcela', cols: c2, rows: rs, tot: tot(c2, rs), nota: comI ? 'Valores com IVA, à taxa gravada em cada registo.' : '' });
    const c3 = [T('Subparcela'), T('Produtos', 'eur'), T('Mão de obra', 'eur'), T('Equipamentos', 'eur'), T('Serviços', 'eur'), T('Infraestrutura', 'eur'), T('Outros', 'eur'), T('Amortizações', 'eur'), T('Gerais repartidos', 'eur'), T('Despesa', 'eur')];
    const rd = subs.filter((x) => x.despesa).map((x) => [x.nome, r2(x.pr), r2(x.mo), r2(x.eq), r2(x.sv), r2(x.inf), r2(x.out), r2(x.am), r2(x.rep), r2(x.despesa)]);
    if (r.modo === 'nao' && r.geralTot) rd.push(['Custos gerais (sem subparcela)', r2(r.geral.pr), r2(r.geral.mo), r2(r.geral.eq), r2(r.geral.sv), r2(r.geral.inf), r2(r.geral.out), r2(r.geral.am), 0, r2(r.geralTot)]);
    rp.secoes.push({ titulo: 'Composição da despesa', cols: c3, rows: rd, tot: tot(c3, rd), nota: r.modo === 'nao' ? 'Os custos sem subparcela não foram repartidos: entram só no resultado da exploração.' : 'Os custos gerais foram repartidos pelas subparcelas ' + (r.modo === 'plantas' ? 'pelo número de plantas.' : 'pela área.') });
    if (r.semColheita > 0.5) rp.avisos = ['Há ' + INTL.moeda(String(Math.round(r.semColheita))) + ' de vendas sem colheita registada que lhes corresponda: entram na receita da exploração mas não em nenhuma subparcela.'];
    if (C.semVendaTxt(r)) rp.avisos = (rp.avisos || []).concat([C.semVendaTxt(r)]);
  };

  R.FAZ.custos = (rp, { S, cfg, y, ix, st, atvs }) => {
    const r0 = C.rentab(S, y, cfg), comI = C.ivaOn(cfg), soCom = cfg && cfg.iva_modo === 'so_com', r = comI ? C.rentabCom(r0) : r0;
    const K = [['pr', 'Produtos'], ['mo', 'Mão de obra'], ['eq', 'Equipamentos'], ['sv', 'Serviços'], ['inf', 'Infraestrutura'], ['out', 'Outros'], ['am', 'Amortizações']];
    const totCat = K.map(([k, t]) => [t, r2(r.rows.reduce((s, x) => s + x[k], 0) + r.geral[k])]).filter((x) => x[1]);
    const total = totCat.reduce((t, x) => t + x[1], 0);
    rp.kpis = [['Despesa total' + (comI ? ' com IVA' : ''), total, 'eur']].concat(comI && !soCom ? [['Despesa total sem IVA', r0.despesaTotal, 'eur']] : []).concat([ ['Por hectare', r.area ? total / r.area : 0, 'eur'], ['Custos sem subparcela', r.geralTot, 'eur']]);
    rp.secoes.push({ tipo: 'grafico', titulo: 'Despesa por categoria', itens: totCat, un: INTL.simb() });
    rp.secoes.push({ titulo: 'Por categoria', cols: [T('Categoria'), T('Valor', 'eur'), T('Peso', 'pct')], rows: totCat.map((x) => [x[0], x[1], total ? x[1] / total : 0]), tot: ['Total', r2(total), 1] });
    const ca = [T('Data', 'data'), T('Atividade'), T('Operação'), T('Subparcelas'), T('Produtos', 'eur'), T('Mão de obra', 'eur'), T('Máquinas', 'eur'), T('Serviço', 'eur'), T('Total', 'eur')].concat(comI && !soCom ? [T('Total s/ IVA', 'eur')] : []), z = (k, c) => r2(comI ? k[c + '_iva'] : k[c]);
    const ra = atvs.map((a) => { const k = C.custoAtv(a, ix, st, cfg); return [a.data, C.tipoNome(a.tipo), a.operacao || '', nomesSubs(a.subs, ix) || 'Geral', z(k, 'pr'), z(k, 'mo'), z(k, 'eq'), z(k, 'sv'), z(k, 'total')].concat(comI && !soCom ? [r2(k.total)] : []); }).map((r, i) => comId(r, atvs[i])).filter((x) => x[8]);
    rp.secoes.push({ titulo: 'Custos das atividades', cols: ca, rows: ra, tot: tot(ca, ra) });
    const cc = [T('Data', 'data'), T('Descrição'), T('Categoria'), T('Subparcelas'), T('Fornecedor'), T('Pago'), T('Valor', 'eur')].concat(comI && !soCom ? [T('Valor s/ IVA', 'eur')] : []);
    const rc = (S.custo || []).filter((c) => C.inCamp(c.data, y, cfg)).sort(porData).map((c) => [c.data, c.desc || '', c.cat || '', nomesSubs(c.subs, ix) || 'Geral', c.fornecedor || '', c.pago || '', r2(!comI ? c.valor : N(c.valor_iva) > 0 ? N(c.valor_iva) : C.comIva(c.valor, C.ivaCusto(c, cfg)))].concat(comI && !soCom ? [r2(c.valor)] : []));
    rp.secoes.push({ titulo: 'Outros custos', cols: cc, rows: rc, tot: tot(cc, rc) });
    const ci = [T('Compra', 'data'), T('Descrição'), T('Tipo'), T('Valor', 'eur'), T('Vida útil (anos)', 'n0', { semTotal: 1 }), T('Neste período', 'eur')];
    const ri = (S.inv || []).sort(porData).map((i) => [i.data, i.desc || '', i.cat || '', r2(vI(cfg, i.valor, C.ivaInv(i, cfg))), N(i.vida) || '', r2(vI(cfg, C.amortizacao(i, y, cfg), C.ivaInv(i, cfg)))]);
    rp.secoes.push({ titulo: 'Investimentos e amortização', cols: ci, rows: ri, tot: tot(ci, ri), nota: (cfg.invest_modo === 'total' ? 'O investimento entra todo na data da compra.' : 'Amortização em linha reta pela vida útil.') });
    rp.orientacao = 'l';
  };

  R.FAZ.atividades = (rp, { cfg, ix, st, atvs }) => {
    const cols = [T('Início', 'data'), T('Hora de início', 'txt', { sob: 1 }), T('Fim', 'data'), T('Hora de fim', 'txt', { sob: 1 }), T('Tipo'), T('Operação', 'txt', { sob: 1 }), T('Subparcelas'), T('Área (ha)', 'n3', { sob: 1 }), T('Produtos'), T('Trabalhadores'), T('Horas MO', 'n1', { sob: 1 }), T('Equipamentos'), T('Horas máq.', 'n1', { sob: 1 }), T('Custo', 'eur'), T('Notas')];
    const hs = (xs) => r2((xs || []).reduce((t, l) => t + N(l.h), 0)), quem = (xs, m, k) => { const g = new Map(); (xs || []).forEach((l) => { const n = (m[l[k]] || {}).nome || '?'; g.set(n, N(g.get(n)) + N(l.h)); }); return [...g].map(([n, h]) => n + (h ? ' ' + INTL.dec(r2(h)) + ' h' : '')).join('; '); };
    const rows = atvs.map((a) => [a.data, a.hora_ini ? INTL.hora(a.hora_ini) : '', a.tipo === 'contador' ? '' : a.data_fim && a.data_fim > a.data ? a.data_fim : a.data, a.tipo !== 'contador' && a.hora_fim ? INTL.hora(a.hora_fim) : '', C.tipoNome(a.tipo), a.operacao || '', nomesSubs(a.subs, ix) || 'Geral', r3(C.areaAtv(a, ix)), (a.prods || []).map((l) => ((ix.prod[l.p] || {}).nome || '?') + ' ' + INTL.dec(r3(l.q)) + ' ' + ((ix.prod[l.p] || {}).unidade || '')).join('; '), quem(a.trab, ix.trab, 't'), hs(a.trab), quem(a.maq, ix.maq, 'm'), hs(a.maq), r2(C.custoAtv(a, ix, st, cfg)[C.ivaOn(cfg) ? 'total_iva' : 'total']), [a.alvo, a.alvos, a.motivo, a.estado, a.praga, a.nivel, a.kg ? a.kg + ' kg' : '', a.lote, a.rec_num, a.responsavel, a.notas].filter(Boolean).join(' · ')]);
    rows.forEach((r, i) => comId(r, atvs[i]));
    const t = tot(cols, rows); t[7] = '';
    const porTipo = {}; atvs.forEach((a) => { const k = a.tipo || ''; porTipo[k] = (porTipo[k] || 0) + 1; });
    rp.kpis = [['Atividades', String(atvs.length)], ['Custo calculado', soma(rows, 13), 'eur'], ['Horas de mão de obra', soma(rows, 10), 'n1']];
    rp.secoes.push({ titulo: 'Atividades por tipo', cols: [T('Tipo'), T('Registos', 'n0')], rows: Object.entries(porTipo).map(([k, n]) => [C.tipoNome(k), n]) });
    rp.secoes.push({ titulo: 'Registo de atividades', cols, rows, tot: t });
    rp.orientacao = 'l';
  };

  R.FAZ.colheitas = (rp, { S, cfg, y, ix, atvs }) => {
    const r = C.rentab(S, y, cfg);
    const col = atvs.filter((a) => a.tipo === 'colheita');
    const cs = [T('Subparcela'), T('Cultura'), T('Área (ha)', 'n3'), T('Colhido (kg)', 'n0'), T('kg/ha', 'n0', { semTotal: 1 }), T('Previsto (kg)', 'n0'), T('% do previsto', 'pct', { semTotal: 1 })];
    const rs = r.rows.filter((x) => x.kg || x.prev_kg).sort((a, b) => b.kg_ha - a.kg_ha).map((x) => [x.nome, x.cultura, r3(x.area), Math.round(x.kg), Math.round(x.kg_ha), Math.round(x.prev_kg) || '', x.prev_kg ? x.kg / x.prev_kg : '']);
    rp.kpis = [['Colhido', Math.round(soma(rs, 3)), 'kg'], ['Registos de colheita', String(col.length)], ['Lotes', String(new Set(col.map((a) => a.lote).filter(Boolean)).size)]];
    rp.secoes.push({ tipo: 'grafico', titulo: 'Produção por hectare (kg/ha)', itens: rs.map((x) => [x[0], x[4]]), un: 'kg/ha' });
    rp.secoes.push({ titulo: 'Produção por subparcela', cols: cs, rows: rs, tot: tot(cs, rs) });
    const cl = [T('Data', 'data'), T('Fruta'), T('Subparcelas'), T('Lote'), T('Quilos', 'n0'), T('Embalagens'), T('Brix', 'n1', { semTotal: 1 }), T('Desperdício (kg)', 'n0')];
    const rl = col.map((a) => [a.data, a.fruta || '', nomesSubs(a.subs, ix), a.lote || '', Math.round(N(a.kg)), a.embalagens || '', a.brix !== '' && a.brix != null ? N(a.brix) : '', N(a.desperdicio) ? Math.round(N(a.desperdicio)) : '']);
    rl.forEach((r, i) => comId(r, col[i]));
    rp.secoes.push({ titulo: 'Registos de colheita', cols: cl, rows: rl, tot: tot(cl, rl) });
  };

  R.FAZ.vendas = (rp, { S, cfg, y, ix }) => {
    const val = (v) => vI(cfg, v.valor, C.ivaVenda(v, cfg)), valR = (v) => vI(cfg, v.valor, C.ivaReceita(v, cfg));
    const vs = (S.venda || []).filter((v) => C.inCamp(v.data, y, cfg)).sort(porData);
    const rec = (S.receita || []).filter((v) => C.inCamp(v.data, y, cfg)).sort(porData);
    const agr = (k) => { const m = {}; vs.forEach((v) => { const g = (m[v[k] || '—'] = m[v[k] || '—'] || [v[k] || '—', 0, 0, 0, 0]); g[1] += N(v.kg); g[2] += val(v); if (v.pago === 'Não') g[4] += val(v); }); return Object.values(m).map((g) => [g[0], Math.round(g[1]), r2(g[2]), g[1] ? r3(g[2] / g[1]) : '', r2(g[4])]).sort((a, b) => b[2] - a[2]); };
    const ca = (n) => [T(n), T('Quilos', 'n0'), T('Valor', 'eur'), T('€/kg', 'n3', { semTotal: 1 }), T('Por receber', 'eur')];
    const pf = agr('fruta'), pc = agr('cliente');
    const totV = vs.reduce((t, v) => t + val(v), 0), totR = rec.reduce((t, v) => t + valR(v), 0);
    rp.kpis = [['Vendas', totV, 'eur'], ['Outras receitas', totR, 'eur'], ['Quilos vendidos', Math.round(vs.reduce((t, v) => t + N(v.kg), 0)), 'kg'], ['Por receber', vs.filter((v) => v.pago === 'Não').reduce((t, v) => t + val(v), 0), 'eur']];
    const tf = tot(ca('Fruta'), pf); tf[3] = soma(pf, 1) ? r3(soma(pf, 2) / soma(pf, 1)) : '';
    rp.secoes.push({ titulo: 'Por fruta', cols: ca('Fruta'), rows: pf, tot: tf });
    rp.secoes.push({ titulo: 'Por cliente', cols: ca('Cliente'), rows: pc, tot: tot(ca('Cliente'), pc) });
    // embalagens entregues com a fruta: uma vez por venda, para não contarem duas vezes
    const juntas = C.vendasJuntas(vs, S), te = {}; juntas.forEach((g) => g.todas.forEach((e) => { te[e.tipo] = (te[e.tipo] || 0) + e.n; }));
    Object.entries(te).forEach(([t, n]) => rp.kpis.push([C.embPl(t, 2).replace(/^./, (z) => z.toUpperCase()) + ' entregues', INTL.loc(C.N(n))]));
    // as frutas da mesma fatura ou guia são uma só venda
    const cv = [T('Data', 'data'), T('Documento'), T('Cliente'), T('Embalagens entregues'), T('Recebido'), T('Fruta', 'txt', { l: 1.5 }), T('Lote', 'txt', { l: 1.2 }), T('Quilos', 'n0', { l: 1 }), T('Valor', 'eur', { l: 1.2 }), T('€/kg', 'n3', { semTotal: 1, l: 0.8 })];
    const rv = juntas.flatMap((g) => g.vs.map((v, i) => doGrupo([g.data, g.doc, g.cliente, i ? '' : C.embTxt(g.todas), [...new Set(g.vs.map((x) => x.pago || ''))].filter(Boolean).join(' / '), v.fruta || '', v.lote || (v.sub ? nomesSubs([v.sub], ix) : ''), Math.round(N(v.kg)), r2(val(v)), N(v.kg) ? r3(val(v) / N(v.kg)) : ''], g.k)));
    rp.secoes.push({ titulo: 'Vendas', cols: cv, rows: rv, tot: tot(cv, rv) });
    const cr = [T('Data', 'data'), T('Descrição'), T('Tipo'), T('Subparcelas'), T('Valor', 'eur')];
    const rr = rec.map((v) => [v.data, v.desc || '', v.tipo || '', nomesSubs(v.subs, ix) || 'Geral', r2(valR(v))]);
    rp.secoes.push({ titulo: 'Outras receitas', cols: cr, rows: rr, tot: tot(cr, rr) });
  };

  // Conta das embalagens: o que cada empresa entregou vazio, o que voltou com a fruta e o que falta devolver
  R.FAZ.embalagens = (rp, { S, cfg, y }) => {
    const E = C.embIx(S), cs = C.embContas(S, y, cfg, E), ms = C.embMovs(S, E).filter((x) => C.inCamp(x.data, y, cfg)).sort(porData), cap = (t) => C.embPl(t, 2).replace(/^./, (z) => z.toUpperCase());
    const M = { rec: 'Recebidas', fruta: 'Entregues com a fruta', vazias: 'Entregues sem venda', acerto: 'Acerto' };
    rp.kpis = [['Recebidas', cs.reduce((t, x) => t + x.rec, 0), 'n0'], ['Entregues com a fruta', cs.reduce((t, x) => t + x.fruta, 0), 'n0'], ['Entregues sem venda', cs.reduce((t, x) => t + x.vazias, 0), 'n0'], ['Por devolver', cs.reduce((t, x) => t + x.saldo, 0), 'n0']];
    const cc = [T('Empresa'), T('Embalagem'), T('Já tinha', 'n0'), T('Recebidas', 'n0'), T('Entregues com a fruta', 'n0'), T('Entregues sem venda', 'n0'), T('Acertos', 'n0'), T('Por devolver', 'n0'), T('Último movimento', 'data')];
    const rc = cs.map((x) => [x.empresa || 'Sem empresa indicada', cap(x.tipo), x.ant, x.rec, x.fruta, x.vazias, x.acerto, x.saldo, x.ult]);
    rp.secoes.push({ titulo: 'Conta por empresa', cols: cc, rows: rc, tot: tot(cc, rc), nota: 'Por devolver = já tinha + recebidas − entregues. Um número negativo quer dizer que saíram mais embalagens do que as que entraram: falta uma guia ou há um número errado.' });
    const cm = [T('Data', 'data'), T('Movimento'), T('Empresa'), T('Documento'), T('Fruta'), T('Quilos', 'n0'), T('Embalagem', 'txt', { l: 1.4 }), T('Entrou', 'n0', { l: 0.8 }), T('Saiu', 'n0', { l: 0.8 }), T('kg por embalagem', 'n0', { semTotal: 1, l: 1.1 })];
    // um documento com dois tipos de embalagem é um só movimento: a fruta e os quilos contam uma vez
    const nd = {}; ms.forEach((x) => { const k = x.col + '|' + x.id; (nd[k] = nd[k] || []).push(x); });
    const rm = [...new Set(ms.map((x) => x.col + '|' + x.id))].flatMap((k) => nd[k].map((x, i) => doGrupo([x.data, M[x.modo], x.empresa || '', x.codigo || '', i ? '' : x.fruta || '', x.kg && !i ? Math.round(x.kg) : '', cap(x.tipo), x.s > 0 ? x.n : '', x.s < 0 ? x.n : '', x.kg && nd[k].length === 1 ? Math.round(x.kg / x.n) : ''], k)));
    rp.secoes.push({ titulo: 'Movimentos', cols: cm, rows: rm, tot: tot(cm, rm) });
    rp.orientacao = 'l';
  };

  R.FAZ.stock = (rp, { S, cfg, y, ix, st }) => {
    const tS = C.taxasStock(S, cfg), tC = C.taxasCompra(S, cfg);
    const ci = [T('Produto'), T('Tipo'), T('Substância ativa'), T('Un.'), T('Entradas', 'n3'), T('Gasto', 'n3'), T('Stock', 'n3'), T('Stock mínimo', 'n3', { semTotal: 1 }), T('Preço médio', 'eur', { semTotal: 1 }), T('Valor', 'eur')];
    const ri = Object.values(st).filter((r) => r.p.tipo !== 'Embalagem' || (r.compras || []).length).sort((a, b) => String(a.p.nome || '').localeCompare(String(b.p.nome || ''))).map((r) => [r.p.nome, r.p.tipo || '', r.p.substancia || '', r.p.unidade || '', r3(r.ent), r3(r.sai), r3(r.stock), N(r.p.stock_min) || '', r2(vI(cfg, r.pm, tS(r.p))), r2(vI(cfg, r.valor, tS(r.p)))]);
    const t = cols0(ci, ri, [9]);
    rp.kpis = [['Produtos', String(ri.length)], ['Valor em armazém', soma(ri, 9), 'eur'], ['Abaixo do mínimo', String(ri.filter((r) => r[7] !== '' && r[6] < r[7]).length)]];
    rp.secoes.push({ titulo: 'Inventário', cols: ci, rows: ri, tot: t });
    const cm = [T('Data', 'data'), T('Produto'), T('Movimento'), T('Origem / destino'), T('Quantidade', 'n3', { semTotal: 1 }), T('Preço unitário', 'eur', { semTotal: 1 }), T('Valor', 'eur', { semTotal: 1 }), T('Lote'), T('Documento')];
    const rm = [];
    (S.compra || []).filter((c) => C.inCamp(c.data, y, cfg)).forEach((c) => rm.push([c.data, (ix.prod[c.prod] || {}).nome || '?', 'Entrada (compra)', c.fornecedor || '', r3(c.q), r2(vI(cfg, c.valor, tC(c))), c.lote || '', c.doc || '']));
    (S.atv || []).filter((a) => C.inCamp(a.data, y, cfg)).forEach((a) => (a.prods || []).forEach((l) => rm.push([a.data, (ix.prod[l.p] || {}).nome || '?', 'Saída (' + C.tipoNome(a.tipo).toLowerCase() + ')', nomesSubs(a.subs, ix) || 'Geral', -r3(l.q), st[l.p] || !C.vazio(l.pu) ? -r2(vI(cfg, C.valProd(l, a, st, cfg), C.ivaProdL(l, ix, cfg))) : '', '', ''])));
    // acertos, abastecimentos, transferências e outras saídas registadas em documentos
    const Es = C.embIx(S); (S.doc || []).filter((d) => d.ger && C.inCamp(d.data, y, cfg)).forEach((d) => { const ent = d.mov === 'Entrada', tm = d.tipo_mov || (ent ? 'Compra' : 'Venda'); if (ent && /^(Compra|Nota de crédito)$/.test(tm)) return; const s = ent || tm === 'Nota de crédito' ? 1 : -1; (d.linhas || []).forEach((l) => { if (!ix.prod[l.p] || C.embLinha(l, Es)) return; rm.push([d.data, ix.prod[l.p].nome, (s > 0 ? 'Entrada (' : 'Saída (') + tm.toLowerCase() + ')', d.entidade || '', r3(s * N(l.q_stock != null && l.q_stock !== '' ? l.q_stock : l.quantidade)), N(l.valor) ? r2(s * vI(cfg, l.valor, C.vazio(l.iva) ? tS(ix.prod[l.p]) : l.iva)) : '', l.lote || '', d.codigo || '']); }); });
    rm.sort((a, b) => String(a[0]).localeCompare(String(b[0])));
    rm.forEach((r) => r.splice(5, 0, pUn(r[5], r[4])));
    rp.secoes.push({ titulo: 'Movimentos de produtos no período', cols: cm, rows: rm });
    rp.orientacao = 'l';
  };
  const cols0 = (cols, rows, quais) => tot(cols, rows, 'Total', quais);

  // Unidades fertilizantes de cada subparcela (planear.js)
  R.nutrientes = (S, cfg, y, ix) => { if (!C.nutrientes && typeof require !== 'undefined') require('./planear.js'); return C.nutrientes(S, cfg, y, ix); };
  R.FAZ.fertilizacao = (rp, { S, cfg, y, ix, atvs }) => {
    const m = R.nutrientes(S, cfg, y, ix);
    const cols = [T('Subparcela'), T('Cultura'), T('Área (ha)', 'n3'), T('N (kg)', 'n1'), T('P₂O₅ (kg)', 'n1'), T('K₂O (kg)', 'n1'), T('N/ha', 'n1', { semTotal: 1 }), T('P₂O₅/ha', 'n1', { semTotal: 1 }), T('K₂O/ha', 'n1', { semTotal: 1 }), T('Aplicações', 'n0')];
    const rows = Object.entries(m).map(([s, g]) => { const x = ix.sub[s] || {}, a = N(x.area_ha); return [x.nome || '?', x.cultura || '', r3(a), r2(g.n), r2(g.p), r2(g.k), a ? r2(g.n / a) : '', a ? r2(g.p / a) : '', a ? r2(g.k / a) : '', g.apl]; }).sort((a, b) => String(a[0]).localeCompare(String(b[0])));
    rp.kpis = [['N aplicado', soma(rows, 3), 'kg'], ['P₂O₅ aplicado', soma(rows, 4), 'kg'], ['K₂O aplicado', soma(rows, 5), 'kg']];
    rp.secoes.push({ tipo: 'grafico', titulo: 'Azoto (N) por hectare', itens: rows.map((r) => [r[0], N(r[6])]), un: 'kg N/ha' });
    rp.secoes.push({ titulo: 'Unidades fertilizantes por subparcela', cols, rows, tot: tot(cols, rows), nota: 'Calculado com a riqueza (%) de cada produto. Produtos em litros contam como quilos.' });
    const cf = [T('N.º', 'n0', { semTotal: 1, fich: 1, w: 9 }), T('Data', 'data'), T('Tipo'), T('Subparcelas'), T('Produto', 'txt', { l: 2.2 }), T('Quantidade', 'n3', { semTotal: 1, l: 1.1 }), T('Un.', 'txt', { l: 1, cola: 1 }), T('N-P-K (%)', 'txt', { l: 1 })];
    const rf = atvs.filter((a) => (a.tipo === 'fertilizacao' || a.tipo === 'rega') && (a.prods || []).length).flatMap((a, n) => a.prods.map((l) => { const p = ix.prod[l.p] || {}; return comId(doGrupo([n + 1, a.data, C.tipoNome(a.tipo), nomesSubs(a.subs, ix), p.nome || '?', r3(l.q), p.unidade || '', [p.n, p.p2o5, p.k2o].map((v) => N(v)).join('-')], a.id), a); }));
    rp.secoes.push({ titulo: 'Fertilizações e fertirregas', cols: cf, rows: rf });
    rp.orientacao = 'l';
  };

  R.FAZ.fitossanidade = (rp, { S, cfg, y, ix, atvs, hoje }) => {
    const SF = SFm();
    const m = {}, fito = (a, p) => p && (p.tipo === 'Fitossanitário' || a.tipo === 'pulverizacao');
    atvs.filter((a) => (a.prods || []).length).forEach((a) => (a.prods || []).forEach((l) => {
      const p = ix.prod[l.p]; if (!fito(a, p)) return;
      (a.subs || []).forEach((s) => { const k = s + '|' + l.p; const g = (m[k] = m[k] || { s, sa: p.substancia || '(sem substância)', prod: p.nome, dias: new Set(), ult: '', isAte: '', max: C.limDe(p, ix.sub[s], 'n'), ciclos: {} }); g.dias.add(a.data); if (a.data > g.ult) g.ult = a.data; const isD = C.limDe(p, ix.sub[s], 'is'), fim = isD ? C.addDays(a.data, isD) : ''; if (fim > g.isAte) g.isAte = fim; });
    }));
    // o máximo é por ciclo cultural: conta os dias de aplicação de cada ciclo que as datas apanham, mesmo os que ficam fora das datas escolhidas
    const ciclos = new Set(atvs.map((a) => C.camp(a.data, cfg)));
    (S.atv || []).filter((a) => a.data && (a.prods || []).length && ciclos.has(C.camp(a.data, cfg))).forEach((a) => (a.prods || []).forEach((l) => { if (!fito(a, ix.prod[l.p])) return; (a.subs || []).forEach((s) => { const g = m[s + '|' + l.p], y1 = C.camp(a.data, cfg); if (g) (g.ciclos[y1] = g.ciclos[y1] || new Set()).add(a.data); }); }));
    Object.values(m).forEach((g) => { g.n = g.dias.size; g.pior = Math.max(0, ...Object.values(g.ciclos).map((x) => x.size)); });
    const cols = [T('Subparcela'), T('Substância ativa'), T('Produto', 'txt', { sob: 1 }), T('Aplicações', 'n0'), T('Mais num ciclo cultural', 'n0', { semTotal: 1 }), T('Máx. por ciclo cultural', 'n0', { semTotal: 1 }), T('Última', 'data'), T('IS termina', 'data'), T('Situação')];
    const rows = Object.values(m).sort((a, b) => ((ix.sub[a.s] || {}).nome || '').localeCompare((ix.sub[b.s] || {}).nome || '') || String(a.sa || '').localeCompare(String(b.sa || '')) || String(a.prod || '').localeCompare(String(b.prod || ''))).map((g) => [(ix.sub[g.s] || {}).nome || '?', g.sa, g.prod, g.n, g.pior, g.max || '', g.ult, g.isAte, (g.max && g.pior > g.max ? 'Acima do máximo · ' : '') + (g.isAte && g.isAte > hoje ? 'Em intervalo de segurança' : 'Pode colher')]);
    const em = rows.filter((r) => r[7] && r[7] > hoje);
    rp.kpis = [['Substâncias ativas', String(new Set(rows.map((r) => r[1])).size)], ['Subparcelas em IS hoje', String(new Set(em.map((r) => r[0])).size)], ['Acima do máximo', String(rows.filter((r) => /Acima/.test(r[8])).length)]];
    rp.secoes.push({ titulo: 'Substâncias ativas por subparcela', cols, rows, nota: '«Mais num ciclo cultural» são os dias de aplicação no ciclo em que o produto foi aplicado mais vezes: é esse número que se compara com o máximo do rótulo.' });
    const obs = atvs.filter((a) => a.tipo === 'observacao' && (a.praga || a.nivel || a.capturas));
    rp.secoes.push({ titulo: 'Observações de pragas e doenças', cols: [T('Data', 'data'), T('Subparcelas'), T('Praga ou doença'), T('Nível'), T('Capturas', 'n0'), T('Estado fenológico')], rows: obs.map((a) => comId([a.data, nomesSubs(a.subs, ix), a.praga || '', a.nivel || '', N(a.capturas) || '', a.estado || ''], a)) });
    if (SF) rp.nota = 'O número máximo de aplicações e o IS vêm da ficha do produto (catálogo SIFITO quando disponível).';
    rp.orientacao = 'l';
  };

  // Cada produto aplicado, por subparcela, comparado com os limites oficiais da cultura (ou com os da ficha, se mais exigentes).
  R.FAZ.registoue = (rp, { S, ix, atvs }) => {
    const RU = RUm(), ls = RU.linhas(S, atvs, ix), gs = RU.porTrat(ls), inc = gs.filter((g) => g.falta.size), id = (x) => ({ id: x.a });
    rp.orientacao = 'l';
    rp.kpis = [['Tratamentos', String(gs.length)], ['Com todos os dados', String(gs.length - inc.length)], ['Por completar', String(inc.length)]];
    // cada tratamento aparece uma vez, com as subparcelas e os produtos dele; as colunas são as do modelo da DGAV
    const nt = new Map(gs.map((g, i) => [g.id, i + 1])), sub = new Set([1, 2, 3, 5, 12]), prod = new Set([7, 8, 9, 10, 11]), linha = (r, x) => { Object.defineProperty(r, 'sg', { value: String(x.s), enumerable: false }); return comId(doGrupo(r, x.a), id(x)); };
    const repete = (x, i) => i > 0 && ls[i - 1].a === x.a && ls[i - 1].s === x.s;
    rp.secoes.push({ titulo: 'Tratamento de superfícies', nota: 'Cada tratamento aparece uma vez, com as subparcelas e os produtos aplicados. * Localização: n.º de parcelário (iSIP) ou, quando não existe, latitude; longitude. Conservar pelo menos 3 anos (Lei n.º 26/2013, artigo 17.º).',
      cols: [T('N.º', 'n0', { semTotal: 1, w: 8 })].concat(RU.CAB.map((h, i) => T(h, i === 5 ? 'n3' : i === 12 ? 'n0' : 'txt', { semTotal: 1, ...(sub.has(i) ? { sg: 1 } : prod.has(i) ? { l: 1 } : {}) }))), rows: ls.map((x) => linha([nt.get(x.a)].concat(RU.linhaDgav(x)), x)),
      tela: { cols: [T('Data', 'data'), T('Inimigo'), T('N.º de aplicador'), T('Subparcela', 'txt', { l: 1.5 }), T('Cultura', 'txt', { l: 1, sob: 1 }), T('BBCH', 'txt', { l: 1, sob: 1, rot: 1 }), T('Área (ha)', 'n3', { l: 0.9 }), T('Calda (L)', 'n0', { l: 1, sob: 1 }), T('Produto', 'txt', { l: 2 }), T('N.º autorização', 'txt', { l: 1, sob: 1 }), T('Quantidade', 'n3', { l: 1 }), T('Un.', 'txt', { l: 1, cola: 1 }), T('Dose/ha', 'n3', { l: 1, sob: 1 }), T('Estabelecimento de venda', 'txt', { l: 1.6 }), T('N.º de autorização de exercício de atividade', 'txt', { l: 1, sob: 1 })],
        rows: ls.map((x, i) => linha([x.data, x.inimigo, x.aplicador].concat(repete(x, i) ? ['', '', '', '', ''] : [x.sub, x.cultura + (x.oepp ? ' (' + x.oepp + ')' : ''), x.bbch, x.area, x.calda || ''], [x.produto, x.num_aut, x.q, x.un, x.dose || '', x.estab, x.estab_num]), x)) } });
    if (inc.length) rp.secoes.push({ titulo: 'Dados em falta', cols: [T('Data', 'data'), T('Subparcelas'), T('Produtos'), T('Falta')], rows: inc.map((g) => comId([g.data, [...new Set(g.linhas.map((x) => x.sub))].join(' + '), [...new Set(g.linhas.map((x) => x.produto))].join(', '), Object.keys(RU.FALTAS).filter((f) => g.falta.has(f)).map((f) => RU.FALTAS[f]).join(', ')], g)) });
    rp.folhas = RU.folhas(ls, rp.cab);
  };

  R.FAZ.conformidade = (rp, { S, cfg, ix, atvs }) => {
    const colh = (S.atv || []).filter((a) => a.tipo === 'colheita').sort((a, b) => String(a.data || '').localeCompare(String(b.data || ''))), dias = {}, grupos = [];
    const semL = new Set(), dose = new Set(), aMais = new Set(), is = new Set(); // contam-se aplicações, não produtos nem subparcelas
    const cols = [T('N.º', 'n0', { semTotal: 1, fich: 1, w: 8 }), T('Data', 'data'), T('Produto', 'txt', { l: 1.9, jr: 1, mw: 27 }), T('N.º autorização', 'txt', { l: 1, sob: 1, jr: 1 }), T('Subparcelas', 'txt', { l: 1.9 }), T('Cultura', 'txt', { l: 1, sob: 1 }), T('Dose/ha', 'n3', { semTotal: 1, l: 1.1 }), T('Un.', 'txt', { l: 1, cola: 1 }), T('Dose máx.', 'n3', { semTotal: 1, l: 1, sob: 1 }), T('Aplicação n.º', 'n0', { semTotal: 1, l: 0.9 }), T('Máx.', 'n0', { semTotal: 1, l: 1, sob: 1 }), T('IS (dias)', 'n0', { semTotal: 1, l: 0.7 }), T('Colher a partir de', 'data', { l: 1.35 }), T('Primeira colheita', 'data', { l: 1, sob: 1 }), T('Resultado', 'txt', { l: 1.7 })];
    atvs.filter((a) => (a.prods || []).length && a.tipo !== 'fertilizacao' && a.tipo !== 'rega').sort((a, b) => String(a.data || '').localeCompare(String(b.data || ''))).forEach((a) => {
      const area = C.areaAtv(a, ix), g = { linhas: [], falhas: [] }, n = grupos.length + 1;
      (a.prods || []).forEach((l) => {
        const p = ix.prod[l.p]; if (!p || p.tipo !== 'Fitossanitário') return;
        const iguais = new Map(); // subparcelas com a mesma cultura, os mesmos limites e o mesmo resultado ficam na mesma linha
        (a.subs || []).forEach((sid) => {
          const s = ix.sub[sid] || {}, k = l.p + '|' + sid + '|' + C.camp(a.data, cfg), ds = (dias[k] = dias[k] || new Set()); ds.add(a.data);
          const d = area > 0 ? N(l.q) / area : 0, mx = C.limDe(p, s, 'ha'), nx = C.limDe(p, s, 'n'), isd = C.limDe(p, s, 'is'), fim = isd ? C.addDays(a.data, isd) : '';
          const c1 = colh.find((c) => c.data >= a.data && (c.subs || []).includes(sid)), L = p.lim && p.lim.c && p.lim.c[C.chaveCult(s)], r = [];
          if (L && L.nao) r.push('Cultura sem uso autorizado no SIFITO');
          if (mx && d > mx * 1.01) { r.push('Dose acima da máxima'); dose.add(n); }
          if (nx && ds.size > nx) { r.push('Acima do n.º de aplicações'); aMais.add(n); }
          if (fim && c1 && c1.data < fim) { r.push('Colhido dentro do IS'); is.add(n); }
          const sem = !mx && !nx && !isd; if (sem && !r.length) semL.add(n);
          const row = [n, a.data, p.nome, p.num_aut || '', s.nome || '?', s.cultura || '', d ? r3(d) : '', p.unidade || '', mx || '', ds.size, nx || '', isd || '', fim, c1 ? c1.data : '', r.length ? r.join(' · ') : sem ? 'Sem limites conhecidos' : 'Dentro dos limites'];
          const q = JSON.stringify(row.filter((v, i) => i !== 4)), ja = iguais.get(q); if (ja) { ja[4] += ' + ' + row[4]; return; }
          iguais.set(q, comId(doGrupo(row, a.id), a)); g.linhas.push(row); if (r.length) g.falhas.push(row);
        });
      });
      if (g.linhas.length) grupos.push(g);
    });
    rp.orientacao = 'l';
    rp.kpis = [['Tratamentos verificados', String(grupos.length)], ['Dose acima da máxima', String(dose.size)], ['Acima do n.º de aplicações', String(aMais.size)], ['Colhido dentro do IS', String(is.size)], ['Sem limites conhecidos', String(semL.size)]];
    rp.secoes.push({ titulo: 'A confirmar', cols, rows: grupos.slice().reverse().flatMap((g) => g.falhas) }, { titulo: 'Todos os tratamentos', cols, rows: grupos.slice().reverse().flatMap((g) => g.linhas) });
    rp.nota = 'Limites de hoje do catálogo SIFITO (DGAV) para a cultura, ou os da ficha do produto quando são mais exigentes. Para tratamentos antigos conta o rótulo em vigor na data da aplicação, que pode ser diferente. Cada aplicação aparece uma vez, com os produtos e as subparcelas, e os totais contam aplicações.';
  };

  R.FAZ.rega = (rp, { S, ix, atvs }) => {
    const setores = {}; (S.setor || []).forEach((s) => { setores[s.id] = s; });
    const regas = atvs.filter((a) => a.tipo === 'rega');
    const m3de = (a) => { if (N(a.m3)) return N(a.m3); const s = setores[a.setor]; return s ? N(a.horas_rega) * (N(s.caudal_m3h) || N(s.emissores) * N(s.debito_lh) / 1000) : 0; };
    const porSub = {};
    regas.forEach((a) => { const ps = C.pesos(a.subs, ix); (ps.length ? ps : [['', 1]]).forEach(([s, w]) => { const g = (porSub[s] = porSub[s] || { m3: 0, h: 0, n: 0 }); g.m3 += m3de(a) * w; g.h += N(a.horas_rega); g.n++; }); });
    const cs = [T('Subparcela'), T('Setor'), T('Área (ha)', 'n3'), T('Regas', 'n0'), T('Horas', 'n1'), T('Água (m³)', 'n1'), T('mm', 'n1', { semTotal: 1 }), T('m³/ha', 'n0', { semTotal: 1 })];
    const rs = Object.entries(porSub).map(([s, g]) => { const x = ix.sub[s] || {}, a = N(x.area_ha); return [x.nome || (s ? '?' : 'Sem subparcela'), (setores[x.setor] || {}).nome || x.setor || '', a ? r3(a) : '', g.n, r2(g.h), r2(g.m3), a ? r2(g.m3 / (a * 10)) : '', a ? Math.round(g.m3 / a) : '']; }).sort((a, b) => String(a[0]).localeCompare(String(b[0])));
    rp.kpis = [['Regas registadas', String(regas.length)], ['Água aplicada', soma(rs, 5), 'm3'], ['Fertirregas', String(regas.filter((a) => (a.prods || []).length).length + new Set(atvs.filter((a) => a.tipo === 'fertilizacao' && /fertirrega/i.test(a.operacao || '')).map((a) => (a.regadr ? a.regadr.dispositivo + a.regadr.deposito + a.regadr.inicio : a.id))).size)]];
    rp.secoes.push({ tipo: 'grafico', titulo: 'Água aplicada por subparcela (mm)', itens: rs.map((r) => [r[0], N(r[6])]), un: 'mm' });
    rp.secoes.push({ titulo: 'Água por subparcela', cols: cs, rows: rs, tot: tot(cs, rs) });
    const cr = [T('Data', 'data'), T('Setor'), T('Subparcelas'), T('Duração (h)', 'n1'), T('Água (m³)', 'n1'), T('Contador (m³)', 'n1', { semTotal: 1 }), T('Fertirrega')];
    const rr = regas.map((a) => [a.data, (setores[a.setor] || {}).nome || '', nomesSubs(a.subs, ix), N(a.horas_rega) || '', r2(m3de(a)), N(a.contador) || '', (a.prods || []).map((l) => ((ix.prod[l.p] || {}).nome || '?') + ' ' + r3(l.q)).join('; ')]);
    rr.forEach((r, i) => comId(r, regas[i]));
    rp.secoes.push({ titulo: 'Registos de rega', cols: cr, rows: rr, tot: tot(cr, rr) });
  };

  R.FAZ.maodeobra = (rp, { cfg, ix, atvs }) => {
    const pt = {}, pm = {}, po = {}, ps = {};
    atvs.forEach((a) => (a.trab || []).forEach((l) => {
      const h = N(l.h), c = vI(cfg, C.valTrab(l, a, ix, cfg), C.ivaTrabL(l, cfg)), nm = (ix.trab[l.t] || {}).nome || '?';
      const ad = (m, k) => { const g = (m[k] = m[k] || [k, 0, 0]); g[1] += h; g[2] += c; };
      ad(pt, nm); ad(pm, mes(a.data)); ad(po, a.operacao || C.tipoNome(a.tipo));
      const daLinha = (l.subs || []).length ? l.subs : a.subs || []; // a linha pode ser só de algumas subparcelas do registo
      C.pesos(daLinha, ix).forEach(([s, w]) => { const k = (ix.sub[s] || {}).nome || '?'; const g = (ps[k] = ps[k] || [k, 0, 0]); g[1] += h * w; g[2] += c * w; });
      if (!daLinha.length) { const g = (ps.Geral = ps.Geral || ['Geral', 0, 0]); g[1] += h; g[2] += c; }
    }));
    const tab = (m, nome) => { const rows = Object.values(m).map((g) => [g[0], r2(g[1]), r2(g[2])]).sort((a, b) => (nome === 'Mês' ? String(a[0]).localeCompare(String(b[0])) : b[1] - a[1])); const cols = [T(nome), T('Horas', 'n1'), T('Custo', 'eur')]; return { titulo: 'Por ' + nome.toLowerCase(), cols, rows, tot: tot(cols, rows) }; };
    const t1 = tab(pt, 'Trabalhador');
    rp.kpis = [['Horas', soma(t1.rows, 1), 'n1'], ['Custo da mão de obra', soma(t1.rows, 2), 'eur'], ['Trabalhadores', String(t1.rows.length)]];
    rp.secoes.push({ tipo: 'grafico', titulo: 'Horas por trabalhador', itens: t1.rows.map((r) => [r[0], r[1]]), un: 'h' });
    rp.secoes.push(t1, tab(pm, 'Mês'), tab(po, 'Operação'), tab(ps, 'Subparcela'));
  };

  // Mão de obra: presenças (entradas, saídas, pausas e faltas) e registo diário de cada trabalhador.
  const horasP = (p) => { const [a, b] = [p.entrada, p.saida].map((x) => (/^\d{1,2}:\d{2}/.test(x || '') ? +x.slice(0, 2) + +x.slice(3, 5) / 60 : null)); return a != null && b != null ? Math.max(0, b - a - N(p.pausa_min) / 60) : 0; };
  R.FAZ.presencas = (rp, { S, cfg, y, ix }) => {
    const ps = (S.presenca || []).filter((p) => C.inCamp(p.data, y, cfg)).sort(porData);
    const cols = [T('Data', 'data'), T('Trabalhador'), T('Entrada'), T('Saída'), T('Pausa (min)', 'n0', { semTotal: 1 }), T('Horas', 'n2'), T('Justificação')];
    const rows = ps.map((p) => [p.data, (ix.trab[p.trab] || {}).nome || '?', p.entrada || '', p.saida || '', N(p.pausa_min) || '', r2(horasP(p)), p.justificacao || '']);
    const porT = {}; rows.forEach((r) => { const g = (porT[r[1]] = porT[r[1]] || [r[1], 0, 0, 0]); g[1] += 1; g[2] += r[5]; if (r[6]) g[3] += 1; });
    const ct = [T('Trabalhador'), T('Dias', 'n0'), T('Horas', 'n1'), T('Faltas / justificações', 'n0')], rt = Object.values(porT).map((g) => [g[0], g[1], r2(g[2]), g[3]]).sort((a, b) => b[2] - a[2]);
    rp.kpis = [['Presenças', String(rows.length)], ['Horas', soma(rows, 5), 'n1'], ['Trabalhadores', String(rt.length)]];
    rp.secoes.push({ titulo: 'Resumo por trabalhador', cols: ct, rows: rt, tot: tot(ct, rt) }, { titulo: 'Presenças', cols, rows, tot: tot(cols, rows) });
  };
  // colheita e vendas (fruta.js): anos de colheita que tocam no período
  R.FAZ.fruta = (rp, { S, cfg, y }) => {
    const [ini, fim] = C.range(y, cfg), a0 = +ini.slice(0, 4), a1 = +C.addDays(fim === '9999-12-31' ? '9999-12-30' : fim, -1).slice(0, 4), kg = (v) => INTL.loc(Math.round(v)) + ' kg';
    const ys = C.frutaAnos(S, cfg).filter((x) => x.ano >= a0 && x.ano <= a1).reverse(), fr = ys.flatMap((x) => x.frutas), S0 = (k) => fr.reduce((t, x) => t + x[k], 0);
    const nk = fr.some((x) => [x.colhido, x.vendido, x.faturar, x.entra - x.sai].some((v) => Math.abs(v - Math.round(v)) > 0.004)) ? 'n2' : 'n0'; // casas decimais só quando as há
    const cols = [T('Ano da colheita'), T('Fruta'), T('Colhido (kg)', nk), T('Vendido (kg)', nk), T('Em guias por faturar (kg)', nk), T('Acertos (kg)', nk), T('Diferença (kg)', nk), T('Estado')];
    const rows = fr.map((x) => [String(x.ano), x.fruta, r2(x.colhido), r2(x.vendido), r2(x.faturar), r2(x.entra - x.sai), r2(x.dif), x.estado]);
    rp.kpis = [['Colhido', S0('colhido'), 'kg'], ['Vendido', S0('vendido'), 'kg'], ['Acertos', S0('entra') - S0('sai'), 'kg'], ['Diferença', S0('dif'), 'kg']];
    rp.secoes.push({ titulo: 'Colhido e vendido por ano e por fruta', nota: 'A fruta vendida no ano seguinte, antes da nova colheita, conta no ano em que foi colhida.', cols, rows, tot: tot(cols, rows) });
    const p = []; fr.filter((x) => x.causas).forEach((x) => {
      x.causas.docs.forEach((d) => p.push([String(x.ano), x.fruta, 'Documento com mais de uma venda desta fruta', d.doc + ': ' + d.vs.map((v) => kg(v.kg)).join(', ')]));
      if (x.causas.dia) p.push([String(x.ano), x.fruta, 'Vendido antes de haver colheita que chegue', INTL.data(x.causas.dia.data) + ': ' + kg(x.causas.dia.vendido) + ' / ' + kg(x.causas.dia.colhido)]);
      if (!x.colhido) p.push([String(x.ano), x.fruta, 'Vendas sem colheita registada', kg(x.vendido)]);
    });
    if (p.length) rp.secoes.push({ titulo: 'Onde pode estar a diferença', nota: 'São pistas para conferir: nada foi alterado nos registos.', cols: [T('Ano da colheita'), T('Fruta'), T('O que se encontrou'), T('Pormenor')], rows: p });
    const ac = fr.flatMap((x) => x.acertos.map((a) => [String(x.ano), x.fruta, a.sentido === 'Entrada' ? r2(N(a.kg)) : -r2(N(a.kg)), a.motivo || '', a.notas || '']));
    if (ac.length) { const ca = [T('Ano da colheita'), T('Fruta'), T('Quilos', nk), T('Motivo'), T('Notas')]; rp.secoes.push({ titulo: 'Acertos', cols: ca, rows: ac, tot: tot(ca, ac) }); }
  };
  // registo de tempos de trabalho (tempos.js): uma folha por trabalhador e por mês; o.trab: ids dos trabalhadores escolhidos
  R.FAZ.tempos = (rp, { S, cfg, y, hoje, ix, o }) => {
    const TT = TTm(), [ini, fim] = C.range(y, cfg), a = ini.slice(0, 7), b = C.addDays(fim === '9999-12-31' ? hoje : fim, fim === '9999-12-31' ? 0 : -1), ate = b > hoje ? hoje : b;
    const so = o.trab && o.trab.length ? new Set(o.trab) : null, fs = TT.meses(S).filter((m) => m >= a && m <= ate.slice(0, 7)).reverse().flatMap((m) => TT.mes(S, cfg, m, so));
    const nome = (t) => (ix.trab[t] || {}).nome || '?', dSem = (d) => new Date(d + 'T00:00:00Z').toLocaleDateString(INTL.LOC(), { weekday: 'short', timeZone: 'UTC' }), hs = (m) => r2(m / 60);
    fs.sort((p, q) => nome(p.t).localeCompare(nome(q.t), 'pt') || String(p.mes || '').localeCompare(String(q.mes || '')));
    const cols = [T('Data', 'data'), T('Dia'), T('Início'), T('Intervalos'), T('Fim'), T('Horas', 'n2'), T('Origem'), T('Observações')];
    if (fs.length > 1) { const cr = [T('Trabalhador'), T('Mês'), T('Dias', 'n0'), T('Horas', 'n2'), T('Dias por completar', 'n0')], rr = fs.map((f) => [nome(f.t), INTL.data(f.mes), f.nd, hs(f.min), f.av]); rp.secoes.push({ titulo: 'Resumo', cols: cr, rows: rr, tot: tot(cr, rr) }); }
    fs.forEach((f) => {
      const rows = [];
      f.semanas.forEach((w) => {
        f.dias.filter((x) => x.d >= w.seg && x.d <= w.dom).forEach((x) => rows.push([x.d, dSem(x.d), x.turnos.length ? INTL.hora(TT.iniTxt(x)) : '', TT.pausasTxt(x, INTL.hora).join(', '), x.turnos.length ? INTL.hora(TT.fimTxt(x)) + (TT.diaSeg(x) ? ' (+1)' : '') : '', hs(x.horas), x.origem, [x.just, x.notas].concat(x.avisos.map(TT.avisoTxt)).filter(Boolean).map((z) => INTL.t(z)).join('. ')]));
        rows.push(['', '', '', '', 'Semana ' + w.n, hs(w.min), '', INTL.data(w.seg) + ' – ' + INTL.data(w.dom)]);
      });
      rp.secoes.push({ titulo: nome(f.t) + ' · ' + INTL.data(f.mes), cols, rows, tot: ['Total', '', '', '', '', hs(f.min), '', C.nq(f.nd, 'dia de trabalho', 'dias de trabalho')], folha: true, visto: ['Trabalhador', 'Entidade empregadora'] });
    });
    rp.kpis = [['Trabalhadores', String(new Set(fs.map((f) => f.t)).size)], ['Dias de trabalho', fs.reduce((t, f) => t + f.nd, 0), 'n0'], ['Horas', hs(fs.reduce((t, f) => t + f.min, 0)), 'n2'], ['Dias por completar', fs.reduce((t, f) => t + f.av, 0), 'n0']];
    rp.nota = (INTL.eDe('PT') ? 'Registo de tempos de trabalho do artigo 202.º do Código do Trabalho: horas de início e de fim e intervalos de cada dia, com o total por dia e por semana. Fica à mão para consulta imediata e guarda-se durante cinco anos. ' : '') + 'O total de cada semana conta de segunda a domingo, mesmo com dias de outro mês.';
    if (!fs.length) rp.secoes.push({ titulo: 'Registo de tempos de trabalho', cols, rows: [] });
  };
  R.FAZ.diario = (rp, { cfg, ix, atvs }) => {
    const m = {};
    atvs.forEach((a) => (a.trab || []).forEach((l) => { const nm = (ix.trab[l.t] || {}).nome || '?', k = a.data + '|' + nm; const g = (m[k] = m[k] || { d: a.data, nm, h: 0, c: 0, ops: new Set(), subs: new Set() }); g.h += N(l.h); g.c += vI(cfg, C.valTrab(l, a, ix, cfg), C.ivaTrabL(l, cfg)); g.ops.add(a.operacao || C.tipoNome(a.tipo) || a.tipo); (a.subs || []).forEach((s) => g.subs.add((ix.sub[s] || {}).nome || '?')); }));
    const cols = [T('Data', 'data'), T('Trabalhador'), T('Operações'), T('Subparcelas'), T('Horas', 'n2'), T('Custo', 'eur')];
    const rows = Object.values(m).sort((a, b) => String(a.d || '').localeCompare(String(b.d || '')) || String(a.nm || '').localeCompare(String(b.nm || ''), 'pt')).map((g) => [g.d, g.nm, [...g.ops].join(', '), [...g.subs].join(' + ') || 'Geral', r2(g.h), r2(g.c)]);
    rp.kpis = [['Dias de trabalho', String(new Set(rows.map((r) => r[0])).size)], ['Horas', soma(rows, 4), 'n1'], ['Custo', soma(rows, 5), 'eur']];
    rp.secoes.push({ titulo: 'Registo diário de trabalhadores', cols, rows, tot: tot(cols, rows), nota: 'Horas de cada trabalhador em cada dia, a partir das linhas de mão de obra das atividades.' });
    rp.orientacao = 'l';
  };
  // Análises de solo, água, folhas, seiva, fruto e resíduos, com os valores do laboratório.
  R.FAZ.analises = (rp, { ix, atvs }) => {
    const an = atvs.filter((a) => a.tipo === 'analise');
    const AN = (raiz.AGDR && raiz.AGDR.AN) || {};
    const valores = (a) => { const lst = AN[a.tipo_analise || 'Solo'] || []; const v = lst.filter(([k]) => a['an_' + k] != null && a['an_' + k] !== '').map(([k, l]) => l + ': ' + a['an_' + k]); (a.residuos || []).forEach((r) => { if (r && r.sa) v.push(r.sa + ': ' + (r.valor == null ? '' : r.valor) + ' mg/kg' + (r.lmr ? ' (LMR ' + r.lmr + ')' : '')); }); return v.length ? v.join('; ') : a.resultados || ''; };
    const tipos = [...new Set(an.map((a) => a.tipo_analise || 'Solo'))].sort();
    rp.kpis = [['Análises', String(an.length)]].concat(tipos.slice(0, 3).map((t) => [t, String(an.filter((a) => (a.tipo_analise || 'Solo') === t).length)]));
    if (!tipos.length) rp.secoes.push({ titulo: 'Análises', cols: [T('Data', 'data'), T('Subparcelas'), T('Laboratório'), T('Amostra'), T('Resultados')], rows: [] });
    tipos.forEach((t) => { const xs = an.filter((a) => (a.tipo_analise || 'Solo') === t); rp.secoes.push({ titulo: 'Análises de ' + t.toLowerCase(), cols: [T('Data', 'data'), T('Subparcelas'), T('Laboratório'), T('Amostra'), T('Resultados')], rows: xs.map((a) => comId([a.data, nomesSubs(a.subs, ix), a.lab || '', a.an_ref || '', valores(a)], a)) }); });
    rp.orientacao = 'l';
  };
  // Índice de vegetação: leituras de NDVI registadas em cada parcela.
  R.FAZ.ndvi = (rp, { S, cfg, y }) => {
    const cl = (v) => (v < 0.2 ? 'Solo nu ou água' : v < 0.4 ? 'Vigor baixo' : v < 0.6 ? 'Vigor moderado' : 'Vigor alto');
    const rows = []; const ult = [];
    (S.parc || []).slice().sort((a, b) => String(a.nome).localeCompare(String(b.nome), 'pt')).forEach((p) => { const ls = (Array.isArray(p.ndvi) ? p.ndvi : []).filter((x) => x && x.d && C.inCamp(x.d, y, cfg)).sort((a, b) => String(a.d || '').localeCompare(String(b.d || ''))); ls.forEach((x) => rows.push([x.d, p.nome, r3(p.area_ha), r2(x.v), cl(N(x.v))])); if (ls.length) ult.push([p.nome, r3(p.area_ha), ls[ls.length - 1].d, r2(ls[ls.length - 1].v), cl(N(ls[ls.length - 1].v)), ls.length]); });
    rp.kpis = [['Leituras', String(rows.length)], ['Parcelas com leituras', String(ult.length)], ['NDVI médio (última)', ult.length ? r2(ult.reduce((t, r) => t + r[3], 0) / ult.length) : '—', 'n2']];
    rp.secoes.push({ tipo: 'grafico', titulo: 'NDVI da última leitura', itens: ult.map((r) => [r[0], r[3]]), un: '' });
    rp.secoes.push({ titulo: 'Última leitura por parcela', cols: [T('Parcela'), T('Área (ha)', 'n3'), T('Data', 'data'), T('NDVI', 'n2', { semTotal: 1 }), T('Vigor'), T('Leituras', 'n0')], rows: ult }, { titulo: 'Todas as leituras', cols: [T('Data', 'data'), T('Parcela'), T('Área (ha)', 'n3', { semTotal: 1 }), T('NDVI', 'n2', { semTotal: 1 }), T('Vigor')], rows, nota: 'NDVI de −1 a 1: abaixo de 0,2 solo nu ou água; 0,2–0,4 vigor baixo; 0,4–0,6 moderado; 0,6 ou mais vigor alto (USGS).' });
  };
  R.FAZ.observacoes = (rp, { ix, atvs }) => {
    const obs = atvs.filter((a) => a.tipo === 'observacao');
    rp.orientacao = 'l';
    const nm = (xs, k) => (xs || []).map((l) => [l[k || 'nome'], l.nivel || l.fase || l.leitura].filter(Boolean).join(' ')).filter(Boolean).join('; ');
    const cols = [T('Data', 'data'), T('Subparcela(s)'), T('Cultura'), T('Estado fenológico'), T('Índice %', 'n0', { semTotal: 1 }), T('Pragas'), T('Doenças'), T('Auxiliares'), T('Armadilhas'), T('Perdas'), T('Notas')];
    const rows = obs.map((a) => { const cu = [...new Set((a.subs || []).map((s) => (ix.sub[s] || {}).cultura).filter(Boolean))].join(', ');
      return [a.data, nomesSubs(a.subs, ix), cu, a.estado || '', a.estado_pct === '' || a.estado_pct == null ? '' : N(a.estado_pct), [a.praga ? a.praga + (a.nivel ? ' ' + a.nivel : '') : '', nm(a.pragas)].filter(Boolean).join('; '), nm(a.doencas), nm(a.auxiliares), [a.capturas ? a.capturas + ' capturas' : '', nm(a.armadilhas, 'armadilha')].filter(Boolean).join('; '), (a.perdas || []).map((l) => [l.tipo, l.leitura, l.un, l.causa].filter(Boolean).join(' ')).join('; '), a.notas || a.desc || '']; });
    const fen = {}; obs.forEach((a) => { if (!a.estado) return; (a.subs || []).forEach((s) => { if (!fen[s] || fen[s].data <= a.data) fen[s] = { data: a.data, e: a.estado }; }); });
    const rf = Object.entries(fen).map(([s, x]) => [(ix.sub[s] || {}).nome || '?', (ix.sub[s] || {}).cultura || '', x.e, x.data]).sort((a, b) => String(a[0]).localeCompare(String(b[0])));
    rp.kpis = [['Observações', obs.length, 'n'], ['Subparcelas observadas', new Set(obs.flatMap((a) => a.subs || [])).size, 'n'], ['Com pragas ou doenças', obs.filter((a) => a.praga || (a.pragas || []).length || (a.doencas || []).length).length, 'n']];
    rp.secoes.push({ titulo: 'Último estado fenológico de cada subparcela', cols: [T('Subparcela'), T('Cultura'), T('Estado fenológico'), T('Data', 'data')], rows: rf });
    rows.forEach((r, i) => comId(r, obs[i]));
    rp.secoes.push({ titulo: 'Observações', cols, rows });
  };
  R.FAZ.compras = (rp, { S, cfg, y }) => {
    rp.orientacao = 'l';
    const Eb = C.embIx(S), docs = (S.doc || []).filter((d) => C.inCamp(d.data, y, cfg) && !C.ehDocEmb(d, Eb) && !C.ehMovStock(d)).sort(porData); // as guias só de embalagens têm o seu relatório; os acertos e abastecimentos estão no do stock
    const idD = new Set((S.doc || []).map((d) => d.id)), cmp = (S.compra || []).filter((c) => C.inCamp(c.data, y, cfg) && !idD.has(C.docDaVenda(c))).sort(porData); // as que nascem de um documento já lá estão
    const pn = (id) => ((S.prod || []).find((p) => p.id === id) || {}).nome || '';
    const pu = (id) => ((S.prod || []).find((p) => p.id === id) || {}).unidade || '';
    const dT = C.docTotais(S, cfg), ivaD = (d) => dT(d).iva, totD = (d) => dT(d).base, tC = C.taxasCompra(S, cfg), civa = (c) => C.comIva(c.valor, tC(c)), P = Object.fromEntries((S.prod || []).map((p) => [p.id, p]));
    const vL = (d, l) => { const t = dT(d); return !C.ivaOn(cfg) ? N(l.valor) : t.semTaxa && t.base ? N(l.valor) * t.total / t.base : C.comIva(l.valor, C.vazio(l.iva) ? C.taxaProd(P[l.p], cfg) : l.iva); };
    const cd = [T('Data', 'data'), T('Movimento'), T('Tipo'), T('Número'), T('Entidade'), T('NIF'), T('Linhas', 'n0'), T('Sem IVA', 'eur'), T('IVA', 'eur'), T('Total', 'eur'), T('Pago'), T('Vencimento', 'data')];
    const rd = docs.map((d) => { const t = totD(d), iva = ivaD(d); return [d.data, d.mov || '', d.tipo_mov || d.tipo_doc || '', d.codigo || '', d.entidade || '', d.nif || '', (d.linhas || []).length + (d.servicos || []).length, r2(t), r2(iva), r2(t + iva), d.pago || '', d.data_venc || '']; });
    const ent = {}; docs.forEach((d) => { const k = (d.mov || '') + '|' + (d.entidade || '—'); const g = (ent[k] = ent[k] || [k.split('|')[1], k.split('|')[0], 0, 0]); g[2]++; g[3] += totD(d) + ivaD(d); });
    cmp.forEach((c) => { const k = 'Entrada|' + (c.fornecedor || '—'); const g = (ent[k] = ent[k] || [k.split('|')[1], 'Entrada', 0, 0]); g[2]++; g[3] += civa(c); });
    const re = Object.values(ent).map((g) => [g[0], g[1], g[2], r2(g[3])]).sort((a, b) => b[3] - a[3]);
    // as linhas compradas à embalagem contam-se na medida do produto (L ou kg)
    const medida = (l) => (l.p && l.q_stock != null && l.q_stock !== '' ? { q: N(l.q_stock), un: pu(l.p) || l.unidade || '' } : { q: N(l.quantidade), un: l.unidade || l.un || pu(l.p) || '' });
    const pr = {}; docs.forEach((d) => (d.linhas || []).filter((l) => !C.embLinha(l, Eb)).forEach((l) => { const n = pn(l.p) || l.produto || l.desc || '—'; const k = (d.mov || '') + '|' + n; const m = medida(l), g = (pr[k] = pr[k] || [n, d.mov || '', 0, m.un, 0]); g[2] += m.q; g[4] += vL(d, l); }));
    cmp.forEach((c) => { const n = pn(c.prod) || '—'; const k = 'Entrada|' + n; const g = (pr[k] = pr[k] || [n, 'Entrada', 0, c.unidade || pu(c.prod) || '', 0]); g[2] += N(c.q); g[4] += C.ivaOn(cfg) ? civa(c) : N(c.valor); });
    const rpd = Object.values(pr).map((g) => [g[0], g[1], r3(g[2]), g[3], r2(g[4]), g[2] ? r3(g[4] / g[2]) : '']).sort((a, b) => b[4] - a[4]);
    const ent0 = rd.filter((r) => r[1] === 'Entrada').reduce((t, r) => t + r[9], 0) + cmp.reduce((t, c) => t + civa(c), 0), sai0 = rd.filter((r) => r[1] !== 'Entrada').reduce((t, r) => t + r[9], 0);
    rp.kpis = [['Compras (entradas)', ent0, 'eur'], ['Vendas (saídas)', sai0, 'eur'], ['Documentos', docs.length + cmp.length, 'n'], ['Por pagar ou receber', rd.filter((r) => r[10] === 'Não').reduce((t, r) => t + r[9], 0), 'eur']];
    const ce = [T('Entidade'), T('Movimento'), T('Documentos', 'n0'), T('Total', 'eur')];
    rp.secoes.push({ titulo: 'Por fornecedor ou cliente', cols: ce, rows: re, tot: tot(ce, re) });
    const cp = [T('Produto'), T('Movimento'), T('Quantidade', 'n3', { semTotal: 1 }), T('Un.'), T('Valor', 'eur'), T('Preço médio', 'n3', { semTotal: 1 })];
    rp.secoes.push({ titulo: 'Por produto', cols: cp, rows: rpd, tot: tot(cp, rpd) });
    rp.secoes.push({ titulo: 'Documentos', cols: cd, rows: rd, tot: tot(cd, rd) });
    const rl = docs.flatMap((d) => (d.linhas || []).filter((l) => !C.embLinha(l, Eb) && (l.p || l.produto)).map((l) => { const m = medida(l), v = r2(vL(d, l)); return doGrupo([d.data, d.codigo || '', d.entidade || '', d.mov || '', pn(l.p) || l.produto || '', r3(m.q), m.un, pUn(v, m.q), l.lote || '', v], d.id); }));
    if (rl.length) { const cl = [T('Data', 'data'), T('Documento'), T('Entidade'), T('Movimento', 'txt', { sob: 1 }), T('Produto', 'txt', { l: 2.2 }), T('Quantidade', 'n3', { semTotal: 1, l: 1.1 }), T('Un.', 'txt', { l: 1, cola: 1 }), T('Preço unitário', 'eur', { semTotal: 1, l: 1.1 }), T('Lote', 'txt', { l: 1, sob: 1 }), T('Valor', 'eur', { l: 1.1 })]; rp.secoes.push({ titulo: 'Produtos de cada documento', cols: cl, rows: rl, tot: tot(cl, rl) }); }
    if (cmp.length) { const cc = [T('Data', 'data'), T('Produto'), T('Fornecedor'), T('Quantidade', 'n3'), T('Un.'), T('Preço unitário', 'eur', { semTotal: 1 }), T('Lote'), T('Valor', 'eur')]; const rc = cmp.map((c) => { const v = r2(C.ivaOn(cfg) ? civa(c) : c.valor); return [c.data, pn(c.prod), c.fornecedor || '', r3(c.q), pu(c.prod), pUn(v, c.q), c.lote || '', v]; }); rp.secoes.push({ titulo: 'Compras registadas sem documento', cols: cc, rows: rc, tot: tot(cc, rc) }); }
  };
  R.FAZ.parcelas = (rp, { S }) => {
    rp.orientacao = 'l';
    const subs = (S.sub || []).slice().sort((a, b) => String(a.parcela || '').localeCompare(String(b.parcela || '')) || String(a.nome).localeCompare(String(b.nome)));
    const pa = {}; subs.forEach((s) => { const k = s.parcela || '—'; const g = (pa[k] = pa[k] || [k, 0, 0, new Set()]); g[1]++; g[2] += N(s.area_ha); if (s.cultura) g[3].add(s.cultura); });
    const parc = Object.fromEntries((S.parc || []).map((p) => [p.nome, p]));
    const rpa = Object.values(pa).map((g) => [g[0], (parc[g[0]] || {}).parcelario || '', g[1], r3(g[2]), [...g[3]].join(', ')]);
    const cpa = [T('Parcela'), T('N.º parcelário'), T('Subparcelas', 'n0'), T('Área (ha)', 'n3'), T('Culturas')];
    rp.kpis = [['Parcelas', rpa.length, 'n'], ['Subparcelas', subs.length, 'n'], ['Área total', r3(subs.reduce((t, s) => t + N(s.area_ha), 0)), 'ha'], ['Plantas', subs.reduce((t, s) => t + C.plantas(s), 0), 'n']];
    rp.secoes.push({ titulo: 'Parcelas', cols: cpa, rows: rpa, tot: tot(cpa, rpa) });
    const setN = Object.fromEntries((S.setor || []).map((x) => [x.id, x.nome]));
    const cs = [T('Parcela'), T('Subparcela'), T('Cultura'), T('Variedade'), T('Grupo'), T('Área (ha)', 'n3'), T('Plantas', 'n0'), T('Compasso (m)'), T('Ano de plantação'), T('Setor de rega'), T('N.º parcelário')];
    const rs = subs.map((s) => [s.parcela || '', s.nome || '', s.cultura || '', s.variedade || '', s.grupo || '', r3(s.area_ha), C.plantas(s) || '', s.compasso || '', s.ano || '', setN[s.setor] || '', s.parcelario || '']);
    rp.secoes.push({ titulo: 'Subparcelas', cols: cs, rows: rs, tot: tot(cs, rs) });
    const zs = (S.zona || []).map((z) => { const ss = subs.filter((s) => (z.subs || []).includes(s.id)); return [z.nome || '', ss.map((s) => s.nome).join(', '), r3(ss.reduce((t, s) => t + N(s.area_ha), 0)), z.notas || '']; });
    if (zs.length) { const cz = [T('Zona homogénea'), T('Subparcelas'), T('Área (ha)', 'n3'), T('Notas')]; rp.secoes.push({ titulo: 'Zonas homogéneas', cols: cz, rows: zs, tot: tot(cz, zs) }); }
  };

  R.FAZ.maquinas = (rp, { S, cfg, ix, atvs }) => {
    const usadasTotal = (m) => N(m.horas_base) + (S.atv || []).reduce((t, a) => t + (a.maq || []).filter((l) => l.m === m.id).reduce((u, l) => u + N(l.h), 0), 0);
    const cols = [T('Máquina'), T('Tipo'), T('Horas no período', 'n1'), T('Custo no período', 'eur'), T('Contador total (h)', 'n0', { semTotal: 1 }), T('Próxima manutenção (h)', 'n0', { semTotal: 1 }), T('Faltam (h)', 'n0', { semTotal: 1 })];
    const rows = (S.maq || []).map((m) => { const h = atvs.reduce((t, a) => t + (a.maq || []).filter((l) => l.m === m.id).reduce((u, l) => u + N(l.h), 0), 0); const custo = atvs.reduce((t, a) => t + (a.maq || []).filter((l) => l.m === m.id).reduce((u, l) => u + vI(cfg, C.valMaq(l, ix, a), C.ivaMaqL(l, ix, cfg)), 0), 0), tot = usadasTotal(m); const prox = N(m.manut_cada_h) ? N(m.ultima_manut_h) + N(m.manut_cada_h) : ''; return [m.nome, m.tipo || '', r2(h), r2(custo), Math.round(tot), prox, prox !== '' ? Math.round(prox - tot) : '']; }).sort((a, b) => b[2] - a[2]);
    rp.kpis = [['Horas de máquina', soma(rows, 2), 'n1'], ['Custo', soma(rows, 3), 'eur']];
    rp.secoes.push({ titulo: 'Máquinas e alfaias', cols, rows, tot: tot(cols, rows) });
    const po = {}; atvs.forEach((a) => (a.maq || []).forEach((l) => { const k = ((ix.maq[l.m] || {}).nome || '?') + ' | ' + (a.operacao || C.tipoNome(a.tipo)); po[k] = (po[k] || 0) + N(l.h); }));
    rp.secoes.push({ titulo: 'Horas por máquina e operação', cols: [T('Máquina'), T('Operação'), T('Horas', 'n1')], rows: Object.entries(po).map(([k, h]) => [...k.split(' | '), r2(h)]).sort((a, b) => a[0].localeCompare(b[0]) || b[2] - a[2]) });
  };

  // ---------- formatação ----------
  const nf = (min, max) => ({ format: (v) => INTL.num(v, min, max) });
  const F0 = nf(0, 0), F1 = nf(1, 1), F2 = nf(2, 2), F3 = nf(3, 3);
  R.fmt = (v, f) => {
    if (v == null || v === '') return '';
    if (f === 'data') return /^\d{4}-\d{2}-\d{2}/.test(String(v)) ? INTL.data(String(v).slice(0, 10)) : String(v);
    if (typeof v !== 'number') return String(v);
    if (f === 'eur') return INTL.dinheiro(v, 2);
    if (f === 'n0') return F0.format(v);
    if (f === 'n1') return F1.format(v);
    if (f === 'n2') return F2.format(v);
    if (f === 'n3') return F3.format(v);
    if (f === 'pct') return F1.format(v * 100) + ' %';
    if (f === 'ha') return F3.format(v) + ' ha';
    if (f === 'kg') return F0.format(v) + ' kg';
    if (f === 'm3') return F1.format(v) + ' m³';
    return String(v);
  };
  // valor de um gráfico com a unidade; o símbolo da moeda fica no sítio em que o país o escreve
  R.un = (v, un) => { const s = INTL.simb(); return un.startsWith(s) ? INTL.dinheiro(v, 0) + un.slice(s.length) : F0.format(v) + ' ' + un; };
  R.kpiTxt = (k) => (k[2] ? R.fmt(k[1], k[2] === 'kg' || k[2] === 'ha' || k[2] === 'm3' || k[2] === 'eur' || k[2] === 'pct' ? k[2] : k[2]) : String(k[1]));
  const nomeFich = (rp, ext) => (rp.ficheiro ? INTL.t(rp.ficheiro) : INTL.t(rp.titulo).replace(/\(.*?\)/g, '').trim() + ' ' + (rp.subtitulo.match(/\d{4}\/\d{4}/) || [''])[0].replace('/', '-')).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9 ._-]/g, '').replace(/\s+/g, ' ').trim() + '.' + ext;
  R.nomeFicheiro = nomeFich;

  // CSV (em Portugal: separador ;, vírgula decimal), todas as secções em sequência.
  R.csv = (rp) => {
    const q = (s) => { s = typeof s === 'string' ? INTL.t(s) : String(s == null ? '' : s); return /[;,"\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
    const num = (v, f) => (typeof v === 'number' ? (f === 'pct' ? String(Math.round(v * 1000) / 10) : String(v)).replace('.', INTL.sepDec()) : f === 'data' ? R.fmt(v, 'data') : v);
    const L = [[rp.titulo], [rp.subtitulo]];
    rp.kpis.forEach((k) => L.push([k[0], R.kpiTxt(k)]));
    rp.secoes.filter((s) => s.cols).forEach((s) => { L.push([]); L.push([s.titulo]); L.push(s.cols.map((c) => c.h)); s.rows.forEach((r) => L.push(r.map((v, i) => num(v, s.cols[i].f)))); if (s.tot) L.push(s.tot.map((v, i) => num(v, s.cols[i].f))); });
    return '﻿' + L.map((r) => r.map(q).join(INTL.sepCsv())).join('\r\n');
  };

  // Excel: uma folha de resumo e uma folha por tabela.
  R.xlsx = (rp) => {
    if (rp.folhas) return XL.livro(rp.folhas, { titulo: rp.titulo }); // modelo oficial
    const folhas = [];
    const resumo = { nome: 'Resumo', titulo: rp.titulo, subtitulo: rp.subtitulo + ' · gerado a ' + R.fmt(rp.gerado.slice(0, 10), 'data'), cols: [T('Indicador'), T('Valor', 'n2'), T('Unidade')], rows: rp.kpis.map((k) => [k[0], typeof k[1] === 'number' ? { v: k[2] === 'pct' ? Math.round(k[1] * 10000) / 10000 : Math.round(k[1] * 1000) / 1000, f: k[2] === 'pct' ? 'pct' : k[2] === 'eur' ? 'eur' : k[2] === 'ha' ? 'n3' : k[2] === 'kg' ? 'n0' : 'n2' } : k[1], { eur: INTL.simb(), ha: 'ha', kg: 'kg', m3: 'm³', pct: '%', n1: 'h' }[k[2]] || '']) };
    (rp.avisos || []).forEach((a) => resumo.rows.push(['Aviso', a, '']));
    folhas.push(resumo);
    // as linhas do mesmo registo ficam juntas: as células do registo são uma só, ao lado de todos os seus produtos
    const unir = (s) => { if (!R.juntas(s)) return undefined; const out = []; let k = 0; R.grupos(s).forEach((g) => { if (g.length > 1) s.cols.forEach((c, i) => { if (!c.l || c.jr) R.trocos(g, i, c).forEach(([a, n]) => { if (n > 1) out.push([i, k + a, n]); }); }); k += g.length; }); return out; };
    rp.secoes.filter((s) => s.cols).forEach((s) => folhas.push({ nome: s.titulo, titulo: s.titulo, subtitulo: rp.titulo + ' · ' + rp.subtitulo, nota: s.nota, cols: s.cols, rows: s.rows, tot: s.tot, unir: unir(s) }));
    return XL.livro(folhas, { titulo: rp.titulo });
  };

  // PDF com jsPDF + jspdf-autotable (carregados pela página ou pelo Node).
  // o PDF usa a letra de origem (alfabeto latino ocidental); com nomes ou moedas de outros alfabetos, a página carrega antes uma letra
  // que os tem (R.FONTE) e o texto sai como foi escrito
  const FORA = /[^\u0000-\u00ff€–—‘’“”•…ŒœŠšŸŽžƒˆ˜†‡‰‹›™−\u202f\u2009₂₅≤≥]/;
  const sinais = (s) => s.replace(/−/g, '-').replace(/[\u00a0\u202f\u2009]/g, ' ');
  const limpa = (s) => { const t = sinais(INTL.t(String(s == null ? '' : s))); return R.FONTE ? t : t.replace(/₂/g, '2').replace(/₅/g, '5').replace(/≤/g, '<=').replace(/≥/g, '>=').replace(/³/g, '3').replace(new RegExp(FORA.source, 'g'), (c) => { const d = c.normalize('NFD')[0]; return FORA.test(d) ? '?' : d; }); };
  R.outraLetra = (rp) => FORA.test(JSON.stringify([rp.titulo, rp.subtitulo, rp.kpis, rp.avisos, rp.nota, rp.secoes, rp.cab && { ...rp.cab, logo: '' }]) + INTL.simb());
  R.limpa = limpa;
  R.hora = (iso) => { const d = new Date(iso); return INTL.hora(isNaN(d) ? String(iso || '').slice(11, 16) : INTL.local(d).hora); };
  // logótipo do AgroDR (o mesmo símbolo do cabeçalho do site), em PNG para o jsPDF
  R.LOGO = 'data:image/png;base64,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';
  R.pdf = (rp, jsPDF, autoTable) => {
    const FT = R.FONTE ? 'AgroDR' : 'helvetica';
    const land = rp.orientacao === 'l' || (rp.orientacao !== 'p' && rp.secoes.some((s) => s.cols && s.cols.length > 8));
    const novo = () => { const d = new jsPDF({ orientation: land ? 'landscape' : 'portrait', unit: 'mm', format: 'a4' }); if (R.FONTE) [['normal', 'n'], ['bold', 'b']].forEach(([e, k]) => { d.addFileToVFS('AgroDR-' + k + '.ttf', R.FONTE[k]); d.addFont('AgroDR-' + k + '.ttf', 'AgroDR', e); }); return d; };
    const doc = novo();
    if (doc.setProperties) doc.setProperties({ title: INTL.t(String(rp.titulo || '')), creator: INTL.t('AgroDR (desenvolvedor: Diogo Rodrigues)') });
    const W = doc.internal.pageSize.getWidth(), H = doc.internal.pageSize.getHeight(), M = 12;
    const VERDE = [47, 107, 72], CINZA = [100, 100, 100], VERM = [176, 58, 46];
    const at = (opts, d = doc) => (autoTable ? autoTable(d, opts) : d.autoTable(opts));
    // cabeçalho (todas as páginas): AgroDR à esquerda, unidade de exploração e NIF à direita, filete verde
    const cab = rp.cab || {};
    const cabecalho = () => {
      try { doc.addImage(R.LOGO, 'PNG', M, M - 5.2, 5.4, 5.4); } catch (e) { doc.setFillColor(...VERDE); doc.circle(M + 2.6, M - 2.4, 2.6, 'F'); }
      doc.setFont(FT, 'bold'); doc.setFontSize(10.5); doc.setTextColor(...VERDE); doc.text('AgroDR', M + 6.6, M - 1);
      doc.setFont(FT, 'normal'); doc.setFontSize(8); doc.setTextColor(...CINZA);
      const dir = [cab.exploracao, cab.nif ? 'NIF ' + cab.nif : '', cab.titular && cab.titular !== cab.exploracao ? cab.titular : ''].filter(Boolean).join(' · ');
      // logótipo da unidade de exploração à direita, com o nome ao lado
      let xd = W - M;
      if (cab.logo) { const h = 7, w = Math.min(28, h * (cab.logo_r || 1)); try { doc.addImage(cab.logo, /^data:image\/jpe?g/i.test(cab.logo) ? 'JPEG' : 'PNG', W - M - w, M - 6.6, w, h); xd = W - M - w - 2; } catch (e) {} }
      if (dir) doc.text(limpa(dir), xd, M - 1, { align: 'right' });
      doc.setDrawColor(...VERDE); doc.setLineWidth(0.5); doc.line(M, M + 1.2, W - M, M + 1.2); doc.setLineWidth(0.2);
    };
    let y = M + 6;
    doc.setFont(FT, 'bold'); doc.setFontSize(16); doc.setTextColor(...VERDE); doc.text(limpa(rp.titulo), M, y + 5);
    doc.setFont(FT, 'normal'); doc.setFontSize(9.5); doc.setTextColor(...CINZA); doc.text(limpa(rp.subtitulo), M, y + 11);
    y += 17;
    if (rp.kpis.length) {
      const n = Math.min(rp.kpis.length, land ? 6 : 4), w = (W - 2 * M - (n - 1) * 3) / n;
      rp.kpis.forEach((k, i) => {
        const cx = M + (i % n) * (w + 3), cy = y + Math.floor(i / n) * 17;
        doc.setDrawColor(210, 225, 212); doc.setFillColor(244, 248, 244); doc.roundedRect(cx, cy, w, 14, 1.5, 1.5, 'FD');
        doc.setFontSize(8); doc.setTextColor(...CINZA); doc.text(limpa(k[0]), cx + 3, cy + 5);
        const v = R.kpiTxt(k); doc.setFont(FT, 'bold'); doc.setFontSize(12);
        doc.setTextColor(...(typeof k[1] === 'number' && k[1] < -0.005 && k[2] === 'eur' ? VERM : [30, 30, 30])); doc.text(limpa(v), cx + 3, cy + 11.5); doc.setFont(FT, 'normal');
      });
      y += Math.ceil(rp.kpis.length / n) * 17 + 2;
    }
    (rp.avisos || []).forEach((a) => { doc.setFontSize(8.5); doc.setTextColor(...VERM); const ln = doc.splitTextToSize(limpa('Aviso: ' + a), W - 2 * M); doc.text(ln, M, y + 3); y += ln.length * 4 + 2; });
    if (rp.nota) { doc.setFontSize(8.5); doc.setTextColor(...CINZA); const ln = doc.splitTextToSize(limpa(rp.nota), W - 2 * M); doc.text(ln, M, y + 3); y += ln.length * 4 + 2; }
    const tituloSec = (t, nota) => {
      const precisa = 10 + (nota ? 5 : 0);
      if (y + precisa + 15 > H - M) { doc.addPage(); y = M + 6; }
      doc.setFont(FT, 'bold'); doc.setFontSize(11.5); doc.setTextColor(...VERDE); doc.text(limpa(t), M, y + 5); doc.setFont(FT, 'normal'); y += 8;
      if (nota) { doc.setFontSize(8); doc.setTextColor(...CINZA); const ln = doc.splitTextToSize(limpa(nota), W - 2 * M); doc.text(ln, M, y + 2); y += ln.length * 3.6 + 1; }
    };
    rp.secoes.forEach((s) => {
      if (s.tipo === 'grafico') {
        const it = s.itens.filter((x) => Number.isFinite(x[1]));
        if (!it.length) return;
        const lh = it.length > 14 ? 4.6 : 5.6, alt = it.length * lh + 4;
        if (y + alt + 12 > H - M) { doc.addPage(); y = M + 6; }
        tituloSec(s.titulo);
        const lab = Math.min(62, Math.max(28, ...it.map((x) => doc.getStringUnitWidth(limpa(x[0])) * 8 / doc.internal.scaleFactor + 3)));
        const x0 = M + lab, larg = W - 2 * M - lab - 2;
        const max = Math.max(1e-9, ...it.map((x) => Math.abs(x[1])));
        const temNeg = it.some((x) => x[1] < 0), temPos = it.some((x) => x[1] > 0);
        const zero = temNeg && temPos ? x0 + larg * (Math.max(0, ...it.map((x) => -x[1])) / (Math.max(0, ...it.map((x) => -x[1])) + Math.max(0, ...it.map((x) => x[1])))) : temNeg ? x0 + larg : x0;
        const esc = (temNeg && temPos ? larg : larg * 0.82) / (temNeg && temPos ? (Math.max(0, ...it.map((x) => -x[1])) + Math.max(0, ...it.map((x) => x[1]))) : max);
        doc.setDrawColor(180); doc.setLineWidth(0.2); doc.line(zero, y, zero, y + it.length * lh);
        it.forEach((x, i) => {
          const yy = y + i * lh, w = Math.abs(x[1]) * esc;
          doc.setFontSize(7.5); doc.setTextColor(50, 50, 50); doc.text(limpa(x[0]).slice(0, 48), x0 - 2, yy + lh * 0.68, { align: 'right' });
          doc.setFillColor(...(x[1] < 0 ? VERM : VERDE)); if (w > 0.05) doc.rect(x[1] < 0 ? zero - w : zero, yy + 0.7, w, lh - 1.4, 'F');
          const txt = limpa((x[1] > 0.5 && s.un.startsWith(INTL.simb()) ? '+' : '') + R.un(x[1], s.un));
          const tw = doc.getStringUnitWidth(txt) * 7.5 / doc.internal.scaleFactor;
          doc.setFontSize(7.5);
          if (w > tw + 3) { doc.setTextColor(255, 255, 255); doc.text(txt, x[1] < 0 ? zero - w + 1.5 : zero + w - 1.5, yy + lh * 0.68, { align: x[1] < 0 ? 'left' : 'right' }); }
          else if (x[1] < 0 && zero - w - tw - 2 < x0) { doc.setTextColor(...VERM); doc.text(txt, zero + 1.5, yy + lh * 0.68, { align: 'left' }); }
          else { doc.setTextColor(50, 50, 50); doc.text(txt, x[1] < 0 ? zero - w - 1.5 : zero + w + 1.5, yy + lh * 0.68, { align: x[1] < 0 ? 'right' : 'left' }); }
        });
        y += it.length * lh + 6;
        return;
      }
      if (s.tipo === 'imagens') { // fotografias do registo, duas por linha, com o nome por baixo
        const lg = (W - 2 * M - 6) / 2, mx = Math.min(78, H - 2 * M - 30); let x = M, alt = 0;
        s.itens.forEach((im, i) => {
          const e = Math.min(lg / im.w, mx / im.h), w = im.w * e, h = im.h * e;
          if (i % 2 === 0) { const h2 = s.itens[i + 1] ? s.itens[i + 1].h * Math.min(lg / s.itens[i + 1].w, mx / s.itens[i + 1].h) : 0; alt = Math.max(h, h2); if (!i) { if (y + alt + 18 > H - M) { doc.addPage(); y = M + 6; } tituloSec(s.titulo); } else if (y + alt + 8 > H - M) { doc.addPage(); y = M + 6; } x = M; }
          try { doc.addImage(im.dados, 'JPEG', x, y, w, h); } catch (err) { /* imagem que o PDF não aceita: fica o nome */ }
          doc.setFontSize(7.5); doc.setTextColor(...CINZA); doc.text(limpa(im.nome).slice(0, 70), x, y + h + 3.4); x += lg + 6;
          if (i % 2 === 1 || i === s.itens.length - 1) y += alt + 8;
        });
        return;
      }
      if (s.folha && y > M + 8 && rp.secoes[0] !== s) { doc.addPage(); y = M + 6; } // uma folha por trabalhador
      // no relatório de um registo, um quadro pequeno não se parte entre duas páginas
      if (rp.id === 'registo' && !s.texto) { const alt = 14 + (s.nota ? 5 : 0) + 6.4 * (s.pares ? Math.ceil(s.rows.length / (land ? 3 : 2)) : s.rows.length + 1 + (s.tot ? 1 : 0)); if (alt < (H - 2 * M) * 0.7 && y + alt > H - M) { doc.addPage(); y = M + 6; } }
      const jt = R.juntas(s) && s.rows.length ? porGrupos(s) : null;
      if (jt && y > M + 7 && y + 10 + (s.nota ? 9 : 0) + jt.cabH + jt.altura(jt.grupos[0]) > H - M - 4) { doc.addPage(); y = M + 6; } // o título não fica sozinho no fundo da página
      tituloSec(s.titulo, s.nota);
      if (jt) { jt.desenhar(); return; }
      if (!s.rows.length) { doc.setFontSize(9); doc.setTextColor(...CINZA); doc.text(limpa('Sem registos.'), M, y + 3); y += 9; return; }
      if (s.texto) { doc.setFontSize(9); const ln = doc.splitTextToSize(limpa(s.texto), W - 2 * M); ln.forEach((t) => { if (y + 5 > H - M) { doc.addPage(); y = M + 6; } doc.setFontSize(9); doc.setTextColor(30, 30, 30); doc.text(t, M, y + 3); y += 4.2; }); y += 4; return; }
      if (s.pares) { // campo e valor lado a lado, vários por linha; um valor comprido fica com a linha toda
        const n = land ? 3 : 2, body = []; let l = []; const fecha = () => { if (l.length) { while (l.length < n * 2) l.push(''); body.push(l); l = []; } }, rot = (t) => ({ content: limpa(t), styles: { textColor: CINZA } }), v = (t) => ({ content: limpa(t), styles: { fontStyle: 'bold' } });
        s.rows.forEach((r) => { if (String(r[1]).length > (land ? 52 : 44)) { fecha(); body.push([rot(r[0]), { ...v(r[1]), colSpan: n * 2 - 1 }]); return; } l.push(rot(r[0]), v(r[1])); if (l.length === n * 2) fecha(); }); fecha();
        const lr = land ? 36 : 38, lv = (W - 2 * M) / n - lr, st = {}; for (let i = 0; i < n; i++) { st[i * 2] = { cellWidth: lr }; st[i * 2 + 1] = { cellWidth: lv }; }
        at({ startY: y, margin: { left: M, right: M, top: M + 6, bottom: M + 4 }, theme: 'plain', body, columnStyles: st, styles: { font: FT, fontSize: 8.5, cellPadding: { top: 1.1, bottom: 1.1, left: 1.4, right: 1.4 }, overflow: 'linebreak', textColor: [30, 30, 30], lineColor: [225, 232, 226], lineWidth: { bottom: 0.15 } }, rowPageBreak: 'avoid' });
        y = doc.lastAutoTable.finalY + 6; return;
      }
      at({ ...opcoes(s), startY: y, theme: s.grelha ? 'grid' : 'striped', body: s.rows.map((r) => r.map((v, i) => limpa(R.fmt(v, s.cols[i].f)))), foot: s.tot ? [s.tot.map((v, i) => limpa(R.fmt(v, s.cols[i].f)))] : undefined });
      y = doc.lastAutoTable.finalY + 7;
      if (s.visto) { if (y + 18 > H - M) { doc.addPage(); y = M + 6; } doc.setFontSize(8.5); doc.setTextColor(50, 50, 50); doc.setDrawColor(120); const lg = (W - 2 * M - 10) / s.visto.length; s.visto.forEach((v, i) => { const x0 = M + i * (lg + 10); doc.line(x0, y + 9, x0 + lg, y + 9); doc.text(limpa(v), x0, y + 13); doc.text(limpa('Data: ____ / ____ / ______'), x0 + lg, y + 13, { align: 'right' }); }); y += 18; }
    });
    function opcoes(s) {
      const colStyles = {}; s.cols.forEach((c, i) => { if (c.f && c.f !== 'txt') colStyles[i] = { halign: c.f === 'data' ? 'left' : 'right', cellWidth: c.f === 'data' ? 18 : 'auto' }; if (c.w) colStyles[i] = { ...(colStyles[i] || {}), cellWidth: c.w }; if (c.mw) colStyles[i] = { ...(colStyles[i] || {}), minCellWidth: c.mw }; if (c.dir) colStyles[i] = { ...(colStyles[i] || {}), halign: 'right' }; if (c.centro) colStyles[i] = { ...(colStyles[i] || {}), halign: 'center' }; });
      return {
        margin: { left: M, right: M, top: M + 6, bottom: M + 4 },
        head: [s.cols.map((c) => limpa(c.h))],
        showFoot: 'lastPage',
        styles: { font: FT, fontSize: s.cols.length > 12 ? 6.4 : s.cols.length > 9 ? 7 : 8, cellPadding: 1.4, overflow: 'linebreak', textColor: [30, 30, 30], ...(s.alt ? { minCellHeight: s.alt, valign: 'middle', lineColor: [170, 185, 175], lineWidth: 0.15 } : {}) },
        headStyles: { fillColor: VERDE, textColor: 255, fontStyle: 'bold', valign: 'middle', fontSize: s.cols.length > 12 ? 6.4 : s.cols.length > 9 ? 7 : 8 },
        footStyles: { fillColor: [232, 240, 233], textColor: [20, 20, 20], fontStyle: 'bold' },
        alternateRowStyles: { fillColor: [247, 249, 247] },
        columnStyles: colStyles,
        didParseCell: (d) => { const cc = s.cols[d.column.index]; if (cc && cc.f && cc.f !== 'txt') d.cell.styles.halign = cc.f === 'data' ? 'left' : 'right'; if (cc && cc.dir) d.cell.styles.halign = 'right'; if (cc && cc.centro) { d.cell.styles.halign = 'center'; d.cell.styles.cellPadding = 0.6; } if ((d.section === 'body' || d.section === 'foot') && s.cols[d.column.index] && s.cols[d.column.index].f === 'eur' && /^-/.test(d.cell.text.join(''))) d.cell.styles.textColor = VERM; if (s.sombra && d.section !== 'foot' && s.sombra.includes(d.column.index)) d.cell.styles.fillColor = d.section === 'head' ? [90, 140, 105] : [236, 240, 237]; },
      };
    }
    // Linhas do mesmo registo juntas: o que é do registo aparece uma vez, ao lado de todos os seus produtos.
    // Mede-se primeiro cada linha numa folha à parte, para um registo nunca se partir entre duas páginas (só se for maior do que a página).
    function porGrupos(s) {
      const grupos = R.grupos(s), txt = (r, i) => limpa(R.fmt(r[i], s.cols[i].f)), op = opcoes(s), cor = new Map(), base = op.didParseCell; grupos.forEach((g, i) => g.forEach((r, k) => cor.set(r, [i % 2, !k])));
      const corpo = (gs) => gs.flatMap((g) => { const ini = s.cols.map((c, i) => (c.l && !c.jr ? null : new Map(R.trocos(g, i, c)))); return g.map((r, k) => s.cols.flatMap((c, i) => (!ini[i] ? [txt(r, i)] : ini[i].has(k) ? [{ content: txt(r, i), rowSpan: ini[i].get(k) }] : []))); });
      const pe = s.tot ? [s.tot.map((v, i) => limpa(R.fmt(v, s.cols[i].f)))] : undefined;
      const com = (gs, ultimo) => { const rs = gs.flat(); return { ...op, theme: 'plain', alternateRowStyles: {}, body: corpo(gs), foot: ultimo ? pe : undefined, didParseCell: (d) => { base(d); const x = d.section === 'body' && cor.get(rs[d.row.index]); if (x) { if (!x[0]) d.cell.styles.fillColor = [247, 249, 247]; d.cell.styles.lineColor = x[1] ? [150, 175, 158] : [226, 233, 228]; d.cell.styles.lineWidth = { top: x[1] ? 0.25 : 0.1 }; } } }; };
      const md = novo(); at({ ...com(grupos, true), startY: M + 6 }, md);
      const m = md.lastAutoTable, alt = new Map(), larg = {}; grupos.flat().forEach((r, i) => alt.set(r, m.body[i].height)); m.columns.forEach((c) => { larg[c.index] = { ...(op.columnStyles[c.index] || {}), cellWidth: c.width }; });
      const soma1 = (xs) => xs.reduce((t, r) => t + r.height, 0), cabH = soma1(m.head), peH = soma1(m.foot), altura = (g) => g.reduce((t, r) => t + alt.get(r), 0), lim = H - M - 4.2;
      const desenhar = () => {
        let resto = grupos.slice();
        while (resto.length) {
          let n = 0, usado = y + cabH; while (n < resto.length && usado + altura(resto[n]) + (n === resto.length - 1 ? peH : 0) <= lim) usado += altura(resto[n++]);
          if (!n) {
            if (y > M + 6.1) { doc.addPage(); y = M + 6; continue; }
            const g = resto[0]; let k = 0; while (k < g.length && usado + alt.get(g[k]) <= lim) usado += alt.get(g[k++]); // registo maior do que uma página: continua na seguinte
            if (k >= g.length) k = g.length - 1; k = Math.max(1, k); resto = (g.length > k ? [g.slice(0, k), g.slice(k)] : [g]).concat(resto.slice(1)); n = 1;
          }
          at({ ...com(resto.slice(0, n), n === resto.length), columnStyles: larg, startY: y }); y = doc.lastAutoTable.finalY; resto = resto.slice(n); if (resto.length) { doc.addPage(); y = M + 6; }
        }
        y += 7;
      };
      return { grupos, cabH, altura, desenhar };
    }
    if (rp.assinatura !== undefined && (rp.id === 'caderno' || rp.id === 'folha_horas' || rp.id === 'recomendacao' || rp.id === 'registo')) { if (y + 22 > H - M) { doc.addPage(); y = M + 6; } doc.setFontSize(9); doc.setTextColor(50, 50, 50); doc.text(limpa('Responsável:') + ' ' + limpa(rp.assinatura || '______________________________'), M, y + 8); doc.text(limpa('Assinatura:') + ' ______________________________', M + (W - 2 * M) / 2, y + 8); }
    const n = doc.internal.getNumberOfPages();
    // rodapé (todas as páginas): filete, relatório e data em que foi gerado (e por quem), número da página
    for (let i = 1; i <= n; i++) { doc.setPage(i); cabecalho(); doc.setDrawColor(200, 215, 204); doc.setLineWidth(0.2); doc.line(M, H - 10, W - M, H - 10); doc.setFont(FT, 'normal'); doc.setFontSize(7.5); doc.setTextColor(...CINZA); doc.text(limpa(rp.titulo + ' · gerado a ' + R.fmt(rp.gerado.slice(0, 10), 'data') + ' às ' + R.hora(rp.gerado) + (cab.utilizador ? ' por ' + cab.utilizador : '') + (cab.exploracao ? ' · ' + cab.exploracao : '') + (cab.certs && cab.certs.length ? ' · ' + cab.certs.join(', ') : '') + ' · AgroDR').slice(0, 190), M, H - 6); doc.text(limpa('Página ' + i + ' de ' + n), W - M, H - 6, { align: 'right' }); }
    return doc;
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = R; else raiz.REL = R;
})(typeof window !== 'undefined' ? window : globalThis, typeof C !== 'undefined' ? C : undefined);
