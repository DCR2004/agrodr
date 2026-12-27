// AgroDR · análise da imagem aérea da subparcela desenhada no mapa.
// Usa os ortofotos de 25 cm da Direção-Geral do Território (serviço WMS público, licença CC BY 4.0), na versão
// infravermelho-vermelho-verde (IRG), onde a vegetação se distingue bem do solo. Procura a repetição regular das linhas
// de plantação (análise de frequência ao longo de várias direções) e devolve uma estimativa da entrelinha, do n.º de linhas,
// do comprimento médio das linhas e, quando as plantas se distinguem, da distância entre plantas na linha.
// O resultado é só uma proposta: o operador vê a imagem com as linhas encontradas e decide se aplica os valores.
(function () {
  'use strict';
  const AGDR = (window.AGDR = window.AGDR || {});
  const FONTES = [
    { ano: 2025, url: 'https://geo.dgterritorio.gov.pt/wms/ortos2025', irg: 'Ortos2025-IRG', rgb: 'Ortos2025-RGB' },
    { ano: 2018, url: 'https://geo.dgterritorio.gov.pt/wms/ortos2018', irg: 'Ortos2018-IRG', rgb: 'Ortos2018-RGB' },
  ];
  AGDR.SAT_FONTES = FONTES;
  AGDR.SAT_CREDITO = 'Fonte: Direção-Geral do Território (DGT), ortofotos 25 cm, licença CC BY 4.0 (imagem analisada pelo AgroDR)';

  // ---------- núcleo (sem DOM, para poder ser testado) ----------
  // px: Uint8ClampedArray RGBA (IRG: R = infravermelho próximo, G = vermelho), w, h; dentro: Uint8Array (1 = dentro da subparcela); res: metros por píxel
  const nucleo = (px, w, h, dentro, res) => {
    const idx = [], val = [];
    for (let i = 0, n = w * h; i < n; i++) {
      if (!dentro[i] || px[i * 4 + 3] < 200) continue;
      const nir = px[i * 4], red = px[i * 4 + 1];
      idx.push(i); val.push((nir - red) / (nir + red + 1));
    }
    const N = idx.length;
    if (N < 400) return { erro: 'A área desenhada é pequena demais para analisar (ou a imagem não cobre este local).' };
    let media = 0; for (const v of val) media += v; media /= N;
    let dp = 0; for (let k = 0; k < N; k++) { val[k] -= media; dp += val[k] * val[k]; } dp = Math.sqrt(dp / N);
    if (dp < 0.012) return { erro: 'A imagem desta subparcela é muito uniforme: não se distinguem linhas de plantação.' };
    const xs = new Float32Array(N), ys = new Float32Array(N);
    for (let k = 0; k < N; k++) { xs[k] = idx[k] % w; ys[k] = Math.floor(idx[k] / w); }
    const pMin = Math.max(1.4 / res, 3), pMax = 12 / res;
    // perfil médio na direção perpendicular às linhas (ângulo t) e a sua periodicidade mais forte
    const perfil = (t, passo) => {
      const c = Math.cos(t), s = Math.sin(t); let lo = Infinity, hi = -Infinity;
      const pr = new Float32Array(N);
      for (let k = 0; k < N; k++) { const v = xs[k] * c + ys[k] * s; pr[k] = v; if (v < lo) lo = v; if (v > hi) hi = v; }
      const nb = Math.floor((hi - lo) / passo) + 1, soma = new Float64Array(nb), cont = new Uint32Array(nb);
      for (let k = 0; k < N; k++) { const b = Math.floor((pr[k] - lo) / passo); soma[b] += val[k]; cont[b]++; }
      const cMin = Math.max(3, Math.max(...cont) * 0.15), prof = new Float64Array(nb);
      for (let b = 0; b < nb; b++) prof[b] = cont[b] >= cMin ? soma[b] / cont[b] : 0;
      return { prof, cont, lo, passo, cMin };
    };
    const espetro = (prof, passo, p0, p1, dp_) => {
      let best = { p: 0, pot: 0 }, tot = 0, n = 0, e2 = 0;
      for (const v of prof) e2 += v * v;
      if (!e2) return { p: 0, pot: 0, rel: 0 };
      for (let P = p0; P <= p1; P += dp_) {
        const om = (2 * Math.PI * passo) / P; let re = 0, im = 0;
        for (let b = 0; b < prof.length; b++) { if (!prof[b]) continue; re += prof[b] * Math.cos(om * b); im += prof[b] * Math.sin(om * b); }
        const pot = (re * re + im * im) / e2; tot += pot; n++;
        if (pot > best.pot) best = { p: P, pot };
      }
      best.rel = n ? best.pot / (tot / n) : 0;
      return best;
    };
    // 1) varrimento das direções (de 2 em 2 graus) e afinação dos picos mais fortes
    const ang = [];
    for (let g = 0; g < 180; g += 2) {
      const t = (g * Math.PI) / 180, pf = perfil(t, 1), e = espetro(pf.prof, 1, pMin, pMax, Math.max(0.05 / res, 0.15));
      ang.push({ g, t, ...e });
    }
    const potMax = Math.max(...ang.map((a) => a.pot));
    const cand = ang.filter((a, i) => { const ant = ang[(i + ang.length - 1) % ang.length], seg = ang[(i + 1) % ang.length]; return a.pot >= ant.pot && a.pot >= seg.pot && a.pot >= potMax * 0.15 && a.rel >= 4; }).sort((a, b) => b.pot - a.pot);
    const candTxt = cand.map((a) => ({ g: a.g, p: Math.round(a.p * res * 100) / 100, pot: Math.round((a.pot / potMax) * 100) / 100, rel: Math.round(a.rel * 10) / 10 }));
    const afinar = (a) => {
      let m = null;
      for (let g = a.g - 2; g <= a.g + 2; g += 0.25) {
        const t = (g * Math.PI) / 180, pf = perfil(t, 0.5), e = espetro(pf.prof, 0.5, Math.max(a.p * 0.85, pMin), Math.min(a.p * 1.15, pMax), 0.02 / res);
        if (!m || e.pot > m.pot) m = { g, t, p: e.p, pot: e.pot };
      }
      return { ...m, rel: a.rel };
    };
    const s1 = cand[0];
    const potMed = ang.map((a) => a.pot).sort((a, b) => a - b)[Math.floor(ang.length / 2)] || 0;
    if (!s1 || s1.rel < 6 || (potMed && potMax / potMed < 2.3)) return { erro: 'Não se encontrou um padrão regular de linhas nesta subparcela (pode ser cultura sem linhas, terreno lavrado ou imagem com sombras).', confianca: (s1 && s1.rel) || 0, destaque: potMed ? potMax / potMed : 0, candidatos: candTxt };
    const dAng = (a, b) => { const d = Math.abs(a - b) % 180; return Math.min(d, 180 - d); };
    const s2 = cand.find((a) => a !== s1 && dAng(a.g, s1.g) >= 25 && a.pot >= potMax * 0.45 && a.rel >= 8);
    // 2) compasso: com dois padrões fortes as plantas formam uma rede (quadrícula ou quincôncio); a linha de plantação
    //    segue o vetor mais curto da rede (distância na linha) e a entrelinha é a área por planta a dividir por essa distância
    let tR, pR, distPx = 0, rede = false;
    const a1 = afinar(s1);
    if (s2) {
      const a2 = afinar(s2);
      const k1 = [Math.cos(a1.t) / a1.p, Math.sin(a1.t) / a1.p], k2 = [Math.cos(a2.t) / a2.p, Math.sin(a2.t) / a2.p];
      const det = k1[0] * k2[1] - k1[1] * k2[0];
      if (Math.abs(det) > 1e-9) {
        let u = [k2[1] / det, -k2[0] / det], v = [-k1[1] / det, k1[0] / det];
        const n2 = (x) => x[0] * x[0] + x[1] * x[1];
        for (let it = 0; it < 20; it++) { if (n2(v) < n2(u)) [u, v] = [v, u]; const m = Math.round((u[0] * v[0] + u[1] * v[1]) / n2(u)); if (!m) break; v = [v[0] - m * u[0], v[1] - m * u[1]]; }
        const du = Math.sqrt(n2(u)), area = Math.abs(u[0] * v[1] - u[1] * v[0]), ent = area / du;
        if (du * res >= 0.5 && du * res <= 8 && ent * res >= 1.4 && ent * res <= 12 && ent >= du * 0.95) {
          tR = Math.atan2(u[0], -u[1]); if (tR < 0) tR += Math.PI; if (tR >= Math.PI) tR -= Math.PI;
          pR = ent; distPx = du; rede = true;
        }
      }
    }
    // linhas alternadas (copas diferentes, uma linha sim, outra não) dão um pico ao dobro da entrelinha: confirma-se a metade em medir()
    // 3) medir com a direção e a entrelinha escolhidas: posição das linhas (fase da repetição), comprimentos e repetição ao longo das linhas
    const medir = (t, p) => {
      const pf = perfil(t, 0.5), P = p / 0.5, prof = pf.prof, nb = prof.length;
      let re = 0, im = 0; for (let b = 0; b < nb; b++) { if (!prof[b]) continue; re += prof[b] * Math.cos((2 * Math.PI * b) / P); im += prof[b] * Math.sin((2 * Math.PI * b) / P); }
      let fase = (Math.atan2(im, re) / (2 * Math.PI)) * P; if (fase < 0) fase += P;
      const picos = []; for (let b = fase; b < nb; b += P) { const q = Math.round(b); if (q < nb && pf.cont[q] >= pf.cMin) picos.push(q); }
      // comprimento de cada linha = n.º de píxeis da subparcela nessa faixa / largura da faixa
      const comp = picos.map((b) => { let c = 0; for (let j = -1; j <= 1; j++) { const q = b + j; if (q >= 0 && q < nb) c += pf.cont[q]; } return ((c / 3) * res * res) / (0.5 * res); });
      const linhas = picos.filter((b, i) => comp[i] >= 3), compL = comp.filter((c) => c >= 3);
      const c = Math.cos(t), s = Math.sin(t), faixa = P * 0.22, porLinha = new Map();
      for (let k = 0; k < N; k++) {
        const b = (xs[k] * c + ys[k] * s - pf.lo) / 0.5;
        let li = -1; for (let j = 0; j < linhas.length; j++) if (Math.abs(b - linhas[j]) <= faixa) { li = j; break; }
        if (li < 0) continue;
        const u = Math.round((-xs[k] * s + ys[k] * c) * 2) / 2;
        let m = porLinha.get(li); if (!m) porLinha.set(li, (m = new Map()));
        const a = m.get(u) || [0, 0]; a[0] += val[k]; a[1]++; m.set(u, a);
      }
      const q0 = Math.max(0.6 / res, 2.5), q1 = Math.min(8 / res, P * 2.5), pot = [];
      for (let Q = q0; Q <= q1; Q += Math.max(0.05 / res, 0.1)) pot.push([Q, 0]);
      porLinha.forEach((m) => {
        const us = [...m.keys()], vs = us.map((u) => m.get(u)[0] / m.get(u)[1]); let mu = 0; vs.forEach((v) => (mu += v)); mu /= vs.length || 1;
        let e2 = 0; vs.forEach((v) => (e2 += (v - mu) * (v - mu))); if (!e2 || us.length < 20) return;
        pot.forEach((pp) => { const om = (2 * Math.PI) / pp[0]; let re2 = 0, im2 = 0; for (let i = 0; i < us.length; i++) { re2 += (vs[i] - mu) * Math.cos(om * us[i]); im2 += (vs[i] - mu) * Math.sin(om * us[i]); } pp[1] += (re2 * re2 + im2 * im2) / e2; });
      });
      const med = pot.map((x) => x[1]).sort((a, b) => a - b)[Math.floor(pot.length / 2)] || 0;
      const best = pot.reduce((a, x) => (x[1] > a[1] ? x : a), [0, 0]);
      const relEm = (Q) => { const xs2 = pot.filter((x) => Math.abs(x[0] - Q) <= Q * 0.06); return med && xs2.length ? Math.max(...xs2.map((x) => x[1])) / med : 0; };
      return { pf, linhas, compL, distQ: best[0], confD: med ? best[1] / med : 0, relEm };
    };
    let me = rede ? medir(tR, pR) : null;
    // a rede só se aceita se as plantas se virem mesmo separadas ao longo da linha, à distância prevista
    if (rede) { const pf = perfil(tR, 0.5), e = espetro(pf.prof, 0.5, pR * 0.9, pR * 1.1, 0.02 / res); if (e.pot < potMax * 0.2 || me.relEm(distPx) < 5) { rede = false; me = null; } }
    if (!rede) {
      tR = a1.t; pR = a1.p;
      const meia = a1.p / 2;
      if (meia >= pMin) { const pf = perfil(a1.t, 0.5), em = espetro(pf.prof, 0.5, meia * 0.92, meia * 1.08, 0.02 / res); if (em.pot >= a1.pot * 0.3) pR = em.p; }
      me = medir(tR, pR);
    }
    const melhor = { t: tR, p: pR, rel: s1.rel };
    const { pf, linhas, compL } = me;
    let confD = me.confD, dist = confD >= 6 ? me.distQ * res : 0;
    if (rede) { dist = distPx * res; confD = Math.max(confD, me.relEm(distPx)); }
    const entrelinha = melhor.p * res;
    const total = compL.reduce((a, x) => a + x, 0);
    const az = (((Math.atan2(-Math.sin(melhor.t), -Math.cos(melhor.t)) * 180) / Math.PI) % 180 + 180) % 180;
    return {
      entrelinha, dist, n_linhas: linhas.length, comp_medio: linhas.length ? total / linhas.length : 0, comp_total: total,
      plantas: dist ? Math.round(total / dist) : 0, azimute: az, confianca: melhor.rel, confianca_dist: confD,
      linhasPx: linhas.map((b) => pf.lo + b * 0.5), t: melhor.t,
      candidatos: candTxt,
    };
  };
  AGDR.satNucleo = nucleo;

  // ---------- imagem e máscara ----------
  const obterImagem = async (fonte, camada, bb, W, H) => {
    const u = fonte.url + '?service=WMS&request=GetMap&version=1.3.0&layers=' + camada + '&styles=&crs=EPSG:4326&bbox=' + [bb.s, bb.o, bb.n, bb.e].join(',') + '&width=' + W + '&height=' + H + '&format=image/png&transparent=true';
    const r = await fetch(u); if (!r.ok) throw new Error('O serviço de ortofotos respondeu ' + r.status + '.');
    const b = await r.blob(); if (!/^image\//.test(b.type)) throw new Error('O serviço de ortofotos não devolveu uma imagem.');
    const bmp = await createImageBitmap(b); const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const cx = cv.getContext('2d', { willReadFrequently: true }); cx.drawImage(bmp, 0, 0, W, H); return { cv, data: cx.getImageData(0, 0, W, H).data };
  };
  AGDR.satAnalisar = async (aneis) => {
    const pts = (aneis && aneis[0]) || []; if (pts.length < 3) throw new Error('Desenhe primeiro os limites da subparcela no mapa (pelo menos 3 pontos).');
    let s = 90, n = -90, o = 180, e = -180; pts.forEach(([la, lo]) => { s = Math.min(s, la); n = Math.max(n, la); o = Math.min(o, lo); e = Math.max(e, lo); });
    const lat0 = (s + n) / 2, mLat = 111320, mLon = 111320 * Math.cos((lat0 * Math.PI) / 180), mg = 4;
    s -= mg / mLat; n += mg / mLat; o -= mg / mLon; e += mg / mLon;
    const wm = (e - o) * mLon, hm = (n - s) * mLat; let res = 0.25; if (Math.max(wm, hm) / res > 2000) res = Math.max(wm, hm) / 2000;
    const W = Math.max(16, Math.round(wm / res)), H = Math.max(16, Math.round(hm / res)); res = wm / W;
    if (wm * hm > 4e6) throw new Error('A subparcela tem mais de 400 ha de caixa envolvente: divida-a em partes mais pequenas para analisar.');
    const bb = { s, n, o, e };
    // máscara da subparcela, recuada 1,5 m dos limites para não contar caminhos e bordaduras
    const mc = document.createElement('canvas'); mc.width = W; mc.height = H; const mx = mc.getContext('2d', { willReadFrequently: true });
    const xy = ([la, lo]) => [((lo - o) / (e - o)) * W, ((n - la) / (n - s)) * H];
    mx.beginPath(); pts.forEach((p, i) => { const [x, y] = xy(p); if (i) mx.lineTo(x, y); else mx.moveTo(x, y); }); mx.closePath(); mx.fillStyle = '#fff'; mx.fill();
    mx.globalCompositeOperation = 'destination-out'; mx.lineWidth = (2 * 1.5) / res; mx.strokeStyle = '#000'; mx.stroke();
    const md = mx.getImageData(0, 0, W, H).data, dentro = new Uint8Array(W * H); for (let i = 0; i < W * H; i++) dentro[i] = md[i * 4 + 3] > 128 ? 1 : 0;
    let ult = null;
    for (const f of FONTES) {
      let img; try { img = await obterImagem(f, f.irg, bb, W, H); } catch (er) { ult = er; continue; }
      let cheio = 0; for (let i = 0; i < W * H; i++) if (dentro[i] && img.data[i * 4 + 3] > 200 && img.data[i * 4] + img.data[i * 4 + 1] > 20) cheio++;
      if (cheio < 200) continue; // sem cobertura deste ano neste local
      const r = nucleo(img.data, W, H, dentro, res);
      let rgb = null; try { rgb = await obterImagem(f, f.rgb, bb, W, H); } catch (er) { rgb = null; }
      return { ...r, ano: f.ano, res, W, H, bb, pts, img: (rgb || img).cv, xy };
    }
    throw ult || new Error('Não há ortofotos da DGT para este local (o serviço cobre Portugal continental).');
  };

  // ---------- janela com o resultado ----------
  const esc = (t) => String(t == null ? '' : t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const f2 = (v, d) => Number(v).toLocaleString('pt-PT', { minimumFractionDigits: d, maximumFractionDigits: d });
  const desenhar = (r) => {
    const cv = document.createElement('canvas'), k = Math.min(1, 640 / Math.max(r.W, r.H)); cv.width = Math.round(r.W * k); cv.height = Math.round(r.H * k);
    const g = cv.getContext('2d'); g.drawImage(r.img, 0, 0, cv.width, cv.height); g.scale(k, k);
    g.beginPath(); r.pts.forEach((p, i) => { const [x, y] = r.xy(p); if (i) g.lineTo(x, y); else g.moveTo(x, y); }); g.closePath(); g.lineWidth = 2 / k; g.strokeStyle = '#ffd34d'; g.stroke();
    if (r.linhasPx) {
      g.save(); g.clip(); const c = Math.cos(r.t), s = Math.sin(r.t), L = r.W + r.H; g.strokeStyle = 'rgba(55,168,100,.95)'; g.lineWidth = 1.6 / k;
      r.linhasPx.forEach((d) => { const x0 = d * c, y0 = d * s; g.beginPath(); g.moveTo(x0 - s * L, y0 + c * L); g.lineTo(x0 + s * L, y0 - c * L); g.stroke(); });
      g.restore();
    }
    return cv;
  };
  const fechar = () => document.querySelectorAll('.sat-w').forEach((x) => { try { x.close(); } catch (e) {} x.remove(); });
  AGDR.satJanela = async (aneis, form) => {
    fechar();
    // <dialog> modal, para ficar por cima do formulário da subparcela (que também é um diálogo modal)
    const w = document.createElement('dialog'); w.className = 'sat-w';
    w.innerHTML = '<div class="rm sat" role="dialog" aria-modal="true" aria-labelledby="sat-t"><header class="rm-top"><h2 id="sat-t">Analisar a imagem aérea</h2><button type="button" class="x" data-sat="fechar" aria-label="Fechar">✕</button></header><div class="rm-corpo"><p class="mut">A obter o ortofoto da subparcela e a procurar as linhas de plantação…</p></div></div>';
    document.body.appendChild(w); try { w.showModal(); } catch (e) { w.setAttribute('open', ''); }
    w.addEventListener('cancel', (ev) => { ev.preventDefault(); fechar(); });
    w.addEventListener('mousedown', (ev) => { if (ev.target === w) fechar(); });
    const corpo = w.querySelector('.rm-corpo');
    let r;
    try { r = await AGDR.satAnalisar(aneis); } catch (er) { corpo.innerHTML = '<p>' + esc(er.message || er) + '</p><p class="mut">Se o problema continuar, confirme a ligação à Internet: as imagens vêm do serviço público de ortofotos da DGT.</p>'; return; }
    const rodape = '<p class="mut sat-cred">' + esc(AGDR.SAT_CREDITO) + ' · ortofotos de ' + r.ano + '.</p>';
    if (r.erro) { corpo.innerHTML = '<p>' + esc(r.erro) + '</p>' + (r.img ? '<div class="sat-img"></div>' : '') + rodape; const si = corpo.querySelector('.sat-img'); if (si) si.appendChild(desenhar(r)); return; }
    const conf = r.confianca >= 12 ? 'alta' : r.confianca >= 7 ? 'média' : 'baixa';
    const vals = [
      ['entrelinha', 'Espaçamento da entrelinha (m)', Math.round(r.entrelinha * 100) / 100, f2(r.entrelinha, 2) + ' m'],
      ['n_linhas', 'N.º de linhas', r.n_linhas, String(r.n_linhas)],
      ['comp_linha', 'Comprimento médio da linha (m)', Math.round(r.comp_medio), f2(r.comp_medio, 0) + ' m'],
      ['dist_linha', 'Distância entre plantas na linha (m)', r.dist ? Math.round(r.dist * 100) / 100 : '', r.dist ? f2(r.dist, 2) + ' m' : 'não se distinguem as plantas'],
      ['plantas', 'N.º de plantas (total)', r.plantas || '', r.plantas ? f2(r.plantas, 0) : '—'],
    ];
    corpo.innerHTML = '<div class="sat-g"><div class="sat-img"></div><div><p>Confiança da deteção das linhas: <b>' + conf + '</b>. Linhas orientadas a ' + f2(r.azimute, 0) + '° (do norte, no sentido dos ponteiros do relógio). Confirme na imagem: as linhas verdes devem ficar sobre as linhas de plantação.</p>'
      + '<table class="sat-t"><tbody>' + vals.map(([k, t, v, txt]) => '<tr><td><label><input type="checkbox" data-sat-k="' + k + '" value="' + esc(v) + '"' + (v === '' ? ' disabled' : ' checked') + '> ' + esc(t) + '</label></td><td><b>' + esc(txt) + '</b></td></tr>').join('') + '</tbody></table>'
      + '<p class="mut">Comprimento total de linhas: ' + f2(r.comp_total, 0) + ' m. Os valores são estimativas: a distância entre plantas só aparece quando as copas estão separadas na imagem.</p></div></div>' + rodape;
    corpo.querySelector('.sat-img').appendChild(desenhar(r));
    const pe = document.createElement('footer'); pe.className = 'rm-pe'; pe.innerHTML = '<button type="button" class="b" data-sat="fechar">Cancelar</button><button type="button" class="b p" data-sat="aplicar">Aplicar os valores marcados</button>';
    w.querySelector('.rm').appendChild(pe);
    w.addEventListener('click', (ev) => {
      const b = ev.target.closest('[data-sat]'); if (!b) return;
      if (b.dataset.sat === 'aplicar' && form) {
        w.querySelectorAll('input[data-sat-k]:checked').forEach((i) => { const f = form.querySelector('[name="' + i.dataset.satK + '"]'); if (f) { f.value = i.value; f.dispatchEvent(new Event('input', { bubbles: true })); f.dispatchEvent(new Event('change', { bubbles: true })); } });
        const pu = form.querySelector('[name="plantas_un"]'); if (pu && w.querySelector('input[data-sat-k="plantas"]:checked')) { pu.value = 'Total'; pu.dispatchEvent(new Event('change', { bubbles: true })); }
        if (AGDR.linhasSentido && Number.isFinite(r.azimute)) AGDR.linhasSentido(r.azimute);
        if (window.AG && AG.toast) AG.toast('Valores da imagem aérea colocados no formulário. Reveja antes de guardar.');
      }
      fechar();
    });
  };
})();
