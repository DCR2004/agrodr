// Menu Rega (agrodr-rega.js), sem navegador: com um RegaDR (API 2) o AgroDR só gere programas (sem botões de
// comando); noutros sistemas, pausa, programas suspensos, rega pulsada e modo «paragem»; o volume (m³) de cada
// rega no caderno de campo.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url), INTL = require('../intl.js'), CALC = require('../calc.js');

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
const codigo = readFileSync(join(raiz, 'agrodr-rega.js'), 'utf8');
const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function carregarModulo(eventos, sts, atvs, fichas) {
  const gravados = [], setores = sts || [{ id: 's1', nome: 'Setor 1', subs: ['sub1'] }];
  const ls = new Map();
  const F = { sub: [], parc: [], prod: [], ...(fichas || {}) };
  const AG = {
    usaveis: (c, sel) => CALC.usaveis({ [c]: AG.L(c), parc: F.parc }, c, sel), emUso: (c, o) => CALC.emUso({ parc: F.parc }, c, o), nomeUso: (c, o) => esc(o.nome),
    L: (c) => (F[c] ? F[c].slice() : c === 'setor' ? setores.slice() : c === 'atv' ? (atvs || []).slice() : []), esc, N: (v) => (Number.isFinite(+v) ? +v : 0), hoje: () => '2026-12-18', toast: () => {},
    ls: { get: (k) => ls.get(k), set: (k, v) => ls.set(k, v) }, RENDER: { rega: () => ({ h: '<p>rega base</p>' }) }, VIEWS: [], SCH: { setor: { f: [['nome', 'Nome']] } },
    IDB: { get: async () => null }, ST: { data: { atv: new Map(), setor: new Map(), sub: new Map(F.sub.map((s) => [s.id, s])) }, meta: { exp: 'e1', desde: '2026-12-18T00:00:00Z' } }, ACTS: {}, ON: { submit: {}, change: [], click: [], input: [] }, render: () => {},
    gravar: async (col, o) => { gravados.push(o); return o.id || 'novo'; }, eAdmin: () => false, regaSetores: () => '', tabelaGen: () => '',
    bdCli: () => ({ sessao: { user: { id: 'u1' } }, rest: async (q) => (q.startsWith('membros') ? [{ papel: 'dono' }] : q.startsWith('rega_eventos') ? (q.includes('tipo=eq.rega&') && q.includes('id=gt.0') ? eventos : []) : []), rpc: async () => ({}) }),
    bdConf: () => ({ exp: 'e1', url: 'https://exemplo', chave: 'anon' }),
  };
  const window = { AG, AGDR: {} };
  const ctx = { window, INTL, C: { emUso: CALC.emUso, foraDesde: CALC.foraDesde, usavaSe: CALC.usavaSe, nq: (n, um, v) => n + ' ' + (n === 1 ? um : v), ePrepTanque: (a) => !!a && (a.tipo === 'tanque' || (a.tipo === 'rega' && a.operacao === 'Preparação do tanque de fertirrega')) }, document: { getElementById: () => null, hidden: true }, location: { hash: '' }, navigator: { userAgent: 'teste' },
    setInterval: () => 0, setTimeout: () => 0, crypto: globalThis.crypto, btoa, atob, TextEncoder, confirm: () => false, console };
  vm.runInNewContext(codigo, ctx);
  return { AG, R: window.AGDR.rega, AGDR: window.AGDR, gravados };
}

const agora = Date.now();
const iso = (ms) => new Date(ms).toISOString();
const disp = (estado, tipo) => ({ id: 'd1', nome: 'RegaDR', tipo: tipo || 'regadr', comandos: true, chaves: [{ id: 'k1' }], estado_em: iso(agora - 30000), versao: 'agrodr-ligacao 1.1.0', estado });
const prog = (extra) => ({ nome: 'Manhã', tipo: 'rega', hora: '06:00', dias: [1, 1, 1, 1, 1, 1, 1], setores: ['Setor 1'], dur: '20 min', ativo: true, ...extra });
const menu = (R, AG, estado, tipo) => {
  Object.assign(R.ST, { exp: 'e1', disp: [disp(estado, tipo)], carregado: Date.now(), papel: 'dono', chave: { id: 'k1', nome: 'teste' }, aberto: 'd1', erro: '' });
  return AG.RENDER.rega({}).h;
};

