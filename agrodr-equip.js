/* AgroDR — equipamentos nos registos, como no caderno de campo de referência:
   cada linha tem o trabalhador que conduz, a máquina e até três alfaias, com as horas e o custo por hora
   (das definições da máquina ou único para este registo).
   Guarda-se uma linha por máquina e por alfaia em atv.maq ({ m, h, t?, ch?, eg, de? }), por isso os custos,
   as horas de manutenção e os relatórios continuam a ler o mesmo formato. */
(() => {
  const AG = window.AG, AGDR = (window.AGDR = window.AGDR || {});
  if (!AG) return;
  const { esc, L, N } = AG;
  let seq = 0;
  const vis = (o) => o.visivel !== 'Não' && o.ativo !== 'Não';
  const eAlfaia = (m) => (AGDR.eAlfaia ? AGDR.eAlfaia(m) : /alfaia|pulverizador|atomizador|grade|fresa|charrua|escarificador|destroçador|triturador|semeador|distribuidor|reboque/i.test(m.tipo || ''));
  const horasDoForm = (box) => {
    const fm = box.closest('form'); if (!fm) return 8;
    const v = (n) => (fm.querySelector('[name="' + n + '"]') || {}).value || '';
    const a = v('data'), b = v('data_fim') || a, hi = v('hora_ini'), hf = v('hora_fim');
    const noite = b > a && hi && hf && hf < hi, dias = a && b && b >= a ? Math.round((new Date(b) - new Date(a)) / 864e5) + (noite ? 0 : 1) : 1;
    const m = (t) => { const x = String(t).match(/^(\d{1,2}):(\d{2})/); return x ? +x[1] + +x[2] / 60 : null; };
    const hd = m(hi) != null && m(hf) != null && m(hf) > m(hi) ? m(hf) - m(hi) : noite ? 24 + m(hf) - m(hi) : 8;
    return Math.round(dias * hd * 100) / 100;
  };
  const opts = (xs, v, vazio) => '<option value="">' + (vazio || '') + '</option>' + xs.map((o) => '<option value="' + esc(o.id) + '"' + (v === o.id ? ' selected' : '') + '>' + esc(o.nome) + '</option>').join('');
  const nomeCmp = (a, b) => String(a.nome || '').localeCompare(String(b.nome || ''), 'pt');
  function linhaHtml(eg, l) {
    const maqs = L('maq').filter((m) => (vis(m) && !eAlfaia(m)) || m.id === l.m).sort(nomeCmp);
    const alfs = L('maq').filter((m) => (vis(m) && eAlfaia(m)) || (l.alf || []).includes(m.id)).sort(nomeCmp);
    const trs = L('trab').filter((t) => vis(t) || t.id === l.t).sort(nomeCmp);
    const unico = l.ch != null && l.ch !== '';
    return '<div class="lt-cab"><b>Equipamento</b><span class="le-res mut"></span><button type="button" class="b s" data-act="rm-ln" aria-label="Remover linha">Remover</button></div>'
      + '<div class="lt-grid">'
      + '<label>Trabalhador<select class="le-t">' + opts(trs, l.t, '— sem trabalhador —') + '</select></label>'
      + '<label><span class="lbl">Maquinaria<span class="req"> *</span></span><select class="le-m">' + opts(maqs, l.m) + '</select></label>'
      + '<label>Horas<input type="number" class="le-h" min="0" step="any" value="' + esc(l.h == null ? '' : l.h) + '"></label>'
      + [0, 1, 2].map((i) => '<label>Alfaia (' + (i + 1) + ')<select class="le-a">' + opts(alfs, (l.alf || [])[i]) + '</select></label>').join('')
      + '<div class="lt-ch"><span class="mut lt-lb">Custo por hora</span><span class="seg le-seg"><button type="button" data-ch="def"' + (unico ? '' : ' class="on"') + '>Definições da máquina</button><button type="button" data-ch="un"' + (unico ? ' class="on"' : '') + '>Único para este registo</button></span><input type="number" class="le-chv" min="0" step="any" placeholder="€/h da máquina" value="' + esc(unico ? l.ch : '') + '"' + (unico ? '' : ' hidden') + '></div>'
      + '</div>';
  }
  function ler(row) {
    const m = row.querySelector('.le-m').value; if (!m) return [];
    const h = N(row.querySelector('.le-h').value), t = row.querySelector('.le-t').value, eg = row.dataset.eg;
    const un = row.querySelector('.le-seg [data-ch="un"]').classList.contains('on'), ch = row.querySelector('.le-chv').value;
    const ex = row._ex || {}; const { ch: _c, ...exM } = ex[m] || {};
    const o = { ...exM, m, h, eg }; if (t) o.t = t; if (un && ch !== '') o.ch = N(ch);
    const alf = [...row.querySelectorAll('.le-a')].map((s) => s.value).filter(Boolean);
    return [o].concat(alf.map((a) => ({ ...(ex[a] || {}), m: a, h, eg, de: m, ...(t ? { t } : {}) })));
  }
  const eur = (v) => (AG.eur2 || AG.eur)(v);
  function resumo(row) {
    const ls = ler(row); const ix = {}; L('maq').forEach((m) => { ix[m.id] = m; });
    const c = ls.reduce((t, l) => t + C.valMaq(l, { maq: ix }), 0), ci = ls.reduce((t, l) => t + C.comIva(C.valMaq(l, { maq: ix }), C.ivaMaqL(l, { maq: ix }, AG.cfg())), 0);
    const r = row.querySelector('.le-res'); if (r) r.textContent = ls.length ? (ls.length === 1 ? '1 equipamento' : ls.length + ' equipamentos') + ' · ' + AG.fmt1.format(N(ls[0].h)) + ' h · ' + eur(C.ivaOn(AG.cfg()) ? ci : c) + (C.ivaOn(AG.cfg()) ? ' com IVA' : '') : 'escolha a máquina';
  }
  // mudar o horário do registo atualiza as horas das linhas que tinham as do horário anterior
  document.addEventListener('focusin', (e) => { const t = e.target; if (t.closest && t.closest('#fatv') && /^(hora_ini|hora_fim|data|data_fim)$/.test(t.name || '')) document.querySelectorAll('#fatv .lm').forEach((r) => { if (r._hor == null) r._hor = horasDoForm(r); }); });
  document.addEventListener('change', (e) => {
    const t = e.target; if (!t.closest || !t.closest('#fatv') || !/^(hora_ini|hora_fim|data|data_fim)$/.test(t.name || '')) return;
    document.querySelectorAll('#fatv .lm').forEach((r) => { const i = r.querySelector('.le-h'), d = horasDoForm(r), a = r._hor; r._hor = d; if (a == null || a === d || Math.abs(N(i.value) - a) > 0.005) return; i.value = d; resumo(r); });
  });
  (AGDR.guardaHorario = AGDR.guardaHorario || []).push(() => document.querySelectorAll('#fatv .lm').forEach((r) => { if (r._hor == null) r._hor = horasDoForm(r); }));

  // ---------- as horas de quem conduz vêm do separador «Mão de obra» ----------
  // Ao escolher o trabalhador, a linha fica com as horas dele; se as horas mudarem em «Mão de obra», a linha acompanha enquanto as tiver.
  const nomeT = (t) => (AG.ST.data.trab.get(t) || {}).nome || '';
  const igual = (a, b) => a != null && b != null && Math.abs(N(a) - N(b)) < 0.005;
  // horas do trabalhador que ainda não estão noutro equipamento deste registo (se já estiverem todas, valem as horas dele)
  const horasPara = (row, t, mantem) => { const tot = AGDR.horasMao ? AGDR.horasMao(t) : null; if (!tot) return null; const fora = [...document.querySelectorAll('#fatv .lm')].filter((r) => r !== row && r.querySelector('.le-t').value === t).reduce((s, r) => s + N(r.querySelector('.le-h').value), 0), resto = Math.round((tot - fora) * 100) / 100; if (row._todas === undefined || !mantem) row._todas = !fora || resto < 0.005; return row._todas || resto < 0.005 ? tot : resto; };
  const nota = (row, txt) => { let p = row.querySelector('.le-mo'); if (!p) { p = Object.assign(document.createElement('small'), { className: 'le-mo mut' }); row.querySelector('.le-h').after(p); } p.textContent = txt || ''; };
  const daMao = (row) => { const t = row.querySelector('.le-t').value, i = row.querySelector('.le-h'), h = t ? horasPara(row, t, true) : null; row._mao = h; nota(row, h == null ? '' : igual(i.value, h) ? 'horas da mão de obra' : 'na mão de obra: ' + INTL.dec(h) + ' h'); return h; };
  document.addEventListener('change', (e) => {
    const t = e.target; if (!t.closest || !t.closest('#fatv')) return;
    if (t.classList.contains('le-t')) { const r = t.closest('.lm'), h = t.value ? horasPara(r, t.value) : null; if (h != null) { r.querySelector('.le-h').value = h; r._hor = null; } daMao(r); resumo(r); return; }
    if (t.classList.contains('le-h')) { daMao(t.closest('.lm')); return; }
    if (t.closest('#ltrab') || /^(hora_ini|hora_fim|data|data_fim)$/.test(t.name || '')) setTimeout(acompanha);
  });
  document.addEventListener('input', (e) => { if (e.target.closest && e.target.closest('#ltrab')) acompanha(); });
  document.addEventListener('click', (e) => { if (e.target.closest && e.target.closest('#ltrab [data-act="rm-ln"]')) setTimeout(acompanha); });
  function acompanha() { document.querySelectorAll('#fatv .lm').forEach((r) => { const t = r.querySelector('.le-t').value; if (!t) return; const i = r.querySelector('.le-h'), antes = r._mao, h = horasPara(r, t, true); if (h != null && (igual(i.value, antes) || r._auto === i.value) && !igual(i.value, h)) { i.value = h; resumo(r); } daMao(r); }); }
  AGDR.acompanhaMao = acompanha;

  function nova(box, l) {
    const eg = (l && l.eg) || 'e' + Date.now().toString(36) + (seq++);
    const row = document.createElement('div'); row.className = 'ln lt lm'; row.dataset.k = 'maq'; row.dataset.eg = eg;
    row.innerHTML = linhaHtml(eg, l || { h: horasDoForm(box) });
    box.appendChild(row);
    row.addEventListener('change', () => resumo(row)); row.addEventListener('input', () => resumo(row));
    if (!l) row._auto = row.querySelector('.le-h').value; // horas postas pelo horário do registo, que ninguém escreveu
    row.addEventListener('input', (e) => { if (e.target.classList.contains('le-h')) row._auto = null; });
    if (l && l.t) setTimeout(() => { if (row.isConnected) { row._mao = horasPara(row, l.t); daMao(row); } });
    resumo(row);
    return row;
  }
  // o que o formulário não mostra (custo próprio das alfaias, horas de início e fim, dia, valor sem horas) guarda-se na linha para não se perder ao gravar
  const guardaExtra = (row, l) => { if (!row || !l || !l.m) return; const ex = {}; ['ini', 'fim', 'dia', 'dia_fim', 'subs', 'area', 'pausa', 'dist', 'v', 'iva', ...(l.de ? ['ch'] : [])].forEach((k) => { if (l[k] != null && l[k] !== '') ex[k] = l[k]; }); if (Object.keys(ex).length) { row._ex = row._ex || {}; row._ex[l.m] = ex; } };
  AGDR.addMaq = (box, l) => {
    if (!l) return nova(box);
    if (l.de) { const r0 = l.eg ? box.querySelector('.lm[data-eg="' + CSS.escape(l.eg) + '"]') : null; if (r0) guardaExtra(r0, l); }
    if (l.de) {
      const row = l.eg ? box.querySelector('.lm[data-eg="' + CSS.escape(l.eg) + '"]') : null;
      if (row) { const s = [...row.querySelectorAll('.le-a')].find((x) => !x.value); if (s) { if (![...s.options].some((o) => o.value === l.m)) { const mm = AG.ST.data.maq.get(l.m); s.insertAdjacentHTML('beforeend', '<option value="' + esc(l.m) + '">' + esc((mm && mm.nome) || l.m) + '</option>'); } s.value = l.m; } resumo(row); return row; }
    }
    const r1 = nova(box, { ...l, alf: [] }); guardaExtra(r1, l); if (AGDR.notaLinha) AGDR.notaLinha(r1, l); return r1;
  };
  AGDR.lerMaq = ler;
  document.addEventListener('click', (e) => {
    const b = e.target.closest && e.target.closest('.le-seg [data-ch]'); if (!b) return;
    const row = b.closest('.lm'); row.querySelectorAll('.le-seg [data-ch]').forEach((x) => x.classList.toggle('on', x === b));
    const v = row.querySelector('.le-chv'); v.hidden = b.dataset.ch !== 'un'; if (!v.hidden) v.focus();
    resumo(row); row.dispatchEvent(new Event('change', { bubbles: true }));
  });
})();
