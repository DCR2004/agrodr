// Registo eletrónico dos tratamentos: Regulamento de Execução (UE) 2023/564, Lei n.º 26/2013 (art. 17.º) e modelo da DGAV.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const C = require('../calc.js'), RU = require('../registo-ue.js'), R = require('../relatorios.js');
RU.mapa = { Pereira: 'PYUCO', Ameixeira: 'PRNDO', Videira: 'VITVI' };
const quad = [[39, -9], [39, -8.99], [39.01, -8.99], [39.01, -9]];
const base = () => ({
  parc: [{ id: 'P1', nome: 'Quinta', parcelario: '1234567890' }, { id: 'P2', nome: 'Encosta' }],
  sub: [{ id: 'a', nome: 'Pera A', parcela: 'Quinta', cultura: 'Pereira (Rocha)', area_ha: 3 }, { id: 'b', nome: 'Ameixa B', parcela: 'Encosta', cultura: 'Ameixeira', area_ha: 1, geo: quad }],
  prod: [{ id: 'x', nome: 'Fungicida', tipo: 'Fitossanitário', unidade: 'g', num_aut: 'AV 1' }, { id: 'f', nome: 'Adubo foliar', tipo: 'Fertilizante', unidade: 'L' }],
  trab: [{ id: 't', nome: 'Ana', num_aplicador: 'AP1' }, { id: 'u', nome: 'Rui' }], maq: [],
  compra: [{ id: 'c1', prod: 'x', data: '2026-12-01', fornecedor: 'Loja Um', q: 1 }, { id: 'c2', prod: 'x', data: '2027-02-01', fornecedor: 'Loja Dois', q: 1 }],
  ent: [{ id: 'e1', nome: 'LOJA UM', aut_venda: '77' }, { id: 'e2', nome: 'Loja Dois' }],
  atv: [{ id: '1', tipo: 'pulverizacao', data: '2027-01-10', hora_ini: '08:00', subs: ['a', 'b'], prods: [{ p: 'x', q: 4000, mot: 'Pedrado' }, { p: 'f', q: 2 }], calda: 4000, trab: [{ t: 't', h: 1 }, { t: 'u', h: 1 }], fit: { a: { c: 'Pereira', o: 'PYUCO', b: '00' }, b: { c: 'Ameixeira', o: 'PRNDO', b: '51' } } }],
});

test('uma linha por produto fitofarmacêutico e subparcela, com quantidade, calda e área repartidas', () => {
  const [b, a] = RU.linhas(base()); // por ordem do nome da subparcela
  assert.equal(RU.linhas(base()).length, 2, 'o adubo foliar não entra');
  assert.deepEqual([a.sub, a.oepp, a.bbch, a.loc.v, a.area, a.q, a.un, a.dose, a.calda, a.inimigo, a.aplicador, a.num_aut, a.estab, a.estab_num], ['Pera A', 'PYUCO', '00', '1234567890', 3, 3, 'kg', 1, 3000, 'Pedrado', 'AP1', 'AV 1', 'Loja Um', '77']);
  assert.deepEqual([b.sub, b.oepp, b.bbch, b.loc.v, b.q, b.calda], ['Ameixa B', 'PRNDO', '51', '39.00500; -8.99500', 1, 1000]);
  assert.deepEqual(a.falta.concat(b.falta), []);
});

test('indica todos os dados em falta e o fornecedor da compra anterior ao tratamento', () => {
  const S = base(); delete S.atv[0].fit; S.atv[0].data = '2027-03-01'; S.atv[0].calda = ''; S.atv[0].prods[0].mot = ''; S.trab[0].num_aplicador = ''; S.parc[0].parcelario = ''; S.prod[0].num_aut = '';
  const a = RU.linhas(S).find((x) => x.s === 'a');
  assert.deepEqual(a.falta, ['bbch', 'loc', 'num', 'alvo', 'calda', 'aplic', 'estabn']); assert.equal(a.estab, 'Loja Dois'); assert.equal(a.oepp, 'PYUCO');
});

test('ao gravar, a cultura, o OEPP e o BBCH ficam no tratamento e não mudam com a subparcela', () => {
  const S = base(), ix = C.index(S), o = { ...S.atv[0], fit: undefined, 'bbch__Pereira': '65 – Plena floração', 'bbch__Ameixeira': '' };
  const g = RU.carimbar(o, null, ix);
  assert.deepEqual(g.fit, { a: { c: 'Pereira', o: 'PYUCO', b: '65' }, b: { c: 'Ameixeira', o: 'PRNDO' } }); assert.ok(!Object.keys(g).some((k) => k.startsWith('bbch__')));
  S.sub[0].cultura = 'Videira'; const g2 = RU.carimbar({ ...g, notas: 'x' }, g, C.index(S)); assert.deepEqual(g2.fit, g.fit);
  const g3 = RU.carimbar({ ...g2, bbch__Pereira: '' }, g2, C.index(S)); assert.ok(!g3.fit.a.b, 'pode retirar-se o estado');
  assert.ok(!RU.carimbar({ tipo: 'operacao', subs: ['a'] }, null, ix).fit);
});

