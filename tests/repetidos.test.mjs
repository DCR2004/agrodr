// Registos repetidos: o que conta como o mesmo registo, a comparação e a junção num só.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const C = require('../calc.js'), RP = require('../repetidos.js');

const S0 = () => ({ sub: [{ id: 's1', nome: 'Pomar', area_ha: 2 }, { id: 's2', nome: 'Vinha', area_ha: 1 }], prod: [{ id: 'p1', nome: 'Cobre', unidade: 'kg' }, { id: 'p2', nome: 'Óleo', unidade: 'L' }], trab: [{ id: 't1', nome: 'Rui', custo_hora: 10 }, { id: 't2', nome: 'Ana' }], maq: [{ id: 'm1', nome: 'Trator', custo_hora: 20 }, { id: 'm2', nome: 'Destroçador' }] });
const d = '2026-05-10';
const par = (col, a, b) => { const r = RP.par(col, { id: 'a', ...a }, { id: 'b', ...b }); assert.equal(RP.par(col, { id: 'b', ...b }, { id: 'a', ...a }), r, 'a regra tem de dar o mesmo nos dois sentidos'); return r; };

test('tratamentos: mesmo dia, uma subparcela e um produto em comum', () => {
  const a = { tipo: 'pulverizacao', operacao: 'Pulverização', data: d, subs: ['s1', 's2'], prods: [{ p: 'p1', q: 2 }, { p: 'p2', q: 1 }] };
  assert.ok(par('atv', a, { ...a, subs: ['s2'], prods: [{ p: 'p1', q: 5 }] }));
  assert.ok(!par('atv', a, { ...a, data: '2026-05-11' }), 'noutro dia não');
  assert.ok(!par('atv', { ...a, subs: ['s1'] }, { ...a, subs: ['s2'] }), 'noutra subparcela não');
  assert.ok(!par('atv', { ...a, prods: [{ p: 'p1', q: 2 }] }, { ...a, prods: [{ p: 'p2', q: 2 }] }), 'com outro produto não');
  assert.ok(!par('atv', a, { ...a, tipo: 'fertilizacao' }), 'de outro tipo não');
});

test('operações: a mesma máquina em horas que se cruzam, ou a mesma pessoa com as mesmas horas', () => {
  const a = { tipo: 'operacao', operacao: 'Triturar', data: d, subs: ['s1', 's2'], hora_ini: '18:00', hora_fim: '19:45', trab: [{ t: 't1', h: 1.75 }], maq: [{ m: 'm1', h: 1.75 }], prods: [] };
  assert.ok(par('atv', a, { ...a, subs: ['s1'], hora_fim: '18:44', trab: [{ t: 't1', h: 0.73 }], maq: [{ m: 'm1', h: 0.73 }], notas: 'Registado no trator' }), 'parte do mesmo trabalho');
  assert.ok(!par('atv', a, { ...a, hora_ini: '08:00', hora_fim: '10:00' }), 'de manhã e à tarde são dois trabalhos');
  assert.ok(!par('atv', a, { ...a, maq: [{ m: 'm2', h: 1.75 }] }), 'outra máquina');
  const p = { tipo: 'operacao', operacao: 'Poda', data: d, subs: ['s1'], hora_ini: '08:00', hora_fim: '17:00', trab: [{ t: 't1', h: 9 }], maq: [] };
  assert.ok(par('atv', p, { ...p }));
  assert.ok(!par('atv', p, { ...p, trab: [{ t: 't2', h: 9 }] }), 'outra pessoa na mesma poda');
  assert.ok(!par('atv', p, { ...p, trab: [{ t: 't1', h: 99 }] }), 'uma poda de vários dias não é a de um dia');
  assert.ok(par('atv', { ...a, trab: [], maq: [], prods: [{ p: 'p1', q: 1 }] }, a), 'o mesmo trabalho com os produtos num registo e as horas noutro');
});

