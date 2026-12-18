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

test('comandos assinados no AgroDR são verificados no Raspberry', async () => {
  const kp = await subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const outra = await subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const jwk = await subtle.exportKey('jwk', kp.publicKey);
  const agora = Date.now();
  const assinar = async (ped, k) => b64u(await subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, (k || kp).privateKey, new TextEncoder().encode(canon(ped))));
  const ped = (o) => { const { n, ...resto } = o || {}; return { v: 1, d: 'disp-1', acao: 'programa', programa: 'Encosta — manhã', n: 'a1b2c3d4e5f60718' + (n || ''), t: agora, ...resto }; };
  const casos = [
    { nome: 'válido', c: { pedido: ped(), assinatura: await assinar(ped()) } },
    { nome: 'repetido', c: { pedido: ped(), assinatura: await assinar(ped()) } },
    { nome: 'alterado', c: { pedido: { ...ped({ n: 'x2' }), acao: 'parar' }, assinatura: await assinar(ped({ n: 'x2' })) } },
    { nome: 'outra chave', c: { pedido: ped({ n: 'x3' }), assinatura: await assinar(ped({ n: 'x3' }), outra) } },
    { nome: 'fora de prazo', c: { pedido: ped({ n: 'x4', t: agora - 5 * 60000 }), assinatura: await assinar(ped({ n: 'x4', t: agora - 5 * 60000 })) } },
    { nome: 'outro dispositivo', c: { pedido: ped({ n: 'x5', d: 'disp-2' }), assinatura: await assinar(ped({ n: 'x5', d: 'disp-2' })) } },
    { nome: 'ação proibida', c: { pedido: ped({ n: 'x6', acao: 'abrir_setor' }), assinatura: await assinar(ped({ n: 'x6', acao: 'abrir_setor' })) } },
  ];
  const r = py(`
cfg = {'comandos': True, 'dispositivo': 'disp-1', 'chaves': [{'x': D['jwk']['x'], 'y': D['jwk']['y']}]}
cfg['chaves'][0]['id'] = A.impressao(cfg['chaves'][0])
cm = A.Comandos(cfg, DIR + '/nonces.json')
out = {}
for k in D['casos']:
    c = dict(k['c']); c['chave'] = cfg['chaves'][0]['id']
    out[k['nome']] = cm.validar(c, D['agora'])
cfg['comandos'] = False
c = dict(D['casos'][0]['c']); c['chave'] = cfg['chaves'][0]['id']; c['pedido'] = dict(c['pedido'], n='zzzzzzzzzzzzzzzz9')
out['desligados'] = cm.validar(c, D['agora'])
print(json.dumps(out))`, { jwk: { x: jwk.x, y: jwk.y }, casos, agora });
  assert.equal(r['válido'], null);
  assert.match(r.repetido, /repetido/);
  assert.match(r.alterado, /Assinatura inválida/);
  assert.match(r['outra chave'], /Assinatura inválida/);
  assert.match(r['fora de prazo'], /fora de prazo/);
  assert.match(r['outro dispositivo'], /inválido para este sistema/);
  assert.match(r['ação proibida'], /inválido/);
  assert.match(r.desligados, /desligados/);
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
  assert.equal(r.ev.filter((e) => e.tipo === 'alarme').length, 1);
  assert.equal(r.ev.filter((e) => e.tipo === 'modo').length, 1);
  assert.equal(r.resumo.em_rega.length, 1);
  assert.ok(!JSON.stringify(r).includes('1234'), 'a senha do painel nunca sai');
});

test('painel 2026-12-18.1: regas registadas pelo painel, nomes da API e pausa', () => {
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
  const modo = r.ev.filter((e) => e.tipo === 'modo');
  assert.equal(modo.length, 1);
  assert.deepEqual(modo[0].dados, { de: 'automatico', para: 'paragem' }, 'INTEGRACAO.md: modo paragem');
  assert.equal(r.parado, 'paragem');
  assert.deepEqual(r.ev.filter((e) => e.tipo === 'alarme').map((e) => e.dados.sev).sort(), ['alta', 'media'], 'INTEGRACAO.md: gravidade alta / media');
  assert.deepEqual(r.resumo.alarmes.map((a) => a.sev), ['alta', 'media']);
  assert.equal(Date.parse(r.resumo.pausa.desde), t0 + 10 * 60000);
  assert.equal(r.resumo.programas[0].repeticoes, 3);
  assert.equal(Date.parse(r.resumo.programas[0].suspenso_ate), t0 + 86400000);
});
