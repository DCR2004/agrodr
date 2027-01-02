// AgroDR · ajudas para registar no campo (contas, sem ecrã: juntam-se a C).
//  · C.lotesPara / C.lotesFalta: que lotes podem estar numa venda, pela colheita desses dias e pelos quilos ainda por vender;
//  · C.regasVarias: muitas regas iguais entre duas datas, sem repetir as que já lá estão;
//  · C.vazias: embalagens de fitofármacos esvaziadas desde a última entrega no ponto de retoma;
//  · C.colheitaPrev / C.avisoColheita / C.ultimosDias: a colheita prevista cruzada com o intervalo de segurança de cada produto.
(function (C) {
  'use strict';
  if (!C) return;
  const N = C.N, dia = (d) => String(d || '').slice(0, 10), r3 = (v) => Math.round(v * 1000) / 1000;
  const k = (s) => String(s == null ? '' : s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
  const dias = (a, b) => Math.round((C.day(b) - C.day(a)) / 864e5);

  // ---------- lote de uma venda ----------
  C.loteNome = (fruta, data) => (String(fruta || '').trim() + ' ' + dia(data)).trim();
  // Lotes (e dias de colheita ainda sem lote) desta fruta que podem estar nesta venda: colhidos até «janela_dias» antes e até 2 dias
  // depois (a colheita pode ter sido registada mais tarde). «mais» são quilos já propostos para outras vendas.
  C.lotesPara = (S, o, cfg, mais) => {
    const q = k(o && o.fruta), d = dia(o && o.data), J = N(cfg && cfg.janela_dias) || 10; if (!q || !d) return [];
    const G = new Map();
    (S.atv || []).forEach((a) => {
      if (a.tipo !== 'colheita' || k(a.fruta) !== q || !a.data || !(N(a.kg) > 0)) return;
      const da = dia(a.data), c = k(a.lote) ? 'l:' + k(a.lote) : 'd:' + da;
      const g = G.get(c) || { k: c, lote: a.lote || C.loteNome(a.fruta, da), sem: !k(a.lote), ids: [], datas: [], kg: 0, subs: [] };
      g.ids.push(a.id); if (!g.datas.includes(da)) g.datas.push(da); g.kg += N(a.kg); (a.subs || []).forEach((s) => { if (!g.subs.includes(s)) g.subs.push(s); }); G.set(c, g);
    });
    if (!G.size) return [];
    const usado = {}, soma = (l, kg) => { const c = 'l:' + k(l); usado[c] = (usado[c] || 0) + kg; };
    (S.venda || []).forEach((v) => { if (!k(v.lote) || k(v.fruta) !== q || (o.id && v.id === o.id) || (o.doc_id && C.docDaVenda(v) === o.doc_id)) return; soma(v.lote, N(v.kg)); });
    if (C.remessas) C.remessas(S).guias.forEach((g) => { if (g.id !== o.guia) g.linhas.forEach((l) => { if (l.falta > 0 && k(l.lote) && k(l.fruta) === q) soma(l.lote, l.falta); }); });
    const kg = N(o.kg), out = [];
    G.forEach((g) => {
      const perto = g.datas.filter((x) => dias(x, d) <= J && dias(x, d) >= -2); if (!perto.length) return;
      g.datas.sort(); const x = perto.reduce((m, y) => (Math.abs(dias(y, d)) < Math.abs(dias(m, d)) ? y : m));
      g.disp = r3(g.kg - (usado[g.k] || 0) - ((mais && mais[g.k]) || 0)); g.data = x; g.longe = Math.abs(dias(x, d)); g.chega = kg > 0 ? g.disp >= kg * 0.98 : g.disp > 0; out.push(g);
    });
    return out.sort((a, b) => (b.chega - a.chega) || ((b.disp > 0) - (a.disp > 0)) || (a.longe - b.longe) || (b.disp - a.disp));
  };
  // Vendas de fruta sem lote, da mais antiga para a mais recente, cada uma com os lotes possíveis
  C.lotesFalta = (S, cfg) => {
    const E = C.embIx(S), mais = {};
    return (S.venda || []).filter((v) => v.data && k(v.fruta) && !k(v.lote) && N(v.kg) > 0 && !C.embVenda(v, E)).sort((a, b) => String(a.data).localeCompare(String(b.data))).map((v) => {
      const ops = C.lotesPara(S, { ...v, doc_id: '' }, cfg, mais), p = ops[0]; if (p && p.chega) mais[p.k] = (mais[p.k] || 0) + N(v.kg);
      return { v, ops };
    }).filter((x) => x.ops.length);
  };

  // ---------- várias regas de uma vez ----------
  const MAX = 400;
  C.regasVarias = (S, o) => {
    const out = { regs: [], repetidas: 0, horas: 0, m3: 0, dias: 0, semCaudal: [], erro: '' }, de = dia(o.de), ate = dia(o.ate), h = N(o.horas);
    if (!de || !ate) { out.erro = 'Indique o primeiro e o último dia.'; return out; }
    if (ate < de) { out.erro = 'O último dia é anterior ao primeiro.'; return out; }
    const fora = new Set((S.sub || []).filter((s) => !C.emUso(S, 'sub', s)).map((s) => s.id)), soUso = (ids) => (ids || []).filter((id) => !fora.has(id)); // as arquivadas não levam regas novas
    const alvos = (o.setores || []).length ? o.setores.map((id) => (S.setor || []).find((s) => s.id === id)).filter((s) => s && C.emUso(S, 'setor', s)).map((s) => ({ setor: s.id, subs: soUso(s.subs), s })) : soUso(o.subs).length ? [{ setor: '', subs: soUso(o.subs), s: null }] : [];
    if (!alvos.length) { out.erro = 'Escolha pelo menos um setor de rega ou uma subparcela.'; return out; }
    if (!(h > 0) && !(N(o.m3) > 0)) { out.erro = 'Indique as horas de cada rega ou o volume de água.'; return out; }
    const passo = Math.max(1, Math.round(N(o.cada)) || 1), sem = (o.semana || []).map(Number), ha = new Set();
    (S.atv || []).forEach((a) => { if (a.tipo !== 'rega') return; const d = dia(a.data); if (d < de || d > ate) return; if (a.setor) ha.add(d + '|' + a.setor); (a.subs || []).forEach((s) => ha.add(d + '|sub|' + s)); });
    let n = 0;
    for (let i = 0; i <= dias(de, ate); i++) {
      const d = C.addDays(de, i); if (sem.length ? !sem.includes(new Date(d + 'T00:00:00Z').getUTCDay()) : i % passo) continue; let conta = 0;
      for (const x of alvos) {
        if (x.setor ? ha.has(d + '|' + x.setor) : x.subs.some((s) => ha.has(d + '|sub|' + s))) { out.repetidas++; continue; }
        if (++n > MAX) { out.erro = 'São mais de ' + MAX + ' regas. Escolha um intervalo de datas mais curto.'; out.regs = []; return out; }
        const caudal = x.s ? N(x.s.caudal_m3h) || N(x.s.emissores) * N(x.s.debito_lh) / 1000 : 0, v = N(o.m3) > 0 ? N(o.m3) : h * caudal;
        const r = { tipo: 'rega', data: d, operacao: o.operacao || 'Rega', setor: x.setor, subs: x.subs.slice(), prods: [], trab: [], maq: [], horas_rega: h || '', m3: N(o.m3) > 0 ? N(o.m3) : '' };
        if (o.hora) r.hora_ini = o.hora; if (o.notas) r.notas = o.notas;
        out.regs.push(r); out.horas += h; out.m3 += v; conta = 1; if (!v && x.s && !out.semCaudal.includes(x.s.nome)) out.semCaudal.push(x.s.nome);
      }
      out.dias += conta;
    }
    out.horas = r3(out.horas); out.m3 = r3(out.m3);
    if (!out.regs.length && !out.erro) out.erro = out.repetidas ? 'Todas estas regas já estão registadas.' : 'Nenhum dia do intervalo corresponde aos dias escolhidos.';
    return out;
  };

  // ---------- embalagens vazias de fitofármacos ----------
  const fito = (p) => !!p && /fitoss/i.test(p.tipo || '');
  // tam(p): quantidade que leva cada embalagem do produto, na unidade da ficha (0 = não se sabe)
  C.vazias = (S, hoje, tam) => {
    const ix = C.index(S), ent = (S.entrega || []).slice().sort((a, b) => String(b.data).localeCompare(String(a.data))), ult = ent.length ? dia(ent[0].data) : '', M = new Map(); let ini = '';
    (S.atv || []).forEach((a) => { const d = dia(a.data); if (!d || d > hoje || (ult && d <= ult)) return; (a.prods || []).forEach((l) => { const p = ix.prod[l.p]; if (!fito(p) || !(N(l.q) > 0)) return; const x = M.get(p.id) || { p, q: 0, apl: 0 }; x.q += N(l.q); x.apl++; M.set(p.id, x); if (!ini || d < ini) ini = d; }); });
    const prods = [...M.values()].map((x) => { const t = tam ? N(tam(x.p)) : N(x.p.emb_q); return { ...x, q: r3(x.q), tam: t, n: t > 0 ? Math.ceil(x.q / t - 1e-9) : null }; }).sort((a, b) => String(a.p.nome || '').localeCompare(String(b.p.nome || ''), 'pt'));
    return { entregas: ent, ult, ini, prods, n: prods.reduce((t, x) => t + (x.n || 0), 0), sem: prods.filter((x) => x.n === null).length, dias: ini ? dias(ult || ini, hoje) : 0 };
  };

  // ---------- colheita prevista e intervalo de segurança ----------
  const md = (d) => dia(d).slice(5), deAno = (y, x) => (x === '02-29' && !(y % 4 === 0 && (y % 100 || y % 400 === 0)) ? y + '-02-28' : y + '-' + x);
  const primeiras = (S) => { const m = {}; (S.atv || []).forEach((a) => { if (a.tipo !== 'colheita' || !a.data) return; const d = dia(a.data), y = d.slice(0, 4); (a.subs || []).forEach((s) => { const x = (m[s] = m[s] || {}); if (!x[y] || d < x[y]) x[y] = d; }); }); return m; };
  const media = (ds) => { const v = ds.map((d) => dias('2025-01-01', deAno(2025, md(d)))); return md(C.addDays('2025-01-01', Math.round(v.reduce((a, b) => a + b, 0) / v.length))); };
  // Próximo início da colheita de uma subparcela, a contar do dia «em»: o da ficha; senão, a média dos últimos 3 anos dela;
  // senão, a das outras subparcelas com a mesma cultura e variedade.
  C.colheitaPrev = (S, id, em, mem) => {
    const s = (S.sub || []).find((x) => x.id === id), P = (mem && (mem.p = mem.p || primeiras(S))) || primeiras(S); if (!s || !em) return null;
    const ano = +em.slice(0, 4), antes = (x) => Object.keys(P[x] || {}).filter((y) => +y < ano || (+y === ano && P[x][y] < em)).sort().slice(-3).map((y) => P[x][y]);
    let quando = '', de = '', n = 0;
    if (/^\d{4}-\d{2}-\d{2}/.test(s.prev_colheita || '')) { quando = md(s.prev_colheita); de = 'ficha'; }
    else {
      let ds = antes(id); de = 'historico';
      if (!ds.length) { ds = (S.sub || []).filter((x) => x.id !== id && k(x.cultura) && k(x.cultura) === k(s.cultura) && k(x.variedade) === k(s.variedade)).flatMap((x) => antes(x.id)); de = 'cultura'; }
      if (!ds.length) return null; quando = media(ds); n = new Set(ds.map((d) => d.slice(0, 4))).size;
    }
    const feita = (P[id] || {})[ano] && P[id][ano] <= em; // a colheita deste ano já começou
    let d = deAno(ano, quando); if (d < em) d = !feita && dias(d, em) <= 21 ? em : deAno(ano + 1, quando);
    return { data: d, de, anos: n };
  };
  // Produtos deste registo cujo intervalo de segurança acaba depois do início previsto da colheita
  C.avisoColheita = (S, a, mem) => {
    if (!a || !a.data || a.tipo === 'colheita' || !(a.prods || []).length) return [];
    const ix = C.index(S), out = [], P = mem || {};
    (a.subs || []).forEach((s) => { const x = ix.sub[s]; if (!x || !C.emUso(S, 'sub', x)) return; const pr = C.colheitaPrev(S, s, dia(a.data), P); if (!pr) return;
      (a.prods || []).forEach((l) => { const p = ix.prod[l.p], is = p ? C.limDe(p, x, 'is') : 0; if (!is) return; const fim = C.addDays(a.data, is); if (fim > pr.data) out.push({ p, sub: x, is, fim, prev: pr, dias: dias(pr.data, fim) }); }); });
    return out.sort((x, y) => y.dias - x.dias);
  };
  C.avisoColheitaTxt = (xs) => { const m = new Map(); xs.forEach((x) => { const c = x.p.id + '|' + x.fim + '|' + x.prev.data; if (!m.has(c)) m.set(c, { ...x, subs: [] }); m.get(c).subs.push(x.sub.nome); }); return [...m.values()].map((x) => 'O intervalo de segurança de ' + (x.p.nome || '') + ' acaba a ' + x.fim + ', depois da colheita prevista de ' + x.subs.join(', ') + ' (' + x.prev.data + ').'); };
  // Colheitas previstas nos próximos dias, com o último dia para aplicar cada produto
  C.ultimosDias = (S, hoje, ate, prods) => {
    const P = {};
    return (S.sub || []).filter((s) => C.emUso(S, 'sub', s)).map((s) => ({ s, prev: C.colheitaPrev(S, s.id, hoje, P) })).filter((x) => x.prev && x.prev.data >= hoje && dias(hoje, x.prev.data) <= ate).sort((a, b) => (a.prev.data < b.prev.data ? -1 : a.prev.data > b.prev.data ? 1 : String(a.s.nome).localeCompare(String(b.s.nome), 'pt')))
      .map((x) => ({ ...x, faltam: dias(hoje, x.prev.data), prods: prods.map((p) => ({ p, is: C.limDe(p, x.s, 'is') })).filter((y) => y.is).map((y) => ({ ...y, ate: C.addDays(x.prev.data, -y.is) })).sort((a, b) => (a.ate < b.ate ? -1 : a.ate > b.ate ? 1 : 0)) }));
  };

  // ---------- avisos (sino e Alertas) ----------
  C.campoAlertas = (S, cfg, hoje, on) => {
    const out = [];
    if (on('colheita')) {
      const mem = {}, xs = (S.atv || []).filter((a) => (a.prods || []).length && a.data && a.data <= hoje && dias(dia(a.data), hoje) <= 120).flatMap((a) => C.avisoColheita(S, a, mem)).filter((x) => x.fim > hoje && x.prev.data >= hoje);
      C.avisoColheitaTxt(xs).forEach((t) => out.push({ n: 'aviso', a: 'Fitossanidade', t, ir: '#fitossanidade', botao: 'Ver' }));
    }
    if (on('vazias')) {
      const v = C.vazias(S, hoje), lim = N(cfg && cfg.vazias_dias) || 365;
      if (v.prods.length && v.dias >= lim) out.push({ n: 'aviso', a: 'Stock', t: v.ult ? 'Embalagens vazias de fitofármacos: a última entrega foi a ' + v.ult + ' e já usou ' + C.nq(v.prods.length, 'produto', 'produtos') + ' desde então.' : 'Embalagens vazias de fitofármacos: ' + C.nq(v.prods.length, 'produto usado', 'produtos usados') + ' desde ' + v.ini + ' e nenhuma entrega registada.', ir: '#vazias', botao: 'Registar entrega' });
    }
    return out;
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = C;
})(typeof C !== 'undefined' ? C : typeof require !== 'undefined' ? require('./calc.js') : null);