test('regas, colheitas, contadores, análises e observações', () => {
  const r = { tipo: 'rega', operacao: 'Rega', data: d, subs: ['s1'], setor: 'x', hora_ini: '06:00', horas_rega: 2 };
  assert.ok(par('atv', r, { ...r })); assert.ok(!par('atv', r, { ...r, hora_ini: '20:00' }), 'duas regas no mesmo dia são normais');
  assert.ok(!par('atv', { ...r, regadr: { id: 1 } }, { ...r, regadr: { id: 2 } }), 'as do RegaDR nunca se repetem');
  const c = { tipo: 'colheita', operacao: 'Colheita', data: d, subs: ['s1'], fruta: 'Pera', kg: 900 };
  assert.ok(par('atv', c, { ...c })); assert.ok(!par('atv', c, { ...c, kg: 850 })); assert.ok(!par('atv', { ...c, lote: 'A1' }, { ...c, lote: 'A2' }));
  const k = { tipo: 'contador', data: d, contador_id: 'c1', leitura: 10, subs: [] }; assert.ok(par('atv', k, { ...k })); assert.ok(!par('atv', k, { ...k, contador_id: 'c2' }));
  const n = { tipo: 'analise', operacao: 'Análise', data: d, subs: [], notas: 'Local: 1' }; assert.ok(!par('atv', n, { ...n, notas: 'Local: 2' })); assert.ok(par('atv', n, { ...n }));
  const o = { tipo: 'observacao', operacao: 'Observação', data: d, subs: ['s1'], notas: 'Pedrado' }; assert.ok(par('atv', o, { ...o, notas: ' pedrado ' })); assert.ok(!par('atv', o, { ...o, notas: 'Psila' }));
});

test('documentos: a mesma entidade com o mesmo número', () => {
  const f = { mov: 'Saída', tipo_doc: 'Fatura', codigo: 'FT 2026/12', entidade: 'Central Frutas', nif: '500000000', data: d, linhas: [{ fruta: 'Pera', quantidade: 100, valor: 50, iva: 6 }] };
  assert.ok(par('doc', f, { ...f, codigo: 'ft2026-12', entidade: 'CENTRAL', data: '2026-05-12' }), 'o número escreve-se de várias maneiras');
  assert.ok(!par('doc', f, { ...f, codigo: 'FT 2026/13' })); assert.ok(!par('doc', f, { ...f, tipo_doc: 'Guia de remessa' })); assert.ok(!par('doc', f, { ...f, entidade: 'Outra', nif: '500000001' }));
  assert.ok(par('doc', { ...f, codigo: '' }, f), 'sem número: a mesma data e o mesmo total'); assert.ok(!par('doc', { ...f, codigo: '' }, { ...f, valor_iva: 99 }));
  const m = { mov: 'Saída', tipo_doc: 'Movimento interno', codigo: '17', entidade: 'Rui', data: d, linhas: [{ produto: 'Pera', quantidade: 278 }] };
  assert.ok(!par('doc', m, { ...m, linhas: [{ produto: 'Paletes', quantidade: 40 }] }), 'várias linhas do mesmo movimento'); assert.ok(par('doc', m, { ...m }));
});

test('compras, vendas e custos soltos; as linhas de um documento comparam-se pelo documento', () => {
  const v = { data: d, fruta: 'Pera', kg: 100, valor: 50, cliente: 'Central' };
  assert.ok(par('venda', v, { ...v, doc: 'FT 1' })); assert.ok(!par('venda', v, { ...v, kg: 120 })); assert.ok(!par('venda', { ...v, doc: 'FT 1' }, { ...v, doc: 'FT 2' }));
  assert.ok(!par('venda', { ...v, doc_id: 'x' }, { ...v, doc_id: 'x' })); assert.ok(par('venda', v, { ...v, doc_id: 'x' }), 'a venda escrita à mão e a da fatura');
  assert.ok(!RP.par('venda', { ...v, id: 'wc-venda-1-0' }, { ...v, id: 'wc-venda-2-0' }));
  const c = { data: d, desc: 'Gasóleo', cat: 'Produtos', valor: 25, subs: [] }; assert.ok(par('custo', c, { ...c })); assert.ok(!par('custo', c, { ...c, valor: 26 })); assert.ok(!par('custo', { ...c, valor: 0 }, { ...c, valor: 0 }));
  assert.ok(par('compra', { data: d, prod: 'p1', q: 5, valor: 10 }, { data: d, prod: 'p1', q: 5, fornecedor: 'Loja' }));
});

