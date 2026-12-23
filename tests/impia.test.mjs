// Importar registos antigos: leitura de Excel e CSV, números, datas, colunas reconhecidas e registos propostos.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const req = createRequire(import.meta.url);
const I = req('../agrodr-impia.js');
const XL = req('../xlsx-lite.js');

test('números e datas em formato português', () => {
  assert.equal(I.num('1.234,56'), 1234.56); assert.equal(I.num('12.500'), 12500); assert.equal(I.num('0,45 €'), 0.45); assert.equal(I.num('15 000'), 15000); assert.equal(I.num('abc'), null);
  assert.equal(I.data('20-08-2022'), '2022-08-20'); assert.equal(I.data('05/09/22'), '2022-09-05'); assert.equal(I.data('2023-01-15'), '2023-01-15'); assert.equal(I.data(45000), '2023-03-15'); assert.equal(I.data('3 de março de 2024'), '2024-03-03'); assert.equal(I.data('31/02/2023'), '');
});
test('caderno de tratamentos: cabeçalho, tipo e vários produtos no mesmo tratamento', () => {
  const ls = [['Caderno de campo 2023'], [], ['Data', 'Parcela', 'Operação', 'Produto', 'Dose (L/ha)', 'Quantidade', 'Un.', 'Praga/doença', 'Operador', 'Horas'],
    ['10/03/2023', 'Pereiras', 'Tratamento fungicida', 'Syllit 400 SC', '1,5', '4', 'L', 'Pedrado', 'João', '3'], ['', '', '', 'Cobre 50', '2', '5', 'kg', '', '', ''],
    ['02/04/2023', 'Vinha', 'Adubação', 'Nitrolusal 27', '', '300', 'kg', '', 'João', '2'], ['Total', '', '', '', '', '309']];
  const d = I.detetar(ls); assert.deepEqual(d.mapa, ['data', 'sub', 'operacao', 'produto', 'dose', 'q', 'unidade', 'alvo', 'trab', 'horas']); assert.equal(d.inicio, 3);
  const ps = I.propor(ls, d); assert.equal(ps.length, 2);
  assert.equal(ps[0].tipo, 'pulverizacao'); assert.equal(ps[0].extra[0].produto, 'Cobre 50'); assert.equal(ps[1].tipo, 'fertilizacao'); assert.equal(ps[1].q, 300);
});
test('CSV de compras com ponto e vírgula', () => {
  const [t] = I.lerCSV('Data;Fornecedor;Produto;Quantidade;Unidade;Valor\n2023-01-15;Agro;Syllit;10;L;"95,50"\n');
  const d = I.detetar(t.linhas); const ps = I.propor(t.linhas, d);
  assert.equal(I.tipoTabela(d.mapa), 'compra'); assert.equal(ps[0].valor, 95.5); assert.equal(ps[0].entidade, 'Agro');
});
test('Excel: vendas com preço por quilo dão o valor', async () => {
  const buf = XL.livro([{ nome: 'Vendas', cols: [{ h: 'Data', f: 'data' }, { h: 'Cliente' }, { h: 'Fruta' }, { h: 'Kg', f: 'n0' }, { h: 'Preço/kg', f: 'n2' }], rows: [['2023-08-12', 'Central', 'Pera', 12500, 0.45]] }]);
  const tabs = await I.lerXLSX(buf instanceof Blob ? await buf.arrayBuffer() : buf);
  const t = tabs[0]; const d = I.detetar(t.linhas); const ps = I.propor(t.linhas, d);
  assert.equal(I.tipoTabela(d.mapa), 'venda'); assert.equal(ps[0].data, '2023-08-12'); assert.equal(ps[0].kg, 12500); assert.equal(ps[0].valor, 5625);
});