test('códigos, escalas e épocas do SIFITO', () => {
  assert.deepEqual([{ cultura: 'Pêras' }, { cultura: 'Vinha' }, { cultura: 'Ameixeira - Black' }, { cultura: 'Outra' }, { cultura: 'Pereira', oepp: 'pyuxx' }].map(RU.oeppSub), ['PYUCO', 'VITVI', 'PRNDO', '', 'PYUXX']); assert.equal(RU.cultDe({ cultura: 'Pêras' }), 'Pereira');
  const m0 = RU.mapa; assert.deepEqual(RU.lerCatalogo({ nomes: ['Pomóideas', 'Pereira'], oepp: ['-', 'PYUCO'] }), { Pereira: 'PYUCO' }); RU.mapa = m0;
  assert.deepEqual(['65 – Plena', 'BBCH 07', '7', 'NA – Não', '2026-01-01', ''].map(RU.codigo), ['65', '07', '', 'NA', '', '']);
  assert.deepEqual(['Pereira-nashi', 'Pessegueiro (inclui nectarina)', 'Videira', 'Limoeiro', 'Lima', 'Oliveira', 'Tomateiro'].map(RU.escala), ['pomo', 'caroco', 'videira', 'citrinos', 'citrinos', 'oliveira', 'geral']);
  assert.match(RU.rotulo('Pereira', '59'), /^59 – Balão/); assert.equal(RU.rotulo('Pereira', '66'), '66');
  assert.deepEqual(RU.epocas('Cultura: BBCH 11-89 Infestante'), [[11, 89]]); assert.deepEqual(RU.epocas('do vingamento (BBCH 71) até à colheita (BBCH 87)'), []); assert.deepEqual(RU.epocas('BBCH (00-99)'), [[0, 99]]);
  const us = [{ inimigo: 'Pedrado', epoca: 'BBCH 10-69' }, { inimigo: 'Estenfiliose', epoca: 'BBCH 69-85' }];
  assert.equal(RU.foraEpoca('72', us, 'Pedrado'), '10-69'); assert.equal(RU.foraEpoca('72', us, 'Estenfiliose'), ''); assert.equal(RU.foraEpoca('72', us, ''), ''); assert.equal(RU.foraEpoca('90', us.concat({ inimigo: 'x', epoca: 'Na floração' }), ''), '');
});

test('alertas: fichas até ao fim de 2026 e prazo de 30 dias a partir de 2027', () => {
  const S = base(); assert.deepEqual(RU.alertas(S, {}, '2027-01-20'), []);
  delete S.atv[0].fit;
  const a = RU.alertas(S, {}, '2027-01-20'); assert.equal(a.length, 1); assert.equal(a[0].n, 'aviso'); assert.match(a[0].t, /10\/01\/2027 está por completar. Falta: estado BBCH. Complete até 09\/02\/2027/);
  assert.equal(RU.alertas(S, {}, '2027-02-20')[0].n, 'erro'); assert.deepEqual(RU.alertas(S, { auto: { regue: false } }, '2027-02-20'), []);
  S.atv[0].data = '2026-11-10'; S.ent[0].aut_venda = '';
  const b = RU.alertas(S, {}, '2026-12-26'); assert.equal(b.length, 1); assert.equal(b[0].n, 'info'); assert.match(b[0].t, /n\.º de autorização do estabelecimento/); assert.deepEqual(RU.alertas(S, {}, '2027-01-02'), []);
});

test('o Excel segue o modelo da DGAV e tem uma folha de dados com um valor por célula', () => {
  const S = base(), rp = R.gerar('registoue', S, {}, C.periodo('datas', '2027-01-20', '2027-01-01', '2027-01-31'), '2027-01-20', { nomeExploracao: 'Quinta X' });
  assert.equal(rp.secoes[0].rows.length, 2); const [f, d] = rp.folhas;
  assert.equal(f.grelha[3].length, 13); assert.match(f.grelha[3][2].v, /código OEPP/); assert.match(f.grelha[3][3].v, /BBCH/);
  assert.deepEqual(f.grelha[5].map((c) => c.v), ['10/01/2027 08:00', '1234567890', 'Pereira (PYUCO)', '00', 'Pedrado', 3, 'AP1', 'Fungicida', 'AV 1', 'Loja Um', '77', '3 kg (1 kg/ha)', 3000]);
  assert.equal(d.rows[1][d.cols.findIndex((c) => c.h === 'Código OEPP')], 'PYUCO'); assert.equal(d.rows[0][d.cols.findIndex((c) => c.h === 'Latitude')], 39.005);
  const txt = new TextDecoder('latin1').decode(R.xlsx(rp)); assert.ok(txt.includes('<mergeCell ref="A1:M1"/>') && txt.includes('xl/worksheets/sheet2.xml'));
});
