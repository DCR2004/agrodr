// AgroDR · Fitossanidade › Registo eletrónico dos tratamentos (Regulamento de Execução (UE) 2023/564 e Lei n.º 26/2013, artigo 17.º).
//  · No tratamento: um estado BBCH por cultura das subparcelas escolhidas, com «criar novo»; o código OEPP vem do SIFITO (DGAV).
//  · Na página: o que falta em cada tratamento e nas fichas, com o estado BBCH editável na própria linha.
//  · Exportação em Excel no modelo da DGAV (relatório «registoue» em relatorios.js; cálculo em registo-ue.js).
(function () {
  'use strict';
  const AG = window.AG, AGDR = window.AGDR, RU = window.RU; if (!AG || !AGDR || !RU) return;
  const { L, S, esc, hoje, toast, RENDER, VIEWS, SCH, ls } = AG;
  const dt = (d) => INTL.data(String(d || ''));
  RU.coords = AGDR.coords || null;

  // ---------- códigos OEPP do catálogo SIFITO, guardados no dispositivo para funcionarem sem rede ----------
  try { const g = JSON.parse(ls.get('oepp') || 'null'); if (g && g.m) RU.mapa = g.m; } catch (e) { /* lê-se outra vez */ }
  const lerMapa = async () => {
    try {
      const em = String((await AG.sifMeta()).atualizado || ''); let g = null; try { g = JSON.parse(ls.get('oepp') || 'null'); } catch (e) { g = null; }
      if (g && g.em === em && g.m) return;
      const r = await fetch(AG.sifBase() + 'culturas.json', { cache: 'no-cache' }); if (!r.ok) return;
      const m = RU.lerCatalogo(await r.json()); if (!Object.keys(m).length) return;
      ls.set('oepp', JSON.stringify({ em, m })); if (location.hash === '#registoue') AG.render();
    } catch (e) { /* sem ligação: fica o que está guardado */ }
  };
  if (!AG.APOIO) { setTimeout(lerMapa, 2500); setInterval(() => { if (!document.hidden) lerMapa(); }, 30 * 60000); }

  // ficha da subparcela: código automático, que só se escreve se a cultura não estiver no SIFITO
  AG.ctlExtra = AG.ctlExtra || {};
  AG.ctlExtra.oepp = (k, lbl, v, o) => { const a = RU.oeppSub({ ...o, oepp: '' }); return '<label>' + esc(lbl) + '<input name="' + esc(k) + '" value="' + esc(v || '') + '" maxlength="12" autocomplete="off" style="text-transform:uppercase" placeholder="' + (a ? 'automático: ' + esc(a) : 'automático (SIFITO)') + '"><small class="mut">Deixe vazio para usar o código do SIFITO</small></label>'; };
  document.addEventListener('change', (e) => { const t = e.target; if (!t || t.name !== 'cultura' || !t.form) return; const i = t.form.elements.oepp; if (i) { const a = RU.oeppSub({ cultura: t.value }); i.placeholder = a ? 'automático: ' + a : 'automático (SIFITO)'; } });

  // ---------- estado BBCH ----------
  const semAtual = (cult, b) => { const ch = 'bbch_' + RU.escala(cult), xs = AGDR.listaValores(ch, RU.opcoes(cult)); return b ? xs.find((x) => RU.codigo(x) === b) || RU.rotulo(cult, b) : ''; };
  const opcoes = (cult, b) => AGDR.optsLista('bbch_' + RU.escala(cult), RU.opcoes(cult), semAtual(cult, b), '+ Criar novo estado…');
  // o estado escolhido por extenso, por baixo da lista, quando não cabe na caixa
  const porInteiro = (cult, b) => { const m = /<option[^>]* selected[^>]*>([^<]*)</.exec(opcoes(cult, b)), t = document.createElement('i'); t.innerHTML = m ? m[1] : ''; return t.textContent.length > 22 ? t.textContent : ''; };
  const atrs = (cult) => 'data-lista="bbch_' + RU.escala(cult) + '" data-lista-txt="Código e descrição (ex.: 66 – 60 % das flores abertas)"';
  const culturasDe = (a) => { const m = new Map(); (a.subs || []).forEach((id) => { const s = AG.ST.data.sub.get(id); if (!s) return; const f = RU.fitDe(a, s); if (!f.c) return; const g = m.get(f.c) || { c: f.c, o: f.o, b: '', subs: [] }; if (f.b) g.b = f.b; g.subs.push(s.nome); m.set(f.c, g); }); return [...m.values()]; };
  // último estado registado nessa cultura nos 60 dias anteriores (só como ajuda; não preenche sozinho)
  const ultimo = (cult, data, id) => { const d0 = C.addDays(data || hoje(), -60); let u = null; L('atv').forEach((a) => { if (a.id === id || !a.fit || a.data > data || a.data < d0) return; Object.values(a.fit).forEach((f) => { if (f.c === cult && f.b && f.b !== RU.NA && (!u || a.data > u.d)) u = { d: a.data, b: f.b }; }); }); return u; };
  const caixa = (a, vals) => {
    const cs = culturasDe(a); if (!cs.length) return '<p class="mut" style="margin:0">Escolha as subparcelas para indicar o estado de desenvolvimento da cultura (BBCH).</p>';
    return '<div class="grid2">' + cs.map((g) => {
      const v = vals && vals[g.c] != null ? RU.codigo(vals[g.c]) : g.b, u = ultimo(g.c, a.data, a.id);
      return '<label>Estado BBCH · ' + esc(g.c) + (g.o ? ' (' + esc(g.o) + ')' : '') + '<select name="bbch__' + esc(g.c) + '" ' + atrs(g.c) + '>' + opcoes(g.c, v) + '</select>'
        + '<small class="mut">' + (g.o ? '' : 'Esta cultura não tem código OEPP no SIFITO: escreva-o na ficha da subparcela. ') + (u ? 'Último registado: ' + esc(u.b) + ' a ' + esc(dt(u.d)) : cs.length > 1 ? esc(g.subs.join(', ')) : '') + '</small></label>';
    }).join('') + '</div>';
  };
  const comBBCH = (t) => t === 'pulverizacao' || t === 'biologico';
  const extraBase = AGDR.extraAtv;
  AGDR.extraAtv = (a) => (comBBCH(a.tipo) ? '<div class="full" id="ru-box" data-sig="' + esc((a.subs || []).join(',')) + '">' + caixa(a) + '</div>' : '') + (extraBase ? extraBase(a) : '');
  const avBase = AG.avisosAtv;
  AG.avisosAtv = (o, area) => {
    const r = avBase ? avBase(o, area) : { w: [], txt: '' }; if (!comBBCH(o.tipo)) return r;
    const box = document.getElementById('ru-box'), sig = (o.subs || []).join(',');
    // logo a seguir às subparcelas, porque depende delas
    if (box && !box.dataset.ok) { box.dataset.ok = '1'; const ss = document.getElementById('subsel'), al = ss && ss.closest('.aba-p > *'); if (al) al.after(box); }
    const velho = AG.edit && AG.edit.id ? AG.ST.data.atv.get(AG.edit.id) : null, vals = {}; Object.keys(o).forEach((k) => { if (k.startsWith('bbch__')) vals[k.slice(6)] = o[k]; });
    if (box && box.dataset.sig !== sig) { box.dataset.sig = sig; box.innerHTML = caixa({ ...o, id: velho && velho.id, fit: velho && velho.fit }, vals); }
    if (!(o.subs || []).length || !(o.prods || []).some((l) => l.p)) return r;
    try {
      const Sx = S(), ix = C.index(Sx); (o.prods || []).forEach((l) => { if (!ix.prod[l.p] && AG.prodVirtual) { const p = AG.prodVirtual(l.p); if (p) ix.prod[l.p] = p; } });
      const x = RU.carimbar({ ...o, fit: undefined }, velho, ix), xs = RU.linhas(Sx, [{ ...x, id: x.id || 'novo' }], ix), f = new Set(xs.flatMap((l) => l.falta));
      if (xs.length) r.txt += '<br><span class="mut" id="ru-falta">Registo eletrónico: ' + (f.size ? 'falta ' + esc(Object.keys(RU.FALTAS).filter((k) => f.has(k)).map((k) => RU.FALTAS[k]).join(', ')) : 'tem todos os dados') + '.</span>';
      // estado fora da época autorizada no SIFITO (só quando todos os usos dessa cultura indicam um intervalo BBCH; herbicidas de fora, porque o texto refere as infestantes)
      const vistos = new Set();
      xs.forEach((l) => {
        const p = ix.prod[l.p] || {}, U = AG.SIF && AG.SIF.usos && AG.SIF.usos[p.sifito_k], k = l.p + '|' + l.cultura; if (!U || vistos.has(k) || /herbicida/i.test(p.func || '')) return; vistos.add(k);
        const nomes = SF.compat(AG.cultSub(ix.sub[l.s]) || l.cultura).map(SF.norm), fora = RU.foraEpoca(l.bbch, U.usos.filter((u) => nomes.includes(SF.norm(u.cultura))), l.inimigo);
        if (fora) r.w.push(p.nome + ' em ' + l.cultura + ': o estado BBCH ' + l.bbch + ' está fora da época de aplicação do SIFITO (BBCH ' + fora + '). Confirme no rótulo.');
      });
    } catch (e) { console.warn('registo eletrónico', e); }
    return r;
  };
  // um estado escrito à mão tem de começar pelo código
  document.addEventListener('change', (e) => { const s = e.target; if (!s || s.tagName !== 'SELECT' || !/^bbch_/.test(s.dataset.lista || '') || s.value === '' || s.value === '__novo__' || RU.codigo(s.value)) return; s.value = ''; toast('O estado tem de começar pelo código BBCH de dois algarismos, por exemplo «66 – 60 % das flores abertas».'); });

  // ---------- página ----------
  if (!VIEWS.some((v) => v[0] === 'registoue')) VIEWS.push(['registoue', 'Registo eletrónico']);
  let soFalta = true;
  const bt = (col, o, nome) => '<button class="b s" data-act="edit" data-col="' + col + '" data-id="' + esc(o.id) + '">' + esc(nome || o.nome) + '</button>';
  const fichas = (linhas, ix, Sx) => {
    const de = (f) => linhas.filter((x) => x.falta.includes(f)), un = (xs) => [...new Set(xs)].filter(Boolean), out = [];
    const linha = (t, xs, n) => { if (xs.length) out.push('<div class="ru-l"><div><b>' + t + '</b>' + (n ? '<small class="mut">' + n + '</small>' : '') + '</div><div class="row">' + xs.join(' ') + '</div></div>'); };
    const subs = un(de('loc').map((x) => x.s)).map((s) => ix.sub[s]).filter(Boolean), parc = new Map(); subs.forEach((s) => { const p = (Sx.parc || []).find((q) => q.nome === s.parcela || q.id === s.parcela); if (p) parc.set(p.id, ['parc', p]); else parc.set(s.id, ['sub', s]); });
    linha('N.º de parcelário (iSIP)', [...parc.values()].map(([c, o]) => bt(c, o)), 'ou desenhe o limite no mapa: sem número, o registo leva as coordenadas');
    linha('Código OEPP da cultura', un(de('oepp').map((x) => x.s)).map((s) => ix.sub[s]).filter(Boolean).map((o) => bt('sub', o, (o.nome || '(sem nome)') + ' · ' + (o.cultura || ''))));
    linha('N.º de autorização do produto', un(de('num').map((x) => x.p)).map((p) => ix.prod[p]).filter(Boolean).map((o) => bt('prod', o)), 'está no rótulo e no catálogo SIFITO');
    linha('N.º de aplicador', un(de('aplic').flatMap((x) => x.pessoas)).map((t) => ix.trab[t]).filter(Boolean).map((o) => bt('trab', o)), 'cartão de aplicador, na ficha da pessoa que fez o tratamento');
    const es = new Map(); de('estabn').forEach((x) => es.set(x.estab, x.e));
    linha('N.º de autorização do estabelecimento de venda', [...es].map(([n, id]) => (id ? bt('ent', { id }, n) : '<button class="b s" data-act="ru-ent" data-n="' + esc(n) + '">' + esc(n) + '</button>')), 'está na fatura ou no estabelecimento onde comprou');
    const sc = un(de('estab').map((x) => x.produto)); if (sc.length) linha('Estabelecimento de venda', ['<a class="b s" href="#documentos">Registar a compra</a>'], 'sem compra registada: ' + esc(sc.join(', ')));
    return out.join('');
  };
  RENDER.registoue = () => {
    const c = AG.cfg(), y = AG.campanhaAtual(), Sx = S(), ix = C.index(Sx), h = hoje();
    const ts = L('atv').filter((a) => C.inCamp(a.data, y, c) && a.data <= h && RU.ehTrat(a, ix)), linhas = RU.linhas(Sx, ts, ix), gs = RU.porTrat(linhas).sort((a, b) => String(b.data || '').localeCompare(String(a.data || ''))), inc = gs.filter((g) => g.falta.size), ver = soFalta && inc.length ? inc : gs;
    const pode = !AGDR.podeGravar || !ts.length || AGDR.podeGravar('atv', ts[0]);
    const rows = ver.map((g) => {
      const a = AG.ST.data.atv.get(g.id), cs = culturasDe(a), un = (k) => [...new Set(g.linhas.map((x) => x[k]))].filter(Boolean);
      return '<tr>' + (AG.acReg ? AG.acReg(g.id) : '<td></td>') + '<td class="d">' + esc(dt(g.data)) + (a.hora_ini ? '<br><small class="mut">' + esc(INTL.hora(a.hora_ini)) + '</small>' : '') + '</td><td>' + un('sub').map((s) => '<span class="tag">' + esc(s) + '</span>').join('') + '</td><td>' + esc(un('produto').join(', ')) + '</td><td>'
        + cs.map((x) => '<label class="ru-b"><small class="mut">' + esc(x.c) + (x.o ? ' · ' + esc(x.o) : '') + '</small><select data-ru="' + esc(g.id) + '" data-c="' + esc(x.c) + '" ' + atrs(x.c) + (pode ? '' : ' disabled') + ' aria-label="Estado BBCH de ' + esc(x.c) + ' a ' + esc(dt(g.data)) + '">' + opcoes(x.c, x.b) + '</select><span class="ru-x">' + esc(porInteiro(x.c, x.b)) + '</span></label>').join('') + '</td><td>'
        + (g.falta.size ? '<span class="pill warn">Falta</span> ' + esc(Object.keys(RU.FALTAS).filter((f) => g.falta.has(f)).map((f) => RU.FALTAS[f]).join(', ')) : '<span class="pill ok">Completo</span>') + '</td></tr>';
    }).join('');
    const fi = fichas(linhas, ix, Sx), fora = ts.filter((a) => a.exportavel === 'Não' || a.exportavel === false).length;
    return { t: 'Registo eletrónico', s: 'Tratamentos com produtos fitofarmacêuticos · ' + C.label(y), ctl: AG.campSelect() + ' <button class="b p" data-act="rel-fich" data-id="registoue" data-f="xlsx">Excel no modelo da DGAV</button> <button class="b" data-act="rel-fich" data-id="registoue" data-f="pdf">PDF</button>',
      h: '<section class="card"><div class="row" style="gap:18px;align-items:baseline"><span><b style="font-size:26px">' + gs.length + '</b> tratamentos</span><span><b style="font-size:26px" class="pos">' + (gs.length - inc.length) + '</b> completos</span><span><b style="font-size:26px"' + (inc.length ? ' class="neg"' : '') + '>' + inc.length + '</b> por completar</span></div>'
        + '<p class="mut" style="margin:8px 0 0">A partir de 01/01/2027 cada tratamento tem de ficar em formato eletrónico no prazo de 30 dias, com o código OEPP da cultura e o estado BBCH. Para os tratamentos feitos antes, a DGAV diz que só têm de passar a formato eletrónico depois dessa data. Guarde o registo pelo menos 3 anos. Fontes: <a href="https://eur-lex.europa.eu/eli/reg_impl/2023/564/oj" target="_blank" rel="noopener">Regulamento de Execução (UE) 2023/564</a>, <a href="https://www.dgav.pt/medicamentos/conteudo/produtos-fitofarmaceuticos/uso-sustentavel-dos-produtos-fitofarmaceuticos/" target="_blank" rel="noopener">modelo da DGAV</a>, <a href="https://www.dgav.pt/destaques/noticias/produtos-fitofarmaceuticos-registos-relativos-a-sua-utilizacao-em-contexto-profissional/" target="_blank" rel="noopener">aviso da DGAV</a> e <a href="https://diariodarepublica.pt/dr/detalhe/lei/26-2013-260454" target="_blank" rel="noopener">Lei n.º 26/2013, artigo 17.º</a>.</p>'
        + (fora ? '<p class="neg" style="margin:8px 0 0">' + (fora === 1 ? '1 tratamento está marcado para não entrar nos relatórios e não sai' : fora + ' tratamentos estão marcados para não entrar nos relatórios e não saem') + ' no ficheiro.</p>' : '') + '</section>'
        + (fi ? '<section class="card"><h2>O que falta nas fichas</h2><p class="mut" style="margin:0 0 8px">Preenche-se uma vez e vale para todos os tratamentos.</p>' + fi + '</section>' : '')
        + '<section class="card"><div class="row" style="justify-content:space-between"><h2 style="margin:0">Tratamentos</h2>' + (inc.length ? '<div class="chips"><button class="chip' + (soFalta ? ' on' : '') + '" data-act="ru-ver" data-v="1">Por completar (' + inc.length + ')</button><button class="chip' + (soFalta ? '' : ' on') + '" data-act="ru-ver" data-v="">Todos (' + gs.length + ')</button></div>' : '') + '</div>'
        + (rows ? '<div class="scroll"><table class="stack"><thead><tr><th style="width:110px"></th><th>Data</th><th>Subparcelas</th><th>Produtos</th><th>Estado BBCH</th><th>Situação</th></tr></thead><tbody>' + rows + '</tbody></table></div>' : '<p class="mut">Sem tratamentos com produtos fitofarmacêuticos neste período.</p>') + '</section>' };
  };
  AG.ACTS['ru-ver'] = (b) => { soFalta = !!b.dataset.v; AG.render(); };
  AG.ACTS['ru-ent'] = (b) => AG.abrirForm('ent', { nome: b.dataset.n, funcoes: 'Fornecedor' });
  document.addEventListener('change', async (e) => {
    const s = e.target; if (!s || s.tagName !== 'SELECT' || !s.dataset.ru || s.value === '__novo__') return;
    const a = AG.ST.data.atv.get(s.dataset.ru); if (!a) return;
    if (await AG.gravar('atv', { ...a, ['bbch__' + s.dataset.c]: s.value }) === null) return;
    toast(s.value ? 'Estado BBCH guardado.' : 'Estado BBCH retirado.'); AG.render();
  });

  // ---------- alertas ----------
  const alBase = C.alertas;
  C.alertas = (Sx, c, h, m) => { const out = alBase(Sx, c, h, m); try { out.push(...RU.alertas(Sx, c, h)); } catch (e) { console.warn('registo eletrónico', e); } return out; };
})();
