// AgroDR · unidade de demonstração completa. Junta à base (C.exemplo, em calc.js) os dois anos anteriores, os desenhos das parcelas,
// as análises e os registos de todas as funções. É tudo inventado: nomes, documentos, valores e lugares não são de ninguém.
(function (C) {
  'use strict';
  if (!C || !C.exemplo) return;
  const F = 'Exemplo';
  // retângulo com a área pedida (ha), a partir do canto sudoeste
  const rect = (lat, lon, larg, ha, roda) => {
    const alt = ha * 10000 / larg, r = (roda || 0) * Math.PI / 180, kx = 111320 * Math.cos(lat * Math.PI / 180), ky = 110990;
    return [[0, 0], [larg, 0], [larg, alt], [0, alt]].map(([x, y]) => [lat + (x * Math.sin(r) + y * Math.cos(r)) / ky, lon + (x * Math.cos(r) - y * Math.sin(r)) / kx]);
  };
  const geo = (p) => JSON.stringify({ type: 'Polygon', coordinates: [p.concat([p[0]]).map(([a, b]) => [Math.round(b * 1e7) / 1e7, Math.round(a * 1e7) / 1e7])] });
  C.exemploCompleto = (hoje, demo) => {
    const E = C.exemplo(hoje), H = C.camp(hoje, {}), A = +hoje.slice(0, 4), d = (y, mmdd) => y + '-' + mmdd, por = (col, id, o) => { const i = E[col].findIndex((x) => x.id === id); if (i >= 0) E[col][i] = { ...E[col][i], ...o }; }, junta = (col, xs) => { E[col] = (E[col] || []).concat(xs.map((x) => ({ ...x, fonte: F }))); };
    // ---------- desenhos ----------
    const LA = 39.2468, LO = -9.0712, forma = { 'ex-s1': rect(LA, LO, 100, 1.2, 8), 'ex-s2': rect(LA + 0.00005, LO + 0.00125, 80, 0.8, 8), 'ex-s4': rect(LA + 0.00108, LO + 0.00112, 40, 0.1, 8), 'ex-s3': rect(LA + 0.0004, LO + 0.0034, 90, 1, -12) }, ent = { 'ex-s1': 4, 'ex-s2': 5, 'ex-s3': 2.8 }, LP = typeof window !== 'undefined' ? window.LP : null;
    Object.entries(forma).forEach(([id, p]) => {
      const o = { geo: geo(p) }, op = ent[id] && { larg: ent[id], raio: 3, bord: 1, soFim: false, sentido: id === 'ex-s3' ? 168 : 8, manobra: '', entre: false, ini: 0 };
      if (op) { o.entrelinha = op.larg; const R = LP && LP.gerar ? LP.gerar(p, op) : null; if (R && !R.erro && R.n) o.linhas = { pts: p.map((x) => [...x, 0]), ...op, n: R.n, m: Math.round(R.m), medio: Math.round(R.medio * 10) / 10 }; }
      por('sub', id, o);
    });
    junta('parc', [{ id: 'ex-pc1', nome: 'Quinta', area_ha: 2.1, zona_vuln: 'Não', geo: geo(rect(LA - 0.0001, LO - 0.0001, 200, 2.7, 8)) }, { id: 'ex-pc2', nome: 'Encosta', area_ha: 1, zona_vuln: 'Sim', geo: geo(rect(LA + 0.0003, LO + 0.0033, 105, 1.3, -12)) }]);
    junta('zona', [{ id: 'ex-z1', nome: 'Pomar', subs: ['ex-s1', 'ex-s2'] }]);
    // ---------- os dois anos anteriores ----------
    const ano = (y, k, q) => {
      const i = (n) => 'ex-' + k + n, t = (h1, h2) => [{ t: 'ex-t1', h: h1 }].concat(h2 ? [{ t: 'ex-t2', h: h2 }] : []);
      junta('compra', [{ id: i('c1'), data: d(y, '02-08'), prod: 'ex-p1', q: 5, valor: q.cobre, iva: 6, fornecedor: 'Agro Exemplo' }, { id: i('c2'), data: d(y, '02-08'), prod: 'ex-p2', q: 1, valor: 57, iva: 6, fornecedor: 'Agro Exemplo' }, { id: i('c3'), data: d(y, '02-08'), prod: 'ex-p3', q: q.adubo, valor: Math.round(q.adubo * 0.52), iva: 6, fornecedor: 'Agro Exemplo' }]);
      junta('atv', [
        { id: i('a1'), tipo: 'operacao', data: d(y, '01-20'), operacao: 'Poda', subs: ['ex-s1', 'ex-s2'], trab: t(q.poda, q.poda) },
        { id: i('a2'), tipo: 'pulverizacao', data: d(y, '03-12'), operacao: 'Pulverização', subs: ['ex-s1', 'ex-s2'], prods: [{ p: 'ex-p1', q: 3.5 }], calda: 2000, alvo: 'Pedrado', hora_ini: '08:15', fit: { 'ex-s1': { c: 'Pereira', o: 'PYUCO', b: '53' }, 'ex-s2': { c: 'Ameixeira', o: 'PRNDO', b: '59' } }, trab: t(3), maq: [{ m: 'ex-m1', h: 3 }, { m: 'ex-m2', h: 3 }], temp: 13, vento: 7 },
        { id: i('a3'), tipo: 'fertilizacao', data: d(y, '03-22'), operacao: 'Fertilização do solo', subs: ['ex-s1', 'ex-s2', 'ex-s3'], prods: [{ p: 'ex-p3', q: q.adubo }], trab: t(4), maq: [{ m: 'ex-m1', h: 4 }] },
        { id: i('a4'), tipo: 'pulverizacao', data: d(y, '05-08'), operacao: 'Pulverização', subs: ['ex-s1'], prods: [{ p: 'ex-p2', q: 0.5 }], calda: 1200, alvo: 'Psila', hora_ini: '07:30', fit: { 'ex-s1': { c: 'Pereira', o: 'PYUCO', b: '72' } }, trab: t(2), maq: [{ m: 'ex-m1', h: 2 }, { m: 'ex-m2', h: 2 }] },
        { id: i('a5'), tipo: 'rega', data: d(y, '06-18'), operacao: 'Rega', setor: 'ex-r-s1', subs: ['ex-s1', 'ex-s2'], horas_rega: 6 },
        { id: i('a6'), tipo: 'colheita', data: d(y, q.am[0]), operacao: 'Colheita', subs: ['ex-s2'], fruta: 'Ameixa', lote: 'Ameixa-' + y, kg: q.am[1], trab: t(22, 22) },
        { id: i('a7'), tipo: 'colheita', data: d(y, q.pe[0]), operacao: 'Colheita', subs: ['ex-s1'], fruta: 'Pera', lote: 'Pera-' + y, kg: q.pe[1], trab: t(36, 36) },
        { id: i('a8'), tipo: 'colheita', data: d(y, q.uv[0]), operacao: 'Vindima', subs: ['ex-s3'], fruta: 'Uva', lote: 'Uva-' + y, kg: q.uv[1], servico: 420 },
      ]);
      junta('venda', [{ id: i('v1'), data: C.addDays(d(y, q.am[0]), 1), doc: 'FT EX/' + y + '-1', cliente: 'Central Fruteira (exemplo)', fruta: 'Ameixa', kg: q.am[1], valor: Math.round(q.am[1] * q.am[2]), iva: 6, lote: 'Ameixa-' + y, pago: 'Sim' }, { id: i('v2'), data: C.addDays(d(y, q.pe[0]), 2), doc: 'FT EX/' + y + '-2', cliente: 'Central Fruteira (exemplo)', fruta: 'Pera', kg: q.pe[1], valor: Math.round(q.pe[1] * q.pe[2]), iva: 6, lote: 'Pera-' + y, pago: 'Sim' }, { id: i('v3'), data: C.addDays(d(y, q.uv[0]), 1), doc: 'FT EX/' + y + '-3', cliente: 'Adega (exemplo)', fruta: 'Uva', kg: q.uv[1], valor: Math.round(q.uv[1] * q.uv[2]), iva: 6, pago: 'Sim' }]);
      junta('custo', [{ id: i('k1'), data: d(y, '06-01'), data_fim: d(y, '06-01'), desc: 'Eletricidade do furo (exemplo)', cat: 'Serviços', tipo: 'Energia', valor: q.luz, iva: 23, subs: [], pago: 'Sim' }]);
    };
    ano(H - 1, 'p', { cobre: 48, adubo: 400, poda: 38, am: ['07-12', 15500, 0.47], pe: ['08-21', 41000, 0.41], uv: ['09-19', 6500, 0.34], luz: 340 });
    ano(H - 2, 'q', { cobre: 45, adubo: 425, poda: 36, am: ['07-05', 17200, 0.44], pe: ['08-14', 36500, 0.43], uv: ['09-11', 7900, 0.31], luz: 310 });
    // os registos da base ficam com a taxa de IVA indicada (as mesmas taxas que a conta já usava)
    [['venda', 'ex-v1', 6], ['venda', 'ex-v2', 6], ['venda', 'ex-v3', 6], ['compra', 'ex-c1', 6], ['compra', 'ex-c2', 6], ['compra', 'ex-c3', 6], ['compra', 'ex-c4', 13], ['custo', 'ex-k1', 0], ['custo', 'ex-k2', 23], ['inv', 'ex-i1', 23], ['receita', 'ex-r1', 0]].forEach(([c, id, iva]) => por(c, id, { iva }));
    // ---------- produtos, análises e recomendação ----------
    por('prod', 'ex-p1', { emb_q: 5 }); por('prod', 'ex-p2', { emb_q: 1 }); por('prod', 'ex-p3', { emb_q: 25, stock_min: 200 });
    junta('atv', [
      { id: 'ex-an1', tipo: 'analise', data: d(H, '02-05'), operacao: 'Análise de solo', tipo_analise: 'Solo', subs: ['ex-s1', 'ex-s2'], an_ref: 'EX-101', an_texture: 'Franco-arenosa', an_sand: 62, an_clay: 14, an_slime: 24, an_ph_h2o: 6.4, an_organic_matter: 2.1, an_ext_phosphorus: 96, an_ext_potassium: 148 },
      { id: 'ex-an2', tipo: 'analise', data: d(H, '05-15'), operacao: 'Análise de água', tipo_analise: 'Água', subs: ['ex-s1', 'ex-s2', 'ex-s3'], an_ref: 'EX-102', an_ph: 7.2, an_conductivity: 0.8, an_nitrates: 35 },
      { id: 'ex-an3', tipo: 'analise', data: d(H, '07-20'), operacao: 'Análise foliar', tipo_analise: 'Foliar', subs: ['ex-s1'], an_ref: 'EX-103', an_nitrogen: 2.2, an_phosphorus: 0.16, an_potassium: 1.4, an_calcium: 1.6, an_magnesium: 0.32 },
    ]);
    junta('rec', [{ id: 'ex-rec1', num: '1', data: C.addDays(hoje, -2), tecnico: 'Técnico (exemplo)', validade: C.addDays(hoje, 12), estado: 'Pendente', tipo: C.TIPOS.pulverizacao, tipo_k: 'pulverizacao', subs: ['ex-s1', 'ex-s2'], alvo: 'Pedrado', produtos: 'Cobre 50 (exemplo) 14 kg', notas: '', atribuidos: [], dados: { tipo: 'pulverizacao', operacao: 'Pulverização', data: C.addDays(hoje, -2), subs: ['ex-s1', 'ex-s2'], alvo: 'Pedrado', calda: 2000, prods: [{ p: 'ex-p1', q: 14 }], trab: [], maq: [] } }]);
    junta('ent', [{ id: 'ex-e3', nome: 'Ponto de retoma (exemplo)', tipo: 'Ponto de retoma', funcoes: 'Ponto de retoma' }, { id: 'ex-e4', nome: 'Senhorio (exemplo)', tipo: 'Fornecedor', funcoes: 'Fornecedor' }]);
    // ---------- custos que se repetem, orçamento, compras e embalagens vazias ----------
    const mes = (n) => { const t = A * 12 + +hoje.slice(5, 7) - 1 + n; return Math.floor(t / 12) + '-' + String(t % 12 + 1).padStart(2, '0') + '-01'; };
    junta('fixo', [{ id: 'ex-f1', desc: 'Renda do armazém (exemplo)', cat: 'Serviços', tipo: 'Renda', cada: 'mes', inicio: mes(-2), fim: '', valor: 150, iva: 0, fornecedor: 'Senhorio (exemplo)', ativo: 'Sim', subs: [] }, { id: 'ex-f2', desc: 'Eletricidade do furo (exemplo)', cat: 'Serviços', tipo: 'Energia', cada: 'bim', inicio: C.addDays(hoje, 9), fim: '', valor: 62, iva: 23, fornecedor: '', ativo: 'Sim', subs: ['ex-s1', 'ex-s2', 'ex-s3'] }, { id: 'ex-f3', desc: 'Seguro do trator (exemplo)', cat: 'Equipamentos', tipo: 'Seguros', cada: 'ano', inicio: C.addDays(hoje, 40), fim: '', valor: 185, iva: 0, fornecedor: '', ativo: 'Sim', subs: [] }]);
    junta('custo', [-2, -1].map((n) => ({ id: 'ex-fk' + -n, data: mes(n), data_fim: mes(n), fixo: 'ex-f1', fixo_d: mes(n), desc: 'Renda do armazém (exemplo)', cat: 'Serviços', tipo: 'Renda', valor: 150, iva: 0, valor_iva: 150, quantidade: 1, unidade: 'un', subs: [], fornecedor: 'Senhorio (exemplo)', pago: 'Sim' })));
    junta('orcam', [...new Set([A, H])].flatMap((y) => [{ id: 'ex-o1' + y, ano: y, cultura: 'Pereira', pr: 250, mo: 1150, eq: 350, sv: '', inf: '', out: 100, receita: 20000 }, { id: 'ex-o2' + y, ano: y, cultura: 'Ameixeira', pr: 120, mo: 850, eq: 140, sv: '', inf: '', out: '', receita: 9500 }, { id: 'ex-o3' + y, ano: y, cultura: 'Videira', pr: 90, mo: 20, eq: 30, sv: 500, inf: '', out: '', receita: 2600 }]));
    junta('entrega', [{ id: 'ex-en1', data: d(H - 1, '10-14'), local: 'Ponto de retoma (exemplo)', n: 5, sacos: 1, kg: 3, lavadas: 'Sim', comprovativo: 'EX-0001', notas: '' }]);
    junta('lcompra', [{ id: 'ex-lc1', desc: 'Tesouras de poda (exemplo)', q: 2, unidade: 'un', fornecedor: 'Agro Exemplo', notas: '' }]);
    if (demo) E.cfg = [{ id: 'geral', nome_exploracao: 'Quinta de demonstração', localidade: 'Cadaval, Portugal', lat: 39.2468, lon: -9.0712 }];
    return E;
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = C;
})(typeof C !== 'undefined' ? C : typeof require !== 'undefined' ? require('./calc.js') : null);
