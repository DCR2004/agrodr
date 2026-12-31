// Relatório de um só registo do caderno de campo: tudo o que foi preenchido, separador a separador, e os valores calculados.
// Sem ecrã: junta-se aos relatórios (REL.FAZ.registo) e sai em PDF, Excel ou CSV como os outros.
(function (raiz, Cg) {
  'use strict';
  const node = typeof module !== 'undefined' && module.exports;
  const C = Cg || require('./calc.js'), R = raiz.REL || require('./relatorios.js'), RUm = () => raiz.RU || (node ? require('./registo-ue.js') : null);
  const N = (v) => C.N(v), r2 = (v) => Math.round(N(v) * 100) / 100, r3 = (v) => Math.round(N(v) * 1000) / 1000, T = (h, f, x) => ({ h, f: f || 'txt', ...(x || {}) });
  const cheio = (v) => !(v === '' || v == null || (Array.isArray(v) && !v.length)), nr = (v, d) => INTL.loc(N(v), 0, d == null ? 3 : d), F = {};
  const maisDia = (d) => INTL.data(String(d).slice(0, 10));

  // nome de cada campo simples do registo e o quadro do relatório em que aparece; [nome, quadro, casas decimais ou 'data']
  F.CAMPOS = {
    motivo: ['Motivo / finalidade', 'reg'], alvo: ['Alvo (praga ou doença)', 'reg'], alvos: ['Alvos (pragas a controlar)', 'reg'], fruta: ['Fruta', 'reg'],
    emb_tipo: ['Tipo de embalagem', 'reg'], embalagens: ['Embalagens', 'reg'], peso_emb: ['Peso por embalagem (kg)', 'reg'], kg: ['Quilos colhidos', 'reg'], lote: ['Lote', 'reg'], destino: ['Destino', 'reg'], terminar_subs: ['Terminar as subparcelas (fim da cultura)', 'reg'],
    temp_fruta: ['Temperatura da fruta (°C)', 'reg'], calda: ['Volume de calda (L)', 'reg'], calda_ha: ['Volume de calda por ha (L/ha)', 'reg'], temp: ['Temperatura (°C)', 'reg'], hum: ['Humidade (%)', 'reg'], vento: ['Vento (km/h)', 'reg'], vento_txt: ['Vento observado', 'reg'], nebulosidade: ['Nebulosidade', 'reg'],
    exc_destino: ['Destino do excedente de calda', 'reg'], exc_q: ['Excedente de calda (L)', 'reg'], volume_l: ['Volume de solução preparado (L)', 'reg'], horas_rega: ['Horas de rega', 'reg'], m3: ['Volume de água (m³)', 'reg'], volume_m3: ['Volume de água (m³)', 'reg'], contador: ['Leitura do contador (m³)', 'reg'],
    tipo_analise: ['Tipo de análise', 'reg'], lab: ['Laboratório', 'reg'], local: ['Local', 'reg'], an_ref: ['Referência da amostra', 'reg'], an_data: ['Data da análise', 'reg', 'data'], resultados: ['Resultados', 'reg'], pf_prod: ['Produção esperada (t/ha)', 'reg'],
    rec_num: ['N.º de recomendação', 'reg'], responsavel: ['Responsável pela decisão', 'reg'], exportavel: ['Incluir no relatório', 'reg'],
    estado: ['Estado fenológico', 'planta'], estado_pct: ['Estado fenológico: índice (%)', 'planta'], data_colheita_prev: ['Data possível de colheita', 'planta', 'data'], raiz_cm: ['Tamanho da raiz (cm)', 'planta'], altura_cm: ['Altura da planta (cm)', 'planta'], largura_cm: ['Largura da planta (cm)', 'planta'], brix: ['Brix (º)', 'planta'], amido: ['Amido (índice)', 'planta'], dureza: ['Dureza (kg/cm²)', 'planta'], pot_hidrico: ['Potencial hídrico (bar)', 'planta'], carencia: ['Carência', 'planta'], sintomas: ['Sintomatologia', 'planta'],
    praga: ['Praga ou doença', 'pragas'], nivel: ['Nível', 'pragas'], capturas: ['Capturas em armadilha', 'pragas'],
    cal_tanque: ['Capacidade do tanque (L)', 'calib'], cal_pressao: ['Pressão dos bicos (bar)', 'calib'], cal_bicos: ['N.º de bicos', 'calib'], cal_debito: ['Débito médio por bico (L/min)', 'calib'], cal_largura: ['Largura de trabalho (m)', 'calib'], cal_dist: ['Distância percorrida no teste (m)', 'calib'], cal_tempo: ['Tempo do teste (s)', 'calib'], cal_vel: ['Velocidade (km/h)', 'calib'], cal_dose_rec: ['Dose recomendada (kg/ha)', 'calib'], cal_30s: ['Adubo debitado em 30 s (kg, total)', 'calib'],
    geo_lat: ['Latitude', 'local', 6], geo_lon: ['Longitude', 'local', 6],
  };
  // campos que entram por outro caminho (listas, datas, identificadores que se escrevem pelo nome)
  F.TRATADOS = new Set(['tipo', 'operacao', 'subs', 'data', 'data_fim', 'hora_ini', 'hora_fim', 'area_trab', 'area_pct', 'desperdicio', 'desperdicio_un', 'deposito_fert', 'setor', 'contador_id', 'leitura', 'leitura_un', 'variacao', 'geo_ref', 'notas', 'desc', 'prods', 'trab', 'maq', 'serv', 'servico', 'iva_serv', 'param', 'produtividade', 'perdas', 'pragas', 'doencas', 'armadilhas', 'auxiliares', 'residuos', 'fit', 'criado', 'criado_por', 'por', 'atualizado', 'regadr', 'tarefa_id', 'rec_id']);
  const NUT = [['n', 'N'], ['p', 'P₂O₅'], ['k', 'K₂O'], ['ca', 'CaO'], ['mg', 'MgO'], ['s', 'SO₃']], NP = { n: 'n', p: 'p2o5', k: 'k2o', ca: 'cao', mg: 'mgo', s: 'so3' };
  const PLANO = [['cons', 'Consumo estimado'], ['minmo', 'Mineralização da MO'], ['org', 'Correções orgânicas'], ['verde', 'Adubos verdes'], ['agua', 'Água de rega'], ['outros', 'Outros fornecimentos'], ['rec', 'Recomendado']];
  const AN_MAIS = { aluminum: 'Alumínio (Al)', ph: 'pH', nitrogen: 'Azoto (N)', phosphorus: 'Fósforo (P)', potassium: 'Potássio (K)', calcium: 'Cálcio (Ca)', magnesium: 'Magnésio (Mg)', sodium: 'Sódio (Na)', sulfur: 'Enxofre (S)', copper: 'Cobre (Cu)', iron: 'Ferro (Fe)', manganese: 'Manganês (Mn)', zinc: 'Zinco (Zn)', boron: 'Boro (B)', molybdenum: 'Molibdénio (Mo)', chlorides: 'Cloretos (Cl)', conductivity: 'Condutividade (mS/cm)' };

  // início e fim com a hora; uma atividade sem data de fim acaba no próprio dia
  F.fim = (a) => (a.data_fim && a.data_fim > a.data ? a.data_fim : a.data);
  F.dias = (a) => (a.data ? Math.round((C.day(F.fim(a)) - C.day(a.data)) / 864e5) + 1 : 0);
  const momento = (d, h) => (d ? maisDia(d) + (h ? ' ' + INTL.hora(h) : '') : '');
  F.inicioFim = (a) => [momento(a.data, a.hora_ini), a.tipo === 'contador' ? '' : momento(F.fim(a), a.hora_fim)];
  F.calib = (a) => { const v = (k) => N(a[k]), out = []; let vel = v('cal_vel'); const vt = v('cal_dist') && v('cal_tempo') ? v('cal_dist') / v('cal_tempo') * 3.6 : 0; if (vt) out.push(['Velocidade medida (km/h)', nr(vt, 1)]); vel = vel || vt;
    if (v('cal_bicos') && v('cal_debito')) { const t = v('cal_bicos') * v('cal_debito'); out.push(['Débito total dos bicos (L/min)', nr(t, 2)]); if (v('cal_largura') && vel) out.push(['Volume de calda calculado (L/ha)', nr(t * 600 / (v('cal_largura') * vel), 0)]); }
    if (v('cal_tanque') && v('calda')) out.push(['Tanques de calda', nr(v('calda') / v('cal_tanque'), 1)]);
    if (v('cal_30s') && v('cal_largura') && vel) out.push(['Adubo aplicado pelo distribuidor (kg/ha)', nr(v('cal_30s') * 2 * 600 / (v('cal_largura') * vel), 0)]); return out; };

  // só ficam as colunas em que alguma linha tem valor
  const tabela = (titulo, cols, rows, extra) => { const fica = cols.map((c, i) => c.fixa || rows.some((r) => cheio(r[i]))), corta = (r) => r.filter((x, i) => fica[i]); return { titulo, cols: corta(cols), rows: rows.map(corta), ...(extra && extra.tot ? { ...extra, tot: corta(extra.tot) } : extra || {}) }; };
  const pares = (titulo, xs, extra) => ({ titulo, pares: true, cols: [T('Campo'), T('Valor')], rows: xs.filter((x) => cheio(x[1])).map((x) => [x[0], String(x[1])]), ...(extra || {}) });

  // S: dados da unidade; o: { an: parâmetros das análises, prodVirtual, anexos, imagens }
  F.secoes = (a, { S, cfg, ix, st, o }) => {
    o = o || {}; const secs = [], por = (k, id) => (S[k] || []).find((x) => x.id === id) || {}, RU = RUm(), poe = (s) => { if (s.rows.length) secs.push(s); return s; };
    const nomes = (ids) => (ids || []).map((x) => (ix.sub[x] || {}).nome || '?').join(', '), prod = (id) => ix.prod[id] || (o.prodVirtual && o.prodVirtual(id)) || {};
    const areaS = C.areaSubs(a.subs, ix), area = C.areaAtv(a, ix), comI = C.ivaOn(cfg), soCom = cfg && cfg.iva_modo === 'so_com', tx = (v) => nr(v, 2) + ' %';
    const quadro = (q) => Object.entries(F.CAMPOS).filter(([k, c]) => c[1] === q && cheio(a[k])).map(([k, c]) => [c[0], c[2] === 'data' ? maisDia(a[k]) : typeof a[k] === 'number' ? nr(a[k], c[2] == null ? 4 : c[2]) : k === 'exportavel' && a[k] === false ? 'Não' : String(a[k])]);
    // valores: sem IVA, taxa e com IVA (ou só os que a unidade mostra)
    const colV = [T('Valor sem IVA', 'eur', { some: !comI || !soCom }), T('IVA', 'txt', { some: comI, dir: 1 }), T('Valor com IVA', 'eur', { some: comI })], val = (v, t) => [v, tx(t), C.comIva(v, t)];
    const junta = (cols, rows, linV) => { const q = colV.map((c, i) => (c.some ? i : -1)).filter((i) => i >= 0); return [cols.concat(q.map((i) => colV[i])), rows.map((r, i) => r.concat(q.map((j) => (linV[i] ? linV[i][j] : ''))))]; };
    const somas = (cols, rows, quais) => cols.map((c, i) => (i === 0 ? 'Total' : c.f === 'eur' && /^Valor/.test(c.h) ? r2(rows.reduce((t, r) => t + N(r[i]), 0)) : (quais || []).includes(c.h) ? r3(rows.reduce((t, r) => t + N(r[i]), 0)) : ''));
    const parte = (titulo, cols, rows, linV, quais) => { if (!rows.length) return; const [c, r] = junta(cols, rows, linV); poe(tabela(titulo, c, r, rows.length > 1 ? { tot: somas(c, r, quais) } : {})); };

    // ---- registo ----
    const [ini, fim] = F.inicioFim(a), dias = F.dias(a), sub0 = (a.subs || []).map((x) => ix.sub[x]).filter(Boolean), ct = a.contador_id ? por('contador', a.contador_id) : {}, st0 = a.setor ? por('setor', a.setor) : {}, un = a.leitura_un || 'm³', tar = a.tarefa_id ? por('tarefa', a.tarefa_id) : {}, ord = (S.ordem || []).find((x) => x.atv_id === a.id);
    const zonas = (S.zona || []).filter((z) => (z.subs || []).length && z.subs.every((x) => (a.subs || []).includes(x))).map((z) => z.nome).join(', ');
    poe(pares('Registo', [['Tipo de registo', C.tipoNome(a.tipo)], [a.tipo === 'tarefa' ? 'Tarefa' : 'Operação', a.operacao], [a.tipo === 'contador' ? 'Data' : 'Início', ini], ['Fim', fim], ['Duração', a.tipo === 'contador' ? '' : C.nq ? C.nq(dias, 'dia', 'dias') : dias + ' dias'],
      ['Subparcelas', nomes(a.subs) || (a.tipo === 'contador' ? '' : 'Geral (sem subparcela)')], ['Zonas homogéneas', zonas], ['Área trabalhada (ha)', area ? nr(area, 4) + (areaS && Math.abs(area - areaS) > 0.0001 ? ' (' + nr(area / areaS * 100, 1) + ' % de ' + nr(areaS, 4) + ' ha)' : '') : ''],
      ['Contador de rega', ct.nome ? ct.nome + (ct.codigo ? ' (' + ct.codigo + ')' : '') : ''], ['Leitura', cheio(a.leitura) ? nr(a.leitura, 3) + ' ' + un : ''], ['Leitura anterior', cheio(a.leitura) && cheio(a.variacao) ? nr(N(a.leitura) - N(a.variacao), 3) + ' ' + un : ''], ['Variação', cheio(a.variacao) ? nr(a.variacao, 3) + ' ' + un : ''],
      ['Setor de rega', st0.nome], ['Depósito de fertirrega', a.deposito_fert ? String(a.deposito_fert).split('|').pop() : '']]
      .concat(quadro('reg').filter((x) => x[0] !== 'Incluir no relatório')).concat([['Desperdício', cheio(a.desperdicio) ? nr(a.desperdicio, 2) + ' ' + (a.desperdicio_un || 'kg') : ''], ['Produção por hectare', N(a.kg) && area ? nr(N(a.kg) / area, 0) + ' kg/ha' : ''], ['Tarefa planeada', tar.titulo], ['Ordem de trabalho', ord && ord.num], ['Incluir no relatório', a.exportavel === 'Não' || a.exportavel === false ? 'Não' : 'Sim']])));
    if (cheio(a.notas) || cheio(a.desc)) secs.push({ titulo: 'Notas', texto: [a.notas, a.desc].filter(Boolean).join('\n'), cols: [T('Notas')], rows: [[[a.notas, a.desc].filter(Boolean).join('\n')]] });

    // ---- subparcelas, com a cultura e o estado BBCH gravados no tratamento ----
    const soma = sub0.reduce((t, x) => t + N(x.area_ha), 0);
    if (sub0.length) poe(tabela('Subparcelas', [T('Subparcela', 'txt', { fixa: 1 }), T('Parcela'), T('Cultura'), T('Variedade'), T('Área (ha)', 'n3'), T('Área trabalhada (ha)', 'n3'), T('Código OEPP'), T('Estado BBCH')], sub0.map((s) => { const f = a.fit && RU ? RU.fitDe(a, s) : {}, pc = (S.parc || []).find((x) => x.id === s.parcela || x.id === s.parc || (x.nome && x.nome === s.parcela)) || {}; return [s.nome, pc.nome || (/^[a-z0-9]{12,}$/.test(s.parcela || '') ? '' : s.parcela || ''), f.c || s.cultura || '', s.variedade || '', N(s.area_ha) ? r3(s.area_ha) : '', soma && Math.abs(area - soma) > 0.0001 ? r3(area * N(s.area_ha) / soma) : '', f.o || '', f.b ? RU.rotulo(f.c, f.b) : '']; }), sub0.length > 1 ? { tot: ['Total', '', '', '', r3(soma), soma && Math.abs(area - soma) > 0.0001 ? r3(area) : '', '', ''] } : {}));

    // ---- produtos ----
    const ps = a.prods || []; parte('Produtos', [T('Produto', 'txt', { fixa: 1 }), T('N.º autorização'), T('Substância ativa'), T('Motivo'), T('Quantidade'), T('Dose por ha'), T('Concentração'), T('IS (dias)'), T('Colher a partir de', 'data'), T(comI ? 'Preço unitário com IVA' : 'Preço unitário', 'eur')],
      ps.map((l) => { const p = prod(l.p), u = p.unidade || '', is = N(C.isSubs(p, a.subs, ix)), pu = C.puProd(l, a, st, cfg); return [p.nome || '?', p.num_aut || '', p.substancia || '', l.mot || '', nr(l.q) + ' ' + u, area > 0 ? nr(N(l.q) / area) + ' ' + u + '/ha' : cheio(l.dose) ? nr(l.dose) + ' ' + u + '/ha' : '', N(l.conc) ? nr(l.conc) + ' ' + u + '/100 L' : '', is || '', is ? C.addDays(a.data, is) : '', pu ? (comI ? C.comIva(pu, C.ivaProdL(l, ix, cfg)) : pu) : '']; }), ps.map((l) => val(C.valProd(l, a, st, cfg), C.ivaProdL(l, ix, cfg))));

    // ---- mão de obra ----
    const ts = a.trab || [], k = C.custoAtv(a, ix, st, cfg), mo0 = ts.reduce((t, l) => t + C.valTrab(l, a, ix, cfg), 0), extra = mo0 ? k.mo / mo0 : 1, dia = (l) => (l.dia ? maisDia(l.dia) + (l.dia_fim && l.dia_fim !== l.dia ? ' – ' + maisDia(l.dia_fim) : '') : l.dia_fim ? 'até ' + maisDia(l.dia_fim) : ''), hor = (l) => (l.ini ? INTL.hora(l.ini) : '') + (l.fim ? ' – ' + INTL.hora(l.fim) : '');
    parte('Mão de obra', [T('Trabalhador', 'txt', { fixa: 1 }), T('Função'), T('N.º de aplicador'), T('Equipa'), T('Dia'), T('Horário'), T('Dias', 'n1', { semTotal: 1 }), T('Horas por dia', 'n2'), T('Pausa por dia (h)', 'n2'), T('Motivo da pausa'), T('Horas', 'n2'), T('Custo por hora', 'eur'), T('Ferramentas'), T('Só em'), T('Área (ha)', 'n3')],
      ts.map((l) => { const w = ix.trab[l.t] || {}; return [w.nome || '?', w.funcao || '', w.num_aplicador || '', l.grupo || '', dia(l), hor(l), N(l.dias) || '', N(l.dias) ? N(l.hd) : '', N(l.pausa) || '', l.pausa_mot || '', r2(l.h), N(l.h) ? C.chTrab(l, a, ix, cfg) * extra : '', l.ferr || '', nomes(l.subs), N(l.area) ? r3(l.area) : '']; }), ts.map((l) => val(C.valTrab(l, a, ix, cfg) * extra, C.ivaTrabL(l, cfg))), ['Horas']);

    // ---- equipamentos: cada alfaia por baixo da máquina que a levou ----
    const ms = a.maq || [];
    parte('Equipamentos', [T('Equipamento', 'txt', { fixa: 1 }), T('Tipo'), T('Ligado a'), T('Trabalhador'), T('Dia'), T('Horário'), T('Horas', 'n2'), T('Pausa (h)', 'n2'), T('Distância'), T('Custo por hora', 'eur'), T('Só em'), T('Área (ha)', 'n3')],
      ms.map((l) => { const m = ix.maq[l.m] || {}, d = N(l.dist); return [m.nome || '?', m.tipo || '', l.de ? (ix.maq[l.de] || {}).nome || '' : '', l.t ? (ix.trab[l.t] || {}).nome || '?' : '', dia(l), hor(l), r2(l.h), N(l.pausa) || '', d ? (d < 1000 ? nr(d, 0) + ' m' : nr(d / 1000, 2) + ' km') : '', N(l.h) ? C.chMaqLinha(l, ix, a) : '', nomes(l.subs), N(l.area) ? r3(l.area) : '']; }), ms.map((l) => val(C.valMaq(l, ix, a), C.ivaMaqL(l, ix, cfg))));
    const cal = quadro('calib'); if (cal.length) poe(pares('Calibração', cal.concat(F.calib(a))));

    // ---- serviços ----
    const sv = Array.isArray(a.serv) && a.serv.length ? a.serv : N(a.servico) ? [{ nome: 'Serviço contratado', custo: N(a.servico), iva: a.iva_serv }] : [];
    parte('Serviços', [T('Serviço', 'txt', { fixa: 1 }), T('Fornecedor'), T('N.º de trabalhadores', 'n2', { semTotal: 1 }), T('Horário'), T('Pausa (h)', 'n2'), T('Horas', 'n2'), T('Preço por hora sem IVA', 'eur'), T('Só em'), T('Descrição')],
      sv.map((l) => [l.nome || 'Serviço', l.ent ? por('ent', l.ent).nome || '' : l.forn || '', N(l.trab) || '', hor(l), N(l.pausa) || '', N(l.horas) || '', N(l.preco_h) || '', nomes(l.subs), l.desc || '']), sv.map((l) => val(N(l.custo), C.ivaServL(l, cfg))));

    // ---- parâmetros, planta, pragas ----
    const lista = (titulo, xs, cols) => { if ((xs || []).length) poe(tabela(titulo, cols.map((c, i) => T(c[0], c[2] || 'txt', i ? {} : { fixa: 1 })), xs.map((l) => cols.map((c) => (cheio(l[c[1]]) ? (c[2] ? N(l[c[1]]) : String(l[c[1]])) : ''))))); };
    lista('Parâmetros de operação', a.param, [['Parâmetro', 'param'], ['Qualificador', 'qual'], ['Quantidade', 'q', 'n3'], ['Unidade', 'un'], ['Notas', 'notas']]);
    poe(pares(a.tipo === 'colheita' ? 'Qualidade da fruta' : 'Planta', quadro('planta')));
    lista('Produtividade', a.produtividade, [['Tipo', 'tipo'], ['Leitura', 'leitura', 'n3'], ['Unidade', 'un']]);
    lista('Perdas e estragos', a.perdas, [['O que se perdeu', 'tipo'], ['Leitura', 'leitura', 'n3'], ['Unidade', 'un'], ['Causa', 'causa']]);
    poe(pares('Praga ou doença observada', quadro('pragas')));
    lista('Pragas', a.pragas, [['Praga', 'nome'], ['Fase', 'fase'], ['Nível', 'nivel'], ['Estimativa de risco', 'risco']]);
    lista('Doenças', a.doencas, [['Doença', 'nome'], ['Fase', 'fase'], ['Nível', 'nivel'], ['Estimativa de risco', 'risco']]);
    lista('Armadilhas', a.armadilhas, [['Armadilha', 'armadilha'], ['Tipo', 'tipo'], ['Praga', 'praga'], ['Capturas', 'leitura', 'n2']]);
    lista('Auxiliares (inimigos naturais)', a.auxiliares, [['Auxiliar', 'nome'], ['Contagem', 'leitura', 'n2'], ['Notas', 'notas']]);

    // ---- análise ----
    if (a.tipo === 'analise') {
      const AN = (o.an || {})[a.tipo_analise || 'Solo'] || [], rot = { ...AN_MAIS, ...Object.fromEntries(Object.values(o.an || {}).flat()), ...Object.fromEntries(AN) }, w = a.wc && typeof a.wc === 'object' ? a.wc : {}, v = (c) => (cheio(a['an_' + c]) ? a['an_' + c] : w[c]);
      const ks = [...new Set(AN.map((x) => x[0]).concat(Object.keys(a).filter((c) => /^an_/.test(c) && !F.CAMPOS[c]).map((c) => c.slice(3))))];
      poe(pares('Valores do laboratório', ks.map((c) => [rot[c], typeof v(c) === 'number' ? nr(v(c), 4) : v(c)]).filter((x) => x[0])));
      lista('Resíduos fitossanitários', a.residuos, [['Substância ativa', 'sa'], ['Resultado (mg/kg)', 'valor', 'n3'], ['LMR (mg/kg)', 'lmr', 'n3']]);
    }
    // ---- plano de fertilização ----
    if (PLANO.some(([x]) => NUT.some(([n]) => cheio(a['pf_' + n + '_' + x])))) {
      const g = (n, x) => a['pf_' + n + '_' + x], linhas = PLANO.map(([x, r]) => [r, ...NUT.map(([n]) => (cheio(g(n, x)) ? N(g(n, x)) : ''))]).filter((r) => r.slice(1).some(cheio));
      const rec = NUT.map(([n]) => (cheio(g(n, 'rec')) ? N(g(n, 'rec')) : Math.max(0, N(g(n, 'cons')) - ['minmo', 'org', 'verde', 'agua', 'outros'].reduce((t, x) => t + N(g(n, x)), 0)))), apl = NUT.map(([n]) => (area > 0 ? ps.reduce((t, l) => t + N(l.q) * N(prod(l.p)[NP[n]]) / 100, 0) / area : 0));
      poe({ titulo: 'Balanço de nutrientes (kg/ha)', cols: [T('')].concat(NUT.map(([, n]) => T(n, 'n2'))), rows: linhas.concat([['Recomendado (calculado)', ...rec], ['Fornecido pelos produtos do plano', ...apl], ['Diferença', ...apl.map((x, i) => x - rec[i])]]) });
    }
    // ---- rega ou fertirrega registada pela ligação à rega ----
    const g = a.regadr; if (g && typeof g === 'object') poe(pares('Rega automática', [['Depósito', g.deposito], ['Setores', Array.isArray(g.setores) ? g.setores.filter(Boolean).join(', ') : g.setor], ['Programa', g.programa], ['Duração (min)', N(g.minutos) ? nr(g.minutos, 1) : ''], ['Volume de água (m³)', N(g.m3) ? nr(g.m3, 2) : ''], ['Litros', N(g.litros) ? nr(g.litros, 1) + (g.origem_litros ? ' (' + g.origem_litros + ')' : '') : '']]));
    // ---- localização ----
    const [gt, gi] = String(a.geo_ref || '').split(':'), gn = gt === 'ponto' ? (cheio(a.geo_lat) ? 'Ponto marcado no mapa ou pelo GPS' : '') : gi ? ({ sub: 'Subparcela', parc: 'Parcela', zona: 'Zona homogénea' }[gt] || '') + ': ' + (por(gt, gi).nome || '?') : '';
    poe(pares('Localização', [['Localização do registo', gn], ...quadro('local')]));

    // ---- custo ----
    if (k.total || k.iva) {
      const ls = [['Produtos', k.pr, k.pr_iva], ['Mão de obra', k.mo, k.mo_iva], ['Equipamentos', k.eq, k.eq_iva], ['Serviços', k.sv, k.sv_iva]].filter((x) => x[1] || x[2]), qs = [!comI || !soCom, comI && !soCom, comI].map((x, i) => (x ? i : -1)).filter((i) => i >= 0), l3 = (x) => { const y = [x[1], x[2] - x[1], x[2]]; return qs.map((i) => r2(y[i])); }, cs = [T('Valor sem IVA', 'eur'), T('Valor do IVA', 'eur'), T('Valor com IVA', 'eur')];
      poe({ titulo: 'Custo do registo', cols: [T('Parte do custo')].concat(qs.map((i) => cs[i])), rows: ls.map((x) => [x[0], ...l3(x)]), tot: ['Total', k.total, k.total_iva - k.total, k.total_iva].filter((x, i) => !i || qs.includes(i - 1)).map((x) => (typeof x === 'number' ? r2(x) : x)) });
      if (area > 0) secs[secs.length - 1].nota = 'Por hectare: ' + INTL.dinheiro((comI ? k.total_iva : k.total) / area, 2) + (comI ? ' com IVA' : ' sem IVA') + ' (' + nr(area, 4) + ' ha).';
    }
    // ---- anexos ----
    const ax = o.anexos || []; if (ax.length) poe(tabela('Anexos', [T('Ficheiro', 'txt', { fixa: 1 }), T('Categoria'), T('Descrição'), T('Data', 'data'), T('Tamanho')], ax.map((x) => [x.nome || 'Anexo', x.categoria || x.sec || '', x.desc || x.notas || '', x.data || '', N(x.tamanho) ? nr(N(x.tamanho) / 1024, 0) + ' KB' : ''])));
    if ((o.imagens || []).length) secs.push({ tipo: 'imagens', titulo: 'Fotografias', itens: o.imagens });
    // ---- quem e quando ----
    poe(pares('Quem registou', [['Criado por', a.criado_por], ['Criado em', a.criado ? INTL.dataHora(a.criado) : ''], ['Última alteração por', a.por], ['Última alteração em', a.atualizado && a.atualizado !== a.criado ? INTL.dataHora(a.atualizado) : '']]));
    return secs;
  };

  R.FAZ.registo = (rp, c) => {
    const { cfg, ix, st, atvs, o } = c, a = atvs[0]; if (!a) throw new Error('registo não encontrado');
    const k = C.custoAtv(a, ix, st, cfg), comI = C.ivaOn(cfg), area = C.areaAtv(a, ix), [ini, fim] = F.inicioFim(a), hs = (xs) => r2((xs || []).reduce((t, l) => t + N(l.h), 0)), RU = RUm();
    rp.titulo = 'Registo · ' + C.tipoNome(a.tipo);
    rp.subtitulo = [o.nomeExploracao || (rp.cab || {}).exploracao, a.operacao && a.operacao !== C.tipoNome(a.tipo) ? a.operacao : '', ini + (fim ? ' – ' + fim : '')].filter(Boolean).join(' · ');
    rp.ficheiro = ['Registo', a.operacao || C.tipoNome(a.tipo), String(a.data || '')].filter(Boolean).map((x) => INTL.t(x)).join(' ');
    rp.kpis = [area ? ['Área trabalhada', area, 'ha'] : null, N(a.kg) ? ['Quilos colhidos', N(a.kg), 'kg'] : null, (a.trab || []).length ? ['Horas de mão de obra', hs(a.trab), 'n2'] : null, (a.maq || []).length ? ['Horas de equipamentos', hs((a.maq || []).filter((l) => !l.de)), 'n2'] : null, k.total || k.iva ? [comI ? 'Custo com IVA' : 'Custo sem IVA', comI ? k.total_iva : k.total, 'eur'] : null].filter(Boolean);
    rp.secoes = F.secoes(a, c); rp.orientacao = 'l';
    if (RU && RU.ehTrat(a, ix)) rp.assinatura = a.responsavel || '';
  };
  R.FICHA = F;
  if (node) module.exports = F; else raiz.FICHA = F;
})(typeof window !== 'undefined' ? window : globalThis, typeof C !== 'undefined' ? C : undefined);
