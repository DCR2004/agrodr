// Datas e horas de um registo do caderno: início e fim lado a lado, com atalhos (hoje, ontem, dia inteiro,
// manhã, tarde e número de dias), um resumo por extenso e avisos quando a data ou a hora não batem certo.
// A data do fim acompanha a do início: mudar o início leva o fim atrás, com a mesma duração.
(() => {
  'use strict';
  const AG = window.AG, AGDR = window.AGDR || {}; if (!AG || typeof C === 'undefined') return;
  const N = (x) => Number(x) || 0, esc = AG.esc, L = AG.L, dias = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5), certa = (v) => /^\d{4}-\d{2}-\d{2}$/.test(v || '');
  const min = (h) => { const m = /^(\d{1,2}):(\d{2})/.exec(h || ''); return m ? +m[1] * 60 + +m[2] : null; }, hm = (m) => String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(Math.round(m % 60)).padStart(2, '0');

  // horário da casa (Definições › Mão de obra): dia inteiro, manhã e tarde. Sem hora da pausa definida, a pausa fica a meio do dia.
  const horario = () => {
    const c = AG.cfg() || {}, a = c.mo_hora_ini || '08:00', b = c.mo_hora_fim || '17:00', x = min(a), y = min(b); if (x == null || y == null || y <= x) return { dia: [a, b] };
    const p = (N(c.mo_pausa_h) || Math.max(0, (y - x) / 60 - (N(c.mo_horas_dia) || 8))) * 60, q = min(c.mo_pausa_ini), meio = q != null && q > x && q < y ? q : x + Math.round((y - x - p) / 2 / 15) * 15;
    return { dia: [a, b], manha: [a, hm(meio)], tarde: [hm(Math.min(meio + p, y - 1)), b] };
  };
  AGDR.horarioDaCasa = horario;

  // dias do calendário em que já há registos do caderno (das subparcelas escolhidas, se houver)
  AGDR.diasComRegisto = (i, de, ate) => {
    const f = i.form; if (!f || f.id !== 'fatv' || !/^data(_fim)?$/.test(i.name)) return null;
    const subs = new Set([...f.querySelectorAll('#subsel input[type="checkbox"]:checked')].map((x) => x.value)), id = AG.edit && AG.edit.id, r = new Set();
    for (const a of L('atv')) { if (a.id === id || !certa(a.data) || a.data > ate) continue; const b = certa(a.data_fim) && a.data_fim > a.data ? a.data_fim : a.data; if (b < de || (subs.size && !(a.subs || []).some((s) => subs.has(s)))) continue; for (let d = a.data < de ? de : a.data, k = 0; d <= b && d <= ate && k < 45; k++) { r.add(d); d = AGDR.maisDias(d, 1); } }
    return r;
  };

  const porExtenso = (d) => INTL.dias()[new Date(d + 'T12:00:00Z').getUTCDay()] + ', ' + INTL.data(d);
  AGDR.quando = (bl, T, novo) => {
    const c = (n) => bl.querySelector('[name="' + n + '"]'), D = c('data'), F = c('data_fim'), HI = c('hora_ini'), HF = c('hora_fim'); if (!D || !F) return;
    if (novo && certa(D.value) && !F.value) F.value = D.value; // registo novo: acaba no mesmo dia, salvo indicação em contrário
    let dur = certa(D.value) && certa(F.value) && F.value >= D.value ? dias(D.value, F.value) : 0; const tinhaFim = () => certa(F.value);
    const op = document.createElement('div'); op.className = 'dt-ops'; const res = document.createElement('div'); res.className = 'dt-res'; res.setAttribute('role', 'status'); bl.append(op, res);
    const H = horario(), bt = (k, t, on) => '<button type="button" class="b s' + (on ? ' on' : '') + '" data-qd="' + k + '" aria-pressed="' + !!on + '">' + t + '</button>';
    const mostra = () => {
      const d = D.value, f = F.value || d, hj = INTL.hoje(), hi = HI ? HI.value : '', hf = HF ? HF.value : '', ok = certa(d), n = ok && certa(f) && f >= d ? dias(d, f) + 1 : 1, eh = (x) => x && hi === x[0] && hf === x[1];
      const corpo = '<span class="dt-g">' + bt('hoje', 'Hoje', d === hj) + bt('ontem', 'Ontem', d === AGDR.maisDias(hj, -1)) + '</span>'
        + '<span class="dt-g dt-n"><button type="button" class="b s" data-qd="menos" aria-label="Menos um dia"' + (n < 2 ? ' disabled' : '') + '>−</button><b>' + (n === 1 ? '1 dia' : n + ' dias') + '</b><button type="button" class="b s" data-qd="mais" aria-label="Mais um dia"' + (ok ? '' : ' disabled') + '>+</button></span>'
        + (HI && HF ? '<span class="dt-g">' + bt('dia', 'Dia inteiro', eh(H.dia)) + (H.manha ? bt('manha', 'Manhã', eh(H.manha)) + bt('tarde', 'Tarde', eh(H.tarde)) : '') + '</span>' : '');
      if (op._c !== corpo) { const foco = document.activeElement && op.contains(document.activeElement) ? document.activeElement.dataset.qd : ''; op.innerHTML = op._c = corpo; if (foco) { const x = op.querySelector('[data-qd="' + foco + '"]:not([disabled])'); if (x) x.focus({ preventScroll: true }); } }
      const noite = hi && hf && hf < hi && n > 1, hs = noite ? 'das ' + INTL.hora(hi) + ' às ' + INTL.hora(hf) + ' do dia seguinte' : hi && hf ? 'das ' + INTL.hora(hi) + ' às ' + INTL.hora(hf) : hi ? 'a partir das ' + INTL.hora(hi) : hf ? 'até às ' + INTL.hora(hf) : '';
      let t = !ok ? '' : '<span>' + esc(n > 1 ? 'De ' + porExtenso(d) + ' a ' + porExtenso(f) : porExtenso(d).replace(/^./, (x) => x.toUpperCase())) + '</span>' + (hs ? '<span>' + esc(hs) + '</span>' + (n > 1 && hi && hf && !noite ? '<span>em cada dia</span>' : '') : ''), av = '';
      if (ok && tinhaFim() && F.value < d) av = '<span>A data do fim é anterior à do início.</span>' + bt('mesmo', 'Acabar no mesmo dia');
      else if (ok && n === 1 && hi && hf && hf < hi) av = '<span>A hora do fim é anterior à do início. O trabalho acabou no dia seguinte?</span>' + bt('seguinte', 'Sim, no dia seguinte');
      else if (ok && n > 31) av = '<span>São mais de 31 dias seguidos. Confirme a data do fim.</span>';
      else if (ok && d > hj && T !== 'plano_fert') av = '<span>Esta data ainda não chegou.</span>' + bt('hoje', 'Mudar para hoje');
      else if (ok && dias(d, hj) > 730) av = '<span>Esta data tem mais de dois anos. Confirme o ano.</span>';
      t += av ? '<div class="dt-av">' + av + '</div>' : ''; if (res._c !== t) res.innerHTML = res._c = t;
    };
    // mudar o início leva o fim atrás; mudar o fim passa a ser a duração
    D.addEventListener('change', () => { if (certa(D.value) && tinhaFim()) { const v = AGDR.maisDias(D.value, dur); if (v !== F.value) { F.value = v; F._ult = v; setTimeout(() => F.dispatchEvent(new Event('change', { bubbles: true }))); } } mostra(); });
    F.addEventListener('change', () => { if (certa(F.value) && certa(D.value) && F.value >= D.value) dur = dias(D.value, F.value); mostra(); });
    [HI, HF].forEach((x) => x && x.addEventListener('change', mostra)); [D, F, HI, HF].forEach((x) => x && x.addEventListener('input', mostra));
    bl.addEventListener('click', (e) => {
      const b = e.target.closest('[data-qd]'); if (!b) return; const k = b.dataset.qd, hj = INTL.hoje(), d = certa(D.value) ? D.value : hj, po = AGDR.porCampo;
      if (k === 'hoje') po(D, hj); else if (k === 'ontem') po(D, AGDR.maisDias(hj, -1));
      else if (k === 'mesmo') po(F, d); else if (k === 'seguinte') po(F, AGDR.maisDias(d, 1));
      else if (k === 'mais' || k === 'menos') { const f = tinhaFim() && F.value >= d ? F.value : d, v = AGDR.maisDias(f, k === 'mais' ? 1 : -1); if (v >= d) po(F, v); }
      else { const h = H[k === 'dia' ? 'dia' : k]; if (h) { po(HI, h[0]); po(HF, h[1]); } }
      mostra();
    });
    bl._mostra = mostra; mostra(); setTimeout(mostra); // as horas habituais entram logo a seguir
  };
})();
