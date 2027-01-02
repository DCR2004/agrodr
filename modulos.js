// AgroGestor — módulos: catálogo SIFITO, relatórios PDF/Excel, rega, fitossanidade, entidades e base de dados.
(function () {
  const AG = window.AG; if (!AG) return;
  const { esc, $, L, S, cfg, hoje, gravar, toast, RENDER, VIEWS, SCH, fmt0, fmt1, fmt2, fmt3, eur, kpi, vazio, ls, N } = AG;
  const render = () => AG.render();
  const CONF = window.AG_CONFIG || {};

  // ---------- menu ----------
  const meter = (depois, novas) => { const i = VIEWS.findIndex((v) => v[0] === depois); VIEWS.splice(i + 1, 0, ...novas); };
  meter('clima', [['fitossanidade', 'Fitossanidade'], ['rega', 'Rega']]);
  meter('stock', [['sifito', 'Catálogo SIFITO']]);
  meter('recursos', [['entidades', 'Clientes e fornecedores']]);
  const iD = VIEWS.findIndex((v) => v[0] === 'dados'); VIEWS.splice(iD, 1, ['relatorios', 'Relatórios PDF e Excel'], ['dados', 'Importar e cópias']);

  // ---------- catálogo SIFITO ----------
  const SIF = { meta: null, produtos: null, culturas: null, idx: null, usos: {}, erro: '', estado: 'por carregar', q: ls.get('sif_q') || '', cult: ls.get('sif_cult') || '', func: '', validos: true, sel: '', pag: 0, dataEst: '', estF: '' };
  AG.SIF = SIF;
  const sifBase = () => { const c = cfg(); if (c.sifito_url) return String(c.sifito_url).replace(/\/?$/, '/'); if (CONF.sifito_url) return CONF.sifito_url; if (/^https?:$/.test(location.protocol) && !AG.CLAUDE) return new URL('dados/sifito/', location.href).href; return 'https://dcr2004.github.io/agrodr/dados/sifito/'; };
  let sifVisto = 0; // quando foi lida a última vez a data do catálogo
  // renovar: troca o catálogo por um mais recente sem o esconder enquanto lê (e fica o antigo se a leitura falhar)
  async function sifCarregar(renovar) {
    const troca = renovar === true && SIF.estado === 'pronto';
    if (SIF.estado === 'a carregar' || (SIF.estado === 'pronto' && !troca)) return;
    if (!troca) SIF.estado = 'a carregar';
    try {
      const b = sifBase(); const get = async (f) => { const r = await fetch(b + f, { cache: 'no-cache' }); if (!r.ok) throw new Error(r.status === 404 ? 'o catálogo ainda não foi descarregado' : 'erro ' + r.status); return r.json(); };
      const [meta, produtos, culturas] = await Promise.all([get('meta.json'), get('produtos.json'), get('culturas.json')]);
      // o catálogo só tem produtos autorizados em Portugal; noutro país fica só a lista de culturas
      if (!INTL.eDe('PT')) { produtos.length = 0; culturas.produtos = culturas.nomes.map(() => []); }
      Object.assign(SIF, { meta, produtos, culturas, estado: 'pronto', erro: '', usos: {} }); sifVisto = Date.now();
      SIF.idx = new Map(produtos.map((p) => [p.k, p]));
      SIF.porCult = new Map(culturas.nomes.map((n, i) => [n, new Set(culturas.produtos[i])]));
      let dl = document.getElementById('sifito-culturas'); if (!dl) { dl = document.createElement('datalist'); dl.id = 'sifito-culturas'; document.body.appendChild(dl); }
      dl.innerHTML = culturas.nomes.map((n) => '<option value="' + esc(n) + '">').join('');
    } catch (e) { if (troca) return; SIF.estado = 'erro'; SIF.erro = e.message || 'sem ligação'; }
    render();
  }
  AG.sifPais = () => { if (SIF.estado === 'pronto') { SIF.estado = 'por carregar'; sifCarregar(); } }; // a unidade mudou de país
  // Data do catálogo publicado. O catálogo é verificado todos os dias às 00:00: se a página ficar aberta de um dia para o outro,
  // passa a usar a lista nova sozinha (no máximo uma leitura a cada 20 minutos).
  async function sifMeta() {
    if (SIF.meta && Date.now() - sifVisto < 20 * 60000) return SIF.meta;
    let m; try { const r = await fetch(sifBase() + 'meta.json', { cache: 'no-cache' }); if (!r.ok) throw new Error('erro ' + r.status); m = await r.json(); } catch (e) { if (SIF.meta) return SIF.meta; throw e; }
    sifVisto = Date.now();
    if (SIF.estado === 'pronto' && SIF.meta && m.atualizado !== SIF.meta.atualizado) await sifCarregar(true); else SIF.meta = m;
    return SIF.meta;
  }
  setInterval(() => { if (!document.hidden && SIF.estado === 'pronto') sifMeta().catch(() => {}); }, 10 * 60000);
  // «atualizado a 21/12/2026 · verificado a 27/12/2026 às 00:05», com aviso se a verificação diária falhar há mais de 2 dias
  const sifDatas = (m) => {
    const d = (x) => INTL.data(INTL.local(x).data), v = m.verificado || m.atualizado;
    return 'última alteração a ' + d(m.atualizado) + ' · verificado a ' + d(v) + ' às ' + INTL.hora(INTL.local(v).hora) + (Date.now() - new Date(v) > 2.5 * 864e5 ? ' (a verificação diária está atrasada)' : '');
  };
  async function sifUsos(k) {
    if (SIF.usos[k]) return SIF.usos[k];
    const r = await fetch(sifBase() + 'u/' + k.replace(/[^A-Za-z0-9_-]/g, '_') + '.json', { cache: 'no-cache' });
    if (!r.ok) throw new Error('erro ' + r.status);
    const f = await r.json(); SIF.usos[k] = { info: f.info || {}, usos: SF.expandir(f) };
    return SIF.usos[k];
  }
  const nomesCult = () => (SIF.culturas ? SIF.culturas.nomes : []);
  const cultSub = (s) => SF.culturaSifito(s, nomesCult());
  const cultExp = () => [...new Set(L('sub').map(cultSub).filter(Boolean))].sort();
  const valido = (p, h) => !p.lu || p.lu >= h;
  const unProd = (us) => { const c = {}; us.forEach((u) => { const d = SF.dose(u.dose) || SF.dose(u.concentracao); if (d) { const x = /^m?l$/i.test(d.un) ? 'L' : /^k?g$/i.test(d.un) ? 'kg' : d.un; c[x] = (c[x] || 0) + 1; } }); return Object.entries(c).sort((a, b) => b[1] - a[1]).map((x) => x[0])[0] || 'L'; };

  async function sifAdicionar(k, silencioso, unidade) {
    const p = SIF.idx && SIF.idx.get(k); if (!p) return;
    let U; try { U = await sifUsos(k); } catch (e) { toast('Não consegui ler os usos de ' + p.n + '.'); return; }
    const cs = cultExp().flatMap(SF.compat).map(SF.norm);
    const rel = U.usos.filter((u) => cs.includes(SF.norm(u.cultura))); const base = rel.length ? rel : U.usos;
    const un = unProd(base);
    const ex = L('prod').find((x) => x.sifito_k === k) || {}, uni = ex.unidade || unidade || un, em = SIF.meta ? SIF.meta.atualizado.slice(0, 10) : '';
    const lim = SF.fichaLimites(U.usos, window.LIM ? LIM.chaves(L('sub'), nomesCult()) : [], uni, hoje(), em);
    if (p.lu) lim.lu = p.lu;
    const o = { ...ex, nome: ex.nome || p.n, tipo: 'Fitossanitário', unidade: uni, substancia: p.sa, num_aut: p.t + ' ' + p.num, titular: p.tit, formulacao: [p.f, p.teor].filter(Boolean).join(' · '), func: p.func || '', validade_aut: p.lu, is_dias: lim.f.is, dose_max_ha: lim.f.ha, max_apl: lim.f.n, lim, sifito_k: k, sifito_em: em };
    const id = await gravar('prod', o);
    if (!silencioso) toast((ex.id ? 'Ficha de ' : '') + p.n + (ex.id ? ' atualizada com o SIFITO.' : ' adicionado aos seus produtos, com IS, dose máxima e n.º de aplicações das suas culturas.'));
    return id;
  }
  // Usados pelo formulário de pulverização (agrodr-prod.js).
  Object.assign(AG, { sifAdicionar, sifUsos, sifCarregar, sifMeta, sifDatas, sifBase, sifUnidade: unProd, cultSub: (s) => cultSub(s) });

  // Filtros do catálogo: os mesmos do programa de referência (catálogo, subtipo, fabricante, uso, cultura, onde usar, causa,
  // intervalo de segurança, substância ativa, pesquisa, datas-limite de utilização e de venda, usos menores, produtos em stock).
  const SFIL = { fab: '', sa: '', uso: '', local: '', alvo: '', isOp: '<', isV: '', luOp: '>=', luD: '', lcOp: '>=', lcD: '', um: false, stock: false, por: 10, aberto: ls.get('sif_fil_aberto') !== false };
  AG.SFIL = SFIL;
  const sifAlvos = () => { if (SIF.alvos || SIF.alvosA) return; SIF.alvosA = fetch(sifBase() + 'alvos.json', { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : [])).then((a) => { SIF.alvos = a; SIF.inim = null; render(); }, () => { SIF.alvos = []; }); };
  const sifInim = () => { if (SIF.inim || SIF.inimA) return; SIF.inimA = fetch(sifBase() + 'inimigos.json', { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : [])).then((a) => { SIF.inim = a; render(); }, () => { SIF.inim = []; }); };
  const subst = (p) => String(p.sa || '').split(/\s*\+\s*|;\s*/).map((x) => x.trim()).filter(Boolean);
  const teores = (p) => { const s = subst(p), t = String(p.teor || '').split(/\s*\+\s*|;\s*/); return s.map((x, i) => [x, t[i] || '']); };
  const cmp = (op, a, b) => (op === '<' ? a < b : op === '>' ? a > b : op === '<=' ? a <= b : op === '>=' ? a >= b : a === b);
  const dmy = (d) => (d ? INTL.data(String(d)) : '');
  const optL = (id, lst, v, todos) => '<select id="' + id + '"><option value="">' + (todos || 'Todos') + '</option>' + lst.map((x) => { const [k, t] = Array.isArray(x) ? x : [x, x]; return '<option value="' + esc(k) + '"' + (String(v) === String(k) ? ' selected' : '') + '>' + esc(t) + '</option>'; }).join('') + '</select>';
  RENDER.sifito = () => {
    if (SIF.estado === 'por carregar') sifCarregar();
    const h = hoje();
    const ctl = '<a class="b" href="https://sifito.dgav.pt/divulgacao/produtos" target="_blank" rel="noopener" style="display:inline-flex;align-items:center">Abrir o SIFITO</a>';
    if (SIF.estado !== 'pronto') return { t: 'Catálogo SIFITO', s: 'Produtos fitofarmacêuticos autorizados em Portugal (DGAV)', ctl, h: '<div class="card">' + (SIF.estado === 'erro' ? '<p class="neg">Não foi possível ler o catálogo: ' + esc(SIF.erro) + '.</p><p class="mut">' + (AG.eAdmin && AG.eAdmin() ? 'O catálogo é descarregado do SIFITO todas as semanas por uma tarefa automática e publicado com a aplicação. Se acabou de instalar, aguarde a primeira atualização.' : 'O catálogo da DGAV é atualizado todas as semanas. Peça ao administrador para atualizar o catálogo.') + '</p><button class="b" data-act="sif-tentar">Tentar outra vez</button>' : '<p class="mut">A carregar o catálogo da DGAV…</p>') + '</div>' };
    if (SFIL.alvo) sifAlvos();
    if (SFIL.aberto) sifInim();
    const cults = cultExp();
    let lista = SIF.produtos;
    const dE = SIF.dataEst || h;
    if (SIF.estF) lista = lista.filter((p) => SF.estado(p, dE).c === SIF.estF);
    if (SIF.cult) { const ks = new Set(SF.compat(SIF.cult).flatMap((c) => [...(SIF.porCult.get(c) || [])])); lista = lista.filter((p) => ks.has(p.k)); }
    if (SIF.func) lista = lista.filter((p) => SF.norm(p.func) === SF.norm(SIF.func) || (SIF.func.length < 14 && SF.norm(p.func).includes(SF.norm(SIF.func))));
    if (SFIL.fab) lista = lista.filter((p) => p.tit === SFIL.fab);
    if (SFIL.sa) lista = lista.filter((p) => subst(p).includes(SFIL.sa));
    if (SFIL.uso === 'mpb') lista = lista.filter((p) => p.mpb); else if (SFIL.uso === 'br') lista = lista.filter((p) => p.br); else if (SFIL.uso === 'cs') lista = lista.filter((p) => p.cs);
    if (SFIL.local) lista = lista.filter((p) => String(p.al || '').includes(SFIL.local));
    if (SFIL.alvo && SIF.alvos && SIF.inim) { const i = SIF.inim.indexOf(SFIL.alvo), ks = new Set(i >= 0 ? SIF.alvos[i] || [] : []); lista = lista.filter((p) => ks.has(p.k)); }
    if (SFIL.isV !== '') lista = lista.filter((p) => p.ism != null && cmp(SFIL.isOp, N(p.ism), N(SFIL.isV)));
    if (SFIL.luD) lista = lista.filter((p) => { const u = SF.limites(p).uso; return u && cmp(SFIL.luOp, u, SFIL.luD); });
    if (SFIL.lcD) lista = lista.filter((p) => { const u = SF.limites(p).venda; return u && cmp(SFIL.lcOp, u, SFIL.lcD); });
    if (SFIL.um) lista = lista.filter((p) => p.um);
    const meus = new Map(L('prod').filter((x) => x.sifito_k).map((x) => [x.sifito_k, x]));
    if (SFIL.stock) { const st = typeof C !== 'undefined' ? C.stock(AG.S()) : {}; lista = lista.filter((p) => { const m = meus.get(p.k); const r = m && st[m.id]; return r && r.ent - r.sai > 0; }); }
    if (SIF.q) { const q = SF.norm(SIF.q); lista = lista.filter((p) => SF.norm(p.n + ' ' + p.sa + ' ' + p.num + ' ' + p.t + p.num + ' ' + p.tit).includes(q)); }
    const POR = SFIL.por || 10, pag = Math.min(SIF.pag, Math.max(0, Math.ceil(lista.length / POR) - 1));
    const vis = lista.slice(pag * POR, pag * POR + POR);
    // com cultura escolhida, os usos (alvo, IS, dose, concentração, restrições) aparecem em cada produto, como no programa de referência
    const cs = SIF.cult ? SF.compat(SIF.cult).map(SF.norm) : null;
    if (cs) { const falta = vis.filter((p) => !SIF.usos[p.k]); if (falta.length && !SIF.aCarregar) { SIF.aCarregar = Promise.all(falta.map((p) => sifUsos(p.k).catch(() => null))).then(() => { SIF.aCarregar = null; render(); }); } }
    const usosCel = (p) => {
      if (!cs) return '<td colspan="5" class="sif-sel"><i>Selecione a cultura nos filtros para ver alvos, IS, doses e restrições</i></td>';
      const U = SIF.usos[p.k]; if (!U) return '<td colspan="5" class="mut">A carregar…</td>';
      let us = U.usos.filter((u) => cs.includes(SF.norm(u.cultura))); if (SFIL.alvo) us = us.filter((u) => u.inimigo === SFIL.alvo); if (SFIL.local) us = us.filter((u) => u.local.includes({ A: 'ar livre', P: 'protegido', I: 'interior' }[SFIL.local]));
      if (!us.length) return '<td colspan="5" class="mut">Sem usos com estes filtros</td>';
      const ver = us.slice(0, 4);
      return '<td colspan="5" class="sif-usos">' + ver.map((u) => '<div class="sif-uso"><div class="su-a"><b>' + esc(u.inimigo || '—') + '</b>' + (u.inimigo_cient ? '<i>' + esc(u.inimigo_cient) + '</i>' : '') + (u.cultura && SF.norm(u.cultura) !== SF.norm(SIF.cult) ? '<span class="tag">' + esc(u.cultura) + '</span>' : '') + '</div><div class="su-n"><span>IS</span><b>' + esc(u.is_dias !== '' ? u.is_dias + ' d' : (u.is_ir || '—')) + '</b></div><div class="su-n"><span>Dose</span><b>' + esc(String(u.dose || '—').replace(/^-\s*/, 'até ')) + '</b></div><div class="su-n"><span>Concentração</span><b>' + esc(String(u.concentracao || '—').replace(/^-\s*/, 'até ')) + '</b></div><div class="su-r">' + [u.max_aplic ? 'Máx. aplicações / intervalo: ' + u.max_aplic : '', u.calda ? 'Calda: ' + u.calda : '', u.local ? u.local.charAt(0).toUpperCase() + u.local.slice(1) : '', u.uso_menor ? 'Uso menor' : '', u.tecnica, u.epoca, u.condicoes, u.lim_util ? 'Usar até ' + dmy(u.lim_util) : ''].filter(Boolean).map((x) => '<span>' + esc(x) + '</span>').join('') + '</div></div>').join('') + (us.length > ver.length ? '<button class="b s" data-act="sif-ver" data-k="' + esc(p.k) + '">Ver os ' + us.length + ' usos</button>' : '') + '</td>';
    };
    const nAtivos = [SIF.cult, SIF.func, SFIL.fab, SFIL.sa, SFIL.uso, SFIL.local, SFIL.alvo, SFIL.isV, SFIL.luD, SFIL.lcD, SFIL.um, SFIL.stock, SIF.estF, SIF.dataEst].filter((x) => x !== '' && x !== false && x != null).length;
    const funcs = [...new Set(SIF.produtos.map((p) => p.func).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pt'));
    const fabs = [...new Set(SIF.produtos.map((p) => p.tit).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pt'));
    const sas = [...new Set(SIF.produtos.flatMap(subst))].sort((a, b) => a.localeCompare(b, 'pt'));
    const filtros = '<div class="sif-fil"' + (SFIL.aberto ? '' : ' hidden') + '>'
      + '<label class="lbl">Cultura<input id="sif-cult" list="sifito-culturas" value="' + esc(SIF.cult) + '" placeholder="Todas"></label>'
      + '<label class="lbl">Subtipo de produto' + optL('sif-func', funcs, SIF.func) + '</label>'
      + '<label class="lbl">Fabricante / titular' + optL('sif-fab', fabs, SFIL.fab) + '</label>'
      + '<label class="lbl">Uso' + optL('sif-uso', [['mpb', 'Agricultura biológica (MPB)'], ['br', 'Baixo risco'], ['cs', 'Candidato a substituição']], SFIL.uso) + '</label>'
      + '<label class="lbl">Onde usar' + optL('sif-local', [['A', 'Ar livre'], ['P', 'Estufa / protegido'], ['I', 'Interior']], SFIL.local) + '</label>'
      + '<label class="lbl">Causa (praga, doença ou infestante)<input id="sif-alvo" list="sifito-alvos" value="' + esc(SFIL.alvo) + '" placeholder="Todas"></label>'
      + '<label class="lbl">Substância ativa' + optL('sif-sa', sas, SFIL.sa, 'Todas') + '</label>'
      + '<div class="lbl">Intervalo de segurança (dias)<div class="sif-op"><select id="sif-isop">' + [['<', 'Menor que'], ['>', 'Maior que'], ['=', 'Igual a']].map(([k, t]) => '<option value="' + esc(k) + '"' + (SFIL.isOp === k ? ' selected' : '') + '>' + t + '</option>').join('') + '</select><input id="sif-isv" type="number" min="0" value="' + esc(SFIL.isV) + '" placeholder="dias"></div></div>'
      + '<div class="lbl">Data-limite para utilização<div class="sif-op"><select id="sif-luop"><option value=">="' + (SFIL.luOp === '>=' ? ' selected' : '') + '>A partir de</option><option value="<"' + (SFIL.luOp === '<' ? ' selected' : '') + '>Antes de</option></select><input id="sif-lud" type="date" value="' + esc(SFIL.luD) + '"></div></div>'
      + '<div class="lbl">Data-limite para comercialização<div class="sif-op"><select id="sif-lcop"><option value=">="' + (SFIL.lcOp === '>=' ? ' selected' : '') + '>A partir de</option><option value="<"' + (SFIL.lcOp === '<' ? ' selected' : '') + '>Antes de</option></select><input id="sif-lcd" type="date" value="' + esc(SFIL.lcD) + '"></div></div>'
      + '<label class="lbl">Situação na data<input id="sif-data" type="date" value="' + esc(SIF.dataEst) + '"></label>'
      + '<label class="lbl">Situação<select id="sif-est"><option value="">Todas</option>' + SF.ESTADOS.map(([k, t]) => '<option value="' + k + '"' + (SIF.estF === k ? ' selected' : '') + '>' + esc(t) + '</option>').join('') + '</select></label>'
      + '<div class="sif-chk"><label class="ck"><input type="checkbox" class="tog" id="sif-um"' + (SFIL.um ? ' checked' : '') + '> Usos menores</label><label class="ck"><input type="checkbox" class="tog" id="sif-stock"' + (SFIL.stock ? ' checked' : '') + '> Produtos em stock</label>' + (nAtivos ? '<button class="b s" data-act="sif-limpar">Limpar filtros</button>' : '') + '</div>'
      + (SIF.inim ? '<datalist id="sifito-alvos">' + SIF.inim.filter((x) => x && x !== '-').map((n) => '<option value="' + esc(n) + '">').join('') + '</datalist>' : '')
      + '</div>';
    const cnt = { autorizado: 0, escoamento: 0, proibido: 0 }; SIF.produtos.forEach((p) => { cnt[SF.estado(p, dE).c]++; });
    const linha = (p) => {
      const L0 = SF.limites(p), e = SF.estado(p, dE), cor = { autorizado: 'ok', escoamento: 'warn', proibido: 'bad' }[e.c];
      return '<tr class="reg-l"><td class="ac"><div class="kebab"><button class="b s ic" data-act="atv-menu" aria-label="Opções do produto" aria-haspopup="menu">⋮</button><div class="dropmenu" hidden role="menu"><button data-act="sif-ver" data-k="' + esc(p.k) + '">Ver todos os usos</button><button data-act="sif-add" data-k="' + esc(p.k) + '">' + (meus.has(p.k) ? 'Atualizar a ficha do produto' : 'Adicionar aos meus produtos') + '</button></div></div></td>'
        + '<td><b>' + esc(p.n) + '</b><div class="mut" style="font-size:12.5px">' + esc(p.tit) + '</div>' + (p.br ? '<span class="tag">baixo risco</span>' : '') + (p.mpb ? '<span class="tag">MPB</span>' : '') + (p.cs ? '<span class="tag">candidato a substituição</span>' : '') + (meus.has(p.k) ? '<span class="tag pos">nos seus produtos</span>' : '') + '<div class="sif-bts"><button class="b s" data-act="sif-ver" data-k="' + esc(p.k) + '">Usos</button><button class="b s p" data-act="sif-add" data-k="' + esc(p.k) + '">' + (meus.has(p.k) ? 'Atualizar ficha' : 'Abrir ficha') + '</button></div></td>'
        + '<td class="sif-av"><b>' + esc(p.t + ' ' + p.num) + '</b> <span class="sif-dot ' + cor + '" title="' + esc(e.t) + '"></span><div>Uso <b>' + esc(dmy(L0.uso)) + '</b></div><div>Venda <b>' + esc(dmy(L0.venda)) + '</b></div><span class="pill ' + cor + '">' + esc(e.t) + '</span></td>'
        + '<td><b>' + esc(p.func || '—') + '</b></td>'
        + '<td><b>' + esc(p.f || '') + '</b><div class="sif-sa">' + teores(p).map(([s, t]) => '<span class="tag">' + esc(s) + (t ? ': ' + esc(t) : '') + '</span>').join('') + '</div>' + (p.util ? '<div class="mut" style="font-size:12px">' + esc(p.util) + '</div>' : '') + '</td>'
        + usosCel(p) + '</tr>';
    };
    const det = SIF.sel ? detalhe(SIF.sel, h) : '';
    const totPag = Math.max(1, Math.ceil(lista.length / POR));
    const nav = '<div class="pag-nav"><label>Mostrar <select id="sif-por" aria-label="Produtos por página">' + [10, 25, 50, 100].map((n) => '<option' + (n === POR ? ' selected' : '') + '>' + n + '</option>').join('') + '</select> por página</label><span class="pag-bt"><button class="b s" data-act="sif-pag" data-v="' + (pag - 1) + '"' + (pag ? '' : ' disabled') + '>‹</button>' + (lista.length ? (pag * POR + 1) + '–' + Math.min(lista.length, pag * POR + POR) : '0') + ' de ' + fmt0.format(lista.length) + '<button class="b s" data-act="sif-pag" data-v="' + (pag + 1) + '"' + (pag + 1 < totPag ? '' : ' disabled') + '>›</button></span></div>';
    return {
      t: 'Catálogo SIFITO', s: fmt0.format(SIF.meta.produtos) + ' produtos e ' + fmt0.format(SIF.meta.usos) + ' usos autorizados na DGAV · ' + sifDatas(SIF.meta), ctl,
      h: det + '<div class="card sif-topo"><div class="sif-barra"><button class="b sif-fbt' + (SFIL.aberto ? ' on' : '') + '" data-act="sif-filtros" aria-expanded="' + SFIL.aberto + '" aria-label="Filtros">' + (AGDR.ICON ? AGDR.ICON('funil', 20) : '') + (nAtivos ? '<span class="sif-n">' + nAtivos + '</span>' : '') + '</button><input id="sif-q" type="search" value="' + esc(SIF.q) + '" placeholder="Pesquisar nome, substância, n.º de autorização ou titular" aria-label="Pesquisar"></div>'
        + filtros
        + (cults.length ? '<div class="chips" style="margin-top:10px"><span class="mut" style="font-size:13.5px">As suas culturas:</span>' + cults.map((c) => '<button class="chip ' + (SIF.cult === c ? 'on' : '') + '" data-act="sif-cult" data-v="' + esc(c) + '">' + esc(c) + '</button>').join('') + (SIF.cult ? '<button class="chip" data-act="sif-cult" data-v="">Todas</button>' : '') + '</div>' : '')
        + '<p class="mut" style="font-size:13px;margin:10px 0 0">A ' + esc(INTL.data(dE)) + ': <span class="pill ok">' + fmt0.format(cnt.autorizado) + ' autorizados</span> <span class="pill warn">' + fmt0.format(cnt.escoamento) + ' só para aplicar</span> <span class="pill bad">' + fmt0.format(cnt.proibido) + ' proibidos</span>. Venda permitida até à data-limite de comercialização; aplicação até à data-limite de utilização.</p></div>'
        + '<div class="card"><h2>' + fmt0.format(lista.length) + ' produtos' + (SIF.cult ? ' autorizados em ' + esc(SIF.cult) + (SF.compat(SIF.cult).length > 1 ? ' (inclui ' + esc(SF.compat(SIF.cult).slice(1).join(', ')) + ')' : '') : '') + '</h2><p class="mut" style="font-size:12.5px;margin-top:-4px">ⓘ A informação de cada produto desta lista não dispensa a consulta do rótulo e da ficha técnica.</p>'
        + (lista.length ? '<div class="scroll"><table class="stack sif-tab" data-sem-pag="1"><thead><tr><th style="width:1%"></th><th>Nome<div class="mut" style="font-weight:400">Fabricante</div></th><th>Autorização de venda<div class="mut" style="font-weight:400">Datas-limite</div></th><th>Subtipo</th><th>Formulação<div class="mut" style="font-weight:400">Substâncias ativas</div></th><th colspan="5">' + (SIF.cult ? 'Alvo · IS · Dose · Concentração · Restrições' : 'Cultura · Alvo · IS · Dose · Restrições') + '</th></tr></thead><tbody>'
          + vis.map(linha).join('') + '</tbody></table></div>' + nav
          : '<p class="mut">Nenhum produto com estes filtros.</p>') + '</div>'
        + '<p class="mut" style="font-size:13px">Fonte: ' + '<a href="https://sifito.dgav.pt/divulgacao/produtos" target="_blank" rel="noopener">SIFITO – Sistema de Gestão das Autorizações de Produtos Fitofarmacêuticos, DGAV</a>. Confirme sempre o rótulo do produto antes de aplicar.</p>',
    };
  };
  function detalhe(k, h) {
    const p = SIF.idx.get(k); if (!p) return '';
    const U = SIF.usos[k];
    if (!U) { sifUsos(k).then(render, () => { toast('Não consegui ler os usos.'); }); return '<div class="card"><p class="mut">A carregar os usos de ' + esc(p.n) + '…</p></div>'; }
    const cs = SIF.cult ? SF.compat(SIF.cult).map(SF.norm) : null;
    const us = cs ? U.usos.filter((u) => cs.includes(SF.norm(u.cultura))) : U.usos;
    const lin = us.slice(0, 400).map((u) => '<tr><td>' + esc(u.cultura) + '</td><td>' + esc(u.inimigo) + (u.inimigo_cient ? '<div class="mut" style="font-size:12px"><i>' + esc(u.inimigo_cient) + '</i></div>' : '') + '</td><td>' + esc([u.dose, u.concentracao].filter(Boolean).join(' · ')) + '</td><td>' + esc(u.calda) + '</td><td>' + esc(u.max_aplic) + '</td><td>' + esc(u.is_ir) + '</td><td style="min-width:220px">' + esc(u.epoca) + (u.condicoes ? '<div class="mut" style="font-size:12px">' + esc(u.condicoes) + '</div>' : '') + '</td><td>' + esc(u.local) + (u.uso_menor ? ' · uso menor' : '') + '</td></tr>').join('');
    return '<div class="card" id="sif-det"><div class="row" style="justify-content:space-between;align-items:flex-start"><div><h2 style="margin-bottom:4px">' + esc(p.n) + '</h2><div class="mut">' + esc([p.t + ' ' + p.num, p.sa + (p.teor ? ' ' + p.teor : ''), p.f, p.tit].filter(Boolean).join(' · ')) + '</div></div><div class="row"><button class="b p" data-act="sif-add" data-k="' + esc(k) + '">Adicionar aos meus produtos</button><button class="b" data-act="sif-fechar">Fechar</button></div></div>'
      + '<p style="margin:10px 0">' + esc(U.info.desc || '') + '</p><p class="mut" style="font-size:13px">Autorizado a ' + esc(INTL.data((U.info.aut || ''))) + ' · válido até ' + esc(INTL.data((p.val || ''))) + ' · venda até ' + esc(INTL.data((U.info.lc || ''))) + ' · utilização até ' + esc(INTL.data((p.lu || ''))) + (U.info.cl ? '<br>Classificação: ' + esc(U.info.cl) : '') + '</p>'
      + '<h3 style="margin:14px 0 6px">' + us.length + ' usos' + (SIF.cult ? ' em ' + esc(SIF.cult) : '') + (us.length > 400 ? ' (mostro 400)' : '') + '</h3>' + (us.length ? '<div class="scroll"><table class="stack"><thead><tr><th>Cultura</th><th>Inimigo</th><th>Dose / concentração</th><th>Calda</th><th>Máx. aplicações / intervalo</th><th>IS / IR</th><th>Época e condições</th><th>Local</th></tr></thead><tbody>' + lin + '</tbody></table></div>' : '<p class="mut">Sem usos nesta cultura.</p>') + '</div>';
  }
  Object.assign(AG.ACTS, {
    'sif-tentar': () => { SIF.estado = 'por carregar'; render(); },
    'sif-ver': (b) => { SIF.sel = b.dataset.k; render(); setTimeout(() => { const d = $('#sif-det'); if (d) d.scrollIntoView({ block: 'start' }); }, 50); },
    'sif-fechar': () => { SIF.sel = ''; render(); },
    'sif-add': async (b) => { await sifAdicionar(b.dataset.k); },
    'sif-cult': (b) => { SIF.cult = b.dataset.v; SIF.pag = 0; ls.set('sif_cult', SIF.cult); render(); },
    'sif-pag': (b) => { SIF.pag = Math.max(0, Number(b.dataset.v)); render(); window.scrollTo(0, 0); },
    'sif-filtros': () => { SFIL.aberto = !SFIL.aberto; ls.set('sif_fil_aberto', SFIL.aberto); render(); },
    'sif-limpar': () => { Object.assign(SFIL, { fab: '', sa: '', uso: '', local: '', alvo: '', isV: '', luD: '', lcD: '', um: false, stock: false }); Object.assign(SIF, { cult: '', func: '', estF: '', dataEst: '', pag: 0 }); ls.set('sif_cult', ''); render(); },
  });
  AG.ON.change.push((e) => {
    if (e.id === 'sif-func') { SIF.func = e.value; SIF.pag = 0; render(); return true; }
    const SK = { 'sif-fab': 'fab', 'sif-sa': 'sa', 'sif-uso': 'uso', 'sif-local': 'local', 'sif-isop': 'isOp', 'sif-isv': 'isV', 'sif-luop': 'luOp', 'sif-lud': 'luD', 'sif-lcop': 'lcOp', 'sif-lcd': 'lcD' };
    if (SK[e.id]) { SFIL[SK[e.id]] = e.value; SIF.pag = 0; render(); return true; }
    if (e.id === 'sif-alvo') { SFIL.alvo = e.value.trim(); SIF.pag = 0; render(); return true; }
    if (e.id === 'sif-um' || e.id === 'sif-stock') { SFIL[e.id === 'sif-um' ? 'um' : 'stock'] = e.checked; SIF.pag = 0; render(); return true; }
    if (e.id === 'sif-por') { SFIL.por = Number(e.value) || 10; SIF.pag = 0; render(); return true; }
    if (e.id === 'sif-data') { SIF.dataEst = e.value; SIF.pag = 0; render(); return true; }
    if (e.id === 'sif-est') { SIF.estF = e.value; SIF.pag = 0; render(); return true; }
    if (e.id === 'sif-cult') { SIF.cult = e.value.trim(); SIF.pag = 0; ls.set('sif_cult', SIF.cult); render(); return true; }
    if (e.name === 'setor' && e.closest && e.closest('#fatv')) { const st = AG.ST.data.setor.get(e.value); if (st) $('#subsel').querySelectorAll('input').forEach((x) => { x.checked = (st.subs || []).includes(x.value); }); return false; }
    return false;
  });
  AG.ON.input.push((e) => {
    if (e.id === 'sif-q') { SIF.q = e.value; SIF.pag = 0; ls.set('sif_q', SIF.q); clearTimeout(SIF.t); SIF.t = setTimeout(() => { const pos = e.selectionStart; render(); const n = $('#sif-q'); if (n) { n.focus(); n.setSelectionRange(pos, pos); } }, 250); return true; }
    return false;
  });

  // Verificação das aplicações no formulário da atividade (chamada pelo cálculo do formulário).
  AG.avisosAtv = (o, area) => {
    const w = []; let txt = '';
    if (!['pulverizacao', 'biologico', 'fertilizacao', 'rega'].includes(o.tipo) || !(o.prods || []).length) return { w, txt };
    if (SIF.estado === 'por carregar') sifCarregar();
    const h = hoje(), c = cfg(), ix = { sub: Object.fromEntries(L('sub').map((s) => [s.id, s])) };
    (o.prods || []).forEach((l) => {
      const p = AG.ST.data.prod.get(l.p) || (AG.prodVirtual && AG.prodVirtual(l.p)); if (!p) return;
      if (p.validade_aut && p.validade_aut < (o.data || h)) w.push(p.nome + ': a autorização de utilização terminou a ' + INTL.data(p.validade_aut) + '.');
      if (!p.sifito_k || SIF.estado !== 'pronto') return;
      const U = SIF.usos[p.sifito_k];
      if (!U) { sifUsos(p.sifito_k).then(() => { const f = $('#fatv'); if (f) f.dispatchEvent(new Event('input', { bubbles: true })); }, () => {}); return; }
      const porCult = {}; (o.subs || []).forEach((s) => { const cu = cultSub(ix.sub[s]); if (cu) (porCult[cu] = porCult[cu] || []).push(s); });
      Object.entries(porCult).forEach(([cu, subs]) => {
        const nAnt = Math.max(0, ...subs.map((s) => L('atv').filter((a) => a.id !== o.id && C.inCamp(a.data, C.camp(o.data || h, c), c) && (a.subs || []).includes(s) && (a.prods || []).some((x) => x.p === l.p)).length));
        const r = SF.verificar(U.usos, cu, { ha: area > 0 ? N(l.q) / area : 0, hl: N(o.calda) > 0 ? N(l.q) / (N(o.calda) / 100) : 0, un: p.unidade }, nAnt + 1, o.data || h, o.tipo === 'pulverizacao' ? (l.mot || o.alvo) : '');
        r.av.forEach((x) => w.push(p.nome + ' em ' + cu + ': ' + x));
        if (r.alvos.length) txt += '<br><span class="mut">' + esc(p.nome) + ' em ' + esc(cu) + ' (SIFITO): ' + esc(r.alvos.slice(0, 8).join(', ')) + (r.alvos.length > 8 ? '… (' + r.alvos.length + ' alvos)' : '') + (r.is && !C.isSubs(p, subs, ix) ? ' · IS ' + r.is + ' dias' : '') + '</span>';
      });
    });
    return { w, txt };
  };

  // Alertas extra: autorizações a terminar e produtos que saíram do SIFITO.
  const alertasBase = C.alertas;
  C.alertas = (Sx, c, h, m) => {
    const out = alertasBase(Sx, c, h, m);
    if ((c.auto || {}).sifito === false) return out;
    const st = C.stock(Sx);
    (Sx.prod || []).forEach((p) => {
      const temStock = st[p.id] && st[p.id].stock > 0.0001;
      if (p.validade_aut && temStock) {
        if (p.validade_aut < h) out.push({ n: 'erro', a: 'Fitossanidade', t: p.nome + ': a autorização de utilização terminou a ' + INTL.data(p.validade_aut) + ' e ainda tem ' + fmt3.format(st[p.id].stock) + ' ' + (p.unidade || '') + ' em stock. Entregue as sobras ao Valorfito.' });
        else if (p.validade_aut <= C.addDays(h, 120)) out.push({ n: 'aviso', a: 'Fitossanidade', t: p.nome + ': só pode ser utilizado até ' + INTL.data(p.validade_aut) + ' (SIFITO).', d: p.validade_aut });
      }
      if (p.sifito_k && SIF.estado === 'pronto') {
        const q = SIF.idx.get(p.sifito_k);
        if (!q) out.push({ n: 'aviso', a: 'Fitossanidade', t: p.nome + ' deixou de constar do catálogo SIFITO (autorização cancelada ou retirada?). Confirme antes de usar.' });
        else if (q.lu && q.lu !== p.validade_aut) out.push({ n: 'info', a: 'Fitossanidade', t: p.nome + ': o SIFITO indica utilização até ' + INTL.data(q.lu) + '. Atualize a ficha no Catálogo SIFITO.' });
      }
    });
    return out;
  };

  // ---------- relatórios ----------
  let OPC0 = {}; try { OPC0 = JSON.parse(ls.get('rel_opc') || '{}') || {}; } catch (e) { OPC0 = {}; }
  const REL_ST = { id: ls.get('rel_id') || 'rentabilidade', gerando: '', grupo: ls.get('rel_grupo') || '', opc: { loc: OPC0.loc || {}, reg: OPC0.reg || {}, sem: OPC0.sem || {}, semGraficos: !!OPC0.semGraficos, semKpis: !!OPC0.semKpis, semTotais: !!OPC0.semTotais, orientacao: OPC0.orientacao || '', locGerais: OPC0.locGerais || '' }, aberto: !!OPC0.aberto };
  const guardaOpc = () => ls.set('rel_opc', JSON.stringify({ ...REL_ST.opc, aberto: REL_ST.aberto }));
  // Relatórios de cada menu (o botão «Relatórios» no topo de cada página abre só os do seu menu).
  const GRUPOS = { inicio: ['rentabilidade', 'custos', 'colheitas', 'vendas', 'fruta'], rega: ['rega', 'parcelas'], fertilizacao: ['fertilizacao', 'analises', 'ndvi', 'observacoes'], fitossanidade: ['caderno', 'fitossanidade', 'registoue', 'conformidade', 'observacoes'], atividades: ['atividades', 'caderno', 'observacoes', 'colheitas'], custos: ['custos', 'rentabilidade', 'compras', 'vendas', 'fruta', 'embalagens', 'stock'], catalogos: ['stock', 'compras', 'caderno'], maodeobra: ['maodeobra', 'diario', 'tempos', 'maquinas'], definicoes: ['parcelas', 'stock', 'compras'], clima: ['fitossanidade', 'rega'] };
  const NOME_GRUPO = { inicio: 'Início', rega: 'Rega', fertilizacao: 'Fertilização', fitossanidade: 'Fitossanidade', atividades: 'Atividades de campo', custos: 'Custos', catalogos: 'Catálogos', maodeobra: 'Mão de obra', definicoes: 'Exploração', clima: 'Clima' };
  const secaoDe = (v) => { const M = (window.AGDR && window.AGDR.MENU) || []; const m = M.find((x) => x[2].includes(v)); return m ? m[0] : ''; };
  // todos os relatórios, agrupados pelo menu a que pertencem (Definições › Importar e cópias)
  const todosOpts = (id) => { const vistos = new Set(); const grp = Object.keys(NOME_GRUPO).map((gg) => { const ks = (GRUPOS[gg] || []).filter((k) => !vistos.has(k) && REL.LISTA.some((z) => z[0] === k)); ks.forEach((k) => vistos.add(k)); return ks.length ? '<optgroup label="' + esc(NOME_GRUPO[gg]) + '">' + ks.map((k) => '<option value="' + k + '"' + (k === id ? ' selected' : '') + '>' + esc(REL.LISTA.find((z) => z[0] === k)[1]) + '</option>').join('') + '</optgroup>' : ''; }).join('');
    const resto = REL.LISTA.filter((z) => !vistos.has(z[0])); return grp + (resto.length ? '<optgroup label="Outros">' + resto.map((x) => '<option value="' + x[0] + '"' + (x[0] === id ? ' selected' : '') + '>' + esc(x[1]) + '</option>').join('') + '</optgroup>' : ''); };
  AG.REL_GRUPOS = GRUPOS; AG.REL_NOMEG = NOME_GRUPO; AG.relSec = () => REL_ST.grupo || '';
  // Lista de relatórios de um menu, para a caixa «Relatório» da barra de ferramentas desse menu.
  AG.relCaixa = (g) => {
    const ids = GRUPOS[g] || []; if (!ids.length) return '';
    return '<div class="relpop" role="dialog" aria-label="Relatórios de ' + esc(NOME_GRUPO[g] || '') + '"><div class="t">Relatórios · ' + esc(NOME_GRUPO[g] || '') + '<small>' + esc(C.titulo(AG.campanhaAtual())) + '</small></div>'
      + ids.map((id) => { const r = REL.LISTA.find((x) => x[0] === id); if (!r) return ''; return '<div class="rl"><div><b>' + esc(r[1]) + '</b><small>' + esc(r[2]) + '</small></div><div class="bt">' + ['pdf', 'xlsx'].map((f) => '<button class="b s' + (f === 'pdf' ? ' p' : '') + '" data-act="rel-fich" data-id="' + id + '" data-f="' + f + '">' + (f === 'pdf' ? 'PDF' : 'Excel') + '</button>').join('') + '<button class="b s" data-act="rel-ver-g" data-id="' + id + '" data-g="' + g + '">Ver e filtrar</button></div></div>'; }).join('')
      + '</div>';
  };
  AG.relBotao = () => '';
  AG.relBotaoAntigo = (v) => { if (v === 'relatorios' || v === 'entrada') return ''; const g = secaoDe(v); return GRUPOS[g] ? ' <button class="b" data-act="rel-grupo" data-g="' + g + '" title="Relatórios de ' + esc(NOME_GRUPO[g] || '') + ' em PDF e Excel">' + (window.AGDR && AGDR.ICON ? AGDR.ICON('relatorios', 18, 'duo') : '') + 'Relatórios</button>' : ''; };
  // Registos: que tipos de registo e filtros fazem sentido em cada relatório.
  const REG_DIMS = { caderno: ['tipo', 'prod', 'sa', 'trab', 'maq'], registoue: ['tipo', 'prod', 'sa', 'trab', 'maq'], atividades: ['tipo', 'operacao', 'prod', 'trab', 'maq', 'estado'], observacoes: ['operacao', 'trab'], colheitas: ['operacao', 'trab'], fertilizacao: ['tipo', 'prod'], fitossanidade: ['tipo', 'prod', 'sa'], rega: ['tipo', 'operacao'], maodeobra: ['tipo', 'operacao', 'trab'], tempos: ['trab'], maquinas: ['tipo', 'operacao', 'maq'], custos: ['tipo', 'operacao'], rentabilidade: [] };
  const locTxt = (loc) => { const S0 = S(), parts = []; const nz = Object.fromEntries((S0.zona || []).map((z) => [z.id, z.nome])), ns = Object.fromEntries((S0.sub || []).map((x) => [x.id, x.nome]));
    if ((loc.parcela || []).length) parts.push('Parcelas: ' + loc.parcela.join(', ')); if ((loc.zona || []).length) parts.push('Zonas: ' + loc.zona.map((z) => nz[z] || z).join(', ')); if ((loc.cultura || []).length) parts.push('Culturas: ' + loc.cultura.join(', ')); if ((loc.sub || []).length) parts.push('Subparcelas: ' + loc.sub.map((x) => ns[x] || x).join(', ')); return parts.join(' · '); };
  const regFiltro = (id) => { const r = REL_ST.opc.reg || {}, dims = (REG_DIMS[id] || []).filter((k) => (r[k] || []).length); if (!dims.length || !window.AGF) return null; const F = window.AGF; const ix = (() => { const S0 = S(), m = (k) => Object.fromEntries((S0[k] || []).map((x) => [x.id, x])); return { sub: m('sub'), zona: m('zona'), zonas: S0.zona || [], trab: m('trab'), maq: m('maq'), prod: m('prod'), ent: m('ent') }; })();
    return { f: (a) => dims.every((k) => { const vs = F.DIM[k].de(a, ix).map(String); return r[k].some((x) => vs.includes(String(x))); }), txt: dims.map((k) => F.DIM[k].t + ': ' + r[k].map((v) => (F.DIM[k].nome ? F.DIM[k].nome(v, ix) : v)).join(', ')).join(' · ') }; };
  const carregarScript = (src) => new Promise((ok, falha) => { if (document.querySelector('script[data-src="' + src + '"]')) return ok(); const s = document.createElement('script'); s.src = src; s.dataset.src = src; s.onload = ok; s.onerror = () => falha(new Error('não carregou ' + src)); document.head.appendChild(s); });
  // rp: o relatório a escrever; se tiver letras que a do PDF não tem (grego, cirílico, polaco, símbolos de moeda), carrega uma que as tem
  const b64 = (u) => fetch(u).then((r) => { if (!r.ok) throw new Error('não carregou ' + u); return r.blob(); }).then((b) => new Promise((ok, mal) => { const f = new FileReader(); f.onload = () => ok(String(f.result).split(',')[1]); f.onerror = mal; f.readAsDataURL(b); }));
  async function libsPdf(rp) { REL.FONTE = null; if (rp && REL.outraLetra(rp)) { try { const [n, b] = await Promise.all([b64('vendor/DejaVuSansCondensed.ttf'), b64('vendor/DejaVuSansCondensed-Bold.ttf')]); REL.FONTE = { n, b }; } catch (e) { console.warn('letra do PDF', e); } }
    if (!window.jspdf) await carregarScript('vendor/jspdf.umd.min.js'); if (!window.autoTable && !(window.jspdf && window.jspdf.jsPDF && window.jspdf.jsPDF.API.autoTable)) await carregarScript('vendor/jspdf.plugin.autotable.min.js'); return [window.jspdf.jsPDF, window.autoTable || null]; }
  const relAtual = (id, puro, y0) => { const c = cfg(), o = REL_ST.opc; const base = { nomeExploracao: c.nome_exploracao || '', responsavel: c.responsavel || '', utilizador: autorRel() }; const yy = y0 || AG.campanhaAtual();
    if (puro) return REL.gerar(id, S(), c, yy, hoje(), base);
    const temLoc = Object.values(o.loc || {}).some((x) => x && x.length), rf = regFiltro(id);
    return REL.gerar(id, S(), { ...c, loc_gerais: o.locGerais === 'nao' ? 'nao' : c.loc_gerais }, yy, hoje(), { ...base, loc: temLoc ? o.loc : null, locTxt: temLoc ? locTxt(o.loc) : '', atvFiltro: rf ? rf.f : null, regTxt: rf ? rf.txt : '', trab: (REG_DIMS[id] || []).includes('trab') && ((o.reg || {}).trab || []).length ? o.reg.trab : null, semSecoes: (o.sem || {})[id] || [], semGraficos: o.semGraficos, semKpis: o.semKpis, semTotais: o.semTotais, orientacao: o.orientacao || '' }); };
  async function descarregar(nome, blob) {
    if (AG.CLAUDE) { let dl = null; try { dl = await window.claude.use('downloads'); } catch (e) { dl = null; } if (dl) { try { await dl.save({ filename: nome, data: blob }); toast('Ficheiro ' + nome + ' pronto.'); return; } catch (e) {} } }
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = nome; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
    toast('Ficheiro ' + nome + ' descarregado.');
  }
  async function gerarFicheiro(id, fmt, partilhar, y0, txt) {
    if (window.AGDR && AGDR.podeExportarAqui && !AGDR.podeExportarAqui()) { toast('Não tem permissão para exportar relatórios deste menu nesta unidade de exploração.'); return false; }
    REL_ST.gerando = id + fmt; render(); let feito = false; await new Promise((r) => { requestAnimationFrame(() => setTimeout(r)); setTimeout(r, 120); }); // «A gerar…» aparece antes das contas, que num computador lento demoram segundos
    try {
      const rp = relAtual(id, false, y0); let blob, nome;
      if (fmt === 'pdf') { const [J, at] = await libsPdf(rp); const doc = REL.pdf(rp, J, at); blob = doc.output('blob'); nome = REL.nomeFicheiro(rp, 'pdf'); }
      else if (fmt === 'xlsx') { blob = new Blob([REL.xlsx(rp)], { type: XL.MIME }); nome = REL.nomeFicheiro(rp, 'xlsx'); }
      else { blob = new Blob([REL.csv(rp)], { type: 'text/csv;charset=utf-8' }); nome = REL.nomeFicheiro(rp, 'csv'); }
      if (partilhar && navigator.canShare) { const f = new File([blob], nome, { type: blob.type }); if (navigator.canShare({ files: [f] })) { try { await navigator.share({ files: [f], title: (txt && txt.title) || INTL.t(rp.titulo), text: (txt && txt.text) || '' }); feito = true; } catch (e) {} REL_ST.gerando = ''; render(); return feito; } }
      await descarregar(nome, blob);
    } catch (e) { toast('Não foi possível gerar o ficheiro: ' + (e.message || e)); }
    REL_ST.gerando = ''; render(); return false;
  }
  AG.gerarFicheiro = gerarFicheiro;
  // fotografia de um anexo, reduzida para caber no PDF
  const fotoPdf = async (x) => { const im = await createImageBitmap(await AGDR.ANX.blob(x)), e = Math.min(1, 1500 / Math.max(im.width, im.height)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(im.width * e)); c.height = Math.max(1, Math.round(im.height * e)); const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(im, 0, 0, c.width, c.height); if (im.close) im.close(); return { nome: x.nome || 'Fotografia', dados: c.toDataURL('image/jpeg', 0.82), w: c.width, h: c.height }; };
  const autorRel = () => { const pf = (window.AGDR && AGDR.contaPerfil && AGDR.contaPerfil()) || {}; return [pf.nome, pf.apelido].filter(Boolean).join(' ') || pf.email || ''; };
  // Relatório de um só registo (menu da linha no caderno de campo): tudo o que foi preenchido, com os anexos (ficha.js).
  AG.gerarRegisto = async (a) => {
    try {
      const c = cfg(), y = C.periodo('datas', hoje(), a.data, a.data);
      const anexos = window.AGDR && AGDR.ANX ? AGDR.ANX.de('atv', a.id) : [], imagens = [];
      for (const x of anexos.filter((x) => /^image\//.test(x.mime || '') || /\.(jpe?g|png|webp|gif|bmp)$/i.test(x.nome || '')).slice(0, 24)) { try { imagens.push(await fotoPdf(x)); } catch (e) { /* o nome do ficheiro fica na lista de anexos */ } }
      const rp = REL.gerar('registo', S(), c, y, hoje(), { nomeExploracao: c.nome_exploracao || '', atvFiltro: (x) => x.id === a.id, incluirNaoExp: true, anexos, imagens, an: window.AGDR && AGDR.AN, prodVirtual: AG.prodVirtual, utilizador: autorRel() });
      const [J, at] = await libsPdf(rp); const doc = REL.pdf(rp, J, at);
      await descarregar(REL.nomeFicheiro(rp, 'pdf'), doc.output('blob'));
    } catch (e) { toast('Não foi possível gerar o relatório do registo: ' + (e.message || e)); }
  };
  AG.descarregar = descarregar; AG.libsPdf = libsPdf;
  const fmtCel = (v, f) => { const t = REL.fmt(v, f); return f === 'eur' && typeof v === 'number' ? '<span class="' + (v < -0.005 ? 'neg' : '') + '">' + esc(t) + '</span>' : esc(t); };
  // Linhas que vêm de um registo: ⋮ e «Detalhes ›» à esquerda, como na lista de atividades; tipo com ícone, subparcelas em etiquetas, data em destaque.
  const acReg = (id) => {
    if (!id) return '<td class="ac"></td>';
    const a = AG.ST.data.atv && AG.ST.data.atv.get(id); const exp = !(a && (a.exportavel === 'Não' || a.exportavel === false)); const e = esc(id);
    return '<td class="ac"><div class="kebab"><button class="b s ic" data-act="atv-menu" data-id="' + e + '" aria-label="Opções do registo" aria-haspopup="menu">⋮</button><div class="dropmenu" hidden role="menu"><button data-act="edit-atv" data-id="' + e + '">Editar</button><button data-act="dup-atv" data-id="' + e + '">Duplicar</button><button data-act="atv-exp" data-id="' + e + '">' + (exp ? 'Não incluir no relatório' : 'Incluir no relatório') + '</button><button data-act="atv-rel" data-id="' + e + '">Relatório deste registo (PDF)</button><button class="neg" data-act="atv-apagar" data-id="' + e + '">Apagar</button></div></div><button class="b s bdet" data-act="edit-atv" data-id="' + e + '" title="Ver os detalhes do registo">Detalhes ›</button></td>';
  };
  AG.acReg = acReg;
  const TIPO_DE = () => Object.fromEntries(Object.entries(typeof C !== 'undefined' ? C.TIPOS : {}).map(([k, t]) => [t, k]));
  const celReg = (v, c, r) => {
    const h = c.h || '';
    if (c.f === 'data' && v) return '<b>' + fmtCel(v, c.f) + '</b>';
    if (r && r.id && c.f === 'txt' && /^Subparcela/.test(h) && typeof v === 'string' && v) return v.split(' + ').map((x) => '<span class="tag">' + esc(x) + '</span>').join('');
    if (c.f === 'txt' && h === 'Tipo' && window.AGDR && AGDR.ICON) { const k = TIPO_DE()[v]; if (k) return '<span class="tp">' + AGDR.ICON(AGDR.TIPO_ICON[k] || 'atividades', 18) + ' ' + esc(v) + '</span>'; }
    if (r && r.id && c.f === 'txt' && /^(Trabalhadores|Equipamentos|Produtos)$/.test(h) && typeof v === 'string' && v) return '<span>' + v.split('; ').map((x) => esc(x).replace(/ (\d[\d.,]*) (\S+)$/, ' <span class="nq">$1 $2</span>')).join('<br>') + '</span>';
    if (c.f === 'txt' && /^N-P-K/.test(h)) return '<span class="tp">' + fmtCel(v, c.f) + '</span>';
    return fmtCel(v, c.f);
  };
  // colunas marcadas «sob»: no ecrã ficam por baixo da anterior, em letra pequena, para a tabela caber; no PDF e no Excel têm coluna própria
  const comSob = (s, r, i, f, tot) => { let t = tot ? '<b>' + fmtCel(r[i], s.cols[i].f) + '</b>' : f(r[i], s.cols[i], r); for (let j = i + 1; j < s.cols.length && s.cols[j].sob; j++) { const c = s.cols[j], v = r[j]; if (v !== '' && v != null && v !== 0) t += '<small class="mut sob">' + (c.f === 'txt' ? '' : esc(c.h) + ': ') + fmtCel(v, c.f) + '</small>'; } return t; };
  // Linhas do mesmo registo (uma aplicação com vários produtos, uma venda com várias frutas): uma só linha da tabela, com os produtos uns por baixo dos outros.
  const relGrupos = (s) => {
    const cs = s.cols, gs = REL.grupos(s), comR = s.rows.some((r) => r.id), ini = cs.findIndex((c) => c.l), vis = cs.map((c, i) => i).filter((i) => !cs[i].fich && !cs[i].sob && !cs[i].cola), ls = vis.filter((i) => cs[i].l), fora = vis.filter((i) => !cs[i].l);
    const num = (c) => c.f !== 'txt' && c.f !== 'data', pg = ' style="--pg:' + ls.map((i) => 'minmax(0,' + cs[i].l + 'fr)').join(' ') + '"', larg = Math.round(ls.reduce((t, i) => t + cs[i].l, 0) * 66);
    const cel = (r, i, tot) => { const un = cs[i + 1] && cs[i + 1].cola && r[i + 1] ? ' ' + esc(r[i + 1]) : ''; let t = tot ? '<b>' + fmtCel(r[i], cs[i].f) + '</b>' : celReg(r[i], cs[i], r) + (r[i] !== '' ? un : ''); for (let j = i + 1; j < cs.length && (cs[j].sob || cs[j].cola); j++) { const c = cs[j], v = r[j]; if (c.sob && v !== '' && v != null && v !== 0) t += '<small class="mut sob">' + (c.f === 'txt' && !c.rot ? '' : esc(c.h) + ': ') + fmtCel(v, c.f) + '</small>'; } return t; };
    // valor do registo; se as linhas não disserem todas o mesmo, mostra os vários
    const um = (g) => { const r = cs.map((c, i) => (c.l || REL.trocos(g, i).length < 2 ? g[0][i] : [...new Set(g.map((x) => x[i]).filter((v) => v !== '' && v != null))].map((v) => REL.fmt(v, c.f)).join(', '))); if (g[0].id) Object.defineProperty(r, 'id', { value: g[0].id, enumerable: false }); return r; };
    const td = (r, tot) => (i) => '<td class="' + (cs[i].f === 'data' ? 'd' : num(cs[i]) ? 'n' : '') + '">' + cel(r, i, tot) + '</td>', antes = fora.filter((i) => i < ini), depois = fora.filter((i) => i > ini);
    const bloco = (g, tot) => '<td class="pg-c" data-l="" style="--pgw:' + larg + 'px">' + g.map((r) => '<div class="pg"' + pg + '>' + ls.map((i, k) => '<span class="' + (num(cs[i]) ? 'n' : '') + (k ? '' : ' p1') + '"' + (k && r[i] !== '' && r[i] != null ? ' data-r="' + esc(cs[i].h) + '"' : '') + '>' + (tot && !k ? '' : cel(r, i, tot)) + '</span>').join('') + '</div>').join('') + '</td>';
    const th = (i) => '<th' + (num(cs[i]) ? ' class="n"' : '') + '>' + esc(cs[i].h) + '</th>';
    return '<section class="card"><h2>' + esc(s.titulo) + '</h2>' + (s.nota ? '<p class="mut" style="margin-top:0">' + esc(s.nota) + '</p>' : '') + (gs.length ? '<div class="scroll"><table class="stack rel-gr' + (comR ? ' rel-reg' : '') + (vis.length > 8 ? ' rel-largo' : '') + '"><thead><tr>' + (comR ? '<th style="width:1%"></th>' : '') + antes.map(th).join('') + '<th class="pg-c"><div class="pg"' + pg + '>' + ls.map((i) => '<span class="' + (num(cs[i]) ? 'n' : '') + '">' + esc(cs[i].h) + '</span>').join('') + '</div></th>' + depois.map(th).join('') + '</tr></thead><tbody>'
      + gs.slice(0, 500).map((g) => { const r = um(g); return '<tr' + (r.id ? ' class="reg-l" data-id="' + esc(r.id) + '"' : '') + '>' + (comR ? acReg(r.id) : '') + antes.map(td(r)).join('') + bloco(g) + depois.map(td(r)).join('') + '</tr>'; }).join('')
      + (s.tot ? '<tr class="tot">' + (comR ? '<td></td>' : '') + antes.map(td(s.tot, true)).join('') + bloco([s.tot], true) + depois.map(td(s.tot, true)).join('') + '</tr>' : '') + '</tbody></table></div>' + (gs.length > 500 ? '<p class="mut">Mostro 500 de ' + gs.length + ' registos; o ficheiro tem todos.</p>' : '') : '<p class="mut">Sem registos.</p>') + '</section>';
  };
  const relHtml = (rp) => (rp.kpis.length ? '<div class="kpis">' + rp.kpis.map((k) => kpi(esc(k[0]), esc(REL.kpiTxt(k)), '', typeof k[1] === 'number' && k[2] === 'eur' ? (k[1] < -0.5 ? 'neg' : '') : '')).join('') + '</div>' : '')
    + (rp.avisos || []).map((a) => '<div class="warnbox" style="margin-bottom:12px">' + esc(a) + '</div>').join('')
    + rp.secoes.map((s) => {
      if (s.tipo === 'grafico') return s.itens.length ? '<section class="card"><h2>' + esc(s.titulo) + '</h2>' + AG.barrasDiv(s.itens.filter((x) => Number.isFinite(x[1])), (x) => x[1], (v) => (v > 0.5 && s.un.startsWith(INTL.simb()) ? '+' : '') + REL.un(v, s.un), (x) => x[0]) + '</section>' : '';
      if (REL.juntas(s.tela || s)) return relGrupos(s.tela ? { ...s, ...s.tela, tot: null } : s);
      return '<section class="card"><h2>' + esc(s.titulo) + '</h2>' + (s.nota ? '<p class="mut" style="margin-top:0">' + esc(s.nota) + '</p>' : '') + (s.rows.length ? '<div class="scroll"><table class="stack' + (s.rows.some((r) => r.id) ? ' rel-reg' + (s.cols.filter((c) => !c.sob).length > 8 ? ' rel-largo' : '') : '') + '"><thead><tr>' + (s.rows.some((r) => r.id) ? '<th style="width:1%"></th>' : '') + s.cols.map((c) => (c.sob ? '' : '<th' + (c.f !== 'txt' && c.f !== 'data' ? ' class="n"' : '') + '>' + esc(c.h) + '</th>')).join('') + '</tr></thead><tbody>' + s.rows.slice(0, 500).map((r) => '<tr' + (r.id ? ' class="reg-l" data-id="' + esc(r.id) + '"' : '') + '>' + (s.rows.some((x) => x.id) ? acReg(r.id) : '') + r.map((v, i) => (s.cols[i].sob ? '' : '<td class="' + (s.cols[i].f === 'data' ? 'd' : s.cols[i].f !== 'txt' ? 'n' : '') + '">' + comSob(s, r, i, celReg) + '</td>')).join('') + '</tr>').join('') + (s.tot ? '<tr class="tot">' + (s.rows.some((r) => r.id) ? '<td></td>' : '') + s.tot.map((v, i) => (s.cols[i].sob ? '' : '<td class="' + (s.cols[i].f !== 'txt' && s.cols[i].f !== 'data' ? 'n' : '') + '">' + comSob(s, s.tot, i, null, true) + '</td>')).join('') + '</tr>' : '') + '</tbody></table></div>' + (s.rows.length > 500 ? '<p class="mut">Mostro 500 de ' + s.rows.length + ' linhas; o ficheiro tem todas.</p>' : '') : '<p class="mut">Sem registos.</p>') + '</section>';
    }).join('');
  // nas páginas, as listas de registos começam no mais recente (no PDF e no Excel ficam por ordem de data)
  const maisNovo = (s) => { const d = s.cols ? s.cols.findIndex((c) => c.f === 'data') : -1; return s.rows && (d === 0 || (d === 1 && s.cols[0].fich)) && s.rows.some((r) => r.id) ? { ...s, rows: s.rows.slice().sort((a, b) => String(b[d]).localeCompare(String(a[d]))) } : s; };
  const recentes = (rp) => ({ ...rp, secoes: rp.secoes.map((s) => (s.tela ? { ...s, tela: maisNovo(s.tela) } : maisNovo(s))) });
  AG.relHtml = (rp) => relHtml(recentes(rp));
  AG.relGerar = (id) => relAtual(id, true);
  const botoes = (id) => ['pdf', 'xlsx', 'csv'].map((f) => '<button class="b s' + (f === 'pdf' ? ' p' : '') + '" data-act="rel-fich" data-id="' + id + '" data-f="' + f + '"' + (REL_ST.gerando === id + f ? ' disabled' : '') + '>' + (REL_ST.gerando === id + f ? 'A gerar…' : { pdf: 'PDF', xlsx: 'Excel', csv: 'CSV' }[f]) + '</button>').join('') + (navigator.canShare ? '<button class="b s" data-act="rel-part" data-id="' + id + '">Partilhar PDF</button>' : '');
  const caixa = (grp, k, v, nome, sel, n) => '<label><input type="checkbox" data-relf="' + grp + '" data-k="' + k + '" value="' + esc(v) + '"' + (sel ? ' checked' : '') + '> <span>' + esc(nome) + '</span>' + (n != null ? ' <small>' + n + '</small>' : '') + '</label>';
  const grupoF = (titulo, grp, k, ops, selArr) => { if (!ops.length) return ''; const sel = new Set((selArr || []).map(String)); return '<fieldset class="fgrp"><legend>' + esc(titulo) + (sel.size ? ' <span class="cnt">' + sel.size + '</span>' : '') + '</legend><div class="fops">' + ops.map((x) => caixa(grp, k, x[0], x[1], sel.has(String(x[0])), x[2])).join('') + '</div></fieldset>'; };
  const painelFiltros = (id, rp) => {
    const o = REL_ST.opc, S0 = S(), subs = (S0.sub || []).slice().sort((a, b) => String(a.nome).localeCompare(String(b.nome), 'pt', { numeric: true }));
    const uniq = (xs) => [...new Set(xs.filter(Boolean))].sort((a, b) => String(a).localeCompare(String(b), 'pt', { numeric: true }));
    const loc = grupoF('Parcelas', 'loc', 'parcela', uniq(subs.map((x) => x.parcela)).map((p) => [p, p, subs.filter((x) => x.parcela === p).length]), o.loc.parcela)
      + grupoF('Zonas homogéneas', 'loc', 'zona', (S0.zona || []).map((z) => [z.id, z.nome, (z.subs || []).length]), o.loc.zona)
      + grupoF('Culturas', 'loc', 'cultura', uniq(subs.map((x) => x.cultura)).map((p) => [p, p, subs.filter((x) => x.cultura === p).length]), o.loc.cultura)
      + grupoF('Subparcelas', 'loc', 'sub', subs.map((x) => [x.id, x.nome + (x.parcela ? ' (' + x.parcela + ')' : ''), null]), o.loc.sub);
    let reg = '';
    const dims = REG_DIMS[id] || [];
    if (dims.length && window.AGF) {
      const F = window.AGF, y = AG.campanhaAtual(), c = cfg(), atvs = L('atv').filter((a) => C.inCamp(a.data, y, c));
      const S1 = S(), m = (k) => Object.fromEntries((S1[k] || []).map((x) => [x.id, x])), ix = { sub: m('sub'), zona: m('zona'), zonas: S1.zona || [], trab: m('trab'), maq: m('maq'), prod: m('prod'), ent: m('ent') };
      reg = dims.map((k) => { const D = F.DIM[k], cont = {}; atvs.forEach((a) => D.de(a, ix).forEach((v) => { cont[v] = (cont[v] || 0) + 1; })); const vs = Object.keys(cont); if (vs.length < 2 && !((o.reg || {})[k] || []).length) return ''; return grupoF(D.t, 'reg', k, vs.map((v) => [v, D.nome ? D.nome(v, ix) : v, cont[v]]).sort((a, b) => String(a[1]).localeCompare(String(b[1]), 'pt')), (o.reg || {})[k]); }).join('');
    }
    const semS = new Set((o.sem || {})[id] || []);
    const det = '<fieldset class="fgrp"><legend>Secções do relatório</legend><div class="fops">' + (rp.secoesDisp || []).map((t) => caixa('sec', id, t, t, !semS.has(t))).join('') + '</div></fieldset>'
      + '<fieldset class="fgrp"><legend>Apresentação</legend><div class="fops">' + caixa('apr', 'semKpis', '1', 'Indicadores no topo', !o.semKpis) + caixa('apr', 'semGraficos', '1', 'Gráficos', !o.semGraficos) + caixa('apr', 'semTotais', '1', 'Linhas de totais', !o.semTotais)
      + '<label style="margin-top:6px">Orientação do PDF <select data-relo="orientacao"><option value="">Automática</option><option value="p"' + (o.orientacao === 'p' ? ' selected' : '') + '>Vertical</option><option value="l"' + (o.orientacao === 'l' ? ' selected' : '') + '>Horizontal</option></select></label>'
      + (/^(rentabilidade|custos)$/.test(id) ? '<label style="margin-top:6px">Custos sem subparcela <select data-relo="locGerais"><option value="">Parte proporcional à área</option><option value="nao"' + (o.locGerais === 'nao' ? ' selected' : '') + '>Não incluir</option></select></label>' : '') + '</div></fieldset>';
    const nAtivos = Object.values(o.loc).filter((x) => x && x.length).length + Object.entries(o.reg || {}).filter(([k, x]) => dims.includes(k) && x && x.length).length;
    return '<div class="card relf"><div class="row" style="justify-content:space-between;align-items:center"><h2 style="margin:0">Filtros e detalhes</h2><div class="row">' + (nAtivos ? '<span class="mut" style="font-size:13px">' + nAtivos + ' filtro' + (nAtivos > 1 ? 's' : '') + ' ativo' + (nAtivos > 1 ? 's' : '') + '</span><button class="b s" data-act="rel-limpar">Limpar filtros</button>' : '') + '<button class="b s' + (REL_ST.aberto ? ' on' : '') + '" data-act="rel-abrir" aria-expanded="' + REL_ST.aberto + '">' + (REL_ST.aberto ? 'Esconder' : 'Mostrar') + '</button></div></div>'
      + (REL_ST.aberto ? '<p class="mut" style="margin:6px 0 10px">As datas escolhem-se no topo. Sem nada marcado em localização, o relatório inclui toda a exploração. Dentro de cada caixa junta as opções; entre caixas, só ficam as subparcelas que cumprem todas.</p><h3 class="relh">Localização</h3><div class="row fpainel" style="align-items:flex-start">' + loc + '</div>' + (reg ? '<h3 class="relh">Registos</h3><div class="row fpainel" style="align-items:flex-start">' + reg + '</div>' : '') + '<h3 class="relh">Detalhes a incluir</h3><div class="row fpainel" style="align-items:flex-start">' + det + '</div>' : '') + '</div>';
  };
  RENDER.relatorios = () => {
    const g = GRUPOS[REL_ST.grupo] ? REL_ST.grupo : '';
    const lista = g ? REL.LISTA.filter((x) => GRUPOS[g].includes(x[0])) : REL.LISTA;
    const id = lista.some((x) => x[0] === REL_ST.id) ? REL_ST.id : lista[0][0];
    let corpo = '', rp = null; try { rp = relAtual(id); corpo = relHtml(rp); } catch (e) { corpo = '<p class="neg">Erro ao preparar o relatório: ' + esc(e.message) + '</p>'; }
    const r = REL.LISTA.find((x) => x[0] === id);
    const grupos = g ? '<p style="margin:0 0 8px"><a href="#' + esc(((window.AGDR && AGDR.MENU || []).find((m) => m[0] === g) || [0, 0, ['painel']])[2][0]) + '">‹ Voltar a ' + esc(NOME_GRUPO[g]) + '</a></p>' : '<div class="chips" style="margin-bottom:8px"><button class="chip ' + (!g ? 'on' : '') + '" data-act="rel-grupo" data-g="">Todos</button>' + Object.keys(GRUPOS).map((k) => '<button class="chip ' + (k === g ? 'on' : '') + '" data-act="rel-grupo" data-g="' + k + '" data-fica="1">' + esc(NOME_GRUPO[k]) + '</button>').join('') + '</div>';
    return { t: g ? 'Relatórios · ' + NOME_GRUPO[g] : 'Relatórios PDF e Excel', s: '' + 'Escolha o relatório, as datas, a localização e os detalhes', ctl: AG.campSelect(),
      h: '<div class="card">' + grupos + '<div class="chips">' + lista.map(([k, t]) => '<button class="chip ' + (k === id ? 'on' : '') + '" data-act="rel-ver" data-id="' + k + '">' + esc(t) + '</button>').join('') + '</div></div>'
        + '<div class="card"><div class="row" style="justify-content:space-between;align-items:flex-start"><div><h2 style="margin-bottom:4px">' + esc(r[1]) + '</h2><p class="mut" style="margin:0">' + esc(r[2]) + '</p>' + (rp ? '<p class="mut" style="margin:4px 0 0;font-size:13px">' + esc(rp.subtitulo) + '</p>' : '') + '</div><div class="row">' + botoes(id) + '</div></div></div>'
        + (rp ? painelFiltros(id, rp) : '') + corpo };
  };
  AG.ON.change.push((e) => {
    if (e.dataset && e.dataset.relf) {
      const o = REL_ST.opc, k = e.dataset.k, v = e.value, grp = e.dataset.relf;
      if (grp === 'loc' || grp === 'reg') { const m = o[grp] = o[grp] || {}; const xs = new Set(m[k] || []); if (e.checked) xs.add(v); else xs.delete(v); m[k] = [...xs]; }
      else if (grp === 'sec') { const m = o.sem = o.sem || {}; const xs = new Set(m[k] || []); if (e.checked) xs.delete(v); else xs.add(v); m[k] = [...xs]; }
      else if (grp === 'apr') o[k] = !e.checked;
      guardaOpc(); if (!(e.closest && e.closest('.rm-w'))) render(); return true;
    }
    if (e.dataset && e.dataset.relo) { REL_ST.opc[e.dataset.relo] = e.value; guardaOpc(); if (!(e.closest && e.closest('.rm-w'))) render(); return true; }
    return false;
  });
  Object.assign(AG.ACTS, {
    'rel-ver': (b) => { REL_ST.id = b.dataset.id; ls.set('rel_id', REL_ST.id); render(); },
    'rel-ver-g': (b) => { REL_ST.grupo = b.dataset.g || ''; ls.set('rel_grupo', REL_ST.grupo); REL_ST.id = b.dataset.id; ls.set('rel_id', REL_ST.id); if (location.hash !== '#relatorios') location.hash = 'relatorios'; else render(); },
    'rel-todos': () => AG.relModal('todos'),
    'rel-grupo': (b) => { REL_ST.grupo = b.dataset.g || ''; ls.set('rel_grupo', REL_ST.grupo); const gs = GRUPOS[REL_ST.grupo]; if (gs && !gs.includes(REL_ST.id)) { REL_ST.id = gs[0]; ls.set('rel_id', REL_ST.id); } if (location.hash !== '#relatorios') location.hash = 'relatorios'; else render(); },
    'rel-abrir': () => { REL_ST.aberto = !REL_ST.aberto; guardaOpc(); render(); },
    'rel-limpar': () => { REL_ST.opc.loc = {}; REL_ST.opc.reg = {}; guardaOpc(); render(); },
    'rel-fich': async (b) => { await gerarFicheiro(b.dataset.id, b.dataset.f); },
    'rel-part': async (b) => { await gerarFicheiro(b.dataset.id, 'pdf', true); },
  });
  // ---------- «Requisitar relatório»: a mesma janela em todos os menus ----------
  // Relatório (unidade de produção, versão e formato) · Filtro (localização, registos e datas) · Formatação · Partilhar,
  // com Cancelar, Pré-visualizar, E-mail e Requisitar.
  const PERS = [['hoje', 'Hoje'], ['ontem', 'Ontem'], ['7d', 'Última semana'], ['30d', 'Último mês'], ['12m', 'Último ano'], ['datas', 'Personalizar']];
  const INTERV = [['tudo', 'Todo o período'], ['ano', 'Este ano'], ['ano_ant', 'Ano anterior'], ['mes', 'Este mês'], ['3m', 'Últimos 3 meses'], ['6m', 'Últimos 6 meses']];
  const RM = { g: '', id: '', fmt: ls.get('rel_fmt') || 'pdf', per: null, abF: true, abFm: true, abP: true, para: [], texto: '' };
  const perRM = () => { const p = RM.per || { tipo: 'tudo' }; return C.periodo(p.tipo, hoje(), p.de, p.ate); };
  const boxMs = (titulo, grp, k, ops, selArr) => { if (!ops.length) return ''; const sel = new Set((selArr || []).map(String)); return '<label class="lbl rm-ms">' + esc(titulo) + '<div class="subsel" data-rm="1">' + ops.map((x) => '<label><input type="checkbox" data-relf="' + grp + '" data-k="' + k + '" value="' + esc(x[0]) + '"' + (sel.has(String(x[0])) ? ' checked' : '') + '> ' + esc(x[1]) + '</label>').join('') + '</div></label>'; };
  const corpoRM = () => {
    const c = cfg(), g = RM.g, ids = GRUPOS[g] || [], outros = REL.LISTA.filter((x) => !ids.includes(x[0]));
    const id = RM.id || ids[0] || 'rentabilidade', r = REL.LISTA.find((x) => x[0] === id) || REL.LISTA[0];
    const o = REL_ST.opc, S0 = S(), subs = (S0.sub || []).slice().sort((a, b) => String(a.nome).localeCompare(String(b.nome), 'pt', { numeric: true }));
    const uniq = (xs) => [...new Set(xs.filter(Boolean))].sort((a, b) => String(a).localeCompare(String(b), 'pt', { numeric: true }));
    let reg = '';
    const dims = REG_DIMS[id] || [];
    if (dims.length && window.AGF) {
      const F = window.AGF, y = perRM(), atvs = L('atv').filter((a) => C.inCamp(a.data, y, c));
      const m = (k) => Object.fromEntries((S0[k] || []).map((x) => [x.id, x])), ix = { sub: m('sub'), zona: m('zona'), zonas: S0.zona || [], trab: m('trab'), maq: m('maq'), prod: m('prod'), ent: m('ent') };
      reg = dims.map((k) => { const D = F.DIM[k], cont = {}; atvs.forEach((a) => D.de(a, ix).forEach((v) => { cont[v] = (cont[v] || 0) + 1; })); const vs = Object.keys(cont); if (!vs.length) return ''; return boxMs(D.t, 'reg', k, vs.map((v) => [v, D.nome ? D.nome(v, ix) : v]).sort((a, b) => String(a[1]).localeCompare(String(b[1]), 'pt')), (o.reg || {})[k]); }).join('');
    }
    let rp = null; try { rp = relAtual(id, false, perRM()); } catch (e) { rp = null; }
    const semS = new Set((o.sem || {})[id] || []);
    const p = RM.per || { tipo: 'tudo' }, emInt = INTERV.some(([k]) => k === p.tipo);
    const eq = (AGDR.equipaLista && AGDR.equipaLista()) || [];
    const seg = (k, ops, v) => '<div class="rm-fmt" role="radiogroup">' + ops.map(([x, t]) => '<button type="button" role="radio" aria-checked="' + (v === x) + '" class="' + (v === x ? 'on' : '') + '" data-act="rm-opc" data-k="' + k + '" data-v="' + x + '">' + t + '</button>').join('') + '</div>';
    const sec = (ab, chave, ic, tit, corpo) => '<section class="rm-s"><button type="button" class="rm-h" data-act="rm-sec" data-k="' + chave + '" aria-expanded="' + ab + '">' + (AGDR.ICON ? AGDR.ICON(ic, 26, 'duo') : '') + '<span>' + tit + '</span><i>' + (ab ? '⌃' : '⌄') + '</i></button>' + (ab ? '<div class="rm-c">' + corpo + '</div>' : '') + '</section>';
    return '<header class="rm-top"><h2 id="rm-t">Requisitar relatório</h2><button type="button" class="x" data-act="rm-fechar" aria-label="Fechar">✕</button></header><div class="rm-corpo">'
      + '<section class="rm-s"><div class="rm-h fixo">' + (AGDR.ICON ? AGDR.ICON('relatorios', 26, 'duo') : '') + '<span>Relatório</span></div><div class="rm-c rm-g2">'
      + '<div class="lbl">Unidade de produção<b class="rm-up">' + esc(c.nome_exploracao || 'A minha exploração') + '</b></div>'
      + '<label class="lbl">Versão *<select id="rm-ver">' + (g === 'todos' ? todosOpts(id) : ids.length ? '<optgroup label="' + esc(NOME_GRUPO[g] || 'Este menu') + '">' + ids.map((k) => { const x = REL.LISTA.find((z) => z[0] === k); return x ? '<option value="' + k + '"' + (k === id ? ' selected' : '') + '>' + esc(x[1]) + '</option>' : ''; }).join('') + '</optgroup>' : '') + (g === 'todos' ? '' : '<optgroup label="Outros relatórios">' + outros.map((x) => '<option value="' + x[0] + '"' + (x[0] === id ? ' selected' : '') + '>' + esc(x[1]) + '</option>').join('') + '</optgroup>') + '</select><small class="mut">' + esc(r[2]) + '</small></label>'
      + '<div class="lbl">Formato<div class="rm-fmt" role="radiogroup">' + [['pdf', 'PDF'], ['xlsx', 'Excel'], ['csv', 'CSV']].map(([k, t]) => '<button type="button" role="radio" aria-checked="' + (RM.fmt === k) + '" class="' + (RM.fmt === k ? 'on' : '') + '" data-act="rm-fmt" data-v="' + k + '">' + t + '</button>').join('') + '</div></div></div></section>'
      + sec(RM.abF, 'abF', 'funil', 'Filtro', '<div class="rm-g3">' + boxMs('Subparcelas', 'loc', 'sub', subs.map((x) => [x.id, x.nome + (x.parcela ? ' (' + x.parcela + ')' : '')]), o.loc.sub) + boxMs('Zonas homogéneas', 'loc', 'zona', (S0.zona || []).map((z) => [z.id, z.nome]), o.loc.zona) + boxMs('Parcelas', 'loc', 'parcela', uniq(subs.map((x) => x.parcela)).map((v) => [v, v]), o.loc.parcela) + boxMs('Culturas', 'loc', 'cultura', uniq(subs.map((x) => x.cultura)).map((v) => [v, v]), o.loc.cultura) + reg + '</div>'
        + '<div class="lbl" style="margin-top:12px">Data *<div class="rm-dt">' + PERS.map(([k, t]) => '<button type="button" class="' + (p.tipo === k ? 'on' : '') + '" data-act="rm-per" data-v="' + k + '">' + t + '</button>').join('') + '<select id="rm-int" aria-label="Intervalos configurados" class="' + (emInt ? 'on' : '') + '"><option value="">Intervalos configurados</option>' + INTERV.map(([k, t]) => '<option value="' + k + '"' + (p.tipo === k ? ' selected' : '') + '>' + t + '</option>').join('') + '</select></div>'
        + (p.tipo === 'datas' ? '<div class="rm-g2" style="margin-top:8px"><label class="lbl">De<input type="date" id="rm-de" value="' + esc(p.de || '') + '"></label><label class="lbl">Até<input type="date" id="rm-ate" value="' + esc(p.ate || '') + '"></label></div>' : '')
        + '<small class="mut">' + esc(C.titulo(perRM())) + (rp ? ' · ' + esc(C.nq(rp.secoes.reduce((t, s) => t + (s.rows ? s.rows.length : 0), 0), 'linha', 'linhas')) : '') + '</small></div>')
      + sec(RM.abFm, 'abFm', 'definicoes', 'Formatação', '<div class="rm-chk rm-tg">' + caixa('apr', 'semKpis', '1', 'Indicadores no topo', !o.semKpis) + caixa('apr', 'semGraficos', '1', 'Gráficos', !o.semGraficos) + caixa('apr', 'semTotais', '1', 'Linhas de totais', !o.semTotais) + '</div>'
        + (rp && (rp.secoesDisp || []).length > 1 ? '<div class="lbl" style="margin-top:12px">Secções<div class="rm-chk rm-tg">' + rp.secoesDisp.map((t) => caixa('sec', id, t, t, !semS.has(t))).join('') + '</div></div>' : '')
        + '<div class="rm-g2" style="margin-top:12px"><div class="lbl">Orientação do PDF' + seg('orientacao', [['', 'Automática'], ['p', 'Vertical'], ['l', 'Horizontal']], o.orientacao || '') + '</div>'
        + (/^(rentabilidade|custos)$/.test(id) ? '<div class="lbl">Custos sem subparcela' + seg('locGerais', [['', 'Parte proporcional à área'], ['nao', 'Não incluir']], o.locGerais || '') + '</div>' : '') + '</div>')
      + sec(RM.abP, 'abP', 'partilhar', 'Partilhar', (eq.length ? '<div class="lbl">Enviar para utilizadores<div class="subsel" data-rm="1">' + eq.filter((m) => m.email).map((m) => '<label><input type="checkbox" data-rmpara value="' + esc(m.email) + '"' + (RM.para.includes(m.email) ? ' checked' : '') + '> ' + esc(m.nome || m.email) + '</label>').join('') + '</div></div>' : '')
        + '<label class="lbl">Outros destinatários (e-mail)<input id="rm-mail" type="email" multiple placeholder="nome@exemplo.pt, outro@exemplo.pt" value="' + esc(RM.mail || '') + '"></label><label class="lbl">Texto<textarea id="rm-txt" rows="3">' + esc(RM.texto) + '</textarea></label><small class="mut">E-mail prepara o ficheiro e abre o seu programa de e-mail com os destinatários e o texto; no telemóvel pode partilhar o ficheiro diretamente.</small>')
      + '</div><footer class="rm-pe"><button type="button" class="b" data-act="rm-fechar">Cancelar</button><button type="button" class="b" data-act="rm-ver">Pré-visualizar</button><button type="button" class="b" data-act="rm-mail">E-mail</button><button type="button" class="b p" data-act="rm-pedir">' + (REL_ST.gerando ? 'A gerar…' : 'Requisitar') + '</button></footer>';
  };
  const desenharRM = () => { const w = document.querySelector('.rm-w'); if (!w) return; const sc = (w.querySelector('.rm-corpo') || {}).scrollTop || 0; w.querySelector('.rm').innerHTML = corpoRM(); const cp = w.querySelector('.rm-corpo'); if (cp) cp.scrollTop = sc; w.querySelectorAll('.subsel[data-rm]').forEach((b) => { if (AGDR.msel) AGDR.msel.montar(b); }); };
  AG.relModal = (g) => {
    if (window.AGDR && AGDR.podeExportar && !AGDR.podeExportar(g)) { toast('Não tem permissão para exportar relatórios deste menu nesta unidade de exploração.'); return; }
    document.querySelectorAll('.rm-w').forEach((x) => x.remove());
    RM.g = g || ''; const ids = GRUPOS[RM.g] || []; if (!RM.id || !REL.LISTA.some((x) => x[0] === RM.id) || (ids.length && !ids.includes(RM.id) && RM.gAnt !== RM.g)) RM.id = ids[0] || 'rentabilidade'; RM.gAnt = RM.g;
    if (!RM.per) { const y = AG.campanhaAtual(); RM.per = C.ePer(y) && (y.de || y.ate) ? { tipo: 'datas', de: y.de, ate: y.ate } : { tipo: '12m' }; }
    const w = document.createElement('div'); w.className = 'rm-w'; w.innerHTML = '<div class="rm" role="dialog" aria-modal="true" aria-labelledby="rm-t"></div>'; document.body.appendChild(w); desenharRM();
    w.addEventListener('mousedown', (e) => { if (e.target === w) w.remove(); });
    const tecla = (e) => { if (e.key === 'Escape') { w.remove(); document.removeEventListener('keydown', tecla); } }; document.addEventListener('keydown', tecla);
    setTimeout(() => { const s = w.querySelector('#rm-ver'); if (s) s.focus(); }, 30);
  };
  const destinatarios = () => [...new Set(RM.para.concat(String(RM.mail || '').split(/[,;\s]+/).filter((x) => /@/.test(x))))];
  Object.assign(AG.ACTS, {
    'rm-fechar': () => document.querySelectorAll('.rm-w').forEach((x) => x.remove()),
    'rm-sec': (b) => { RM[b.dataset.k] = !RM[b.dataset.k]; desenharRM(); },
    'rm-opc': (b) => { REL_ST.opc[b.dataset.k] = b.dataset.v; guardaOpc(); desenharRM(); },
    'rm-fmt': (b) => { RM.fmt = b.dataset.v; ls.set('rel_fmt', RM.fmt); desenharRM(); },
    'rm-per': (b) => { const y = perRM(); RM.per = b.dataset.v === 'datas' ? { tipo: 'datas', de: y.de || C.addDays(hoje(), -30), ate: y.ate || hoje() } : { tipo: b.dataset.v }; desenharRM(); },
    'rm-pedir': async () => { await gerarFicheiro(RM.id, RM.fmt, false, perRM()); desenharRM(); },
    'rm-ver': async () => {
      const jan = window.open('', '_blank');
      try { const rp = relAtual(RM.id, false, perRM()); const [J, at] = await libsPdf(rp); const url = URL.createObjectURL(REL.pdf(rp, J, at).output('blob')); if (jan) jan.location.href = url; else await descarregar(REL.nomeFicheiro(rp, 'pdf'), await (await fetch(url)).blob()); setTimeout(() => URL.revokeObjectURL(url), 120000); } catch (e) { if (jan) jan.close(); toast('Não foi possível pré-visualizar: ' + (e.message || e)); }
    },
    'rm-mail': async () => {
      const rp = relAtual(RM.id, false, perRM()), para = destinatarios();
      const tt = INTL.t, assunto = tt(rp.titulo) + ' · ' + (cfg().nome_exploracao || 'AgroDR'), corpo = (RM.texto ? RM.texto + '\n\n' : '') + tt(rp.titulo) + '\n' + tt(rp.subtitulo);
      const partilhou = await gerarFicheiro(RM.id, RM.fmt, true, perRM(), { title: assunto, text: corpo });
      if (partilhou) return;
      location.href = 'mailto:' + para.map(encodeURIComponent).join(',') + '?subject=' + encodeURIComponent(assunto) + '&body=' + encodeURIComponent(corpo + '\n\n' + tt('(O ficheiro foi descarregado: anexe-o a esta mensagem.)'));
    },
  });
  AG.ON.change.push((e) => {
    if (!e.closest || !e.closest('.rm-w')) return false;
    if (e.id === 'rm-ver') { RM.id = e.value; desenharRM(); return true; }
    if (e.id === 'rm-int') { if (e.value) RM.per = { tipo: e.value }; desenharRM(); return true; }
    if (e.id === 'rm-de' || e.id === 'rm-ate') { let de = (document.getElementById('rm-de') || {}).value || '', ate = (document.getElementById('rm-ate') || {}).value || ''; if (de && ate && de > ate) [de, ate] = [ate, de]; RM.per = { tipo: 'datas', de, ate }; desenharRM(); return true; }
    if (e.dataset && e.dataset.rmpara !== undefined) { const s = new Set(RM.para); if (e.checked) s.add(e.value); else s.delete(e.value); RM.para = [...s]; return true; }
    if (e.id === 'rm-mail') { RM.mail = e.value; return true; }
    if (e.id === 'rm-txt') { RM.texto = e.value; return true; }
    return false;
  });
  AG.ON.input.push((e) => { if (e.id === 'rm-txt') { RM.texto = e.value; return true; } if (e.id === 'rm-mail') { RM.mail = e.value; return true; } return false; });
  // Atalhos de relatórios no ecrã «Importar e cópias».
  const dadosBase = RENDER.dados;
  RENDER.dados = (c, h, al) => { const o = dadosBase(c, h, al); o.h = '<section class="card"><h2>Relatórios em PDF e Excel</h2><p class="mut">Caderno de campo, lucros e prejuízos, custos, colheitas, vendas, stock, nutrientes, fitossanidade, rega, mão de obra e máquinas.</p><button class="b p" data-act="rel-todos">' + (AGDR.ICON ? AGDR.ICON('relatorios', 18) : '') + ' Requisitar relatório</button></section>' + o.h; o.t = 'Importar e cópias'; return o; };

  // ---------- fitossanidade ----------
  RENDER.fitossanidade = () => {
    const c = cfg(), h = hoje(), y = AG.campanhaAtual();
    const rp = REL.gerar('fitossanidade', S(), c, y, h, {});
    const ix = C.index(S());
    const emIS = {};
    L('atv').filter((a) => (a.prods || []).length).forEach((a) => (a.prods || []).forEach((l) => { const p = ix.prod[l.p]; if (!p || a.data > h) return; (a.subs || []).forEach((s) => { const d = C.limDe(p, ix.sub[s], 'is'), fim = d ? C.addDays(a.data, d) : ''; if (fim > h && (!emIS[s] || emIS[s].fim < fim)) emIS[s] = { fim, p: p.nome, d: a.data }; }); }));
    const subs = AG.usaveis('sub');
    // lista dos tratamentos registados (uma linha por aplicação, com todos os produtos dela), com ⋮ e «Detalhes»
    try {
      const rc = REL.gerar('caderno', S(), c, y, h, { incluirNaoExp: true });
      const sc = rc.secoes.find((x) => /aplicações de produtos/i.test(x.titulo || ''));
      if (sc && sc.rows.length) {
        const quer = ['Data', 'Subparcela(s)', 'Produto comercial', 'Substância ativa', 'Alvo', 'Quantidade', 'Un.', 'Dose/ha'];
        const ii = quer.map((q) => sc.cols.findIndex((x) => x.h === q)).filter((i) => i >= 0);
        const rows = sc.rows.map((r) => { const n = REL.doGrupo(ii.map((i) => r[i]), r.gr); if (r.id) Object.defineProperty(n, 'id', { value: r.id, enumerable: false }); return n; }).sort((a, b) => String(b[0]).localeCompare(String(a[0])));
        rp.secoes.unshift({ titulo: 'Tratamentos registados', cols: ii.map((i) => sc.cols[i]), rows });
      }
    } catch (e) { console.warn('tratamentos', e); }
    if (SIF.estado === 'por carregar') sifCarregar();
    return { t: 'Fitossanidade', s: 'Intervalos de segurança, substâncias ativas e observações · ' + C.label(y), ctl: AG.campSelect() + ' <button class="b p" data-act="new-atv" data-tipo="pulverizacao">+ Pulverização</button> <button class="b" data-act="new-atv" data-tipo="observacao">+ Observação</button>',
      h: '<section class="card"><h2>Pode colher hoje?</h2>' + (subs.length ? '<div class="scroll"><table class="stack"><thead><tr><th>Subparcela</th><th>Cultura no SIFITO</th><th>Situação</th><th>Produto</th></tr></thead><tbody>' + subs.map((s) => { const x = emIS[s.id]; return '<tr><td>' + esc(s.nome) + '</td><td>' + esc(cultSub(s) || '—') + '</td><td class="' + (x ? 'neg' : 'pos') + '">' + (x ? 'Não colher antes de ' + esc(INTL.data(x.fim)) : 'Sem intervalo de segurança em curso') + '</td><td>' + (x ? esc(x.p) + ' (' + esc(INTL.data(x.d)) + ')' : '') + '</td></tr>'; }).join('') + '</tbody></table></div>' : '<p class="mut">Sem subparcelas.</p>') + '</section>'
        + relHtml(rp) + '<div class="row"><button class="b" data-act="rel-fich" data-id="fitossanidade" data-f="pdf">Fitossanidade em PDF</button><button class="b" data-act="rel-fich" data-id="conformidade" data-f="pdf">Conformidade dos tratamentos em PDF</button><button class="b" data-act="rel-fich" data-id="caderno" data-f="pdf">Caderno de campo em PDF</button><a class="b" href="#sifito" style="display:inline-flex;align-items:center">Catálogo SIFITO</a></div>' };
  };

  // ---------- rega ----------
  const caudal = (s) => N(s.caudal_m3h) || (N(s.emissores) * N(s.debito_lh)) / 1000;
  AG.regaSetores = (setores) => AG.tabelaGen('setor', setores, [['nome', 'Setor'], [(o) => AG.subsTags(o.subs), 'Subparcelas'], ['sistema', 'Sistema'], [(o) => (N(o.emissores) ? fmt0.format(N(o.emissores)) : '—'), 'Emissores', 1], [(o) => (caudal(o) ? fmt2.format(caudal(o)) + ' m³/h' : '—'), 'Caudal', 1], ['origem', 'Origem']]);
  RENDER.rega = () => {
    const c = cfg(), h = hoje(), y = AG.campanhaAtual(), Sx = S();
    const setores = L('setor').sort((a, b) => String(a.nome).localeCompare(String(b.nome)));
    const sug = C.rega(Sx, AG.meteo(), h);
    const porSetor = AG.usaveis('setor').map((st) => { const ss = sug.filter((x) => (st.subs || []).includes(x.id)); const m3 = ss.reduce((t, x) => t + x.m3, 0); const q = caudal(st); return { st, m3, horas: q ? m3 / q : 0, mm: ss.length ? ss.reduce((t, x) => t + x.mm, 0) / ss.length : 0 }; });
    const rp = REL.gerar('rega', Sx, c, y, h, {});
    const m = AG.meteo();
    return { t: 'Rega', s: 'Plano de rega pela evapotranspiração, sistemas ligados e registos · ' + C.label(y), ctl: AG.campSelect() + ' <button class="b p" data-act="new-atv" data-tipo="rega">+ Rega ou fertirrega</button>',
      h: (setores.length ? '' : '<div class="banner">Ainda não há setores de rega. Crie-os em <a href="#cfgrega">Definições › Rega</a>.</div>')
        + '<section class="card"><h2>Plano de rega para os próximos dias</h2>' + (m && m.dias && m.dias.length ? '<p class="mut" style="margin-top:0">Necessidade = ET0 × Kc − 80 % da chuva prevista, com a previsão guardada em «Clima e tratamentos» (' + esc(m.local || '') + ').</p>' + (setores.length ? '<div class="scroll"><table class="stack"><thead><tr><th>Setor</th><th class="n">mm</th><th class="n">m³</th><th class="n">Horas de rega</th></tr></thead><tbody>' + porSetor.map((x) => '<tr><td>' + esc(x.st.nome) + '</td><td class="n">' + fmt1.format(x.mm) + '</td><td class="n">' + fmt0.format(x.m3) + '</td><td class="n">' + (x.horas ? fmt1.format(x.horas) + ' h' : 'indique o caudal') + '</td></tr>').join('') + '</tbody></table></div>' : '') + '<div class="scroll" style="margin-top:10px"><table class="stack"><thead><tr><th>Subparcela</th><th class="n">Kc</th><th class="n">ET0 (mm)</th><th class="n">Chuva (mm)</th><th class="n">Necessidade (mm)</th><th class="n">m³</th></tr></thead><tbody>' + sug.map((x) => '<tr><td>' + esc(x.nome) + '</td><td class="n">' + fmt2.format(x.kc) + '</td><td class="n">' + fmt1.format(x.et0) + '</td><td class="n">' + fmt1.format(x.chuva) + '</td><td class="n">' + fmt1.format(x.mm) + '</td><td class="n">' + fmt0.format(x.m3) + '</td></tr>').join('') + '</tbody></table></div>' : '<p class="mut">Peça a previsão do tempo em <a href="#clima">Clima e tratamentos</a> para calcular as necessidades de rega.</p>') + '</section>'
        + AG.relHtml(rp) };
  };

  // ---------- entidades ----------
  RENDER.entidades = () => {
    const todas = L('ent').sort((a, b) => String(a.nome).localeCompare(String(b.nome))), es = window.AGF ? AGF.aplicar('ent', todas, ['funcao'], (o) => [o.telefone, o.email, o.contacto, o.morada, ...(Array.isArray(o.contactos) ? o.contactos : []).flatMap((x) => [x.nome, x.telefone, x.email])].filter(Boolean).join(' ')) : todas;
    const com = (v, t) => (C.ivaOn(AG.cfg()) ? C.comIva(v, t) : N(v)), tC = C.taxasCompra(AG.S(), AG.cfg());
    const vendas = {}; L('venda').forEach((v) => { if (v.cliente) vendas[v.cliente] = (vendas[v.cliente] || 0) + com(v.valor, C.ivaVenda(v, AG.cfg())); });
    const compras = {}; L('compra').forEach((v) => { if (v.fornecedor) compras[v.fornecedor] = (compras[v.fornecedor] || 0) + com(v.valor, tC(v)); }); L('custo').forEach((v) => { if (v.fornecedor) compras[v.fornecedor] = (compras[v.fornecedor] || 0) + (C.ivaOn(AG.cfg()) && N(v.valor_iva) > 0 ? N(v.valor_iva) : com(v.valor, C.ivaCusto(v, AG.cfg()))); });
    return { t: 'Clientes e fornecedores', s: C.nq(todas.length, 'entidade', 'entidades'), ctl: '<button class="b p" data-act="new" data-col="ent">+ Entidade</button>',
      h: (window.AGF && todas.length > 1 ? '<div class="card">' + AGF.barra('ent', todas, ['funcao'], { ph: 'Procurar por nome, NIF, telefone ou e-mail…', total: es.length + ' de ' + todas.length + ' entidades' }) + '</div>' : '') + '<div class="card">' + (!es.length && todas.length ? '<p class="mut">Nenhuma entidade com estes filtros.</p>' : es.length ? AG.tabelaGen('ent', es, [['nome', 'Nome'], [(o) => (window.AGDR && AGDR.funcoesDe ? AGDR.funcoesDe(o) : [o.tipo]).join(', '), 'Funções'], ['nif', 'NIF'], ['telefone', 'Telefone'], ['email', 'E-mail'], [(o) => { const cs = Array.isArray(o.contactos) ? o.contactos : []; return cs.length ? cs.map((c) => esc((c.area && c.area !== 'Geral' ? c.area + ': ' : '') + (c.nome || c.telefone || c.email))).join('<br>') : esc(o.contacto || ''); }, 'Contactos'], [(o) => (vendas[o.nome] ? eur(vendas[o.nome]) : ''), 'Vendas', 1], [(o) => (compras[o.nome] ? eur(compras[o.nome]) : ''), 'Compras e custos', 1]]) : vazio('Sem entidades', 'Registe clientes, fornecedores, prestadores e técnicos.')) + '</div>'
 };
  };
  AG.ACTS['ir-bd'] = (b, ev) => { ev.preventDefault(); location.hash = 'definicoes'; setTimeout(() => { const x = $('#basedados'); if (x) x.scrollIntoView({ block: 'start' }); }, 120); };
  AG.ACTS['ent-criar'] = (b) => AG.abrirForm('ent', { nome: b.dataset.n, tipo: b.dataset.t });

  // ---------- definições: exploração e base de dados ----------
  const defBase = RENDER.definicoes;
  // os dados da unidade ficam em Unidade de produção e a base de dados na Administração (regra: nada técnico fora da administração)
  RENDER.definicoes = (c, h, al) => defBase(c, h, al);
  AG.cardExploracao = (c) => cardExploracao(c);
  AG.cardBD = () => cardBD();
  // Unidade de produção (como no sistema de referência): dados gerais, logótipo, certificações, empresa e localização.
  const CERTS = ['AB - Produção Biológica', 'PRODI - Produção Integrada', 'GlobalG.A.P.', 'GRASP', 'BRC Norma Global de Segurança Alimentar', 'IFS International Featured Standard', 'DOP Denominação de Origem Protegida', 'IGP Indicação Geográfica Protegida', 'ETG Especialidade Tradicional Garantida', 'Demeter', 'Rainforest Alliance', 'SPRING', 'LEAF Linking Environment And Farming', 'LocalGAP', 'Não OGM', 'FSMA PSR', 'SEDEX Supplier Ethical Data Exchange', 'Tesco NURTURE', 'Sistema de Clube de Produtores Continente', 'Field to Fork', 'ZERYA Resíduo Zero', 'UEA - Uso Eficiente da Água', 'PFO - Promoção de Fertilização Orgânica', 'ENR - Conservação do solo (enrelvamento)', 'SD - Conservação do solo (sementeira direta)', 'PB - Conservação do solo (pastagens biodiversas)', 'MPP - Maneio da pastagem permanente', 'FSC Forest Stewardship Council', 'PEFC', 'Outra'];
  const ORGS = ['AGRICERT', 'CERTIS', 'CODIMACO', 'SATIVA', 'Kiwa Sativa', 'Bureau Veritas', 'SGS', 'Ecocert', 'COTHN', 'COTR', 'DRAP Norte', 'DRAP Centro', 'DRAP Lisboa e Vale do Tejo', 'DRAP Alentejo', 'DRAP Algarve', 'DRADR Madeira', 'DRACA Açores', 'Associação de produtores', 'Outra'];
  const DISTRITOS = ['Aveiro', 'Beja', 'Braga', 'Bragança', 'Castelo Branco', 'Coimbra', 'Évora', 'Faro', 'Guarda', 'Leiria', 'Lisboa', 'Portalegre', 'Porto', 'Santarém', 'Setúbal', 'Viana do Castelo', 'Vila Real', 'Viseu', 'Região Autónoma dos Açores', 'Região Autónoma da Madeira'];
  AG.CERTS = CERTS;
  function cardExploracao(c) {
    const f = (k, l, t, x) => '<label>' + l + '<input name="' + k + '" type="' + (t || 'text') + '" value="' + esc(c[k] == null ? '' : c[k]) + '"' + (x || '') + '></label>';
    const sel = (k, l, xs) => '<label>' + l + '<select name="' + k + '"><option value=""></option>' + xs.map((v) => '<option' + (v === c[k] ? ' selected' : '') + '>' + esc(v) + '</option>').join('') + (c[k] && !xs.includes(c[k]) ? '<option selected>' + esc(c[k]) + '</option>' : '') + '</select></label>';
    const area = AG.usaveis('sub').reduce((t, s) => t + (Number(s.area_ha) || 0), 0);
    const certs = Array.isArray(c.certificacoes) ? c.certificacoes : [];
    const tit = (t) => '<h3 class="full sec-t">' + t + '</h3>';
    return '<section class="card"><h2>Dados da unidade de produção</h2><p class="mut" style="margin-top:0">O nome, o logótipo e as certificações aparecem no cabeçalho e no rodapé dos relatórios. A localização serve para a previsão do tempo.</p><form id="fexp" class="grid2" style="gap:12px">'
      + tit('Unidade de produção') + f('nome_exploracao', 'Nome da unidade de produção *', 'text', ' required') + f('titular', 'Administrador / titular') + '<label>Área (ha)<input value="' + esc(INTL.loc(area, 0, 3)) + '" disabled title="Soma das áreas das subparcelas em uso"></label>' + f('responsavel', 'Assistente técnico / aplicador') + f('codigo_interno', 'Código interno')
      + tit('Logótipo') + '<div class="full up-logo">' + (c.logo ? '<img src="' + esc(c.logo) + '" alt="Logótipo da unidade">' : '<span class="mut">Sem logótipo.</span>') + '<label class="b">Escolher imagem<input type="file" id="up-logo-f" accept="image/png,image/jpeg,image/webp,image/svg+xml" hidden></label>' + (c.logo ? '<button type="button" class="b" data-act="up-logo-tirar">Tirar</button>' : '') + '<input type="hidden" name="logo" value="' + esc(c.logo || '') + '"><input type="hidden" name="logo_r" value="' + esc(c.logo_r || '') + '"></div>'
      + tit('Certificações') + '<div class="full up-certs">' + certs.map(linhaCert).join('') + '<button type="button" class="b s" data-act="up-cert-mais">+ Adicionar certificação</button><input type="hidden" name="certificacoes" value="' + esc(JSON.stringify(certs)) + '"></div>'
      + tit('Empresa') + f('empresa', 'Nome da empresa (se for diferente)') + f('nif', 'NIF') + (INTL.eDe('PT') || c.nifap ? f('nifap', 'NIFAP') : '') + f('telefone', 'Telefone', 'tel') + f('email', 'E-mail', 'email')
      + tit('Localização') + '<label>País' + AGDR.selPais('pais_c', INTL.atual().pais) + '<small class="mut">Muda também a moeda, o fuso horário e os formatos que não escolheu à mão em <a href="#cfgpais">País, hora e moeda</a>.</small></label>' + (INTL.eDe('PT') ? sel('distrito', 'Distrito', DISTRITOS) : f('distrito', 'Região ou estado')) + f('morada', 'Morada') + f('cp', 'Código postal') + f('localidade', 'Cidade / localidade (para a previsão do tempo)') + f('freguesia', 'Freguesia') + f('lat', 'Latitude (opcional, mais exata)', 'number', ' step="any"') + f('lon', 'Longitude (opcional)', 'number', ' step="any"')
      + (AG.eAdmin && AG.eAdmin() ? tit('Catálogos') + f('sifito_url', 'Endereço do catálogo SIFITO (opcional)', 'url') : '')
      + '<div class="row full"><button class="b p" type="submit">Guardar</button><button class="b" type="button" data-act="up-cancelar">Cancelar</button></div></form></section>';
  }
  const linhaCert = (x) => '<div class="cert-l"><select data-cf="cert" aria-label="Certificação"><option value="">Certificação…</option>' + CERTS.map((v) => '<option' + (v === x.cert ? ' selected' : '') + '>' + esc(v) + '</option>').join('') + (x.cert && !CERTS.includes(x.cert) ? '<option selected>' + esc(x.cert) + '</option>' : '') + '</select><select data-cf="org" aria-label="Organismo"><option value="">Organismo…</option>' + ORGS.map((v) => '<option' + (v === x.org ? ' selected' : '') + '>' + esc(v) + '</option>').join('') + (x.org && !ORGS.includes(x.org) ? '<option selected>' + esc(x.org) + '</option>' : '') + '</select><input data-cf="codigo" placeholder="Código / referência" value="' + esc(x.codigo || '') + '"><input data-cf="inicio" type="date" aria-label="Início" value="' + esc(x.inicio || '') + '"><input data-cf="fim" type="date" aria-label="Fim" value="' + esc(x.fim || '') + '"><button type="button" class="b s x" data-act="up-cert-tirar" aria-label="Tirar">×</button></div>';
  const sincCert = (box) => { box.querySelector('[name=certificacoes]').value = JSON.stringify([...box.querySelectorAll('.cert-l')].map((l) => { const g = (k) => l.querySelector('[data-cf="' + k + '"]').value.trim(); return { cert: g('cert'), org: g('org'), codigo: g('codigo'), inicio: g('inicio'), fim: g('fim') }; }).filter((x) => x.cert)); };
  AG.ACTS['up-cert-mais'] = (b) => { b.insertAdjacentHTML('beforebegin', linhaCert({})); };
  AG.ACTS['up-cert-tirar'] = (b) => { const box = b.closest('.up-certs'); b.closest('.cert-l').remove(); sincCert(box); };
  document.addEventListener('change', (e) => { const box = e.target.closest && e.target.closest('.up-certs'); if (box) sincCert(box); });
  document.addEventListener('input', (e) => { const box = e.target.closest && e.target.closest('.up-certs'); if (box) sincCert(box); });
  // logótipo: reduzido a 320 px no lado maior (PNG, para manter a transparência), guardado na unidade
  AG.ON.change.push(async (e) => {
    if (e.id !== 'up-logo-f') return false; const fl = e.files[0]; e.value = ''; if (!fl) return true;
    try {
      const url = await new Promise((ok, ko) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = ko; r.readAsDataURL(fl); });
      const im = await new Promise((ok, ko) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ko(new Error('imagem inválida')); i.src = url; });
      const k = Math.min(1, 320 / Math.max(im.naturalWidth || 320, im.naturalHeight || 320)); const cv = document.createElement('canvas'); cv.width = Math.max(1, Math.round((im.naturalWidth || 320) * k)); cv.height = Math.max(1, Math.round((im.naturalHeight || 320) * k));
      cv.getContext('2d').drawImage(im, 0, 0, cv.width, cv.height);
      const d = cv.toDataURL('image/png'); const fm = document.getElementById('fexp');
      fm.querySelector('[name=logo]').value = d; fm.querySelector('[name=logo_r]').value = (cv.width / cv.height).toFixed(3);
      const box = fm.querySelector('.up-logo'); const old = box.querySelector('img, span.mut'); if (old) old.outerHTML = '<img src="' + d + '" alt="Logótipo da unidade">';
      toast('Logótipo escolhido. Carregue em Guardar.');
    } catch (er) { toast('Não consegui abrir a imagem (use PNG ou JPG).'); }
    return true;
  });
  AG.ACTS['up-logo-tirar'] = (b) => { const fm = b.closest('form'); fm.querySelector('[name=logo]').value = ''; fm.querySelector('[name=logo_r]').value = ''; const im = fm.querySelector('.up-logo img'); if (im) im.outerHTML = '<span class="mut">Sem logótipo.</span>'; b.remove(); };
  AG.ON.submit.fexp = async (f) => { const g = AG.ST.data.cfg.get('geral') || {}; const o = { ...g, id: 'geral' }; f.querySelectorAll('[name]').forEach((e) => { if (e.name === 'certificacoes') { try { o.certificacoes = JSON.parse(e.value || '[]'); } catch (x) { o.certificacoes = []; } return; } o[e.name] = e.type === 'number' ? (e.value === '' ? '' : Number(e.value)) : e.value.trim(); }); if (o.pais_c) o.pais = INTL.nomePais(o.pais_c, 'pt'); await gravar('cfg', o); if (o.sifito_url !== g.sifito_url) { SIF.estado = 'por carregar'; } AG.UP_EDITAR = false; toast('Dados da unidade guardados.');
    // o nome também muda na lista das unidades (a equipa e a administração veem o mesmo nome)
    const u = AGDR.minhaUnidade && AGDR.minhaUnidade(), nome = String(o.nome_exploracao || '').trim().slice(0, 120);
    if (u && u.papel === 'dono' && nome && nome !== u.nome && !AG.DEMO && !AG.APOIO && cli() && cli().sessao) cli().nomeExploracao(u.id, nome).then(() => { u.nome = nome; render(); }, () => {});
    render(); };

  // Base de dados PostgreSQL (Supabase).
  const BD = { conf: null, cli: null, exps: null, membros: null, estado: '', erro: '', sujos: new Set(ls.get('sb_sujos') || []), a: false };
  const bdConf = () => { const l = ls.get('sb_conf') || {}; const sb = CONF.supabase || {}; return { url: l.url || sb.url || '', chave: l.chave || sb.chave || '', exp: AG.APOIO ? AG.APOIO.exp : l.exp || '' }; };
  const cli = () => { if (AG.DEMO) return null; const c = bdConf(); if (!c.url || !c.chave) return null; if (!BD.cli || BD.cli._u !== c.url + c.chave) { BD.cli = SB.criar({ url: c.url, chave: c.chave, guarda: { ler: () => ls.get('sb_sess'), gravar: (s) => ls.set('sb_sess', s) } }); BD.cli._u = c.url + c.chave; } return BD.cli; };
  // a lista do que falta enviar é partilhada pelos separadores: cada um só tira dela o que ele próprio enviou
  const guardaSujos = (enviados) => { const x = new Set(ls.get('sb_sujos') || []); (enviados || []).forEach((k) => x.delete(k)); BD.sujos.forEach((k) => x.add(k)); ls.set('sb_sujos', [...x]); };
  AG.HOOK.gravou.push((col, id) => { if (AG.ST.db) return; BD.sujos.add(col + '|' + id); guardaSujos(); const c = bdConf(); if (c.exp && ls.get('sb_sess')) { clearTimeout(BD.t); BD.t = setTimeout(() => bdSync(true), 3000); } });
  async function bdSync(silencioso) {
    if (!AG.ST.meta) { if (!AG.ST.db) setTimeout(() => bdSync(silencioso), 700); return false; } // os registos deste dispositivo ainda não foram lidos
    const c = bdConf(), k = cli(); if (!AG.ST.meta.exp && c.exp) AG.ST.meta = { exp: c.exp, desde: '' };
    // M: a unidade dos registos deste separador; muda de objeto quando se abre outra
    const M = AG.ST.meta, exp = M.exp; if (!k || !k.sessao || !exp || AG.ST.db) return false;
    if (BD.a) return false; BD.a = true; BD.estado = 'a sincronizar';
    let ok = false, novo = true; const erroAntes = BD.erro || '';
    try {
      const desde = M.desde || '';
      const linhas = await k.puxar(exp, desde);
      if (AG.ST.meta !== M) throw new Error('mudou de unidade');
      const n = SB.juntar(linhas, AG.ST.data, AG.ST.tomb, AG.COLS);
      const max = linhas.reduce((m, l) => (String(l.servidor_em) > m ? String(l.servidor_em) : m), desde);
      // só vai para a base de dados o que esta pessoa pode editar (o resto fica neste dispositivo)
      const pg = (window.AGDR && AGDR.podeGravar) || (() => true), pm = (window.AGDR && AGDR.pode) || (() => true);
      const enviar = SB.pendentes(BD.sujos, AG.ST.data, AG.ST.tomb).filter((l) => (l.apagado ? pm('', 'e') : pg(l.colecao, l.dados)));
      const enviados = [...BD.sujos], foi = new Map(enviar.map((l) => [l.colecao + '|' + l.id, l.atualizado]));
      if (enviar.length) await k.empurrar(exp, enviar);
      if (AG.ST.meta !== M) throw new Error('mudou de unidade');
      // o que voltou a mudar enquanto se enviava fica para o envio seguinte
      const agora = (x) => { const i = x.indexOf('|'), col = x.slice(0, i), id = x.slice(i + 1), o = AG.ST.data[col] && AG.ST.data[col].get(id); return o ? o.atualizado : (AG.ST.tomb[col] || {})[id]; };
      const feitos = enviados.filter((x) => !foi.has(x) || !agora(x) || agora(x) === foi.get(x)); feitos.forEach((x) => BD.sujos.delete(x)); guardaSujos(feitos);
      if (BD.sujos.size) { clearTimeout(BD.t); BD.t = setTimeout(() => bdSync(true), 1500); }
      const apAntes = JSON.stringify(AG.ST.tomb); M.desde = max; AG.ST.tomb = SB.fundirTomb(AG.ST.tomb, ls.get('tomb')); const apAgora = JSON.stringify(AG.ST.tomb);
      // Sem nada de novo, não volta a gravar no navegador a cópia inteira dos registos nem a desenhar a página.
      novo = !M.lido || n > 0 || enviados.length > 0 || max !== desde || apAgora !== apAntes;
      if (novo) { ls.set('tomb', AG.ST.tomb); AG.guardarLocal(); }
      ok = true; BD.erro = ''; M.lido = true;
      ls.set('sb_stat', { at: new Date().toISOString(), ok: true, rec: n, env: enviar.length });
      if (!silencioso) toast('Base de dados sincronizada: ' + n + ' recebidos, ' + enviar.length + ' enviados.');
    } catch (e) { if (AG.ST.meta !== M) { BD.a = false; BD.estado = ''; return bdSync(true); } if (e.status === 403) setTimeout(() => reverPerfil(0.05), 0); BD.erro = e.status === 401 ? 'sessão expirada: entre de novo' : e.message || 'sem ligação'; ls.set('sb_stat', { at: new Date().toISOString(), ok: false, msg: BD.erro }); if (!silencioso) toast('Sincronização falhou: ' + BD.erro); }
    BD.a = false; BD.estado = '';
    if (novo || !silencioso || (BD.erro || '') !== erroAntes || /^#(admin|conta|dados|definicoes)/.test(location.hash)) render(); // nestas páginas vê-se o estado da sincronização
    if (ok && window.AGDR && AGDR.ANX) AGDR.ANX.enviarPendentes().catch(() => {}); // anexos que só estão neste dispositivo
    return ok;
  }
  AG.bdSync = bdSync;
  // até à versão 83 esta data guardava-se à parte dos registos, e outro separador podia adiantá-la
  try { if (!AG.DEMO) Object.keys(localStorage).filter((x) => /^ag:(apoio_[0-9a-f-]+_)?sb_desde_/.test(x)).forEach((x) => localStorage.removeItem(x)); } catch (e) { /* sem armazenamento */ }
  AG.bdCli = cli; AG.bdConf = bdConf;
  // Depois de entrar: se a conta ainda não tem exploração escolhida neste dispositivo, escolhe a única que tem
  // ou cria uma e envia os registos deste dispositivo. Com várias, pede para escolher em «A minha conta › Equipa».
  BD.auto = '';
  AG.bdAuto = async () => {
    const k = cli(); if (!k || !k.sessao || AG.APOIO || AG.DEMO || bdConf().exp || BD.auto === 'a') return;
    BD.auto = 'a'; render();
    try {
      const pf = await k.perfil(), xs = pf.exploracoes || []; // só as unidades desta pessoa (um administrador lê as de todos)
      let exp = null;
      // Com uma só unidade abre-a logo; sem nenhuma ou com várias, a pessoa escolhe ou cria em «Unidades de exploração».
      if (xs.length === 1) exp = xs[0];
      // com várias, abre a última em que trabalhou (neste ou noutro dispositivo)
      if (!exp && xs.length > 1) { let ult = AGDR.ultimaUnidade ? AGDR.ultimaUnidade() : ''; if (!ult) ult = pf.ultima_exploracao || ''; exp = xs.find((x) => x.id === ult) || null; }
      if (exp) { BD.auto = 'feito'; await trocarUnidade(exp.id, { semIr: true }); }
      else BD.auto = 'escolher';
    } catch (e) { BD.auto = 'erro'; BD.erro = e.message; }
    render();
  };
  AG.bdEstado = () => BD.auto;
  // Abre outra unidade de exploração neste dispositivo. Os registos de outra unidade (ou de outra conta) apagam-se
  // deste dispositivo antes de receber os da unidade nova, para nunca se misturarem; os registos feitos antes de
  // ter conta (sem unidade) vão para a primeira unidade que se abrir.
  async function trocarUnidade(id, op) {
    op = op || {}; const c = bdConf(); if (AG.APOIO || !id) return;
    if (c.exp === id && !op.novo) { if (AGDR.marcarUnidade) AGDR.marcarUnidade(id); if (!op.semIr) location.hash = 'painel'; return; }
    if (c.exp && BD.sujos.size) { await bdSync(true); if (BD.sujos.size) { toast('A unidade aberta ainda está a enviar ' + BD.sujos.size + ' alterações para a sua conta. Tente de novo dentro de momentos.'); render(); return; } }
    const dono = ls.get('local_exp'), temDados = AG.COLS.some((col) => AG.ST.data[col].size);
    if (c.exp || (dono && dono !== id)) { AG.limparLocal(); BD.sujos.clear(); ls.set('sb_sujos', []); }
    else if (temDados) AG.COLS.forEach((col) => AG.ST.data[col].forEach((o, x) => BD.sujos.add(col + '|' + x)));
    guardaSujos();
    const conf = ls.get('sb_conf') || {};
    ls.set('sb_conf', { ...conf, url: c.url, chave: c.chave, exp: id }); ls.set('local_exp', id); AG.ST.meta = { exp: id, desde: '' };
    { const p = AGDR.contaPerfil && AGDR.contaPerfil(), m = p && (p.exploracoes || []).find((x) => x.id === id); if (m) AG.ST.meta.acesso = assinatura(m); }
    if (AGDR.marcarUnidade) AGDR.marcarUnidade(id);
    BD.membros = null; BD.exps = null;
    if (!op.semIr) location.hash = 'painel';
    await bdSync(true); render();
  }
  AG.trocarUnidade = trocarUnidade;
  // Outra pessoa pode retirar-lhe o acesso à unidade, mudar-lhe as permissões ou apagar a unidade. O que deixou de poder ver sai
  // também deste dispositivo, e o que passou a poder ver é recebido desde o início (corre sempre que o perfil é lido).
  const assinatura = (m) => m.papel + '|' + JSON.stringify(m.permissoes || null);
  AG.bdAcesso = async (p) => {
    BD.visto = Date.now();
    if (AG.APOIO || AG.DEMO || !p || p.admin || !Array.isArray(p.exploracoes)) return;
    if (!AG.ST.meta) { if (!AG.ST.db) setTimeout(() => AG.bdAcesso(p), 700); return; }
    const exp = bdConf().exp, M = AG.ST.meta; if (!exp || M.exp !== exp) return;
    const m = p.exploracoes.find((x) => x.id === exp);
    if (!m) {
      const nome = (AG.cfg() || {}).nome_exploracao || '', n = AG.bdLargar();
      location.hash = 'unidades'; toast('Já não tem acesso à unidade de exploração' + (nome ? ' «' + nome + '»' : '') + ': o proprietário retirou-lhe o acesso ou apagou-a.' + (n ? ' Alterações que não chegaram a ser guardadas: ' + n + '.' : '')); render(); return;
    }
    const sig = assinatura(m); if (M.acesso === sig) return;
    if (M.acesso || m.papel !== 'dono') {
      if (BD.a) { setTimeout(() => AG.bdAcesso(p), 700); return; }
      if (BD.sujos.size && !(await bdSync(true))) return; // primeiro envia o que falta; sem ligação, tenta-se na próxima leitura
      if (AG.ST.meta !== M || BD.sujos.size) return;
      AG.limparLocal(); AG.ST.meta = { exp, desde: '', acesso: sig }; await bdSync(true);
    } else { M.acesso = sig; AG.guardarLocal(); }
  };
  // Ao sair da conta: sem alterações por enviar, os registos saem deste dispositivo (outra pessoa pode entrar a seguir).
  AG.bdSairLimpo = () => { const pend = BD.sujos.size; const conf = ls.get('sb_conf') || {}; ls.set('sb_conf', { url: conf.url, chave: conf.chave }); AG.ST.meta = { exp: '', desde: '' }; BD.auto = ''; BD.exps = null; BD.membros = null; if (!pend) { AG.limparLocal(); ls.set('local_exp', null); } return pend; };
  // o que faltava enviar já não pode chegar à conta (acesso retirado ou conta apagada): sai tudo deste navegador
  AG.bdLargar = () => { const n = BD.sujos.size; clearTimeout(BD.t); BD.sujos.clear(); ls.set('sb_sujos', []); AG.bdSairLimpo(); return n; };
  async function bdExps() { const k = cli(); if (!k || !k.sessao) return; try { BD.exps = await k.exploracoes(); const c = bdConf(); if (c.exp) BD.membros = await k.membros(c.exp); } catch (e) { BD.erro = e.message; BD.exps = []; } render(); }
  function cardBD() {
    if (AG.ST.db || AG.DEMO) return '';
    const c = bdConf(), k = cli(), s = k && k.sessao, st = ls.get('sb_stat');
    const f = (n, l, t, v, ph) => '<label style="display:flex;flex-direction:column;gap:4px;font-size:14px;color:var(--mut)">' + l + '<input name="' + n + '" type="' + (t || 'text') + '" value="' + esc(v || '') + '" placeholder="' + esc(ph || '') + '" autocomplete="' + (t === 'password' ? 'current-password' : t === 'email' ? 'email' : 'off') + '"></label>';
    const tec = !c.url || (AG.eAdmin && AG.eAdmin());
    let h = tec ? '<section class="card" id="basedados"><h2>Base de dados (PostgreSQL)</h2><p class="mut" style="margin-top:0">Guarda todos os registos numa base de dados PostgreSQL no Supabase, com contas de utilizador, várias pessoas na mesma exploração (proprietário, editor, leitor) e consultas em SQL.</p>' : '<section class="card" id="basedados"><h2>Conta e exploração</h2><p class="mut" style="margin-top:0">Os registos ficam guardados na sua conta, na internet, e a equipa vê sempre os mesmos dados.</p>';
    if (!c.url || !c.chave) return h + '<form id="fbdconf" class="grid2" style="gap:12px">' + f('url', 'Endereço do projeto Supabase', 'url', c.url, 'https://xxxx.supabase.co') + f('chave', 'Chave pública (anon / publishable)', 'text', c.chave, 'eyJ… ou sb_publishable_…') + '<div><button class="b p" type="submit">Ligar</button></div></form><p class="mut" style="font-size:13px">Crie o projeto em supabase.com, corra o ficheiro db/schema.sql no SQL Editor e copie o endereço e a chave pública em Project Settings › API.</p></section>';
    if (tec) h += '<p style="font-size:14px">Projeto: <b>' + esc(c.url.replace(/^https?:\/\//, '')) + '</b> <button class="b s" data-act="bd-desligar">Mudar</button></p>';
    if (!s) return h + '<form id="fbdentrar" class="grid2" style="gap:12px">' + f('email', 'E-mail', 'email') + f('senha', 'Palavra-passe', 'password') + '<div class="row"><button class="b p" type="submit" name="acao" value="entrar">Entrar</button><button class="b" type="submit" name="acao" value="registar">Criar conta</button></div></form>' + (BD.erro ? '<p class="neg">' + esc(BD.erro) + '</p>' : '') + '</section>';
    if (BD.exps == null) { BD.exps = []; bdExps(); }
    h += '<p style="font-size:14px">Ligado como <b>' + esc((s.user && s.user.email) || '') + '</b> <button class="b s" data-act="bd-sair">Sair</button></p>';
    if (AG.APOIO) return h + '<p style="font-size:14px">Modo de apoio: ligado como <b>' + esc((s.user && s.user.email) || '') + '</b> à exploração do utilizador. As alterações vão diretamente para a conta dele.</p><div class="row"><button class="b p" data-act="bd-sync">Sincronizar agora</button></div></section>';
    h += '<div class="row" style="align-items:flex-end;gap:10px"><label style="flex:1;min-width:220px">Exploração<select id="bd-exp"><option value="">— escolher —</option>' + (BD.exps || []).map((x) => '<option value="' + esc(x.id) + '"' + (x.id === c.exp ? ' selected' : '') + '>' + esc(x.nome) + '</option>').join('') + '</select></label><form id="fbdnova" class="row" style="gap:6px"><input name="nome" placeholder="Nova exploração" style="max-width:220px"><button class="b" type="submit">Criar</button></form></div>';
    if (c.exp) {
      h += '<div class="row" style="margin-top:12px"><button class="b p" data-act="bd-sync"' + (BD.a ? ' disabled' : '') + '>' + (BD.a ? 'A sincronizar…' : 'Sincronizar agora') + '</button><span class="mut" style="font-size:14px">' + (BD.sujos.size ? 'a enviar ' + BD.sujos.size + ' alterações · ' : '') + (st ? 'última: ' + esc(AG.dataHora(st.at)) + (st.ok ? ' (' + st.rec + ' recebidos, ' + st.env + ' enviados)' : ' · falhou: ' + esc(st.msg)) : '') + '</span></div>';
      h += '<h3 style="margin:16px 0 6px">Pessoas com acesso</h3>' + ((BD.membros || []).length ? '<ul style="margin:0 0 8px;padding-left:20px">' + BD.membros.map((m) => '<li>' + esc(m.email || m.user_id) + ' · ' + esc(m.papel === 'dono' ? 'proprietário' : m.papel) + '</li>').join('') + '</ul>' : '') + '<form id="fbdconv" class="row" style="gap:6px"><input name="email" type="email" placeholder="e-mail da pessoa" style="max-width:260px"><select name="papel" style="max-width:140px"><option>editor</option><option>leitor</option><option value="dono">proprietário</option></select><button class="b" type="submit">Convidar</button></form>';
    }
    return h + (BD.erro ? '<p class="neg">' + esc(BD.erro) + '</p>' : '') + '</section>';
  }
  AG.ON.submit.fbdconf = async (f) => { const url = f.elements.url.value.trim(), chave = f.elements.chave.value.trim(); if (!/^https:\/\//.test(url) || !chave) { toast('Indique o endereço https:// e a chave pública.'); return; } ls.set('sb_conf', { url, chave }); AG.ST.meta = { exp: '', desde: '' }; BD.cli = null; render(); };
  AG.ON.submit.fbdentrar = async (f, ev) => {
    const email = f.elements.email.value.trim(), senha = f.elements.senha.value, acao = (ev && ev.submitter && ev.submitter.value) || 'entrar';
    if (!email || !senha) { toast('Indique o e-mail e a palavra-passe.'); return; }
    try { const k = cli(); if (acao === 'registar') { const j = await k.registar(email, senha); if (!j.access_token) { toast('Conta criada. Confirme o e-mail que recebeu e depois entre.'); return; } } else await k.entrar(email, senha); BD.erro = ''; BD.exps = null; toast('Sessão iniciada.'); }
    catch (e) { BD.erro = /invalid login/i.test(e.message) ? 'E-mail ou palavra-passe errados.' : /not confirmed/i.test(e.message) ? 'Confirme primeiro o e-mail.' : e.message; }
    render();
  };
  AG.ON.submit.fbdnova = async (f) => { const nome = f.elements.nome.value.trim(); if (!nome || AG.APOIO) return; try { const x = await cli().criarExploracao(nome); BD.exps = null; await trocarUnidade(x.id, { novo: true, semIr: true }); toast('Unidade de exploração criada.'); if (window.AGDR && AGDR.contaRecarregar) AGDR.contaRecarregar(); } catch (e) { BD.erro = e.message; render(); } };
  AG.ON.submit.fbdconv = async (f) => { const c = bdConf(); try { const r = await cli().convidar(c.exp, f.elements.email.value.trim(), f.elements.papel.value); toast(String(r || 'Feito.')); BD.membros = await cli().membros(c.exp); } catch (e) { toast('Não foi possível convidar: ' + e.message); } render(); };
  AG.ON.change.push(async (e) => {
    if (e.id !== 'bd-exp') return false;
    if (AG.APOIO) return true;
    if (e.value) { await trocarUnidade(e.value, { semIr: true }); bdExps(); }
    return true;
  });
  Object.assign(AG.ACTS, {
    'bd-sync': async () => { await bdSync(false); },
    'bd-sair': () => { const k = cli(); AG.bdSairLimpo(); if (k) k.sair(); render(); },
    'bd-desligar': () => { ls.set('sb_conf', {}); AG.ST.meta = { exp: '', desde: '' }; BD.cli = null; BD.exps = null; render(); },
  });
  // Sincroniza ao abrir, ao voltar a ter rede e de 2 em 2 minutos com a página visível.
  setTimeout(() => bdSync(true), 1500);
  window.addEventListener('online', () => bdSync(true));
  window.addEventListener('agrodr-rede', () => bdSync(true)); // a Internet voltou
  // Outro separador do mesmo navegador: se guardou alterações, este recebe-as; se abriu outra unidade (ou saiu da conta),
  // este envia o que lhe falta para a unidade dele e recarrega, sem interromper uma janela aberta.
  let aMudar = false;
  window.addEventListener('storage', (e) => {
    if (AG.DEMO || AG.APOIO || !AG.ST.meta) return;
    if (e.key === 'ag:sb_stat') { let s = null; try { s = JSON.parse(e.newValue); } catch (x) { /* sem estado */ } if (s && s.ok && s.env) { clearTimeout(BD.tv); BD.tv = setTimeout(() => bdSync(true), 400); } return; }
    if (e.key !== 'ag:sb_conf' || aMudar || !AG.ST.meta.exp || bdConf().exp === AG.ST.meta.exp) return;
    aMudar = true; const ir = () => { if (bdConf().exp === (AG.ST.meta || {}).exp) { aMudar = false; return; } if (document.querySelector('dialog[open]')) { setTimeout(ir, 1500); return; } location.reload(); };
    (BD.sujos.size ? bdSync(true).catch(() => {}) : Promise.resolve()).then(() => setTimeout(ir, 300));
  });
  // de 5 em 5 minutos volta a ler o perfil: as permissões podem ter mudado
  const reverPerfil = (min) => { if (AG.DEMO || AG.APOIO || !window.AGDR || !AGDR.contaRecarregar || !cli() || !cli().sessao || Date.now() - (BD.visto || 0) < min * 60000) return; BD.visto = Date.now(); AGDR.contaRecarregar(); };
  setInterval(() => { if (document.visibilityState === 'visible') { bdSync(true); reverPerfil(5); } }, 120000);

  // Automatismo novo na lista das definições.
  render();
})();
