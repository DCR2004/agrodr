// AgroGestor — cálculos (sem dependências). Usado pela página e pelos testes.
if (typeof INTL === 'undefined' && typeof require !== 'undefined') require('./intl.js'); // país, moeda e formatos
const C = {};
C.N = (v) => { const x = parseFloat(String(v == null ? '' : v).replace(',', '.')); return Number.isFinite(x) ? x : 0; };
C.day = (s) => Date.parse(String(s || '').slice(0, 10) + 'T00:00:00Z');
// data em falta ou inválida: devolve '' (um registo estragado não pode parar a página toda)
C.iso = (t) => { const d = new Date(t); return Number.isNaN(d.getTime()) ? '' : d.toISOString().slice(0, 10); };
C.addDays = (s, n) => C.iso(C.day(s) + n * 864e5);
C.tipoNome = (t) => (C.TIPOS && C.TIPOS[t]) || t || 'Sem tipo';
C.CATS = ['Produtos', 'Mão de obra', 'Equipamentos', 'Serviços', 'Infraestrutura', 'Outros', 'Amortizações'];
C.TIPOS = { observacao: 'Observação', operacao: 'Operação cultural', tarefa: 'Tarefa', rega: 'Rega/Fertirrega', tanque: 'Tanque de fertirrega', contador: 'Leitura de contador', fertilizacao: 'Fertilização', plano_fert: 'Plano de fertilização', biologico: 'Controlo biológico', pulverizacao: 'Pulverização', analise: 'Análise', colheita: 'Colheita' };
// tipos que se podem criar de novo: a preparação do tanque passou a ser uma operação da Rega/Fertirrega (os registos antigos continuam a abrir)
C.TIPOS_NOVO = Object.fromEntries(Object.entries(C.TIPOS).filter(([k]) => k !== 'tanque'));
C.camp = (date, cfg) => { const s = (cfg && cfg.camp_inicio) || '10-01'; const y = +String(date).slice(0, 4); return String(date).slice(5, 10) >= s ? y : y - 1; };
// Período escolhido pelo operador: { de, ate } em AAAA-MM-DD (vazios = sem limite). As vistas recebem um período;
// C.camp e o «ano agrícola» (camp_inicio) só servem os limites legais de aplicações por ciclo cultural.
C.ePer = (y) => !!y && typeof y === 'object';
C.range = (y0, cfg) => { if (C.ePer(y0)) return [y0.de || '0000-01-01', y0.ate ? C.addDays(y0.ate, 1) : '9999-12-31']; const s = (cfg && cfg.camp_inicio) || '10-01'; return [y0 + '-' + s, (y0 + 1) + '-' + s]; };
C.inCamp = (date, y0, cfg) => { if (!date) return false; if (C.ePer(y0)) { const d = String(date).slice(0, 10); return (!y0.de || d >= y0.de) && (!y0.ate || d <= y0.ate); } const [a, b] = C.range(y0, cfg); return date >= a && date < b; };
C.dmy = (d) => INTL.data(String(d || '').slice(0, 10));
C.label = (y0) => { if (!C.ePer(y0)) return y0 + '/' + (y0 + 1); if (!y0.de && !y0.ate) return 'em todo o período'; if (y0.de && y0.ate) return y0.de === y0.ate ? 'em ' + C.dmy(y0.de) : 'de ' + C.dmy(y0.de) + ' a ' + C.dmy(y0.ate); return y0.de ? 'desde ' + C.dmy(y0.de) : 'até ' + C.dmy(y0.ate); };
C.ficheiro = (y0) => (!C.ePer(y0) ? y0 + '-' + (y0 + 1) : !y0.de && !y0.ate ? 'todos' : (y0.de || 'inicio') + '_a_' + (y0.ate || y0.hoje || 'hoje'));
C.titulo = (y0) => { const t = C.label(y0); return t.charAt(0).toUpperCase() + t.slice(1); };
// Limites efetivos de um período (sem limite: do primeiro registo até hoje).
C.limites = (p, S, hoje) => {
  let de = p && p.de, ate = (p && p.ate) || hoje;
  if (!de) { de = hoje; ['atv', 'venda', 'custo', 'compra', 'inv', 'receita'].forEach((k) => ((S && S[k]) || []).forEach((o) => { if (o.data && String(o.data).slice(0, 10) < de) de = String(o.data).slice(0, 10); })); }
  return [de, ate];
};
// Períodos rápidos, como nos filtros de datas: hoje, ontem, semana, mês, ano, sempre…
C.PERIODOS = [['tudo', 'Sempre (todos os registos)'], ['ano', 'Este ano'], ['ano_ant', 'Ano passado'], ['12m', 'Últimos 12 meses'], ['6m', 'Últimos 6 meses'], ['3m', 'Últimos 3 meses'], ['mes', 'Este mês'], ['30d', 'Últimos 30 dias'], ['7d', 'Última semana'], ['ontem', 'Ontem'], ['hoje', 'Hoje'], ['datas', 'Escolher as datas…']];
C.periodo = (tipo, hoje, de, ate) => {
  const y = +hoje.slice(0, 4), m = hoje.slice(0, 7);
  const P = { tudo: ['', ''], ano: [y + '-01-01', ''], ano_ant: [(y - 1) + '-01-01', (y - 1) + '-12-31'], '12m': [C.addDays(hoje, -365), ''], '6m': [C.addDays(hoje, -182), ''], '3m': [C.addDays(hoje, -91), ''], mes: [m + '-01', ''], '30d': [C.addDays(hoje, -30), ''], '7d': [C.addDays(hoje, -7), ''], ontem: [C.addDays(hoje, -1), C.addDays(hoje, -1)], hoje: [hoje, hoje] };
  const r = tipo === 'datas' ? [de || '', ate || ''] : P[tipo] || P.tudo;
  return { tipo: P[tipo] || tipo === 'datas' ? tipo : 'tudo', de: r[0], ate: r[1], hoje };
};
C.campanhas = (S, cfg, hoje) => {
  const set = new Set([C.camp(hoje, cfg)]);
  ['atv', 'venda', 'custo', 'compra', 'inv'].forEach((k) => (S[k] || []).forEach((o) => { if (o.data) set.add(C.camp(o.data, cfg)); }));
  return [...set].sort((a, b) => b - a);
};
C.OP_TANQUE = 'Preparação do tanque de fertirrega';
// análises: o tipo de análise dá o nome da operação (e vice-versa, nos registos antigos)
C.OP_ANALISE = { Solo: 'Análise de solo', 'Água': 'Análise de água', Foliar: 'Análise foliar', Seiva: 'Análise de seiva', 'Resíduos fitossanitários': 'Análise de resíduos fitossanitários', Fruto: 'Análise de fruto' };
C.opAnalise = (t) => (t ? C.OP_ANALISE[t] || 'Análise de ' + String(t).toLowerCase() : 'Análise');
C.tipoAnaliseDe = (op) => { const s = String(op || '').toLowerCase(); if (!s) return ''; const e = Object.entries(C.OP_ANALISE).find(([, v]) => v.toLowerCase() === s); if (e) return e[0]; if (/res[ií]duo/.test(s)) return 'Resíduos fitossanitários'; if (/solo/.test(s)) return 'Solo'; if (/[aá]gua/.test(s)) return 'Água'; if (/foliar|folha/.test(s)) return 'Foliar'; if (/seiva/.test(s)) return 'Seiva'; if (/fruto/.test(s)) return 'Fruto'; return ''; };
// Preparação do tanque de fertirrega: registo próprio (antigo) ou Rega/Fertirrega com essa operação.
C.ePrepTanque = (a) => !!a && (a.tipo === 'tanque' || (a.tipo === 'rega' && a.operacao === C.OP_TANQUE));
C.index = (S) => { const ix = {}; ['sub', 'prod', 'trab', 'maq'].forEach((k) => { ix[k] = {}; (S[k] || []).forEach((o) => { ix[k][o.id] = o; }); });
  ix.ivaComp = {}; (S.compra || []).forEach((c) => { if (C.vazio(c.iva) || !c.prod) return; const u = ix.ivaComp[c.prod]; if (!u || String(c.data || '') >= u.data) ix.ivaComp[c.prod] = { iva: c.iva, data: String(c.data || '') }; });
  ix.oper = {}; (S.oper || []).forEach((o) => { if (o && o.nome) ix.oper[String(o.nome).trim().toLowerCase()] = o; });
  // tanques cujos produtos já foram repartidos pelas fertirregas (o custo vai com cada fertirrega, não com a preparação)
  ix.tanqueUsado = new Set(); (S.atv || []).forEach((a) => (a.prods || []).forEach((l) => { if (l && l.tanque) ix.tanqueUsado.add(l.tanque); }));
  return ix; };