test('menu Rega: o AgroDR só comunica com o RegaDR (ligações de outro tipo não aparecem e não têm comandos)', () => {
  const { AG, R } = carregarModulo([]);
  const h = menu(R, AG, { modo: 'automatico', programas: [prog()], em_rega: [] }, 'agronic');
  assert.doesNotMatch(h, /data-act="rega-cmd"/);
  assert.doesNotMatch(h, /Agrónic/);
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

test('regas do RegaDR: um setor ou uma subparcela arquivados não recebem regas novas; as de antes de arquivar ainda entram', async () => {
  const ev = (n, dia, setor) => ({ id: n, dispositivo: 'd1', chave: 'x|' + n, quando: dia + 'T06:00:00+00:00', dados: { setor, inicio: dia + 'T06:00:00+00:00', fim: dia + 'T06:10:00+00:00', minutos: 10 } });
  const sts = [{ id: 's1', nome: 'Setor 1', subs: ['a', 'b'] }, { id: 's2', nome: 'Setor 2', subs: ['b'] }, { id: 's3', nome: 'Setor 3', subs: ['a'], visivel: 'Não', arquivado_em: '2026-12-10' }];
  const fichas = { sub: [{ id: 'a', nome: 'A', parcela: 'Norte' }, { id: 'b', nome: 'B', parcela: 'Sul' }], parc: [{ id: 'p2', nome: 'Sul', arquivado: 'Sim', arquivado_em: '2026-12-15' }] };
  const { AG, R, gravados } = carregarModulo([ev(1, '2026-12-18', 'Setor 1'), ev(2, '2026-12-18', 'Setor 2'), ev(3, '2026-12-14', 'Setor 2'), ev(4, '2026-12-18', 'Setor 3'), ev(5, '2026-12-09', 'Setor 3')], sts, [], fichas);
  await R.carregar(true);
  assert.deepEqual(gravados.map((g) => [g.data, g.setor, [...g.subs]]), [['2026-12-18', 's1', ['a']], ['2026-12-14', 's2', ['b']], ['2026-12-09', 's3', ['a']]]);
  assert.match(AG.RENDER.rega({}).h, /setores arquivados: Setor 2, Setor 3/);
});

test('regas do RegaDR: as apagadas não voltam, quem só pode ver não as regista e, antes de receber os registos da conta, espera', async () => {
  const ev = (id, ch) => ({ id, dispositivo: 'd1', chave: ch, quando: '2026-12-18T06:00:00+00:00', dados: { setor: 'Setor 1', inicio: '2026-12-18T06:00:00+00:00', fim: '2026-12-18T06:10:00+00:00', minutos: 10 } });
  const novo = () => { const x = carregarModulo([ev(1, 'a'), ev(2, 'b')]), k0 = x.AG.bdCli(); x.apagadas = []; x.AG.bdCli = () => ({ ...k0, rest: async (q) => (q.startsWith('registos') ? x.apagadas : k0.rest(q)) }); return x; };
  const m = novo(); m.apagadas = [{ id: 'rdr-d1-a' }]; await m.R.carregar(true); assert.deepEqual(m.gravados.map((o) => o.id), ['rdr-d1-b'], 'apagada noutro computador');
  const l = novo(); l.AGDR.podeGravar = () => false; await l.R.carregar(true); assert.equal(l.gravados.length, 0, 'leitor'); assert.equal(l.AG.ls.get('rega_ev_e1'), undefined, 'o leitor não marca os eventos como tratados');
  const s = novo(); s.AG.ST.meta.desde = ''; await s.R.carregar(true); assert.equal(s.gravados.length, 0, 'antes da primeira sincronização'); s.AG.ST.meta.lido = true; await s.R.carregar(true); assert.equal(s.gravados.length, 2);
  const u = novo(); await u.R.carregar(true); u.AG.bdConf = () => ({ exp: 'e2', url: 'https://exemplo', chave: 'anon' }); u.R.ST.disp = [{ id: 'da outra unidade' }]; await u.R.carregar(true); assert.ok(!(u.R.ST.disp || []).some((x) => x.id === 'da outra unidade'), 'ao trocar de unidade não fica o painel da anterior'); assert.equal(u.gravados.length, 2);
});

const J = (x) => JSON.parse(JSON.stringify(x));
// ---------- API 2: programas geridos no AgroDR (REGADR.md, secção 4) ----------
const CAT = { setores: [{ nome: 'Setor 1', limpeza_filtros: true }, { nome: 'Setor 2' }], bombas: [{ nome: 'Furo' }], depositos_fert: [{ nome: 'Depósito 1', litros_min: 2.5 }, { nome: 'Depósito 2', litros_min: 0 }], prerega_min: 5, posrega_min: 4, limites: { programas: 100, nome: 60, repeticoes: 10, duracao_min: 1499 } };

test('API 2: valores por omissão e regras do formulário (secção 5.2)', () => {
  const { R } = carregarModulo([]);
  const d0 = R.defPorOmissao(CAT, [{ nome: 'Programa 1' }]);
  assert.equal(d0.nome, 'Programa 2', 'o primeiro nome livre');
  assert.equal(d0.hora, '06:00'); assert.equal(d0.duracao_min, 20); assert.equal(d0.execucao, 'sequencial');
  assert.deepEqual(J(d0.bombas), ['Furo']); assert.deepEqual(J(d0.fertirrega.depositos), []); assert.equal(d0.repeticoes, 1);
  assert.equal(d0.dias.filter(Boolean).length, 7); assert.equal(d0.limpar_filtros_no_fim, false); assert.equal(d0.ativo, true);
  const ok = { ...d0, setores: ['Setor 1'] };
  assert.deepEqual(J(R.validarPrograma(ok, CAT), [], ''), []);
  const v = (x, progs, atual) => R.validarPrograma({ ...ok, ...x }, CAT, progs || [], atual || '').join(' | ');
  assert.match(v({ setores: [] }), /pelo menos um setor/);
  assert.match(v({ setores: ['Setor 9'] }), /não existe no painel: Setor 9/);
  assert.match(v({ setores: ['Setor 1', 'Setor 1'] }), /repetidos/);
  assert.match(v({ hora: '24:00' }), /00:00 e 23:59/);
  assert.match(v({ duracao_min: 1500 }), /1 a 1499/);
  assert.match(v({ nome: 'A "b"' }), /aspas/);
  assert.match(v({}, [{ nome: 'programa 2' }]), /Já existe/);
  assert.equal(v({}, [{ nome: 'Programa 2' }], 'Programa 2'), '', 'ao alterar, o próprio nome não conta');
  assert.match(v({ bombas: [] }), /gravidade/, 'sem bomba pede confirmação');
  assert.equal(v({ bombas: [], sem_bomba: true }), '');
  assert.match(v({ repeticoes: 3, pausa_min: 0 }), /pelo menos 1 minuto/);
  assert.match(v({ repeticoes: 1, pausa_min: 5 }), /pausa entre regas é 0/);
  assert.match(v({ setores: ['Setor 2'], limpar_filtros_no_fim: true }), /limpeza de filtros/);
  assert.equal(v({ setores: ['Setor 1'], limpar_filtros_no_fim: true }), '');
  assert.match(v({ fertirrega: { depositos: ['Depósito 9'], modo: 'simultaneo' } }), /não existe no painel: Depósito 9/);
});

test('API 2: Alterar/Apagar/Novo só para o dono, com chave autorizada, comandos ligados e sem programas incompletos', () => {
  const { AG, R } = carregarModulo([]);
  const def = { nome: 'Manhã', ativo: true, dias: [true, true, true, true, true, true, true], hora: '06:00', duracao_min: 20, execucao: 'sequencial', setores: ['Setor 1'], bombas: ['Furo'], sem_bomba: false, fertirrega: { depositos: ['Depósito 1'], modo: 'simultaneo' }, repeticoes: 1, pausa_min: 0, limpar_filtros_no_fim: false };
  const est = (x) => ({ api: 2, modo: 'automatico', programas: [{ nome: 'Manhã', tipo: 'rega', versao: 'v1', gerivel: true, def }, { nome: 'Limpeza', tipo: 'limpeza', versao: 'q', gerivel: false }], catalogo: CAT, ...x });
  const h = menu(R, AG, est());
  assert.match(h, /data-act="pf-novo"/); assert.match(h, /data-act="pf-alterar" data-d="d1" data-p="Manhã"/); assert.match(h, /data-act="pf-apagar"/);
  assert.match(h, /Limpeza dos filtros · só no painel/);
  assert.match(h, /Depósito 1/);
  const inc = menu(R, AG, est({ programas_incompletos: true }));
  assert.match(inc, /Há demasiados programas para editar daqui; edite-os no painel\./);
  assert.doesNotMatch(inc, /data-act="pf-/);
  const v1 = menu(R, AG, est({ api: 1 }));
  assert.doesNotMatch(v1, /data-act="pf-/); assert.match(v1, /2026-12-18\.2/);
  R.ST.disp = [disp(est())]; R.ST.papel = 'membro'; R.ST.carregado = Date.now();
  assert.doesNotMatch(AG.RENDER.rega({}).h, /data-act="pf-/, 'quem não é dono só vê');
  R.ST.papel = 'dono'; R.ST.chave = { id: 'outra' };
  assert.doesNotMatch(AG.RENDER.rega({}).h, /data-act="pf-/, 'chave não autorizada no Raspberry');
});

test('API 2: pedidos em curso bloqueiam o programa; pendentes podem ser cancelados', () => {
  const { AG, R } = carregarModulo([]);
  const def = { nome: 'Manhã', ativo: true, dias: [true, true, true, true, true, true, true], hora: '06:00', duracao_min: 20, execucao: 'sequencial', setores: ['Setor 1'], bombas: ['Furo'], sem_bomba: false, fertirrega: { depositos: [], modo: 'simultaneo' }, repeticoes: 1, pausa_min: 0, limpar_filtros_no_fim: false };
  R.ST.cmds = { d1: [
    { id: 'c1', estado: 'pendente', criado_em: iso(agora - 60000), pedido: { v: 2, acao: 'programa_gravar', programa: 'Manhã', def: JSON.stringify(def) } },
    { id: 'c2', estado: 'recusado', criado_em: iso(agora - 120000), resultado: 'A versão mudou no painel.', pedido: { v: 2, acao: 'programa_gravar', def: JSON.stringify({ ...def, nome: 'Tarde' }) } },
  ] };
  const h = menu(R, AG, { api: 2, programas: [{ nome: 'Manhã', tipo: 'rega', versao: 'v1', gerivel: true, def }], catalogo: CAT });
  assert.match(h, /pedido à espera do RegaDR/);
  assert.doesNotMatch(h, /data-act="pf-alterar"/, 'um pedido de cada vez por programa');
  assert.match(h, /data-act="rega-cancelar" data-id="c1"/);
  assert.doesNotMatch(h, /data-id="c2"/, 'só os pendentes se cancelam');
  assert.match(h, /«Tarde»/, 'nome do programa lido da definição do pedido');
  assert.match(h, /A versão mudou no painel\./);
  assert.match(h, /À espera do RegaDR/);
});

test('fertirrega do RegaDR: uma fertilização por setor, litros pela área, produtos do depósito', async () => {
  const ev = [{ id: 7, dispositivo: 'd1234567-x', chave: 'regadr|f1', quando: '2026-12-18T06:05:00+00:00', dados: { deposito: 'Depósito 1', setores: ['Setor 1', 'Setor 2'], programa: 'Manhã', inicio: '2026-12-18T06:05:00+00:00', fim: '2026-12-18T06:16:00+00:00', minutos: 11, modo: 'simultaneo', vazio: true, litros: 30, litros_estimados: true, litros_min: 2.5 } }];
  const { AG, R, gravados } = carregarModulo([], [{ id: 's1', nome: 'Setor 1', subs: ['a'] }, { id: 's2', nome: 'Setor 2', subs: ['b'] }]);
  AG.ST.data.sub = new Map([['a', { area_ha: 2 }], ['b', { area_ha: 1 }]]);
  AG.ST.data.cfg = new Map([['regadr_fert', { id: 'regadr_fert', map: { 'd1234567-x|Depósito 1': [{ p: 'nitrato', q: 0.1 }] } }]]);
  const rest = AG.bdCli().rest;
  AG.bdCli = () => ({ sessao: { user: { id: 'u1' } }, rest: async (q) => (q.startsWith('rega_eventos') && q.includes('fertirrega') && q.includes('id=gt.0') ? ev : rest(q)), rpc: async () => ({}) });
  await R.carregar(true);
  const f = gravados.filter((x) => x.tipo === 'fertilizacao');
  assert.equal(f.length, 2, 'uma atividade por setor');
  const [a, b] = f;
  assert.equal(a.operacao, 'Fertirrega'); assert.equal(a.setor, 's1'); assert.deepEqual(J(a.subs), ['a']);
  assert.equal(a.id, 'rdrf-d1234567-regadr|f1-Setor 1');
  assert.equal(a.regadr.litros, 20); assert.equal(b.regadr.litros, 10, '30 L divididos 2:1 pela área');
  assert.deepEqual(J(a.prods), [{ p: 'nitrato', q: 2 }]); assert.deepEqual(J(b.prods), [{ p: 'nitrato', q: 1 }]);
  assert.match(a.notas, /cerca de 20 L, estimado pelo RegaDR/); assert.match(a.notas, /o depósito ficou vazio/);
  assert.equal(a.regadr.litros_estimados, true);
  assert.equal(R.repartir(['X', 'Y'], 10).map((x) => x.litros).join(), '5,5', 'sem área: partes iguais');
});

test('Definições › Rega: depósitos de fertirrega → produtos, com litros por minuto', () => {
  const { R } = carregarModulo([]);
  R.ST.papel = 'dono';
  const h = R.cartaoFert(disp({ api: 2, catalogo: CAT }));
  assert.match(h, /Depósitos de fertirrega do RegaDR → produtos/);
  assert.match(h, /2,5 L\/min/);
  assert.match(h, /sem estimativa de litros: configure no painel \(Configurações → Depósitos de fertirrega → Litros por minuto\)/);
  assert.match(h, /data-act="fert-add" data-k="d1\|Depósito 2"/);
});

test('fertirrega sem caudal: usa os litros indicados no programa; sem eles, fica por indicar (aviso)', async () => {
  const ev = (id, prog) => ({ id, dispositivo: 'd1234567-x', chave: 'regadr|g' + id, quando: '2026-12-18T06:05:00+00:00', dados: { deposito: 'Depósito 2', setores: ['Setor 1'], programa: prog, inicio: '2026-12-18T06:05:00+00:00', fim: '2026-12-18T06:16:00+00:00', minutos: 11, litros: 0, litros_min: 0 } });
  const { AG, R, gravados } = carregarModulo([]);
  AG.ST.data.sub = new Map(); AG.ST.data.cfg = new Map([['regadr_fert', { id: 'regadr_fert', map: { 'd1234567-x|Depósito 2': [{ p: 'np', q: 0.2 }] }, litros_prog: { 'd1234567-x|Manhã|Depósito 2': 40 } }]]);
  const rest = AG.bdCli().rest;
  AG.bdCli = () => ({ sessao: { user: { id: 'u1' } }, rest: async (q) => (q.startsWith('rega_eventos') && q.includes('fertirrega') && q.includes('id=gt.0') ? [ev(1, 'Manhã'), ev(2, 'Tarde')] : rest(q)), rpc: async () => ({}) });
  await R.carregar(true);
  const [a, b] = gravados.filter((x) => x.tipo === 'fertilizacao');
  assert.equal(a.regadr.litros, 40); assert.equal(a.regadr.origem_litros, 'indicado no programa'); assert.deepEqual(J(a.prods), [{ p: 'np', q: 8 }]);
  assert.equal(b.regadr.litros_pendentes, true, 'sem litros no programa: por indicar'); assert.equal(b.prods, undefined); assert.match(b.notas, /litros por indicar/);
});

test('fertirrega: a preparação do tanque mais recente do depósito manda sobre a configuração', () => {
  const atvs = [
    { id: 't1', tipo: 'tanque', data: '2026-05-01', deposito_fert: 'd1|Depósito 1', volume_l: 1000, prods: [{ p: 'pA', q: 50 }] },
    { id: 't2', tipo: 'tanque', data: '2026-06-01', deposito_fert: 'd1|Depósito 1', volume_l: 500, prods: [{ p: 'pB', q: 100 }] },
  ];
  const { AGDR } = carregarModulo([], null, atvs);
  assert.deepEqual(AGDR.prodsDepositoFert('d1', 'Depósito 1', '2026-06-15').map((x) => [x.p, x.q]), [['pB', 0.2]]);
  assert.deepEqual(AGDR.prodsDepositoFert('d1', 'Depósito 1', '2026-05-20').map((x) => [x.p, x.q]), [['pA', 0.05]]);
  assert.equal(AGDR.prodsDepositoFert('d1', 'Depósito 2', '2026-06-15').length, 0);
});

test('fertirrega: a preparação do tanque feita como operação da Rega/Fertirrega também conta', () => {
  const atvs = [{ id: 't3', tipo: 'rega', operacao: 'Preparação do tanque de fertirrega', data: '2026-07-01', deposito_fert: 'd1|Depósito 1', volume_l: 200, prods: [{ p: 'pC', q: 10 }] }];
  const { AGDR } = carregarModulo([], null, atvs);
  assert.deepEqual(AGDR.prodsDepositoFert('d1', 'Depósito 1', '2026-07-02').map((x) => [x.p, x.q]), [['pC', 0.05]]);
});

test('fertirrega do RegaDR com a mistura de um tanque preparado: os produtos ficam ligados ao tanque (o stock só desconta uma vez)', async () => {
  const ev = [{ id: 8, dispositivo: 'd1234567-x', chave: 'regadr|f2', quando: '2026-12-18T06:05:00+00:00', dados: { deposito: 'Depósito 1', setores: ['Setor 1'], programa: 'Manhã', inicio: '2026-12-18T06:05:00+00:00', fim: '2026-12-18T06:16:00+00:00', minutos: 11, litros: 50 } }];
  const tq = [{ id: 'tq1', tipo: 'rega', operacao: 'Preparação do tanque de fertirrega', data: '2026-12-10', deposito_fert: 'd1234567-x|Depósito 1', volume_l: 500, prods: [{ p: 'nitrato', q: 25 }] }];
  const { AG, R, gravados } = carregarModulo([], [{ id: 's1', nome: 'Setor 1', subs: ['a'] }], tq);
  AG.ST.data.sub = new Map([['a', { area_ha: 1 }]]);
  const rest = AG.bdCli().rest;
  AG.bdCli = () => ({ sessao: { user: { id: 'u1' } }, rest: async (q) => (q.startsWith('rega_eventos') && q.includes('fertirrega') && q.includes('id=gt.0') ? ev : rest(q)), rpc: async () => ({}) });
  await R.carregar(true);
  const f = gravados.filter((x) => x.tipo === 'fertilizacao');
  assert.equal(f.length, 1);
  assert.deepEqual(J(f[0].prods), [{ p: 'nitrato', q: 2.5, tanque: 'tq1' }], '50 L × 25 kg / 500 L, ligado ao tanque');
});
