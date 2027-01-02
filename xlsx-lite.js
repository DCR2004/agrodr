// AgroGestor — gerador de ficheiros Excel (.xlsx) sem dependências.
// Escreve um ZIP (método "store") com as partes OpenXML mínimas: livro, folhas, estilos.
(function (raiz) {
  if (typeof INTL === 'undefined' && typeof require !== 'undefined') require('./intl.js'); // país, moeda e formatos
  const X = {};
  const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  const crc32 = (b) => { let c = 0xffffffff; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const enc = (s) => new TextEncoder().encode(s);
  // ZIP sem compressão.
  X.zip = (ficheiros) => {
    const partes = [], central = []; let off = 0;
    const agora = new Date(); const dt = ((agora.getFullYear() - 1980) << 9) | ((agora.getMonth() + 1) << 5) | agora.getDate(); const tm = (agora.getHours() << 11) | (agora.getMinutes() << 5) | (agora.getSeconds() >> 1);
    ficheiros.forEach(([nome, dados]) => {
      const n = enc(nome), d = typeof dados === 'string' ? enc(dados) : dados, c = crc32(d);
      const h = new DataView(new ArrayBuffer(30));
      h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, 0, true); h.setUint16(10, tm, true); h.setUint16(12, dt, true);
      h.setUint32(14, c, true); h.setUint32(18, d.length, true); h.setUint32(22, d.length, true); h.setUint16(26, n.length, true); h.setUint16(28, 0, true);
      partes.push(new Uint8Array(h.buffer), n, d);
      const e = new DataView(new ArrayBuffer(46));
      e.setUint32(0, 0x02014b50, true); e.setUint16(4, 20, true); e.setUint16(6, 20, true); e.setUint16(8, 0x0800, true); e.setUint16(10, 0, true); e.setUint16(12, tm, true); e.setUint16(14, dt, true);
      e.setUint32(16, c, true); e.setUint32(20, d.length, true); e.setUint32(24, d.length, true); e.setUint16(28, n.length, true); e.setUint32(42, off, true);
      central.push(new Uint8Array(e.buffer), n);
      off += 30 + n.length + d.length;
    });
    const tamC = central.reduce((t, b) => t + b.length, 0);
    const fim = new DataView(new ArrayBuffer(22));
    fim.setUint32(0, 0x06054b50, true); fim.setUint16(8, ficheiros.length, true); fim.setUint16(10, ficheiros.length, true); fim.setUint32(12, tamC, true); fim.setUint32(16, off, true);
    const tudo = [...partes, ...central, new Uint8Array(fim.buffer)];
    const out = new Uint8Array(tudo.reduce((t, b) => t + b.length, 0)); let p = 0; tudo.forEach((b) => { out.set(b, p); p += b.length; });
    return out;
  };
  const tx = (s) => esc(INTL.t(String(s == null ? '' : s))); // textos do AgroDR na língua do ecrã
  const esc = (s) => String(s == null ? '' : s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f￾￿]/g, '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const col = (i) => { let s = ''; i++; while (i) { const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; };
  // Estilos (índices de cellXfs).
  const EST = { txt: 0, cab: 1, titulo: 2, nota: 3, n2: 4, n0: 5, n3: 6, eur: 7, data: 8, tot_eur: 9, tot_n0: 10, tot_n2: 11, neg: 12, n1: 13, pct: 14, tot_n3: 15, tot_n1: 16 };
  // o formato da moeda e o das datas são os do país da unidade; o Excel troca ele próprio o separador decimal
  const fmtMoeda = () => { const a = INTL.atual(), q = '&quot;' + esc(a.moeda.simb) + '&quot;', n = '#,##0' + (a.casas ? '.' + '0'.repeat(a.casas) : ''); return a.moeda.antes ? q + (a.moeda.cola ? '' : '\\ ') + n : n + '\\ ' + q; };
  const fmtDatas = () => ({ mda: 'mm/dd/yyyy', amd: 'yyyy-mm-dd', dma_ponto: 'dd\\.mm\\.yyyy' }[INTL.atual().data] || 'dd/mm/yyyy');
  const estilos = () => ESTILOS.replace('@MOEDA@', fmtMoeda).replace('@DATA@', fmtDatas);
  const ESTILOS = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
    + '<numFmts count="5"><numFmt numFmtId="164" formatCode="@MOEDA@"/><numFmt numFmtId="165" formatCode="#,##0.000"/><numFmt numFmtId="166" formatCode="@DATA@"/><numFmt numFmtId="167" formatCode="#,##0.0"/><numFmt numFmtId="168" formatCode="0.0%"/></numFmts>'
    + '<fonts count="4"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="14"/><color rgb="FF2F6B48"/><name val="Calibri"/></font><font><i/><sz val="10"/><color rgb="FF666666"/><name val="Calibri"/></font></fonts>'
    + '<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFDCEBDD"/><bgColor indexed="64"/></patternFill></fill></fills>'
    + '<borders count="3"><border/><border><top style="thin"><color rgb="FF2F6B48"/></top></border><border><left style="thin"><color rgb="FF999999"/></left><right style="thin"><color rgb="FF999999"/></right><top style="thin"><color rgb="FF999999"/></top><bottom style="thin"><color rgb="FF999999"/></bottom></border></borders>'
    + '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="22">'
    + '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>'
    + '<xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"><alignment wrapText="1" vertical="center"/></xf>'
    + '<xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1"/>'
    + '<xf numFmtId="0" fontId="3" fillId="0" borderId="0" xfId="0" applyFont="1"/>'
    + '<xf numFmtId="4" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyAlignment="1"><alignment vertical="top"/></xf>'
    + '<xf numFmtId="3" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyAlignment="1"><alignment vertical="top"/></xf>'
    + '<xf numFmtId="165" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyAlignment="1"><alignment vertical="top"/></xf>'
    + '<xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyAlignment="1"><alignment vertical="top"/></xf>'
    + '<xf numFmtId="166" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyAlignment="1"><alignment vertical="top"/></xf>'
    + '<xf numFmtId="164" fontId="1" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1"/>'
    + '<xf numFmtId="3" fontId="1" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1"/>'
    + '<xf numFmtId="4" fontId="1" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1"/>'
    + '<xf numFmtId="0" fontId="1" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1"/>'
    + '<xf numFmtId="167" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyAlignment="1"><alignment vertical="top"/></xf>'
    + '<xf numFmtId="168" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyAlignment="1"><alignment vertical="top"/></xf>'
    + '<xf numFmtId="165" fontId="1" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1"/>'
    + '<xf numFmtId="167" fontId="1" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1"/>'
    // grelha com limites: texto, 3 casas, inteiro e cabeçalho
    + '<xf numFmtId="0" fontId="0" fillId="0" borderId="2" xfId="0" applyBorder="1"><alignment wrapText="1" vertical="center"/></xf>'
    + '<xf numFmtId="165" fontId="0" fillId="0" borderId="2" xfId="0" applyNumberFormat="1" applyBorder="1"><alignment vertical="center"/></xf>'
    + '<xf numFmtId="3" fontId="0" fillId="0" borderId="2" xfId="0" applyNumberFormat="1" applyBorder="1"><alignment vertical="center"/></xf>'
    + '<xf numFmtId="0" fontId="1" fillId="2" borderId="2" xfId="0" applyFont="1" applyFill="1" applyBorder="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>'
    // texto encostado ao cimo da célula, para as tabelas com células juntas
    + '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment vertical="top"/></xf>'
    + '</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';
  const serial = (iso) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || '')); return m ? (Date.UTC(+m[1], +m[2] - 1, +m[3]) - Date.UTC(1899, 11, 30)) / 864e5 : null; };
  const estiloNum = { eur: EST.eur, n0: EST.n0, n1: EST.n1, n2: EST.n2, n3: EST.n3, pct: EST.pct, data: EST.data };
  const estiloTot = { eur: EST.tot_eur, n0: EST.tot_n0, n1: EST.tot_n1, n2: EST.tot_n2, n3: EST.tot_n3 };
  const celula = (ref, v, f, tot, cru, cima) => {
    if (v && typeof v === 'object' && 'v' in v) { f = v.f || f; v = v.v; }
    if (v == null || v === '') return tot ? '<c r="' + ref + '" s="' + EST.neg + '"/>' : '';
    if (f === 'data') { const s = serial(v); if (s != null) return '<c r="' + ref + '" s="' + EST.data + '"><v>' + s + '</v></c>'; }
    if (typeof v === 'number' && Number.isFinite(v) && f && f !== 'txt' && f !== 'data') return '<c r="' + ref + '" s="' + ((tot ? estiloTot[f] : estiloNum[f]) || EST.n2) + '"><v>' + v + '</v></c>';
    if (typeof v === 'number' && Number.isFinite(v)) return '<c r="' + ref + '"' + (tot ? ' s="' + EST.neg + '"' : '') + '><v>' + v + '</v></c>';
    return '<c r="' + ref + '" t="inlineStr"' + (tot ? ' s="' + EST.neg + '"' : cima ? ' s="21"' : '') + '><is><t xml:space="preserve">' + (cru ? esc(v) : tx(v)) + '</t></is></c>';
  };
  // folha: { nome, titulo, subtitulo, nota, cols: [{h, f}], rows: [[...]], tot: [...], cru: 1 quando as linhas são nomes escritos pelo utilizador,
  //   unir: [[coluna, primeira linha, quantas]] para juntar células iguais seguidas (a tabela fica sem filtro, que o Excel não deixa usar com células juntas) }
  const folhaXml = (fo) => {
    const linhas = []; let r = 0;
    const lin = (cels, extra) => { r++; linhas.push('<row r="' + r + '"' + (extra || '') + '>' + cels.join('') + '</row>'); };
    if (fo.titulo) lin(['<c r="A' + (r + 1) + '" t="inlineStr" s="' + EST.titulo + '"><is><t>' + tx(fo.titulo) + '</t></is></c>'], ' ht="20" customHeight="1"');
    if (fo.subtitulo) lin(['<c r="A' + (r + 1) + '" t="inlineStr" s="' + EST.nota + '"><is><t xml:space="preserve">' + tx(fo.subtitulo) + '</t></is></c>']);
    if (fo.nota) lin(['<c r="A' + (r + 1) + '" t="inlineStr" s="' + EST.nota + '"><is><t xml:space="preserve">' + tx(fo.nota) + '</t></is></c>']);
    if (r) r++;
    const cab = r + 1;
    lin(fo.cols.map((c, i) => '<c r="' + col(i) + cab + '" t="inlineStr" s="' + EST.cab + '"><is><t xml:space="preserve">' + tx(c.h) + '</t></is></c>'));
    const cobertas = new Set(); (fo.unir || []).forEach(([c, a, n]) => { for (let k = 1; k < n; k++) cobertas.add(c + '|' + (a + k)); });
    fo.rows.forEach((row, k) => { const n = r + 1; lin(row.map((v, i) => celula(col(i) + n, cobertas.has(i + '|' + k) ? '' : v, fo.cols[i] && fo.cols[i].f, false, fo.cru, !!fo.unir)).filter(Boolean)); });
    const ult = r;
    if (fo.tot) { const n = r + 1; lin(fo.tot.map((v, i) => celula(col(i) + n, v, fo.cols[i] && fo.cols[i].f, true))); }
    const larg = fo.cols.map((c, i) => Math.min(60, Math.max(8, String(c.h).length * (c.f && c.f !== 'txt' ? 1 : 1.1) + 2, ...fo.rows.slice(0, 500).map((row) => { let v = row[i]; if (v && typeof v === 'object' && 'v' in v) v = v.v; return (v == null ? 0 : typeof v === 'number' ? 12 : String(v).length) + 2; }))));
    const congela = '<sheetViews><sheetView workbookViewId="0"><pane ySplit="' + cab + '" topLeftCell="A' + (cab + 1) + '" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>';
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">'
      + congela + '<cols>' + larg.map((w, i) => '<col min="' + (i + 1) + '" max="' + (i + 1) + '" width="' + w.toFixed(1) + '" customWidth="1"/>').join('') + '</cols>'
      + '<sheetData>' + linhas.join('') + '</sheetData>'
      + ((fo.unir || []).length ? '<mergeCells count="' + fo.unir.length + '">' + fo.unir.map(([c, a, n]) => '<mergeCell ref="' + col(c) + (cab + 1 + a) + ':' + col(c) + (cab + a + n) + '"/>').join('') + '</mergeCells>' : fo.rows.length && fo.cols.length ? '<autoFilter ref="A' + cab + ':' + col(fo.cols.length - 1) + Math.max(cab, ult) + '"/>' : '')
      + '<pageMargins left="0.5" right="0.5" top="0.6" bottom="0.6" header="0.3" footer="0.3"/><pageSetup paperSize="9" orientation="' + (fo.cols.length > 7 ? 'landscape' : 'portrait') + '" fitToWidth="1" fitToHeight="0"/></worksheet>';
  };
  // folha de modelo oficial: { nome, grelha: [[valor | { v, s: 'cab'|'neg'|'nota', f: 'n3'|'n0' }]], juntar: ['A1:M1'], larg: [], alt: { linha: altura }, fixar }
  const grelhaXml = (fo) => {
    const EG = { cab: 20, neg: EST.neg, nota: EST.nota }, sf = { n3: 18, n0: 19 };
    const linhas = fo.grelha.map((row, y) => '<row r="' + (y + 1) + '"' + ((fo.alt || {})[y + 1] ? ' ht="' + fo.alt[y + 1] + '" customHeight="1"' : '') + '>' + row.map((c, x) => {
      const o = c && typeof c === 'object' ? c : { v: c }, ref = col(x) + (y + 1), num = typeof o.v === 'number' && Number.isFinite(o.v), s = o.s ? EG[o.s] : num ? sf[o.f] || 17 : 17;
      return o.v === '' || o.v == null ? '<c r="' + ref + '" s="' + s + '"/>' : num ? '<c r="' + ref + '" s="' + s + '"><v>' + o.v + '</v></c>' : '<c r="' + ref + '" t="inlineStr" s="' + s + '"><is><t xml:space="preserve">' + esc(o.v) + '</t></is></c>';
    }).join('') + '</row>');
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>'
      + (fo.fixar ? '<sheetViews><sheetView workbookViewId="0"><pane ySplit="' + fo.fixar + '" topLeftCell="A' + (fo.fixar + 1) + '" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>' : '')
      + '<cols>' + (fo.larg || []).map((w, i) => '<col min="' + (i + 1) + '" max="' + (i + 1) + '" width="' + w + '" customWidth="1"/>').join('') + '</cols><sheetData>' + linhas.join('') + '</sheetData>'
      + ((fo.juntar || []).length ? '<mergeCells count="' + fo.juntar.length + '">' + fo.juntar.map((r) => '<mergeCell ref="' + r + '"/>').join('') + '</mergeCells>' : '')
      + '<pageMargins left="0.4" right="0.4" top="0.5" bottom="0.5" header="0.3" footer="0.3"/><pageSetup paperSize="9" orientation="landscape" fitToWidth="1" fitToHeight="0"/></worksheet>';
  };
  const nomeFolha = (s, usados) => { let n = String(s || 'Folha').replace(/[\[\]:*?/\\]/g, ' ').trim().slice(0, 31) || 'Folha'; let k = 2; const b = n; while (usados.has(n.toLowerCase())) n = b.slice(0, 28) + ' ' + k++; usados.add(n.toLowerCase()); return n; };
  // Livro com várias folhas -> Uint8Array.
  X.livro = (folhas, props) => {
    const usados = new Set(); const nomes = folhas.map((f) => nomeFolha(f.grelha ? f.nome : INTL.t(String(f.nome || 'Folha')), usados));
    const fx = [
      ['[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>' + folhas.map((f, i) => '<Override PartName="/xl/worksheets/sheet' + (i + 1) + '.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>').join('') + '</Types>'],
      ['_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>'],
      ['docProps/core.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>' + tx((props && props.titulo) || '') + '</dc:title><dc:creator>AgroDR</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">' + new Date().toISOString().slice(0, 19) + 'Z</dcterms:created></cp:coreProperties>'],
      ['xl/workbook.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>' + nomes.map((n, i) => '<sheet name="' + esc(n) + '" sheetId="' + (i + 1) + '" r:id="rId' + (i + 1) + '"/>').join('') + '</sheets></workbook>'],
      ['xl/_rels/workbook.xml.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' + folhas.map((f, i) => '<Relationship Id="rId' + (i + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet' + (i + 1) + '.xml"/>').join('') + '<Relationship Id="rId' + (folhas.length + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>'],
      ['xl/styles.xml', estilos()],
    ];
    folhas.forEach((f, i) => fx.push(['xl/worksheets/sheet' + (i + 1) + '.xml', f.grelha ? grelhaXml(f) : folhaXml(f)]));
    return X.zip(fx);
  };
  X.MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  if (typeof module !== 'undefined' && module.exports) module.exports = X; else raiz.XL = X;
})(typeof window !== 'undefined' ? window : globalThis);