test('guardar: não se compara consigo próprio, ao editar só conta o que mudou, e o que foi confirmado não se repete', () => {
  const S = S0(), a = { id: 'a', tipo: 'pulverizacao', operacao: 'Pulverização', data: d, subs: ['s1'], prods: [{ p: 'p1', q: 2 }] }, b = { ...a, id: 'b' }; S.atv = [a, b];
  assert.deepEqual(RP.novos(S, 'atv', { ...a, id: undefined }).map((x) => x.id), ['a', 'b']);
  assert.deepEqual(RP.novos(S, 'atv', { ...a, notas: 'x' }, a), [], 'já era igual antes desta alteração');
  assert.deepEqual(RP.novos(S, 'atv', { ...a }, { ...a, data: '2026-05-01' }).map((x) => x.id), ['b'], 'mudou a data e passou a ser igual');
  assert.equal(RP.grupos(S).length, 1); a.rep_ok = ['b']; assert.equal(RP.grupos(S).length, 0); assert.deepEqual(RP.iguais(S, 'atv', b), []);
});

test('grupos: três registos iguais ficam no mesmo grupo e os documentos juntam-se por número, mesmo em datas diferentes', () => {
  const S = S0(), a = { tipo: 'operacao', operacao: 'Poda', data: d, subs: ['s1'], trab: [{ t: 't1', h: 9 }], criado: '2026-05-12' };
  S.atv = [{ ...a, id: '3' }, { ...a, id: '1', criado: '2026-05-10' }, { ...a, id: '2', criado: '2026-05-11' }, { ...a, id: '4', data: '2026-05-20' }];
  const f = { mov: 'Entrada', tipo_doc: 'Fatura', codigo: 'A1', entidade: 'Loja', valor_iva: 10 }; S.doc = [{ ...f, id: 'x', data: d }, { ...f, id: 'y', data: '2026-06-01' }];
  const g = RP.grupos(S); assert.equal(g.length, 2); assert.deepEqual(g.find((x) => x.col === 'atv').rs.map((o) => o.id), ['1', '2', '3']); assert.equal(g.find((x) => x.col === 'doc').rs.length, 2);
});

test('juntar num só: completa o que falta, junta as notas e não soma duas vezes', () => {
  const S = S0(), a = { id: 'a', tipo: 'operacao', operacao: 'Frezar', data: d, subs: ['s1'], prods: [{ p: 'p1', q: 2 }], trab: [], maq: [], notas: 'Terreno seco', fonte: 'Importação', wc: 7 };
  const b = { ...a, id: 'b', prods: [], trab: [{ t: 't1', h: 2 }], maq: [{ m: 'm1', h: 2 }], notas: 'Registado no trator', servico: 30, serv: [{ nome: 'Aluguer', custo: 30 }], por: 'Rui', rep_ok: ['z'] };
  const j = RP.juntar(a, [b]);
  assert.equal(j.id, 'a'); assert.equal(j.prods.length, 1); assert.equal(j.trab.length, 1); assert.equal(j.maq[0].h, 2); assert.equal(j.servico, 30); assert.equal(j.serv.length, 1); assert.equal(j.notas, 'Terreno seco · Registado no trator'); assert.equal(j.por, undefined); assert.equal(j.rep_ok, undefined);
  const ix = C.index({ ...S, atv: [a, b] }), st = C.stock({ ...S, atv: [a, b], compra: [] }); const k = (o) => C.custoAtv(o, ix, st, {}).total; assert.ok(Math.abs(k(j) - k(a) - k(b)) < 1e-9, 'registos que se completam: o custo não muda');
  const i = RP.juntar(b, [{ ...b, id: 'c' }]); assert.equal(i.trab.length, 1); assert.equal(i.servico, 30); assert.equal(i.notas, 'Registado no trator'); assert.equal(a.trab.length, 0, 'não mexe no original');
});

