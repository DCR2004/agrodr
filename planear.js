// AgroDR · planear e comparar (contas, sem ecrã: juntam-se a C).
//  · C.fixos…: custos que se repetem (renda, seguro, eletricidade): cada data fica à espera de confirmação e só então é um custo;
//  · C.comprasFalta: o que é preciso comprar, pelo stock mínimo e pelas recomendações ainda por aplicar;
//  · C.anosComparar: kg/ha, €/ha e custo por quilo de cada subparcela, um ano ao lado do outro;
//  · C.orcamento: o orçamento de cada cultura comparado com o gasto real;
//  · C.azoto: azoto aplicado, recomendado e máximo de cada cultura (Portaria n.º 259/2012, de 28 de agosto).
(function (C) {
  'use strict';
  if (!C) return;
  const N = C.N, dia = (d) => String(d || '').slice(0, 10), r2 = (v) => Math.round(v * 100) / 100, r3 = (v) => Math.round(v * 1000) / 1000;
  const k = (s) => String(s == null ? '' : s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

  // ---------- custos que se repetem (coleção «fixo») ----------
  C.CADA = { mes: ['Todos os meses', 1], bim: ['De 2 em 2 meses', 2], tri: ['De 3 em 3 meses', 3], sem: ['De 6 em 6 meses', 6], ano: ['Todos os anos', 12] };
  const mais = (d, m) => { const [y, mm, dd] = d.split('-').map(Number), t = y * 12 + mm - 1 + m, a = Math.floor(t / 12), b = t % 12 + 1, u = new Date(Date.UTC(a, b, 0)).getUTCDate(); return a + '-' + String(b).padStart(2, '0') + '-' + String(Math.min(dd, u)).padStart(2, '0'); };
  C.fixoDatas = (f, de, ate) => { const i = dia(f.inicio), m = (C.CADA[f.cada] || C.CADA.mes)[1], fim = f.fim && dia(f.fim) < ate ? dia(f.fim) : ate, out = []; if (!/^\d{4}-\d{2}-\d{2}$/.test(i)) return out; for (let n = 0; n < 600; n++) { const d = mais(i, n * m); if (d > fim) break; if (d >= de) out.push(d); } return out; };
  C.fixoAtivo = (f) => f.ativo !== 'Não';
  const feitos = (S) => { const m = {}; (S.custo || []).forEach((c) => { if (c.fixo) (m[c.fixo] = m[c.fixo] || new Set()).add(dia(c.fixo_d || c.data)); }); return m; };
  C.fixosPorConfirmar = (S, hoje) => { const F = feitos(S); return (S.fixo || []).filter((f) => C.fixoAtivo(f) && !C.soFora(S, f)).flatMap((f) => C.fixoDatas(f, '0000-01-01', hoje).filter((d) => !(F[f.id] && F[f.id].has(d)) && !(f.saltos || []).includes(d)).map((d) => ({ f, d }))).sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : 0)); };
  C.fixosProximos = (S, hoje, n) => { const F = feitos(S); return (S.fixo || []).filter((f) => C.fixoAtivo(f) && !C.soFora(S, f)).flatMap((f) => C.fixoDatas(f, C.addDays(hoje, 1), C.addDays(hoje, n)).filter((d) => !(F[f.id] && F[f.id].has(d)) && !(f.saltos || []).includes(d)).map((d) => ({ f, d }))).sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : 0)); };
  C.fixoAno = (f) => N(f.valor) * 12 / (C.CADA[f.cada] || C.CADA.mes)[1];

  // ---------- lista de compras ----------
  // tam(p): quantidade de cada embalagem (0 = não se sabe). Só conta o que se compra: um stock negativo é uma compra por registar.
  C.comprasFalta = (S, cfg, tam) => {
    const st = C.stock(S), rec = {}, E = C.taxasCompra ? C.taxasCompra(S, cfg) : null;
    (S.rec || []).filter((r) => !/^(Aplicada|Rejeitada)$/.test(r.estado || '') && !C.soFora(S, r)).forEach((r) => ((r.dados && r.dados.prods) || []).forEach((l) => { if (!l.p || !(N(l.q) > 0)) return; const x = (rec[l.p] = rec[l.p] || { q: 0, rs: [] }); x.q += N(l.q); if (!x.rs.includes(r)) x.rs.push(r); }));
    const out = [], neg = [];
    Object.values(st).forEach((x) => {
      const p = x.p; if (!C.emUso(S, 'prod', p) || p.tipo === 'Embalagem') return; const min = N(p.stock_min), rc = rec[p.id] || { q: 0, rs: [] };
      if (x.stock < -0.0001) neg.push({ p, stock: x.stock });
      const tem = Math.max(0, x.stock), falta = r3(rc.q + min - tem); if (falta <= 0.0001 || !(min || rc.q)) return;
      const t = tam ? N(tam(p)) : N(p.emb_q), n = t > 0 ? Math.ceil(falta / t - 1e-9) : 0, q = n ? r3(n * t) : falta;
      const u = (S.compra || []).filter((c) => c.prod === p.id && N(c.q) > 0).sort((a, b) => String(b.data).localeCompare(String(a.data)))[0] || null, pu = u && N(u.valor) > 0 ? N(u.valor) / N(u.q) : N(p.preco_ref), tx = u && E ? N(E(u)) : u && !C.vazio(u.iva) ? N(u.iva) : C.taxaProd(p, cfg);
      const v = pu * q; out.push({ p, stock: x.stock, min, rec: rc.q, recs: rc.rs, falta, q, n, tam: t, ult: u, forn: (u && u.fornecedor) || p.fornecedor || '', valor: v, valor_i: C.comIva(v, tx), porque: [rc.q > tem + 1e-6 ? 'rec' : '', min && tem - rc.q < min - 1e-6 ? 'min' : ''].filter(Boolean) });
    });
    const ord = (a, b) => String(a.p.nome || '').localeCompare(String(b.p.nome || ''), 'pt'); out.sort(ord); neg.sort(ord);
    return { itens: out, negativos: neg, total: out.reduce((t, x) => t + x.valor, 0), total_i: out.reduce((t, x) => t + x.valor_i, 0) };
  };

  // ---------- comparar anos ----------
  // «civil»: 1 de janeiro a 31 de dezembro; «ciclo»: do início do ciclo cultural (Definições) até ao dia anterior do ano seguinte
  C.anoPer = (y, modo, cfg, hoje) => { const i = (cfg && cfg.camp_inicio) || '10-01'; return modo === 'ciclo' && i !== '01-01' ? { tipo: 'datas', de: (y - 1) + '-' + i, ate: C.addDays(y + '-' + i, -1), hoje } : { tipo: 'datas', de: y + '-01-01', ate: y + '-12-31', hoje }; };
  C.anosCom = (S, modo, cfg) => { const i = (cfg && cfg.camp_inicio) || '10-01', s = new Set(); ['atv', 'venda', 'custo', 'receita'].forEach((c) => (S[c] || []).forEach((o) => { const d = dia(o.data); if (!/^\d{4}-/.test(d)) return; const y = +d.slice(0, 4); s.add(modo === 'ciclo' && i !== '01-01' && d.slice(5) >= i ? y + 1 : y); })); return [...s].sort((a, b) => b - a); };
  C.anosComparar = (S, cfg, anos, modo, hoje) => {
    const M = new Map(), T = {}, cult = new Map();
    anos.forEach((y) => {
      const r = C.rentabVer(S, C.anoPer(y, modo, cfg, hoje), cfg);
      const val = (x) => { const rec = x.receita + (x.outras || 0), a = x.area; return { kg: x.kg, receita: rec, despesa: x.despesa, resultado: x.resultado, kg_ha: a > 0 ? x.kg / a : 0, desp_ha: a > 0 ? x.despesa / a : 0, res_ha: a > 0 ? x.resultado / a : 0, custo_kg: x.kg > 0 ? x.despesa / x.kg : null, rec_kg: x.kg > 0 && x.receita > 0 ? x.receita / x.kg : null }; };
      r.rows.forEach((x) => { if (!(x.kg || x.receita || x.despesa || x.outras)) return; const g = M.get(x.id) || { id: x.id, nome: x.nome, cultura: x.cultura, area: x.area, v: {} }; g.v[y] = val(x); M.set(x.id, g); });
      r.culturas.forEach((x) => { if (!(x.kg || x.receita || x.despesa || x.outras)) return; const g = cult.get(x.cultura) || { nome: x.cultura, area: x.area, v: {} }; g.v[y] = val(x); cult.set(x.cultura, g); });
      T[y] = { kg: r.rows.reduce((t, x) => t + x.kg, 0), receita: r.receitaTotal, despesa: r.despesaTotal, resultado: r.resultado, geral: r.modo === 'nao' ? r.geralTot : 0, area: r.area };
    });
    const ord = (a, b) => String(a.nome || '').localeCompare(String(b.nome || ''), 'pt');
    return { anos, rows: [...M.values()].sort(ord), culturas: [...cult.values()].sort(ord), tot: T };
  };
  C.varia = (a, b) => (b == null || a == null || !b ? null : (a - b) / Math.abs(b) * 100);

  // ---------- orçamento por cultura (coleção «orcam») ----------
  C.ORC = [['pr', 'Produtos'], ['mo', 'Mão de obra'], ['eq', 'Equipamentos'], ['sv', 'Serviços'], ['inf', 'Infraestrutura'], ['out', 'Outros']];
  C.ORC_GERAL = 'Custos gerais (sem subparcela)';
  C.gastoAno = (S, cfg, ano, hoje) => {
    const r = C.rentabVer(S, { tipo: 'datas', de: ano + '-01-01', ate: ano + '-12-31', hoje }, cfg), m = new Map();
    const de = (n) => { if (!m.has(k(n))) { const g = { nome: n, area: 0, kg: 0, receita: 0 }; C.ORC.forEach(([c]) => { g[c] = 0; }); m.set(k(n), g); } return m.get(k(n)); };
    r.rows.forEach((x) => { const g = de(x.cultura); g.area += x.area; g.kg += x.kg; g.receita += x.receita + (x.outras || 0); C.ORC.forEach(([c]) => { g[c] += x[c]; }); });
    const g = de(C.ORC_GERAL); C.ORC.forEach(([c]) => { g[c] += r.geral[c]; });
    m.forEach((x) => { x.total = C.ORC.reduce((t, [c]) => t + x[c], 0); });
    return m;
  };
  C.orcamento = (S, cfg, ano, hoje) => {
    const G = C.gastoAno(S, cfg, ano, hoje), O = new Map(); (S.orcam || []).filter((o) => Math.round(N(o.ano)) === ano && o.cultura).forEach((o) => O.set(k(o.cultura), o));
    const ks = [...new Set([...O.keys(), ...[...G.entries()].filter(([, g]) => g.total || g.receita).map(([c]) => c)])];
    const rows = ks.map((c) => { const o = O.get(c) || null, g = G.get(c) || { nome: o ? o.cultura : '', area: 0, kg: 0, receita: 0, total: 0 }, cats = C.ORC.map(([x, t]) => ({ k: x, t, orc: o ? N(o[x]) : 0, real: g[x] || 0 })), orc = cats.reduce((t, x) => t + x.orc, 0); return { o, nome: g.nome || o.cultura, area: g.area, cats, orc, real: g.total, dif: orc - g.total, pct: orc > 0 ? g.total / orc * 100 : null, rec_orc: o ? N(o.receita) : 0, rec: g.receita, geral: c === k(C.ORC_GERAL) }; })
      .sort((a, b) => (a.geral - b.geral) || String(a.nome).localeCompare(String(b.nome), 'pt'));
    const soma = (f) => rows.reduce((t, x) => t + f(x), 0), com = rows.filter((x) => x.orc > 0);
    return { ano, rows, orc: soma((x) => x.orc), real: soma((x) => x.real), realCom: com.reduce((t, x) => t + x.real, 0), rec_orc: soma((x) => x.rec_orc), rec: soma((x) => x.rec), n: com.length };
  };

  // ---------- azoto ----------
  // Portaria n.º 259/2012, anexo VIII, quadro e) «Arbóreas e arbustivas»: produção de referência (t/ha), azoto para essa produção,
  // quantidade máxima admissível (kg N/ha) e azoto a mais ou a menos por cada t/ha de diferença.
  C.AZOTO = [
    [/^abacateiro|^abacate/, 'Abacateiro', 12, 120, 160, 6], [/^actinidia|^kiwi/, 'Actinídea', 30, 95, 110, 2], [/^alfarrob/, 'Alfarrobeira', 5, 100, 120, 0], [/^ameix/, 'Ameixeira', 20, 55, 100, 1.5], [/^amend/, 'Amendoeira', 2, 90, 135, 0],
    [/^laranj|^limo|^tanger|^toranj|^citrin|^clementin/, 'Citrinos', 35, 160, 200, 2], [/^damasq|^damasco|^alperc/, 'Damasqueiro', 20, 60, 80, 2.5], [/^diosp/, 'Diospireiro', 25, 70, 100, 3], [/^figueira|^figo/, 'Figueira', 10, 80, 110, 5], [/^framboes/, 'Framboesa', 8, 55, 90, 10],
    [/^nogueira|^noz/, 'Nogueira', 4, 90, 135, 0], [/^oliv|^azeit/, 'Oliveira', 4, 55, 120, 7], [/^pessegu|^pessego|^nectar/, 'Pessegueiro', 30, 80, 120, 2], [/^pereira|^pera|^maciei|^maca|^nespereira|^marmel/, 'Pomóideas', 40, 55, 80, 1.5],
    [/^videira.*mesa|^uva de mesa/, 'Uva de mesa', 20, 70, 130, 5], [/^videira|^vinha|^uva/, 'Uva de vinho', 10, 45, 90, 5],
  ].map(([re, nome, prod, n, max, por]) => ({ re, nome, prod, n, max, por }));
  C.azotoRef = (s) => { const t = k((s.cultura || '') + (/mesa/i.test(s.variedade || '') ? ' mesa' : '')); return C.AZOTO.find((x) => x.re.test(t)) || null; };
  // unidades fertilizantes de cada subparcela: kg × % / 100. Um produto em litros passa a quilos pela densidade da ficha (sem ela, 1 L conta 1 kg)
  C.nutrientes = (S, cfg, y, ix) => {
    const m = {}, conta = new Set(); ix = ix || C.index(S);
    (S.atv || []).filter((a) => C.inCamp(a.data, y, cfg) && (a.prods || []).length).forEach((a, i) => (a.prods || []).forEach((l) => {
      const p = ix.prod[l.p]; if (!p || !(N(p.n) || N(p.p2o5) || N(p.k2o))) return;
      let q = N(l.q); const u = String(p.unidade || '').toLowerCase(); if (u === 'g' || u === 'ml') q /= 1000; if (u === 'l' || u === 'ml') q *= N(p.densidade) || 1;
      C.pesos(a.subs, ix).forEach(([s, w]) => { const g = (m[s] = m[s] || { n: 0, p: 0, k: 0, apl: 0 }); g.n += q * w * N(p.n) / 100; g.p += q * w * N(p.p2o5) / 100; g.k += q * w * N(p.k2o) / 100; if (!conta.has(i + '|' + s)) { conta.add(i + '|' + s); g.apl++; } }); // dois adubos na mesma aplicação são uma aplicação
    }));
    return m;
  };
  // m³ de uma rega: os do registo ou horas × caudal do setor
  C.m3Rega = (a, setores) => { if (N(a.m3) > 0) return N(a.m3); const s = setores[a.setor]; return s ? N(a.horas_rega) * (N(s.caudal_m3h) || N(s.emissores) * N(s.debito_lh) / 1000) : 0; };
  // azoto que a matéria orgânica do solo fornece por ano (anexo VI, IV.2): por cada ponto acima de 1,5 %, 35, 25 ou 20 kg/ha conforme a textura
  const textura = (a) => {
    const t = k(a.an_texture), ar = N(a.an_clay), ae = N(a.an_sand);
    if (/medi|franc.*argil.*arenos/.test(t)) return ['média', 25]; if (/argil|fina|pesad/.test(t)) return ['fina', 20]; if (/areno|areia|grosseir/.test(t)) return ['grosseira', 35]; if (t) return ['média', 25];
    if (ar >= 35) return ['fina', 20]; if (ae >= 65 && ar > 0 && ar < 18) return ['grosseira', 35]; return [ar ? 'média' : '', 25];
  };
  C.zonaVuln = (s, S) => { const p = (S.parc || []).find((x) => k(x.nome) && k(x.nome) === k(s.parcela)); return (p && (p.zona_vuln || (N(p.zv_area) > 0 ? 'Sim' : ''))) || s.zona_vuln || ''; };
  C.azoto = (S, cfg, ano, hoje) => {
    const y = { tipo: 'datas', de: ano + '-01-01', ate: ano + '-12-31', hoje }, ix = C.index(S), nut = C.nutrientes(S, cfg, y, ix), set = {}; (S.setor || []).forEach((x) => { set[x.id] = x; });
    const an = (S.atv || []).filter((a) => a.tipo === 'analise' && a.data && dia(a.data) <= y.ate).sort((a, b) => String(b.data).localeCompare(String(a.data)));
    const agua = {}; (S.atv || []).filter((a) => a.tipo === 'rega' && C.inCamp(a.data, y, cfg)).forEach((a) => { const v = C.m3Rega(a, set); C.pesos(a.subs, ix).forEach(([s, w]) => { agua[s] = (agua[s] || 0) + v * w; }); });
    const solo4 = C.addDays(y.ate, -4 * 365.25), nit = an.find((a) => (a.tipo_analise === 'Água' || /água/i.test(a.operacao || '')) && a.an_nitrates !== '' && a.an_nitrates != null);
    const rows = (S.sub || []).filter((s) => N(s.area_ha) > 0 && (nut[s.id] || C.emUso(S, 'sub', s))).map((s) => {
      const a = N(s.area_ha), ref = C.azotoRef(s), apl = nut[s.id] ? nut[s.id].n / a : 0, prod = N(s.prev_kg_ha) > 0 ? N(s.prev_kg_ha) / 1000 : ref ? ref.prod : 0;
      const nec = ref ? Math.min(ref.max, Math.max(0, ref.n + (prod - ref.prod) * ref.por)) : null;
      const so = an.find((x) => (x.tipo_analise === 'Solo' || /solo/i.test(x.operacao || '')) && (x.subs || []).includes(s.id) && N(x.an_organic_matter) > 0 && dia(x.data) >= solo4) || null, tx = so ? textura(so) : null;
      const Ns = so ? Math.max(0, N(so.an_organic_matter) - 1.5) * tx[1] : 0, v = (agua[s.id] || 0) / a, set1 = set[s.setor], ef = !set1 || /gota|micro/i.test(set1.sistema || '') ? 0.9 : 0.8;
      const Na = nit && v > 0 ? 0.000226 * N(nit.an_nitrates) * v * ef : 0, rec = nec === null ? null : Math.max(0, nec - Ns - Na), zv = C.zonaVuln(s, S);
      const estado = nec === null ? 'ref' : apl > ref.max + 0.05 ? 'max' : apl > rec + 0.5 ? 'rec' : apl > 0 ? 'ok' : 'nada';
      return { s, area: a, ref, prod, prodDe: N(s.prev_kg_ha) > 0 ? 'ficha' : 'ref', apl: r2(apl), nec: nec === null ? null : r2(nec), solo: so, mo: so ? N(so.an_organic_matter) : null, tex: tx ? tx[0] : '', Ns: r2(Ns), agua: r2(v), Na: r2(Na), rec: rec === null ? null : r2(rec), max: ref ? ref.max : null, falta: rec === null ? null : r2(rec - apl), zv, estado, apls: nut[s.id] ? nut[s.id].apl : 0 };
    }).sort((x, z) => String(x.s.nome || '').localeCompare(String(z.s.nome || ''), 'pt'));
    const sau = rows.reduce((t, x) => t + x.area, 0), arb = rows.filter((x) => x.ref).reduce((t, x) => t + x.area, 0), sim = rows.filter((x) => x.zv === 'Sim'), falta = rows.filter((x) => !x.zv);
    return { ano, rows, sau, arb, nit, zona: sim.length ? 'Sim' : falta.length ? '' : 'Não', registo: !!sim.length && (sau > 2 || arb > 1), porIndicar: falta.length };
  };

  // ---------- avisos (sino e Alertas) ----------
  C.planearAlertas = (S, cfg, hoje, on) => {
    const out = [];
    if (on('fixos')) C.fixosPorConfirmar(S, hoje).slice(0, 12).forEach(({ f, d }) => out.push({ n: 'aviso', a: 'Custos', t: 'Custo por confirmar: ' + (f.desc || '') + ', ' + d + '.', ir: '#fixos', botao: 'Confirmar' }));
    if (on('orcam')) { const a = +hoje.slice(0, 4), tem = (S.orcam || []).some((o) => Math.round(N(o.ano)) === a); if (tem) C.orcamento(S, cfg, a, hoje).rows.filter((x) => x.orc > 0 && x.pct >= 90).forEach((x) => out.push({ n: x.pct > 100 ? 'erro' : 'aviso', a: 'Custos', t: x.nome + ': já gastou ' + Math.round(x.pct) + ' % do orçamento de ' + a + '.', ir: '#orcamento', botao: 'Ver' })); }
    if (on('azoto') && INTL.eDe('PT')) C.azoto(S, cfg, +hoje.slice(0, 4), hoje).rows.filter((x) => x.zv === 'Sim' && x.estado === 'max').forEach((x) => out.push({ n: 'erro', a: 'Fertilização', t: x.s.nome + ': ' + INTL.dec(x.apl, 1) + ' kg de azoto por hectare este ano, acima do máximo de ' + x.max + ' (Portaria n.º 259/2012).', ir: '#azoto', botao: 'Ver' }));
    return out;
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = C;
})(typeof C !== 'undefined' ? C : typeof require !== 'undefined' ? require('./calc.js') : null);
