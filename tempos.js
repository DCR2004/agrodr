// AgroDR · registo de tempos de trabalho (contas, sem ecrã: global TT).
// Para cada trabalhador e dia: início, intervalos, fim e horas, a partir do que já está registado. Nada é inventado:
//  · ordens de trabalho: as horas em que a equipa carregou em iniciar, pausa, retomar e terminar;
//  · caderno de campo: horas de início e de fim da linha de mão de obra (ou do registo) e a pausa de cada dia;
//  · correção de um dia (coleção «presenca», campo turnos): manda sobre o resto desse dia.
// O mesmo período em dois registos conta uma vez. O que falta para o registo ficar completo sai em «avisos».
// Em Portugal: artigos 202.º (registo de tempos de trabalho) e 213.º (intervalo de descanso) do Código do Trabalho.
(function (raiz) {
  'use strict';
  const node = typeof require !== 'undefined', CC = typeof C !== 'undefined' ? C : node ? require('./calc.js') : null; if (!CC) return;
  const N = CC.N, TT = {}, addD = CC.addDays, DIA = 1440, FOLGA = 1;
  const vazio = (v) => v === undefined || v === null || v === '';
  TT.min = (h) => { const m = /^(\d{1,2}):(\d{2})/.exec(String(h == null ? '' : h)); return m ? +m[1] * 60 + +m[2] : null; };
  TT.hhmm = (m) => { const x = ((Math.round(m) % DIA) + DIA) % DIA; return String(Math.floor(x / 60)).padStart(2, '0') + ':' + String(x % 60).padStart(2, '0'); };
  TT.dur = (m) => { const t = Math.round(Math.abs(m)); return (m < -0.5 ? '−' : '') + Math.floor(t / 60) + 'h' + String(t % 60).padStart(2, '0'); };
  const utc = (d) => Date.parse(String(d).slice(0, 10) + 'T00:00:00Z'), nDias = (a, b) => Math.round((utc(b) - utc(a)) / 864e5) + 1;
  // período do relógio; um fim antes do início é trabalho de noite, que acaba no dia seguinte
  const periodo = (i, f) => { const a = TT.min(i), b = TT.min(f); return a == null || b == null || a === b ? null : [a, b > a ? b : b + DIA]; };
  TT.seg = (d) => addD(d, -((new Date(utc(d)).getUTCDay() + 6) % 7)); // segunda-feira dessa semana
  TT.semana = (d) => { const q = new Date(utc(addD(TT.seg(d), 3))), j = Date.UTC(q.getUTCFullYear(), 0, 1); return Math.floor((q - j) / 864e5 / 7) + 1; }; // número ISO da semana
  TT.fimMes = (mes) => { const [a, m] = mes.split('-').map(Number); return mes + '-' + String(new Date(Date.UTC(a, m, 0)).getUTCDate()).padStart(2, '0'); };

  // períodos trabalhados numa ordem de trabalho: [{ d, i, f }], cada um no dia em que começou
  TT.daOrdem = (o) => {
    const out = []; let ini = null;
    const fecha = (em) => { if (ini == null) return; const a = Date.parse(ini), b = Date.parse(em); if (b > a) { const l = INTL.local(ini), i = TT.min(l.hora); out.push({ d: l.data, i, f: i + Math.round((b - a) / 6e4) }); } ini = null; };
    (o.eventos || []).slice().sort((x, y) => Date.parse(x.em) - Date.parse(y.em)).forEach((e) => { if (e.t === 'inicio' || e.t === 'retoma') { fecha(e.em); ini = e.em; } else fecha(e.em); });
    return out;
  };

  // Map trabalhador → Map dia → registo do dia; o: { trab: Set de trabalhadores }
  TT.registo = (S, cfg, de, ate, o) => {
    const R = new Map(), so = o && o.trab, ordens = new Map((S.ordem || []).map((x) => [x.id, x])), usadas = new Set();
    const dia = (t, d) => { if (!t || d < de || d > ate || (so && !so.has(t))) return null; if (!R.has(t)) R.set(t, new Map()); const m = R.get(t); if (!m.has(d)) m.set(d, { t, d, ent: [], so: 0, cad: 0, regs: new Set(), varios: false }); return m.get(d); };
    const daEquipa = (ord, ts, reg) => { TT.daOrdem(ord).forEach((p) => ts.forEach((t) => { const x = dia(t, p.d); if (!x) return; x.ent.push({ i: p.i, f: p.f, sem: 0, o: 'Ordem de trabalho' }); x.cad += p.f - p.i; if (reg) x.regs.add(reg); })); };
    (S.atv || []).forEach((a) => {
      if (!a.data || !(a.trab || []).length) return;
      const ord = a.ordem && ordens.get(a.ordem);
      if (ord) { usadas.add(ord.id); if (TT.daOrdem(ord).length) { daEquipa(ord, [...new Set(a.trab.map((l) => l.t).filter(Boolean))], a.id); return; } }
      a.trab.forEach((l) => {
        const d0 = String(l.dia || a.data).slice(0, 10), d1 = String(l.dia_fim || (l.dia ? l.dia : a.data_fim) || d0).slice(0, 10), vao = d1 > d0 ? nDias(d0, d1) : 1;
        if (d0 > ate) return;
        const n = Math.max(1, vazio(l.dias) ? vao : Math.ceil(N(l.dias))), h = Math.round(N(l.h) * 60 / n); if (!(h > 0)) return;
        const p = periodo(l.ini, l.fim) || periodo(a.hora_ini, a.hora_fim);
        for (let k = 0; k < n; k++) {
          const x = dia(l.t, addD(d0, k)); if (!x) continue;
          x.regs.add(a.id); x.cad += h; if (vao > 1 && vao !== n) x.varios = true;
          if (!p) { x.so += h; continue; }
          x.ent.push({ i: p[0], f: p[1], sem: Math.max(0, p[1] - p[0] - h), o: 'Caderno de campo' });
        }
      });
    });
    // ordens ainda em curso: contam os períodos já fechados
    ordens.forEach((ord) => { if (!usadas.has(ord.id) && ord.estado !== 'terminada') daEquipa(ord, ord.trab || []); });
    (S.presenca || []).forEach((p) => { if (!p.data || !p.trab) return; const d = String(p.data).slice(0, 10); if (!vazio(p.entrada) || Array.isArray(p.turnos) || p.justificacao) { const x = dia(p.trab, d); if (x) (x.corr = x.corr || []).push(p); } });
    R.forEach((m) => m.forEach((x, d) => { fecha(x, cfg || {}); if (!x.turnos.length && !x.horas && !x.just && !x.corrigido) m.delete(d); }));
    R.forEach((m, t) => { if (!m.size) R.delete(t); });
    return R;
  };

  function fecha(x, cfg) {
    const av = []; let ent = x.ent, so = x.so; x.just = ''; x.notas = ''; x.corrigido = false;
    (x.corr || []).forEach((p) => {
      if (p.justificacao) x.just = p.justificacao; if (p.notas) x.notas = p.notas;
      const ts = Array.isArray(p.turnos) ? p.turnos.map((t) => periodo(t.i, t.f)).filter(Boolean).map(([i, f]) => ({ i, f, sem: 0 })) : (() => { const q = periodo(p.entrada, p.saida); return q ? [{ i: q[0], f: q[1], sem: Math.max(0, N(p.pausa_min)) }] : null; })();
      if (ts) { ent = x.corrigido ? ent.concat(ts) : ts; so = 0; x.corrigido = true; x.corr_id = p.id; }
    });
    // junta os períodos que se cruzam; a pausa sem hora de um deles vale para o conjunto
    const bl = []; let soma = 0;
    ent.slice().sort((a, b) => a.i - b.i || a.f - b.f).forEach((e) => { soma += e.f - e.i; const u = bl[bl.length - 1]; if (u && e.i <= u.f) { u.f = Math.max(u.f, e.f); u.sem = Math.max(u.sem, e.sem); } else bl.push({ i: e.i, f: e.f, sem: e.sem }); });
    const uniao = bl.reduce((t, b) => t + b.f - b.i, 0), pi = TT.min(cfg.mo_pausa_ini), T = [];
    let sem = 0;
    bl.forEach((b) => { const s = Math.round(b.sem); if (s > FOLGA && pi != null && pi > b.i && pi + s < b.f) T.push({ i: b.i, f: pi }, { i: pi + s, f: b.f }); else { if (s > FOLGA) sem += s; T.push({ i: b.i, f: b.f, sem: s > FOLGA ? s : 0 }); } });
    x.turnos = T.map((t) => ({ i: t.i, f: t.f })); x.sem = sem; x.so = so;
    x.pausas = T.slice(1).map((t, i) => ({ i: T[i].f, f: t.i })).filter((p) => p.f > p.i);
    x.horas = T.reduce((t, b) => t + b.f - b.i, 0) - sem + so;
    x.origem = x.corrigido ? 'Corrigido' : [...new Set(ent.map((e) => e.o).concat(so ? ['Caderno de campo'] : []))].join(' + ');
    if (so) av.push({ c: 'hora', m: so });
    if (sem) av.push({ c: 'pausa', m: sem });
    if (!x.corrigido) {
      if (soma - uniao > 5) av.push({ c: 'sobre', m: x.cad });
      else if (x.cad - x.horas > 5) av.push({ c: 'mais', m: x.cad });
      if (x.varios) av.push({ c: 'dias' });
    }
    const max = x.horas > 600 ? 360 : 300;
    if (INTL.eDe('PT') && T.some((b) => !b.sem && b.f - b.i > max)) av.push({ c: 'seguidas', m: max });
    x.avisos = av;
  }
  TT.avisoTxt = (a) => ({
    hora: 'Faltam as horas de início e de fim de ' + TT.dur(a.m || 0),
    pausa: 'Intervalo de ' + TT.dur(a.m || 0) + ' sem a hora indicada',
    sobre: 'Registos à mesma hora: o caderno soma ' + TT.dur(a.m || 0) + ', aqui contam uma vez',
    mais: 'O caderno tem ' + TT.dur(a.m || 0) + ', mais do que o horário',
    dias: 'Registo de vários dias, sem dizer em quais trabalhou',
    seguidas: 'Mais de ' + (a.m || 300) / 60 + ' horas seguidas sem intervalo',
  }[a.c] || '');
  TT.AVISO_CURTO = { hora: 'Sem horas', pausa: 'Intervalo sem hora', sobre: 'Horas sobrepostas', mais: 'Horas a mais no caderno', dias: 'Vários dias', seguidas: 'Sem intervalo' };

  // Folha de um trabalhador num mês: os dias, os totais de cada semana (com os dias da semana que são de outro mês) e o total do mês
  TT.folha = (S, cfg, t, mes, R0) => {
    const de = mes + '-01', ate = TT.fimMes(mes), ini = TT.seg(de), fim = addD(TT.seg(ate), 6), m = (R0 || TT.registo(S, cfg, ini, fim, { trab: new Set([t]) })).get(t) || new Map();
    const todos = [...m.values()].sort((a, b) => String(a.d || '').localeCompare(String(b.d || ''))), dias = todos.filter((x) => x.d >= de && x.d <= ate), sem = new Map();
    todos.forEach((x) => { const s = TT.seg(x.d); if (s < ini || s > fim) return; if (!sem.has(s)) sem.set(s, { seg: s, dom: addD(s, 6), n: TT.semana(s), min: 0, fora: 0 }); const w = sem.get(s); w.min += x.horas; if (x.d < de || x.d > ate) w.fora += x.horas; });
    const semanas = [...sem.values()].filter((w) => dias.some((x) => x.d >= w.seg && x.d <= w.dom));
    return { t, mes, dias, semanas, min: dias.reduce((u, x) => u + x.horas, 0), nd: dias.filter((x) => x.horas > 0).length, av: dias.filter((x) => x.avisos.length).length };
  };
  // Todos os trabalhadores num mês (uma só passagem pelos registos)
  TT.mes = (S, cfg, mes, trab) => {
    const R = TT.registo(S, cfg, TT.seg(mes + '-01'), addD(TT.seg(TT.fimMes(mes)), 6), trab ? { trab } : null);
    return [...R.keys()].map((t) => TT.folha(S, cfg, t, mes, R)).filter((f) => f.dias.length);
  };
  // meses com trabalho registado, do mais recente para o mais antigo
  TT.meses = (S) => { const s = new Set(); (S.atv || []).forEach((a) => { if (a.data && (a.trab || []).length) { s.add(String(a.data).slice(0, 7)); if (a.data_fim) s.add(String(a.data_fim).slice(0, 7)); } }); (S.presenca || []).forEach((p) => { if (p.data) s.add(String(p.data).slice(0, 7)); }); return [...s].sort().reverse(); };
  // início e fim de um dia, para mostrar
  TT.iniTxt = (x) => (x.turnos.length ? TT.hhmm(x.turnos[0].i) : '');
  TT.fimTxt = (x) => { const u = x.turnos[x.turnos.length - 1]; return u ? TT.hhmm(u.f) : ''; };
  TT.diaSeg = (x) => { const u = x.turnos[x.turnos.length - 1]; return !!u && u.f > DIA; };
  TT.pausasTxt = (x, h) => x.pausas.map((p) => h(TT.hhmm(p.i)) + '–' + h(TT.hhmm(p.f)));

  raiz.TT = TT;
  if (typeof module !== 'undefined' && module.exports) module.exports = TT;
})(typeof window !== 'undefined' ? window : globalThis);