test('comparação lado a lado: nomes em vez de códigos e diferenças assinaladas', () => {
  const S = S0(), ix = C.index({ ...S, atv: [] }), a = { id: 'a', tipo: 'pulverizacao', operacao: 'Pulverização', data: d, hora_ini: '08:00', hora_fim: '10:00', subs: ['s1'], prods: [{ p: 'p1', q: 2 }], por: 'Rui', criado: '2026-05-10T10:00:00Z' };
  const t = RP.comparar('atv', [a, { ...a, id: '', prods: [{ p: 'p1', q: 3 }] }], ix, { valor: () => '10,00 €' }), de = (l) => t.find((x) => x.l === l);
  assert.deepEqual(de('Data').v, ['10/05/2026 08:00–10:00', '10/05/2026 08:00–10:00']); assert.deepEqual(de('Produtos').v, ['Cobre 2 kg', 'Cobre 3 kg']); assert.ok(de('Produtos').dif && !de('Subparcelas').dif); assert.equal(de('Custo com IVA').v[0], '10,00 €'); assert.equal(de('Área trabalhada').v[0], '2 ha'); assert.deepEqual(de('Inserido').v, ['Rui, 10/05/2026', 'a guardar agora']); assert.ok(!de('Colheita'));
});

test('fichas repetidas: mesmo NIF ou nome, junção sem perder contactos e referências atualizadas', () => {
  const S = { ent: [{ id: 'e1', nome: 'Viveiros Lda.', nif: '501 234 567', email: 'a@x.pt', tipo: 'Fornecedor' }, { id: 'e2', nome: 'VIVEIROS', nif: 'PT501234567', email: 'b@x.pt', tipo: 'Outro' }, { id: 'e3', nome: 'Viveiros Lda', nif: '509999999' }],
    prod: [{ id: 'p1', nome: 'Cobre 50', tipo: 'Fitossanitário', unidade: 'kg', stock_inicial: 2 }, { id: 'p2', nome: 'cobre-50', tipo: 'Fitossanitário', unidade: 'kg', stock_inicial: 3 }, { id: 'p3', nome: 'Cobre 50', num_aut: '1', tipo: 'Fertilizante', unidade: 'L' }],
    trab: [{ id: 't1', nome: 'Rui' }], maq: [], custo: [{ id: 'c1', fornecedor: 'VIVEIROS', desc: 'VIVEIROS' }], atv: [{ id: 'a1', prods: [{ p: 'p2', q: 1 }], serv: [{ ent: 'e2' }] }] };
  const g = RP.gruposFichas(S);
  assert.deepEqual(g.map((x) => [x.col, x.rs.map((o) => o.id).join()]), [['ent', 'e1,e2'], ['prod', 'p1,p2']], 'NIF diferentes e tipos diferentes não são a mesma ficha');
  const e = RP.juntarFicha('ent', S.ent[0], [S.ent[1]]);
  assert.equal(e.email, 'a@x.pt'); assert.deepEqual(e.contactos.map((c) => c.email), ['b@x.pt']); assert.equal(e.tipo, 'Fornecedor');
  assert.equal(RP.juntarFicha('prod', S.prod[0], [S.prod[1]]).stock_inicial, 5);
  const l = RP.ligadosFicha(S, 'ent', S.ent[1], S.ent[0]);
  assert.deepEqual(l.map(([c, n]) => [c, n.id]), [['custo', 'c1'], ['atv', 'a1']]);
  assert.equal(l[0][1].fornecedor, 'Viveiros Lda.'); assert.equal(l[0][1].desc, 'VIVEIROS', 'o texto livre não muda'); assert.equal(l[1][1].serv[0].ent, 'e1'); assert.equal(S.custo[0].fornecedor, 'VIVEIROS', 'não mexe no original');
  assert.equal(RP.ligadosFicha(S, 'prod', S.prod[1], S.prod[0])[0][1].prods[0].p, 'p1');
  assert.ok(RP.podeJuntar('prod', S.prod.slice(0, 2)) && !RP.podeJuntar('prod', [S.prod[0], S.prod[2]]));
});

