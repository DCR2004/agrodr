// Testes do agente da ligação ao RegaDR (regadr-ligacao/agrodr_ligacao.py): assinaturas WebCrypto
// verificadas em Python, prazo, repetição, chave não autorizada, e deteção das regas por setor.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
const { subtle } = globalThis.crypto;
const canon = (o) => JSON.stringify(Object.keys(o).sort().reduce((a, k) => ((a[k] = o[k]), a), {}));
const b64u = (buf) => Buffer.from(buf).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const py = (codigo, dados) => {
  const dir = mkdtempSync(join(tmpdir(), 'rdr-'));
  writeFileSync(join(dir, 'dados.json'), JSON.stringify(dados));
  return JSON.parse(execFileSync('python3', ['-I', '-c', 'import sys, json; sys.path.insert(0, ' + JSON.stringify(join(raiz, 'regadr-ligacao')) + '); import agrodr_ligacao as A; D = json.load(open(' + JSON.stringify(join(dir, 'dados.json')) + ')); DIR = ' + JSON.stringify(dir) + '\n' + codigo], { encoding: 'utf8' }));
};

test('API 2: só pedidos assinados de gestão de programas (gravar, apagar) passam no Raspberry', async () => {
  const kp = await subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const outra = await subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const jwk = await subtle.exportKey('jwk', kp.publicKey);
  const agora = Date.now();
  const assinar = async (ped, k) => b64u(await subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, (k || kp).privateKey, new TextEncoder().encode(canon(ped))));
  const def = { nome: 'Encosta — manhã', ativo: true, dias: [true, true, true, true, true, false, false], hora: '06:00', duracao_min: 20, execucao: 'sequencial', setores: ['Setor 1'], bombas: ['Furo'], sem_bomba: false, fertirrega: { depositos: ['Depósito 1'], modo: 'simultaneo' }, repeticoes: 1, pausa_min: 0, limpar_filtros_no_fim: false };
  const ped = (o) => { const { n, ...resto } = o || {}; return { v: 2, d: 'disp-1', acao: 'programa_gravar', programa: 'Encosta — manhã', versao: 'abc123', def: JSON.stringify(def), n: 'a1b2c3d4e5f60718' + (n || ''), t: agora, ...resto }; };
  const sem = (o, ...k) => { const x = { ...o }; k.forEach((c) => delete x[c]); return x; };
  const caso = async (nome, p, k) => ({ nome, c: { pedido: p, assinatura: await assinar(p, k) } });
  const novo = sem(ped({ n: 'n1' }), 'programa', 'versao');
  const casos = [
    await caso('alterar', ped()),
    await caso('repetido', ped()),
    await caso('novo', novo),
    await caso('apagar', sem(ped({ n: 'n2', acao: 'programa_apagar' }), 'def')),
    { nome: 'alterado', c: { pedido: { ...ped({ n: 'x2' }), def: JSON.stringify({ ...def, duracao_min: 999 }) }, assinatura: await assinar(ped({ n: 'x2' })) } },
    await caso('outra chave', ped({ n: 'x3' }), outra),
    await caso('fora de prazo', ped({ n: 'x4', t: agora - 8 * 86400000 })),
    await caso('5 h depois (o RegaDR esteve sem internet)', ped({ n: 'x4b', t: agora - 5 * 3600000 })),
    await caso('outro dispositivo', ped({ n: 'x5', d: 'disp-2' })),
    await caso('parar (retirada)', { v: 1, d: 'disp-1', acao: 'parar', n: 'a1b2c3d4e5f60718x6', t: agora }),
    await caso('iniciar (retirada)', { v: 1, d: 'disp-1', acao: 'programa', programa: 'Encosta — manhã', n: 'a1b2c3d4e5f60718x7', t: agora }),
    await caso('versão 1', ped({ n: 'x8', v: 1 })),
    await caso('def não JSON', ped({ n: 'x9', def: '{nao json' })),
    await caso('def grande', ped({ n: 'x10', def: JSON.stringify({ ...def, nome: 'x'.repeat(9000) }) })),
    await caso('alterar sem versão', sem(ped({ n: 'x11' }), 'versao')),
    await caso('apagar sem nome', sem(ped({ n: 'x12', acao: 'programa_apagar' }), 'def', 'programa', 'versao')),
    await caso('apagar com def', ped({ n: 'x13', acao: 'programa_apagar' })),
    await caso('campo a mais', ped({ n: 'x14', setor: 'Setor 1' })),
  ];
  const r = py(`
cfg = {'comandos': True, 'dispositivo': 'disp-1', 'chaves': [{'x': D['jwk']['x'], 'y': D['jwk']['y']}]}
cfg['chaves'][0]['id'] = A.impressao(cfg['chaves'][0])
cm = A.Comandos(cfg, DIR + '/nonces.json')
out = {}
for k in D['casos']:
    c = dict(k['c']); c['chave'] = cfg['chaves'][0]['id']
    out[k['nome']] = cm.validar(c, D['agora'])
c = dict(D['painel']['c']); c['chave'] = cfg['chaves'][0]['id']; c['id'] = 'cmd-1'
cm.receber([c], D['agora'])
out['ao painel'] = cm.pendentes_painel()
cfg['comandos'] = False
c = dict(D['casos'][0]['c']); c['chave'] = cfg['chaves'][0]['id']; c['pedido'] = dict(c['pedido'], n='zzzzzzzzzzzzzzzz9')
out['desligados'] = cm.validar(c, D['agora'])
print(json.dumps(out))`, { jwk: { x: jwk.x, y: jwk.y }, casos, agora, painel: await caso('para o painel', ped({ n: 'p1' })) });
  assert.equal(r.alterar, null);
  assert.match(r.repetido, /repetido/);
  assert.equal(r.novo, null);
  assert.equal(r.apagar, null);
  assert.match(r.alterado, /Assinatura inválida/);
  assert.match(r['outra chave'], /Assinatura inválida/);
  assert.match(r['fora de prazo'], /fora de prazo \(assinado há mais de 7 dias\)/);
  assert.equal(r['5 h depois (o RegaDR esteve sem internet)'], null, 'um pedido espera pela próxima ligação do RegaDR');
  assert.match(r['outro dispositivo'], /inválido para este sistema/);
  assert.match(r['parar (retirada)'], /retirada: o AgroDR só gere os programas/);
  assert.match(r['iniciar (retirada)'], /retirada/);
  assert.match(r['versão 1'], /API 2/);
  assert.match(r['def não JSON'], /não é JSON/);
  assert.match(r['def grande'], /sem dados/);
  assert.match(r['alterar sem versão'], /nome e a versão/);
  assert.match(r['apagar sem nome'], /só o nome e a versão/);
  assert.match(r['apagar com def'], /só o nome e a versão/);
  assert.match(r['campo a mais'], /campos inválidos/);
  assert.match(r.desligados, /desligados/);
  assert.equal(r['ao painel'].length, 1);
  assert.deepEqual(r['ao painel'][0], { id: 'cmd-1', acao: 'programa_gravar', programa: 'Encosta — manhã', versao: 'abc123', def }, 'o painel recebe o programa já como objeto');
});

