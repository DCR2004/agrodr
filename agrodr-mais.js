// AgroDR — os menus do sistema anterior que faltavam:
//  Clima › Bioclimáticos e riscos (monitorização, horas e unidades de frio, graus-dia, bichado, pedrado, míldio, oídio, geada)
//  Rega › Balanço hídrico (ET0, Kc, ETc, chuva efetiva, rega aplicada, défice e sugestão)
//  Fertilização › Índice de vegetação (NDVI do Sentinel-2 por parcela, no Copernicus Browser)
//  Fitossanidade › Armadilhas (capturas por armadilha e praga, semana a semana, com limiares)
//  Atividades de Campo › Painel, mapa e Gantt
//  Custos › Distribuição de custos (por subparcela, entidade, trabalhador, equipamento, tipo de produto e operação)
//  Mão de Obra › Performance e receção de fruta (kg por hora e por trabalhador, colheitas, horas das máquinas)
(function (C) {
  const AG = window.AG, AGDR = window.AGDR, M = window.AGMOD;
  if (!AG || !AGDR || !C || !M) return;
  const { L, esc, N, ls, toast, ST } = AG;
  const render = () => AG.render(), box = AGDR.box, I = (k, s) => (AGDR.ICON ? AGDR.ICON(k, s || 20) : '');
  const nf = (v, d) => (v == null || !Number.isFinite(Number(v)) ? '—' : INTL.loc(Number(v), 0, d == null ? 1 : d));
  const eur = (v) => AG.eur(v), dt = (d) => INTL.data(String(d || '').slice(0, 10));
  const hoje = () => AG.hoje(), addD = (d, n) => C.addDays(d, n);
  const VIEWS = AG.VIEWS;
  const NOVAS = [['bioclima', 'Bioclimáticos e riscos'], ['balanco', 'Balanço hídrico'], ['ndvi', 'Índice de vegetação (NDVI)'], ['armadilhas', 'Armadilhas'], ['atvpainel', 'Painel, mapa e Gantt'], ['distcustos', 'Distribuição de custos'], ['performance', 'Performance e receção de fruta']];
  NOVAS.forEach((v) => { if (!VIEWS.some((x) => x[0] === v[0])) VIEWS.push(v); });
  const coloca = (grupo, depois, v) => { const g = AGDR.MENU.find((x) => x[0] === grupo); if (g && !g[2].includes(v)) { const i = g[2].indexOf(depois); g[2].splice(i < 0 ? g[2].length : i + 1, 0, v); } };
  coloca('clima', 'clima', 'bioclima'); coloca('rega', 'rega', 'balanco'); coloca('fertilizacao', 'fertilizacao', 'ndvi'); coloca('fitossanidade', 'fitossanidade', 'armadilhas');
  coloca('atividades', 'atividades', 'atvpainel'); coloca('custos', 'rentabilidade', 'distcustos'); coloca('maodeobra', 'maodeobra', 'performance');
  Object.assign(AGDR.NOMES, Object.fromEntries(NOVAS));
  const fonte = (t, u) => '<a href="' + esc(u) + '" target="_blank" rel="noopener">' + esc(t) + '</a>';

  // ---------- gráficos simples (SVG) ----------
  // series: [{nome, cor, v: [números], tipo: 'barra'|'linha'}], rot: rótulos do eixo x
  function grafico(rot, series, o) {
    o = o || {}; const W = 720, H = o.h || 180, ml = 38, mr = 14, mb = 22, mt = 8, n = rot.length; if (!n) return '';
    // «soma»: as barras do mesmo ponto ficam umas em cima das outras (contagens por tipo), com o eixo em números inteiros
    const vals = o.soma ? rot.map((_, i) => series.reduce((t, s) => t + (s.v[i] || 0), 0)) : series.flatMap((s) => s.v.filter((x) => x != null)); const m0 = Math.max(o.max || 0, ...vals, 1), max = o.soma ? Math.ceil(m0 / 2) * 2 : m0, min = Math.min(0, ...vals);
    const y = (v) => mt + (H - mt - mb) * (1 - (v - min) / (max - min || 1)), bw = (W - ml - mr) / n;
    const x = (i) => ml + bw * i + bw / 2;
    let g = '<svg viewBox="0 0 ' + W + ' ' + H + '" class="graf" role="img" aria-label="' + esc(o.titulo || 'gráfico') + '">';
    [0, 0.5, 1].forEach((f) => { const v = min + (max - min) * f; g += '<line x1="' + ml + '" x2="' + W + '" y1="' + y(v) + '" y2="' + y(v) + '" stroke="#e3e9e5"/><text x="' + (ml - 4) + '" y="' + (y(v) + 4) + '" text-anchor="end" font-size="10" fill="#6b7a70">' + nf(v, max - min < 10 && !o.soma ? 1 : 0) + '</text>'; });
    if (o.linha != null) g += '<line x1="' + ml + '" x2="' + W + '" y1="' + y(o.linha) + '" y2="' + y(o.linha) + '" stroke="#e8590c" stroke-dasharray="4 3"/>';
    const barras = series.filter((s) => (s.tipo || 'barra') === 'barra'), nb = barras.length || 1;
    if (o.soma) { const ja = rot.map(() => 0), w = Math.min(56, bw * 0.7); barras.forEach((s) => s.v.forEach((v, i) => { if (!v) return; const a = ja[i], b = (ja[i] += v); g += '<rect x="' + (x(i) - w / 2) + '" y="' + y(b) + '" width="' + w + '" height="' + Math.max(0.5, y(a) - y(b) - 0.6) + '" fill="' + s.cor + '"><title>' + esc(rot[i] + ' · ' + s.nome + ': ' + nf(v, 0)) + '</title></rect>'; })); }
    else barras.forEach((s, k) => s.v.forEach((v, i) => { if (v == null || !v) return; const w = Math.max(1, bw * 0.8 / nb); const xx = ml + bw * i + bw * 0.1 + w * k; g += '<rect x="' + xx + '" y="' + Math.min(y(v), y(0)) + '" width="' + w + '" height="' + Math.abs(y(v) - y(0)) + '" fill="' + s.cor + '"><title>' + esc(rot[i] + ' · ' + s.nome + ': ' + nf(v)) + '</title></rect>'; }));
    series.filter((s) => s.tipo === 'linha').forEach((s) => { const pts = s.v.map((v, i) => (v == null ? null : x(i) + ',' + y(v))).filter(Boolean); g += '<polyline points="' + pts.join(' ') + '" fill="none" stroke="' + s.cor + '" stroke-width="2"/>'; });
    const passo = Math.ceil(n / 12); rot.forEach((r, i) => { if (i % passo === 0) g += '<text x="' + x(i) + '" y="' + (H - 6) + '" text-anchor="middle" font-size="10" fill="#6b7a70">' + esc(r) + '</text>'; });
    g += '</svg><div class="graf-leg">' + series.map((s) => '<span><i style="background:' + s.cor + '"></i>' + esc(s.nome) + '</span>').join('') + '</div>';
    return g;
  }
  AGDR.grafico = grafico;
  const rotDia = (d) => d.slice(8, 10) + '/' + d.slice(5, 7);

  // ---------- meteorologia (Open-Meteo): últimos 92 dias + 7 dias de previsão, e arquivo para trás ----------
  const MT = { a: false, erro: '' };
  async function meteo(forcar) {
    const c = AG.cfg(), m = AG.meteo && AG.meteo();
    const lat = N(c.lat) || (m && N(m.lat)), lon = N(c.lon) || (m && N(m.lon));
    if (!lat || !lon) { MT.erro = 'Indique as coordenadas da exploração em Definições › Unidade de produção.'; return null; }
    const g = ls.get('meteo_bio');
    if (!forcar && g && g.lat === lat && g.lon === lon && Date.now() - Date.parse(g.at) < 15 * 60e3) return g;
    if (MT.a || (!forcar && MT.falhou && Date.now() - MT.falhou < 5 * 60e3)) return g; // sem rede: não repete o pedido a cada vez que o ecrã é desenhado
    MT.a = true; if (forcar) render();
    try {
      const vars = 'temperature_2m,relative_humidity_2m,precipitation,wind_speed_10m,vapour_pressure_deficit,et0_fao_evapotranspiration,leaf_wetness_probability';
      const r = await fetch('https://api.open-meteo.com/v1/forecast?latitude=' + lat + '&longitude=' + lon + '&hourly=' + vars + '&daily=temperature_2m_max,temperature_2m_min,temperature_2m_mean,precipitation_sum,et0_fao_evapotranspiration,wind_speed_10m_max&past_days=92&forecast_days=7&timezone=' + encodeURIComponent(INTL.atual().fuso));
      if (!r.ok) throw new Error('Open-Meteo respondeu ' + r.status);
      const j = await r.json(), H = j.hourly || {}, D = j.daily || {};
      const o = { at: new Date().toISOString(), lat, lon,
        horas: (H.time || []).map((t, i) => ({ t, temp: H.temperature_2m[i], hum: H.relative_humidity_2m[i], chuva: H.precipitation[i], vento: H.wind_speed_10m[i], vpd: H.vapour_pressure_deficit ? H.vapour_pressure_deficit[i] : null, et0: H.et0_fao_evapotranspiration ? H.et0_fao_evapotranspiration[i] : null, folha: H.leaf_wetness_probability ? H.leaf_wetness_probability[i] : null })),
        dias: (D.time || []).map((t, i) => ({ data: t, tmax: D.temperature_2m_max[i], tmin: D.temperature_2m_min[i], tmed: D.temperature_2m_mean ? D.temperature_2m_mean[i] : (D.temperature_2m_max[i] + D.temperature_2m_min[i]) / 2, chuva: D.precipitation_sum[i], et0: D.et0_fao_evapotranspiration[i], vento: D.wind_speed_10m_max[i] })) };
      // arquivo desde 1 de outubro do ano anterior (frio, graus-dia e balanço do ano)
      const ini0 = (o.dias[0] || {}).data || hoje(), y = Number(hoje().slice(0, 4)), desde = (Number(hoje().slice(5, 7)) >= 10 ? y : y - 1) + '-10-01';
      if (desde < ini0) {
        try {
          const a = await (await fetch('https://archive-api.open-meteo.com/v1/archive?latitude=' + lat + '&longitude=' + lon + '&start_date=' + desde + '&end_date=' + addD(ini0, -1) + '&hourly=temperature_2m,relative_humidity_2m,precipitation&daily=temperature_2m_max,temperature_2m_min,temperature_2m_mean,precipitation_sum,et0_fao_evapotranspiration&timezone=' + encodeURIComponent(INTL.atual().fuso))).json();
          const AH = a.hourly || {}, AD = a.daily || {};
          o.horas = (AH.time || []).map((t, i) => ({ t, temp: AH.temperature_2m[i], hum: AH.relative_humidity_2m[i], chuva: AH.precipitation[i] })).concat(o.horas);
          o.dias = (AD.time || []).map((t, i) => ({ data: t, tmax: AD.temperature_2m_max[i], tmin: AD.temperature_2m_min[i], tmed: AD.temperature_2m_mean[i], chuva: AD.precipitation_sum[i], et0: AD.et0_fao_evapotranspiration[i] })).concat(o.dias);
        } catch (e) { o.parcial = true; }
      }
      o.horas = o.horas.filter((h) => h.temp != null); o.dias = o.dias.filter((d) => d.tmax != null);
      try { ls.set('meteo_bio', o); } catch (e) {}
      MT.a = false; MT.erro = ''; MT.falhou = 0; render(); return o;
    } catch (e) { console.warn('dados do tempo', e); MT.a = false; MT.falhou = Date.now(); MT.erro = 'Não foi possível obter os dados do tempo. Verifique a ligação à Internet e tente outra vez.'; render(); return g; }
  }
  const dadosTempo = () => { const g = ls.get('meteo_bio'); if (!g || Date.now() - Date.parse(g.at) > 3 * 3600e3) meteo(); return g; };
  AG.ACTS['bio-atualizar'] = () => meteo(true);
  const semTempo = (txt) => { const er = MT.erro && !MT.a; return box(er ? 'Sem dados do tempo' : 'A obter os dados do tempo…', '', '<p class="' + (er ? 'neg' : 'mut') + '">' + esc(er ? MT.erro : txt) + '</p>' + (er && MT.falhou ? '<button class="b p" data-act="bio-atualizar">Tentar outra vez</button>' : '')); };

  // ---------- Clima › Bioclimáticos e riscos ----------
  const BIO = { aba: 'monit', periodo: 30, base: 10, teto: 0, gdDesde: '', biofix: ls.get('biofix') || '' };
  AG.RENDER.bioclima = () => {
    const c = AG.cfg(), h = hoje(), g = dadosTempo();
    const t = 'Bioclimáticos e riscos', s = 'Monitorização do tempo, frio, graus-dia e modelos de risco de doenças e pragas';
    const ctl = '<button class="b" data-act="bio-atualizar">' + (MT.a ? 'A atualizar…' : 'Atualizar') + '</button>';
    if (!g) return { t, s, ctl, h: semTempo('Open-Meteo: últimos meses e próximos 7 dias para as coordenadas da exploração.') };
    const abas = [['monit', 'Monitorização'], ['frio', 'Frio e graus-dia'], ['riscos', 'Riscos de doenças e pragas'], ['avisos', 'Geada e calor']];
    let corpo = '';
    const passados = g.dias.filter((d) => d.data <= h), futuros = g.dias.filter((d) => d.data > h);
    if (BIO.aba === 'monit') {
      const ds = passados.slice(-BIO.periodo).concat(futuros);
      const hs = g.horas.filter((x) => x.t.slice(0, 10) >= (ds[0] || {}).data);
      const porDia = (f) => ds.map((d) => { const xs = hs.filter((x) => x.t.slice(0, 10) === d.data); return xs.length ? f(xs) : null; });
      corpo = '<div class="chips" style="margin-bottom:10px">' + [[7, '7 dias'], [30, '30 dias'], [92, '3 meses']].map(([v, tt]) => '<button class="chip ' + (BIO.periodo === v ? 'on' : '') + '" data-act="bio-per" data-v="' + v + '">' + tt + '</button>').join('') + '<span class="mut" style="font-size:13px">+ previsão dos próximos 7 dias</span></div>'
        + '<h3>Temperatura (°C)</h3>' + grafico(ds.map((d) => rotDia(d.data)), [{ nome: 'Máxima', cor: '#e8590c', tipo: 'linha', v: ds.map((d) => d.tmax) }, { nome: 'Média', cor: '#2f6b48', tipo: 'linha', v: ds.map((d) => d.tmed) }, { nome: 'Mínima', cor: '#1c7ed6', tipo: 'linha', v: ds.map((d) => d.tmin) }])
        + '<h3>Precipitação (mm) e evapotranspiração de referência ET0 (mm)</h3>' + grafico(ds.map((d) => rotDia(d.data)), [{ nome: 'Chuva', cor: '#1c7ed6', v: ds.map((d) => d.chuva) }, { nome: 'ET0', cor: '#d9b416', tipo: 'linha', v: ds.map((d) => d.et0) }])
        + '<h3>Humidade relativa média (%) e horas de folha molhada</h3>' + grafico(ds.map((d) => rotDia(d.data)), [{ nome: 'Horas molhadas', cor: '#74b816', v: porDia((xs) => xs.filter(M.molhada).length) }, { nome: 'Humidade média', cor: '#3b82a6', tipo: 'linha', v: porDia((xs) => xs.reduce((t2, x) => t2 + N(x.hum), 0) / xs.length) }])
        + '<h3>Vento máximo (km/h) e défice de pressão de vapor médio (kPa)</h3>' + grafico(ds.map((d) => rotDia(d.data)), [{ nome: 'Vento máx.', cor: '#8a9a8e', v: porDia((xs) => Math.max(...xs.map((x) => N(x.vento)))) }, { nome: 'VPD × 10', cor: '#7a2e63', tipo: 'linha', v: porDia((xs) => xs.some((x) => x.vpd != null) ? xs.reduce((t2, x) => t2 + N(x.vpd), 0) / xs.length * 10 : null) }]);
    } else if (BIO.aba === 'frio') {
      const y = Number(h.slice(0, 4)), novembro = (Number(h.slice(5, 7)) >= 11 ? y : y - 1) + '-11-01';
      const gdDesde = BIO.gdDesde || ((Number(h.slice(5, 7)) >= 3 ? y : y - 1) + '-03-01');
      const outubro = novembro.slice(0, 4) + '-10-01', fu = M.frioUtah(g.horas, outubro, h), hf = M.horasFrio(g.horas, novembro, h), uf = fu.total, gd = M.grausDia(passados, gdDesde, BIO.base, BIO.teto || null, h);
      corpo = '<div class="kpis">' + AG.kpi('Horas de frio (≤ 7,2 °C)', nf(hf, 0), 'desde ' + dt(novembro)) + AG.kpi('Unidades de frio (Utah)', nf(uf, 0), 'desde o início do repouso, ' + dt(fu.inicio)) + AG.kpi('Graus-dia', nf(gd, 0), 'base ' + BIO.base + ' °C desde ' + dt(gdDesde)) + '</div>'
        + '<h3>Calculadora de graus-dia</h3><div class="row" style="gap:10px;align-items:flex-end"><label class="lbl">Temperatura base (°C)<input id="bio-base" type="number" step="0.1" value="' + BIO.base + '" style="width:110px"></label><label class="lbl">Teto (°C, opcional)<input id="bio-teto" type="number" step="0.1" value="' + (BIO.teto || '') + '" style="width:110px"></label><label class="lbl">Desde<input id="bio-desde" type="date" value="' + gdDesde + '"></label></div>'
        + '<p class="mut" style="font-size:13px">Método da média diária com teto: ((máx. limitada ao teto + mín.) / 2) − base, nunca negativo. Base 10 °C serve para a maior parte das fruteiras e pragas; o bichado usa 10 °C e teto 31,1 °C.</p>'
        + '<h3>Frio acumulado por semana</h3>' + (() => { const sem = []; for (let d = novembro; d <= h; d = addD(d, 7)) sem.push(d); return grafico(sem.map((d) => rotDia(d)), [{ nome: 'Horas de frio', cor: '#1c7ed6', tipo: 'linha', v: sem.map((d) => M.horasFrio(g.horas, novembro, addD(d, 6))) }, { nome: 'Unidades de Utah', cor: '#2f6b48', tipo: 'linha', v: sem.map((d) => M.unidadesFrio(g.horas, outubro, addD(d, 6))) }]); })()
        + '<p class="mut" style="font-size:13px">Horas de frio: horas a 7,2 °C ou menos desde 1 de novembro. Unidades de Utah (Richardson et al., 1974): cada hora vale de −1 a 1 conforme a temperatura e contam a partir do dia em que o saldo negativo do outono foi máximo, como no ' + fonte('modelo descrito pela NC State', 'https://products.climate.ncsu.edu/ag/chill-models') + '. Em clima mediterrânico o modelo de Utah tende a subestimar o frio; compare com as necessidades da variedade.</p>';
    } else if (BIO.aba === 'riscos') {
      const culturas = [...new Set(L('sub').map((x) => M.grupoKc(x.cultura)))];
      const per = M.periodosMolhamento(g.horas.filter((x) => x.t.slice(0, 10) >= addD(h, -30)));
      const ped = per.map((p) => ({ ...p, r: M.pedrado(p) })).filter((p) => p.r.nivel > 0 || p.horas >= 6).reverse();
      const mild = M.mildio310(g.dias.filter((d) => d.data >= addD(h, -30))).filter((x) => x.favoravel).reverse();
      const oid = M.oidio(g.horas.filter((x) => x.t.slice(0, 10) >= addD(h, -45)));
      const biofix = BIO.biofix || primeiraCaptura(/bichado|cydia|carpocapsa/i);
      const bic = biofix ? M.bichado(passados, biofix) : null;
      const pill = (n) => ['<span class="pill ok">sem risco</span>', '<span class="pill av">ligeira</span>', '<span class="pill no">moderada</span>', '<span class="pill no">grave</span>'][n];
      const mes = (d) => Number(String(d).slice(5, 7)), epoca = (d, a, b) => mes(d) >= a && mes(d) <= b;
      const fora = '<span class="pill" style="background:#eef1ef;color:#6b7a70">fora de época</span>';
      const repouso = [11, 12, 1, 2].includes(mes(h));
      corpo = '<p class="mut" style="margin-top:0">Modelos calculados com o tempo das coordenadas da exploração (Open-Meteo). São um apoio à decisão: confirme sempre no campo e com os avisos agrícolas da sua região.</p>'
        + (repouso ? '<div class="banner" style="margin:0 0 10px">As fruteiras e a vinha estão em repouso vegetativo: sem folhas nem rebentos não há infeções primárias. As tabelas mostram só se o tempo seria favorável; os riscos contam do abrolhamento em diante.</div>' : '')
        + (culturas.includes('pomoideas') || !culturas.length ? '<h3>Pedrado (pereira e macieira) · últimos 30 dias</h3><p class="mut" style="font-size:13px;margin-top:0">Períodos de molhamento (humidade ≥ 90 %, chuva ou folha molhada; juntam-se se secarem menos de 8 h) e a temperatura média comparados com a tabela de Mills revista para ascósporos (época de infeções primárias: março a julho). A tabela é da macieira; na pereira usa-se como referência.</p>' + (ped.length ? '<div class="scroll"><table class="stack"><thead><tr><th>Início</th><th>Fim</th><th class="n">Horas molhadas</th><th class="n">T média</th><th class="n">Chuva</th><th>Risco de infeção</th></tr></thead><tbody>' + ped.map((p) => '<tr><td class="d">' + dt(p.ini) + ' ' + p.ini.slice(11, 16) + '</td><td class="d">' + dt(p.fim) + ' ' + p.fim.slice(11, 16) + '</td><td class="n">' + p.horas + '</td><td class="n">' + nf(p.tmed) + ' °C</td><td class="n">' + nf(p.chuva) + ' mm</td><td>' + (epoca(p.ini, 3, 7) ? pill(p.r.nivel) : fora + ' <span class="mut" style="font-size:12px">(seria ' + ['sem risco', 'ligeira', 'moderada', 'grave'][p.r.nivel] + ')</span>') + (p.r.precisa ? ' <span class="mut" style="font-size:12px">(mín. ' + p.r.precisa + ' h)</span>' : '') + '</td></tr>').join('') + '</tbody></table></div>' : '<p class="mut">Sem períodos de molhamento relevantes.</p>') : '')
        + (culturas.includes('vinha') || !culturas.length ? '<h3>Míldio da videira · regra dos três 10</h3><p class="mut" style="font-size:13px;margin-top:0">Dias com ≥ 10 mm de chuva em 1 ou 2 dias e temperatura média ≥ 10 °C. Há risco de infeção primária se os pâmpanos já tiverem 10 cm.</p>' + (mild.length ? '<div class="chips">' + mild.map((x) => '<span class="chip"' + (epoca(x.data, 4, 8) ? '' : ' style="opacity:.6"') + '>' + dt(x.data) + ' · ' + nf(x.chuva48) + ' mm · ' + nf(x.tmed) + ' °C' + (epoca(x.data, 4, 8) ? '' : ' · fora de época') + '</span>').join('') + '</div>' : '<p class="mut">Sem dias favoráveis nos últimos 30 dias.</p>')
          + '<h3>Oídio da videira · índice de Gubler-Thomas</h3><p class="mut" style="font-size:13px;margin-top:0">Pontos por dia com 6 ou mais horas seguidas entre 21 e 30 °C; desce com dias frescos e com 35 °C. 0–30 baixo, 40–50 moderado, 60–100 alto.' + (epoca(h, 4, 9) ? '' : ' Fora do período vegetativo da videira o índice serve só de referência.') + '</p>' + grafico(oid.map((x) => rotDia(x.data)), [{ nome: 'Índice de risco', cor: '#7a2e63', v: oid.map((x) => x.indice) }], { max: 100, linha: 60 }) : '')
        + '<h3>Bichado (Cydia pomonella) · graus-dia desde o biofix</h3><div class="row" style="gap:10px;align-items:flex-end"><label class="lbl">Biofix (1.ª captura nas armadilhas)<input id="bio-biofix" type="date" value="' + esc(biofix || '') + '"></label>' + (bic ? '<div><b>' + nf(bic.gd, 0) + ' °C-dia</b> · ' + esc(bic.fase) + (bic.falta ? ' · faltam ' + nf(bic.falta, 0) + ' °C-dia para o início da eclosão' : '') + '</div>' : '<span class="mut">Indique o biofix ou registe as capturas nas observações de armadilhas.</span>') + '</div><p class="mut" style="font-size:13px">Limiares 10 °C e 31,1 °C; o início da eclosão dos ovos da 1.ª geração dá-se entre cerca de 139 e 167 °C-dia (250 a 300 °F-dia) depois do biofix.</p>';
    } else {
      const av = M.avisosTemp(g.horas.filter((x) => x.t.slice(0, 10) >= h));
      corpo = '<div class="scroll"><table class="stack"><thead><tr><th>Dia</th><th class="n">Mínima</th><th class="n">Máxima</th><th>Geada</th><th>Calor</th></tr></thead><tbody>' + av.map((x) => '<tr><td class="d">' + dt(x.data) + '</td><td class="n">' + nf(x.tmin) + ' °C</td><td class="n">' + nf(x.tmax) + ' °C</td><td>' + (x.geada ? '<span class="pill ' + (x.geada === 'geada' ? 'no' : 'av') + '">' + esc(x.geada) + (x.hGeada ? ' · ' + x.hGeada + ' h ≤ 0 °C' : '') + '</span>' : '') + '</td><td>' + (x.calor ? '<span class="pill ' + (x.calor === 'escaldão' ? 'no' : 'av') + '">' + esc(x.calor) + '</span>' : '') + '</td></tr>').join('') + '</tbody></table></div><p class="mut" style="font-size:13px">Geada: mínima ≤ 0 °C (risco ≤ 2 °C). Calor: máxima ≥ 32 °C; escaldão dos frutos ≥ 35 °C.</p>';
    }
    return { t, s, ctl, h: '<div class="card"><div class="chips" style="margin-bottom:12px">' + abas.map(([v, tt]) => '<button class="chip ' + (BIO.aba === v ? 'on' : '') + '" data-act="bio-aba" data-v="' + v + '">' + tt + '</button>').join('') + '</div>' + corpo
      + '<p class="mut" style="font-size:12px;margin-top:14px">Dados: ' + fonte('Open-Meteo', 'https://open-meteo.com/') + ' (modelos meteorológicos e ERA5), atualizados a ' + dt(g.at) + ' ' + g.at.slice(11, 16) + (g.parcial ? ' · arquivo incompleto' : '') + '. Modelos: ' + fonte('tabela de Mills revista (OMAFRA)', 'https://cropprotectionhub.omafra.gov.on.ca/supporting-information/apples/apple-notes/relationship-of-temperature-and-moisture-to-apple-scab-infection') + ', ' + fonte('índice de oídio de Gubler-Thomas (UC IPM)', 'https://ipm.ucanr.edu/DISEASE/DATABASE/grapepowderymildew.html') + ', ' + fonte('graus-dia do bichado (UC IPM)', 'https://ipm.ucanr.edu/agriculture/pear/codling-moth/') + ', ' + fonte('regra dos três 10 (Avisos Agrícolas dos Açores)', 'https://avisos.agricultura.azores.gov.pt/wp-content/uploads/2025/09/Metodologia-Doencas-Mildio-da-Videira_rev3.pdf') + '.</p></div>' };
  };
  const primeiraCaptura = (rx) => { const ano = hoje().slice(0, 4); const xs = L('atv').filter((a) => a.tipo === 'observacao' && String(a.data).slice(0, 4) === ano).flatMap((a) => (a.armadilhas || []).filter((l) => rx.test(l.praga || '') && N(l.leitura) > 0).map(() => a.data).concat(rx.test(a.praga || '') && N(a.capturas) > 0 ? [a.data] : [])).sort(); return xs[0] || ''; };
  AG.ACTS['bio-aba'] = (b) => { BIO.aba = b.dataset.v; render(); };
  AG.ACTS['bio-per'] = (b) => { BIO.periodo = Number(b.dataset.v); render(); };
  AG.ON.change.push((e) => {
    if (e.id === 'bio-base') { BIO.base = N(e.value); render(); return true; }
    if (e.id === 'bio-teto') { BIO.teto = N(e.value); render(); return true; }
    if (e.id === 'bio-desde') { BIO.gdDesde = e.value; render(); return true; }
    if (e.id === 'bio-biofix') { BIO.biofix = e.value; ls.set('biofix', e.value); render(); return true; }
    return false;
  });

  // ---------- Rega › Balanço hídrico ----------
  const BAL = { sub: '', reserva: 60 };
  const mmRega = (sub) => {
    const setores = Object.fromEntries(L('setor').map((x) => [x.id, x])), S = AG.S(), ix = { sub: Object.fromEntries(S.sub.map((x) => [x.id, x])) }, out = {};
    L('atv').filter((a) => a.tipo === 'rega' && (a.subs || []).includes(sub.id)).forEach((a) => {
      const m3 = C.m3Rega(a, setores);
      const w = (C.pesos(a.subs, ix).find(([s]) => s === sub.id) || [0, 0])[1];
      const mm = N(sub.area_ha) ? (m3 * w) / (N(sub.area_ha) * 10) : 0; out[a.data] = (out[a.data] || 0) + mm;
    });
    return out;
  };
  AG.RENDER.balanco = () => {
    const h = hoje(), g = dadosTempo(), subs = L('sub').filter((x) => !C.arquivado(x) && N(x.area_ha) > 0).sort((a, b) => String(a.nome || '').localeCompare(String(b.nome || ''), 'pt'));
    const t = 'Balanço hídrico', s = 'Necessidade de água de cada subparcela pelo método FAO-56 (ETc = Kc × ET0) com a chuva e a rega registadas';
    const ctl = '<button class="b" data-act="bio-atualizar">' + (MT.a ? 'A atualizar…' : 'Atualizar') + '</button>';
    if (!g) return { t, s, ctl, h: semTempo('') };
    if (!subs.length) return { t, s, ctl, h: AG.vazio('Sem subparcelas', 'Crie as subparcelas com a área e a cultura.') };
    const sub = subs.find((x) => x.id === BAL.sub) || subs[0];
    const ds = g.dias.filter((d) => d.data >= addD(h, -30));
    const b = M.balanco(ds, sub.cultura, mmRega(sub), BAL.reserva, N(sub.kc) || null);
    const hojeB = b.filter((x) => x.data <= h).pop() || {}, prev = b.filter((x) => x.data > h);
    const sug = prev.length ? Math.round((prev[prev.length - 1].defice) * 10) / 10 : hojeB.defice;
    const resumo = subs.map((x) => { const bb = M.balanco(ds, x.cultura, mmRega(x), BAL.reserva, N(x.kc) || null); const atual = bb.filter((y) => y.data <= h).pop() || {}; const fim = bb[bb.length - 1] || {}; return { x, atual, fim, m3: (fim.defice || 0) * N(x.area_ha) * 10 }; });
    return { t, s, ctl, h: '<div class="card"><div class="row" style="gap:10px;align-items:flex-end;margin-bottom:10px"><label class="lbl" style="min-width:240px">Subparcela<select id="bal-sub">' + subs.map((x) => '<option value="' + esc(x.id) + '"' + (x.id === sub.id ? ' selected' : '') + '>' + esc(x.nome + ' · ' + (x.cultura || '')) + '</option>').join('') + '</select></label><label class="lbl">Reserva útil do solo (mm)<input id="bal-res" type="number" value="' + BAL.reserva + '" style="width:120px"></label></div>'
      + '<div class="kpis">' + AG.kpi('Défice hoje', nf(hojeB.defice) + ' mm', 'água em falta no solo') + AG.kpi('Kc este mês', nf(hojeB.kc, 2), M.grupoKc(sub.cultura) === 'pomoideas' ? 'pomóideas' : M.grupoKc(sub.cultura) === 'prunoideas' ? 'prunóideas' : M.grupoKc(sub.cultura) === 'vinha' ? 'vinha' : 'cultura') + AG.kpi('ETc dos próximos 7 dias', nf(prev.reduce((t2, x) => t2 + x.etc, 0)) + ' mm', 'ET0 × Kc') + AG.kpi('Sugestão de rega', nf(sug) + ' mm', nf(sug * N(sub.area_ha) * 10, 0) + ' m³ nesta subparcela') + '</div>'
      + (N(hojeB.kc) === 0 ? '<div class="banner" style="margin:0 0 10px">Repouso vegetativo: neste mês o Kc é 0 e a cultura quase não gasta água. O balanço volta a contar com o abrolhamento.</div>' : '')
      + grafico(b.map((x) => rotDia(x.data)), [{ nome: 'ETc', cor: '#d9b416', v: b.map((x) => x.etc) }, { nome: 'Chuva efetiva', cor: '#1c7ed6', v: b.map((x) => x.pe) }, { nome: 'Rega', cor: '#2f9e44', v: b.map((x) => x.rega) }, { nome: 'Défice acumulado', cor: '#e8590c', tipo: 'linha', v: b.map((x) => x.defice) }])
      + '<h3>Todas as subparcelas</h3><div class="scroll"><table class="stack"><thead><tr><th>Subparcela</th><th>Cultura</th><th class="n">Kc</th><th class="n">Défice hoje (mm)</th><th class="n">Défice daqui a 7 dias (mm)</th><th class="n">Água a repor (m³)</th></tr></thead><tbody>' + resumo.map((r) => '<tr><td>' + esc(r.x.nome) + '</td><td>' + esc(r.x.cultura || '') + '</td><td class="n">' + nf(r.atual.kc, 2) + '</td><td class="n">' + nf(r.atual.defice) + '</td><td class="n">' + nf(r.fim.defice) + '</td><td class="n">' + nf(r.m3, 0) + '</td></tr>').join('') + '</tbody></table></div>'
      + '<div class="glossario mut"><b>O que quer dizer:</b><dl>'
      + '<dt>Kc (coeficiente cultural)</dt><dd>Número que diz quanta água a cultura gasta em comparação com uma relva de referência bem regada. Kc 1 = gasta o mesmo; Kc 0,5 = gasta metade. Muda com a fase da cultura: baixo no abrolhamento, máximo com a folhagem completa e o fruto a crescer, e desce depois da colheita.</dd>'
      + '<dt>ET0 (evapotranspiração de referência)</dt><dd>Água que a relva de referência perde num dia (mm), calculada a partir da temperatura, vento, humidade e radiação.</dd>'
      + '<dt>ETc (evapotranspiração da cultura)</dt><dd>Água que a sua cultura gasta: ETc = Kc × ET0. 1 mm = 10 m³ por hectare.</dd>'
      + '<dt>Chuva efetiva</dt><dd>Parte da chuva que fica de facto no solo para as raízes.</dd>'
      + '<dt>Défice</dt><dd>Água em falta no solo (mm) depois de somar a chuva efetiva e a rega e de tirar a ETc.</dd>'
      + '<dt>Reserva útil</dt><dd>Água que o solo consegue guardar ao alcance das raízes (mm). Acima dela, a água a mais perde-se.</dd></dl></div>'
      + '<p class="mut" style="font-size:12px">Chuva efetiva: 80 % da chuva acima de 2 mm. Kc por mês a partir dos valores inicial, intermédio e final do ' + fonte('FAO-56 (Allen et al., 1998)', 'https://www.fao.org/4/x0490e/x0490e0b.htm') + ' (pomóideas 0,50 / 0,90 / 0,70; prunóideas 0,55 / 0,90 / 0,65; vinha 0,30 / 0,70 / 0,45) e repouso no inverno; um Kc indicado na subparcela tem prioridade. A rega vem dos registos de rega (m³ ou horas × caudal do setor). ET0 e chuva: ' + fonte('Open-Meteo', 'https://open-meteo.com/') + '.</p></div>' };
  };
  AG.ON.change.push((e) => { if (e.id === 'bal-sub') { BAL.sub = e.value; render(); return true; } if (e.id === 'bal-res') { BAL.reserva = Math.max(10, N(e.value)); render(); return true; } return false; });

  // ---------- Fertilização › Índice de vegetação (NDVI) ----------
  const centro = (geo) => { const r = AGDR.coords && AGDR.coords(geo); if (!r || !r[0] || !r[0].length) return null; const p = r[0]; return [p.reduce((t2, x) => t2 + x[0], 0) / p.length, p.reduce((t2, x) => t2 + x[1], 0) / p.length]; };
  const copernicus = (lat, lon) => 'https://browser.dataspace.copernicus.eu/?zoom=16&lat=' + lat.toFixed(5) + '&lng=' + lon.toFixed(5) + '&themeId=DEFAULT-THEME&datasetId=S2_L2A_CDAS&layerId=3_NDVI';
  AG.RENDER.ndvi = () => {
    const c = AG.cfg(), todas = L('parc').slice().sort((a, b) => String(a.nome).localeCompare(String(b.nome), 'pt'));
    const subsDe = (nome) => L('sub').filter((x) => x.parcela === nome && !C.arquivado(x));
    const cExp = N(c.lat) && N(c.lon) ? [N(c.lat), N(c.lon)] : null;
    const geral = cExp ? '<a class="b p" href="' + esc(copernicus(cExp[0], cExp[1])) + '" target="_blank" rel="noopener">' + 'NDVI da exploração</a>' : '';
    const leit = (p) => (Array.isArray(p.ndvi) ? p.ndvi.filter((x) => x && x.d && Number.isFinite(Number(x.v))).sort((a, b) => String(a.d).localeCompare(String(b.d))) : []);
    const comGeo = todas.filter((p) => centro(p.geo)).length;
    const ult = todas.map((p) => leit(p).pop()).filter(Boolean);
    const media = ult.length ? ult.reduce((t2, x) => t2 + Number(x.v), 0) / ult.length : null;
    const fracas = ult.filter((x) => Number(x.v) < 0.4).length;
    const kpis = '<div class="kpis">' + AG.kpi('Parcelas', String(todas.length), nf(todas.reduce((t2, p) => t2 + N(p.area_ha), 0), 2) + ' ha') + AG.kpi('Com limite no mapa', comGeo + ' de ' + todas.length, !todas.length ? 'sem parcelas' : comGeo < todas.length ? 'desenhe as que faltam' : 'todas prontas') + AG.kpi('NDVI médio', media == null ? '—' : nf(media, 2), media == null ? 'registe a primeira leitura' : ndviClasse(media).t) + AG.kpi('Parcelas com vigor baixo', ult.length ? String(fracas) : '—', 'NDVI abaixo de 0,4 na última leitura', fracas ? 'neg' : '') + '</div>';
    const cartao = (p) => {
      const cc = centro(p.geo) || cExp, ls2 = leit(p), u = ls2[ls2.length - 1], ant = ls2[ls2.length - 2], cl = u ? ndviClasse(Number(u.v)) : null;
      const dif = u && ant ? Number(u.v) - Number(ant.v) : null;
      const sb = subsDe(p.nome), aberto = NDV.aberto === p.id;
      return '<article class="nd-c">' + '<div class="nd-forma">' + formaSvg(p.geo, cl ? cl.cor : '#dfe6e1') + '</div>'
        + '<div class="nd-corpo"><div class="nd-tit"><b>' + esc(p.nome) + '</b><span class="mut">' + nf(N(p.area_ha), 2) + ' ha</span></div>'
        + '<div class="nd-subs">' + (sb.length ? sb.map((x) => '<span class="tag">' + esc(x.nome) + (x.cultura ? ' · ' + esc(x.cultura) : '') + '</span>').join('') : '<span class="mut" style="font-size:12.5px">Sem subparcelas</span>') + '</div>'
        + '<div class="nd-val">' + (u ? '<span class="nd-badge" style="background:' + cl.cor + ';color:' + cl.tx + '">' + nf(Number(u.v), 2) + '</span><div><b>' + cl.t + '</b><div class="mut" style="font-size:12px">' + dt(u.d) + (dif != null ? ' · <span class="' + (dif < -0.05 ? 'neg' : dif > 0.05 ? 'pos' : '') + '">' + (dif > 0 ? '▲ +' : dif < 0 ? '▼ ' : '') + nf(dif, 2) + ' desde ' + dt(ant.d) + '</span>' : '') + '</div></div>' : '<span class="nd-badge vazio">—</span><div class="mut" style="font-size:12.5px">Ainda sem leituras registadas</div>') + '</div>'
        + (ls2.length > 1 ? linhaNdvi(ls2) : '')
        + (aberto ? '<div class="nd-form"><label class="lbl">Data da imagem<input type="date" id="nd-d" value="' + hoje() + '"></label><label class="lbl">NDVI médio<input type="number" id="nd-v" step="0.01" min="-1" max="1" inputmode="decimal" placeholder="ex.: 0,65"></label><button class="b p" data-act="ndvi-gravar" data-id="' + esc(p.id) + '">Guardar</button><button class="b" data-act="ndvi-reg" data-id="">Cancelar</button></div>' : '')
        + '<div class="nd-acoes">' + (cc ? '<a class="b s p" href="' + esc(copernicus(cc[0], cc[1])) + '" target="_blank" rel="noopener">Ver imagem NDVI</a>' : '') + (aberto ? '' : '<button class="b s" data-act="ndvi-reg" data-id="' + esc(p.id) + '">Registar leitura</button>') + (centro(p.geo) ? '' : '<button class="b s" data-act="edit" data-col="parc" data-id="' + esc(p.id) + '">Desenhar limite</button>') + (ls2.length ? '<button class="b s" data-act="ndvi-hist" data-id="' + esc(p.id) + '">Histórico (' + ls2.length + ')</button>' : '') + '</div>'
        + (NDV.hist === p.id && ls2.length ? '<table class="nd-hist"><tbody>' + ls2.slice().reverse().map((x, i) => '<tr><td>' + dt(x.d) + '</td><td class="n"><span class="nd-dot" style="background:' + ndviClasse(Number(x.v)).cor + '"></span>' + nf(Number(x.v), 2) + '</td><td class="n"><button class="b s ic" aria-label="Apagar leitura" data-act="ndvi-apagar" data-id="' + esc(p.id) + '" data-i="' + (ls2.length - 1 - i) + '">✕</button></td></tr>').join('') + '</tbody></table>' : '')
        + '</div></article>';
    };
    const escala = '<div class="nd-escala"><div class="nd-barra"></div><div class="nd-marcas">' + NDVI_CL.map((x) => '<span><i style="background:' + x.cor + '"></i>' + x.int + '<b>' + x.t + '</b></span>').join('') + '</div></div>';
    return { t: 'Índice de vegetação (NDVI)', s: 'Vigor das plantas em cada parcela, com as imagens do satélite Sentinel-2 (programa Copernicus)', ctl: geral,
      h: kpis + box('NDVI por parcela', 'Abra a imagem de satélite de cada parcela, leia o valor médio e registe-o para acompanhar a evolução', (todas.length ? escala + '<div class="nd-grid" data-pag-lista>' + todas.map(cartao).join('') + '</div>' : AG.vazio('Sem parcelas', 'Crie as parcelas em Definições › Unidade de produção e desenhe o limite no mapa.')))
        + box('Como ler o NDVI', '', '<ol class="nd-passos"><li><b>Ver imagem NDVI</b> abre o Copernicus Browser já na parcela e na camada NDVI.</li><li>No calendário dele, escolha a data mais recente <b>sem nuvens</b> (o Sentinel-2 passa a cada 2 a 5 dias, 10 m por píxel).</li><li>Leia o valor médio da parcela e use <b>Registar leitura</b> para guardar a evolução aqui.</li><li>Zonas com vigor mais baixo do que o resto apontam para falta de água, de nutrientes ou doença: confirme sempre no campo.</li></ol><p class="mut" style="font-size:12px">O NDVI vai de −1 a 1. Rocha, areia ou solo nu ficam perto de 0,1 ou menos; vegetação esparsa ou em senescência entre 0,2 e 0,5; vegetação densa entre 0,6 e 0,9. Fontes: ' + fonte('USGS — Landsat Normalized Difference Vegetation Index', 'https://www.usgs.gov/landsat-missions/landsat-normalized-difference-vegetation-index') + ' · ' + fonte('Copernicus Data Space Ecosystem — Browser', 'https://documentation.dataspace.copernicus.eu/Applications/Browser.html') + '. O Copernicus Browser é gratuito e pede uma conta do Copernicus Data Space Ecosystem.</p>') };
  };
  const NDV = { aberto: '', hist: '' };
  const NDVI_CL = [{ min: -1, int: '< 0,2', t: 'Solo nu ou água', cor: '#c8553d', tx: '#fff' }, { min: 0.2, int: '0,2 – 0,4', t: 'Vigor baixo', cor: '#e9b949', tx: '#3a2a00' }, { min: 0.4, int: '0,4 – 0,6', t: 'Vigor moderado', cor: '#8cc152', tx: '#173a12' }, { min: 0.6, int: '≥ 0,6', t: 'Vigor alto', cor: '#2f7d3a', tx: '#fff' }];
  const ndviClasse = (v) => NDVI_CL.filter((x) => v >= x.min).pop() || NDVI_CL[0];
  const formaSvg = (geo, cor) => {
    const r = AGDR.coords && AGDR.coords(geo);
    if (!r || !r[0] || r[0].length < 3) return '<svg viewBox="0 0 100 100" width="84" height="84" aria-hidden="true"><rect x="8" y="8" width="84" height="84" rx="10" fill="none" stroke="#c9d3cc" stroke-dasharray="5 4"/><text x="50" y="55" text-anchor="middle" font-size="11" fill="#8a9a8e">sem limite</text></svg>';
    const pts = r.flat(), la = pts.map((p) => p[0]), lo = pts.map((p) => p[1]);
    const mnA = Math.min(...la), mxA = Math.max(...la), mnO = Math.min(...lo), mxO = Math.max(...lo);
    const k = Math.cos(((mnA + mxA) / 2) * Math.PI / 180), w = (mxO - mnO) * k || 1e-9, h = (mxA - mnA) || 1e-9, s = 84 / Math.max(w, h);
    const ox = 8 + (84 - w * s) / 2, oy = 8 + (84 - h * s) / 2;
    return '<svg viewBox="0 0 100 100" width="84" height="84" aria-hidden="true">' + r.map((anel) => '<polygon points="' + anel.map((p) => (ox + (p[1] - mnO) * k * s).toFixed(1) + ',' + (oy + (mxA - p[0]) * s).toFixed(1)).join(' ') + '" fill="' + cor + '" fill-opacity=".85" stroke="#2f6b48" stroke-width="1.5" stroke-linejoin="round"/>').join('') + '</svg>';
  };
  const linhaNdvi = (ls2) => {
    const xs = ls2.slice(-12), W = 220, H = 40, v = xs.map((x) => Number(x.v)), mn = Math.min(0, ...v), mx = Math.max(1, ...v);
    const px = (i) => (xs.length === 1 ? W / 2 : 4 + (i * (W - 8)) / (xs.length - 1)), py = (y) => H - 4 - ((y - mn) / (mx - mn)) * (H - 8);
    return '<svg class="nd-linha" viewBox="0 0 ' + W + ' ' + H + '" width="100%" height="' + H + '" role="img" aria-label="Evolução do NDVI"><line x1="0" x2="' + W + '" y1="' + py(0.4).toFixed(1) + '" y2="' + py(0.4).toFixed(1) + '" stroke="#e9b949" stroke-dasharray="3 3"/><polyline fill="none" stroke="#2f7d3a" stroke-width="2" points="' + xs.map((x, i) => px(i).toFixed(1) + ',' + py(Number(x.v)).toFixed(1)).join(' ') + '"/>' + xs.map((x, i) => '<circle cx="' + px(i).toFixed(1) + '" cy="' + py(Number(x.v)).toFixed(1) + '" r="2.6" fill="' + ndviClasse(Number(x.v)).cor + '"><title>' + dt(x.d) + ': ' + nf(Number(x.v), 2) + '</title></circle>').join('') + '</svg>';
  };
  AG.ACTS['ndvi-reg'] = (b) => { NDV.aberto = b.dataset.id || ''; render(); if (NDV.aberto) setTimeout(() => { const e = document.getElementById('nd-v'); if (e) e.focus(); }, 30); };
  AG.ACTS['ndvi-hist'] = (b) => { NDV.hist = NDV.hist === b.dataset.id ? '' : b.dataset.id; render(); };
  AG.ACTS['ndvi-gravar'] = async (b) => {
    const p = ST.data.parc.get(b.dataset.id); if (!p) return;
    const d = (document.getElementById('nd-d') || {}).value, v = Number(String((document.getElementById('nd-v') || {}).value || '').replace(',', '.'));
    if (!d || !Number.isFinite(v) || v < -1 || v > 1 || String((document.getElementById('nd-v') || {}).value).trim() === '') { AG.toast('Indique a data e um valor de NDVI entre −1 e 1.'); return; }
    const ls2 = (Array.isArray(p.ndvi) ? p.ndvi : []).filter((x) => x.d !== d).concat([{ d, v: Math.round(v * 1000) / 1000 }]).sort((a, b2) => String(a.d).localeCompare(String(b2.d)));
    await AG.gravar('parc', { ...p, ndvi: ls2 }); NDV.aberto = ''; AG.toast('Leitura de NDVI guardada.'); render();
  };
  AG.ACTS['ndvi-apagar'] = async (b) => {
    const p = ST.data.parc.get(b.dataset.id); if (!p) return; const ls2 = (Array.isArray(p.ndvi) ? p.ndvi : []).filter((x) => x && x.d).sort((a, b2) => String(a.d).localeCompare(String(b2.d)));
    const i = Number(b.dataset.i); if (!ls2[i] || !(await AGDR.confirmar('Apagar a leitura de ' + dt(ls2[i].d) + '?'))) return; ls2.splice(i, 1); await AG.gravar('parc', { ...p, ndvi: ls2 }); render();
  };

  // ---------- Fitossanidade › Armadilhas ----------
  const ARM = { praga: '', limiar: ls.get('arm_limiar') || {} };
  const leiturasArm = (y, c) => L('atv').filter((a) => a.tipo === 'observacao' && C.inCamp(a.data, y, c)).flatMap((a) => {
    const subs = (a.subs || []).map((s) => (ST.data.sub.get(s) || {}).nome).filter(Boolean).join(', ');
    const ls2 = (a.armadilhas || []).map((l) => ({ data: a.data, arm: l.armadilha || '—', praga: l.praga || '—', n: N(l.leitura), tipo: l.tipo || 'Leitura', subs, id: a.id }));
    if (!ls2.length && (a.capturas !== '' && a.capturas != null) && a.praga) ls2.push({ data: a.data, arm: a.armadilha || 'Armadilha', praga: a.praga, n: N(a.capturas), tipo: 'Leitura', subs, id: a.id });
    return ls2;
  });
  AG.RENDER.armadilhas = (c) => {
    const y = AG.campanhaAtual(), xs = leiturasArm(y, c).sort((a, b) => String(a.data).localeCompare(String(b.data)));
    const pragas = [...new Set(xs.map((x) => x.praga))].sort();
    const pr = ARM.praga && pragas.includes(ARM.praga) ? ARM.praga : pragas[0] || '';
    const sel = xs.filter((x) => x.praga === pr && (x.tipo || 'Leitura') === 'Leitura');
    const semanas = [...new Set(sel.map((x) => semana(x.data)))].sort();
    const arms = [...new Set(sel.map((x) => x.arm))];
    const lim = N(ARM.limiar[pr]);
    const CORES = ['#2f6b48', '#d9b416', '#7a2e63', '#3b82a6', '#a15c00', '#8a9a8e', '#c06c84', '#5b4636'];
    const ult = arms.map((a) => { const l = sel.filter((x) => x.arm === a).pop(); return l; });
    return { t: 'Armadilhas', s: 'Capturas por armadilha e praga ' + C.label(y) + ' · registe as leituras nas observações (separador Pragas)', ctl: AG.campSelect() + ' <button class="b p" data-act="new-atv" data-tipo="observacao">+ Observação</button>',
      h: xs.length ? '<div class="card"><div class="row" style="gap:10px;align-items:flex-end;margin-bottom:10px"><label class="lbl" style="min-width:220px">Praga<select id="arm-praga">' + pragas.map((p) => '<option' + (p === pr ? ' selected' : '') + '>' + esc(p) + '</option>').join('') + '</select></label><label class="lbl">Limiar de intervenção (capturas por armadilha e semana)<input id="arm-lim" type="number" value="' + (lim || '') + '" style="width:120px"></label></div>'
        + '<div class="kpis">' + AG.kpi('Armadilhas', String(arms.length), pr) + AG.kpi('Capturas no período', nf(sel.reduce((t2, x) => t2 + x.n, 0), 0), C.nq(sel.length, 'leitura', 'leituras')) + AG.kpi('Última leitura', sel.length ? dt(sel[sel.length - 1].data) : '—', sel.length ? nf(sel[sel.length - 1].n, 0) + ' capturas' : '') + AG.kpi('Acima do limiar', lim ? String(ult.filter((l) => l && l.n >= lim).length) : '—', lim ? 'armadilhas na última leitura' : 'indique o limiar') + '</div>'
        + '<h3>Capturas por semana</h3>' + grafico(semanas, arms.slice(0, 8).map((a, i) => ({ nome: a, cor: CORES[i % CORES.length], v: semanas.map((w) => sel.filter((x) => x.arm === a && semana(x.data) === w).reduce((t2, x) => t2 + x.n, 0) || null) })), { linha: lim || null })
        + '<h3>Leituras</h3><div class="scroll"><table class="stack"><thead><tr><th>Data</th><th>Armadilha</th><th>Praga</th><th>Tipo</th><th>Subparcelas</th><th class="n">Capturas</th><th></th></tr></thead><tbody>' + xs.slice().reverse().slice(0, 300).map((x) => '<tr><td class="d">' + dt(x.data) + '</td><td>' + esc(x.arm) + '</td><td>' + esc(x.praga) + '</td><td>' + esc(x.tipo) + '</td><td>' + esc(x.subs) + '</td><td class="n">' + (lim && x.praga === pr && x.n >= lim ? '<b class="neg">' + nf(x.n, 0) + '</b>' : nf(x.n, 0)) + '</td><td class="n"><button class="b s" data-act="edit-atv" data-id="' + esc(x.id) + '">Abrir</button></td></tr>').join('') + '</tbody></table></div></div>'
        : AG.vazio('Sem leituras de armadilhas neste período', 'Numa observação, no separador Pragas, acrescente as armadilhas com a praga e as capturas. A primeira captura de bichado serve de biofix nos Bioclimáticos e riscos.') };
  };
  const semana = (d) => { const x = new Date(d + 'T12:00:00'); const j = new Date(x.getFullYear(), 0, 1); const w = Math.ceil(((x - j) / 864e5 + j.getDay() + 1) / 7); return x.getFullYear() + '-S' + String(w).padStart(2, '0'); };
  AG.ON.change.push((e) => { if (e.id === 'arm-praga') { ARM.praga = e.value; render(); return true; } if (e.id === 'arm-lim') { const pr = ($('#arm-praga') || {}).value; if (pr) { ARM.limiar[pr] = N(e.value); ls.set('arm_limiar', ARM.limiar); } render(); return true; } return false; });
  const $ = AG.$;

  // ---------- Atividades de Campo › Painel, mapa e Gantt ----------
  const AP = { aba: 'painel', tipo: '' };
  const leaflet = () => AGDR.carregarLeaflet(); // o mesmo carregador em todo o lado: desmonta os mapas que saem da página
  AG.RENDER.atvpainel = (c) => {
    const y = AG.campanhaAtual(), S = AG.S(), ix = { trab: Object.fromEntries(S.trab.map((x) => [x.id, x])), maq: Object.fromEntries(S.maq.map((x) => [x.id, x])), sub: Object.fromEntries(S.sub.map((x) => [x.id, x])) }, st = C.stock(S), cfg = AG.cfg();
    const atvs = S.atv.filter((a) => C.inCamp(a.data, y, c) && (!AP.tipo || a.tipo === AP.tipo));
    const TIPOS = C.TIPOS || {};
    const tipos = [...new Set(S.atv.filter((a) => C.inCamp(a.data, y, c)).map((a) => a.tipo))];
    const abas = '<div class="chips" style="margin-bottom:12px">' + [['painel', 'Painel'], ['mapa', 'Mapa'], ['gantt', 'Gantt']].map(([v, tt]) => '<button class="chip ' + (AP.aba === v ? 'on' : '') + '" data-act="ap-aba" data-v="' + v + '">' + tt + '</button>').join('') + '<select id="ap-tipo" style="max-width:240px"><option value="">Todos os tipos</option>' + tipos.map((t2) => '<option value="' + t2 + '"' + (t2 === AP.tipo ? ' selected' : '') + '>' + esc(TIPOS[t2] || t2) + '</option>').join('') + '</select></div>';
    const CORT = { pulverizacao: '#7a2e63', fertilizacao: '#d9b416', rega: '#1c7ed6', colheita: '#e8590c', operacao: '#2f6b48', tarefa: '#6b5b95', observacao: '#8a9a8e', analise: '#3b82a6', biologico: '#74b816' };
    let h = '';
    const [li, lf] = C.limites(y, S, hoje()), meses = [];
    for (let d = li.slice(0, 7); d <= lf.slice(0, 7) && meses.length < 120;) { meses.push(d); let [yy, mm] = d.split('-').map(Number); mm++; if (mm > 12) { mm = 1; yy++; } d = yy + '-' + String(mm).padStart(2, '0'); }
    if (AP.aba === 'painel') {
      const custo = (a) => { const r = C.custoAtv(a, ix, st, cfg); if (r.total) return r.total; return L('custo').filter((x) => x.atv === a.id).reduce((t2, x) => t2 + N(x.valor), 0); };
      const horas = atvs.reduce((t2, a) => t2 + (a.trab || []).reduce((u, l) => u + N(l.h), 0), 0);
      const porTipo = {}; atvs.forEach((a) => { const p = (porTipo[a.tipo || ''] = porTipo[a.tipo || ''] || { n: 0, h: 0 }); p.n++; p.h += (a.trab || []).reduce((u, l) => u + N(l.h), 0); });
      const porOp = {}; atvs.forEach((a) => { const k = a.operacao || C.tipoNome(a.tipo); porOp[k] = (porOp[k] || 0) + 1; });
      h = '<div class="kpis">' + AG.kpi('Atividades', String(atvs.length), C.label(y)) + AG.kpi('Horas de trabalho', nf(horas, 0), 'registadas nas atividades') + AG.kpi('Tipos', String(Object.keys(porTipo).length)) + AG.kpi('Última atividade', atvs.length ? dt(atvs.map((a) => a.data).sort().pop()) : '—') + '</div>'
        + '<h3>Atividades por mês</h3>' + grafico(meses.map((m) => m.slice(5) + '/' + m.slice(2, 4)), Object.keys(porTipo).map((t2) => ({ nome: C.tipoNome(t2), cor: CORT[t2] || '#5b4636', v: meses.map((m) => atvs.filter((a) => (a.tipo || '') === t2 && String(a.data).slice(0, 7) === m).length || null) })), { soma: 1, titulo: 'Atividades por mês' })
        + '<div class="grid2"><div><h3>Por tipo</h3><table><tbody>' + Object.entries(porTipo).sort((a, b) => b[1].n - a[1].n).map(([k, v]) => '<tr><td><i class="pt" style="background:' + (CORT[k] || '#5b4636') + '"></i> ' + esc(C.tipoNome(k)) + '</td><td class="n">' + v.n + '</td><td class="n">' + nf(v.h, 0) + ' h</td></tr>').join('') + '</tbody></table></div><div><h3>Operações mais frequentes</h3><table><tbody>' + Object.entries(porOp).sort((a, b) => b[1] - a[1]).slice(0, 10).map(([k, v]) => '<tr><td>' + esc(k) + '</td><td class="n">' + v + '</td></tr>').join('') + '</tbody></table></div></div>';
    } else if (AP.aba === 'mapa') {
      h = '<div id="ap-mapa" class="ap-mapa"></div><p class="mut" style="font-size:13px">Cor de cada parcela: dias desde a última atividade ' + (AP.tipo ? 'deste tipo ' : '') + 'nas suas subparcelas até ' + (y.ate && y.ate < hoje() ? dt(y.ate) : 'hoje') + ' (verde: até 7 dias; amarelo: até 30; vermelho: mais de 30; cinzento: nenhuma no período).</p>';
      const ref = y.ate && y.ate < hoje() ? y.ate : hoje();
      setTimeout(() => desenharMapa(atvs, ref), 30);
    } else {
      const subs = S.sub.filter((x) => !C.arquivado(x)).sort((a, b) => String(a.parcela).localeCompare(String(b.parcela), 'pt') || String(a.nome || '').localeCompare(String(b.nome || ''), 'pt'));
      const tarefas = (S.tarefa || []).filter((x) => x.data && C.inCamp(x.data, y, c));
      h = '<div class="scroll"><table class="gantt"><thead><tr><th>Subparcela</th>' + meses.map((m) => '<th>' + m.slice(5) + '/' + m.slice(2, 4) + '</th>').join('') + '</tr></thead><tbody>'
        + subs.map((sb) => '<tr><td><b>' + esc(sb.nome) + '</b><br><span class="mut" style="font-size:11px">' + esc([sb.parcela, sb.cultura].filter(Boolean).join(' · ')) + '</span></td>' + meses.map((m) => { const xs = atvs.filter((a) => (a.subs || []).includes(sb.id) && String(a.data).slice(0, 7) === m); const tf = tarefas.filter((t2) => (t2.subs || []).includes(sb.id) && String(t2.data).slice(0, 7) === m); return '<td>' + xs.slice(0, 12).map((a) => '<i class="pt" style="background:' + (CORT[a.tipo] || '#5b4636') + '" title="' + esc(AG.quandoTxt(a) + ' · ' + (a.operacao || TIPOS[a.tipo] || a.tipo)) + '"></i>').join('') + (xs.length > 12 ? '<small>+' + (xs.length - 12) + '</small>' : '') + tf.map((t2) => '<i class="pt tf" title="' + esc('Tarefa: ' + (t2.titulo || t2.desc || '') + ' · ' + dt(t2.data)) + '"></i>').join('') + '</td>'; }).join('') + '</tr>').join('')
        + '</tbody></table></div><div class="graf-leg">' + Object.entries(CORT).map(([k, cor]) => '<span><i style="background:' + cor + '"></i>' + esc(TIPOS[k] || k) + '</span>').join('') + '<span><i class="tf-l"></i>Tarefa planeada</span></div>';
    }
    return { t: 'Painel, mapa e Gantt', s: 'Atividades de campo ' + C.label(y) + ', por tipo, mês, parcela e subparcela', ctl: AG.campSelect(), h: '<div class="card">' + abas + h + '</div>' };
  };
  async function desenharMapa(atvs, ref) {
    const el = document.getElementById('ap-mapa'); if (!el) return;
    try { await leaflet(); } catch (e) { el.innerHTML = '<p class="mut" style="padding:20px">Não foi possível carregar o mapa.</p>'; return; }
    if (document.getElementById('ap-mapa') !== el || el._mapa) return;
    const m = window.L.map(el, { scrollWheelZoom: false }); el._mapa = m;
    window.L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(m);
    const grupo = window.L.featureGroup().addTo(m), h = ref || hoje();
    L('parc').forEach((p) => {
      const r = AGDR.coords(p.geo); if (!r) return;
      const subs = L('sub').filter((x) => x.parcela === p.nome).map((x) => x.id);
      const xs = atvs.filter((a) => (a.subs || []).some((s) => subs.includes(s))).sort((a, b) => String(b.data).localeCompare(String(a.data)));
      const dias = xs.length ? Math.round((Date.parse(h) - Date.parse(xs[0].data)) / 864e5) : null;
      const cor = dias == null ? '#adb5bd' : dias <= 7 ? '#2f9e44' : dias <= 30 ? '#f59f00' : '#e03131';
      window.L.polygon(r, { color: cor, weight: 2, fillOpacity: 0.35 }).addTo(grupo).bindPopup('<b>' + esc(p.nome) + '</b><br>' + (xs.length ? C.nq(xs.length, 'atividade', 'atividades') + ' · última a ' + dt(xs[0].data) + ' (' + esc(xs[0].operacao || xs[0].tipo) + ')' : 'Sem atividades no período') + '<br>' + xs.slice(0, 6).map((a) => esc(dt(a.data) + ' · ' + (a.operacao || a.tipo))).join('<br>'));
    });
    const c = AG.cfg();
    if (grupo.getLayers().length) m.fitBounds(grupo.getBounds(), { padding: [10, 10] }); else m.setView([N(c.lat) || 39.5, N(c.lon) || -8.5], N(c.lat) ? 14 : 7);
    setTimeout(() => { if (m._mapPane) m.invalidateSize(); }, 100);
  }
  AG.ACTS['ap-aba'] = (b) => { AP.aba = b.dataset.v; render(); };
  AG.ON.change.push((e) => { if (e.id === 'ap-tipo') { AP.tipo = e.value; render(); return true; } return false; });

  // ---------- Custos › Distribuição de custos ----------
  const DC = { aba: 'sub' };
  // Todas as linhas de custo do período, com quem/o quê: custos registados (incluindo os importados do sistema anterior) e custos das atividades do AgroDR.
  function linhasCusto(y, c) {
    const S = AG.S(), cfg = AG.cfg(), st = C.stock(S), out = [], ixc = C.index(S), on = C.ivaOn(cfg), com = (v, t) => (on ? C.comIva(v, t) : v);
    const tr = Object.fromEntries(S.trab.map((x) => [x.id, x])), mq = Object.fromEntries(S.maq.map((x) => [x.id, x])), pd = Object.fromEntries(S.prod.map((x) => [x.id, x]));
    (S.custo || []).filter((x) => C.inCamp(x.data, y, c)).forEach((x) => {
      const d = String(x.desc || ''), i = d.lastIndexOf(' · '), antes = i > 0 ? d.slice(0, i) : d, nome = i > 0 ? d.slice(i + 3) : '';
      const tipoProd = x.cat === 'Produtos' && antes.includes(' / ') ? antes.split(' / ')[0] : x.cat === 'Produtos' ? 'Outros produtos' : '';
      const operacao = x.cat === 'Produtos' && antes.includes(' / ') ? antes.split(' / ').slice(1).join(' / ') : antes;
      out.push({ cat: x.cat || 'Outros', valor: !on ? N(x.valor) : N(x.valor_iva) > 0 ? N(x.valor_iva) : C.comIva(x.valor, C.ivaCusto(x, cfg)), subs: x.subs || [], quem: x.cat === 'Mão de obra' ? x.fornecedor || nome : x.cat === 'Equipamentos' ? nome || x.fornecedor : '', entidade: x.cat === 'Serviços' || x.cat === 'Outros' || x.cat === 'Infraestrutura' ? x.fornecedor || nome : x.cat === 'Produtos' ? '' : '', produto: x.cat === 'Produtos' ? nome : '', tipoProd, operacao: operacao || x.cat });
    });
    (S.atv || []).filter((a) => C.inCamp(a.data, y, c) && !a.wc_custos).forEach((a) => {
      const op = a.operacao || (C.TIPOS || {})[a.tipo] || a.tipo, ch = N(cfg.custo_hora);
      (a.trab || []).forEach((l) => { const t2 = tr[l.t] || {}; out.push({ cat: 'Mão de obra', valor: com(C.valTrab(l, a, ixc, cfg), C.ivaTrabL(l, cfg)), subs: a.subs || [], quem: t2.nome || '?', operacao: op, horas: N(l.h) }); });
      (a.maq || []).forEach((l) => { const m = mq[l.m] || {}; out.push({ cat: 'Equipamentos', valor: com(C.valMaq(l, ixc, a), C.ivaMaqL(l, ixc, cfg)), subs: a.subs || [], quem: m.nome || '?', operacao: op, horas: N(l.h) }); });
      (a.prods || []).forEach((l) => { const p = pd[l.p] || {}; out.push({ cat: 'Produtos', valor: com(C.valProd(l, a, st, cfg), C.ivaProdL(l, ixc, cfg)), subs: a.subs || [], produto: p.nome || '?', tipoProd: p.tipo || 'Outros produtos', operacao: op }); });
      const sl = Array.isArray(a.serv) ? a.serv.filter((x) => N(x.custo)) : [];
      if (sl.length) sl.forEach((x) => out.push({ cat: 'Serviços', valor: com(N(x.custo), C.ivaServL(x, cfg)), subs: a.subs || [], entidade: (S.ent.find((e) => e.id === x.ent) || {}).nome || a.prestador || x.nome || 'Serviço', operacao: op }));
      else if (N(a.servico)) out.push({ cat: 'Serviços', valor: com(N(a.servico), C.vazio(a.iva_serv) ? C.taxaIva('iva_serv', cfg) : a.iva_serv), subs: a.subs || [], entidade: a.prestador || 'Serviço', operacao: op });
    });
    return out;
  }
  AGDR.linhasCusto = linhasCusto;
  AG.RENDER.distcustos = (c) => {
    const y = AG.campanhaAtual(), ls2 = linhasCusto(y, c), total = ls2.reduce((t2, x) => t2 + x.valor, 0);
    const abas = [['sub', 'Subparcela'], ['cat', 'Categoria'], ['entidade', 'Entidade'], ['trab', 'Trabalhador'], ['equip', 'Equipamento'], ['tipo', 'Tipo de produto'], ['produto', 'Produto'], ['operacao', 'Operação']];
    const S = AG.S(), ix = { sub: Object.fromEntries(S.sub.map((x) => [x.id, x])) };
    const agrupa = (f) => { const g = {}; ls2.forEach((x) => { const r = f(x); if (r == null) return; (Array.isArray(r) ? r : [[r, x.valor]]).forEach(([k, v]) => { if (!k) return; const o = (g[k] = g[k] || { v: 0, h: 0 }); o.v += v; o.h += N(x.horas); }); }); return Object.entries(g).map(([k, o]) => ({ k, ...o })).sort((a, b) => b.v - a.v); };
    const F = {
      sub: (x) => (x.subs.length ? C.pesos(x.subs, ix).map(([s, w]) => [(ix.sub[s] || {}).nome || s, x.valor * w]) : [['Custos gerais (sem subparcela)', x.valor]]),
      cat: (x) => x.cat, entidade: (x) => (x.cat === 'Serviços' || x.cat === 'Outros' || x.cat === 'Infraestrutura' ? x.entidade || 'Sem entidade' : null), trab: (x) => (x.cat === 'Mão de obra' ? x.quem || '?' : null), equip: (x) => (x.cat === 'Equipamentos' ? x.quem || '?' : null), tipo: (x) => (x.cat === 'Produtos' ? x.tipoProd || 'Outros produtos' : null), produto: (x) => (x.cat === 'Produtos' ? x.produto || '?' : null), operacao: (x) => x.operacao || x.cat,
    };
    // compras por fornecedor, para o separador Entidade
    const tC = C.taxasCompra(S, c), compras = DC.aba === 'entidade' ? Object.entries(L('compra').filter((x) => C.inCamp(x.data, y, c)).reduce((g, x) => { const k = x.fornecedor || 'Sem fornecedor'; g[k] = (g[k] || 0) + (C.ivaOn(c) ? C.comIva(x.valor, tC(x)) : N(x.valor)); return g; }, {})).sort((a, b) => b[1] - a[1]) : [];
    const rows = agrupa(F[DC.aba]).filter((r) => Math.abs(r.v) >= 0.005 || r.h), soma = rows.reduce((t2, r) => t2 + r.v, 0);
    const temH = rows.some((r) => r.h), am = (S.inv || []).reduce((t2, i) => { const v = C.amortizacao(i, y, c); return t2 + (C.ivaOn(c) ? C.comIva(v, C.ivaInv(i, c)) : v); }, 0);
    return { t: 'Distribuição de custos', s: 'Custos aplicados ' + C.label(y) + (C.ivaOn(c) ? ', com IVA' : ', sem IVA') + ', por subparcela, entidade, trabalhador, equipamento, produto e operação', ctl: AG.campSelect(),
      h: '<div class="kpis">' + AG.kpi('Custos aplicados', eur(total), C.nq(ls2.length, 'linha de custo', 'linhas de custo')) + ['Produtos', 'Mão de obra', 'Equipamentos', 'Serviços'].map((k) => AG.kpi(k, eur(ls2.filter((x) => x.cat === k).reduce((t2, x) => t2 + x.valor, 0)))).join('') + '</div>' + (am > 0.5 ? '<p class="mut">Não entra aqui a amortização dos investimentos (' + eur(am) + '), que conta em <a href="#rentabilidade">Custos e rentabilidade</a>.</p>' : '')
        + '<div class="card"><div class="chips" style="margin-bottom:12px">' + abas.map(([v, tt]) => '<button class="chip ' + (DC.aba === v ? 'on' : '') + '" data-act="dc-aba" data-v="' + v + '">' + tt + '</button>').join('') + '</div>'
        + (rows.length ? AG.barrasDiv(rows.slice(0, 15), (r) => r.v, (v) => eur(v), (r) => r.k) + '<div class="scroll"><table class="stack"><thead><tr><th>' + esc(abas.find((a) => a[0] === DC.aba)[1]) + '</th>' + (temH ? '<th class="n">Horas</th>' : '') + '<th class="n">Custo</th><th class="n">%</th></tr></thead><tbody>' + rows.map((r) => '<tr><td>' + esc(r.k) + '</td>' + (temH ? '<td class="n">' + nf(r.h, 1) + '</td>' : '') + '<td class="n">' + eur(r.v) + '</td><td class="n">' + nf(soma ? (r.v / soma) * 100 : 0, 1) + ' %</td></tr>').join('') + '</tbody></table></div>' : '<p class="mut">Sem custos neste separador.</p>')
        + (compras.length ? '<h3>Compras por fornecedor (entram no stock e no preço médio)</h3><table><tbody>' + compras.map(([k, v]) => '<tr><td>' + esc(k) + '</td><td class="n">' + eur(v) + '</td></tr>').join('') + '</tbody></table>' : '') + '</div>' };
  };
  AG.ACTS['dc-aba'] = (b) => { DC.aba = b.dataset.v; render(); };

  // ---------- Mão de Obra › Performance e receção de fruta ----------
  const PF = { aba: 'perf' };
  AG.RENDER.performance = (c) => {
    const y = AG.campanhaAtual(), S = AG.S();
    const tr = Object.fromEntries(S.trab.map((x) => [x.id, x])), mq = Object.fromEntries(S.maq.map((x) => [x.id, x])), sb = Object.fromEntries(S.sub.map((x) => [x.id, x]));
    const col = S.atv.filter((a) => a.tipo === 'colheita' && C.inCamp(a.data, y, c)).sort((a, b) => String(b.data).localeCompare(String(a.data)));
    const kg = col.reduce((t2, a) => t2 + N(a.kg), 0);
    const abas = [['perf', 'Performance na colheita'], ['trab', 'Performance do trabalho'], ['var', 'Produtividade por variedade'], ['rec', 'Receção de fruta'], ['maq', 'Máquinas: área, horas e custo']];
    let h = '';
    if (PF.aba === 'perf') {
      const porT = {};
      col.forEach((a) => { const hs = (a.trab || []).reduce((t2, l) => t2 + N(l.h), 0); (a.trab || []).forEach((l) => { const nm = (tr[l.t] || {}).nome || '?'; const o = (porT[nm] = porT[nm] || { h: 0, kg: 0, dias: new Set() }); o.h += N(l.h); o.kg += hs ? N(a.kg) * (N(l.h) / hs) : 0; o.dias.add(a.data); }); });
      const rows = Object.entries(porT).map(([k, o]) => ({ k, ...o, kgh: o.h ? o.kg / o.h : 0 })).sort((a, b) => b.kgh - a.kgh);
      const hTot = rows.reduce((t2, r) => t2 + r.h, 0), semH = col.filter((a) => !(a.trab || []).some((l) => N(l.h) > 0)).length; // uma colheita sem horas não pode entrar nos quilos por hora
      h = '<div class="kpis">' + AG.kpi('Fruta colhida', nf(kg / 1000, 1) + ' t', C.nq(col.length, 'colheita', 'colheitas')) + AG.kpi('Horas de colheita', nf(hTot, 0), C.nq(rows.length, 'pessoa', 'pessoas')) + AG.kpi('Rendimento médio', nf(hTot ? rows.reduce((t2, r) => t2 + r.kg, 0) / hTot : 0, 0) + ' kg/h', 'por pessoa' + (semH ? '<br><span>' + (semH === 1 ? '1 colheita sem horas não conta' : semH + ' colheitas sem horas não contam') + '</span>' : '')) + '</div>'
        + (rows.length ? AG.barrasDiv(rows.slice(0, 20), (r) => r.kgh, (v) => nf(v, 0) + ' kg/h', (r) => r.k) + '<div class="scroll"><table class="stack"><thead><tr><th>Trabalhador</th><th class="n">Dias</th><th class="n">Horas</th><th class="n">kg (repartidos pelas horas)</th><th class="n">kg/h</th></tr></thead><tbody>' + rows.map((r) => '<tr><td>' + esc(r.k) + '</td><td class="n">' + r.dias.size + '</td><td class="n">' + nf(r.h, 1) + '</td><td class="n">' + nf(r.kg, 0) + '</td><td class="n"><b>' + nf(r.kgh, 0) + '</b></td></tr>').join('') + '</tbody></table></div><p class="mut" style="font-size:13px">Os kg de cada colheita repartem-se pelas pessoas na proporção das horas registadas.</p>' : '<p class="mut">Registe as pessoas e as horas nas colheitas para ver o rendimento.</p>');
    } else if (PF.aba === 'trab') {
      // área trabalhada por hora em cada operação: a área das subparcelas da atividade repartida pelas horas de cada pessoa
      const ats = S.atv.filter((a) => C.inCamp(a.data, y, c) && (a.trab || []).length);
      const porT = {}, porO = {};
      ats.forEach((a) => { const area = N(a.area_trab) || (a.subs || []).reduce((t2, s) => t2 + N((sb[s] || {}).area_ha), 0), hs = (a.trab || []).reduce((t2, l) => t2 + N(l.h), 0), op = a.operacao || (C.TIPOS[a.tipo] || a.tipo);
        (a.trab || []).forEach((l) => { const nm = (tr[l.t] || {}).nome || '?', w = hs ? N(l.h) / hs : 0; const o = (porT[nm] = porT[nm] || { h: 0, ha: 0, n: 0, ops: {} }); o.h += N(l.h); o.ha += area * w; o.n++; const oo = (o.ops[op] = o.ops[op] || { h: 0, ha: 0 }); oo.h += N(l.h); oo.ha += area * w; const g = (porO[op] = porO[op] || { h: 0, ha: 0 }); g.h += N(l.h); g.ha += area * w; }); });
      const ops = Object.entries(porO).filter(([, g]) => g.ha > 0).sort((a, b) => b[1].h - a[1].h);
      const rows = Object.entries(porT).map(([k, o]) => ({ k, ...o })).sort((a, b) => b.h - a.h);
      const ind = (o, op) => { const g = porO[op], x = o.ops[op]; if (!g || !x || !x.h || !g.h || !g.ha) return ''; const r = (x.ha / x.h) / (g.ha / g.h); return '<span class="' + (r >= 1.1 ? 'pos' : r <= 0.9 ? 'neg' : '') + '">' + nf(r * 100, 0) + '%</span>'; };
      h = '<div class="kpis">' + AG.kpi('Horas de trabalho', nf(rows.reduce((t2, r) => t2 + r.h, 0), 0) + ' h', C.nq(rows.length, 'pessoa', 'pessoas')) + AG.kpi('Tarefas', String(ats.length)) + AG.kpi('Área trabalhada', nf(rows.reduce((t2, r) => t2 + r.ha, 0), 1) + ' ha', 'soma das tarefas') + AG.kpi('Operações comparáveis', String(ops.length), 'com área') + '</div>'
        + (rows.length ? '<p class="mut" style="font-size:13px">Rendimento de cada pessoa face à média da equipa na mesma operação (100% = média; verde acima de 110%, vermelho abaixo de 90%). A área de cada tarefa reparte-se pelas horas de cada pessoa.</p><div class="scroll"><table class="stack"><thead><tr><th>Trabalhador</th><th class="n">Tarefas</th><th class="n">Horas</th><th class="n">ha</th><th class="n">ha/h</th>' + ops.slice(0, 6).map(([op]) => '<th class="n">' + esc(op) + '</th>').join('') + '</tr></thead><tbody>' + rows.map((r) => '<tr><td><b>' + esc(r.k) + '</b></td><td class="n">' + r.n + '</td><td class="n">' + nf(r.h, 1) + '</td><td class="n">' + nf(r.ha, 2) + '</td><td class="n">' + (r.h ? nf(r.ha / r.h, 3) : '—') + '</td>' + ops.slice(0, 6).map(([op]) => '<td class="n">' + ind(r, op) + '</td>').join('') + '</tr>').join('') + '</tbody></table></div>'
          + (ops.length ? '<h3>Média por operação</h3><div class="scroll"><table class="stack"><thead><tr><th>Operação</th><th class="n">Horas</th><th class="n">ha</th><th class="n">h/ha</th><th class="n">ha/h</th></tr></thead><tbody>' + ops.map(([op, g]) => '<tr><td>' + esc(op) + '</td><td class="n">' + nf(g.h, 1) + '</td><td class="n">' + nf(g.ha, 2) + '</td><td class="n">' + nf(g.h / g.ha, 1) + '</td><td class="n">' + nf(g.ha / g.h, 3) + '</td></tr>').join('') + '</tbody></table></div>' : '')
          : '<p class="mut">Sem horas de mão de obra nas atividades do período.</p>');
    } else if (PF.aba === 'var') {
      const porV = {};
      S.sub.filter((s) => !C.arquivado(s)).forEach((s) => { const k = [s.cultura, s.variedade].filter(Boolean).join(' · ') || s.nome; const g = (porV[k] = porV[k] || { area: 0, kg: 0, subs: new Set(), col: 0 }); g.area += N(s.area_ha); g.subs.add(s.id); });
      col.forEach((a) => { const pes = C.pesos(a.subs, C.index(S)); pes.forEach(([s, w]) => { const x = sb[s]; if (!x) return; const k = [x.cultura, x.variedade].filter(Boolean).join(' · ') || x.nome; const g = porV[k]; if (g) { g.kg += N(a.kg) * w; g.col++; } }); });
      let custoSub = {}; try { const rpR = AG.relGerar('rentabilidade'); const sc = rpR.secoes.find((x2) => x2.cols && x2.cols.some((c3) => c3.h === 'Subparcela') && x2.cols.some((c3) => c3.h === 'Despesa')); if (sc) { const iS = sc.cols.findIndex((x2) => /^Subparcela/.test(x2.h)), iC = sc.cols.findIndex((x2) => /^(Despesa|Custo)$/.test(x2.h)), iR = sc.cols.findIndex((x2) => /^(Receita|Vendas)/.test(x2.h)); sc.rows.forEach((r) => { custoSub[r[iS]] = { c: iC >= 0 ? N(r[iC]) : 0, r: iR >= 0 ? N(r[iR]) : 0 }; }); } } catch (e) { custoSub = {}; }
      const rows = Object.entries(porV).map(([k, g]) => { let cu = 0, re = 0; g.subs.forEach((s) => { const v = custoSub[(sb[s] || {}).nome]; if (v) { cu += v.c; re += v.r; } }); return { k, ...g, cu, re }; }).filter((r) => r.area > 0).sort((a, b) => b.kg - a.kg);
      h = '<div class="kpis">' + AG.kpi('Fruta colhida', nf(kg / 1000, 1) + ' t') + AG.kpi('Variedades', String(rows.length)) + AG.kpi('Produtividade média', nf(rows.reduce((t2, r) => t2 + r.area, 0) ? kg / rows.reduce((t2, r) => t2 + r.area, 0) / 1000 : 0, 1) + ' t/ha') + '</div>'
        + (rows.length ? AG.barrasDiv(rows.filter((r) => r.kg > 0), (r) => r.kg / r.area / 1000, (v) => nf(v, 1) + ' t/ha', (r) => r.k) + '<div class="scroll"><table class="stack"><thead><tr><th>Cultura · variedade</th><th class="n">Subparcelas</th><th class="n">Área (ha)</th><th class="n">Colhido (kg)</th><th class="n">t/ha</th><th class="n">Receita</th><th class="n">Custo</th><th class="n">Resultado/ha</th></tr></thead><tbody>' + rows.map((r) => '<tr><td><b>' + esc(r.k) + '</b></td><td class="n">' + r.subs.size + '</td><td class="n">' + nf(r.area, 2) + '</td><td class="n">' + nf(r.kg, 0) + '</td><td class="n">' + nf(r.kg / r.area / 1000, 1) + '</td><td class="n">' + eur(r.re) + '</td><td class="n">' + eur(r.cu) + '</td><td class="n"><b class="' + (r.re - r.cu < 0 ? 'neg' : 'pos') + '">' + eur((r.re - r.cu) / r.area) + '</b></td></tr>').join('') + '</tbody></table></div><p class="mut" style="font-size:12.5px">Receita e custo vêm do relatório de lucros e prejuízos (por subparcela) no mesmo período.</p>' : '<p class="mut">Sem subparcelas com área.</p>');
    } else if (PF.aba === 'rec') {
      const porF = {}; col.forEach((a) => { const k = a.fruta || 'Fruta'; porF[k] = (porF[k] || 0) + N(a.kg); });
      h = '<div class="kpis">' + Object.entries(porF).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([k, v]) => AG.kpi(k, nf(v / 1000, 2) + ' t')).join('') + '</div>'
        + '<div class="scroll"><table class="stack"><thead><tr><th>Início e fim</th><th>Fruta</th><th>Subparcelas</th><th>Lote</th><th>Embalagens</th><th class="n">kg</th><th class="n">Desperdício</th><th></th></tr></thead><tbody>' + col.map((a) => '<tr><td class="d">' + AG.quando(a) + '</td><td>' + esc(a.fruta || '') + '</td><td>' + esc((a.subs || []).map((s) => (sb[s] || {}).nome).filter(Boolean).join(', ')) + '</td><td>' + esc(a.lote || '') + '</td><td>' + esc(a.embalagens || '') + '</td><td class="n">' + nf(N(a.kg), 0) + '</td><td class="n">' + esc(a.desperdicio || '') + '</td><td class="n"><button class="b s" data-act="edit-atv" data-id="' + esc(a.id) + '">Abrir</button></td></tr>').join('') + '</tbody></table></div>';
    } else {
      const porM = {}, ixOp = C.index(S).oper; S.atv.filter((a) => C.inCamp(a.data, y, c)).forEach((a) => { const area = N(a.area_trab) || (a.subs || []).reduce((t2, s) => t2 + N((sb[s] || {}).area_ha), 0), op = a.operacao || (C.TIPOS[a.tipo] || a.tipo); (a.maq || []).forEach((l) => { const nm = (mq[l.m] || {}).nome || '?'; const o = (porM[nm] = porM[nm] || { h: 0, n: 0, custo: 0, ha: 0, ops: {} }); const cu0 = C.valMaq(l, { maq: mq, oper: ixOp }, a), cu = C.ivaOn(c) ? C.comIva(cu0, C.ivaMaqL(l, { maq: mq }, c)) : cu0; o.h += N(l.h); o.n++; o.custo += cu; o.ha += area; const g = (o.ops[op] = o.ops[op] || { h: 0, c: 0, ha: 0 }); g.h += N(l.h); g.c += cu; g.ha += area; }); });
      const rows = Object.entries(porM).map(([k, o]) => ({ k, ...o })).sort((a, b) => b.h - a.h);
      h = rows.length ? AG.barrasDiv(rows, (r) => r.h, (v) => nf(v, 0) + ' h', (r) => r.k) + '<table class="stack"><thead><tr><th>Máquina ou alfaia</th><th class="n">Atividades</th><th class="n">Horas</th><th class="n">Área trabalhada (ha)</th><th class="n">ha/h</th><th class="n">Custo</th><th class="n">Custo/ha</th></tr></thead><tbody>' + rows.map((r) => '<tr><td><b>' + esc(r.k) + '</b></td><td class="n">' + r.n + '</td><td class="n">' + nf(r.h, 1) + '</td><td class="n">' + nf(r.ha, 2) + '</td><td class="n">' + (r.h ? nf(r.ha / r.h, 2) : '—') + '</td><td class="n">' + eur(r.custo) + '</td><td class="n">' + (r.ha ? eur(r.custo / r.ha) : '—') + '</td></tr>').join('') + '</tbody></table><h3>Custo por operação</h3><div class="scroll"><table class="stack"><thead><tr><th>Máquina</th><th>Operação</th><th class="n">Horas</th><th class="n">ha</th><th class="n">Custo</th><th class="n">Custo/ha</th></tr></thead><tbody>' + rows.flatMap((r) => Object.entries(r.ops).map(([op, g]) => '<tr><td>' + esc(r.k) + '</td><td>' + esc(op) + '</td><td class="n">' + nf(g.h, 1) + '</td><td class="n">' + nf(g.ha, 2) + '</td><td class="n">' + eur(g.c) + '</td><td class="n">' + (g.ha ? eur(g.c / g.ha) : '—') + '</td></tr>')).join('') + '</tbody></table></div>' : '<p class="mut">Sem horas de máquinas no período.</p>';
    }
    return { t: 'Performance e receção de fruta', s: 'Rendimento das pessoas na colheita e no trabalho, produtividade por variedade, fruta recebida e máquinas ' + C.label(y), ctl: AG.campSelect(), h: '<div class="card"><div class="chips" style="margin-bottom:12px">' + abas.map(([v, tt]) => '<button class="chip ' + (PF.aba === v ? 'on' : '') + '" data-act="pf-aba" data-v="' + v + '">' + tt + '</button>').join('') + '</div>' + h + '</div>' };
  };
  AG.ACTS['pf-aba'] = (b) => { PF.aba = b.dataset.v; render(); };
})(typeof C !== 'undefined' ? C : null);
