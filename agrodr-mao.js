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
  junta('trab', [['num', 'N.º de trabalhador'], ['grupo', 'Grupo de trabalhadores'], ['cor', 'Cor', 'color'], ['rfid', 'RFID ou código de barras']], 'funcao');
  junta('trab', [['visivel', 'Visível', VIS]]);
  junta('maq', [['fabricante', 'Fabricante'], ['modelo', 'Modelo'], ['matricula', 'Matrícula'], ['largura', 'Largura de trabalho (m)', 'number'], ['alugado', 'Alugado', ['Não', 'Sim']], ['amortizacao', 'Considerar amortização', ['Não', 'Sim']], ['cor', 'Cor', 'color'], ['visivel', 'Visível', VIS]], 'notas');
  SCH.oper = { t: 'Operação', f: [['nome', 'Nome', 'text', 1], ['tipo', 'Tipo de operação', ['Operação geral', 'Colheita', 'Falta', 'Fertilização', 'Fertirrega', 'Controlo biológico', 'Pulverização', 'Rega', 'Poda', 'Manutenção']], ['cor', 'Cor', 'color'], ['custo_hora', 'Custo por hora próprio (€) – vazio: o do trabalhador', 'number'], ['visivel', 'Visível', VIS]] };
  SCH.justif = { t: 'Justificação', f: [['nome', 'Motivo (pausa ou falta)', 'text', 1], ['tipo', 'Tipo', ['Pausa', 'Falta']], ['remunerada', 'Remunerada', ['Sim', 'Não']]] };
  SCH.embal = { t: 'Tipo de embalagem', f: [['nome', 'Nome', 'text', 1], ['capacidade', 'Capacidade (kg)', 'number'], ['tara', 'Tara (kg)', 'number'], ['ordem', 'Ordenação', 'number'], ['visivel', 'Visível', VIS]] };

  const visivel = (o) => o.visivel !== 'Não' && o.ativo !== 'Não';
  const chDe = (t) => (t && t.custo_hora !== '' && t.custo_hora != null ? N(t.custo_hora) : N(cfg().custo_hora));
  const grupos = () => [...new Set(L('trab').map((t) => t.grupo).filter(Boolean))].sort();
  const horasDia = () => (cfg().mo_horas_dia !== undefined && cfg().mo_horas_dia !== '' ? N(cfg().mo_horas_dia) : 8);
  const pausaDia = () => N(cfg().mo_pausa_h);

  // ---------- linhas de equipa no registo ----------
  let seq = 0;
  const diasDoForm = (box) => {
    const fm = box.closest('form'); if (!fm) return 1;
    const a = (fm.querySelector('[name="data"]') || {}).value, b = (fm.querySelector('[name="data_fim"]') || {}).value;
    if (!a || !b || b < a) return 1;
    return Math.round((new Date(b) - new Date(a)) / 864e5) + 1;
  };
  function linhaHtml(g, l) {
    const trs = L('trab').filter((t) => visivel(t) || (l.ts || []).includes(t.id)).sort((a, b) => String(a.nome).localeCompare(String(b.nome)));
    const sel = new Set(l.ts || []);
    const unico = l.ch !== undefined && l.ch !== '' && l.ch != null;
    return '<div class="lt-cab"><b>Mão de obra</b><span class="lt-res mut"></span><button type="button" class="b s lt-rm" data-act="rm-ln" aria-label="Remover linha">Remover</button></div>'
      + '<div class="lt-grid">'
      + '<label>Grupo de trabalhadores<select class="lt-grupo"><option value=""></option>' + grupos().map((x) => '<option' + (l.grupo === x ? ' selected' : '') + '>' + esc(x) + '</option>').join('') + '</select></label>'
      + '<div class="lt-trw"><span class="mut lt-lb">Trabalhadores</span><div class="subsel lt-trab">' + trs.map((t) => '<label><input type="checkbox" value="' + esc(t.id) + '" data-grupo="' + esc(t.grupo || '') + '"' + (sel.has(t.id) ? ' checked' : '') + '>' + esc(t.nome) + '</label>').join('') + '</div></div>'
      + '<label>Dias de trabalho<input type="number" class="lt-dias" min="0" step="any" value="' + esc(l.dias == null ? 1 : l.dias) + '"></label>'
      + '<label>Horas por dia<input type="number" class="lt-hd" min="0" step="any" value="' + esc(l.hd == null ? horasDia() : l.hd) + '"></label>'
      + '<label>Pausa por dia (h)<input type="number" class="lt-pausa" min="0" step="any" value="' + esc(l.pausa == null ? pausaDia() : l.pausa) + '"></label>'
      + '<div class="lt-ch"><span class="mut lt-lb">Custo por hora</span><label class="lt-r"><input type="radio" name="ltch-' + g + '" value="def"' + (unico ? '' : ' checked') + '> Usar definições do trabalhador</label><label class="lt-r"><input type="radio" name="ltch-' + g + '" value="un"' + (unico ? ' checked' : '') + '> Único para este registo</label><input type="number" class="lt-chv" min="0" step="any" placeholder="€/h" value="' + esc(unico ? l.ch : '') + '"' + (unico ? '' : ' hidden') + '></div>'
      + '<label>Ferramentas<input class="lt-ferr" value="' + esc(l.ferr || '') + '" placeholder="ex.: tesouras, escadotes"></label>'
      + '</div>';
  }
  function resumo(row) {
    const ls = lerTrab(row); const h = ls.reduce((t, x) => t + N(x.h), 0);
    const ix = {}; L('trab').forEach((t) => { ix[t.id] = t; });
    const c = ls.reduce((t, x) => t + N(x.h) * (x.ch !== undefined ? N(x.ch) : chDe(ix[x.t])), 0);
    const r = row.querySelector('.lt-res'); if (r) r.textContent = ls.length ? ls.length + (ls.length === 1 ? ' trabalhador' : ' trabalhadores') + ' · ' + fmt1.format(h) + ' h · ' + eur(c) : 'escolha os trabalhadores';
  }
  function novaLinha(box, l) {
    const g = (l && l.g) || 'g' + Date.now().toString(36) + (seq++);
    const row = document.createElement('div'); row.className = 'ln lt'; row.dataset.k = 'trab'; row.dataset.g = g;
    row.innerHTML = linhaHtml(g, l || { dias: diasDoForm(box) });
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
  // Uma linha guardada por trabalhador ({t, h}); as do mesmo grupo de equipa (g) voltam a juntar-se.
  AGDR.addTrab = (box, l) => {
    if (!l) return novaLinha(box);
    const g = l.g;
    let row = g ? box.querySelector('.lt[data-g="' + CSS.escape(g) + '"]') : null;
    if (row) { const i = [...row.querySelectorAll('.lt-trab input')].find((x) => x.value === l.t); if (i) i.checked = true; resumo(row); return row; }
    const hd = l.hd != null ? l.hd : N(l.h);
    return novaLinha(box, { g, ts: l.t ? [l.t] : [], dias: l.dias != null ? l.dias : 1, hd, pausa: l.pausa != null ? l.pausa : 0, ch: l.ch, ferr: l.ferr, grupo: l.grupo });
  };
  function lerTrab(row) {
    const dias = N(row.querySelector('.lt-dias').value), hd = N(row.querySelector('.lt-hd').value), pausa = N(row.querySelector('.lt-pausa').value);
    const h = Math.max(0, Math.round(dias * (hd - pausa) * 100) / 100);
    const un = row.querySelector('input[type="radio"][value="un"]').checked;
    const ch = row.querySelector('.lt-chv').value;
    const grupo = row.querySelector('.lt-grupo').value, ferr = row.querySelector('.lt-ferr').value.trim();
    return [...row.querySelectorAll('.lt-trab input:checked')].map((i) => {
      const o = { t: i.value, h, g: row.dataset.g, dias, hd, pausa };
      if (un && ch !== '') o.ch = N(ch);
      if (grupo) o.grupo = grupo;
      if (ferr) o.ferr = ferr;
      return o;
    });
  }
  AGDR.lerTrab = lerTrab;
  // mudar as datas do registo atualiza os dias das linhas que ainda não foram mexidas
  document.addEventListener('change', (e) => {
    if (!e.target.closest || !e.target.closest('#fatv') || !/^(data|data_fim)$/.test(e.target.name)) return;
    const box = document.getElementById('ltrab'); if (!box) return;
    const d = diasDoForm(box); box.querySelectorAll('.lt').forEach((r) => { const i = r.querySelector('.lt-dias'); if (!i.dataset.mexido) { i.value = d; resumo(r); } });
  });
  document.addEventListener('input', (e) => { if (e.target.classList && e.target.classList.contains('lt-dias')) e.target.dataset.mexido = '1'; });

  // Antes de gravar: avisar se um trabalhador fica com mais horas num dia do que o horário permite (sobreposição de tarefas).
  const antes = AG.antesGravarAtv;
  AG.antesGravarAtv = async (o) => {
    if (antes) await antes(o);
    if (cfg().mo_sobrepor === 'Não verificar' || !o.data || !(o.trab || []).length) return;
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
      h = '<div class="card"><h2>Trabalhadores</h2>' + tg('trab', L('trab').sort((a, b) => String(a.nome).localeCompare(String(b.nome))), [[(o) => esc(o.num || ''), 'N.º'], [(o) => cor(o) + esc(o.nome), 'Nome'], [(o) => esc(o.grupo || ''), 'Grupo'], ['funcao', 'Função'], ['tipo', 'Vínculo'], [(o) => esc(o.num_aplicador || ''), 'Cód. aplicador'], [(o) => (o.custo_hora !== '' && o.custo_hora != null ? eur2(N(o.custo_hora)) : 'pré-definido'), '€/h', 1], [(o) => fmt1.format(horasT(o)), 'Horas registadas', 1], [(o) => eur(horasT(o) * chDe(o)), 'Custo', 1], [vis, 'Visível']]) + '</div>'
        + '<div class="card"><h2>Grupos de trabalhadores</h2>' + (gs.length ? '<div class="scroll"><table><thead><tr><th>Grupo</th><th>Trabalhadores</th></tr></thead><tbody>' + gs.map((g) => '<tr><td>' + esc(g) + '</td><td>' + esc(L('trab').filter((t) => t.grupo === g).map((t) => t.nome).join(', ')) + '</td></tr>').join('') + '</tbody></table></div>' : '<p class="mut">Ainda não há grupos. Escreva o grupo na ficha de cada trabalhador (ex.: «Equipa da poda»); nos registos, escolher o grupo marca logo todos os trabalhadores dele.</p>') + '</div>';
    } else if (aba === 'oper') {
      ctl = '<button class="b p" data-act="new" data-col="oper">+ Operação</button>';
      h = '<div class="card"><h2>Operações</h2><p class="mut">As operações aparecem na lista «Operação» dos registos, além das habituais de cada tipo.</p>' + (L('oper').length ? tg('oper', L('oper').sort((a, b) => String(a.nome).localeCompare(String(b.nome))), [[(o) => cor(o) + esc(o.nome), 'Nome'], ['tipo', 'Tipo de operação'], [(o) => (o.custo_hora !== '' && o.custo_hora != null ? eur2(N(o.custo_hora)) : '—'), '€/h', 1], [vis, 'Visível']]) : '<p class="mut">Sem operações próprias.</p>') + '</div>';
    } else if (aba === 'justif') {
      ctl = '<button class="b p" data-act="new" data-col="justif">+ Justificação</button>';
      h = '<div class="card"><h2>Justificações (motivos de pausa e de falta)</h2>' + (L('justif').length ? tg('justif', L('justif').sort((a, b) => String(a.nome).localeCompare(String(b.nome))), [['nome', 'Motivo'], ['tipo', 'Tipo'], ['remunerada', 'Remunerada']]) : '<p class="mut">Sem justificações. Ex.: «Almoço» (pausa), «Chuva» (falta), «Consulta médica» (falta).</p>') + '</div>';
    } else if (aba === 'equip') {
      ctl = '<button class="b p" data-act="new" data-col="maq">+ Máquina ou alfaia</button>';
      const tab = (filtro, tit) => { const ms = L('maq').filter(filtro).sort((a, b) => String(a.nome).localeCompare(String(b.nome))); return '<div class="card"><h2>' + tit + '</h2>' + (ms.length ? tg('maq', ms, [[(o) => cor(o) + esc(o.nome), 'Nome'], ['tipo', 'Tipo'], [(o) => esc([o.fabricante, o.modelo].filter(Boolean).join(' ')), 'Fabricante e modelo'], [(o) => (N(o.largura) ? fmt1.format(N(o.largura)) + ' m' : ''), 'Largura', 1], [(o) => eur2(N(o.custo_hora)), '€/h', 1], [(o) => fmt1.format(usadas(o)), 'Horas', 1], [(o) => (N(o.manut_cada_h) ? AG.fmt0.format(N(o.ultima_manut_h) + N(o.manut_cada_h)) + ' h' : '—'), 'Próx. manutenção', 1], [(o) => (o.alugado === 'Sim' ? 'Sim' : 'Não'), 'Alugado'], [vis, 'Visível']], (o) => (N(o.manut_cada_h) ? '<button class="b s" data-act="manut" data-id="' + esc(o.id) + '">Manutenção feita</button>' : '')) : '<p class="mut">Nada registado.</p>') + '</div>'; };
      h = tab((m) => m.tipo !== 'Alfaia', 'Maquinaria') + tab((m) => m.tipo === 'Alfaia', 'Alfaias');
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
        + '<label>Hora de início pré-definida<input name="mo_hora_ini" type="time" value="' + esc(c.mo_hora_ini || '08:00') + '"></label>'
        + '<label>Hora de fim pré-definida<input name="mo_hora_fim" type="time" value="' + esc(c.mo_hora_fim || '17:00') + '"></label>'
        + '<label>Extra ao sábado (%)<input name="mo_extra_sab" type="number" step="any" min="0" value="' + esc(c.mo_extra_sab || 0) + '"></label>'
        + '<label>Extra ao domingo e feriados (%)<input name="mo_extra_dom" type="number" step="any" min="0" value="' + esc(c.mo_extra_dom || 0) + '"></label>'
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
      if (e.tagName === 'SELECT') { const ja = new Set([...e.options].map((o) => o.value)); ops.forEach((o) => { if (!ja.has(o.nome)) e.insertAdjacentHTML('beforeend', '<option>' + esc(o.nome) + '</option>'); }); }
      else { e.setAttribute('list', 'dl-embal'); e.insertAdjacentHTML('afterend', '<datalist id="dl-embal">' + ops.map((o) => '<option value="' + esc(o.nome) + '">').join('') + '</datalist>'); }
      e.addEventListener('change', () => { const o = ops.find((x) => x.nome === e.value); const p = fm.querySelector('[name="peso_emb"]'); if (o && p && !p.value && N(o.capacidade)) { p.value = N(o.capacidade); p.dispatchEvent(new Event('input', { bubbles: true })); } });
    }
  }).observe(document.getElementById('dlg') || document.body, { childList: true, subtree: true });
})();
