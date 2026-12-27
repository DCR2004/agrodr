// AgroDR — segunda versão da importação completa do sistema anterior (extração 'agrodr-wisecrop-2').
// Acrescenta ao conversor de agrodr-wc.js o que a primeira versão deixava de fora e adapta os custos ao modelo do AgroDR:
//  - o custo de cada linha (mão de obra, máquina, alfaia, produto, serviço) passa a ficar no próprio registo de campo,
//    com o valor que tinha no sistema anterior, em vez de ficar também repetido como item de custo solto;
//  - operações, justificações, motivos de pausa e tipos de embalagem passam a fichas do AgroDR;
//  - trabalhadores, máquinas e alfaias com a ficha completa;
//  - tarefas feitas no trator (sem registo de campo) passam a registos de operação;
//  - movimentos de stock manuais (acertos, abastecimentos, outros) passam a documentos do AgroDR;
//  - as embalagens de quem compra a fruta (palotes) deixam de ser vendas a 0 €: ficam na venda da fruta com que foram;
//  - junta-se ao que já existe no AgroDR sem apagar o que foi preenchido ou editado cá.
(function (raiz) {
  const W = raiz.WCI || (typeof require !== 'undefined' ? require('./agrodr-wc.js') : null);
  const CC = (typeof C !== 'undefined' && C) || raiz.C || (typeof require !== 'undefined' ? require('./calc.js') : null);
  if (!W) return;
  const N = (v) => { const x = parseFloat(String(v == null ? '' : v).replace(/\s/g, '').replace(',', '.')); return Number.isFinite(x) ? x : 0; };
  const r2 = (x) => Math.round(x * 100) / 100, r4 = (x) => Math.round(x * 10000) / 10000;
  const d10 = (s) => String(s || '').slice(0, 10);
  const hh = (s) => (/\d{2}:\d{2}/.exec(String(s || '').slice(11)) || [''])[0];
  const sem = (s) => String(s || '').replace(/\s+/g, ' ').trim();
  const low = (s) => sem(s).toLowerCase();
  const cel = (r, i) => sem(String((r.c || [])[i] || '').replace(/\s*Detalhes\s*/g, ' '));
  const linhas = (fs, pref) => { const m = {}; Object.entries(fs || {}).forEach(([k, v]) => { const x = new RegExp('^' + pref + '-(\\d+)-(.+)$').exec(k); if (x) (m[x[1]] = m[x[1]] || {})[x[2]] = v; }); return Object.keys(m).sort((a, b) => a - b).map((i) => ({ i: +i, ...m[i] })).filter((l) => l.DELETE !== true); };
  const linT = (ts, pref, i) => { const o = {}; Object.entries(ts || {}).forEach(([k, v]) => { const x = new RegExp('^' + pref + '-' + i + '-(.+)$').exec(k); if (x) o[x[1]] = v; }); return o; };
  const sim = (v) => (v === true || v === 'True' || v === 'on' ? 'Sim' : 'Não');
  const vis = (f) => (f.visible === false ? 'Não' : 'Sim');
  // valor de um item de custo: «0.00 €», «-12.40 €» ou «Valor de aquisição: 2 450.00 €»
  W.valorCusto = (s) => { const t = String(s || ''); const aq = /aquisição:\s*(-?[\d\s]+(?:\.\d+)?)\s*€/.exec(t); const m = /(-?\d[\d\s]*(?:\.\d+)?)\s*€/.exec(t); return { v: aq ? N(aq[1]) : m ? N(m[1]) : 0, aq: !!aq }; };
  // «09h30» → 9.5
  const hm = (s) => { const x = /(\d+)h(\d+)/.exec(String(s || '')); return x ? +x[1] + +x[2] / 60 : 0; };
  const TIPO_OPER = { 'Operação geral': 'Operação geral', Colheita: 'Colheita', Falta: 'Falta', 'Fertilização': 'Fertilização', Fertirrega: 'Fertirrega', 'Controlo biológico': 'Controlo biológico', 'Pulverização': 'Pulverização', Rega: 'Rega', Poda: 'Poda', 'Manutenção': 'Manutenção', 'Análise': 'Análise', 'Observação': 'Observação' };

  W.v2 = (X, out, E, H) => {
    const cfg = X.config || {}, L = X.listas || {}, F = 'Importação';
    const tx = (r, k) => { const t = r.t && r.t[k]; return Array.isArray(t) ? t.join(', ') : t != null && t !== '' ? String(t) : ''; };
    const porId = (col) => Object.fromEntries(out[col].map((o) => [o.id, o]));
    // ---------- fichas ----------
    const trabs = porId('trab');
    (cfg.worker || []).forEach((r) => {
      const f = r.f || {}, o = trabs['wc-trab-' + r.id]; if (!o) return;
      Object.assign(o, { cor: f.color || o.cor || '', telefone: f.phone_0 || o.telefone || '', visivel: vis(f), horas_dia: f.schedule_work_duration ? N(f.schedule_work_duration) / (N(f.schedule_work_duration) > 24 ? 60 : 1) : '', grupo: tx(r, 'worker_groups') || o.grupo || '', funcao: o.funcao || (f.applicator_code ? 'Aplicador' : '') });
      if (f.pin_code) o.rfid = o.rfid || ''; // o código PIN do quiosque não se copia (é uma credencial)
    });
    const maqs = porId('maq');
    const anoDe = (s) => (s ? +String(s).slice(0, 4) || '' : '');
    (cfg.equipment || []).forEach((r) => {
      const f = r.f || {}, o = maqs['wc-maq-' + r.id]; if (!o) return;
      Object.assign(o, { fabricante: f.manufacturer || '', modelo: f.model || '', matricula: f.license_plate || '', ano: f.year || anoDe(f.acquisition_date), data_aquisicao: d10(f.acquisition_date), combustivel: tx(r, 'fuel_type') || '', preco_comb: N(f.fuel_cost) || '', consumo: N(f.average_consumption) || '', potencia_cv: N(f.engine_power) || '', vida_anos: N(f.amortization_years) || '', horas_ano: N(f.work_hours_per_year) || '', amortizacao: f.confirm_amortization_cost_per_hour ? 'Sim' : 'Não', cor: f.color || '', visivel: vis(f), alfaias: (f.associated_implements || []).map((x) => 'wc-alf-' + x) });
      if (/trator/i.test(tx(r, 'type') || f.type || '')) o.tipo = 'Trator';
    });
    (cfg.implement || []).forEach((r) => {
      const f = r.f || {}, o = maqs['wc-alf-' + r.id]; if (!o) return;
      Object.assign(o, { fabricante: f.manufacturer || '', matricula: f.license_plate || '', data_aquisicao: d10(f.acquisition_date), ano: anoDe(f.acquisition_date), preco_aquisicao: N(f.cost) || '', iva: f.vat_percentage !== '' && f.vat_percentage != null ? N(f.vat_percentage) : '', vida_anos: N(f.amortization_years) || '', horas_ano: N(f.work_hours_per_year) || '', amortizacao: f.confirm_amortization_cost_per_hour ? 'Sim' : 'Não', capacidade: N(f.capacity) ? N(f.capacity) + ' ' + (tx(r, 'capacity_units') || '') : '', fornecedor: f.provider ? tx(r, 'provider') : '', cor: f.color || '', visivel: vis(f) });
      if (tx(r, 'type')) o.notas = [tx(r, 'type'), f.manufacturer].filter(Boolean).join(' · ');
    });
    out.oper = (cfg.operation || []).map((r) => { const f = r.f || {}; const tp = tx(r, 'type') || f.type || ''; return { id: 'wc-oper-' + r.id, nome: f.name || '', tipo: TIPO_OPER[tp] || (tp ? tp : 'Operação geral'), cor: f.color || '', visivel: vis(f), custo_mo: f.consider_labor_costs === false ? 'Não' : 'Sim', custo_maq: f.consider_farmware_costs === false ? 'Não' : 'Sim', fonte: F }; }).filter((o) => o.nome);
    out.justif = [].concat(
      (cfg.justification || []).map((r) => ({ id: 'wc-justif-' + r.id, nome: (r.f || {}).name || '', tipo: 'Falta', remunerada: 'Não', cor: (r.f || {}).color || '', visivel: vis(r.f || {}), fonte: F })),
      (cfg.break_motive || []).map((r) => ({ id: 'wc-pausa-' + r.id, nome: (r.f || {}).name || '', tipo: 'Pausa', remunerada: 'Sim', cor: (r.f || {}).color || '', visivel: vis(r.f || {}), fonte: F }))).filter((o) => o.nome);
    out.embal = (cfg.package_type || []).map((r, i) => { const f = r.f || {}; const un = tx(r, 'unit') || f.unit || ''; return { id: 'wc-embal-' + r.id, nome: f.name || '', capacidade: /kg/i.test(un) || !un ? N(f.capacity) || '' : '', capacidade_txt: N(f.capacity) ? N(f.capacity) + ' ' + un : '', ordem: i + 1, cor: f.color || '', visivel: vis(f), fonte: F }; }).filter((o) => o.nome);
    // setores e tanques com os campos que faltavam
    const setores = porId('setor');
    (cfg.sector || []).forEach((r) => { const f = r.f || {}, o = setores['wc-setor-' + r.id]; if (!o) return; Object.assign(o, { cor: f.color || '', visivel: vis(f), plantas: N(f.user_plants_number) || '', entrelinha: N(f.width_row) || '', larg_cama: N(f.larg_cama) || '', dist_emissores: N(f.emitters_spacing) || '', dist_rampas: N(f.rampas_spacing) || '', eficiencia: N(f.sys_efficiency) || '', frequencia: f.irrigation_frequency || '' }); });

    // ---------- custos do sistema anterior: de onde vem cada item ----------
    const nomeTrab = {}; out.trab.forEach((t) => { nomeTrab[low(t.nome)] = t.id; });
    const nomeMaq = {}; out.maq.forEach((m) => { nomeMaq[low(m.nome)] = m.id; });
    const linhaDe = {}; // id da linha → { a, kind, l }
    const atvDe = Object.fromEntries(out.atv.map((a) => [a.id, a]));
    const porHora = {}; // trabalhador|data|hora → { a, l }
    const movR = new Map((L.inv_movimentos || []).map((r) => [String(r.id), r]));
    const regs = [], movF = new Map(((X.forms || {}).inv_movimentos || []).map((m) => [String(m.id), m]));
    Object.entries(X.atividades || {}).forEach(([T, rs]) => (rs || []).forEach((r) => { const a = atvDe['wc-atv-' + T + '-' + r.id]; if (a) regs.push({ T, r, a }); }));
    // a linha pode acabar noutro dia que não o do registo (um trabalho de três dias num registo de um só)
    const diaFim = (l, a) => { const f = d10(l.end_date), i = d10(l.start_date) || a.data; return f && f > i && f !== (a.data_fim || a.data) ? { dia_fim: f } : {}; };
    regs.forEach(({ r, a }) => {
      const li = r.linhas || {}, lt = r.linhas_t || {}, f = r.f || {};
      a.hora_fim = hh(f.end_date) || a.hora_fim || '';
      if (N(f.worked_area)) a.area_trab = N(f.worked_area);
      if (N(f.worked_area_percentage)) a.area_pct = N(f.worked_area_percentage);
      delete a.wc_custos;
      // mão de obra: uma linha por trabalhador, com as horas, a pausa e o valor que tinha
      a.trab = [];
      linhas(li, 'labor_log').forEach((l) => {
        const t = linT(lt, 'labor_log', l.i), ws = l.workers || [], h = r2(N(l.duration_minutes) / 60), p = r2(N(l.break_minutes) / 60);
        const nomes = Array.isArray(t.workers) ? t.workers : [];
        ws.forEach((w, j) => {
          const x = { t: 'wc-trab-' + w, h, ...(p ? { pausa: p } : {}), ini: hh(l.start_date), fim: hh(l.end_date), ...(d10(l.start_date) && d10(l.start_date) !== a.data ? { dia: d10(l.start_date) } : {}), ...diaFim(l, a), _v: null, _n: low(nomes[j] || (out.trab.find((o) => o.id === 'wc-trab-' + w) || {}).nome), _tot: ws.length ? N(l.total_cost) / ws.length : 0 };
          if (t.worker_groups && t.worker_groups.length) x.grupo = [].concat(t.worker_groups).join(', ');
          if (t.tools && t.tools.length) x.ferr = [].concat(t.tools).join(', ');
          if ((l.crops || []).length && (l.crops || []).length !== (a.subs || []).length) x.subs = l.crops.map((c) => 'wc-sub-' + c);
          a.trab.push(x);
          porHora[x._n + '|' + d10(l.start_date) + '|' + hh(l.start_date)] = { a, l: x };
        });
        if (l.id) linhaDe[l.id] = { a, kind: 'trab', ls: a.trab.filter((x) => x.ini === hh(l.start_date) && ws.includes(x.t.slice(8))) };
      });
      // máquinas e alfaias
      a.maq = [];
      linhas(li, 'equipment_usage_log').forEach((l) => {
        const h = r2(N(l.duration_minutes) / 60), ls = [];
        if (l.equipment) ls.push({ m: 'wc-maq-' + l.equipment, h });
        ['implement', 'implement_2', 'implement_3'].forEach((k) => { if (l[k]) ls.push({ m: 'wc-alf-' + l[k], h }); });
        ls.forEach((x) => { x._v = null; x._n = low((out.maq.find((o) => o.id === x.m) || {}).nome); x.ini = hh(l.start_date); x.fim = hh(l.end_date); Object.assign(x, diaFim(l, a)); a.maq.push(x); });
        if (l.id) linhaDe[l.id] = { a, kind: 'maq', ls };
      });
      // produtos: o valor da linha é o do sistema anterior (preço por unidade guardado na linha)
      const tipoP = a.tipo === 'fertilizacao' ? 'Fertilizante' : a.tipo === 'pulverizacao' ? 'Fitossanitário' : '';
      a.prods = [];
      linhas(li, 'product_log').forEach((l) => {
        const t = linT(lt, 'product_log', l.i), mv = movF.get(String(l.productlog_ptr || '')) || { f: {}, t: {} };
        const mr = movR.get(String(l.productlog_ptr || '')), nomeMov = mr ? cel(mr, 3).replace(/\s+(Fruta|Fitossanitário|Fertilizante|Combustível|Embalagem|Outros?|Sementes?|Plantas?)$/i, '') : '';
        const nome = l.product_name || t.product_name || mv.t.product_name || mv.f.product_name || nomeMov || '', un = t.unit || l.unit || mv.t.unit || mv.f.unit || '';
        const pid = H.usado(nome, un, tipoP); if (!pid) return;
        const x = { p: pid, q: Math.abs(N(l.quantity)), dose: N(l.dosage) || '', conc: N(l.concentration) || N(l.user_concentration) || '' };
        if (l.motive) x.mot = String(t.motive || l.motive);
        if (l.lot) x.lote = l.lot;
        if (N(l.quantity) && l.value !== '' && l.value != null) x.pu = r4(Math.abs(N(l.value) / N(l.quantity)));
        a.prods.push(x);
        if (l.productlog_ptr) linhaDe[l.productlog_ptr] = { a, kind: 'prod', ls: [x] };
      });
      linhas(li, 'service_log').forEach((l) => { if (l.id) linhaDe[l.id] = { a, kind: 'serv', ls: [] }; });
    });
    // tarefas feitas no trator (não têm registo de campo): passam a registos de operação
    const subPorNome = out.sub.map((s) => [low(s.nome), s.id]).sort((x, y) => y[0].length - x[0].length);
    const tarefas = new Map((L.tarefas || []).map((r) => [r.id, r]));
    const trator = {};
    (L.tarefas || []).filter((r) => r.a && r.a.source === 'tractors').forEach((r) => {
      const quando = cel(r, 1), d = (/(\d{4}-\d{2}-\d{2})/.exec(quando) || [])[1] || '', hs = quando.slice(10).match(/\d{2}:\d{2}/g) || [];
      const h = r2(hm(cel(r, 2))), nomeT = low(cel(r, 3)), eqTxt = low(cel(r, 6));
      let subsTxt = low(cel(r, 5)).replace(/\s*divisão por .*$/, ''); const subs = [];
      subPorNome.forEach(([n, id]) => { if (n && subsTxt.includes(n)) { subs.push(id); subsTxt = subsTxt.split(n).join(' '); } });
      const ms = Object.entries(nomeMaq).filter(([n]) => n && eqTxt.includes(n)).map(([, id]) => id);
      const a = { id: 'wc-atv-trator-' + r.id, tipo: 'operacao', data: d, hora_ini: hs[0] || '', hora_fim: hs[1] || '', operacao: cel(r, 4) || 'Operação geral', subs, trab: nomeTrab[nomeT] ? [{ t: nomeTrab[nomeT], h, _v: null, _n: nomeT }] : [], maq: ms.map((m) => ({ m, h, _v: null, _n: low((out.maq.find((o) => o.id === m) || {}).nome) })), prods: [], area_trab: N(cel(r, 7)) || '', notas: 'Registado no trator.' + (nomeTrab[nomeT] ? '' : ' Trabalhador: ' + cel(r, 3)) + (ms.length || !eqTxt || eqTxt === '-' ? '' : ' Equipamento: ' + cel(r, 6)), origem: 'trator', fonte: F };
      out.atv.push(a); trator[r.id] = a;
    });
    // cada item de custo vai para a linha de onde vem; os que não vêm de nenhuma ficam como custos
    const absorvidos = new Set(), soltos = [], movsIds = new Set((L.inv_movimentos || []).map((r) => r.id));
    const poe = (ls, nome, v) => { const parece = (l) => l._n && (nome.includes(l._n) || l._n.includes(nome)); const x = ls.find((l) => l._v == null && l._n === nome) || ls.find((l) => l._n && l._n === nome) || ls.find((l) => l._v == null && parece(l)) || ls.find(parece) || (ls.length === 1 ? ls[0] : null); if (!x) return false; x._v = (x._v || 0) + v; return true; };
    (L.custos || []).forEach((r) => {
      const o = (r.a && r.a.obj_id) || '', tipo = cel(r, 2), { v, aq } = W.valorCusto(cel(r, 5)), nome = low(cel(r, 7));
      const cat = /Mão de Obra$/.test(tipo) ? 'trab' : /Equipamentos$/.test(tipo) ? 'maq' : /Produtos$/.test(tipo) ? 'prod' : /Serviços$/.test(tipo) ? 'serv' : 'outro';
      let ok = false;
      const ld = linhaDe[o];
      if (ld && ld.kind === 'prod' && cat === 'prod') { ld.ls[0]._vp = (ld.ls[0]._vp || 0) + v; ok = true; }
      else if (ld && ld.kind === 'serv' && cat === 'serv') ok = true;
      else if (ld && (ld.kind === cat || (cat === 'maq' && ld.kind === 'trab'))) ok = poe(ld.kind === cat ? ld.ls : [], nome, v) || (cat === 'maq' && poe(ld.a.maq, nome, v));
      else if (tarefas.has(o)) {
        const t = tarefas.get(o);
        if (trator[o]) ok = poe(cat === 'trab' ? trator[o].trab : trator[o].maq, nome, v);
        else { const q = cel(t, 1), k = low(cel(t, 3)) + '|' + ((/(\d{4}-\d{2}-\d{2})/.exec(q) || [])[1] || '') + '|' + ((q.slice(10).match(/\d{2}:\d{2}/) || [])[0] || ''); const ph = porHora[k]; if (ph) ok = cat === 'trab' ? poe([ph.l], nome, v) : poe(ph.a.maq, nome, v); }
      }
      if (!ok && cat === 'prod' && !v && movsIds.has(o)) ok = true; // produto sem valor num movimento de stock: o movimento já vem como compra ou documento
      if (ok) absorvidos.add('wc-custo-' + r.id); else soltos.push(r.id);
    });
    // valor final de cada linha: custo por hora = valor ÷ horas (o AgroDR guarda o custo por hora da linha)
    out.atv.forEach((a) => {
      [...(a.trab || []), ...(a.maq || [])].forEach((x) => {
        const v = x._v != null ? x._v : x._tot || 0;
        if (x.h > 0) x.ch = r4(v / x.h); else if (v) x.v = r2(v);
        delete x._v; delete x._n; delete x._tot;
      });
      (a.prods || []).forEach((x) => { if (x._vp != null) { if (N(x.q)) x.pu = r4(Math.abs(x._vp) / N(x.q)); else if (x._vp) x.v = r2(x._vp); } delete x._vp; });
    });
    out.custo = out.custo.filter((c) => !absorvidos.has(c.id));
    out._absorvidos = absorvidos;

    // ---------- movimentos de stock manuais → documentos do AgroDR ----------
    const ptrs = new Set(Object.keys(linhaDe));
    const docLinhas = new Set(); (X.docs || []).forEach((d) => Object.entries(d.f || {}).forEach(([k, v]) => { if (/-(id|productlog_ptr)$/.test(k) && v) docLinhas.add(String(v)); }));
    const movs = new Map((L.inv_movimentos || []).map((r) => [r.id, r]));
    ((X.forms || {}).inv_movimentos || []).forEach((m) => {
      if (ptrs.has(m.id) || docLinhas.has(m.id)) return;
      const f = m.f || {}, t = m.t || {}, row = movs.get(m.id) || { a: {} };
      const tp = f.type || '', ent = /input/.test(row.a.type || '') || N(f.quantity) > 0;
      if (tp === 'harvest') return; // entrada da fruta colhida: o AgroDR tira-a dos registos de colheita
      const nome = t.product_name || f.product_name || ''; const pid = H.usado(nome, t.unit || f.unit || ''); if (!pid) return;
      const q = Math.abs(N(f.quantity));
      const tm = tp === 'stock_adjustment' ? 'Acerto de stock' : tp === 'refueling' ? 'Abastecimento de combustível' : ent ? 'Outro' : 'Outro';
      out.doc.push({ id: 'wc-mov-' + m.id, ger: true, data: d10(f.date), mov: ent ? 'Entrada' : 'Saída', tipo_doc: 'Movimento interno', tipo_mov: tm, codigo: f.document_ref || '', entidade: t.provider || '', linhas: [{ p: pid, produto: nome, quantidade: q, q_stock: q, unidade: t.unit || f.unit || '', valor: Math.abs(N(f.value)), valor_iva: Math.abs(N(f.value_with_vat)) || '', iva: f.vat_percentage !== '' && f.vat_percentage != null ? N(f.vat_percentage) : '' }], servicos: [], pago: '', notas: f.notes || '', fonte: F });
    });

    // ---------- recomendações, entidades e contactos: o texto completo da ficha ----------
    const recF = new Map(((X.forms || {}).recomendacoes || []).map((x) => [x.id, x]));
    out.rec.forEach((o) => { const x = recF.get(String(o.id).replace('wc-rec-', '')); if (x && x.txt) o.texto_original = x.txt.slice(0, 3000); });
    const entF = new Map(((X.forms || {}).entities || []).map((x) => [x.id, x]));
    out.ent.forEach((o) => {
      const x = entF.get(String(o.id).replace('wc-ent-', '')); if (!x) return; const f = x.f || {}, t = x.t || {};
      Object.assign(o, { nif: f.vat_number || f.nif || o.nif || '', morada: [f.address, f.zip_code, f.city].filter(Boolean).join(', ') || o.morada || '', email: f.email || o.email || '', telefone: f.phone || f.phone_0 || o.telefone || '', pais: t.country || '', notas: f.notes || o.notas || '' });
    });
  };

  // No sistema anterior uma recomendação também aparece na lista dos registos, com «Em progresso: x %», e o trabalho feito
  // aponta para ela em recommended_activity. Não é um trabalho feito: fica em Recomendações, com o conteúdo todo.
  W.idsRec = (X) => {
    const rec = new Map(), feitos = new Map();
    Object.entries(X.atividades || {}).forEach(([T, rs]) => (rs || []).forEach((r) => {
      const alvo = String((r.f || {}).recommended_activity || ''); if (alvo) feitos.set(alvo, (feitos.get(alvo) || []).concat('wc-atv-' + T + '-' + r.id));
      if (/Em progresso:/.test((r.lista || []).join(' '))) rec.set(String(r.id), 'wc-atv-' + T + '-' + r.id);
    }));
    return new Map([...rec].map(([id, k]) => [k, feitos.get(id) || []]));
  };
  // S: { atv, rec, prod }. Devolve o que muda: recomendações completas, trabalhos feitos com a ligação e registos a tirar do caderno.
  W.passarRecs = (X, S) => {
    const ids = W.idsRec(X), A = new Map((S.atv || []).map((a) => [a.id, a])), usadas = new Set();
    // a mesma recomendação pode ter vários trabalhos com o mesmo número: cada um fica na sua ficha (primeiro a das mesmas subparcelas)
    const fichaDe = (a) => { const l = (S.rec || []).filter((r) => r.num && r.num === a.rec_num && !usadas.has(r.id)), k = (x) => (x || []).slice().sort().join(); return l.find((r) => k(r.subs) === k(a.subs)) || l[0]; };
    const T = (CC && CC.TIPOS) || {}, P = new Map((S.prod || []).map((p) => [p.id, p])), rec = [], atv = [], apagar = [];
    ids.forEach((feitos, id) => {
      const a = A.get(id); if (!a) return;
      const r = fichaDe(a) || { id: 'wc-rec-de-' + id.replace('wc-atv-', ''), num: a.rec_num || '', estado: feitos.length ? 'Aplicada' : 'Pendente', fonte: a.fonte }, dados = {}; usadas.add(r.id);
      Object.entries(a).forEach(([k, v]) => { if (!['id', 'criado', 'criado_por', 'atualizado', 'por', 'rec_id', 'rec_num', 'wc', 'fonte'].includes(k)) dados[k] = v; });
      const limpa = (l) => { const x = { ...l }; ['ch', 'pu', 'v', 'iva'].forEach((k) => { if (!N(x[k]) || k === 'iva') delete x[k]; }); return x; };
      ['trab', 'maq', 'prods'].forEach((k) => { dados[k] = (dados[k] || []).map(limpa); });
      const f0 = feitos.map((x) => A.get(x)).find(Boolean);
      rec.push({ ...r, tipo: T[a.tipo] || r.tipo || '', tipo_k: a.tipo, data: a.data || r.data, subs: (a.subs || []).length ? a.subs : r.subs || [], alvo: a.alvo || r.alvo || '', produtos: (a.prods || []).map((l) => { const p = P.get(l.p); return p ? p.nome + ' ' + String(l.q).replace('.', ',') + ' ' + (p.unidade || '') : ''; }).filter(Boolean).join('\n'), dados, wc: a.wc || r.wc, wc_atv: id, ...(f0 ? { atv: f0.id, aplicada_em: f0.data } : {}) });
      feitos.forEach((x) => { const b = A.get(x); if (b) atv.push({ ...b, rec_id: r.id }); });
      apagar.push(id);
    });
    // o stock de hoje fica igual: sai do stock inicial o que estas recomendações estavam a gastar
    const prod = [];
    if (CC && CC.stock && S.compra) { const fora = new Set(apagar), s0 = CC.stock(S), s1 = CC.stock({ ...S, atv: S.atv.filter((a) => !fora.has(a.id)) }); S.prod.forEach((p) => { const d = s1[p.id] && s0[p.id] ? s1[p.id].stock - s0[p.id].stock : 0; if (Math.abs(d) > 1e-6) prod.push({ ...p, stock_inicial: Math.round((N(p.stock_inicial) - d) * 1000) / 1000 }); }); }
    return { rec, atv, prod, apagar };
  };

  // Embalagens (palotes, caixas…). No sistema anterior iam numa linha a 0 € do documento de venda e chegavam numa «compra» ou
  // «transferência» sem fruta. No AgroDR não são vendas nem compras: cada documento guarda-as em «embs» e contam na conta da empresa.
  // S: { doc, venda, compra, receita, atv, prod, embal, ent }. Devolve só o que muda; correr outra vez não muda mais nada.
  W.arrumarEmbs = (S) => {
    const R = { doc: [], venda: [], prod: [], apagar: { doc: [], venda: [], compra: [], receita: [] }, juntos: [], sugeridos: [] };
    if (!CC || !CC.embArruma) return R;
    const Ex = CC.embIx(S), D = new Map((S.doc || []).map((d) => [d.id, d])), novos = new Map(), cod = (s) => low(s).replace(/[^a-z0-9]/g, '');
    const ler = (id) => novos.get(id) || D.get(id), poe = (d) => novos.set(d.id, d);
    const cheia = (l) => !!sem(l.produto || l.fruta || l.desc) || !!N(l.valor);
    const temFruta = (d) => (d.linhas || []).some((l) => !l.p && cheia(l) && !CC.embLinha(l, Ex));
    // 1. as linhas a 0 € passam para «embs»; o documento que só tem embalagens é uma guia de embalagens, sem pagamento
    (S.doc || []).forEach((d) => {
      let x = CC.embArruma(d, Ex); const ls = x.linhas || [];
      if (!(x.servicos || []).some(cheia) && !ls.some((l) => cheia(l) && !CC.embLinha(l, Ex)) && ((x.embs || []).length || ls.some((l) => CC.embLinha(l, Ex))) && !CC.EMB_MOV.test(x.tipo_mov || '') && !/acerto|desperd|roubo/i.test(x.tipo_mov || ''))
        x = { ...x, linhas: [], embs: x.embs || [], tipo_mov: CC.EMB_NOME_MOV[x.mov] || CC.EMB_NOME_MOV.Entrada, pago: '', tipo_doc: x.tipo_doc || (/^GT\b/i.test(sem(x.codigo)) ? 'Guia de transporte' : '') };
      if (x !== d) poe(x);
    });
    // 2. a saída de embalagens registada à parte, com o número e a data de uma venda que não as tem, é a dessa venda
    const todos = () => (S.doc || []).map((d) => ler(d.id)).filter((d) => !R.apagar.doc.includes(d.id));
    todos().filter((d) => d.mov === 'Saída' && /movimento interno/i.test(d.tipo_doc || '') && cod(d.codigo) && (d.embs || []).length && CC.ehDocEmb(d, Ex)).forEach((m) => {
      const v = todos().filter((d) => d.id !== m.id && d.mov === 'Saída' && d.data === m.data && cod(d.codigo) === cod(m.codigo) && temFruta(d) && !CC.embsDoc(d, Ex).length);
      if (v.length !== 1) return;
      poe({ ...v[0], embs: m.embs, embs_mov: m.id }); novos.delete(m.id); R.apagar.doc.push(m.id); R.juntos.push({ de: m.id, para: v[0].id, n: m.embs.reduce((t, e) => t + e.n, 0) });
    });
    // 3. movimentos sem empresa: a única empresa com embalagens nesse ano
    CC.embSugere({ ...S, doc: todos() }).filter((x) => x.empresa).forEach((x) => {
      const d = ler(x.id), e = (S.ent || []).find((y) => low(y.nome) === low(x.empresa)), nota = 'Empresa indicada pelo AgroDR: era a única com embalagens registadas nesse ano.';
      if (sem(d.entidade)) return; poe({ ...d, entidade: x.empresa, ent: e ? e.id : '', nif: d.nif || (e && e.nif) || '', emb_sug: 1, notas: [sem(d.notas), nota].filter(Boolean).join(' · ') }); R.sugeridos.push({ id: d.id, empresa: x.empresa, n: x.n * x.s });
    });
    // 4. as vendas de embalagens a 0 € saem; a primeira fruta do documento leva o número delas
    const prim = new Map(), nl = (v) => N((/-v?(\d+)$/.exec(v.id) || [])[1]);
    (S.venda || []).filter((v) => D.has(CC.docDaVenda(v))).sort((a, b) => nl(a) - nl(b)).forEach((v) => {
      const k = CC.docDaVenda(v), d = ler(k); if (CC.embVenda(v, Ex)) { if ((d.embs || []).length) R.apagar.venda.push(v.id); return; }
      if (prim.has(k)) return; prim.set(k, v.id);
      if ((d.embs || []).length && JSON.stringify(v.embs || []) !== JSON.stringify(d.embs)) R.venda.push({ ...v, embs: d.embs });
    });
    // 5. receitas «Venda de Palotes» e compras de embalagens a 0 € que nasceram desses documentos
    const comEmbs = (id) => { const d = id && ler(id); return !!d && (d.embs || []).length > 0; };
    (S.receita || []).forEach((r) => { if (!N(r.valor) && comEmbs(r.doc_id) && /^Venda de /.test(r.desc || '') && CC.ehEmb(String(r.desc).replace(/^Venda de /, '').replace(/ \([^)]*\)$/, ''), Ex)) R.apagar.receita.push(r.id); });
    (S.compra || []).forEach((c) => { const p = Ex.prod[c.prod]; if (!N(c.valor) && p && p.tipo === 'Embalagem' && comEmbs(CC.docDaVenda(c))) R.apagar.compra.push(c.id); });
    R.doc = [...novos.values()];
    // 6. o stock de hoje fica igual: antes só contavam os documentos feitos no AgroDR, e a diferença estava escondida no stock inicial
    if (R.doc.length) {
      const fora = (col) => new Set(R.apagar[col]), S2 = { ...S, doc: todos(), venda: (S.venda || []).filter((v) => !fora('venda').has(v.id)), compra: (S.compra || []).filter((c) => !fora('compra').has(c.id)) }, st = CC.stock(S2);
      (S.prod || []).filter((p) => p.tipo === 'Embalagem' && st[p.id]).forEach((p) => {
        let antes = N(p.stock_inicial) + (S.compra || []).filter((c) => c.prod === p.id).reduce((t, c) => t + N(c.q), 0) - (S.atv || []).reduce((t, a) => t + (a.prods || []).filter((l) => l.p === p.id && !l.tanque).reduce((u, l) => u + N(l.q), 0), 0);
        (S.doc || []).forEach((d) => { const s = d.mov === 'Entrada' ? 1 : -1; if (d.ger) (d.linhas || []).filter((l) => l.p === p.id && !(d.mov === 'Entrada' && /^(Compra|)$/.test(d.tipo_mov || ''))).forEach((l) => { antes += s * N(l.q_stock != null && l.q_stock !== '' ? l.q_stock : l.quantidade); }); (d.embs || []).filter((e) => CC.embK(e.tipo) === CC.embK(p.nome)).forEach((e) => { antes += s * N(e.n); }); });
        const si = Math.round((N(p.stock_inicial) + antes - st[p.id].stock) * 1000) / 1000; if (Math.abs(si - N(p.stock_inicial)) > 1e-6) R.prod.push({ ...p, stock_inicial: si });
      });
    }
    return R;
  };
  // o mesmo, sobre o que o conversor vai gravar
  W.embsFim = (out, E, apagar) => {
    const r = W.arrumarEmbs(out), nd = new Map(r.doc.map((d) => [d.id, d])), nv = new Map(r.venda.map((v) => [v.id, v])), sai = (col, id) => r.apagar[col].includes(id);
    out.doc = out.doc.filter((d) => !sai('doc', d.id)).map((d) => nd.get(d.id) || d); out.venda = out.venda.filter((v) => !sai('venda', v.id)).map((v) => nv.get(v.id) || v); out.compra = out.compra.filter((c) => !sai('compra', c.id));
    ['doc', 'venda', 'compra'].forEach((col) => { const x = (E[col] || []).filter((o) => sai(col, o.id)).map((o) => o.id); if (x.length) apagar[col] = (apagar[col] || []).concat(x); });
    r.prod.forEach((p) => { const q = out.prod.find((x) => x.id === p.id); if (q) q.stock_inicial = p.stock_inicial; });
  };

  // Depois do conversor: stock inicial calibrado pelo stock final do sistema anterior (já com os acertos manuais),
  // apagar os itens de custo que passaram para os registos e juntar ao que já existe sem perder o que se preencheu cá.
  W.v2fim = (X, out, E, apagar) => {
    const L = X.listas || {};
    W.embsFim(out, E, apagar);
    const pr = W.passarRecs(X, { atv: out.atv, rec: out.rec, prod: out.prod });
    if (pr.apagar.length) {
      const fora = new Set(pr.apagar), nr = new Map(pr.rec.map((r) => [r.id, r])), na = new Map(pr.atv.map((a) => [a.id, a]));
      out.atv = out.atv.filter((a) => !fora.has(a.id)).map((a) => na.get(a.id) || a);
      out.rec = out.rec.map((r) => nr.get(r.id) || r).concat(pr.rec.filter((r) => !out.rec.some((x) => x.id === r.id)));
      apagar.atv = (apagar.atv || []).concat((E.atv || []).filter((a) => fora.has(a.id)).map((a) => a.id));
    }
    // terceira passagem (agrodr-wc3.js): fichas e registos completos, cada campo no seu lugar
    if (W.acertar) { out.cfgGeral = (E.cfg || []).find((x) => x.id === 'geral'); const r3 = W.acertar(X, out); delete out.cfgGeral; const fora3 = new Set(r3.apagar.ent); out.ent = out.ent.filter((e) => !fora3.has(e.id)); apagar.ent = (apagar.ent || []).concat((E.ent || []).filter((e) => fora3.has(e.id)).map((e) => e.id)); const c3 = new Set(r3.apagar.custo); out.custo = out.custo.filter((c) => !c3.has(c.id)); apagar.custo = (apagar.custo || []).concat((E.custo || []).filter((c) => c3.has(c.id)).map((c) => c.id)); }
    const stockWc = (L.stock || []).map((r) => ({ nome: low(cel(r, 0)), q: N(cel(r, 2)), pm: N(cel(r, 3)) }));
    const novos = new Set(out.custo.map((c) => c.id));
    apagar.custo = (apagar.custo || []).concat((E.custo || []).filter((c) => /^wc-custo-/.test(c.id) && !novos.has(c.id)).map((c) => c.id));
    delete out._absorvidos;
    // juntar: o que já existe fica; o novo preenche o que está vazio e atualiza o que veio do sistema anterior,
    // exceto nas fichas que já foram editadas no AgroDR (produtos e investimentos), onde manda o que está cá.
    const MANDA_CA = new Set(['prod', 'inv', 'cfg']);
    Object.keys(out).forEach((col) => {
      const ex = new Map((E[col] || []).map((o) => [o.id, o]));
      out[col] = out[col].map((o) => {
        const e = ex.get(o.id); if (!e) return o;
        const r = { ...e };
        Object.entries(o).forEach(([k, v]) => { const vazio = v === '' || v == null || (Array.isArray(v) && !v.length); if (vazio) return; if (MANDA_CA.has(col) && e[k] !== '' && e[k] != null && !(Array.isArray(e[k]) && !e[k].length)) return; r[k] = v; });
        if (col === 'doc' && o.embs) { r.linhas = o.linhas || []; r.pago = o.pago; } // a linha antiga dos palotes não pode voltar
        if (col === 'atv') { delete r.wc_custos; ['trab', 'maq'].forEach((k) => { r[k] = o[k] || []; }); }
        delete r.atualizado;
        return r;
      });
    });
    // não apagar o que volta a ser gravado
    Object.keys(apagar).forEach((col) => { const vem = new Set((out[col] || []).map((o) => o.id)); apagar[col] = (apagar[col] || []).filter((id) => !vem.has(id)); });
    // stock inicial acertado sobre o estado final (o que já existe + o que vem), para o stock de hoje dar igual ao do sistema anterior
    if (CC && CC.stock) {
      const fim = {};
      ['prod', 'compra', 'atv', 'doc', 'venda', 'embal'].forEach((col) => { const m = new Map((E[col] || []).map((o) => [o.id, o])); (apagar[col] || []).forEach((id) => m.delete(id)); (out[col] || []).forEach((o) => m.set(o.id, o)); fim[col] = [...m.values()]; });
      out.prod.forEach((p) => { p.stock_inicial = 0; });
      const st = CC.stock(fim);
      out.prod.forEach((p) => { const w = stockWc.find((x) => x.nome === low(p.nome) || x.nome.startsWith(low(p.nome) + ' ')); const r = st[p.id]; p.stock_inicial = Math.round(((w ? w.q : 0) - (r ? r.stock : 0)) * 1000) / 1000; if (w && w.pm) p.preco_ref = w.pm; });
    }
  };

  // Confirmação: compara a extração com o que ficou no AgroDR, registo a registo e campo a campo.
  W.verificar = (X, S, cfgG) => {
    const R = { ok: [], falta: [], dif: [] };
    const idx = (col) => new Map((S[col] || []).map((o) => [o.id, o]));
    const A = idx('atv');
    const conta = (nome, esperado, tem) => (esperado === tem ? R.ok : R.dif).push(nome + ': ' + tem + ' de ' + esperado);
    const cf = X.config || {};
    conta('Parcelas', (cf.field || []).length, (cf.field || []).filter((r) => idx('parc').has('wc-parc-' + r.id)).length);
    conta('Subparcelas', (cf.crop || []).length, (cf.crop || []).filter((r) => idx('sub').has('wc-sub-' + r.id)).length);
    conta('Zonas homogéneas', (cf.homo_area || []).length, (cf.homo_area || []).filter((r) => idx('zona').has('wc-zona-' + r.id)).length);
    conta('Setores de rega', (cf.sector || []).length, (cf.sector || []).filter((r) => idx('setor').has('wc-setor-' + r.id)).length);
    conta('Trabalhadores', (cf.worker || []).length, (cf.worker || []).filter((r) => idx('trab').has('wc-trab-' + r.id)).length);
    conta('Máquinas', (cf.equipment || []).length, (cf.equipment || []).filter((r) => idx('maq').has('wc-maq-' + r.id)).length);
    conta('Alfaias', (cf.implement || []).length, (cf.implement || []).filter((r) => idx('maq').has('wc-alf-' + r.id)).length);
    conta('Operações', (cf.operation || []).length, (cf.operation || []).filter((r) => idx('oper').has('wc-oper-' + r.id)).length);
    conta('Justificações e pausas', (cf.justification || []).length + (cf.break_motive || []).length, (cf.justification || []).filter((r) => idx('justif').has('wc-justif-' + r.id)).length + (cf.break_motive || []).filter((r) => idx('justif').has('wc-pausa-' + r.id)).length);
    conta('Tipos de embalagem', (cf.package_type || []).length, (cf.package_type || []).filter((r) => idx('embal').has('wc-embal-' + r.id)).length);
    // registos de campo, campo a campo
    let nReg = 0, nCampos = 0, nRec = 0;
    const RD = new Map((S.rec || []).filter((r) => r.wc_atv && r.dados).map((r) => [r.wc_atv, { ...r.dados, wc: r.wc }])), ehRec = W.idsRec(X);
    Object.entries(X.atividades || {}).forEach(([T, rs]) => (rs || []).forEach((r) => {
      nReg++; const kid = 'wc-atv-' + T + '-' + r.id; if (ehRec.has(kid)) { nRec++; if (A.has(kid)) R.dif.push('Recomendação de ' + d10(r.f && r.f.start_date) + ' ainda está no caderno de campo como trabalho feito'); }
      const a = ehRec.has(kid) ? RD.get(kid) || A.get(kid) : A.get(kid); if (!a) { R.falta.push('Registo ' + T + ' ' + d10(r.f && r.f.start_date)); return; }
      const f = r.f || {}, li = r.linhas || {}, prob = [];
      const dt = d10(f.start_date || f.analysis_date || f.sample_date); if (dt && a.data !== dt) prob.push('data ' + a.data + ' ≠ ' + dt);
      if (T !== 'analysis' && (f.crops || []).length !== (a.subs || []).length) prob.push('subparcelas ' + (a.subs || []).length + ' ≠ ' + (f.crops || []).length);
      const pl = linhas(li, 'product_log'); if (pl.length !== (a.prods || []).length) prob.push('produtos ' + (a.prods || []).length + ' ≠ ' + pl.length);
      const qW = pl.reduce((t, l) => t + Math.abs(N(l.quantity)), 0), qA = (a.prods || []).reduce((t, l) => t + N(l.q), 0); if (Math.abs(qW - qA) > 0.001) prob.push('quantidade de produto ' + r4(qA) + ' ≠ ' + r4(qW));
      const hW = linhas(li, 'labor_log').reduce((t, l) => t + N(l.duration_minutes) / 60 * (l.workers || []).length, 0), hA = (a.trab || []).reduce((t, l) => t + N(l.h), 0); if (Math.abs(hW - hA) > 0.05) prob.push('horas de mão de obra ' + r2(hA) + ' ≠ ' + r2(hW));
      const eW = linhas(li, 'equipment_usage_log').reduce((t, l) => t + N(l.duration_minutes) / 60 * ['equipment', 'implement', 'implement_2', 'implement_3'].filter((k) => l[k]).length, 0), eA = (a.maq || []).reduce((t, l) => t + N(l.h), 0); if (Math.abs(eW - eA) > 0.05) prob.push('horas de máquinas ' + r2(eA) + ' ≠ ' + r2(eW));
      if (T === 'harvest' && Math.abs(N(f.quantity) - N(a.kg)) > 0.001) prob.push('quantidade colhida ' + a.kg + ' ≠ ' + N(f.quantity));
      if ((f.notes || '') && !(a.notas || '').includes(String(f.notes).trim().slice(0, 30))) prob.push('notas');
      nCampos += Object.keys(a.wc || {}).length;
      if (prob.length) R.dif.push('Registo de ' + (a.operacao || T) + ' de ' + a.data + ': ' + prob.join('; '));
    }));
    R.ok.push('Registos de campo verificados: ' + nReg + ' (' + (nReg - nRec) + ' trabalhos feitos e ' + nRec + ' recomendações; ' + nCampos + ' campos guardados com o nome original)');
    const tr = (X.listas.tarefas || []).filter((r) => r.a && r.a.source === 'tractors');
    conta('Tarefas do trator', tr.length, tr.filter((r) => A.has('wc-atv-trator-' + r.id)).length);
    const D = idx('doc'); conta('Documentos de compra e venda', (X.docs || []).length, (X.docs || []).filter((d) => D.has('wc-doc-' + d.id)).length);
    (X.docs || []).forEach((d) => { const o = D.get('wc-doc-' + d.id); if (!o) return; const E1 = CC.embIx(S), lw = linhas(d.f, 'form').map((l) => ({ produto: l.product_name || linT(d.t, 'form', l.i).product_name || '', quantidade: Math.abs(N(l.quantity)), valor: N(l.value) })), ehE = (l) => CC.embLinha(l, E1), nl = lw.filter((l) => !ehE(l)).length, na = (o.linhas || []).filter((l) => !ehE(l)).length; if (nl !== na) R.dif.push('Documento ' + (o.codigo || d.id) + ': ' + na + ' linhas de ' + nl);
      const soma = (xs) => xs.reduce((t, e) => t + N(e.n), 0), ew = soma(CC.embsDoc({ linhas: lw }, E1)), ea = soma(CC.embsDoc(o, E1)); if (!o.embs_mov && Math.abs(ew - ea) > 0.001) R.dif.push('Documento ' + (o.codigo || d.id) + ': ' + ea + ' embalagens de ' + ew);
      if (Math.abs(N(d.f.value) - N(o.valor)) > 0.01) R.dif.push('Documento ' + (o.codigo || d.id) + ': valor ' + o.valor + ' ≠ ' + N(d.f.value)); });
    // custos: o total do sistema anterior tem de ser igual ao do AgroDR (registos + custos soltos)
    if (CC && CC.custoAtv && CC.index) {
      const ix = CC.index(S), st = CC.stock(S); let tA = 0;
      (S.atv || []).forEach((a) => { if (/^wc-atv-/.test(a.id)) tA += CC.custoAtv(a, ix, st, { ...(cfgG || {}), preco_prod: '' }).total; });
      (S.custo || []).forEach((c) => { if (/^wc-custo-/.test(c.id)) tA += N(c.valor); });
      let tW = 0; (X.listas.custos || []).forEach((r) => { const { v, aq } = W.valorCusto(cel(r, 5)); if (!aq && !/^Nova (Alfaia|Infraestrutura|Máquina)/.test(cel(r, 2))) tW += v; });
      (Math.abs(tA - tW) < 1 ? R.ok : R.dif).push('Custos totais: ' + r2(tA) + ' € no AgroDR, ' + r2(tW) + ' € no sistema anterior (sem IVA)');
    }
    // stock final de cada produto
    if (CC && CC.stock) {
      const st = CC.stock(S); let bons = 0;
      (X.listas.stock || []).forEach((r) => { const nome = low(cel(r, 0)), q = N(cel(r, 2)); const p = (S.prod || []).find((x) => low(x.nome) === nome || nome.startsWith(low(x.nome) + ' ')); if (!p) { R.falta.push('Produto em stock: ' + cel(r, 0)); return; } const s = st[p.id] ? st[p.id].stock : 0; if (Math.abs(s - q) > 0.01) R.dif.push('Stock de ' + p.nome + ': ' + r4(s) + ' ≠ ' + q); else bons++; });
      R.ok.push('Stock igual em ' + bons + ' de ' + (X.listas.stock || []).length + ' produtos');
    }
    conta('Recomendações', (X.listas.recomendacoes || []).length, (X.listas.recomendacoes || []).filter((r) => idx('rec').has('wc-rec-' + r.id)).length);
    conta('Ficheiros', (X.listas.ficheiros || []).length, (X.listas.ficheiros || []).filter((r) => idx('anexo').has('wc-anexo-' + r.id)).length);
    conta('Entidades', (X.listas.entities || []).length, (X.listas.entities || []).filter((r) => idx('ent').has('wc-ent-' + r.id)).length);
    conta('Contactos', (X.listas.contactos || []).length, (X.listas.contactos || []).filter((r) => idx('ent').has('wc-cont-' + r.id)).length);
    return R;
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = W;
})(typeof window !== 'undefined' ? window : globalThis);
