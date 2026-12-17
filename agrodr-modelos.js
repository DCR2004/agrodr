// AgroDR — modelos agronómicos (funções puras, testadas em tests/modelos.test.mjs):
//  · horas de frio (≤ 7,2 °C) e unidades de frio do modelo de Utah (Richardson et al., 1974);
//  · graus-dia pelo método da média com teto (Utah State University; UC IPM);
//  · bichado (Cydia pomonella): graus-dia desde o biofix, limiares 10 °C e 31,1 °C (UC IPM);
//  · pedrado: períodos de molhamento e a tabela de Mills revista (OMAFRA, a partir de Stensvand et al., 1997);
//  · míldio da videira: regra dos três 10 (Avisos Agrícolas / IVDP);
//  · oídio da videira: índice de risco de Gubler-Thomas (UC Davis / UC IPM);
//  · geada e escaldão na previsão;
//  · balanço hídrico pelo método do coeficiente cultural (FAO-56: ETc = Kc × ET0).
(function (raiz) {
  const M = {};
  const N = (v) => { const x = parseFloat(String(v == null ? '' : v).replace(',', '.')); return Number.isFinite(x) ? x : 0; };
  const dia = (t) => String(t).slice(0, 10);

  // horas: [{t:'2026-12-01T00:00', temp, hum, chuva, folha}]
  M.horasFrio = (horas, desde, ate) => horas.filter((h) => dia(h.t) >= desde && (!ate || dia(h.t) <= ate) && h.temp != null && h.temp <= 7.2).length;
  // Utah: < 1,4 → 0; 1,5–2,4 → 0,5; 2,5–9,1 → 1; 9,2–12,4 → 0,5; 12,5–15,9 → 0; 16–18 → −0,5; > 18 → −1
  M.utah = (t) => (t == null ? 0 : t < 1.5 ? 0 : t < 2.5 ? 0.5 : t <= 9.1 ? 1 : t <= 12.4 ? 0.5 : t <= 15.9 ? 0 : t <= 18 ? -0.5 : -1);
  // O frio começa a contar no dia a seguir ao máximo de unidades negativas acumuladas no outono (Richardson et al., 1974; NCSU):
  // procura-se esse mínimo até 31 de dezembro e conta-se dali para a frente.
  M.frioUtah = (horas, desde, ate, fimOutono) => {
    const lim = fimOutono || String(desde).slice(0, 4) + '-12-31'; let s = 0, mn = 0, ini = desde;
    horas.filter((h) => dia(h.t) >= desde && (!ate || dia(h.t) <= ate)).forEach((h) => { s += M.utah(h.temp); if (dia(h.t) <= lim && s < mn) { mn = s; ini = dia(h.t); } });
    return { total: Math.round((s - mn) * 10) / 10, inicio: ini };
  };
  M.unidadesFrio = (horas, desde, ate, fimOutono) => M.frioUtah(horas, desde, ate, fimOutono).total;
  // graus-dia de um dia (média de máx. e mín., com teto superior), e acumulados
  M.gdDia = (tmax, tmin, base, teto) => { if (tmax == null || tmin == null) return 0; const mx = teto ? Math.min(tmax, teto) : tmax; return Math.max(0, (mx + tmin) / 2 - base); };
  M.grausDia = (dias, desde, base, teto, ate) => Math.round(dias.filter((d) => d.data >= desde && (!ate || d.data <= ate)).reduce((t, d) => t + M.gdDia(d.tmax, d.tmin, base, teto), 0) * 10) / 10;
  // Bichado: eclosão dos ovos da 1.ª geração entre 250 e 300 °F-dia depois do biofix (≈ 139–167 °C-dia), limiares 10 e 31,1 °C
  M.bichado = (dias, biofix) => { const gd = M.grausDia(dias, biofix, 10, 31.1); return { gd, fase: gd < 139 ? 'antes da eclosão da 1.ª geração' : gd <= 167 ? 'início da eclosão da 1.ª geração (época de tratar)' : 'já passou o início da eclosão da 1.ª geração: siga as capturas e os avisos para as gerações seguintes', falta: Math.max(0, Math.round((139 - gd) * 10) / 10) }; };

  // ---------- molhamento e pedrado ----------
  // Hora molhada: humidade ≥ 90 %, chuva > 0 ou probabilidade de folha molhada ≥ 50 %. Períodos separados por menos de 8 h secas juntam-se.
  M.molhada = (h) => N(h.hum) >= 90 || N(h.chuva) > 0 || N(h.folha) >= 50;
  M.periodosMolhamento = (horas, juntar) => {
    const lim = juntar == null ? 8 : juntar; const out = []; let p = null, secas = 0;
    horas.forEach((h) => {
      if (M.molhada(h)) {
        if (p && secas <= lim) { p.fim = h.t; p.horas++; p.tmin = Math.min(p.tmin, h.temp); p.tmax = Math.max(p.tmax, h.temp); p.chuva += N(h.chuva); }
        else { if (p) out.push(p); p = { ini: h.t, fim: h.t, horas: 1, tmin: h.temp, tmax: h.temp, chuva: N(h.chuva) }; }
        secas = 0;
      } else if (p) { secas++; if (secas > lim) { out.push(p); p = null; } }
    });
    if (p) out.push(p);
    out.forEach((x) => { x.tmed = Math.round(((x.tmin + x.tmax) / 2) * 10) / 10; x.chuva = Math.round(x.chuva * 10) / 10; });
    return out;
  };
  // Tabela de Mills revista (horas de molhamento para infeção primária por ascósporos: ligeira, moderada, grave)
  M.MILLS = [[1, 40, 69, 93], [2, 34, 69, 93], [3, 30, 52, 65], [4, 27, 42, 57], [5, 21, 34, 50], [6, 18, 27, 44], [7, 15, 23, 37], [8, 13, 21, 34], [9, 12, 17, 27], [10, 11, 16, 26], [11, 9, 14, 22], [12, 8, 12, 20], [14, 7, 11, 19], [15.5, 6.5, 10, 17], [16, 6, 9, 16], [24, 6.5, 9, 16], [25, 8, 11, 18], [25.5, 10, 14, 23]];
  M.pedrado = (p) => {
    if (!p || p.tmed < 1 || p.tmed > 26) return { nivel: 0, txt: 'sem infeção' };
    let r = M.MILLS[0]; M.MILLS.forEach((x) => { if (p.tmed >= x[0]) r = x; });
    const nivel = p.horas >= r[3] ? 3 : p.horas >= r[2] ? 2 : p.horas >= r[1] ? 1 : 0;
    return { nivel, txt: ['sem infeção', 'infeção ligeira', 'infeção moderada', 'infeção grave'][nivel], precisa: r[1] };
  };

  // ---------- míldio da videira: regra dos três 10 ----------
  // dias: [{data, tmed, chuva}]. Condições meteorológicas: ≥ 10 mm de chuva em 1 ou 2 dias e temperatura média ≥ 10 °C (os pâmpanos com ≥ 10 cm confirmam-se no campo).
  M.mildio310 = (dias) => dias.map((d, i) => { const ch = N(d.chuva) + (i > 0 ? N(dias[i - 1].chuva) : 0); return { data: d.data, chuva48: Math.round(ch * 10) / 10, tmed: d.tmed, favoravel: ch >= 10 && N(d.tmed) >= 10 }; });

  // ---------- oídio da videira: índice de Gubler-Thomas ----------
  // Por dia: horas seguidas entre 21 e 30 °C (70–85 °F). O índice começa com 3 dias seguidos com ≥ 6 h; depois +20 nos dias com ≥ 6 h,
  // −10 nos outros e −10 quando a temperatura chega a 35 °C (95 °F); fica entre 0 e 100. Antes de começar, um dia com < 6 h volta a 0.
  M.oidio = (horas) => {
    const porDia = {};
    horas.forEach((h) => { const d = dia(h.t); (porDia[d] = porDia[d] || []).push(h); });
    let indice = 0, seguidos = 0, ativo = false; const out = [];
    Object.keys(porDia).sort().forEach((d) => {
      let corr = 0, max = 0, quente = false;
      porDia[d].forEach((h) => { if (h.temp >= 21 && h.temp <= 30) { corr++; max = Math.max(max, corr); } else corr = 0; if (h.temp >= 35) quente = true; });
      const bom = max >= 6;
      if (!ativo) { seguidos = bom ? seguidos + 1 : 0; indice = bom ? Math.min(60, seguidos * 20) : 0; if (seguidos >= 3) ativo = true; }
      else { indice += bom ? 20 : -10; if (quente) indice -= 10; }
      indice = Math.max(0, Math.min(100, indice));
      out.push({ data: d, horas: max, indice, risco: indice >= 60 ? 'alto' : indice >= 40 ? 'moderado' : 'baixo' });
    });
    return out;
  };

  // ---------- geada e escaldão ----------
  M.avisosTemp = (horas) => {
    const porDia = {}; horas.forEach((h) => { const d = dia(h.t); const x = (porDia[d] = porDia[d] || { data: d, tmin: 99, tmax: -99, hGeada: 0 }); x.tmin = Math.min(x.tmin, h.temp); x.tmax = Math.max(x.tmax, h.temp); if (h.temp <= 0) x.hGeada++; });
    return Object.values(porDia).map((x) => ({ ...x, geada: x.tmin <= 0 ? 'geada' : x.tmin <= 2 ? 'risco de geada' : '', calor: x.tmax >= 35 ? 'escaldão' : x.tmax >= 32 ? 'calor' : '' }));
  };

  // ---------- balanço hídrico (FAO-56) ----------
  // Kc por cultura e mês (inicial, intermédio e final do quadro 12 do FAO-56; repouso no inverno).
  // Pomóideas sem enrelvamento: 0,50 / 0,90 / 0,70; prunóideas: 0,55 / 0,90 / 0,65; vinha para vinho: 0,30 / 0,70 / 0,45.
  const PERFIL = (ini, mid, fim) => [0, 0, ini * 0.6, ini, (ini + mid) / 2, mid, mid, mid, (mid + fim) / 2, fim, fim * 0.5, 0];
  M.KC_MES = {
    pomoideas: PERFIL(0.5, 0.9, 0.7),
    prunoideas: PERFIL(0.55, 0.9, 0.65),
    vinha: PERFIL(0.3, 0.7, 0.45),
    outra: PERFIL(0.5, 0.8, 0.6),
  };
  M.grupoKc = (cultura) => { const c = String(cultura || '').toLowerCase(); return /p[eê]r|ma[cç][ãa]|marmel/.test(c) ? 'pomoideas' : /ameix|p[eê]sseg|cerej|damasc|nectar|prun/.test(c) ? 'prunoideas' : /uva|vinh|videir/.test(c) ? 'vinha' : 'outra'; };
  M.kc = (cultura, data, kcFixo) => { const mes = Number(String(data).slice(5, 7)) - 1; const k = M.KC_MES[M.grupoKc(cultura)][mes]; return kcFixo && k > 0 ? Math.round(kcFixo * (k / Math.max(...M.KC_MES[M.grupoKc(cultura)])) * 100) / 100 : Math.round(k * 100) / 100; };
  // dias: [{data, et0, chuva}], rega: {data: mm}. Chuva efetiva = 80 % da chuva acima de 2 mm. Défice acumulado com teto na reserva útil (mm).
  M.balanco = (dias, cultura, rega, reserva, kcFixo) => {
    let def = 0; const R = reserva || 60;
    return dias.map((d) => {
      const kc = M.kc(cultura, d.data, kcFixo), etc = Math.round(N(d.et0) * kc * 100) / 100;
      const pe = N(d.chuva) > 2 ? Math.round(N(d.chuva) * 0.8 * 10) / 10 : 0, rg = N((rega || {})[d.data]);
      def = Math.min(R, Math.max(0, def + etc - pe - rg));
      return { data: d.data, et0: N(d.et0), kc, etc, chuva: N(d.chuva), pe, rega: rg, defice: Math.round(def * 10) / 10 };
    });
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = M; else raiz.AGMOD = M;
})(typeof window !== 'undefined' ? window : globalThis);