test('horas a mais: a mesma pessoa em dois trabalhos à mesma hora, e a repartição pelas horas do relógio', () => {
  const a = (id, i, f, h, x) => ({ id, tipo: 'pulverizacao', data: '2026-05-04', hora_ini: i, hora_fim: f, subs: [id], trab: [{ t: 't1', h, ch: 7 }], maq: [{ m: 'm1', h }], ...x });
  const S = { atv: [a('a', '08:00', '12:00', 4), a('b', '08:00', '12:00', 4), a('c', '13:00', '15:00', 2), a('d', '08:00', '17:00', 9, { data: '2026-05-05' }), a('e', '08:00', '12:00', 9, { data: '2026-05-06' }), a('f', '08:00', '17:00', 27, { data: '2026-05-07', data_fim: '2026-05-09' })] };
  const g = RP.horasAMais(S);
  assert.deepEqual(g.map((x) => [x.data, x.rs.map((r) => r.id).join(), x.h, x.hm, x.causa]), [['2026-05-06', 'e', 5, 5, 'horario'], ['2026-05-04', 'a,b', 4, 4, 'igual']]);
  const r = RP.repartir(g[1]); assert.deepEqual(r.map((x) => [x.trab[0].h, x.maq[0].h, x.trab[0].ch]), [[2, 2, 7], [2, 2, 7]]); assert.equal(S.atv[0].trab[0].h, 4);
  assert.equal(RP.horasAMais({ atv: r }).length, 0);
  assert.equal(RP.horasAMais({ atv: S.atv.slice(0, 2).map((x) => ({ ...x, horas_ok: ['a', 'b'] })) }).length, 0, 'os que já foram confirmados não voltam');
  assert.equal(RP.horasAMais({ atv: S.atv.slice(0, 2).map((x) => ({ ...x, subs: ['s1'] })) }).length, 0, 'os que já aparecem como repetidos não contam outra vez');
});

