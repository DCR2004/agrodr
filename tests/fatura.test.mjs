// Leitura de faturas: código QR da AT, cabeçalho e linhas de produtos.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const F = createRequire(import.meta.url)('../agrodr-fatura.js');

test('números em formato português e inglês', () => {
  assert.equal(F.num('1.234,56'), 1234.56);
  assert.equal(F.num('1234,5'), 1234.5);
  assert.equal(F.num('1,234.56'), 1234.56);
  assert.equal(F.num('23%'), 23);
  assert.equal(F.num('(10,00)'), -10);
  assert.equal(F.num('abc'), null);
});

test('NIF com dígito de controlo', () => {
  assert.ok(F.nifValido('501964843'));
  assert.ok(F.nifValido('999999990'));
  assert.ok(!F.nifValido('501964844'));
});

test('código QR da fatura (Portaria n.º 195/2020)', () => {
  const q = F.qr('A:501964843*B:999999990*C:PT*D:FT*E:N*F:20261205*G:FT 2026A/123*H:JJ3MVMKB-123*I1:PT*I3:10.00*I4:0.60*I7:100.00*I8:23.00*N:23.60*O:133.60*Q:Ab1c*R:1234');
  assert.equal(q.nif_emitente, '501964843');
  assert.equal(q.tipo_nome, 'Fatura');
  assert.equal(q.data, '2026-12-05');
  assert.equal(q.numero, 'FT 2026A/123');
  assert.equal(q.atcud, 'JJ3MVMKB-123');
  assert.equal(q.total, 133.6);
  assert.equal(q.base, 110);
  assert.deepEqual(q.taxas.map((t) => t.taxa), [6, 23]);
  assert.equal(F.qr('https://exemplo.pt'), null);
});

const FATURA = [
  'AGRO FORNECEDORA, LDA',
  'Rua do Campo, 12  4730-123 Vila Verde',
  'NIF: 501964843   Tel: 253 123 456',
  'FATURA  FT 2026A/123      Data: 05-12-2026     Vencimento: 04-01-2027',
  'ATCUD: JJ3MVMKB-123',
  'Exmo. Sr. Diogo   Contribuinte n.º 999999990',
  'Artigo   Descrição   Qtd.   Un.   Preço Unit.   Desc.   IVA   Total',
  '10023   Hakaphos Naranja 15-5-30 25 kg   4,000   SC   55,00   0,00   6%   220,00',
  '        Lote: HK2611   Val: 12/2029',
  'FT555   Invert EC 1 L   2   UN   38,50   10,00   23%   69,30',
  'Gasóleo agrícola   100   L   1,05   23   105,00',
  'Total Ilíquido   394,30',
  'Total IVA   53,24',
  'Total a pagar   447,54 €',
].join('\n');

test('linhas de produtos com quantidade, unidade, preço, desconto, IVA e lote', () => {
  const rows = F.linhasDeTexto(FATURA);
  const ls = F.linhasProdutos(rows);
  assert.equal(ls.length, 3);
  assert.equal(ls[0].desc, 'Hakaphos Naranja 15-5-30 25 kg');
  assert.equal(ls[0].codigo, '10023');
  assert.equal(ls[0].quantidade, 4);
  assert.equal(ls[0].unidade, 'emb');
  assert.equal(ls[0].preco, 55);
  assert.equal(ls[0].iva, 6);
  assert.equal(ls[0].valor, 220);
  assert.equal(ls[0].lote, 'HK2611');
  assert.equal(ls[0].validade, '2029-12-01');
  assert.equal(ls[1].desc, 'Invert EC 1 L');
  assert.equal(ls[1].quantidade, 2);
  assert.equal(ls[1].desconto, 10);
  assert.equal(ls[1].valor, 69.3);
  assert.equal(ls[1].iva, 23);
  assert.equal(ls[2].desc, 'Gasóleo agrícola');
  assert.equal(ls[2].unidade, 'L');
  assert.equal(ls[2].iva, 23);
});

test('cabeçalho: NIF, número, ATCUD, datas e totais', () => {
  const c = F.cabecalho(F.linhasDeTexto(FATURA));
  assert.deepEqual(c.nifs, ['501964843', '999999990']);
  assert.equal(c.numero, 'FT 2026A/123');
  assert.equal(c.atcud, 'JJ3MVMKB-123');
  assert.equal(c.data, '2026-12-05');
  assert.equal(c.vencimento, '2027-01-04');
  assert.equal(c.total, 447.54);
  assert.equal(c.base, 394.3);
  assert.equal(c.iva, 53.24);
  assert.equal(c.emitente, 'AGRO FORNECEDORA, LDA');
});

test('total com IVA incluído na linha (fatura simplificada)', () => {
  const ls = F.linhasProdutos(F.linhasDeTexto('Descrição  Qtd  Preço  Total\nSulfato de cobre   2   6,15   15,13\nTotal  15,13'));
  assert.equal(ls.length, 1);
  assert.equal(ls[0].quantidade, 2);
  assert.equal(ls[0].iva, 23);
  assert.equal(ls[0].valor, 12.3);
});

test('linhas a partir de posições (PDF e OCR)', () => {
  const it = [
    { t: 'Descrição', x: 50, y: 100, w: 50, h: 8 }, { t: 'Qtd.', x: 300, y: 100, w: 20, h: 8 }, { t: 'Preço', x: 360, y: 100, w: 30, h: 8 }, { t: 'Total', x: 450, y: 100, w: 30, h: 8 },
    { t: 'Neoflix', x: 50, y: 120, w: 38, h: 8 }, { t: '1 L', x: 92, y: 120.5, w: 14, h: 8 }, { t: '3', x: 305, y: 120, w: 6, h: 8 }, { t: '12,40', x: 360, y: 119.5, w: 25, h: 8 }, { t: '37,20', x: 450, y: 120, w: 25, h: 8 },
  ];
  const rows = F.linhasDeItens(it);
  assert.equal(rows.length, 2);
  const ls = F.linhasProdutos(rows);
  assert.equal(ls.length, 1);
  assert.equal(ls[0].desc, 'Neoflix 1 L');
  assert.equal(ls[0].quantidade, 3);
  assert.equal(ls[0].valor, 37.2);
});

test('casar descrições com os produtos, os nomes aprendidos e as fórmulas NPK', () => {
  const ps = [{ id: 'a', nome: 'Hakaphos® Naranja 15-5-30' }, { id: 'b', nome: 'Hakaphos® Rojo 18-18-18' }, { id: 'c', nome: 'Invert EC' }, { id: 'd', nome: 'Gasóleo agrícola', nomes: ['GASOLEO COLORIDO'] }];
  assert.equal(F.casar('Hakaphos Naranja 15-5-30 25 kg', ps).id, 'a');
  assert.equal(F.casar('HAKAPHOS ROJO 18-18-18 SC 25KG', ps).id, 'b');
  assert.equal(F.casar('Invert EC 1 L', ps).id, 'c');
  assert.equal(F.casar('Gasoleo colorido', ps).id, 'd');
  assert.equal(F.casar('Parafusos inox M8', ps), null);
  assert.deepEqual(F.embalagem('Invert EC 1 L'), { q: 1, un: 'L' });
  assert.deepEqual(F.embalagem('Adubo 500 g'), { q: 0.5, un: 'kg' });
});