C.stock = (S) => {
  const m = {};
  (S.prod || []).forEach((p) => { const si = C.N(p.stock_inicial); m[p.id] = { p, ent: si, val: si * C.N(p.preco_ref), sai: 0 }; });
  (S.compra || []).forEach((c) => { const r = m[c.prod]; if (r) { r.ent += C.N(c.q); r.val += C.N(c.valor); if (C.N(c.q) > 0 && C.N(c.valor) > 0) (r.compras = r.compras || []).push({ d: String(c.data || ''), pu: C.N(c.valor) / C.N(c.q) }); } });
  // os produtos saem do stock quando entram no tanque; as fertirregas feitas com a mistura do tanque (l.tanque) já não descontam outra vez
  (S.atv || []).forEach((a) => (a.prods || []).forEach((l) => { const r = m[l.p]; if (r && !l.tanque) r.sai += C.N(l.q); }));
  // embalagens (palotes, caixas…): entram com a guia de quem compra a fruta e saem com ela; contam em todos os documentos
  const E = C.embIx(S), emb = {};
  Object.values(m).forEach((r) => { if (r.p.tipo === 'Embalagem') emb[C.embK(r.p.nome)] = r; });
  if (Object.keys(emb).length) C.embMovs(S, E).forEach((x) => { const r = emb[C.embK(x.tipo)]; if (r) { if (x.s > 0) r.ent += x.n; else r.sai += x.n; } });
  // documentos do AgroDR: as compras já entram acima; transferências, acertos e saídas (venda, revenda, desperdício…) entram aqui
  (S.doc || []).forEach((d) => {
    if (!d.ger) return;
    const ent = d.mov === 'Entrada', tm = d.tipo_mov || (ent ? 'Compra' : 'Venda');
    if (ent && /^(Compra|Nota de crédito)$/.test(tm)) return;
    const entra = ent || /^Nota de crédito$/.test(tm);
    (d.linhas || []).forEach((l) => { const r = m[l.p]; if (!r || C.embLinha(l, E)) return; const q = C.N(l.q_stock != null && l.q_stock !== '' ? l.q_stock : l.quantidade); if (entra) { r.ent += q; r.val += ent ? C.N(l.valor) : 0; } else r.sai += q; });
  });
  Object.values(m).forEach((r) => { (r.compras || []).sort((x, y) => String(x.d || '').localeCompare(String(y.d || ''))); r.stock = r.ent - r.sai; r.pm = r.ent > 0 && r.val > 0 ? r.val / r.ent : C.N(r.p.preco_ref); r.valor = Math.max(0, r.stock) * r.pm; });
  return m;
};
// Preço do produto gasto: o da última compra feita até à data da aplicação (sem compras antes, a primeira compra depois; sem compras, o preço de referência).
C.precoEm = (r, data) => {
  if (!r) return 0;
  const cs = r.compras || []; if (!cs.length) return C.N(r.p && r.p.preco_ref) || r.pm || 0;
  const d = String(data || '9999'); let u = null; for (const c of cs) { if (c.d <= d) u = c; else break; }
  return (u || cs[0]).pu;
};
// Uma ficha está arquivada quando o campo diz «Sim» (formulário) ou verdadeiro (importação); «Não» é texto e não pode contar como sim.
C.arquivado = (o) => !!o && (o.arquivado === true || o.arquivado === 'Sim');
// ---------- fichas fora de uso ----------
// Uma ficha deixa de se usar quando está arquivada, inativa ou escondida, quando o setor ou o contador já foi removido e,
// numa subparcela, quando a parcela dela está arquivada. Os registos antigos continuam com ela; os novos não a podem usar.
C.emUso = (S, col, o, dia) => {
  if (!o || C.arquivado(o) || o.visivel === 'Não' || o.ativo === 'Não' || o.ativo === false) return false;
  if ((col === 'setor' || col === 'contador') && /^\d{4}-/.test(o.data_remocao || '') && o.data_remocao <= (dia || new Date().toISOString().slice(0, 10))) return false;
  if (col === 'sub' && o.parcela) { const n = String(o.parcela).trim().toLowerCase(); return !((S && S.parc) || []).some((p) => C.arquivado(p) && String(p.nome || '').trim().toLowerCase() === n); }
  return true;
};
// Desde quando está fora de uso: '' se está em uso, a data, ou '?' quando não se sabe (arquivada antes de o sistema guardar a data).
C.foraDesde = (S, col, o) => {
  if (C.emUso(S, col, o)) return '';
  if (!C.emUso(null, '', o)) return o.arquivado_em || '?';
  if (o.data_remocao && col !== 'sub') return String(o.data_remocao).slice(0, 10);
  const n = String(o.parcela || '').trim().toLowerCase(), p = ((S && S.parc) || []).find((x) => C.arquivado(x) && String(x.nome || '').trim().toLowerCase() === n); return (p && p.arquivado_em) || '?';
};
// Num certo dia ainda estava em uso? (regas que chegam do RegaDR com atraso, custos gerais repartidos pelas subparcelas)
C.usavaSe = (S, col, o, dia) => { const d = C.foraDesde(S, col, o); return d === '' || (d !== '?' && !!dia && String(dia).slice(0, 10) < d); };
// Fichas que se podem arquivar e o campo onde cada uma o guarda
C.FICHAS_USO = { sub: 'arquivado', parc: 'arquivado', prod: 'arquivado', ent: 'arquivado', zona: 'visivel', setor: 'visivel', contador: 'visivel', maq: 'visivel', oper: 'visivel', justif: 'visivel', embal: 'visivel', trab: 'ativo' };
// Para as listas de escolha: as fichas em uso e as que este registo já tinha («sel»), por ordem do nome.
C.usaveis = (S, col, sel, dia) => { const s = new Set([].concat(sel || [])); return ((S && S[col]) || []).filter((o) => s.has(o.id) || C.emUso(S, col, o, dia)).sort((a, b) => String(a.nome || '').localeCompare(String(b.nome || ''), 'pt', { numeric: true })); };
// Percorre as fichas que um registo usa; as que «fica(coleção, id)» recusar saem da cópia devolvida.
C.fichasDe = (col, o, fica) => {
  const n = { ...o }, txt = (v) => typeof v === 'string' && v !== '';
  const um = (k, c) => { if (txt(n[k]) && !fica(c, n[k])) n[k] = ''; };
  const varios = (k, c, id) => { if (Array.isArray(n[k])) n[k] = n[k].filter((x) => { const v = x && typeof x === 'object' ? x[id] : x; return !txt(v) || fica(c, v); }); else if (!id || k === 'trab' || k === 'maq') um(k, c); };
  varios('subs', 'sub'); if (col !== 'sub') um('sub', 'sub'); varios('trab', 'trab', 't'); varios('maq', 'maq', 'm'); varios('prods', 'prod', 'p'); um('prod', 'prod'); um('setor', 'setor'); varios('setores', 'setor'); um('contador_id', 'contador'); varios('zonas', 'zona'); varios('atribuidos', 'trab');
  ['entidade', 'fornecedor', 'cliente', 'lab'].forEach((k) => um(k, 'ent')); // as entidades e as parcelas ligam-se pelo nome
  if (Array.isArray(n.maq)) n.maq = n.maq.map((l) => (l && txt(l.t) && !fica('trab', l.t) ? { ...l, t: '' } : l));
  if (col === 'sub' && txt(n.parcela)) fica('parc', n.parcela);
  ['linhas', 'servicos'].forEach((k) => { if (Array.isArray(n[k])) n[k] = n[k].map((l) => { if (!l || typeof l !== 'object') return l; const m = { ...l }; if (Array.isArray(m.subs)) m.subs = m.subs.filter((x) => !txt(x) || fica('sub', x)); if (txt(m.sub) && !fica('sub', m.sub)) m.sub = ''; if (txt(m.p)) fica('prod', m.p); return m; }); });
  if (n.dados && typeof n.dados === 'object' && !Array.isArray(n.dados)) n.dados = C.fichasDe('', n.dados, fica);
  return n;
};
// (se houver duas com o mesmo nome e uma estiver em uso, conta essa)
const acharF = (S) => { const ix = {}; return (c, id) => { if (!ix[c]) { const m = (ix[c] = new Map()), nome = c === 'parc' || c === 'ent'; ((S && S[c]) || []).forEach((x) => { const k = nome ? x.nome : x.id; if (!nome || !m.has(k) || C.emUso(S, c, x)) m.set(k, x); }); } return ix[c].get(id); }; };
// Fichas fora de uso que o registo quer usar e que não estavam na versão já gravada.
C.foraNovas = (S, col, novo, velho) => {
  if (!novo || ['cfg', 'wcx', 'anexo', 'valdia', 'parc'].includes(col)) return [];
  const acha = acharF(S), ja = new Set(), fora = new Map(); if (velho) C.fichasDe(col, velho, (c, id) => { ja.add(c + '|' + id); return true; });
  C.fichasDe(col, novo, (c, id) => { const o = acha(c, id); if (o && !ja.has(c + '|' + id) && !C.emUso(S, c, o)) fora.set(c + '|' + id, { col: c, o }); return true; }); return [...fora.values()];
};
// Cópia de um registo antigo, recomendação, tarefa ou modelo para um registo novo: sem o que já não se usa. Devolve também os nomes do que saiu.
C.semFora = (S, col, o) => { const acha = acharF(S), nomes = new Set(); const n = C.fichasDe(col, o, (c, id) => { const x = acha(c, id); if (!x || C.emUso(S, c, x)) return true; nomes.add(x.nome || '?'); return false; }); return { o: n, nomes: [...nomes] }; };
// Um trabalho por fazer que só diz respeito a subparcelas arquivadas já não tem onde se fazer: não dá alertas.
C.soFora = (S, o) => { const ids = (o && o.subs) || []; if (!ids.length) return false; const acha = acharF(S), xs = ids.map((i) => acha('sub', i)).filter(Boolean); return xs.length > 0 && xs.every((x) => !C.emUso(S, 'sub', x)); };
C.foraTxt = (nomes) => 'Arquivado, já não aceita registos novos: ' + nomes.join(', ') + '.';
// N.º de plantas da subparcela: a ficha pode trazer o total ou as plantas por hectare («Contagem das plantas»).
C.plantas = (s) => { const n = C.N(s && s.plantas); return s && s.plantas_un === 'Plantas/ha' ? Math.round(n * C.N(s.area_ha)) : n; };
C.areaSubs = (ids, ix) => (ids || []).reduce((t, s) => t + (ix.sub[s] ? C.N(ix.sub[s].area_ha) : 0), 0);
C.pesos = (ids, ix) => {
  const v = (ids || []).filter((s) => ix.sub[s]);
  const A = C.areaSubs(v, ix);
  return v.map((s) => [s, A > 0 ? C.N(ix.sub[s].area_ha) / A : 1 / v.length]);
};
// IVA (Código do IVA, art. 18.º e Lista I): taxa reduzida 6 % no continente para adubos e fertilizantes (verba 3.1),
// fitofarmacêuticos (3.4), sementes e plantas (3.5), fruta (1.6.4) e serviços agrícolas (4.2); taxa normal 23 % no resto.
// Os valores dos registos guardam-se sem IVA; o IVA calcula-se com a taxa da linha, do registo ou das Definições › Custos e IVA.
C.nq = (n, um, varios) => n + ' ' + (n === 1 ? um : varios); // «1 registo», «2 registos»
C.IVA_PADRAO = { iva_fito: 6, iva_fert: 6, iva_sem: 6, iva_prod: 23, iva_maq: 23, iva_serv: 23, iva_mo: 0, iva_custo: 23, iva_inv: 23, iva_venda: 6, iva_receita: 0 };
C.taxaIva = (k, cfg) => { const v = cfg && cfg[k]; return v === undefined || v === '' || v === null ? INTL.taxa(k, cfg, C.IVA_PADRAO[k] || 0) : C.N(v); };
C.taxaProd = (p, cfg) => { if (p && p.iva !== undefined && p.iva !== '' && p.iva !== null) return C.N(p.iva); const t = (p && p.tipo) || ''; return C.taxaIva(/fitoss/i.test(t) ? 'iva_fito' : /fertiliz|adubo|corretiv/i.test(t) ? 'iva_fert' : /semente|planta/i.test(t) ? 'iva_sem' : 'iva_prod', cfg); };
C.comIva = (v, taxa) => C.N(v) * (1 + C.N(taxa) / 100);
// Custo por hora de uma máquina ou alfaia (sem IVA). Manda o «Custo médio por hora» da ficha; se ficar vazio,
// calcula-se: aluguer (prestação mensal × 12 ÷ horas por ano) ou amortização ((aquisição − residual) ÷ (anos × horas por ano)),
// mais o combustível (consumo L/h × preço €/L).
C.custoHoraMaqPartes = (m) => {
  m = m || {};
  const h = C.N(m.horas_ano), al = m.alugado === 'Sim';
  const aluguer = al && h > 0 ? C.N(m.prestacao) * 12 / h : 0;
  const pa = C.N(m.preco_aquisicao) - C.N(m.valor_residual), vida = C.N(m.vida_anos);
  const amort = !al && m.amortizacao === 'Sim' && pa > 0 && vida > 0 && h > 0 ? pa / (vida * h) : 0;
  const comb = C.N(m.consumo) * C.N(m.preco_comb);
  return { aluguer, amort, comb, calculado: aluguer + amort + comb };
};
C.custoHoraMaq = (m) => { if (!m) return 0; if (m.custo_hora !== undefined && m.custo_hora !== null && m.custo_hora !== '') return C.N(m.custo_hora); return C.custoHoraMaqPartes(m).calculado; };
// Custo de cada linha de um registo, sempre pela mesma ordem em todo o sistema:
// mão de obra: custo próprio da linha > custo da operação > custo do trabalhador > custo pré-definido nas Definições;
// máquinas: custo próprio da linha > custo por hora da máquina (escrito ou calculado);
// produtos: preço próprio da linha > preço de compra à data (ou preço médio, se escolhido) > preço de referência.
// Uma linha sem horas mas com valor (v) conta esse valor.
C.vazio = (x) => x === undefined || x === null || x === '';
C.chTrab = (l, a, ix, cfg) => {
  if (!C.vazio(l.ch)) return C.N(l.ch);
  const op = a && ix.oper && ix.oper[String(a.operacao || '').trim().toLowerCase()];
  if (op && op.custo_mo === 'Não') return 0; // operação em que a mão de obra não conta como custo
  if (op && !C.vazio(op.custo_hora)) return C.N(op.custo_hora);
  const t = ix.trab && ix.trab[l.t];
  if (t && !C.vazio(t.custo_hora)) return C.N(t.custo_hora);
  return C.N(cfg && cfg.custo_hora);
};
C.valTrab = (l, a, ix, cfg) => (!C.N(l.h) && !C.vazio(l.v) ? C.N(l.v) : C.N(l.h) * C.chTrab(l, a, ix, cfg));
C.chMaqLinha = (l, ix, a) => {
  if (!C.vazio(l.ch)) return C.N(l.ch);
  const op = a && ix.oper && ix.oper[String(a.operacao || '').trim().toLowerCase()];
  return op && op.custo_maq === 'Não' ? 0 : C.custoHoraMaq(ix.maq && ix.maq[l.m]); // operação em que as máquinas não contam como custo
};
C.valMaq = (l, ix, a) => (!C.N(l.h) && !C.vazio(l.v) ? C.N(l.v) : C.N(l.h) * C.chMaqLinha(l, ix, a));
C.puProd = (l, a, st, cfg) => (!C.vazio(l.pu) ? C.N(l.pu) : st && st[l.p] ? (cfg && cfg.preco_prod === 'medio' ? st[l.p].pm : C.precoEm(st[l.p], a && a.data)) : 0);
C.valProd = (l, a, st, cfg) => (!C.N(l.q) && !C.vazio(l.v) ? C.N(l.v) : C.N(l.q) * C.puProd(l, a, st, cfg));
// IVA de cada registo: a taxa fica gravada no próprio registo (o Estado pode mudar as taxas).
// Sem taxa gravada usa-se a da ficha (máquina, produto) ou a de Definições › Custos e IVA.
C.ivaTrabL = (l, cfg) => (!C.vazio(l && l.iva) ? C.N(l.iva) : C.taxaIva('iva_mo', cfg));
C.ivaMaqL = (l, ix, cfg) => { if (!C.vazio(l && l.iva)) return C.N(l.iva); const m = ix && ix.maq && ix.maq[l.m]; return m && !C.vazio(m.iva) ? C.N(m.iva) : C.taxaIva('iva_maq', cfg); };
// produto aplicado: a taxa da ficha, a da última compra registada ou, sem compras, a das Definições
C.taxaProdIx = (id, ix, cfg) => { const p = ix && ix.prod && ix.prod[id], u = ix && ix.ivaComp && ix.ivaComp[id]; return p && C.vazio(p.iva) && u ? C.N(u.iva) : C.taxaProd(p, cfg); };
// taxa de cada compra: a da própria compra, a da linha do documento de onde veio ou a do produto (ficha ou Definições)
C.ivaOn = (cfg) => !cfg || cfg.iva_modo !== 'sem';
C.taxasCompra = (S, cfg) => {
  const P = Object.fromEntries((S.prod || []).map((p) => [p.id, p])), D = Object.fromEntries((S.doc || []).map((d) => [d.id, d]));
  return (c) => {
    if (!C.vazio(c.iva)) return C.N(c.iva);
    const p = P[c.prod], d = D[C.docDaVenda(c)], l = d && (d.linhas || []).find((x) => !C.vazio(x.iva) && (x.p === c.prod || (p && x.produto === p.nome)));
    return l ? C.N(l.iva) : C.taxaProd(p, cfg);
  };
};
// taxa média do que está em stock: pesa o IVA de cada compra do produto; sem compras, a do produto
C.taxasStock = (S, cfg) => {
  const tx = C.taxasCompra(S, cfg), g = {};
  (S.compra || []).forEach((c) => { const v = C.N(c.valor); if (!(v > 0)) return; const o = (g[c.prod] = g[c.prod] || { v: 0, i: 0 }); o.v += v; o.i += v * tx(c); });
  return (p) => (p && g[p.id] ? g[p.id].i / g[p.id].v : C.taxaProd(p, cfg));
};
C.ivaProdL = (l, ix, cfg) => (!C.vazio(l && l.iva) ? C.N(l.iva) : C.taxaProdIx(l && l.p, ix, cfg));
C.ivaServL = (x, cfg) => (!C.vazio(x && x.iva) ? C.N(x.iva) : C.taxaIva('iva_serv', cfg));
C.ivaVenda = (v, cfg) => (!C.vazio(v && v.iva) ? C.N(v.iva) : C.taxaIva('iva_venda', cfg));
C.ivaReceita = (v, cfg) => (!C.vazio(v && v.iva) ? C.N(v.iva) : C.taxaIva('iva_receita', cfg));
C.ivaCusto = (c, cfg) => (!C.vazio(c && c.iva) ? C.N(c.iva) : C.taxaIva(c && c.cat === 'Mão de obra' ? 'iva_mo' : 'iva_custo', cfg));
C.ivaInv = (i, cfg) => (!C.vazio(i && i.iva) ? C.N(i.iva) : C.taxaIva('iva_inv', cfg));
// Taxas que o registo já tinha: passam para as linhas que o formulário devolveu sem taxa (mesmo trabalhador, máquina ou produto).
C.manterIva = (col, o, velho) => {
  if (col !== 'atv' || !velho || !o) return o;
  [['trab', 't'], ['maq', 'm'], ['prods', 'p'], ['serv', 'nome']].forEach(([k, id]) => {
    const vs = (Array.isArray(velho[k]) ? velho[k] : []).filter((l) => !C.vazio(l.iva)); if (!vs.length) return;
    (Array.isArray(o[k]) ? o[k] : []).forEach((l) => {
      if (!C.vazio(l.iva)) return;
      const x = vs.find((v) => v[id] === l[id]) || (k === 'trab' ? vs[0] : null);
      if (x) l.iva = x.iva;
    });
  });
  return o;
};
// Grava no registo as taxas que faltam (com as taxas em vigor no momento em que se grava). Devolve quantas taxas pôs.
// soLinhas: só a mão de obra, as máquinas e os produtos do caderno, que não têm campo de IVA; o resto é indicado por quem regista.
C.carimbarIva = (col, o, ix, cfg, soLinhas) => {
  let n = 0;
  const poe = (x, t) => { if (x && C.vazio(x.iva)) { x.iva = t; n++; } };
  if (!o) return 0;
  if (col === 'atv') {
    (o.trab || []).forEach((l) => poe(l, C.taxaIva('iva_mo', cfg)));
    (o.maq || []).forEach((l) => poe(l, C.ivaMaqL({ m: l.m }, ix, cfg)));
    (o.prods || []).forEach((l) => poe(l, C.taxaProdIx(l.p, ix, cfg)));
    if (soLinhas) return n;
    (Array.isArray(o.serv) ? o.serv : []).forEach((x) => poe(x, C.taxaIva('iva_serv', cfg)));
    if (C.N(o.servico) && !(Array.isArray(o.serv) && o.serv.length) && C.vazio(o.iva_serv)) { o.iva_serv = C.taxaIva('iva_serv', cfg); n++; }
  } else if (soLinhas) return n;
  else if (col === 'venda') poe(o, C.taxaIva('iva_venda', cfg));
  else if (col === 'receita') poe(o, C.taxaIva('iva_receita', cfg));
  else if (col === 'inv') poe(o, C.taxaIva('iva_inv', cfg));
  else if (col === 'custo' && !(C.N(o.valor_iva) > 0)) poe(o, C.taxaIva(o.cat === 'Mão de obra' ? 'iva_mo' : 'iva_custo', cfg));
  return n;
};
C.custoAtv = (a, ix, st, cfg) => {
  // Registos importados na primeira versão: o custo vem dos itens de custo importados (evita contar duas vezes).
  // Na segunda versão cada linha traz o seu custo (ch nas horas, pu nos produtos) e este sinal desaparece.
  if (a.wc_custos) return { mo: 0, eq: 0, pr: 0, sv: 0, total: 0, iva: 0, total_iva: 0 };
  const mo0 = (a.trab || []).reduce((t, l) => t + C.valTrab(l, a, ix, cfg), 0);
  // horas ao sábado, ao domingo ou em feriado pagam o extra definido em Definições › Mão de obra
  let mo = mo0;
  if (cfg && a.data && mo0 && (C.N(cfg.mo_extra_sab) || C.N(cfg.mo_extra_dom))) {
    const dw = new Date(String(a.data).slice(0, 10) + 'T12:00:00').getDay();
    const fer = String(cfg.mo_feriados || '').split(/[,;\s]+/).includes(String(a.data).slice(0, 10));
    if (dw === 0 || fer) mo = mo0 * (1 + C.N(cfg.mo_extra_dom) / 100); else if (dw === 6) mo = mo0 * (1 + C.N(cfg.mo_extra_sab) / 100);
  }
  const eq = (a.maq || []).reduce((t, l) => t + C.valMaq(l, ix, a), 0);
  let ivaPr = 0, ivaEq = 0, ivaSv = 0;
  const semCustoPr = C.ePrepTanque(a) && ix.tanqueUsado && ix.tanqueUsado.has(a.id);
  const pr = semCustoPr ? 0 : (a.prods || []).reduce((t, l) => { const v = C.valProd(l, a, st, cfg); ivaPr += v * C.ivaProdL(l, ix, cfg) / 100; return t + v; }, 0);
  (a.maq || []).forEach((l) => { const v = C.valMaq(l, ix, a); ivaEq += v * C.ivaMaqL(l, ix, cfg) / 100; });
  const sv = C.N(a.servico);
  const sl = Array.isArray(a.serv) ? a.serv : [];
  if (sl.length) ivaSv = sl.reduce((t, x) => t + C.N(x.custo) * C.ivaServL(x, cfg) / 100, 0); else ivaSv = sv * (!C.vazio(a.iva_serv) ? C.N(a.iva_serv) : C.taxaIva('iva_serv', cfg)) / 100;
  const ivaMo0 = (a.trab || []).reduce((t, l) => t + C.valTrab(l, a, ix, cfg) * C.ivaTrabL(l, cfg) / 100, 0), ivaMo = mo0 ? ivaMo0 * mo / mo0 : 0;
  const iva = ivaPr + ivaEq + ivaSv + ivaMo, total = mo + eq + pr + sv;
  return { mo, eq, pr, sv, total, iva, total_iva: total + iva, pr_iva: pr + ivaPr, eq_iva: eq + ivaEq, sv_iva: sv + ivaSv, mo_iva: mo + ivaMo };
};
// Uma linha de mão de obra ou de máquina pode ser só de algumas subparcelas do registo (campo «subs» da linha):
// o registo divide-se em partes, cada uma com as suas subparcelas, para o custo e as horas caírem no sítio certo.
C.partesAtv = (a) => {
  const tem = (k) => (a[k] || []).some((l) => l && (l.subs || []).length);
  if (!tem('trab') && !tem('maq') && !(Array.isArray(a.serv) && tem('serv'))) return [{ subs: a.subs || [], a }];
  const m = new Map(), P = (subs) => { const k = subs.slice().sort().join('|'); if (!m.has(k)) m.set(k, { subs, a: { ...a, subs, trab: [], maq: [], prods: [], serv: [], servico: '' } }); return m.get(k); };
  const base = P(a.subs || []); Object.assign(base.a, { prods: a.prods, serv: a.serv, servico: a.servico });
  if (Array.isArray(a.serv) && tem('serv')) { base.a.serv = []; base.a.servico = 0; a.serv.forEach((l) => { const p = P((l.subs || []).length ? l.subs : a.subs || []).a; p.serv.push(l); p.servico = C.N(p.servico) + C.N(l.custo); }); }
  ['trab', 'maq'].forEach((k) => (a[k] || []).forEach((l) => { P((l.subs || []).length ? l.subs : a.subs || []).a[k].push(l); }));
  return [...m.values()];
};
// aviso da rentabilidade: quilos colhidos que não têm venda com valor
C.semVendaTxt = (r) => { const v = r && r.semVenda; if (!v || v.kg < 0.5) return ''; const a = v.anos.map(String), l = a.length > 1 ? a.slice(0, -1).join(', ') + ' e ' + a[a.length - 1] : a[0]; return Math.round(v.kg).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + ' kg colhidos em ' + l + ' não têm venda registada com valor e contam 0 € de receita nas subparcelas.'; };
C.receitas = (S, y0, cfg, ix) => {
  const rec = {};
  const R = (s) => (rec[s] = rec[s] || { kg: 0, rec: 0, rec_i: 0 });
  const fI = (v) => 1 + C.ivaVenda(v, cfg) / 100; // IVA gravado em cada venda
  const colh = (S.atv || []).filter((a) => a.tipo === 'colheita' && C.inCamp(a.data, y0, cfg));
  const vend = (S.venda || []).filter((v) => C.inCamp(v.data, y0, cfg));
  const parts = [];
  colh.forEach((a) => C.pesos(a.subs, ix).forEach(([s, w]) => { const p = { a, sub: s, kg: C.N(a.kg) * w, fruta: a.fruta, lote: a.lote || '', data: a.data, rec: 0 }; parts.push(p); R(s).kg += p.kg; }));
  const pool = {}, direta = new Set();
  let total = 0, total_i = 0;
  vend.forEach((v) => {
    const val = C.N(v.valor), f = fI(v); total += val; total_i += val * f;
    if (v.sub && ix.sub[v.sub]) { if (val) direta.add(v.sub); R(v.sub).rec += val; R(v.sub).rec_i += val * f; return; }
    if (v.lote) { const ps = parts.filter((p) => p.lote === v.lote); const K = ps.reduce((t, p) => t + p.kg, 0); if (K > 0) { ps.forEach((p) => { const r = val * p.kg / K; R(p.sub).rec += r; R(p.sub).rec_i += r * f; p.rec += r; p.ligada = true; }); return; } }
    (pool[v.fruta] = pool[v.fruta] || []).push(v);
  });
  const J = C.N(cfg && cfg.janela_dias) || 10;
  let semColheita = 0, semColheita_i = 0;
  Object.entries(pool).forEach(([fruta, vs]) => {
    const tv = vs.reduce((t, v) => t + C.N(v.valor), 0), tvi = vs.reduce((t, v) => t + C.N(v.valor) * fI(v), 0);
    let atrib = 0, atrib_i = 0;
    // sem vendas logo a seguir à colheita, usa-se o preço médio das vendas da mesma campanha ou do ano seguinte à colheita;
    // uma colheita de um ano sem vendas registadas não recebe o preço de outros anos
    const media = (p, d) => { const cp = C.camp(p.data, cfg), m = { kg: 0, val: 0, vali: 0 }; vs.forEach((v) => { const dv = C.day(v.data); if (C.camp(v.data, cfg) === cp || (dv >= d && dv < d + 365 * 864e5)) { m.kg += C.N(v.kg); m.val += C.N(v.valor); m.vali += C.N(v.valor) * fI(v); } }); return m; };
    parts.filter((p) => p.fruta === fruta && !p.ligada).forEach((p) => {
      const d = C.day(p.data); let kg = 0, val = 0;
      let vali = 0;
      vs.forEach((v) => { const dv = C.day(v.data); if (dv >= d && dv <= d + J * 864e5) { kg += C.N(v.kg); val += C.N(v.valor); vali += C.N(v.valor) * fI(v); } });
      if (!(kg > 0)) ({ kg, val, vali } = media(p, d));
      const pr = kg > 0 ? val / kg : 0, fm = val > 0 ? vali / val : 1;
      const r = p.kg * pr; R(p.sub).rec += r; R(p.sub).rec_i += r * fm; p.rec += r; atrib += r; atrib_i += r * fm;
    });
    semColheita += tv - atrib; semColheita_i += tvi - atrib_i;
  });
  if (S._loc) { total = Object.values(rec).reduce((t, r) => t + r.rec, 0); total_i = Object.values(rec).reduce((t, r) => t + r.rec_i, 0); semColheita = semColheita_i = 0; }
  // colheitas que ficam sem receita: sem venda registada, ou com as vendas sem valor
  // (menos os quilos a que um acerto de campanha já deu destino: perda, consumo próprio, venda sem registo…)
  const semVenda = { kg: 0, anos: [] }, fecho = C.frutaFechada ? C.frutaFechada(S) : {}, falta = {};
  parts.forEach((p) => { if (p.rec || p.ligada || direta.has(p.sub) || !p.kg || !/^\d{4}-/.test(p.data || '')) return; const y = +String(p.data).slice(0, 4), k = y + '|' + (C.frutaK ? C.frutaK(p.fruta) : p.fruta); falta[k] = falta[k] || { y, kg: 0 }; falta[k].kg += p.kg; });
  Object.entries(falta).forEach(([k, x]) => { const kg = x.kg - (fecho[k] || 0); if (kg < 0.5) return; semVenda.kg += kg; if (!semVenda.anos.includes(x.y)) semVenda.anos.push(x.y); });
  semVenda.anos.sort();
  return { rec, parts, semColheita, semColheita_i, total, total_i, semVenda };
};
C.amortizacao = (inv, y0, cfg) => {
  const v = C.N(inv.valor), vida = Math.max(1, C.N(inv.vida) || 1), res = C.N(inv.residual);
  if (C.ePer(y0)) {
    // Num período: a parte da amortização anual que cabe nos dias do período (ou tudo na data da compra).
    if (!inv.data) return 0;
    if ((cfg && cfg.invest_modo) === 'total') return C.inCamp(inv.data, y0) ? v : 0;
    const ini = String(inv.data).slice(0, 10), fim = C.addDays(ini, Math.round(vida * 365.25));
    const a = y0.de && y0.de > ini ? y0.de : ini, f0 = C.addDays(y0.ate || y0.hoje || C.iso(Date.now()), 1), b = f0 < fim ? f0 : fim;
    const dias = Math.max(0, (C.day(b) - C.day(a)) / 864e5);
    return Math.round(Math.min(v - res, ((v - res) / vida) * (dias / 365)) * 100) / 100;
  }
  const yi = C.camp(inv.data, cfg);
  if ((cfg && cfg.invest_modo) === 'total') return y0 === yi ? v : 0;
  return y0 >= yi && y0 < yi + vida ? (v - res) / vida : 0;
};
C.rentab = (S, y0, cfg) => {
  const ix = C.index(S), st = C.stock(S);
  const K = ['pr', 'mo', 'eq', 'sv', 'inf', 'out', 'am'];
  const KC = { 'Produtos': 'pr', 'Mão de obra': 'mo', 'Equipamentos': 'eq', 'Serviços': 'sv', 'Infraestrutura': 'inf', 'Outros': 'out', 'Amortizações': 'am' };
  const cs = {}; (S.sub || []).forEach((s) => { cs[s.id] = { iva: 0 }; K.forEach((k) => { cs[s.id][k] = 0; cs[s.id][k + '_v'] = 0; }); });
  const geral = { iva: 0 }; K.forEach((k) => { geral[k] = 0; geral[k + '_v'] = 0; });
  const reparte = (ids, k, val) => { const ps = C.pesos(ids, ix); if (!ps.length) { geral[k] += val; return; } ps.forEach(([s, w]) => { cs[s][k] += val * w; }); };
  const comV = (ids, k, val, iv) => { reparte(ids, k, val); reparte(ids, k + '_v', iv); reparte(ids, 'iva', iv); }; // valor e o seu IVA (_v), por categoria
  (S.atv || []).filter((a) => C.inCamp(a.data, y0, cfg)).forEach((a) => C.partesAtv(a).forEach((x) => { const c = C.custoAtv(x.a, ix, st, cfg); ['pr', 'mo', 'eq', 'sv'].forEach((k) => comV(x.subs, k, c[k], C.N(c[k + '_iva']) ? c[k + '_iva'] - c[k] : 0)); }));
  (S.custo || []).filter((c) => C.inCamp(c.data, y0, cfg)).forEach((c) => { const v = C.N(c.valor); const vi = C.N(c.valor_iva) > 0 ? C.N(c.valor_iva) - v : v * (c.iva !== undefined && c.iva !== '' && c.iva !== null ? C.N(c.iva) : C.taxaIva(KC[c.cat] === 'mo' ? 'iva_mo' : 'iva_custo', cfg)) / 100; comV(c.subs, KC[c.cat] || 'out', v, vi); });
  (S.inv || []).forEach((i) => { const a = C.amortizacao(i, y0, cfg); if (a) comV(i.subs, 'am', a, a * C.ivaInv(i, cfg) / 100); });
  const R = C.receitas(S, y0, cfg, ix);
  const outras = {}, outras_i = {}; let outrasGeral = 0, outrasGeral_i = 0, outrasTotal = 0, outrasTotal_i = 0;
  (S.receita || []).filter((x) => C.inCamp(x.data, y0, cfg)).forEach((x) => { const v = C.N(x.valor), vi = v * (1 + C.ivaReceita(x, cfg) / 100); outrasTotal += v; outrasTotal_i += vi; const ps = C.pesos(x.subs, ix); if (!ps.length) { outrasGeral += v; outrasGeral_i += vi; return; } ps.forEach(([s, w]) => { outras[s] = (outras[s] || 0) + v * w; outras_i[s] = (outras_i[s] || 0) + vi * w; }); });
  const geralTot = K.reduce((t, k) => t + geral[k], 0);
  const modo = (cfg && cfg.reparticao) || 'nao';
  // uma subparcela arquivada antes do início do período já não leva parte dos custos gerais
  const ini0 = C.ePer(y0) ? String(y0.de || '') : C.range(y0, cfg)[0], parteG = new Set((S.sub || []).filter((s) => { const d = ini0 ? C.foraDesde(S, 'sub', s) : ''; return !d || d === '?' || d >= ini0; }).map((s) => s.id));
  const prodSubs = (S.sub || []).filter((s) => C.N(s.area_ha) > 0 && parteG.has(s.id));
  const base = prodSubs.reduce((t, s) => t + (modo === 'plantas' ? C.plantas(s) : C.N(s.area_ha)), 0);
  // a produção prevista na ficha é a de um ano: em datas com várias colheitas conta uma vez por cada ano com colheita
  const prev_anos = Math.max(1, new Set((S.atv || []).filter((x) => x.tipo === 'colheita' && /^\d{4}-/.test(x.data || '') && C.inCamp(x.data, y0, cfg)).map((x) => String(x.data).slice(0, 4))).size);
  const rows = (S.sub || []).map((s) => {
    const c = cs[s.id], r = R.rec[s.id] || { kg: 0, rec: 0 }, a = C.N(s.area_ha);
    const rep = modo !== 'nao' && base > 0 && a > 0 && parteG.has(s.id) ? geralTot * (modo === 'plantas' ? C.plantas(s) : a) / base : 0;
    const direta = K.reduce((t, k) => t + c[k], 0);
    const despesa = direta + rep;
    const ro = outras[s.id] || 0;
    const resultado = r.rec + ro - despesa;
    const repI = geralTot > 0 ? rep * geral.iva / geralTot : 0;
    const despesa_i = despesa + c.iva + repI, receita_i = (r.rec_i != null ? r.rec_i : r.rec) + (outras_i[s.id] || 0);
    const prev_kg = r.kg > 0 || C.emUso(S, 'sub', s) ? C.N(s.prev_kg_ha) * a * prev_anos : 0, prev_rec = prev_kg * C.N(s.prev_preco), prev_rec_i = C.comIva(prev_rec, C.taxaIva('iva_venda', cfg));
    return { id: s.id, nome: s.nome, cultura: s.cultura || '—', grupo: s.grupo || '', area: a, plantas: C.plantas(s), kg: r.kg, receita: r.rec, outras: ro, outras_i: outras_i[s.id] || 0, ...c, rep, rep_v: repI, direta, despesa, resultado, despesa_i, receita_i, resultado_i: receita_i - despesa_i,
      res_ha: a > 0 ? resultado / a : 0, kg_ha: a > 0 ? r.kg / a : 0, custo_kg: r.kg > 0 ? despesa / r.kg : 0, rec_kg: r.kg > 0 ? r.rec / r.kg : 0, prev_kg, prev_rec, prev_rec_i };
  });
  const cult = {};
  rows.forEach((r) => { const g = (cult[r.cultura] = cult[r.cultura] || { cultura: r.cultura, n: 0, area: 0, kg: 0, receita: 0, outras: 0, despesa: 0, resultado: 0, prev_kg: 0, prev_rec: 0 }); g.n++; g.area += r.area; g.kg += r.kg; g.receita += r.receita; g.outras += r.outras; g.despesa += r.despesa; g.resultado += r.resultado; g.despesa_i = (g.despesa_i || 0) + r.despesa_i; g.receita_i = (g.receita_i || 0) + r.receita_i; g.resultado_i = (g.resultado_i || 0) + r.resultado_i; g.prev_kg += r.prev_kg; g.prev_rec += r.prev_rec; });
  const culturas = Object.values(cult).map((g) => ({ ...g, res_ha: g.area > 0 ? g.resultado / g.area : 0, custo_kg: g.kg > 0 ? g.despesa / g.kg : 0 })).sort((a, b) => b.res_ha - a.res_ha);
  const area = rows.reduce((t, r) => t + r.area, 0);
  const despesaTotal = rows.reduce((t, r) => t + r.direta, 0) + geralTot;
  const receitaTotal = R.total + outrasTotal;
  const resultado = receitaTotal - despesaTotal;
  const despesaTotal_i = despesaTotal + rows.reduce((t, r) => t + r.iva, 0) + geral.iva, receitaTotal_i = R.total_i + outrasTotal_i;
  return { despesaTotal_i, receitaTotal_i, resultado_i: receitaTotal_i - despesaTotal_i, geralTot_i: geralTot + geral.iva, rows, culturas, geral, geralTot, modo, receitaVendas: R.total, receitaVendas_i: R.total_i, outrasTotal, outrasTotal_i, outrasGeral, outrasGeral_i, receitaTotal, semColheita: R.semColheita, semColheita_i: R.semColheita_i, semVenda: R.semVenda, despesaTotal, resultado, area, res_ha: area > 0 ? resultado / area : 0, margem: receitaTotal > 0 ? resultado / receitaTotal : 0, parts: R.parts,
    prev_anos, prev_rec: rows.reduce((t, r) => t + r.prev_rec, 0), prev_rec_i: rows.reduce((t, r) => t + r.prev_rec_i, 0), prev_kg: rows.reduce((t, r) => t + r.prev_kg, 0) };
};
// A mesma rentabilidade com todos os valores já com IVA (receitas, cada categoria de despesa, resultados e valores por hectare e por quilo).
C.rentabCom = (r) => {
  const K = ['pr', 'mo', 'eq', 'sv', 'inf', 'out', 'am'], soma = (o) => { const n = { ...o }; K.forEach((k) => { n[k] = o[k] + o[k + '_v']; }); return n; };
  const linha = (x) => { const a = x.area, despesa = x.despesa_i, resultado = x.receita_i - x.despesa_i, receita = x.receita_i - x.outras_i;
    return { ...soma(x), s: x, receita, outras: x.outras_i, prev_rec: x.prev_rec_i, rep: x.rep + x.rep_v, direta: x.direta + x.iva, despesa, resultado, res_ha: a > 0 ? resultado / a : 0, custo_kg: x.kg > 0 ? despesa / x.kg : 0, rec_kg: x.kg > 0 ? receita / x.kg : 0 }; };
  const rows = r.rows.map(linha), cult = {};
  rows.forEach((x) => { const g = (cult[x.cultura] = cult[x.cultura] || { receita: 0, outras: 0 }); g.receita += x.receita; g.outras += x.outras; });
  const culturas = r.culturas.map((g) => ({ ...g, s: g, ...cult[g.cultura], despesa: g.despesa_i, resultado: g.resultado_i, res_ha: g.area > 0 ? g.resultado_i / g.area : 0, custo_kg: g.kg > 0 ? g.despesa_i / g.kg : 0 })).sort((a, b) => b.res_ha - a.res_ha);
  return { ...r, s: r, rows, culturas, prev_rec: r.prev_rec_i, geral: soma(r.geral), geralTot: r.geralTot_i, receitaVendas: r.receitaVendas_i, outrasTotal: r.outrasTotal_i, outrasGeral: r.outrasGeral_i, receitaTotal: r.receitaTotal_i, semColheita: r.semColheita_i,
    despesaTotal: r.despesaTotal_i, resultado: r.resultado_i, res_ha: r.area > 0 ? r.resultado_i / r.area : 0, margem: r.receitaTotal_i > 0 ? r.resultado_i / r.receitaTotal_i : 0 };
};
// a que se mostra no ecrã e nos relatórios: com IVA, ou sem, conforme Definições › Custos e IVA (.s guarda a versão sem IVA)
C.rentabVer = (S, y0, cfg) => { const r = C.rentab(S, y0, cfg); return C.ivaOn(cfg) ? C.rentabCom(r) : r; };
C.KC = { 'Pereira': 0.95, 'Pereira-nashi': 0.95, 'Macieira': 0.95, 'Ameixeira': 0.9, 'Pessegueiro': 0.9, 'Cerejeira': 0.9, 'Videira': 0.6, 'Viveiro': 0.8, 'Ameixa': 0.9, 'Pera Rocha': 0.95, 'Pera Vitória': 0.95, 'Pera': 0.95, 'Pêra Rocha': 0.95, 'Pêra Vitória': 0.95, 'Pêra': 0.95, 'Uva': 0.6, 'Viveiros': 0.8 };
// nomes de fruto (ou antigos) → nome da planta, como no catálogo SIFITO da DGAV
C.PLANTA = [[/^(p[eê]ra|pereira)(?=\s|$)/i, 'Pereira'], [/^(ameixa|ameixeira|ameixoeira)(?=\s|$)/i, 'Ameixeira'], [/^(uva|vinha|videira)(?=\s|$)/i, 'Videira'], [/^(ma[cç][aã]|macieira)(?=\s|$)/i, 'Macieira'], [/^(cereja|cerejeira)(?=\s|$)/i, 'Cerejeira'],
  [/^(p[eê]ssego|nectarina|pessegueiro)(?=\s|$)/i, 'Pessegueiro'], [/^(damasco|alperce|damasqueiro)(?=\s|$)/i, 'Damasqueiro'], [/^(azeitona|olival|oliveira)(?=\s|$)/i, 'Oliveira'], [/^(am[eê]ndoa|amendoeira)(?=\s|$)/i, 'Amendoeira'], [/^(laranja|laranjeira)(?=\s|$)/i, 'Laranjeira'],
  [/^(lim[aã]o|limoeiro)(?=\s|$)/i, 'Limoeiro'], [/^(kiwi|actin[ií]dia)(?=\s|$)/i, 'Actinidia (=kiwi)'], [/^(figo|figueira)(?=\s|$)/i, 'Figueira'], [/^(morango|morangueiro)(?=\s|$)/i, 'Morangueiro'], [/^(castanha|castanheiro)(?=\s|$)/i, 'Castanheiro'], [/^(noz|nogueira)(?=\s|$)/i, 'Nogueira'], [/^(marmelo|marmeleiro)(?=\s|$)/i, 'Marmeleiro'], [/^viveiros?(?=\s|$)/i, 'Viveiro']];
