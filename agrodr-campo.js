// AgroDR · ajudas para registar no campo (ecrã). As contas estão em campo.js.
//  · lote na venda: proposto pela colheita desses dias, na linha do documento e, para as vendas antigas, em «Propor lotes»;
//  · várias regas de uma vez (Rega › «Várias regas»);
//  · embalagens vazias de fitofármacos e as suas entregas (Fitossanidade › «Embalagens vazias»);
//  · colheitas previstas e último dia para tratar (Fitossanidade), com aviso ao guardar um tratamento que chega à colheita.
(function (C) {
  'use strict';
  const AG = window.AG, AGDR = window.AGDR; if (!AG || !AGDR || !C || !C.lotesPara) return;
  const { L, S, esc, ST, toast, VIEWS, RENDER } = AG, N = C.N;
  const I = (n, s) => (AGDR.ICON ? AGDR.ICON(n, s || 18) : ''), kg = (v) => INTL.loc(Math.round(N(v))) + ' kg', dt = (s) => INTL.data(String(s || '').slice(0, 10)), nf = (v, d) => INTL.loc(N(v), 0, d == null ? 2 : d);
  const dlg = () => document.getElementById('dlg'), fecha = () => { const d = dlg(); delete d.dataset.sujo; d.close(); };
  const pode = (col, o) => !AGDR.podeGravar || AGDR.podeGravar(col, o || {});
  // página nova num menu: nome, menu e a página depois da qual aparece
  AGDR.novaPagina = AGDR.novaPagina || ((k, nome, grupo, depois) => {
    if (!VIEWS.some((v) => v[0] === k)) VIEWS.push([k, nome]);
    const g = (AGDR.MENU || []).find((x) => x[0] === grupo); if (g && !g[2].includes(k)) { const i = g[2].indexOf(depois); g[2].splice(i < 0 ? g[2].length : i + 1, 0, k); }
    if (AGDR.NOMES) AGDR.NOMES[k] = nome;
  });
  const janela = (id, titulo, corpo, guardar, mais) => { dlg().innerHTML = '<form method="dialog" id="' + id + '" novalidate><header><h2 id="dlgt">' + titulo + '</h2><button type="button" class="b x" data-act="fechar" aria-label="Fechar" title="Fechar">×</button></header><div class="body cp-b">' + corpo + '</div><footer>' + (mais || '') + '<button type="button" class="b" data-act="fechar">Cancelar</button><button type="submit" class="b p">' + guardar + '</button></footer></form>'; dlg().showModal(); };
  AGDR.janela = janela;

  // ---------- lote na venda ----------
  const txtLote = (x) => (x.sem ? 'colheita de ' + x.datas.map(dt).join(', ') + ', ainda sem lote' : 'colhido a ' + x.datas.slice(-3).map(dt).join(', ')) + ' · ' + kg(x.disp) + ' por vender';
  AGDR.loteInfo = (D, l, i, q) => {
    if (!l || l.lote || !(l.fruta || l.produto) || !D.data) return '';
    const xs = C.lotesPara(S(), { data: D.data, fruta: l.fruta || l.produto, kg: q, doc_id: D.id, guia: l.guia }, AG.cfg()).filter((x) => x.disp > 0).slice(0, 2); if (!xs.length) return '';
    return '<span class="lt-p"><span>Lote proposto:</span> ' + xs.map((x) => '<button type="button" class="b s" data-act="doc-lote" data-i="' + i + '" data-v="' + esc(x.lote) + '" title="' + esc(txtLote(x)) + '">' + esc(x.lote) + '</button> <span class="mut">' + esc(txtLote(x)) + '</span>').join(' ') + '</span>';
  };
  // uma venda com o nome proposto dá esse lote às colheitas desse dia que ainda não o tinham
  AG.HOOK.gravou.push((col, id, apagado) => {
    if (col !== 'venda' || apagado) return; const v = ST.data.venda.get(id); if (!v || !v.lote) return; const q = C.frutaK(v.fruta), lo = C.frutaK(v.lote);
    L('atv').filter((a) => a.tipo === 'colheita' && a.data && !a.lote && C.frutaK(a.fruta) === q && C.frutaK(C.loteNome(a.fruta, a.data)) === lo).forEach((a) => setTimeout(() => AG.gravar('atv', { ...a, lote: v.lote }), 0));
  });
  const baseV = RENDER.vendas;
  RENDER.vendas = (c) => {
    const r = baseV(c); if (!r || typeof r.h !== 'string' || !pode('venda')) return r; let n = 0; try { n = C.lotesFalta(S(), c).length; } catch (e) { console.error(e); } if (!n) return r;
    const x = '<div class="card row" id="lt-aviso" style="justify-content:space-between"><span>' + (n === 1 ? 'Há uma venda de fruta sem lote. O AgroDR propõe-o pela colheita desses dias.' : 'Há ' + n + ' vendas de fruta sem lote. O AgroDR propõe-o pela colheita desses dias.') + '</span><button class="b" data-act="lt-abrir">Propor lotes</button></div>', i = r.h.indexOf('<div class="card">');
    r.h = i < 0 ? x + r.h : r.h.slice(0, i) + x + r.h.slice(i); return r;
  };
  AG.ACTS['lt-abrir'] = () => {
    const xs = C.lotesFalta(S(), AG.cfg()); if (!xs.length) { toast('Todas as vendas de fruta têm lote.'); return; }
    janela('flotes', 'Lotes das vendas', '<p class="mut" style="margin-top:0">Confirme o lote de cada venda. A proposta é a colheita mais perto da data com quilos que cheguem. Nada muda até carregar em «Guardar», e as que ficarem por marcar continuam sem lote.</p><div class="lt-l">'
      + xs.map(({ v, ops }) => { const p = ops[0]; return '<div class="lt-v" data-id="' + esc(v.id) + '"><label class="chk"><input type="checkbox" data-f="ok"' + (p.chega ? ' checked' : '') + ' aria-label="Guardar o lote desta venda"><span><b>' + dt(v.data) + '</b> · ' + esc(v.fruta) + ' · ' + kg(v.kg) + '<br><span class="mut">' + esc([v.doc, v.cliente].filter(Boolean).join(' · ') || 'Sem documento') + '</span></span></label>'
        + '<label>Lote<select data-f="lote" name="lt-' + esc(v.id) + '" data-lista="lote_fruta" data-lista-txt="Novo lote">' + ops.map((x) => '<option value="' + esc(x.lote) + '">' + esc(x.lote) + ' · ' + esc(txtLote(x)) + '</option>').join('') + '<option value="__novo__">+ Criar novo lote…</option></select></label></div>'; }).join('') + '</div>', 'Guardar', '<button type="button" class="b" data-lt="nada">Desmarcar todas</button>');
  };
  document.addEventListener('click', (e) => { const b = e.target.closest && e.target.closest('#flotes [data-lt]'); if (!b) return; const cs = [...document.querySelectorAll('#flotes [data-f="ok"]')], v = !cs.some((x) => x.checked); cs.forEach((x) => { x.checked = v; }); b.textContent = v ? 'Desmarcar todas' : 'Marcar todas'; });
  document.addEventListener('change', (e) => { if (e.target.matches && e.target.matches('#flotes [data-f="lote"]')) e.target.closest('.lt-v').querySelector('[data-f="ok"]').checked = true; });
  AG.ON.submit.flotes = async (f) => {
    const ms = [...f.querySelectorAll('.lt-v')].filter((x) => x.querySelector('[data-f="ok"]').checked).map((x) => ({ id: x.dataset.id, lote: x.querySelector('[data-f="lote"]').value })).filter((x) => x.lote && x.lote !== '__novo__');
    if (!ms.length) { toast('Marque pelo menos uma venda.'); return; }
    fecha(); const antes = [], guarda = (col, id) => { const o = ST.data[col].get(id); if (o && !antes.some((x) => x[0] === col && x[1].id === id)) antes.push([col, JSON.parse(JSON.stringify(o))]); }; let n = 0;
    for (const m of ms) {
      const v = ST.data.venda.get(m.id); if (!v) continue; const q = C.frutaK(v.fruta); L('atv').filter((a) => a.tipo === 'colheita' && a.data && !a.lote && C.frutaK(a.fruta) === q && C.frutaK(C.loteNome(a.fruta, a.data)) === C.frutaK(m.lote)).forEach((a) => guarda('atv', a.id));
      const x = AGDR.docLinhaVenda && AGDR.docLinhaVenda(v); if (x && x.i >= 0) { guarda('doc', x.d.id); const ls = x.d.linhas.map((l, i) => (i === x.i ? { ...l, lote: m.lote } : l)); if ((await AG.gravar('doc', { ...x.d, linhas: ls })) === null) return; }
      guarda('venda', v.id); if ((await AG.gravar('venda', { ...ST.data.venda.get(m.id), lote: m.lote })) === null) return; n++;
    }
    AG.render(); toast(n === 1 ? 'Lote guardado em 1 venda.' : 'Lote guardado em ' + n + ' vendas.', 'Desfazer', async () => { for (const [col, o] of antes.reverse()) await AG.gravar(col, o); AG.render(); });
  };

  // ---------- várias regas de uma vez ----------
  const SEM = [[1, 'Seg'], [2, 'Ter'], [3, 'Qua'], [4, 'Qui'], [5, 'Sex'], [6, 'Sáb'], [0, 'Dom']];
  const baseR = RENDER.rega;
  RENDER.rega = (c) => { const r = baseR(c); if (r && pode('atv', { tipo: 'rega' })) r.ctl = (r.ctl || '') + ' <button class="b" data-act="vr-abrir">Várias regas</button>'; return r; };
  AG.ACTS['vr-abrir'] = () => {
    const h = AG.hoje(), st = L('setor').sort((a, b) => String(a.nome).localeCompare(String(b.nome), 'pt')), ops = [...new Set(['Rega', 'Fertirrega'].concat(L('oper').filter((o) => /rega/i.test(o.tipo || '')).map((o) => o.nome)))];
    janela('fregas', 'Várias regas de uma vez', '<p class="mut full" style="margin:0">Para regas iguais em dias seguidos: por exemplo, 2 horas por dia durante uma semana. Cada dia e cada setor fica com o seu registo, que pode abrir e corrigir.</p>'
      + '<div class="full"><span class="mut" style="font-size:14px">Setores de rega</span><div class="subsel" data-name="setores">' + st.map((s) => '<label><input type="checkbox" value="' + esc(s.id) + '"' + (st.length === 1 ? ' checked' : '') + '>' + esc(s.nome) + '</label>').join('') + '</div></div>'
      + '<div class="full"><span class="mut" style="font-size:14px">Subparcelas (só se não escolher um setor)</span><div class="subsel" data-name="subs">' + L('sub').filter((s) => !C.arquivado(s)).sort((a, b) => String(a.nome).localeCompare(String(b.nome), 'pt')).map((s) => '<label><input type="checkbox" value="' + esc(s.id) + '">' + esc(s.nome) + '</label>').join('') + '</div></div>'
      + '<label>Primeiro dia *<input type="date" name="de" required value="' + C.addDays(h, -6) + '"></label><label>Último dia *<input type="date" name="ate" required value="' + h + '"></label>'
      + '<label>Horas de cada rega (horas:minutos)<input type="time" name="dur" value="02:00"></label><label>Hora de início<input type="time" name="hora"></label>'
      + '<label>Água de cada rega (m³)<input type="number" name="m3" min="0" step="any" inputmode="decimal" placeholder="horas × caudal"></label><label>Operação<select name="operacao" data-lista="oper" data-oper-tipo="Rega/Fertirrega">' + ops.map((x) => '<option>' + esc(x) + '</option>').join('') + '<option value="__novo__">+ Criar nova operação…</option></select></label>'
      + '<label>Repetir<select name="modo"><option value="1">Todos os dias</option><option value="2">Dia sim, dia não</option><option value="3">De 3 em 3 dias</option><option value="4">De 4 em 4 dias</option><option value="7">Uma vez por semana</option><option value="s">Só nos dias que escolher</option></select></label><div class="full chips" id="vr-sem" hidden>' + SEM.map(([v, t]) => '<label class="chip"><input type="checkbox" value="' + v + '" hidden>' + t + '</label>').join('') + '</div>'
      + '<label class="full">Notas<textarea name="notas" maxlength="600"></textarea></label><div class="full calc" id="vr-res" role="status"></div>', 'Guardar regas'); conta();
  };
  const lerR = (f) => { const v = (n) => f.elements[n].value, d = /^(\d+):(\d+)/.exec(v('dur')), m = v('modo'), marc = (n) => [...f.querySelectorAll('.subsel[data-name="' + n + '"] input[type="checkbox"]:checked')].map((x) => x.value).filter((x) => x && x !== 'on'); return { setores: marc('setores'), subs: marc('subs'), de: v('de'), ate: v('ate'), horas: d ? Math.round((+d[1] + +d[2] / 60) * 100) / 100 : 0, hora: v('hora'), m3: v('m3'), operacao: v('operacao') === '__novo__' ? 'Rega' : v('operacao'), cada: m === 's' ? 1 : +m, semana: m === 's' ? [...f.querySelectorAll('#vr-sem input:checked')].map((x) => +x.value).concat([...f.querySelectorAll('#vr-sem input:checked')].length ? [] : [9]) : [], notas: v('notas').trim() }; };
  const conta = () => {
    const f = document.getElementById('fregas'); if (!f) return; const r = C.regasVarias(S(), lerR(f)); document.getElementById('vr-sem').hidden = f.elements.modo.value !== 's';
    document.getElementById('vr-res').innerHTML = r.erro ? '<span class="neg">' + esc(r.erro) + '</span>' : '<b>' + C.nq(r.regs.length, 'rega', 'regas') + '</b> <span>em ' + C.nq(r.dias, 'dia', 'dias') + '</span> · ' + nf(r.horas) + ' h' + (r.m3 ? ' · ' + nf(r.m3, 1) + ' m³' : '') + (r.repetidas ? '<br><span>' + (r.repetidas === 1 ? 'Uma rega já está registada nesse dia e não se repete.' : r.repetidas + ' regas já estão registadas nesses dias e não se repetem.') + '</span>' : '') + (r.semCaudal.length ? '<br><span class="neg">Sem caudal na ficha: ' + esc(r.semCaudal.join(', ')) + '. Indique a água de cada rega ou o caudal do setor.</span>' : '');
  };
  ['input', 'change'].forEach((ev) => document.addEventListener(ev, (e) => { if (e.target.closest && e.target.closest('#fregas')) { const c = e.target.closest('#vr-sem .chip'); if (c) c.classList.toggle('on', c.querySelector('input').checked); conta(); } }));
  AG.ON.submit.fregas = async (f) => {
    const o = lerR(f), r = C.regasVarias(S(), o); if (r.erro) { toast(r.erro); return; } fecha(); const ids = [];
    for (const x of r.regs) { const id = await AG.gravar('atv', x); if (id === null) break; ids.push(id); }
    AG.render(); if (ids.length) toast(ids.length === 1 ? '1 rega guardada.' : ids.length + ' regas guardadas.', 'Desfazer', async () => { for (const id of ids) await AG.apagar('atv', id, true); AG.render(); });
  };

  // ---------- embalagens vazias de fitofármacos ----------
  AGDR.novaPagina('vazias', 'Embalagens vazias', 'fitossanidade', 'registoue');
  if (AGDR.FUNCOES && !AGDR.FUNCOES.includes('Ponto de retoma')) AGDR.FUNCOES.splice(AGDR.FUNCOES.length - 1, 0, 'Ponto de retoma');
  AG.SCH.entrega = { t: 'Entrega de embalagens vazias', f: [['data', 'Data da entrega', 'date', 1], ['local', 'Ponto de retoma', { l: 'ent', func: 'Ponto de retoma', novo: '+ Criar nova entidade…' }, 1], ['n', 'N.º de embalagens', 'number', 1], ['sacos', 'N.º de sacos', 'number'], ['kg', 'Peso (kg)', 'number'], ['lavadas', 'Lavagem tripla feita', ['Sim', 'Não', 'Não se aplica']], ['comprovativo', 'N.º do comprovativo'], ['notas', 'Notas', 'textarea']] };
  const tam = (p) => (AGDR.embTam ? AGDR.embTam(p) : N(p.emb_q));
  AG.ACTS['vz-nova'] = () => { const v = C.vazias(S(), AG.hoje(), tam), u = v.entregas[0]; AG.abrirForm('entrega', { data: AG.hoje(), local: (u && u.local) || '', n: v.n || '', lavadas: '' }); };
  AG.ACTS['vz-tam'] = async (b) => { const p = ST.data.prod.get(b.dataset.id), i = b.closest('td').querySelector('input'), q = Number(i.value); if (!p || !(q > 0)) { toast('Escreva a quantidade de cada embalagem.'); i.focus(); return; } if ((await AG.gravar('prod', { ...p, emb_q: q })) !== null) AG.render(); };
  RENDER.vazias = () => {
    const v = C.vazias(S(), AG.hoje(), tam), ed = pode('entrega'), pt = INTL.eDe('PT');
    return { t: 'Embalagens vazias', s: 'Embalagens de fitofármacos esvaziadas e entregues no ponto de retoma', ctl: ed ? '<button class="b p" data-act="vz-nova">' + I('mais') + '<span>Registar entrega</span></button>' : '',
      h: '<div class="kpis">' + AG.kpi('Última entrega', v.ult ? dt(v.ult) : 'Nenhuma', v.ult ? 'há ' + C.nq(v.dias, 'dia', 'dias') : 'sem entregas registadas') + AG.kpi('Embalagens por entregar', (v.sem ? 'pelo menos ' : '') + INTL.loc(v.n), 'estimativa pelos produtos aplicados') + AG.kpi('Entregas registadas', INTL.loc(v.entregas.length), INTL.loc(v.entregas.reduce((t, x) => t + N(x.n), 0)) + ' embalagens') + '</div>'
        + '<section class="card"><h2>Por entregar</h2>' + (v.prods.length ? '<p class="mut" style="margin-top:0">Produtos aplicados ' + (v.ult ? 'depois da última entrega' : 'desde ' + dt(v.ini)) + '. O número de embalagens é a quantidade gasta a dividir pelo tamanho da embalagem.</p><div class="scroll"><table class="stack"><thead><tr><th>Produto</th><th class="n">Gasto</th><th class="n">Aplicações</th><th>Cada embalagem leva</th><th class="n">Embalagens vazias</th></tr></thead><tbody>'
          + v.prods.map((x) => '<tr><td><b>' + esc(x.p.nome) + '</b></td><td class="n">' + nf(x.q, 3) + ' ' + esc(x.p.unidade || '') + '</td><td class="n">' + x.apl + '</td><td>' + (x.tam ? nf(x.tam, 3) + ' ' + esc(x.p.unidade || '') : pode('prod') ? '<span class="vz-t"><input type="number" min="0" step="any" inputmode="decimal" aria-label="Quantidade de cada embalagem" placeholder="' + esc(x.p.unidade || '') + '"><button class="b s" data-act="vz-tam" data-id="' + esc(x.p.id) + '">Guardar</button></span>' : '—') + '</td><td class="n">' + (x.n === null ? '<span class="mut">por indicar</span>' : '<b>' + INTL.loc(x.n) + '</b>') + '</td></tr>').join('') + '</tbody></table></div>' : '<p class="mut">Nenhum fitofármaco aplicado' + (v.ult ? ' depois da última entrega.' : '.') + '</p>') + '</section>'
        + '<section class="card"><h2>Entregas</h2>' + (v.entregas.length ? '<div class="scroll"><table class="stack"><thead><tr><th>Data</th><th>Ponto de retoma</th><th class="n">Embalagens</th><th class="n">Peso</th><th>Comprovativo</th><th></th></tr></thead><tbody>' + v.entregas.map((x) => { const an = AGDR.ANX ? AGDR.ANX.de('entrega', x.id) : []; return '<tr><td>' + dt(x.data) + '</td><td>' + esc(x.local || '—') + '</td><td class="n">' + INTL.loc(N(x.n)) + '</td><td class="n">' + (N(x.kg) ? nf(x.kg) + ' kg' : '—') + '</td><td>' + (esc(x.comprovativo || '') + (an.length ? ' ' + an.map((a) => '<a href="#" data-act="anx-abrir" data-id="' + esc(a.id) + '">' + esc(a.nome || 'anexo') + '</a>').join(', ') : '') || '<span class="pill av">Sem comprovativo</span>') + '</td><td class="acoes"><button class="b s" data-act="edit" data-col="entrega" data-id="' + esc(x.id) + '">' + (ed ? 'Editar' : 'Ver') + '</button></td></tr>'; }).join('') + '</tbody></table></div>' : '<p class="mut">Registe a entrega e anexe o comprovativo que o ponto de retoma lhe dá.</p>') + '</section>'
        + '<section class="card"><h2>Como preparar as embalagens</h2><ul style="margin:0;padding-left:20px;line-height:1.6"><li>Embalagens rígidas até 25 L ou 25 kg: lave três vezes, com água até um quarto da capacidade, e deite a água no pulverizador.</li><li>Embalagens maiores ou não rígidas: esgote-as bem, sem lavar.</li><li>Inutilize-as sem estragar o rótulo, feche-as no saco de recolha e entregue-as no ponto de retoma. Guarde o comprovativo.</li></ul>'
        + (pt ? '<p class="mut" style="font-size:13px;margin-bottom:0"><span>Fonte:</span> <a href="https://www.dgav.pt/wp-content/uploads/2021/09/Codigo-de-Conduta-Aplicacao-de-Produtos-Fitofarmaceuticos_23_09_2021.pdf" target="_blank" rel="noopener">DGAV, Código de Conduta na aplicação de produtos fitofarmacêuticos</a>. <a href="https://valorfito.com/#pontos-retoma" target="_blank" rel="noopener">Pontos de retoma Valorfito</a></p>' : '') + '</section>' };
  };

  // ---------- colheita prevista e intervalo de segurança ----------
  const DE = { ficha: 'da ficha da subparcela', cultura: 'pelas outras subparcelas da cultura' }, origem = (p) => DE[p.de] || (p.anos === 1 ? 'pela colheita do último ano' : 'pela média de ' + p.anos + ' anos');
  const baseF = RENDER.fitossanidade;
  RENDER.fitossanidade = (c) => {
    const r = baseF(c); if (!r || typeof r.h !== 'string') return r; const st = C.stock(S()), ps = L('prod').filter((p) => /fitoss/i.test(p.tipo || '') && !C.arquivado(p) && st[p.id] && st[p.id].stock > 0.0001);
    const xs = C.ultimosDias(S(), AG.hoje(), 120, ps); if (!xs.length) return r; const h = AG.hoje();
    const linha = (x) => { const ja = x.prods.filter((p) => p.ate < h), ok = x.prods.filter((p) => p.ate >= h); return '<tr><td><b>' + esc(x.s.nome) + '</b></td><td>' + dt(x.prev.data) + '<br><span class="mut">' + origem(x.prev) + '</span></td><td class="n">' + C.nq(x.faltam, 'dia', 'dias') + '</td><td>' + (x.prods.length ? ok.map((p) => '<div>' + esc(p.p.nome) + ': <b>' + dt(p.ate) + '</b></div>').join('') + (ja.length ? '<div class="neg"><span>Já não chegam a tempo:</span> ' + ja.map((p) => esc(p.p.nome)).join(', ') + '</div>' : '') : '<span class="mut">—</span>') + '</td></tr>'; };
    const card = '<section class="card" id="colh-prev"><h2>Colheitas previstas</h2><p class="mut" style="margin-top:0">Último dia para aplicar cada produto que tem em stock sem passar do início da colheita. A data vem da ficha da subparcela («Início previsto da colheita») ou das colheitas anteriores.</p><div class="scroll"><table class="stack"><thead><tr><th>Subparcela</th><th>Início previsto</th><th class="n">Faltam</th><th>Pode aplicar até</th></tr></thead><tbody>' + xs.map(linha).join('') + '</tbody></table></div></section>', i = r.h.indexOf('</section>');
    r.h = i < 0 ? card + r.h : r.h.slice(0, i + 10) + card + r.h.slice(i + 10); return r;
  };
  const avBase = AG.avisosAtv;
  AG.avisosAtv = (o, area) => { const r = avBase ? avBase(o, area) : { w: [], txt: '' }; if (o && (o.prods || []).length && !o._rec_x) r.w.push(...C.avisoColheitaTxt(C.avisoColheita(S(), o)).map((t) => t.replace(/\d{4}-\d{2}-\d{2}/g, (d) => dt(d)))); return r; };
  // ao guardar, pergunta (só quando o tratamento é novo ou mudou de data, de produtos ou de subparcelas)
  const chave = (a) => JSON.stringify([String(a.data || '').slice(0, 10), (a.subs || []).slice().sort(), (a.prods || []).map((l) => l.p).sort()]), baseG = AG.antesGravarAtv;
  AG.antesGravarAtv = async (o) => {
    if (baseG) await baseG(o); const v = o.id && ST.data.atv.get(o.id); if (v && chave(v) === chave(o)) return; if (AG.cfg().auto.colheita === false) return;
    const xs = C.avisoColheitaTxt(C.avisoColheita(S(), o)); if (!xs.length || String(o.data) < C.addDays(AG.hoje(), -60)) return;
    if (!(await AGDR.confirmar('A colheita está prevista antes do fim do intervalo de segurança', xs.map((t) => t.replace(/\d{4}-\d{2}-\d{2}/g, (d) => dt(d))).join(' ') + ' Guardar na mesma?'))) { const e = new Error('cancelado'); e.cancelado = true; throw e; }
  };

  document.head.insertAdjacentHTML('beforeend', '<style>.lt-p{display:inline-flex;gap:6px;flex-wrap:wrap;align-items:center}.lt-l{display:grid;gap:12px}.lt-v{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.3fr);gap:12px;align-items:center;border-top:1px solid var(--line,#e5ebe7);padding-top:12px}.lt-v .chk{align-items:flex-start}.lt-v .ln-box{grid-column:1/-1}'
    + '#dlg #flotes .body.cp-b{display:block}#vr-res:empty{display:none}#vr-sem{display:flex;gap:6px;flex-wrap:wrap}#vr-sem[hidden]{display:none}.vz-t{display:inline-flex;gap:6px;align-items:center}.vz-t input{width:96px}@media(max-width:600px){.lt-v{grid-template-columns:minmax(0,1fr)}}</style>');
})(typeof C !== 'undefined' ? C : null);
