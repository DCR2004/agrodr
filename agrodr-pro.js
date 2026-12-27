// AgroDR — ordens de trabalho em modo quiosque: o encarregado cria a ordem (operação, subparcelas, equipa e máquinas);
// no campo, no telemóvel, carrega em Iniciar, Pausa, Retomar e Terminar. Cada toque guarda a hora e a localização (GPS).
// Ao terminar, a ordem passa a uma atividade com as horas reais de cada pessoa e máquina (descontadas as pausas).
(function () {
  const AG = window.AG, AGDR = window.AGDR; if (!AG || !AGDR) return;
  const { esc, L, N, toast, ST } = AG;
  const render = () => AG.render(), I = (k, s) => (AGDR.ICON ? AGDR.ICON(k, s || 20) : '');
  const hoje = () => AG.hoje();
  const nf = (v, d) => Number(v || 0).toLocaleString('pt-PT', { maximumFractionDigits: d == null ? 1 : d, minimumFractionDigits: d == null ? 0 : d });
  const hm = (h) => { const m = Math.round(N(h) * 60); return Math.floor(m / 60) + 'h' + String(m % 60).padStart(2, '0'); };
  const hora = (iso) => (iso ? new Date(iso).toLocaleTimeString('pt-PT', { hour: '2-digit', minute: '2-digit' }) : '');
  const OT = { novo: false, filtro: 'ativas', t: null };
  if (!AG.VIEWS.some((v) => v[0] === 'ordens')) AG.VIEWS.push(['ordens', 'Ordens de trabalho (quiosque)']);
  const g = AGDR.MENU.find((x) => x[0] === 'maodeobra'); if (g && !g[2].includes('ordens')) g[2].push('ordens');
  AGDR.NOMES.ordens = 'Ordens de trabalho (quiosque)';
  const ORD = () => (ST.data.ordem ? [...ST.data.ordem.values()] : []);
  // horas de trabalho e de pausa a partir dos toques (inicio, pausa, retoma, fim)
  const tempos = (o, agora) => {
    let trab = 0, pausa = 0, ini = null, pIni = null;
    (o.eventos || []).forEach((e) => { const t = Date.parse(e.em); if (e.t === 'inicio' || e.t === 'retoma') { if (pIni != null) { pausa += t - pIni; pIni = null; } ini = t; } else if (e.t === 'pausa' || e.t === 'fim') { if (ini != null) { trab += t - ini; ini = null; } if (e.t === 'pausa') pIni = t; } });
    const a = agora || Date.now(); if (ini != null) trab += a - ini; if (pIni != null) pausa += a - pIni;
    return { trab: trab / 3600e3, pausa: pausa / 3600e3 };
  };
  AGDR.otTempos = tempos;
  const local = () => new Promise((ok) => { if (!navigator.geolocation) return ok(null); navigator.geolocation.getCurrentPosition((p) => ok({ lat: Math.round(p.coords.latitude * 1e6) / 1e6, lon: Math.round(p.coords.longitude * 1e6) / 1e6, prec: Math.round(p.coords.accuracy) }), () => ok(null), { enableHighAccuracy: true, timeout: 8000, maximumAge: 60000 }); });
  const quem = () => { const p = AGDR.contaPerfil && AGDR.contaPerfil(); return p && (p.nome || p.apelido) ? [p.nome, p.apelido].filter(Boolean).join(' ') : ''; };
  const ESTADO = { planeada: ['Planeada', ''], em_curso: ['Em curso', 'ok'], pausa: ['Em pausa', 'warn'], terminada: ['Terminada', 'pos'] };
  const subsBox = (sel) => '<div class="subsel" data-ot="subs">' + L('sub').filter((s) => !C.arquivado(s)).sort((a, b) => a.nome.localeCompare(b.nome, 'pt')).map((s) => '<label><input type="checkbox" value="' + esc(s.id) + '"' + (sel.includes(s.id) ? ' checked' : '') + '> ' + esc(s.nome) + '</label>').join('') + '</div>';
  const lstBox = (col, k) => '<div class="subsel" data-ot="' + k + '">' + L(col).filter((x) => !C.arquivado(x) && x.ativo !== false).sort((a, b) => String(a.nome).localeCompare(String(b.nome), 'pt')).map((x) => '<label><input type="checkbox" value="' + esc(x.id) + '"> ' + esc(x.nome) + '</label>').join('') + '</div>';
  const formNova = () => '<div class="card ot-novo"><h2>Nova ordem de trabalho</h2><div class="ot-g">'
    + '<label class="lbl">Operação *<input id="ot-op" list="ot-ops" placeholder="ex.: Poda, Monda, Colheita"><datalist id="ot-ops">' + [...new Set(L('oper').map((x) => x.nome).concat(L('atv').map((a) => a.operacao)).filter(Boolean))].sort().map((x) => '<option value="' + esc(x) + '">').join('') + '</datalist></label>'
    + '<label class="lbl">Tipo de registo<select id="ot-tipo">' + Object.entries((typeof C !== 'undefined' && C.TIPOS) || { operacao: 'Operação cultural' }).filter(([k]) => !/contador|tanque|analise|plano_fert/.test(k)).map(([k, t]) => '<option value="' + k + '"' + (k === 'operacao' ? ' selected' : '') + '>' + esc(t) + '</option>').join('') + '</select></label>'
    + '<label class="lbl">Data<input id="ot-data" type="date" value="' + hoje() + '"></label>'
    + '<label class="lbl">Subparcelas' + subsBox([]) + '</label><label class="lbl">Equipa' + lstBox('trab', 'trab') + '</label><label class="lbl">Máquinas e alfaias' + lstBox('maq', 'maq') + '</label>'
    + '<label class="lbl ot-w">Instruções para a equipa<textarea id="ot-notas" rows="2" placeholder="o que fazer, cuidados, produto…"></textarea></label></div>'
    + '<div class="row" style="justify-content:flex-end;gap:8px;margin-top:10px"><button class="b" data-act="ot-novo">Cancelar</button><button class="b p" data-act="ot-criar">Criar ordem</button></div></div>';
  const cartao = (o) => {
    const t = tempos(o), [et, ec] = ESTADO[o.estado || 'planeada'] || ESTADO.planeada, ult = (o.eventos || []).slice(-1)[0];
    const subs = (o.subs || []).map((s) => (ST.data.sub.get(s) || {}).nome).filter(Boolean), eq = (o.trab || []).map((x) => (ST.data.trab.get(x) || {}).nome).filter(Boolean), mq = (o.maq || []).map((x) => (ST.data.maq.get(x) || {}).nome).filter(Boolean);
    const bt = (act, txt, cl) => '<button class="b ot-bt ' + (cl || '') + '" data-act="' + act + '" data-id="' + esc(o.id) + '">' + txt + '</button>';
    const acoes = o.estado === 'terminada' ? (o.atv_id ? '<button class="b s" data-act="edit-atv" data-id="' + esc(o.atv_id) + '">Ver a atividade ›</button>' : '')
      : o.estado === 'em_curso' ? bt('ot-pausa', '⏸ Pausa', 'warn') + bt('ot-fim', '■ Terminar', 'p') : o.estado === 'pausa' ? bt('ot-retoma', '▶ Retomar', 'p') + bt('ot-fim', '■ Terminar', '') : bt('ot-inicio', '▶ Iniciar', 'p');
    return '<article class="ot-c ' + (o.estado || 'planeada') + '"><div class="ot-cab"><div><b>' + esc(o.operacao || 'Ordem') + '</b><div class="mut" style="font-size:12.5px">' + esc(((typeof C !== 'undefined' && C.TIPOS[o.tipo]) || '') + ' · ' + (o.data || '').split('-').reverse().join('/')) + '</div></div><span class="pill ' + ec + '">' + et + '</span></div>'
      + '<div class="ot-tags">' + (subs.length ? subs.map((x) => '<span class="tag">' + esc(x) + '</span>').join('') : '<span class="mut" style="font-size:12.5px">Sem subparcelas</span>') + '</div>'
      + (eq.length || mq.length ? '<div class="ot-eq">' + (eq.length ? I('maodeobra', 16) + ' ' + esc(eq.join(', ')) : '') + (mq.length ? '<br>' + I('operacao', 16) + ' ' + esc(mq.join(', ')) : '') + '</div>' : '')
      + (o.notas ? '<div class="ot-notas">' + esc(o.notas) + '</div>' : '')
      + '<div class="ot-tempo"><div><span>Trabalho</span><b data-ot-trab="' + esc(o.id) + '">' + hm(t.trab) + '</b></div><div><span>Pausas</span><b>' + hm(t.pausa) + '</b></div><div><span>Último registo</span><b>' + (ult ? esc({ inicio: 'Início', pausa: 'Pausa', retoma: 'Retoma', fim: 'Fim' }[ult.t]) + ' ' + hora(ult.em) : '—') + '</b>' + (ult && ult.lat ? '<a class="mut" style="font-size:11.5px" target="_blank" rel="noopener" href="https://www.openstreetmap.org/?mlat=' + ult.lat + '&mlon=' + ult.lon + '#map=18/' + ult.lat + '/' + ult.lon + '">📍 ' + ult.lat.toFixed(5) + ', ' + ult.lon.toFixed(5) + '</a>' : '') + '</div></div>'
      + '<div class="ot-acoes">' + acoes + (o.estado !== 'terminada' ? '<button class="b s ic" data-act="ot-apagar" data-id="' + esc(o.id) + '" aria-label="Apagar ordem" title="Apagar ordem">✕</button>' : '') + '</div>'
      + ((o.eventos || []).length ? '<details class="ot-hist"><summary>Registos (' + o.eventos.length + ')</summary><table><tbody>' + o.eventos.map((e) => '<tr><td>' + esc({ inicio: 'Início', pausa: 'Pausa', retoma: 'Retoma', fim: 'Fim' }[e.t]) + '</td><td>' + esc(new Date(e.em).toLocaleString('pt-PT', { dateStyle: 'short', timeStyle: 'short' })) + '</td><td>' + esc(e.por || '') + '</td><td>' + (e.lat ? e.lat.toFixed(5) + ', ' + e.lon.toFixed(5) + (e.prec ? ' (±' + e.prec + ' m)' : '') : 'sem GPS') + '</td></tr>').join('') + '</tbody></table></details>' : '')
      + '</article>';
  };
  AG.RENDER.ordens = () => {
    const os = ORD().sort((a, b) => String(a.data || '').localeCompare(String(b.data || '')) || String(a.criado || '').localeCompare(String(b.criado || '')));
    const h0 = hoje(), ativas = os.filter((o) => o.estado !== 'terminada'), term = os.filter((o) => o.estado === 'terminada').reverse();
    const hojeT = term.filter((o) => (o.fim_em || '').slice(0, 10) === h0);
    const vis = OT.filtro === 'terminadas' ? term : ativas;
    clearInterval(OT.t); if (ativas.some((o) => o.estado === 'em_curso')) OT.t = setInterval(() => { if (location.hash !== '#ordens') { clearInterval(OT.t); return; } document.querySelectorAll('[data-ot-trab]').forEach((b) => { const o = ST.data.ordem.get(b.dataset.otTrab); if (o) b.textContent = hm(tempos(o).trab); }); }, 30000);
    return { t: 'Ordens de trabalho', s: 'Quiosque de campo: a equipa marca início, pausas e fim no telemóvel; as horas e a localização ficam registadas e passam à atividade', ctl: '<button class="b p" data-act="ot-novo">' + I('mais', 18) + 'Nova ordem</button>',
      h: '<div class="kpis">' + AG.kpi('Planeadas', String(ativas.filter((o) => (o.estado || 'planeada') === 'planeada').length)) + AG.kpi('Em curso', String(ativas.filter((o) => o.estado === 'em_curso' || o.estado === 'pausa').length), ativas.filter((o) => o.estado === 'pausa').length + ' em pausa') + AG.kpi('Terminadas hoje', String(hojeT.length)) + AG.kpi('Horas registadas hoje', hm(hojeT.reduce((t, o) => t + tempos(o).trab * Math.max(1, (o.trab || []).length), 0)), 'pessoas × horas') + '</div>'
        + (OT.novo ? formNova() : '')
        + '<div class="card"><div class="an-tabs">' + [['ativas', 'Por fazer e em curso', ativas.length], ['terminadas', 'Terminadas', term.length]].map(([k, t, n]) => '<button class="' + (OT.filtro === k ? 'on' : '') + '" data-act="ot-filtro" data-v="' + k + '">' + t + ' <span>' + n + '</span></button>').join('') + '</div>'
        + (vis.length ? '<div class="ot-grid" data-pag-lista>' + vis.map(cartao).join('') + '</div>' : AG.vazio(OT.filtro === 'terminadas' ? 'Sem ordens terminadas' : 'Sem ordens por fazer', 'Crie uma ordem com a operação, as subparcelas e a equipa. No campo, abra este menu no telemóvel e carregue em Iniciar.')) + '</div>' };
  };
  const evento = async (id, tipo, estado) => {
    const o = ST.data.ordem.get(id); if (!o) return null;
    const pos = await local();
    const ev = { t: tipo, em: new Date().toISOString(), por: quem(), ...(pos || {}) };
    const n = { ...o, eventos: (o.eventos || []).concat([ev]), estado };
    if (tipo === 'inicio' && !o.inicio_em) n.inicio_em = ev.em;
    if (tipo === 'fim') n.fim_em = ev.em;
    await AG.gravar('ordem', n); if (!pos) toast('Registado sem localização (autorize o GPS no navegador para guardar o local).');
    return ST.data.ordem.get(id) || n;
  };
  Object.assign(AG.ACTS, {
    'ot-novo': () => { OT.novo = !OT.novo; render(); if (OT.novo) setTimeout(() => { document.querySelectorAll('.ot-novo .subsel').forEach((b) => AGDR.msel && AGDR.msel.montar(b)); const e = document.getElementById('ot-op'); if (e) e.focus(); }, 30); },
    'ot-filtro': (b) => { OT.filtro = b.dataset.v; render(); },
    'ot-criar': async () => {
      const v = (id) => (document.getElementById(id) || {}).value || '', marc = (k) => [...document.querySelectorAll('.ot-novo [data-ot="' + k + '"] input:checked')].map((e) => e.value);
      if (!v('ot-op').trim()) { toast('Indique a operação.'); return; }
      await AG.gravar('ordem', { operacao: v('ot-op').trim(), tipo: v('ot-tipo') || 'operacao', data: v('ot-data') || hoje(), subs: marc('subs'), trab: marc('trab'), maq: marc('maq'), notas: v('ot-notas'), estado: 'planeada', eventos: [] });
      OT.novo = false; OT.filtro = 'ativas'; toast('Ordem de trabalho criada.'); render();
    },
    'ot-inicio': async (b) => { await evento(b.dataset.id, 'inicio', 'em_curso'); render(); },
    'ot-pausa': async (b) => { await evento(b.dataset.id, 'pausa', 'pausa'); render(); },
    'ot-retoma': async (b) => { await evento(b.dataset.id, 'retoma', 'em_curso'); render(); },
    'ot-fim': async (b) => {
      if (AGDR.confirmar && !(await AGDR.confirmar('Terminar a ordem?', 'As horas ficam registadas numa atividade de campo.'))) return;
      const o = await evento(b.dataset.id, 'fim', 'terminada'); if (!o) return;
      const t = tempos(o), h = Math.round(t.trab * 100) / 100, pos = (o.eventos || []).find((e) => e.lat);
      const atv = { tipo: o.tipo || 'operacao', operacao: o.operacao, data: (o.inicio_em || o.fim_em || '').slice(0, 10) || o.data, hora_ini: hora(o.inicio_em), subs: o.subs || [], trab: (o.trab || []).map((x) => ({ t: x, h })), maq: (o.maq || []).map((x) => ({ m: x, h })), prods: [], notas: [o.notas, 'Ordem de trabalho: ' + hm(t.trab) + ' de trabalho e ' + hm(t.pausa) + ' de pausas.'].filter(Boolean).join('\n'), ordem: o.id, ...(pos ? { geo_lat: pos.lat, geo_lon: pos.lon } : {}) };
      const idA = await AG.gravar('atv', atv); await AG.gravar('ordem', { ...ST.data.ordem.get(o.id), atv_id: idA });
      toast('Ordem terminada: ' + hm(t.trab) + ' registadas na atividade.'); render();
    },
    'ot-apagar': async (b) => { if (AGDR.confirmar && !(await AGDR.confirmar('Apagar a ordem?', 'Os registos de início e pausa desta ordem perdem-se.'))) return; await AG.apagar('ordem', b.dataset.id); render(); },
  });
})();