C.culturaPlanta = (txt) => {
  const t = String(txt || '').trim(); if (!t) return { cultura: '', variedade: '' };
  for (const [re, p] of C.PLANTA) { const m = t.match(re); if (m) { const r0 = t.slice(m[0].length); if (m[0].toLowerCase() === p.toLowerCase() && /^\s*[(;=]/.test(r0)) return { cultura: t, variedade: '' }; const resto = r0.replace(/^[\s\-–(]+|[)\s]+$/g, ''); return { cultura: p, variedade: resto }; } }
  return { cultura: t, variedade: '' };
};
C.kcDe = (cultura) => { const c = String(cultura || ''); if (C.KC[c]) return C.KC[c]; const p = C.culturaPlanta(c).cultura; return C.KC[p] || 0.8; };
// Kc ao longo do ano (FAO-56, Allen et al. 1998, Quadro 12: Kc inicial, intermédio e final), para o hemisfério norte.
// Fruteiras de folha caduca e vinha: em repouso vegetativo (15 de novembro a fim de fevereiro) não há necessidade de rega.
// As de folha persistente (oliveira, citrinos) mantêm o Kc todo o ano.
C.KC_FASES = {
  Pereira: [0.45, 0.95, 0.70], 'Pereira-nashi': [0.45, 0.95, 0.70], Macieira: [0.45, 0.95, 0.70], Cerejeira: [0.45, 0.95, 0.70], Marmeleiro: [0.45, 0.95, 0.70],
  Ameixeira: [0.45, 0.90, 0.65], Pessegueiro: [0.45, 0.90, 0.65], Damasqueiro: [0.45, 0.90, 0.65], Amendoeira: [0.40, 0.90, 0.65], Figueira: [0.45, 0.90, 0.65],
  Videira: [0.30, 0.70, 0.45], Viveiro: [0.40, 0.80, 0.60], 'Actinidia (=kiwi)': [0.40, 1.05, 1.05], Nogueira: [0.50, 1.10, 0.65], Castanheiro: [0.50, 1.10, 0.65],
};
C.KC.Oliveira = C.KC.Oliveira || 0.70; C.KC.Laranjeira = C.KC.Laranjeira || 0.65; C.KC.Limoeiro = C.KC.Limoeiro || 0.65;
C.PERSISTENTES = ['Oliveira', 'Laranjeira', 'Limoeiro', 'Tangerineira', 'Toranjeira', 'Abacateiro', 'Morangueiro'];
C.kcFase = (cultura, data, kcProprio) => {
  const p = C.KC_FASES[cultura] ? cultura : C.culturaPlanta(cultura).cultura;
  const f = C.KC_FASES[p];
  const proprio = C.N(kcProprio);
  if (!f || C.PERSISTENTES.includes(p)) return { kc: proprio || C.kcDe(cultura), fase: '' };
  const m = Number(String(data || '').slice(5, 7)) || 1, d = Number(String(data || '').slice(8, 10)) || 1;
  const esc = proprio ? proprio / f[1] : 1; // um Kc próprio da subparcela (o da fase intermédia) ajusta toda a curva
  const [ini, mid, fim] = f.map((x) => Math.round(x * esc * 100) / 100);
  if (m === 12 || m <= 2 || (m === 11 && d >= 15)) return { kc: 0, fase: 'repouso vegetativo' };
  if (m === 3) return { kc: ini, fase: 'abrolhamento' };
  if (m === 4) return { kc: Math.round((ini + mid) / 2 * 100) / 100, fase: 'desenvolvimento' };
  if (m === 5) return { kc: Math.round((ini + 0.75 * (mid - ini)) * 100) / 100, fase: 'desenvolvimento' };
  if (m >= 6 && m <= 8) return { kc: mid, fase: 'plena atividade' };
  if (m === 9) return { kc: Math.round((mid + fim) / 2 * 100) / 100, fase: 'final do ciclo' };
  return { kc: fim, fase: 'final do ciclo' };
};
C.rega = (S, meteo, hoje) => {
  const dias = (meteo && Array.isArray(meteo.dias) ? meteo.dias : []).filter((d) => d.data >= hoje);
  const et0 = dias.reduce((t, d) => t + C.N(d.et0), 0), chuva = dias.reduce((t, d) => t + C.N(d.chuva_mm), 0);
  return (S.sub || []).filter((s) => C.N(s.area_ha) > 0 && C.emUso(S, 'sub', s)).map((s) => {
    const kf = C.kcFase(s.cultura, hoje, s.kc), kc = kf.kc;
    const mm = Math.max(0, et0 * kc - 0.8 * chuva);
    return { id: s.id, nome: s.nome, cultura: s.cultura || '', kc, fase: kf.fase, et0, chuva, mm, m3: mm * C.N(s.area_ha) * 10 };
  });
};
C.exemplo = (hoje) => {
  const y = C.camp(hoje, {}) - 1;
  const d = (m, dd, off) => (off ? y + 1 : y) + '-' + String(m).padStart(2, '0') + '-' + String(dd).padStart(2, '0');
  const F = 'Exemplo';
  const sub = [
    { id: 'ex-s1', nome: 'Pomar Norte', parcela: 'Quinta', cultura: 'Pereira', variedade: 'Rocha', grupo: 'Pomar', area_ha: 1.2, plantas: 3000, prev_kg_ha: 40000, prev_preco: 0.42, fonte: F },
    { id: 'ex-s2', nome: 'Pomar Sul', parcela: 'Quinta', cultura: 'Ameixeira', variedade: 'Black Diamond', grupo: 'Pomar', area_ha: 0.8, plantas: 800, prev_kg_ha: 25000, prev_preco: 0.5, fonte: F },
    { id: 'ex-s3', nome: 'Vinha Velha', parcela: 'Encosta', cultura: 'Videira', variedade: 'Castelão', area_ha: 1, plantas: 2200, prev_kg_ha: 8000, prev_preco: 0.35, fonte: F },
    { id: 'ex-s4', nome: 'Viveiro', parcela: 'Quinta', cultura: 'Viveiro', area_ha: 0.1, plantas: 500, fonte: F },
  ];
  const prod = [
    { id: 'ex-p1', nome: 'Cobre 50 (exemplo)', tipo: 'Fitossanitário', unidade: 'kg', substancia: 'oxicloreto de cobre', is_dias: 21, dose_max_ha: 3, max_apl: 4, stock_min: 2, fonte: F },
    { id: 'ex-p2', nome: 'Inseticida X (exemplo)', tipo: 'Fitossanitário', unidade: 'L', substancia: 'acetamiprida', is_dias: 14, dose_max_ha: 0.5, max_apl: 2, stock_min: 0.5, fonte: F },
    { id: 'ex-p3', nome: 'Adubo NPK 15-15-15 (exemplo)', tipo: 'Fertilizante', unidade: 'kg', n: 15, p2o5: 15, k2o: 15, fonte: F },
    { id: 'ex-p4', nome: 'Gasóleo agrícola', tipo: 'Combustível', unidade: 'L', fonte: F },
  ];
  const compra = [
    { id: 'ex-c1', data: d(11, 20), prod: 'ex-p1', q: 10, valor: 95, fornecedor: 'Agro Exemplo', lote: 'L123', validade: d(12, 31, 1), fonte: F },
    { id: 'ex-c2', data: d(3, 2, 1), prod: 'ex-p2', q: 2, valor: 118, fornecedor: 'Agro Exemplo', fonte: F },
    { id: 'ex-c3', data: d(2, 10, 1), prod: 'ex-p3', q: 600, valor: 330, fornecedor: 'Agro Exemplo', fonte: F },
    { id: 'ex-c4', data: d(2, 10, 1), prod: 'ex-p4', q: 300, valor: 330, fornecedor: 'Posto', fonte: F },
  ];
  const trab = [{ id: 'ex-t1', nome: 'Trabalhador A', custo_hora: 8, tipo: 'Próprio', fonte: F }, { id: 'ex-t2', nome: 'Trabalhador B', custo_hora: 7, tipo: 'Temporário', fonte: F }];
  const maq = [{ id: 'ex-m1', nome: 'Trator 4RM', tipo: 'Trator', custo_hora: 12, horas_base: 2400, manut_cada_h: 250, ultima_manut_h: 2420, fonte: F }, { id: 'ex-m2', nome: 'Pulverizador 600 L', tipo: 'Pulverizador', custo_hora: 4, fonte: F }];
  const atv = [
    { id: 'ex-a1', tipo: 'operacao', data: d(1, 15, 1), operacao: 'Poda', subs: ['ex-s1', 'ex-s2'], trab: [{ t: 'ex-t1', h: 40 }, { t: 'ex-t2', h: 40 }], fonte: F },
    { id: 'ex-a2', tipo: 'pulverizacao', data: d(3, 10, 1), operacao: 'Pulverização', subs: ['ex-s1', 'ex-s2'], prods: [{ p: 'ex-p1', q: 4 }], calda: 2000, alvo: 'Pedrado', hora_ini: '08:30', fit: { 'ex-s1': { c: 'Pereira', o: 'PYUCO', b: '53' }, 'ex-s2': { c: 'Ameixeira', o: 'PRNDO', b: '59' } }, trab: [{ t: 'ex-t1', h: 3 }], maq: [{ m: 'ex-m1', h: 3, t: 'ex-t1', eg: 'ex-e2' }, { m: 'ex-m2', h: 3, t: 'ex-t1', eg: 'ex-e2', de: 'ex-m1' }], temp: 14, vento: 6, fonte: F },
    { id: 'ex-a3', tipo: 'fertilizacao', data: d(3, 20, 1), operacao: 'Fertilização do solo', subs: ['ex-s1', 'ex-s2', 'ex-s3'], prods: [{ p: 'ex-p3', q: 450 }], trab: [{ t: 'ex-t1', h: 4 }], maq: [{ m: 'ex-m1', h: 4 }], fonte: F },
    { id: 'ex-a4', tipo: 'pulverizacao', data: d(5, 5, 1), operacao: 'Pulverização', subs: ['ex-s1'], prods: [{ p: 'ex-p2', q: 0.5 }], calda: 1200, alvo: 'Psila', hora_ini: '07:45', fit: { 'ex-s1': { c: 'Pereira', o: 'PYUCO', b: '72' } }, trab: [{ t: 'ex-t1', h: 2 }], maq: [{ m: 'ex-m1', h: 2, t: 'ex-t1', eg: 'ex-e1' }, { m: 'ex-m2', h: 2, t: 'ex-t1', eg: 'ex-e1', de: 'ex-m1' }], fonte: F },
    { id: 'ex-a5', tipo: 'operacao', data: d(5, 20, 1), operacao: 'Monda', subs: ['ex-s2'], trab: [{ t: 'ex-t2', h: 30 }], fonte: F },
    { id: 'ex-a6', tipo: 'colheita', data: d(7, 8, 1), operacao: 'Colheita', subs: ['ex-s2'], fruta: 'Ameixa', lote: 'Ameixa-EX1', kg: 19000, trab: [{ t: 'ex-t1', h: 24 }, { t: 'ex-t2', h: 24 }], maq: [{ m: 'ex-m1', h: 6 }], fonte: F },
    { id: 'ex-a7', tipo: 'colheita', data: d(8, 18, 1), operacao: 'Colheita', subs: ['ex-s1'], fruta: 'Pera', lote: 'Pera-EX1', kg: 46000, trab: [{ t: 'ex-t1', h: 40 }, { t: 'ex-t2', h: 40 }], maq: [{ m: 'ex-m1', h: 10 }], fonte: F },
    { id: 'ex-a8', tipo: 'colheita', data: d(9, 15, 1), operacao: 'Vindima', subs: ['ex-s3'], fruta: 'Uva', lote: 'Uva-EX1', kg: 7200, servico: 450, fonte: F },
    { id: 'ex-a10', tipo: 'pulverizacao', data: C.addDays(hoje, -3), operacao: 'Tratamento de inverno', subs: ['ex-s1'], prods: [{ p: 'ex-p1', q: 3 }], calda: 1000, alvo: 'Cancro', trab: [{ t: 'ex-t1', h: 2 }], maq: [{ m: 'ex-m1', h: 2, t: 'ex-t1', eg: 'ex-e1' }, { m: 'ex-m2', h: 2, t: 'ex-t1', eg: 'ex-e1', de: 'ex-m1' }], temp: 11, vento: 5, fonte: F },
    { id: 'ex-a9', tipo: 'observacao', data: d(4, 2, 1), operacao: 'Estado fenológico', subs: ['ex-s1'], estado: 'F2 – Plena floração', fonte: F },
  ];
  const venda = [
    { id: 'ex-v1', data: d(7, 10, 1), doc: 'FT EX/1', cliente: 'Central Fruteira (exemplo)', fruta: 'Ameixa', kg: 19000, valor: 9310, emb_tipo: 'Palote', emb_n: 63, lote: 'Ameixa-EX1', pago: 'Sim', fonte: F },
    { id: 'ex-v2', guia: 'ex-gr1', guia_l: 0, data: d(8, 20, 1), doc: 'FT EX/2', cliente: 'Central Fruteira (exemplo)', fruta: 'Pera', kg: 46000, valor: 19780, pago: 'Não', fonte: F },
    { id: 'ex-v3', data: d(9, 16, 1), doc: 'FT EX/3', cliente: 'Adega (exemplo)', fruta: 'Uva', kg: 7200, valor: 2520, pago: 'Não', fonte: F },
  ];
  const custo = [{ id: 'ex-k1', data: d(10, 15), desc: 'Seguro de colheitas (exemplo)', cat: 'Outros', valor: 480, subs: ['ex-s1', 'ex-s2', 'ex-s3'], fonte: F }, { id: 'ex-k2', data: d(11, 1), desc: 'Eletricidade do poço (exemplo)', cat: 'Outros', valor: 360, subs: [], fonte: F }];
  const inv = [{ id: 'ex-i1', data: d(10, 20), desc: 'Pulverizador 600 L (exemplo)', cat: 'Equipamento', valor: 2450, vida: 10, residual: 0, subs: [], fonte: F }];
  const receita = [{ id: 'ex-r1', data: d(6, 30, 1), desc: 'Pagamento base PEPAC (exemplo)', tipo: 'Subsídio', valor: 900, subs: [], fonte: F }];
  const tarefa = [{ id: 'ex-tf1', titulo: 'Verificar armadilhas de psila', data: d(4, 1, 1), subs: ['ex-s1'], estado: 'aberta', recorrencia: 7, fonte: F }];
  const setor = [{ id: 'ex-r-s1', nome: 'Setor 1 – Pomar', subs: ['ex-s1', 'ex-s2'], sistema: 'Gota a gota', emissores: 4000, debito_lh: 2, caudal_m3h: 8, fonte: F }, { id: 'ex-r-s2', nome: 'Setor 2 – Vinha', subs: ['ex-s3'], sistema: 'Gota a gota', emissores: 2200, debito_lh: 2.2, caudal_m3h: 4.84, fonte: F }];
  sub[0].setor = 'ex-r-s1'; sub[1].setor = 'ex-r-s1'; sub[2].setor = 'ex-r-s2';
  atv.push({ id: 'ex-a11', tipo: 'rega', data: d(6, 12, 1), operacao: 'Rega', setor: 'ex-r-s1', subs: ['ex-s1', 'ex-s2'], horas_rega: 6, contador: 1520, fonte: F });
  atv.push({ id: 'ex-a12', tipo: 'rega', data: d(7, 2, 1), operacao: 'Fertirrega', setor: 'ex-r-s1', subs: ['ex-s1', 'ex-s2'], horas_rega: 5, prods: [{ p: 'ex-p3', q: 60 }], contador: 1560, fonte: F });
  trab[0].num_aplicador = 'AP-0000 (exemplo)';
  const ent = [{ id: 'ex-e1', nome: 'Central Fruteira (exemplo)', tipo: 'Cliente', fonte: F }, { id: 'ex-e2', nome: 'Agro Exemplo', tipo: 'Fornecedor', fonte: F }];
  const contador = [{ id: 'ex-ct1', nome: 'Contador geral do furo', codigo: 'CT-01', setores: ['ex-r-s1', 'ex-r-s2'], unidade: 'm³', visivel: 'Sim', fonte: F }];
  atv.push({ id: 'ex-a13', tipo: 'contador', data: d(6, 1, 1), hora_ini: '08:00', operacao: 'Leitura de contador', contador_id: 'ex-ct1', leitura: 1480, leitura_un: 'm³', variacao: '', subs: ['ex-s1', 'ex-s2', 'ex-s3'], fonte: F });
  atv.push({ id: 'ex-a14', tipo: 'contador', data: d(7, 1, 1), hora_ini: '08:00', operacao: 'Leitura de contador', contador_id: 'ex-ct1', leitura: 1612, leitura_un: 'm³', variacao: 132, subs: ['ex-s1', 'ex-s2', 'ex-s3'], fonte: F });
  // guia de remessa ainda por faturar (a fruta já está no armazém do comprador; o preço chega depois)
  const doc = [{ id: 'ex-gr1', mov: 'Saída', tipo_doc: 'Guia de remessa', tipo_mov: 'Remessa ao comprador', codigo: 'GR 2026/1 (exemplo)', data: d(8, 18, 1), entidade: 'Central Fruteira (exemplo)', origem: 'Armazém da exploração', destino: 'Armazém da Central Fruteira', linhas: [{ produto: 'Pera', fruta: 'Pera', quantidade: 46000, unidade: 'kg', lote: 'Pera-EX1', iva: 6 }], embs: [{ tipo: 'Palote', n: 152 }], servicos: [], fonte: F },
    // palotes vazios que o comprador entrega antes de cada colheita: voltam com a fruta
    { id: 'ex-ge1', mov: 'Entrada', tipo_doc: 'Guia de transporte', tipo_mov: 'Embalagens recebidas', codigo: 'GT 2026/11 (exemplo)', data: d(7, 4, 1), entidade: 'Central Fruteira (exemplo)', linhas: [], embs: [{ tipo: 'Palote', n: 70 }], servicos: [], fonte: F },
    { id: 'ex-ge2', mov: 'Entrada', tipo_doc: 'Guia de transporte', tipo_mov: 'Embalagens recebidas', codigo: 'GT 2026/19 (exemplo)', data: d(8, 14, 1), entidade: 'Central Fruteira (exemplo)', linhas: [], embs: [{ tipo: 'Palote', n: 150 }], servicos: [], fonte: F }];
  return { sub, prod, compra, trab, maq, atv, venda, custo, inv, receita, tarefa, setor, ent, contador, doc };
};
// ---------- limites de cada produto por cultura ----------
// O SIFITO (DGAV) dá o intervalo de segurança, a dose e o n.º de aplicações por cultura. A ficha do produto guarda-os em
// lim = { em, c: { cultura da subparcela: { s, is, n, ha } }, f: { is, n, ha } }, em que f são os valores postos na ficha pelo sistema.
// Um valor escrito à mão na ficha só conta quando é mais exigente do que o oficial (IS maior, dose ou n.º de aplicações menor).
C.chaveCult = (s) => (s ? String(s.cultura_sifito || C.culturaPlanta(s.cultura).cultura || '').trim() : '');
C.LIMC = { is: 'is_dias', n: 'max_apl', ha: 'dose_max_ha' };
C.limDe = (p, s, k) => {
  if (!p) return 0;
  const f = C.N(p[C.LIMC[k]]), L = p.lim && p.lim.c && p.lim.c[C.chaveCult(s)];
  if (!L) return f;
  const auto = p.lim.f && C.N(p.lim.f[k]) === f, o = C.N(L[k]);
  if (L.nao) return auto ? 0 : f; // cultura sem uso autorizado: não há limites oficiais (o aviso é outro); só conta o que se escreveu à mão
  if (!f || auto) return o;
  if (!o) return f;
  return k === 'is' ? Math.max(f, o) : Math.min(f, o);
};
// o mais exigente das subparcelas do registo
C.limSubs = (p, subs, ix, k) => { const v = (subs || []).map((s) => C.limDe(p, ix.sub[s], k)).filter(Boolean); if (!(subs || []).length) return p ? C.N(p[C.LIMC[k]]) : 0; return v.length ? (k === 'is' ? Math.max(...v) : Math.min(...v)) : 0; };
C.isSubs = (p, subs, ix) => C.limSubs(p, subs, ix, 'is');
C.areaAtv = (a, ix) => (C.N(a && a.area_trab) > 0 ? C.N(a.area_trab) : C.areaSubs(a && a.subs, ix));
C.alertas = (S, cfg, hoje, meteo) => {
  const ix = C.index(S), st = C.stock(S), out = [], A = (cfg && cfg.auto) || {};
  const on = (k) => A[k] !== false;
  const nome = (ids) => (ids || []).map((s) => (ix.sub[s] && ix.sub[s].nome) || '?').join(', '), nP = (x) => x.nome || '(sem nome)';
  const y0 = C.camp(hoje, cfg);
  const apl = (S.atv || []).filter((a) => (a.prods || []).length);
  // doses, colheitas e aplicações a mais: só os últimos 12 meses, juntas por produto (o histórico está no relatório «Conformidade dos tratamentos»)
  const ha1 = C.addDays(hoje, -365), VER = ' Veja o relatório «Conformidade dos tratamentos».', junta = (m, k, x) => (m[k] = m[k] || []).push(x);
  if (on('is')) {
    const colh = (S.atv || []).filter((c) => c.tipo === 'colheita'), dentro = {};
    apl.forEach((a) => (a.prods || []).forEach((l) => {
      const p = ix.prod[l.p]; if (!p) return;
      const g = {}; (a.subs || []).forEach((s) => { const d = C.limDe(p, ix.sub[s], 'is'); if (d) (g[d] = g[d] || []).push(s); });
      Object.entries(g).forEach(([d, subs]) => {
        const fim = C.addDays(a.data, C.N(d));
        const uso = subs.filter((s) => !ix.sub[s] || C.emUso(S, 'sub', ix.sub[s]));
        if (fim >= hoje && a.data <= hoje && uso.length) out.push({ n: 'aviso', a: 'Fitossanidade', t: 'Intervalo de segurança de ' + nP(p) + ': não colher em ' + nome(uso) + ' antes de ' + fim + '.', d: fim });
        colh.filter((c) => c.data >= ha1 && c.data > a.data && c.data < fim && (c.subs || []).some((s) => subs.includes(s))).forEach((c) => junta(dentro, p.id, { p, d: c.data, t: 'Colheita de ' + c.data + ' em ' + nome(c.subs.filter((s) => subs.includes(s))) + ' feita dentro do intervalo de segurança de ' + nP(p) + ' (aplicado a ' + a.data + ', só a partir de ' + fim + ').' }));
      });
    }));
    Object.values(dentro).forEach((g) => out.push({ n: 'erro', a: 'Fitossanidade', t: g.length === 1 ? g[0].t : nP(g[0].p) + ': ' + g.length + ' colheitas feitas dentro do intervalo de segurança nos últimos 12 meses (a última a ' + g.map((x) => x.d).sort().pop() + ').' + VER }));
  }
  if (on('dose')) {
    const acima = {};
    apl.filter((a) => a.data >= ha1).forEach((a) => { const ar = C.areaAtv(a, ix); if (!(ar > 0)) return; (a.prods || []).forEach((l) => { const p = ix.prod[l.p], mx = p ? C.limSubs(p, a.subs, ix, 'ha') : 0, d = C.N(l.q) / ar; if (mx && d > mx * 1.01) junta(acima, p.id, { p, d, r: d / mx, x: INTL.dec(d, 2) + ' ' + (p.unidade || '') + '/ha em ' + a.data, sb: nome(a.subs), mx }); }); });
    Object.values(acima).forEach((g) => { const m = g.sort((x, y) => y.r - x.r)[0]; out.push({ n: 'erro', a: 'Fitossanidade', t: g.length === 1 ? nP(m.p) + ' a ' + m.x + ' (' + m.sb + '), acima da dose máxima de ' + INTL.dec(m.mx) + '.' : nP(m.p) + ': ' + g.length + ' aplicações acima da dose máxima nos últimos 12 meses (a maior, ' + m.x + ', para um máximo de ' + INTL.dec(m.mx) + ').' + VER }); });
  }
  if (on('siflim')) {
    const fora = {};
    apl.filter((a) => a.data >= ha1).forEach((a) => (a.prods || []).forEach((l) => { const p = ix.prod[l.p], c = p && p.lim && p.lim.c; if (!c) return; const cs = [...new Set((a.subs || []).map((s) => C.chaveCult(ix.sub[s])))].filter((k) => c[k] && c[k].nao); if (cs.length) junta(fora, p.id, { p, cs: cs.map((k) => c[k].s), d: a.data }); }));
    Object.values(fora).forEach((g) => out.push({ n: 'aviso', a: 'Fitossanidade', t: nP(g[0].p) + ': ' + (g.length === 1 ? 'aplicado a ' + g[0].d : g.length + ' aplicações nos últimos 12 meses (a última a ' + g.map((x) => x.d).sort().pop() + ')') + ' em ' + [...new Set(g.flatMap((x) => x.cs))].join(' e ') + ', cultura que não consta dos usos autorizados no SIFITO de hoje. Confirme o rótulo.' }));
  }
  if (on('maxapl')) {
    // conta dias de aplicação: o mesmo produto duas vezes no mesmo dia e na mesma subparcela é uma aplicação
    const cnt = {}, mais = {};
    apl.filter((a) => C.inCamp(a.data, y0, cfg)).forEach((a) => (a.prods || []).forEach((l) => (a.subs || []).forEach((s) => { const k = l.p + '|' + s; (cnt[k] = cnt[k] || new Set()).add(a.data); })));
    Object.entries(cnt).forEach(([k, ds]) => { const [pid, s] = k.split('|'), n = ds.size; const p = ix.prod[pid]; const mx = p ? C.limDe(p, ix.sub[s], 'n') : 0; if (mx && n > mx) junta(mais, pid, { p, n, mx, s: nome([s]) }); });
    Object.values(mais).forEach((g) => { const x = g[0]; out.push({ n: 'erro', a: 'Fitossanidade', t: g.length === 1 ? nP(x.p) + ' aplicado ' + x.n + ' vezes em ' + x.s + ' neste ciclo cultural (máximo ' + x.mx + ').' : nP(x.p) + ' acima do número máximo de aplicações em ' + g.length + ' subparcelas neste ciclo cultural: ' + g.slice(0, 4).map((y) => y.s + ' (' + y.n + ' de ' + y.mx + ')').join(', ') + (g.length > 4 ? '…' : '') + '.' + VER }); });
  }
  if (on('stock')) Object.values(st).forEach((r) => {
    if (r.p.tipo === 'Embalagem' && !(r.compras || []).length) return; // as embalagens de quem compra a fruta têm conta própria (C.embAlertas)
    if (!C.emUso(S, 'prod', r.p)) return; // de um produto arquivado já não se compra nem se aplica
    if (r.stock < -0.0001) out.push({ n: 'erro', a: 'Stock', t: nP(r.p) + ': stock negativo (' + r.stock.toFixed(2) + ' ' + (r.p.unidade || '') + '). Falta registar compras.' });
    else if (C.N(r.p.stock_min) && r.stock < C.N(r.p.stock_min)) out.push({ n: 'aviso', a: 'Stock', t: nP(r.p) + ': restam ' + r.stock.toFixed(2) + ' ' + (r.p.unidade || '') + ', abaixo do mínimo de ' + r.p.stock_min + '.', tarefa: 'Comprar ' + nP(r.p) });
  });
  if (on('validade')) (S.compra || []).forEach((c) => { if (!c.validade) return; const p = ix.prod[c.prod]; const dias = (C.day(c.validade) - C.day(hoje)) / 864e5; if (dias <= (C.N(cfg && cfg.validade_dias) || 30) && st[c.prod] && st[c.prod].stock > 0) out.push({ n: dias < 0 ? 'erro' : 'aviso', a: 'Stock', t: (p ? nP(p) : 'Produto') + (c.lote ? ' (lote ' + c.lote + ')' : '') + (dias < 0 ? ' fora de validade desde ' : ' perde a validade a ') + c.validade + '.' }); });
  if (on('manut')) (S.maq || []).filter((m) => C.emUso(S, 'maq', m)).forEach((m) => {
    const usadas = C.N(m.horas_base) + (S.atv || []).reduce((t, a) => t + (a.maq || []).filter((l) => l.m === m.id).reduce((u, l) => u + C.N(l.h), 0), 0);
    const cada = C.N(m.manut_cada_h); if (!cada) return;
    const prox = C.N(m.ultima_manut_h) + cada;
    if (usadas >= prox - (C.N(cfg && cfg.manut_aviso_h) || 10)) out.push({ n: usadas >= prox ? 'erro' : 'aviso', a: 'Máquinas', t: nP(m) + ': ' + usadas.toFixed(0) + ' h de trabalho, manutenção prevista às ' + prox.toFixed(0) + ' h.', tarefa: 'Manutenção de ' + nP(m) });
  });
  if (on('tarefas')) (S.tarefa || []).filter((t) => t.estado !== 'feita' && t.data && t.data < hoje && !C.soFora(S, t)).forEach((t) => out.push({ n: 'aviso', a: 'Tarefas', t: 'Tarefa em atraso desde ' + t.data + ': ' + (t.titulo || 'sem título') + '.' }));
  if (on('meteo') && meteo && Array.isArray(meteo.dias)) meteo.dias.forEach((d) => {
    if (d.data >= hoje && d.tmin != null && C.N(d.tmin) <= (cfg && cfg.geada != null && cfg.geada !== '' ? C.N(cfg.geada) : 1)) out.push({ n: 'aviso', a: 'Clima', t: 'Risco de geada a ' + d.data + ': mínima prevista de ' + d.tmin + ' °C.', d: d.data });
  });
  if (on('qualidade')) {
    const vend = (S.venda || []).filter((v) => C.inCamp(v.data, y0, cfg) || C.inCamp(v.data, y0 - 1, cfg));
    vend.forEach((v) => { const kg = C.N(v.kg), val = C.N(v.valor); if (kg > 100 && val > 0 && val / kg < 0.05) out.push({ n: 'aviso', a: 'Vendas', t: 'Venda ' + (v.doc || '') + ' de ' + v.data + ': ' + Math.round(kg) + ' kg de ' + (v.fruta || '') + ' por ' + INTL.moeda(INTL.dec(C.ivaOn(cfg) ? C.comIva(val, C.ivaVenda(v, cfg)) : val, 2)) + (C.ivaOn(cfg) ? ' com IVA' : '') + '. Falta o valor?' }); });
  }
  // vendas de fruta sem valor: a fruta é vendida e só é paga (e o preço conhecido) mais tarde; o aviso fica até se inserir o valor
  const Emb = C.embIx(S);
  (S.venda || []).filter((v) => !(C.N(v.valor) > 0) && !C.embVenda(v, Emb)).sort((x, y) => String(x.data).localeCompare(String(y.data))).forEach((v) => out.push({ n: 'erro', a: 'Vendas', t: 'Venda sem valor: ' + (v.doc ? v.doc + ', ' : '') + (v.data || '') + (v.cliente ? ', ' + v.cliente : '') + ' · ' + Math.round(C.N(v.kg)) + ' kg de ' + (v.fruta || 'fruta') + '. Insira o valor assim que o souber.', edit: { col: 'venda', id: v.id }, semValor: true }));
  if (on('embal')) out.push(...C.embAlertas(S, cfg, hoje));
  if (on('fruta') && C.frutaAlertas) out.push(...C.frutaAlertas(S, cfg, hoje)); // colhido e vendido em cada ano (fruta.js)
  if (C.campoAlertas) out.push(...C.campoAlertas(S, cfg, hoje, on)); // colheita prevista, embalagens vazias (campo.js)
  if (C.planearAlertas) out.push(...C.planearAlertas(S, cfg, hoje, on)); // custos por confirmar, orçamento, azoto (planear.js)
  // fruta entregue com guia de remessa e ainda sem fatura (o preço chega mais tarde)
  if (C.remessas) C.remessas(S).guias.filter((g) => g.falta > 0 && g.kg > 0).sort((x, y) => String(x.data).localeCompare(String(y.data))).forEach((g) => out.push({ n: 'aviso', a: 'Vendas', t: 'Guia de remessa por faturar: ' + (g.codigo ? g.codigo + ', ' : '') + (g.data || '') + (g.cliente ? ', ' + g.cliente : '') + ' · faltam faturar ' + Math.round(g.falta) + ' de ' + Math.round(g.kg) + ' kg. Emita a fatura quando souber o preço.', edit: { col: 'doc', id: g.id }, botao: 'Faturar', guia: g.id }));
  // fertirregas do RegaDR sem litros (o painel não tem caudal no depósito): o aviso fica até se indicarem os litros
  (S.atv || []).filter((a) => a.regadr && a.regadr.litros_pendentes && !(C.N(a.litros_sol) > 0)).sort((x, y) => String(x.data).localeCompare(String(y.data))).forEach((a) => out.push({ n: 'aviso', a: 'Rega', t: 'Fertirrega sem litros: ' + (a.data || '') + ' · ' + (a.regadr.setor || 'setor') + ' · ' + (a.regadr.deposito || 'depósito') + (a.regadr.programa ? ' (' + a.regadr.programa + ')' : '') + '. O RegaDR não mediu a solução gasta: indique os litros para calcular os produtos.', edit: { col: 'atv', id: a.id }, botao: 'Indicar os litros' }));
  // fertirregas do RegaDR já com litros mas sem produtos (depósito sem produtos configurados nem preparação do tanque): o aviso fica até se preencherem os produtos
  (S.atv || []).filter((a) => a.regadr && a.tipo === 'fertilizacao' && !a.regadr.litros_pendentes && !(a.prods || []).some((p) => p && p.p)).sort((x, y) => String(x.data).localeCompare(String(y.data))).forEach((a) => out.push({ n: 'aviso', a: 'Rega', t: 'Fertirrega sem produtos: ' + (a.data || '') + ' · ' + (a.regadr.setor || 'setor') + ' · ' + (a.regadr.deposito || 'depósito') + (a.regadr.litros ? ' · cerca de ' + String(Math.round(a.regadr.litros * 10) / 10).replace('.', ',') + ' L' : '') + '. Preencha os produtos do registo de fertirrigação (ou indique-os no depósito em Definições › Rega ou numa preparação do tanque).', edit: { col: 'atv', id: a.id }, botao: 'Preencher' }));
  const ord = { erro: 0, aviso: 1, info: 2 };
  return out.sort((a, b) => ord[a.n] - ord[b.n]);
};
C.janelas = (meteo, cfg) => (meteo && Array.isArray(meteo.dias) ? meteo.dias : []).map((d) => {
  const motivos = [];
  if (C.N(d.chuva_mm) >= 1) motivos.push('chuva');
  if (C.N(d.vento_kmh) > (C.N(cfg && cfg.vento_max) || 15)) motivos.push('vento');
  if (C.N(d.tmax) > (C.N(cfg && cfg.temp_max) || 28)) motivos.push('calor');
  return { ...d, ok: !motivos.length, motivos, gd: Math.max(0, (C.N(d.tmax) + C.N(d.tmin)) / 2 - 10) };
});
C.fromRelatorio = (W) => {
  // cultura com o nome da planta (como no catálogo SIFITO: Pereira, Ameixeira, Videira…); o resto do nome é a variedade
  const cult = (s) => { const n = s.nome || '', c = C.culturaPlanta(s.cultura || ''); if (/viveiro/i.test(n)) return 'Viveiro'; return c.cultura || 'Outra'; };
  const varDe = (s) => C.culturaPlanta(s.cultura || '').variedade || '';
  const grupoDe = {}; (W.grupos || []).forEach((g) => (g.membros || []).forEach((m) => { grupoDe[m] = g.nome; }));
  const sub = (W.subparcelas || []).map((s) => ({ id: 'wc-sub-' + s.id, nome: s.nome, parcela: s.parcela, cultura: cult(s), variedade: varDe(s), area_ha: s.area_ha, plantas: s.plantas || 0, grupo: grupoDe[s.nome] || '', fonte: 'Importação' }));
  const porNome = {}; sub.forEach((s) => { porNome[s.nome] = s.id; });
  const membros = {}; (W.grupos || []).forEach((g) => { membros[g.nome] = (g.membros || []).map((m) => porNome[m]).filter(Boolean); });
  const ini = W.start || '';
  const KC = { 'Produtos': 'Produtos', 'Mão de Obra': 'Mão de obra', 'Equipamentos': 'Equipamentos', 'Infraestrutura': 'Infraestrutura', 'Serviços': 'Serviços', 'Outros': 'Outros' };
  const custo = [];
  (W.custos || []).forEach((c) => Object.entries(c.cat || {}).forEach(([k, v]) => {
    if (!v) return;
    const geral = c.id === 'not_defined' || c.id === 'deleted';
    if (geral && (k === 'Equipamentos' || k === 'Infraestrutura')) return;
    custo.push({ id: 'wc-c-' + ini + '-' + c.id + '-' + (KC[k] || k).replace(/\W+/g, ''), data: ini, desc: 'Custos aplicados importados (' + (KC[k] || k).toLowerCase() + ')', cat: KC[k] || 'Outros', valor: Math.round(v * 100) / 100, subs: geral ? [] : [porNome[c.nome]].filter(Boolean), fonte: 'Importação' });
  }));
  const inv = (W.nao_alocados || []).filter((x) => x.aquisicao && (x.categoria === 'Equipamentos' || x.categoria === 'Infraestrutura') && x.valor).map((x, i) => ({ id: 'wc-inv-' + x.data + '-' + i, data: x.data, desc: x.descricao, cat: x.categoria === 'Equipamentos' ? 'Equipamento' : 'Infraestrutura', valor: x.valor, vida: x.categoria === 'Equipamentos' ? 10 : 20, residual: 0, subs: [], fonte: 'Importação' }));
  const atv = (W.colheitas || []).map((h) => {
    const loc = (h.locais || [])[0] || ''; const g = loc.match(/^\[(.*)\]$/);
    const subs = g ? (membros[g[1]] || []) : [porNome[loc]].filter(Boolean);
    const fruta = String(h.produto || '').split(' (')[0];
    return { id: 'wc-colh-' + h.id, tipo: 'colheita', data: h.data, subs, operacao: 'Colheita', fruta, lote: h.produto, kg: h.quantidade, embalagens: h.recipientes, fonte: 'Importação' };
  });
  const frutas = new Set(atv.map((a) => a.fruta));
  const venda = (W.linhas_saida || []).filter((l) => l.movimento === 'Venda' && frutas.has(l.produto)).map((l, i) => ({ id: 'wc-v-' + l.doc + '-' + i, data: l.data, doc: l.codigo, cliente: l.cliente, fruta: l.produto, kg: l.quantidade, valor: Math.round(l.valor * 100) / 100, fonte: 'Importação' }));
  const vistos = {}; const prod = [];
  (W.nao_alocados || []).forEach((x) => { if (!['Fitossanitário', 'Fertilizante', 'Combustível'].includes(x.tipo) || !x.descricao) return; const id = 'wc-p-' + x.descricao.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''); if (vistos[id]) return; vistos[id] = 1; prod.push({ id, nome: x.descricao, tipo: x.tipo, unidade: x.tipo === 'Combustível' ? 'L' : '', fonte: 'Importação' }); });
  return { sub, custo, inv, atv, venda, prod };
};
if (typeof module !== 'undefined') module.exports = C;

