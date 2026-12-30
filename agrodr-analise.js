// AgroDR · ler o boletim de uma análise (PDF, fotografia, Excel ou Word) e preencher o registo.
// Tudo é lido no dispositivo. O AgroDR procura no boletim o tipo de análise, o laboratório, a data,
// a referência da amostra e cada parâmetro técnico do tipo escolhido (nome ou símbolo seguido do valor).
// O operador confirma sempre: os campos preenchidos ficam assinalados e podem ser corrigidos antes de guardar.
(function (raiz) {
  'use strict';
  const norm = (s) => String(s == null ? '' : s).normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[₀-₉]/g, (c) => String(c.charCodeAt(0) - 0x2080)).replace(/[²³]/g, (c) => (c === '²' ? '2' : '3'))
    .toLowerCase().replace(/[º°]/g, ' ').replace(/\s+/g, ' ').trim();
  const RX_NUM = /^[<>≤≥~]?\s*-?\d+(?:[.,]\d+)?(?:\s*[eE]-?\d+)?/;
  const num = (t) => { const m = String(t || '').replace(/\s/g, ' ').trim().match(RX_NUM); if (!m) return null; const v = Number(m[0].replace(/^[<>≤≥~]\s*/, '').replace(/\s/g, '').replace(',', '.')); return Number.isFinite(v) ? v : null; };

  // sinónimos usados nos boletins dos laboratórios portugueses (além do nome do campo)
  const SIN = {
    sand: ['areia', 'areia grossa e fina'], clay: ['argila'], slime: ['limo', 'silte'], texture: ['classe textural', 'textura'],
    ph_h2o: ['ph (h2o)', 'ph em agua', 'ph h2o', 'ph(h2o)', 'ph agua'], ph_cacl2: ['ph (cacl2)', 'ph cacl2', 'ph(cacl2)'], ph_kcl: ['ph (kcl)', 'ph kcl', 'ph(kcl)'],
    conductivity: ['condutividade eletrica', 'condutividade', 'c.e.', 'ce '], organic_matter: ['materia organica', 'm.o.', 'mo '], organic_carbon: ['carbono organico', 'c organico'],
    total_nitrogen: ['azoto total', 'n total', 'azoto kjeldahl'], ext_phosphorus: ['fosforo extraivel', 'fosforo assimilavel', 'p2o5 extraivel', 'p2o5 assimilavel', 'fosforo (p2o5)', 'p2o5'],
    ext_potassium: ['potassio extraivel', 'potassio assimilavel', 'k2o extraivel', 'k2o assimilavel', 'potassio (k2o)', 'k2o'], ext_calcium: ['calcio extraivel'], ext_magnesium: ['magnesio extraivel'],
    ext_sulfur: ['enxofre extraivel'], calcium_carbonate: ['carbonato de calcio', 'carbonatos totais', 'caco3 total'], active_lime: ['calcario ativo', 'calcario activo'],
    ct_cation_exchange_capacity: ['capacidade de troca cationica', 'c.t.c.', 'ctc'], ct_calcium: ['ca de troca', 'calcio de troca', 'calcio trocavel'], ct_magnesium: ['mg de troca', 'magnesio de troca', 'magnesio trocavel'],
    ct_potassium: ['k de troca', 'potassio de troca', 'potassio trocavel'], ct_sodium: ['na de troca', 'sodio de troca', 'sodio trocavel'], ct_sum_trade_ins: ['soma das bases de troca', 'soma das bases'],
    ct_saturation_percentage: ['percentagem de saturacao'], ct_exchangeable_acidity: ['acidez de troca', 'acidez trocavel'], gs_total: ['grau de saturacao'],
    ext_copper: ['cobre extraivel', 'cobre'], ext_iron: ['ferro extraivel', 'ferro'], ext_manganese: ['manganes extraivel', 'manganes'], ext_zinc: ['zinco extraivel', 'zinco'], ext_molybdenum: ['molibdenio extraivel', 'molibdenio'], ext_sodium: ['sodio extraivel'],
    boron: ['boro'], chlorides: ['cloretos'], chloride: ['cloretos'], rel_ca_mg: ['relacao ca/mg', 'ca/mg'], rel_c_n: ['relacao c/n', 'c/n'], rel_k_mg: ['relacao k/mg', 'k/mg'], lime_need: ['necessidade em cal', 'necessidade de calcario'], density: ['densidade aparente', 'densidade'],
    suspended_solids: ['solidos suspensos', 'solidos em suspensao', 'sst'], sulphate: ['sulfatos'], carbonate: ['carbonatos'], bicarbonate: ['bicarbonatos', 'hidrogenocarbonatos'], nitrates: ['nitratos', 'no3'], nitrites: ['nitritos', 'no2'],
    fluoride: ['fluoretos'], ammonium: ['amonio', 'azoto amoniacal', 'nh4'], nitrogen_kjeldahl: ['azoto kjeldahl'], sodium_adsorption_ratio: ['razao de adsorcao de sodio', 'sar'], adjusted_sodium_adsorption_ratio: ['sar ajustado'],
    residual_sodium_carbonate: ['carbonato de sodio residual', 'csr'], hardness: ['dureza total', 'dureza'], langelier_index: ['indice de langelier'], salinity: ['salinidade'],
    nitrogen: ['azoto', 'azoto total'], phosphorus: ['fosforo', 'fosfatos'], potassium: ['potassio'], calcium: ['calcio'], magnesium: ['magnesio'], sulfur: ['enxofre'], sodium: ['sodio'], iron: ['ferro'], manganese: ['manganes'],
    zinc: ['zinco'], copper: ['cobre'], molybdenum: ['molibdenio'], ce: ['condutividade'], ph: ['ph'], brix: ['brix', 'solidos soluveis', 'tss'], toughness: ['dureza', 'firmeza'], starch: ['indice de amido', 'amido'],
    acidity: ['acidez titulavel', 'acidez'], calibre: ['calibre'], dry_matter: ['materia seca'], depth: ['profundidade'],
  };
  // símbolo químico do campo (ex.: «Cálcio (Ca)» → «ca»): só conta quando é o nome inteiro da primeira célula
  const simbolo = (rot) => { const m = String(rot).match(/\(([A-Za-z][A-Za-z0-9₀-₉]{0,5})\)/); return m ? norm(m[1]) : ''; };
  const base = (rot) => norm(String(rot).replace(/\([^)]*\)/g, ' '));

  const TIPOS = [['Resíduos fitossanitários', /res[ií]duos? (de )?(pesticidas|fitossanit|produtos fitofarm)|lmr\b|multirres[ií]duos/i], ['Foliar', /\bfoliar|\bfolhas?\b|tecido vegetal|diagnose foliar/i], ['Seiva', /\bseiva\b/i], ['Água', /\b[aá]gua(s)? (de|para) rega|an[aá]lise (de |à )?[aá]gua|amostra de [aá]gua|\bágua\b/i], ['Fruto', /\bfrutos?\b|maturação|maturacao|brix/i], ['Solo', /\bsolos?\b|terra fina|textura/i]];

  // texto do boletim → linhas, cada uma com as células pela ordem em que aparecem
  const linhasDeRows = (rows) => (rows || []).map((r) => (r.cells && r.cells.length ? r.cells.map((c) => String(c.t || '').trim()).filter(Boolean) : String(r.txt || '').split(/\s{2,}|\t|;/).map((x) => x.trim()).filter(Boolean))).filter((c) => c.length);
  const linhasDeTabelas = (tabs) => (tabs || []).flatMap((t) => (t.linhas || t.rows || []).map((l) => (Array.isArray(l) ? l : Object.values(l || {})).map((x) => String(x == null ? '' : x).trim()).filter(Boolean))).filter((c) => c.length);

  // procura na linha o primeiro valor numérico depois do nome do parâmetro
  const UNID = /\b(mg|g|kg|cmol|meq|ms|us|ds|t|mm|cm|ppm|l|ml)\s*(\/|por)\s*(kg|g|l|ml|cm|m|ha|100 ?g|100 ?ml)\b|%|‰|\bppm\b|\bm³\b|\bº ?brix\b/gi;
  const limpar = (t) => String(t || '').replace(/\([^)]*\)|\[[^\]]*\]/g, ' ').replace(UNID, ' ').replace(/^\s*[:=–-]\s*/, '').trim();
  const valorDepois = (cels, i, pos, textual) => {
    const cand = [limpar(cels[i].slice(pos))].concat(cels.slice(i + 1).map(limpar));
    for (const c of cand) {
      if (!c) continue;
      if (textual) { if (/[a-z]{3,}/i.test(c)) return c.slice(0, 60); continue; }
      const v = num(c); if (v != null) return v;
    }
    return null;
  };

  function extrair(linhas, AN, opt) {
    opt = opt || {};
    const texto = linhas.map((c) => c.join(' ')).join('\n');
    const out = { valores: {}, achados: [], residuos: [] };
    // tipo
    out.tipo = opt.tipo || (TIPOS.find(([, rx]) => rx.test(texto)) || [])[0] || '';
    const tipo = out.tipo || 'Solo', lista = (AN && AN[tipo]) || [];
    // data (dd-mm-aaaa, dd/mm/aaaa ou aaaa-mm-dd), de preferência perto de «data»/«colheita»/«receção»
    const rxD = /(\b\d{1,2})[./-](\d{1,2})[./-](\d{4})\b|\b(\d{4})-(\d{2})-(\d{2})\b/g;
    const datas = []; linhas.flatMap((c) => (c.length > 1 && c.filter((x) => /\d{4}/.test(x)).length > 1 ? c.map((x) => [x]) : [c])).forEach((c, li) => { const s = c.join(' '); let m; rxD.lastIndex = 0; while ((m = rxD.exec(s))) { const d = m[4] ? m[4] + '-' + m[5] + '-' + m[6] : m[3] + '-' + String(m[2]).padStart(2, '0') + '-' + String(m[1]).padStart(2, '0'); if (/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(d)) datas.push({ d, peso: /an[aá]lise|ensaio|resultado/i.test(s) ? 3 : /colheita|amostragem|recolha/i.test(s) ? 2 : /rece[cç][aã]o|entrada/i.test(s) ? 1 : 0, li }); } });
    if (datas.length) { const an = datas.filter((x) => x.peso === 3)[0], co = datas.filter((x) => x.peso === 2)[0]; out.data_analise = (an || datas[0]).d; out.data = (co || an || datas[0]).d; }
    // referência da amostra
    for (const c of linhas) { const s = c.join(' '); const m = s.match(/(?:refer[eê]ncia|ref\.?|amostra|n\.?\s*[ºo°]\s*(?:da\s+)?amostra|c[oó]digo da amostra|boletim)\s*(?:n\.?\s*[ºo°]\.?)?\s*[:#]?\s*([A-Z0-9][A-Z0-9/._-]{2,24})/i); if (m && /\d/.test(m[1])) { out.ref = m[1]; break; } }
    // laboratório: uma entidade da unidade com essa função cujo nome aparece no boletim
    const nt = norm(texto);
    const labs = (opt.labs || []).filter(Boolean).sort((a, b) => b.length - a.length);
    out.lab = labs.find((l) => nt.includes(norm(l))) || '';
    if (!out.lab) { const l = linhas.slice(0, 8).map((c) => c.join(' ')).find((s) => /laborat[oó]rio|lab\.|agrolab|inia|iniav|lqars|ua\b/i.test(s)); if (l) out.lab_txt = l.slice(0, 80); }
    // parâmetros: cada linha serve um só parâmetro (o de nome mais comprido que lá estiver)
    const pats = lista.map(([k, rot, t]) => ({ k, rot, t, ps: [...new Set([base(rot)].concat(SIN[k] || []).map(norm).filter((x) => x.length >= 2))].sort((a, b) => b.length - a.length), sim: simbolo(rot) }));
    const usados = new Set();
    linhas.forEach((cels) => {
      let best = null;
      cels.forEach((cel, i) => {
        const n = norm(cel);
        pats.forEach((p) => {
          if (usados.has(p.k)) return;
          for (const ps of p.ps) {
            const rx = new RegExp('(^|[^a-z0-9])' + ps.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&') + '(?![a-z])');
            const m = n.match(rx);
            if (!m) continue;
            // pH: a variante tem de bater certo (água, CaCl2, KCl)
            if (p.k === 'ph_h2o' && /cacl2|kcl/.test(n)) continue;
            const sc = ps.length + (i === 0 ? 2 : 0);
            if (!best || sc > best.sc) best = { p, i, pos: (m.index || 0) + m[0].length, sc, nRaw: n };
            break;
          }
          if (p.sim && i === 0 && (n === p.sim || n.replace(/\s*\(.*\)$/, '') === p.sim) && (!best || best.sc < p.sim.length + 1)) best = { p, i, pos: cel.length, sc: p.sim.length + 1 };
        });
      });
      if (!best) return;
      // a posição foi medida no texto normalizado; no original procura-se a partir da mesma célula
      const v = valorDepois(cels.map((c, j) => (j === best.i ? norm(c) : c)), best.i, best.pos, best.p.t === 't');
      if (v == null || v === '') return;
      out.valores[best.p.k] = v; usados.add(best.p.k); out.achados.push(best.p.rot);
    });
    // resíduos: linhas «substância ativa … valor [LMR]»
    if (tipo === 'Resíduos fitossanitários') linhas.forEach((c) => { if (c.length < 2 || !/[a-z]{4,}/i.test(c[0]) || /subst[aâ]ncia|par[aâ]metro|m[eé]todo|resultado|amostra|data|lmr/i.test(c[0])) return; const ns = c.slice(1).map(num).filter((x) => x != null); if (!ns.length) return; out.residuos.push({ sa: c[0], valor: ns[0], lmr: ns[1] != null ? ns[1] : '' }); });
    return out;
  }

  async function lerFicheiro(file, say) {
    const nome = file.name || '', ext = (nome.match(/\.(\w+)$/) || [])[1] || '';
    const I = raiz.IMPF, F = raiz.FATURA;
    if (/^(xlsx|xlsm)$/i.test(ext) && I) return linhasDeTabelas(await I.lerXLSX(await file.arrayBuffer()));
    if (/^docx$/i.test(ext) && I) return linhasDeTabelas(await I.lerDOCX(await file.arrayBuffer()));
    if (/^(csv|txt|tsv)$/i.test(ext) && I) return linhasDeTabelas(I.lerCSV(I.texto(await file.arrayBuffer())));
    if (!F) throw new Error('a leitura de PDF e fotografias não está disponível');
    if (/^pdf$/i.test(ext) || /pdf/.test(file.type)) {
      say && say('A ler o PDF…'); const r = await F.lerPDF(await file.arrayBuffer(), say); let rows = r.rows;
      if (!r.temTexto && r.canvases.length) { rows = []; for (const c of r.canvases.slice(0, 4)) rows.push(...(await F.ocr(c, (m) => say && say('A reconhecer o texto: ' + Math.round((m.progress || 0) * 100) + '%')))); }
      return linhasDeRows(rows);
    }
    if (/^image\//.test(file.type) || /^(jpe?g|png|webp)$/i.test(ext)) { const c = await F.imagemCanvas(file); return linhasDeRows(await F.ocr(c, (m) => say && say('A reconhecer o texto da fotografia: ' + Math.round((m.progress || 0) * 100) + '%'))); }
    throw new Error('formato não suportado: use PDF, fotografia, Excel (.xlsx), Word (.docx) ou CSV');
  }

  const API = { extrair, lerFicheiro, linhasDeRows, linhasDeTabelas, norm, num };
  if (typeof module !== 'undefined' && module.exports) { module.exports = API; return; }
  const AG = raiz.AG, AGDR = (raiz.AGDR = raiz.AGDR || {});
  AGDR.ANALISE = API;
  if (!AG) return;
  const $ = (s, r) => (r || document).querySelector(s);

  // botão no registo de análise
  AGDR.analiseLerHTML = () => '<div class="full an-ler"><label class="b s file-b">' + (AGDR.ICON ? AGDR.ICON('ler', 18) : '') + '<span>Ler o boletim da análise</span><input type="file" id="an-ler" accept=".pdf,image/*,.xlsx,.xlsm,.docx,.csv,.txt" hidden></label> <span class="mut" id="an-ler-msg" style="font-size:13px">PDF, fotografia, Excel ou Word: o AgroDR preenche o tipo, o laboratório, as datas, a referência e os parâmetros técnicos, e junta o boletim aos anexos.</span></div>';

  const marcar = (el) => { if (!el) return; el.classList.add('an-auto'); el.addEventListener('input', () => el.classList.remove('an-auto'), { once: true }); };
  const por = (fm, nome, v) => { const el = fm.querySelector('[name="' + nome + '"]'); if (!el || v == null || v === '') return false; if (el.tagName === 'SELECT' && ![...el.options].some((o) => o.value === String(v))) { const o = document.createElement('option'); o.textContent = String(v); const nv = el.querySelector('option[value="__novo__"]'); if (nv) el.insertBefore(o, nv); else el.appendChild(o); } el.value = typeof v === 'number' ? String(v) : v; marcar(el); return true; };

  document.addEventListener('change', async (ev) => {
    const inp = ev.target; if (!inp || inp.id !== 'an-ler' || !inp.files || !inp.files[0]) return;
    const file = inp.files[0], fm = inp.closest('form'), msg = $('#an-ler-msg'); if (!fm) return;
    const say = (t) => { if (msg) msg.textContent = t; };
    try {
      say('A ler «' + file.name + '»…');
      const linhas = await lerFicheiro(file, say);
      if (!linhas.length) throw new Error('não encontrei texto no ficheiro');
      const labs = AGDR.entNomes ? AGDR.entNomes('Laboratório', true) : [];
      let r = extrair(linhas, AGDR.AN, { labs });
      const sel = fm.querySelector('[name="tipo_analise"]');
      if (r.tipo && sel && sel.value !== r.tipo) { por(fm, 'tipo_analise', r.tipo); sel.dispatchEvent(new Event('change', { bubbles: true })); await new Promise((ok) => setTimeout(ok, 30)); }
      if (!r.tipo && sel) r = extrair(linhas, AGDR.AN, { labs, tipo: sel.value });
      if (r.residuos.length && AGDR.analiseResiduos) AGDR.analiseResiduos(fm, r.residuos);
      let n = r.residuos.length;
      Object.entries(r.valores).forEach(([k, v]) => { if (por(fm, 'an_' + k, v)) n++; });
      if (r.ref) por(fm, 'an_ref', r.ref);
      if (r.data_analise) por(fm, 'an_data', r.data_analise);
      if (r.lab) por(fm, 'lab', r.lab);
      // o boletim junta-se aos anexos do registo
      const ANX = AGDR.ANX, id = AG.edit && AG.edit.id;
      if (ANX) { if (id) ANX.adicionar(file, 'atv', id, '').catch(() => {}); else { ANX.pend = ANX.pend && ANX.pend.col === 'atv' ? ANX.pend : { col: 'atv', files: [] }; ANX.pend.files.push(file); } }
      say((n ? n + (n === 1 ? ' parâmetro preenchido' : ' parâmetros preenchidos') : 'Não encontrei parâmetros') + (r.tipo ? ' · análise de ' + r.tipo.toLowerCase() : '') + (r.lab ? ' · ' + r.lab : r.lab_txt ? ' · laboratório no boletim: «' + r.lab_txt + '» (registe-o em Entidades com a função Laboratório)' : '') + '. Confira os campos assinalados antes de guardar; o boletim fica nos anexos.');
      AG.toast(n ? 'Boletim lido: confira os ' + n + ' valores preenchidos.' : 'Li o boletim, mas não encontrei os parâmetros: preencha-os à mão.');
    } catch (e) { say('Não consegui ler o boletim: ' + (raiz.IMPF ? raiz.IMPF.erroTxt(e) : e.message || e) + '.'); }
    inp.value = '';
  });
  document.head.insertAdjacentHTML('beforeend', '<style>.an-ler{display:flex;gap:10px;align-items:center;flex-wrap:wrap}.an-ler .file-b{display:inline-flex;gap:6px;align-items:center;cursor:pointer}#fatv .an-auto{background:#fff8dc;box-shadow:inset 0 -2px 0 #f5b400}</style>');
})(typeof window !== 'undefined' ? window : globalThis);
