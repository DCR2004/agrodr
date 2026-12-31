// AgroDR · registos repetidos (regras em repetidos.js).
//  · Ao guardar um registo do caderno, um documento, uma compra, uma venda ou um custo que parece já existir, mostra os dois lado a lado e pergunta.
//  · Os que já existem aparecem sozinhos: numa janela ao abrir a unidade (só os que ainda não viu), num aviso no cimo das listas e do Início
//    e com a marca «Repetido?» em cada linha. Cada caso abre os dois lado a lado, para juntar, apagar um ou confirmar que são diferentes.
//  · Atividades de Campo › Registos repetidos: a lista completa, também com as fichas repetidas (entidades, produtos, trabalhadores e máquinas).
//  · Nada se apaga sem confirmação e «Desfazer» repõe tudo.
(function () {
  'use strict';
  const AG = window.AG, AGDR = window.AGDR, RP = window.RP; if (!AG || !AGDR || !RP) return;
  const { L, S, esc, toast, RENDER, VIEWS, ST } = AG, N = (v) => C.N(v);
  const ligado = () => ((AG.cfg() || {}).auto || {}).repet !== false;
  const UM = { atv: 'um registo igual', doc: 'um documento igual', compra: 'uma compra igual', venda: 'uma venda igual', custo: 'um custo igual', receita: 'uma receita igual', inv: 'um investimento igual' };

  // ---------- valores com IVA ----------
  const contexto = () => { const Sx = S(), ix = C.index(Sx); return { Sx, ix, st: C.stock(Sx), c: AG.cfg() }; };
  const valorIva = (col, o, K) => {
    if (col === 'atv') return C.custoAtv(o, K.ix, K.st, K.c).total_iva;
    // o mesmo total que se vê em Documentos (uma venda sem taxa conta com a das Definições)
    if (col === 'doc') { K.dt = K.dt || C.docTotais(S(), K.c); return K.dt(o).total; }
    if (N(o.valor_iva) > 0) return N(o.valor_iva);
    const tx = col === 'compra' ? (C.vazio(o.iva) ? C.taxaProd(K.ix.prod[o.prod], K.c) : N(o.iva)) : col === 'venda' ? C.ivaVenda(o, K.c) : col === 'receita' ? C.ivaReceita(o, K.c) : col === 'inv' ? C.ivaInv(o, K.c) : C.ivaCusto(o, K.c);
    return C.comIva(o.valor, tx);
  };
  const comparar = (col, rs, K) => RP.comparar(col, rs, K.ix, { valor: (c, o) => { const v = valorIva(c, o, K); return v ? AG.eur2(v) : ''; }, preco: (o, un) => AGDR.eurU(valorIva('compra', o, K) / N(o.q)) + '/' + (un || 'un') });
  const tabela = (linhas, cabs, pe) => '<div class="scroll"><table class="rep-t"><thead><tr><th></th>' + cabs.map((h) => '<th>' + h + '</th>').join('') + '</tr></thead><tbody>'
    + linhas.map((x) => '<tr' + (x.dif ? ' class="rep-dif"' : '') + '><th scope="row">' + esc(x.l) + '</th>' + x.v.map((v) => '<td>' + (v ? esc(v) : '<span class="mut">—</span>') + '</td>').join('') + '</tr>').join('') + '</tbody>' + (pe ? '<tfoot><tr><th></th>' + pe.map((b) => '<td>' + b + '</td>').join('') + '</tr></tfoot>' : '') + '</table></div>';

  // ---------- pergunta ao guardar ----------
  const achar = (col, o) => { if (!ligado()) return []; try { return RP.novos(S(), col, o, o.id && ST.data[col] && ST.data[col].get(o.id)); } catch (e) { console.warn('registos repetidos', e); return []; } };
  AG.eRepetido = (col, o) => achar(col, o).length > 0;
  function perguntar(col, o, xs) {
    return new Promise((ok) => {
      const K = contexto(), ver = xs.slice(0, innerWidth < 560 ? 1 : 2), d = document.createElement('dialog'); d.id = 'dlgrep'; d.setAttribute('aria-labelledby', 'dlgrep-t');
      d.innerHTML = '<form method="dialog"><header><h2 id="dlgrep-t">Já existe ' + UM[col] + '</h2></header><div class="rep-corpo"><p>Compare antes de guardar. As linhas a amarelo são as que têm diferenças.' + (xs.length > ver.length ? ' Há mais ' + (xs.length - ver.length) + (xs.length - ver.length === 1 ? ' igual.' : ' iguais.') : '') + '</p>'
        + tabela(comparar(col, [{ ...o, id: '' }, ...ver], K), ['A guardar', ...ver.map((x, i) => 'Já existe' + (ver.length > 1 ? ' (' + (i + 1) + ')' : ''))]) + '</div>'
        + '<footer><button type="button" class="b" data-r="voltar">Voltar ao formulário</button>' + (o.id ? '' : '<button type="button" class="b" data-r="nao">É o mesmo: não guardar</button>') + '<button type="button" class="b p" data-r="guardar">É diferente: guardar</button></footer></form>';
      document.body.appendChild(d);
      let feito = false; const fim = (r) => { if (feito) return; feito = true; try { d.close(); } catch (e) {} d.remove(); ok(r); };
      d.addEventListener('cancel', (e) => { e.preventDefault(); fim('voltar'); });
      d.addEventListener('submit', (e) => { e.preventDefault(); e.stopPropagation(); });
      d.addEventListener('click', (e) => { const b = e.target.closest('[data-r]'); if (b) { e.stopPropagation(); fim(b.dataset.r); } });
      d.showModal(); d.querySelector('[data-r="voltar"]').focus();
    });
  }
  // 'guardar' (não há repetidos ou são diferentes), 'voltar' ou 'nao' (é o mesmo registo)
  AG.perguntaRepetido = async (col, o) => {
    const xs = achar(col, o); if (!xs.length) return 'guardar';
    const r = await perguntar(col, o, xs); if (r === 'guardar') o.rep_ok = [...new Set([...(o.rep_ok || []), ...xs.map((x) => x.id)])];
    return r;
  };
  const fechar = () => { const d = document.getElementById('dlg'); if (d && d.open) { delete d.dataset.sujo; d.close(); } };
  // true = pode guardar
  AG.antesRepetido = async (col, o) => {
    const r = await AG.perguntaRepetido(col, o);
    if (r === 'nao') { fechar(); toast('Não guardei: já existia ' + UM[col] + '.'); }
    return r === 'guardar';
  };
  const antes = AG.antesGravarAtv;
  AG.antesGravarAtv = async (o) => { if (antes) await antes(o); if (!(await AG.antesRepetido('atv', o))) { const e = new Error('cancelado'); e.cancelado = true; throw e; } };

  // ---------- repetidos que já existem ----------
  const pode = (col, o, a) => !AGDR.pode || !AGDR.menuDe || AGDR.pode(AGDR.menuDe(col, o), a);
  const grupos = () => RP.grupos(S()).filter((g) => g.rs.every((o) => pode(g.col, o, 'v')));
  // ao juntar fica o mais completo: mais produtos, depois mais subparcelas, depois o mais antigo
  const melhor = (rs) => rs.slice().sort((a, b) => RP.deTrator(a) - RP.deTrator(b) || (b.prods || []).length - (a.prods || []).length || (b.subs || []).length - (a.subs || []).length)[0];
  const horas = (o) => (o.trab || []).reduce((t, l) => t + N(l.h), 0);
  // o que conta a mais se forem mesmo o mesmo: no caderno, a diferença para o registo junto; no resto, tudo menos o maior
  const aMais = (g, K) => {
    const v = g.rs.map((o) => valorIva(g.col, o, K));
    if (g.col === 'atv') { const f = melhor(g.rs), j = RP.juntar(f, g.rs.filter((o) => o !== f)), t = (xs) => xs.reduce((a, b) => a + b, 0); return { v: Math.max(0, t(v) - valorIva('atv', j, K)), h: Math.max(0, t(g.rs.map(horas)) - horas(j)) }; }
    return { v: v.reduce((a, b) => a + b, 0) - Math.max(...v), h: 0 };
  };
  const classe = (g) => (g.col === 'atv' || g.col === 'custo' || g.col === 'inv' ? 'custo' : g.col === 'compra' || (g.col === 'doc' && g.rs[0].mov === 'Entrada') ? 'compra' : 'venda');
  let FILTRO = '';
  const TIT = { atv: 'Caderno de campo', doc: 'Documentos', compra: 'Compras', venda: 'Vendas', custo: 'Custos', receita: 'Receitas', inv: 'Investimentos', ent: 'Entidades', prod: 'Produtos', trab: 'Trabalhadores', maq: 'Máquinas' };
  const ehFicha = (col) => RP.FICHAS.includes(col);
  const fichas = () => RP.gruposFichas(S()).filter((g) => g.rs.every((o) => pode(g.col, o, 'v')));
  const chave = (g) => g.col + '|' + g.rs.map((o) => o.id).sort().join('|');
  // todos os casos por rever, com o que cada um conta a mais: primeiro os que mexem mais dinheiro, depois horas, depois o resto e as fichas
  const casos = (K) => {
    if (!ligado()) return [];
    const gs = grupos(); gs.forEach((g) => { g.mais = aMais(g, K); });
    gs.sort((x, y) => y.mais.v - x.mais.v || y.mais.h - x.mais.h);
    return gs.concat(fichas().map((g) => ({ ...g, mais: { v: 0, h: 0 } })));
  };
  // registos que usam uma ficha (na unidade toda)
  const usos = (col, o) => RP.ligadosFicha(S(), col, o, { id: '\u0000', nome: '\u0000' }).length;
  const compararFicha = (col, rs) => {
    const simples = (AG.SCH[col].f || []).filter(([k, l, t]) => !/€/.test(l) && k !== 'notas' && (!t || typeof t === 'string' || Array.isArray(t) || typeof t === 'object')), dt = (d) => (/^\d{4}-\d{2}-\d{2}/.test(d) ? INTL.data(String(d).slice(0, 10)) : d);
    const val = (o, k) => (k === 'funcoes' && AGDR.funcoesDe ? AGDR.funcoesDe(o).join(', ') : k === 'contactos' ? (Array.isArray(o.contactos) ? o.contactos : []).map((c) => [c.nome, c.telefone, c.email].filter(Boolean).join(' ')).join(', ') : ['string', 'number'].includes(typeof o[k]) ? dt(String(o[k])) : Array.isArray(o[k]) && o[k].every((x) => typeof x === 'string') ? o[k].join(', ') : '');
    const ls = simples.map(([k, l]) => ({ l: String(l).replace(/ \((pode|recebe|para)[^)]*\)/, ''), v: rs.map((o) => val(o, k)) }));
    ls.push({ l: 'Usada em', v: rs.map((o) => { const n = usos(col, o); return n ? n + (n === 1 ? ' registo' : ' registos') : 'nenhum registo'; }), sem: 1 });
    ls.push({ l: 'Inserido', v: rs.map((o) => [o.criado_por || o.por || o.fonte, dt(String(o.criado || o.atualizado || ''))].filter(Boolean).join(', ')), sem: 1 });
    return ls.map((x) => ({ l: x.l, v: x.v, dif: !x.sem && new Set(x.v.map((y) => y.trim().toLowerCase())).size > 1 })).filter((x) => x.v.some(Boolean));
  };
  const cartao = (g, K, seco) => {
    const o = g.rs[0], fi = ehFicha(g.col), ids = g.rs.map((x) => x.id).join('|'), ed = g.rs.every((x) => pode(g.col, x, 'e')), dat = [...new Set(g.rs.map((x) => x.data))].filter(Boolean).map((d) => INTL.data(String(d))).join(' e ');
    const t = g.col === 'atv' ? (C.TIPOS[o.tipo] || o.tipo) + (o.operacao && o.operacao !== C.TIPOS[o.tipo] ? ' · ' + o.operacao : '') : g.col === 'doc' ? [o.tipo_doc || 'Documento', o.codigo, o.entidade].filter(Boolean).join(' · ') : fi ? RP.NOME[g.col].replace(/^./, (z) => z.toUpperCase()) + ' · ' + (o.nome || '') : o.desc || o.fruta || (K.ix.prod[o.prod] || {}).nome || RP.NOME[g.col];
    const m = [g.mais.v > 0.005 ? AG.eur2(g.mais.v) + ' com IVA' : '', g.mais.h > 0.005 ? AG.fmt1.format(g.mais.h) + ' h' : ''].filter(Boolean).join(' e ');
    const jt = fi ? RP.podeJuntar(g.col, g.rs) : g.col === 'atv', tr = g.col === 'atv' && g.rs.some(RP.deTrator) && !g.rs.every(RP.deTrator);
    return '<section class="' + (seco ? 'rep-g' : 'card rep-g') + '" data-ids="' + esc(ids) + '"><div class="row" style="justify-content:space-between;align-items:baseline"><h2 style="margin:0">' + (g.col === 'atv' ? AGDR.ICON(AGDR.TIPO_ICON[o.tipo] || 'atividades', 20) + ' ' : '') + esc(t) + '</h2><span class="mut">' + esc([dat, g.rs.length + ' iguais'].filter(Boolean).join(' · ')) + '</span></div>'
      + '<p class="' + (m ? 'neg' : 'mut') + '" style="margin:4px 0 8px">' + (fi ? 'A mesma ficha está criada mais do que uma vez: os registos e os totais ficam divididos entre elas.' + (jt ? ' «Juntar num só» passa tudo para uma ficha' + (g.col === 'ent' ? ' e guarda os contactos de todas.' : '.') : ' Têm unidades diferentes: corrija a unidade antes de as juntar.') : tr ? 'O trator registou o mesmo trabalho que já está no caderno: ao juntar, as horas contam uma vez e o custo do trator passa para o registo.' : m ? 'Se for o mesmo, está a contar ' + m + ' a mais.' : 'Se for o mesmo, não há valor a contar a mais: os registos completam-se ou não têm valor.') + '</p>'
      + tabela(fi ? compararFicha(g.col, g.rs) : comparar(g.col, g.rs, K), g.rs.map((x, i) => (fi ? 'Ficha ' : 'Registo ') + (i + 1)), g.rs.map((x) => '<div class="row"><button class="b s" data-act="edit" data-col="' + g.col + '" data-id="' + esc(x.id) + '">Abrir</button>' + (ed && !fi ? '<button class="b s d" data-act="rep-apagar" data-col="' + g.col + '" data-id="' + esc(x.id) + '">Apagar este</button>' : '') + '</div>'))
      + (ed ? '<div class="row" style="margin-top:10px">' + (jt ? '<button class="b p" data-act="' + (fi ? 'rep-ficha' : 'rep-juntar') + '" data-col="' + g.col + '" data-ids="' + esc(ids) + '">Juntar num só</button>' + (tr && seco ? botaoTrator() : '') : '') + '<button class="b" data-act="rep-ok" data-col="' + g.col + '" data-ids="' + esc(ids) + '">São diferentes: manter todos</button></div>' : '') + '</section>';
  };
  // ---------- horas a mais: a mesma pessoa ou máquina em trabalhos à mesma hora ----------
  const horasMais = () => (ligado() && (AG.cfg() || {}).mo_sobrepor !== 'Não verificar' ? RP.horasAMais(S()).filter((g) => g.rs.every((o) => pode('atv', o, 'v'))) : []);
  const fh = (v) => AG.fmt1.format(v) + ' h', nomeL = (e) => ((ST.data[e.k].get(e.id) || {}).nome || '?');
  const poupa = (gs, K) => gs.reduce((t, g) => { const n = RP.repartir(g); return t + g.rs.reduce((u, a, i) => u + valorIva('atv', a, K) - valorIva('atv', n[i], K), 0); }, 0);
  const CAUSA = {
    horario: ['Trabalhos a horas diferentes, com o dia inteiro num deles', 'Os trabalhos foram a horas diferentes (por exemplo, um de manhã e outro à tarde), mas uma das linhas ficou com mais horas do que dura o registo.', 'Acertar pelo horário'],
    igual: ['Dois trabalhos marcados para a mesma hora', 'A mesma pessoa ou máquina está em mais do que um trabalho à mesma hora, com as horas todas em cada um. Se um foi de manhã e outro à tarde, abra-os e corrija o horário; se foram seguidos, reparta as horas.', 'Repartir as horas pelos trabalhos'],
  };
  const cartaoH = (g, K) => {
    const ed = g.rs.every((x) => pode('atv', x, 'e')), ids = g.rs.map((a) => a.id).join('|'), eur = poupa([g], K), umH = g.rs.length === 1 && g.causa === 'igual';
    const t = (k, um) => { const xs = g.linhas.filter((e) => e.k === k); return xs.length ? '<li><b>' + um + ':</b> ' + xs.slice(0, 12).map((e) => esc(nomeL(e)) + ' ' + fh(e.h) + ' em ' + fh(e.real)).join(', ') + (xs.length > 12 ? ' e mais ' + (xs.length - 12) : '') + '</li>' : ''; };
    const novas = (a) => { const xs = g.linhas.flatMap((e) => e.ls.filter((x) => x.a === a && Math.abs(x.novo - x.h) > 0.004)), un = [...new Set(xs.map((x) => AG.fmt1.format(x.h) + ' → ' + AG.fmt1.format(x.novo)))]; return un.length ? '<b class="neg">' + un.slice(0, 3).join(', ') + ' h</b>' : ''; };
    return '<section class="card rep-h" data-ids="' + esc(ids) + '"><div class="row" style="justify-content:space-between;align-items:baseline"><h2 style="margin:0">' + INTL.data(String(g.data)) + '</h2><span class="mut">' + g.rs.length + (g.rs.length === 1 ? ' registo' : g.causa === 'horario' ? ' registos no mesmo dia' : ' registos à mesma hora') + '</span></div>'
      + '<p class="neg" style="margin:4px 0 8px">' + [g.h > 0.005 ? fh(g.h) + ' de mão de obra' : '', g.hm > 0.005 ? fh(g.hm) + ' de máquinas' : ''].filter(Boolean).join(' e ') + ' a mais' + (eur > 0.005 ? ', ' + AG.eur2(eur) + ' com IVA' : '') + '.</p>'
      + '<div class="scroll"><table class="stack" data-sem-pag="1"><thead><tr><th>Horário</th><th>Trabalho</th><th>Subparcelas</th><th class="n">Horas de cada um</th><th></th></tr></thead><tbody>' + g.rs.map((a) => { const hs = [...new Set((a.trab || []).concat(a.maq || []).map((l) => N(l.h)).filter(Boolean))].sort((x, y) => x - y); return '<tr><td class="d">' + esc(INTL.hora(a.hora_ini) + '–' + INTL.hora(a.hora_fim)) + '</td><td>' + esc(a.operacao || C.TIPOS[a.tipo] || '') + '</td><td>' + AG.subsTags(a.subs) + '</td><td class="n">' + (novas(a) || hs.map((h) => AG.fmt1.format(h)).join(' a ') + ' h') + '</td><td><button class="b s" data-act="edit" data-col="atv" data-id="' + esc(a.id) + '">Abrir</button></td></tr>'; }).join('') + '</tbody></table></div><ul class="rep-ul">' + t('trab', 'Pessoas') + t('maq', 'Máquinas') + '</ul>'
      + (ed ? '<div class="row" style="margin-top:10px">' + (umH ? '<span class="mut">A mesma pessoa ou máquina está em duas linhas deste registo à mesma hora: abra-o e corrija.</span>' : '<button class="b p" data-act="rep-hdiv" data-ids="' + esc(ids) + '">' + CAUSA[g.causa][2] + '</button>') + '<button class="b" data-act="rep-hok" data-ids="' + esc(ids) + '">Está certo assim</button></div>' : '') + '</section>';
  };
  const acharH = (b) => { const gs = horasMais(); return b.dataset.ids ? gs.filter((g) => g.rs.map((a) => a.id).join('|') === b.dataset.ids) : gs.filter((g) => (!b.dataset.causa || g.causa === b.dataset.causa) && !(g.rs.length === 1 && g.causa === 'igual') && g.rs.every((o) => pode('atv', o, 'e'))); };
  async function mudarH(gs, novos, msg) {
    const velhos = gs.flatMap((g) => g.rs).map(copia); let n = 0; for (const o of novos) { if ((await AG.gravar('atv', o)) === null) break; n++; }
    AG.render(); if (n) toast(msg, 'Desfazer', async () => { for (const o of velhos) await AG.gravar('atv', o); AG.render(); });
  }
  AG.ACTS['rep-hdiv'] = async (b) => {
    const gs = acharH(b), K = contexto(); if (!gs.length) return; const h = gs.reduce((t, g) => t + g.h, 0), v = poupa(gs, K);
    const hor = gs.every((g) => g.causa === 'horario');
    if (!(await AGDR.confirmar(hor ? 'Acertar pelo horário?' : 'Repartir as horas?', (gs.length === 1 ? 'Em cada trabalho ficam' : 'Em ' + gs.length + ' dias, em cada trabalho ficam') + (hor ? ' só as horas que ele durou, da hora de início à hora de fim do registo. Saem ' : ' só as horas que lhe cabem no relógio, na proporção das que lá estão. Saem ') + fh(h) + ' de mão de obra' + (v > 0.005 ? ' e ' + AG.eur2(v) + ' de custo com IVA' : '') + '. Pode desfazer logo a seguir.'))) return;
    await mudarH(gs, gs.flatMap((g) => RP.repartir(g)), hor ? (gs.length === 1 ? 'Horas acertadas pelo horário.' : 'Horas acertadas em ' + gs.length + ' dias.') : gs.length === 1 ? 'Horas repartidas pelos trabalhos.' : 'Horas repartidas em ' + gs.length + ' dias.');
  };
  AG.ACTS['rep-hok'] = async (b) => { const gs = acharH(b); if (gs.length) await mudarH(gs, gs.flatMap((g) => g.rs.map((a) => ({ ...a, horas_ok: g.rs.map((x) => x.id) }))), 'Ficam como estão. Não volto a avisar deste dia.'); };

  if (!VIEWS.some((v) => v[0] === 'repetidos')) VIEWS.push(['repetidos', 'Registos repetidos']);
  RENDER.repetidos = () => {
    const K = contexto(), gs = casos(K), hs = horasMais(), cols = RP.COLS.concat(RP.FICHAS).filter((c) => gs.some((g) => g.col === c)); if (FILTRO === 'horas' ? !hs.length : FILTRO && !cols.includes(FILTRO)) FILTRO = '';
    const tot = { custo: 0, compra: 0, venda: 0, h: 0 }; gs.forEach((g) => { if (ehFicha(g.col)) return; tot[classe(g)] += g.mais.v; tot.h += g.mais.h; });
    const ver = FILTRO ? gs.filter((g) => g.col === FILTRO) : gs;
    const chip = (k, t, n) => '<button class="chip' + (FILTRO === k ? ' on' : '') + '" data-act="rep-ver" data-v="' + k + '">' + t + ' (' + n + ')</button>';
    const kp = [['Custos a mais', tot.custo], ['Compras a mais', tot.compra], ['Vendas a mais', tot.venda]].filter((x) => x[1] > 0.005).map(([l, v]) => AG.kpi(l, AG.eur2(v), 'com IVA')).concat(tot.h > 0.005 ? [AG.kpi('Horas a mais', AG.fmt1.format(tot.h) + ' h', 'de mão de obra')] : []);
    const MAX = 20, sH = hs.length ? hs.length + (hs.length === 1 ? ' dia com horas sobrepostas' : ' dias com horas sobrepostas') : '';
    const chips = cols.length > 1 || hs.length ? '<div class="chips" style="margin-top:10px">' + chip('', 'Todos', gs.length) + cols.map((c) => chip(c, TIT[c], gs.filter((g) => g.col === c).length)).join('') + (hs.length ? chip('horas', 'Horas sobrepostas', hs.length) : '') + '</div>' : '';
    if (FILTRO === 'horas' || (!gs.length && hs.length)) {
      const parte = (causa) => {
        const xs = hs.filter((g) => g.causa === causa); if (!xs.length) return '';
        const v = poupa(xs, K), h = xs.reduce((t, g) => t + g.h, 0), hm = xs.reduce((t, g) => t + g.hm, 0), div = acharH({ dataset: { causa } }).length, [t, d, bt] = CAUSA[causa];
        return '<section class="card rep-hc" data-causa="' + causa + '"><h2>' + t + '</h2><p style="margin:0">' + d + '</p><div class="kpis" style="margin-top:10px">' + AG.kpi('Dias', String(xs.length), 'por rever') + (h > 0.005 ? AG.kpi('Horas a mais', fh(h), 'de mão de obra') : '') + (hm > 0.005 ? AG.kpi('Horas de máquina a mais', fh(hm), 'tratores e alfaias') : '') + (v > 0.005 ? AG.kpi('Custo a mais', AG.eur2(v), 'com IVA') : '') + '</div>'
          + (div > 1 ? '<div class="row" style="margin-top:10px"><button class="b" data-act="rep-hdiv" data-causa="' + causa + '">' + (causa === 'horario' ? 'Acertar pelo horário nos ' : 'Repartir as horas nos ') + div + ' dias</button></div>' : '') + '</section>' + xs.slice(0, MAX).map((g) => cartaoH(g, K)).join('') + (xs.length > MAX ? '<p class="mut">Mostro ' + MAX + ' de ' + xs.length + '. Os seguintes aparecem à medida que resolve estes.</p>' : '');
      };
      return { t: 'Registos repetidos', s: sH, h: '<section class="card"><p style="margin:0">Nestes dias a mesma pessoa ou máquina tem mais horas do que as do relógio: os custos e as horas ficam contados a mais. Um trabalho de manhã e outro à tarde não aparecem aqui se cada um tiver só as suas horas.</p>' + chips + '</section>' + parte('horario') + parte('igual') };
    }
    return { t: 'Registos repetidos', s: [gs.length ? gs.length + (gs.length === 1 ? ' caso por rever' : ' casos por rever') : 'Sem repetidos por rever', sH].filter(Boolean).join(' · '),
      h: (gs.length ? '<section class="card"><p style="margin:0">Estes registos parecem o mesmo trabalho, documento, valor ou ficha inseridos mais do que uma vez. O AgroDR não apaga nada sozinho: compare e escolha em cada caso. «Juntar num só» fica com o registo mais completo e acrescenta-lhe o que só o outro tem.</p>' + (kp.length ? '<p class="mut" style="margin:10px 0 6px">Se forem todos o mesmo, os totais contam a mais:</p><div class="kpis">' + kp.join('') + '</div>' : '')
        + chips + (botaoTrator() ? '<div class="row" style="margin-top:10px">' + botaoTrator() + '</div>' : '') + '</section>' + ver.slice(0, MAX).map((g) => cartao(g, K)).join('') + (ver.length > MAX ? '<p class="mut">Mostro ' + MAX + ' de ' + ver.length + '. Os seguintes aparecem à medida que resolve estes.</p>' : '')
        : '<div class="card">' + AG.vazio('Sem registos repetidos', 'Ao guardar um registo igual a outro que já existe, o AgroDR mostra os dois lado a lado e pergunta.') + '</div>') };
  };
  AG.ACTS['rep-horas'] = () => { FILTRO = 'horas'; if (location.hash === '#repetidos') AG.render(); else location.hash = 'repetidos'; };
  AG.ACTS['rep-ver'] = (b) => { FILTRO = b.dataset.v; AG.render(); };

  // o que aponta para um registo que vai sair passa a apontar para o que fica: anexos, ordens de trabalho e recomendações
  const ligacoes = (id) => [...L('anexo').filter((a) => a.col === 'atv' && a.rid === id).map((o) => ['anexo', o, 'rid']), ...L('ordem').filter((o) => o.atv_id === id).map((o) => ['ordem', o, 'atv_id']), ...L('rec').filter((o) => o.atv === id).map((o) => ['rec', o, 'atv'])];
  const copia = (o) => JSON.parse(JSON.stringify(o));
  // tarefas do trator que repetem um registo do caderno: juntam-se todas de uma vez
  const gruposTrator = () => grupos().filter((g) => g.rs.some(RP.deTrator) && g.rs.filter((o) => !RP.deTrator(o)).length === 1 && g.rs.every((o) => pode('atv', o, 'e')));
  AG.ACTS['rep-trator'] = async () => {
    const gs = gruposTrator(), K = contexto(); if (!gs.length) return;
    const pl = gs.map((g) => { const f = melhor(g.rs), out = g.rs.filter((o) => o !== f); return { f, out, novo: RP.juntar(f, out) }; }), soma = (xs, fn) => xs.reduce((t, x) => t + fn(x), 0), todos = gs.flatMap((g) => g.rs);
    const a = soma(todos, (o) => valorIva('atv', o, K)), d = soma(pl, (x) => valorIva('atv', x.novo, K)), h = soma(todos, horas) - soma(pl, (x) => horas(x.novo));
    if (!(await AGDR.confirmar('Juntar as tarefas do trator?', gs.length + (gs.length === 1 ? ' tarefa do trator passa' : ' tarefas do trator passam') + ' para o registo do mesmo trabalho. ' + (Math.abs(a - d) < 0.05 ? 'O custo não muda (' + AG.eur2(d) + ' com IVA).' : 'O custo com IVA passa de ' + AG.eur2(a) + ' para ' + AG.eur2(d) + '.') + (h > 0.005 ? ' Saem ' + fh(h) + ' de mão de obra que estavam contadas duas vezes.' : '') + ' Pode desfazer logo a seguir.'))) return;
    const antigos = pl.map((x) => copia(x.f)), foras = pl.flatMap((x) => x.out.map(copia)), ligs = pl.flatMap((x) => x.out.flatMap((o) => ligacoes(o.id)).map(([c, o, k]) => [c, copia(o), k, x.f.id])); let n = 0;
    for (const x of pl) { if ((await AG.gravar('atv', x.novo)) === null) break; for (const [c, o, k, id] of ligs.filter((y) => y[3] === x.f.id)) await AG.gravar(c, { ...o, [k]: id }); for (const o of x.out) await AG.apagar('atv', o.id, true); n++; }
    AG.render(); if (dlg()) desenharCasos();
    toast(n + (n === 1 ? ' tarefa do trator junta ao seu registo.' : ' tarefas do trator juntas aos seus registos.'), 'Desfazer', async () => { for (const o of antigos.slice(0, n).concat(foras)) await AG.gravar('atv', o); for (const [c, o] of ligs) await AG.gravar(c, o); AG.render(); });
  };
  const botaoTrator = () => { const n = gruposTrator().length; return n > 1 ? '<button class="b" data-act="rep-trator">Juntar as ' + n + ' tarefas do trator de uma vez</button>' : ''; };
  AG.ACTS['rep-juntar'] = async (b) => {
    const rs = b.dataset.ids.split('|').map((id) => ST.data.atv.get(id)).filter(Boolean); if (rs.length < 2) return;
    const f = melhor(rs), out = rs.filter((o) => o !== f), novo = RP.juntar(f, out), K = contexto();
    const t = rs.reduce((a, o) => a + valorIva('atv', o, K), 0), t2 = valorIva('atv', novo, K);
    if (!(await AGDR.confirmar('Juntar num só registo?', 'Fica um registo com os dados dos ' + rs.length + '. ' + (Math.abs(t - t2) < 0.005 ? 'O custo não muda (' + AG.eur2(t2) + ' com IVA).' : 'O custo com IVA passa de ' + AG.eur2(t) + ' para ' + AG.eur2(t2) + '.') + ' Pode desfazer logo a seguir.'))) return;
    const antigo = copia(f), foras = out.map(copia), ligs = out.flatMap((o) => ligacoes(o.id)).map(([c, o, k]) => [c, copia(o), k]);
    if ((await AG.gravar('atv', novo)) === null) return;
    for (const [c, o, k] of ligs) await AG.gravar(c, { ...o, [k]: f.id });
    for (const o of out) await AG.apagar('atv', o.id, true);
    AG.render();
    toast('Registos juntos num só.', 'Desfazer', async () => { await AG.gravar('atv', antigo); for (const o of foras) await AG.gravar('atv', o); for (const [c, o] of ligs) await AG.gravar(c, o); AG.render(); });
  };
  AG.ACTS['rep-apagar'] = async (b) => {
    const col = b.dataset.col, o = ST.data[col].get(b.dataset.id); if (!o) return;
    const nl = col === 'atv' ? ligacoes(o.id).filter(([c]) => c === 'anexo').length : 0;
    if (!(await AGDR.confirmar('Apagar este registo?', 'O outro registo igual continua.' + (col === 'doc' ? ' As compras ou vendas que nasceram deste documento também saem.' : '') + (nl ? ' Este registo tem ' + nl + (nl === 1 ? ' anexo' : ' anexos') + ': para os manter, use «Juntar num só».' : '') + ' Pode desfazer logo a seguir.'))) return;
    if (col === 'doc' && AGDR.apagarDoc) await AGDR.apagarDoc(o.id); else await AG.apagar(col, o.id);
    AG.render();
  };
  AG.ACTS['rep-ok'] = async (b) => {
    const col = b.dataset.col, rs = b.dataset.ids.split('|').map((id) => ST.data[col].get(id)).filter(Boolean), velhos = rs.map(copia); if (rs.length < 2) return;
    for (let i = 0; i < rs.length - 1; i++) if ((await AG.gravar(col, { ...rs[i], rep_ok: [...new Set([...(rs[i].rep_ok || []), ...rs.slice(i + 1).map((x) => x.id)])] })) === null) return;
    AG.render(); toast('Ficam todos. Não volto a perguntar por estes.', 'Desfazer', async () => { for (const o of velhos.slice(0, -1)) await AG.gravar(col, o); AG.render(); });
  };

  // fichas: tudo o que apontava para as outras passa a apontar para a que fica (a mais usada)
  AG.ACTS['rep-ficha'] = async (b) => {
    const col = b.dataset.col, rs = b.dataset.ids.split('|').map((id) => ST.data[col].get(id)).filter(Boolean); if (rs.length < 2 || !RP.podeJuntar(col, rs)) return;
    const us = new Map(rs.map((o) => [o.id, usos(col, o)])), cheia = (o) => Object.values(o).filter((v) => v !== '' && v != null).length;
    const f = rs.slice().sort((x, y) => us.get(y.id) - us.get(x.id) || cheia(y) - cheia(x))[0], out = rs.filter((o) => o !== f), n = out.reduce((t, o) => t + us.get(o.id), 0);
    if (!(await AGDR.confirmar('Juntar numa só ficha?', 'Fica «' + (f.nome || '') + '» com os dados das ' + rs.length + '. ' + (n ? n + (n === 1 ? ' registo passa' : ' registos passam') + ' para esta ficha. ' : '') + 'Pode desfazer logo a seguir.'))) return;
    const antigo = copia(f), foras = out.map(copia), antes = new Map(); let ok = true;
    if ((await AG.gravar(col, RP.juntarFicha(col, f, out))) === null) return;
    for (const o of out) for (const [c, novo, velho] of RP.ligadosFicha(S(), col, o, f)) { const k = c + '|' + velho.id; if (!antes.has(k)) antes.set(k, [c, copia(velho)]); if ((await AG.gravar(c, novo)) === null) ok = false; }
    if (ok) for (const o of out) await AG.apagar(col, o.id, true);
    AG.render();
    toast(ok ? 'Fichas juntas numa só.' : 'Juntei os dados, mas há registos que não tem permissão para mudar: as duas fichas continuam.', 'Desfazer', async () => { await AG.gravar(col, antigo); for (const o of foras) await AG.gravar(col, o); for (const [c, o] of antes.values()) await AG.gravar(c, o); AG.render(); });
  };

  // ---------- aparecem sozinhos ----------
  // janela com os casos um a um; «sos» quando abriu sem ninguém pedir (só os casos que ainda não foram vistos)
  const VISTOS = 'rep_vistos', vistos = () => new Set(AG.ls.get(VISTOS) || []);
  const marcarVistos = (ks) => AG.ls.set(VISTOS, [...new Set([...vistos(), ...ks])].slice(-800));
  let J = null; // { ks: [chaves], i, sos }
  const dlg = () => document.getElementById('dlgcasos');
  function fecharCasos() { const d = dlg(); if (J) marcarVistos(J.ks); J = null; if (d) { const t = d.querySelector('#toast'); if (t) document.body.appendChild(t); if (d.open) d.close(); d.remove(); } }
  function desenharCasos() {
    const d = dlg(); if (!d || !J) return;
    const K = contexto(), gs = casos(K), por = new Map(gs.map((g) => [chave(g), g]));
    // os resolvidos saem; um caso de três que passou a dois continua
    J.ks = J.ks.map((k) => { if (por.has(k)) return k; const ids = k.split('|').slice(1), g = gs.find((x) => x.col === k.split('|')[0] && x.rs.filter((o) => ids.includes(o.id)).length > 1); return g ? chave(g) : ''; }).filter((k, i, xs) => k && xs.indexOf(k) === i);
    if (!J.ks.length) { fecharCasos(); if (!gs.length) toast('Não há mais registos repetidos por rever.'); return; }
    J.i = Math.max(0, Math.min(J.i, J.ks.length - 1));
    const n = J.ks.length, g = por.get(J.ks[J.i]), foco = document.activeElement && d.contains(document.activeElement) ? document.activeElement.dataset.r : '';
    d.querySelector('.rep-j').innerHTML = '<header><h2 id="dlgcasos-t">' + (n === 1 ? 'Parece repetido' : 'Parecem repetidos: ' + (J.i + 1) + ' de ' + n) + '</h2><button type="button" class="b x" data-r="fechar" aria-label="Fechar" title="Fechar">×</button></header><div class="rep-corpo">'
      + (J.sos && J.i === 0 ? '<p class="mut">' + (n === 1 ? 'Há um caso novo que parece' : 'Há ' + n + ' casos que parecem') + ' a mesma coisa inserida mais do que uma vez. Compare e escolha: o AgroDR não apaga nada sozinho.</p>' : '') + cartao(g, K, true) + '</div>'
      + '<footer><button type="button" class="b" data-r="fechar">' + (J.sos ? 'Mais tarde' : 'Fechar') + '</button>' + (n > 1 ? '<span class="rep-nav"><button type="button" class="b" data-r="ant"' + (J.i ? '' : ' disabled') + '>‹ Anterior</button><button type="button" class="b" data-r="seg"' + (J.i + 1 < n ? '' : ' disabled') + '>Seguinte ›</button></span>' : '') + '</footer>';
    const x = (foco && d.querySelector('[data-r="' + foco + '"]:not([disabled])')) || d.querySelector('footer [data-r="fechar"]'); if (x) x.focus();
  }
  function abrirCasos(ks, k, sos) {
    if (!ks.length) return; if (dlg()) fecharCasos();
    J = { ks, i: Math.max(0, ks.indexOf(k)), sos: !!sos };
    const d = document.createElement('dialog'); d.id = 'dlgcasos'; d.setAttribute('aria-labelledby', 'dlgcasos-t'); d.innerHTML = '<div class="rep-j"></div>'; document.body.appendChild(d);
    d.addEventListener('cancel', (e) => { if (e.target !== d) return; e.preventDefault(); fecharCasos(); });
    d.addEventListener('click', (e) => { const b = e.target.closest('[data-r]'); if (!b || b.closest('.conf-w') || !J) return; e.stopPropagation(); if (b.dataset.r === 'fechar') return fecharCasos(); J.i += b.dataset.r === 'seg' ? 1 : -1; desenharCasos(); d.querySelector('.rep-corpo').scrollTop = 0; });
    d.showModal(); desenharCasos();
  }
  AG.ACTS['rep-comparar'] = (b) => { const gs = casos(contexto()), ks = b.dataset.ks ? b.dataset.ks.split(' ').map((i) => gs[Number(i)]).filter(Boolean).map(chave) : gs.map(chave); abrirCasos(ks, b.dataset.k || ''); };

  // que casos interessam em cada página
  const DE = { venda: (g) => !ehFicha(g.col) && classe(g) === 'venda', compra: (g) => !ehFicha(g.col) && classe(g) === 'compra' };
  const PAG = {
    painel: () => true, vendas: DE.venda, documentos: (g) => g.col === 'doc', atividades: (g) => g.col === 'atv', custos: (g) => g.col === 'custo' || g.col === 'inv', stock: (g) => DE.compra(g) || g.col === 'prod', rentabilidade: (g) => g.mais.v > 0.005,
    entidades: (g) => g.col === 'ent', recursos: (g) => g.col === 'trab' || g.col === 'maq', catalogos: (g) => g.col === 'prod', maodeobra: (g) => g.mais.h > 0.005 || g.col === 'trab',
    fitossanidade: (g) => g.col === 'atv' && ['pulverizacao', 'biologico'].includes(g.rs[0].tipo), fertilizacao: (g) => g.col === 'atv' && ['fertilizacao', 'plano_fert'].includes(g.rs[0].tipo), rega: (g) => g.col === 'atv' && ['rega', 'tanque', 'contador'].includes(g.rs[0].tipo),
  };
  const COM_CAMPANHA = ['vendas', 'documentos', 'atividades', 'custos', 'rentabilidade'];
  const FEM = { venda: ['uma venda', 'vendas', 1], compra: ['uma compra', 'compras', 1], receita: ['uma receita', 'receitas', 1], atv: ['um registo do caderno', 'registos do caderno'], doc: ['um documento', 'documentos'], custo: ['um custo', 'custos'], inv: ['um investimento', 'investimentos'], ent: ['uma entidade', 'entidades', 1], prod: ['um produto', 'produtos'], trab: ['um trabalhador', 'trabalhadores'], maq: ['uma máquina', 'máquinas', 1] };
  const nomeDe = (xs, v) => { const ks = [...new Set(xs.map((g) => (v === 'documentos' || ehFicha(g.col) || g.col === 'atv' || g.col === 'inv' ? g.col : classe(g))))]; return ks.length === 1 ? FEM[ks[0]] : ['um registo', 'registos']; };
  function avisos(v) {
    document.querySelectorAll('.rep-av,.rep-p').forEach((x) => x.remove());
    if (v === 'repetidos' || document.body.classList.contains('portao') || document.body.classList.contains('modo-admin')) return;
    const K = contexto(), gs = casos(K), view = document.getElementById('view'); if (!view) return;
    if (v === 'maodeobra') { const c = AG.cfg(), hs = horasMais().filter((g) => C.inCamp(g.data, AG.campanhaAtual(), c)), h = hs.reduce((t, g) => t + g.h, 0); if (h > 0.005) view.insertAdjacentHTML('afterbegin', '<div class="rep-av" role="status">' + AGDR.ICON('sino', 22) + '<div><b>' + (hs.length === 1 ? 'Há um dia' : 'Há ' + hs.length + ' dias') + ' com horas sobrepostas.</b> A mesma pessoa tem mais horas do que as do relógio: ' + fh(h) + ' a mais.</div><button class="b s p" data-act="rep-horas">Rever</button></div>'); }
    if (!gs.length) return;
    const c = AG.cfg(), xs = PAG[v] ? gs.filter((g) => PAG[v](g) && (!COM_CAMPANHA.includes(v) || g.rs.some((o) => C.inCamp(o.data, AG.campanhaAtual(), c)))) : [];
    if (xs.length) {
      const [um, muitos, f] = nomeDe(xs, v), so = xs.filter((g) => !ehFicha(g.col)), m = so.reduce((t, g) => t + g.mais.v, 0), h = so.reduce((t, g) => t + g.mais.h, 0), n = xs.length, a = f ? 'a' : 'o';
      const mais = [m > 0.005 ? AG.eur2(m) + ' com IVA' : '', h > 0.005 && (v === 'maodeobra' || v === 'painel' || v === 'atividades') ? AG.fmt1.format(h) + ' h' : ''].filter(Boolean).join(' e ');
      view.insertAdjacentHTML('afterbegin', '<div class="rep-av" role="status">' + AGDR.ICON('sino', 22) + '<div><b>' + (n === 1 ? 'Há ' + um + ' que parece repetid' + a + '.' : 'Há ' + n + ' ' + muitos + ' que parecem repetid' + a + 's.') + '</b>' + (mais ? ' Se for a mesma coisa, ' + (n === 1 ? 'está' : 'estão') + ' a contar ' + mais + ' a mais.' : '') + '</div><button class="b s p" data-act="rep-comparar" data-ks="' + xs.map((g) => gs.indexOf(g)).join(' ') + '">Comparar</button></div>');
    }
    // marca em cada linha
    const de = new Map(); gs.forEach((g, i) => g.rs.forEach((o) => { if (!de.has(g.col + '|' + o.id)) de.set(g.col + '|' + o.id, i); }));
    const achada = (b) => { const id = b.dataset.id, a = b.dataset.act, col = a === 'doc-abrir' ? 'doc' : /^(edit|dup)-atv$/.test(a) ? 'atv' : a === 'edit' ? b.dataset.col : ''; if (!col) return; let i = de.get(col + '|' + id); if (i === undefined && (col === 'venda' || col === 'compra')) { const o = ST.data[col].get(id), d = o && C.docDaVenda(o); if (d) i = de.get('doc|' + d); } return i; };
    const marcar = (raiz, sel) => raiz.querySelectorAll(sel).forEach((r) => {
      let i; for (const b of r.querySelectorAll('[data-id][data-act]')) { i = achada(b); if (i !== undefined) break; } if (i === undefined) return;
      const td = r.tagName === 'TR' ? [...r.children].find((x) => !x.classList.contains('ac') && x.textContent.trim()) : r; if (!td) return;
      td.insertAdjacentHTML(r.tagName === 'TR' ? 'beforeend' : 'afterbegin', ' <button type="button" class="pill av rep-p" data-act="rep-comparar" data-ks="' + i + '" title="Já existe um registo igual: comparar">Repetido?</button>');
    });
    marcar(view, 'tbody tr, [data-pag-lista] > *');
    AGDR.aoVirar = (t) => marcar(t, 'tbody tr'); // ao mudar de página numa lista que só escreve as linhas à vista
  }
  // a janela abre sozinha quando há casos por ver, sem interromper um formulário nem a escrita
  let tSos = 0;
  const FORA = ['entrada', 'unidades', 'escolher', 'admin', 'conta', 'repetidos', 'importar', 'importados', 'dados', 'assistente'];
  function talvezAbrir(v) {
    clearTimeout(tSos); if (AG.APOIO || FORA.includes(v)) return;
    tSos = setTimeout(() => {
      const bc = document.body.classList; if (bc.contains('portao') || bc.contains('modo-admin') || document.querySelector('dialog[open],.conf-w') || document.hidden || ['loading', 'erro', 'lento'].includes(ST.mode)) return;
      const f = document.activeElement; if (f && /^(INPUT|TEXTAREA|SELECT)$/.test(f.tagName)) return;
      const ja = vistos(), ks = casos(contexto()).map(chave).filter((k) => !ja.has(k)); if (ks.length) abrirCasos(ks, '', true);
    }, AG.REP_ESPERA || 1500);
  }
  const depois = AGDR.after;
  AGDR.after = (v) => { AGDR.aoVirar = null; if (depois) depois(v); setTimeout(() => { try { if (J) desenharCasos(); avisos(v); talvezAbrir(v); } catch (e) { console.warn('registos repetidos', e); } }, 0); };

  // ---------- alerta ----------
  const alBase = C.alertas;
  C.alertas = (Sx, c, h, m) => {
    const out = alBase(Sx, c, h, m); if (((c && c.auto) || {}).repet === false) return out;
    try { const n = RP.grupos(Sx).length + RP.gruposFichas(Sx).length; if (n) out.push({ n: 'aviso', a: 'Registos repetidos', ir: '#repetidos', botao: 'Rever', t: (n === 1 ? 'Há registos que parecem repetidos (1 caso)' : 'Há registos que parecem repetidos (' + n + ' casos)') + '. Podem estar a contar custos, horas ou vendas a mais. Reveja em Atividades de Campo › Registos repetidos.' }); } catch (e) { console.warn('registos repetidos', e); }
    try { const hs = c && c.mo_sobrepor === 'Não verificar' ? [] : RP.horasAMais(Sx), n = hs.length; if (n) out.push({ n: 'aviso', a: 'Horas sobrepostas', ir: '#repetidos', botao: 'Rever', t: (n === 1 ? 'Num dia' : 'Em ' + n + ' dias') + ' a mesma pessoa ou máquina tem mais horas do que as do relógio: ' + AG.fmt1.format(hs.reduce((t, g) => t + g.h, 0)) + ' h de mão de obra a mais. Reveja em Atividades de Campo › Registos repetidos › Horas sobrepostas.' }); } catch (e) { console.warn('horas sobrepostas', e); }
    return out;
  };
  document.head.insertAdjacentHTML('beforeend', '<style>.rep-ul{margin:8px 0 0;padding-left:18px;font-size:13.5px}.rep-av{display:flex;gap:12px;align-items:center;background:#fff8e1;border-left:4px solid var(--pear,#c0ca33);padding:10px 14px;margin-bottom:14px;font-size:14px;box-shadow:0 1px 2px rgba(0,0,0,.06)}.rep-av>div{flex:1}.rep-av .ic{flex:none;color:#8a6d00}.rep-p{border:0;cursor:pointer;font-family:inherit;white-space:nowrap}.rep-p:hover{background:#ffe98a}'
    + '#dlgcasos{width:min(860px,96vw);padding:0;border:0;border-radius:10px;max-height:92vh;overflow:hidden}#dlgcasos .rep-j{display:flex;flex-direction:column;max-height:92vh}#dlgcasos header{display:flex;justify-content:space-between;align-items:center;gap:10px;padding:14px 20px;border-bottom:1px solid var(--line,#e5ebe7)}#dlgcasos header h2{margin:0;font-size:18px}#dlgcasos .rep-corpo{padding:16px 20px;overflow:auto}#dlgcasos footer{display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;padding:12px 20px;border-top:1px solid var(--line,#e5ebe7)}#dlgcasos .rep-nav{display:flex;gap:8px}#dlgcasos .conf-w{position:fixed}'
    + '#dlgrep{width:min(820px,96vw)}#dlgrep .rep-corpo{padding:16px 20px;overflow:auto}#dlgrep p{margin:0 0 12px}'
    + '.rep-t{width:100%;border-collapse:collapse;font-size:14px}.rep-t th,.rep-t td{text-align:left;vertical-align:baseline;padding:7px 10px;border-bottom:1px solid var(--line,#e5ebe7);min-width:130px}.rep-t th[scope=row]{min-width:0;white-space:nowrap;font-weight:500;color:var(--mut,#6b7a72)}.rep-t thead th{font-weight:600}.rep-t tr.rep-dif td{background:#fff8e1}.rep-t tfoot td,.rep-t tfoot th{border-bottom:0}.rep-g h2{display:flex;gap:8px;align-items:center}'
    + '@media(max-width:560px){.rep-t{font-size:13px}.rep-t th,.rep-t td{padding:6px;min-width:104px}.rep-t th[scope=row]{white-space:normal}}</style>');
})();