// Filtro de localização para relatórios: fica só com as subparcelas escolhidas.
// Um registo partilhado com outras subparcelas entra com a parte da área escolhida (quantidades, horas, custos e quilos proporcionais).
// Custos sem subparcela entram com a parte proporcional à área escolhida, se cfg.loc_gerais !== 'nao'.
C.filtrarLoc = (S, ids, cfg) => {
  const sel = new Set(ids || []);
  if (!sel.size) return S;
  const ixAll = C.index(S);
  const areaTot = (S.sub || []).reduce((t, s) => t + C.N(s.area_ha), 0);
  const areaSel = (S.sub || []).filter((s) => sel.has(s.id)).reduce((t, s) => t + C.N(s.area_ha), 0);
  const fGeral = (cfg && cfg.loc_gerais === 'nao') ? 0 : (areaTot > 0 ? areaSel / areaTot : 0);
  const parte = (subs) => {
    const v = (subs || []).filter((s) => ixAll.sub[s]);
    if (!v.length) return { f: fGeral, subs: [], geral: true };
    const dentro = v.filter((s) => sel.has(s));
    if (!dentro.length) return { f: 0, subs: [] };
    const A = C.areaSubs(v, ixAll), a = C.areaSubs(dentro, ixAll);
    return { f: A > 0 ? a / A : dentro.length / v.length, subs: dentro };
  };
  const esc = (x, f) => (x == null || x === '' || !Number.isFinite(Number(x)) ? x : Math.round(Number(x) * f * 1e6) / 1e6);
  const NUM_ATV = ['kg', 'servico', 'm3', 'horas_rega', 'embalagens', 'desperdicio', 'calda_l', 'agua_l', 'custo'];
  const atv = [];
  (S.atv || []).forEach((a) => {
    const p = parte(a.subs);
    if (!p.f || p.geral) return;
    if (p.f >= 0.999999) { atv.push(a); return; }
    const b = { ...a, subs: p.subs, _parte: p.f };
    NUM_ATV.forEach((k) => { if (k in b) b[k] = esc(b[k], p.f); });
    if (a.prods) b.prods = a.prods.map((l) => ({ ...l, q: esc(l.q, p.f) }));
    if (a.trab) b.trab = a.trab.map((l) => ({ ...l, h: esc(l.h, p.f) }));
    if (a.maq) b.maq = a.maq.map((l) => ({ ...l, h: esc(l.h, p.f) }));
    atv.push(b);
  });
  const porValor = (xs) => (xs || []).flatMap((c) => { const p = parte(c.subs); if (!p.f) return []; return p.f >= 0.999999 ? [c] : [{ ...c, subs: p.subs, valor: esc(c.valor, p.f), residual: esc(c.residual, p.f), _parte: p.f }]; });
  const sub = (S.sub || []).filter((s) => sel.has(s.id));
  const culturas = new Set(sub.map((s) => s.fruta || s.cultura).filter(Boolean));
  const lotes = new Set(atv.filter((a) => a.tipo === 'colheita' && a.lote).map((a) => a.lote));
  const frutas = new Set(atv.filter((a) => a.tipo === 'colheita').map((a) => a.fruta).filter(Boolean));
  const venda = (S.venda || []).filter((v) => (v.sub ? sel.has(v.sub) : v.lote ? lotes.has(v.lote) : frutas.has(v.fruta) || culturas.has(v.fruta)));
  const setor = (S.setor || []).filter((s) => (s.subs || []).some((x) => sel.has(x)));
  const zona = (S.zona || []).filter((z) => (z.subs || []).some((x) => sel.has(x)));
  // acertos de campanha: a parte da colheita desse ano e fruta que é das subparcelas escolhidas
  let acerto = S.acerto || [];
  if (acerto.length && C.frutaK) { const soma = (xs) => { const m = {}; xs.forEach((a) => { if (a.tipo !== 'colheita') return; const k = String(a.data).slice(0, 4) + '|' + C.frutaK(a.fruta); m[k] = (m[k] || 0) + C.N(a.kg); }); return m; }, tot = soma(S.atv || []), aqui = soma(atv); acerto = acerto.map((a) => { const k = Math.round(C.N(a.ano)) + '|' + C.frutaK(a.fruta); return { ...a, kg: tot[k] > 0 ? C.N(a.kg) * (aqui[k] || 0) / tot[k] : 0 }; }).filter((a) => a.kg > 0); }
  return { ...S, sub, atv, acerto, custo: porValor(S.custo), receita: porValor(S.receita), inv: porValor(S.inv), venda, setor, zona, _loc: { ids: [...sel], area: areaSel, areaTot, fGeral } };
};
// Junta parcelas, subparcelas, zonas homogéneas e culturas escolhidas numa lista de subparcelas (interseção entre grupos, união dentro de cada grupo).
C.subsDaEscolha = (S, e) => {
  e = e || {};
  let ids = (S.sub || []).map((s) => s.id), algum = false;
  const corta = (ok) => { algum = true; ids = ids.filter(ok); };
  const sub = Object.fromEntries((S.sub || []).map((s) => [s.id, s]));
  if (e.parcela && e.parcela.length) corta((id) => e.parcela.includes(sub[id].parcela));
  if (e.sub && e.sub.length) corta((id) => e.sub.includes(id));
  if (e.zona && e.zona.length) { const zs = new Set((S.zona || []).filter((z) => e.zona.includes(z.id)).flatMap((z) => z.subs || [])); corta((id) => zs.has(id)); }
  if (e.cultura && e.cultura.length) corta((id) => e.cultura.includes(sub[id].cultura));
  if (e.grupo && e.grupo.length) corta((id) => e.grupo.includes(sub[id].grupo));
  return algum ? ids : null;
};

