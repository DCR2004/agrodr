// AgroDR · país, fuso horário, moeda, formatos e língua (contas, sem ecrã; global INTL).
// Cada unidade de exploração escolhe o seu país em Definições › País, moeda e língua. O país propõe tudo o resto:
// moeda, fuso horário, formato da data, da hora e dos números, nome do imposto e do número fiscal. O que o utilizador
// escolher à mão manda. Sem país escolhido, fica Portugal: euro, hora de Lisboa, dd/mm/aaaa e 1 234,56.
// Os valores já registados nunca são convertidos: a moeda diz só em que moeda foram escritos.
(function (raiz) {
  'use strict';
  const P = raiz.PAISES_MUNDO || (typeof require !== 'undefined' ? require('./paises.js') : {});
  const I = {};
  const NB = '\u00a0';

  // Taxas do IVA nos países da União Europeia: normal e reduzidas (em %).
  // Fonte: Comissão Europeia, «Your Europe», VAT rules and rates (verificado pela Comissão a 13/07/2026).
  I.IVA_UE = {
    AT: [20, 10, 13], BE: [21, 6, 12], BG: [20, 9], CY: [19, 3, 5, 9], CZ: [21, 0, 12], DE: [19, 7], DK: [25, 0], EE: [24, 9], GR: [24, 4, 6, 13, 17], ES: [21, 4, 10], FI: [25.5, 10, 13.5],
    FR: [20, 2.1, 5.5, 10], HR: [25, 5, 13], HU: [27, 5, 18], IE: [23, 9, 13.5], IT: [22, 4, 5, 10], LT: [21, 5, 12], LU: [17, 3, 8], LV: [21, 5, 12], MT: [18, 5, 7], NL: [21, 9], PL: [23, 5, 8],
    PT: [23, 6, 13], RO: [21, 11], SE: [25, 6, 12], SI: [22, 5, 9.5], SK: [23, 5, 19],
  };
  I.IVA_FONTE = 'https://europa.eu/youreurope/business/finance-and-tax/vat/vat-rules-rates/index_pt.htm';
  // Nome do imposto sobre o consumo: «IVA» na língua de cada pessoa (IVA, VAT, TVA), menos nos países em que é outro imposto.
  const NOME_IVA = { pt: 'IVA', es: 'IVA', en: 'VAT', fr: 'TVA' };
  const IMPOSTO = { US: 'Sales tax', CA: 'GST/HST', AU: 'GST', NZ: 'GST', IN: 'GST', SG: 'GST', BR: 'Imposto' };
  // nome do número de identificação fiscal no país; nos outros, na língua de cada pessoa
  const NOME_FISCAL = { pt: 'NIF', es: 'NIF', en: 'Tax ID', fr: 'N° fiscal' };
  const FISCAL = { PT: 'NIF', ES: 'NIF', AO: 'NIF', CV: 'NIF', GW: 'NIF', ST: 'NIF', MZ: 'NUIT', BR: 'CPF/CNPJ', FR: 'SIREN', IT: 'Partita IVA', DE: 'USt-IdNr.', GB: 'VAT number', IE: 'VAT number', US: 'EIN', MX: 'RFC', AR: 'CUIT', CL: 'RUT', UY: 'RUT', CO: 'NIT', PE: 'RUC', EC: 'RUC', PY: 'RUC', IN: 'GSTIN', AU: 'ABN', NZ: 'NZBN' };
  // símbolos que o navegador mostra mal ou com o código
  const SIMB = { CVE: 'Esc', AOA: 'Kz', MZN: 'MT', XOF: 'F CFA', XAF: 'F CFA', STN: 'Db', CHF: 'CHF', JPY: '¥', MAD: 'DH' };
  // hemisfério sul: a campanha agrícola, o frio e os graus-dia começam seis meses mais tarde
  const SUL = 'AO AR AU BI BO BR BW CD CG CL EC FJ ID KM LS MG MU MW MZ NA NC NZ PE PF PG PY RE RW SB SC SZ TL TO TZ UY VU WS ZA ZM ZW'.split(' ');
  // uso do sistema no país: catálogo de fitofármacos, parcelário e registo eletrónico
  I.eUE = (c) => !!I.IVA_UE[c];

  const NUMS = { 'pt': [NB, ','], 'ponto': ['.', ','], 'virgula': [',', '.'], 'apostrofo': ['’', '.'], 'espaco_ponto': [NB, '.'] };
  I.NUMS = [['pt', '1 234,56'], ['ponto', '1.234,56'], ['virgula', '1,234.56'], ['apostrofo', '1’234.56'], ['espaco_ponto', '1 234.56']];
  I.DATAS = [['dma', 'dia/mês/ano (31/12/2026)'], ['mda', 'mês/dia/ano (12/31/2026)'], ['amd', 'ano-mês-dia (2026-12-31)'], ['dma_ponto', 'dia.mês.ano (31.12.2026)']];
  const DIG = {}; // casas decimais de cada moeda
  const casasDe = (m) => { if (DIG[m] == null) { try { DIG[m] = new Intl.NumberFormat('en', { style: 'currency', currency: m }).resolvedOptions().maximumFractionDigits; } catch (e) { DIG[m] = 2; } } return DIG[m]; };
  const localeDe = (c) => { try { const l = new Intl.Locale('und-' + c).maximize(); return l.language + '-' + c; } catch (e) { return 'en'; } };

  // o que o país propõe
  I.omissao = (c) => {
    c = P[c] ? c : 'PT'; const p = P[c], loc = localeDe(c), o = { pais: c, moeda: p[0], fuso: p[1], semana: p[2], hora: p[3] };
    if (c === 'PT') return { ...o, data: 'dma', num: 'pt', imposto: '', fiscal: 'NIF', sul: false };
    try {
      const x = new Intl.DateTimeFormat(loc + '-u-nu-latn-ca-gregory', { year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date(Date.UTC(2026, 11, 25))), ord = x.filter((q) => /day|month|year/.test(q.type)).map((q) => q.type[0]).join(''), sep = (x.find((q) => q.type === 'literal' && /[./-]/.test(q.value)) || {}).value || '/';
      o.data = ord === 'mdy' ? 'mda' : ord === 'ymd' ? 'amd' : /\./.test(sep) ? 'dma_ponto' : 'dma';
      const n = new Intl.NumberFormat(loc + '-u-nu-latn', { useGrouping: 'always', minimumFractionDigits: 2 }).formatToParts(1234567.5), g = (n.find((q) => q.type === 'group') || {}).value || NB, d = (n.find((q) => q.type === 'decimal') || {}).value || ',';
      o.num = d === '.' ? (g === ',' ? 'virgula' : /['’]/.test(g) ? 'apostrofo' : 'espaco_ponto') : g === '.' ? 'ponto' : 'pt';
    } catch (e) { o.data = 'dma'; o.num = 'pt'; }
    o.imposto = IMPOSTO[c] || ''; o.fiscal = FISCAL[c] || ''; o.sul = SUL.includes(c);
    return o;
  };

  // ---------- definição em vigor ----------
  let A = null, FMT = {}, BASE = null;
  const fusoOk = (f) => { try { new Intl.DateTimeFormat('en', { timeZone: f }); return true; } catch (e) { return false; } };
  // o país escrito por extenso («Portugal») procura-se uma só vez: esta conta é pedida em cada linha de custo de cada registo
  const CODS = new Map();
  I.codPais = (v) => {
    const s = String(v || '').trim(); if (!s) return ''; if (/^[A-Za-z]{2}$/.test(s) && P[s.toUpperCase()]) return s.toUpperCase();
    const k = I.lingua + '|' + s; if (CODS.has(k)) return CODS.get(k);
    const n = norm(s), c = I.paises().find((x) => norm(x[1]) === n || norm(I.nomePais(x[0], 'pt')) === n || norm(I.nomePais(x[0], 'en')) === n)?.[0] || '';
    CODS.set(k, c); return c;
  };
  const norm = (s) => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  // simb: como o país escreve a moeda (o símbolo antes ou depois do valor)
  const moedaDe = (m, c) => {
    let s = SIMB[m] || '', antes = false;
    try {
      const x = new Intl.NumberFormat(localeDe(c) + '-u-nu-latn', { style: 'currency', currency: m, currencyDisplay: 'narrowSymbol' }).formatToParts(1), i = x.findIndex((q) => q.type === 'currency'), j = x.findIndex((q) => q.type === 'integer');
      if (!s) s = x[i].value.replace(/[\u200b\s]/g, '') || m; antes = i < j;
    } catch (e) { s = s || m; }
    return { cod: m, simb: s, antes: m === 'EUR' && c === 'PT' ? false : antes, cola: antes && s.length === 1 };
  };
  I.resolver = (cfg) => {
    cfg = cfg || {}; const c = I.codPais(cfg.pais_c || cfg.pais) || 'PT', o = I.omissao(c), v = (k, d) => (cfg[k] === undefined || cfg[k] === null || cfg[k] === '' ? d : cfg[k]);
    const m = String(v('moeda', o.moeda)).toUpperCase(), f = v('fuso', o.fuso), num = v('fmt_num', o.num);
    return { pais: c, fuso: fusoOk(f) ? f : o.fuso, moeda: moedaDe(/^[A-Z]{3}$/.test(m) ? m : o.moeda, c), casas: casasDe(m), num: NUMS[num] ? num : o.num, data: v('fmt_data', o.data), hora: Number(v('fmt_hora', o.hora)) === 12 ? 12 : 24, semana: Number(v('semana_ini', o.semana)), imposto: String(v('imposto_nome', o.imposto)), fiscal: String(v('fiscal_nome', o.fiscal)), sul: o.sul, ue: I.eUE(c) };
  };
  I.aoMudar = []; // o que se atualiza quando o país ou os formatos mudam
  I.definir = (cfg) => { const n = I.resolver(cfg), igual = A && JSON.stringify(A) === JSON.stringify(n); if (igual) return false; A = n; FMT = {}; I.aoMudar.forEach((f) => { try { f(); } catch (e) { console.warn('país', e); } }); return true; };
  I.atual = () => A || (A = I.resolver({}));
  I.eDe = (c) => I.atual().pais === c;
  I.imposto = () => I.atual().imposto || NOME_IVA[I.lingua] || 'IVA';
  I.fiscal = () => I.atual().fiscal || NOME_FISCAL[I.lingua] || 'NIF';
  // Os textos do ecrã estão escritos com «€», «IVA» e «NIF»; só muda alguma coisa quando a unidade ou a pessoa usa outros.
  I.trocas = () => { const s = I.simb(), i = I.imposto(), f = I.fiscal(), t = []; if (s !== '€') t.push([/€/g, s], [/\bEUR\b/g, I.atual().moeda.cod]); if (i !== 'IVA') t.push([/\bIVA\b/g, i]); if (f !== 'NIF') t.push([/\bNIF\b/g, f]); return t; };
  // nomes que só existem em Portugal (IFAP, parcelário, distrito) dão lugar aos gerais nos outros países
  const SO_PT = [[/ \(IFAP\)/g, ''], [/N\.º (de )?parcelário/g, 'N.º oficial da parcela'], [/\bNIFAP\b/g, 'N.º de agricultor'], [/^Dados do IFAP$/, 'Dados oficiais da parcela'], [/^Distrito$/, 'Região ou estado']];
  I.termos = (s) => (I.eDe('PT') ? s : SO_PT.reduce((t, [r, v]) => t.replace(r, v), s));
  // t: um texto na língua escolhida (agrodr-lingua.js); em português, fica como está
  I.t = (s) => s;
  I.orig = (e) => (e ? e.textContent : ''); I.daConta = () => {}; I.LINGUAS = [['pt', 'Português']];
  // texto dos avisos: as datas aaaa-mm-dd e os decimais com ponto passam a escrever-se como no país
  I.txt = (t) => String(t == null ? '' : t).replace(/\b(\d{4})-(\d{2})-(\d{2})\b/g, (x) => I.data(x)).replace(/(^|[\s(])(-?\d+)\.(\d{1,3})(?=\s?(?:kg|g|t|L|mL|un|€|h|ha|m³|mm|%|°C)(?![\wÀ-ú]))/g, (x, a, b, c) => a + b + I.sepDec() + c);
  I.rot = (s) => I.trocas().reduce((t, [r, v]) => t.replace(r, () => v), String(s == null ? '' : s));

  // ---------- números e dinheiro ----------
  const nf = (min, max) => { const k = min + '/' + max; return FMT[k] || (FMT[k] = new Intl.NumberFormat('en-US', { minimumFractionDigits: min, maximumFractionDigits: max, useGrouping: 'always' })); };
  I.num = (v, min, max) => { if (min == null) min = 0; if (max == null) max = Math.max(min, 3); const [g, d] = NUMS[I.atual().num]; return nf(min, max).format(v).replace(/[,.]/g, (x) => (x === ',' ? g : d)); };
  // como o num, mas sem separar os milhares nos números de quatro algarismos quando o formato é o português (o que o navegador faz)
  I.loc = (v, min, max) => { const n = Number(v); if (!Number.isFinite(n)) return String(v); const t = I.num(n, min || 0, max == null ? Math.max(3, min || 0) : max); return I.atual().num === 'pt' ? t.replace(/^([-−]?\d)\u00a0(\d{3})(?=,|$)/, '$1$2') : t; };
  // decimal simples, sem separar milhares (12,5); casas fixas quando se indicam
  I.dec = (v, casas) => (casas == null ? String(v) : Number(v).toFixed(casas)).replace('.', NUMS[I.atual().num][1]);
  I.sepDec = () => NUMS[I.atual().num][1];
  // separador das colunas dos ficheiros CSV: a vírgula onde o decimal é o ponto, o ponto e vírgula nos outros países
  I.sepCsv = () => (I.sepDec() === '.' ? ',' : ';');
  I.simb = () => I.atual().moeda.simb;
  I.moeda = (texto) => { const m = I.atual().moeda; if (!m.antes) return texto + (m.simb === '€' ? ' ' : NB) + m.simb; const s = /^[-−+]/.test(texto) ? texto[0] : ''; return s + m.simb + (m.cola ? '' : NB) + texto.slice(s.length); };
  // as moedas sem cêntimos (iene, franco CFA…) mostram-se inteiras; as de três casas, com três
  I.dinheiro = (v, casas) => { const c = I.atual().casas, n = casas == null || casas === 2 ? c : casas; return I.moeda(I.num(v, n, n)); };

  // ---------- datas e horas ----------
  I.data = (iso) => {
    const m = /^(\d{4})-(\d{2})(?:-(\d{2}))?/.exec(String(iso == null ? '' : iso)); if (!m) return String(iso == null ? '' : iso);
    const [, a, me, d] = m, f = I.atual().data;
    if (!d) return f === 'amd' ? a + '-' + me : me + (f === 'dma_ponto' ? '.' : '/') + a;
    return f === 'mda' ? me + '/' + d + '/' + a : f === 'amd' ? a + '-' + me + '-' + d : f === 'dma_ponto' ? d + '.' + me + '.' + a : d + '/' + me + '/' + a;
  };
  I.hora = (h) => { const m = /^(\d{1,2}):(\d{2})/.exec(String(h == null ? '' : h)); if (!m || I.atual().hora !== 12) return String(h == null ? '' : h); const n = +m[1] % 24; return (n % 12 || 12) + ':' + m[2] + NB + (n < 12 ? 'AM' : 'PM'); };
  const PD = {}; const partes = (t, f) => { const d = PD[f] || (PD[f] = new Intl.DateTimeFormat('en-CA', { timeZone: f, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })), o = {}; d.formatToParts(t).forEach((x) => { o[x.type] = x.value; }); return o; };
  I.local = (t, f) => { const o = partes(t == null ? new Date() : new Date(t), f || I.atual().fuso); return { data: o.year + '-' + o.month + '-' + o.day, hora: o.hour + ':' + o.minute }; };
  I.hoje = () => I.local().data;
  I.agora = () => I.local().hora;
  I.dataHora = (iso) => { const t = new Date(iso); if (isNaN(t)) return String(iso || ''); const l = I.local(t); return I.data(l.data) + ' ' + I.hora(l.hora); };
  I.lerData = (s) => { // data escrita à mão, pela ordem da unidade
    s = String(s || '').trim(); let m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/.exec(s); if (m) return [+m[1], +m[2], +m[3]];
    m = /^(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{2}|\d{4})$/.exec(s); if (!m) return null; const a = m[3].length === 2 ? 2000 + +m[3] : +m[3];
    return I.atual().data === 'mda' ? [a, +m[1], +m[2]] : [a, +m[2], +m[1]];
  };

  // ---------- nomes, na língua do ecrã ----------
  I.lingua = 'pt';
  const LOC = { pt: 'pt-PT', en: 'en-GB', es: 'es', fr: 'fr' }; I.LOC = () => LOC[I.lingua] || 'pt-PT';
  const DN = {}; const nomes = (tipo, l) => { const k = tipo + l; return DN[k] || (DN[k] = new Intl.DisplayNames(LOC[l] || l, { type: tipo })); };
  // dias da semana na língua do ecrã, a começar no domingo: com n letras, ou por extenso
  I.dias = (n) => [0, 1, 2, 3, 4, 5, 6].map((d) => { const x = new Intl.DateTimeFormat(I.LOC(), { weekday: n ? 'short' : 'long', timeZone: 'UTC' }).format(new Date(Date.UTC(2026, 1, 1 + d))).replace('.', ''); return n ? x.charAt(0).toUpperCase() + x.slice(1, n) : x; });
  I.meses = () => Array.from({ length: 12 }, (_, m) => new Intl.DateTimeFormat(I.LOC(), { month: 'long', timeZone: 'UTC' }).format(new Date(Date.UTC(2026, m, 1))));
  I.nomePais = (c, l) => { try { return nomes('region', l || I.lingua).of(c); } catch (e) { return c; } };
  I.nomeMoeda = (m, l) => { try { const s = nomes('currency', l || I.lingua).of(m); return s.charAt(0).toUpperCase() + s.slice(1); } catch (e) { return m; } };
  I.paises = () => { if (!BASE || BASE.l !== I.lingua) BASE = { l: I.lingua, x: Object.keys(P).map((c) => [c, I.nomePais(c)]).sort((a, b) => a[1].localeCompare(b[1], LOC[I.lingua])) }; return BASE.x; };
  I.moedas = () => [...new Set(Object.values(P).map((p) => p[0]))].map((m) => [m, I.nomeMoeda(m)]).sort((a, b) => a[1].localeCompare(b[1], LOC[I.lingua]));
  I.fusosDe = (c) => (P[c] ? [P[c][1]].concat(P[c][4] || []) : []);
  I.fusos = () => { try { return Intl.supportedValuesOf('timeZone'); } catch (e) { return [...new Set(Object.values(P).flatMap((p) => [p[1]].concat(p[4] || [])))].sort(); } };
  I.nomeFuso = (f) => { let d = ''; try { d = new Intl.DateTimeFormat('en', { timeZone: f, timeZoneName: 'shortOffset' }).formatToParts(new Date()).find((x) => x.type === 'timeZoneName').value.replace('GMT', 'UTC'); } catch (e) { /* sem nome */ } return (f === 'Europe/Lisbon' ? ({ pt: 'Lisboa', es: 'Lisboa', fr: 'Lisbonne' })[I.lingua] || 'Lisbon' : f.split('/').slice(1).join(' / ').replace(/_/g, ' ')) + (d ? ' (' + d + ')' : ''); };

  // país mais provável de quem abre o site: pelo fuso horário do computador e, se não chegar, pela língua do navegador
  I.adivinhar = () => { try { const f = new Intl.DateTimeFormat().resolvedOptions().timeZone, c = Object.keys(P).find((k) => P[k][1] === f) || Object.keys(P).find((k) => (P[k][4] || []).includes(f)); if (c) return c; const r = new Intl.Locale(raiz.navigator.language).region; return P[r] ? r : 'PT'; } catch (e) { return 'PT'; } };

  // taxa de imposto proposta: em Portugal as do Código do IVA; no resto da União Europeia a normal; fora dela, a que o utilizador escrever
  I.taxa = (k, cfg, padrao) => { const c = I.codPais((cfg || {}).pais_c || (cfg || {}).pais) || 'PT'; if (c === 'PT') return padrao; if (k === 'iva_mo' || k === 'iva_receita') return 0; return I.IVA_UE[c] ? I.IVA_UE[c][0] : 0; };
  // taxas para escolher num campo de imposto
  I.taxas = (cfg) => { const c = I.codPais((cfg || {}).pais_c || (cfg || {}).pais) || 'PT', xs = c === 'PT' ? [0, 6, 13, 23] : [0].concat(I.IVA_UE[c] || []); if (c !== 'PT') Object.keys(cfg || {}).forEach((k) => { if (/^iva_/.test(k) && typeof cfg[k] === 'number') xs.push(cfg[k]); }); return [...new Set(xs)].sort((a, b) => a - b); };
  // Valores por omissão que mudam com o país: a campanha, as horas de frio e os graus-dia começam seis meses mais tarde no
  // hemisfério sul; fora de Portugal não há localidade nem custo por hora de partida (são da unidade).
  I.partida = (c) => ({ ...I.epocas(c), ...(c === 'PT' ? {} : { localidade: '', custo_hora: 0 }) });
  I.epocas = (c) => (SUL.includes(c) ? { camp_inicio: '04-01', frio_inicio: '05-01', gd_inicio: '09-01' } : { camp_inicio: '10-01', frio_inicio: '11-01', gd_inicio: '03-01' });

  raiz.INTL = I; if (typeof module !== 'undefined' && module.exports) module.exports = I;
})(typeof window !== 'undefined' ? window : globalThis);