test('horas a mais: um trabalho de manhã e outro à tarde só contam quando uma linha ficou com o dia inteiro', () => {
  const a = (id, i, f, ls, x) => ({ id, tipo: 'operacao', operacao: 'Poda', data: '2024-02-21', hora_ini: i, hora_fim: f, subs: [id], trab: ls.map(([t, h, ini, fim, dia_fim]) => ({ t, h, ...(ini ? { ini, fim } : {}), ...(dia_fim ? { dia_fim } : {}) })), ...x });
  // manhã e tarde com as horas de cada um: está certo
  assert.equal(RP.horasAMais({ atv: [a('m', '08:00', '12:00', [['t1', 4]]), a('t', '14:00', '18:00', [['t1', 4]])] }).length, 0);
  // a linha da manhã ficou com o dia inteiro (08:00 às 17:00): sobram 5 h e o acerto usa o horário do registo
  const S = { atv: [a('m', '08:00', '12:00', [['t1', 9, '08:00', '17:00'], ['t2', 9, '08:00', '17:00']]), a('t', '14:00', '18:00', [['t1', 4, '14:00', '18:00'], ['t2', 4, '14:00', '18:00']])] };
  const g = RP.horasAMais(S); assert.deepEqual(g.map((x) => [x.causa, x.h, x.linhas.map((e) => [e.id, e.h, e.real])]), [['horario', 10, [['t1', 13, 8], ['t2', 13, 8]]]]);
  const r = RP.repartir(g[0]); assert.deepEqual(r.map((x) => x.trab.map((l) => [l.h, l.ini || ''])), [[[4, ''], [4, '']], [[4, '14:00'], [4, '14:00']]]); assert.equal(RP.horasAMais({ atv: r }).length, 0);
  // os horários dos registos cruzam-se, mas os das pessoas não
  assert.equal(RP.horasAMais({ atv: [a('x', '08:00', '17:00', [['t1', 5, '14:00', '19:00']]), a('y', '08:00', '10:00', [['t1', 2, '08:00', '10:00']])] }).length, 0);
  // a mesma pessoa em duas linhas do mesmo registo: fica a que está dentro do horário
  const dp = RP.horasAMais({ atv: [a('x', '11:59', '14:36', [['t1', 2.62, '09:59', '12:36'], ['t1', 2.62, '11:59', '14:36']])] }); assert.equal(dp[0].causa, 'horario'); assert.deepEqual(RP.repartir(dp[0])[0].trab, [{ t: 't1', h: 2.62, ini: '11:59', fim: '14:36' }]);
  // a ordem das linhas no registo não muda qual fica
  const od = RP.horasAMais({ atv: [a('x', '11:59', '14:36', [['t1', 2.62, '11:59', '14:36'], ['t1', 2.62, '09:59', '12:36']])] }); assert.deepEqual(RP.repartir(od[0])[0].trab, [{ t: 't1', h: 2.62, ini: '11:59', fim: '14:36' }]);
  // uma linha com as horas certas mas com um horário fora do registo: depois do acerto o dia deixa de avisar
  const fr = RP.horasAMais({ atv: [a('m', '08:00', '12:30', [['t1', 4.5, '08:00', '12:30']]), a('t', '16:00', '16:30', [['t1', 0.5, '09:00', '09:30']]), a('n', '16:30', '18:30', [['t1', 2.5, '16:00', '18:30']])] });
  const fd = RP.repartir(fr[0]); assert.equal(RP.horasAMais({ atv: fd }).length, 0); assert.equal(fd.reduce((x, r) => x + r.trab[0].h, 0) <= 7, true);
  // a mesma pessoa em duas linhas de dois registos seguidos, uma delas duas horas mais cedo: fica uma linha em cada um, de uma só vez
  const ds = RP.horasAMais({ atv: [a('x', '11:59', '14:36', [['t1', 2.62, '09:59', '12:36'], ['t1', 2.62, '11:59', '14:36']]), a('y', '14:37', '15:36', [['t1', 0.98, '12:37', '13:36'], ['t1', 0.98, '14:37', '15:36']])] });
  assert.deepEqual(ds.map((x) => [x.causa, Math.round(x.h * 100) / 100]), [['horario', 3.6]]); const dr = RP.repartir(ds[0]);
  assert.deepEqual(dr.map((x) => x.trab), [[{ t: 't1', h: 2.62, ini: '11:59', fim: '14:36' }], [{ t: 't1', h: 0.98, ini: '14:37', fim: '15:36' }]]); assert.equal(RP.horasAMais({ atv: dr }).length, 0);
  // a linha certa da manhã não é tocada quando a que está a mais é a da tarde
  const tm = RP.horasAMais({ atv: [a('x', '08:00', '18:00', [['t1', 4, '08:00', '12:00'], ['t1', 9, '14:00', '18:00']])] }); const tr = RP.repartir(tm[0])[0].trab; assert.deepEqual(tr.map((l) => [l.h, l.ini]), [[4, '08:00'], [4, '14:00']]);
  // linhas de três dias num registo de um só
  assert.equal(RP.horasAMais({ atv: [a('x', '15:00', '18:00', [['t1', 9, '15:00', '18:00', '2024-02-23']])] }).length, 0);
});

