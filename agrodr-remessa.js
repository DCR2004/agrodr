// AgroDR — da colheita à fatura: fruta no armazém próprio, guias de remessa e faturas.
// A colheita entra no armazém da exploração; a guia de remessa leva a fruta para o armazém do comprador
// (ainda sem preço); depois emitem-se uma ou várias faturas, cada uma com uma ou várias guias.
// Os cálculos estão em calc.js (C.remessas), com testes em tests/calc.test.mjs.
(function (C) {
  const AG = window.AG, AGDR = window.AGDR;
  if (!AG || !AGDR || !C || !C.remessas) return;
  const { L, esc, ST, toast, render } = AG;
  const I = (k, s) => (AGDR.ICON ? AGDR.ICON(k, s || 20) : '');
  const kg = (v) => INTL.loc(Math.round(Number(v) || 0)) + ' kg';
  const dt = (s) => INTL.data(String(s || '').slice(0, 10));
  const S = () => ({ doc: L('doc'), atv: L('atv'), venda: L('venda'), prod: L('prod'), embal: L('embal'), acerto: L('acerto') });
  const SEL = new Set();
  const PILL = { 'Por faturar': 'bad', 'Faturada em parte': 'av', Faturada: 'ok', 'Sem quilos': '' };

  function cartao(y, c) {
    const R = C.remessas(S());
    const dentro = (d) => !C.inCamp || C.inCamp(d, y, c);
    const gs = R.guias.filter((g) => dentro(g.data) || g.falta > 0);
    const arm = R.armazem.filter((x) => x.colhido || x.remetido), ace = arm.some((x) => x.acertos);
    const porFat = gs.filter((g) => g.falta > 0);
    const linha = (g) => '<tr class="reg-l"><td style="width:34px">' + (g.falta > 0 ? '<input type="checkbox" data-guia-sel="' + esc(g.id) + '"' + (SEL.has(g.id) ? ' checked' : '') + ' aria-label="Escolher a guia ' + esc(g.codigo) + '">' : '') + '</td>'
      + '<td class="d">' + dt(g.data) + '</td><td><b>' + esc(g.codigo || '—') + '</b>' + (g.destino ? '<br><span class="mut" style="font-size:12px">' + esc(g.destino) + '</span>' : '') + '</td><td>' + esc(g.cliente) + '</td>'
      + '<td>' + g.linhas.map((l) => esc(l.fruta) + (l.lote ? ' <span class="mut">(' + esc(l.lote) + ')</span>' : '')).join('<br>') + (g.embs.length ? '<br><span class="mut" style="font-size:12px">em ' + esc(C.embTxt(g.embs)) + '</span>' : '') + '</td>'
      + '<td class="n">' + kg(g.kg) + '</td><td class="n">' + kg(g.faturado) + '</td><td><span class="pill ' + (PILL[g.estado] || '') + '">' + esc(g.estado) + '</span>' + (g.faturas.length ? '<br><span class="mut" style="font-size:12px">' + g.faturas.length + (g.faturas.length === 1 ? ' fatura' : ' faturas') + '</span>' : '') + '</td>'
      + '<td class="acoes"><button class="b s" data-act="doc-abrir" data-id="' + esc(g.id) + '">Abrir</button>' + (g.falta > 0 ? ' <button class="b s p" data-act="guia-faturar" data-id="' + esc(g.id) + '">Faturar</button>' : '') + '</td></tr>';
    return '<div class="card"><div class="row" style="justify-content:space-between;margin-bottom:6px"><h2>Fruta no armazém</h2><button class="b" data-act="guia-nova">' + I('mais', 16) + 'Guia de remessa</button></div>'
      + '<p class="mut" style="margin-top:0">O que foi colhido entra no seu armazém; cada guia de remessa leva a fruta para o armazém do comprador; a fatura chega depois, com o preço, e pode juntar várias guias.</p>'
      + (arm.length ? '<div class="scroll"><table class="stack"><thead><tr><th>Fruta</th><th class="n">Colhido</th><th class="n">Em guias de remessa</th><th class="n">Vendido sem guia</th>' + (ace ? '<th class="n">Acertos</th>' : '') + '<th class="n">No seu armazém</th></tr></thead><tbody>'
        + arm.map((x) => '<tr><td><b>' + esc(x.fruta) + '</b></td><td class="n">' + kg(x.colhido) + '</td><td class="n">' + kg(x.remetido) + '</td><td class="n">' + kg(x.vendido) + '</td>' + (ace ? '<td class="n">' + (x.acertos > 0 ? '+' : '') + kg(x.acertos) + '</td>' : '') + '<td class="n"><b' + (x.saldo < 0 ? ' style="color:var(--bad)" title="Saiu mais fruta do que a colhida registada"' : '') + '>' + kg(x.saldo) + '</b></td></tr>').join('') + '</tbody></table></div>'
        : '<p class="mut">Sem colheitas registadas.</p>')
      + '</div><div class="card"><div class="row" style="justify-content:space-between;margin-bottom:6px"><h2>Guias de remessa</h2>'
      + (porFat.length ? '<div class="row" style="gap:6px"><span class="mut" style="font-size:13px">' + porFat.length + (porFat.length === 1 ? ' por faturar' : ' por faturar') + ' · ' + kg(porFat.reduce((t, g) => t + g.falta, 0)) + '</span><button class="b p s" data-act="guia-faturar-sel"' + (SEL.size ? '' : ' disabled') + '>Faturar as escolhidas' + (SEL.size ? ' (' + SEL.size + ')' : '') + '</button></div>' : '') + '</div>'
      + (gs.length ? '<div class="scroll" data-pag-lista><table class="stack"><thead><tr><th></th><th>Data</th><th>Guia</th><th>Comprador</th><th>Fruta (lote)</th><th class="n">Enviado</th><th class="n">Faturado</th><th>Estado</th><th></th></tr></thead><tbody>' + gs.map(linha).join('') + '</tbody></table></div>'
        : (AG.vazio ? AG.vazio('Sem guias de remessa', 'Quando a fruta sai do seu armazém para o armazém do comprador, registe a guia de remessa; a fatura faz-se depois, a partir da guia.') : ''))
      + '</div>';
  }

  const base = AG.RENDER.vendas;
  if (base) {
    AG.RENDER.vendas = (c) => {
      const r = base(c);
      if (!r || typeof r.h !== 'string') return r;
      const y = AG.campanhaAtual ? AG.campanhaAtual() : null;
      r.ctl = String(r.ctl || '').replace('<button class="b p" data-act="new" data-col="venda">', '<button class="b" data-act="guia-nova">+ Guia de remessa</button> <button class="b p" data-act="new" data-col="venda">');
      const i = r.h.indexOf('<div class="card">');
      r.h = i < 0 ? r.h + cartao(y, c) : r.h.slice(0, i) + cartao(y, c) + r.h.slice(i);
      return r;
    };
  }

  AG.ACTS['guia-nova'] = () => AGDR.novaGuia && AGDR.novaGuia();
  AG.ACTS['guia-faturar'] = (b) => { if (AGDR.faturarGuias) AGDR.faturarGuias([b.dataset.id]); };
  AG.ACTS['guia-faturar-sel'] = () => {
    const ids = [...SEL].filter((id) => ST.data.doc.get(id)); if (!ids.length) return;
    const cs = new Set(ids.map((id) => String(ST.data.doc.get(id).entidade || '').trim().toLowerCase()));
    if (cs.size > 1) { toast('Escolha guias do mesmo comprador: cada fatura é de um só cliente.'); return; }
    SEL.clear(); AGDR.faturarGuias(ids);
  };
  document.addEventListener('change', (e) => {
    const t = e.target; if (!t || !t.dataset || !t.dataset.guiaSel) return;
    if (t.checked) SEL.add(t.dataset.guiaSel); else SEL.delete(t.dataset.guiaSel);
    const b = document.querySelector('[data-act="guia-faturar-sel"]'); if (b) { b.disabled = !SEL.size; b.textContent = 'Faturar as escolhidas' + (SEL.size ? ' (' + SEL.size + ')' : ''); }
  });
  AGDR.remessas = () => C.remessas(S());
})(typeof C !== 'undefined' ? C : null);
