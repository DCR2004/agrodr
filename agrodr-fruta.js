// AgroDR · Custos › Vendas › «Colheita e vendas»: conferir os quilos e fechar a colheita. As contas estão em fruta.js.
//  · cada ano de colheita, fruta a fruta: colhido, vendido, acertos e o que falta explicar, com pistas de onde pode estar a diferença;
//  · «Fechar colheita»: diz-se o destino dos quilos sem venda (ou a razão dos vendidos a mais). Fica em registos próprios («acerto»),
//    que se podem editar e apagar; as colheitas e as vendas não mudam.
(function (C) {
  'use strict';
  const AG = window.AG, AGDR = window.AGDR; if (!AG || !AGDR || !C || !C.frutaAnos) return;
  const { L, S, esc, ST, toast } = AG;
  // na tabela vão as casas decimais que houver, para as subtrações baterem certo; nas frases bastam quilos inteiros
  const kg = (v) => INTL.loc(Math.round(C.N(v))) + ' kg', kx = (v) => INTL.loc(C.N(v), 0, 2) + ' kg', dt = (s) => INTL.data(String(s || '').slice(0, 10));
  const podeEditar = () => !AGDR.podeGravar || AGDR.podeGravar('acerto', {});
  const PILL = { Certo: 'ok', Fechado: 'ok', 'Por vender': 'av', 'Vendido a mais': 'bad' };
  const ABERTO = new Map(); // anos que o utilizador abriu ou fechou nesta página
  (AG.ctlExtra = AG.ctlExtra || {}).acsentido = (k, lbl, v) => '<label class="full">' + esc(lbl) + '<select name="' + esc(k) + '">' + [['Saída', 'Fruta que saiu sem venda registada'], ['Entrada', 'Fruta vendida sem colheita registada']].map(([x, t]) => '<option value="' + x + '"' + ((v || 'Saída') === x ? ' selected' : '') + '>' + t + '</option>').join('') + '</select></label>';

  // ---------- pistas ----------
  const ver = (id, txt) => '<button type="button" class="lk" data-act="edit" data-col="venda" data-id="' + esc(id) + '">' + txt + '</button>';
  const pistas = (y) => {
    const out = [];
    y.frutas.filter((x) => x.causas).forEach((x) => {
      const f = '<b>' + esc(x.fruta) + '</b>: ';
      x.causas.docs.forEach((d) => out.push(f + '<span>o documento</span> ' + esc(d.doc) + ' <span>tem mais de uma venda desta fruta:</span> ' + d.vs.map((v) => ver(v.id, kg(v.kg))).join(', ') + '.'));
      if (x.causas.dia) out.push(f + '<span>até ' + dt(x.causas.dia.data) + ' foram vendidos ' + kg(x.causas.dia.vendido) + ' e só havia ' + kg(x.causas.dia.colhido) + ' colhidos. Pode faltar uma colheita dessa altura.</span>');
      if (!x.colhido) out.push(f + '<span>há vendas, mas nenhuma colheita registada neste ano.</span>');
      if (x.causas.acerto) out.push(f + '<span>há acertos de ' + kg(x.causas.acerto) + '. Se registou agora uma venda dessa fruta, apague ou reduza o acerto.</span>');
    });
    const reg = (a) => '<button type="button" class="lk" data-act="edit" data-col="atv" data-id="' + esc(a.id) + '">' + dt(a.data) + '</button>';
    if (y.semFruta.length) out.push('<span>Colheitas sem a fruta indicada:</span> ' + y.semFruta.map(reg).join(', ') + '.');
    if (y.semKg.length) out.push('<span>Colheitas sem quilos:</span> ' + y.semKg.map(reg).join(', ') + '.');
    return out.length ? '<ul class="fr-p">' + out.map((x) => '<li>' + x + '</li>').join('') + '</ul>' : '';
  };

  // ---------- um ano ----------
  function anoHtml(y, edita, dias) {
    const fat = y.frutas.some((x) => x.faturar), ac = y.frutas.flatMap((x) => x.acertos.map((a) => ({ a, x }))), falta = y.frutas.filter((x) => Math.abs(x.dif) >= 0.5);
    const aberto = ABERTO.has(y.ano) ? ABERTO.get(y.ano) : y.aberto;
    const res = y.aberto ? y.frutas.filter((x) => PILL[x.estado] !== 'ok').map((x) => '<span class="pill ' + PILL[x.estado] + '">' + esc(x.fruta) + ' · ' + x.estado.toLowerCase() + '</span>').join(' ') : '<span class="pill ok">' + (ac.length ? 'Fechado' : 'Certo') + '</span>';
    const antigo = y.fim && C.addDays(y.fim, dias) < AG.hoje();
    return '<details class="fr-a" data-ano="' + y.ano + '"' + (aberto ? ' open' : '') + '><summary><b>' + y.ano + '</b><span class="fr-r">' + res + '</span></summary>'
      + (y.frutas.length ? '<div class="scroll"><table class="stack" data-sem-pag="1"><thead><tr><th>Fruta</th><th class="n">Colhido</th><th class="n">Vendido</th>' + (fat ? '<th class="n">Em guias por faturar</th>' : '') + (ac.length ? '<th class="n">Acertos</th>' : '') + '<th class="n">Diferença</th><th>Estado</th></tr></thead><tbody>'
        + y.frutas.map((x) => '<tr><td><b>' + esc(x.fruta) + '</b></td><td class="n">' + kx(x.colhido) + '</td><td class="n">' + kx(x.vendido) + '</td>' + (fat ? '<td class="n">' + kx(x.faturar) + '</td>' : '') + (ac.length ? '<td class="n">' + (x.entra - x.sai > 0 ? '+' : '') + kx(x.entra - x.sai) + '</td>' : '')
          + '<td class="n"><b' + (x.estado === 'Vendido a mais' ? ' class="neg"' : '') + '>' + (x.dif > 0 ? '+' : '') + kx(x.dif) + '</b></td><td><span class="pill ' + PILL[x.estado] + '">' + x.estado + '</span></td></tr>').join('') + '</tbody></table></div>' : '')
      + pistas(y)
      + (ac.length ? '<h3 class="fr-h">Acertos</h3><div class="scroll"><table class="stack" data-sem-pag="1"><thead><tr><th>Fruta</th><th class="n">Quilos</th><th>Motivo</th><th>Notas</th>' + (edita ? '<th></th>' : '') + '</tr></thead><tbody>' + ac.map(({ a, x }) => '<tr><td>' + esc(x.fruta) + '</td><td class="n">' + (a.sentido === 'Entrada' ? '+' : '−') + kx(a.kg) + '</td><td>' + esc(a.motivo || '—') + '</td><td>' + esc(a.notas || '') + '</td>' + (edita ? '<td class="acoes"><button class="b s" data-act="edit" data-col="acerto" data-id="' + esc(a.id) + '">Editar</button></td>' : '') + '</tr>').join('') + '</tbody></table></div>' : '')
      + (edita && y.aberto && falta.length ? '<div class="row" style="margin-top:10px"><button class="b' + (antigo ? ' p' : '') + '" data-act="fr-fechar" data-ano="' + y.ano + '">Fechar colheita de ' + y.ano + '</button></div>' : '') + '</details>';
  }
  function cartao(per, c) {
    const [ini, fim] = C.range(per, c), a0 = +ini.slice(0, 4), a1 = +C.addDays(fim === '9999-12-31' ? '9999-12-30' : fim, -1).slice(0, 4);
    const ys = C.frutaAnos(S(), c).filter((y) => y.ano >= a0 && y.ano <= a1); if (!ys.length) return '';
    const edita = podeEditar(), dias = C.N(c.fruta_dias) || 120;
    return '<div class="card" id="fr-conf"><h2>Colheita e vendas</h2><p class="mut" style="margin-top:0">Em cada ano, os quilos colhidos comparados com os vendidos. A fruta vendida no ano seguinte, antes da nova colheita, conta no ano em que foi colhida. Uma diferença até ' + INTL.dec(c.fruta_tol === '' || c.fruta_tol == null ? 0.5 : C.N(c.fruta_tol)) + ' % é aceite como certa.</p>' + ys.map((y) => anoHtml(y, edita, dias)).join('') + '</div>';
  }
  const base = AG.RENDER.vendas;
  AG.RENDER.vendas = (c) => {
    const r = base(c); if (!r || typeof r.h !== 'string') return r;
    const i = r.h.indexOf('<div class="card">'), x = cartao(AG.campanhaAtual(), c);
    r.h = i < 0 ? r.h + x : r.h.slice(0, i) + x + r.h.slice(i); return r;
  };
  document.addEventListener('toggle', (e) => { const d = e.target; if (d && d.matches && d.matches('details.fr-a')) ABERTO.set(+d.dataset.ano, d.open); }, true);

  // ---------- fechar a colheita ----------
  const dlg = () => document.getElementById('dlg'); let seq = 0;
  const linha = (sent, q) => { const i = ++seq; return '<div class="ff-l"><label>Quilos<input type="number" step="any" min="0" inputmode="decimal" data-f="kg" value="' + (q > 0 ? Math.round(q * 1000) / 1000 : '') + '"></label>'
    + '<label>Motivo *<select data-f="motivo" name="mot' + i + '" data-lista="acerto_' + (sent === 'Entrada' ? 'entrada' : 'saida') + '" data-lista-txt="Novo motivo">' + AGDR.optsLista('acerto_' + (sent === 'Entrada' ? 'entrada' : 'saida'), C.ACERTO_MOTIVOS[sent], '', '+ Criar novo motivo…') + '</select></label>'
    + '<label>Notas<input data-f="notas" maxlength="300"></label><button type="button" class="b s ic" data-ff="tirar" aria-label="Tirar esta linha" title="Tirar esta linha">✕</button></div>'; };
  const resta = (sec) => { const t = [...sec.querySelectorAll('[data-f="kg"]')].reduce((u, i) => u + (Number(i.value) || 0), 0), d = Number(sec.dataset.dif) - t, p = sec.querySelector('.ff-r');
    p.textContent = Math.abs(d) < 0.5 ? 'Tudo explicado.' : d > 0 ? 'Ficam por explicar ' + kg(d) + '.' : 'São ' + kg(-d) + ' a mais do que a diferença.'; p.className = 'ff-r ' + (Math.abs(d) < 0.5 ? 'pos' : d < 0 ? 'neg' : 'mut'); };
  function abrir(ano) {
    const y = C.frutaAnos(S(), AG.cfg()).find((x) => x.ano === ano); if (!y) return;
    const xs = y.frutas.filter((x) => Math.abs(x.dif) >= 0.5 && PILL[x.estado] !== 'ok'); if (!xs.length) { toast('Nada por fechar em ' + ano + '.'); return; }
    dlg().innerHTML = '<form method="dialog" id="ffruta" data-ano="' + ano + '" novalidate><header><h2>Fechar colheita de ' + ano + '</h2><button type="button" class="b x" data-act="fechar" aria-label="Fechar" title="Fechar">×</button></header><div class="body ff-b">'
      + '<p class="mut" style="margin-top:0">Diga o destino da fruta que não tem venda, ou a razão da que foi vendida a mais. As colheitas e as vendas não mudam, e pode editar ou apagar cada acerto mais tarde. Se tiver o documento da venda, registe antes a venda.</p>'
      + xs.map((x) => { const s = x.dif > 0 ? 'Saída' : 'Entrada', q = Math.abs(x.dif); return '<section class="ff-f" data-fruta="' + esc(x.fruta) + '" data-sentido="' + s + '" data-dif="' + q + '"><h3><b>' + esc(x.fruta) + '</b> <span class="' + (s === 'Entrada' ? 'neg' : 'mut') + '">' + (s === 'Entrada' ? 'vendidos ' + kg(q) + ' a mais' : kg(q) + ' sem venda') + '</span></h3><div class="ff-ls">' + linha(s, q) + '</div><div class="row" style="justify-content:space-between"><button type="button" class="b s" data-ff="mais">+ Outro motivo</button><span class="ff-r"></span></div></section>'; }).join('')
      + '</div><footer><button type="button" class="b" data-act="fechar">Cancelar</button><button type="submit" class="b p">Guardar</button></footer></form>';
    dlg().querySelectorAll('.ff-f').forEach(resta); dlg().showModal();
  }
  AG.ACTS['fr-fechar'] = (b) => abrir(+b.dataset.ano);
  document.addEventListener('click', (e) => {
    const b = e.target.closest && e.target.closest('#ffruta [data-ff]'); if (!b) return; const sec = b.closest('.ff-f');
    if (b.dataset.ff === 'mais') { const t = [...sec.querySelectorAll('[data-f="kg"]')].reduce((u, i) => u + (Number(i.value) || 0), 0); sec.querySelector('.ff-ls').insertAdjacentHTML('beforeend', linha(sec.dataset.sentido, Number(sec.dataset.dif) - t)); resta(sec); const u = sec.querySelector('.ff-ls').lastElementChild.querySelector('input'); if (u) u.focus(); }
    if (b.dataset.ff === 'tirar') { b.closest('.ff-l').remove(); resta(sec); }
  });
  document.addEventListener('input', (e) => { if (e.target.matches && e.target.matches('#ffruta [data-f="kg"]')) resta(e.target.closest('.ff-f')); });
  AG.ON.submit.ffruta = async (f) => {
    const ano = +f.dataset.ano, novos = []; let mal = null;
    f.querySelectorAll('.ff-f').forEach((s) => s.querySelectorAll('.ff-l').forEach((l) => { const v = (k) => l.querySelector('[data-f="' + k + '"]').value.trim(), q = Number(v('kg')) || 0; if (!(q > 0)) return; const m = v('motivo'); if (!m || m === '__novo__') { mal = mal || l; return; } novos.push({ data: AG.hoje(), ano, fruta: s.dataset.fruta, sentido: s.dataset.sentido, kg: q, motivo: m, notas: v('notas') }); }));
    if (mal) { toast('Escolha o motivo de cada linha, ou ponha 0 kg na fruta que quer deixar por fechar.'); mal.querySelector('select').focus(); return; }
    if (!novos.length) { toast('Escreva os quilos de pelo menos uma fruta.'); return; }
    const ids = []; for (const n of novos) { const id = await AG.gravar('acerto', n); if (id === null) return; ids.push(id); }
    const d = dlg(); delete d.dataset.sujo; d.close(); ABERTO.delete(ano); AG.render();
    toast(ids.length === 1 ? 'Acerto da colheita de ' + ano + ' guardado.' : ids.length + ' acertos da colheita de ' + ano + ' guardados.', 'Desfazer', async () => { for (const id of ids) await AG.apagar('acerto', id, true); AG.render(); });
  };

  document.head.insertAdjacentHTML('beforeend', '<style>.fr-a{border-top:1px solid var(--line,#e5ebe7);padding:10px 0}.fr-a>summary{cursor:pointer;display:flex;gap:10px;align-items:center;flex-wrap:wrap;list-style:none;min-height:32px}.fr-a>summary::-webkit-details-marker{display:none}.fr-a>summary::before{content:"›";font-size:20px;line-height:1;transition:transform .15s}.fr-a[open]>summary::before{transform:rotate(90deg)}.fr-r{display:flex;gap:6px;flex-wrap:wrap}'
    + '.fr-p{margin:10px 0 0;padding-left:20px;font-size:14px;line-height:1.55}.fr-h{font-size:15px;margin:14px 0 4px}.lk{border:0;background:none;padding:0;font:inherit;color:var(--g,#2f6b48);text-decoration:underline;cursor:pointer}'
    + '#dlg .body.ff-b{display:block}.ff-f{border-top:1px solid var(--line,#e5ebe7);padding:12px 0}.ff-f h3{margin:0 0 8px;font-size:15px;font-weight:400}.ff-l{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,2.8fr) minmax(0,2fr) auto;gap:10px;align-items:end;margin-bottom:10px}.ff-l .b{height:42px}.ff-l .ln-box{grid-column:1/-1;order:9}.ff-r{font-size:14px}'
    + '@media(max-width:600px){.ff-l{grid-template-columns:minmax(0,1fr) auto}.ff-l label:nth-of-type(2),.ff-l label:nth-of-type(3){grid-column:1/-1}.ff-l .b{grid-column:2;grid-row:1}}</style>');
})(typeof C !== 'undefined' ? C : null);
