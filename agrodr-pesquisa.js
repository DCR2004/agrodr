// AgroDR · pesquisa em todo o sistema: menus, relatórios, fichas, registos e documentos da unidade aberta.
// Abre pela lupa do cimo da página (ou com a tecla «/» ou Ctrl+K). Só procura no que a pessoa pode ver.
(function (C) {
  'use strict';
  const AG = window.AG, AGDR = window.AGDR; if (!AG || !AGDR || !C) return;
  const { L, esc, ST } = AG, N = C.N, norm = (s) => String(s == null ? '' : s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim(), dt = (s) => (s ? INTL.data(String(s).slice(0, 10)) : ''), I = (k, s) => AGDR.ICON(k, s || 20), kg = (v) => INTL.loc(Math.round(N(v))) + ' kg', MAX = 6;
  const LUPA = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l5 5"/></svg>';
  const EXTRA = [['alertas', 'Alertas'], ['relatorios', 'Relatórios'], ['ficheiros', 'Anexos']];
  let IX = null, SEL = 0, MAIS = {};

  // cada resultado: { g: grupo, t: título, s: linha de baixo, q: texto onde se procura, a: atributos do botão, d: data, ic }
  const doc = (d) => [d, dt(d), String(d || '').slice(0, 4)].join(' ');
  function indice() {
    const out = [], S = ST.data, nome = (col, id) => { const o = S[col] && S[col].get(id); return o ? o.nome || '' : ''; }, subs = (ids) => (ids || []).map((x) => nome('sub', x)).filter(Boolean).join(', ');
    const p = (g, o, t, s, mais, a, ic, d) => out.push({ g, t: t || '—', s: s || '', q: norm([t, s, mais, d ? doc(d) : ''].join(' ')), qt: norm(t), a, ic, d: d || '' }), ed = (col, o) => 'data-act="edit" data-col="' + col + '" data-id="' + esc(o.id) + '"';
    const existe = new Set(AG.VIEWS.map((x) => x[0])), nm = (k) => AGDR.NOMES[k] || (AG.VIEWS.find((x) => x[0] === k) || [k, k])[1], vistos = new Set();
    AGDR.MENU.forEach(([ic, t, ks]) => ks.forEach((k) => { if (!existe.has(k) || !AGDR.podeVer(k) || (AG.DEMO && /^(conta|admin|importados|dados)$/.test(k))) return; vistos.add(k); p('Menus', {}, nm(k), t, INTL.t(nm(k)) + ' ' + INTL.t(t), 'data-pq="' + k + '"', ic); }));
    EXTRA.forEach(([k, t]) => { if (existe.has(k) && !vistos.has(k) && AGDR.podeVer(k)) p('Menus', {}, t, '', INTL.t(t), 'data-pq="' + k + '"', k === 'alertas' ? 'sino' : k); });
    if (window.REL && REL.LISTA && (!AGDR.podeExportar || AGDR.podeExportar(''))) REL.LISTA.forEach(([id, t, s]) => p('Relatórios', {}, t, '', s + ' ' + INTL.t(t), 'data-pqr="' + esc(id) + '"', 'relatorios'));
    // fichas
    const ficha = (col, tipo, ic, s, mais) => L(col).forEach((o) => p('Fichas', o, o.nome, [tipo, s ? s(o) : ''].filter(Boolean).join(' · '), (mais ? mais(o) : '') + ' ' + INTL.t(tipo) + ' ' + (o.notas || ''), ed(col, o), ic));
    ficha('sub', 'Subparcela', 'planta', (o) => [o.cultura, o.variedade, o.parcela].filter(Boolean).join(' · '), (o) => [o.grupo, o.parcelario].join(' ')); ficha('parc', 'Parcela', 'planta', null, (o) => o.parcelario || ''); ficha('zona', 'Zona homogénea', 'planta', (o) => subs(o.subs));
    ficha('prod', 'Produto', 'fertilizacao', (o) => [o.tipo, o.substancia].filter(Boolean).join(' · '), (o) => [o.num_aut, o.titular, o.func, o.formulacao].join(' ')); ficha('ent', 'Entidade', 'conta', (o) => [o.funcoes || o.tipo, o.nif].filter(Boolean).join(' · '), (o) => [o.contacto, o.telefone, o.email, o.morada].join(' '));
    ficha('trab', 'Trabalhador', 'maodeobra', (o) => o.funcao || o.tipo || '', (o) => [o.num_aplicador, o.telefone, o.email].join(' ')); ficha('maq', 'Máquina ou alfaia', 'operacao', (o) => o.tipo || '', (o) => [o.matricula, o.marca, o.modelo].join(' ')); ficha('setor', 'Setor de rega', 'rega', (o) => subs(o.subs), (o) => o.contador || ''); ficha('contador', 'Contador de rega', 'rega', (o) => o.codigo || '');
    // caderno de campo
    L('atv').forEach((a) => { const tp = C.TIPOS[a.tipo] || a.tipo, pr = (a.prods || []).map((l) => nome('prod', l.p)).filter(Boolean).join(', '); p('Caderno de campo', a, [a.operacao || tp, subs(a.subs)].filter(Boolean).join(' · '), [AG.quandoTxt(a), a.fruta ? a.fruta + (N(a.kg) ? ' ' + kg(a.kg) : '') : '', pr, a.lote].filter(Boolean).join(' · '), [tp, INTL.t(tp), a.alvo, a.estado, a.notas, a.num, a.codigo, a.tipo_analise, (a.trab || []).map((l) => nome('trab', l.t)).join(' '), (a.maq || []).map((l) => nome('maq', l.m)).join(' ')].join(' '), ed('atv', a), AGDR.TIPO_ICON[a.tipo] || 'atividades', a.data); });
    L('rec').forEach((r) => p('Caderno de campo', r, ['Recomendação ' + (r.num || ''), subs(r.subs)].filter(Boolean).join(' · '), [dt(r.data), r.estado, String(r.produtos || '').replace(/\n/g, ', ')].filter(Boolean).join(' · '), [r.alvo, r.tecnico, r.notas, r.tipo].join(' '), ed('rec', r), 'fitossanidade', r.data));
    L('tarefa').forEach((r) => p('Caderno de campo', r, r.titulo, ['Tarefa', dt(r.data), r.resp].filter(Boolean).join(' · '), subs(r.subs) + ' ' + (r.notas || ''), ed('tarefa', r), 'atividades', r.data));
    // documentos, vendas, compras e custos (o que nasceu de um documento aparece no documento)
    const dosDocs = new Set(); L('doc').forEach((d) => { if (AGDR.docLigados) try { AGDR.docLigados(d).forEach(([c, o]) => dosDocs.add(c + ':' + o.id)); } catch (e) { /* documento incompleto */ } p('Documentos, vendas e custos', d, [d.tipo_doc || 'Documento', d.codigo].filter(Boolean).join(' '), [dt(d.data), d.entidade, (d.linhas || []).map((l) => l.fruta || l.produto).filter(Boolean).slice(0, 4).join(', ')].filter(Boolean).join(' · '), [d.tipo_mov, d.nif, d.notas, (d.linhas || []).map((l) => [l.produto, l.lote].join(' ')).join(' '), (d.servicos || []).map((l) => l.desc).join(' ')].join(' '), ed('doc', d), 'relatorios', d.data); });
    const v2 = (o, com) => (N(o.valor) > 0 ? AG.eur2(com) : ''), cf = AG.cfg(), so = (col) => L(col).filter((o) => !dosDocs.has(col + ':' + o.id));
    so('venda').forEach((v) => p('Documentos, vendas e custos', v, 'Venda · ' + [v.fruta, N(v.kg) ? kg(v.kg) : ''].filter(Boolean).join(' '), [dt(v.data), v.cliente, v.doc, v2(v, C.comIva(v.valor, C.ivaVenda(v, cf)))].filter(Boolean).join(' · '), [v.lote, v.notas].join(' '), ed('venda', v), 'custos', v.data));
    so('compra').forEach((v) => p('Documentos, vendas e custos', v, 'Compra · ' + nome('prod', v.prod), [dt(v.data), v.fornecedor, v.doc].filter(Boolean).join(' · '), [v.lote].join(' '), ed('compra', v), 'custos', v.data));
    so('custo').forEach((v) => p('Documentos, vendas e custos', v, v.desc || 'Custo', [dt(v.data), v.cat, v.fornecedor].filter(Boolean).join(' · '), [v.tipo, v.doc, v.notas, subs(v.subs)].join(' '), ed('custo', v), 'custos', v.data));
    L('receita').forEach((v) => p('Documentos, vendas e custos', v, v.desc || 'Receita', [dt(v.data), v.tipo].filter(Boolean).join(' · '), 'receita ' + subs(v.subs), ed('receita', v), 'custos', v.data)); L('inv').forEach((v) => p('Documentos, vendas e custos', v, v.desc || 'Investimento', [dt(v.data), v.cat].filter(Boolean).join(' · '), 'investimento', ed('inv', v), 'custos', v.data));
    L('fixo').forEach((v) => p('Documentos, vendas e custos', v, v.desc, ['Custo que se repete', v.fornecedor].filter(Boolean).join(' · '), v.tipo || '', ed('fixo', v), 'custos')); L('entrega').forEach((v) => p('Caderno de campo', v, 'Entrega de embalagens vazias', [dt(v.data), v.local, v.comprovativo].filter(Boolean).join(' · '), v.notas || '', ed('entrega', v), 'fitossanidade', v.data));
    L('anexo').forEach((v) => p('Anexos', v, v.nome || 'Anexo', dt(v.data || v.criado), [v.desc, v.notas, v.categoria].join(' '), 'data-act="anx-abrir" data-id="' + esc(v.id) + '"', 'ficheiros', String(v.data || v.criado || '').slice(0, 10)));
    return out;
  }
  // todas as palavras têm de aparecer; conta mais se o título começar por elas; em igualdade, o mais recente primeiro
  AGDR.pesquisar = (txt, ix) => {
    const ps = norm(txt).split(' ').filter(Boolean); if (!ps.length) return []; const xs = [];
    (ix || indice()).forEach((r) => { let v = 0; for (const w of ps) { const i = r.q.indexOf(w); if (i < 0) return; const j = r.qt.indexOf(w); v += j === 0 ? 6 : j > 0 && r.qt[j - 1] === ' ' ? 4 : j > 0 ? 2 : r.q[i - 1] === ' ' || !i ? 1 : 0; } xs.push({ r, v }); });
    const G = ['Menus', 'Fichas', 'Caderno de campo', 'Documentos, vendas e custos', 'Relatórios', 'Anexos'], m = new Map(); xs.sort((a, b) => b.v - a.v || (a.r.d < b.r.d ? 1 : a.r.d > b.r.d ? -1 : String(a.r.t).localeCompare(String(b.r.t), 'pt'))).forEach((x) => { const g = m.get(x.r.g) || { g: x.r.g, v: x.v, xs: [] }; g.xs.push(x.r); m.set(x.r.g, g); });
    return [...m.values()].sort((a, b) => b.v - a.v || G.indexOf(a.g) - G.indexOf(b.g));
  };
  const D = document.createElement('dialog'); D.id = 'pesq'; D.setAttribute('aria-label', 'Pesquisar'); document.body.appendChild(D);
  const desenhar = () => {
    const i = D.querySelector('input'), r = D.querySelector('.pq-r'); if (!i || !r) return; const gs = AGDR.pesquisar(i.value, IX || (IX = indice())), tot = gs.reduce((t, g) => t + g.xs.length, 0);
    r.innerHTML = !norm(i.value) ? '<p class="mut">Escreva parte de um nome, menu, produto, lote, documento, cliente ou data (por exemplo 07/2026).</p>' : !tot ? '<p class="mut">Nada encontrado. Experimente menos palavras ou só parte da palavra.</p>'
      : gs.map((g) => { const n = MAIS[g.g] ? 200 : MAX; return '<section><h3>' + g.g + ' <span class="mut">' + INTL.loc(g.xs.length) + '</span></h3>' + g.xs.slice(0, n).map((x) => '<button type="button" class="pq-i" ' + x.a + '>' + I(x.ic) + '<span><b>' + esc(x.t) + '</b>' + (x.s ? '<small>' + esc(x.s) + '</small>' : '') + '</span></button>').join('') + (g.xs.length > n && n === MAX ? '<button type="button" class="b s" data-pqm="' + esc(g.g) + '">Ver mais ' + INTL.loc(Math.min(200, g.xs.length) - n) + '</button>' : '') + '</section>'; }).join('');
    SEL = 0; marca();
  };
  const itens = () => [...D.querySelectorAll('.pq-i')], marca = () => itens().forEach((b, i) => b.classList.toggle('on', i === SEL));
  const abrir = () => {
    if (D.open || document.body.classList.contains('portao') || document.body.classList.contains('modo-admin') || document.querySelector('dialog[open]')) return; IX = null; MAIS = {};
    D.innerHTML = '<div class="pq-c">' + LUPA + '<input type="search" placeholder="Pesquisar em todo o AgroDR" aria-label="Pesquisar em todo o AgroDR" autocomplete="off" enterkeyhint="search"><button type="button" class="b x" data-pqx aria-label="Fechar" title="Fechar">×</button></div><div class="pq-r" role="list"></div>'; D.showModal(); D.querySelector('input').focus(); desenhar();
  };
  AG.ACTS.pesquisar = abrir;
  D.addEventListener('input', () => { MAIS = {}; desenhar(); });
  D.addEventListener('keydown', (e) => { const xs = itens(); if (/^Arrow(Down|Up)$/.test(e.key) && xs.length) { e.preventDefault(); SEL = (SEL + (e.key === 'ArrowDown' ? 1 : xs.length - 1)) % xs.length; marca(); xs[SEL].scrollIntoView({ block: 'nearest' }); } else if (e.key === 'Enter' && e.target.matches('input') && xs[SEL]) { e.preventDefault(); xs[SEL].click(); } });
  // em captura: a pesquisa fecha-se antes de o registo abrir a sua janela
  D.addEventListener('click', (e) => {
    if (e.target === D || e.target.closest('[data-pqx]')) { D.close(); return; }
    const m = e.target.closest('[data-pqm]'); if (m) { MAIS[m.dataset.pqm] = 1; const y = D.querySelector('.pq-r').scrollTop; desenhar(); D.querySelector('.pq-r').scrollTop = y; return; }
    const b = e.target.closest('.pq-i'); if (!b) return; const pg = b.dataset.pq, rl = b.dataset.pqr; D.close();
    if (pg) { if (location.hash === '#' + pg) AG.render(); else location.hash = pg; } else if (rl && AG.ACTS['rel-ver-g']) AG.ACTS['rel-ver-g']({ dataset: { g: '', id: rl } });
  }, true);
  document.addEventListener('keydown', (e) => { const c = e.target.closest && e.target.closest('input,textarea,select,[contenteditable="true"]'); if ((e.key === '/' && !c && !e.ctrlKey && !e.altKey && !e.metaKey) || ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && String(e.key).toLowerCase() === 'k')) { if (document.querySelector('dialog[open],.rm-w,.conf-w')) return; e.preventDefault(); abrir(); } });
  { const b = document.getElementById('bell'); if (b && !document.getElementById('lupa')) b.insertAdjacentHTML('beforebegin', '<button type="button" class="lupa" id="lupa" data-act="pesquisar" aria-label="Pesquisar" title="Pesquisar">' + LUPA + '</button>'); }

  document.head.insertAdjacentHTML('beforeend', '<style>.lupa{border:0;background:none;color:#fff;display:flex;align-items:center;justify-content:center;min-width:42px;min-height:42px;padding:0;cursor:pointer;border-radius:6px}.lupa:hover{background:rgba(255,255,255,.15)}body.portao .lupa,body.modo-admin .lupa,html.pre-portao body:not(.portao) .lupa{display:none!important}'
    + '#pesq{width:min(680px,calc(100vw - 24px));max-height:min(720px,calc(100vh - 80px));margin-top:58px;padding:0;border:0;border-radius:8px;overflow:hidden;flex-direction:column;box-shadow:0 20px 60px rgba(0,0,0,.3)}#pesq[open]{display:flex}.pq-c{display:flex;gap:10px;align-items:center;padding:8px 8px 8px 16px;border-bottom:1px solid var(--line);color:var(--g2);flex:none}.pq-c svg{flex:none}.pq-c input{flex:1;min-width:0;border:0!important;outline:0;font-size:17px!important;padding:10px 4px;background:none}.pq-c .b.x{color:#666}'
    + '.pq-r{overflow-y:auto;overscroll-behavior:contain;padding:8px 16px 16px;min-height:90px}.pq-r h3{font-size:13px;color:#5b6b62;margin:12px 0 4px;font-weight:600}.pq-i{display:flex;gap:12px;align-items:center;width:100%;text-align:left;border:0;background:none;font:inherit;color:inherit;padding:8px;border-radius:6px;cursor:pointer;min-height:44px}.pq-i svg{flex:none;color:var(--g2)}.pq-i span{min-width:0;overflow-wrap:anywhere}.pq-i b{font-weight:600}.pq-i small{display:block;color:#5b6b62;font-size:13px}.pq-i.on,.pq-i:hover{background:var(--g3)}'
    + '@media(max-width:600px){#pesq{width:100vw;max-width:100vw;margin:0;height:100dvh;max-height:100dvh;border-radius:0}.lupa{min-width:40px}.tb-r{gap:2px}}</style>');
})(typeof C !== 'undefined' ? C : null);
