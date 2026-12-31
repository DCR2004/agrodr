// Calendário com hora para todos os campos de data e de hora do AgroDR, e caixa «Escolher ficheiros».
// Cada <input type="date"> ou <input type="time"> passa a caixa de texto que mostra a data no formato da
// unidade (31/12/2026, 12/31/2026…). O «value» continua a ser aaaa-mm-dd (ou hh:mm): a gravação, os filtros
// e os cálculos leem e escrevem o mesmo valor de sempre; só muda o que se vê.
// Ao tocar na caixa abre um calendário (‹ mês ano ›, hoje destacado) e,
// quando o campo tem uma hora associada (data → hora_ini, data_fim → hora_fim), uma linha de hora e minutos.
(() => {
  'use strict';
  const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  const DIAS = INTL.lingua === 'pt' ? ['Do', 'Se', 'Te', 'Qu', 'Qu', 'Se', 'Sá'] : INTL.dias(2);
  const DIAS_L = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];
  const HORA_DE = { data: 'hora_ini', data_fim: 'hora_fim', data_ini: 'hora_ini' };
  const p2 = (n) => String(n).padStart(2, '0');
  const iso = (d) => d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate());
  const lerData = (s) => {
    s = String(s || '').trim();
    let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
    if (m) return valida(+m[1], +m[2], +m[3]);
    m = INTL.lerData(s); // dia e mês pela ordem do país da unidade
    return m ? valida(m[0], m[1], m[2]) : null;
  };
  const valida = (a, m, d) => { const x = new Date(a, m - 1, d); return x.getFullYear() === a && x.getMonth() === m - 1 && x.getDate() === d ? x : null; };
  const lerHora = (s) => { const m = String(s || '').trim().match(/^(\d{1,2})(?:[:h.](\d{1,2}))?\s*(?:([ap])\.?\s?m\.?)?$/i); if (!m || (m[3] && (+m[1] < 1 || +m[1] > 12))) return null; const h = m[3] ? (+m[1] % 12) + (/p/i.test(m[3]) ? 12 : 0) : +m[1], mi = +(m[2] || 0); return h < 24 && mi < 60 ? p2(h) + ':' + p2(mi) : null; };
  const avisa = (i) => { i._ult = i.value; i.dispatchEvent(new Event('input', { bubbles: true })); i.dispatchEvent(new Event('change', { bubbles: true })); };
  // valor completo e válido enquanto se escreve (como o campo de data nativo, que avisa logo a seguir ao último dígito)
  const DCOMP = /^(\d{4}-\d{2}-\d{2}|\d{2}[/.-]\d{2}[/.-]\d{4})$/, HCOMP = /^\d{1,2}:\d{2}(\s?[ap]m)?$/i;
  const completo = (i) => { const t = cru(i); return i.dataset.dp === 'date' ? DCOMP.test(t) && !!lerData(t) : HCOMP.test(t) && t.length > 4 && !!lerHora(t); };

  // ---------- o que se vê e o que vale ----------
  const NAT = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value'), cru = (i) => NAT.get.call(i);
  const FMTS = { dma: 'dd/mm/aaaa', mda: 'mm/dd/aaaa', amd: 'aaaa-mm-dd', dma_ponto: 'dd.mm.aaaa' }, fmtData = () => FMTS[INTL.atual().data] || FMTS.dma;
  const verComo = (i, v) => { v = String(v == null ? '' : v); if (i.dataset.dp === 'date') return /^\d{4}-\d{2}-\d{2}$/.test(v) && lerData(v) ? INTL.data(v) : v; return /^\d{2}:\d{2}$/.test(v) && lerHora(v) ? INTL.hora(v) : v; };
  const valorDe = (i) => { const t = cru(i).trim(); if (!t) return ''; if (i.dataset.dp === 'date') { const d = DCOMP.test(t) && lerData(t); return d ? iso(d) : t; } return (HCOMP.test(t) && lerHora(t)) || t; };
  // atalhos ao escrever: «12» (dia deste mês), «12/3» (deste ano), «hoje», «ontem»; na hora «8», «830» ou «0830»
  const atalho = (t) => { t = t.trim().toLowerCase(); const h = lerData(INTL.hoje()), mda = INTL.atual().data === 'mda'; if (/^(hoje|today|hoy|aujourd.hui)$/.test(t)) return h; if (/^(ontem|yesterday|ayer|hier)$/.test(t)) return new Date(h.getFullYear(), h.getMonth(), h.getDate() - 1); let m = /^(\d{1,2})$/.exec(t); if (m) return valida(h.getFullYear(), h.getMonth() + 1, +m[1]); m = /^(\d{1,2})[/.-](\d{1,2})$/.exec(t); return m ? valida(h.getFullYear(), +m[mda ? 1 : 2], +m[mda ? 2 : 1]) : null; };
  const atalhoH = (t) => { const m = /^(\d{1,2})(\d{2})$/.exec(t.trim()); return m && m[0].length > 2 ? lerHora(m[1] + ':' + m[2]) : null; };
  // o formulário entrega sempre aaaa-mm-dd e hh:mm
  document.addEventListener('formdata', (e) => { const por = {}; [...e.target.elements].forEach((i) => { if (i.dataset && i.dataset.dp && i.name && !i.disabled) (por[i.name] = por[i.name] || []).push(i.value); }); Object.entries(por).forEach(([n, xs]) => { if (e.formData.getAll(n).length !== xs.length) return; e.formData.delete(n); xs.forEach((v) => e.formData.append(n, v)); }); });

  const css = '.dp-in{background:#fff url("data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 width=%2718%27 height=%2718%27 viewBox=%270 0 24 24%27 fill=%27none%27 stroke=%27%2337a864%27 stroke-width=%272%27 stroke-linecap=%27round%27%3E%3Crect x=%273%27 y=%275%27 width=%2718%27 height=%2716%27 rx=%272%27/%3E%3Cpath d=%27M3 10h18M8 3v4M16 3v4%27/%3E%3C/svg%3E") no-repeat right 10px center!important;padding-right:34px!important;cursor:pointer;min-width:calc(10ch + 48px)}'
    + '.dp-in.dp-h{background-image:url("data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 width=%2718%27 height=%2718%27 viewBox=%270 0 24 24%27 fill=%27none%27 stroke=%27%2337a864%27 stroke-width=%272%27 stroke-linecap=%27round%27%3E%3Ccircle cx=%2712%27 cy=%2712%27 r=%279%27/%3E%3Cpath d=%27M12 7v5l3 2%27/%3E%3C/svg%3E")!important;min-width:calc(' + (INTL.atual().hora === 12 ? '8ch' : '5ch') + ' + 48px)}'
    + '.dp-pop{position:fixed;z-index:10050;background:#fff;border:1px solid var(--line,#e3e6e3);border-radius:12px;box-shadow:0 10px 30px rgba(0,0,0,.18);padding:10px;width:min(304px,calc(100vw - 12px));font-size:14px;color:var(--ink,#444)}'
    + '.dp-cab{display:flex;align-items:center;gap:6px;margin-bottom:6px}.dp-cab select{flex:1 1 74px;min-width:0;min-height:34px;border:1px solid var(--line,#e3e6e3);border-radius:8px;padding:0 6px;background:#fff;font:inherit}.dp-pop.dp-pop.dp-pop .dp-cab select{background-position:right 4px center!important;padding-right:20px!important}.dp-cab .dp-m{flex:1 1 112px}.dp-cab .dp-a{flex:0 0 76px}'
    + '.dp-nav{width:34px;height:34px;border:0;border-radius:8px;background:var(--g3,#e7f5ec);color:var(--g2,#2c8f53);font-size:18px;cursor:pointer;flex:none}.dp-nav:hover{background:#d3eedd}'
    + '.dp-g{display:grid;grid-template-columns:repeat(7,1fr);gap:2px;text-align:center}.dp-g b{font-size:12px;color:var(--mut,#8a8f8b);font-weight:600;padding:4px 0}'
    + '.dp-d{height:34px;border:0;border-radius:8px;background:none;cursor:pointer;font:inherit;color:inherit}.dp-d:hover{background:var(--g3,#e7f5ec)}.dp-d.fora{color:#b9bfba}.dp-d.hoje{box-shadow:inset 0 0 0 1px var(--g,#37a864);color:var(--g2,#2c8f53);font-weight:700}'
    + '.dp-d.sel{background:var(--g,#37a864);color:#fff;font-weight:700}.dp-d:disabled{opacity:.3;cursor:default;background:none}'
    + '.dp-hr{display:flex;align-items:center;justify-content:center;gap:6px;margin-top:8px;padding-top:8px;border-top:1px solid var(--line,#e3e6e3)}.dp-hr select{min-height:34px;border:1px solid var(--line,#e3e6e3);border-radius:8px;padding:0 6px;background:#fff;font:inherit}.dp-hr span{color:var(--mut,#8a8f8b)}'
    + '.dp-pe{display:flex;gap:6px;margin-top:8px;justify-content:space-between}.dp-pe button{min-height:34px;border-radius:8px;border:1px solid var(--line,#e3e6e3);background:#fff;padding:0 12px;cursor:pointer;font:inherit}.dp-pe .dp-ok{background:var(--g,#37a864);border-color:var(--g,#37a864);color:#fff;font-weight:600}'
    + '.dp-d.meio{background:var(--g3,#e7f5ec);border-radius:0}.dp-d.ponta:not(.sel){background:#bfe6cd;font-weight:700}.dp-d.reg{position:relative}.dp-d.reg::after{content:"";position:absolute;left:50%;bottom:4px;width:4px;height:4px;margin-left:-2px;border-radius:50%;background:var(--o,#e8890c)}.dp-leg{font-size:12px;color:var(--mut,#6b7a71);margin-top:6px;display:flex;align-items:center;gap:6px}.dp-leg i{width:6px;height:6px;border-radius:50%;background:var(--o,#e8890c);flex:none}.dp-pe{flex-wrap:wrap}'
    + '.dp-tit{font-size:12px;color:var(--mut,#8a8f8b);text-align:center;margin-bottom:4px}';
  const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);

  // ---------- converter os campos ----------
  function montar(i) {
    if (i.dataset.dp) return;
    const t = i.type;
    if (t !== 'date' && t !== 'time') return;
    const v = i.value;
    i.dataset.dp = t;
    i.type = 'text';
    Object.defineProperty(i, 'value', { configurable: true, enumerable: true, get() { return valorDe(this); }, set(x) { NAT.set.call(this, verComo(this, x)); } });
    i.value = v;
    i.classList.add('dp-in');
    if (t === 'time') i.classList.add('dp-h');
    i.autocomplete = 'off';
    i.spellcheck = false;
    if (!i.placeholder) i.placeholder = t === 'date' ? fmtData() : 'hh:mm';
    i.maxLength = t === 'date' ? 10 : 8;
    if (matchMedia('(pointer: coarse)').matches) i.inputMode = 'none';
    i.addEventListener('click', () => abrir(i));
    i.addEventListener('keydown', (e) => { if (e.key === 'ArrowDown' || (e.key === 'Enter' && !POP)) { e.preventDefault(); abrir(i); } else if (e.key === 'Escape' && POP) { e.stopPropagation(); fechar(); } });
    i._ult = i.value;
    i.addEventListener('focus', () => { i._ult = i.value; });
    i.addEventListener('blur', () => normalizar(i));
    i.addEventListener('input', (e) => {
      i.setCustomValidity('');
      if (e.isTrusted) { if (completo(i) && i.value !== i._ult && !(i.dataset.dp === 'date' && fora(i, i.value))) { i._ult = i.value; i.dispatchEvent(new Event('change', { bubbles: true })); } }
    });
    // a caixa de texto também avisa ao sair; só deixa passar quando o valor mudou e é válido
    i.addEventListener('change', (e) => {
      if (!e.isTrusted) return;
      normalizar(i, true);
      if (i.value === i._ult || i.validationMessage) { e.stopImmediatePropagation(); return; }
      i._ult = i.value;
    });
  }
  function normalizar(i, calado) {
    const s = cru(i).trim(), antes = i.value;
    if (!s) { i.setCustomValidity(''); return; }
    if (i.dataset.dp === 'date') {
      const d = lerData(s) || atalho(s);
      if (!d) { i.setCustomValidity('Escreva a data no formato ' + fmtData() + '.'); return; }
      const n = iso(d);
      i.setCustomValidity(fora(i, n) ? 'Data fora do intervalo permitido.' : '');
      if (verComo(i, n) !== cru(i)) i.value = n;
      if (n !== antes && !calado) avisa(i);
    } else {
      const h = lerHora(s) || atalhoH(s);
      if (!h) { i.setCustomValidity('Escreva a hora no formato hh:mm.'); return; }
      i.setCustomValidity('');
      if (verComo(i, h) !== cru(i)) i.value = h;
      if (h !== antes && !calado) avisa(i);
    }
  }
  const fora = (i, d) => (i.min && d < i.min) || (i.max && d > i.max);
  const varrer = (raiz) => { (raiz.querySelectorAll ? raiz : document).querySelectorAll('input[type="date"],input[type="time"]').forEach(montar); };
  new MutationObserver((ms) => { for (const m of ms) for (const n of m.addedNodes) if (n.nodeType === 1) { if (n.matches && n.matches('input[type="date"],input[type="time"]')) montar(n); else if (n.querySelector && n.querySelector('input[type="date"],input[type="time"]')) varrer(n); } })
    .observe(document.documentElement, { childList: true, subtree: true });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => varrer(document)); else varrer(document);

  // ---------- calendário ----------
  let POP = null, ALVO = null, HORA = null, VISTA = null;
  const horaDe = (i) => {
    const f = i.form || i.closest('form,.body,dialog');
    const n = HORA_DE[i.name];
    if (!f || !n) return null;
    const h = f.querySelector('[name="' + n + '"]');
    const lb = h && h.closest('label');
    return h && !(lb && lb.hidden) && !h.disabled ? h : null;
  };
  function abrir(i) {
    if (i.readOnly || i.disabled) return;
    if (ALVO === i && POP) return;
    fechar();
    ALVO = i;
    POP = document.createElement('div');
    POP.className = 'dp-pop';
    POP.setAttribute('role', 'dialog');
    POP.addEventListener('mousedown', (e) => { if (e.target.tagName !== 'SELECT') e.preventDefault(); });
    (i.closest('dialog[open]') || document.body).appendChild(POP);
    if (i.dataset.dp === 'date') {
      HORA = horaDe(i);
      const p0 = parDe(i), d = lerData(i.value) || (p0 && lerData(p0.a.value)) || lerData(INTL.hoje()); // a data do fim abre no mês do início
      VISTA = new Date(d.getFullYear(), d.getMonth(), 1);
      desenhar();
    } else { HORA = null; desenharHora(); }
    posicionar();
  }
  function selHora(v) {
    const [h, m] = (lerHora(v) || '').split(':');
    let mins = [];
    for (let x = 0; x < 60; x += 5) mins.push(p2(x));
    if (m && !mins.includes(m)) mins = [...mins, m].sort();
    return '<select class="dp-hh" aria-label="Hora"><option value="">--</option>' + Array.from({ length: 24 }, (_, x) => '<option value="' + p2(x) + '"' + (h === p2(x) ? ' selected' : '') + '>' + (INTL.atual().hora === 12 ? INTL.hora(x + ':00').replace(':00', '') : p2(x)) + '</option>').join('') + '</select><span>:</span>'
      + '<select class="dp-mm" aria-label="Minutos"><option value="">--</option>' + mins.map((x) => '<option' + (m === x ? ' selected' : '') + '>' + x + '</option>').join('') + '</select>';
  }
  // o par início/fim do mesmo formulário (pinta os dias do meio) e os atalhos que fazem sentido em cada campo
  const PARES = [['data', 'data_fim'], ['data_ini', 'data_fim'], ['de', 'ate'], ['inicio', 'fim'], ['aluguer_inicio', 'aluguer_fim']];
  const nomeC = (i) => i.name || i.dataset.k || '';
  const parDe = (i) => { const f = i.closest('.dl-l') || i.form || i.closest('form,dialog'), n = nomeC(i); if (!f || !n) return null; const q = (x) => f.querySelector('[name="' + x + '"],[data-k="' + x + '"]'); for (const [a, b] of PARES) if (n === a || n === b) { const x = q(a), y = q(b); if (x && y && x.offsetParent && y.offsetParent) return { a: x, b: y }; } if (i.id === 'per-de' || i.id === 'per-ate') { const x = document.getElementById('per-de'), y = document.getElementById('per-ate'); if (x && y) return { a: x, b: y }; } return null; };
  const maisDias = (s, n) => { const d = lerData(s); return iso(new Date(d.getFullYear(), d.getMonth(), d.getDate() + n)); };
  const atalhosDe = (i) => {
    const h = INTL.hoje(), n = nomeC(i), f = i.form, base = f && (f.querySelector('[name="data"]') || {}).value;
    if (n === 'data_venc' && lerData(base)) return [30, 60, 90].map((x) => [x + ' dias', maisDias(base, x)]);
    const par = parDe(i); if (par && par.b === i && lerData(par.a.value)) return [['Mesmo dia', par.a.value], ['Hoje', h]];
    return [['Hoje', h], ['Ontem', maisDias(h, -1)]];
  };
  function desenhar() {
    const i = ALVO, sel = i.value && lerData(i.value) ? iso(lerData(i.value)) : '', hoje = INTL.hoje(), s0 = INTL.atual().semana;
    const a = VISTA.getFullYear(), m = VISTA.getMonth();
    const a0 = Math.min(a, new Date().getFullYear()) - 15, a1 = Math.max(a, new Date().getFullYear()) + 10;
    let h = '<div class="dp-cab"><button type="button" class="dp-nav" data-dp-n="-1" aria-label="Mês anterior">‹</button>'
      + '<select class="dp-m" aria-label="Mês">' + MESES.map((x, k) => '<option value="' + k + '"' + (k === m ? ' selected' : '') + '>' + x + '</option>').join('') + '</select>'
      + '<select class="dp-a" aria-label="Ano">' + Array.from({ length: a1 - a0 + 1 }, (_, k) => a0 + k).map((x) => '<option' + (x === a ? ' selected' : '') + '>' + x + '</option>').join('') + '</select>'
      + '<button type="button" class="dp-nav" data-dp-n="1" aria-label="Mês seguinte">›</button></div><div class="dp-g">' + DIAS.map((x, k) => (k + s0) % 7).map((k) => '<b title="' + DIAS_L[k] + '">' + DIAS[k] + '</b>').join('');
    const ini = new Date(a, m, 1 - ((new Date(a, m, 1).getDay() - s0 + 7) % 7)), par = parDe(i), de = par && par.a.value, ate = par && par.b.value, vai = /^\d{4}-/.test(de || '') && /^\d{4}-/.test(ate || '') && de < ate, com = AGDR.diasComRegisto ? AGDR.diasComRegisto(i, iso(ini), iso(new Date(ini.getFullYear(), ini.getMonth(), ini.getDate() + 41))) : null; let pt = 0;
    for (let k = 0; k < 42; k++) {
      const d = new Date(ini.getFullYear(), ini.getMonth(), ini.getDate() + k), s = iso(d);
      h += '<button type="button" class="dp-d' + (d.getMonth() !== m ? ' fora' : '') + (s === hoje ? ' hoje' : '') + (s === sel ? ' sel' : '') + (vai && s > de && s < ate ? ' meio' : '') + (vai && (s === de || s === ate) ? ' ponta' : '') + (com && com.has(s) && ++pt ? ' reg' : '') + '" data-dp-d="' + s + '"' + (fora(i, s) ? ' disabled' : '') + ' aria-label="' + d.getDate() + ' de ' + MESES[d.getMonth()] + ' de ' + d.getFullYear() + '">' + d.getDate() + '</button>';
    }
    h += '</div>' + (pt ? '<div class="dp-leg"><i></i><span>Dias com registos</span></div>' : '');
    if (HORA) h += '<div class="dp-hr">' + selHora(HORA.value) + '</div>';
    h += '<div class="dp-pe">' + atalhosDe(i).map(([t, d]) => '<button type="button" data-dp-ir="' + d + '"' + (fora(i, d) ? ' disabled' : '') + '>' + t + '</button>').join('') + '<button type="button" data-dp-x="limpar">Limpar</button>' + (HORA ? '<button type="button" class="dp-ok" data-dp-x="ok">Ok</button>' : '') + '</div>';
    POP.innerHTML = h;
  }
  function desenharHora() {
    POP.style.width = 'auto';
    POP.innerHTML = '<div class="dp-tit">Hora</div><div class="dp-hr" style="border:0;margin:0;padding:0">' + selHora(ALVO.value) + '</div>'
      + '<div class="dp-pe"><button type="button" data-dp-x="agora">Agora</button><button type="button" data-dp-x="limpar">Limpar</button><button type="button" class="dp-ok" data-dp-x="ok">Ok</button></div>';
  }
  function posicionar() {
    if (!POP || !ALVO) return;
    const r = ALVO.getBoundingClientRect(), w = POP.offsetWidth, hh = POP.offsetHeight;
    let top = r.bottom + 4;
    if (top + hh > innerHeight - 6 && r.top - hh - 4 > 6) top = r.top - hh - 4;
    POP.style.top = Math.max(6, Math.min(top, innerHeight - hh - 6)) + 'px';
    POP.style.left = Math.max(6, Math.min(r.left, innerWidth - w - 6)) + 'px';
  }
  // as linhas de mão de obra e de equipamentos com as horas do horário anterior acompanham o novo
  const guarda = (i) => { if (i && i.form && i.form.id === 'fatv') (AGDR.guardaHorario || []).forEach((f) => f()); };
  AGDR.porCampo = (i, v) => { if (!i || i.value === v) return; guarda(i); i.value = v; i.setCustomValidity(''); avisa(i); }; AGDR.lerDia = lerData; AGDR.maisDias = maisDias;
  function fechar() { if (POP) POP.remove(); POP = null; ALVO = null; HORA = null; }
  function porHora(campo) {
    if (!POP || !campo) return;
    const hh = POP.querySelector('.dp-hh').value, mm = POP.querySelector('.dp-mm').value;
    const v = hh ? hh + ':' + (mm || '00') : '';
    if (campo.value !== v) { guarda(campo); campo.value = v; avisa(campo); }
    if (hh && !mm) POP.querySelector('.dp-mm').value = '00';
  }
  function porData(s) { const i = ALVO; if (i.value !== s) { guarda(i); i.value = s; i.setCustomValidity(''); avisa(i); } }

  document.addEventListener('click', (e) => {
    if (!POP) return;
    if (!POP.contains(e.target)) { if (e.target !== ALVO) fechar(); return; }
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.dpN) { VISTA = new Date(VISTA.getFullYear(), VISTA.getMonth() + +b.dataset.dpN, 1); desenhar(); posicionar(); return; }
    if (b.dataset.dpD) {
      porData(b.dataset.dpD);
      if (HORA) { if (!HORA.value && POP.querySelector('.dp-hh').value) porHora(HORA); const d = lerData(b.dataset.dpD); VISTA = new Date(d.getFullYear(), d.getMonth(), 1); desenhar(); posicionar(); } else { const i = ALVO; fechar(); i.focus(); }
      return;
    }
    const x = b.dataset.dpX, i = ALVO;
    if (b.dataset.dpIr) { porData(b.dataset.dpIr); if (HORA) { const d = lerData(i.value); VISTA = new Date(d.getFullYear(), d.getMonth(), 1); desenhar(); posicionar(); } else { fechar(); i.focus(); } }
    else if (x === 'agora') { const [ah, am] = INTL.agora().split(':'); POP.querySelector('.dp-hh').value = ah; const mm = POP.querySelector('.dp-mm'); const m = am; if (![...mm.options].some((o) => o.value === m)) mm.insertAdjacentHTML('beforeend', '<option>' + m + '</option>'); mm.value = m; porHora(i); fechar(); i.focus(); }
    else if (x === 'limpar') { if (i.dataset.dp === 'time') { i.value = ''; avisa(i); } else { porData(''); if (HORA && HORA.value) { HORA.value = ''; avisa(HORA); } } fechar(); i.focus(); }
    else if (x === 'ok') { if (i.dataset.dp === 'time') porHora(i); else if (HORA) porHora(HORA); fechar(); i.focus(); }
  }, true);
  document.addEventListener('change', (e) => {
    if (!POP || !POP.contains(e.target)) return;
    const t = e.target;
    if (t.classList.contains('dp-m') || t.classList.contains('dp-a')) { VISTA = new Date(+POP.querySelector('.dp-a').value, +POP.querySelector('.dp-m').value, 1); desenhar(); posicionar(); }
    else if (t.classList.contains('dp-hh') || t.classList.contains('dp-mm')) porHora(ALVO.dataset.dp === 'time' ? ALVO : HORA);
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && POP) { e.preventDefault(); e.stopPropagation(); const i = ALVO; fechar(); if (i) i.focus(); } }, true);
  document.addEventListener('focusin', (e) => { if (POP && !POP.contains(e.target) && e.target !== ALVO) fechar(); });
  (AGDR.sobrepostos = AGDR.sobrepostos || []).push({ abertos: () => (POP ? [POP] : []), dentro: (t) => t === ALVO, fecha: () => { const i = ALVO, f = POP.contains(document.activeElement); fechar(); if (f && i) i.focus(); } });
  addEventListener('resize', posicionar);
  // a caixa «Data» das páginas abre dentro do ecrã, seja qual for o sítio do botão
  const caixa = () => document.querySelectorAll('.per-p').forEach((x) => {
    x.style.left = x.style.right = ''; if (getComputedStyle(x).position !== 'absolute') return; const r = x.getBoundingClientRect(), m = document.querySelector('main'), e = Math.max(8, m ? m.getBoundingClientRect().left + 8 : 8); if (r.left >= e && r.right <= innerWidth - 8) return;
    const pai = (x.offsetParent || document.body).getBoundingClientRect(), v = Math.max(8, Math.min(Math.max(e, pai.left), innerWidth - r.width - 8)); x.style.right = 'auto'; x.style.left = v - pai.left + 'px';
  });
  new MutationObserver((ms) => { if (ms.some((m) => [...m.addedNodes].some((n) => n.nodeType === 1 && (n.matches('.per-p') || n.querySelector('.per-p'))))) caixa(); }).observe(document.documentElement, { childList: true, subtree: true });
  addEventListener('resize', caixa);
  document.addEventListener('scroll', (e) => { if (POP && !POP.contains(e.target)) posicionar(); }, true);

  // ---------- «Escolher ficheiros»: caixa com ícone, no design do sistema, que também aceita arrastar ----------
  const cssF = '.fz{position:relative;display:flex;align-items:center;gap:12px;border:1.5px dashed #b7dcc4;border-radius:12px;background:#f6fbf8;padding:12px 14px;margin-top:8px;color:var(--ink,#444);transition:background .15s,border-color .15s}'
    + '.fz:hover,.fz.sobre{background:var(--g3,#e7f5ec);border-color:var(--g,#37a864)}.fz:focus-within{box-shadow:0 0 0 3px rgba(55,168,100,.25)}'
    + '.fz-ic{width:40px;height:40px;border-radius:50%;background:#fff;border:1px solid #cfe9d9;display:flex;align-items:center;justify-content:center;flex:none}'
    + '.fz-t{display:flex;flex-direction:column;min-width:0}.fz-t b{color:var(--g2,#2c8f53);font-weight:600}.fz-t small{color:var(--mut,#8a8f8b);font-size:12px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}'
    + '.fz input[type=file]{position:absolute;inset:0;width:100%;height:100%;opacity:0;cursor:pointer;border:0!important;padding:0!important}';
  const stF = document.createElement('style'); stF.textContent = cssF; document.head.appendChild(stF);
  const ICF = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 18a4.5 4.5 0 0 1-.6-8.96A6 6 0 0 1 18 8.5a4 4 0 0 1 0 8H17" stroke="#37a864"/><path d="M12 12v8M9 15l3-3 3 3" stroke="#f5b400"/></svg>';
  function zona(i) {
    if (i.dataset.fz || i.hidden || i.closest('label') || i.closest('.fz')) return;
    i.dataset.fz = '1';
    const w = document.createElement('div'); w.className = 'fz';
    const varios = i.multiple;
    w.innerHTML = '<span class="fz-ic">' + ICF + '</span><span class="fz-t"><b>' + (varios ? 'Escolher ficheiros' : 'Escolher ficheiro') + '</b><small>ou arraste-' + (varios ? 'os' : 'o') + ' para aqui</small></span>';
    i.parentNode.insertBefore(w, i); w.appendChild(i);
    i.removeAttribute('style');
    if (!i.getAttribute('aria-label')) i.setAttribute('aria-label', varios ? 'Escolher ficheiros' : 'Escolher ficheiro');
    const sm = w.querySelector('small'), orig = sm.textContent;
    i.addEventListener('change', () => { const n = i.files ? i.files.length : 0; sm.textContent = n ? (n === 1 ? i.files[0].name : n + ' ficheiros escolhidos') : orig; });
    ['dragenter', 'dragover'].forEach((ev) => i.addEventListener(ev, () => w.classList.add('sobre')));
    ['dragleave', 'drop'].forEach((ev) => i.addEventListener(ev, () => w.classList.remove('sobre')));
  }
  const varrerF = (r) => (r.querySelectorAll ? r : document).querySelectorAll('input[type="file"]').forEach(zona);
  new MutationObserver((ms) => { for (const m of ms) for (const n of m.addedNodes) if (n.nodeType === 1 && (n.matches('input[type="file"]') || n.querySelector('input[type="file"]'))) varrerF(n.matches('input[type="file"]') ? n.parentNode : n); })
    .observe(document.documentElement, { childList: true, subtree: true });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => varrerF(document)); else varrerF(document);

  window.AGDP = { montar, varrer, lerData, lerHora };
})();
