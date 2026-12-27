// AgroDR · linhas, bordadura e manobras numa parcela (contas, sem ecrã: global LP).
// O contorno chega em graus (latitude, longitude) e as contas fazem-se em metros, num plano local tangente ao elipsoide
// WGS84 (o do GPS): para o tamanho de uma parcela o erro é inferior a um centímetro por quilómetro.
//  · sentido das linhas: azimute em graus, 0 = norte-sul, 90 = este-oeste (de 0 a 180, no sentido dos ponteiros do relógio);
//  · bordadura: n.º de passadas livres à volta (ou só no fim das linhas), a contar do limite para dentro;
//  · manobras: «lampada» abre para os dois lados; «botinha» sai a direito e abre só para o lado da linha seguinte.
(function (raiz) {
  'use strict';
  const RAD = Math.PI / 180, EPS = 1e-9;
  const LP = {};

  // ---------- graus para metros e de volta ----------
  LP.plano = (pts) => {
    const la0 = pts.reduce((t, p) => t + p[0], 0) / pts.length, lo0 = pts.reduce((t, p) => t + p[1], 0) / pts.length;
    const e2 = 0.00669437999014, s = Math.sin(la0 * RAD), k = 1 - e2 * s * s;
    const ky = (6378137 * (1 - e2)) / Math.pow(k, 1.5) * RAD, kx = (6378137 / Math.sqrt(k)) * Math.cos(la0 * RAD) * RAD;
    return { ir: (p) => [(p[1] - lo0) * kx, (p[0] - la0) * ky], vir: (p) => [la0 + p[1] / ky, lo0 + p[0] / kx] };
  };
  LP.dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  LP.distGeo = (a, b) => { const P = LP.plano([a, b]); return LP.dist(P.ir(a), P.ir(b)); };
  // ponto a `m` metros de `a`, na direção de `b` (para escrever o comprimento de um troço)
  LP.aDistancia = (a, b, m) => { const P = LP.plano([a, b]), p = P.ir(a), q = P.ir(b), d = LP.dist(p, q); return d < EPS ? b.slice() : P.vir([p[0] + ((q[0] - p[0]) * m) / d, p[1] + ((q[1] - p[1]) * m) / d]); };
  const areaS = (p) => { let a = 0; for (let i = 0; i < p.length; i++) { const q = p[(i + 1) % p.length]; a += p[i][0] * q[1] - q[0] * p[i][1]; } return a / 2; };
  LP.areaM2 = (pts) => { if (!pts || pts.length < 3) return 0; const P = LP.plano(pts); return Math.abs(areaS(pts.map(P.ir))); };
  const compr = (l) => { let t = 0; for (let i = 1; i < l.length; i++) t += LP.dist(l[i - 1], l[i]); return t; };

  // ---------- contorno com troços direitos e curvos ----------
  // pts: [lat, lng, curvo]; «curvo» diz se o troço que chega a esse ponto é uma curva (no 1.º ponto, o troço que fecha).
  // As curvas são splines Catmull-Rom centrípetas, que passam por todos os pontos marcados e não fazem laços.
  LP.contorno = (pts, fechado) => {
    const n = pts.length; if (n < 2) return pts.map((p) => [p[0], p[1]]);
    const P = LP.plano(pts), m = pts.map(P.ir), out = [[pts[0][0], pts[0][1]]];
    const ult = fechado && n > 2 ? n : n - 1;
    for (let k = 1; k <= ult; k++) {
      const i = k % n, b = m[i], a = m[k - 1];
      if (!pts[i][2]) { if (i) out.push([pts[i][0], pts[i][1]]); continue; }
      const volta = fechado && n > 2, z = volta ? m[(k - 2 + n) % n] : m[Math.max(0, k - 2)], c = volta ? m[(i + 1) % n] : m[Math.min(n - 1, k + 1)];
      const p0 = LP.dist(z, a) < EPS ? [2 * a[0] - b[0], 2 * a[1] - b[1]] : z, p3 = LP.dist(c, b) < EPS ? [2 * b[0] - a[0], 2 * b[1] - a[1]] : c;
      const t0 = 0, t1 = t0 + Math.sqrt(LP.dist(p0, a)) || 1, t2 = t1 + (Math.sqrt(LP.dist(a, b)) || 1e-6), t3 = t2 + (Math.sqrt(LP.dist(b, p3)) || 1e-6);
      const N = Math.max(6, Math.min(24, Math.ceil(LP.dist(a, b) / 4)));
      const mix = (u, v, tu, tv, t) => [((tv - t) * u[0] + (t - tu) * v[0]) / (tv - tu), ((tv - t) * u[1] + (t - tu) * v[1]) / (tv - tu)];
      for (let j = 1; j < N; j++) {
        const t = t1 + ((t2 - t1) * j) / N, A1 = mix(p0, a, t0, t1, t), A2 = mix(a, b, t1, t2, t), A3 = mix(b, p3, t2, t3, t);
        out.push(P.vir(mix(mix(A1, A2, t0, t2, t), mix(A2, A3, t1, t3, t), t1, t2, t)));
      }
      if (i) out.push([pts[i][0], pts[i][1]]);
    }
    return out;
  };

  // ---------- geometria ----------
  const cruza = (a, b, c, d) => {
    const r = [b[0] - a[0], b[1] - a[1]], s = [d[0] - c[0], d[1] - c[1]], den = r[0] * s[1] - r[1] * s[0];
    if (Math.abs(den) < 1e-12) return null;
    const w = [c[0] - a[0], c[1] - a[1]];
    return { t: (w[0] * s[1] - w[1] * s[0]) / den, u: (w[0] * r[1] - w[1] * r[0]) / den };
  };
  const dentro = (poly, p) => { let d = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const a = poly[i], b = poly[j]; if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]) d = !d; } return d; };
  const distSeg = (p, a, b) => { const x = b[0] - a[0], y = b[1] - a[1], l = x * x + y * y, t = l ? Math.max(0, Math.min(1, ((p[0] - a[0]) * x + (p[1] - a[1]) * y) / l)) : 0; return Math.hypot(p[0] - a[0] - t * x, p[1] - a[1] - t * y); };
  LP.dentro = dentro;
  // o contorno passa por cima de si próprio?
  LP.cruzado = (pts) => {
    if (pts.length < 4) return false; const P = LP.plano(pts), m = pts.map(P.ir), n = m.length;
    for (let i = 0; i < n; i++) for (let j = i + 2; j < n; j++) { if (!i && j === n - 1) continue; const x = cruza(m[i], m[(i + 1) % n], m[j], m[(j + 1) % n]); if (x && x.t > 1e-9 && x.t < 1 - 1e-9 && x.u > 1e-9 && x.u < 1 - 1e-9) return true; }
    return false;
  };
  const limpar = (m) => { const o = []; m.forEach((p) => { if (!o.length || LP.dist(o[o.length - 1], p) > 0.01) o.push(p); }); while (o.length > 1 && LP.dist(o[0], o[o.length - 1]) <= 0.01) o.pop(); return areaS(o) < 0 ? o.reverse() : o; };

  // Recuo do contorno para dentro. ds: distância livre junto a cada lado. Devolve os anéis (pode partir-se em vários).
  // Desloca cada lado, junta arcos nos cantos reentrantes, parte tudo nos cruzamentos e fica com o que respeita todas as distâncias.
  const recuo = (poly, ds) => {
    const n = poly.length, segs = [];
    const lado = poly.map((a, i) => { const b = poly[(i + 1) % n], l = LP.dist(a, b) || 1; return { a, b, n: [-(b[1] - a[1]) / l, (b[0] - a[0]) / l], d: ds[i] }; });
    if (ds.every((d) => d <= 0)) return [poly.slice()];
    // arco feito com troços tangentes ao círculo, para nunca ficar aquém da distância
    const arco = (c, r, a0, dA) => { const k = Math.max(1, Math.ceil(Math.abs(dA) / 0.12)), h = dA / k, R = r / Math.cos(h / 2), em = (t, q) => [c[0] + q * Math.cos(t), c[1] + q * Math.sin(t)]; let p = em(a0, r); for (let j = 0; j < k; j++) { const q = em(a0 + h * (j + 0.5), R); segs.push([p, q]); p = q; } segs.push([p, em(a0 + dA, r)]); };
    lado.forEach((e, i) => {
      segs.push([[e.a[0] + e.n[0] * e.d, e.a[1] + e.n[1] * e.d], [e.b[0] + e.n[0] * e.d, e.b[1] + e.n[1] * e.d]]);
      const f = lado[(i + 1) % n], cr = e.n[0] * f.n[1] - e.n[1] * f.n[0], ae = Math.atan2(e.n[1], e.n[0]), af = Math.atan2(f.n[1], f.n[0]);
      if (Math.abs(e.d - f.d) > EPS) { if (e.d > 0) arco(e.b, e.d, ae, -Math.PI); if (f.d > 0) arco(f.a, f.d, af + Math.PI, -Math.PI); }
      else if (cr < -1e-9 && e.d > 0) { let dA = af - ae; while (dA > 0) dA -= 2 * Math.PI; while (dA < -2 * Math.PI) dA += 2 * Math.PI; arco(e.b, e.d, ae, dA); }
    });
    const cortes = segs.map(() => [0, 1]), cx = segs.map(([p, q]) => [Math.min(p[0], q[0]), Math.max(p[0], q[0]), Math.min(p[1], q[1]), Math.max(p[1], q[1])]);
    for (let i = 0; i < segs.length; i++) for (let j = i + 1; j < segs.length; j++) {
      const A = cx[i], B = cx[j]; if (A[1] < B[0] - 1e-6 || B[1] < A[0] - 1e-6 || A[3] < B[2] - 1e-6 || B[3] < A[2] - 1e-6) continue;
      const x = cruza(segs[i][0], segs[i][1], segs[j][0], segs[j][1]); if (!x || x.t < -1e-9 || x.t > 1 + 1e-9 || x.u < -1e-9 || x.u > 1 + 1e-9) continue;
      cortes[i].push(Math.max(0, Math.min(1, x.t))); cortes[j].push(Math.max(0, Math.min(1, x.u)));
    }
    let pec = [];
    segs.forEach(([p, q], i) => {
      const c = cortes[i].sort((a, b) => a - b), l = LP.dist(p, q), em = (t) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
      for (let j = 1; j < c.length; j++) {
        if ((c[j] - c[j - 1]) * l < 1e-4) continue;
        const m = em((c[j] + c[j - 1]) / 2); if (!dentro(poly, m)) continue;
        if (lado.every((e) => e.d <= 0 || distSeg(m, e.a, e.b) >= e.d - 1e-5)) pec.push([em(c[j - 1]), em(c[j])]);
      }
    });
    // tira as pontas soltas que ficam para lá dos cruzamentos
    for (let g = 0; g < 50; g++) { const nv = pec.filter((x) => pec.some((y) => y !== x && LP.dist(x[1], y[0]) < 0.05) && pec.some((y) => y !== x && LP.dist(x[0], y[1]) < 0.05)); const igual = nv.length === pec.length; pec = nv; if (igual) break; }
    const aneis = [], usado = pec.map(() => false);
    for (let i = 0; i < pec.length; i++) {
      if (usado[i]) continue; usado[i] = true; const r = [pec[i][0]]; let fim = pec[i][1], ok = false;
      for (let g = 0; g < pec.length; g++) {
        if (LP.dist(fim, r[0]) < 0.05) { ok = true; break; }
        let k = -1, md = 0.05; for (let j = 0; j < pec.length; j++) { if (usado[j]) continue; const d = LP.dist(pec[j][0], fim); if (d < md) { md = d; k = j; } }
        if (k < 0) break; usado[k] = true; r.push(fim); fim = pec[k][1];
      }
      if (ok || LP.dist(fim, r[0]) < 0.05) { const z = limpar(r); if (z.length > 2 && Math.abs(areaS(z)) > 1) aneis.push(z); }
    }
    return aneis;
  };
  LP.recuo = recuo;

  // ---------- linhas ----------
  // eixos do sentido: d ao longo das linhas, e na perpendicular (para a direita de quem anda no sentido das linhas)
  const eixos = (g) => { const a = g * RAD; return { d: [Math.sin(a), Math.cos(a)], e: [Math.cos(a), -Math.sin(a)] }; };
  const paraUV = (X, p) => [p[0] * X.e[0] + p[1] * X.e[1], p[0] * X.d[0] + p[1] * X.d[1]];
  const paraXY = (X, q) => [q[0] * X.e[0] + q[1] * X.d[0], q[0] * X.e[1] + q[1] * X.d[1]];
  // distância livre junto a cada lado: igual em todos, ou só no fim das linhas (o mesmo espaço medido ao longo da linha,
  // seja qual for a inclinação do limite; nos lados ao longo das linhas fica meia entrelinha)
  const livres = (uv, o) => { const D = o.bord * o.larg; return uv.map((a, i) => { if (!o.soFim || !D) return D; const b = uv[(i + 1) % uv.length], sen = Math.abs(b[0] - a[0]) / (LP.dist(a, b) || 1); return Math.max(Math.min(D, o.larg / 2), (D * Math.round(sen * 8)) / 8); }); };
  // troços da reta u = U dentro do contorno e à distância pedida de cada lado
  const cortar = (uv, ds, U, min) => {
    const xs = [], fora = [], n = uv.length;
    for (let i = 0; i < n; i++) {
      const a = uv[i], b = uv[(i + 1) % n], d = ds[i];
      if ((a[0] <= U) !== (b[0] <= U)) xs.push(a[1] + ((b[1] - a[1]) * (U - a[0])) / (b[0] - a[0]));
      if (d <= 0 || U < Math.min(a[0], b[0]) - d || U > Math.max(a[0], b[0]) + d) continue;
      let lo = Infinity, hi = -Infinity;
      [a, b].forEach((p) => { const q = d * d - (U - p[0]) * (U - p[0]); if (q > 0) { lo = Math.min(lo, p[1] - Math.sqrt(q)); hi = Math.max(hi, p[1] + Math.sqrt(q)); } });
      const l = LP.dist(a, b); if (l < EPS) { if (lo < hi) fora.push([lo, hi]); continue; }
      const cu = (b[0] - a[0]) / l, cv = (b[1] - a[1]) / l, du = U - a[0];
      let v0 = -Infinity, v1 = Infinity;
      if (Math.abs(cv) > 1e-9) { const p = (0 - du * cu) / cv, q = (l - du * cu) / cv; v0 = Math.max(v0, Math.min(p, q)); v1 = Math.min(v1, Math.max(p, q)); } else if (du * cu < 0 || du * cu > l) v1 = -Infinity;
      if (Math.abs(cu) > 1e-9) { const p = (-d + du * cv) / cu, q = (d + du * cv) / cu; v0 = Math.max(v0, Math.min(p, q)); v1 = Math.min(v1, Math.max(p, q)); } else if (Math.abs(du * cv) >= d) v1 = -Infinity;
      if (v1 > v0) { lo = Math.min(lo, v0 + a[1]); hi = Math.max(hi, v1 + a[1]); }
      if (hi > lo) fora.push([lo, hi]);
    }
    xs.sort((a, b) => a - b); let ls = []; for (let i = 0; i + 1 < xs.length; i += 2) ls.push([xs[i], xs[i + 1]]);
    fora.forEach(([lo, hi]) => { const nv = []; ls.forEach(([a, b]) => { if (hi <= a || lo >= b) { nv.push([a, b]); return; } if (lo > a) nv.push([a, lo]); if (hi < b) nv.push([hi, b]); }); ls = nv; });
    return ls.filter(([a, b]) => b - a >= min);
  };
  const LIMITE = 2500;
  // opções: larg (m), bord (n.º de passadas), soFim, sentido (graus), min (comprimento mínimo de uma linha)
  const opc = (o) => ({ larg: Math.max(0.3, Number(o.larg) || 4), raio: Math.max(0, Number(o.raio) || 0), bord: Math.max(0, Math.round(Number(o.bord) || 0)), soFim: !!o.soFim, sentido: (((Number(o.sentido) || 0) % 180) + 180) % 180, min: o.min == null ? 2 : o.min, ini: Number(o.ini) || 0, entre: !!o.entre, manobra: o.manobra || '' });
  const base = (m, o) => {
    const X = eixos(o.sentido), uv = m.map((p) => paraUV(X, p)), ds = livres(uv, o), aneis = recuo(uv, ds);
    if (!aneis.length) return { X, uv, ds, aneis, us: [], linhas: [] };
    let lo = Infinity, hi = -Infinity; aneis.forEach((r) => r.forEach((p) => { if (p[0] < lo) lo = p[0]; if (p[0] > hi) hi = p[0]; }));
    // primeira linha a meia passada da bordadura; com a bordadura só no fim, essa meia passada já lá está
    const folga = o.soFim && o.bord ? 0.001 : o.larg / 2, util = hi - lo - 2 * folga, n = Math.floor((util + 0.02) / o.larg) + 1; // 2 cm de tolerância
    if (n > LIMITE) return { X, uv, ds, aneis, demais: n, us: [], linhas: [] };
    // o que sobra reparte-se pelos dois lados
    const us = []; if (n < 1) us.push((lo + hi) / 2); else { const falta = util - (n - 1) * o.larg, passo = falta < 0 && n > 1 ? util / (n - 1) : o.larg, resto = Math.max(0, falta) / 2; for (let k = 0; k < n; k++) us.push(lo + folga + resto + k * passo); }
    return { X, uv, ds, aneis, us, linhas: us.map((U) => cortar(uv, ds, U, o.min).map(([a, b]) => [U, a, b])) };
  };

  // ---------- manobras ----------
  // curva entre duas passagens paralelas à distância w: sai de (0,0) para cima e entra em (w,0) para baixo; r: raio de viragem
  const arcoPts = (c, r, a0, dA) => { const k = Math.max(3, Math.ceil(Math.abs(dA) / 0.18)), o = []; for (let j = 1; j <= k; j++) { const t = a0 + (dA * j) / k; o.push([c[0] + r * Math.cos(t), c[1] + r * Math.sin(t)]); } return o; };
  LP.curva = (w, r, tipo) => {
    const P = [[0, 0]];
    if (r <= 0) return [[0, 0], [w, 0]];
    if (w >= 2 * r - 1e-6) return P.concat(arcoPts([r, 0], r, Math.PI, -Math.PI / 2), arcoPts([w - r, 0], r, Math.PI / 2, -Math.PI / 2));
    if (tipo === 'botinha') { // sai a direito, vira para o lado da linha seguinte e passa por ela, corrige com uma curva pequena
      const al = Math.acos(w / (2 * r)), e = 2 * r * Math.sin(al), c1 = [r, e], c2 = [w + r, 0];
      return P.concat([[0, e]], arcoPts(c1, r, Math.PI, -(Math.PI + al)), arcoPts(c2, r, Math.PI - al, al));
    }
    const h = Math.sqrt(4 * r * r - (r + w / 2) * (r + w / 2)), b = Math.atan2(h, r + w / 2); // abre, dá a volta larga e fecha
    return P.concat(arcoPts([-r, 0], r, 0, b), arcoPts([w / 2, h], r, Math.PI + b, -(Math.PI + 2 * b)), arcoPts([w + r, 0], r, Math.PI - b, b));
  };
  // espaço que a manobra precisa para lá do fim da linha
  LP.fundo = (w, r, tipo) => LP.curva(w, r, tipo).reduce((m, p) => Math.max(m, p[1]), 0);
  // caminho pelo anel mais perto, pelo lado mais curto
  const contornar = (aneis, p, q) => {
    let m = null; aneis.forEach((r) => { const pos = (z) => { let b = { d: Infinity }; r.forEach((a, i) => { const c = r[(i + 1) % r.length], l = LP.dist(a, c) || 1, t = Math.max(0, Math.min(1, ((z[0] - a[0]) * (c[0] - a[0]) + (z[1] - a[1]) * (c[1] - a[1])) / (l * l))), k = [a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t], d = LP.dist(z, k); if (d < b.d) b = { d, i, k }; }); return b; }; const A = pos(p), B = pos(q); if (!m || A.d + B.d < m.s) m = { s: A.d + B.d, r, A, B }; });
    if (!m) return [p, q];
    const n = m.r.length, vai = [], vem = [];
    if (m.A.i === m.B.i) return [p, m.A.k, m.B.k, q];
    for (let i = (m.A.i + 1) % n; ; i = (i + 1) % n) { vai.push(m.r[i]); if (i === m.B.i) break; }
    for (let i = m.A.i; ; i = (i - 1 + n) % n) { vem.push(m.r[i]); if (i === (m.B.i + 1) % n) break; }
    const c1 = [p, m.A.k, ...vai, m.B.k, q], c2 = [p, m.A.k, ...vem, m.B.k, q];
    return compr(c1) <= compr(c2) ? c1 : c2;
  };
  // passagens vizinhas que se seguem sem interrupção ficam no mesmo bloco (as parcelas em L ou com recortes dão vários)
  const blocos = (linhas) => {
    const bl = []; let ant = [];
    linhas.forEach((ls) => {
      const at = ls.map((s) => ({ s, toca: ant.filter((x) => x.s[1] < s[2] && s[1] < x.s[2]) }));
      const seg = at.map((x) => { const so = x.toca.length === 1 && at.filter((y) => y.toca.includes(x.toca[0])).length === 1; const b = so ? x.toca[0].b : []; if (!so) bl.push(b); b.push(x.s); return { s: x.s, b }; });
      ant = seg;
    });
    return bl;
  };
  const percurso = (B, o, linhas) => {
    const bl = blocos(linhas); if (!bl.length) return null;
    // anel por onde se anda entre blocos: a meio da bordadura
    const meio = B.ds.some((d) => d > 0) ? recuo(B.uv, B.ds.map((d) => d / 2)) : [B.uv], caminho = [], man = [], pas = [];
    let falta = bl.slice(), P = null, b = null, inv = !!(o.ini & 1), cima = !(o.ini & 2);
    if (inv) falta.reverse();
    while (falta.length) {
      if (!P) b = falta[0];
      else { let m = null; falta.forEach((x) => [[false, true], [false, false], [true, true], [true, false]].forEach(([i, c]) => { const s = i ? x[x.length - 1] : x[0], e = [s[0], c ? s[1] : s[2]], d = LP.dist(P, e); if (!m || d < m.d) m = { d, x, i, c }; })); b = m.x; inv = m.i; cima = m.c; }
      falta = falta.filter((x) => x !== b);
      (inv ? b.slice().reverse() : b).forEach((s, i) => {
        const a = [s[0], cima ? s[1] : s[2]], z = [s[0], cima ? s[2] : s[1]];
        if (P && !i) { const c = contornar(meio, P, a); man.push({ t: 'ligacao', p: c }); caminho.push(...c); }
        else if (P) { // as duas pontas ficam à mesma altura: a mais curta segue a direito até lá
          const sg = cima ? -1 : 1, w = Math.abs(a[0] - P[0]), lado = a[0] > P[0] ? 1 : -1, v = sg > 0 ? Math.max(P[1], a[1]) : Math.min(P[1], a[1]);
          const c = [P, ...LP.curva(w, o.raio, o.manobra).map((q) => [P[0] + lado * q[0], v + sg * q[1]]), a]; man.push({ t: o.manobra, p: c }); caminho.push(...c);
        }
        caminho.push(a, z); pas.push([a, z]); P = z; cima = !cima;
      });
    }
    return { caminho, man, pas, blocos: bl.length };
  };

  // ---------- resultado ----------
  // pts: contorno [lat, lng] já com as curvas. Devolve tudo em [lat, lng], pronto a desenhar.
  LP.gerar = (pts, op) => {
    const o = opc(op || {}); if (!pts || pts.length < 3) return { erro: 'Marque pelo menos 3 pontos.' };
    if (LP.cruzado(pts)) return { erro: 'O contorno cruza-se a si próprio. Arraste um dos pontos para o corrigir.', ha: 0 };
    const G = LP.plano(pts), m = limpar(pts.map(G.ir)); if (m.length < 3) return { erro: 'Marque pelo menos 3 pontos.' };
    const ha = Math.abs(areaS(m)) / 10000, B = base(m, o), geo = (q) => G.vir(paraXY(B.X, q)), R = { ha, o, sentido: o.sentido, bordM: o.bord * o.larg, interior: B.aneis.map((r) => r.map(geo)) };
    if (B.demais) return { ...R, erro: 'São ' + B.demais + ' linhas. Aumente a largura entre linhas.', linhas: [], n: 0, m: 0 };
    if (!B.aneis.length) return { ...R, erro: 'A bordadura ocupa a parcela toda. Diminua o número de passadas.', linhas: [], n: 0, m: 0 };
    const seg = B.linhas.flat(); R.n = seg.length; R.m = seg.reduce((t, s) => t + s[2] - s[1], 0); R.medio = R.n ? R.m / R.n : 0;
    R.linhas = seg.map((s) => [geo([s[0], s[1]]), geo([s[0], s[2]])]);
    // passadas da bordadura, a contar do limite (só quando dão a volta toda)
    R.voltas = []; if (o.bord && !o.soFim) for (let k = 0; k < o.bord; k++) recuo(B.uv, B.uv.map(() => (k + 0.5) * o.larg)).forEach((r) => R.voltas.push(r.concat([r[0]])));
    R.voltasM = R.voltas.reduce((t, r) => t + compr(r), 0); R.voltas = R.voltas.map((r) => r.map(geo));
    if (o.manobra && R.n) {
      let ls = B.linhas;
      if (o.entre) { const us = []; for (let k = 1; k < B.us.length; k++) us.push((B.us[k - 1] + B.us[k]) / 2); if (us.length) ls = us.map((U) => cortar(B.uv, B.ds, U, o.min).map(([a, b]) => [U, a, b])); }
      const p = percurso(B, o, ls);
      if (p) {
        const curvas = p.man.filter((x) => x.t !== 'ligacao'), fora = curvas.filter((x) => x.p.some((q) => !dentro(B.uv, q))).length;
        R.man = p.man.map((x) => ({ t: x.t, p: x.p.map(geo) })); R.nMan = p.man.length; R.pas = p.pas.map((s) => s.map(geo)); R.nPas = p.pas.length; R.fora = fora; R.blocos = p.blocos;
        R.inicio = geo(p.pas[0][0]); R.fim = geo(p.pas[p.pas.length - 1][1]); R.percursoM = compr(p.caminho); R.fundo = LP.fundo(o.larg, o.raio, o.manobra);
        R.bordMin = Math.max(1, Math.ceil(R.fundo / o.larg - 1e-6));
      }
    }
    return R;
  };
  // sentido com menos linhas (menos manobras); em caso de empate, o das linhas mais compridas
  LP.melhorSentido = (pts, op) => {
    const o = opc(op || {}), G = LP.plano(pts), m = limpar(pts.map(G.ir)); let mel = null;
    const ver = (g) => {
      const X = eixos(g), uv = m.map((p) => paraUV(X, p)), ds = livres(uv, o), us = uv.map((p) => p[0]), lo = Math.min(...us) + (o.soFim && o.bord ? o.larg / 2 : o.bord * o.larg + o.larg / 2), hi = Math.max(...us) - (o.soFim && o.bord ? o.larg / 2 : o.bord * o.larg + o.larg / 2);
      const passo = Math.max(o.larg, (hi - lo) / 400); let n = 0, t = 0; for (let U = lo; U <= hi + 1e-6; U += passo) cortar(uv, ds, U, o.min).forEach(([a, b]) => { n++; t += b - a; });
      if (!n) return; const z = { g: ((g % 180) + 180) % 180, n: (n * passo) / o.larg, md: t / n };
      if (!mel || z.n < mel.n - 0.5 || (z.n < mel.n + 0.5 && z.md > mel.md + 0.01)) mel = z;
    };
    for (let g = 0; g < 180; g += 3) ver(g);
    if (mel) { const c = mel.g; for (let g = c - 2; g <= c + 2; g += 0.5) ver(g); }
    return mel ? mel.g : null;
  };
  raiz.LP = LP;
  if (typeof module !== 'undefined' && module.exports) module.exports = LP;
})(typeof window !== 'undefined' ? window : globalThis);
