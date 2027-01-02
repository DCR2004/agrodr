// AgroDR · importar registos antigos de ficheiros (Excel, CSV, PDF, Word, fotografias).
// O ficheiro é lido no dispositivo: as tabelas são reconhecidas, cada coluna é associada a um campo (data, subparcela,
// produto, quantidade…), cada linha passa a um registo proposto (tratamento, fertilização, colheita, compra, venda, custo…)
// e o operador confirma, corrige ou apaga cada um antes de importar. Nada é gravado sem confirmação.
(function (raiz) {
  'use strict';
  const I = {};
  const norm = (s) => String(s == null ? '' : s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9€%/.]+/g, ' ').trim();
  I.norm = norm;

  // ---------- campos e sinónimos dos cabeçalhos ----------
  I.CAMPOS = [
    ['data', 'Data', ['data', 'dia', 'date', 'data da aplicacao', 'data aplicacao', 'data de inicio', 'data inicio', 'data do tratamento', 'data da colheita', 'data da operacao', 'data doc', 'data documento', 'data de emissao']],
    ['operacao', 'Operação', ['operacao', 'atividade', 'actividade', 'tarefa', 'trabalho', 'intervencao', 'tipo de trabalho', 'tipo de operacao', 'tipo de atividade', 'operacao cultural', 'tipo']],
    ['sub', 'Subparcela / parcela', ['subparcela', 'subparcelas', 'parcela', 'parcelas', 'talhao', 'bloco', 'local', 'campo', 'pomar', 'zona', 'parcela/subparcela', 'subparcela/parcela', 'localizacao']],
    ['produto', 'Produto', ['produto', 'produtos', 'nome comercial', 'fitofarmaco', 'produto fitofarmaceutico', 'adubo', 'fertilizante', 'artigo', 'material', 'produto aplicado', 'substancia']],
    ['q', 'Quantidade', ['quantidade', 'qtd', 'qt', 'quant', 'qtde', 'quantidade total', 'total aplicado', 'quantidade aplicada', 'consumo', 'dose total', 'qtd.']],
    ['dose', 'Dose (por ha ou por hL)', ['dose', 'dose/ha', 'dose ha', 'dose por ha', 'dose/hl', 'concentracao', 'dose aplicada']],
    ['unidade', 'Unidade', ['un', 'un.', 'unid', 'unid.', 'unidade', 'und', 'unidades', 'medida']],
    ['area', 'Área (ha)', ['area', 'area ha', 'ha', 'hectares', 'area tratada', 'area trabalhada']],
    ['horas', 'Horas', ['horas', 'h', 'duracao', 'tempo', 'n horas', 'horas trabalhadas', 'total horas']],
    ['trab', 'Trabalhador', ['trabalhador', 'trabalhadores', 'operador', 'aplicador', 'funcionario', 'colaborador', 'responsavel', 'pessoa', 'executante']],
    ['maq', 'Máquina ou alfaia', ['maquina', 'trator', 'tractor', 'equipamento', 'alfaia', 'pulverizador', 'maquinaria']],
    ['kg', 'Quilos', ['kg', 'quilos', 'peso', 'peso liquido', 'peso kg', 'producao', 'producao kg', 'kg colhidos', 'quantidade kg']],
    ['fruta', 'Fruta / cultura', ['fruta', 'cultura', 'especie', 'variedade', 'produto colhido', 'fruto']],
    ['valor', 'Valor (€)', ['valor', 'total', 'montante', 'preco total', 'custo', 'custo total', 'importancia', '€', 'valor total', 'valor €', 'total €', 'valor s/ iva', 'valor sem iva', 'liquido']],
    ['valor_iva', 'Valor com IVA (€)', ['valor com iva', 'total com iva', 'valor c/ iva', 'total c/ iva', 'valor c/iva', 'total c/iva', 'valor iva incluido', 'total iva incluido', 'total a pagar', 'valor total com iva']],
    ['iva', 'Taxa de IVA (%)', ['iva', 'taxa de iva', 'taxa iva', 'iva %', '% iva', 'taxa do iva', 'tx iva', 'tx. iva']],
    ['preco', 'Preço unitário (€)', ['preco', 'preco unitario', 'p. unit', 'p unit', 'preco/kg', 'preco kg', '€/kg', 'preco un']],
    ['entidade', 'Cliente / fornecedor', ['cliente', 'fornecedor', 'entidade', 'empresa', 'comprador', 'prestador', 'destinatario']],
    ['doc', 'Documento', ['documento', 'fatura', 'factura', 'n doc', 'n.o doc', 'n documento', 'guia', 'n fatura', 'n.o fatura', 'referencia', 'n.o']],
    ['lote', 'Lote', ['lote', 'n lote', 'lote n']],
    ['emb_n', 'N.º de embalagens (palotes…)', ['palotes', 'embalagens', 'caixas', 'n palotes', 'n embalagens', 'numero de palotes', 'numero de embalagens']],
    ['emb_tipo', 'Tipo de embalagem', ['tipo de embalagem', 'tipo embalagem', 'embalagem']],
    ['alvo', 'Alvo / motivo', ['alvo', 'praga', 'doenca', 'inimigo', 'finalidade', 'motivo', 'inimigo a combater', 'praga/doenca', 'objetivo']],
    ['m3', 'Água de rega (m³)', ['m3', 'agua m', 'agua m3', 'agua de rega', 'agua de rega m', 'agua de rega m3', 'volume de agua', 'volume de agua m', 'volume de agua m3', 'volume regado', 'water m', 'water m3', 'irrigation water', 'eau m', 'eau m3', 'volume d eau', 'volumen de agua', 'agua de riego']],
    ['calda', 'Calda (L)', ['calda', 'volume de calda', 'agua', 'volume calda', 'calda l']],
    ['desc', 'Descrição', ['descricao', 'designacao', 'descritivo', 'despesa', 'rubrica']],
    ['notas', 'Notas', ['notas', 'observacoes', 'obs', 'obs.', 'comentarios', 'nota']],
  ];
  // os mesmos cabeçalhos em inglês, espanhol e francês (tabelas de outros países e modelos descarregados noutra língua)
  const OUTRAS = {
    data: 'fecha|date de debut|start date|fecha de inicio|date du document|invoice date|harvest date|treatment date', operacao: 'operation|activity|task|work|job|operacion|actividad|tarea|labor|activite|tache|intervention|travaux',
    sub: 'plot|plots|subplot|subplots|field|block|orchard|location|finca|sector|parcelle|parcelles|sous parcelle|sous parcelles|bloc|verger|lieu', produto: 'product|products|trade name|material|item|producto|productos|nombre comercial|articulo|produit|produits|nom commercial|article',
    q: 'quantity|qty|total quantity|cantidad|cant|cantidad total|quantite|qte|quantite totale', dose: 'rate|dose rate|dosage|dosis|dosis/ha|dose/ha', unidade: 'unit|units|unidad|unidades|unite|unites', area: 'surface|acreage|superficie|superficie ha|hectare|surface ha',
    horas: 'hours|time|duration|hours worked|tiempo|duracion|heures|temps|duree', trab: 'worker|workers|operator|employee|applicator|trabajador|trabajadores|empleado|travailleur|travailleurs|ouvrier|ouvriers|operateur|applicateur|salarie', maq: 'machine|tractor|machinery|equipment|implement|sprayer|maquinaria|apero|tracteur|materiel|outil',
    kg: 'kilos|kilograms|weight|net weight|kilogramos|peso neto|kilogrammes|poids|poids net', fruta: 'fruit|crop|variety|cultivo|variedad|culture|variete', valor: 'value|amount|cost|total cost|price total|net amount|importe|coste|coste total|montant|cout|cout total|valeur|total ht|montant ht',
    valor_iva: 'gross amount|total ttc|montant ttc|importe con iva|valor con iva', iva: 'vat|vat rate|vat %|tax rate|gst|tipo de iva|tva|taux de tva|tva %', preco: 'price|unit price|precio|precio unitario|prix|prix unitaire', entidade: 'customer|supplier|client|buyer|vendor|company|proveedor|comprador|fournisseur|acheteur|entreprise|societe|tiers',
    doc: 'document|invoice|invoice no|reference|delivery note|factura|albaran|facture|bon de livraison|n facture', lote: 'batch|lot|batch no|lot no|numero de lote', emb_n: 'packages|crates|bins|pallet bins|number of packages|envases|cajas|palots|numero de envases|emballages|caisses|nombre d emballages|no of packages',
    emb_tipo: 'package type|packaging type|type of packaging|tipo de envase|type d emballage', alvo: 'target|pest|disease|reason|purpose|objetivo|plaga|enfermedad|cible|ravageur|maladie|motif', calda: 'spray volume|spray volume l|water volume|volumen de caldo|caldo|bouillie|volume de bouillie', desc: 'description|expense|descripcion|gasto|designation|depense', notas: 'notes|comments|remarks|observaciones|comentarios|observations|remarques|commentaires',
  };
  const SIN = {}; Object.entries(OUTRAS).forEach(([k, xs]) => xs.split('|').forEach((s) => { SIN[norm(s)] = k; })); I.CAMPOS.forEach(([k, , xs]) => xs.forEach((s) => { SIN[norm(s)] = k; }));
  // «Amount excl. VAT», «Importe sin IVA», «Montant HT»: as mesmas regras do português
  const comoPt = (x) => ((n) => /\b(vat|tva|gst|tax)\b/.test(n) || /\biva\b/.test(n) ? n.replace(/\b(vat|tva|gst|(sales )?tax)\b/g, 'iva').replace(/\b(incl|including|inc|with|con|avec|ttc)\b\.?/g, 'com').replace(/\b(excl|excluding|ex|without|sin|hors|sans)\b\.?/g, 'sem').replace(/\b(amount|value|importe|montant|valeur)\b/g, 'valor').replace(/\b(price|precio|prix)\b/g, 'preco').replace(/\brate\b|\btipo\b|\btaux\b/g, 'taxa') : n)(x.replace(/\bttc\b/, 'com iva').replace(/\bht\b/, 'sem iva'));
  I.NOME_CAMPO = Object.fromEntries(I.CAMPOS.map(([k, l]) => [k, l]));
  // Cabeçalho → campo (exato, depois por palavras). Devolve '' quando não reconhece.
  I.campoDe = (h) => {
    let n = norm(h).replace(/\(.*?\)/g, ' ').replace(/\s+/g, ' ').trim(); if (!n) return '';
    if (SIN[n]) return SIN[n];
    n = comoPt(n);
    if (/\biva\b/.test(n) && !/\b(sem|com|s\/|c\/|incluido)/.test(n) && /€|eur|valor|montante|total/.test(norm(h))) return ''; // é o valor do imposto, não a taxa
    if (SIN[n]) return SIN[n];
    if (/\biva\b/.test(n)) return /\bcom\b|c\/|incluido/.test(n) ? (/preco|unit/.test(n) ? '' : 'valor_iva') : /\bsem\b|s\//.test(n) ? (/preco|unit|€\/|\/kg/.test(n) ? 'preco' : 'valor') : 'iva';
    if (/palote|palox|embalage/.test(n) && !/€|preco|valor|peso|(^| )kg( |$)/.test(n)) return /tipo/.test(n) ? 'emb_tipo' : 'emb_n';
    if (/(^| )kg( |$)/.test(n) && !/€|preco/.test(n)) return 'kg';
    if (/€|eur/.test(n) && /kg|un|unit/.test(n)) return 'preco';
    if (/€|eur/.test(n)) return 'valor';
    const ws = n.split(' ');
    for (const w of ws) if (SIN[w] && w.length > 2) return SIN[w];
    return '';
  };

  // ---------- números e datas ----------
  I.num = (v) => {
    if (typeof v === 'number') return isFinite(v) ? v : null;
    let s = String(v == null ? '' : v).replace(/[€\s]|kg|l\b|ha\b|eur/gi, '').trim(); if (!s) return null;
    if (!/\d/.test(s)) return null;
    s = s.replace(/[^\d.,\-]/g, '');
    if (/,\d+$/.test(s) && s.includes('.')) s = s.replace(/\./g, '').replace(',', '.'); // 1.234,56
    else if (/^\-?\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, ''); // 1.234
    else if (/^\-?\d{1,3}(,\d{3})+\.\d+$/.test(s)) s = s.replace(/,/g, ''); // 1,234.56
    else s = s.replace(',', '.');
    const n = Number(s); return isFinite(n) ? n : null;
  };
  const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
  const MES_FORA = { feb: 1, apr: 3, may: 4, aug: 7, sep: 8, oct: 9, dec: 11, ene: 0, dic: 11, avr: 3, aou: 7 }, mesDe = (m) => (MESES.indexOf(m) >= 0 ? MESES.indexOf(m) : MES_FORA[m] != null ? MES_FORA[m] : -1);
  const p2 = (n) => String(n).padStart(2, '0');
  const iso = (a, m, d) => { a = Number(a); m = Number(m); d = Number(d); if (a < 100) a += a < 70 ? 2000 : 1900; if (!(m >= 1 && m <= 12 && d >= 1 && d <= 31 && a >= 1950 && a <= 2100)) return ''; const t = new Date(Date.UTC(a, m - 1, d)); return t.getUTCDate() === d ? a + '-' + p2(m) + '-' + p2(d) : ''; };
  I.data = (v) => {
    if (v == null || v === '') return '';
    if (typeof v === 'number' || /^\d{5}(\.\d+)?$/.test(String(v).trim())) { const n = Number(v); if (n > 20000 && n < 80000) { const t = new Date(Date.UTC(1899, 11, 30) + Math.floor(n) * 864e5); return t.toISOString().slice(0, 10); } return ''; }
    const s = String(v).trim(); let m;
    if ((m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/))) return iso(m[1], m[2], m[3]);
    if ((m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})/))) return iso(m[3], m[2], m[1]);
    if ((m = norm(s).match(/^(\d{1,2})( de)? ([a-z]{3})[a-z]*\.?( de)? (\d{4})/))) { const i = mesDe(m[3]); if (i >= 0) return iso(m[5], i + 1, m[1]); }
    return '';
  };

  // ---------- leitura dos ficheiros ----------
  const dec = (b) => new TextDecoder('utf-8').decode(b);
  // Ficheiros de texto: o Excel em português guarda o CSV em Windows-1252; lido como UTF-8, «Produção» ficava «Produ??o».
  I.texto = (buf) => {
    const u = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
    if (u[0] === 0xff && u[1] === 0xfe) return new TextDecoder('utf-16le').decode(u);
    if (u[0] === 0xfe && u[1] === 0xff) return new TextDecoder('utf-16be').decode(u);
    try { return new TextDecoder('utf-8', { fatal: true }).decode(u); } catch (e) { return new TextDecoder('windows-1252').decode(u); }
  };
  // Mensagens do navegador (em inglês) ditas em português
  I.erroTxt = (e) => { const m = String((e && e.message) || e || ''); return /password/i.test(m + ((e && e.name) || '')) ? 'o PDF está protegido por palavra-passe' : /invalid pdf|pdf structure|missing pdf|bad xref|xref/i.test(m) ? 'o PDF está danificado' : /decod|image source|InvalidStateError/i.test(m + ((e && e.name) || '')) ? 'a imagem está danificada ou não é uma fotografia' : /failed to fetch|dynamically imported|networkerror|load failed/i.test(m) ? 'não há ligação à Internet' : m; };
  const xmlTxt = (s) => String(s).replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, (a, n) => String.fromCharCode(n)).replace(/&amp;/g, '&');
  // ZIP (xlsx, docx): diretório central + inflate do navegador
  I.unzip = async (buf) => {
    const u = new Uint8Array(buf), dv = new DataView(u.buffer, u.byteOffset, u.byteLength);
    let e = u.length - 22; while (e >= 0 && dv.getUint32(e, true) !== 0x06054b50) e--;
    if (e < 0) throw new Error('o ficheiro não é um Excel ou Word válido');
    const n = dv.getUint16(e + 10, true); let p = dv.getUint32(e + 16, true); const out = {};
    for (let i = 0; i < n; i++) {
      const met = dv.getUint16(p + 10, true), csz = dv.getUint32(p + 20, true), nl = dv.getUint16(p + 28, true), xl = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true), off = dv.getUint32(p + 42, true);
      const nome = dec(u.subarray(p + 46, p + 46 + nl)); p += 46 + nl + xl + cl;
      const lnl = dv.getUint16(off + 26, true), lxl = dv.getUint16(off + 28, true); const ini = off + 30 + lnl + lxl;
      out[nome] = { met, dados: u.subarray(ini, ini + csz) };
    }
    const ler = async (nome) => { const f = out[nome]; if (!f) return null; if (f.met === 0) return dec(f.dados); const ds = new Blob([f.dados]).stream().pipeThrough(new DecompressionStream('deflate-raw')); return dec(new Uint8Array(await new Response(ds).arrayBuffer())); };
    return { nomes: Object.keys(out), ler };
  };
  const colIdx = (ref) => { const m = String(ref).match(/^([A-Z]+)/); let n = 0; if (m) for (const ch of m[1]) n = n * 26 + ch.charCodeAt(0) - 64; return n - 1; };
  I.lerXLSX = async (buf) => {
    const z = await I.unzip(buf);
    const ss = []; const sx = await z.ler('xl/sharedStrings.xml');
    if (sx) (sx.match(/<si>[\s\S]*?<\/si>/g) || []).forEach((si) => ss.push(xmlTxt((si.match(/<t[^>]*>[\s\S]*?<\/t>/g) || []).join(''))));
    const wb = (await z.ler('xl/workbook.xml')) || ''; const rels = (await z.ler('xl/_rels/workbook.xml.rels')) || '';
    const folhas = [...wb.matchAll(/<sheet\b[^>]*?name="([^"]*)"[^>]*?r:id="([^"]*)"/g)].map((m) => { const r = rels.match(new RegExp('Id="' + m[2] + '"[^>]*Target="([^"]*)"')) || rels.match(new RegExp('Target="([^"]*)"[^>]*Id="' + m[2] + '"')); return { nome: xmlTxt(m[1]), alvo: r ? ('xl/' + r[1].replace(/^\/?xl\//, '')).replace(/\/\.\//g, '/') : '' }; });
    const lista = folhas.length ? folhas : z.nomes.filter((x) => /^xl\/worksheets\/sheet\d+\.xml$/.test(x)).map((x, i) => ({ nome: 'Folha ' + (i + 1), alvo: x }));
    const tabs = [];
    for (const f of lista) {
      const x = await z.ler(f.alvo); if (!x) continue;
      const linhas = [];
      (x.match(/<row\b[\s\S]*?<\/row>|<row\b[^>]*\/>/g) || []).forEach((r) => {
        const cel = [];
        (r.match(/<c\b[^>]*\/>|<c\b[\s\S]*?<\/c>/g) || []).forEach((c) => {
          const ref = (c.match(/\br="([A-Z]+\d+)"/) || [])[1]; const t = (c.match(/\bt="(\w+)"/) || [])[1];
          let v = (c.match(/<v>([\s\S]*?)<\/v>/) || [])[1];
          if (t === 's') v = ss[Number(v)]; else if (t === 'inlineStr') v = xmlTxt((c.match(/<is>([\s\S]*?)<\/is>/) || [])[1] || ''); else if (t === 'str' || t === 'e') v = v == null ? '' : xmlTxt(v); else if (v != null && t !== 'b') v = Number(v);
          cel[ref ? colIdx(ref) : cel.length] = v == null ? '' : v;
        });
        const rn = Number((r.match(/^<row\b[^>]*?\br="(\d+)"/) || [])[1]); while (rn && linhas.length < rn - 1) linhas.push([]);
        linhas.push(Array.from(cel, (v) => (v == null ? '' : v)));
      });
      tabs.push({ nome: f.nome, linhas });
    }
    return tabs;
  };
  I.lerDOCX = async (buf) => {
    const z = await I.unzip(buf); const x = (await z.ler('word/document.xml')) || '';
    const tabs = []; let resto = x;
    (x.match(/<w:tbl>[\s\S]*?<\/w:tbl>/g) || []).forEach((tb, i) => {
      resto = resto.replace(tb, '');
      const linhas = (tb.match(/<w:tr\b[\s\S]*?<\/w:tr>/g) || []).map((tr) => (tr.match(/<w:tc\b[\s\S]*?<\/w:tc>/g) || []).map((tc) => xmlTxt(tc.replace(/<\/w:p>/g, ' ').replace(/<w:tab\/>/g, ' ')).replace(/\s+/g, ' ').trim()));
      tabs.push({ nome: 'Tabela ' + (i + 1), linhas });
    });
    const ps = (resto.match(/<w:p\b[\s\S]*?<\/w:p>/g) || []).map((p) => xmlTxt(p.replace(/<w:tab\/>/g, '\t'))).filter((t) => t.trim());
    if (ps.length) tabs.push({ nome: 'Texto', linhas: ps.map((t) => t.split(/\t|\s{2,}|\s\|\s|;\s/).map((c) => c.trim()).filter(Boolean)) });
    return tabs;
  };
  I.lerCSV = (txt) => {
    const t = String(txt).replace(/^\uFEFF/, ''); const l1 = t.split(/\r?\n/).slice(0, 5).join('\n');
    const sep = [';', '\t', ','].map((s) => [s, l1.split(s).length]).sort((a, b) => b[1] - a[1])[0][0];
    const linhas = []; let row = [], cel = '', q = false;
    for (let i = 0; i < t.length; i++) {
      const ch = t[i];
      if (q) { if (ch === '"' && t[i + 1] === '"') { cel += '"'; i++; } else if (ch === '"') q = false; else cel += ch; continue; }
      if (ch === '"') q = true; else if (ch === sep) { row.push(cel.trim()); cel = ''; } else if (ch === '\n' || ch === '\r') { if (ch === '\r' && t[i + 1] === '\n') i++; row.push(cel.trim()); linhas.push(row); row = []; cel = ''; } else cel += ch;
    }
    if (cel || row.length) { row.push(cel.trim()); linhas.push(row); }
    return [{ nome: 'CSV', linhas: linhas.filter((r) => r.some((c) => c !== '')) }];
  };
  // Linhas com posições (PDF, OCR) → tabela: as colunas seguem as posições do cabeçalho.
  I.tabelaDePosicoes = (rows) => {
    if (!rows.length) return [];
    let hi = -1, best = 0;
    rows.slice(0, 60).forEach((r, i) => { const n = r.cells.filter((c) => I.campoDe(c.t)).length; if (n > best && n >= 2) { best = n; hi = i; } });
    if (hi < 0) return [{ nome: 'Texto', linhas: rows.map((r) => r.cells.map((c) => c.t)) }];
    const cab = rows[hi].cells; const xs = cab.map((c) => c.x + (c.w || 0) / 2);
    const linhas = [cab.map((c) => c.t)];
    rows.slice(hi + 1).forEach((r) => {
      const out = cab.map(() => '');
      r.cells.forEach((c) => { const m = c.x + (c.w || 0) / 2; let k = 0, d = 1e9; xs.forEach((x, j) => { const dd = Math.abs(x - m); if (dd < d) { d = dd; k = j; } }); out[k] = out[k] ? out[k] + ' ' + c.t : c.t; });
      linhas.push(out);
    });
    return [{ nome: 'Tabela', linhas }];
  };

  // ---------- interpretação ----------
  // Procura a linha de cabeçalho (a que tem mais nomes de campos conhecidos) e associa as colunas.
  I.detetar = (linhas) => {
    let hi = 0, best = -1;
    linhas.slice(0, 40).forEach((r, i) => { const ks = r.map(I.campoDe).filter(Boolean); const n = new Set(ks).size; if (n > best) { best = n; hi = i; } });
    const cab = (linhas[hi] || []).map((h) => String(h == null ? '' : h).trim());
    const usados = new Set(); const mapa = cab.map((h) => { let k = I.campoDe(h); if (k && usados.has(k)) { if (k === 'q' && !usados.has('kg') && /kg/i.test(h)) k = 'kg'; else if (k === 'entidade' || k === 'notas' || k === 'desc') k = k; else k = ''; } if (k) usados.add(k); return k; });
    // sem cabeçalho reconhecido: tenta pelos valores (datas e números)
    if (best < 2) {
      const amostra = linhas.slice(0, 20); const nc = Math.max(0, ...amostra.map((r) => r.length));
      for (let j = 0; j < nc; j++) { const vs = amostra.map((r) => r[j]).filter((v) => v !== '' && v != null); if (vs.length && vs.filter((v) => I.data(v)).length / vs.length > 0.7 && !mapa.includes('data')) mapa[j] = 'data'; }
      return { cab: cab.map((h, j) => h || 'Coluna ' + (j + 1)), mapa, inicio: hi, confianca: 'baixa' };
    }
    return { cab: cab.map((h, j) => h || 'Coluna ' + (j + 1)), mapa, inicio: hi + 1, confianca: best >= 4 ? 'alta' : 'média' };
  };
  I.TIPOS = [['pulverizacao', 'Tratamento fitossanitário'], ['fertilizacao', 'Fertilização'], ['colheita', 'Colheita'], ['rega', 'Rega'], ['operacao', 'Operação cultural'], ['compra', 'Compra'], ['venda', 'Venda'], ['custo', 'Custo']];
  I.NOME_TIPO = Object.fromEntries(I.TIPOS);
  // «Palotes» numa lista de vendas, sem valor, não é uma venda: são as embalagens da fruta do mesmo documento
  const RX_EMB = /^(palotes?|palox(es|e)?|paletes?|caixas?|grades?|tabuleiros?|contentor(es)?|bins?|embalage(m|ns))\b/;
  I.ehEmb = (p) => p.tipo === 'venda' && !p.valor && RX_EMB.test(norm(p.fruta || p.produto));
  I.juntarEmbs = (ps) => {
    const out = ps.filter((p) => !I.ehEmb(p));
    ps.filter(I.ehEmb).forEach((e) => {
      const n = e.q != null ? e.q : e.emb_n != null ? e.emb_n : e.kg, nome = e.fruta || e.produto;
      const f = out.find((p) => p.tipo === 'venda' && p.data === e.data && p.emb_n == null && (!p.doc || !e.doc || norm(p.doc) === norm(e.doc)) && (!p.entidade || !e.entidade || norm(p.entidade) === norm(e.entidade)));
      if (f && n > 0) { f.emb_n = n; f.emb_tipo = nome; } else if (n > 0) out.push({ ...e, soEmb: true, emb_n: n, emb_tipo: nome });
    });
    return out.sort((a, b) => a.linha - b.linha);
  };
  // Tipo de registo para a tabela toda, pelos campos que existem.
  I.tipoTabela = (mapa) => {
    const h = (k) => mapa.includes(k);
    if (h('kg') && h('entidade')) return 'venda';
    if (h('produto') && h('valor') && !h('sub') && !h('dose') && !h('alvo')) return 'compra';
    if (h('produto') && (h('alvo') || h('calda'))) return 'pulverizacao';
    if (h('produto') && (h('sub') || h('dose') || h('q'))) return 'pulverizacao';
    if (h('kg') && (h('sub') || h('fruta'))) return 'colheita';
    if (h('valor') && (h('desc') || h('entidade'))) return 'custo';
    return 'operacao';
  };
  // Tipo de cada linha: o texto da operação pode mudar o tipo da tabela.
  I.tipoLinha = (r, base) => {
    const t = norm([r.operacao, r.desc].filter(Boolean).join(' '));
    if (['compra', 'venda', 'custo'].includes(base)) return base;
    if (/colheit|vindim|apanha/.test(t)) return 'colheita';
    if (/fertirr|aduba|fertiliz|corretiv|calagem/.test(t)) return 'fertilizacao';
    if (/pulveriz|tratament|fitoss|herbicid|fungicid|insetic|inseticid|acaricid|monda quim/.test(t)) return 'pulverizacao';
    if (/^rega|\brega\b/.test(t)) return 'rega';
    if (t && base === 'pulverizacao' && !r.produto) return 'operacao';
    return base;
  };
  // taxa de IVA escrita no ficheiro (23, «23 %» ou 0,23 numa célula em percentagem); só conta a que lá estiver
  I.taxa = (v) => { const n = I.num(typeof v === 'string' ? v.replace('%', '') : v); return n == null || n < 0 || n > 100 ? null : n > 0 && n < 1 ? Math.round(n * 10000) / 100 : n; };
  // só há o valor com IVA: o valor sem IVA sai da taxa
  I.semIva = (p) => { if (p.valor == null && p.valor_iva != null && p.iva != null) { p.valor = Math.round(p.valor_iva / (1 + p.iva / 100) * 100) / 100; p._deIva = 1; } return p; };
  // compras, vendas e custos com valor precisam da taxa: quem importa é que a indica
  I.faltaIva = (p) => ['compra', 'venda', 'custo'].includes(p.tipo) && !p.soEmb && p.iva == null && (!!p.valor || !!p.valor_iva);
  // Linhas → registos propostos. As linhas sem data a seguir a um tratamento juntam-se a ele (vários produtos).
  I.propor = (linhas, det, tipoForcado) => {
    const base = tipoForcado || I.tipoTabela(det.mapa); const out = [];
    linhas.slice(det.inicio).forEach((row, i) => {
      if (!row || !row.some((c) => String(c == null ? '' : c).trim())) return;
      const r = {}; det.mapa.forEach((k, j) => { if (!k) return; const v = row[j]; if (v === '' || v == null) return; r[k] = r[k] != null && r[k] !== '' && ['notas', 'desc', 'sub', 'trab'].includes(k) ? r[k] + ' · ' + v : v; });
      if (!Object.keys(r).length) return;
      const txt = norm(Object.values(r).join(' '));
      if (/^(total|subtotal|soma|totais)\b/.test(txt)) return;
      const p = { linha: det.inicio + i + 1, data: I.data(r.data), dataTxt: r.data == null ? '' : String(r.data), operacao: String(r.operacao || '').trim(), sub: String(r.sub || '').trim(), produto: String(r.produto || '').trim(), q: I.num(r.q), dose: I.num(r.dose), unidade: String(r.unidade || '').trim(), area: I.num(r.area), m3: I.num(r.m3), horas: I.num(r.horas), trab: String(r.trab || '').trim(), maq: String(r.maq || '').trim(), kg: I.num(r.kg), fruta: String(r.fruta || '').trim(), valor: I.num(r.valor), preco: I.num(r.preco), entidade: String(r.entidade || '').trim(), doc: String(r.doc == null ? '' : r.doc).trim(), lote: String(r.lote || '').trim(), alvo: String(r.alvo || '').trim(), calda: I.num(r.calda), desc: String(r.desc || '').trim(), emb_n: I.num(r.emb_n), emb_tipo: String(r.emb_tipo || '').trim(), notas: String(r.notas || '').trim() };
      p.iva = I.taxa(r.iva); p.valor_iva = I.num(r.valor_iva);
      if (p.valor == null && p.preco != null && (p.kg != null || p.q != null)) p.valor = Math.round(p.preco * (p.kg != null ? p.kg : p.q) * 100) / 100;
      I.semIva(p);
      p.tipo = I.tipoLinha(p, base);
      const ant = out[out.length - 1];
      if (ant && !p.data && !p.dataTxt && p.produto && ['pulverizacao', 'fertilizacao'].includes(ant.tipo) && !p.sub) { ant.extra = ant.extra || []; ant.extra.push({ produto: p.produto, q: p.q, dose: p.dose, unidade: p.unidade }); return; }
      if (!p.data && ant && !p.dataTxt) p.data = ant.data;
      out.push(p);
    });
    return I.juntarEmbs(out);
  };
  // Um registo do caderno não tem quilos, horas nem quantidades negativas (uma nota de crédito, sim)
  I.negativo = (p) => !['compra', 'venda', 'custo'].includes(p.tipo) && ['q', 'dose', 'kg', 'area', 'horas', 'm3', 'calda'].some((k) => p[k] != null && p[k] < 0);
  // Avisos de cada registo proposto (ctx: funções para procurar subparcelas e produtos)
  I.avisos = (p, ctx) => {
    const a = [];
    if (!p.data) a.push('sem data');
    if (I.negativo(p)) a.push('sem sentido: há um número negativo');
    if (['pulverizacao', 'fertilizacao', 'colheita', 'rega', 'operacao'].includes(p.tipo) && p.sub && ctx && ctx.subs && !ctx.subs(p.sub).length) a.push('subparcela «' + p.sub + '» não encontrada');
    if (['pulverizacao', 'fertilizacao', 'compra'].includes(p.tipo) && !p.produto) a.push('sem produto');
    if (['pulverizacao', 'fertilizacao', 'compra'].includes(p.tipo) && p.produto && ctx && ctx.prod && !ctx.prod(p.produto)) a.push('produto novo (será criado)');
    if (p.tipo === 'colheita' && p.kg == null) a.push('sem quilos');
    if (p.soEmb) a.push('sem fruta: são só embalagens. Registe-as em Custos › Embalagens');
    else if (p.tipo === 'venda' && p.kg == null && p.valor == null && p.valor_iva == null) a.push('sem quilos nem valor');
    if (['compra', 'custo'].includes(p.tipo) && p.valor == null && p.valor_iva == null) a.push('sem valor');
    if (I.faltaIva(p)) a.push('sem a taxa de IVA');
    return a;
  };
  if (typeof module !== 'undefined' && module.exports) { module.exports = I; return; }
  raiz.IMPF = I;

  // =====================================================================
  // Interface (só no navegador, com o AgroDR carregado)
  // =====================================================================
  const AG = raiz.AG, AGDR = (raiz.AGDR = raiz.AGDR || {}); if (!AG) return;
  const { esc, L, RENDER, toast, gravar, render } = AG;
  const ST = { fich: '', tabs: [], ti: 0, det: null, props: [], tipo: '', msg: '', lote: '', mapSub: {} };
  const subsDe = (txt) => {
    const n = norm(txt); if (ST.mapSub && ST.mapSub[n]) return ST.mapSub[n] === '-' ? [] : ST.mapSub[n].split(',');
    if (!n || /^(todas|geral|toda a exploracao|exploracao)$/.test(n)) return [];
    const subs = LU('sub'); const partes = String(txt).split(/\s*[,;+·]\s*|\s+e\s+/).map(norm).filter(Boolean);
    const ids = new Set();
    partes.forEach((q) => {
      const s = subs.filter((x) => norm(x.nome) === q || norm(x.codigo) === q); if (s.length) { s.forEach((x) => ids.add(x.id)); return; }
      const pa = subs.filter((x) => norm(x.parcela) === q || norm((L('parc').find((p) => p.id === x.parc) || {}).nome) === q); if (pa.length) { pa.forEach((x) => ids.add(x.id)); return; }
      const ap = subs.filter((x) => norm(x.nome).includes(q) || (q.length > 3 && q.includes(norm(x.nome)))); if (ap.length === 1) ids.add(ap[0].id);
    });
    return [...ids];
  };
  const LU = (col) => { const xs = L(col), us = xs.filter((x) => AG.emUso(col, x)); return us.length === xs.length ? xs : us.concat(xs.filter((x) => !us.includes(x))); }; // entre nomes iguais, primeiro as fichas em uso
  const prodDe = (nome) => { const n = norm(nome); return n ? LU('prod').find((p) => norm(p.nome) === n) || LU('prod').find((p) => n.length > 4 && norm(p.nome).startsWith(n)) : null; };
  const trabDe = (nome) => { const n = norm(nome); return n ? LU('trab').find((t) => norm(t.nome) === n) || LU('trab').find((t) => n.length > 3 && norm(t.nome).split(' ')[0] === n.split(' ')[0]) : null; };
  const maqDe = (nome) => { const n = norm(nome); return n ? LU('maq').find((m) => norm(m.nome) === n) || LU('maq').find((m) => n.length > 3 && norm(m.nome).includes(n)) : null; };
  // fichas arquivadas que uma linha quer usar: não entram em registos novos
  const foraDe = (p, Sx) => { const at = !['compra', 'venda', 'custo'].includes(p.tipo), ps = at && !['pulverizacao', 'fertilizacao'].includes(p.tipo) || ['venda', 'custo'].includes(p.tipo) ? [] : [{ produto: p.produto || (p.tipo === 'compra' ? p.desc : '') }].concat(p.extra || []);
    return C.foraNovas(Sx, 'atv', { subs: p.tipo === 'compra' || p.tipo === 'venda' ? [] : subsDe(p.sub), prods: ps.map((x) => ({ p: (prodDe(x.produto) || {}).id || '' })), trab: at && p.trab ? p.trab.split(/\s*[,;·]\s*|\s+e\s+/).filter(Boolean).map((t) => ({ t: (trabDe(t) || {}).id || '' })) : [], maq: at && p.maq ? [{ m: (maqDe(p.maq) || {}).id || '' }] : [], fornecedor: at ? '' : p.entidade || '' }).map((x) => x.o.nome); };
  const CTX = { subs: (t) => (ST.mapSub[norm(t)] === '-' ? ['-'] : subsDe(t)), prod: prodDe };

  async function lerFicheiro(file) {
    const nome = file.name || 'ficheiro', ext = (nome.match(/\.(\w+)$/) || [])[1] || '';
    const say = (t) => { ST.msg = t; desenhar(); };
    if (/^(xlsx|xlsm)$/i.test(ext)) return I.lerXLSX(await file.arrayBuffer());
    if (/^docx$/i.test(ext)) return I.lerDOCX(await file.arrayBuffer());
    if (/^(csv|txt|tsv)$/i.test(ext) || /text\/(csv|plain)/.test(file.type)) return I.lerCSV(I.texto(await file.arrayBuffer()));
    if (/^(xls|doc|ods|odt)$/i.test(ext)) throw new Error('o formato .' + ext + ' antigo não é lido diretamente: abra-o e guarde como .xlsx, .docx ou .csv');
    const F = raiz.FATURA; if (!F) throw new Error('leitura de PDF indisponível');
    if (/^pdf$/i.test(ext) || /pdf/.test(file.type)) {
      say('A ler o PDF…'); const r = await F.lerPDF(await file.arrayBuffer(), say); let rows = r.rows;
      if (!r.temTexto && r.canvases.length) { rows = []; for (const c of r.canvases.slice(0, 4)) rows.push(...(await F.ocr(c, (m) => say('A reconhecer o texto da digitalização: ' + Math.round((m.progress || 0) * 100) + '%')))); }
      return I.tabelaDePosicoes(rows);
    }
    if (/^image\//.test(file.type) || /^(jpe?g|png|webp)$/i.test(ext)) { const c = await F.imagemCanvas(file); const rows = await F.ocr(c, (m) => say('A reconhecer o texto da fotografia: ' + Math.round((m.progress || 0) * 100) + '%')); return I.tabelaDePosicoes(rows); }
    throw new Error('formato não suportado: use Excel (.xlsx), CSV, PDF, Word (.docx) ou fotografia');
  }
  const melhorTabela = (tabs) => { let k = 0, b = -1; tabs.forEach((t, i) => { const d = I.detetar(t.linhas); const n = d.mapa.filter(Boolean).length * 10 + Math.min(9, t.linhas.length / 20); if (n > b) { b = n; k = i; } }); return k; };
  function interpretar() {
    const t = ST.tabs[ST.ti]; if (!t) return;
    if (!ST.det || ST.det._t !== ST.ti) { ST.det = I.detetar(t.linhas); ST.det._t = ST.ti; }
    // as linhas que já existem na unidade ficam por marcar: importar o mesmo ficheiro duas vezes não cria repetidos
    const Sx = AG.S(); ST.props = I.propor(t.linhas, ST.det, ST.tipo || '').map((p) => ({ ...p, on: !p.soEmb && !jaExiste(p, Sx).length }));
  }
  // registo que a linha vai criar, só para o comparar com os que já existem (os produtos e as pessoas novas não podem estar repetidos)
  function rascunho(p) {
    const idDe = (o, nome) => (o ? o.id : 'novo:' + norm(nome)), prod = (n) => idDe(prodDe(n), n), comum = { data: p.data || '' };
    if (p.tipo === 'compra') return ['compra', { ...comum, prod: prod(p.produto || p.desc || ''), q: p.q, valor: p.valor, fornecedor: p.entidade, doc: p.doc, lote: p.lote }];
    if (p.tipo === 'venda') return ['venda', { ...comum, cliente: p.entidade, fruta: p.fruta || p.produto, kg: p.kg != null ? p.kg : p.q, valor: p.valor, doc: p.doc, lote: p.lote }];
    if (p.tipo === 'custo') return ['custo', { ...comum, desc: p.desc || p.operacao || p.produto || 'Custo importado', cat: 'Outros', valor: p.valor, fornecedor: p.entidade, doc: p.doc, subs: subsDe(p.sub) }];
    return ['atv', { ...comum, tipo: p.tipo, operacao: p.operacao || I.NOME_TIPO[p.tipo], subs: subsDe(p.sub), prods: ['pulverizacao', 'fertilizacao'].includes(p.tipo) ? [p].concat(p.extra || []).filter((x) => x.produto).map((x) => ({ p: prod(x.produto), q: x.q })) : [],
      fruta: p.tipo === 'colheita' ? p.fruta || p.produto : '', kg: p.kg != null ? p.kg : p.tipo === 'colheita' ? p.q : '', lote: p.lote, notas: p.notas, trab: p.trab ? p.trab.split(/\s*[,;·]\s*|\s+e\s+/).filter(Boolean).map((t) => ({ t: idDe(trabDe(t), t), h: p.horas })) : [], maq: p.maq && maqDe(p.maq) ? [{ m: maqDe(p.maq).id, h: p.horas }] : [] }];
  }
  function jaExiste(p, Sx) { if (!raiz.RP || !p.data || ((AG.cfg() || {}).auto || {}).repet === false) return []; try { const [col, o] = rascunho(p); return RP.iguais(Sx || AG.S(), col, o); } catch (e) { return []; } }
  AG.ON.change.push((e) => {
    if (e.id === 'imp-file') { const f = e.files[0]; e.value = ''; if (!f) return true; ST.fich = f.name; ST.msg = 'A ler ' + f.name + '…'; ST.tabs = []; ST.props = []; ST.det = null; ST.tipo = ''; desenhar();
      lerFicheiro(f).then((tabs) => { const ajuda = (window.AGDR && AGDR.FOLHAS_AJUDA) || []; const nn = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim(); ST.tabs = tabs.filter((t) => t.linhas.length > 1 && !ajuda.includes(nn(t.nome))); if (!ST.tabs.length) throw new Error('não encontrei tabelas nem linhas com dados'); ST.ti = melhorTabela(ST.tabs); ST.tipo = (window.AGDR && AGDR.tipoDaFolha && AGDR.tipoDaFolha(ST.tabs[ST.ti].nome)) || ''; interpretar(); ST.msg = ''; desenhar(); }).catch((er) => { ST.msg = 'Não consegui ler o ficheiro: ' + I.erroTxt(er); desenhar(); });
      return true; }
    if (e.id === 'imp-folha') { ST.ti = Number(e.value); ST.tipo = (window.AGDR && AGDR.tipoDaFolha && AGDR.tipoDaFolha(ST.tabs[ST.ti].nome)) || ''; ST.det = null; interpretar(); desenhar(); return true; }
    if (e.id === 'imp-tipo') { ST.tipo = e.value; interpretar(); desenhar(); return true; }
    if (e.dataset && e.dataset.impSub != null) { if (e.value) ST.mapSub[e.dataset.impSub] = e.value; else delete ST.mapSub[e.dataset.impSub]; desenhar(); return true; }
    if (e.dataset && e.dataset.impCol != null) { ST.det.mapa[Number(e.dataset.impCol)] = e.value; interpretar(); desenhar(); return true; }
    if (e.dataset && e.dataset.impR != null) {
      const p = ST.props[Number(e.dataset.impR)], k = e.dataset.k; if (!p) return true;
      if (k === 'on') p.on = e.checked; else if (k === 'data') { p.data = e.value; } else if (k === 'iva') { p.iva = I.taxa(e.value); if (p._deIva) p.valor = null; I.semIva(p); } else if (['q', 'kg', 'valor', 'horas', 'area', 'm3'].includes(k)) { p[k] = I.num(e.value); if (k === 'valor') { delete p._deIva; p.valor_iva = null; } } else p[k] = e.value;
      // redesenha depois de o foco passar ao campo seguinte e devolve-lhe o foco
      setTimeout(() => { const a = document.activeElement, ch = a && a.dataset && a.dataset.impR != null ? [a.dataset.impR, a.dataset.k] : null; desenhar(); if (ch) { const n = document.querySelector('[data-imp-r="' + ch[0] + '"][data-k="' + ch[1] + '"]'); if (n) n.focus(); } }, 0);
      return true;
    }
    return false;
  });
  // Revisão das colunas por um modelo de IA, quando o AgroDR corre num ambiente que o oferece
  const ia = async () => { try { return raiz.claude && raiz.claude.use ? await raiz.claude.use('sample') : null; } catch (e) { return null; } };
  AG.ACTS['imp-ia'] = async (b) => {
    const s = await ia(); if (!s || !s.json) { toast('A revisão por IA não está disponível nesta vista.'); return; }
    const t = ST.tabs[ST.ti]; b.disabled = true; ST.msg = 'A IA está a rever as colunas…'; desenhar();
    try {
      const am = t.linhas.slice(ST.det.inicio, ST.det.inicio + 6);
      const v = await s.json('Tabela de registos agrícolas antigos. Cabeçalhos: ' + JSON.stringify(ST.det.cab) + '. Primeiras linhas: ' + JSON.stringify(am) + '. Para cada coluna, diz o campo correspondente, um destes ou "": ' + I.CAMPOS.map((c) => c[0] + ' (' + c[1] + ')').join(', ') + '. Diz também o tipo de registo mais provável, um destes: ' + I.TIPOS.map((x) => x[0]).join(', ') + '. Responde só com JSON: {"mapa":["campo",...],"tipo":"..."}');
      if (v && Array.isArray(v.mapa) && v.mapa.length === ST.det.cab.length) { ST.det.mapa = v.mapa.map((k) => (I.NOME_CAMPO[k] ? k : '')); if (I.NOME_TIPO[v.tipo]) ST.tipo = v.tipo; interpretar(); ST.msg = 'Colunas revistas pela IA: confirme antes de importar.'; }
      else ST.msg = 'A IA não devolveu uma resposta utilizável; mantive o reconhecimento automático.';
    } catch (e) { ST.msg = 'A revisão por IA falhou; mantive o reconhecimento automático.'; }
    desenhar();
  };
  AG.ACTS['imp-rm'] = (b) => { ST.props.splice(Number(b.dataset.i), 1); desenhar(); };
  AG.ACTS['imp-todos'] = (b) => { const v = b.dataset.v === '1'; ST.props.forEach((p) => { p.on = v; }); desenhar(); };
  AG.ACTS['imp-iva'] = (b) => { ST.props.forEach((p) => { if (p.on && I.faltaIva(p)) { p.iva = Number(b.dataset.v); I.semIva(p); } }); desenhar(); };
  AG.ACTS['imp-limpar'] = () => { Object.assign(ST, { fich: '', tabs: [], props: [], det: null, tipo: '', msg: '', mapSub: {} }); desenhar(); };
  AG.ACTS['imp-desfazer'] = async (b) => {
    const lote = b.dataset.lote; const cols = ['atv', 'compra', 'venda', 'custo', 'prod', 'trab'];
    const xs = cols.flatMap((c) => L(c).filter((o) => o.imp && o.imp.lote === lote).map((o) => [c, o.id]));
    if (!xs.length) { toast('Já não há registos desta importação.'); } else if (AGDR.confirmar && !(await AGDR.confirmar('Desfazer a importação', 'Apagar ' + C.nq(xs.length, 'registo importado', 'registos importados') + ' deste ficheiro (incluindo os produtos e trabalhadores criados)?'))) return;
    for (const [c, id] of xs) await AG.apagar(c, id, true);
    const h = (AG.cfg().imp_hist || []).filter((x) => x.lote !== lote); await gravar('cfg', { ...(L('cfg').find((c) => c.id === 'geral') || { id: 'geral' }), imp_hist: h });
    toast(C.nq(xs.length, 'registo apagado', 'registos apagados') + '.'); render();
  };
  AG.ACTS['imp-gravar'] = async (b) => {
    const xs = ST.props.filter((p) => p.on); if (!xs.length) { toast('Não há registos marcados.'); return; }
    const semTx = xs.filter(I.faltaIva).length; if (semTx) { toast('Falta indicar a taxa de IVA em ' + semTx + (semTx === 1 ? ' linha' : ' linhas') + '. Escreva-a em cada linha ou escolha uma para todas.'); return; }
    const semDt = xs.filter((p) => !p.data).length; if (semDt) { toast('Falta a data em ' + C.nq(semDt, 'linha', 'linhas') + '. Escreva-a ou desmarque a linha.'); return; }
    const neg = xs.filter(I.negativo).length; if (neg) { toast('Há números negativos em ' + C.nq(neg, 'linha', 'linhas') + '. Corrija-os ou desmarque a linha.'); return; }
    { const Sx = AG.S(), fs = xs.map((p) => foraDe(p, Sx)).filter((x) => x.length); if (fs.length) { toast(C.foraTxt([...new Set(fs.flat())]) + ' Desmarque ' + C.nq(fs.length, 'linha', 'linhas') + ' ou volte a pôr a ficha em uso.'); return; } }
    b.disabled = true; const lote = 'imp' + Date.now().toString(36); const imp = (p) => ({ lote, ficheiro: ST.fich, linha: p.linha });
    let n = 0; const novosProd = {}, novosTrab = {};
    const prodId = async (nome, un, tipo) => { const P = prodDe(nome); if (P) return P.id; const k = norm(nome); if (novosProd[k]) return novosProd[k]; const id = await gravar('prod', { nome: String(nome).trim(), tipo: tipo === 'fertilizacao' ? 'Fertilizante' : tipo === 'pulverizacao' ? 'Fitossanitário' : 'Outro', unidade: /kg/i.test(un) ? 'kg' : /^g$/i.test(un) ? 'g' : /ml/i.test(un) ? 'mL' : 'L', fonte: 'Importação', imp: { lote, ficheiro: ST.fich } }); novosProd[k] = id; return id; };
    const trabId = async (nome) => { const T = trabDe(nome); if (T) return T.id; const k = norm(nome); if (novosTrab[k]) return novosTrab[k]; const id = await gravar('trab', { nome: String(nome).trim(), tipo: 'Próprio', ativo: 'Sim', fonte: 'Importação', imp: { lote, ficheiro: ST.fich } }); novosTrab[k] = id; return id; };
    for (const p of xs) {
      const nota = [p.notas, p.sub && !CTX.subs(p.sub).length ? 'Local no ficheiro: ' + p.sub : ''].filter(Boolean).join(' · ');
      const comum = { data: p.data || '', fonte: 'Importação', imp: imp(p), ...(nota ? { notas: nota } : {}) };
      let col = 'atv', o;
      if (p.tipo === 'compra') { col = 'compra'; o = { ...comum, prod: await prodId(p.produto || p.desc || 'Produto importado', p.unidade, 'compra'), q: p.q != null ? p.q : '', valor: p.valor != null ? p.valor : '', iva: p.iva != null ? p.iva : '', fornecedor: p.entidade, doc: p.doc, lote: p.lote }; }
      else if (p.tipo === 'venda') { col = 'venda'; o = { ...comum, cliente: p.entidade, fruta: p.fruta || p.produto, kg: p.kg != null ? p.kg : p.q, valor: p.valor != null ? p.valor : '', iva: p.iva != null ? p.iva : '', doc: p.doc, lote: p.lote, ...(p.emb_n > 0 ? { emb_n: p.emb_n, emb_tipo: C.embNome(p.emb_tipo || 'Palote', C.embIx(AG.S())) } : {}) }; }
      else if (p.tipo === 'custo') { col = 'custo'; o = { ...comum, desc: p.desc || p.operacao || p.produto || 'Custo importado', cat: 'Outros', valor: p.valor != null ? p.valor : '', iva: p.iva != null ? p.iva : '', fornecedor: p.entidade, doc: p.doc, subs: subsDe(p.sub) }; }
      else {
        o = { ...comum, tipo: p.tipo, operacao: p.operacao || I.NOME_TIPO[p.tipo], subs: subsDe(p.sub) };
        if (p.area != null) o.area_trab = p.area;
        if (['pulverizacao', 'fertilizacao'].includes(p.tipo)) {
          const ps = [{ produto: p.produto, q: p.q, dose: p.dose, unidade: p.unidade }].concat(p.extra || []).filter((x) => x.produto);
          o.prods = []; for (const x of ps) o.prods.push({ p: await prodId(x.produto, x.unidade, p.tipo), q: x.q != null ? x.q : x.dose != null && p.area ? Math.round(x.dose * p.area * 1000) / 1000 : '' , ...(x.dose != null ? { dose: x.dose } : {}) });
          if (p.alvo) o.alvo = p.alvo; if (p.calda != null) o.calda = p.calda;
        }
        if (p.tipo === 'colheita') { o.fruta = p.fruta || p.produto; o.kg = p.kg != null ? p.kg : p.q; if (p.lote) o.lote = p.lote; }
        if (p.trab) { const ts = p.trab.split(/\s*[,;·]\s*|\s+e\s+/).filter(Boolean); o.trab = []; for (const t of ts) o.trab.push({ t: await trabId(t), h: p.horas != null ? p.horas : '' }); }
        if (p.tipo === 'rega') {
          if (p.horas != null) o.horas_rega = p.horas;
          const sts = L('setor').filter((s) => !C.arquivado(s) && o.subs.length && o.subs.every((x) => (s.subs || []).includes(x))); if (sts.length === 1) o.setor = sts[0].id; // só um setor rega estas subparcelas
          const m3 = p.m3 != null ? p.m3 : p.q != null && /^m(3|³)$/i.test(p.unidade || '') ? p.q : null; if (m3 != null) o.m3 = m3;
        }
        if (p.maq) { const M = maqDe(p.maq); if (M) o.maq = [{ m: M.id, h: p.horas != null ? p.horas : '' }]; else o.notas = [o.notas, 'Máquina: ' + p.maq].filter(Boolean).join(' · '); }
        if (p.valor != null) o.servico = p.valor;
      }
      const rep = jaExiste(p).filter((x) => !(x.imp && x.imp.lote === lote)); if (rep.length) o.rep_ok = rep.map((x) => x.id); // marcada à mão: é outro registo
      if (await gravar(col, o)) n++;
    }
    const g = L('cfg').find((c) => c.id === 'geral') || { id: 'geral' };
    await gravar('cfg', { ...g, imp_hist: [{ lote, ficheiro: ST.fich, data: new Date().toISOString(), n }].concat(g.imp_hist || []).slice(0, 50) });
    Object.assign(ST, { fich: '', tabs: [], props: [], det: null, tipo: '', msg: '', mapSub: {} });
    toast(C.nq(n, 'registo importado', 'registos importados') + '.'); render();
  };

  const opcCampos = (v) => '<option value="">(ignorar)</option>' + I.CAMPOS.map(([k, l]) => '<option value="' + k + '"' + (k === v ? ' selected' : '') + '>' + esc(l) + '</option>').join('');
  const nomesSubs = (txt) => { const ids = subsDe(txt); return ids.map((id) => (L('sub').find((s) => s.id === id) || {}).nome).filter(Boolean).join(', '); };
  function tabelaRev() {
    const ps = ST.props; if (!ps.length) return '<p class="mut">Não encontrei linhas com dados nesta tabela. Experimente outra folha ou corrija as colunas acima.</p>';
    const inp = (i, k, v, t, w) => '<input data-imp-r="' + i + '" data-k="' + k + '" value="' + esc(v == null ? '' : v) + '"' + (t ? ' type="' + t + '"' : '') + ' style="min-width:' + (w || 90) + 'px">';
    const Sx = AG.S(), linhas = ps.map((p, i) => {
      const av = I.avisos(p, CTX).concat(jaExiste(p, Sx).length ? ['já existe um registo igual'] : [], foraDe(p, Sx).map((n) => 'arquivado: ' + n)); const ns = nomesSubs(p.sub);
      const o = ['compra', 'venda', 'custo'].includes(p.tipo);
      return '<tr class="' + (p.on ? '' : 'imp-off') + '"><td><input type="checkbox" data-imp-r="' + i + '" data-k="on"' + (p.on ? ' checked' : '') + ' aria-label="Importar esta linha"></td>'
        + '<td><select data-imp-r="' + i + '" data-k="tipo">' + I.TIPOS.map(([k, l]) => '<option value="' + k + '"' + (k === p.tipo ? ' selected' : '') + '>' + l + '</option>').join('') + '</select></td>'
        + '<td>' + inp(i, 'data', p.data, 'date', 130) + (p.data ? '' : p.dataTxt ? '<small class="neg">«' + esc(p.dataTxt) + '»</small>' : '') + '</td>'
        + '<td>' + (o ? inp(i, 'entidade', p.entidade, '', 140) : inp(i, 'sub', p.sub, '', 120) + (ns && norm(ns) !== norm(p.sub) ? '<small class="mut">' + esc(ns) + '</small>' : '')) + '</td>'
        + '<td>' + (p.tipo === 'custo' ? inp(i, 'desc', p.desc || p.operacao, '', 150) : ['venda', 'colheita'].includes(p.tipo) ? inp(i, 'fruta', p.fruta || p.produto, '', 110) : inp(i, 'operacao', p.operacao, '', 130)) + '</td>'
        + '<td>' + (['pulverizacao', 'fertilizacao', 'compra'].includes(p.tipo) ? inp(i, 'produto', p.produto, '', 140) + (p.extra && p.extra.length ? '<small class="mut">+ ' + p.extra.map((x) => esc(x.produto)).join(', ') + '</small>' : '') : '') + '</td>'
        + '<td>' + (['venda', 'colheita'].includes(p.tipo) ? inp(i, 'kg', p.kg, '', 80) + ' kg' + (p.tipo === 'venda' && p.emb_n > 0 ? '<small class="mut">em ' + esc(C.embTxt([{ tipo: C.embNome(p.emb_tipo || 'Palote', null), n: p.emb_n }])) + '</small>' : '') : p.tipo === 'rega' && !(p.q != null && /^m(3|³)$/i.test(p.unidade || '')) ? inp(i, 'm3', p.m3, '', 70) + ' m³' : inp(i, 'q', p.q != null ? p.q : p.dose, '', 70) + ' ' + esc(p.unidade || '')) + '</td>'
        + '<td>' + (['compra', 'venda', 'custo'].includes(p.tipo) ? inp(i, 'valor', p.valor, '', 80) + (p.valor == null && p.valor_iva != null ? '<small class="mut">' + esc(AG.eur2(p.valor_iva)) + ' com IVA</small>' : '') : p.horas != null || p.trab ? inp(i, 'horas', p.horas, '', 60) + ' h' + (p.trab ? '<small class="mut">' + esc(p.trab) + '</small>' : '') : '') + '</td>'
        + '<td>' + (o ? inp(i, 'iva', p.iva, '', 54) + (p.valor != null && p.iva != null ? '<small class="mut">' + esc(AG.eur2(C.comIva(p.valor, p.iva))) + ' com IVA</small>' : '') : '') + '</td>'
        + '<td>' + (av.length ? '<small class="' + (av.some((x) => /sem |não encontrada|já existe|só embalagens|arquivado: /.test(x)) ? 'neg' : 'mut') + '">' + av.map(esc).join('<br>') + '</small>' : '<small class="pos">pronto</small>') + '</td>'
        + '<td><button type="button" class="b s x" data-act="imp-rm" data-i="' + i + '" aria-label="Apagar esta linha">×</button></td></tr>';
    }).join('');
    return '<div class="scroll"><table class="imp-t"><thead><tr><th></th><th>Tipo</th><th>Data</th><th>Subparcela / entidade</th><th>Operação / fruta</th><th>Produto</th><th>Quantidade</th><th>Valor sem IVA / horas</th><th>IVA (%)</th><th>Verificação</th><th></th></tr></thead><tbody>' + linhas + '</tbody></table></div>';
  }
  // a taxa nunca é adivinhada: quem importa escreve-a em cada linha ou escolhe uma para as que faltam
  const ivaTodas = () => { const n = ST.props.filter((p) => p.on && I.faltaIva(p)).length; return n ? '<div class="row imp-iva" style="margin-bottom:8px"><b class="neg">Falta a taxa de IVA em ' + n + (n === 1 ? ' linha.' : ' linhas.') + '</b> <span class="mut">Usar em todas as que faltam:</span>' + ((AGDR.TAXAS_IVA || [0, 6, 13, 23]).map((t) => '<button type="button" class="b s" data-act="imp-iva" data-v="' + t + '">' + (t ? t + ' %' : 'Sem IVA') + '</button>').join('')) + '</div>' : ''; };
  function corpo() {
    const hist = (AG.cfg().imp_hist || []);
    let h = '<div class="card"><h2>Escolher o ficheiro</h2><p class="mut">Escolha o ficheiro com os seus registos: tabela de Excel (.xlsx) ou CSV feita por si, um dos modelos Excel do AgroDR (separador «Modelos Excel»), PDF, Word (.docx) ou fotografia de um caderno. O AgroDR reconhece a tabela, associa cada coluna a um campo e propõe os registos. Confirme, corrija ou apague cada linha antes de importar: nada é gravado sem confirmação.</p>'
      + '<label class="b p file-b">Escolher ficheiro<input type="file" id="imp-file" accept=".xlsx,.xlsm,.csv,.txt,.tsv,.pdf,.docx,.xls,.doc,.ods,.odt,image/*" hidden></label>' + (ST.fich ? ' <span class="mut">' + esc(ST.fich) + '</span>' : '')
      + (ST.msg ? '<p class="' + (/Não consegui/.test(ST.msg) ? 'neg' : 'mut') + '">' + esc(ST.msg) + '</p>' : '') + '</div>';
    if (ST.tabs.length && ST.det) {
      const t = ST.tabs[ST.ti]; const tipoT = ST.tipo || I.tipoTabela(ST.det.mapa);
      h += '<div class="card"><h2>1. Colunas reconhecidas</h2><div class="row">' + (ST.tabs.length > 1 ? '<label>Folha ou tabela<select id="imp-folha">' + ST.tabs.map((x, i) => '<option value="' + i + '"' + (i === ST.ti ? ' selected' : '') + '>' + esc(x.nome) + ' (' + C.nq(x.linhas.length, 'linha', 'linhas') + ')</option>').join('') + '</select></label>' : '')
        + '<label>Os registos são sobretudo<select id="imp-tipo"><option value="">Automático (' + esc(I.NOME_TIPO[I.tipoTabela(ST.det.mapa)]) + ')</option>' + I.TIPOS.map(([k, l]) => '<option value="' + k + '"' + (k === ST.tipo ? ' selected' : '') + '>' + l + '</option>').join('') + '</select></label></div>'
        + '<p class="mut" style="font-size:13px">Cabeçalho na linha ' + ST.det.inicio + ' · reconhecimento ' + ST.det.confianca + '. Corrija o campo de cada coluna se for preciso.' + (AG.CLAUDE ? ' <button class="b s" data-act="imp-ia">Pedir à IA para rever as colunas</button>' : '') + '</p>'
        + '<div class="imp-cols">' + ST.det.cab.map((c, j) => '<label><span>' + esc(String(c).slice(0, 40)) + '</span><select data-imp-col="' + j + '">' + opcCampos(ST.det.mapa[j]) + '</select></label>').join('') + '</div></div>';
      // locais do ficheiro que não correspondem a subparcelas: o operador associa cada um
      const locais = [...new Set(ST.props.filter((p) => p.sub && !['compra', 'venda'].includes(p.tipo)).map((p) => p.sub))];
      const semPar = locais.filter((t) => { const n = norm(t); return ST.mapSub[n] || !subsDe(t).length; });
      if (semPar.length) {
        const subs = AG.usaveis('sub'); const pars = [...new Set(subs.map((s) => s.parcela).filter(Boolean))];
        const op = (n) => '<option value="">(escolher)</option><option value="-"' + (ST.mapSub[n] === '-' ? ' selected' : '') + '>Geral (sem subparcela)</option>' + pars.map((pa) => { const v = subs.filter((s) => s.parcela === pa).map((s) => s.id).join(','); return '<option value="' + esc(v) + '"' + (ST.mapSub[n] === v ? ' selected' : '') + '>Parcela ' + esc(pa) + ' (todas as subparcelas)</option>'; }).join('') + subs.map((s) => '<option value="' + esc(s.id) + '"' + (ST.mapSub[n] === s.id ? ' selected' : '') + '>' + esc(s.nome) + '</option>').join('');
        h += '<div class="card"><h2>Locais do ficheiro</h2><p class="mut" style="font-size:13px">Estes nomes não correspondem a subparcelas da unidade. Escolha a subparcela ou parcela de cada um (os que ficarem por escolher entram como nota no registo).</p><div class="imp-cols">' + semPar.map((t) => '<label><span>' + esc(t) + '</span><select data-imp-sub="' + esc(norm(t)) + '">' + op(norm(t)) + '</select></label>').join('') + '</div></div>';
      }
      const on = ST.props.filter((p) => p.on).length;
      h += '<div class="card"><h2>2. Registos propostos (' + ST.props.length + ')</h2><div class="row" style="margin-bottom:8px"><button class="b s" data-act="imp-todos" data-v="1">Marcar todos</button><button class="b s" data-act="imp-todos" data-v="0">Desmarcar todos</button><span class="mut">' + esc(t.nome) + ' · ' + I.NOME_TIPO[tipoT] + '</span></div>' + ivaTodas() + tabelaRev()
        + '<div class="row" style="margin-top:12px"><button class="b p" data-act="imp-gravar"' + (on ? '' : ' disabled') + '>Importar ' + C.nq(on, 'registo marcado', 'registos marcados') + '</button><button class="b" data-act="imp-limpar">Cancelar</button></div>'
        + '<p class="mut" style="font-size:12.5px">As linhas com «já existe um registo igual» ficam por marcar; marque-as só se forem mesmo outro registo. Os produtos e trabalhadores que ainda não existem são criados. Subparcelas que não reconheço ficam como nota no registo. Cada importação pode ser desfeita.</p></div>';
    }
    if (hist.length) h += '<div class="card"><h2>Importações feitas</h2><div class="scroll"><table><thead><tr><th>Data</th><th>Ficheiro</th><th class="n">Registos</th><th></th></tr></thead><tbody>' + hist.map((x) => '<tr><td>' + esc(AG.dataHora(x.data)) + '</td><td>' + esc(x.ficheiro) + '</td><td class="n">' + x.n + '</td><td><button class="b s neg" data-act="imp-desfazer" data-lote="' + esc(x.lote) + '">Desfazer</button></td></tr>').join('') + '</tbody></table></div></div>';
    return h;
  }
  function desenhar() { const el = document.getElementById('imp-box'); if (el) el.innerHTML = corpo(); }
  RENDER.importar = () => ({ t: 'Importar registos antigos', s: 'Excel, CSV, PDF, Word ou fotografia: confirme cada registo antes de importar', h: '<div id="imp-box">' + corpo() + '</div>' });
  if (!AG.VIEWS.some((v) => v[0] === 'importar')) AG.VIEWS.push(['importar', 'Importar registos antigos']);
  AGDR.IMP_ST = ST;
  document.head.insertAdjacentHTML('beforeend', '<style>.imp-cols{display:grid;grid-template-columns:repeat(auto-fill,minmax(170px,1fr));gap:8px}.imp-cols label span{display:block;font-size:12.5px;color:var(--mut,#667);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.imp-t td{vertical-align:top}.imp-t input,.imp-t select{font-size:13px;padding:4px 6px;min-height:0}.imp-t select[data-k=tipo]{min-width:150px}.imp-t small{display:block;font-size:11.5px;margin-top:2px}.imp-t tr.imp-off td{opacity:.45}.file-b{cursor:pointer;display:inline-flex}</style>');
})(typeof window !== 'undefined' ? window : globalThis);