test('o agente deteta cada rega por setor e nunca envia senhas', () => {
  const t0 = Date.parse('2026-12-16T06:00:00Z');
  const base = { sistemas: [{ id: 1, modo: 'automatico' }], systemPassword: '1234', sectors: [{ n: 'Setor 1' }, { n: 'Setor 2' }], programs: [{ nome: 'Manhã', tipo: 'rega', seq: ['Setor 1', 'Setor 2'], dias: [1, 1, 1, 1, 1, 0, 0], hora: '06:00', ativo: true }], alarms: [{ data: '16/12/2026 06:10', desc: 'Pressostato acionado', sev: 'critico', estado: 'Ativo' }, { data: '15/12/2026 06:10', desc: 'antigo', estado: 'Resolvido' }] };
  const exec = (setor, inicio) => ({ ...base, execucoes: [{ tipo: 'programa', nome: 'programa "Manhã"', programaNome: 'Manhã', lista: ['Setor 1', 'Setor 2'], abertos: [setor], inicioPasso: inicio, duracaoMs: 20 * 60000 }] });
  const r = py(`
o = A.Observador(DIR + '/obs.json')
ev = []
ev += o.eventos(D['s1'], D['t0'] + 5000)
ev += o.eventos(D['s2'], D['t0'] + 20 * 60000 + 3000)
ev += o.eventos(D['fim'], D['t0'] + 45 * 60000)
res = A.resumir(D['s1'], D['t0'])
print(json.dumps({'ev': ev, 'resumo': res}))`, { t0, s1: exec('Setor 1', t0), s2: exec('Setor 2', t0 + 20 * 60000 + 1000), fim: { ...base, execucoes: [], sistemas: [{ id: 1, modo: 'manual' }] } });
  const regas = r.ev.filter((e) => e.tipo === 'rega');
  assert.equal(regas.length, 2);
  assert.equal(regas[0].dados.setor, 'Setor 1');
  assert.equal(regas[0].dados.minutos, 20);
  assert.equal(regas[1].dados.setor, 'Setor 2');
  assert.equal(regas[1].dados.minutos, 20);
  assert.equal(r.ev.filter((e) => e.tipo === 'alarme').length, 0, 'API 2: alarmes não são função do AgroDR');
  assert.equal(r.ev.filter((e) => e.tipo === 'modo').length, 0, 'API 2: mudanças de modo também não');
  assert.equal(r.resumo.alarmes, undefined);
  assert.equal(r.resumo.api, 1, 'painel antigo (sem paraAgroDR): API 1, só para ver');
  assert.equal(r.resumo.programas[0].gerivel, false);
  assert.equal(r.resumo.em_rega.length, 1);
  assert.ok(!JSON.stringify(r).includes('1234'), 'a senha do painel nunca sai');
});

