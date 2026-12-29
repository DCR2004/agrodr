// AgroDR · Mão de obra › Registo de tempos. As contas estão em tempos.js (TT).
//  · todos os trabalhadores num mês, ou a folha de um: início, intervalos, fim, horas por dia e por semana, e o que falta;
//  · corrigir um dia grava os períodos certos numa «presenca» desse dia; o caderno de campo e os custos não mudam;
//  · PDF e Excel com uma folha por trabalhador, para assinar.
(function (C) {
  'use strict';
  const AG = window.AG, AGDR = window.AGDR, TT = window.TT; if (!AG || !AGDR || !C || !TT) return;
  const { L, S, esc, ST, VIEWS, RENDER, toast, ls } = AG, I = (k, s) => (AGDR.ICON ? AGDR.ICON(k, s || 18) : '');
  const dt = (d) => INTL.data(String(d || '').slice(0, 10)), hr = (h) => INTL.hora(h), diaS = (d) => new Date(d + 'T00:00:00Z').toLocaleDateString(INTL.LOC(), { weekday: 'short', timeZone: 'UTC' });
  const nome = (t) => (ST.data.trab.get(t) || {}).nome || '?', podeEditar = () => !AGDR.podeGravar || AGDR.podeGravar('presenca', {});
  if (!VIEWS.some((v) => v[0] === 'tempos')) { const i = VIEWS.findIndex((v) => v[0] === 'maodeobra'); VIEWS.splice(i < 0 ? VIEWS.length : i + 1, 0, ['tempos', 'Registo de tempos']); }
  const g = (AGDR.MENU || []).find((x) => x[0] === 'maodeobra'); if (g && !g[2].includes('tempos')) g[2].splice(g[2].indexOf('maodeobra') + 1, 0, 'tempos');
  if (AGDR.NOMES) AGDR.NOMES.tempos = 'Registo de tempos';

  const P = { mes: '', t: '' };
  const mesDe = () => { if (P.mes) return P.mes; const h = AG.hoje().slice(0, 7), ms = TT.meses(S()).filter((m) => m <= h); return ms[0] || h; };
  const outro = (m, n) => { const [a, b] = m.split('-').map(Number), d = new Date(Date.UTC(a, b - 1 + n, 1)); return d.toISOString().slice(0, 7); };
  const avisos = (x) => x.avisos.map((a) => '<span class="pill av" title="' + esc(TT.avisoTxt(a)) + '">' + esc(TT.AVISO_CURTO[a.c]) + '</span>').join(' ');

  const LEI = () => (INTL.eDe('PT') ? '<p class="mut tp-lei">O artigo 202.º do Código do Trabalho pede o registo das horas de início e de fim e dos intervalos de cada trabalhador, à mão para consulta imediata e guardado durante cinco anos. <a href="https://www.pgdlisboa.pt/leis/lei_mostra_articulado.php?artigo_id=1047A0202&amp;nid=1047&amp;tabela=leis&amp;pagina=1&amp;ficha=1&amp;so_miolo=&amp;nversao=" target="_blank" rel="noopener">Ler o artigo</a></p>' : '');
  const barra = (mes, ts) => '<div class="card tp-b"><div class="tp-m"><button class="b ic" data-act="tp-mes" data-n="-1" aria-label="Mês anterior" title="Mês anterior">‹</button><label class="vh" for="tp-mes">Mês</label><input type="month" id="tp-mes" value="' + mes + '"><button class="b ic" data-act="tp-mes" data-n="1" aria-label="Mês seguinte" title="Mês seguinte">›</button></div>'
    + '<label class="tp-t"><span>Trabalhador</span><select id="tp-trab"><option value="">Todos</option>' + ts.map((t) => '<option value="' + esc(t.id) + '"' + (P.t === t.id ? ' selected' : '') + '>' + esc(t.nome) + '</option>').join('') + '</select></label></div>';

  // ---------- todos ----------
  function todos(mes) {
    const fs = TT.mes(S(), AG.cfg(), mes).sort((a, b) => nome(a.t).localeCompare(nome(b.t), 'pt'));
    if (!fs.length) return AG.vazio('Sem horas de trabalho neste mês', 'As horas vêm dos registos do caderno de campo com mão de obra e das ordens de trabalho. Escolha outro mês ou registe um dia.');
    const n = (k) => fs.reduce((t, f) => t + f[k], 0);
    const cont = {}; fs.forEach((f) => f.dias.forEach((x) => x.avisos.forEach((a) => { cont[a.c] = (cont[a.c] || 0) + 1; })));
    return '<div class="kpis">' + AG.kpi('Trabalhadores', String(fs.length)) + AG.kpi('Dias de trabalho', INTL.loc(n('nd'))) + AG.kpi('Horas', TT.dur(n('min'))) + AG.kpi('Dias por completar', INTL.loc(n('av')), Object.entries(cont).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([c, q]) => '<span>' + esc(TT.AVISO_CURTO[c]) + '</span> ' + q).join(' · ')) + '</div>'
      + '<div class="card"><h2>Trabalhadores em ' + INTL.data(mes) + '</h2><div class="scroll"><table class="stack"><thead><tr><th>Trabalhador</th><th class="n">Dias de trabalho</th><th class="n">Horas</th><th class="n">Semana com mais horas</th><th class="n">Dias por completar</th><th></th></tr></thead><tbody>'
      + fs.map((f) => { const w = f.semanas.slice().sort((a, b) => b.min - a.min)[0]; return '<tr><td><b>' + esc(nome(f.t)) + '</b></td><td class="n">' + f.nd + '</td><td class="n"><b>' + TT.dur(f.min) + '</b></td><td class="n">' + (w ? TT.dur(w.min) + ' <span class="mut">(' + dt(w.seg) + ')</span>' : '—') + '</td><td class="n">' + (f.av ? '<span class="pill av">' + f.av + '</span>' : '<span class="pill ok">0</span>') + '</td><td class="acoes"><button class="b s" data-act="tp-ver" data-id="' + esc(f.t) + '">Ver dias</button></td></tr>'; }).join('') + '</tbody></table></div></div>';
  }
  // ---------- folha de um trabalhador ----------
  function folha(mes, edita) {
    const f = TT.folha(S(), AG.cfg(), P.t, mes);
    if (!f.dias.length) return AG.vazio('Sem horas de trabalho neste mês', 'As horas vêm dos registos do caderno de campo com mão de obra e das ordens de trabalho. Escolha outro mês ou registe um dia.');
    const linha = (x) => '<tr class="' + (x.avisos.length ? 'tp-av' : '') + '"><td class="d"><b>' + dt(x.d) + '</b> <span class="mut">' + esc(diaS(x.d)) + '</span></td><td class="n">' + (x.turnos.length ? hr(TT.iniTxt(x)) : '—') + '</td><td>' + (TT.pausasTxt(x, hr).map(esc).concat(x.sem ? ['<span class="mut">' + TT.dur(x.sem) + ' sem hora</span>'] : []).join('<br>') || '—') + '</td><td class="n">' + (x.turnos.length ? hr(TT.fimTxt(x)) + (TT.diaSeg(x) ? ' <span class="mut" title="Acaba no dia seguinte">+1</span>' : '') : '—') + '</td><td class="n"><b>' + TT.dur(x.horas) + '</b></td>'
      + '<td>' + [x.just ? '<span class="tag">' + esc(x.just) + '</span>' : '', avisos(x), x.notas ? '<span class="mut">' + esc(x.notas) + '</span>' : ''].filter(Boolean).join(' ') + '</td><td>' + x.origem.split(' + ').filter(Boolean).map((o) => '<span>' + o + '</span>').join(' + ') + '</td>' + (edita ? '<td class="acoes"><button class="b s" data-act="tp-dia" data-id="' + esc(x.t) + '" data-d="' + x.d + '">Corrigir</button></td>' : '') + '</tr>';
    const sem = (w) => '<tr class="tot tp-s"><td colspan="4">Semana ' + w.n + ' <span class="mut">' + dt(w.seg) + ' – ' + dt(w.dom) + (w.fora ? ' · com ' + TT.dur(w.fora) + ' de outro mês' : '') + '</span></td><td class="n">' + TT.dur(w.min) + '</td><td colspan="' + (edita ? 3 : 2) + '"></td></tr>';
    return '<div class="kpis">' + AG.kpi('Dias de trabalho', String(f.nd)) + AG.kpi('Horas', TT.dur(f.min)) + AG.kpi('Dias por completar', String(f.av)) + '</div><div class="card"><h2>' + esc(nome(P.t)) + ' · ' + INTL.data(mes) + '</h2><div class="scroll"><table class="stack tp-f" data-sem-pag="1"><thead><tr><th>Dia</th><th class="n">Início</th><th>Intervalos</th><th class="n">Fim</th><th class="n">Horas</th><th>Por completar</th><th>Origem</th>' + (edita ? '<th></th>' : '') + '</tr></thead><tbody>'
      + f.semanas.map((w) => f.dias.filter((x) => x.d >= w.seg && x.d <= w.dom).map(linha).join('') + sem(w)).join('') + '</tbody></table></div></div>';
  }
  RENDER.tempos = () => {
    const mes = mesDe(), edita = podeEditar(), com = new Set(TT.mes(S(), AG.cfg(), mes).map((f) => f.t)), ts = L('trab').filter((t) => (t.ativo !== 'Não' && t.visivel !== 'Não') || com.has(t.id) || t.id === P.t).sort((a, b) => String(a.nome).localeCompare(String(b.nome), 'pt'));
    if (P.t && !ST.data.trab.get(P.t)) P.t = '';
    const bt = ['pdf', 'xlsx'].map((f) => '<button class="b" data-act="tp-fich" data-f="' + f + '">' + (f === 'pdf' ? 'PDF' : 'Excel') + '</button>').join(' ');
    return { t: 'Registo de tempos', s: 'Início, intervalos e fim de cada dia de trabalho, a partir do caderno de campo e das ordens de trabalho', ctl: bt + (edita ? ' <button class="b p" data-act="tp-dia">' + I('mais') + '<span>Registar um dia</span></button>' : ''),
      h: barra(mes, ts) + (P.t ? '<p style="margin:0 0 10px"><button class="b s" data-act="tp-ver" data-id="">‹ Todos os trabalhadores</button></p>' + folha(mes, edita) : todos(mes)) + LEI() };
  };
  const muda = () => { AG.render(); };
  AG.ACTS['tp-mes'] = (b) => { P.mes = outro(mesDe(), Number(b.dataset.n)); muda(); };
  AG.ACTS['tp-ver'] = (b) => { P.mes = mesDe(); P.t = b.dataset.id || ''; muda(); const v = document.getElementById('view'); if (v) scrollTo({ top: 0 }); };
  AG.ON.change.push((e) => { if (e.id === 'tp-mes') { if (/^\d{4}-\d{2}$/.test(e.value)) { P.mes = e.value; muda(); } return true; } if (e.id === 'tp-trab') { P.mes = mesDe(); P.t = e.value; muda(); return true; } return false; });

  // ---------- PDF e Excel do mês ----------
  AG.ACTS['tp-fich'] = async (b) => {
    if (AGDR.podeExportarAqui && !AGDR.podeExportarAqui()) { toast('Não tem permissão para exportar relatórios deste menu nesta unidade de exploração.'); return; }
    const mes = mesDe(), c = AG.cfg(), pf = (AGDR.contaPerfil && AGDR.contaPerfil()) || {};
    try {
      const rp = REL.gerar('tempos', S(), c, { tipo: 'datas', de: mes + '-01', ate: TT.fimMes(mes), hoje: AG.hoje() }, AG.hoje(), { nomeExploracao: c.nome_exploracao || '', utilizador: [pf.nome, pf.apelido].filter(Boolean).join(' '), trab: P.t ? [P.t] : null });
      const nf = 'registo-de-tempos-' + mes + (P.t ? '-' + nome(P.t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') : '');
      if (b.dataset.f === 'pdf') { const [J, at] = await AG.libsPdf(rp); await AG.descarregar(nf + '.pdf', REL.pdf(rp, J, at).output('blob')); } else await AG.descarregar(nf + '.xlsx', new Blob([REL.xlsx(rp)], { type: XL.MIME }));
    } catch (e) { toast('Não foi possível gerar o ficheiro: ' + (e.message || e)); }
  };

  // ---------- registar ou corrigir um dia ----------
  const dlg = () => document.getElementById('dlg'), fecha = () => { const d = dlg(); delete d.dataset.sujo; d.close(); };
  const turno = (i, f) => '<div class="tp-l"><label>Início<input type="time" data-t="i" value="' + (i || '') + '"></label><label>Fim<input type="time" data-t="f" value="' + (f || '') + '"></label><button type="button" class="b s ic" data-tp="tirar" aria-label="Tirar este período" title="Tirar este período">✕</button></div>';
  const lidos = (f) => [...f.querySelectorAll('.tp-l')].map((l) => ({ i: l.querySelector('[data-t="i"]').value, f: l.querySelector('[data-t="f"]').value }));
  const conta = (f) => { const ts = lidos(f).filter((t) => t.i && t.f && t.i !== t.f).map((t) => { const a = TT.min(t.i), b = TT.min(t.f); return [a, b > a ? b : b + 1440]; }).sort((a, b) => a[0] - b[0]); return { ts, min: ts.reduce((u, t) => u + t[1] - t[0], 0), cruza: ts.some((t, i) => i && t[0] < ts[i - 1][1]) }; };
  const resumo = (f) => { const r = conta(f), p = f.querySelector('.tp-r'); p.textContent = r.cruza ? 'Há períodos à mesma hora.' : 'Total do dia: ' + TT.dur(r.min) + (r.ts.length > 1 ? ' · intervalos: ' + TT.dur(r.ts.slice(1).reduce((u, t, i) => u + t[0] - r.ts[i][1], 0)) : ''); p.className = 'tp-r ' + (r.cruza ? 'neg' : 'mut'); };
  const presDe = (t, d) => L('presenca').filter((p) => p.trab === t && String(p.data || '').slice(0, 10) === d);
  function encher(f) {
    const t = f.elements.trab.value, d = f.elements.data.value, x = t && d ? ((TT.registo(S(), AG.cfg(), d, d, { trab: new Set([t]) }).get(t) || new Map()).get(d) || null) : null, ps = t && d ? presDe(t, d) : [];
    f.dataset.pid = ps.length ? ps[0].id : '';
    f.querySelector('.tp-ls').innerHTML = (x && x.turnos.length ? x.turnos.map((q) => turno(TT.hhmm(q.i), TT.hhmm(q.f))) : [turno('', '')]).join('');
    f.querySelector('.tp-j').innerHTML = AGDR.optsLista('justif_presenca', ['Falta justificada', 'Falta injustificada', 'Baixa médica', 'Férias'].concat(L('justif').map((j) => j.nome)).filter((v, i, a) => v && a.indexOf(v) === i), (x && x.just) || '', '+ Criar nova justificação…');
    f.elements.notas.value = (x && x.notas) || '';
    f.querySelector('.tp-o').innerHTML = x ? (x.avisos.length ? '<ul>' + x.avisos.map((a) => '<li>' + esc(TT.avisoTxt(a)) + '.</li>').join('') + '</ul>' : '') : '';
    f.querySelector('[data-tp="repor"]').hidden = !ps.length; resumo(f);
  }
  AG.ACTS['tp-dia'] = (b) => {
    const t0 = b.dataset.id || P.t, d0 = b.dataset.d || (mesDe() === AG.hoje().slice(0, 7) ? AG.hoje() : mesDe() + '-01'), ts = L('trab').filter((t) => t.ativo !== 'Não' || t.id === t0).sort((x, y) => String(x.nome).localeCompare(String(y.nome), 'pt'));
    dlg().innerHTML = '<form method="dialog" id="ftempo" novalidate><header><h2>' + (b.dataset.d ? 'Corrigir o dia' : 'Registar um dia') + '</h2><button type="button" class="b x" data-act="fechar" aria-label="Fechar" title="Fechar">×</button></header><div class="body tp-d">'
      + '<div class="grid2"><label>Trabalhador *<select name="trab" data-ref="trab"><option value=""></option>' + ts.map((t) => '<option value="' + esc(t.id) + '"' + (t.id === t0 ? ' selected' : '') + '>' + esc(t.nome) + '</option>').join('') + '</select></label><label>Data *<input type="date" name="data" value="' + d0 + '" max="' + AG.hoje() + '"></label></div>'
      + '<div class="tp-o mut"></div><h3>Períodos de trabalho</h3><p class="mut" style="margin:0 0 8px">Um período de cada vez, sem o intervalo: por exemplo 08:00 a 12:00 e 13:00 a 17:00.</p><div class="tp-ls"></div><div class="row" style="justify-content:space-between"><button type="button" class="b s" data-tp="mais">+ Outro período</button><span class="tp-r"></span></div>'
      + '<div class="grid2" style="margin-top:12px"><label>Justificação (falta, férias, baixa…)<select name="justificacao" class="tp-j" data-lista="justif_presenca" data-lista-txt="Nova justificação"></select></label><label>Notas<input name="notas" maxlength="300"></label></div>'
      + '<p class="mut" style="font-size:13px">Só muda este registo de tempos. As horas e os custos do caderno de campo ficam como estão.</p></div><footer><button type="button" class="b d" data-tp="repor" hidden>Apagar a correção</button><span style="flex:1"></span><button type="button" class="b" data-act="fechar">Cancelar</button><button type="submit" class="b p">Guardar</button></footer></form>';
    encher(dlg().querySelector('form')); dlg().showModal();
  };
  document.addEventListener('click', async (e) => {
    const b = e.target.closest && e.target.closest('#ftempo [data-tp]'); if (!b) return; const f = b.closest('form');
    if (b.dataset.tp === 'mais') { const us = lidos(f).pop(); f.querySelector('.tp-ls').insertAdjacentHTML('beforeend', turno('', '')); resumo(f); const n = f.querySelector('.tp-ls').lastElementChild.querySelector('input'); if (n && us) n.focus(); }
    else if (b.dataset.tp === 'tirar') { b.closest('.tp-l').remove(); resumo(f); }
    else if (b.dataset.tp === 'repor') { const p = ST.data.presenca.get(f.dataset.pid); if (!p) return; fecha(); await AG.apagar('presenca', p.id, true); AG.render(); toast('Correção apagada: o dia volta a sair do caderno de campo.', 'Desfazer', async () => { await AG.gravar('presenca', p); AG.render(); }); }
  });
  document.addEventListener('input', (e) => { if (e.target.closest && e.target.closest('#ftempo .tp-l')) resumo(e.target.closest('form')); });
  document.addEventListener('change', (e) => { const f = e.target.closest && e.target.closest('#ftempo'); if (f && (e.target.name === 'trab' || e.target.name === 'data') && !/^__/.test(e.target.value)) encher(f); });
  AG.ON.submit.ftempo = async (f) => {
    const t = f.elements.trab.value, d = f.elements.data.value, r = conta(f), meio = lidos(f).some((x) => (x.i || x.f) && (!x.i || !x.f || x.i === x.f)), j = f.elements.justificacao.value === '__novo__' ? '' : f.elements.justificacao.value;
    if (!t || /^__/.test(t)) { toast('Escolha o trabalhador.'); f.elements.trab.focus(); return; }
    if (!d || d > AG.hoje()) { toast('Escolha uma data até hoje.'); f.elements.data.focus(); return; }
    if (meio) { toast('Cada período precisa da hora de início e da hora de fim.'); return; }
    if (r.cruza) { toast('Há períodos à mesma hora: acerte as horas de início e de fim.'); return; }
    if (!r.ts.length && !j) { toast('Escreva pelo menos um período de trabalho, ou escolha uma justificação.'); return; }
    const velho = f.dataset.pid ? ST.data.presenca.get(f.dataset.pid) : null, antes = velho && JSON.parse(JSON.stringify(velho)), u = r.ts[r.ts.length - 1];
    // entrada, saída e pausa ficam também, para o relatório de presenças
    const o = { ...(velho || {}), data: d, trab: t, turnos: r.ts.map(([i, q]) => ({ i: TT.hhmm(i), f: TT.hhmm(q) })), entrada: u ? TT.hhmm(r.ts[0][0]) : '', saida: u ? TT.hhmm(u[1]) : '', pausa_min: u ? r.ts.slice(1).reduce((w, x, i) => w + x[0] - r.ts[i][1], 0) : '', justificacao: j, notas: f.elements.notas.value.trim() };
    const id = await AG.gravar('presenca', o); if (id === null) return;
    fecha(); P.mes = d.slice(0, 7); if (P.t) P.t = t; AG.render();
    toast('Registo de ' + dt(d) + ' de ' + nome(t) + ' guardado.', 'Desfazer', async () => { if (antes) await AG.gravar('presenca', antes); else await AG.apagar('presenca', id, true); AG.render(); });
  };

  document.head.insertAdjacentHTML('beforeend', '<style>.tp-b{display:flex;gap:14px;align-items:end;flex-wrap:wrap}.tp-m{display:flex;gap:6px;align-items:center}.tp-m input{min-height:42px}.tp-m .b{min-width:42px;min-height:42px;font-size:20px;justify-content:center;text-align:center;padding:0}.tp-t{display:flex;flex-direction:column;gap:4px;flex:1;min-width:200px;max-width:360px}.tp-t span{font-size:14px;color:var(--mut)}.tp-lei{font-size:13px}'
    + '#dlg .body.tp-d{display:block}.tp-d .grid2{gap:12px}.tp-s td{background:#f4f8f4}#ftempo h3{margin:14px 0 4px;font-size:15px}.tp-l{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr) auto;gap:10px;align-items:end;margin-bottom:8px}.tp-l .b{height:42px}.tp-r{font-size:14px}.tp-o ul{margin:10px 0 0;padding-left:20px;font-size:14px}</style>');
})(typeof C !== 'undefined' ? C : null);
