// AgroDR · arquivar fichas e voltar a usá-las (regras em calc.js: C.emUso e C.FICHAS_USO).
//  · Uma parcela, subparcela, zona, setor, contador, máquina, trabalhador, produto, entidade… que já não se usa arquiva-se no menu ⋮ da lista.
//  · Os registos que tem ficam guardados e continuam nos relatórios; registos novos já não a podem usar (a recusa está em AG.gravar).
//  · Arquivar uma parcela leva com ela as suas subparcelas. «Voltar a usar» desfaz a qualquer altura.
(function (C) {
  'use strict';
  const AG = window.AG, AGDR = window.AGDR; if (!AG || !AGDR || !C) return;
  const { L, S, esc, toast, ST } = AG, USO = C.FICHAS_USO, FEM = /^(sub|parc|zona|maq|oper|justif|ent)$/;
  const pode = (col, o) => !AGDR.podeGravar || AGDR.podeGravar(col, o);
  const igual = (a, b) => String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase();

  // etiqueta «Arquivada» e botão do menu ⋮ das listas
  AGDR.usoPill = (col, o) => (!USO[col] || AG.emUso(col, o) ? '' : ' <span class="pill"' + (o.arquivado_em ? ' title="' + esc(INTL.data(o.arquivado_em)) + '"' : '') + '>' + (FEM.test(col) ? 'Arquivada' : 'Arquivado') + '</span>');
  AGDR.usoBotao = (col, o, form) => (!USO[col] || !o || !o.id ? '' : '<button type="button"' + (form ? ' class="b"' : '') + ' data-act="ficha-uso" data-col="' + col + '" data-id="' + esc(o.id) + '">' + (AG.emUso(col, o) ? 'Arquivar' : 'Voltar a usar') + '</button>');

  // registos que usam a ficha e o que está por fazer só com ela
  const chave = (col, o) => (col === 'parc' || col === 'ent' ? o.nome : o.id);
  function usos(col, o) {
    const Sx = S(), subs = new Set(col === 'parc' ? (Sx.sub || []).filter((s) => igual(s.parcela, o.nome)).map((s) => s.id) : []), k = chave(col, o);
    const usa = (c, r) => { let sim = false; if (col === 'oper') return igual(r.operacao, o.nome); C.fichasDe(c, r, (cc, id) => { if ((cc === col && id === k) || (cc === 'sub' && subs.has(id))) sim = true; return true; }); return sim; };
    const fora = new Set(Object.keys(USO).concat(['cfg', 'wcx', 'anexo', 'valdia', 'tarefa', 'rec', 'ordem', 'regra', 'fixo', 'lcompra', 'orcam'])); let n = 0;
    Object.keys(Sx).forEach((c) => { if (!fora.has(c)) (Sx[c] || []).forEach((r) => { if (usa(c, r)) n++; }); });
    const semSub = (r) => { const ids = r.subs || []; return ids.length && ids.every((id) => id === o.id || subs.has(id) || !AG.emUso('sub', ST.data.sub.get(id))); };
    const porFazer = /^(sub|parc)$/.test(col) ? (Sx.tarefa || []).filter((t) => t.estado !== 'feita' && semSub(t)).length + (Sx.rec || []).filter((r) => !/^(Aplicada|Rejeitada)$/.test(r.estado || '') && semSub(r)).length + (Sx.ordem || []).filter((x) => x.estado === 'planeada' && semSub(x)).length : 0;
    return { n, subs: [...subs].filter((id) => AG.emUso('sub', ST.data.sub.get(id))).length, porFazer, aDecorrer: (Sx.ordem || []).some((x) => /^(em_curso|pausa)$/.test(x.estado || '') && usa('ordem', x)) };
  }
  AGDR.usosFicha = usos;

  const guarda = async (col, o, sim) => {
    const n = { ...o }, k = USO[col];
    if (sim) n[k] = k === 'arquivado' ? 'Sim' : 'Não';
    else { if (C.arquivado(n)) n.arquivado = 'Não'; if (n.visivel === 'Não') n.visivel = 'Sim'; if (n.ativo === 'Não' || n.ativo === false) n.ativo = 'Sim'; if (/^(setor|contador)$/.test(col) && n.data_remocao && n.data_remocao <= AG.hoje()) n.data_remocao = ''; }
    return (await AG.gravar(col, n)) !== null;
  };
  const feito = (txt, antes) => { AG.render(); toast(txt, 'Desfazer', async () => { for (const [c, o] of antes) await AG.gravar(c, o, { repor: 1 }); AG.render(); }); };

  async function arquivar(col, o) {
    const u = usos(col, o);
    if (u.aDecorrer) { toast('Há uma ordem de trabalho a decorrer com «' + (o.nome || '') + '». Termine-a antes de arquivar.'); return false; }
    const t = ['Deixa de aparecer nas listas e já não aceita registos novos.',
      u.n ? (u.n === 1 ? 'O registo que já tem continua guardado e nos relatórios.' : 'Os ' + INTL.loc(u.n) + ' registos que já tem continuam guardados e nos relatórios.') : '',
      u.subs ? (u.subs === 1 ? 'A subparcela desta parcela também deixa de aceitar registos.' : 'As ' + u.subs + ' subparcelas desta parcela também deixam de aceitar registos.') : '',
      u.porFazer ? (u.porFazer === 1 ? 'Há 1 trabalho por fazer só aqui: deixa de dar alertas.' : 'Há ' + u.porFazer + ' trabalhos por fazer só aqui: deixam de dar alertas.') : '',
      'Pode voltar a usar quando quiser.'].filter(Boolean).map((x) => INTL.t(x)).join(' ');
    if (!(await AGDR.confirmar('Arquivar «' + (o.nome || '') + '»?', t))) return false;
    const antes = [[col, JSON.parse(JSON.stringify(o))]]; if (!(await guarda(col, o, true))) return false;
    feito('«' + (o.nome || '') + '»: já não aceita registos novos.', antes); return true;
  }
  // voltar a usar: numa subparcela arquivada com a parcela, é a parcela que volta (com a confirmação de quem usa)
  async function voltar(col, id) {
    const o = col === 'parc' || col === 'ent' ? L(col).find((x) => x.id === id) : ST.data[col] && ST.data[col].get(id); if (!o) return false;
    const antes = [], P = col === 'sub' ? L('parc').filter((p) => C.arquivado(p) && igual(p.nome, o.parcela)) : [];
    if (P.length) {
      const irmas = L('sub').filter((s) => s.id !== o.id && !C.arquivado(s) && igual(s.parcela, o.parcela)).length;
      if (!(await AGDR.confirmar('Voltar a usar a parcela «' + o.parcela + '»?', 'A subparcela está arquivada com a parcela.' + (irmas ? ' ' + (irmas === 1 ? 'Volta também a outra subparcela da parcela.' : 'Voltam também as outras ' + irmas + ' subparcelas da parcela.') : '')))) return false;
    }
    for (const p of P) { antes.push(['parc', JSON.parse(JSON.stringify(p))]); if (!(await guarda('parc', p, false))) return false; }
    if (!C.emUso(null, '', o) || o.data_remocao) { antes.push([col, JSON.parse(JSON.stringify(o))]); if (!(await guarda(col, o, false))) return false; }
    feito('«' + (o.nome || '') + '»: volta a aceitar registos.', antes); return true;
  }
  AGDR.voltarUso = voltar; AGDR.arquivarFicha = arquivar;
  AG.ACTS['ficha-uso'] = async (b) => {
    const col = b.dataset.col, o = ST.data[col] && ST.data[col].get(b.dataset.id); if (!o) return;
    if (!pode(col, o)) { toast('Não tem permissão para editar este menu nesta unidade de exploração. Peça ao proprietário da unidade.'); return; }
    const ok = AG.emUso(col, o) ? await arquivar(col, o) : await voltar(col, o.id);
    const f = b.closest('form'); if (ok && f) { const d = f.closest('dialog'); if (d && d.open) { delete d.dataset.sujo; d.close(); } }
  };
  document.head.insertAdjacentHTML('beforeend', '<style>tr.fora>td:not(.ac){opacity:.62}</style>');
})(typeof C !== 'undefined' ? C : null);
