// AgroDR — leitura automática de faturas (PDF ou fotografia) para preencher os documentos de compra e venda.
//  1) Código QR das faturas portuguesas (Portaria n.º 195/2020 e especificações técnicas da AT, versão 1.1):
//     NIF do emitente e do adquirente, tipo e data do documento, número, ATCUD, bases e IVA por taxa, total.
//  2) Texto do PDF (pdf.js) ou da fotografia (OCR com o Tesseract, no próprio dispositivo):
//     linhas com descrição, quantidade, unidade, preço, desconto, IVA e total, lote e validade.
//  Tudo corre no navegador: a fatura nunca sai do dispositivo.
// As funções de leitura do texto são puras (testes em Node: tests/fatura.test.mjs).
(function (raiz) {
  const F = {};
  const semAc = (s) => String(s == null ? '' : s).normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  F.norm = (s) => semAc(s).toLowerCase().replace(/®|™/g, '').replace(/[^a-z0-9%]+/g, ' ').replace(/\s+/g, ' ').trim();

  // Número em formato português ou inglês: 1.234,56 · 1234,56 · 1,234.56 · 1234.56 · 23% · (10,00)
  F.num = (s) => {
    let t = String(s == null ? '' : s).trim().replace(/[€%\s\u00a0]/g, '').replace(/^\((.*)\)$/, '-$1').replace(/-$/, '');
    if (!/^[-+]?[\d.,]*\d[\d.,]*$/.test(t)) return null;
    const lc = t.lastIndexOf(','), lp = t.lastIndexOf('.');
    if (lc > -1 && lp > -1) t = lc > lp ? t.replace(/\./g, '').replace(',', '.') : t.replace(/,/g, '');
    else if (lc > -1) t = (t.match(/,/g).length > 1) ? t.replace(/,/g, '') : t.replace(',', '.');
    else if (lp > -1 && t.match(/\./g).length > 1) t = t.replace(/\./g, '');
    const v = parseFloat(t); return Number.isFinite(v) ? v : null;
  };
  const r2 = (v) => Math.round(v * 100) / 100;

  // NIF português: 9 algarismos com dígito de controlo (módulo 11).
  F.nifValido = (n) => { const s = String(n || '').replace(/\D/g, ''); if (!/^[1-9]\d{8}$/.test(s)) return false; let t = 0; for (let i = 0; i < 8; i++) t += Number(s[i]) * (9 - i); const r = t % 11; return (r < 2 ? 0 : 11 - r) === Number(s[8]); };

  // ---------- código QR (Portaria n.º 195/2020) ----------
  F.TIPOS_DOC = { FT: 'Fatura', FS: 'Fatura simplificada', FR: 'Fatura-recibo', NC: 'Nota de crédito', ND: 'Nota de débito', GT: 'Guia de transporte', GR: 'Guia de remessa', GA: 'Guia de movimentação de ativos próprios', GC: 'Guia de consignação', GD: 'Guia ou nota de devolução', RC: 'Recibo', RG: 'Recibo', PF: 'Fatura pró-forma', OR: 'Orçamento', NE: 'Nota de encomenda', FC: 'Fatura de consignação', FO: 'Folha de obra', CM: 'Consulta de mesa', CC: 'Crédito de consignação', OU: 'Outro' };
  F.qr = (s) => {
    const t = String(s || '').trim();
    if (!/^A:\d{9}\*B:/.test(t)) return null;
    const o = {};
    t.split('*').forEach((p) => { const i = p.indexOf(':'); if (i > 0) o[p.slice(0, i)] = p.slice(i + 1); });
    const n = (k) => (o[k] != null && o[k] !== '' ? parseFloat(o[k]) : 0);
    const taxas = [];
    ['I', 'J', 'K'].forEach((R) => {
      if (o[R + '1'] == null || o[R + '1'] === '0') return;
      [[2, 0, 'isento'], [3, 4, 'reduzida'], [5, 6, 'intermédia'], [7, 8, 'normal']].forEach(([b, v, esc]) => {
        const base = n(R + b), iva = v ? n(R + v) : 0;
        if (!base && !iva) return;
        taxas.push({ regiao: o[R + '1'], escalao: esc, base, iva, taxa: base ? Math.round((iva / base) * 100) : 0 });
      });
    });
    const f = o.F || '';
    const base = r2(taxas.reduce((x, y) => x + y.base, 0) + n('L'));
    const total = o.O != null ? n('O') : r2(base + n('N'));
    return {
      nif_emitente: o.A || '', nif_adquirente: o.B || '', pais: o.C || '', tipo: o.D || '', tipo_nome: F.TIPOS_DOC[o.D] || '', estado: o.E || '',
      data: /^\d{8}$/.test(f) ? f.slice(0, 4) + '-' + f.slice(4, 6) + '-' + f.slice(6, 8) : '',
      numero: o.G || '', atcud: o.H || '', taxas, nao_sujeito: n('L'), selo: n('M'), impostos: n('N'), base, total, retencao: n('P'), outros: o.S || '',
    };
  };

  // ---------- linhas de texto ----------
  // Junta as palavras (PDF ou OCR) em linhas e as linhas em células separadas por espaços largos.
  // itens: [{t, x, y, w, h}] com y a crescer para baixo.
  F.linhasDeItens = (itens) => {
    const xs = itens.filter((i) => String(i.t).trim()).map((i) => ({ ...i, t: String(i.t).replace(/\s+/g, ' ') })).sort((a, b) => a.y - b.y || a.x - b.x);
    const rows = [];
    xs.forEach((i) => {
      const h = i.h || 8; const yc = i.y + h / 2;
      let r = rows.find((x) => Math.abs(x.yc - yc) < Math.max(3, Math.min(h, x.h) * 0.55));
      if (!r) { r = { yc, h, it: [] }; rows.push(r); }
      r.it.push(i);
    });
    rows.sort((a, b) => a.yc - b.yc);
    return rows.map((r) => {
      const it = r.it.sort((a, b) => a.x - b.x);
      const cw = it.reduce((t, i) => t + (i.w || 0) / Math.max(1, i.t.length), 0) / it.length || 5;
      const cells = [];
      it.forEach((i) => {
        const c = cells[cells.length - 1];
        const gap = c ? i.x - (c.x + c.w) : 99;
        if (c && gap < cw * 1.6) { c.t += (gap > cw * 0.25 && !/\s$/.test(c.t) && !/^\s/.test(i.t) ? ' ' : '') + i.t; c.w = i.x + (i.w || 0) - c.x; }
        else cells.push({ t: i.t, x: i.x, w: i.w || cw * i.t.length });
      });
      cells.forEach((c) => { c.t = c.t.trim(); });
      return { y: r.yc, cells: cells.filter((c) => c.t), txt: cells.map((c) => c.t).join('  ').trim() };
    }).filter((r) => r.txt);
  };
  // Texto simples (sem posições): uma linha por linha, células separadas por 2+ espaços ou tabulação.
  F.linhasDeTexto = (texto) => String(texto || '').split(/\r?\n/).map((l, i) => { const cs = l.split(/\t|\s{2,}|\s\|\s/).map((t) => t.trim()).filter(Boolean); let x = 0; return { y: i * 10, cells: cs.map((t) => { const c = { t, x, w: t.length * 6 }; x += t.length * 6 + 18; return c; }), txt: cs.join('  ') }; }).filter((r) => r.txt);

  // ---------- cabeçalho ----------
  const RX_DATA = /\b(\d{4})[-/.](\d{2})[-/.](\d{2})\b|\b(\d{2})[-/.](\d{2})[-/.](\d{4})\b/;
  const isoData = (m) => (m ? (m[1] ? m[1] + '-' + m[2] + '-' + m[3] : m[6] + '-' + m[5] + '-' + m[4]) : '');
  const dataOk = (d) => { if (!d) return false; const x = new Date(d + 'T12:00:00'); return !isNaN(x) && x.getFullYear() > 2000 && x.getFullYear() < 2100; };
  F.cabecalho = (rows) => {
    const txt = rows.map((r) => r.txt);
    const tudo = txt.join('\n');
    const o = { nifs: [], data: '', vencimento: '', numero: '', atcud: '', total: null, base: null, iva: null, emitente: '', tipo: '' };
    // NIF (com e sem etiqueta), por ordem de aparição
    const vistos = new Set();
    const rxNif = /(?:NIF|NIPC|N\.?\s?I\.?\s?F\.?|Contribuinte|Contrib\.?|VAT|Tax\s*ID|N\.?º?\s*Contr\w*)\s*(?:n\.?º|nº)?\s*[:.]?\s*(?:PT\s?)?(\d{3}\s?\d{3}\s?\d{3})\b|\bPT\s?(\d{9})\b/gi;
    let m; while ((m = rxNif.exec(tudo))) { const n = (m[1] || m[2]).replace(/\s/g, ''); if (F.nifValido(n) && !vistos.has(n)) { vistos.add(n); o.nifs.push(n); } }
    // tipo e número do documento
    const rxNum = /\b(FT|FR|FS|NC|ND|GT|GR|FA|VD|RC)\s?([A-Z0-9][A-Z0-9.-]{0,14})\s?\/\s?(\d{1,9})\b/;
    for (const t of txt) { const x = rxNum.exec(t); if (x) { o.numero = x[1] + ' ' + x[2] + '/' + x[3]; o.tipo = x[1]; break; } }
    if (!o.numero) for (const t of txt) { const x = /(?:fatura|factura|invoice|documento|n\.?º\s*(?:do\s*)?doc\w*)\s*(?:n\.?º|nº|no\.?|n\.)?\s*[:.]?\s*([A-Z]{0,4}\s?[A-Z0-9-]*\/?\d{2,})/i.exec(t); if (x && /\d/.test(x[1])) { o.numero = x[1].trim(); break; } }
    if (!o.tipo) { const x = /\b(fatura[- ]recibo|factura[- ]recibo|fatura simplificada|nota de cr[ée]dito|nota de d[ée]bito|guia de transporte|guia de remessa|fatura|factura|recibo)\b/i.exec(tudo); if (x) o.tipo = { fatura: 'FT', factura: 'FT', recibo: 'RC' }[x[1].toLowerCase()] || (/recibo/i.test(x[1]) ? 'FR' : /simpl/i.test(x[1]) ? 'FS' : /cr[ée]d/i.test(x[1]) ? 'NC' : /d[ée]b/i.test(x[1]) ? 'ND' : /transp/i.test(x[1]) ? 'GT' : 'GR'); }
    const at = /ATCUD\s*[:.]?\s*([A-Z0-9]{8,}-\d+)/i.exec(tudo); if (at) o.atcud = at[1];
    // datas: a da emissão (etiqueta «data» ou «emissão») e a do vencimento, mesmo na mesma linha
    const RXD = '(\\d{4}[-/.]\\d{2}[-/.]\\d{2}|\\d{2}[-/.]\\d{2}[-/.]\\d{4})';
    const rxEt = new RegExp('(venc\\w*|data\\s*(?:de\\s*)?(?:vencimento|limite)|pagamento\\s*at[eé]|due(?:\\s*date)?|data\\s*(?:de\\s*)?(?:emiss[aã]o|do\\s*documento|da\\s*fatura)?|emiss[aã]o|date)\\s*[:.]?\\s*' + RXD, 'gi');
    const iso = (v) => isoData(RX_DATA.exec(v));
    txt.forEach((t, i) => {
      let m; rxEt.lastIndex = 0; let achou = false;
      while ((m = rxEt.exec(t))) { achou = true; const v = iso(m[2]); if (!dataOk(v)) continue; if (/venc|limite|pagamento|due/i.test(m[1])) { if (!o.vencimento) o.vencimento = v; } else if (!o.data) o.data = v; }
      // etiqueta numa linha e a data na seguinte
      if (!achou && /^(data|date|emiss)/i.test(t.trim()) && !RX_DATA.test(t)) { const v = iso(txt[i + 1] || ''); if (dataOk(v)) { if (/venc/i.test(t)) { if (!o.vencimento) o.vencimento = v; } else if (!o.data) o.data = v; } }
    });
    if (!o.data) { for (const t of txt) { if (/validade|lote|val\.|venc/i.test(t)) continue; const v = iso(t); if (dataOk(v)) { o.data = v; break; } } }
    // totais: o maior «total» é o total do documento; base e IVA pelas etiquetas
    const valsDe = (t) => (t.match(/-?\d{1,3}(?:[.\s]\d{3})*,\d{2}\b|-?\d+[.,]\d{2}\b/g) || []).map(F.num).filter((v) => v != null);
    txt.forEach((t, i) => {
      const s = semAc(t).toLowerCase(); const vs = valsDe(t).length ? valsDe(t) : /total|incid|iva/.test(s) ? valsDe(txt[i + 1] || '') : [];
      if (!vs.length) return;
      const ult = vs[vs.length - 1];
      if (/total\s*(a\s*pagar|do\s*documento|geral|c\/?\s*iva|com\s*iva|liquido|€|eur)|^total\b(?!\s*(iva|ilíquido|iliquido|s\/|sem|merc|desc|base|ret))|valor\s*a\s*pagar|total\s*\(eur\)/.test(s)) { if (o.total == null || ult > o.total) o.total = ult; }
      if (/total\s*(iliquido|s\/?\s*iva|sem\s*iva|merc)|subtotal|total\s*liquido/.test(s) && o.base == null) o.base = ult;
      if (/total\s*(de\s*)?iva|valor\s*(do\s*)?iva|^iva\b/.test(s) && o.iva == null) o.iva = ult;
    });
    // emitente: a primeira linha de texto «com nome» no topo da primeira página
    const lixo = /^(original|duplicado|triplicado|segunda via|fatura|factura|recibo|pág|pag\.|page|data|nif|contribuinte|cliente|exmo|v\/?\s?ref|documento|n\.?º|tel|fax|email|e-mail|www|http|morada|iban|capital social)/i;
    // a firma completa («…, Lda», «…, S.A.») vale mais do que uma palavra solta do logótipo
    const firma = rows.slice(0, 14).map((r) => r.txt.replace(/\s+/g, ' ').trim()).find((t) => t.length < 90 && /[A-Za-zÀ-ú]{3,}/.test(t) && !lixo.test(t) && /(?:[,\s])(?:lda|l\.da|limitada|s\.?\s?a\.?|unipessoal(?:,?\s*lda)?|crl|c\.r\.l\.?|coop(?:erativa)?)\.?$/i.test(t));
    if (firma) o.emitente = firma.replace(/\s+,/g, ',');
    o.aut_venda = rows.slice(0, 30).concat(rows.slice(-12)).map((r) => F.autVenda(r.txt)).find(Boolean) || '';
    if (!firma) for (const r of rows.slice(0, 12)) { const t = r.cells[0] ? r.cells[0].t : r.txt; if (/[A-Za-zÀ-ú]{3,}/.test(t) && !lixo.test(t.trim()) && !RX_DATA.test(t) && t.length < 70) { o.emitente = t.replace(/\s{2,}.*/, '').trim(); break; } }
    return o;
  };

  // ---------- linhas de produtos ----------
  const UN = { un: 'un', uni: 'un', und: 'un', unid: 'un', unidade: 'un', unidades: 'un', uds: 'un', ud: 'un', u: 'un', pc: 'un', pcs: 'un', 'pç': 'un', kg: 'kg', kgs: 'kg', quilo: 'kg', g: 'g', gr: 'g', grs: 'g', ton: 'ton', t: 'ton', tn: 'ton', l: 'L', lt: 'L', lts: 'L', litro: 'L', litros: 'L', ml: 'mL', cx: 'cx', caixa: 'cx', emb: 'emb', embalagem: 'emb', sc: 'emb', saco: 'emb', sacos: 'emb', bid: 'emb', bidao: 'emb', jerrican: 'emb', m3: 'm³', 'm³': 'm³', m: 'm', mt: 'm', mts: 'm', h: 'h', hr: 'h', hrs: 'h', hora: 'h', horas: 'h', dia: 'dia', dias: 'dia', ha: 'ha', km: 'km', kwh: 'kWh', pal: 'palote', palote: 'palote', palotes: 'palote', palete: 'palote', paletes: 'palote' };
  F.unidade = (t) => UN[semAc(String(t || '')).toLowerCase().replace(/\.$/, '')] || '';
  const HDR = { desc: /descri|designa|artigo|produto|^item$|servi[cç]o|^ref/i, q: /^q(td|ua?nt|t)|quant|^qtd/i, un: /^un(id)?\.?$|^u\.?m\.?$|^ud\.?$/i, p: /pre[cç]o|p\.?\s*unit|^pvp|unit[aá]rio|valor\s*unit|^p\.?u\.?$/i, d: /^(desc\.?|dto\.?|%\s*desc\.?|desconto|desc\.?\s*%)$/i, iva: /iva|taxa|^tx/i, t: /total|import[aâ]ncia|^valor$|^montante|liquido|líquido/i, lote: /^lote/i };
  const FIM = /^(total|sub-?total|resumo|quadro\s*resumo|base\s*(de\s*)?incid|incid[eê]ncia|motivo\s*(de\s*)?isen|taxa\s*iva|iva\s*\d|observa|condi[cç][oõ]es|forma\s*de\s*pagamento|meios?\s*de\s*pagamento|processado\s*por|documento\s*processado|este\s*documento|os\s*bens|transporte|valor\s*a\s*pagar|iban|banco)/i;
  const TAXAS_IVA = [23, 22, 16, 13, 12, 9, 6, 5, 4, 0];
  // tamanho da embalagem escrito na descrição: «5 LT», «20 KG», «12x1L» (caixa de 12). As concentrações («250 G/L») não contam
  const RX_TAM = /(?:(\d{1,3})\s*[x×*]\s*)?(\d+(?:[.,]\d+)?)\s*(kgs?|gr?s?|litros?|lts?|l|ml)(?![a-z0-9])(?!\s*\/)/gi;
  F.embalagem = (desc) => {
    const xs = [...String(desc || '').matchAll(RX_TAM)].map((m) => { const v = F.num(m[2]), u = F.unidade(m[3]), n = Number(m[1]) || 0; return v > 0 && u ? { q: u === 'g' || u === 'mL' ? v / 1000 : v, un: u === 'g' ? 'kg' : u === 'mL' ? 'L' : u, ...(n > 1 ? { n } : {}), grande: u === 'kg' || u === 'L' } : null; }).filter(Boolean);
    if (!xs.length) return null;
    const { grande, ...e } = xs.find((x) => x.grande) || xs[xs.length - 1]; return e; // «SCORE 250 G 5 LT»: a embalagem é a de 5 L
  };
  // número de autorização de venda do produto, escrito na fatura: «(AV.0904)», «APV n.º 3245», «ACP 0242»
  F.autProduto = (txt) => { const m = /(?:^|[^A-Za-zÀ-ú])(AV|APV|ACP)\s*\.?\s*(?:n\.?\s*[º°o]?\s*\.?\s*)?[:.-]?\s*([0-9O]{3,5})(?![0-9A-Za-z])/i.exec(String(txt || '')); if (!m) return null; const num = m[2].replace(/O/gi, '0').padStart(4, '0'), t = m[1].toUpperCase(); return { k: t + num, t, num }; };
  // autorização do estabelecimento de venda (Lei n.º 26/2013): «Autorização N. 123-DV-R»
  F.autVenda = (txt) => { const m = /(?:autoriza[cç][aã]o|aut\.)[^\d\n]{0,40}?(\d{1,5})\s*[-–/]\s*(D\s?V?|V)(?:\s*[-–/]\s*([A-Z]{1,3}))?(?![A-Za-z0-9])/i.exec(String(txt || '')); return m ? [m[1], m[2].replace(/\s/g, ''), m[3]].filter(Boolean).join('-').toUpperCase() : ''; };
  // o que os fornecedores acrescentam à descrição e não faz parte do nome (transporte de mercadorias perigosas)
  const RX_ADR = /\s*\(?\s*(?:isento\s+(?:de\s+|do\s+)?ADR|ADR\s+(?:isento|\d)|qt\.?\s*lim)[\s\S]*$/i;
  F.nomeProduto = (desc) => { const t = String(desc || '').replace(RX_ADR, '').replace(/\(?\s*(?:AV|APV|ACP)\s*\.?\s*(?:n\.?\s*[º°o]?\s*\.?\s*)?[:.-]?\s*[0-9O]{3,5}\s*\)?/i, ' '), limpo = t.replace(RX_TAM, (m) => (/[x×*]/.test(m) || /^\s*[\d.,]+\s*(kgs?|litros?|lts?|l|gr?s?|ml)\s*$/i.test(m) ? ' ' : m)).replace(/\s+/g, ' ').trim().replace(/(?:[\s\-–·,(]+(?:sacos?|bid[ãa]o|garrafas?|jerrican|emb(?:alagem)?|lata|balde|cx|caixas?)\.?)?[\s\-–·,(]*$/i, ''); return /[A-Za-zÀ-ú]{3,}/.test(limpo) ? limpo : t.replace(/\s+/g, ' ').trim(); };
  // Quantidade de uma linha na medida do produto. A fatura diz «1 UN de SCORE 5 LT a 188,00 €»: são 5 L a 37,60 €/L.
  // l: {quantidade, unidade, preco, valor, desc}; pu: unidade do produto (L, kg, g, mL); o: {ficha: tamanho da embalagem na ficha, ref: último preço por L ou kg}
  // Devolve {modo: 'emb', …} quando a quantidade da fatura conta embalagens, {modo: 'med', …} quando já vem em L ou kg, ou null quando não se sabe.
  const PARA = { 'kg>g': 1000, 'L>mL': 1000, 'g>kg': 0.001, 'mL>L': 0.001, 'ton>kg': 1000, 'kg>ton': 0.001 };
  F.converte = (q, de, para) => (de === para ? q : PARA[de + '>' + para] ? q * PARA[de + '>' + para] : null);
  F.porMedida = (l, pu, o) => {
    o = o || {}; const q = Number(l.quantidade); if (!(q > 0) || !/^(L|kg|g|mL|ton)$/.test(pu || '')) return null;
    const e = F.embalagem(l.desc), tam = (e && F.converte(e.q, e.un, pu)) || Number(o.ficha) || 0; if (!(tam > 0)) return null;
    const un = l.unidade || 'un', conta = /^(un|emb|cx|palote)$/.test(un), med = conta ? q : F.converte(q, un, pu); if (med == null) return null;
    const val = Math.abs(Number(l.valor)) || 0, ref = Number(o.ref) || 0, longe = (t) => (ref > 0 && val > 0 ? Math.abs(Math.log(val / t / ref)) : null), inteiro = Math.abs(q - Math.round(q)) < 1e-6;
    // «12x1L»: a linha é a caixa, a não ser que a quantidade já conte as garrafas (12, 24…) ou que o preço habitual diga o contrário
    let cx = conta && e && e.n ? (un === 'cx' || q % e.n ? e.n : 1) : 1;
    if (conta && e && e.n && ref > 0 && val > 0) { const a = longe(q * tam * e.n), b = longe(q * tam); cx = a <= b ? e.n : 1; }
    const total = q * tam * cx, r = (v, k) => Math.round(v * k) / k;
    const emb = { modo: 'emb', quantidade: r(total, 1000), unidade: pu, preco: l.preco == null || l.preco === '' ? '' : r(Number(l.preco) / (tam * cx), 1e6), emb_n: q, emb_q: tam, emb_cx: cx > 1 ? cx : '', emb_preco: l.preco };
    const medida = { modo: 'med', quantidade: r(med, 1000), unidade: pu, preco: l.preco == null || l.preco === '' ? '' : r(Number(l.preco) * q / med, 1e6), emb_n: r(med / tam, 1000), emb_q: tam };
    const claro = (x, y) => { const a = longe(x), b = longe(y); return a != null && a < 0.4 && b > 0.7; };
    if (conta) return q >= tam && claro(med, total) ? { ...medida, outra: emb } : { ...emb, outra: q >= tam ? medida : null };
    const certas = Math.abs(med / tam - Math.round(med / tam)) < 1e-6 && med >= tam; // 10 L em garrafas de 5 L
    const parecem = inteiro && q <= 50 && tam > 1 && !certas; // «1 L» de uma garrafa de 5 L: o 1 conta garrafas
    return (parecem && !claro(med, total)) || (inteiro && q <= 50 && tam > 1 && claro(total, med)) ? { ...emb, outra: medida } : { ...medida, outra: inteiro && q <= 50 ? emb : null };
  };
  // Distribui os números de uma linha: quantidade, preço, desconto, IVA e total que batem certo.
  const resolver = (nums, pcts) => {
    const n = nums.length; let melhor = null;
    for (let iT = n - 1; iT >= 0; iT--) {
      const t = nums[iT]; if (!(Math.abs(t) > 0)) continue;
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
        if (i === j || i === iT || j === iT) continue;
        const q = nums[i], p = nums[j]; if (!(q > 0) || !(Math.abs(p) > 0)) continue;
        const cands = [0, ...nums.filter((x, k) => k !== i && k !== j && k !== iT && x > 0 && x < 100), ...pcts.filter((x) => x > 0 && x < 100)];
        for (const d of cands) {
          const calc = q * p * (1 - d / 100);
          for (const iva of [0, ...TAXAS_IVA.filter(Boolean)]) {
            const alvo = calc * (1 + iva / 100);
            const err = Math.abs(alvo - t) / Math.max(0.01, Math.abs(t));
            if (err < 0.012 || Math.abs(alvo - t) < 0.015) {
              const sc = err + (d ? 0.001 : 0) + (iva ? 0.002 : 0) + (i > j ? 0.0005 : 0) + (n - 1 - iT) * 0.003;
              if (!melhor || sc < melhor.sc) melhor = { sc, q, p, d, t, comIva: iva, iT, i, j };
            }
          }
        }
      }
      if (melhor) break;
    }
    return melhor;
  };
  // Embalagens que vão com a fruta: «Palotes 64», «64 palotes», «PAL  Palotes  UN  64,000  0,00». Não têm valor, por isso não são linhas de produto.
  const RX_EMB = /(?:^|[^A-Za-zÀ-ú])(palotes?|palox(?:es|e)?|paletes?|bins?|caixas|grades|tabuleiros?|contentores)(?![A-Za-zÀ-ú])/i;
  F.linhaEmb = (r) => {
    const t = r.txt, m = t.length <= 140 ? RX_EMB.exec(t) : null; if (!m) return null;
    const tk = t.split(/\s+/).filter((s) => s !== '€'), v = tk.filter((s) => !/%$/.test(s)).map(F.num).filter((x) => x != null), p = tk.filter((s) => /%$/.test(s)).map(F.num).filter((x) => x != null);
    if (resolver(v, p)) return null; // tem preço: é a compra ou a venda de embalagens
    const fim = m.index + m[0].length, ini = fim - m[1].length, inteiro = (s) => { const x = F.num(s); return x > 0 && x <= 5000 && Number.isInteger(x) ? x : 0; };
    const antes = /(?:^|\s)(\d{1,4}(?:[.,]0+)?)\s*(?:x|un\.?)?\s*$/i.exec(t.slice(0, ini)), depois = /^[^\d\n]{0,30}?\s*(\d{1,4}(?:[.,]0+)?)(?![\d.,/-]|\s*(?:kg|%))/i.exec(t.slice(fim));
    const a = antes ? inteiro(antes[1]) : 0, d = depois ? inteiro(depois[1]) : 0, n = r.cells.length >= 3 ? d || a : a || d;
    return n ? { tipo: m[1], n } : null;
  };
  F.embalagens = (rows) => { const vistos = new Set(); return rows.map(F.linhaEmb).filter((e) => { if (!e) return false; const k = F.norm(e.tipo).replace(/e?s$/, ''); if (vistos.has(k)) return false; vistos.add(k); return true; }); };
  F.linhasProdutos = (rows) => {
    // cabeçalho da tabela (Descrição, Qtd., Un., Preço, Desc., IVA, Total): posições das colunas
    let hi = -1, cols = null;
    for (let i = 0; i < rows.length && hi < 0; i++) {
      const papeis = {};
      rows[i].cells.forEach((c) => { for (const [k, rx] of Object.entries(HDR)) if (rx.test(c.t.trim()) && papeis[k] == null) { papeis[k] = c.x + (c.w || 0) / 2; break; } });
      if (papeis.desc != null && Object.keys(papeis).length >= 3 && (papeis.q != null || papeis.p != null || papeis.t != null)) { hi = i; cols = papeis; }
    }
    const out = []; let ultimo = -9;
    const lerLote = (txt) => { const m = /lote\s*(?:n\.?\s*º|nº|n\.)?\s*[:.-]?\s*([A-Z0-9][A-Z0-9./-]{1,24})/i.exec(txt); return m ? m[1] : ''; };
    const lerVal = (txt) => {
      const m = /(?:val(?:idade)?|exp(?:ira)?|consumir\s*at[eé])\.?\s*[:.]?\s*(\d{2}[-/.]\d{2}[-/.]\d{4}|\d{4}-\d{2}-\d{2}|\d{2}[-/.]\d{4})/i.exec(txt); if (!m) return '';
      const v = m[1]; return /^\d{4}-/.test(v) ? v : /^\d{2}[-/.]\d{4}$/.test(v) ? v.slice(3) + '-' + v.slice(0, 2) + '-01' : v.slice(6) + '-' + v.slice(3, 5) + '-' + v.slice(0, 2);
    };
    for (let i = hi >= 0 ? hi + 1 : 0; i < rows.length; i++) {
      const r = rows[i]; const t0 = (r.cells[0] || { t: '' }).t.trim();
      if (FIM.test(t0) || FIM.test(r.txt.trim())) { if (hi >= 0 && out.length) break; continue; }
      if (F.linhaEmb(r)) continue;
      // símbolos da linha: números, percentagens, unidades e texto
      const tk = [];
      // coluna do código do artigo: a primeira célula, uma só palavra em maiúsculas/algarismos, antes da descrição
      const codCel = r.cells.length >= 4 && /^[A-Z0-9][A-Z0-9./-]{1,14}$/.test(r.cells[0].t) && /[A-Za-zÀ-ú]{3,}/.test(r.cells[1].t) && !F.unidade(r.cells[0].t);
      r.cells.forEach((c, ci) => c.t.split(/\s+/).forEach((s0, k, arr) => {
        if (codCel && ci === 0) { tk.push({ s: s0, v: null, pct: false, u: '', cod: true, ci }); return; }
        const s = s0.trim(); if (!s) return;
        if (s === '€' || /^eur$/i.test(s)) return;
        if (s === '%') { const a = tk[tk.length - 1]; if (a && a.v != null) a.pct = true; return; }
        const pct = /%$/.test(s); const raw = s.replace(/%$/, '');
        let v = /^[-+]?\(?\d[\d.,]*\)?-?$/.test(raw) ? F.num(raw) : null;
        // códigos de artigo (no início da linha) e códigos de barras não são números
        if (v != null && !pct && ((ci === 0 && k === 0 && /^\d{3,}$/.test(raw) && (arr.length > 1 || r.cells.length > 3)) || /^\d{7,}$/.test(raw))) v = null;
        tk.push({ s, v, pct, u: v == null ? F.unidade(s) : '', ci });
      }));
      const nIdx = tk.map((x, k) => (x.v != null && !x.pct ? k : -1)).filter((k) => k >= 0);
      const nums = nIdx.map((k) => tk[k].v), pcts = tk.filter((x) => x.pct).map((x) => x.v);
      const letras = tk.filter((x) => x.v == null && !x.pct).map((x) => x.s).join(' ');
      const temLetras = /[A-Za-zÀ-ú]{3,}/.test(letras);
      // linha de continuação: junta lote, validade e o resto da descrição à linha anterior
      if (nums.length < 3) {
        const ant = out[out.length - 1];
        if (ant && i - ultimo <= 2 && temLetras) {
          const lt = lerLote(r.txt), vl = lerVal(r.txt);
          if (lt && !ant.lote) ant.lote = lt; if (vl && !ant.validade) ant.validade = vl;
          if (!lt && !vl && r.txt.length < 60 && !RX_ADR.test(' ' + r.txt) && !/^(nif|contrib|iban|tel|data|pag|v\/|n\/)/i.test(r.txt)) ant._extra = ((ant._extra || '') + ' ' + r.txt).trim();
        }
        continue;
      }
      if (!temLetras) continue;
      const rv = resolver(nums, pcts); if (!rv) continue;
      const pos = (n) => nIdx[n];
      // «ZIDORA AG 20 KG | 20,000 KG | 11,00»: o mesmo número na descrição e na coluna da quantidade; vale o da coluna
      { const x = tk[pos(rv.i)], naDesc = (y) => tk.some((z) => z.ci === y.ci && z.v == null && !z.u && /[A-Za-zÀ-ú]{3,}/.test(z.s)); if (naDesc(x)) { const n = nIdx.findIndex((k, n) => n > rv.i && n < rv.j && tk[k].v === x.v && tk[k].ci !== x.ci && !naDesc(tk[k])); if (n >= 0) rv.i = n; } }
      const usados = new Set([pos(rv.i), pos(rv.j), pos(rv.iT)]);
      const prim = Math.min(...usados);
      // descrição: o que vem antes do primeiro número usado (inclui «25 kg» da embalagem)
      let desc = tk.slice(0, prim).filter((x) => !x.pct && !x.cod).map((x) => x.s).join(' ').replace(/\s+/g, ' ').trim();
      // unidade: junto da quantidade, ou na coluna «Un.»
      let un = '';
      const iq = pos(rv.i);
      for (const k of [iq + 1, iq - 1, iq + 2]) { const x = tk[k]; if (x && x.u && !usados.has(k) && !(k === iq - 1 && tk[k - 1] && tk[k - 1].v != null)) { un = x.u; if (k === iq - 1 && k === prim - 1) desc = desc.replace(new RegExp('\\s*' + x.s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '$'), ''); break; } }
      if (!un) { const u = tk.slice(prim).find((x) => x.u); if (u) un = u.u; }
      if (!un && cols && cols.un != null) { const c = r.cells.find((c) => Math.abs(c.x + (c.w || 0) / 2 - cols.un) < 25 && F.unidade(c.t)); if (c) un = F.unidade(c.t); }
      // IVA: percentagem da linha, número de uma taxa conhecida que não foi usado, ou o incluído no total
      let iva = null;
      const pv = pcts.find((x) => TAXAS_IVA.includes(Math.round(x)) && x !== rv.d); if (pv != null) iva = Math.round(pv);
      if (iva == null && rv.comIva) iva = rv.comIva;
      if (iva == null) { const k = nIdx.find((k) => !usados.has(k) && k > prim && TAXAS_IVA.includes(tk[k].v) && tk[k].v !== rv.d); if (k != null) iva = tk[k].v; }
      let codigo = tk.filter((x) => x.cod).map((x) => x.s).join(' ');
      const cod = codigo ? null : /^([A-Z0-9][A-Z0-9./-]{2,15})\s+(?=\S*[A-Za-zÀ-ú]{2,})/.exec(desc);
      if (cod && /\d/.test(cod[1]) && !/^\d+(?:[.,]\d+)?$/.test(cod[1]) || (cod && /^\d{3,}$/.test(cod[1]))) { codigo = cod[1]; desc = desc.slice(cod[0].length); }
      const base = rv.comIva ? rv.t / (1 + rv.comIva / 100) : rv.t;
      out.push({ desc, codigo, quantidade: r2q(rv.q), unidade: un || 'un', preco: r4(rv.p), desconto: rv.d || 0, iva, valor: r2(base), valor_iva: iva != null ? r2(base * (1 + iva / 100)) : null, lote: lerLote(r.txt), validade: lerVal(r.txt) });
      ultimo = i;
    }
    out.forEach((l) => { l.desc = l.desc.replace(RX_ADR, '').trim() || l.desc; if (l._extra && l.desc.length < 30) l.desc = (l.desc + ' ' + l._extra).trim(); delete l._extra; });
    return out;
  };
  const r4 = (v) => Math.round(v * 10000) / 10000;
  const r2q = (v) => Math.round(v * 1000) / 1000;

  // ---------- casar descrições com produtos ----------
  const PALHA = new Set(['de', 'da', 'do', 'das', 'dos', 'e', 'com', 'para', 'emb', 'embalagem', 'cx', 'un', 'kg', 'l', 'lt', 'g', 'ml', 'saco', 'bidao', 'garrafa', 'pt', 'ref', 'art', 'x']);
  const toks = (s) => F.norm(s).split(' ').filter((t) => t.length > 1 && !PALHA.has(t) && !/^\d+(kg|l|lt|g|ml)$/.test(t));
  // produtos: [{id, nome, nomes: [outros nomes usados nas faturas]}]
  F.casar = (desc, produtos) => {
    const d = F.norm(desc); if (!d) return null;
    const td = new Set(toks(desc)); let best = null;
    for (const p of produtos || []) {
      const nomes = [p.nome, ...(p.nomes || [])].filter(Boolean);
      for (const nm of nomes) {
        const n = F.norm(nm); if (!n) continue;
        let sc = 0;
        if (n === d) sc = 1;
        else if ((p.nomes || []).some((x) => F.norm(x) === d)) sc = 1;
        else {
          const tn = toks(nm); if (!tn.length) continue;
          const comuns = tn.filter((t) => td.has(t) || [...td].some((x) => x.length > 3 && t.length > 3 && (x.startsWith(t) || t.startsWith(x)))).length;
          sc = comuns / tn.length * 0.75 + comuns / Math.max(td.size, 1) * 0.25;
          if ((' ' + d + ' ').includes(' ' + n + ' ')) sc = Math.max(sc, 0.9);
          // números do nome (ex.: 15-5-30, 10-10-10) têm de bater
          const nn = (nm.match(/\d+(?:[-.,]\d+)+/g) || []).map((x) => x.replace(/[.,]/g, '-'));
          if (nn.length && !nn.every((x) => d.replace(/ /g, '-').includes(x))) sc *= 0.6;
        }
        if (!best || sc > best.sc) best = { id: p.id, nome: p.nome, sc };
      }
    }
    return best && best.sc >= 0.6 ? best : null;
  };

  // Lê um conjunto de linhas (PDF ou OCR) e devolve o que conseguiu.
  F.analisar = (rows, qrTxt) => {
    const q = qrTxt ? F.qr(qrTxt) : null;
    const cab = F.cabecalho(rows);
    const linhas = F.linhasProdutos(rows);
    const soma = r2(linhas.reduce((t, l) => t + l.valor, 0));
    return { qr: q, cab, linhas, embs: F.embalagens(rows), soma };
  };

  // ---------- navegador: PDF, imagem, QR e OCR ----------
  const abs = (p) => (typeof document !== 'undefined' ? new URL(p, document.baseURI).href : p);
  const scripts = {};
  F.script = (src) => (scripts[src] = scripts[src] || new Promise((ok, falha) => { const s = document.createElement('script'); s.src = abs(src); s.onload = ok; s.onerror = () => { delete scripts[src]; falha(new Error('não consegui carregar ' + src)); }; document.head.appendChild(s); }));
  let pdfjs = null;
  F.pdfjs = async () => { if (pdfjs) return pdfjs; pdfjs = await import(abs('vendor/pdfjs/pdf.min.mjs')); pdfjs.GlobalWorkerOptions.workerSrc = abs('vendor/pdfjs/pdf.worker.min.mjs'); return pdfjs; };
  // Procura o código QR numa imagem (canvas): BarcodeDetector quando existe, senão jsQR (também em recortes).
  F.lerQR = async (cv) => {
    const tenta = async (c) => {
      if (typeof BarcodeDetector !== 'undefined') { try { const bd = new BarcodeDetector({ formats: ['qr_code'] }); const r = await bd.detect(c); const x = r.map((y) => y.rawValue).find((v) => F.qr(v)); if (x) return x; } catch (e) {} }
      await F.script('vendor/jsqr/jsQR.js');
      const ctx = c.getContext('2d', { willReadFrequently: true }); const im = ctx.getImageData(0, 0, c.width, c.height);
      const r = window.jsQR(im.data, im.width, im.height, { inversionAttempts: 'dontInvert' });
      return r && F.qr(r.data) ? r.data : null;
    };
    let v = await tenta(cv); if (v) return v;
    // recortes: metade de baixo, metade de cima e quartos, ampliados
    const W = cv.width, H = cv.height;
    const zonas = [[0, H / 2, W, H / 2], [0, 0, W, H / 2], [W / 2, H / 2, W / 2, H / 2], [0, H / 2, W / 2, H / 2], [W / 2, 0, W / 2, H / 2], [0, 0, W / 2, H / 2]];
    for (const [x, y, w, h] of zonas) {
      const c = document.createElement('canvas'); const k = Math.min(2, 1600 / Math.max(w, h)); c.width = Math.round(w * k); c.height = Math.round(h * k);
      const g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingEnabled = false; g.drawImage(cv, x, y, w, h, 0, 0, c.width, c.height);
      v = await tenta(c); if (v) return v;
    }
    return null;
  };
  F.lerPDF = async (buf, aviso) => {
    const pj = await F.pdfjs();
    const doc = await pj.getDocument({ data: new Uint8Array(buf), isEvalSupported: false, disableFontFace: true, useSystemFonts: false }).promise;
    const rows = []; let qr = null, temTexto = false; const canvases = [];
    const n = Math.min(doc.numPages, 8);
    for (let p = 1; p <= n; p++) {
      const pg = await doc.getPage(p); const vp = pg.getViewport({ scale: 1 });
      const tc = await pg.getTextContent();
      const it = tc.items.filter((i) => i.str != null).map((i) => ({ t: i.str, x: i.transform[4], y: vp.height - i.transform[5] - (i.height || Math.abs(i.transform[3]) || 8), w: i.width, h: i.height || Math.abs(i.transform[3]) || 8 }));
      if (it.some((i) => /[A-Za-z]{3}/.test(i.t))) temTexto = true;
      F.linhasDeItens(it).forEach((r) => rows.push({ ...r, pag: p }));
      if (!qr || !temTexto) {
        if (aviso) aviso('A procurar o código QR na página ' + p + '…');
        const vp2 = pg.getViewport({ scale: 2 }); const c = document.createElement('canvas'); c.width = Math.ceil(vp2.width); c.height = Math.ceil(vp2.height);
        await pg.render({ canvasContext: c.getContext('2d', { willReadFrequently: true }), viewport: vp2 }).promise;
        if (!qr) qr = await F.lerQR(c);
        if (!temTexto) canvases.push(c);
      }
    }
    return { rows, qr, temTexto, canvases };
  };
  F.imagemCanvas = async (file) => {
    const bm = await createImageBitmap(file);
    const k = Math.min(1, 2600 / Math.max(bm.width, bm.height));
    const c = document.createElement('canvas'); c.width = Math.round(bm.width * k); c.height = Math.round(bm.height * k);
    c.getContext('2d', { willReadFrequently: true }).drawImage(bm, 0, 0, c.width, c.height); return c;
  };
  // OCR no dispositivo (Tesseract, português). Devolve linhas com posições.
  F.ocr = async (canvas, progresso) => {
    await F.script('vendor/tesseract/tesseract.min.js');
    const w = await window.Tesseract.createWorker('por', 1, { workerPath: abs('vendor/tesseract/worker.min.js'), corePath: abs('vendor/tesseract/'), langPath: abs('vendor/tesseract/'), gzip: true, logger: (m) => { if (progresso && m && m.status) progresso(m); } });
    try {
      await w.setParameters({ preserve_interword_spaces: '1' });
      const { data } = await w.recognize(canvas, {}, { text: true, blocks: true });
      const it = [];
      const words = data.words || (data.blocks || []).flatMap((b) => (b.paragraphs || []).flatMap((p) => (p.lines || []).flatMap((l) => l.words || [])));
      words.forEach((x) => { if (x.confidence < 20 && !/\d/.test(x.text)) return; const b = x.bbox; it.push({ t: x.text, x: b.x0, y: b.y0, w: b.x1 - b.x0, h: b.y1 - b.y0 }); });
      return it.length ? F.linhasDeItens(it) : F.linhasDeTexto(data.text);
    } finally { try { await w.terminate(); } catch (e) {} }
  };
  // Lê um ficheiro (PDF ou imagem). aviso(texto) mostra o progresso.
  F.ler = async (file, aviso) => {
    const say = (t) => { if (aviso) aviso(t); };
    const ehPdf = /pdf/i.test(file.type) || /\.pdf$/i.test(file.name || '');
    let rows = [], qr = null, fonte = '';
    if (ehPdf) {
      say('A ler o PDF…');
      const r = await F.lerPDF(await file.arrayBuffer(), say);
      qr = r.qr; rows = r.rows; fonte = 'texto do PDF';
      if (!r.temTexto && r.canvases.length) { say('O PDF é uma digitalização: a reconhecer o texto (OCR)…'); rows = []; for (const c of r.canvases.slice(0, 3)) rows.push(...(await F.ocr(c, (m) => say('Reconhecimento do texto: ' + Math.round((m.progress || 0) * 100) + '%')))); fonte = 'OCR do PDF digitalizado'; }
    } else if (/^image\//.test(file.type) || /\.(jpe?g|png|webp|gif|bmp)$/i.test(file.name || '')) {
      say('A preparar a fotografia…');
      let c; try { c = await F.imagemCanvas(file); } catch (e) { throw new Error('não consigo abrir esta imagem (use JPG ou PNG)'); }
      say('A procurar o código QR…'); qr = await F.lerQR(c);
      say('A reconhecer o texto da fotografia (OCR)…');
      rows = await F.ocr(c, (m) => say('Reconhecimento do texto: ' + Math.round((m.progress || 0) * 100) + '%'));
      fonte = 'fotografia (OCR)';
    } else throw new Error('formato não suportado: use PDF, JPG ou PNG');
    const r = F.analisar(rows, qr); r.fonte = fonte; r.n_linhas_texto = rows.length;
    return r;
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = F; else raiz.FATURA = F;
})(typeof window !== 'undefined' ? window : globalThis);
