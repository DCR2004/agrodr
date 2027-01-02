// AgroDR — linhas de produtos nos registos (pulverização, fertilização, rega, controlo biológico…).
//: ao escolher um produto (os seus ou qualquer um do catálogo SIFITO) aparecem
// o stock, o titular, o n.º de autorização, a data limite de utilização, as substâncias ativas,
// a formulação, o modo de produção biológico e os usos autorizados nas culturas escolhidas
// (motivo, IS, dose, concentração, volume de calda, n.º máximo de tratamentos e notas).
// Quantidade, dosagem (/ha) e concentração (/100 L) ficam ligadas entre si pela área e pela calda.
(function (C) {
  // (o C de calc.js é uma constante global, não uma propriedade de window: vem como parâmetro)
  const AG = window.AG, AGDR = window.AGDR, SF = window.SF;
  if (!AG || !AGDR || !SF || !C) return;
  const { L, esc, $, N, hoje, cfg, toast } = AG;
  const SIF = () => AG.SIF || {};
  const COM_SIFITO = ['pulverizacao', 'biologico'];
  const nf = (v, d) => (Number.isFinite(v) ? INTL.loc(v, 0, d == null ? 3 : d) : '');
  const r4 = (v) => (Number.isFinite(v) ? String(Math.round(v * 10000) / 10000) : '');
  const dataPt = (d) => (d ? INTL.data(String(d).slice(0, 10)) : '');
  const unNorm = (u) => (/^l$/i.test(u) ? 'L' : /^ml$/i.test(u) ? 'mL' : /^kg$/i.test(u) ? 'kg' : /^g$/i.test(u) ? 'g' : u || '');
  let seq = 0;

  // ---------- produtos: os do utilizador e os do catálogo SIFITO ainda não usados ----------
  const VIRT = new Map();
  function prodVirtual(id) {
    if (!id || !String(id).startsWith('sif:')) return null;
    const k = id.slice(4), sp = SIF().idx && SIF().idx.get(k); if (!sp) return null;
    const U = SIF().usos && SIF().usos[k];
    const un = U && U.usos.length && AG.sifUnidade ? AG.sifUnidade(U.usos) : '';
    const v = { id, nome: sp.n, tipo: 'Fitossanitário', unidade: unNorm(un) || (VIRT.get(id) || {}).unidade || 'L', sifito_k: k, validade_aut: sp.lu || '', num_aut: sp.t + ' ' + sp.num, titular: sp.tit, substancia: sp.sa, formulacao: [sp.f, sp.teor].filter(Boolean).join(' · '), func: sp.func || '', virtual: true };
    VIRT.set(id, v); return v;
  }
  AG.prodVirtual = prodVirtual;
  const prodDe = (id) => AG.ST.data.prod.get(id) || prodVirtual(id);
  const naoAplicaveis = ['Combustível', 'Embalagem'];

  function opcoes(tipo) {
    const st = C.stock(AG.S());
    const mapa = new Map(), html = [];
    const juntar = (txt, id, label) => { let t = txt, i = 2; while (mapa.has(t)) t = txt + ' (' + i++ + ')'; mapa.set(t, id); html.push('<option value="' + esc(t) + '" label="' + esc(label) + '"></option>'); };
    const todos = L('prod').filter((p) => !naoAplicaveis.includes(p.tipo)), ja = ((AG.edit || {}).prods || []).map((l) => l.p), meus = todos.filter((p) => AG.emUso('prod', p) || ja.includes(p.id)).sort((a, b) => String(a.nome).localeCompare(String(b.nome), 'pt'));
    const ligados = new Set(todos.map((p) => p.sifito_k).filter(Boolean)); // um produto arquivado não aparece outra vez como novo
    meus.forEach((p) => juntar(p.nome + (p.num_aut ? ' — ' + p.num_aut : ''), p.id, 'Os meus produtos · stock ' + nf(st[p.id] ? st[p.id].stock : 0) + ' ' + (p.unidade || '')));
    if (COM_SIFITO.includes(tipo) && SIF().estado === 'pronto') {
      const h = hoje();
      SIF().produtos.forEach((sp) => { if (!ligados.has(sp.k)) juntar(sp.n + ' — ' + sp.t + ' ' + sp.num, 'sif:' + sp.k, 'SIFITO · ' + [sp.func, sp.sa].filter(Boolean).join(' · ') + (sp.lu && sp.lu < h ? ' · fora de prazo' : '')); });
    }
    return { mapa, html: html.join('') };
  }
  let OPC = null;
  function prepararLista(tipo) {
    OPC = opcoes(tipo);
    let dl = document.getElementById('lp-dl'); if (!dl) { dl = document.createElement('datalist'); dl.id = 'lp-dl'; document.body.appendChild(dl); }
    dl.innerHTML = OPC.html;
  }
  AGDR.prodRefrescar = () => prepararLista((AG.edit || {}).tipo);
  AGDR.prodTexto = (id) => textoDe(id);
  const textoDe = (id) => { if (!OPC) return ''; for (const [t, v] of OPC.mapa) if (v === id) return t; const p = prodDe(id); return p ? p.nome : ''; };

  // ---------- contexto do formulário ----------
  function ctx() {
    const fm = $('#fatv'); if (!fm) return null;
    const ix = C.index(AG.S());
    const subs = [...fm.querySelectorAll('#subsel input:checked')].map((e) => e.value);
    const areaSubs = C.areaSubs(subs, ix);
    const at = fm.querySelector('[name="area_trab"]');
    const area = at && N(at.value) > 0 ? N(at.value) : areaSubs;
    const cf = fm.querySelector('[name="calda"]');
    const culturas = [...new Set(subs.map((s) => (AG.cultSub ? AG.cultSub(ix.sub[s]) : '')).filter(Boolean))];
    const dEl = fm.querySelector('[name="data"]');
    return { fm, ix, subs, area, areaSubs, calda: cf ? N(cf.value) : 0, temCalda: !!cf, culturas, data: (dEl && dEl.value) || hoje(), tipo: (AG.edit || {}).tipo };
  }

  // ---------- usos do SIFITO nas culturas escolhidas ----------
  function usosPara(P, cx) {
    const k = P && P.sifito_k; const U = k && SIF().usos ? SIF().usos[k] : null;
    if (!U) return null;
    if (!cx.culturas.length) return { U, lista: [], semCultura: true };
    const nc = new Set(cx.culturas.flatMap(SF.compat).map(SF.norm));
    return { U, lista: U.usos.filter((u) => nc.has(SF.norm(u.cultura))) };
  }
  //, os usos com as mesmas condições juntam-se numa linha com vários motivos.
  const chaveUso = (u) => [u.cultura, u.dose, u.concentracao, u.calda, u.is_ir, u.max_aplic, u.local, u.uso_menor ? 1 : 0, u.lim_util, u.epoca, u.tecnica, u.condicoes, u.sit].join('|');
  function grupos(lista) {
    const m = new Map();
    lista.forEach((u) => { const k = chaveUso(u); if (!m.has(k)) m.set(k, { k, u, alvos: [] }); if (u.inimigo && !m.get(k).alvos.some((a) => a.n === u.inimigo)) m.get(k).alvos.push({ n: u.inimigo, c: u.inimigo_cient }); });
    return [...m.values()];
  }
  // intervalo (na unidade do produto) de um campo de um uso: { ha:[min,max] } ou { hl:[min,max] }
  function intervalo(u, campo, un) {
    const d = SF.dose(u[campo]); if (!d) return null;
    const base = d.base === 'ha' ? 'ha' : /^(hl|100l)$/.test(d.base) ? 'hl' : ''; if (!base) return null;
    const a = SF.conv(d.min, d.un, un), b = SF.conv(d.max, d.un, un);
    return { base, min: a, max: b, raw: d, comparavel: a != null && b != null };
  }
  function limites(usos, un) {
    const o = { ha: null, hl: null };
    usos.forEach((u) => ['dose', 'concentracao'].forEach((c) => { const r = intervalo(u, c, un); if (!r || !r.comparavel) return; const cur = o[r.base]; o[r.base] = cur ? [Math.min(cur[0], r.min), Math.max(cur[1], r.max)] : [r.min, r.max]; }));
    return o;
  }
  function aplicacoesFeitas(P, cx, exceto) {
    if (!P || P.virtual) return 0;
    const c = cfg(), camp = C.camp(cx.data, c);
    const mesmos = new Set(L('prod').filter((p) => p.id === P.id || (P.sifito_k && p.sifito_k === P.sifito_k)).map((p) => p.id));
    return Math.max(0, ...cx.subs.map((s) => L('atv').filter((a) => a.id !== exceto && C.inCamp(a.data, camp, c) && (a.subs || []).includes(s) && (a.prods || []).some((x) => mesmos.has(x.p))).length));
  }

  // ---------- a linha ----------
  AGDR.addProd = (box, l, edit) => {
    const tipo = (edit && edit.tipo) || (AG.edit || {}).tipo;
    if (!OPC || !document.getElementById('lp-dl')) prepararLista(tipo);
    if (COM_SIFITO.includes(tipo) && SIF().estado !== 'pronto') esperarSifito(() => { prepararLista(tipo); document.querySelectorAll('#lprods .lp').forEach((r) => { info(r); recalc(r); }); });
    l = l || {};
    const row = document.createElement('div');
    row.className = 'ln lp'; row.dataset.k = 'prods'; row.dataset.base = l.base || 'q'; row.dataset.uso = l.uso || ''; row.dataset.n = String(++seq);
    const { p, q, mot, dose, conc, base, uso, ...resto } = l; row.dataset.orig = JSON.stringify(resto);
    row.innerHTML = '<select class="lp-p" hidden aria-hidden="true"><option value=""></option>' + (p ? '<option value="' + esc(p) + '" selected></option>' : '') + '</select>'
      + '<div class="lp-g">'
      + '<label class="lp-w3">Produto<input class="lp-busca" list="lp-dl" autocomplete="off" placeholder="Nome ou n.º AV/APV" title="Os seus produtos e o catálogo SIFITO" value="' + esc(p ? textoDe(p) : '') + '"></label>'
      + '<label class="lp-w3">Motivo<input class="lp-mot" list="lp-al-' + row.dataset.n + '" autocomplete="off" placeholder="' + (/^(operacao|tarefa)$/.test((AG.edit || {}).tipo || '') ? 'Para que foi usado' : 'Praga, doença ou carência') + '" value="' + esc(mot || '') + '"><datalist id="lp-al-' + row.dataset.n + '"></datalist></label>'
      + '<label class="lp-w2">Quantidade<span class="lp-u"><input class="lp-q" type="number" step="any" min="0" inputmode="decimal" value="' + esc(q == null ? '' : q) + '"><i class="lp-un"></i></span></label>'
      + '<label class="lp-w2">Dosagem<span class="lp-u"><input class="lp-dose" type="number" step="any" min="0" inputmode="decimal" value="' + esc(dose == null ? '' : dose) + '"><i class="lp-unha"></i></span></label>'
      + '<label class="lp-w2">Concentração<span class="lp-u"><input class="lp-conc" type="number" step="any" min="0" inputmode="decimal" value="' + esc(conc == null ? '' : conc) + '"><i class="lp-unhl"></i></span></label>'
      + '</div><div class="lp-info"></div><div class="lp-fim"><button type="button" class="b s d" data-act="rm-ln">Remover produto</button></div>';
    box.appendChild(row);
    unidades(row); recalc(row); info(row);
    return row;
  };
  AGDR.lerProd = (row) => {
    let orig = {}; try { orig = JSON.parse(row.dataset.orig || '{}'); } catch (e) {}
    const v = (s) => { const x = row.querySelector(s).value; return x === '' ? '' : Number(x); };
    const o = { ...orig, p: row.querySelector('.lp-p').value, q: Number(row.querySelector('.lp-q').value) || 0 };
    // outro produto na mesma linha: o preço e a taxa de IVA gravados eram do produto anterior
    if (orig.p && orig.p !== o.p) ['pu', 'iva', 'v'].forEach((k) => delete o[k]);
    const mot = row.querySelector('.lp-mot').value.trim(); if (mot) o.mot = mot;
    const dose = v('.lp-dose'), conc = v('.lp-conc');
    if (dose !== '') o.dose = dose; if (conc !== '') o.conc = conc;
    if (row.dataset.base && row.dataset.base !== 'q') o.base = row.dataset.base;
    if (row.dataset.uso) o.uso = row.dataset.uso;
    return o;
  };

  function unidades(row) {
    const P = prodDe(row.querySelector('.lp-p').value), u = (P && P.unidade) || '';
    row.querySelector('.lp-un').textContent = u;
    row.querySelector('.lp-unha').textContent = u ? u + '/ha' : '/ha';
    row.querySelector('.lp-unhl').textContent = u ? u + '/100 L' : '/100 L';
  }
  function setProd(row, id) {
    const sel = row.querySelector('.lp-p');
    if (![...sel.options].some((o) => o.value === id)) sel.insertAdjacentHTML('beforeend', '<option value="' + esc(id) + '"></option>');
    sel.value = id; row.dataset.uso = '';
    const P = prodDe(id);
    if (P && P.sifito_k && SIF().usos && !SIF().usos[P.sifito_k] && AG.sifUsos) AG.sifUsos(P.sifito_k).then(() => { prodVirtual(id); unidades(row); recalc(row); info(row); disparar(); }, () => {});
    unidades(row); recalc(row); info(row); disparar();
  }
  const disparar = () => { const fm = $('#fatv'); const q = fm && fm.querySelector('.lp-q'); if (q) q.dispatchEvent(new Event('input', { bubbles: true })); };

  // quantidade ↔ dosagem ↔ concentração
  function recalc(row, origem) {
    const cx = ctx(); if (!cx) return;
    const qEl = row.querySelector('.lp-q'), dEl = row.querySelector('.lp-dose'), cEl = row.querySelector('.lp-conc');
    if (origem) row.dataset.base = origem;
    const base = row.dataset.base || 'q';
    let q = N(qEl.value);
    if (base === 'dose' && dEl.value !== '' && cx.area > 0) q = N(dEl.value) * cx.area;
    if (base === 'conc' && cEl.value !== '' && cx.calda > 0) q = (N(cEl.value) * cx.calda) / 100;
    if (base !== 'q') qEl.value = q ? r4(q) : '';
    if (base !== 'dose') dEl.value = q && cx.area > 0 ? r4(q / cx.area) : '';
    if (base !== 'conc') cEl.value = q && cx.calda > 0 ? r4(q / (cx.calda / 100)) : '';
    cEl.disabled = !cx.temCalda && base !== 'conc' && !cEl.value;
    marcar(row, cx);
  }
  const recalcTodas = () => document.querySelectorAll('#lprods .lp').forEach((r) => recalc(r));

  // laranja quando a dose ou a concentração saem do autorizado
  // doses recomendadas da ficha do catálogo (fertilizantes, auxiliares…), na unidade do produto
  function limCatalogo(P) {
    const u = P.unidade || '';
    const fH = { 'kg/ha>kg': 1, 'g/ha>kg': 0.001, 'g/ha>g': 1, 'kg/ha>g': 1000, 'L/ha>L': 1, 'mL/ha>L': 0.001, 'mL/ha>mL': 1, 'L/ha>mL': 1000, 'un/ha>un': 1 }[(P.dose_un || '') + '>' + u];
    const fC = { 'kg/100L>kg': 1, 'g/100L>kg': 0.001, 'g/100L>g': 1, 'L/100L>L': 1, 'mL/100L>L': 0.001, 'mL/100L>mL': 1, 'g/L>kg': 0.1, 'g/L>g': 100, 'mL/L>L': 0.1, 'mL/L>mL': 100 }[(P.conc_un || '') + '>' + u];
    const fx = (a, b, f) => { const x = N(a), y = N(b); if (!f || (!x && !y)) return null; return [(x || y) * f, (y || x) * f]; };
    return { ha: fx(P.dose_min, P.dose_max, fH), hl: fx(P.conc_min, P.conc_max, fC) };
  }
  function marcar(row, cx) {
    cx = cx || ctx(); if (!cx) return;
    const P = prodDe(row.querySelector('.lp-p').value);
    const dEl = row.querySelector('.lp-dose'), cEl = row.querySelector('.lp-conc'), qEl = row.querySelector('.lp-q');
    [dEl, cEl, qEl].forEach((e) => { e.classList.remove('lp-fora'); e.title = ''; });
    if (!P) return;
    const st = C.stock(AG.S())[P.id];
    if (st && N(qEl.value) > st.stock + 1e-9 && !(AG.edit || {}).id) { qEl.classList.add('lp-fora'); qEl.title = 'Mais do que o stock (' + nf(st.stock) + ' ' + (P.unidade || '') + ').'; }
    const fora = (el, r) => { const v = N(el.value); if (!el.value || !r || !v) return; if (v < r[0] * 0.999 || v > r[1] * 1.001) { el.classList.add('lp-fora'); el.title = 'Fora do recomendado (' + nf(r[0]) + (r[1] !== r[0] ? ' a ' + nf(r[1]) : '') + ').'; } };
    const R = usosPara(P, cx);
    if (!R || !R.lista.length) { const lc = limCatalogo(P); fora(dEl, lc.ha); fora(cEl, lc.hl); return; }
    const sel = R.lista.filter((u) => chaveUso(u) === row.dataset.uso);
    const lim = limites(sel.length ? sel : R.lista, P.unidade);
    fora(dEl, lim.ha); fora(cEl, lim.hl);
  }

  // ---------- painel de informação ----------
  const GHS = { GHS01: 'Explosivo', GHS02: 'Inflamável', GHS03: 'Comburente', GHS04: 'Gás sob pressão', GHS05: 'Corrosivo', GHS06: 'Toxicidade aguda', GHS07: 'Nocivo / irritante', GHS08: 'Perigo para a saúde', GHS09: 'Perigoso para o ambiente' };
  function esperarSifito(fn, n) {
    n = n || 0; const s = SIF();
    if (s.estado === 'pronto') return fn();
    if (s.estado === 'erro' || n > 40) return;
    if (s.estado === 'por carregar' && AG.sifCarregar) AG.sifCarregar();
    setTimeout(() => esperarSifito(fn, n + 1), 400);
  }
  function linkNum(row, campo, v, txt) { return '<a href="#" class="lp-lnk" data-act="lp-set" data-c="' + campo + '" data-v="' + esc(r4(v)) + '" data-r="' + row.dataset.n + '">' + esc(txt) + '</a>'; }
  function celDose(row, u, campo, un) {
    const r = intervalo(u, campo, un); const txt = u[campo] || '';
    if (!r) return esc(txt || '-');
    const c = r.base === 'ha' ? 'dose' : 'conc', unTxt = esc(r.raw.un + (r.base === 'ha' ? '/ha' : '/100 L'));
    if (!r.comparavel) return esc(txt);
    return linkNum(row, c, r.min, nf(r.raw.min)) + (r.raw.max !== r.raw.min ? ' - ' + linkNum(row, c, r.max, nf(r.raw.max)) : '') + '<br><span class="mut">' + unTxt + '</span>';
  }
  function celCalda(row, txt) {
    const m = String(txt || '').replace(/,/g, '.').match(/(\d+(?:\.\d+)?)(?:\s*-\s*(\d+(?:\.\d+)?))?\s*l\s*\/\s*ha/i);
    if (!m) return esc(txt || '-');
    const a = Number(m[1]), b = Number(m[2] || m[1]);
    return linkNum(row, 'calda', a, nf(a)) + (b !== a ? ' - ' + linkNum(row, 'calda', b, nf(b)) : '') + '<br><span class="mut">L/ha</span>';
  }
  function info(row) {
    const box = row.querySelector('.lp-info'); const id = row.querySelector('.lp-p').value;
    if (!id) { box.innerHTML = ''; return; }
    const cx = ctx(); if (!cx) return;
    const P = prodDe(id);
    if (!P) { box.innerHTML = '<p class="mut">' + (String(id).startsWith('sif:') ? 'A carregar o catálogo SIFITO…' : 'Produto não encontrado.') + '</p>'; if (String(id).startsWith('sif:')) esperarSifito(() => { unidades(row); info(row); }); return; }
    const k = P.sifito_k, sp = k && SIF().idx ? SIF().idx.get(k) : null;
    if (k && SIF().estado !== 'pronto') { esperarSifito(() => info(row)); }
    if (k && SIF().estado === 'pronto' && !SIF().usos[k] && AG.sifUsos) { box.innerHTML = '<p class="mut">A carregar os usos autorizados no SIFITO…</p>'; AG.sifUsos(k).then(() => { prodVirtual(id); unidades(row); recalc(row); info(row); }, () => { box.innerHTML = '<p class="mut">Não consegui ler os usos deste produto no SIFITO.</p>'; }); return; }
    const st = C.stock(AG.S())[P.id];
    const stock = st ? st.stock : 0, un = P.unidade || '';
    const lu = (sp && sp.lu) || P.validade_aut || '';
    const luCls = lu && lu < cx.data ? 'lp-exp' : lu && lu <= C.addDays(cx.data, 90) ? 'lp-quase' : '';
    const pu = st ? C.puProd({ p: P.id }, { data: cx.data }, C.stock(AG.S()), AG.cfg()) : 0;
    let h = pu > 0 && AGDR.precoU ? '<p class="mut lp-pu">Preço unitário: <b>' + AGDR.precoU(pu, C.comIva(pu, C.ivaProdL({ p: P.id }, C.index(AG.S()), AG.cfg())), 1, un) + '</b></p>' : '';
    const fert = P.tipo === 'Fertilizante' || N(P.n) || N(P.p2o5) || N(P.k2o);
    if (sp || P.tipo === 'Fitossanitário' || !fert) {
      h += '<div class="scroll"><table class="lp-t stack"><thead><tr><th>Em stock</th><th>Titular</th><th>AV/APV</th><th>Data limite para utilização</th><th>Substâncias ativas</th><th>Formulação</th><th>Agric. biológica</th><th>Catálogo</th></tr></thead><tbody><tr>'
        + '<td class="n' + (stock <= 0 ? ' lp-zero' : '') + '">' + esc(nf(stock) + ' ' + un) + '</td>'
        + '<td>' + esc((sp && sp.tit) || P.titular || '-') + '</td>'
        + '<td>' + esc(sp ? sp.t + ' ' + sp.num : P.num_aut || '-') + '</td>'
        + '<td>' + (lu ? '<span class="' + luCls + '">' + esc(dataPt(lu)) + (luCls === 'lp-exp' ? ' · fora de prazo' : '') + '</span>' : '-') + '</td>'
        + '<td>' + esc(sp ? [sp.sa, sp.teor].filter(Boolean).join(': ') : P.substancia || '-') + '</td>'
        + '<td>' + esc(sp ? sp.f || '-' : P.formulacao || '-') + '</td>'
        + '<td class="c">' + (sp ? (sp.mpb ? '✓' : '✗') : '-') + '</td>'
        + '<td>' + (sp ? 'SIFITO (DGAV)' + (sp.br ? '<br><span class="tag">baixo risco</span>' : '') + (sp.cs ? '<br><span class="tag">candidato a substituição</span>' : '') : P.virtual ? 'SIFITO' : 'Os meus produtos') + '</td>'
        + '</tr></tbody></table></div>';
    }
    if (fert) h += composicao(P, row, cx);
    const R = usosPara(P, cx);
    if (R) {
      const info2 = R.U.info || {};
      if (R.semCultura) h += '<p class="mut">Escolha as subparcelas para ver os usos autorizados deste produto nas suas culturas.</p>';
      else if (!R.lista.length) h += '<p class="lp-mal">Este produto não está autorizado em ' + esc(cx.culturas.join(', ')) + ' (SIFITO).</p>';
      else {
        const feitos = aplicacoesFeitas(P, cx, (AG.edit || {}).id);
        if (!row.dataset.uso) autoUso(row, R.lista);
        const alvos = [...new Set(R.lista.map((u) => u.inimigo).filter(Boolean))];
        const dl = document.getElementById('lp-al-' + row.dataset.n); if (dl) dl.innerHTML = alvos.map((a) => '<option value="' + esc(a) + '">').join('');
        h += '<div class="scroll"><table class="lp-t lp-usos stack"><thead><tr><th></th><th>Cultura</th><th>Motivo</th><th>I.S.</th><th>Dose recom.</th><th>Concent. recom.</th><th>Vol. calda</th><th>Detalhes</th><th>Notas</th></tr></thead><tbody>'
          + grupos(R.lista).map((g) => {
            const u = g.u, sel = g.k === row.dataset.uso;
            const intv = String(u.max_aplic || '').split('/')[1];
            const det = ['Máx. trat.: ' + (u.max_n || '-') + (u.max_n ? ' (feitos: ' + feitos + ')' : ''), intv && intv.trim() && intv.trim() !== '-' ? 'Intervalo: ' + intv.trim() + ' dias' : '', 'Local: ' + (u.local || '-'), 'Uso menor: ' + (u.uso_menor ? 'sim' : 'não'), u.lim_util ? 'Utilizar até: ' + dataPt(u.lim_util) : ''].filter(Boolean);
            const lim = u.lim_util && u.lim_util < cx.data;
            const excede = u.max_n && feitos + 1 > u.max_n;
            return '<tr class="' + (sel ? 'sel' : '') + (lim ? ' lp-off' : '') + '" data-act="lp-uso" data-r="' + row.dataset.n + '" data-u="' + esc(g.k) + '"><td class="c">' + (sel ? '●' : '○') + '</td><td>' + esc(u.cultura) + '</td>'
              + '<td class="lp-alvos">' + (g.alvos.length ? g.alvos.map((a) => '<a href="#" class="lp-lnk" data-act="lp-set" data-c="mot" data-v="' + esc(a.n) + '" data-r="' + row.dataset.n + '"' + (a.c ? ' title="' + esc(a.c) + '"' : '') + '>' + esc(a.n) + '</a>').join('; ') : '-') + '</td>'
              + '<td class="n">' + (u.is_dias !== '' && u.is_dias != null ? esc(u.is_dias + (Number(u.is_dias) === 1 ? ' dia' : ' dias')) : esc(u.is_ir || '-')) + '</td>'
              + '<td class="n">' + celDose(row, u, 'dose', un) + '</td><td class="n">' + celDose(row, u, 'concentracao', un) + '</td><td class="n">' + celCalda(row, u.calda) + '</td>'
              + '<td class="lp-det' + (excede ? ' lp-mal' : '') + '">' + det.map(esc).join('<br>') + '</td>'
              + '<td class="lp-notas">' + esc([u.epoca, u.tecnica, u.condicoes, u.sit].filter(Boolean).join(' | ') || '-') + (lim ? '<br><b class="lp-mal">Uso fora do prazo de utilização.</b>' : '') + '</td></tr>';
          }).join('') + '</tbody></table></div>';
        const uS = R.lista.find((u) => chaveUso(u) === row.dataset.uso);
        if (row.dataset.uso && !uS) row.dataset.uso = '';
        if (uS && N(uS.is_dias)) h += '<p class="mut" style="margin:6px 0 0">Intervalo de segurança do uso escolhido: <b>' + esc(uS.is_dias) + (Number(uS.is_dias) === 1 ? ' dia' : ' dias') + '</b> — colher a partir de <b>' + esc(dataPt(C.addDays(cx.data, N(uS.is_dias)))) + '</b>.</p>';
      }
      const pict = String(info2.cl || '').match(/GHS0\d/g) || [];
      const sinal = (String(info2.fr || '').match(/^(Perigo|Atenção)/) || [])[0];
      if (pict.length || sinal) h += '<p class="lp-perigo">' + (sinal ? '<b>' + esc(sinal) + '</b> · ' : '') + [...new Set(pict)].map((g) => '<span class="tag" title="' + g + '">' + esc(GHS[g] || g) + '</span>').join(' ') + '</p>';
    }
    box.innerHTML = h;
    marcar(row, cx);
  }
  function autoUso(row, lista) {
    const mot = SF.norm(row.querySelector('.lp-mot').value);
    const u = (mot && lista.find((x) => SF.norm(x.inimigo) === mot)) || (mot && lista.find((x) => SF.norm(x.inimigo).includes(mot) || mot.includes(SF.norm(x.inimigo)))) || null;
    row.dataset.uso = u ? chaveUso(u) : '';
  }
  // composição dos adubos: % e unidades fertilizantes da quantidade, por ha e por 100 L
  const NUTR = [['n', 'N'], ['p2o5', 'P₂O₅'], ['k2o', 'K₂O'], ['cao', 'CaO'], ['mgo', 'MgO'], ['so3', 'SO₃'], ['b', 'B'], ['fe', 'Fe'], ['zn', 'Zn'], ['mn', 'Mn'], ['cu', 'Cu'], ['mo', 'Mo'], ['mat_org', 'Mat. org.']];
  function composicao(P, row, cx) {
    const cols = NUTR.filter(([k]) => N(P[k]) > 0); if (!cols.length && !P.dose_rec && !P.conc_rec) return '';
    const st = C.stock(AG.S())[P.id], un = P.unidade || '';
    const q = N(row.querySelector('.lp-q').value), d = N(row.querySelector('.lp-dose').value), c = N(row.querySelector('.lp-conc').value);
    const lin = (rot, v, u2) => '<tr><td data-l=""><b>' + esc(rot) + '</b><br>' + esc(nf(v) + ' ' + u2) + '</td>' + cols.map(([k]) => '<td class="n">' + (v ? esc(nf((v * N(P[k])) / 100, 4)) : '') + '</td>').join('') + '<td></td><td></td></tr>';
    return '<div class="scroll"><table class="lp-t stack"><thead><tr><th>Em stock · ' + esc(P.titular || '') + '</th>' + cols.map(([, n]) => '<th>' + n + '</th>').join('') + '<th>Dose recom.</th><th>Concent. recom.</th></tr></thead><tbody>'
      + '<tr><td>' + esc(nf(st ? st.stock : 0) + ' ' + un) + '</td>' + cols.map(([k]) => '<td class="n">' + esc(nf(N(P[k]), 3)) + '</td>').join('') + '<td>' + esc(P.dose_rec || '-') + '</td><td>' + esc(P.conc_rec || '-') + '</td></tr>'
      + (q ? lin('Quantidade', q, un) : '') + (d ? lin('Dosagem', d, un + '/ha') : '') + (c ? lin('Concentração', c, un + '/100 L') : '')
      + '</tbody></table></div><p class="mut" style="margin:4px 0 0">Composição em % e unidades fertilizantes (' + esc(un) + ') que a aplicação fornece.</p>';
  }

  // campos da composição dos adubos na ficha do produto
  (function () {
    const f = AG.SCH.prod && AG.SCH.prod.f; if (!f || f.some((x) => x[0] === 'cao')) return;
    const i = f.findIndex((x) => x[0] === 'k2o');
    f.splice(i + 1, 0, ['cao', 'CaO (%)', 'number'], ['mgo', 'MgO (%)', 'number'], ['so3', 'SO₃ (%)', 'number'], ['b', 'B (%)', 'number'], ['fe', 'Fe (%)', 'number'], ['zn', 'Zn (%)', 'number'], ['mn', 'Mn (%)', 'number'], ['cu', 'Cu (%)', 'number'], ['mo', 'Mo (%)', 'number'], ['mat_org', 'Matéria orgânica (%)', 'number'], ['dose_rec', 'Dose recomendada (ex.: 1 - 4 kg/ha)'], ['conc_rec', 'Concentração recomendada (ex.: 0,15 - 0,25 L/100L)']);
  })();

  // ---------- eventos ----------
  const rowN = (n) => document.querySelector('#lprods .lp[data-n="' + n + '"]');
  AG.ACTS['lp-set'] = (b, ev) => {
    if (ev) ev.preventDefault();
    const row = rowN(b.dataset.r); if (!row) return;
    const v = b.dataset.v, c = b.dataset.c;
    if (c === 'mot') { row.querySelector('.lp-mot').value = v; const tr = b.closest('tr'); if (tr) row.dataset.uso = tr.dataset.u; info(row); disparar(); return; }
    if (c === 'calda') { const fm = $('#fatv'); const ch = fm && fm.querySelector('[name="calda_ha"]'); if (ch) { ch.value = v; caldaDeHa(); } return; }
    const tr = b.closest('tr'); if (tr && tr.dataset.u) row.dataset.uso = tr.dataset.u;
    const el = row.querySelector(c === 'dose' ? '.lp-dose' : '.lp-conc'); el.disabled = false; el.value = v;
    recalc(row, c); info(row); disparar();
  };
  AG.ACTS['lp-uso'] = (b) => { const row = rowN(b.dataset.r); if (!row) return; row.dataset.uso = b.dataset.u; info(row); };
  AG.ON.input.push((e) => {
    const row = e.closest && e.closest('#lprods .lp');
    if (row) {
      if (e.classList.contains('lp-busca')) { const id = OPC && OPC.mapa.get(e.value); if (id && id !== row.querySelector('.lp-p').value) setProd(row, id); return true; }
      if (e.classList.contains('lp-q')) recalc(row, 'q');
      else if (e.classList.contains('lp-dose')) recalc(row, 'dose');
      else if (e.classList.contains('lp-conc')) recalc(row, 'conc');
      else if (e.classList.contains('lp-mot')) { const cx = ctx(); const R = usosPara(prodDe(row.querySelector('.lp-p').value), cx); if (R && R.lista.length) { autoUso(row, R.lista); info(row); } }
      if (e.classList.contains('lp-q') || e.classList.contains('lp-dose') || e.classList.contains('lp-conc')) { const P = prodDe(row.querySelector('.lp-p').value); if (P && (P.tipo === 'Fertilizante' || N(P.n))) info(row); }
      return false;
    }
    if (e.closest && e.closest('#fatv')) {
      if (e.name === 'calda_ha') caldaDeHa();
      else if (e.name === 'calda') { const cx = ctx(); const ch = cx.fm.querySelector('[name="calda_ha"]'); if (ch) ch.value = cx.area > 0 && cx.calda ? r4(cx.calda / cx.area) : ''; recalcTodas(); }
      else if (e.name === 'area_trab') { pctArea(); caldaDeHa(true); recalcTodas(); }
    }
    return false;
  });
  AG.ON.change.push((e) => {
    const row = e.closest && e.closest('#lprods .lp');
    if (row && e.classList.contains('lp-busca')) {
      const id = OPC && OPC.mapa.get(e.value);
      if (id) { if (id !== row.querySelector('.lp-p').value) setProd(row, id); }
      else if (e.value.trim()) { const t = SF.norm(e.value); let achou = null; if (OPC) for (const [txt, v] of OPC.mapa) if (SF.norm(txt).startsWith(t)) { achou = [txt, v]; break; } if (achou) { e.value = achou[0]; setProd(row, achou[1]); } else toast('Produto não encontrado: escolha um da lista.'); }
      return true;
    }
    return false;
  });
  function caldaDeHa(soSeTem) {
    const cx = ctx(); if (!cx) return;
    const ch = cx.fm.querySelector('[name="calda_ha"]'), ct = cx.fm.querySelector('[name="calda"]'); if (!ch || !ct) return;
    if (ch.value === '') { if (!soSeTem) recalcTodas(); return; }
    if (cx.area > 0) ct.value = r4(N(ch.value) * cx.area);
    recalcTodas();
  }
  function pctArea() {
    const cx = ctx(); if (!cx) return; const s = document.getElementById('lp-pct'); if (!s) return;
    const at = cx.fm.querySelector('[name="area_trab"]');
    s.textContent = cx.areaSubs > 0 ? (at && at.value !== '' ? nf((N(at.value) / cx.areaSubs) * 100, 1) + ' % de ' + nf(cx.areaSubs) + ' ha' : 'vazio = ' + nf(cx.areaSubs) + ' ha (100 %)') : '';
  }

  // O cálculo do formulário corre a cada alteração: aproveita-se para acompanhar subparcelas e área.
  let ultimo = '';
  const avBase = AG.avisosAtv;
  AG.avisosAtv = (o, area) => {
    const sig = (o.subs || []).join(',') + '|' + area;
    if (sig !== ultimo) {
      const antes = ultimo.split('|')[0]; ultimo = sig;
      setTimeout(() => {
        pctArea(); caldaDeHa(true);
        if (antes !== (o.subs || []).join(',')) document.querySelectorAll('#lprods .lp').forEach((r) => { r.dataset.uso = r.dataset.uso || ''; info(r); });
        recalcTodas();
      }, 0);
    }
    return avBase ? avBase(o, area) : { w: [], txt: '' };
  };

  // Antes de gravar: os produtos escolhidos do SIFITO passam a fazer parte dos seus produtos.
  AG.antesGravarAtv = async (o) => {
    for (const l of o.prods || []) {
      if (!String(l.p).startsWith('sif:')) continue;
      if (SIF().estado !== 'pronto' && AG.sifCarregar) await AG.sifCarregar();
      const id = AG.sifAdicionar ? await AG.sifAdicionar(l.p.slice(4), true) : null;
      if (!id) throw new Error('não encontrei ' + l.p.slice(4) + ' no catálogo SIFITO');
      l.p = id;
    }
    ultimo = ''; OPC = null;
  };

  // ---------- meteorologia do momento da aplicação (botão «Usar meteo» ----------
  AG.ACTS['atv-meteo'] = async (b) => {
    const fm = $('#fatv'); if (!fm) return;
    const c = cfg(), m = AG.meteo && AG.meteo();
    const lat = N(c.lat) || (m && N(m.lat)), lon = N(c.lon) || (m && N(m.lon));
    if (!lat || !lon) { toast('Defina a localização em Definições › Unidade de produção › Editar os dados da unidade para usar a meteorologia.'); return; }
    const data = (fm.querySelector('[name="data"]') || {}).value || hoje();
    const hora = ((fm.querySelector('[name="hora_ini"]') || {}).value || '10:00').slice(0, 2);
    const dias = Math.round((Date.parse(hoje()) - Date.parse(data)) / 864e5);
    const vars = 'temperature_2m,relative_humidity_2m,wind_speed_10m,cloud_cover';
    const url = dias > 85
      ? 'https://archive-api.open-meteo.com/v1/archive?latitude=' + lat + '&longitude=' + lon + '&start_date=' + data + '&end_date=' + data + '&hourly=' + vars + '&timezone=auto'
      : 'https://api.open-meteo.com/v1/forecast?latitude=' + lat + '&longitude=' + lon + '&hourly=' + vars + '&past_days=92&forecast_days=7&timezone=auto';
    b.disabled = true;
    try {
      const j = await (await fetch(url)).json(); const H = j.hourly || {};
      const i = (H.time || []).indexOf(data + 'T' + hora + ':00'); if (i < 0) throw new Error('sem dados para ' + data);
      const set = (n, v) => { const e = fm.querySelector('[name="' + n + '"]'); if (e && v != null) e.value = typeof v === 'number' ? Math.round(v * 10) / 10 : v; };
      set('temp', H.temperature_2m[i]); set('hum', H.relative_humidity_2m[i]); set('vento', H.wind_speed_10m[i]);
      const cc = H.cloud_cover ? H.cloud_cover[i] : null;
      if (cc != null) set('nebulosidade', cc < 20 ? 'Céu limpo' : cc < 50 ? 'Pouco nublado' : cc < 85 ? 'Nublado' : 'Céu muito nublado');
      disparar(); toast('Meteorologia de ' + dataPt(data) + ' às ' + hora + 'h (Open-Meteo).');
    } catch (e) { toast('Não consegui obter a meteorologia: ' + (e.message || e)); }
    b.disabled = false;
  };
  // campos extra no formulário (área trabalhada e calda por hectare)
  const extraBase = AGDR.extraAtv;
  AGDR.extraAtv = (a) => {
    OPC = null; ultimo = '';
    if (['pulverizacao', 'fertilizacao', 'biologico', 'rega', 'plano_fert', 'tanque'].includes(a.tipo)) prepararLista(a.tipo);
    let h = '';
    if (a.tipo !== 'analise') h += '<label>Área trabalhada (ha)<input name="area_trab" type="number" step="any" min="0" value="' + esc(a.area_trab == null ? '' : a.area_trab) + '"><span class="mut" id="lp-pct" style="font-size:12px"></span></label>';
    if (a.tipo === 'pulverizacao') h += '<label>Volume de calda por ha (L/ha)<input name="calda_ha" type="number" step="any" min="0" value="' + esc(a.calda_ha == null ? '' : a.calda_ha) + '"></label>'
      + '<div class="full"><button type="button" class="b s" data-act="atv-meteo">Usar meteo (temperatura, humidade, vento e nebulosidade da hora de início)</button></div>';
    return h + (extraBase ? extraBase(a) : '');
  };
})(typeof C !== 'undefined' ? C : null);
