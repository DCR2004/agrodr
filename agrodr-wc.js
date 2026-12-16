// AgroDR — converte a extração completa do Wisecrop (todas as configurações, registos desde o primeiro,
// documentos, custos, anexos) nos registos do AgroDR. Corre no navegador e no Node (testes).
(function (raiz, Cg) {
  const C = Cg || (typeof require !== 'undefined' ? require('./calc.js') : null);
  const W = {};
  const N = (v) => { const x = parseFloat(String(v == null ? '' : v).replace(',', '.')); return Number.isFinite(x) ? x : 0; };
  const d10 = (s) => String(s || '').slice(0, 10);
  const hh = (s) => (/\d{2}:\d{2}/.exec(String(s || '').slice(11)) || [''])[0];
  const txt = (r, k) => { const t = r.t && r.t[k]; const v = t != null ? t : r.f && r.f[k]; return Array.isArray(v) ? v.join(', ') : v == null ? '' : String(v); };
  const semArea = (s) => String(s || '').replace(/\s*\([\d.,]+\s*ha\)\s*$/, '').trim();
  const RUIDO = /(TOTAL_FORMS|INITIAL_FORMS|MIN_NUM_FORMS|MAX_NUM_FORMS|DELETE|^initial-|temp_identifier|override_cost_mask|productlog_ptr|_ptr$|edit_dates_crops|confirm_|integrate_to_other_apps|ignore_product_usage_warnings|^csrf|reload_discussion)/;
  // Campos com nome legível (etiquetas do próprio Wisecrop), para guardar «cada detalhe».
  W.campos = (r, labels, linhasLab) => {
    const o = {};
    const add = (fs, ts, lab, pref) => Object.entries(fs || {}).forEach(([k, v]) => {
      if (RUIDO.test(k)) return;
      const m = /^([a-z_]+)-(\d+)-(.+)$/.exec(k); const base = m ? m[3] : k;
      const nome = (lab && lab[base]) || (lab && lab[k]) || base;
      const val = ts && ts[k] != null ? ts[k] : v;
      if (val === '' || val === false || val == null || val === '0.0' || val === '0' || (Array.isArray(val) && !val.length)) return;
      const etq = String(nome).replace(/\s*\*$/, '') + (m ? ' (' + ({ labor_log: 'mão de obra', equipment_usage_log: 'máquina', product_log: 'produto', service_log: 'serviço', attachment_log: 'anexo', form: 'linha', observation_pests: 'praga', observation_diseases: 'doença', observation_productivity: 'produtividade', observation_traps: 'armadilha', observation_natural_enemy: 'auxiliar', observation_deficiency: 'carência', observation_productivity_loss: 'perda' }[m[1]] || m[1]) + ' ' + (+m[2] + 1) + ')' : '');
      o[(pref || '') + etq] = Array.isArray(val) ? val.join(', ') : typeof val === 'boolean' ? (val ? 'Sim' : 'Não') : String(val);
    });
    add(r.f, r.t, labels); if (r.linhas) add(r.linhas, r.linhas_t, linhasLab || labels);
    return o;
  };
  const linhas = (fs, pref) => { const m = {}; Object.entries(fs || {}).forEach(([k, v]) => { const x = new RegExp('^' + pref + '-(\\d+)-(.+)$').exec(k); if (x) (m[x[1]] = m[x[1]] || {})[x[2]] = v; }); return Object.keys(m).sort((a, b) => a - b).map((i) => m[i]).filter((l) => l.DELETE !== true && l.DELETE !== 'True'); };
  const linhasT = (ts, pref, i) => { const o = {}; Object.entries(ts || {}).forEach(([k, v]) => { const x = new RegExp('^' + pref + '-' + i + '-(.+)$').exec(k); if (x) o[x[1]] = v; }); return o; };
  const TIPO = { observation: 'observacao', cultural_operation: 'operacao', irrigation: 'rega', fertilization: 'fertilizacao', fertilization_plan: 'plano_fert', biological_control: 'biologico', pulverization: 'pulverizacao', analysis: 'analise', harvest: 'colheita' };
  const CAT = { 'Produtos': 'Produtos', 'Mão de Obra': 'Mão de obra', 'Equipamentos': 'Equipamentos', 'Serviços': 'Serviços', 'Infraestrutura': 'Infraestrutura', 'Outros': 'Outros' };

  W.e = (X) => !!(X && X.config && X.atividades && X.listas);
  // Devolve { lotes: {colecao: [registos]}, apagar: {colecao: [ids]}, resumo }.
  W.converter = (X, existentes) => {
    const E = existentes || {}, cfgG = (E.cfg || []).find((x) => x.id === 'geral') || {};
    const cfgs = X.config || {}, lab = X.labels || {}, F = 'Wisecrop';
    const out = { cfg: [], parc: [], sub: [], zona: [], setor: [], trab: [], maq: [], prod: [], atv: [], compra: [], venda: [], custo: [], inv: [], ent: [], rec: [], anexo: [], doc: [], wcx: [] };
    const oldSub = Object.fromEntries((E.sub || []).map((s) => [s.id, s]));
    // Unidade de produção
    const farm = (cfgs.farm || [])[0];
    if (farm) out.cfg.push({ ...cfgG, id: 'geral', nome_exploracao: cfgG.nome_exploracao || farm.f.name || '', morada: cfgG.morada || [farm.f.address, farm.f.zip_code, farm.f.city].filter(Boolean).join(', '), lat: cfgG.lat || N(farm.f.latitude) || '', lon: cfgG.lon || N(farm.f.longitude) || '', localidade: cfgG.localidade && cfgG.localidade !== 'Lisboa, Portugal' ? cfgG.localidade : (farm.f.city ? farm.f.city + ', Portugal' : cfgG.localidade || ''), titular: cfgG.titular || txt(farm, 'admin'), responsavel: cfgG.responsavel || txt(farm, 'technical_assistant') });
    // Configurações em bruto (todas, com todos os campos)
    Object.entries(cfgs).forEach(([m, rs]) => (rs || []).forEach((r) => out.wcx.push({ id: 'wcx-' + m + '-' + r.id, model: m, wid: r.id, nome: (r.f && (r.f.name || r.f.name_irrigation_system)) || (r.lista || []).find((x) => x && x !== 'Editar' && !/^Editar/.test(x)) || r.id, campos: W.campos(r, lab[m]), lista: r.lista, anexos: r.anexos || r.anexos_lista || [], fonte: F })));
    // Parcelas
    (cfgs.field || []).forEach((r) => out.parc.push({ id: 'wc-parc-' + r.id, nome: r.f.name || '', area_ha: N(r.f.area), parcelario: r.f.gov_ref || '', cor: r.f.color || '', visivel: r.f.visible === false ? 'Não' : 'Sim', arquivado: !!r.f.archived, geo: r.geo || '', wc: W.campos(r, lab.field), fonte: F }));
    const nomeParc = Object.fromEntries((cfgs.field || []).map((r) => [r.id, r.f.name]));
    // Zonas homogéneas (para a cultura das subparcelas, como no relatório de custos)
    const zonaDe = {}; (cfgs.homo_area || []).forEach((r) => (r.f.crops || []).forEach((c) => { zonaDe[c] = r.f.name; }));
    // Subparcelas
    (cfgs.crop || []).forEach((r) => {
      const id = 'wc-sub-' + r.id, o = oldSub[id] || {}, f = r.f;
      out.sub.push({ ...o, id, nome: f.name || o.nome || '', parcela: semArea(txt(r, 'field')) || nomeParc[f.field] || o.parcela || '', cultura: o.cultura || zonaDe[r.id] || txt(r, 'plant'), cultura_sifito: o.cultura_sifito || txt(r, 'plant'), variedade: txt(r, 'plant_varieties') || o.variedade || '', grupo: zonaDe[r.id] || o.grupo || '', area_ha: N(f.area) || N(o.area_ha), plantas: N(f.user_plants_number) || N(o.plantas), ano: f.start_date ? +String(f.start_date).slice(0, 4) : o.ano || '', compasso: f.width_row && f.width_row_spacing ? f.width_row_spacing + ' x ' + f.width_row : o.compasso || '', data_plantacao: d10(f.start_date), data_remocao: d10(f.end_date), arquivado: !!f.archived, viveiro: f.nursery ? 'Sim' : '', cor: f.color || '', modo_producao: txt(r, 'production_mode'), protecao: txt(r, 'protection_type'), solo: txt(r, 'soil_type'), parcelario: f.gov_ref || '', prev_kg_ha: o.prev_kg_ha || (N(f.expected_production) && N(f.area) ? N(f.expected_production) / N(f.area) : ''), geo: r.geo || o.geo || '', wc: W.campos(r, lab.crop), fonte: F });
    });
    (cfgs.homo_area || []).forEach((r) => out.zona.push({ id: 'wc-zona-' + r.id, nome: r.f.name || '', subs: (r.f.crops || []).map((c) => 'wc-sub-' + c), cor: r.f.color || '', visivel: r.f.visible === false ? 'Não' : 'Sim', wc: W.campos(r, lab.homo_area), fonte: F }));
    // Setores de rega
    (cfgs.sector || []).forEach((r) => { const f = r.f; out.setor.push({ id: 'wc-setor-' + r.id, nome: f.name || '', subs: (f.crops || []).map((c) => 'wc-sub-' + c), sistema: txt(r, 'watering_type') || 'Gota a gota', emissores: N(f.emitters_num) || '', debito_lh: N(f.emitters_flow) || N(f.emitter_flow) || '', caudal_m3h: N(f.flow) || '', area_ha: N(f.area), geo: r.geo || '', wc: W.campos(r, lab.sector), fonte: F }); });
    // Trabalhadores, máquinas e alfaias
    (cfgs.worker || []).forEach((r) => out.trab.push({ id: 'wc-trab-' + r.id, nome: r.f.name || '', custo_hora: r.f.cost_per_hour != null ? N(r.f.cost_per_hour) : '', tipo: r.f.external ? 'Prestador' : 'Próprio', num_aplicador: r.f.applicator_code || '', ativo: r.f.archived ? 'Não' : 'Sim', wc: W.campos(r, lab.worker), fonte: F }));
    (cfgs.equipment || []).forEach((r) => out.maq.push({ id: 'wc-maq-' + r.id, nome: r.f.name || '', tipo: /trator/i.test(r.f.type || '') ? 'Trator' : 'Veículo', custo_hora: N(r.f.cost_per_hour), notas: [r.f.manufacturer, r.f.model].filter(Boolean).join(' '), wc: W.campos(r, lab.equipment), fonte: F }));
    (cfgs.implement || []).forEach((r) => out.maq.push({ id: 'wc-alf-' + r.id, nome: r.f.name || '', tipo: /pulveriz/i.test((r.f.type || '') + (r.f.name || '')) ? 'Pulverizador' : 'Alfaia', custo_hora: N(r.f.cost_per_hour), notas: [r.f.type, r.f.manufacturer].filter(Boolean).join(' · '), wc: W.campos(r, lab.implement), fonte: F }));
    // Produtos: catálogo próprio + todos os nomes usados em registos e documentos
    const L = X.listas || {};
    const prods = {};
    const P = (nome, extra) => { const k = String(nome || '').trim(); if (!k) return null; const id = 'wc-prod-' + k.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60); prods[id] = { id, nome: k, ...(prods[id] || {}), ...(extra || {}), fonte: F }; return id; };
    const cel = (r, i) => String((r.c || [])[i] || '').replace(/\s*Detalhes\s*/g, ' ').trim();
    (L.catalogo_fertilizer || []).forEach((r) => P(cel(r, 1), { tipo: 'Fertilizante', titular: cel(r, 3), formulacao: cel(r, 4), n: N(cel(r, 5)), p2o5: N(cel(r, 6)), k2o: N(cel(r, 7)), mat_org: N(cel(r, 8)) || '', dose_rec: /\d/.test(cel(r, 9)) ? cel(r, 9) : '', conc_rec: /\d/.test(cel(r, 10)) ? cel(r, 10) : '', unidade: /líquid/i.test(cel(r, 4)) ? 'L' : 'kg' }));
    (L.catalogo_other || []).forEach((r) => P(cel(r, 1), { tipo: /combust/i.test(cel(r, 4)) ? 'Combustível' : /embal/i.test(cel(r, 4)) ? 'Embalagem' : 'Outro', unidade: /combust/i.test(cel(r, 4)) ? 'L' : '' }));
    const fitoL = (L.catalogo_phytosanitary || []).map((r) => [String((r.c || [])[1] || '').replace(/\s*Detalhes\s*/, ' ').trim().toLowerCase(), r]);
    const fitoDe = (nome) => { const n = String(nome || '').toLowerCase().trim(); const x = fitoL.find(([k]) => k === n || k.startsWith(n + ' ')); return x ? x[1] : null; };
    const usado = (nome, un, tipo) => { const id = P(nome, {}); if (!id) return null; const p = prods[id]; if (!p.unidade && un) p.unidade = /^l$/i.test(un) ? 'L' : un; if (!p.tipo || !p.num_aut) { const fr = fitoDe(nome); if (fr) { const c2 = cel(fr, 2); const m = /\b([A-Z]{2,4})\s*(\d{2,5})\b/.exec(c2); const nmFull = cel(fr, 1); const subs = cel(fr, 4).split(/\s+(?=[^\s:]+(?:\s[^\s:]+)?:\s*[\d.]+%)/); const lu = (/Uso\s+(\d{2})-(\d{2})-(\d{4})/.exec(c2) || []); Object.assign(p, { tipo: 'Fitossanitário', num_aut: m ? m[1] + ' ' + m[2] : '', sifito_k: m ? m[1] + m[2] : '', func: cel(fr, 3), formulacao: subs[0] || '', substancia: subs.slice(1).map((x) => x.replace(/:\s*[\d.]+%/, '')).join(', '), teor: subs.slice(1).join(', '), titular: nmFull.slice(String(nome).length).trim(), validade_aut: lu[3] ? lu[3] + '-' + lu[2] + '-' + lu[1] : '' }); } else if (tipo && !p.tipo) p.tipo = tipo; } return id; };
    // Registos de campo (todos os tipos, todas as datas)
    const anexoDe = {}; // url -> { col, rid }
    Object.entries(X.atividades || {}).forEach(([T, rs]) => (rs || []).forEach((r) => {
      const f = r.f || {}, t = TIPO[T] || T, id = 'wc-atv-' + T + '-' + r.id;
      const a = { id, tipo: t, data: d10(f.start_date || f.sample_date || f.analysis_date), hora_ini: hh(f.start_date), data_fim: d10(f.end_date), operacao: txt(r, 'operation') || C.TIPOS[t] || '', subs: (f.crops || []).map((c) => 'wc-sub-' + c), rec_num: f.recommendation_ref || '', responsavel: txt(r, 'responsible_user'), notas: f.notes || '', exportavel: f.exportable === false ? 'Não' : 'Sim', wc_custos: true, prods: [], trab: [], maq: [], fonte: F };
      if (t === 'pulverizacao') Object.assign(a, { calda: N(f.total_volume) || '', calda_ha: N(f.spray_volume) || '', area_trab: N(f.worked_area) || '', temp: f.temperature != null ? N(f.temperature) : '', hum: f.humidity != null ? N(f.humidity) : '', vento: '', vento_txt: txt(r, 'wind'), nebulosidade: txt(r, 'cloudiness'), exc_q: f.spray_surplus_quantity || '', exc_destino: txt(r, 'spray_surplus_destination') });
      if (t === 'colheita') Object.assign(a, { fruta: f.product_name || '', kg: N(f.quantity), lote: f.lots || '', embalagens: [f.package_quantity && N(f.package_quantity) ? N(f.package_quantity) : '', txt(r, 'package_type')].filter(Boolean).join(' '), desperdicio: N(f.waste) || '' });
      if (t === 'observacao') { const pr = linhas(f, 'observation_pests').map((l, i) => linhasT(r.t, 'observation_pests', i).cause || l.cause).concat(linhas(f, 'observation_diseases').map((l, i) => linhasT(r.t, 'observation_diseases', i).cause || l.cause)).filter(Boolean); Object.assign(a, { estado: txt(r, 'pheno_stage'), praga: pr.join(', '), capturas: linhas(f, 'observation_traps').reduce((s, l) => s + N(l.type_count || l.count), 0) || '' }); }
      if (t === 'analise') Object.assign(a, { tipo_analise: txt(r, 'type') || '', lab: f.laboratory || '', data: d10(f.analysis_date || f.sample_date), resultados: Object.entries(W.campos({ f, t: r.t }, lab.atv_analysis)).filter(([k]) => !/Tipo|Laborat|Data|Local/.test(k)).map(([k, v]) => k + ': ' + v).join('\n'), subs: [] , notas: [f.origin ? 'Local: ' + f.origin : '', f.notes || ''].filter(Boolean).join('\n') });
      const li = r.linhas || {};
      linhas(li, 'product_log').forEach((l, i) => { const lt = linhasT(r.linhas_t, 'product_log', i); const pid = usado(l.product_name || lt.product_name, lt.unit || l.unit, t === 'fertilizacao' ? 'Fertilizante' : t === 'pulverizacao' ? 'Fitossanitário' : ''); if (pid) a.prods.push({ p: pid, q: Math.abs(N(l.quantity)), v: N(l.value), dose: N(l.dosage) || '', conc: N(l.concentration) || '', ...(l.motive ? { mot: String(l.motive) } : {}) }); if (l.motive && t === 'pulverizacao') a.alvo = [a.alvo, lt.motive || l.motive].filter(Boolean).join(', '); });
      linhas(li, 'labor_log').forEach((l, i) => { const ws = l.workers || []; const h = N(l.duration_minutes) / 60; ws.forEach((w) => a.trab.push({ t: 'wc-trab-' + w, h: Math.round(h * 100) / 100, v: ws.length ? N(l.total_cost) / ws.length : 0 })); });
      linhas(li, 'equipment_usage_log').forEach((l) => { const h = Math.round(N(l.duration_minutes) / 60 * 100) / 100; if (l.equipment) a.maq.push({ m: 'wc-maq-' + l.equipment, h, v: N(l.equipment_total_cost) }); ['implement', 'implement_2', 'implement_3'].forEach((k, j) => { if (l[k]) a.maq.push({ m: 'wc-alf-' + l[k], h, v: N(l['implement_' + (j + 1) + '_total_cost']) }); }); });
      const sv = linhas(li, 'service_log').reduce((s, l) => s + N(l.value || l.total_cost), 0); if (sv) a.servico = Math.round(sv * 100) / 100;
      a.wc = W.campos(r, lab['atv_' + T], lab['atv_' + T + '_linhas']);
      (r.anexos || []).concat(r.anexos_lista || []).forEach((u) => { anexoDe[u] = { col: 'atv', rid: id, sec: 'Atividades de Campo' }; });
      out.atv.push(a);
    }));
    // Documentos: compras (entradas) e vendas (saídas), linha a linha
    (X.docs || []).forEach((d) => {
      const f = d.f || {}, saida = d.tipo === 'document_output', id = 'wc-doc-' + d.id;
      const ls = linhas(f, 'form').map((l, i) => ({ ...l, _t: linhasT(d.t, 'form', i) }));
      const doc = { id, data: d10(f.date), codigo: f.ref || '', mov: saida ? 'Saída' : 'Entrada', entidade: txt(d, 'entity'), valor: N(f.value), valor_iva: N(f.value_with_vat), pago: f.paid ? 'Sim' : 'Não', tipo_mov: txt(d, 'product_log_type'), linhas: ls.map((l) => ({ produto: l.product_name || l._t.product_name || '', quantidade: Math.abs(N(l.quantity)), unidade: l._t.unit || l.unit || '', valor: N(l.value), iva: N(l.vat_percentage), lote: l.lot || '' })), wc: W.campos(d, lab['doc_' + d.tipo]), fonte: F };
      out.doc.push(doc);
      (d.anexos || []).forEach((u) => { anexoDe[u] = { col: 'doc', rid: id, sec: 'Custos' }; });
      ls.forEach((l, i) => {
        const nome = l.product_name || l._t.product_name, q = Math.abs(N(l.quantity)), un = l._t.unit || l.unit || '';
        if (saida && /sale|venda/i.test(String(l.type || f.product_log_type || ''))) out.venda.push({ id: 'wc-venda-' + d.id + '-' + i, data: d10(l.date || f.date), doc: f.ref || '', cliente: txt(d, 'entity'), fruta: nome || '', kg: /^kg$/i.test(un) || !un ? q : q, valor: N(l.value), lote: l.lot || '', pago: f.paid ? 'Sim' : 'Não', fonte: F });
        else if (!saida && /purchase|compra/i.test(String(l.type || f.product_log_type || ''))) { const pid = usado(nome, un); if (pid) out.compra.push({ id: 'wc-compra-' + d.id + '-' + i, data: d10(l.date || f.date), prod: pid, q, valor: N(l.value), fornecedor: txt(d, 'entity'), doc: f.ref || '', lote: l.lot || '', validade: d10(l.expiration_date), pago: f.paid ? 'Sim' : 'Não', fonte: F }); }
      });
    });
    // Itens de custo do Wisecrop (todas as datas), por subparcela
    const subPorNome = {}; out.sub.forEach((s) => { subPorNome[s.nome] = s.id; });
    (L.custos || []).forEach((r) => {
      const tipo = cel(r, 2), cat = Object.keys(CAT).find((k) => tipo.endsWith(k)) || 'Outros';
      const nomes = cel(r, 6).split(/,\s*(?=[A-ZÁÉÍÓÚ0-9])/).map((x) => x.trim()).filter(Boolean);
      const subs = nomes.map((n) => subPorNome[n]).filter(Boolean);
      const vt = String(cel(r, 5)), aq = /aquisição:\s*(-?[\d\s]+(?:\.\d+)?)\s*€/.exec(vt), m1 = /(-?\d[\d\s]*(?:\.\d+)?)\s*€/.exec(vt);
      const v = aq ? N(aq[1].replace(/\s/g, '')) : m1 ? N(m1[1].replace(/\s/g, '')) : 0;
      const data = d10(cel(r, 3));
      if (/^Nova (Alfaia|Infraestrutura|Máquina)/.test(tipo)) { out.inv.push({ id: 'wc-inv-' + r.id, data, desc: cel(r, 7) || tipo, cat: /Infra/.test(tipo) ? 'Infraestrutura' : 'Equipamento', valor: v, vida: /Infra/.test(tipo) ? 20 : 10, residual: 0, subs, fonte: F }); return; }
      if (aq) return; // compras de produtos: entram como compras (documentos); o custo é o do produto aplicado
      out.custo.push({ id: 'wc-custo-' + r.id, data, desc: [tipo.replace(new RegExp('\\s*' + cat + '$'), ''), cel(r, 7)].filter(Boolean).join(' · '), cat: CAT[cat], valor: v, subs, fornecedor: cel(r, 8) === '-' ? '' : cel(r, 8), fonte: F });
    });
    // Entidades e contactos
    (L.entities || []).forEach((r) => out.ent.push({ id: 'wc-ent-' + r.id, nome: cel(r, 1).replace(/\s*-\s*$/, '').replace(/\s+Portugal\s*-?$/, ''), tipo: '', fonte: F }));
    (L.contactos || []).forEach((r) => { const info = cel(r, 1); out.ent.push({ id: 'wc-cont-' + r.id, nome: cel(r, 0), tipo: 'Outro', email: (/E-mail:\s*(\S+@\S+)/.exec(info) || [])[1] || '', telefone: (/Telefone:\s*([+\d][\d\s]+)/.exec(info) || [])[1] || '', fonte: F }); });
    out.venda.forEach((v) => { if (v.cliente && !out.ent.some((e) => e.nome === v.cliente)) out.ent.push({ id: 'wc-ent-c-' + out.ent.length, nome: v.cliente, tipo: 'Cliente', fonte: F }); });
    out.ent.forEach((e) => { if (!e.tipo) e.tipo = out.venda.some((v) => v.cliente === e.nome) ? 'Cliente' : out.compra.some((c) => c.fornecedor === e.nome) ? 'Fornecedor' : 'Outro'; });
    // Recomendações
    const aplicadas = new Set(out.atv.map((a) => a.rec_num).filter(Boolean));
    (L.recomendacoes || []).forEach((r) => { const num = (/(GR\w+)/.exec(cel(r, 4)) || [])[1] || ''; const tipo = (cel(r, 4).match(/Recomendação:\s*(.+?)\s+GR/) || [])[1] || ''; const dt = (/(\d{2})-(\d{2})-(\d{4})/.exec(cel(r, 7)) || []); const subsTxt = (/Prod\.:[^;]*?([^:]+)Recomendação:/.exec(r.txt || '') || [])[1] || ''; out.rec.push({ id: 'wc-rec-' + r.id, num, tipo: tipo.replace(/^Pulveriza.*/, 'Pulverização'), data: dt[3] ? dt[3] + '-' + dt[2] + '-' + dt[1] : '', tecnico: cel(r, 5), estado: aplicadas.has(num) ? 'Aplicada' : 'Pendente', notas: (r.txt || '').slice(0, 1500), subs: out.sub.filter((s) => subsTxt.includes(s.nome)).map((s) => s.id), fonte: F }); });
    // Anexos: a lista de ficheiros do Wisecrop, ligados aos registos onde aparecem
    (L.ficheiros || []).forEach((r) => { const u = r.a && r.a['share-url']; if (!u) return; const lig = anexoDe[u] || {}; const nm = (r.a['share-text'] || cel(r, 2).replace(/^-\s*/, '').replace(/\s*\([\d.,]+\s*[KMG]?B\)$/, '')).trim(); const tam = /\(([\d.,]+)\s*([KMG]?B)\)/.exec(cel(r, 2)); out.anexo.push({ id: 'wc-anexo-' + r.id, nome: nm, url_ext: u, mime: /\.(jpe?g)$/i.test(nm) ? 'image/jpeg' : /\.png$/i.test(nm) ? 'image/png' : /\.pdf$/i.test(nm) ? 'application/pdf' : '', tamanho: tam ? Math.round(N(tam[1]) * ({ B: 1, KB: 1024, MB: 1048576, GB: 1073741824 }[tam[2]] || 1)) : '', data: d10(cel(r, 6)), sec: lig.sec || cel(r, 4) || 'Geral', col: lig.col || '', rid: lig.rid || '', origem: 'Wisecrop', fonte: F }); });
    Object.entries(anexoDe).forEach(([u, lig], i) => { if (!out.anexo.some((a) => a.url_ext === u)) out.anexo.push({ id: 'wc-anexo-x' + i, nome: decodeURIComponent(u.split('/').pop()), url_ext: u, data: '', sec: lig.sec, col: lig.col, rid: lig.rid, origem: 'Wisecrop', fonte: F }); });
    // Listas guardadas em bruto (inventário, catálogo próprio, entidades, contactos)
    const bruto = (m, rs, nome) => (rs || []).forEach((r) => out.wcx.push({ id: 'wcx-' + m + '-' + r.id, model: m, wid: r.id, nome: nome(r), lista: r.c, campos: r.f ? W.campos(r, {}) : {}, fonte: F }));
    bruto('stock', L.stock, (r) => cel(r, 0)); bruto('catalogo', [...(L.catalogo_fertilizer || []), ...(L.catalogo_other || [])], (r) => cel(r, 1)); bruto('entidade', L.entities, (r) => cel(r, 1)); bruto('contacto', L.contactos, (r) => cel(r, 0)); bruto('alerta', L.alertas, (r) => cel(r, 1));
    out.prod = Object.values(prods);
    const stockWc = (L.stock || []).map((r) => ({ nome: cel(r, 0).toLowerCase(), q: N(String(cel(r, 2)).replace(/\s/g, '')), pm: N(String(cel(r, 3)).replace(/\s/g, '')) }));
    out.prod.forEach((p) => {
      const w = stockWc.find((x) => x.nome === p.nome.toLowerCase() || x.nome.startsWith(p.nome.toLowerCase() + ' '));
      const ent = out.compra.filter((c) => c.prod === p.id).reduce((t, c) => t + N(c.q), 0), sai = out.atv.reduce((t, a) => t + (a.prods || []).filter((l) => l.p === p.id).reduce((u, l) => u + N(l.q), 0), 0);
      const alvo = w ? w.q : 0;
      p.stock_inicial = Math.round((alvo - (ent - sai)) * 1000) / 1000;
      if (w && w.pm) p.preco_ref = w.pm;
      else { const cc = out.compra.filter((c) => c.prod === p.id && N(c.q)); if (cc.length) p.preco_ref = Math.round(cc.reduce((t, c) => t + N(c.valor), 0) / cc.reduce((t, c) => t + N(c.q), 0) * 10000) / 10000; }
    });
    // Registos da importação antiga (relatório de custos) que esta substitui
    const apagar = {};
    ['custo', 'atv', 'venda', 'inv'].forEach((c) => { apagar[c] = (E[c] || []).filter((o) => /^wc-(c|colh|v|inv)-/.test(o.id)).map((o) => o.id); });
    const resumo = Object.fromEntries(Object.entries(out).map(([k, v]) => [k, v.length]));
    return { lotes: out, apagar, resumo };
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = W; else raiz.WCI = W;
})(typeof window !== 'undefined' ? window : globalThis, typeof C !== 'undefined' ? C : undefined);
