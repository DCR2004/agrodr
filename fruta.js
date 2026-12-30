// AgroDR · colheita e vendas da fruta (contas, sem ecrã: juntam-se a C).
//  · C.frutaAnos: para cada ano de colheita e fruta, quilos colhidos, vendidos, por faturar, acertos, diferença e estado;
//  · o ano é o da colheita: a fruta vendida na primavera seguinte, antes de haver colheita nova, conta no ano em que foi colhida;
//    uma venda com lote conta no ano da colheita desse lote, e a fatura de uma guia no ano da guia;
//  · acertos (coleção «acerto»): fruta que saiu sem venda (perda, oferta, consumo…) ou vendida sem colheita registada.
//    São eles que fecham a colheita; nenhuma colheita nem venda é alterada.
(function (C) {
  'use strict';
  if (!C) return;
  const N = C.N, r3 = (v) => Math.round(v * 1000) / 1000, dia = (d) => String(d || '').slice(0, 10), ano = (d) => +String(d || '').slice(0, 4) || 0;
  const k = (s) => String(s == null ? '' : s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
  C.frutaK = k;
  C.ACERTO_MOTIVOS = {
    'Saída': ['Vendida, mas sem venda registada', 'Perda ou refugo', 'Consumo próprio', 'Oferta', 'Diferença de peso na balança', 'Destino desconhecido'],
    Entrada: ['Colheita por registar', 'Fruta comprada a outro produtor', 'Diferença de peso na balança'],
  };
  const TOL = 0.5, ANTES = 15, DEPOIS = 2; // % aceite; dias antes da 1.ª colheita; dias que a colheita pode ser registada depois da venda
  C.frutaTol = (colhido, cfg) => { const p = cfg && cfg.fruta_tol; return Math.max(20, colhido * (p === undefined || p === null || p === '' ? TOL : N(p)) / 100); };

  C.frutaAnos = (S, cfg) => {
    const E = C.embIx(S), M = new Map(), A = new Map(), lotes = new Map(), nomes = new Map();
    const an = (y) => { if (!A.has(y)) A.set(y, { ano: y, frutas: [], semFruta: [], semKg: [] }); return A.get(y); };
    const de = (y, f) => { const q = k(f); if (!nomes.has(q)) nomes.set(q, String(f).trim()); const c = y + '|' + q; if (!M.has(c)) { M.set(c, { ano: y, k: q, colhido: 0, vendido: 0, faturar: 0, sai: 0, entra: 0, ini: '', fim: '', colheitas: [], vendas: [], guias: [], acertos: [] }); an(y); } return M.get(c); };
    (S.atv || []).filter((a) => a.tipo === 'colheita' && a.data).forEach((a) => {
      const d = dia(a.data), y = ano(d), kg = N(a.kg); if (!y) return;
      if (!k(a.fruta)) { an(y).semFruta.push(a); return; }
      if (!(kg > 0)) { an(y).semKg.push(a); return; }
      const x = de(y, a.fruta); x.colhido += kg; x.colheitas.push({ id: a.id, data: d, kg });
      if (!x.ini || d < x.ini) x.ini = d; if (d > x.fim) x.fim = d;
      if (k(a.lote)) { const c = k(a.fruta) + '|' + k(a.lote); if (!lotes.has(c)) lotes.set(c, y); }
    });
    const colh = (q, y) => { const x = M.get(y + '|' + q); return x && x.colhido > 0 ? x : null; };
    const anoDe = (f, data, lote) => {
      const q = k(f), y = ano(data), c = lote && lotes.get(q + '|' + k(lote)); if (c) return c;
      const x = colh(q, y); if (x && data >= C.addDays(x.ini, -ANTES)) return y;
      return colh(q, y - 1) ? y - 1 : y;
    };
    const G = new Map(C.remessas(S).guias.map((g) => [g.id, g]));
    (S.venda || []).filter((v) => v.data && k(v.fruta) && N(v.kg) && !C.embVenda(v, E)).forEach((v) => {
      const g = v.guia && G.get(v.guia), x = de(anoDe(v.fruta, dia((g && g.data) || v.data), v.lote), v.fruta);
      x.vendido += N(v.kg); x.vendas.push({ id: v.id, data: dia(v.data), kg: N(v.kg), doc: v.doc || '' });
    });
    G.forEach((g) => { if (g.data) g.linhas.forEach((l) => { if (!(l.falta > 0) || !k(l.fruta)) return; const x = de(anoDe(l.fruta, dia(g.data), l.lote), l.fruta); x.faturar += l.falta; x.guias.push({ id: g.id, data: dia(g.data), kg: l.falta, doc: g.codigo || '' }); }); });
    (S.acerto || []).forEach((a) => { const y = Math.round(N(a.ano)); if (!y || !k(a.fruta) || !(N(a.kg) > 0)) return; const x = de(y, a.fruta); if (a.sentido === 'Entrada') x.entra += N(a.kg); else x.sai += N(a.kg); x.acertos.push(a); });
    M.forEach((x) => {
      ['colhido', 'vendido', 'faturar', 'sai', 'entra'].forEach((c) => { x[c] = r3(x[c]); });
      x.fruta = nomes.get(x.k); x.dif = r3(x.colhido + x.entra - x.vendido - x.faturar - x.sai); x.tol = C.frutaTol(x.colhido, cfg);
      x.estado = x.dif > x.tol ? 'Por vender' : x.dif < -x.tol ? 'Vendido a mais' : x.acertos.length ? 'Fechado' : 'Certo';
      x.causas = x.estado === 'Vendido a mais' ? causas(x) : null;
      an(x.ano).frutas.push(x);
    });
    const out = [...A.values()].sort((a, b) => b.ano - a.ano);
    out.forEach((y) => { y.frutas.sort((a, b) => b.colhido - a.colhido || String(a.fruta || '').localeCompare(String(b.fruta || ''), 'pt')); y.fim = y.frutas.reduce((m, x) => (x.fim > m ? x.fim : m), ''); y.aberto = y.frutas.some((x) => x.estado === 'Por vender' || x.estado === 'Vendido a mais'); });
    return out;
  };

  // Onde pode estar a diferença, quando se vendeu mais do que se colheu. São pistas: quem confirma é o utilizador.
  function causas(x) {
    const D = new Map(); x.vendas.forEach((v) => { const c = k(v.doc).replace(/[^a-z0-9]/g, ''); if (!c) return; if (!D.has(c)) D.set(c, { doc: String(v.doc).trim(), vs: [] }); D.get(c).vs.push(v); });
    const docs = [...D.values()].filter((d) => d.vs.length > 1);
    // primeiro dia em que o total vendido passou o total colhido até então
    let dia1 = null;
    const saidas = x.vendas.concat(x.guias).sort((a, b) => String(a.data || '').localeCompare(String(b.data || ''))); let sv = 0;
    if (x.colhido > 0) for (let i = 0; i < saidas.length; i++) {
      sv += saidas[i].kg; if (i + 1 < saidas.length && saidas[i + 1].data === saidas[i].data) continue;
      const ate = C.addDays(saidas[i].data, DEPOIS), sc = x.colheitas.reduce((t, c) => t + (c.data <= ate ? c.kg : 0), 0);
      if (sv - sc > x.tol) { dia1 = { data: saidas[i].data, vendido: r3(sv), colhido: r3(sc) }; break; }
    }
    return { docs, dia: dia1, acerto: x.sai > 0 ? x.sai : 0 };
  }

  // Quilos colhidos de um ano e fruta que já têm destino num acerto (a rentabilidade não os volta a assinalar como «sem venda»)
  C.frutaFechada = (S) => { const m = {}; (S.acerto || []).forEach((a) => { if (a.sentido === 'Entrada') return; const c = Math.round(N(a.ano)) + '|' + k(a.fruta); m[c] = (m[c] || 0) + N(a.kg); }); return m; };

  C.frutaAlertas = (S, cfg, hoje) => {
    const out = [], dias = N(cfg && cfg.fruta_dias) || 120, kg = (v) => INTL.loc(Math.round(v)) + ' kg', ir = { a: 'Vendas', ir: '#vendas', botao: 'Conferir' };
    C.frutaAnos(S, cfg).forEach((y) => {
      y.frutas.filter((x) => x.estado === 'Vendido a mais').forEach((x) => out.push({ n: 'aviso', ...ir, t: 'Colheita de ' + y.ano + ', ' + x.fruta + ': vendidos mais ' + kg(-x.dif) + ' do que os colhidos. Pode faltar uma colheita ou haver uma venda repetida.' }));
      const xs = y.frutas.filter((x) => x.estado === 'Por vender'); if (!xs.length || !y.fim || C.addDays(y.fim, dias) >= hoje) return;
      out.push({ n: 'aviso', ...ir, t: 'Colheita de ' + y.ano + ' por fechar: ' + kg(xs.reduce((t, x) => t + x.dif, 0)) + ' sem venda nem destino (' + xs.map((x) => x.fruta + ': ' + kg(x.dif)).join(', ') + ').' });
    });
    return out;
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = C;
})(typeof C !== 'undefined' ? C : typeof require !== 'undefined' ? require('./calc.js') : null);
