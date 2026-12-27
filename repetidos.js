// AgroDR · registos repetidos (cálculo, sem interface).
// Um registo é «repetido» quando já existe outro que descreve o mesmo trabalho, documento, compra, venda ou custo:
//  · caderno: mesmo tipo, mesmo dia, pelo menos uma subparcela em comum e o mesmo produto; sem produtos, a mesma operação com a mesma
//    máquina em horas que se cruzam, ou com a mesma pessoa e as mesmas horas;
//  · documentos: a mesma entidade com o mesmo número; sem número, a mesma data e o mesmo total;
//  · compras, vendas, custos, receitas e investimentos soltos: mesma data, mesma coisa e mesma quantidade ou valor.
// Nada é apagado nem impedido: quem regista decide. Quando confirma que não é repetido, o par fica em «rep_ok» e não volta a ser perguntado.
(function (raiz, Cg) {
  'use strict';
  const C = Cg || (typeof require !== 'undefined' ? require('./calc.js') : null);
  const RP = {}, N = (v) => C.N(v), vazio = (v) => v == null || v === '';
  const norm = (s) => String(s == null ? '' : s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
  const cod = (s) => norm(s).replace(/[^a-z0-9]/g, '');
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
  const atv = (a, b) => {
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

  // grupos de repetidos que já existem: [{ col, rs: [registos, do mais antigo para o mais recente] }]
  RP.grupos = (S) => {
    const out = [];
    RP.COLS.forEach((col) => {
      const baldes = new Map(), rs = S[col] || [];
      rs.forEach((o) => { if (col !== 'doc' && !o.data) return; const ks = col === 'doc' ? ['d|' + (o.data || '')].concat(cod(o.codigo) ? ['n|' + cod(o.codigo)] : []) : [o.data + (col === 'atv' ? '|' + o.tipo : '')]; ks.forEach((k) => { if (!baldes.has(k)) baldes.set(k, []); baldes.get(k).push(o); }); });
      const pai = new Map(), raizDe = (i) => { while (pai.get(i) !== i) i = pai.get(i); return i; };
      baldes.forEach((b) => { for (let i = 0; i < b.length; i++) for (let j = i + 1; j < b.length; j++) { const x = b[i], y = b[j]; if (x === y || aceite(x, y) || !RP.par(col, x, y)) continue; [x, y].forEach((z) => { if (!pai.has(z.id)) pai.set(z.id, z.id); }); pai.set(raizDe(x.id), raizDe(y.id)); } });
      if (!pai.size) return;
      const g = new Map(), por = new Map(rs.map((o) => [o.id, o]));
      [...pai.keys()].forEach((id) => { const r = raizDe(id); if (!g.has(r)) g.set(r, []); g.get(r).push(por.get(id)); });
      g.forEach((xs) => out.push({ col, rs: xs.sort((a, b) => String(a.criado || '').localeCompare(String(b.criado || '')) || String(a.id).localeCompare(String(b.id))) }));
    });
    return out.sort((a, b) => String(b.rs[0].data || '').localeCompare(String(a.rs[0].data || '')));
  };

  // ---------- comparação lado a lado: [{ l: campo, v: [texto de cada registo], dif: há diferenças }] ----------
  const dt = (d) => (d ? String(d).slice(0, 10).split('-').reverse().join('/') : '');
  const fq = (v) => (Math.round(N(v) * 1000) / 1000).toLocaleString('pt-PT', { maximumFractionDigits: 3 });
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
      compra: [['Data', (o) => dt(o.data)], ['Produto', (o) => nm('prod', o.prod)], ['Quantidade', (o) => fq(o.q) + ' ' + (((ix.prod || {})[o.prod] || {}).unidade || '')], ['Fornecedor', (o) => o.fornecedor || ''], ['Documento', (o) => o.doc || ''], ['Lote', (o) => o.lote || ''], ['Valor com IVA', val]],
      venda: [['Data', (o) => dt(o.data)], ['Fruta', (o) => o.fruta || ''], ['Peso', (o) => fq(o.kg) + ' kg'], ['Embalagens', (o) => C.embTxt(C.embsVenda(o))], ['Cliente', (o) => o.cliente || ''], ['Documento', (o) => o.doc || ''], ['Lote', (o) => o.lote || ''], ['Valor com IVA', val]],
      custo: [['Data', (o) => dt(o.data)], ['Custo', (o) => junta([o.desc, o.cat])], ['Fornecedor', (o) => o.fornecedor || ''], ['Subparcelas', (o) => subs(o) || 'Geral'], ['Documento', (o) => o.doc || ''], ['Valor com IVA', val], ['Notas', (o) => o.notas || '']],
      receita: [['Data', (o) => dt(o.data)], ['Receita', (o) => junta([o.desc, o.tipo])], ['Subparcelas', (o) => subs(o) || 'Geral'], ['Valor com IVA', val]],
      inv: [['Data', (o) => dt(o.data)], ['Investimento', (o) => junta([o.desc, o.cat])], ['Fornecedor', (o) => o.fornecedor || ''], ['Valor com IVA', val]],
    };
    return (CAMPOS[col] || []).concat([['Inserido', quem]]).map(([l, f]) => { const v = rs.map((o) => String(f(o) || '')); return { l, v, dif: l !== 'Inserido' && new Set(v.map(norm)).size > 1 }; }).filter((x) => x.v.some(Boolean));
  };

  // ---------- juntar num só ----------
  // Fica o registo «fica», completado com o que só os outros têm (produtos de um, horas de outro…). As notas diferentes juntam-se.
  const PROPRIOS = ['id', 'criado', 'criado_por', 'atualizado', 'por', 'fonte', 'wc', 'wc_custos', 'imp', 'regadr', 'rep_ok', 'notas', 'servico', 'iva_serv'];
  const semNada = (v) => vazio(v) || (Array.isArray(v) && !v.length);
  RP.juntar = (fica, outros) => {
    const o = JSON.parse(JSON.stringify(fica));
    (outros || []).forEach((x) => {
      if (!N(o.servico) && semNada(o.serv) && (N(x.servico) || !semNada(x.serv))) ['serv', 'servico', 'iva_serv'].forEach((k) => { if (!semNada(x[k])) o[k] = JSON.parse(JSON.stringify(x[k])); });
      Object.keys(x).forEach((k) => { if (!PROPRIOS.includes(k) && k !== 'serv' && semNada(o[k]) && !semNada(x[k])) o[k] = JSON.parse(JSON.stringify(x[k])); });
      const n = String(x.notas || '').trim(); if (n && !norm(o.notas).includes(norm(n))) o.notas = [String(o.notas || '').trim(), n].filter(Boolean).join(' · ');
    });
    const fora = (outros || []).map((x) => x.id); if (o.rep_ok) { o.rep_ok = o.rep_ok.filter((i) => !fora.includes(i)); if (!o.rep_ok.length) delete o.rep_ok; }
    return o;
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = RP; else raiz.RP = RP;
})(typeof window !== 'undefined' ? window : globalThis, typeof C !== 'undefined' ? C : null);
