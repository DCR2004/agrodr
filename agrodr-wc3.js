// AgroDR — terceira passagem da importação do sistema anterior: acerta as fichas e os registos campo a campo.
// As duas primeiras passagens (agrodr-wc.js e agrodr-wc2.js) deixavam campos fora da ficha, com outro nome, no campo errado
// ou com um código no lugar do nome. Aqui cada campo da ficha original tem o seu lugar no AgroDR.
//  - W.acertar(X, S): completa e corrige os registos de S (os que acabam de ser convertidos ou os que já estão na unidade);
//  - W.rever(X, S): o mesmo, sem mexer em S: devolve os registos que mudam e a lista do que mudou.
// Regra: só se preenche o que está vazio ou o que tem o valor errado que a importação lá pôs. O que foi mudado no AgroDR fica.
(function (raiz) {
  const W = raiz.WCI || (typeof require !== 'undefined' ? require('./agrodr-wc.js') : null);
  const CC = (typeof C !== 'undefined' && C) || raiz.C || (typeof require !== 'undefined' ? require('./calc.js') : null);
  if (!W) return;
  const N = (v) => { const x = parseFloat(String(v == null ? '' : v).replace(/\s/g, '').replace(',', '.')); return Number.isFinite(x) ? x : 0; };
  const vazio = (v) => v === undefined || v === null || v === '' || (Array.isArray(v) && !v.length);
  const num = (v) => (vazio(v) ? '' : N(v)); // vazio continua vazio (não passa a zero)
  const pos = (v) => N(v) || '';
  const r2 = (x) => Math.round(x * 100) / 100, r4 = (x) => Math.round(x * 10000) / 10000;
  const d10 = (s) => String(s || '').slice(0, 10);
  const hh = (s) => (/\d{2}:\d{2}/.exec(String(s || '').slice(11)) || [''])[0];
  const sem = (s) => String(s || '').replace(/\s+/g, ' ').trim();
  const sim = (v) => (v === true || v === 'True' || v === 'on' ? 'Sim' : 'Não');
  const eId = (v) => /^\d+$/.test(String(v == null ? '' : v));
  // texto escolhido numa lista; nunca o código da opção
  const tx = (r, k) => { let v = r.t && r.t[k]; if (Array.isArray(v)) v = v.map(sem).filter(Boolean).join(', '); if (!vazio(v)) return /^-+$/.test(String(v)) ? '' : sem(v); const x = (r.f || {})[k]; return vazio(x) || Array.isArray(x) || eId(x) ? '' : sem(x); };
  const linhas = (fs, pref) => { const m = {}; Object.entries(fs || {}).forEach(([k, v]) => { const x = new RegExp('^' + pref + '-(\\d+)-(.+)$').exec(k); if (x) (m[x[1]] = m[x[1]] || {})[x[2]] = v; }); return Object.keys(m).sort((a, b) => a - b).map((i) => ({ i: +i, ...m[i] })).filter((l) => l.DELETE !== true); };
  const linT = (ts, pref, i) => { const o = {}; Object.entries(ts || {}).forEach(([k, v]) => { const x = new RegExp('^' + pref + '-' + i + '-(.+)$').exec(k); if (x) o[x[1]] = v; }); return o; };
  const cel = (r, i) => sem(String((r.c || [])[i] || '').replace(/\s*Detalhes\s*/g, ' '));
  const igual = (a, b) => { if (vazio(a) && vazio(b)) return true; if (vazio(a) || vazio(b)) return false; if (typeof a === 'object' || typeof b === 'object') return JSON.stringify(a) === JSON.stringify(b); if (String(a) === String(b)) return true; return typeof a !== 'boolean' && typeof b !== 'boolean' && String(a).trim() !== '' && String(b).trim() !== '' && Number.isFinite(Number(a)) && Number.isFinite(Number(b)) && Math.abs(Number(a) - Number(b)) < 5e-5; };
  const virg = (n) => String(n).replace('.', ',');
  const TIPO_ALF = [[/fresa/i, 'Fresa'], [/pulveriz/i, 'Pulverizador'], [/escarific/i, 'Escarificador'], [/tritur/i, 'Triturador'], [/destro/i, 'Destroçador'], [/charrua/i, 'Charrua'], [/grade/i, 'Grade de discos'], [/reboque/i, 'Reboque'], [/semead/i, 'Semeador'], [/subsol/i, 'Subsolador'], [/vibroc/i, 'Vibrocultor'], [/ch[ií]sel/i, 'Chísel'], [/adubo|fertiliz/i, 'Distribuidor de adubo'], [/estrume/i, 'Distribuidor de estrume']];

  // nome de uma entidade sem o que a lista lhe cola: país, NIF e, entre parênteses retos, a autorização de venda
  W.nomeEnt = (s) => sem(s).replace(/\s*\[[^\]]*\]\s*$/, '').replace(/\s+Portugal(\s+\d{9})?\s*-?$/, '').replace(/\s*-\s*$/, '').trim();
  // o mesmo alvo repetido (um por produto) escreve-se uma vez só
  W.semRepetir = (s) => { const vis = new Set(); return String(s || '').split(/\s*,\s*/).filter((x) => { const k = x.toLowerCase(); if (!x || vis.has(k)) return false; vis.add(k); return true; }).join(', '); };
  // o texto da lista de recomendações trazia os botões da página («Duplicar», «Detalhes»…)
  W.limparRec = (s) => { const t = sem(s); return /^Duplicar\s/.test(t) ? '' : t; };
  W.deQuem = (s) => (/^Duplicar .*?\bDe\s+(.+?)\s+(?:Pulveriza|Opera|Fertiliza|An[áa]lis|Colheita|Observa|Rega|Controlo)/.exec(sem(s)) || [])[1] || '';

  W.acertar = (X, S) => {
    const cfg = X.config || {}, L = X.listas || {}, F = X.forms || {}, mudou = [], fica = [];
    const ix = (c) => new Map((S[c] || []).map((o) => [o.id, o]));
    const T = { parc: ix('parc'), sub: ix('sub'), zona: ix('zona'), setor: ix('setor'), trab: ix('trab'), maq: ix('maq'), oper: ix('oper'), ent: ix('ent'), atv: ix('atv'), rec: ix('rec'), custo: ix('custo'), compra: ix('compra'), prod: ix('prod') };
    // preenche o campo vazio ou troca o valor errado que a importação pôs; o resto não se mexe
    const poe = (col, o, k, v, ...errados) => {
      if (vazio(v) || igual(o[k], v)) return;
      if (!vazio(o[k]) && !errados.some((e) => igual(o[k], e))) { fica.push([col, o.id, k, o[k], v]); return; }
      mudou.push([col, o.id, k, o[k], v]); o[k] = v;
    };
    const tira = (col, o, k, ...errados) => { if (o[k] === undefined || !(errados.length ? errados.some((e) => igual(o[k], e)) : true)) return; mudou.push([col, o.id, k, o[k], undefined]); delete o[k]; };
    const limpa = (col, o, k, ...errados) => { if (vazio(o[k]) || !errados.some((e) => igual(o[k], e))) return; mudou.push([col, o.id, k, o[k], '']); o[k] = ''; };

    // ---------- parcelas, subparcelas e zonas ----------
    (cfg.field || []).forEach((r) => {
      const o = T.parc.get('wc-parc-' + r.id), f = r.f || {}; if (!o) return; const p = (k, v, ...e) => poe('parc', o, k, v, ...e);
      p('tipo_solo', tx(r, 'soil_type')); p('codigo', sem(f.code)); p('freguesia', sem(f.locality)); p('concelho', sem(f.city)); p('iqfp', num(f.gov_pt_iqfp)); p('seq_ifap', sem(f.gov_pt_sequence_number)); p('zona_ifap', sem(f.gov_pt_homogeneous_area)); p('zv_area', num(f.vulnerable_zone_area)); p('notas', sem(f.about));
      p('arquivado', f.archived ? 'Sim' : 'Não', !!f.archived);
    });
    const setorDe = {}; (cfg.sector || []).forEach((r) => ((r.f || {}).crops || []).forEach((c) => { setorDe[c] = 'wc-setor-' + r.id; }));
    (cfg.crop || []).forEach((r) => {
      const o = T.sub.get('wc-sub-' + r.id), f = r.f || {}; if (!o) return; const p = (k, v, ...e) => poe('sub', o, k, v, ...e);
      const d = pos(f.width_row), e = pos(f.width_row_spacing);
      p('data_plant', d10(f.start_date)); p('data_enxertia', d10(f.grafting_date)); p('ocupacao', sem(f.gov_ref)); if (sem(f.gov_ref)) limpa('sub', o, 'parcelario', sem(f.gov_ref));
      p('dist_linha', d); p('entrelinha', e); p('larg_planta', pos(f.larg_cama)); if (d && e) p('compasso', virg(e) + ' x ' + virg(d), f.width_row_spacing + ' x ' + f.width_row);
      p('plantas_un', N(f.user_plants_number) ? tx(r, 'user_plants_number_unit') || 'Total' : 'Total');
      p('n_linhas', pos(f.field_rows)); p('comp_linha', pos(f.field_rows_avg_length)); p('prof_cm', pos(f.planting_depth_cm)); p('conducao', tx(r, 'driving_system'));
      p('tipo_solo', tx(r, 'soil_type')); p('cobertura', tx(r, 'soil_cover')); p('sistema', tx(r, 'agro_system_type')); p('cultivo', tx(r, 'crop_system')); p('porta_enxerto', tx(r, 'rootstock')); p('lote', tx(r, 'lot')); p('dias_colheita', pos(f.days_to_harvest));
      p('rega', f.irrigation_system === undefined ? '' : sim(f.irrigation_system)); p('setor', setorDe[r.id] && T.setor.has(setorDe[r.id]) ? setorDe[r.id] : '');
      p('codigo', sem(f.code)); p('notas', sem(f.notes)); p('viveiro', f.nursery ? 'Sim' : 'Não'); p('arquivado', f.archived ? 'Sim' : 'Não', !!f.archived);
      tira('sub', o, 'data_plantacao', d10(f.start_date), ''); tira('sub', o, 'solo', tx(r, 'soil_type'), '');
    });
    (cfg.homo_area || []).forEach((r) => { const o = T.zona.get('wc-zona-' + r.id); if (o) poe('zona', o, 'codigo', sem((r.f || {}).code)); });

    // ---------- setores de rega (a distância entre plantas estava no lugar da entrelinha) ----------
    (cfg.sector || []).forEach((r) => {
      const o = T.setor.get('wc-setor-' + r.id), f = r.f || {}; if (!o) return; const p = (k, v, ...e) => poe('setor', o, k, v, ...e);
      const d = pos(f.width_row), e = pos(f.rampas_spacing);
      p('sistema', tx(r, 'watering_type').replace(/^Gota-a-gota$/i, 'Gota a gota'), tx(r, 'watering_type'), 'Gota-a-gota');
      p('dist_linha', d); p('entrelinha', e, d); tira('setor', o, 'dist_rampas', e, ''); p('larg_planta', pos(f.larg_cama)); tira('setor', o, 'larg_cama', pos(f.larg_cama), '');
      p('plantas_un', N(f.user_plants_number) ? tx(r, 'user_plants_number_unit') || 'Total' : ''); p('area_planta', pos(f.plant_area)); p('n_linhas', pos(f.lines)); p('dupla_linha', f.double_line === undefined ? '' : sim(f.double_line));
      p('estrategia', tx(r, 'soil_moisture_control_option')); p('vpd_ini', pos(f.vpd_threshold)); p('data_inst', d10(f.start_date)); p('data_remocao', d10(f.end_date)); p('codigo', sem(f.code)); p('num', sem(f.number_id)); p('debito_lh', pos(f.throughput)); p('origem', tx(r, 'water_sources'));
    });

    // ---------- trabalhadores ----------
    (cfg.worker || []).forEach((r) => {
      const o = T.trab.get('wc-trab-' + r.id), f = r.f || {}; if (!o) return; const p = (k, v, ...e) => poe('trab', o, k, v, ...e);
      const tel = sem(f.phone_1 || [f.phone, f.phone_0].find((x) => /\d{6,}/.test(String(x || '').replace(/\s/g, ''))) || ''); // phone_0 costuma ser só o país do indicativo
      if (tel) p('telefone', tel, f.phone_0); else limpa('trab', o, 'telefone', f.phone_0);
      p('num', sem(f.worker_number)); p('email', sem(f.email)); p('aplicador_validade', d10(f.applicator_code_expiration_date)); p('nif', sem(f.vat_number)); p('notas', sem(f.notes)); p('codigo', sem(f.code));
      p('grupo', tx(r, 'all_workers_groups') || tx(r, 'worker_groups')); if (sem(f.applicator_code)) p('funcao', 'Aplicador de produtos fitofarmacêuticos', 'Aplicador');
    });

    // ---------- máquinas e alfaias (o fabricante era um código, o ano era o da compra e a amortização vinha ligada) ----------
    const maquina = (r, o, alf) => {
      const f = r.f || {}, p = (k, v, ...e) => poe('maq', o, k, v, ...e), fab = tx(r, 'manufacturer'), tipo = tx(r, 'type');
      if (fab) p('fabricante', fab, f.manufacturer); else limpa('maq', o, 'fabricante', f.manufacturer);
      const lixo = [[f.manufacturer, f.model], [f.type, f.manufacturer], [tipo, f.manufacturer]].map((x) => x.filter(Boolean)), notas = lixo.map((x) => x.join(' ')).concat(lixo.map((x) => x.join(' · ')));
      const boa = sem(f.notes); if (boa) p('notas', boa, ...notas); else limpa('maq', o, 'notas', ...notas);
      if (vazio(f.year)) limpa('maq', o, 'ano', +d10(f.acquisition_date).slice(0, 4) || ''); else p('ano', N(f.year), +d10(f.acquisition_date).slice(0, 4) || '');
      p('amortizacao', f.apply_amortization === undefined ? 'Não' : sim(f.apply_amortization), 'Sim'); p('alugado', sim(f.rented)); p('valor_residual', pos(f.residual_value)); p('modelo', sem(f.model)); p('codigo', sem(f.code)); p('n_serie', sem(f.serial_number)); p('fornecedor', W.nomeEnt(tx(r, 'provider')), tx(r, 'provider'));
      if (alf) { const t = TIPO_ALF.find(([x]) => x.test(tipo)) || TIPO_ALF.find(([x]) => x.test(f.name || '')); if (t) p('tipo', t[1], 'Alfaia'); p('capacidade', pos(f.capacity), N(f.capacity) + ' ' + tx(r, 'capacity_units')); if (N(f.capacity)) p('capacidade_un', tx(r, 'capacity_units')); p('largura', pos(f.working_width)); } else {
        p('tara', pos(f.tare_weight)); p('peso_bruto', pos(f.gross_weight)); p('inspecao_meses', N(f.inspection_frequency_years) ? N(f.inspection_frequency_years) * 12 : ''); p('inspecao_validade', d10(f.inspection_expiration_date));
      }
    };
    (cfg.equipment || []).forEach((r) => { const o = T.maq.get('wc-maq-' + r.id); if (o) maquina(r, o, false); });
    (cfg.implement || []).forEach((r) => { const o = T.maq.get('wc-alf-' + r.id); if (o) maquina(r, o, true); });

    // ---------- entidades: nome sem o país e o NIF, funções e autorização de venda ----------
    const nomes = {}; // nome antigo → nome certo
    (F.entities || []).forEach((r) => {
      const o = T.ent.get('wc-ent-' + r.id), f = r.f || {}; if (!o) return; const p = (k, v, ...e) => poe('ent', o, k, v, ...e);
      const nome = sem(f.name) || W.nomeEnt(o.nome), colado = [' Portugal ' + sem(f.vat_number), ' Portugal'].map((x) => nome + x); const velho = o.nome;
      if (W.nomeEnt(velho) === nome) p('nome', nome, velho); else p('nome', nome, ...colado); if (velho !== o.nome) nomes[velho] = o.nome;
      const fz = [['customer', 'Cliente'], ['product_provider', 'Fornecedor'], ['service_provider', 'Prestador de serviços'], ['labor_provider', 'Empresa de trabalho temporário']].filter(([k]) => f[k] === true).map((x) => x[1]);
      if (fz.length) { p('funcoes', fz.join(', ')); p('tipo', fz[0], 'Outro', 'Cliente', 'Fornecedor'); }
      p('aut_venda', sem(f.sale_authorization)); p('cp', sem(f.zip_code)); p('localidade', sem(f.city)); p('web', sem(f.website || f.web));
    });
    const certo = (s) => nomes[s] || W.nomeEnt(s);
    [['doc', 'entidade'], ['compra', 'fornecedor'], ['venda', 'cliente'], ['custo', 'fornecedor'], ['maq', 'fornecedor']].forEach(([c, k]) => (S[c] || []).forEach((o) => { if (!/^wc-/.test(o.id) || vazio(o[k])) return; const n = certo(o[k]); if (n && n !== o[k]) { mudou.push([c, o.id, k, o[k], n]); o[k] = n; } }));
    // fichas de clientes que a importação criou à parte por não reconhecer o nome: a ficha verdadeira já existe
    const apagar = { ent: [] }, porNome = new Map((S.ent || []).filter((e) => /^wc-ent-\d+$/.test(e.id)).map((e) => [sem(e.nome).toLowerCase(), e]));
    (S.ent || []).forEach((e) => { if (!/^wc-ent-c-/.test(e.id)) return; const v = porNome.get(sem(W.nomeEnt(e.nome)).toLowerCase()); if (!v) return; apagar.ent.push(e.id); (S.doc || []).forEach((d) => { if (d.ent === e.id) { mudou.push(['doc', d.id, 'ent', d.ent, v.id]); d.ent = v.id; } }); });

    // ---------- operações ----------
    // ---------- registos de campo ----------
    const recDe = new Map(); (S.rec || []).forEach((r) => { if (r.wc_atv && r.dados) recDe.set(r.wc_atv, r); });
    const zonas = new Map((S.zona || []).map((z) => [sem(z.nome).toLowerCase(), z])), subsN = new Map((S.sub || []).map((s) => [sem(s.nome).toLowerCase(), s])), parcN = new Map((S.parc || []).map((s) => [sem(s.nome).toLowerCase(), s]));
    Object.entries(X.atividades || {}).forEach(([K, rs]) => (rs || []).forEach((r) => {
      const id = 'wc-atv-' + K + '-' + r.id, reg = T.atv.get(id), rc = recDe.get(id), a = reg || (rc && rc.dados), col = reg ? 'atv' : 'rec'; if (!a) return;
      const f = r.f || {}, dono = reg || { get id() { return rc.id; } }; const p = (k, v, ...e) => { if (vazio(v) || igual(a[k], v)) return; if (!vazio(a[k]) && !e.some((x) => igual(a[k], x))) { fica.push([col, dono.id, k, a[k], v]); return; } mudou.push([col, dono.id, k, a[k], v]); a[k] = v; };
      const li = (k, ...e) => { if (vazio(a[k]) || !e.some((x) => igual(a[k], x))) return; mudou.push([col, dono.id, k, a[k], '']); a[k] = ''; };
      if (a.alvo) { const v = W.semRepetir(a.alvo); if (v !== a.alvo) { mudou.push([col, dono.id, 'alvo', a.alvo, v]); a.alvo = v; if (rc && !reg && rc.alvo) rc.alvo = W.semRepetir(rc.alvo); } }
      if (K === 'pulverization') { if (vazio(f.temperature)) li('temp', 0); if (vazio(f.humidity)) li('hum', 0); }
      if (K === 'biological_control') p('alvos', tx(r, 'targets'));
      if (K === 'harvest') {
        if (vazio(f.quantity)) li('kg', 0);
        const n = N(f.package_quantity), te = tx(r, 'package_type');
        if (n) p('embalagens', n, [n, te].filter(Boolean).join(' ')); else if (te) li('embalagens', te);
        if (te && (n || !vazio(a.kg))) p('emb_tipo', te);
        p('brix', pos(f.brix)); p('dureza', pos(f.toughness)); p('temp_fruta', pos(f.fruit_temperature)); p('destino', tx(r, 'destination')); if (N(f.waste)) p('desperdicio_un', tx(r, 'waste_unit') || 'kg');
      }
      if (K === 'analysis') {
        const c = (r.lista || []).map((x) => sem(x)), dt = c.findIndex((x) => /^(Foliar|Solo|Água|Seiva|Resíduos)/i.test(x)), loc = tx(r, 'origin') || (dt >= 0 ? c[dt + 1] || '' : ''), ref = sem(f.reference) || (dt >= 0 ? c[dt + 2] || '' : '');
        if (loc) { p('local', loc); const q = loc.toLowerCase(), z = zonas.get(q), s = subsN.get(q), pc = parcN.get(q); const subs = z ? z.subs || [] : s ? [s.id] : pc ? (S.sub || []).filter((x) => x.parcela === pc.nome).map((x) => x.id) : []; if (subs.length && vazio(a.subs)) p('subs', subs.slice()); }
        if (ref) p('an_ref', ref);
        if (/^Local: \d+(\n|$)/.test(a.notas || '')) { const v = a.notas.replace(/^Local: \d+\n?/, ''); mudou.push([col, dono.id, 'notas', a.notas, v]); a.notas = v; }
      }
      // linhas: subparcelas, dia, pausa e área próprias; alfaias ligadas ao trator que as levou e a quem o conduziu
      const areaReg = N(f.worked_area), doReg = (f.crops || []).slice().sort().join();
      const propria = (l) => {
        const cs = l.crops || [], out = {}, da = N(l.worked_area);
        if (cs.length && cs.slice().sort().join() !== doReg) out.subs = cs.map((c) => 'wc-sub-' + c);
        if (da && areaReg && Math.abs(da - areaReg) > 0.0005) out.area = r4(da);
        const d = d10(l.start_date); if (d && d !== d10(f.start_date)) out.dia = d;
        const d2 = d10(l.end_date); if (d2 && d2 > (d || a.data) && d2 !== d10(f.end_date || f.start_date)) out.dia_fim = d2;
        return out;
      };
      const junta = (x, extra) => Object.entries(extra).forEach(([k, v]) => { if (vazio(v) || !vazio(x[k])) return; mudou.push([col, dono.id, 'linha.' + k, x[k], v]); x[k] = v; });
      const lg = r.linhas || {}, usadas = new Set(), condutor = {};
      const acha = (ls, c, val, l) => (ls || []).find((x) => x[c] === val && !usadas.has(x) && x.ini === hh(l.start_date) && x.fim === hh(l.end_date)) || (ls || []).find((x) => x[c] === val && !usadas.has(x) && Math.abs(N(x.h) - N(l.duration_minutes) / 60) < 0.02);
      linhas(lg, 'labor_log').forEach((l) => {
        const ws = l.workers || []; ws.forEach((w) => { if (l.temp_identifier) condutor[l.temp_identifier + '-' + w] = 'wc-trab-' + w; const x = acha(a.trab, 't', 'wc-trab-' + w, l); if (!x) { fica.push([col, dono.id, 'linha trab', 'sem par', w]); return; } usadas.add(x); junta(x, { ...propria(l), pausa: N(l.break_minutes) ? r2(N(l.break_minutes) / 60) : '' }); });
      });
      linhas(lg, 'equipment_usage_log').forEach((l) => {
        const maq = l.equipment ? 'wc-maq-' + l.equipment : '', alf = ['implement', 'implement_2', 'implement_3'].map((k) => l[k]).filter(Boolean).map((x) => 'wc-alf-' + x);
        const tr = condutor[l.initial_worker_temp_identifiers] || (/-(\d+)$/.exec(l.initial_worker_temp_identifiers || '') ? 'wc-trab-' + /-(\d+)$/.exec(l.initial_worker_temp_identifiers)[1] : ''), t = T.trab.has(tr) ? tr : '';
        const ex = { ...propria(l), pausa: N(l.break_minutes) ? r2(N(l.break_minutes) / 60) : '', eg: 'wc' + (l.id || r.id + '-' + l.i), t };
        const m = maq && acha(a.maq, 'm', maq, l); if (maq && !m) fica.push([col, dono.id, 'linha maq', 'sem par', maq]); if (m) { usadas.add(m); junta(m, ex); }
        alf.forEach((q) => { const x = acha(a.maq, 'm', q, l); if (!x) { fica.push([col, dono.id, 'linha maq', 'sem par', q]); return; } usadas.add(x); junta(x, { ...ex, eg: m ? m.eg : ex.eg, ...(m ? { de: maq } : {}) }); });
      });
    }));

    // ---------- recomendações: quem enviou, e as notas sem os botões da página ----------
    (L.recomendacoes || []).forEach((r) => {
      const o = T.rec.get('wc-rec-' + r.id); if (!o) return; const bruto = (r.c || []).map(sem).join(' '), de = W.deQuem(o.notas) || W.deQuem(r.txt) || W.deQuem(bruto);
      if (/^Duplicar\s/.test(sem(o.notas))) { mudou.push(['rec', o.id, 'notas', o.notas, '']); o.notas = ''; }
      if (de && de !== o.tecnico) { const unidade = sem(((cfg.farm || [])[0] || { f: {} }).f.name); if (vazio(o.tecnico) || sem(o.tecnico) === unidade) { mudou.push(['rec', o.id, 'tecnico', o.tecnico, de]); o.tecnico = de; } }
    });

    // ---------- IVA dos custos e das compras: a taxa da ficha de onde vieram ----------
    const mov = new Map((F.inv_movimentos || []).map((m) => [String(m.id), m])), cus = new Map((L.custos || []).map((r) => [String(r.id), r])), P = new Map((S.prod || []).map((p) => [sem(p.nome).toLowerCase(), p]));
    W.taxaMov = (f) => { const v = Math.abs(N(f.value)), vi = Math.abs(N(f.value_with_vat)), t = N(f.vat_percentage); return t ? t : v && vi && vi - v > 0.004 ? r2((vi / v - 1) * 100) : null; };
    (S.custo || []).forEach((o) => {
      if (!/^wc-custo-/.test(o.id) || o.cat !== 'Produtos') return; const r = cus.get(o.id.replace('wc-custo-', '')), m = r && mov.get(String((r.a || {}).obj_id)); if (!m) return;
      const nome = sem((m.t || {}).product_name || (m.f || {}).product_name), pr = P.get(nome.toLowerCase()), tx0 = W.taxaMov(m.f || {}), t = tx0 != null ? tx0 : pr && CC ? CC.taxaProd(pr, S.cfgGeral) : null;
      if (pr) poe('custo', o, 'prod', pr.id); if (t != null) poe('custo', o, 'iva', t, 23);
    });
    (X.docs || []).forEach((d) => linhas(d.f, 'form').forEach((l, i) => { const o = T.compra.get('wc-compra-' + d.id + '-' + i); if (!o) return; if (N(l.vat_percentage)) poe('compra', o, 'iva', N(l.vat_percentage)); poe('compra', o, 'validade', d10(l.expiration_date)); }));
    return { mudou, fica, apagar };
  };

  // Rever o que já está na unidade: trabalha numa cópia e devolve só os registos que mudam.
  W.rever = (X, S) => {
    const K = {}; Object.keys(S).forEach((c) => { K[c] = Array.isArray(S[c]) ? S[c].map((o) => (o && typeof o === 'object' ? JSON.parse(JSON.stringify(o)) : o)) : S[c]; });
    const R = W.acertar(X, K), lotes = {};
    Object.keys(K).forEach((c) => { if (!Array.isArray(K[c])) return; const m = K[c].filter((o, i) => JSON.stringify(o) !== JSON.stringify(S[c][i])); if (m.length) lotes[c] = m; });
    return { ...R, lotes };
  };
})(typeof window !== 'undefined' ? window : globalThis);
