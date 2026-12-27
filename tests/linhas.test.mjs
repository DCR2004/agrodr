// Testes das linhas, da bordadura e das manobras numa parcela: node --test tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const LP = createRequire(import.meta.url)('../linhas.js');
const perto = (a, b, tol = 0.01) => assert.ok(Math.abs(a - b) <= tol, `${a} ≠ ${b}`);
// contornos em metros, à volta de 39,2 N 9,1 W
const P = LP.plano([[39.2, -9.1]]), geo = (m) => m.map((p) => P.vir(p));
const RET = geo([[0, 0], [100, 0], [100, 200], [0, 200]]), ELE = geo([[0, 0], [200, 0], [200, 80], [80, 80], [80, 200], [0, 200]]);

test('distâncias e áreas em metros, no elipsoide do GPS', () => {
  // um grau de latitude aos 39,5° mede 111 021,6 m (WGS84)
  perto(LP.distGeo([39, -9], [40, -9]) / 1000, 111.02, 0.02);
  perto(LP.distGeo(...geo([[0, 0], [30, 40]])), 50, 0.001);
  perto(LP.areaM2(RET), 20000, 0.5); perto(LP.areaM2(ELE), 25600, 0.5);
  const q = LP.aDistancia(RET[0], RET[1], 37.5); perto(LP.distGeo(RET[0], q), 37.5, 0.001);
});
test('linhas de um retângulo: número, comprimento e meia entrelinha até ao limite', () => {
  const r = LP.gerar(RET, { larg: 4, bord: 0, sentido: 0 });
  assert.equal(r.n, 25); perto(r.m, r.n * 200, 0.5); perto(r.ha, 2, 0.0001);
  const b = LP.gerar(RET, { larg: 4, bord: 2, sentido: 0 }); // 8 m livres à volta: 84 m de largura e 184 m de comprimento
  assert.equal(b.n, 21); perto(b.medio, 184, 0.05); assert.equal(b.voltas.length, 2);
  const d = LP.gerar(RET, { larg: 4, bord: 2, sentido: 90 }); assert.equal(d.n, 46); perto(d.medio, 84, 0.05);
});
test('bordadura só no fim das linhas: ao lado fica meia entrelinha', () => {
  const r = LP.gerar(RET, { larg: 4, bord: 2, soFim: true, sentido: 0 });
  assert.equal(r.n, 25); perto(r.medio, 184, 0.05); assert.equal(r.voltas.length, 0);
});
test('nenhuma linha fica mais perto do limite do que a bordadura, também em contornos com recortes e curvas', () => {
  const redondo = []; for (let i = 0; i < 90; i++) { const a = (i / 90) * 2 * Math.PI, r = 150 + 35 * Math.sin(3 * a) + 12 * Math.sin(7 * a); redondo.push([r * Math.cos(a), r * Math.sin(a)]); }
  const seg = (p, a, b) => { const x = b[0] - a[0], y = b[1] - a[1], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * x + (p[1] - a[1]) * y) / (x * x + y * y))); return Math.hypot(p[0] - a[0] - t * x, p[1] - a[1] - t * y); };
  for (const pts of [ELE, geo(redondo)]) for (const sentido of [0, 23, 90, 141]) for (const bord of [1, 3]) {
    const r = LP.gerar(pts, { larg: 4, bord, sentido }), Q = LP.plano(pts), m = pts.map(Q.ir); assert.ok(!r.erro, r.erro);
    r.linhas.flat().forEach((p) => { const q = Q.ir(p), d = Math.min(...m.map((a, i) => seg(q, a, m[(i + 1) % m.length]))); assert.ok(d >= bord * 4 - 0.02 && LP.dentro(m, q), 'a ' + d + ' m do limite'); });
    r.interior.forEach((an) => an.forEach((p) => { const q = Q.ir(p), d = Math.min(...m.map((a, i) => seg(q, a, m[(i + 1) % m.length]))); assert.ok(Math.abs(d - bord * 4) < 0.1, 'anel a ' + d); }));
  }
});
test('manobras: começam e acabam nas linhas e respeitam o raio de viragem', () => {
  for (const t of ['lampada', 'botinha']) for (const [w, r] of [[4, 3], [2.5, 4], [6, 3], [9, 3]]) {
    const c = LP.curva(w, r, t); perto(c[0][0], 0); perto(c[0][1], 0); perto(c[c.length - 1][0], w, 0.001); perto(c[c.length - 1][1], 0, 0.001);
    // raio do círculo por cada três pontos seguidos nunca é menor do que o pedido
    for (let i = 1; i < c.length - 1; i++) { const [a, b, d] = [c[i - 1], c[i], c[i + 1]], la = Math.hypot(b[0] - a[0], b[1] - a[1]), lb = Math.hypot(d[0] - b[0], d[1] - b[1]), lc = Math.hypot(d[0] - a[0], d[1] - a[1]), ar = Math.abs((b[0] - a[0]) * (d[1] - a[1]) - (d[0] - a[0]) * (b[1] - a[1])) / 2; if (la > 0.01 && lb > 0.01 && ar > 1e-6) assert.ok((la * lb * lc) / (4 * ar) > r * 0.97, t + ' ' + w + ': raio ' + (la * lb * lc) / (4 * ar)); }
  }
  // 4 m entre linhas e raio de 3 m: a lâmpada precisa de 6,32 m e a botinha de 7,47 m
  perto(LP.fundo(4, 3, 'lampada'), 6.317, 0.03); perto(LP.fundo(4, 3, 'botinha'), 7.472, 0.03);
});
test('percurso: uma manobra entre cada duas passagens, dentro da parcela quando a bordadura chega', () => {
  const r = LP.gerar(RET, { larg: 4, bord: 2, sentido: 0, raio: 3, manobra: 'lampada' });
  assert.equal(r.nMan, r.nPas - 1); assert.equal(r.fora, 0); assert.ok(r.percursoM > r.m); assert.equal(r.bordMin, 2);
  assert.ok(LP.gerar(RET, { larg: 4, bord: 1, sentido: 0, raio: 3, manobra: 'lampada' }).fora > 0, 'com 4 m de bordadura as manobras saem');
  const e = LP.gerar(RET, { larg: 4, bord: 2, sentido: 0, raio: 3, manobra: 'botinha', entre: true }); assert.equal(e.nPas, r.nPas - 1);
  const u = LP.gerar(geo([[0, 0], [200, 0], [200, 200], [140, 200], [140, 60], [60, 60], [60, 200], [0, 200]]), { larg: 5, bord: 2, sentido: 90, raio: 3, manobra: 'lampada' });
  assert.equal(u.blocos, 3); assert.equal(u.nMan, u.nPas - 1); assert.equal(u.nPas, u.n);
  const fins = [0, 1, 2, 3].map((ini) => LP.gerar(RET, { larg: 4, bord: 2, sentido: 0, raio: 3, manobra: 'lampada', ini }).inicio.map((x) => x.toFixed(6)).join()); assert.equal(new Set(fins).size, 4);
});
test('melhor sentido: o que dá menos linhas', () => {
  assert.equal(LP.melhorSentido(RET, { larg: 4, bord: 1 }), 0);
  const t = Math.PI / 6, rod = geo([[0, 0], [40, 0], [40, 300], [0, 300]].map(([x, y]) => [x * Math.cos(t) + y * Math.sin(t), -x * Math.sin(t) + y * Math.cos(t)]));
  perto(LP.melhorSentido(rod, { larg: 4, bord: 1 }), 30, 1);
});
test('troços curvos passam pelos pontos marcados; contorno cruzado e bordadura grande dão aviso', () => {
  const pts = RET.map((p, i) => [...p, i === 2 ? 1 : 0]), c = LP.contorno(pts, true); assert.ok(c.length > 8);
  RET.forEach((p) => assert.ok(c.some((q) => LP.distGeo(p, q) < 0.001)));
  assert.match(LP.gerar(geo([[0, 0], [100, 100], [100, 0], [0, 100]]), { larg: 4 }).erro, /cruza-se/);
  assert.match(LP.gerar(RET, { larg: 4, bord: 20 }).erro, /bordadura ocupa/);
});