test('painel 2026-12-18.1+: regas registadas pelo painel, modo paragem e pausa', () => {
  const t0 = Date.parse('2026-12-18T06:00:00Z');
  const base = { sistemas: [{ id: 1, modo: 'automatico' }], sectors: [{ n: 'Setor 1' }], alarms: [{ data: '18/12/2026 06:10', desc: 'Pressostato acionado', sev: 'critico', estado: 'Ativo' }, { data: '18/12/2026 06:11', desc: 'Depósito baixo', sev: 'aviso', estado: 'Ativo' }],
    programs: [{ nome: 'Manhã', tipo: 'rega', seq: ['Setor 1'], dias: [1, 1, 1, 1, 1, 1, 1], hora: '06:00', ativo: true, repeticoes: 3, suspensoAte: t0 + 86400000 }] };
  // rega antiga (já existia quando o agente leu o painel pela primeira vez): não se envia outra vez
  const antiga = { id: (t0 - 86400000) + '-a', setor: 'Setor 1', programa: 'Manhã', origem: 'programa', inicio: t0 - 86400000, fim: t0 - 86400000 + 600000, seg: 600, m3: 2 };
  // rega com pausa: o painel guarda 2 registos (antes e depois da pausa), cada um só com o tempo aberto
  const r1 = { id: t0 + '-a', setor: 'Setor 1', programa: 'Manhã', origem: 'programa', inicio: t0, fim: t0 + 10 * 60000, seg: 600, m3: 1.25 };
  const r2 = { id: (t0 + 15 * 60000) + '-a', setor: 'Setor 1', programa: 'Manhã', origem: 'programa', inicio: t0 + 15 * 60000, fim: t0 + 25 * 60000, seg: 600, m3: 1.25 };
  const curta = { id: (t0 + 30 * 60000) + '-a', setor: 'Setor 1', programa: '', origem: 'manual', inicio: t0 + 30 * 60000, fim: t0 + 30 * 60000 + 5000, seg: 5, m3: 0 };
  // a execução continua no painel (o método antigo daria uma rega a mais): com regasSetores não se usa
  const execs = [{ tipo: 'programa', nome: 'programa "Manhã"', programaNome: 'Manhã', abertos: ['Setor 1'], inicioPasso: t0 + 15 * 60000, duracaoMs: 20 * 60000 }];
  const r = py(`
o = A.Observador(DIR + '/obs.json')
ev = []
ev += o.eventos(D['p1'], D['t0'])
ev += o.eventos(D['p2'], D['t0'] + 26 * 60000)
ev += o.eventos(D['p2'], D['t0'] + 27 * 60000)
ev += o.eventos(D['p3'], D['t0'] + 40 * 60000)
o.gravar()
o2 = A.Observador(DIR + '/obs.json')
ev2 = o2.eventos(D['p3'], D['t0'] + 41 * 60000)
print(json.dumps({'ev': ev, 'ev2': ev2, 'resumo': A.resumir(D['pausa'], D['t0']), 'parado': A.resumir(D['p3'], D['t0'])['modo']}))`, {
    t0,
    p1: { ...base, regasSetores: [antiga], execucoes: execs },
    p2: { ...base, regasSetores: [antiga, r1, r2], execucoes: execs },
    p3: { ...base, regasSetores: [antiga, r1, r2, curta], execucoes: [], sistemas: [{ id: 1, modo: 'desligado' }] },
    pausa: { ...base, regasSetores: [], execucoes: execs, funcionamento: { pausaRega: { desde: t0 + 10 * 60000 } } },
  });
  const regas = r.ev.filter((e) => e.tipo === 'rega');
  assert.equal(regas.length, 2, 'só as 2 partes novas; a antiga e a de 5 s ficam de fora; sem duplicados');
  assert.deepEqual(regas.map((e) => e.dados.minutos), [10, 10]);
  assert.deepEqual(regas.map((e) => e.dados.m3), [1.25, 1.25]);
  assert.equal(Date.parse(regas[0].dados.inicio), t0);
  assert.equal(Date.parse(regas[1].dados.fim), t0 + 25 * 60000);
  assert.ok(regas.every((e) => e.chave.length >= 1 && e.chave.length <= 120));
  assert.notEqual(regas[0].chave, regas[1].chave);
  assert.equal(r.ev2.filter((e) => e.tipo === 'rega').length, 0, 'depois de reiniciar o agente não repete regas');
  assert.equal(r.ev.filter((e) => e.tipo === 'modo' || e.tipo === 'alarme').length, 0, 'API 2: sem alarmes nem mudanças de modo');
  assert.equal(r.parado, 'paragem', 'INTEGRACAO.md: modo paragem (no estado)');
  assert.equal(Date.parse(r.resumo.pausa.desde), t0 + 10 * 60000);
  assert.equal(r.resumo.programas[0].repeticoes, 3);
  assert.equal(Date.parse(r.resumo.programas[0].suspenso_ate), t0 + 86400000);
});