// ---------- embalagens que vão e vêm (palotes, caixas…) ----------
// Quem compra a fruta entrega as embalagens vazias, com guia de transporte; elas voltam cheias, com a fruta vendida.
// Não são fruta nem produto à venda. Cada documento guarda-as em «embs»: [{ tipo, n }], à parte das linhas com valor.
// Nos documentos antigos vinham como uma linha a 0 € («Palotes 40»): C.embsDoc lê as duas formas.
C.EMB_TIPOS = ['Palote', 'Caixa', 'Palete', 'Reboque', 'Saco'];
C.EMB_MOV = /^Embalagens (recebidas|entregues)$/;
C.EMB_NOME_MOV = { Entrada: 'Embalagens recebidas', 'Saída': 'Embalagens entregues' };
const embNorm = (s) => String(s == null ? '' : s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
// singular da primeira palavra: Palotes → Palote, Contentores → Contentor, Embalagens → Embalagem
const embSing = (s) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim().replace(/^\S+/, (w) => (/res$/i.test(w) ? w.slice(0, -2) : /ens$/i.test(w) ? w.slice(0, -2) + 'm' : /[^s]s$/i.test(w) ? w.slice(0, -1) : w));
const embPlural = (s) => s.replace(/^\S+/, (w) => (/[rz]$/i.test(w) ? w + 'es' : /m$/i.test(w) ? w.slice(0, -1) + 'ns' : /s$/i.test(w) ? w : w + 's'));
C.embK = (s) => embNorm(embSing(s));
const EMB_RX = /^(palote|palox|paloxe|palete|palet|caixa|grade|tabuleiro|contentor|bin|embalagem)\b/;
C.embIx = (S) => {
  const E = { prod: {}, nome: new Map(), tipo: new Map() };
  ((S && S.prod) || []).forEach((p) => { E.prod[p.id] = p; E.nome.set(embNorm(p.nome), p); });
  ((S && S.embal) || []).forEach((t) => { if (t.nome) E.tipo.set(C.embK(t.nome), t.nome); });
  return E;
};
// o nome é o de uma embalagem? Manda a ficha do produto; sem ficha, o próprio nome
C.ehEmb = (nome, E) => { const p = E && E.nome.get(embNorm(nome)); return p ? p.tipo === 'Embalagem' : (!!E && E.tipo.has(C.embK(nome))) || EMB_RX.test(C.embK(nome)); };
C.embNome = (nome, E) => { const k = C.embK(nome); if (!k) return 'Embalagem'; const t = (E && E.tipo.get(k)) || embSing(nome); return t.charAt(0).toUpperCase() + t.slice(1); };
// tipos à escolha: os da unidade (Definições › Mão de obra e máquinas), os habituais e os já usados
C.embTipos = (S) => { const xs = ((S && S.embal) || []).filter((t) => t.visivel !== 'Não').sort((a, b) => C.N(a.ordem) - C.N(b.ordem)).map((t) => t.nome).concat(C.EMB_TIPOS).concat(((S && S.doc) || []).flatMap((d) => (d.embs || []).map((e) => e.tipo))).filter(Boolean); return xs.filter((x, i) => xs.findIndex((z) => C.embK(z) === C.embK(x)) === i); };
// linha de um documento que é só a embalagem (sem valor); com valor é uma compra ou venda de material
C.embLinha = (l, E) => { if (!l || C.N(l.valor) || C.N(l.valor_iva)) return false; const p = l.p && E.prod[l.p], nome = l.produto || l.fruta; return p ? p.tipo === 'Embalagem' : !!nome && C.ehEmb(nome, E); };
const embSoma = (xs, E) => { const m = new Map(); xs.forEach((x) => { const n = C.N(x.n); if (!(n > 0)) return; const k = C.embK(x.tipo) || 'embalagem', g = m.get(k) || { tipo: C.embNome(x.tipo, E), n: 0 }; g.n += n; m.set(k, g); }); return [...m.values()]; };
C.embsDoc = (d, E) => embSoma((d.embs || []).concat((d.linhas || []).filter((l) => C.embLinha(l, E)).map((l) => ({ tipo: l.produto || l.fruta || (E.prod[l.p] || {}).nome, n: l.quantidade }))), E);
// documento com as embalagens no sítio próprio (o mesmo objeto, quando não há nada a mudar)
C.embArruma = (d, E) => { if (!(d.linhas || []).some((l) => C.embLinha(l, E) && C.N(l.quantidade) > 0)) return d; return { ...d, embs: C.embsDoc(d, E), linhas: d.linhas.filter((l) => !(C.embLinha(l, E) && C.N(l.quantidade) > 0)) }; };
const embCheia = (l) => !!l && (!!String(l.produto || l.fruta || l.desc || '').trim() || !!C.N(l.valor));
// documento só com embalagens: a guia de quem as entrega, ou a sua devolução
C.ehDocEmb = (d, E) => !!d && !(d.servicos || []).some(embCheia) && !(d.linhas || []).some((l) => embCheia(l) && !C.embLinha(l, E)) && (C.EMB_MOV.test(d.tipo_mov || '') || C.embsDoc(d, E).length > 0);
// movimento de stock (acerto, transferência, abastecimento, desperdício…): não é compra nem venda, não se paga nem se recebe
C.ehMovStock = (d) => !!d && !C.EMB_MOV.test(d.tipo_mov || '') && !(d.servicos || []).some(embCheia) && (/movimento interno/i.test(d.tipo_doc || '') && !/^(compra|venda|revenda|remessa|nota de cr)/i.test(d.tipo_mov || '') || /^(acerto de stock|transfer[êe]ncia|colheita|desperd[íi]cio|roubo|abastecimento)/i.test(String(d.tipo_mov || '').trim()));
// embalagens de uma venda: as do documento, ou as do próprio registo quando a venda não tem documento
C.embsVenda = (v, E) => embSoma((v.embs || []).length ? v.embs : C.N(v.emb_n) ? [{ tipo: v.emb_tipo || 'Palote', n: v.emb_n }] : [], E);
C.embVenda = (v, E) => !!v && !C.N(v.valor) && !!v.fruta && C.ehEmb(v.fruta, E);
C.embTxt = (xs) => (xs || []).map((e) => { const t = C.N(e.n) === 1 ? e.tipo : embPlural(e.tipo); return INTL.loc(C.N(e.n)) + ' ' + t.charAt(0).toLowerCase() + t.slice(1); }).join(' + ');
C.embPl = (t, n) => { const x = n === 1 ? t : embPlural(t); return x.charAt(0).toLowerCase() + x.slice(1); };
// documento de que nasceu a venda ou a compra (ligado, ou no próprio id nos registos importados)
C.docDaVenda = (o) => (o && (o.doc_id || ((/^wc-(?:compra|venda)-(.+)-\d+$/.exec(o.id || '') || [])[1] ? 'wc-doc-' + /^wc-(?:compra|venda)-(.+)-\d+$/.exec(o.id)[1] : ''))) || '';
// totais de cada documento: base (sem IVA) e total (com IVA). Uma venda sem taxa gravada conta com a das Definições,
// como na lista de vendas, e o documento fica marcado (semTaxa) até a taxa ser indicada; nada é alterado no registo.
C.docTotais = (S, cfg) => {
  const pend = {}; ((S && S.venda) || []).forEach((v) => { if (C.vazio(v.iva) && C.N(v.valor)) { const k = C.docDaVenda(v); if (k) pend[k] = (pend[k] || 0) + C.N(v.valor) * C.ivaVenda(v, cfg) / 100; } });
  return (d) => {
    const ls = (d.linhas || []).concat(d.servicos || []), base = C.vazio(d.valor) ? ls.reduce((t, l) => t + C.N(l.valor), 0) : C.N(d.valor);
    let iva = !C.vazio(d.iva_total) ? C.N(d.iva_total) : !C.vazio(d.valor_iva) ? C.N(d.valor_iva) - base : ls.reduce((t, l) => t + (C.vazio(l.valor_iva) ? C.N(l.valor) * C.N(l.iva) / 100 : C.N(l.valor_iva) - C.N(l.valor)), 0);
    const semTaxa = !!pend[d.id] && Math.abs(iva) < 0.005; if (semTaxa) iva = pend[d.id];
    return { base: Math.round(base * 100) / 100, iva: Math.round(iva * 100) / 100, total: Math.round((base + iva) * 100) / 100, semTaxa };
  };
};
// todos os movimentos: { col, id, data, empresa, codigo, tipo, n, s: +1 entra / -1 sai, modo: rec | fruta | vazias | acerto, fruta, kg }
C.embMovs = (S, E0) => {
  const E = E0 || C.embIx(S), out = [], ids = new Set();
  ((S && S.doc) || []).forEach((d) => {
    ids.add(d.id); const es = C.embsDoc(d, E); if (!es.length) return;
    const nc = /nota de cr/i.test((d.tipo_mov || '') + ' ' + (d.tipo_doc || '')), entra = (d.mov === 'Entrada') !== nc;
    const fr = (d.linhas || []).filter((l) => !l.p && !C.embLinha(l, E) && (l.fruta || l.produto));
    const modo = /acerto|desperd|roubo/i.test(d.tipo_mov || '') ? 'acerto' : entra ? 'rec' : fr.length ? 'fruta' : 'vazias';
    es.forEach((e) => out.push({ col: 'doc', id: d.id, data: String(d.data || '').slice(0, 10), empresa: d.entidade || '', codigo: d.codigo || '', tipo: e.tipo, n: e.n, s: entra ? 1 : -1, modo, fruta: [...new Set(fr.map((l) => l.fruta || l.produto))].join(' e '), kg: fr.reduce((t, l) => t + C.kgLinha(l), 0) }));
  });
  ((S && S.venda) || []).forEach((v) => { if (ids.has(C.docDaVenda(v))) return; C.embsVenda(v, E).forEach((e) => out.push({ col: 'venda', id: v.id, data: String(v.data || '').slice(0, 10), empresa: v.cliente || '', codigo: v.doc || '', tipo: e.tipo, n: e.n, s: -1, modo: 'fruta', fruta: v.fruta || '', kg: C.N(v.kg) })); });
  return out;
};
// Conta de cada empresa: o que já lá estava, o que entrou e saiu no período, e o que está por devolver no fim dele.
// Saldo positivo: embalagens da empresa que estão consigo. Negativo: entregou mais do que as que recebeu.
C.embContas = (S, y, cfg, E0) => {
  const [a, b] = y === undefined || y === null ? ['0000-01-01', '9999-12-31'] : C.range(y, cfg), m = new Map();
  C.embMovs(S, E0).forEach((x) => {
    if (x.data >= b) return; const k = embNorm(x.empresa) + '|' + C.embK(x.tipo);
    const g = m.get(k) || { empresa: x.empresa, tipo: x.tipo, ant: 0, rec: 0, fruta: 0, vazias: 0, acerto: 0, saldo: 0, ult: '', nrec: 0 }; m.set(k, g);
    if (x.data < a) g.ant += x.s * x.n; else if (x.modo === 'acerto') g.acerto += x.s * x.n; else g[x.modo] += x.n;
    g.saldo += x.s * x.n; if (x.modo === 'rec') g.nrec++; if (x.data > g.ult) g.ult = x.data;
  });
  return [...m.values()].sort((p, q) => (p.empresa ? 0 : 1) - (q.empresa ? 0 : 1) || String(p.empresa || '').localeCompare(String(q.empresa || ''), 'pt') || String(p.tipo || '').localeCompare(String(q.tipo || ''), 'pt'));
};
// Movimentos sem empresa: quando num ano só uma empresa tem embalagens desse tipo, é quase de certeza dela.
C.embSugere = (S) => {
  const E = C.embIx(S), por = {}, ms = C.embMovs(S, E);
  ms.forEach((x) => { if (x.empresa) (por[x.data.slice(0, 4) + '|' + C.embK(x.tipo)] = por[x.data.slice(0, 4) + '|' + C.embK(x.tipo)] || new Map()).set(embNorm(x.empresa), x.empresa); });
  return ms.filter((x) => !x.empresa && x.col === 'doc').map((x) => { const c = por[x.data.slice(0, 4) + '|' + C.embK(x.tipo)]; return { id: x.id, data: x.data, n: x.n, s: x.s, tipo: x.tipo, empresa: c && c.size === 1 ? [...c.values()][0] : '' }; });
};
C.embAlertas = (S, cfg, hoje) => {
  const E = C.embIx(S), out = [], dias = C.N(cfg && cfg.emb_dias) || 60, ir = { ir: '#embalagens', botao: 'Ver a conta', a: 'Embalagens' };
  C.embContas(S, null, cfg, E).forEach((g) => {
    if (!g.empresa || !g.nrec) return; const pl = (n) => C.embPl(g.tipo, n), q = (n) => INTL.loc(C.N(n)) + ' ' + pl(n);
    if (g.saldo < 0) {
      // a mesma fatura registada duas vezes é a causa mais comum
      const c = {}; (S.doc || []).forEach((d) => { if (d.mov === 'Saída' && d.codigo && embNorm(d.entidade) === embNorm(g.empresa) && C.embsDoc(d, E).some((e) => C.embK(e.tipo) === C.embK(g.tipo))) { const k = embNorm(d.codigo); (c[k] = c[k] || []).push(d.codigo); } });
      const rep = Object.values(c).filter((x) => x.length > 1).map((x) => x[0]);
      out.push({ n: 'aviso', ...ir, t: g.empresa + ': saíram mais ' + q(-g.saldo) + ' do que entraram. ' + (rep.length ? 'O documento ' + rep.join(' e ') + ' está registado mais do que uma vez e pode estar a contar a dobrar.' : 'Falta registar uma guia de entrega ou há um número errado numa venda.') });
    } else if (g.saldo > 0 && g.ult && C.addDays(g.ult, dias) < hoje) out.push({ n: 'info', ...ir, t: g.empresa + ': tem ' + q(g.saldo) + ' por devolver, sem movimentos desde ' + C.dmy(g.ult) + '.' });
  });
  return out;
};
// Vendas para mostrar: uma por documento, com as frutas e as embalagens que foram com elas. As embalagens que já tinham ido
// com a guia de remessa aparecem na primeira fatura dessa guia (guia: n.º), sem voltarem a contar.
C.vendasJuntas = (vs, S) => {
  const E = C.embIx(S), D = new Map(((S && S.doc) || []).map((d) => [d.id, d])), G = new Map(), chave = (v) => { const d = C.docDaVenda(v); return D.has(d) ? d : v.id; };
  const prim = {}; ((S && S.venda) || []).filter((v) => v.guia).sort((a, b) => String(a.data).localeCompare(String(b.data)) || String(a.id).localeCompare(String(b.id))).forEach((v) => { if (!prim[v.guia]) prim[v.guia] = chave(v); });
  vs.forEach((v) => {
    const k = chave(v); let g = G.get(k);
    if (!g) { const d = D.get(k); g = { id: v.id, k, data: v.data, doc: v.doc || '', cliente: v.cliente || '', pago: v.pago, vs: [], embs: d ? C.embsDoc(d, E) : C.embsVenda(v, E), guias: [] }; G.set(k, g); }
    g.vs.push(v);
    if (v.guia && prim[v.guia] === k && !g.guias.some((x) => x.id === v.guia)) { const d = D.get(v.guia), es = d ? C.embsDoc(d, E) : []; if (es.length) g.guias.push({ id: v.guia, codigo: d.codigo || '', embs: es }); }
  });
  G.forEach((g) => { g.vs.sort((a, b) => C.N(b.kg) - C.N(a.kg)); g.id = g.vs[0].id; g.kg = g.vs.reduce((t, v) => t + C.N(v.kg), 0); g.valor = g.vs.reduce((t, v) => t + C.N(v.valor), 0); g.todas = embSoma(g.embs.concat(...g.guias.map((x) => x.embs)), E); });
  return [...G.values()];
};

// ---------- fruta no armazém e guias de remessa ----------
// Colheita → armazém próprio → guia de remessa (a fruta vai para o armazém do comprador, ainda sem preço)
// → uma ou várias faturas, cada linha ligada à linha da guia (guia, guia_l). Uma fatura pode juntar várias guias.
C.ehGuia = (d) => !!d && d.mov === 'Saída' && /guia/i.test(d.tipo_doc || '') && !C.EMB_MOV.test(d.tipo_mov || '');
C.kgLinha = (l) => { const q = C.N(l.quantidade); const u = l.unidade || 'kg'; return u === 'ton' ? q * 1000 : u === 'g' ? q / 1000 : u === 'kg' ? q : 0; };
C.remessas = (S) => {
  const nk = (s) => String(s || '').trim().toLowerCase();
  const docs = S.doc || [];
  const E = C.embIx(S), guias = docs.filter((d) => C.ehGuia(d) && !C.ehDocEmb(d, E)); // as guias só de embalagens não levam fruta
  const fat = {}; // faturado por guia e por linha
  const soma = (g, li, q, quem) => { const k = g + '|' + (li == null || li === '' ? 0 : li); fat[k] = (fat[k] || 0) + q; fat[g] = (fat[g] || 0) + q; (fat['f:' + g] = fat['f:' + g] || new Set()).add(quem); };
  docs.filter((d) => d.mov === 'Saída' && !C.ehGuia(d)).forEach((d) => {
    const s = /nota de cr/i.test((d.tipo_mov || '') + ' ' + (d.tipo_doc || '')) ? -1 : 1;
    (d.linhas || []).forEach((l) => { if (l.guia) soma(l.guia, l.guia_l, s * C.kgLinha(l), d.id); });
  });
  // vendas ligadas a uma guia que não vieram de um destes documentos (registadas à parte)
  const ids = new Set(docs.map((d) => d.id));
  (S.venda || []).filter((v) => v.guia && !(v.doc_id && ids.has(v.doc_id))).forEach((v) => soma(v.guia, v.guia_l, C.N(v.kg), 'v:' + v.id));
  const G = guias.map((g) => {
    const linhas = (g.linhas || []).map((l, i) => { const kg = C.embLinha(l, E) ? 0 : C.kgLinha(l), f = Math.max(0, fat[g.id + '|' + i] || 0); return { i, fruta: l.fruta || l.produto || '', lote: l.lote || '', kg, faturado: Math.min(kg, f), falta: Math.max(0, Math.round((kg - f) * 1000) / 1000) }; }).filter((l) => l.kg > 0 || (l.fruta && !C.ehEmb(l.fruta, E)));
    const kg = linhas.reduce((t, l) => t + l.kg, 0), faturado = Math.min(kg, Math.max(0, fat[g.id] || 0));
    const falta = linhas.reduce((t, l) => t + l.falta, 0);
    return { id: g.id, doc: g, data: g.data || '', codigo: g.codigo || '', cliente: g.entidade || '', destino: g.destino || '', linhas, embs: C.embsDoc(g, E), kg, faturado, falta, faturas: [...(fat['f:' + g.id] || [])], estado: kg <= 0 ? 'Sem quilos' : falta <= 0.0005 ? 'Faturada' : faturado > 0 ? 'Faturada em parte' : 'Por faturar' };
  }).sort((a, b) => String(b.data).localeCompare(String(a.data)));
  const A = {};
  const ac = (fr) => { const k = nk(fr); if (!k) return null; return (A[k] = A[k] || { fruta: String(fr).trim(), colhido: 0, remetido: 0, vendido: 0, acertos: 0, saldo: 0 }); };
  (S.atv || []).filter((a) => a.tipo === 'colheita').forEach((a) => { const x = ac(a.fruta); if (x) x.colhido += C.N(a.kg); });
  G.forEach((g) => g.linhas.forEach((l) => { const x = ac(l.fruta); if (x) x.remetido += l.kg; }));
  (S.venda || []).filter((v) => !v.guia && !C.embVenda(v, E)).forEach((v) => { const x = ac(v.fruta); if (x) x.vendido += C.N(v.kg); });
  // acertos de campanha: fruta que saiu sem venda (perda, oferta…) ou vendida sem colheita registada
  (S.acerto || []).forEach((a) => { const x = ac(a.fruta); if (x) x.acertos += (a.sentido === 'Entrada' ? 1 : -1) * C.N(a.kg); });
  const armazem = Object.values(A).map((x) => ({ ...x, acertos: Math.round(x.acertos * 1000) / 1000, saldo: Math.round((x.colhido - x.remetido - x.vendido + x.acertos) * 1000) / 1000 })).sort((a, b) => String(a.fruta || '').localeCompare(String(b.fruta || ''), 'pt'));
  return { guias: G, armazem };
};
