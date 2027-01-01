// AgroDR · desenhar parcelas e subparcelas sobre a imagem de satélite, com as linhas, a bordadura e as manobras.
//  1. marcam-se os cantos no mapa, com troços direitos ou curvos; o comprimento de um troço também se escreve em metros;
//  2. as linhas aparecem logo; o sentido roda-se no símbolo do centro da parcela ou escreve-se em graus;
//  3. entrelinha, raio de viragem e bordadura no painel ao lado, com a área, o n.º de linhas e os quilómetros;
//  4. «Gerar manobras» desenha o percurso do trator, do início ao fim.
// As contas estão em linhas.js (global LP). O contorno fica em «geo» e as linhas em «linhas», no registo da parcela.
(function () {
  const AG = window.AG, AGDR = window.AGDR, LP = window.LP; if (!AG || !AGDR || !LP) return;
  const { esc, $, L, cfg, toast, N, fmt0, fmt1, fmt3 } = AG;
  const cj = (n, um, varios) => fmt0.format(n) + ' ' + (n === 1 ? um : varios);
  const km = (m) => (m >= 1000 ? AG.fmt2.format(m / 1000) + ' km' : fmt0.format(m) + ' m');
  const num = (v) => { const x = parseFloat(String(v == null ? '' : v).replace(/\s/g, '').replace(',', '.')); return Number.isFinite(x) ? x : null; };
  const pt = (v) => (v == null || v === '' ? '' : INTL.dec(Math.round(v * 100) / 100));
  AGDR.areaM2 = LP.areaM2;

  const OP = { larg: 4, raio: 3, bord: 1, soFim: false, sentido: 0, manobra: '', entre: false, ini: 0 };
  const DES = { m: null, pts: [], fechado: false, curvo: false, op: { ...OP }, linhas: true, mudou: false, mexeu: false, hist: [], cam: {}, R: null };

  // ---------- o que se mostra de um registo já guardado ----------
  const resumo = (R, o) => fmt3.format(R.ha) + ' ha, ' + cj(R.n, 'linha', 'linhas') + (o.bord ? (R.nMan != null ? ', ' : ' e ') + (o.soFim ? 'bordadura de ' + pt(o.bord * o.larg) + ' m no fim das linhas' : cj(o.bord, 'bordadura', 'bordaduras')) : '') + (R.nMan != null ? ' e ' + cj(R.nMan, 'manobra', 'manobras') : '');
  AGDR.linhasTxt = (o) => { const l = o && o.linhas; if (!l || !l.n) return ''; return cj(l.n, 'linha', 'linhas') + ' · ' + km(l.m) + ' · entrelinha ' + pt(l.larg) + ' m · sentido ' + fmt0.format(l.sentido) + '°' + (l.bord ? ' · bordadura ' + pt(l.bord * l.larg) + ' m' : '') + (l.nMan ? ' · ' + cj(l.nMan, 'manobra', 'manobras') : ''); };
  const contornoDe = (pts, fechado) => LP.contorno(pts, fechado);
  const etiqueta = (p, t, cl) => window.L.marker(p, { interactive: false, keyboard: false, icon: window.L.divIcon({ className: 'des-et ' + cl, html: '<span>' + t + '</span>', iconSize: [0, 0] }) });
  function desenharLinhas(g, R, fino) {
    const W = window.L; if (!R || !R.linhas) return;
    if (R.interior && R.interior.length && R.bordM) R.interior.forEach((r) => W.polygon(r, { color: '#fff', weight: 1, dashArray: '5 4', fill: false, interactive: false }).addTo(g));
    if (R.voltas && R.voltas.length) W.polyline(R.voltas, { color: '#ffd76a', weight: fino ? 1 : 1.5, interactive: false }).addTo(g);
    if (R.linhas.length) W.polyline(R.linhas, { color: '#d9ff8f', weight: fino ? 1 : 1.6, opacity: 0.95, interactive: false }).addTo(g);
    if (R.man && R.man.length) {
      if (R.o && R.o.entre) W.polyline(R.pas, { color: '#4cc9ff', weight: 1, dashArray: '2 5', interactive: false }).addTo(g);
      W.polyline(R.man.map((x) => x.p), { color: '#4cc9ff', weight: fino ? 1.4 : 2, interactive: false }).addTo(g);
      etiqueta(R.inicio, 'Início', 'ini').addTo(g); etiqueta(R.fim, 'Fim', 'fim').addTo(g);
    }
  }
  // linhas de uma subparcela guardada, no mapa do detalhe
  AGDR.linhasNoMapa = (o, m) => { const l = o && o.linhas, c = AGDR.coords(o.geo); if (!l || !l.n || !c) return; try { desenharLinhas(window.L.featureGroup().addTo(m), LP.gerar(semFecho(c[0]), l), true); } catch (e) { /* o mapa continua sem as linhas */ } };
  const semFecho = (r) => { const p = r.slice(); while (p.length > 3 && p[0][0] === p[p.length - 1][0] && p[0][1] === p[p.length - 1][1]) p.pop(); return p; };

  // ---------- formulário ----------
  const ic = (d) => '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>';
  const IC = { reto: ic('<path d="M4 20L20 4"/><circle cx="4" cy="20" r="1.6"/><circle cx="20" cy="4" r="1.6"/>'), curvo: ic('<path d="M4 20C4 9 20 15 20 4"/><circle cx="4" cy="20" r="1.6"/><circle cx="20" cy="4" r="1.6"/>'), cheio: ic('<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>') };
  const campo = (k, l, v, extra) => '<label>' + l + '<input type="text" inputmode="decimal" autocomplete="off" data-lp="' + k + '" value="' + esc(pt(v)) + '"' + (extra || '') + '></label>';
  function html(col, o) {
    const sub = col === 'sub';
    return '<div class="full des" data-col="' + col + '"><div class="des-cab"><span class="lbl2"><b>Limites e linhas no mapa</b> · <span id="des-dica"></span></span><button type="button" class="b s" data-act="des-cheio" aria-pressed="false">' + IC.cheio + ' <span>Ecrã inteiro</span></button></div>'
      + '<div class="des-proc"><input id="des-q" type="search" autocomplete="off" placeholder="Procurar a localização: localidade, morada ou coordenadas (ex.: Cadaval ou 39.243, -9.103)" aria-label="Procurar a localização no mapa"><button type="button" class="b s p" data-act="des-procurar">Procurar</button><button type="button" class="b s" data-act="des-aqui">A minha localização</button></div><div id="des-res" class="des-res" hidden></div>'
      + '<div class="des-bar"><div class="seg" role="group" aria-label="Forma do próximo troço"><button type="button" data-act="des-modo" data-v="">' + IC.reto + ' Reto</button><button type="button" data-act="des-modo" data-v="1">' + IC.curvo + ' Curvo</button></div>'
      + '<button type="button" class="b s" data-act="des-desfazer">Desfazer</button><button type="button" class="b s" data-act="des-fechar">Fechar contorno</button><button type="button" class="b s" data-act="des-limpar">Redesenhar</button>'
      + (sub && AGDR.satJanela ? '<button type="button" class="b s p" data-act="des-sat" title="Estima a entrelinha, o sentido, o n.º e o comprimento das linhas e a distância entre plantas a partir do ortofoto da DGT">Analisar imagem aérea</button>' : '')
      + '<label class="des-comp" hidden><span id="des-comp-l">Comprimento do último troço (m)</span><input id="des-comp" type="text" inputmode="decimal" autocomplete="off"></label></div>'
      + '<div class="des-g"><div class="des-m"><div id="des-mapa" class="des-mapa"></div><div id="des-info" class="des-info" role="status"></div></div>'
      + '<div class="des-p" aria-label="Linhas, bordadura e manobras"></div></div><input type="hidden" id="des-geo"><input type="hidden" id="des-lin"></div>';
  }
  function painel() {
    const p = $('.des-p'); if (!p) return; const o = DES.op, sub = DES.col === 'sub';
    p.innerHTML = '<label class="chk des-on"><input type="checkbox" class="tog" data-lp="linhas"' + (DES.linhas ? ' checked' : '') + '> <b>Linhas</b></label>'
      + '<div class="des-c"' + (DES.linhas ? '' : ' hidden') + '><div class="des-2">' + campo('larg', sub ? 'Entrelinha (m)' : 'Entre linhas (m)', o.larg) + campo('raio', 'Raio de viragem (m)', o.raio, ' title="O raio mínimo com que o trator dá a volta com a alfaia"') + '</div>'
      + '<div class="des-l"><span>Bordadura (n.º de passadas)</span><div class="des-pm"><button type="button" class="b s" data-act="lp-bord" data-d="-1" aria-label="Menos uma passada">−</button><output data-lp-v="bord"></output><button type="button" class="b s" data-act="lp-bord" data-d="1" aria-label="Mais uma passada">+</button><span class="mut" data-lp-v="bordM"></span></div></div>'
      + '<div class="seg" role="group" aria-label="Onde fica a bordadura"><button type="button" data-act="lp-onde" data-v="">A toda a volta</button><button type="button" data-act="lp-onde" data-v="1">Só no fim das linhas</button></div>'
      + '<div class="des-l"><span>Sentido das linhas (graus; 0 = norte-sul)</span><div class="des-ang"><input type="range" min="0" max="179" step="1" data-lp="sentidoR" aria-label="Sentido das linhas em graus"><input type="text" inputmode="decimal" autocomplete="off" data-lp="sentido" aria-label="Sentido das linhas em graus"></div></div>'
      + '<div class="des-bts"><button type="button" class="b s" data-act="lp-melhor" title="O sentido com menos linhas e menos manobras">Melhor sentido</button><button type="button" class="b s" data-act="lp-trocar" title="Roda as linhas 90 graus">Trocar sentido</button></div>'
      + '<table class="des-t"><tbody><tr><td>Área</td><td data-lp-v="ha"></td></tr><tr><td>Linhas</td><td data-lp-v="n"></td></tr><tr><td>Comprimento médio</td><td data-lp-v="medio"></td></tr><tr data-lp-se="man"><td>Manobras</td><td data-lp-v="man"></td></tr><tr data-lp-se="man"><td>Percurso total</td><td data-lp-v="perc"></td></tr></tbody></table>'
      + '<div class="des-av" data-lp-v="aviso" hidden></div>'
      + '<div class="des-bts"><button type="button" class="b s p" data-act="lp-manobras">Gerar manobras</button><span data-lp-se="man" class="des-bts"><button type="button" class="b s" data-act="lp-ini" title="Começar noutro canto">Trocar o início</button><button type="button" class="b s" data-act="lp-sem">Só linhas</button></span></div>'
      + (sub ? '<div class="des-bts"><button type="button" class="b s" data-act="lp-usar" data-lp-se="usar">Usar estes valores na ficha</button></div>' : '') + '</div>';
  }

  // ---------- desenho no mapa ----------
  const guarda = () => { DES.hist.push(JSON.stringify([DES.pts, DES.fechado, DES.op, DES.linhas])); if (DES.hist.length > 60) DES.hist.shift(); };
  const mexe = (f) => { guarda(); DES.mexeu = true; f(); atualizar(); };
  const redesenhar = (f) => { guarda(); DES.mudou = true; f(); atualizar(); };
  const gr = (g) => { const p = DES.cam[g]; if (p) p.clearLayers(); return p; };
  const contas = () => { const c = contornoDe(DES.pts, DES.fechado || DES.pts.length > 2); DES.c = c; DES.R = c.length > 2 ? LP.gerar(c, DES.op) : null; };
  // enquanto se desenha com o rato, mostra já como fica com o ponto onde o rato está
  const previsto = () => { if (DES.fechado || !DES.sobre || !DES.rato || DES.pts.length < 2) return null; const pts = DES.pts.concat([[...DES.rato, DES.curvo ? 1 : 0]]), c = contornoDe(pts, true); return { c, R: DES.linhas ? LP.gerar(c, DES.op) : null }; };
  let porFazer = 0;
  // enquanto se arrasta um ponto ou se roda, redesenha no máximo uma vez por imagem
  const jaVai = () => { if (porFazer) return; porFazer = requestAnimationFrame(() => { porFazer = 0; if (!vivo()) return; vetores(); valores(); }); };
  // o desenho pertence a uma janela: o que ficou por desenhar da anterior nunca pode escrever na ficha que se abriu a seguir
  const vivo = () => !!DES.el && DES.el === $('#des-mapa');
  function vetores() {
    const W = window.L, g = gr('v'); if (!g) return; contas(); const pv = previsto(), c = pv ? pv.c : DES.c, R = pv ? pv.R : DES.R;
    if (c.length > 2) W.polygon(c, { color: '#f5b400', weight: 2.5, fillColor: '#f5b400', fillOpacity: DES.linhas ? 0.12 : 0.25, interactive: false, dashArray: DES.fechado ? null : '7 5' }).addTo(g);
    else if (DES.pts.length === 2) W.polyline(c, { color: '#f5b400', weight: 2.5, interactive: false }).addTo(g);
    if (DES.linhas && R && !R.erro) desenharLinhas(g, R);
    if (DES.rot) { const e = DES.rot.getElement(); if (e) { e.querySelector('.des-rb').style.transform = 'rotate(' + DES.op.sentido + 'deg)'; e.querySelector('b').textContent = Math.round(DES.op.sentido) + '°'; } }
  }
  function marcas() {
    const W = window.L, g = gr('p'); if (!g) return; DES.rot = null;
    const icone = (cl, t) => W.divIcon({ className: 'des-pt ' + cl, html: '<i></i>', iconSize: [26, 26], iconAnchor: [13, 13] });
    DES.pts.forEach((p, i) => {
      const fim = !DES.fechado && !i && DES.pts.length > 2;
      const mk = W.marker([p[0], p[1]], { draggable: true, autoPan: true, icon: icone(fim ? 'fecha' : p[2] ? 'curvo' : '', ''), title: fim ? 'Tocar para fechar o contorno' : 'Arrastar para ajustar', alt: 'Ponto ' + (i + 1) }).addTo(g);
      mk.on('dragstart', () => { guarda(); DES.mudou = true; }).on('drag', () => { const q = mk.getLatLng(); DES.pts[i] = [q.lat, q.lng, p[2]]; jaVai(); }).on('dragend', atualizar);
      mk.on('click', () => { if (fim) fechar(); });
    });
    if (DES.fechado) {
      // pontos a meio de cada lado: arrastar um cria um canto novo
      if (DES.pts.length <= 60) DES.pts.forEach((p, i) => {
        const j = (i + 1) % DES.pts.length, q = DES.pts[j]; let meio = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
        if (q[2]) { const A = DES.c.findIndex((x) => x[0] === p[0] && x[1] === p[1]), B = j ? DES.c.findIndex((x) => x[0] === q[0] && x[1] === q[1]) : DES.c.length; if (A >= 0 && B > A) meio = DES.c[Math.floor((A + B) / 2)]; }
        const mk = W.marker(meio, { draggable: true, icon: icone('meio', ''), title: 'Arrastar para criar um canto', alt: 'Meio do lado ' + (i + 1) }).addTo(g); let k = -1;
        mk.on('dragstart', () => { guarda(); DES.mudou = true; k = i + 1; DES.pts.splice(k, 0, [...meio, q[2]]); }).on('drag', () => { const z = mk.getLatLng(); DES.pts[k] = [z.lat, z.lng, q[2]]; jaVai(); }).on('dragend', atualizar);
      });
      if (DES.linhas && DES.R && !DES.R.cruzado) rodar(g);
    }
  }
  // símbolo de rodar, no centro da parcela
  function rodar(g) {
    const W = window.L, n = DES.c.length, ct = W.polygon(DES.c).getBounds().getCenter(), P = LP.plano(DES.c), dentro = LP.dentro(DES.c.map(P.ir), P.ir([ct.lat, ct.lng]));
    const c = dentro || !DES.R.linhas.length ? [ct.lat, ct.lng] : (() => { const l = DES.R.linhas[Math.floor(DES.R.linhas.length / 2)]; return [(l[0][0] + l[1][0]) / 2, (l[0][1] + l[1][1]) / 2]; })();
    const mk = DES.rot = W.marker(c, { icon: W.divIcon({ className: 'des-rot', html: '<div class="des-rb" style="transform:rotate(' + DES.op.sentido + 'deg)"><i class="h a"></i><i class="h z"></i></div><b>' + Math.round(DES.op.sentido) + '°</b>', iconSize: [120, 120], iconAnchor: [60, 60] }), keyboard: false, zIndexOffset: 500 }).addTo(g);
    const el = mk.getElement(); if (!el || !n) return;
    el.title = 'Arrastar para rodar as linhas';
    W.DomEvent.disableClickPropagation(el);
    el.addEventListener('pointerdown', (e) => {
      if (!e.target.closest('.h,b')) return; e.preventDefault(); e.stopPropagation(); const r = el.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      const ang = (ev) => (Math.atan2(ev.clientX - cx, cy - ev.clientY) * 180) / Math.PI; let a0 = ang(e), s0 = DES.op.sentido, viu = false; const perto = Math.hypot(e.clientX - cx, e.clientY - cy) < 20;
      DES.m.dragging.disable(); try { el.setPointerCapture(e.pointerId); } catch (er) { /* sem captura continua a funcionar */ }
      const mv = (ev) => { if (perto && Math.hypot(ev.clientX - cx, ev.clientY - cy) < 24) { a0 = ang(ev); return; } if (!viu) { viu = true; guarda(); DES.mexeu = true; } DES.op.sentido = Math.round((((s0 + ang(ev) - a0) % 180) + 180) % 180) % 180; jaVai(); };
      const fim = () => { el.removeEventListener('pointermove', mv); el.removeEventListener('pointerup', fim); el.removeEventListener('pointercancel', fim); DES.m.dragging.enable(); if (viu) atualizar(); };
      el.addEventListener('pointermove', mv); el.addEventListener('pointerup', fim); el.addEventListener('pointercancel', fim);
    });
  }
  const fechar = () => { if (DES.pts.length < 3) { toast('Marque pelo menos 3 pontos para fechar o contorno.'); return; } redesenhar(() => { DES.fechado = true; DES.pts[0][2] = DES.curvo ? 1 : 0; }); };

  // ---------- valores no painel e no formulário ----------
  const colocar = (f, v) => { if (!f || String(f.value) === String(v)) return; f.value = v; f.dispatchEvent(new Event('input', { bubbles: true })); f.dispatchEvent(new Event('change', { bubbles: true })); };
  const daFicha = () => {
    const R = DES.R, fm = $('#fgen'); if (!R || R.erro || !R.n || !fm) return null;
    const d = num((fm.querySelector('[name="dist_linha"]') || {}).value), un = (fm.querySelector('[name="plantas_un"]') || {}).value, tot = d ? R.linhas.reduce((t, l) => t + Math.floor(LP.distGeo(l[0], l[1]) / d + 1e-6) + 1, 0) : null;
    return { n_linhas: R.n, comp_linha: Math.round(R.medio * 10) / 10, ...(tot ? { plantas: un === 'Plantas/ha' ? Math.round(tot / R.ha) : tot } : {}) };
  };
  const passarFicha = (tudo) => {
    const fm = $('#fgen'), v = daFicha(); if (!fm || !v) return 0; let falta = 0;
    Object.entries(v).forEach(([k, x]) => { const f = fm.querySelector('[name="' + k + '"]'); if (!f) return; const auto = f.value === '' || f.dataset.lpAuto === String(f.value); if (tudo || auto) { colocar(f, x); f.dataset.lpAuto = String(x); } else if (Number(f.value) !== x) falta++; });
    return falta;
  };
  function valores() {
    const R = DES.R, o = DES.op, fm = $('#fgen'), des = $('.des'); if (!des || !vivo()) return;
    const p = (k, t) => des.querySelectorAll('[data-lp-v="' + k + '"]').forEach((e) => { e.textContent = t; }), inp = (k, v) => { const e = des.querySelector('[data-lp="' + k + '"]'); if (e && e !== document.activeElement) e.value = v; };
    const n = DES.pts.length, ha = n > 2 ? LP.areaM2(DES.c) / 10000 : 0, inf = $('#des-info'), certo = R && !R.erro, man = !!(certo && DES.linhas && R.nMan != null);
    inp('larg', pt(o.larg)); inp('raio', pt(o.raio)); inp('sentido', INTL.dec(Math.round(o.sentido * 10) / 10)); inp('sentidoR', Math.round(o.sentido));
    p('bord', String(o.bord)); p('bordM', o.bord ? '= ' + pt(o.bord * o.larg) + ' m' : 'sem bordadura');
    p('ha', n > 2 ? fmt3.format(ha) + ' ha' : '—'); p('n', certo ? fmt0.format(R.n) + ' · ' + km(R.m) : '—'); p('medio', certo && R.n ? fmt0.format(R.medio) + ' m' : '—');
    p('man', man ? fmt0.format(R.nMan) : ''); p('perc', man ? km(R.percursoM) : '');
    des.querySelectorAll('[data-act="lp-onde"]').forEach((b) => { const on = (b.dataset.v === '1') === !!o.soFim; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
    des.querySelectorAll('[data-act="des-modo"]').forEach((b) => { const on = (b.dataset.v === '1') === DES.curvo; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
    des.querySelectorAll('[data-lp-se="man"]').forEach((e) => { e.hidden = !man; });
    const bm = des.querySelector('[data-act="lp-manobras"]'); if (bm) bm.textContent = man ? 'Mudar as manobras' : 'Gerar manobras';
    const bf = des.querySelector('[data-act="des-fechar"]'); if (bf) bf.hidden = DES.fechado || n < 3; const bd = des.querySelector('[data-act="des-desfazer"]'); if (bd) bd.disabled = !DES.hist.length; const bl = des.querySelector('[data-act="des-limpar"]'); if (bl) bl.disabled = !n;
    // avisos
    const av = des.querySelector('[data-lp-v="aviso"]');
    if (av) { let t = ''; if (R && R.erro) t = esc(R.erro); else if (man && R.fora) { const k = bordaCerta(); t = cj(R.fora, 'manobra sai', 'manobras saem') + ' da ' + (DES.col === 'sub' ? 'subparcela' : 'parcela') + ': o trator precisa de ' + fmt1.format(R.fundo) + ' m para dar a volta. ' + (k ? '<button type="button" class="b s" data-act="lp-bordK" data-k="' + k + '">Usar ' + cj(k, 'passada', 'passadas') + ' de bordadura</button>' : 'Aumente a bordadura ou diminua o raio.'); } av.innerHTML = t; av.hidden = !t; }
    const dica = $('#des-dica'); if (dica) dica.textContent = DES.fechado ? 'arraste os pontos para ajustar' + (DES.linhas ? ' e o símbolo do centro para rodar as linhas' : '') : 'marque os cantos da ' + (DES.col === 'sub' ? 'subparcela' : 'parcela') + ' e feche o contorno no primeiro ponto. No computador: S reto ou curvo, C fechar, U desfazer, ou escreva os metros do próximo troço';
    // comprimento do último troço, enquanto se desenha
    const lc = des.querySelector('.des-comp'), ic2 = $('#des-comp'); if (lc) { const novo = ic2.dataset.novo === '1'; lc.hidden = DES.fechado || (n < 2 && !novo); if (n > 1 && !novo && ic2 !== document.activeElement) ic2.value = pt(LP.distGeo(DES.pts[n - 2], DES.pts[n - 1])); $('#des-comp-l').textContent = novo ? 'Comprimento do próximo troço (m), na direção do rato' : DES.pts[n - 1] && DES.pts[n - 1][2] ? 'Distância entre os dois últimos pontos (m)' : 'Comprimento do último troço (m)'; }
    if (inf) inf.innerHTML = n > 2 ? (DES.linhas && certo ? '<b>' + esc(resumo(R, o)) + '</b>' : 'Área calculada: <b>' + fmt3.format(ha) + ' ha</b> (' + fmt0.format(ha * 10000) + ' m²)') + (DES.fechado ? '' : ' · toque no primeiro ponto para fechar') + (DES.linhas && certo && !DES.mexeu && !DES.guardadas ? ' · linhas de exemplo: indique a entrelinha' : '') : n ? 'Marque pelo menos 3 pontos (' + n + (n === 1 ? ' marcado).' : ' marcados).') : 'Toque no mapa para marcar o primeiro canto.';
    // formulário: área, contorno e linhas
    const g = $('#des-geo'), li = $('#des-lin'), bom = n > 2 && !(R && /cruza/.test(R.erro || ''));
    if (DES.mudou && g) { g.name = 'geo'; const arr = (x) => [Math.round(x[1] * 1e7) / 1e7, Math.round(x[0] * 1e7) / 1e7]; g.value = bom ? JSON.stringify({ type: 'Polygon', coordinates: [DES.c.concat([DES.c[0]]).map(arr)] }) : ''; const ar = fm && fm.querySelector('[name="area_ha"]'); if (ar && bom) ar.value = Math.round(ha * 10000) / 10000; }
    const usa = DES.linhas && certo && R.n && (DES.mexeu || DES.guardadas);
    if (li && (DES.mudou || DES.mexeu)) {
      li.name = 'des_linhas';
      li.value = usa ? JSON.stringify({ pts: DES.pts.map((x) => [Math.round(x[0] * 1e7) / 1e7, Math.round(x[1] * 1e7) / 1e7, x[2] ? 1 : 0]), larg: o.larg, raio: o.raio, bord: o.bord, soFim: !!o.soFim, sentido: Math.round(o.sentido * 10) / 10, manobra: o.manobra || '', entre: !!o.entre, ini: o.ini, n: R.n, m: Math.round(R.m), medio: Math.round(R.medio * 10) / 10, ...(R.nMan != null ? { nMan: R.nMan, percurso: Math.round(R.percursoM) } : {}) }) : '';
    }
    if (DES.col === 'sub' && fm) { const falta = usa && (DES.mudou || DES.mexeu) ? passarFicha(false) : 0; des.querySelectorAll('[data-lp-se="usar"]').forEach((e) => { e.hidden = !falta; }); }
  }
  // menor n.º de passadas de bordadura com que todas as manobras ficam dentro da parcela
  const bordaCerta = () => { for (let k = DES.op.bord + 1; k <= DES.op.bord + 6; k++) { const r = LP.gerar(DES.c, { ...DES.op, bord: k }); if (r.erro) return 0; if (!r.fora) return k; } return 0; };
  function atualizar() { if (!DES.m || !vivo()) return; if (DES.fechado) gr('r'); vetores(); marcas(); valores(); }

  async function iniciar(col, o) {
    const el = $('#des-mapa'); if (!el) return;
    // o desenho fica logo a seguir à área, para a área calculada se ver ao desenhar
    const fm = $('#fgen'), ar0 = $('#fgen [name="area_ha"]'), bl = el.closest('.des'); if (ar0 && bl) { const lb = ar0.closest('label'); if (lb && lb.nextSibling !== bl) lb.after(bl); }
    const ent = fm && fm.querySelector('[name="entrelinha"]'), l0 = o.linhas && o.linhas.larg ? o.linhas : null, r0 = AGDR.coords(o.geo), anel = r0 ? semFecho(r0[0]) : [];
    Object.assign(DES, { el, col, pts: anel.map((p) => [p[0], p[1], 0]), fechado: anel.length > 2, curvo: false, mudou: false, mexeu: false, hist: [], R: null, c: anel, sobre: false, rato: null, guardadas: !!l0, op: { ...OP } });
    if (l0) { Object.keys(OP).forEach((k) => { if (l0[k] != null) DES.op[k] = l0[k]; }); if (l0.pts && l0.pts.length > 2) { const c = contornoDe(l0.pts, true); if (Math.abs(LP.areaM2(c) - LP.areaM2(anel)) < 2 + LP.areaM2(anel) * 0.001 && LP.distGeo(c[0], anel[0]) < 1) DES.pts = l0.pts.map((p) => p.slice()); } }
    else if (ent && num(ent.value)) DES.op.larg = num(ent.value);
    // numa parcela já desenhada sem linhas, só aparecem quando se pedem
    DES.linhas = l0 ? true : !anel.length; painel(); valores();
    if (ent) ent.addEventListener('input', () => { const v = num(ent.value); if (v && v >= 0.3 && v !== DES.op.larg) { DES.op.larg = v; DES.mexeu = true; jaVai(); } });
    ['dist_linha', 'plantas_un'].forEach((k) => { const f = fm && fm.querySelector('[name="' + k + '"]'); if (f) f.addEventListener('change', () => { if (DES.linhas && (DES.mexeu || DES.mudou)) valores(); }); });
    try { await AGDR.carregarLeaflet(); } catch (e) { el.innerHTML = '<p class="mut" style="padding:20px">Não foi possível carregar o mapa.</p>'; return; }
    if (!$('#des-mapa') || $('#des-mapa') !== el) return;
    const W = window.L; if (DES.m) { try { DES.m.remove(); } catch (e) { /* o mapa anterior já não existe */ } }
    const m = DES.m = W.map(el, { scrollWheelZoom: true, doubleClickZoom: false });
    const osm = W.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 21, maxNativeZoom: 19, attribution: '© OpenStreetMap' });
    const sat = W.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', { maxZoom: 21, maxNativeZoom: 19, attribution: 'Imagens © Esri' });
    // ortofotos de 25 cm da Direção-Geral do Território (WMS público, CC BY 4.0), mais recentes e nítidos em Portugal continental
    const orto = W.tileLayer.wms('https://geo.dgterritorio.gov.pt/wms/ortos2025', { layers: 'Ortos2025-RGB', format: 'image/png', transparent: true, maxZoom: 21, attribution: 'Ortofotos 2025 © DGT (CC BY 4.0)' });
    sat.addTo(m); W.control.layers({ 'Satélite': sat, 'Ortofotos DGT (Portugal)': orto, 'Mapa': osm }, null, { position: 'topright' }).addTo(m); W.control.scale({ imperial: false }).addTo(m);
    const ref = W.featureGroup().addTo(m);
    L('parc').concat(L('sub')).forEach((x) => { if (x.id === o.id) return; const r = AGDR.coords(x.geo); if (r) W.polygon(r, { color: '#fff', weight: 1, dashArray: '4 3', fillOpacity: 0.05, interactive: false }).addTo(ref); });
    DES.cam = { v: W.featureGroup().addTo(m), p: W.featureGroup().addTo(m), r: W.featureGroup().addTo(m) };
    const c = cfg();
    if (DES.pts.length) m.fitBounds(W.latLngBounds(DES.c), { padding: [24, 24] });
    else if (ref.getLayers().length) m.fitBounds(ref.getBounds(), { padding: [10, 10] });
    else m.setView([N(c.lat) || 39.5, N(c.lon) || -8.5], N(c.lat) ? 16 : 7);
    m.on('click', (e) => { if (DES.fechado) return; redesenhar(() => { DES.sobre = false; DES.pts.push([e.latlng.lat, e.latlng.lng, DES.curvo ? 1 : 0]); }); if (DES.cam.r) DES.cam.r.clearLayers(); });
    // troço até ao rato, com os metros
    m.on('mousemove', (e) => { const g = DES.cam.r, q = [e.latlng.lat, e.latlng.lng]; g.clearLayers(); DES.sobre = true; DES.rato = q; const u = DES.pts[DES.pts.length - 1]; if (DES.fechado || !u) return; if (DES.pts.length > 1) jaVai(); W.polyline([[u[0], u[1]], q], { color: '#fff', weight: 1.5, dashArray: '4 5', interactive: false }).addTo(g); etiqueta(q, km2(LP.distGeo(u, q)), 'met').addTo(g); });
    m.on('mouseout', () => { DES.cam.r.clearLayers(); DES.sobre = false; if (!DES.fechado && DES.pts.length > 1) jaVai(); });
    atualizar(); setTimeout(() => { if (m._mapPane) m.invalidateSize(); }, 120); // a janela pode já ter sido fechada
  }
  const km2 = (m) => (m >= 1000 ? km(m) : fmt1.format(m) + ' m');

  // ---------- botões e campos ----------
  const A = AG.ACTS;
  A['des-modo'] = (b) => { DES.curvo = b.dataset.v === '1'; valores(); };
  A['des-desfazer'] = () => { const h = DES.hist.pop(); if (!h) return; const [p, f, o, l] = JSON.parse(h); const on = l !== DES.linhas; Object.assign(DES, { pts: p, fechado: f, op: o, linhas: l, mudou: true }); if (on) painel(); atualizar(); };
  A['des-fechar'] = fechar;
  A['des-limpar'] = () => { if (!DES.pts.length) return; redesenhar(() => { DES.pts = []; DES.fechado = false; DES.op.manobra = ''; }); };
  A['des-aqui'] = () => { if (!navigator.geolocation || !DES.m) { toast('Este dispositivo não dá a localização.'); return; } navigator.geolocation.getCurrentPosition((p) => DES.m.setView([p.coords.latitude, p.coords.longitude], 18), () => toast('Não foi possível obter a localização.'), { enableHighAccuracy: true, timeout: 10000 }); };
  A['des-sat'] = () => { if (DES.pts.length < 3) { toast('Desenhe primeiro os limites da subparcela no mapa (pelo menos 3 pontos).'); return; } AGDR.satJanela([DES.c.slice()], $('#fgen')); };
  // o sentido encontrado na imagem aérea passa para as linhas
  AGDR.linhasSentido = (az) => { if (!$('.des')) return; mexe(() => { DES.op.sentido = (((az % 180) + 180) % 180); if (!DES.linhas) { DES.linhas = true; painel(); } }); };
  const cheio = (on) => { const d = $('.des'); if (!d) return; d.classList.toggle('cheio', on); const b = d.querySelector('[data-act="des-cheio"]'); b.setAttribute('aria-pressed', on); b.querySelector('span').textContent = on ? 'Voltar à ficha' : 'Ecrã inteiro'; if (DES.m) setTimeout(() => { if (!DES.m || !DES.m._mapPane) return; DES.m.invalidateSize(); if (DES.pts.length > 1) DES.m.fitBounds(window.L.latLngBounds(DES.c), { padding: [30, 30] }); }, 60); };
  A['des-cheio'] = () => cheio(!$('.des').classList.contains('cheio'));
  A['lp-bord'] = (b) => mexe(() => { DES.op.bord = Math.max(0, Math.min(12, DES.op.bord + Number(b.dataset.d))); });
  A['lp-bordK'] = (b) => mexe(() => { DES.op.bord = Number(b.dataset.k); });
  A['lp-onde'] = (b) => mexe(() => { DES.op.soFim = b.dataset.v === '1'; });
  A['lp-melhor'] = () => { if (DES.pts.length < 3) { toast('Marque primeiro os cantos no mapa.'); return; } const g = LP.melhorSentido(DES.c, DES.op); if (g != null) mexe(() => { DES.op.sentido = g; }); };
  A['lp-trocar'] = () => mexe(() => { DES.op.sentido = (DES.op.sentido + 90) % 180; });
  A['lp-ini'] = () => mexe(() => { DES.op.ini = (DES.op.ini + 1) % 4; });
  A['lp-sem'] = () => mexe(() => { DES.op.manobra = ''; });
  A['lp-usar'] = () => { passarFicha(true); valores(); toast('N.º de linhas, comprimento e plantas passados para a ficha.'); };
  A['lp-manobras'] = () => { if (DES.pts.length < 3 || !DES.R || DES.R.erro) { toast(DES.R && DES.R.erro ? DES.R.erro : 'Marque primeiro os cantos no mapa.'); return; } janela(); };

  // «Gerar manobras?»: lâmpada ou botinha, e por onde anda o trator
  const figura = (tipo) => { const w = 34, r = 27, c = LP.curva(w, r, tipo), fx = (p) => (63 + p[0]).toFixed(1) + ',' + (104 - p[1]).toFixed(1); return '<svg viewBox="0 0 160 170" width="112" height="119" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 14H152" stroke="#f5b400" stroke-width="3"/><path d="M29 104V164M63 104V164M97 104V164M131 104V164" stroke="#9fcdb0" stroke-width="3"/><polyline points="' + c.map(fx).join(' ') + '" stroke="#2b8fc7" stroke-width="4"/></svg>'; };
  const fecharJ = () => document.querySelectorAll('.lp-w').forEach((x) => { try { x.close(); } catch (e) { /* já fechada */ } x.remove(); });
  function janela() {
    fecharJ(); const w = document.createElement('dialog'); w.className = 'sat-w lp-w'; const at = DES.op.manobra || 'lampada', entre = DES.op.manobra ? DES.op.entre : false;
    const op = (v, t, s) => '<label class="lp-op"><input type="radio" name="lp-t" value="' + v + '"' + (at === v ? ' checked' : '') + '>' + figura(v) + '<b>' + t + '</b><span>' + s + '</span></label>';
    w.innerHTML = '<div class="rm" role="dialog" aria-modal="true" aria-labelledby="lp-t"><div class="rm-top"><h2 id="lp-t">Gerar manobras?</h2><button type="button" class="x" data-lpj="x" aria-label="Fechar">✕</button></div><div class="rm-corpo"><p class="mut">Desenha a volta do trator de uma linha para a outra, com o raio de ' + pt(DES.op.raio) + ' m, e marca o início e o fim.</p><div class="lp-ops">' + op('lampada', 'Lâmpada', 'Abre para os dois lados. A volta clássica, para a plantação.') + op('botinha', 'Botinha', 'Sai a direito e abre só para o lado da linha seguinte. Para as pulverizações.') + '</div>'
      + '<div class="des-l" style="margin-top:14px"><span>O trator anda</span><div class="seg lp-e" role="group"><button type="button" data-lpj="e" data-v="">Sobre as linhas</button><button type="button" data-lpj="e" data-v="1">Entre as linhas (pomar ou vinha já plantados)</button></div></div></div><div class="rm-pe"><button type="button" class="b" data-lpj="nao">Não, só linhas</button><button type="button" class="b p" data-lpj="sim">Sim, gerar</button></div></div>';
    document.body.appendChild(w); try { w.showModal(); } catch (e) { w.setAttribute('open', ''); }
    let e1 = entre, tocou = !!DES.op.manobra; const pinta = () => w.querySelectorAll('.lp-e button').forEach((b) => { const on = (b.dataset.v === '1') === e1; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); }); pinta();
    // plantar faz-se sobre a linha; pulverizar um pomar, entre as linhas
    w.addEventListener('change', (ev) => { if (ev.target.name === 'lp-t' && !tocou) { e1 = ev.target.value === 'botinha'; pinta(); } });
    w.addEventListener('cancel', (ev) => { ev.preventDefault(); fecharJ(); });
    w.addEventListener('click', (ev) => {
      const b = ev.target.closest('[data-lpj]'); if (!b) { if (ev.target === w) fecharJ(); return; } const k = b.dataset.lpj;
      if (k === 'e') { e1 = b.dataset.v === '1'; tocou = true; pinta(); return; }
      if (k === 'sim') { const t = (w.querySelector('[name="lp-t"]:checked') || {}).value || 'lampada'; mexe(() => { DES.op.manobra = t; DES.op.entre = e1; DES.fechado = true; }); }
      if (k === 'nao' && DES.op.manobra) mexe(() => { DES.op.manobra = ''; });
      fecharJ();
    });
  }

  document.addEventListener('input', (e) => { const i = e.target; if (!i || !i.dataset) return; if (i.dataset.lp === 'sentidoR') { if (!i.dataset.g) { i.dataset.g = '1'; guarda(); } DES.mexeu = true; DES.op.sentido = Number(i.value); jaVai(); } });
  document.addEventListener('change', (e) => {
    const i = e.target; if (!i || !i.dataset) return;
    if (i.id === 'des-comp') {
      const v = num(i.value), n = DES.pts.length;
      if (i.dataset.novo === '1') { delete i.dataset.novo; i.blur(); if (v > 0 && n && DES.rato) redesenhar(() => { DES.pts.push([...LP.aDistancia(DES.pts[n - 1], DES.rato, v), DES.curvo ? 1 : 0]); }); else valores(); return; }
      if (v > 0 && n > 1) redesenhar(() => { const c = DES.pts[n - 1][2]; DES.pts[n - 1] = [...LP.aDistancia(DES.pts[n - 2], DES.pts[n - 1], v), c]; }); else valores(); return; }
    const k = i.dataset.lp; if (!k) return;
    if (k === 'linhas') { mexe(() => { DES.linhas = i.checked; }); painel(); atualizar(); return; }
    if (k === 'sentidoR') { delete i.dataset.g; atualizar(); return; }
    const v = num(i.value); i.blur();
    if (v == null || v < 0 || (k === 'larg' && (v < 0.3 || v > 100)) || (k === 'raio' && v > 50)) { valores(); toast(k === 'larg' ? 'A distância entre linhas vai de 0,3 a 100 m.' : k === 'raio' ? 'O raio de viragem vai de 0 a 50 m.' : 'Escreva o sentido em graus, de 0 a 180.'); return; }
    mexe(() => { DES.op[k] = k === 'sentido' ? v % 180 : v; });
    if (k === 'larg') { const f = $('#fgen [name="entrelinha"]'); if (f) colocar(f, v); }
  });
  document.addEventListener('keydown', (e) => {
    const i = e.target; if (!i) return;
    if (e.key === 'Enter' && i.id === 'des-q') { e.preventDefault(); procurarLocal(); return; }
    if (e.key === 'Enter' && i.closest && i.closest('.des') && i.matches('input')) { e.preventDefault(); i.dispatchEvent(new Event('change', { bubbles: true })); return; }
    // atalhos com o rato sobre o mapa: S troço reto ou curvo, C ou Enter fecha, U desfaz, algarismos escrevem o comprimento do próximo troço
    if (DES.sobre && $('.des') && !$('.sat-w') && !e.ctrlKey && !e.metaKey && !e.altKey && !i.matches('input,textarea,select')) {
      const k = e.key.toLowerCase(), aberto = !DES.fechado;
      if (k === 'u') { e.preventDefault(); A['des-desfazer'](); return; }
      if (aberto && k === 's') { e.preventDefault(); DES.curvo = !DES.curvo; valores(); jaVai(); return; }
      if (aberto && (k === 'c' || k === 'enter') && DES.pts.length > 2) { e.preventDefault(); fechar(); return; }
      if (aberto && /^[1-9]$/.test(k) && DES.pts.length) { e.preventDefault(); const c = $('#des-comp'); c.dataset.novo = '1'; valores(); c.focus(); c.value = k; return; }
    }
    if (e.key === 'Escape' && !$('.lp-w') && !$('.sat-w') && $('.des.cheio')) { e.preventDefault(); e.stopPropagation(); cheio(false); }
  }, true);

  // procurar uma localização (localidade, morada ou coordenadas) para o mapa ir lá; pesquisa do OpenStreetMap (Nominatim),
  // só quando se carrega em Procurar ou Enter (regras de utilização: https://operations.osmfoundation.org/policies/nominatim/)
  const irPara = (lat, lon, bb) => { if (!DES.m) return; if (bb) DES.m.fitBounds([[+bb[0], +bb[2]], [+bb[1], +bb[3]]], { maxZoom: 18 }); else DES.m.setView([lat, lon], 17); if (DES.alvo) DES.alvo.remove(); DES.alvo = window.L.circleMarker([lat, lon], { radius: 7, color: '#f5b400', weight: 3, fillOpacity: 0 }).addTo(DES.m); };
  let ultPesq = 0;
  async function procurarLocal() {
    const q = ($('#des-q') || {}).value ? $('#des-q').value.trim() : '', box = $('#des-res'); if (!box) return; if (!q) { AG.toast('Escreva uma localidade, uma morada ou coordenadas.'); const i = $('#des-q'); if (i) i.focus(); return; }
    const c = q.match(/^\s*(-?\d{1,2}(?:[.,]\d+)?)\s*[,; ]\s*(-?\d{1,3}(?:[.,]\d+)?)\s*$/);
    if (c) { const la = +c[1].replace(',', '.'), lo = +c[2].replace(',', '.'); if (Math.abs(la) <= 90 && Math.abs(lo) <= 180) { irPara(la, lo); box.hidden = true; return; } }
    if (Date.now() - ultPesq < 1100) return; ultPesq = Date.now();
    box.hidden = false; box.innerHTML = '<span class="mut">A procurar…</span>';
    try {
      const r = await fetch('https://nominatim.openstreetmap.org/search?format=jsonv2&limit=6&accept-language=' + INTL.LOC() + '&countrycodes=' + (INTL.eDe('PT') ? 'pt,es' : INTL.atual().pais.toLowerCase()) + '&q=' + encodeURIComponent(q), { headers: { Accept: 'application/json' } });
      const xs = r.ok ? await r.json() : [];
      if (!xs.length) { box.innerHTML = '<span class="mut">Não encontrei «' + esc(q) + '». Experimente o nome da localidade e do concelho, ou as coordenadas.</span>'; return; }
      if (xs.length === 1) { irPara(+xs[0].lat, +xs[0].lon, xs[0].boundingbox); box.hidden = true; return; }
      box.innerHTML = xs.map((x, i) => '<button type="button" class="des-r" data-act="des-ir" data-i="' + i + '">' + esc(x.display_name) + '</button>').join('') + '<small class="mut">Pesquisa: © contribuidores do OpenStreetMap</small>';
      DES.res = xs;
    } catch (e) { box.innerHTML = '<span class="mut">Sem ligação à pesquisa de localizações. Pode escrever as coordenadas (ex.: 39.243, -9.103) ou usar «A minha localização».</span>'; }
  }
  AG.ACTS['des-procurar'] = () => procurarLocal();
  AG.ACTS['des-ir'] = (b) => { const x = (DES.res || [])[+b.dataset.i]; if (x) irPara(+x.lat, +x.lon, x.boundingbox); const box = $('#des-res'); if (box) box.hidden = true; };

  // ---------- ao guardar ----------
  const antes = AG.antesGravarGen;
  AG.antesGravarGen = (col, o) => { if (antes) antes(col, o); if (o.des_linhas) { try { o.linhas = JSON.parse(o.des_linhas); } catch (e) { /* ficam as que lá estavam */ } } else if (o.des_linhas === '' && o.linhas) o.linhas = null; delete o.des_linhas; Object.keys(o).forEach((k) => { if (k.startsWith('leaflet-')) delete o[k]; }); };
  const extraBase = AG.extraForm;
  AG.extraForm = (col, o) => { if (col === 'parc' || col === 'sub') { setTimeout(() => iniciar(col, o), 60); return html(col, o) + extraBase(col, o); } return extraBase(col, o); };
})();
