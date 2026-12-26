// AgroDR · registos repetidos (regras em repetidos.js).
//  · Ao guardar um registo do caderno, um documento, uma compra, uma venda ou um custo que parece já existir, mostra os dois lado a lado e pergunta.
//  · Atividades de Campo › Registos repetidos: os que já existem, para juntar num só, apagar um deles ou confirmar que são diferentes.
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
    if (col === 'doc') return RP.totalDoc(o);
    if (N(o.valor_iva) > 0) return N(o.valor_iva);
    const tx = col === 'compra' ? (C.vazio(o.iva) ? C.taxaProd(K.ix.prod[o.prod], K.c) : N(o.iva)) : col === 'venda' ? C.ivaVenda(o, K.c) : col === 'receita' ? C.ivaReceita(o, K.c) : col === 'inv' ? C.ivaInv(o, K.c) : C.ivaCusto(o, K.c);
    return C.comIva(o.valor, tx);
  };
  const comparar = (col, rs, K) => RP.comparar(col, rs, K.ix, { valor: (c, o) => { const v = valorIva(c, o, K); return v ? AG.eur2(v) : ''; } });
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
  const melhor = (rs) => rs.slice().sort((a, b) => (b.prods || []).length - (a.prods || []).length || (b.subs || []).length - (a.subs || []).length)[0];
  const horas = (o) => (o.trab || []).reduce((t, l) => t + N(l.h), 0);
  // o que conta a mais se forem mesmo o mesmo: no caderno, a diferença para o registo junto; no resto, tudo menos o maior
  const aMais = (g, K) => {
    const v = g.rs.map((o) => valorIva(g.col, o, K));
    if (g.col === 'atv') { const f = melhor(g.rs), j = RP.juntar(f, g.rs.filter((o) => o !== f)), t = (xs) => xs.reduce((a, b) => a + b, 0); return { v: Math.max(0, t(v) - valorIva('atv', j, K)), h: Math.max(0, t(g.rs.map(horas)) - horas(j)) }; }
    return { v: v.reduce((a, b) => a + b, 0) - Math.max(...v), h: 0 };
  };
  const classe = (g) => (g.col === 'atv' || g.col === 'custo' || g.col === 'inv' ? 'custo' : g.col === 'compra' || (g.col === 'doc' && g.rs[0].mov === 'Entrada') ? 'compra' : 'venda');
  let FILTRO = '';
  const TIT = { atv: 'Caderno de campo', doc: 'Documentos', compra: 'Compras', venda: 'Vendas', custo: 'Custos', receita: 'Receitas', inv: 'Investimentos' };
  if (!VIEWS.some((v) => v[0] === 'repetidos')) VIEWS.push(['repetidos', 'Registos repetidos']);
  RENDER.repetidos = () => {
    const K = contexto(), gs = grupos(), cols = RP.COLS.filter((c) => gs.some((g) => g.col === c)); if (FILTRO && !cols.includes(FILTRO)) FILTRO = '';
    const tot = { custo: 0, compra: 0, venda: 0, h: 0 }; gs.forEach((g) => { g.mais = aMais(g, K); tot[classe(g)] += g.mais.v; tot.h += g.mais.h; });
    const ver = FILTRO ? gs.filter((g) => g.col === FILTRO) : gs;
    const chip = (k, t, n) => '<button class="chip' + (FILTRO === k ? ' on' : '') + '" data-act="rep-ver" data-v="' + k + '">' + t + ' (' + n + ')</button>';
    const cartao = (g) => {
      const o = g.rs[0], ids = g.rs.map((x) => x.id).join('|'), ed = g.rs.every((x) => pode(g.col, x, 'e')), dat = [...new Set(g.rs.map((x) => x.data))].map((d) => String(d || '').split('-').reverse().join('/')).join(' e ');
      const t = g.col === 'atv' ? (C.TIPOS[o.tipo] || o.tipo) + (o.operacao && o.operacao !== C.TIPOS[o.tipo] ? ' · ' + o.operacao : '') : g.col === 'doc' ? [o.tipo_doc || 'Documento', o.codigo, o.entidade].filter(Boolean).join(' · ') : o.desc || o.fruta || (K.ix.prod[o.prod] || {}).nome || RP.NOME[g.col];
      const m = [g.mais.v > 0.005 ? AG.eur2(g.mais.v) + ' com IVA' : '', g.mais.h > 0.005 ? AG.fmt1.format(g.mais.h) + ' h' : ''].filter(Boolean).join(' e ');
      return '<section class="card rep-g" data-ids="' + esc(ids) + '"><div class="row" style="justify-content:space-between;align-items:baseline"><h2 style="margin:0">' + (g.col === 'atv' ? AGDR.ICON(AGDR.TIPO_ICON[o.tipo] || 'atividades', 20) + ' ' : '') + esc(t) + '</h2><span class="mut">' + esc(dat) + ' · ' + g.rs.length + ' iguais</span></div>'
        + '<p class="' + (m ? 'neg' : 'mut') + '" style="margin:4px 0 8px">' + (m ? 'Se for o mesmo, está a contar ' + m + ' a mais.' : 'Se for o mesmo, não há valor a contar a mais: os registos completam-se ou não têm valor.') + '</p>'
        + tabela(comparar(g.col, g.rs, K), g.rs.map((x, i) => 'Registo ' + (i + 1)), g.rs.map((x) => '<div class="row"><button class="b s" data-act="edit" data-col="' + g.col + '" data-id="' + esc(x.id) + '">Abrir</button>' + (ed ? '<button class="b s d" data-act="rep-apagar" data-col="' + g.col + '" data-id="' + esc(x.id) + '">Apagar este</button>' : '') + '</div>'))
        + (ed ? '<div class="row" style="margin-top:10px">' + (g.col === 'atv' ? '<button class="b p" data-act="rep-juntar" data-ids="' + esc(ids) + '">Juntar num só</button>' : '') + '<button class="b" data-act="rep-ok" data-col="' + g.col + '" data-ids="' + esc(ids) + '">São diferentes: manter todos</button></div>' : '') + '</section>';
    };
    const kp = [['Custos a mais', tot.custo], ['Compras a mais', tot.compra], ['Vendas a mais', tot.venda]].filter((x) => x[1] > 0.005).map(([l, v]) => AG.kpi(l, AG.eur2(v), 'com IVA')).concat(tot.h > 0.005 ? [AG.kpi('Horas a mais', AG.fmt1.format(tot.h) + ' h', 'de mão de obra')] : []);
    const MAX = 20;
    return { t: 'Registos repetidos', s: gs.length ? gs.length + (gs.length === 1 ? ' caso por rever' : ' casos por rever') : 'Sem repetidos por rever',
      h: (gs.length ? '<section class="card"><p style="margin:0">Estes registos parecem o mesmo trabalho, documento ou valor inserido mais do que uma vez. O AgroDR não apaga nada sozinho: compare e escolha em cada caso. «Juntar num só» fica com o registo mais completo e acrescenta-lhe o que só o outro tem.</p>' + (kp.length ? '<p class="mut" style="margin:10px 0 6px">Se forem todos o mesmo, os totais contam a mais:</p><div class="kpis">' + kp.join('') + '</div>' : '')
        + (cols.length > 1 ? '<div class="chips" style="margin-top:10px">' + chip('', 'Todos', gs.length) + cols.map((c) => chip(c, TIT[c], gs.filter((g) => g.col === c).length)).join('') + '</div>' : '') + '</section>' + ver.slice(0, MAX).map(cartao).join('') + (ver.length > MAX ? '<p class="mut">Mostro ' + MAX + ' de ' + ver.length + '. Os seguintes aparecem à medida que resolve estes.</p>' : '')
        : '<div class="card">' + AG.vazio('Sem registos repetidos', 'Ao guardar um registo igual a outro que já existe, o AgroDR mostra os dois lado a lado e pergunta.') + '</div>') };
  };
  AG.ACTS['rep-ver'] = (b) => { FILTRO = b.dataset.v; AG.render(); };

  // o que aponta para um registo que vai sair passa a apontar para o que fica: anexos, ordens de trabalho e recomendações
  const ligacoes = (id) => [...L('anexo').filter((a) => a.col === 'atv' && a.rid === id).map((o) => ['anexo', o, 'rid']), ...L('ordem').filter((o) => o.atv_id === id).map((o) => ['ordem', o, 'atv_id']), ...L('rec').filter((o) => o.atv === id).map((o) => ['rec', o, 'atv'])];
  const copia = (o) => JSON.parse(JSON.stringify(o));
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

  // ---------- alerta ----------
  const alBase = C.alertas;
  C.alertas = (Sx, c, h, m) => {
    const out = alBase(Sx, c, h, m); if (((c && c.auto) || {}).repet === false) return out;
    try { const n = RP.grupos(Sx).length; if (n) out.push({ n: 'aviso', a: 'Registos repetidos', ir: '#repetidos', botao: 'Rever', t: (n === 1 ? 'Há registos que parecem repetidos (1 caso)' : 'Há registos que parecem repetidos (' + n + ' casos)') + '. Podem estar a contar custos, horas ou vendas a mais. Reveja em Atividades de Campo › Registos repetidos.' }); } catch (e) { console.warn('registos repetidos', e); }
    return out;
  };
  document.head.insertAdjacentHTML('beforeend', '<style>#dlgrep{width:min(820px,96vw)}#dlgrep .rep-corpo{padding:16px 20px;overflow:auto}#dlgrep p{margin:0 0 12px}'
    + '.rep-t{width:100%;border-collapse:collapse;font-size:14px}.rep-t th,.rep-t td{text-align:left;vertical-align:baseline;padding:7px 10px;border-bottom:1px solid var(--line,#e5ebe7);min-width:130px}.rep-t th[scope=row]{min-width:0;white-space:nowrap;font-weight:500;color:var(--mut,#6b7a72)}.rep-t thead th{font-weight:600}.rep-t tr.rep-dif td{background:#fff8e1}.rep-t tfoot td,.rep-t tfoot th{border-bottom:0}.rep-g h2{display:flex;gap:8px;align-items:center}'
    + '@media(max-width:560px){.rep-t{font-size:13px}.rep-t th,.rep-t td{padding:6px;min-width:104px}.rep-t th[scope=row]{white-space:normal}}</style>');
})();
