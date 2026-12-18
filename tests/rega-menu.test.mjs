// Menu Rega (agrodr-rega.js), sem navegador: com um RegaDR (API 2) o AgroDR só gere programas (sem botões de
// comando); noutros sistemas, pausa, programas suspensos, rega pulsada e modo «paragem»; o volume (m³) de cada
// rega no caderno de campo.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
const codigo = readFileSync(join(raiz, 'agrodr-rega.js'), 'utf8');
const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function carregarModulo(eventos) {
  const gravados = [], setores = [{ id: 's1', nome: 'Setor 1', subs: ['sub1'] }];
  const ls = new Map();
  const AG = {
    L: (c) => (c === 'setor' ? setores.slice() : []), esc, N: (v) => (Number.isFinite(+v) ? +v : 0), hoje: () => '2026-12-18', toast: () => {},
    ls: { get: (k) => ls.get(k), set: (k, v) => ls.set(k, v) }, RENDER: { rega: () => ({ h: '<p>rega base</p>' }) }, VIEWS: [], SCH: { setor: { f: [['nome', 'Nome']] } },
    IDB: { get: async () => null }, ST: { data: { atv: new Map(), setor: new Map() } }, ACTS: {}, ON: { submit: {}, change: [], click: [], input: [] }, render: () => {},
    gravar: async (col, o) => { gravados.push(o); }, eAdmin: () => false, regaSetores: () => '', tabelaGen: () => '',
    bdCli: () => ({ sessao: { user: { id: 'u1' } }, rest: async (q) => (q.startsWith('membros') ? [{ papel: 'dono' }] : q.startsWith('rega_eventos') ? (q.includes('id=gt.0') ? eventos : []) : []), rpc: async () => ({}) }),
    bdConf: () => ({ exp: 'e1', url: 'https://exemplo', chave: 'anon' }),
  };
  const window = { AG, AGDR: {} };
  const ctx = { window, C: {}, document: { getElementById: () => null, hidden: true }, location: { hash: '' }, navigator: { userAgent: 'teste' },
    setInterval: () => 0, setTimeout: () => 0, crypto: globalThis.crypto, btoa, atob, TextEncoder, confirm: () => false, console };
  vm.runInNewContext(codigo, ctx);
  return { AG, R: window.AGDR.rega, gravados };
}

const agora = Date.now();
const iso = (ms) => new Date(ms).toISOString();
const disp = (estado, tipo) => ({ id: 'd1', nome: 'RegaDR', tipo: tipo || 'regadr', comandos: true, chaves: [{ id: 'k1' }], estado_em: iso(agora - 30000), versao: 'agrodr-ligacao 1.1.0', estado });
const prog = (extra) => ({ nome: 'Manhã', tipo: 'rega', hora: '06:00', dias: [1, 1, 1, 1, 1, 1, 1], setores: ['Setor 1'], dur: '20 min', ativo: true, ...extra });
const menu = (R, AG, estado, tipo) => {
  Object.assign(R.ST, { disp: [disp(estado, tipo)], carregado: Date.now(), papel: 'dono', chave: { id: 'k1', nome: 'teste' }, aberto: 'd1', erro: '' });
  return AG.RENDER.rega({}).h;
};

