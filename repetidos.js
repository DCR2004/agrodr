// AgroDR · registos repetidos (cálculo, sem interface).
// Um registo é «repetido» quando já existe outro que descreve o mesmo trabalho, documento, compra, venda ou custo:
//  · caderno: mesmo tipo, mesmo dia, pelo menos uma subparcela em comum e o mesmo produto; sem produtos, a mesma operação com a mesma
//    máquina em horas que se cruzam, ou com a mesma pessoa e as mesmas horas; uma tarefa do trator é repetida quando a mesma pessoa
//    ou máquina já tem esse trabalho registado nesse dia à mesma hora;
//  · documentos: a mesma entidade com o mesmo número; sem número, a mesma data e o mesmo total;
//  · compras, vendas, custos, receitas e investimentos soltos: mesma data, mesma coisa e mesma quantidade ou valor;
//  · fichas (entidades, produtos, trabalhadores e máquinas): o mesmo nome, NIF ou número de autorização.
// Nada é apagado nem impedido: quem regista decide. Quando confirma que não é repetido, o par fica em «rep_ok» e não volta a ser perguntado.
(function (raiz, Cg) {
  'use strict';
  const C = Cg || (typeof require !== 'undefined' ? require('./calc.js') : null);
  const RP = {}, N = (v) => C.N(v), vazio = (v) => v == null || v === '';
  // os mesmos textos (nomes, números de documento) comparam-se milhares de vezes em cada página: cada um só se prepara uma vez
  const lembra = (f) => { const m = new Map(); return (s) => { const k = String(s == null ? '' : s); let v = m.get(k); if (v === undefined) { if (m.size > 20000) m.clear(); v = f(k); m.set(k, v); } return v; }; };
  const norm = lembra((s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim());
  const cod = lembra((s) => norm(s).replace(/[^a-z0-9]/g, ''));
  const igualN = (a, b) => Math.abs(N(a) - N(b)) < 0.005;
  const comum = (a, b) => (a || []).some((x) => (b || []).includes(x));
  const semSubs = (a, b) => !(a.subs || []).length && !(b.subs || []).length;
  // iguais, ou um deles por preencher
  const ouVazio = (a, b, f) => vazio(a) || vazio(b) || (f || ((x, y) => norm(x) === norm(y)))(a, b);
  RP.COLS = ['atv', 'doc', 'compra', 'venda', 'custo', 'receita', 'inv'];
  RP.NOME = { atv: 'registo', doc: 'documento', compra: 'compra', venda: 'venda', custo: 'custo', receita: 'receita', inv: 'investimento' };

  // ---------- caderno de campo ----------
  const ids = (xs, k) => (xs || []).map((l) => l[k]).filter(Boolean);
  const mesmaHora = (a, b) => !vazio(a.hora_ini) && !vazio(b.hora_ini) && a.hora_ini === b.hora_ini;
  const outraHora = (a, b) => !vazio(a.hora_ini) && !vazio(b.hora_ini) && a.hora_ini !== b.hora_ini;
  const comHoras = (a, b) => !vazio(a.hora_ini) && !vazio(a.hora_fim) && !vazio(b.hora_ini) && !vazio(b.hora_fim);
  // linhas da mesma pessoa ou máquina com as mesmas horas (ou com as horas por preencher numa delas)
  const mesmasH = (xs, ys, k) => (xs || []).some((x) => x[k] && (ys || []).some((y) => y[k] === x[k] && (!N(x.h) || !N(y.h) || igualN(x.h, y.h))));
  // a mesma máquina não faz duas vezes a mesma operação à mesma hora; a mesma pessoa pode repeti-la no dia, mas não com as mesmas horas
  const mesmaGente = (a, b) => {
    const ta = ids(a.trab, 't'), tb = ids(b.trab, 't'), ma = ids(a.maq, 'm'), mb = ids(b.maq, 'm');
    if (ma.length && mb.length && comHoras(a, b)) return comum(ma, mb) && a.hora_ini < b.hora_fim && b.hora_ini < a.hora_fim;
    if (outraHora(a, b)) return false;
    if (ma.length && mb.length) return mesmasH(a.maq, b.maq, 'm');
    if (ta.length && tb.length) return mesmasH(a.trab, b.trab, 't');
    return true;
  };
  // tarefa registada pelo trator (importada) do mesmo trabalho que já está num registo de campo: muda o tipo e às vezes não traz a subparcela
  const deTrator = (o) => o.origem === 'trator';
  RP.deTrator = deTrator;
  // (o registo pode estar sem pessoas nem máquinas: as horas ficaram na tarefa do trator)
  const emMin = (h) => N(String(h).slice(0, 2)) * 60 + N(String(h).slice(3, 5));
  const tarefaDe = (a, b) => {
    const [t, r] = deTrator(a) ? [a, b] : [b, a];
    if (!comHoras(t, r) || norm(t.operacao) !== norm(r.operacao) || !(!(t.subs || []).length || !(r.subs || []).length || comum(t.subs, r.subs))) return false;
    const [i, f, ri, rf] = [t.hora_ini, t.hora_fim, r.hora_ini, r.hora_fim].map(emMin), junto = Math.min(f, rf) - Math.max(i, ri); if (!(junto > 0)) return false;
    const ponta = i === ri || f === rf, tr = ids(r.trab, 't'), mr = ids(r.maq, 'm');
    if (!tr.length && !mr.length) return ponta;
    return (comum(ids(t.trab, 't'), tr) || comum(ids(t.maq, 'm'), mr)) && (ponta || junto >= (f - i) * 0.75);
  };
  const atv = (a, b) => {
    if (deTrator(a) !== deTrator(b)) return tarefaDe(a, b);
    if (a.tipo !== b.tipo) return false;
    if (a.regadr && b.regadr) return false; // chegam do RegaDR com o seu próprio número: nunca se repetem
    if (!(comum(a.subs, b.subs) || semSubs(a, b))) return false;
    const pa = ids(a.prods, 'p'), pb = ids(b.prods, 'p'), mesmaOp = norm(a.operacao) === norm(b.operacao);
    if (a.tipo === 'rega' || (a.tipo === 'fertilizacao' && /fertirrega/.test(norm(a.operacao) + norm(b.operacao)))) {
      // várias regas no mesmo dia são normais: só é repetida à mesma hora, ou sem hora e com a mesma duração, água ou produtos
      if (!mesmaOp || outraHora(a, b) || !ouVazio(a.setor, b.setor)) return false;
      if (mesmaHora(a, b)) return true;
      const k = ['horas_rega', 'm3'].filter((x) => N(a[x]) > 0 && N(b[x]) > 0); if (k.length) return k.every((x) => igualN(a[x], b[x]));
      return comum(pa, pb);
    }
    if (a.tipo === 'colheita') return ouVazio(a.fruta, b.fruta) && ouVazio(a.lote, b.lote) && !outraHora(a, b) && N(a.kg) > 0 && igualN(a.kg, b.kg);
    if (a.tipo === 'contador') return a.contador_id === b.contador_id && igualN(a.leitura, b.leitura);
    if (a.tipo === 'analise') return ouVazio(a.tipo_analise, b.tipo_analise) && ouVazio(a.an_ref, b.an_ref) && ouVazio(a.lab, b.lab) && ouVazio(a.notas, b.notas);
    if (pa.length && pb.length) return comum(pa, pb);
    if (pa.length || pb.length) return mesmaOp && mesmaHora(a, b);
    if (!mesmaOp || !mesmaGente(a, b)) return false;
    // observações e operações sem pessoas nem máquinas: as notas podem dizer que são coisas diferentes
    return ids(a.trab, 't').length + ids(a.maq, 'm').length > 0 || ouVazio(a.notas, b.notas);
  };

  // ---------- documentos e valores ----------
  const mesmaEnt = (a, b) => (a.ent && a.ent === b.ent) || (cod(a.nif) && cod(a.nif) === cod(b.nif)) || (norm(a.entidade) && norm(a.entidade) === norm(b.entidade));
  RP.totalDoc = (d) => { if (!vazio(d.valor_iva)) return N(d.valor_iva); const ls = [...(d.linhas || []), ...(d.servicos || [])]; return ls.length ? ls.reduce((t, l) => t + (vazio(l.valor_iva) ? N(l.valor) * (1 + N(l.iva) / 100) : N(l.valor_iva)), 0) : N(d.valor); };
  // as embalagens (palotes…) contam para saber se é o mesmo documento, estejam na linha antiga a 0 € ou no seu lugar
  const E0 = C.embIx(null), embTx = (o) => C.embTxt(C.embsDoc(o, E0)), mesmasEmbs = (a, b) => !!embTx(a) && embTx(a) === embTx(b);
  const doc = (a, b) => {
    if (a.mov !== b.mov || !mesmaEnt(a, b)) return false;
    if (norm(a.tipo_doc) !== norm(b.tipo_doc)) return false; // a guia e a fatura da mesma venda são dois documentos
    if (cod(a.codigo) && cod(b.codigo)) {
      if (cod(a.codigo) !== cod(b.codigo)) return false;
      // um movimento interno pode ter várias entradas com o mesmo número: só se repete com o mesmo produto e a mesma quantidade
      return !/movimento interno/.test(norm(a.tipo_doc)) || mesmasEmbs(a, b) || (a.linhas || []).some((x) => (b.linhas || []).some((y) => (x.p && x.p === y.p || norm(x.produto) === norm(y.produto)) && igualN(x.quantidade, y.quantidade)));
    }
    if (C.ehDocEmb(a, E0) && C.ehDocEmb(b, E0)) return a.data === b.data && mesmasEmbs(a, b) && !/movimento interno/.test(norm(a.tipo_doc));
    return a.data === b.data && Math.abs(RP.totalDoc(a)) > 0 && igualN(RP.totalDoc(a), RP.totalDoc(b));
  };
  // documento de que nasceu a compra, a venda, o custo… (ligado ou, nos importados, no próprio id): essas linhas comparam-se pelo documento
  const docDe = (o) => o.doc_id || ((/^(wc-(?:compra|venda)-.+)-\d+$/.exec(o.id || '') || [])[1] || '');
  const soltos = (a, b) => !(docDe(a) && docDe(b));
  const TESTE = {
    atv, doc,
    compra: (a, b) => soltos(a, b) && a.prod === b.prod && igualN(a.q, b.q) && N(a.q) !== 0 && ouVazio(a.fornecedor, b.fornecedor) && ouVazio(a.doc, b.doc, (x, y) => cod(x) === cod(y)) && (!N(a.valor) || !N(b.valor) || igualN(a.valor, b.valor)),
    venda: (a, b) => soltos(a, b) && norm(a.fruta) === norm(b.fruta) && igualN(a.kg, b.kg) && ouVazio(a.cliente, b.cliente) && ouVazio(a.doc, b.doc, (x, y) => cod(x) === cod(y)) && ouVazio(a.lote, b.lote) && (!N(a.valor) || !N(b.valor) || igualN(a.valor, b.valor)) && (N(a.kg) > 0 || N(a.valor) > 0),
    custo: (a, b) => soltos(a, b) && N(a.valor) !== 0 && igualN(a.valor, b.valor) && norm(a.desc) === norm(b.desc) && norm(a.cat) === norm(b.cat) && ouVazio(a.fornecedor, b.fornecedor) && ouVazio(a.doc, b.doc, (x, y) => cod(x) === cod(y)) && (comum(a.subs, b.subs) || !(a.subs || []).length || !(b.subs || []).length),
    receita: (a, b) => soltos(a, b) && N(a.valor) !== 0 && igualN(a.valor, b.valor) && norm(a.desc) === norm(b.desc),
    inv: (a, b) => soltos(a, b) && N(a.valor) !== 0 && igualN(a.valor, b.valor) && norm(a.desc) === norm(b.desc),
  };
  const aceite = (a, b) => (a.rep_ok || []).includes(b.id) || (b.rep_ok || []).includes(a.id);
  RP.par = (col, a, b) => !!TESTE[col] && (col === 'doc' || a.data === b.data) && !!TESTE[col](a, b);

  // registos já guardados iguais a «o» (que pode ainda não ter id)
  RP.iguais = (S, col, o) => (!TESTE[col] ? [] : (S[col] || []).filter((x) => x.id !== o.id && !aceite(o, x) && RP.par(col, o, x)));
  // ao editar: só os que passaram a ser iguais com a alteração feita agora
  RP.novos = (S, col, o, velho) => { const xs = RP.iguais(S, col, o); return velho ? xs.filter((x) => !RP.par(col, velho, x)) : xs; };

  // junta em grupos os registos iguais dois a dois; «chaves» diz em que baldes se procura cada registo
  const porIdade = (a, b) => String(a.criado || '').localeCompare(String(b.criado || '')) || String(a.id).localeCompare(String(b.id));
  const agrupar = (col, rs, chaves, par) => {
    const baldes = new Map(), pai = new Map(), raizDe = (i) => { while (pai.get(i) !== i) i = pai.get(i); return i; };
    rs.forEach((o) => chaves(o).forEach((k) => { if (!baldes.has(k)) baldes.set(k, []); baldes.get(k).push(o); }));
    baldes.forEach((b) => { for (let i = 0; i < b.length; i++) for (let j = i + 1; j < b.length; j++) { const x = b[i], y = b[j]; if (x === y || aceite(x, y) || !par(x, y)) continue; [x, y].forEach((z) => { if (!pai.has(z.id)) pai.set(z.id, z.id); }); pai.set(raizDe(x.id), raizDe(y.id)); } });
    if (!pai.size) return [];
    const g = new Map(), por = new Map(rs.map((o) => [o.id, o]));
    [...pai.keys()].forEach((id) => { const r = raizDe(id); if (!g.has(r)) g.set(r, []); g.get(r).push(por.get(id)); });
    return [...g.values()].map((xs) => ({ col, rs: xs.sort(porIdade) }));
  };
  // no caderno, cada tarefa do trator junta-se só ao registo que lhe está mais perto: nunca liga entre si dois trabalhos diferentes
  const gruposAtv = (rs, ks) => {
    const par = (x, y) => RP.par('atv', x, y), campo = rs.filter((o) => !deTrator(o)), gs = agrupar('atv', campo, ks, par), pares = new Map(), livres = [], dia = new Map(), M = emMin;
    if (campo.length === rs.length) return gs;
    campo.forEach((o) => { if (!dia.has(o.data)) dia.set(o.data, []); dia.get(o.data).push(o); });
    rs.filter(deTrator).forEach((t) => {
      const longe = (x) => Math.abs(M(x.hora_ini) - M(t.hora_ini)) + Math.abs(M(x.hora_fim) - M(t.hora_fim)) - (comum(x.subs, t.subs) ? 0.5 : 0);
      const xs = (dia.get(t.data) || []).filter((x) => !aceite(x, t) && par(x, t)); if (!xs.length) { livres.push(t); return; }
      const x = xs.reduce((m, y) => (longe(y) < longe(m) ? y : m)), g = pares.get(x); if (g) g.rs.push(t); else pares.set(x, { col: 'atv', rs: [x, t] });
    });
    return gs.concat([...pares.values()], agrupar('atv', livres, ks, par));
  };
  // grupos de repetidos que já existem: [{ col, rs: [registos, do mais antigo para o mais recente] }]
  RP.grupos = (S) => {
    const ks = (col) => (o) => (col === 'doc' ? ['d|' + (o.data || '')].concat(cod(o.codigo) ? ['n|' + cod(o.codigo)] : []) : !o.data ? [] : [o.data + (col === 'atv' ? '|' + o.tipo : '')]);
    return RP.COLS.flatMap((col) => (col === 'atv' ? gruposAtv(S.atv || [], ks('atv')) : agrupar(col, S[col] || [], ks(col), (x, y) => RP.par(col, x, y)))).sort((a, b) => String(b.rs[0].data || '').localeCompare(String(a.rs[0].data || '')));
  };

  // ---------- fichas repetidas ----------
  RP.FICHAS = ['ent', 'prod', 'trab', 'maq'];
  Object.assign(RP.NOME, { ent: 'entidade', prod: 'produto', trab: 'trabalhador', maq: 'máquina' });
  const nif = (o) => { const n = String(o.nif || '').replace(/\D/g, ''); return n.length >= 9 ? n.slice(-9) : ''; };
  const FICHA = {
    ent: { ks: (o) => [cod(o.nome) && 'n|' + cod(o.nome), nif(o) && 'f|' + nif(o)], par: (a, b) => (nif(a) && nif(b) ? nif(a) === nif(b) : !!cod(a.nome) && cod(a.nome) === cod(b.nome)) },
    prod: { ks: (o) => [cod(o.nome) && 'n|' + cod(o.nome)], par: (a, b) => ouVazio(a.tipo, b.tipo) && ouVazio(a.num_aut, b.num_aut, (x, y) => cod(x) === cod(y)) },
    trab: { ks: (o) => [cod(o.nome) && 'n|' + cod(o.nome), nif(o) && 'f|' + nif(o)], par: (a, b) => (nif(a) && nif(b) ? nif(a) === nif(b) : cod(a.nome) === cod(b.nome)) },
    maq: { ks: (o) => [cod(o.nome) && 'n|' + cod(o.nome)], par: (a, b) => ouVazio(a.tipo, b.tipo) && ouVazio(a.matricula, b.matricula, (x, y) => cod(x) === cod(y)) && ouVazio(a.num_serie, b.num_serie, (x, y) => cod(x) === cod(y)) },
  };
  RP.gruposFichas = (S) => RP.FICHAS.flatMap((col) => agrupar(col, S[col] || [], (o) => FICHA[col].ks(o).filter(Boolean), FICHA[col].par));
  // cópia de um registo com tudo o que apontava para a ficha «de» a apontar para «para» (o id em qualquer sítio; nas entidades, também o nome)
  const NOMES_ENT = ['cliente', 'fornecedor', 'entidade', 'lab', 'ent', 'prestador', 'empresa'];
  RP.trocarFicha = (col, o, de, para) => {
    let n = 0;
    const nome = col === 'ent' && de.nome && de.nome !== para.nome;
    const v = (x, k) => {
      if (typeof x === 'string') { if (x === de.id) { n++; return para.id; } if (nome && x === de.nome && NOMES_ENT.includes(k)) { n++; return para.nome; } return x; }
      if (Array.isArray(x)) { const n0 = n, ys = x.map((y) => v(y, k)); return n > n0 && ys.every((y) => typeof y === 'string') ? [...new Set(ys)] : ys; }
      if (x && typeof x === 'object') { const r = {}; Object.keys(x).forEach((q) => { if (q === de.id) { n++; if (r[para.id] === undefined && x[para.id] === undefined) r[para.id] = v(x[q], q); } else r[q] = v(x[q], q); }); return r; }
      return x;
    };
    const r = v(o, ''); return n ? r : null;
  };
  // registos que mudam se a ficha «de» passar a ser a «para»: [[coleção, registo novo, registo antigo]]
  RP.ligadosFicha = (S, col, de, para) => Object.keys(S).flatMap((c) => (Array.isArray(S[c]) ? S[c] : []).filter((o) => o && o.id && !(c === col && (o.id === de.id || o.id === para.id))).map((o) => [c, RP.trocarFicha(col, o, de, para), o]).filter((x) => x[1]));
  // ficha que fica, com o que só as outras têm; contactos diferentes ficam todos
  RP.juntarFicha = (col, fica, outros) => {
    const o = RP.juntar(fica, outros);
    if (col === 'ent') {
      const fs = [...new Set([fica, ...outros].flatMap((x) => String(x.funcoes || '').split(/\s*[,;]\s*/).concat(x.tipo || '')).filter(Boolean))], uteis = fs.filter((x) => x !== 'Outro');
      if (fs.length > 1) { o.funcoes = (uteis.length ? uteis : fs).join(', '); if (uteis.length && (!o.tipo || o.tipo === 'Outro')) o.tipo = uteis[0]; }
      const cs = [fica, ...outros].flatMap((x) => (Array.isArray(x.contactos) ? x.contactos : []));
      outros.forEach((x) => { const tel = String(x.telefone || '').trim(), em = String(x.email || '').trim(); if ((tel && norm(tel) !== norm(o.telefone)) || (em && norm(em) !== norm(o.email))) cs.push({ area: 'Geral', nome: x.contacto || x.nome || '', telefone: tel, email: em }); });
      const vistos = new Set(); const us = cs.filter((c) => { const k = [c.nome, c.telefone, c.email].map(norm).join('|'); if (vistos.has(k)) return false; vistos.add(k); return true; });
      if (us.length) o.contactos = us;
    }
    if (col === 'prod') { const t = [fica, ...outros].reduce((a, x) => a + N(x.stock_inicial), 0); if (t) o.stock_inicial = t; o.catalogos = [...new Set([fica, ...outros].flatMap((x) => x.catalogos || []))]; if (!o.catalogos.length) delete o.catalogos; }
    return o;
  };
  // produtos com unidades diferentes não se podem juntar: as quantidades deixavam de bater certo
  RP.podeJuntar = (col, rs) => col !== 'prod' || new Set(rs.map((o) => norm(o.unidade))).size === 1;

  // ---------- horas a mais ----------
  // A mesma pessoa (ou máquina) com mais horas num dia do que as do relógio. O horário que conta é o da própria linha, se o tiver; senão, o do registo.
  // Duas causas:
  //  · 'horario': os trabalhos foram a horas diferentes (um de manhã, outro à tarde), mas uma linha ficou com o dia inteiro;
  //  · 'igual': há dois trabalhos marcados para a mesma hora, com as horas todas em cada um.
  // Ficam de fora os trabalhos de vários dias e os registos que já aparecem como repetidos.
  // Devolve [{ data, rs, linhas: [{ k: 'trab'|'maq', id, h, real, causa, rs, ls: [{ a, l, h, novo }] }], h, hm, causa }], do dia mais recente para trás.
  const min = (x) => N(String(x).slice(0, 2)) * 60 + N(String(x).slice(3, 5));
  const LIN = { trab: 't', maq: 'm' }, FOLGA = 0.25;
  const inter = (i, f) => (!vazio(i) && !vazio(f) && min(f) > min(i) ? [min(i), min(f)] : null);
  const doReg = (a) => inter(a.hora_ini, a.hora_fim);
  const uniao = (xs) => { let t = 0, f = -1; xs.slice().sort((a, b) => a[0] - b[0]).forEach(([i, j]) => { if (i > f) t += j - i; else if (j > f) t += j - f; f = Math.max(f, j); }); return t / 60; };
  RP.horasAMais = (S) => {
    const dias = new Map(), fora = new Map(); // registo → pessoas e máquinas que já contam no registo de que é repetido
    RP.grupos({ atv: S.atv || [] }).forEach((g) => { const x = g.rs.find((o) => !deTrator(o)) || g.rs[0], tem = new Set(['trab', 'maq'].flatMap((k) => ids(x[k], LIN[k]).map((id) => k + '|' + id))); g.rs.forEach((o) => { if (o !== x) fora.set(o.id, tem); }); });
    (S.atv || []).forEach((a) => {
      if (!a.data || (a.data_fim && a.data_fim > a.data)) return;
      ['trab', 'maq'].forEach((k) => (a[k] || []).forEach((l) => {
        const id = l[LIN[k]], d = l.dia || a.data, t = inter(l.ini, l.fim) || doReg(a); if (!id || !N(l.h) || !t || (l.dia_fim && l.dia_fim > d) || (fora.has(a.id) && fora.get(a.id).has(k + '|' + id))) return;
        if (!dias.has(d)) dias.set(d, new Map()); const m = dias.get(d), q = k + '|' + id; if (!m.has(q)) m.set(q, []); m.get(q).push({ a, l, h: N(l.h), t });
      }));
    });
    const out = [];
    dias.forEach((por, data) => {
      const pai = new Map(), raizDe = (i) => { while (pai.get(i) !== i) i = pai.get(i); return i; }, ex = [];
      por.forEach((xs, q) => {
        const [k, id] = q.split(/\|(.*)/s); let bl = null; const blocos = [];
        xs.sort((x, y) => x.t[0] - y.t[0]).forEach((x) => { if (bl && x.t[0] < bl.f) { bl.ls.push(x); bl.f = Math.max(bl.f, x.t[1]); } else { bl = { i: x.t[0], f: x.t[1], ls: [x] }; blocos.push(bl); } });
        blocos.forEach((b) => {
          const h = b.ls.reduce((t, x) => t + x.h, 0), relogio = (b.f - b.i) / 60; if (h <= relogio + FOLGA) return;
          const rs = [...new Set(b.ls.map((x) => x.a))];
          // cada registo com as horas que cabem no seu horário: se assim já não se cruzam, era só o horário da linha que estava errado
          let ls = null, real = relogio, causa = 'igual';
          if (rs.every(doReg)) {
            // a mesma pessoa em duas linhas do registo: enche-se primeiro a que está dentro do horário dele
            const dentro = (x) => { const r = doReg(x.a); return Math.min(r[1], x.t[1]) - Math.max(r[0], x.t[0]); }, sai = (x) => dentro(x) < x.t[1] - x.t[0], nv = new Map();
            // uma linha fora do horário do registo não recebe o tempo que outra linha da mesma pessoa, a uma hora certa, já ocupa
            const resta = new Map(rs.map((a) => [a, (doReg(a)[1] - doReg(a)[0]) / 60 - xs.filter((x) => x.a === a && !b.ls.includes(x) && dentro(x) > 0 && b.ls.some((y) => y.a === a && sai(y))).reduce((t, x) => t + x.h, 0)]));
            b.ls.slice().sort((x, y) => dentro(y) - dentro(x)).forEach((x) => { const v = Math.round(Math.min(x.h, Math.max(0, resta.get(x.a))) * 100) / 100; nv.set(x, v); resta.set(x.a, resta.get(x.a) - v); });
            const y = b.ls.map((x) => ({ a: x.a, l: x.l, h: x.h, novo: nv.get(x) }));
            const n = y.reduce((t, x) => t + x.novo, 0); if (n <= uniao(rs.map(doReg)) + FOLGA && n < h - 0.005) { ls = y; real = n; causa = 'horario'; }
          }
          if (!ls) { let falta = Math.round(relogio * 100); ls = b.ls.map((x, i) => { const v = i === b.ls.length - 1 ? falta : Math.round(x.h * relogio / h * 100); falta -= v; return { a: x.a, l: x.l, h: x.h, novo: v / 100 }; }); }
          ex.push({ k, id, h, real, causa, rs, ls });
        });
      });
      ex.forEach((e) => { e.rs.forEach((a) => { if (!pai.has(a.id)) pai.set(a.id, a.id); }); e.rs.slice(1).forEach((a) => pai.set(raizDe(a.id), raizDe(e.rs[0].id))); });
      const g = new Map(); ex.forEach((e) => { const r = raizDe(e.rs[0].id); if (!g.has(r)) g.set(r, { data, rs: [], linhas: [], h: 0, hm: 0 }); const x = g.get(r); e.rs.forEach((a) => { if (!x.rs.includes(a)) x.rs.push(a); }); x.linhas.push(e); x[e.k === 'trab' ? 'h' : 'hm'] += e.h - e.real; });
      g.forEach((x) => { x.causa = x.linhas.every((e) => e.causa === 'horario') ? 'horario' : 'igual'; x.rs.sort((a, b) => String(a.hora_ini).localeCompare(String(b.hora_ini))); if (!x.rs.every((a) => (a.horas_ok || []).length && x.rs.every((b) => a.horas_ok.includes(b.id)))) out.push(x); });
    });
    return out.sort((a, b) => String(b.data).localeCompare(String(a.data)));
  };
  // cópias dos registos com as horas certas: as do horário de cada registo ou, quando estão à mesma hora, as do relógio repartidas na proporção das horas de cada um
  RP.repartir = (g) => {
    const cop = new Map(g.rs.map((a) => [a.id, JSON.parse(JSON.stringify(a))])), de = new Map(); // linha do registo → a mesma linha na cópia
    g.rs.forEach((a) => ['trab', 'maq'].forEach((k) => (a[k] || []).forEach((l, i) => de.set(l, cop.get(a.id)[k][i]))));
    g.linhas.forEach((e) => e.ls.forEach((x) => {
      const l = de.get(x.l), r = doReg(x.a), q = inter(x.l.ini, x.l.fim);
      // horas já certas, mas com um horário na linha fora do registo: fica o do registo, senão o aviso voltava
      if (x.novo === x.h) { if (e.causa === 'horario' && q && (q[0] < r[0] || q[1] > r[1])) { delete l.ini; delete l.fim; } return; }
      if (!(x.novo > 0)) { const xs = cop.get(x.a.id)[e.k]; xs.splice(xs.indexOf(l), 1); return; }
      // as horas por dia do formulário (dias, horas e pausa) acompanham; o horário da linha passa a ser o do registo
      l.h = x.novo; ['hd', 'pausa', 'dias'].forEach((k) => delete l[k]); if (e.causa === 'horario') { delete l.ini; delete l.fim; }
    }));
    return [...cop.values()];
  };

  // ---------- comparação lado a lado: [{ l: campo, v: [texto de cada registo], dif: há diferenças }] ----------
  const dt = (d) => (d ? INTL.data(String(d).slice(0, 10)) : '');
  const fq = (v) => INTL.loc(Math.round(N(v) * 1000) / 1000, 0, 3);
  // aux: { valor: (col, o) => texto com IVA, contador: { id → nome } }
  RP.comparar = (col, rs, ix, aux) => {
    const nm = (m, id) => ((ix[m] || {})[id] || {}).nome || '', junta = (xs) => xs.filter(Boolean).join(', '), un = (o) => (o.linhas || []).concat(o.servicos || []);
    const val = (o) => (aux && aux.valor ? aux.valor(col, o) : ''), hora = (o) => (o.hora_ini ? ' ' + o.hora_ini + (o.hora_fim ? '–' + o.hora_fim : '') : '');
    const subs = (o) => junta((o.subs || []).map((s) => nm('sub', s)).sort((a, b) => a.localeCompare(b, 'pt'))), quem = (o) => (o.id ? junta([o.criado_por || o.por || o.fonte, dt(o.criado || o.atualizado)]) : 'a guardar agora');
    const CAMPOS = {
      atv: [['Data', (o) => dt(o.data) + hora(o)], ['Trabalho', (o) => junta([C.TIPOS[o.tipo] || o.tipo, norm(o.operacao) !== norm(C.TIPOS[o.tipo]) ? o.operacao : ''])], ['Subparcelas', subs], ['Área trabalhada', (o) => { const h = C.areaAtv(o, ix); return h ? fq(h) + ' ha' : ''; }],
        ['Produtos', (o) => junta((o.prods || []).map((l) => (nm('prod', l.p) || '?') + ' ' + fq(l.q) + ' ' + (((ix.prod || {})[l.p] || {}).unidade || '')).map((x) => x.trim()))], ['Inimigo', (o) => o.alvo || ''], ['Calda', (o) => (N(o.calda) ? fq(o.calda) + ' L' : '')], ['Colheita', (o) => (N(o.kg) ? fq(o.kg) + ' kg' + (o.fruta ? ' de ' + o.fruta : '') : '')], ['Lote', (o) => o.lote || ''],
        ['Rega', (o) => junta([N(o.horas_rega) ? fq(o.horas_rega) + ' h' : '', N(o.m3) ? fq(o.m3) + ' m³' : ''])], ['Leitura', (o) => (o.tipo === 'contador' ? fq(o.leitura) + ' ' + (o.leitura_un || 'm³') : '')], ['Análise', (o) => junta([o.tipo_analise, o.an_ref, o.lab])],
        ['Pessoas', (o) => junta((o.trab || []).map((l) => (nm('trab', l.t) || '?') + ' ' + fq(l.h) + ' h'))], ['Máquinas', (o) => junta((o.maq || []).map((l) => (nm('maq', l.m) || '?') + ' ' + fq(l.h) + ' h'))], ['Serviços', (o) => junta((Array.isArray(o.serv) ? o.serv : []).map((x) => x.nome))], ['Custo com IVA', val], ['Notas', (o) => o.notas || '']],
      doc: [['Data', (o) => dt(o.data)], ['Documento', (o) => junta([o.tipo_doc, o.tipo_mov])], ['Número', (o) => o.codigo || ''], ['Entidade', (o) => o.entidade || ''], ['Linhas', (o) => junta(un(o).filter((l) => !C.embLinha(l, E0)).map((l) => ((l.produto || l.desc || '') + ' ' + (N(l.quantidade) ? fq(l.quantidade) + ' ' + (l.unidade || '') : '')).trim()))], ['Embalagens', embTx], ['Total com IVA', val]],
      compra: [['Data', (o) => dt(o.data)], ['Produto', (o) => nm('prod', o.prod)], ['Quantidade', (o) => fq(o.q) + ' ' + (((ix.prod || {})[o.prod] || {}).unidade || '')], ['Preço unitário', (o) => (aux && aux.preco && N(o.q) && N(o.valor) ? aux.preco(o, ((ix.prod || {})[o.prod] || {}).unidade) : '')], ['Fornecedor', (o) => o.fornecedor || ''], ['Documento', (o) => o.doc || ''], ['Lote', (o) => o.lote || ''], ['Valor com IVA', val]],
      venda: [['Data', (o) => dt(o.data)], ['Fruta', (o) => o.fruta || ''], ['Peso', (o) => fq(o.kg) + ' kg'], ['Embalagens', (o) => C.embTxt(C.embsVenda(o))], ['Cliente', (o) => o.cliente || ''], ['Documento', (o) => o.doc || ''], ['Lote', (o) => o.lote || ''], ['Valor com IVA', val]],
      custo: [['Data', (o) => dt(o.data)], ['Custo', (o) => junta([o.desc, o.cat])], ['Fornecedor', (o) => o.fornecedor || ''], ['Subparcelas', (o) => subs(o) || 'Geral'], ['Documento', (o) => o.doc || ''], ['Valor com IVA', val], ['Notas', (o) => o.notas || '']],
      receita: [['Data', (o) => dt(o.data)], ['Receita', (o) => junta([o.desc, o.tipo])], ['Subparcelas', (o) => subs(o) || 'Geral'], ['Valor com IVA', val]],
      inv: [['Data', (o) => dt(o.data)], ['Investimento', (o) => junta([o.desc, o.cat])], ['Fornecedor', (o) => o.fornecedor || ''], ['Valor com IVA', val]],
    };
    return (CAMPOS[col] || []).concat([['Inserido', quem]]).map(([l, f]) => { const v = rs.map((o) => String(f(o) || '')); return { l, v, dif: l !== 'Inserido' && new Set(v.map(norm)).size > 1 }; }).filter((x) => x.v.some(Boolean));
  };

  // ---------- juntar num só ----------
  // Fica o registo «fica», completado com o que só os outros têm (produtos de um, horas de outro…). As notas diferentes juntam-se.
  const PROPRIOS = ['id', 'criado', 'criado_por', 'atualizado', 'por', 'fonte', 'wc', 'wc_custos', 'imp', 'regadr', 'rep_ok', 'horas_ok', 'origem', 'notas', 'servico', 'iva_serv'];
  // A mesma pessoa ou máquina nos dois conta uma vez. Se só o outro registo lhe dava custo, o custo passa para a linha que fica; quem só está no outro entra também.
  const juntaLinhas = (o, x, k) => {
    const c = LIN[k], hx = (o[k] || []).map((l) => l[c]); if (!hx.length) return;
    (x[k] || []).forEach((l) => {
      if (!l[c]) return; if (!hx.includes(l[c])) { o[k].push(JSON.parse(JSON.stringify(l))); return; }
      const meu = o[k].filter((y) => y[c] === l[c]).sort((a, b) => N(b.h) - N(a.h))[0], v = !vazio(l.ch) ? N(l.h) * N(l.ch) : 0;
      if (!(v > 0) || !(N(meu.h) > 0) || vazio(meu.ch) || (N(meu.ch) !== 0 && !meu._x)) return;
      meu.ch = Math.round((N(meu.ch) + v / N(meu.h)) * 1e6) / 1e6; meu._x = 1; if (!vazio(l.iva)) meu.iva = l.iva;
    });
  };
  const semNada = (v) => vazio(v) || (Array.isArray(v) && !v.length);
  RP.juntar = (fica, outros) => {
    const o = JSON.parse(JSON.stringify(fica));
    (outros || []).forEach((x) => {
      ['trab', 'maq'].forEach((k) => juntaLinhas(o, x, k));
      if (!N(o.servico) && semNada(o.serv) && (N(x.servico) || !semNada(x.serv))) ['serv', 'servico', 'iva_serv'].forEach((k) => { if (!semNada(x[k])) o[k] = JSON.parse(JSON.stringify(x[k])); });
      Object.keys(x).forEach((k) => { if (!PROPRIOS.includes(k) && k !== 'serv' && semNada(o[k]) && !semNada(x[k])) o[k] = JSON.parse(JSON.stringify(x[k])); });
      const n = String(x.notas || '').trim(); if (n && !norm(o.notas).includes(norm(n))) o.notas = [String(o.notas || '').trim(), n].filter(Boolean).join(' · ');
    });
    ['trab', 'maq'].forEach((k) => (o[k] || []).forEach((l) => delete l._x));
    const fora = (outros || []).map((x) => x.id); if (o.rep_ok) { o.rep_ok = o.rep_ok.filter((i) => !fora.includes(i)); if (!o.rep_ok.length) delete o.rep_ok; }
    return o;
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = RP; else raiz.RP = RP;
})(typeof window !== 'undefined' ? window : globalThis, typeof C !== 'undefined' ? C : null);
