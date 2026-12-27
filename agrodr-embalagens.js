// AgroDR · embalagens de quem compra a fruta (palotes, caixas…). Os cálculos estão em calc.js (C.embMovs, C.embContas).
//  · Quem compra a fruta entrega as embalagens vazias, com guia de transporte; voltam cheias com a fruta vendida.
//  · Custos › Embalagens: a conta de cada empresa (recebidas, entregues com a fruta, por devolver) e todos os movimentos.
//  · A entrega com a fruta regista-se na própria venda ou guia de remessa; aqui registam-se as guias só de embalagens.
(function (C) {
  'use strict';
  const AG = window.AG, AGDR = window.AGDR; if (!AG || !AGDR || !C || !C.embContas) return;
  const { L, S, esc, ST, VIEWS, RENDER } = AG, I = (k, s) => (AGDR.ICON ? AGDR.ICON(k, s || 20) : '');
  const nf = (n) => C.N(n).toLocaleString('pt-PT'), dt = (s) => String(s || '').slice(0, 10).split('-').reverse().join('-');
  const podeEditar = () => !AGDR.podeGravar || AGDR.podeGravar('doc', {});
  const MODO = { rec: ['Recebidas', 'av'], fruta: ['Entregues com a fruta', 'ok'], vazias: ['Entregues sem venda', ''], acerto: ['Acerto', ''] };

  if (!VIEWS.some((v) => v[0] === 'embalagens')) { const i = VIEWS.findIndex((v) => v[0] === 'vendas'); VIEWS.splice(i < 0 ? VIEWS.length : i + 1, 0, ['embalagens', 'Embalagens']); }
  const g = (AGDR.MENU || []).find((x) => x[0] === 'custos'); if (g && !g[2].includes('embalagens')) g[2].splice(g[2].indexOf('vendas') + 1, 0, 'embalagens');
  if (AGDR.NOMES) AGDR.NOMES.embalagens = 'Embalagens';

  RENDER.embalagens = (c) => {
    const y = AG.campanhaAtual(), Sx = S(), E = C.embIx(Sx), [, fim] = C.range(y, c);
    const contas = C.embContas(Sx, y, c, E), movs = C.embMovs(Sx, E).filter((x) => C.inCamp(x.data, y, c)).map((x) => ({ ...x, entidade: x.empresa })).sort((a, b) => b.data.localeCompare(a.data) || a.s - b.s);
    const edita = podeEditar();
    // totais por tipo de embalagem
    const T = {}; contas.forEach((x) => { const t = (T[C.embK(x.tipo)] = T[C.embK(x.tipo)] || { tipo: x.tipo, rec: 0, ent: 0, saldo: 0 }); t.rec += x.rec; t.ent += x.fruta + x.vazias; t.saldo += x.saldo; });
    const ts = Object.values(T), cap = (s) => s.charAt(0).toUpperCase() + s.slice(1), hoje = AG.hoje ? AG.hoje() : new Date().toISOString().slice(0, 10), quando = fim <= hoje ? 'no fim do período' : 'hoje';
    const saldo = (x) => (x.saldo < 0 ? '<b class="neg">' + nf(-x.saldo) + ' a mais</b><br><span class="mut" style="font-size:12px">saíram mais do que entraram</span>' : '<b>' + nf(x.saldo) + '</b>');
    const acerto = contas.some((x) => x.acerto);
    const tabConta = contas.length ? '<div class="scroll"><table class="stack"><thead><tr><th>Empresa</th><th>Embalagem</th><th class="n">Já tinha</th><th class="n">Recebidas</th><th class="n">Entregues com a fruta</th><th class="n">Entregues sem venda</th>' + (acerto ? '<th class="n">Acertos</th>' : '') + '<th class="n">Por devolver</th><th>Última data</th><th></th></tr></thead><tbody>'
      + contas.map((x) => '<tr><td><b>' + (x.empresa ? esc(x.empresa) : '<span class="neg">Sem empresa indicada</span>') + '</b></td><td>' + esc(cap(C.embPl(x.tipo, 2))) + '</td><td class="n">' + nf(x.ant) + '</td><td class="n">' + nf(x.rec) + '</td><td class="n">' + nf(x.fruta) + '</td><td class="n">' + nf(x.vazias) + '</td>' + (acerto ? '<td class="n">' + nf(x.acerto) + '</td>' : '') + '<td class="n">' + saldo(x) + '</td><td class="d">' + (x.ult ? dt(x.ult) : '—') + '</td><td class="acoes">' + (edita && x.empresa ? '<button class="b s" data-act="emb-guia" data-mov="Entrada" data-ent="' + esc(x.empresa) + '">+ Guia recebida</button>' : '') + '</td></tr>').join('') + '</tbody></table></div>'
      : AG.vazio('Sem embalagens neste período', 'Registe a guia com que a empresa lhe entrega os palotes vazios. Depois, em cada venda, indique quantos foram com a fruta.');
    // movimentos sem empresa: só contam na conta certa depois de se dizer de quem são
    const sem = C.embSugere(Sx).filter((x) => C.inCamp(x.data, y, c)), comS = sem.filter((x) => x.empresa);
    const caixaSem = sem.length && edita ? '<div class="card"><h2>Movimentos sem empresa</h2><p class="mut" style="margin-top:0">Estas embalagens não entram na conta de ninguém enquanto não disser de quem são.' + (comS.length ? ' A empresa proposta é a única com embalagens registadas nesse ano.' : '') + '</p><div class="scroll"><table class="stack"><thead><tr><th>Data</th><th>Movimento</th><th class="n">Quantidade</th><th></th></tr></thead><tbody>'
      + sem.map((x) => '<tr><td class="d">' + dt(x.data) + '</td><td>' + (x.s > 0 ? 'Entrada' : 'Saída') + '</td><td class="n">' + esc(C.embTxt([x])) + '</td><td class="acoes">' + (x.empresa ? '<button class="b s p" data-act="emb-empresa" data-id="' + esc(x.id) + '" data-ent="' + esc(x.empresa) + '">É de ' + esc(x.empresa) + '</button> ' : '') + '<button class="b s" data-act="doc-abrir" data-id="' + esc(x.id) + '">Abrir</button></td></tr>').join('') + '</tbody></table></div>'
      + (comS.length > 1 ? '<div class="row" style="margin-top:10px"><button class="b" data-act="emb-empresas">Aceitar as ' + comS.length + ' propostas</button></div>' : '') + '</div>' : '';
    const DM = ['entidade', 'emb_modo', 'emb_tipo'], rows = window.AGF ? AGF.aplicar('embmov', movs, DM, (x) => [x.fruta, x.tipo].join(' ')) : movs;
    const tabMov = rows.length ? '<div class="scroll" data-pag-lista><table class="stack"><thead><tr><th>Data</th><th>Movimento</th><th>Empresa</th><th>Documento</th><th class="n">Quantidade</th><th>Fruta</th><th></th></tr></thead><tbody>'
      + rows.map((x) => '<tr class="reg-l"><td class="d">' + dt(x.data) + '</td><td><span class="pill ' + (MODO[x.modo] || ['', ''])[1] + '">' + esc((MODO[x.modo] || [x.modo])[0]) + '</span></td><td>' + esc(x.empresa || '—') + '</td><td>' + esc(x.codigo || '—') + '</td><td class="n"><b>' + (x.s > 0 ? '+' : '−') + nf(x.n) + '</b> ' + esc(C.embPl(x.tipo, x.n)) + '</td><td>' + (x.fruta ? esc(x.fruta) + (x.kg ? '<br><span class="mut" style="font-size:12px">' + nf(Math.round(x.kg)) + ' kg · ' + nf(Math.round(x.kg / x.n)) + ' kg em cada</span>' : '') : '—') + '</td><td class="acoes"><button class="b s" data-act="' + (x.col === 'doc' ? 'doc-abrir' : 'edit') + '" data-col="' + x.col + '" data-id="' + esc(x.id) + '">Abrir</button></td></tr>').join('') + '</tbody></table></div>'
      : '<p class="mut">Sem movimentos' + (movs.length ? ' com este filtro.' : ' neste período.') + '</p>';
    return { t: 'Embalagens', s: 'Palotes, caixas e outras embalagens de quem compra a fruta ' + C.label(y),
      ctl: AG.campSelect() + (edita ? ' <button class="b" data-act="emb-guia" data-mov="Saída">Entregar vazias</button> <button class="b p" data-act="emb-guia" data-mov="Entrada">+ Guia de embalagens recebidas</button>' : ''),
      h: '<div class="kpis">' + ts.map((t) => AG.kpi(esc(cap(C.embPl(t.tipo, 2))) + ' recebidos', nf(t.rec), 'com guia, vazios') + AG.kpi(esc(cap(C.embPl(t.tipo, 2))) + ' entregues', nf(t.ent), 'com a fruta ou vazios') + AG.kpi(t.saldo < 0 ? 'Entregues a mais' : 'Por devolver', nf(Math.abs(t.saldo)), esc(C.embPl(t.tipo, 2)) + ', ' + quando)).join('') + '</div>'
        + '<div class="card"><h2>Conta por empresa</h2><p class="mut" style="margin-top:0">A empresa entrega as embalagens vazias com guia de transporte. Voltam para ela com a fruta: o número indica-se na própria venda ou na guia de remessa. Não têm valor e não contam nas vendas nem nas compras.</p>' + tabConta + '</div>'
        + caixaSem + '<div class="card"><h2>Movimentos</h2>' + (window.AGF ? AGF.barra('embmov', movs, DM, { ph: 'Procurar empresa, documento, fruta…', total: rows.length + ' de ' + movs.length + ' movimentos' }) : '') + tabMov + '</div>' };
  };

  const daEmpresa = async (id, nome) => { const d = ST.data.doc.get(id); if (!d) return; const e = L('ent').find((x) => String(x.nome || '').trim().toLowerCase() === nome.trim().toLowerCase()); await AG.gravar('doc', { ...C.embArruma(d, C.embIx(S())), entidade: nome, ent: e ? e.id : '', nif: d.nif || (e && e.nif) || '' }); };
  AG.ACTS['emb-empresa'] = async (b) => { const v = JSON.parse(JSON.stringify(ST.data.doc.get(b.dataset.id) || null)); if (!v) return; await daEmpresa(b.dataset.id, b.dataset.ent); AG.render(); AG.toast('Fica na conta de ' + b.dataset.ent + '.', 'Desfazer', async () => { await AG.gravar('doc', v); AG.render(); }); };
  AG.ACTS['emb-empresas'] = async () => {
    const y = AG.campanhaAtual(), c = AG.cfg(), xs = C.embSugere(S()).filter((x) => x.empresa && C.inCamp(x.data, y, c)), velhos = xs.map((x) => JSON.parse(JSON.stringify(ST.data.doc.get(x.id)))); if (!xs.length) return;
    for (const x of xs) await daEmpresa(x.id, x.empresa);
    AG.render(); AG.toast(xs.length + ' movimentos ficam com empresa.', 'Desfazer', async () => { for (const v of velhos) await AG.gravar('doc', v); AG.render(); });
  };

  document.head.insertAdjacentHTML('beforeend', '<style>.vj+.vj{margin-top:6px;padding-top:6px;border-top:1px dashed var(--line,#e5ebe7)}'
    + '.emb-bl{border:1px solid var(--line,#e5ebe7);border-radius:10px;padding:12px 14px;background:#f8faf9}.emb-bl h3{margin:0 0 4px;font-size:15px}.emb-bl p{margin:0 0 10px;font-size:13px}'
    + '.emb-l{display:grid;grid-template-columns:minmax(0,2fr) minmax(0,1fr) auto;gap:10px;align-items:end;margin-bottom:10px}.emb-l .b{height:42px}#emb-info{margin-top:10px;font-size:14px;line-height:1.5}#emb-info:empty{display:none}#emb-info .wrn{color:var(--bad,#b3261e)}</style>');
})(typeof C !== 'undefined' ? C : null);