test('tarefas do trator: juntam-se ao registo do mesmo trabalho, com as horas uma vez e sem perder o custo', () => {
  const c = (id, i, f, x) => ({ id, tipo: 'pulverizacao', operacao: 'Pulverização', data: '2026-03-17', hora_ini: i, hora_fim: f, subs: ['s1'], prods: [{ p: 'p1', q: 1 }], trab: [{ t: 't1', h: 1.72, ch: 0 }], maq: [{ m: 'm1', h: 1.72, ch: 0 }], notas: 'IMI', ...x });
  const t = (id, i, f, x) => ({ id, tipo: 'operacao', origem: 'trator', operacao: 'Pulverização', data: '2026-03-17', hora_ini: i, hora_fim: f, subs: [], prods: [], trab: [{ t: 't1', h: 1.72, ch: 0 }], maq: [{ m: 'm1', h: 1.72, ch: 2.843, iva: 23 }, { m: 'm2', h: 1.72, ch: 0.4767, iva: 13 }], notas: 'Registado no trator.', ...x });
  const S = { atv: [c('a', '13:16', '14:59'), c('b', '15:10', '17:00', { subs: ['s2'] }), t('ta', '13:16', '14:59'), t('tb', '15:10', '17:00'), t('tc', '18:00', '20:00')] };
  assert.deepEqual(RP.grupos(S).map((g) => g.rs.map((o) => o.id).join()).sort(), ['a,ta', 'b,tb'], 'cada tarefa com o seu registo; a que não tem registo fica');
  assert.equal(RP.horasAMais(S).length, 0, 'já aparecem como repetidos');
  const j = RP.juntar(S.atv[0], [S.atv[2]]);
  assert.deepEqual(j.maq.map((l) => [l.m, l.h, l.ch, l.iva]), [['m1', 1.72, 2.843, 23], ['m2', 1.72, 0.4767, 13]]); assert.equal(j.trab.length, 1); assert.equal(j.origem, undefined, 'continua a ser um registo do caderno'); assert.equal(j.notas, 'IMI · Registado no trator.');
  // duas tarefas do trator no mesmo registo: os custos somam-se
  const d = RP.juntar(c('a', '08:00', '12:00', { maq: [{ m: 'm1', h: 4, ch: 0 }] }), [t('x', '08:00', '09:00', { maq: [{ m: 'm1', h: 1, ch: 4 }] }), t('y', '11:00', '12:00', { maq: [{ m: 'm1', h: 1, ch: 6 }] })]);
  assert.deepEqual(d.maq, [{ m: 'm1', h: 4, ch: 2.5 }]);
  // o custo que o registo já tinha não se duplica
  assert.equal(RP.juntar(c('a', '08:00', '12:00', { maq: [{ m: 'm1', h: 4, ch: 3 }] }), [t('x', '08:00', '12:00', { maq: [{ m: 'm1', h: 4, ch: 3 }] })]).maq[0].ch, 3);
  // o registo criado pelo trator ficou sem pessoas nem máquinas: recebe as da tarefa; quase à mesma hora só conta com a mesma pessoa
  const v = c('v', '18:00', '19:24', { trab: [], maq: [] }), tv = t('tv', '18:00', '19:24'); assert.ok(RP.par('atv', v, tv)); assert.equal(RP.juntar(v, [tv]).maq.length, 2);
  assert.ok(RP.par('atv', c('w', '08:00', '18:00'), t('tw', '08:22', '18:40')) && !RP.par('atv', c('w', '08:00', '18:00', { trab: [], maq: [] }), t('tw', '08:22', '18:40')) && !RP.par('atv', c('w', '08:00', '13:00'), t('tw', '08:44', '19:26')));
  // uma tarefa do trator do dia inteiro não liga duas colheitas diferentes
  const h = (id, i, f, kg) => ({ id, tipo: 'colheita', operacao: 'Colheita', data: '2024-07-07', hora_ini: i, hora_fim: f, subs: ['s1'], kg, trab: [{ t: 't1', h: 5 }] });
  assert.deepEqual(RP.grupos({ atv: [h('h1', '08:00', '13:00', 100), h('h2', '08:00', '13:30', 200), t('tt', '08:00', '13:00', { operacao: 'Colheita', data: '2024-07-07' })] }).map((g) => g.rs.map((o) => o.id).join()), ['h1,tt']);
});