test('menu Rega, outros sistemas (Agrónic): pausa, programa suspenso, rega pulsada e «Iniciar agora» só quando o sistema o aceita', () => {
  const { AG, R } = carregarModulo([]);
  const m = (estado) => menu(R, AG, estado, 'agronic');
  const normal = m({ modo: 'automatico', programas: [prog({ repeticoes: 3 })], em_rega: [] });
  assert.match(normal, /3 regas/);
  assert.match(normal, /data-a="programa" data-p="Manhã"/, 'em automático, sem pausa nem suspensão, pode iniciar');
  assert.doesNotMatch(normal, /Rega em pausa/);
  assert.doesNotMatch(normal, /data-a="automatico"/, 'em automático não mostra «Repor o modo automático»');
  const suspenso = m({ modo: 'automatico', programas: [prog({ suspenso_ate: iso(agora + 3600000) })] });
  assert.match(suspenso, /suspenso até/);
  assert.doesNotMatch(suspenso, /data-a="programa"/, 'programa suspenso: sem «Iniciar agora»');
  const suspensoPassado = m({ modo: 'automatico', programas: [prog({ suspenso_ate: iso(agora - 60000) })] });
  assert.doesNotMatch(suspensoPassado, /suspenso até/);
  assert.match(suspensoPassado, /data-a="programa"/);
  const pausa = m({ modo: 'automatico', programas: [prog()], pausa: { desde: '2026-12-18T06:10:00+00:00' } });
  assert.match(pausa, /Rega em pausa no painel desde 06:10/);
  assert.doesNotMatch(pausa, /data-a="programa"/, 'rega em pausa: sem «Iniciar agora»');
  const manual = m({ modo: 'manual', programas: [prog()] });
  assert.match(manual, /Modo: <b>Manual/);
  assert.match(manual, /data-a="automatico"/, 'em manual pode repor o automático');
  assert.doesNotMatch(manual, /data-a="programa"/);
  for (const md of ['paragem', 'desligado']) {
    const parado = m({ modo: md, programas: [prog()] });
    assert.match(parado, /Modo: <b>Desligado \(manutenção\)/, md);
    assert.doesNotMatch(parado, /data-a="automatico"/, md + ': o automático só se repõe no local');
    assert.match(parado, /só se repõe no local/);
    assert.match(parado, /data-a="parar"/);
  }
});

test('menu Rega, RegaDR (API 2): o AgroDR só gere programas — sem parar, repor o automático nem iniciar', () => {
  const { AG, R } = carregarModulo([]);
  const def = { nome: 'Manhã', ativo: true, dias: [true, false, true, false, true, false, false], hora: '06:30', duracao_min: 90, execucao: 'sequencial', setores: ['Setor 1', 'Setor 2'], bombas: ['Furo'], sem_bomba: false, fertirrega: { depositos: [], modo: 'simultaneo' }, repeticoes: 2, pausa_min: 30, limpar_filtros_no_fim: false };
  for (const modo of ['automatico', 'manual', 'paragem']) {
    const h = menu(R, AG, { api: 2, modo, programas: [{ nome: 'Manhã', tipo: 'rega', versao: 'v1', gerivel: true, def }], catalogo: {} }, 'regadr');
    assert.doesNotMatch(h, /data-act="rega-cmd"/, modo + ': nenhum botão de comando');
    assert.match(h, /<td>06:30<\/td>/, 'hora lida da definição do programa');
    assert.match(h, /S · Q · S · ·/, 'dias lidos da definição');
    assert.match(h, /Setor 1, Setor 2/);
    assert.match(h, /1 h 30 min/);
    assert.match(h, /2 regas/);
  }
  const desat = menu(R, AG, { api: 2, modo: 'automatico', programas: [{ nome: 'Manhã', tipo: 'rega', versao: 'v1', gerivel: true, def: { ...def, ativo: false } }] }, 'regadr');
  assert.match(desat, /desativado/);
});

test('cada rega do RegaDR entra no caderno de campo com o volume', async () => {
  const ev = [
    { id: 1, dispositivo: 'd1', chave: 'regadr|a', quando: '2026-12-18T06:00:00+00:00', dados: { setor: 'Setor 1', programa: 'Manhã', inicio: '2026-12-18T06:00:00+00:00', fim: '2026-12-18T06:10:00+00:00', minutos: 10, m3: 1.25 } },
    { id: 2, dispositivo: 'd1', chave: 'regadr|b', quando: '2026-12-18T07:00:00+00:00', dados: { setor: 'Setor 1', inicio: '2026-12-18T07:00:00+00:00', fim: '2026-12-18T07:05:00+00:00', minutos: 5 } },
  ];
  const { R, gravados } = carregarModulo(ev);
  await R.carregar(true);
  assert.equal(gravados.length, 2);
  const [a, b] = gravados;
  assert.equal(a.setor, 's1');
  assert.deepEqual(a.subs, ['sub1']);
  assert.equal(a.m3, 1.25);
  assert.equal(a.regadr.m3, 1.25);
  assert.match(a.notas, /10 min · 1,25 m³\)/);
  assert.equal(a.horas_rega, 0.17);
  assert.equal(b.m3, undefined, 'sem contador não inventa volume');
  assert.doesNotMatch(b.notas, /m³/);
});
