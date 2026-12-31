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

test('tamanho da embalagem escrito na descrição; as concentrações não contam', () => {
  assert.deepEqual(F.embalagem('SCORE 250 EC 5 LT'), { q: 5, un: 'L' });
  assert.deepEqual(F.embalagem('ZIDORA AG 20 KG'), { q: 20, un: 'kg' });
  assert.deepEqual(F.embalagem('Fungicida 360 G/L 1L'), { q: 1, un: 'L' });
  assert.deepEqual(F.embalagem('Herbicida cx 12x1L'), { q: 1, un: 'L', n: 12 });
  assert.deepEqual(F.embalagem('Adesivo 250 ML'), { q: 0.25, un: 'L' });
  assert.equal(F.embalagem('Tesoura de poda n.º 9'), null);
});

test('número de autorização do produto e do vendedor', () => {
  assert.deepEqual(F.autProduto('SCORE 250 EC 5 LT (AV.0904)'), { k: 'AV0904', t: 'AV', num: '0904' });
  assert.equal(F.autProduto('Zidora AG APV n.º 3245').k, 'APV3245');
  assert.equal(F.autProduto('AV.O242').k, 'AV0242'); // na digitalização, o zero lê-se muitas vezes como a letra O
  assert.equal(F.autProduto('Av. da Liberdade 1200'), null);
  assert.equal(F.autVenda('Autorização de Venda N. 123-DV-R'), '123-DV-R');
  assert.equal(F.autVenda('Fatura 123/2026'), '');
});

test('nome do produto sem o tamanho, a autorização e as notas de transporte', () => {
  assert.equal(F.nomeProduto('SCORE 250 EC 5 LT (AV.0904) ISENTO DE ADR 1.1.3.6'), 'SCORE 250 EC');
  assert.equal(F.nomeProduto('ZIDORA AG 20 KG (AV 0242)'), 'ZIDORA AG');
  assert.equal(F.nomeProduto('Hakaphos Naranja 15-5-30 saco 25 kg'), 'Hakaphos Naranja 15-5-30');
  assert.equal(F.nomeProduto('5 L'), '5 L');
});

test('quantidade e preço na medida do produto, e não em embalagens', () => {
  const m = (l, pu, o) => { const r = F.porMedida(l, pu, o); return r && [r.modo, r.quantidade, r.preco]; };
  assert.deepEqual(m({ quantidade: 1, unidade: 'un', preco: 188, valor: 188, desc: 'SCORE 250 EC 5 LT' }, 'L'), ['emb', 5, 37.6]);
  assert.deepEqual(m({ quantidade: 1, unidade: 'L', preco: 188, valor: 188, desc: 'SCORE 250 EC 5 LT' }, 'L'), ['emb', 5, 37.6]); // o «1 L» conta a garrafa
  assert.deepEqual(m({ quantidade: 20, unidade: 'kg', preco: 11, valor: 220, desc: 'ZIDORA AG 20 KG' }, 'kg'), ['med', 20, 11]);
  assert.deepEqual(m({ quantidade: 20, unidade: 'un', preco: 11, valor: 220, desc: 'ZIDORA AG 20 KG' }, 'kg', { ref: 11 }), ['med', 20, 11]); // o preço habitual decide
  assert.deepEqual(m({ quantidade: 2, unidade: 'cx', preco: 120, valor: 240, desc: 'Herbicida 12x1L' }, 'L'), ['emb', 24, 10]);
  assert.deepEqual(m({ quantidade: 24, unidade: 'un', preco: 10, valor: 240, desc: 'Herbicida 12x1L' }, 'L'), ['emb', 24, 10]);
  assert.deepEqual(m({ quantidade: 3, unidade: 'emb', preco: 55, valor: 165, desc: 'Adubo' }, 'kg', { ficha: 25 }), ['emb', 75, 2.2]); // o tamanho vem da ficha
  assert.deepEqual(m({ quantidade: 2, unidade: 'un', preco: 9, valor: 18, desc: 'Adesivo 250 ML' }, 'mL'), ['emb', 500, 0.036]);
  assert.equal(m({ quantidade: 2, unidade: 'un', preco: 9, valor: 18, desc: 'Tesoura' }, 'un'), null);
  assert.equal(m({ quantidade: 2, unidade: 'un', preco: 9, valor: 18, desc: 'Adubo' }, 'kg'), null); // sem tamanho em lado nenhum, não se inventa
});

test('a firma completa vale mais do que a palavra do logótipo', () => {
  const c = F.cabecalho(F.linhasDeTexto(['CAMPO', 'Rua das Flores, 3', 'Campo Verde - Produtos Agrícolas, Lda', 'NIF 501964843', 'Autorização de venda n.º 123-DV-R', 'Fatura FT A/1', 'Data 05-12-2026'].join('\n')));
  assert.equal(c.emitente, 'Campo Verde - Produtos Agrícolas, Lda'); assert.equal(c.aut_venda, '123-DV-R');
});

test('o tamanho da embalagem na descrição não se confunde com a coluna da quantidade', () => {
  const cel = (x, t) => ({ x, w: t.length * 5, t }), linha = (...cs) => ({ cells: cs, txt: cs.map((c) => c.t).join('  ') });
  const l = F.linhasProdutos([linha(cel(34, 'Artigo'), cel(83, 'Descrição'), cel(300, 'Qtd. Un.'), cel(373, 'Preço Unit.'), cel(450, 'Desc.'), cel(493, 'IVA'), cel(535, 'Total')),
    linha(cel(34, '1002'), cel(83, 'ZIDORA AG 20 KG (AV.0242)'), cel(289, '20,000 KG'), cel(407, '11,00'), cel(458, '0,00'), cel(495, '6%'), cel(526, '220,00')),
    linha(cel(34, '1003'), cel(83, 'SCORE 250 EC 5 LT'), cel(289, '1,000 UN'), cel(400, '188,00'), cel(458, '3,00'), cel(495, '6%'), cel(526, '182,36'))]);
  assert.equal(l[0].desc, 'ZIDORA AG 20 KG (AV.0242)'); assert.equal(l[0].quantidade, 20); assert.equal(l[0].unidade, 'kg');
  assert.equal(l[1].desc, 'SCORE 250 EC 5 LT'); assert.equal(l[1].quantidade, 1); assert.equal(l[1].preco, 188);
});
