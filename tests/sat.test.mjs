// Análise da imagem aérea: o núcleo encontra a entrelinha, a direção e a distância entre plantas em imagens sintéticas.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const window = {}; globalThis.window = window;
new Function('window', readFileSync(new URL('../agrodr-sat.js', import.meta.url), 'utf8'))(window);
const { satNucleo } = window.AGDR;

// imagem IRG sintética: copas (infravermelho alto) em linhas com direção az (graus do norte), entrelinha e e plantas a d metros
const imagem = (W, H, res, az, e, d, ruido = 0.15) => {
  const px = new Uint8ClampedArray(W * H * 4), dentro = new Uint8Array(W * H);
  const a = (az * Math.PI) / 180, ux = Math.sin(a), uy = -Math.cos(a); // direção da linha na imagem (x para leste, y para sul)
  let sem = 12345; const rnd = () => ((sem = (sem * 16807) % 2147483647) / 2147483647);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x, X = x * res, Y = y * res, ao = X * ux + Y * uy, per = -X * uy + Y * ux;
    const dl = Math.abs(((per % e) + e) % e - e / 2), dp = d ? Math.abs(((ao % d) + d) % d - d / 2) : 0;
    const copa = dl > e / 2 - 0.6 && (!d || dp > d / 2 - 0.7);
    const nir = (copa ? 170 : 110) + (rnd() - 0.5) * 255 * ruido, red = (copa ? 60 : 100) + (rnd() - 0.5) * 255 * ruido;
    px[i * 4] = nir; px[i * 4 + 1] = red; px[i * 4 + 2] = 90; px[i * 4 + 3] = 255;
    dentro[i] = x > 4 && y > 4 && x < W - 5 && y < H - 5 ? 1 : 0;
  }
  return [px, W, H, dentro, res];
};

test('sebe contínua (vinha): entrelinha e direção', () => {
  const r = satNucleo(...imagem(240, 200, 0.25, 30, 2.5, 0));
  assert.ok(!r.erro, r.erro);
  assert.ok(Math.abs(r.entrelinha - 2.5) < 0.12, 'entrelinha ' + r.entrelinha);
  const daz = Math.abs(((r.azimute - 30 + 90) % 180) - 90);
  assert.ok(daz < 3, 'azimute ' + r.azimute);
  assert.ok(r.n_linhas >= 18 && r.n_linhas <= 26, 'linhas ' + r.n_linhas);
});

test('pomar em quadrícula: entrelinha maior e distância na linha', () => {
  const r = satNucleo(...imagem(260, 260, 0.25, 10, 4.5, 2.5));
  assert.ok(!r.erro, r.erro);
  assert.ok(Math.abs(r.entrelinha - 4.5) < 0.25, 'entrelinha ' + r.entrelinha);
  assert.ok(Math.abs(r.dist - 2.5) < 0.2, 'distância ' + r.dist);
  const daz = Math.abs(((r.azimute - 10 + 90) % 180) - 90);
  assert.ok(daz < 4, 'azimute ' + r.azimute);
});

test('terreno sem linhas: não inventa valores', () => {
  const W = 200, H = 200, px = new Uint8ClampedArray(W * H * 4), dentro = new Uint8Array(W * H).fill(1);
  let s = 7; for (let i = 0; i < W * H; i++) { s = (s * 16807) % 2147483647; px[i * 4] = 120 + (s % 60); px[i * 4 + 1] = 100 + ((s >> 8) % 60); px[i * 4 + 3] = 255; }
  const r = satNucleo(px, W, H, dentro, 0.25);
  assert.ok(r.erro, 'devia dizer que não encontrou linhas');
});