test('painel 2026-12-18.2: programas e catálogo do painel, fertirregas com litros estimados', () => {
  const t0 = Date.parse('2026-12-18T06:00:00Z');
  const def = { nome: 'Manhã', ativo: true, dias: [true, true, true, true, true, true, true], hora: '06:00', duracao_min: 20, execucao: 'sequencial', setores: ['Setor 1'], bombas: ['Furo'], sem_bomba: false, fertirrega: { depositos: ['Depósito 1'], modo: 'simultaneo' }, repeticoes: 1, pausa_min: 0, limpar_filtros_no_fim: false };
  const pa = { api: 2, painel: '2026-12-18.2', programas: [{ nome: 'Manhã', tipo: 'rega', versao: 'v1abc', gerivel: true, def, a_decorrer: false, suspenso_ate: t0 + 3600000 }, { nome: 'Limpeza', tipo: 'limpeza', versao: 'v2', gerivel: false, a_decorrer: false }],
    catalogo: { setores: [{ nome: 'Setor 1', reserva: false, limpeza_filtros: true }], bombas: [{ nome: 'Furo' }], depositos_fert: [{ nome: 'Depósito 1', litros_min: 2.5 }], prerega_min: 5, posrega_min: 4, limites: { programas: 100, nome: 60, repeticoes: 10, duracao_min: 1499 } } };
  const f = (id, inicio, seg, litros, extra) => ({ id, deposito: 'Depósito 1', programa: 'Manhã', origem: 'programa', setores: ['Setor 1'], modo: 'simultaneo', inicio, fim: inicio + seg * 1000, seg, litros, caudal: litros === null ? 0 : 2.5, vazio: false, ...(extra || {}) });
  const antiga = f('a', t0 - 86400000, 600, 25);
  const nova = f('b', t0, 660, 27.5, { vazio: true });
  const semCaudal = f('c', t0 + 3600000, 300, null);
  const curta = f('d', t0 + 7200000, 5, 0.2);
  const base = { sistemas: [{ id: 1, modo: 'automatico' }], sectors: [{ n: 'Setor 1' }], systemPassword: '9876', paraAgroDR: pa };
  const r = py(`
o = A.Observador(DIR + '/obs.json')
ev = []
ev += o.eventos(D['p1'], D['t0'])
ev += o.eventos(D['p2'], D['t0'] + 60000)
ev += o.eventos(D['p2'], D['t0'] + 120000)
grande = dict(D['p2']); grande['paraAgroDR'] = dict(D['p2']['paraAgroDR'], programas=[dict(D['p2']['paraAgroDR']['programas'][0], nome='P%d' % i) for i in range(200)])
print(json.dumps({'ev': ev, 'resumo': A.resumir(D['p2'], D['t0']), 'grande': A.resumir(grande, D['t0']),
  'aceita': [A.aceita_fertirregas(x) for x in [{'ok': True}, {'eventos': ['rega']}, {'eventos': ['rega', 'fertirrega']}, None]]}))`, {
    t0, p1: { ...base, fertirregas: [antiga] }, p2: { ...base, fertirregas: [antiga, nova, semCaudal, curta] } });
  const fe = r.ev.filter((e) => e.tipo === 'fertirrega');
  assert.equal(fe.length, 2, 'a antiga (já existia) e a de 5 s ficam de fora; sem repetir');
  assert.deepEqual(fe[0].dados.setores, ['Setor 1']);
  assert.equal(fe[0].dados.deposito, 'Depósito 1');
  assert.equal(fe[0].dados.minutos, 11);
  assert.equal(fe[0].dados.litros, 27.5);
  assert.equal(fe[0].dados.litros_estimados, true, 'litros sempre marcados como estimados');
  assert.equal(fe[0].dados.litros_min, 2.5);
  assert.equal(fe[0].dados.vazio, true);
  assert.equal(Date.parse(fe[0].dados.inicio), t0);
  assert.equal(fe[1].dados.litros, undefined, 'depósito sem litros por minuto: vai só o tempo');
  assert.ok(fe.every((e) => e.chave.length <= 120) && fe[0].chave !== fe[1].chave);
  assert.equal(r.resumo.api, 2);
  assert.deepEqual(r.resumo.programas[0].def, def, 'o programa vai tal como o painel o descreve');
  assert.equal(r.resumo.programas[0].versao, 'v1abc');
  assert.equal(Date.parse(r.resumo.programas[0].suspenso_ate), t0 + 3600000);
  assert.equal(r.resumo.programas[1].gerivel, false);
  assert.deepEqual(r.resumo.catalogo, pa.catalogo);
  assert.equal(r.resumo.painel, '2026-12-18.2');
  assert.ok(!JSON.stringify(r).includes('9876'), 'a senha do painel nunca sai');
  assert.ok(Buffer.byteLength(JSON.stringify(r.grande)) <= 60000 && r.grande.programas_incompletos === true && r.grande.programas.length === 200 && !r.grande.programas[0].def, 'estado grande: os programas vão sem a definição');
  assert.deepEqual(r.aceita, [false, false, true, false], 'as fertirregas só vão quando o servidor disser que as aceita');
});
