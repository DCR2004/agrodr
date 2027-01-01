// AgroDR · dados por completar (regras em completar.js).
//  · Atividades de Campo › Dados por completar: o que falta em registos e fichas, o que isso muda nas contas e um botão para abrir cada um. Só lê: nada é preenchido sozinho.
//  · Ao guardar um registo novo: pede a subparcela quando o tipo de registo a exige e pergunta antes de guardar um tratamento ou uma adubação sem produtos.
(function (C) {
  'use strict';
  const AG = window.AG, AGDR = window.AGDR; if (!AG || !AGDR || !C || !C.porCompletar) return;
  const { S, esc, toast, RENDER, ST } = AG, N = C.N, dt = (d) => (d ? INTL.data(String(d).slice(0, 10)) : '');
  AGDR.novaPagina('completar', 'Dados por completar', 'atividades', 'repetidos');
  const V = { todas: false, abertos: null };
  const pode = (col, o) => !AGDR.pode || !AGDR.menuDe || AGDR.pode(AGDR.menuDe(col, o), 'v');
  const subsN = (ids) => (ids || []).map((x) => (ST.data.sub.get(x) || {}).nome).filter(Boolean).join(', ');
  const fiscal = () => INTL.atual().fiscal || 'NIF';
  // título e o que muda por faltar
  const G = {
    prod_preco: ['Produtos usados sem preço', 'Não têm compra com valor nem preço de referência: o custo destes produtos conta como zero nos registos.'],
    trab_custo: ['Trabalhadores sem custo por hora', () => (N(AG.cfg().custo_hora) > 0 ? 'Conta o valor geral de Definições › Automatismos: ' + INTL.dinheiro(N(AG.cfg().custo_hora), 2) + ' por hora.' : 'A mão de obra destas pessoas conta como zero.')],
    maq_custo: ['Máquinas sem custo por hora', 'O trabalho destas máquinas conta como zero nos custos.'],
    sem_horas: ['Registos com horas por indicar', 'Há trabalhadores ou máquinas com zero horas: esse trabalho não conta nos custos nem nas horas.'],
    sem_sub: ['Registos sem subparcela', 'O custo destes registos fica em custos gerais e não aparece na subparcela.'],
    sem_prod: ['Tratamentos e adubações sem produtos', 'Não contam para o stock, os custos, o intervalo de segurança nem para os nutrientes aplicados.'],
    trat_gente: ['Tratamentos sem quem os fez', 'O custo do trabalho não conta e o registo não diz quem aplicou.'],
    colh_kg: ['Colheitas sem quilos', 'Não entram na produção por hectare nem na conta entre a fruta colhida e a vendida.'],
    colh_gente: ['Colheitas sem mão de obra nem serviço', 'O custo da colheita fica mais baixo do que foi.'],
    colh_lote: ['Colheitas sem lote', 'A fruta não se pode seguir até ao cliente em Rastreabilidade de lotes.'],
    venda_valor: ['Vendas sem valor', 'A receita destas vendas conta como zero até indicar o valor.'],
    compra_valor: ['Compras com valor zero', 'Não contam no preço do produto, e o valor médio do stock fica mais baixo do que foi.'],
    doc_ent: ['Documentos sem fornecedor nem cliente', 'Não aparecem quando procura por entidade.'],
    prod_ficha: ['Produtos sem tipo ou sem unidade', 'O stock e as doses ficam sem unidade e o produto não aparece no separador certo.'],
    sub_area: ['Subparcelas sem área', 'Não entram nos valores por hectare nem na repartição dos custos.'],
    sub_parc: ['Subparcelas sem n.º de parcelário', 'O registo eletrónico dos tratamentos usa as coordenadas do mapa em vez do número.'],
    ent_nif: [() => 'Clientes e fornecedores sem ' + fiscal(), 'As faturas lidas com o código QR não os reconhecem.'],
  };
  const txt = (v) => (typeof v === 'function' ? v() : v);
  const grupos = () => C.porCompletar(S(), AG.cfg(), { per: V.todas ? null : C.periodo('12m', AG.hoje()), ve: pode, pt: INTL.eDe('PT') }).filter((g) => G[g.k]);
  const linha = (g, x) => {
    const o = x.o, ed = (!AGDR.podeGravar || AGDR.podeGravar(g.col, o)), usos = x.n ? C.nq(x.n, 'registo', 'registos') + (x.ult ? ', o último a ' + dt(x.ult) : '') : '';
    const c = g.col === 'atv' ? [dt(o.data), o.operacao || C.TIPOS[o.tipo] || o.tipo, subsN(o.subs) || (o.fruta || '')] : g.col === 'venda' ? [dt(o.data), [o.fruta, N(o.kg) ? INTL.loc(Math.round(N(o.kg))) + ' kg' : ''].filter(Boolean).join(' · '), [o.cliente, o.doc].filter(Boolean).join(' · ')]
      : g.col === 'compra' ? [dt(o.data), (ST.data.prod.get(o.prod) || {}).nome || '', [o.fornecedor, o.doc].filter(Boolean).join(' · ')] : g.col === 'doc' ? [dt(o.data), [o.tipo_doc || 'Documento', o.codigo].filter(Boolean).join(' '), (o.linhas || []).map((l) => l.produto).filter(Boolean).slice(0, 3).join(', ')]
        : [usos, o.nome || '—', g.col === 'sub' ? [o.cultura, o.parcela].filter(Boolean).join(' · ') : g.col === 'prod' ? [o.tipo, o.unidade].filter(Boolean).join(' · ') : o.funcao || o.tipo || ''];
    return '<tr><td><b>' + esc(c[1]) + '</b></td><td class="d">' + esc(c[0]) + '</td><td>' + esc(c[2]) + '</td><td class="n"><button class="b s" data-act="edit" data-col="' + g.col + '" data-id="' + esc(x.id) + '">' + (ed ? 'Completar' : 'Ver') + '</button></td></tr>';
  };
  RENDER.completar = () => {
    const gs = grupos(), n = gs.reduce((t, g) => t + g.itens.length, 0); if (!V.abertos) V.abertos = new Set(gs.slice(0, 1).map((g) => g.k));
    return { t: 'Dados por completar', s: (n ? INTL.loc(n) + ' por completar · ' : '') + 'O que falta em registos e fichas, e o que isso muda nas contas. Nada é preenchido sozinho',
      ctl: '<div class="chips"><button class="chip' + (V.todas ? '' : ' on') + '" data-act="pc-per" data-v="" aria-pressed="' + !V.todas + '">Últimos 12 meses</button><button class="chip' + (V.todas ? ' on' : '') + '" data-act="pc-per" data-v="1" aria-pressed="' + V.todas + '">Todas as datas</button></div>',
      h: !gs.length ? AG.vazio('Nada por completar', V.todas ? 'Os registos e as fichas têm o que é preciso para as contas.' : 'Os registos dos últimos 12 meses e as fichas têm o que é preciso para as contas.')
        : gs.map((g) => '<details class="card pc-g" data-pc="' + g.k + '"' + (V.abertos.has(g.k) ? ' open' : '') + '><summary><h2>' + esc(txt(G[g.k][0])) + '</h2><span class="pill av">' + INTL.loc(g.itens.length) + '</span><span class="mut pc-e">' + esc(txt(G[g.k][1])) + '</span></summary>'
          + '<div class="scroll"><table class="stack"><tbody>' + g.itens.map((x) => linha(g, x)).join('') + '</tbody></table></div></details>').join('') };
  };
  AG.ACTS['pc-per'] = (b) => { V.todas = b.dataset.v === '1'; V.abertos = null; AG.render(); };
  document.addEventListener('toggle', (e) => { const k = e.target && e.target.dataset && e.target.dataset.pc; if (!k || !V.abertos) return; if (e.target.open) { V.abertos.add(k); if (AGDR.paginar) AGDR.paginar(); } else V.abertos.delete(k); }, true);

  // ---------- ao guardar um registo novo ----------
  const para = () => { const e = new Error('cancelado'); e.cancelado = true; return e; };
  const antes = AG.antesGravarAtv;
  AG.antesGravarAtv = async (o) => {
    const novo = !o.id || !ST.data.atv.get(o.id);
    if (novo && C.semSub(o)) {
      toast(o.tipo === 'rega' ? 'Escolha o setor de rega ou pelo menos uma subparcela.' : o.tipo === 'operacao' ? 'Escolha pelo menos uma subparcela. Para um trabalho geral, use o registo «Tarefa».' : 'Escolha pelo menos uma subparcela.');
      const a = document.querySelector('#fatv .abas [data-aba="registo"]'); if (a) a.click();
      const c = document.querySelector('#fatv #subsel'), m = c && c.closest('.full'); if (m) m.scrollIntoView({ block: 'center' });
      throw para();
    }
    if (novo && C.semProd(o) && !(await AGDR.confirmar('Guardar sem produtos?', 'Este registo não tem nenhum produto. Assim não conta para o stock, os custos, o intervalo de segurança nem para os nutrientes aplicados.'))) { const a = document.querySelector('#fatv .abas [data-aba="produtos"]'); if (a) a.click(); throw para(); }
    if (antes) await antes(o);
  };
  document.head.insertAdjacentHTML('beforeend', '<style>.pc-g>summary{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:4px 12px;align-items:center;cursor:pointer;list-style:none;min-height:40px}.pc-g>summary::-webkit-details-marker{display:none}.pc-g>summary h2{margin:0;padding-left:18px;text-indent:-18px}.pc-g>summary h2::before{content:"›";display:inline-block;width:18px;text-indent:0;transition:transform .15s}.pc-g[open]>summary h2::before{transform:rotate(90deg) translate(-2px,4px)}.pc-g .pc-e{grid-column:1/-1;font-size:14px;padding-left:18px}.pc-g .scroll{margin-top:10px}</style>');
})(typeof C !== 'undefined' ? C : null);
