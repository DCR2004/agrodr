// Mão de obra: linhas de equipa nos registos e Definições › Mão de obra com separadores
// (Trabalhadores, Operações, Justificações, Equipamentos, Colheita, Configurações).
(() => {
  'use strict';
  const AG = window.AG, AGDR = (window.AGDR = window.AGDR || {});
  if (!AG) return;
  const { esc, L, N, SCH, RENDER, ST } = AG;
  const cfg = () => AG.cfg();
  const fmt1 = AG.fmt1, eur2 = AG.eur2, eur = AG.eur;
  const VIS = ['Sim', 'Não'];

  // ---------- campos novos, como no programa de referência ----------
  const junta = (col, campos, antesDe) => {
    const s = SCH[col]; if (!s) return;
    campos.forEach((c) => {
      if (s.f.some((x) => x[0] === c[0])) return;
      const i = antesDe ? s.f.findIndex((x) => x[0] === antesDe) : -1;
      if (i < 0) s.f.push(c); else s.f.splice(i, 0, c);
    });
  };
  junta('trab', [['num', 'N.º de trabalhador'], ['grupo', 'Grupo de trabalhadores', { l: 'grupo_trab', novo: '+ Criar novo grupo…', txt: 'Nome do novo grupo', get o() { return [...new Set(L('trab').map((t) => t.grupo).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pt')); } }], ['cor', 'Cor', 'color'], ['rfid', 'RFID ou código de barras']], 'funcao');
  junta('trab', [['horas_dia', 'Horário de trabalho (horas por dia)', 'number'], ['nif', 'NIF'], ['visivel', 'Visível', VIS]]);
  junta('maq', [['fabricante', 'Fabricante'], ['modelo', 'Modelo'], ['matricula', 'Matrícula'], ['largura', 'Largura de trabalho (m)', 'number'], ['alugado', 'Alugado', ['Não', 'Sim']], ['amortizacao', 'Considerar amortização', ['Não', 'Sim']], ['cor', 'Cor', 'color'], ['visivel', 'Visível', VIS]], 'notas');
  SCH.oper = { t: 'Operação', f: [['nome', 'Nome', 'text', 1], ['tipo', 'Tipo de operação', ['Operação geral', 'Colheita', 'Falta', 'Fertilização', 'Fertirrega', 'Controlo biológico', 'Pulverização', 'Rega', 'Poda', 'Manutenção', 'Análise', 'Observação', 'Leitura de contador', 'Plano de fertilização']], ['cor', 'Cor', 'color'], ['custo_hora', 'Custo por hora próprio (€) – vazio: o do trabalhador', 'number'], ['custo_mo', 'Contar o custo da mão de obra', VIS], ['custo_maq', 'Contar o custo das máquinas', VIS], ['visivel', 'Visível', VIS]] };
  SCH.justif = { t: 'Justificação', f: [['nome', 'Motivo (pausa ou falta)', 'text', 1], ['tipo', 'Tipo', ['Pausa', 'Falta']], ['remunerada', 'Remunerada', ['Sim', 'Não']], ['cor', 'Cor', 'color'], ['visivel', 'Visível', VIS]] };
  SCH.embal = { t: 'Tipo de embalagem', f: [['nome', 'Nome', 'text', 1], ['capacidade', 'Capacidade (kg)', 'number'], ['tara', 'Tara (kg)', 'number'], ['ordem', 'Ordenação', 'number'], ['cor', 'Cor', 'color'], ['visivel', 'Visível', VIS]] };

  const visivel = (o) => AG.emUso('', o); // não arquivado, não inativo e não escondido
  const chDe = (t) => (t && t.custo_hora !== '' && t.custo_hora != null ? N(t.custo_hora) : N(cfg().custo_hora));
  const grupos = (soUso) => [...new Set((soUso ? AG.usaveis('trab') : L('trab')).map((t) => t.grupo).filter(Boolean).concat(AGDR.listaValores ? AGDR.listaValores('grupo_trab', []) : []))].sort((a, b) => a.localeCompare(b, 'pt'));
  const horasDia = () => (cfg().mo_horas_dia !== undefined && cfg().mo_horas_dia !== '' ? N(cfg().mo_horas_dia) : 8);
  const pausaDia = () => N(cfg().mo_pausa_h);

  // ---------- linhas de equipa no registo ----------
  let seq = 0;
  const diasDoForm = (box) => {
    const fm = box.closest('form'); if (!fm) return 1;
    const a = (fm.querySelector('[name="data"]') || {}).value, b = (fm.querySelector('[name="data_fim"]') || {}).value;
    if (!a || !b || b < a) return 1;
    const h = (n) => (fm.querySelector('[name="' + n + '"]') || {}).value || '', noite = b > a && h('hora_ini') && h('hora_fim') && h('hora_fim') < h('hora_ini'); // das 22:00 às 06:00 do dia seguinte é uma noite, não são dois dias
    return Math.round((new Date(b) - new Date(a)) / 864e5) + (noite ? 0 : 1);
  };
  // Horas por dia de uma linha nova: as do horário do registo (um trabalho só de manhã não leva o dia inteiro), até às horas de um dia de trabalho.
  const durDe = (i, f) => { const m = (x) => { const r = /^(\d{1,2}):(\d{2})/.exec(x || ''); return r ? +r[1] + +r[2] / 60 : null; }, a = m(i), b = m(f); return a != null && b != null && b > a ? Math.round((b - a) * 100) / 100 : 0; };
  const horasDoForm = (box) => { const fm = box && box.closest('form'), v = (n) => ((fm && fm.querySelector('[name="' + n + '"]')) || {}).value || '', hi = v('hora_ini'), hf = v('hora_fim'), noite = hf && hf < hi && v('data_fim') > v('data'), d = noite ? Math.round((24 - durDe(hf, hi)) * 100) / 100 : durDe(hi, hf), meio = d > 0 && d < horasDia(); return { dur: d, hd: meio ? d : horasDia(), pausa: meio ? 0 : pausaDia() }; };
  function linhaHtml(g, l) {
    const trs = L('trab').filter((t) => visivel(t) || (l.ts || []).includes(t.id)).sort((a, b) => String(a.nome).localeCompare(String(b.nome)));
    const sel = new Set(l.ts || []);
    const unico = l.ch !== undefined && l.ch !== '' && l.ch != null;
    return '<div class="lt-cab"><b>Mão de obra</b><span class="lt-res mut"></span><button type="button" class="b s lt-rm" data-act="rm-ln" aria-label="Remover linha">Remover</button></div>'
      + '<div class="lt-grid">'
      + '<label>Grupo de trabalhadores<select class="lt-grupo"><option value=""></option>' + [...new Set(grupos(true).concat(l.grupo || []))].map((x) => '<option' + (l.grupo === x ? ' selected' : '') + '>' + esc(x) + '</option>').join('') + '</select></label>'
      + '<div class="lt-trw"><span class="mut lt-lb">Trabalhadores</span><div class="subsel lt-trab">' + trs.map((t) => '<label><input type="checkbox" value="' + esc(t.id) + '" data-grupo="' + esc(t.grupo || '') + '"' + (sel.has(t.id) ? ' checked' : '') + '>' + esc(t.nome) + '</label>').join('') + '</div></div>'
      + '<label>Dias de trabalho<input type="number" class="lt-dias" min="0" step="any" value="' + esc(l.dias == null ? 1 : l.dias) + '"></label>'
      + '<label>Horas por dia<input type="number" class="lt-hd" min="0" step="any" value="' + esc(l.hd == null ? horasDia() : l.hd) + '"></label>'
      + '<label>Pausa por dia (h)<input type="number" class="lt-pausa" min="0" step="any" value="' + esc(l.pausa == null ? pausaDia() : l.pausa) + '"></label>'
      + '<div class="lt-ch"><span class="mut lt-lb">Custo por hora</span><span class="seg lt-seg"><button type="button" data-ch="def"' + (unico ? '' : ' class="on"') + '>Definições do trabalhador</button><button type="button" data-ch="un"' + (unico ? ' class="on"' : '') + '>Único para este registo</button></span><span class="vh"><input type="radio" name="ltch-' + g + '" value="def"' + (unico ? '' : ' checked') + ' tabindex="-1" aria-hidden="true"><input type="radio" name="ltch-' + g + '" value="un"' + (unico ? ' checked' : '') + ' tabindex="-1" aria-hidden="true"></span><input type="number" class="lt-chv" min="0" step="any" placeholder="€/h por trabalhador" value="' + esc(unico ? l.ch : '') + '"' + (unico ? '' : ' hidden') + '></div>'
      + ferrHtml(l.ferr)
      + '</div>';
  }
  // ferramentas: lista da unidade (Definições › Mão de obra) com etiquetas e «criar nova»
  const ferrLista = () => (window.AGDR && AGDR.listaValores ? AGDR.listaValores('ferramentas', []) : []);
  function ferrHtml(v) {
    const sel = String(v || '').split(/\s*[,;]\s*/).filter(Boolean);
    const xs = [...new Set(ferrLista().concat(sel))].sort((a, b) => a.localeCompare(b, 'pt'));
    return '<div class="lt-fw"><span class="mut lt-lb">Ferramentas</span><div class="chips lt-fchips">' + xs.map((x) => '<label class="chip' + (sel.includes(x) ? ' on' : '') + '"><input type="checkbox" value="' + esc(x) + '"' + (sel.includes(x) ? ' checked' : '') + ' hidden>' + esc(x) + '</label>').join('') + '<button type="button" class="chip lt-fnova">+ Nova ferramenta</button></div><input type="hidden" class="lt-ferr" value="' + esc(sel.join(', ')) + '"></div>';
  }
  const ferrSync = (row) => { const xs = [...row.querySelectorAll('.lt-fchips input:checked')].map((i) => i.value); row.querySelector('.lt-ferr').value = xs.join(', '); row.querySelectorAll('.lt-fchips label').forEach((lb) => lb.classList.toggle('on', lb.querySelector('input').checked)); };
  document.addEventListener('click', async (e) => {
    const sb = e.target.closest && e.target.closest('.lt-seg [data-ch]');
    if (sb) { const row = sb.closest('.lt'); row.querySelectorAll('.lt-seg [data-ch]').forEach((x) => x.classList.toggle('on', x === sb)); const r = row.querySelector('input[type="radio"][value="' + sb.dataset.ch + '"]'); r.checked = true; r.dispatchEvent(new Event('change', { bubbles: true })); return; }
    const nb = e.target.closest && e.target.closest('.lt-fnova');
    if (nb) {
      const row = nb.closest('.lt'); if (row.querySelector('.lt-fbox')) return;
      nb.insertAdjacentHTML('afterend', '<span class="lt-fbox"><input type="text" maxlength="60" placeholder="Nome da ferramenta" aria-label="Nome da nova ferramenta"><button type="button" class="b p s lt-fok">Adicionar</button></span>');
      const i = row.querySelector('.lt-fbox input'); i.focus();
      i.addEventListener('keydown', (k) => { if (k.key === 'Enter') { k.preventDefault(); row.querySelector('.lt-fok').click(); } });
      return;
    }
    const ok = e.target.closest && e.target.closest('.lt-fok');
    if (ok) {
      const row = ok.closest('.lt'), v = row.querySelector('.lt-fbox input').value.trim(); if (!v) return;
      const l = (AG.ST.data.cfg.get('listas')) || {}; if (!(l.ferramentas || []).includes(v)) await AG.gravar('cfg', { ...l, id: 'listas', ferramentas: [...new Set((l.ferramentas || []).concat(v))] });
      const cur = row.querySelector('.lt-ferr').value; const w = row.querySelector('.lt-fw'); w.outerHTML = ferrHtml([cur, v].filter(Boolean).join(', ')); resumo(row);
    }
  });
  document.addEventListener('change', (e) => { if (e.target.closest && e.target.closest('.lt-fchips')) ferrSync(e.target.closest('.lt')); });
  function resumo(row) {
    const ls = lerTrab(row); const h = ls.reduce((t, x) => t + N(x.h), 0);
    const ix = {}; L('trab').forEach((t) => { ix[t.id] = t; });
    const c = ls.reduce((t, x) => t + N(x.h) * (x.ch !== undefined ? N(x.ch) : chDe(ix[x.t])), 0);
    const r = row.querySelector('.lt-res'); if (r) r.textContent = ls.length ? ls.length + (ls.length === 1 ? ' trabalhador' : ' trabalhadores') + ' · ' + fmt1.format(h) + ' h · ' + eur(C.ivaOn(cfg()) ? C.comIva(c, C.taxaIva('iva_mo', cfg())) : c) + (C.ivaOn(cfg()) ? ' com IVA' : '') : 'escolha os trabalhadores';
  }
  function novaLinha(box, l) {
    const g = (l && l.g) || 'g' + Date.now().toString(36) + (seq++);
    const row = document.createElement('div'); row.className = 'ln lt'; row.dataset.k = 'trab'; row.dataset.g = g;
    row.innerHTML = linhaHtml(g, l || { dias: diasDoForm(box), hd: horasDoForm(box).hd, pausa: horasDoForm(box).pausa });
    box.appendChild(row);
    row.addEventListener('change', (e) => {
      if (e.target.classList.contains('lt-grupo') && e.target.value) {
        row.querySelectorAll('.lt-trab input').forEach((i) => { if (i.dataset.grupo === e.target.value && !i.checked) { i.checked = true; i.dispatchEvent(new Event('change', { bubbles: true })); } });
      }
      if (e.target.type === 'radio') { const v = row.querySelector('.lt-chv'); v.hidden = e.target.value !== 'un'; if (!v.hidden) v.focus(); }
      resumo(row);
    });
    row.addEventListener('input', () => resumo(row));
    resumo(row);
    return row;
  }
  // uma linha pode ser só de algumas subparcelas, de outro dia ou de outra área: diz-se no fim da linha, para não parecer do registo todo
  AGDR.notaLinha = (row, l) => {
    if (!row || !l) return; const dt = (d) => INTL.data(String(d).slice(0, 10)), p = [];
    if ((l.subs || []).length) p.push('só em ' + l.subs.map((s) => (ST.data.sub.get(s) || {}).nome || '?').join(', '));
    if (N(l.area)) p.push(C.f3 ? C.f3(l.area) + ' ha' : INTL.dec(Math.round(N(l.area) * 1000) / 1000) + ' ha');
    if (l.dia) p.push('dia ' + dt(l.dia) + (l.dia_fim ? ' a ' + dt(l.dia_fim) : '')); else if (l.dia_fim) p.push('até ' + dt(l.dia_fim));
    if (l.m && N(l.pausa)) p.push('pausa de ' + INTL.dec(N(l.pausa)) + ' h');
    if (l.pausa_mot) p.push('pausa: ' + l.pausa_mot);
    if (N(l.dist)) p.push('percorridos ' + (N(l.dist) < 1000 ? Math.round(N(l.dist)) + ' m' : INTL.dec(Math.round(N(l.dist) / 10) / 100) + ' km'));
    if (p.length && !row.querySelector('.ln-nota')) row.insertAdjacentHTML('beforeend', '<p class="mut ln-nota" style="margin:6px 0 0;font-size:13px">Esta linha: ' + esc(p.join(' · ')) + '.</p>');
  };
  // Uma linha guardada por trabalhador ({t, h}); as do mesmo grupo de equipa (g) voltam a juntar-se.
  AGDR.addTrab = (box, l) => {
    if (!l) return novaLinha(box);
    const g = l.g;
    let row = g ? box.querySelector('.lt[data-g="' + CSS.escape(g) + '"]') : null;
    if (row) { const i = [...row.querySelectorAll('.lt-trab input')].find((x) => x.value === l.t); if (i) i.checked = true; resumo(row); return row; }
    // linhas sem horas por dia (ex.: importadas) guardam as horas já sem a pausa: as horas por dia são horas + pausa
    // um trabalho de vários dias mostra os dias e as horas de cada um, em vez de um só dia com as horas todas
    const tot = Math.round((N(l.h) + N(l.pausa)) * 100) / 100, fm = box.closest('form'), dt = (n) => ((fm && fm.querySelector('[name="' + n + '"]')) || {}).value || '', d0 = l.dia || dt('data'), d1 = l.dia_fim || dt('data_fim') || d0;
    const nd = l.dias == null && d0 && d1 > d0 ? Math.round((new Date(d1) - new Date(d0)) / 864e5) + 1 : 1, porDia = tot / nd, varios = nd > 1 && porDia >= 0.5 && porDia <= 24 && Math.abs(Math.round(porDia * 100) / 100 * nd - tot) < 0.005 && !N(l.pausa);
    const hd = l.hd != null ? l.hd : varios ? Math.round(porDia * 100) / 100 : tot;
    const nova = novaLinha(box, { g, ts: l.t ? [l.t] : [], dias: l.dias != null ? l.dias : varios ? nd : 1, hd, pausa: l.pausa != null ? l.pausa : 0, ch: l.ch, ferr: l.ferr, grupo: l.grupo });
    // o que o formulário não mostra (horas de início e fim, dia, subparcelas da linha, valor sem horas) não se perde ao gravar
    const extra = {}; ['ini', 'fim', 'dia', 'dia_fim', 'subs', 'area', 'pausa_mot', 'v', 'iva'].forEach((k) => { if (l[k] != null && l[k] !== '') extra[k] = l[k]; });
    if (nova && Object.keys(extra).length) nova.dataset.extra = JSON.stringify(extra);
    AGDR.notaLinha(nova, l);
    return nova;
  };
  function lerTrab(row) {
    const dias = N(row.querySelector('.lt-dias').value), hd = N(row.querySelector('.lt-hd').value), pausa = N(row.querySelector('.lt-pausa').value);
    const h = Math.max(0, Math.round(dias * (hd - pausa) * 100) / 100);
    const un = row.querySelector('input[type="radio"][value="un"]').checked;
    const ch = row.querySelector('.lt-chv').value;
    const grupo = row.querySelector('.lt-grupo').value, ferr = row.querySelector('.lt-ferr').value.trim();
    return [...row.querySelectorAll('.lt-trab input:checked')].map((i) => {
      let ex = {}; try { ex = row.dataset.extra ? JSON.parse(row.dataset.extra) : {}; } catch (e) { ex = {}; }
      const o = { ...ex, t: i.value, h, g: row.dataset.g, dias, hd, pausa };
      if (un && ch !== '') o.ch = N(ch);
      if (grupo) o.grupo = grupo;
      if (ferr) o.ferr = ferr;
      return o;
    });
  }
  AGDR.lerTrab = lerTrab;
  // mudar as datas do registo atualiza os dias das linhas que ainda não foram mexidas
  document.addEventListener('change', (e) => {
    if (!e.target.closest || !e.target.closest('#fatv') || !/^(data|data_fim|hora_ini|hora_fim)$/.test(e.target.name)) return;
    const box = document.getElementById('ltrab'); if (!box) return;
    const d = diasDoForm(box); box.querySelectorAll('.lt').forEach((r) => { const i = r.querySelector('.lt-dias'); if (!i.dataset.mexido && N(i.value) !== d) { if (/^hora/.test(e.target.name) && N(i.value) !== N(box._dias)) return; i.value = d; resumo(r); } }); box._dias = d;
  });
  document.addEventListener('input', (e) => { if (e.target.classList && e.target.classList.contains('lt-dias')) e.target.dataset.mexido = '1'; });
  // mudar a hora de início ou de fim atualiza as horas por dia das linhas que tinham as do horário anterior
  document.addEventListener('focusin', (e) => { const t = e.target; if (t.closest && t.closest('#fatv') && /^hora_(ini|fim)$/.test(t.name || '')) { const b = document.getElementById('ltrab'); if (b && !b._hor) b._hor = horasDoForm(b); } });
  (AGDR.guardaHorario = AGDR.guardaHorario || []).push(() => { const b = document.getElementById('ltrab'); if (b) { if (!b._hor) b._hor = horasDoForm(b); b._dias = diasDoForm(b); } });
  // horas de cada trabalhador no separador «Mão de obra» (o separador «Equipamentos» usa-as quando se escolhe quem conduz)
  AGDR.horasMao = (t) => { const b = document.getElementById('ltrab'); if (!b || !t) return null; const xs = [...b.querySelectorAll('.lt')].flatMap(lerTrab).filter((l) => l.t === t); return xs.length ? Math.round(xs.reduce((s, l) => s + N(l.h), 0) * 100) / 100 : null; };
  const aoMudarHora = (e) => {
    const t = e.target; if (!t.closest || !t.closest('#fatv') || !/^hora_(ini|fim)$/.test(t.name || '')) return; const box = document.getElementById('ltrab'); if (!box) return;
    const a = box._hor, d = horasDoForm(box); box._hor = d; if (!a || (a.hd === d.hd && a.dur === d.dur)) return;
    box.querySelectorAll('.lt').forEach((r) => { const i = r.querySelector('.lt-hd'), p = r.querySelector('.lt-pausa'), v = N(i.value); if (v !== a.hd && v !== a.dur) return; i.value = d.hd; if (N(p.value) === a.pausa) p.value = d.pausa; resumo(r); });
  };
  document.addEventListener('change', aoMudarHora);

  // Antes de gravar: avisar se um trabalhador fica com mais horas num dia do que o horário permite (sobreposição de tarefas).
  const antes = AG.antesGravarAtv;
  AG.antesGravarAtv = async (o) => {
    if (antes) await antes(o);
    // o horário próprio de uma linha (importado) deixa de valer quando muda o horário do registo ou as horas dessa linha
    const v = o.id && ST.data.atv.get(o.id);
    if (v) { const muda = ['data', 'data_fim', 'hora_ini', 'hora_fim'].some((k) => String(v[k] || '') !== String(o[k] || '')); [['trab', 't'], ['maq', 'm']].forEach(([k, c]) => (o[k] || []).forEach((l) => { if (l.ini == null && l.dia_fim == null) return; if (muda || !(v[k] || []).some((x) => x[c] === l[c] && x.ini === l.ini && Math.abs(N(x.h) - N(l.h)) < 0.005)) ['ini', 'fim', 'dia', 'dia_fim'].forEach((z) => delete l[z]); })); }
    if (cfg().mo_sobrepor === 'Não verificar' || !o.data || !(o.trab || []).length) return;
    if (AG.eRepetido && AG.eRepetido('atv', o)) return; // vai ser perguntado se é o mesmo registo: não se pergunta duas vezes
    const lim = horasDia() - pausaDia();
    if (!(lim > 0)) return;
    const nomes = {}; L('trab').forEach((t) => { nomes[t.id] = t.nome; });
    const outros = L('atv').filter((a) => a.id !== o.id && a.data === o.data);
    const exced = [];
    (o.trab || []).forEach((l) => {
      const dias = N(l.dias) || 1, hoje = N(l.h) / dias;
      const ja = outros.reduce((t, a) => t + (a.trab || []).filter((x) => x.t === l.t).reduce((u, x) => u + N(x.h) / (N(x.dias) || 1), 0), 0);
      if (ja > 0 && ja + hoje > lim + 0.01) exced.push((nomes[l.t] || 'Trabalhador') + ' (' + fmt1.format(ja + hoje) + ' h)');
    });
    if (exced.length && AGDR.confirmar && !(await AGDR.confirmar('Horas sobrepostas', 'Neste dia já há outros registos com estes trabalhadores e o total passa das ' + fmt1.format(lim) + ' h de trabalho: ' + exced.join(', ') + '. Guardar mesmo assim?'))) { const e = new Error('cancelado'); e.cancelado = true; throw e; }
  };

  // ---------- Definições › Mão de obra (separadores) ----------
  const ABAS = [['trab', 'Trabalhadores'], ['oper', 'Operações'], ['justif', 'Justificações'], ['equip', 'Equipamentos'], ['colh', 'Colheita'], ['cfg', 'Configurações']];
  let aba = 'trab';
  const base = RENDER.recursos;
  const horasT = (t) => L('atv').reduce((s, a) => s + (a.trab || []).filter((l) => l.t === t.id).reduce((u, l) => u + N(l.h), 0), 0);
  // valores com IVA; o custo de cada trabalhador é o das linhas dos registos, não as horas vezes o custo da ficha de hoje
  const ivaH = (v) => AGDR.vIva(v, C.comIva(v, C.taxaIva('iva_mo', cfg())));
  const custoT = (t) => { const ix = C.index(AG.S()), c = cfg(), g = { s: 0, c: 0 }; L('atv').forEach((a) => (a.trab || []).forEach((l) => { if (l.t !== t.id) return; const v = C.valTrab(l, a, ix, c); g.s += v; g.c += C.comIva(v, C.ivaTrabL(l, c)); })); return AGDR.vIva(g.s, g.c, eur); };
  const usadas = (m) => N(m.horas_base) + L('atv').reduce((t, a) => t + (a.maq || []).filter((l) => l.m === m.id).reduce((u, l) => u + N(l.h), 0), 0);
  const cor = (o) => (o.cor ? '<span class="lt-cor" style="background:' + esc(o.cor) + '"></span>' : '');
  const vis = (o) => (visivel(o) ? 'Sim' : '<span class="mut">Não</span>');
  RENDER.recursos = () => {
    const r = base ? base() : { t: 'Equipa e máquinas', h: '' };
    const tg = AG.tabelaGen;
    const barra = '<div class="seg mo-abas" role="tablist">' + ABAS.map(([k, t]) => '<button type="button" role="tab" data-act="mo-aba" data-aba="' + k + '" class="' + (k === aba ? 'on' : '') + '" aria-selected="' + (k === aba) + '">' + t + '</button>').join('') + '</div>';
    let h = '', ctl = '';
    if (aba === 'trab') {
      ctl = '<button class="b p" data-act="new" data-col="trab">+ Trabalhador</button>';
      const gs = grupos();
      h = '<div class="card"><h2>Trabalhadores</h2>' + tg('trab', L('trab').sort((a, b) => String(a.nome).localeCompare(String(b.nome))), [[(o) => esc(o.num || ''), 'N.º'], [(o) => cor(o) + esc(o.nome), 'Nome'], [(o) => esc(o.grupo || ''), 'Grupo'], ['funcao', 'Função'], ['tipo', 'Vínculo'], [(o) => esc(o.num_aplicador || ''), 'Cód. aplicador'], [(o) => (o.custo_hora !== '' && o.custo_hora != null ? ivaH(N(o.custo_hora)) : 'pré-definido'), '€/h', 1], [(o) => fmt1.format(horasT(o)), 'Horas registadas', 1], [custoT, 'Custo', 1], [vis, 'Visível']]) + '</div>'
        + '<div class="card"><h2>Grupos de trabalhadores</h2>' + (gs.length ? '<div class="scroll"><table><thead><tr><th>Grupo</th><th>Trabalhadores</th></tr></thead><tbody>' + gs.map((g) => '<tr><td>' + esc(g) + '</td><td>' + esc(L('trab').filter((t) => t.grupo === g).map((t) => t.nome).join(', ')) + '</td></tr>').join('') + '</tbody></table></div>' : '<p class="mut">Ainda não há grupos. Escreva o grupo na ficha de cada trabalhador (ex.: «Equipa da poda»); nos registos, escolher o grupo marca logo todos os trabalhadores dele.</p>') + '</div>';
    } else if (aba === 'oper') {
      ctl = '<button class="b p" data-act="new" data-col="oper">+ Operação</button>';
      h = '<div class="card"><h2>Operações</h2><p class="mut">As operações aparecem na lista «Operação» dos registos, além das habituais de cada tipo.</p>' + (L('oper').length ? tg('oper', L('oper').sort((a, b) => String(a.nome).localeCompare(String(b.nome))), [[(o) => cor(o) + esc(o.nome), 'Nome'], ['tipo', 'Tipo de operação'], [(o) => (o.custo_hora !== '' && o.custo_hora != null ? ivaH(N(o.custo_hora)) : '—'), '€/h', 1], [vis, 'Visível']]) : '<p class="mut">Sem operações próprias.</p>') + '</div>';
    } else if (aba === 'justif') {
      ctl = '<button class="b p" data-act="new" data-col="justif">+ Justificação</button>';
      h = '<div class="card"><h2>Justificações (motivos de pausa e de falta)</h2>' + (L('justif').length ? tg('justif', L('justif').sort((a, b) => String(a.nome).localeCompare(String(b.nome))), [['nome', 'Motivo'], ['tipo', 'Tipo'], ['remunerada', 'Remunerada']]) : '<p class="mut">Sem justificações. Ex.: «Almoço» (pausa), «Chuva» (falta), «Consulta médica» (falta).</p>') + '</div>';
    } else if (aba === 'equip') {
      ctl = '<button class="b p" data-act="new" data-col="maq">+ Máquina ou alfaia</button>';
      const tab = (filtro, tit) => { const ms = L('maq').filter(filtro).sort((a, b) => String(a.nome).localeCompare(String(b.nome))); return '<div class="card"><h2>' + tit + '</h2>' + (ms.length ? tg('maq', ms, [[(o) => cor(o) + esc(o.nome), 'Nome'], ['tipo', 'Tipo'], [(o) => esc([o.fabricante, o.modelo].filter(Boolean).join(' ')), 'Fabricante e modelo'], [(o) => (N(o.largura) ? fmt1.format(N(o.largura)) + ' m' : ''), 'Largura', 1], [(o) => { const ch = C.custoHoraMaq(o); return AGDR.vIva ? AGDR.vIva(ch, C.comIva(ch, o.iva !== undefined && o.iva !== '' ? o.iva : C.taxaIva('iva_maq', cfg()))) : eur2(ch); }, '€/h', 1], [(o) => fmt1.format(usadas(o)), 'Horas', 1], [(o) => (N(o.manut_cada_h) ? AG.fmt0.format(N(o.ultima_manut_h) + N(o.manut_cada_h)) + ' h' : '—'), 'Próx. manutenção', 1], [(o) => (o.alugado === 'Sim' ? 'Sim' : 'Não'), 'Alugado'], [vis, 'Visível']], (o) => (N(o.manut_cada_h) ? '<button class="b s" data-act="manut" data-id="' + esc(o.id) + '">Manutenção feita</button>' : '')) : '<p class="mut">Nada registado.</p>') + '</div>'; };
      h = tab((m) => !(AGDR.eAlfaia ? AGDR.eAlfaia(m) : m.tipo === 'Alfaia'), 'Maquinaria') + tab((m) => (AGDR.eAlfaia ? AGDR.eAlfaia(m) : m.tipo === 'Alfaia'), 'Alfaias');
    } else if (aba === 'colh') {
      ctl = '<button class="b p" data-act="new" data-col="embal">+ Tipo de embalagem</button>';
      h = '<div class="card"><h2>Tipos de embalagem</h2><p class="mut">Aparecem nos registos de colheita; a capacidade ajuda a calcular os quilos a partir do número de embalagens.</p>' + (L('embal').length ? tg('embal', L('embal').sort((a, b) => N(a.ordem) - N(b.ordem) || String(a.nome).localeCompare(String(b.nome))), [['nome', 'Nome'], [(o) => (N(o.capacidade) ? fmt1.format(N(o.capacidade)) + ' kg' : ''), 'Capacidade', 1], [(o) => (N(o.tara) ? fmt1.format(N(o.tara)) + ' kg' : ''), 'Tara', 1], [(o) => esc(o.ordem == null ? '' : o.ordem), 'Ordenação', 1], [vis, 'Visível']]) : '<p class="mut">Sem tipos de embalagem. Ex.: «Caixa plástica 20 kg», «Palox 300 kg».</p>') + '</div>';
    } else {
      const c = cfg();
      const sel = (k, ops, v) => '<select name="' + k + '">' + ops.map((x) => '<option' + (String(v) === x ? ' selected' : '') + '>' + esc(x) + '</option>').join('') + '</select>';
      h = '<div class="card"><h2>Configurações da mão de obra</h2><form id="fmocfg" class="mo-cfg">'
        + '<label>Custo por hora pré-definido (€)<input name="custo_hora" type="number" step="any" min="0" value="' + esc(c.custo_hora) + '"></label>'
        + '<label>Horas de trabalho por dia<input name="mo_horas_dia" type="number" step="any" min="0" value="' + esc(horasDia()) + '"></label>'
        + '<label>Pausa por dia (h)<input name="mo_pausa_h" type="number" step="any" min="0" value="' + esc(pausaDia()) + '"></label>'
        + '<label>Início da pausa (dá as horas do intervalo no registo de tempos)<input name="mo_pausa_ini" type="time" value="' + esc(c.mo_pausa_ini || '') + '"></label>'
        + '<label>Hora de início pré-definida<input name="mo_hora_ini" type="time" value="' + esc(c.mo_hora_ini || '08:00') + '"></label>'
        + '<label>Hora de fim pré-definida<input name="mo_hora_fim" type="time" value="' + esc(c.mo_hora_fim || '17:00') + '"></label>'
        + '<label>Extra ao sábado (%)<input name="mo_extra_sab" type="number" step="any" min="0" value="' + esc(c.mo_extra_sab || 0) + '"></label>'
        + '<label>Extra ao domingo e feriados (%)<input name="mo_extra_dom" type="number" step="any" min="0" value="' + esc(c.mo_extra_dom || 0) + '"></label>'
        + '<label>Banco de horas' + sel('mo_banco', ['Não', 'Sim'], c.mo_banco || 'Não') + '</label>'
        + '<label>Verificar horas sobrepostas do mesmo trabalhador' + sel('mo_sobrepor', ['Avisar', 'Não verificar'], c.mo_sobrepor || 'Avisar') + '</label>'
        + '<label class="full">Feriados (datas AAAA-MM-DD separadas por vírgulas)<input name="mo_feriados" value="' + esc(c.mo_feriados || '') + '" placeholder="2026-12-25, 2027-01-01"></label>'
        + '<div class="full"><button class="b p" type="submit">Guardar configurações</button></div></form></div>';
    }
    return { t: 'Mão de obra', s: 'Trabalhadores, operações, equipamentos e regras usadas nos registos', ctl, h: barra + h };
  };
  AG.ACTS['mo-aba'] = (b) => { aba = b.dataset.aba; AG.render(); };
  AG.ON.submit.fmocfg = async (f) => {
    const g = ST.data.cfg.get('geral') || {}; const o = { ...g, id: 'geral' };
    f.querySelectorAll('[name]').forEach((e) => { o[e.name] = e.type === 'number' ? (e.value === '' ? '' : Number(e.value)) : e.value.trim(); });
    if (AG.antesGravarPreco && (await AG.antesGravarPreco('cfg', o)) === false) return;
    await AG.gravar('cfg', o); AG.toast('Configurações da mão de obra guardadas.');
  };
  // operações próprias na lista «Operação» dos registos; embalagens na colheita
  new MutationObserver(() => {
    const dl = document.getElementById('ops');
    if (dl && !dl.dataset.mo) { dl.dataset.mo = '1'; const ja = new Set([...dl.options].map((o) => o.value)); L('oper').filter(visivel).forEach((o) => { if (!ja.has(o.nome)) dl.insertAdjacentHTML('beforeend', '<option value="' + esc(o.nome) + '">'); }); }
    const fm = document.getElementById('fatv'), e = fm && fm.querySelector('[name="emb_tipo"]');
    // registo novo: horas de início e de fim pré-definidas
    if (fm && !fm.dataset.moh && !(AG.edit && AG.edit.id)) {
      fm.dataset.moh = '1';
      [['hora_ini', cfg().mo_hora_ini || '08:00'], ['hora_fim', cfg().mo_hora_fim || '17:00']].forEach(([n, v]) => { const i = fm.querySelector('[name="' + n + '"]'); const lb = i && i.closest('label'); if (i && !i.value && !(lb && lb.hidden)) i.value = v; });
    }
    if (e && !e.dataset.mo && L('embal').length) {
      e.dataset.mo = '1';
      const ops = L('embal').filter(visivel).sort((a, b) => N(a.ordem) - N(b.ordem));
      if (e.tagName === 'SELECT') { const ja = new Set([...e.options].map((o) => o.value)); const nv = e.querySelector('option[value="__novo__"]'); ops.forEach((o) => { if (ja.has(o.nome)) return; const x = document.createElement('option'); x.textContent = o.nome; if (nv) e.insertBefore(x, nv); else e.appendChild(x); }); }
      else { e.setAttribute('list', 'dl-embal'); e.insertAdjacentHTML('afterend', '<datalist id="dl-embal">' + ops.map((o) => '<option value="' + esc(o.nome) + '">').join('') + '</datalist>'); }
      e.addEventListener('change', () => { const o = ops.find((x) => x.nome === e.value); const p = fm.querySelector('[name="peso_emb"]'); if (o && p && !p.value && N(o.capacidade)) { p.value = N(o.capacidade); p.dispatchEvent(new Event('input', { bubbles: true })); } });
    }
  }).observe(document.getElementById('dlg') || document.body, { childList: true, subtree: true });
})();

// ---------- Mão de obra › Horas de trabalho (painel, histórico de tarefas e dias de trabalho) ----------
(() => {
  'use strict';
  const AG = window.AG, AGDR = window.AGDR || {}; if (!AG || typeof C === 'undefined') return;
  const { esc, L, N, RENDER, ST } = AG;
  const cfg = () => AG.cfg();
  const hm = (h) => { const t = Math.round(N(h) * 60), s = t < 0 ? '-' : ''; const a = Math.abs(t); return s + String(Math.floor(a / 60)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + 'h' + String(a % 60).padStart(2, '0'); };
  const horasDia = () => (cfg().mo_horas_dia !== undefined && cfg().mo_horas_dia !== '' ? N(cfg().mo_horas_dia) : 8);
  const feriados = () => String(cfg().mo_feriados || '').split(/[,;\s]+/).filter(Boolean);
  const tipoDia = (d) => { if (feriados().includes(d)) return 'Feriado'; const w = new Date(d + 'T12:00:00').getDay(); return w === 0 ? 'Domingo' : w === 6 ? 'Sábado' : 'Dia útil'; };
  const addD = (d, n) => C.addDays(d, n);
  if (window.AGF && AGF.DIM && !AGF.DIM.grupotrab) AGF.DIM.grupotrab = { t: 'Grupo de trabalhadores', de: (o) => [...new Set((o.trab || []).map((l) => (ST.data.trab.get(l.t) || {}).grupo || l.grupo).filter(Boolean))] };
  const DIMS = ['parcela', 'sub', 'zona', 'cultura', 'trab', 'grupotrab', 'operacao', 'maquina'];
  const MO = { aba: 'trab', hist: 'tarefas', todos: false };

  // Uma linha por trabalhador em cada registo; as horas repartem-se pelas subparcelas pela área (ou em partes iguais sem área).
  function linhas() {
    const y = AG.campanhaAtual(), c = cfg(), ix = C.index(AG.S());
    let atvs = L('atv').filter((a) => (a.trab || []).length && C.inCamp(a.data, y, c));
    if (window.AGF) atvs = AGF.aplicar('mo', atvs, DIMS);
    const out = [];
    atvs.forEach((a) => {
            const hMaq = (a.maq || []).reduce((t, l) => t + N(l.h), 0);
      const maqs = (a.maq || []).map((l) => (ix.maq[l.m] || {}).nome).filter(Boolean);
      const area = N(a.area_trab) || C.areaSubs(a.subs || [], ix);
      (a.trab || []).forEach((l) => {
        const w = ix.trab[l.t] || {};
        const porSub = C.pesos((l.subs || []).length ? l.subs : a.subs || [], ix).map(([s, w2]) => [s, N(l.h) * w2]); // a linha pode ser só de algumas subparcelas
        out.push({ a, l, w, h: N(l.h), dias: N(l.dias) || 1, pausa: N(l.pausa) * (N(l.dias) || 1), porSub, hMaq, maqs, area: area / Math.max(1, (a.trab || []).length) });
      });
    });
    return out.sort((x, y2) => String(y2.a.data).localeCompare(String(x.a.data)));
  }

  function painel(ls) {
    const grupos = {
      trab: ['Trabalhadores', 'chapeu', (x) => [[x.w.nome || '?', x.h]]],
      sub: ['Subparcelas', 'parcela', (x) => (x.porSub.length ? x.porSub.map(([s, h]) => [(ST.data.sub.get(s) || {}).nome || '?', h]) : [['Não alocado a subparcelas', x.h]])],
      oper: ['Operações', 'operacao', (x) => [[x.a.operacao || 'Não definido', x.h]]],
      equip: ['Equipamentos', 'tanque', (x) => (x.maqs.length ? x.maqs.map((m) => [m, x.h / x.maqs.length]) : [])],
    };
    const soma = (k) => { const m = {}; ls.forEach((x) => grupos[k][2](x).forEach(([n, h]) => { m[n] = (m[n] || 0) + h; })); return Object.entries(m).sort((a, b) => b[1] - a[1]); };
    const S = Object.fromEntries(Object.keys(grupos).map((k) => [k, soma(k)]));
    const tot = ls.reduce((t, x) => t + x.h, 0);
    const it = S[MO.aba] || [];
    const mostra = MO.todos ? it : it.slice(0, 5);
    const barra = '<div class="mo-tabs" role="tablist">' + Object.entries(grupos).map(([k, g]) => '<button type="button" role="tab" data-act="mo-pa" data-v="' + k + '" class="' + (k === MO.aba ? 'on' : '') + '">' + (AGDR.ICON ? AGDR.ICON(g[1], 30) : '') + '<span>' + g[0] + '</span><b>' + S[k].length + '</b></button>').join('') + '</div>';
    const lista = it.length ? mostra.map(([n, h]) => '<div class="mo-it"><div class="row" style="justify-content:space-between"><b>' + esc(n) + '</b><span>' + hm(h) + ' <small class="mut">' + (tot ? Math.round(h / tot * 100) : 0) + '%</small></span></div><div class="mo-bar"><i style="width:' + (it[0][1] ? Math.max(2, h / it[0][1] * 100) : 0) + '%"></i></div></div>').join('') + (it.length > 5 ? '<div style="text-align:center;margin-top:8px"><button type="button" class="b s" data-act="mo-todos">' + (MO.todos ? 'Mostrar menos' : 'Mostrar todos') + '</button></div>' : '') : '<p class="mut">Sem horas registadas neste período.</p>';
    const media = it.length ? tot / it.length : 0;
    return '<section class="card mo-painel"><h2>Horas de trabalho</h2>' + barra + '<div class="mo-lista">' + lista + '</div><div class="mo-tot"><div><span class="mut">Valor médio</span><b>' + hm(media) + '</b></div><div><span class="mut">Total</span><b class="pos">' + hm(tot) + '</b></div></div></section>';
  }

  const ac = (a) => '<td class="ac"><div class="kebab"><button class="b s ic" data-act="atv-menu" data-id="' + esc(a.id) + '" aria-label="Opções do registo" aria-haspopup="menu">⋮</button><div class="dropmenu" hidden role="menu"><button data-act="edit-atv" data-id="' + esc(a.id) + '">Editar</button><button data-act="dup-atv" data-id="' + esc(a.id) + '">Duplicar</button><button data-act="atv-rel" data-id="' + esc(a.id) + '">Relatório deste registo (PDF)</button></div></div><button class="b s bdet" data-act="edit-atv" data-id="' + esc(a.id) + '">Detalhes ›</button></td>';
  // um trabalho feito por várias pessoas é um só registo: uma linha, com as horas de cada uma
  function tarefas(ls) {
    if (!ls.length) return '<p class="mut">Não existem registos a apresentar. Faça registos em Atividades de Campo (separador Mão de obra).</p>';
    const um = new Map(), G = new Map(); ls.forEach((x) => { if (!um.has(x.a.id)) { um.set(x.a.id, x); G.set(x.a.id, []); } G.get(x.a.id).push(x); });
    const junta = (g) => { const s = new Map(); g.forEach((x) => x.porSub.forEach(([k, h]) => s.set(k, N(s.get(k)) + h))); return { ...g[0], g, h: g.reduce((t, x) => t + x.h, 0), pausa: g.reduce((t, x) => t + x.pausa, 0), area: g.reduce((t, x) => t + x.area, 0), porSub: [...s] }; }, rs = [...G.values()].map(junta);
    const quem = (x) => x.g.map((y) => '<div>' + esc(y.w.nome || '?') + (x.g.length > 1 ? ' <span class="mut">' + hm(y.h) + '</span>' : '') + (y.l.grupo || y.w.grupo ? ' <span class="mut" style="font-size:12px">' + esc(y.l.grupo || y.w.grupo) + '</span>' : '') + '</div>').join('');
    const tH = ls.reduce((t, x) => t + x.h, 0), tM = [...um.values()].reduce((t, x) => t + x.hMaq, 0);
    const tA = [...um.values()].reduce((t, x) => t + x.area * (x.a.trab || []).length, 0);
    const nT = new Set(ls.map((x) => x.l.t)).size, nO = new Set(ls.map((x) => x.a.operacao || '')).size, nM = new Set(ls.flatMap((x) => x.maqs)).size;
    return '<div class="scroll"><table class="stack" data-lz="mo-tarefas"><thead><tr><th style="width:1%"></th><th>Início e fim</th><th class="n">Duração<br><small>Trabalhadores | Maquinaria</small></th><th>Trabalhadores</th><th>Operação</th><th>Subparcelas (horas)</th><th>Maquinaria<br><small>Área trabalhada</small></th><th class="mo-at">Atualizado em</th></tr></thead><tbody>'
      + '<tr class="tot"><td></td><td></td><td class="n">' + hm(tH) + ' | ' + hm(tM) + '</td><td>' + C.nq(nT, 'trabalhador', 'trabalhadores') + '</td><td>' + C.nq(nO, 'operação', 'operações') + '</td><td></td><td>' + nM + '<div>' + AG.fmt2.format(tA) + ' ha</div></td><td class="mo-at"></td></tr>'
      + AGDR.linhasLz('mo-tarefas', rs, (x) => '<tr class="reg-l" data-id="' + esc(x.a.id) + '">' + ac(x.a) + '<td class="d">' + AG.quando(x.a) + (x.dias > 1 ? '<div class="mut" style="font-size:12px">' + x.dias + ' dias</div>' : '') + '</td><td class="n">' + hm(x.h) + (x.hMaq ? ' | ' + hm(x.hMaq) : '') + (x.pausa ? '<div class="mut" style="font-size:12px">pausa ' + hm(x.pausa) + '</div>' : '') + '</td><td>' + quem(x) + '</td><td>' + esc(x.a.operacao || 'Não definido') + (x.a.notas ? '<div class="mut mo-nt">' + esc(x.a.notas) + '</div>' : '') + '</td><td>' + (x.porSub.length ? x.porSub.map(([s, h]) => '<span class="tag">' + esc((ST.data.sub.get(s) || {}).nome || '?') + ' (' + hm(h) + ')</span>').join('') + '<div class="mut" style="font-size:12px">Divisão por área</div>' : '<span class="mut">Não alocado</span>') + '</td><td>' + esc(x.maqs.join(', ') || '-') + '<div class="mut" style="font-size:12px">' + AG.fmt2.format(x.area) + ' ha</div></td><td class="mut mo-at" style="font-size:12px">' + (x.a.por ? '<b>' + esc(x.a.por) + '</b><br>' : '') + esc(AG.dataHora(x.a.atualizado)) + '</td></tr>')
      + '</tbody></table></div>';
  }

  // Dias de trabalho: um dia por trabalhador, com pausa, faltas, horas extra, fim de semana e banco de horas.
  function dias(ls) {
    const hd = horasDia(), banco = cfg().mo_banco === 'Sim';
    const m = {};
    ls.forEach((x) => { const n = x.dias; for (let i = 0; i < n; i++) { const d = addD(x.a.data, i), k = d + '|' + x.l.t; const o = m[k] || (m[k] = { d, t: x.l.t, nome: x.w.nome || '?', ops: new Set(), h: 0, p: 0, f: 0 }); o.h += x.h / n; o.p += x.pausa / n; o.ops.add(x.a.operacao || 'Não definido'); } });
    const jf = new Set(L('justif').filter((j) => j.tipo === 'Falta').map((j) => j.nome));
    L('presenca').forEach((p) => { if (!p.trab || !p.data || !jf.has(p.justificacao)) return; const k = p.data + '|' + p.trab; const o = m[k] || (m[k] = { d: p.data, t: p.trab, nome: (ST.data.trab.get(p.trab) || {}).nome || '?', ops: new Set(), h: 0, p: 0, f: 0 }); o.f += Math.max(0, hd - o.h); o.just = p.justificacao; });
    const rows = Object.values(m).sort((a, b) => String(b.d || '').localeCompare(String(a.d || '')) || String(a.nome || '').localeCompare(String(b.nome || '')));
    if (!rows.length) return '<p class="mut">Não existem registos a apresentar.</p>';
    const calc = (r) => { const td = tipoDia(r.d), util = td === 'Dia útil'; return { td, extra: util ? Math.max(0, r.h - hd) : 0, fds: util ? 0 : r.h, banco: banco && util ? r.h + r.f - hd : null }; };
    const T = rows.reduce((t, r) => { const c = calc(r); t.h += r.h; t.p += r.p; t.f += r.f; t.e += c.extra; t.s += c.fds; t.b += c.banco || 0; return t; }, { h: 0, p: 0, f: 0, e: 0, s: 0, b: 0 });
    return '<div class="scroll"><table class="stack" data-lz="mo-dias"><thead><tr><th>Data</th><th>Trabalhador</th><th>Operações</th><th class="n">Duração</th><th class="n">Pausa</th><th class="n">Horas de trabalho</th><th class="n">Falta</th><th class="n">Horas extra</th><th class="n">Fim de semana / feriado</th><th class="n">Banco de horas</th></tr></thead><tbody>'
      + '<tr class="tot"><td>' + C.nq(rows.length, 'dia', 'dias') + '</td><td>' + C.nq(new Set(rows.map((r) => r.t)).size, 'trabalhador', 'trabalhadores') + '</td><td></td><td class="n">' + hm(T.h + T.p) + '</td><td class="n">' + hm(T.p) + '</td><td class="n">' + hm(T.h) + '</td><td class="n">' + hm(T.f) + '</td><td class="n">' + hm(T.e) + '</td><td class="n">' + hm(T.s) + '</td><td class="n">' + (banco ? hm(T.b) : '-') + '</td><td></td></tr>'
      + AGDR.linhasLz('mo-dias', rows, (r) => { const c = calc(r); return '<tr><td class="d"><b>' + esc(INTL.data(String(r.d))) + '</b><div class="mut" style="font-size:12px">' + c.td + '</div></td><td>' + esc(r.nome) + '</td><td>' + esc([...r.ops].join(', ') || r.just || '') + '</td><td class="n">' + hm(r.h + r.p) + '</td><td class="n">' + hm(r.p) + '</td><td class="n">' + hm(r.h) + '</td><td class="n">' + (r.f ? hm(r.f) + '<div class="mut" style="font-size:12px">' + esc(r.just || '') + '</div>' : hm(0)) + '</td><td class="n">' + hm(c.extra) + '</td><td class="n">' + (c.fds ? hm(c.fds) : '-') + '</td><td class="n ' + (c.banco < 0 ? 'neg' : '') + '">' + (c.banco == null ? '-' : hm(c.banco)) + '</td></tr>'; })
      + '</tbody></table></div>' + '<p class="mut" style="font-size:12px">Horas de trabalho por dia: ' + hd + ' h (Definições › Mão de obra › Configurações). Horas extra: acima disso nos dias úteis. Fim de semana e feriados contam à parte. Banco de horas: ' + (banco ? 'horas trabalhadas menos as ' + hd + ' h de cada dia útil.' : 'desligado (pode ligá-lo nas Configurações).') + ' Falta: dia com uma justificação do tipo «Falta». O que o operador regista conta logo, sem validação.</p>';
  }

  const base = RENDER.maodeobra;
  RENDER.maodeobra = () => {
    const r = base ? base() : { t: 'Mão de obra', h: '' };
    let todas = L('atv').filter((a) => (a.trab || []).length && C.inCamp(a.data, AG.campanhaAtual(), cfg()));
    const ls = linhas();
    const fb = window.AGF ? AGF.barra('mo', todas, DIMS, { ph: 'Procurar trabalhador, operação, subparcela, máquina…' }) : '';
    const hist = '<section class="card"><h2>Horas de trabalho › Histórico</h2>' + fb + '<div class="seg mo-hist" role="tablist" style="margin:10px 0"><button type="button" data-act="mo-hist" data-v="tarefas" class="' + (MO.hist === 'tarefas' ? 'on' : '') + '">Tarefas</button><button type="button" data-act="mo-hist" data-v="dias" class="' + (MO.hist === 'dias' ? 'on' : '') + '">Dias de trabalho</button></div>' + (MO.hist === 'dias' ? dias(ls) : tarefas(ls)) + '</section>';
    // o trabalho regista-se como no caderno de campo (um registo com a equipa e as horas); sem presenças nem validação
    const tipos = Object.entries(C.TIPOS).filter(([k]) => !['contador', 'analise', 'plano_fert', 'tanque'].includes(k));
    const ctl = '<button class="b" data-act="fh-abrir" title="Folha para escrever à mão as horas de cada trabalhador em cada dia">' + (AGDR.ICON ? AGDR.ICON('relatorios', 18) : '') + '<span>Folha de horas em branco</span></button> <div class="novo"><button class="b p" data-ui="novotrab">' + (AGDR.ICON ? AGDR.ICON('mais', 18) : '') + '<span>Novo registo de trabalho</span></button><div class="dropmenu" id="menutrab" hidden><div class="t">Que trabalho foi feito?</div>' + tipos.map(([k, t]) => '<button data-act="mo-novo" data-tipo="' + k + '">' + (AGDR.ICON ? AGDR.ICON(AGDR.TIPO_ICON && AGDR.TIPO_ICON[k] || k, 20) : '') + '<span>' + esc(t) + '</span></button>').join('') + '</div></div>';
    const temp = tempor(todas);
    return { ...r, t: 'Mão de obra', ctl, s: 'Trabalho registado por trabalhador, subparcela, operação e equipamento · ' + C.label(AG.campanhaAtual()), h: painel(ls) + temp + hist };
  };
  // Folha de horas em branco (PDF): trabalhadores nas linhas, dias nas colunas, com o cabeçalho e o rodapé dos relatórios
  const DIAS_S = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];
  AG.ACTS['fh-abrir'] = () => {
    let d = document.getElementById('dlg-fh'); if (!d) { document.body.insertAdjacentHTML('beforeend', '<dialog id="dlg-fh" class="dlg2"></dialog>'); d = document.getElementById('dlg-fh'); }
    const ts = AG.usaveis('trab');
    const mes = AG.hoje().slice(0, 7);
    d.innerHTML = '<form method="dialog" id="ffh"><header><h2>Folha de horas em branco</h2><button type="button" class="b x" data-fh="x" aria-label="Fechar">×</button></header><div class="body grid2">'
      + '<label>Mês<input type="month" name="mes" value="' + mes + '" required></label><label>Linhas em branco a mais<input type="number" name="extra" min="0" max="30" value="' + (ts.length ? 3 : 10) + '"></label>'
      + '<div class="full"><span class="lbl2">Trabalhadores</span><div class="chips">' + ts.map((t) => '<label class="chip on"><input type="checkbox" name="t" value="' + esc(t.id) + '" checked hidden>' + esc(t.nome) + '</label>').join('') + (ts.length ? '' : '<span class="mut">Sem trabalhadores registados: a folha sai só com linhas em branco.</span>') + '</div></div>'
      + '<label class="full"><input type="checkbox" class="tog" name="fds" checked> Sombrear sábados e domingos</label></div><footer><button type="button" class="b" data-fh="x">Cancelar</button><button type="submit" class="b p">Gerar PDF</button></footer></form>';
    d.showModal();
  };
  document.addEventListener('click', (e) => { if (e.target.closest && e.target.closest('[data-fh="x"]')) document.getElementById('dlg-fh').close(); const c = e.target.closest && e.target.closest('#ffh label.chip'); if (c) setTimeout(() => c.classList.toggle('on', c.querySelector('input').checked), 0); });
  AGDR.folhaHoras = (mes, ids, extra, fds) => {
    const [a, m] = mes.split('-').map(Number); const nd = new Date(a, m, 0).getDate();
    const nomes = ids.map((id) => (ST.data.trab.get(id) || {}).nome).filter(Boolean);
    const cols = [{ h: 'Trabalhador', w: 42 }].concat(Array.from({ length: nd }, (_, i) => ({ h: (i + 1) + '\n' + DIAS_S[new Date(a, m - 1, i + 1).getDay()], centro: 1 }))).concat([{ h: 'Total', w: 13, centro: 1 }]);
    const sombra = fds ? Array.from({ length: nd }, (_, i) => i).filter((i) => [0, 6].includes(new Date(a, m - 1, i + 1).getDay())).map((i) => i + 1) : [];
    const rows = nomes.concat(Array.from({ length: Math.max(0, Number(extra) || 0) }, () => '')).map((n) => [n].concat(Array(nd + 1).fill('')));
    const c = cfg(); const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
    return { id: 'folha_horas', titulo: 'Folha de horas', subtitulo: [c.nome_exploracao, MESES[m - 1] + ' de ' + a].filter(Boolean).join(' · '), gerado: new Date().toISOString(), orientacao: 'l', kpis: [], nota: 'Escreva em cada dia as horas trabalhadas (por exemplo 8 ou 7,5) e, se quiser, a operação ou a subparcela. F = falta, Fe = férias, B = baixa.', assinatura: c.responsavel || '',
      secoes: [{ titulo: 'Horas por trabalhador e por dia', cols, rows, grelha: true, alt: 9, sombra }], cab: REL.cab(AG.ST.data.cfg.get('geral') || {}, c, c.nome_exploracao, {}) };
  };
  document.addEventListener('submit', async (e) => {
    if (e.target.id !== 'ffh') return; e.preventDefault(); const f = e.target;
    const ids = [...f.querySelectorAll('[name=t]:checked')].map((i) => i.value);
    try { const rp = AGDR.folhaHoras(f.mes.value, ids, f.extra.value, f.fds.checked); const [J, at] = await AG.libsPdf(rp); const doc = REL.pdf(rp, J, at); await AG.descarregar('folha-de-horas-' + f.mes.value + '.pdf', doc.output('blob')); document.getElementById('dlg-fh').close(); }
    catch (er) { AG.toast('Não foi possível gerar a folha: ' + (er.message || er)); }
  });
  AG.ACTS['mo-pa'] = (b) => { MO.aba = b.dataset.v; MO.todos = false; AG.render(); };
  AG.ACTS['mo-todos'] = () => { MO.todos = !MO.todos; AG.render(); };
  AG.ACTS['mo-hist'] = (b) => { MO.hist = b.dataset.v; AG.render(); };
  // novo registo de trabalho: abre o registo do caderno de campo no separador «Mão de obra»
  AG.ACTS['mo-novo'] = (b) => {
    const m = document.getElementById('menutrab'); if (m) m.hidden = true;
    if (AG.abrirAtv) AG.abrirAtv({ tipo: b.dataset.tipo, data: AG.hoje(), subs: [], prods: [], trab: [], maq: [] });
    setTimeout(() => { const t = document.querySelector('#dlg button[data-act="aba"][data-aba="mao"]'); if (t) t.click(); }, 80);
  };
  // trabalho temporário: serviços de empresas de trabalho temporário (n.º de trabalhadores por dia, horas e custo)
  function tempor(todas) {
    const ett = new Set(L('ent').filter((e) => (AGDR.temFuncao ? AGDR.temFuncao(e, 'Empresa de trabalho temporário') : e.tipo === 'Empresa de trabalho temporário')).map((e) => e.id));
    const xs = L('atv').filter((a) => C.inCamp(a.data, AG.campanhaAtual(), cfg())).flatMap((a) => (a.serv || []).filter((s) => ett.has(s.ent) || /tempor[aá]ri/i.test(s.nome || '')).map((s) => ({ a, s })));
    if (!xs.length) return '';
    const porDia = {}; xs.forEach(({ a, s }) => { const k = a.data + '|' + (s.ent || s.nome); const o = porDia[k] || (porDia[k] = { d: a.data, ent: (ST.data.ent.get(s.ent) || {}).nome || s.nome || '', n: 0, h: 0, c: 0, ops: new Set() }); o.n = Math.max(o.n, N(s.trab) || 1); o.h += (N(s.trab) || 1) * N(s.horas); o.c += C.ivaOn(cfg()) ? C.comIva(s.custo, C.ivaServL(s, cfg())) : N(s.custo); o.ops.add(a.operacao || C.TIPOS[a.tipo] || ''); });
    const rows = Object.values(porDia).sort((a, b) => String(b.d || '').localeCompare(String(a.d || '')));
    const T = rows.reduce((t, r) => ({ n: t.n + r.n, h: t.h + r.h, c: t.c + r.c }), { n: 0, h: 0, c: 0 });
    return '<section class="card"><h2>Trabalho temporário</h2><p class="mut" style="margin-top:0;font-size:13px">Trabalhadores das empresas de trabalho temporário, registados no separador «Serviços» de cada registo (n.º de trabalhadores do dia, horas e preço por hora).</p><div class="scroll"><table class="stack"><thead><tr><th>Data</th><th>Empresa</th><th>Trabalho</th><th class="n">Trabalhadores</th><th class="n">Horas</th><th class="n">Custo</th></tr></thead><tbody>'
      + '<tr class="tot"><td>' + C.nq(rows.length, 'dia', 'dias') + '</td><td></td><td></td><td class="n">' + T.n + '</td><td class="n">' + hm(T.h) + '</td><td class="n">' + AG.eur2(T.c) + '</td></tr>'
      + rows.map((r) => '<tr><td class="d">' + esc(INTL.data(String(r.d))) + '</td><td>' + esc(r.ent) + '</td><td>' + esc([...r.ops].filter(Boolean).join(', ')) + '</td><td class="n">' + r.n + '</td><td class="n">' + hm(r.h) + '</td><td class="n">' + AG.eur2(r.c) + '</td></tr>').join('') + '</tbody></table></div></section>';
  }
})();

// Páginas técnicas (importações e cópias): só o administrador as abre, mesmo escrevendo o endereço.
(() => {
  const AG = window.AG; if (!AG || !window.AGDR) return;
  ['dados', 'importados'].forEach((k) => {
    const f = AG.RENDER[k]; if (!f) return;
    AG.RENDER[k] = (...a) => (AGDR.podeVer(k) ? f(...a) : { t: 'Sem permissão', s: '', h: '<section class="card"><h2>Só para o administrador</h2><p class="mut">Esta página é gerida pelo administrador da exploração.</p></section>' });
  });
})();
