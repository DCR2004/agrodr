// AgroGestor — conversão do catálogo público do SIFITO (DGAV) num formato compacto.
// Corre no Node (scripts/sifito.mjs, GitHub Actions) e no navegador (testes).
(function (raiz) {
  if (typeof INTL === 'undefined' && typeof require !== 'undefined') require('./intl.js'); // país, moeda e formatos
  const SF = {};
  SF.FONTE = 'https://sifito.dgav.pt';
  SF.PRODUTOS = '/tools/divulgacaoprodutos_read';
  SF.USOS = '/tools/divulgacaousos_read';
  const t = (v) => (v == null ? '' : String(v).replace(/\s+/g, ' ').trim());
  const d = (v) => (v ? String(v).slice(0, 10) : '');
  const sim = (v) => (/^sim$/i.test(t(v)) ? 1 : 0);
  SF.chave = (o) => t(o.TipoAutProd) + t(o.NumAutProd);
  // Normaliza para comparar nomes de culturas e produtos (sem acentos, minúsculas).
  SF.norm = (s) => t(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

  SF.produto = (o) => ({
    k: SF.chave(o), n: t(o.DesignCom), t: t(o.TipoAutProd), num: t(o.NumAutProd), tit: t(o.Req2), sa: t(o.SaSin), teor: t(o.Teores), f: t(o.TipoFormul2),
    desc: t(o.descrit), util: t(o.TipoUtilDivulg1), aut: d(o.DataAutorização), val: d(o.DataValidAut), lc: d(o.DataLimCom), lu: d(o.DataLimUtil),
    br: sim(o.PfBaixoRiscoA47), cs: sim(o.PfCandSubstA50), mpb: sim(o.PfMpb), cl: t(o.ClassifPicts), fr: t(o.PalavraSinalFrases),
  });

  // Intervalo de segurança: o SIFITO escreve "IS / IR", por exemplo "21 / 48 h" ou "* / 35". Devolve os dias do IS (ou '').
  SF.isDias = (txt) => { const m = t(txt).split('/')[0].match(/(\d+(?:[.,]\d+)?)/); return m ? Number(m[1].replace(',', '.')) : ''; };
  // Número máximo de aplicações: "3 / 7 - 10" (máx. / intervalo entre aplicações). Devolve o máximo (ou '').
  SF.maxAplic = (txt) => { const m = t(txt).split('/')[0].match(/(\d+)/); return m ? Number(m[1]) : ''; };
  // Dose: devolve { min, max, unidade, base } a partir de "500 kg/ha", "0,75 - 1 L/ha", "150 - 200 mL/hL"...
  SF.dose = (txt) => {
    const s = t(txt).replace(/,/g, '.');
    const m = s.match(/(\d+(?:\.\d+)?)(?:\s*[-a]\s*(\d+(?:\.\d+)?))?\s*([a-zA-Zµ]+)\s*\/\s*(ha|hl|hL|100 ?L|planta|m2|m²|t|ton)/i);
    if (!m) return null;
    return { min: Number(m[1]), max: Number(m[2] || m[1]), un: m[3], base: m[4].toLowerCase().replace(' ', '') };
  };

  // Converte as listas brutas (produtos e usos) no catálogo compacto.
  SF.compactar = (produtosBrutos, usosBrutos, agora) => {
    const produtos = {}; const culturas = {}; const inimigos = {}; const oepp = {}; const cient = {};
    produtosBrutos.forEach((o) => { const p = SF.produto(o); if (p.k) produtos[p.k] = p; });
    const porProduto = {};
    usosBrutos.forEach((u) => {
      const k = SF.chave(u); if (!k) return;
      const cult = t(u.NomeCultura), inim = t(u.NomeInimigo);
      if (!produtos[k]) produtos[k] = SF.produto(u);
      const P = produtos[k];
      if (!P.func && u.Funcao) P.func = t(u.Funcao);
      const g = (porProduto[k] = porProduto[k] || { dic: [], ix: new Map(), usos: [] });
      const ref = (s) => { s = t(s); if (!s || s === '-') return -1; if (!g.ix.has(s)) { g.ix.set(s, g.dic.length); g.dic.push(s); } return g.ix.get(s); };
      g.usos.push([ref(cult), ref(inim), t(u.Dose), t(u.Concentracao), t(u.VolumeCalda), t(u.NºMaxAplic), t(u.IsIr), ref(u.ÉpocaAplic), ref(u.TécnAplic), ref(u.Condições), t(u.ArLivreProtInt), t(u.Um) === 'UM' ? 1 : 0, d(u.DataLimUtilF1), ref(u.SitPartic), ref(u.NomeCientInim)]);
      if (cult) { (culturas[cult] = culturas[cult] || new Set()).add(k); if (!oepp[cult] && /\w/.test(t(u.Oeppcult))) oepp[cult] = t(u.Oeppcult); if (!cient[cult] && t(u.NomeCientCult)) cient[cult] = t(u.NomeCientCult); }
      if (inim) inimigos[inim] = (inimigos[inim] || 0) + 1;
    });
    const lista = Object.values(produtos).sort((a, b) => String(a.n || '').localeCompare(String(b.n || ''), 'pt'));
    lista.forEach((p) => { const g = porProduto[p.k]; p.nu = g ? g.usos.length : 0; p.nc = g ? new Set(g.usos.map((u) => u[0])).size : 0; });
    const nomesC = Object.keys(culturas).sort((a, b) => a.localeCompare(b, 'pt'));
    const usos = {};
    Object.entries(porProduto).forEach(([k, g]) => { const P = produtos[k]; usos[k] = { k, info: { desc: P.desc, cl: P.cl, fr: P.fr, aut: P.aut, lc: P.lc }, dic: g.dic, usos: g.usos }; });
    const alvos = SF.resumir(lista, usos, Object.keys(inimigos).sort((a, b) => a.localeCompare(b, 'pt')));
    lista.forEach((p) => { if (!usos[p.k]) usos[p.k] = { k: p.k, info: { desc: p.desc, cl: p.cl, fr: p.fr, aut: p.aut, lc: p.lc }, dic: [], usos: [] }; delete p.desc; delete p.cl; delete p.fr; delete p.aut; });
    return {
      meta: { fonte: SF.FONTE, atualizado: agora || new Date().toISOString(), produtos: lista.length, usos: usosBrutos.length, culturas: nomesC.length, campos_uso: ['cultura', 'inimigo', 'dose', 'concentracao', 'volume_calda', 'max_aplicacoes', 'is_ir', 'epoca', 'tecnica', 'condicoes', 'ar_livre_protegido', 'uso_menor', 'limite_utilizacao', 'situacao_particular', 'nome_cientifico_inimigo'] },
      produtos: lista,
      culturas: { nomes: nomesC, produtos: nomesC.map((c) => [...culturas[c]].sort()), oepp: nomesC.map((c) => oepp[c] || ''), cient: nomesC.map((c) => cient[c] || '') },
      inimigos: Object.keys(inimigos).sort((a, b) => a.localeCompare(b, 'pt')),
      usos,
      alvos,
    };
  };
  // Resumo de cada produto para os filtros do catálogo (sem ler os usos um a um):
  // al = locais ('A' ar livre, 'P' protegido, 'I' interior), um = tem usos menores, ism = maior IS (dias);
  // devolve, para cada inimigo (pela ordem de inimigos.json), a lista de produtos autorizados contra ele.
  SF.resumir = (lista, usos, inimigos) => {
    const ixI = new Map(inimigos.map((n, i) => [n, i])), alvos = inimigos.map(() => []);
    lista.forEach((p) => {
      const f = usos[p.k]; if (!f) return; const loc = new Set(); let um = 0, ism = 0; const vi = new Set();
      (f.usos || []).forEach((u) => { String(u[10] || '').split('+').forEach((x) => { x = x.trim(); if (/^[API]$/.test(x)) loc.add(x); }); if (u[11]) um = 1; const d = SF.isDias(u[6]); if (d !== '' && d > ism) ism = d; const nm = u[1] >= 0 ? f.dic[u[1]] : ''; if (nm && ixI.has(nm)) vi.add(ixI.get(nm)); });
      p.al = [...loc].sort().join(''); p.um = um; p.ism = ism;
      vi.forEach((i) => alvos[i].push(p.k));
    });
    return alvos;
  };

  // Expande um ficheiro de usos de um produto em objetos legíveis.
  SF.expandir = (f) => (f && f.usos ? f.usos.map((u) => {
    const s = (i) => (i >= 0 ? f.dic[i] : '');
    return { cultura: s(u[0]), inimigo: s(u[1]), dose: u[2], concentracao: u[3], calda: u[4], max_aplic: u[5], is_ir: u[6], epoca: s(u[7]), tecnica: s(u[8]), condicoes: s(u[9]), local: SF.local(u[10]), uso_menor: !!u[11], lim_util: u[12], sit: s(u[13]), inimigo_cient: s(u[14]), is_dias: SF.isDias(u[6]), max_n: SF.maxAplic(u[5]) };
  }) : []);

  SF.local = (v) => String(v || '').split('+').map((x) => ({ A: 'ar livre', P: 'protegido', I: 'interior' }[x.trim()] || x.trim())).filter((x) => x && x !== 'N/D').join(' e ');
  // Culturas da exploração -> nome da cultura no SIFITO (pode ser alterado na subparcela).
  SF.MAPA = [[/^p[eê]ra.*nashi|nashi/i, 'Pereira-nashi'], [/^p[eê]ra|pereira/i, 'Pereira'], [/^ma[cç][aã]|macieira/i, 'Macieira'], [/^ameix|ameixeira/i, 'Ameixeira'], [/^uva|vinha|videira/i, 'Videira'], [/^p[eê]ssego|pessegueiro|nectarin/i, 'Pessegueiro'], [/^cereja|cerejeira/i, 'Cerejeira'], [/^kiwi|actin/i, 'Actinídea'], [/^laranj|citr|tangerin|limo/i, 'Citrinos'], [/^oliv|azeit/i, 'Oliveira'], [/^amendo/i, 'Amendoeira'], [/^castanh/i, 'Castanheiro'], [/^noz|nogueira/i, 'Nogueira'], [/^abacat/i, 'Abacateiro'], [/^mirtil/i, 'Mirtilo'], [/^morang/i, 'Morangueiro'], [/^framb/i, 'Framboesa'], [/^tomat/i, 'Tomateiro'], [/^batat/i, 'Batateira'], [/^milho/i, 'Milho'], [/^viveir/i, 'Viveiros']];
  SF.culturaSifito = (sub, nomes) => {
    const dito = String((sub && sub.cultura_sifito) || '');
    // o nome guardado só vale se existir no catálogo («Vinha», por exemplo, chama-se «Videira» no SIFITO)
    if (dito && (!nomes || !nomes.length || nomes.includes(dito))) return dito;
    const c = dito || String((sub && (sub.cultura || sub.nome)) || '');
    if (nomes && nomes.length) { const n = nomes.find((x) => SF.norm(x) === SF.norm(c)); if (n) return n; }
    for (const [re, nome] of SF.MAPA) if (re.test(c)) { if (!nomes || !nomes.length || nomes.includes(nome)) return nome; const n = nomes.find((x) => SF.norm(x).startsWith(SF.norm(nome))); if (n) return n; }
    return dito;
  };

  // Grupos de culturas usados nos registos do SIFITO: um uso em «Pomóideas» serve a pereira e a macieira.
  SF.GRUPOS = { Pereira: ['Pomóideas', 'Pereira; Pereira-nashi'], 'Pereira-nashi': ['Pomóideas', 'Pereira; Pereira-nashi'], Macieira: ['Pomóideas'], Marmeleiro: ['Pomóideas'], Nespereira: ['Pomóideas'], Ameixeira: ['Prunóideas'], Pessegueiro: ['Prunóideas'], Cerejeira: ['Prunóideas'], Damasqueiro: ['Prunóideas'], Ginjeira: ['Prunóideas'], Nectarina: ['Prunóideas'], Viveiros: ['Viveiros de fruteiras', 'Viveiros de fruteiras e videira'], Vinha: ['Videira', 'Viveiros de fruteiras e videira'], Videira: ['Vinha'] };
  ['Laranjeira', 'Limoeiro', 'Lima', 'Toranjeira', 'Pomelo', 'Tangerineira'].forEach((c) => { SF.GRUPOS[c] = ['Citrinos (laranjeira, limoeiro, lima, toranjeira, pomelo e tangerineira)']; });
  SF.compat = (cultura) => { if (!cultura) return []; const g = SF.GRUPOS[cultura] || []; return [cultura, ...g]; };
  // Converte quantidades entre L/mL e kg/g (null se as unidades não forem comparáveis).
  SF.conv = (v, de, para) => {
    const f = { l: 1, ml: 0.001, kg: 1, g: 0.001 }, vol = { l: 1, ml: 1 };
    const a = String(de || '').toLowerCase(), b = String(para || '').toLowerCase();
    if (a === b) return v;
    if (f[a] == null || f[b] == null || !!vol[a] !== !!vol[b]) return null;
    return (v * f[a]) / f[b];
  };
  // Verifica uma aplicação contra os usos autorizados.
  // q: { ha: quantidade por hectare, hl: quantidade por hectolitro de calda, un: unidade do produto }.
  // Devolve { av: [avisos], usos: [usos que servem], alvos: [inimigos autorizados], is: maior IS (dias) }.
  SF.verificar = (usos, cultura, q, nAplic, hoje, alvo) => {
    const av = []; q = q || {};
    if (!usos || !usos.length) return { av: ['Produto sem usos autorizados no SIFITO.'], usos: [], alvos: [], is: '' };
    const nc = new Set(SF.compat(cultura).map(SF.norm));
    const serv = cultura ? usos.filter((u) => nc.has(SF.norm(u.cultura))) : usos;
    if (cultura && !serv.length) av.push('Não está autorizado na cultura ' + cultura + ' (SIFITO).');
    const vivos = serv.filter((u) => !u.lim_util || !hoje || u.lim_util >= hoje);
    if (serv.length && !vivos.length) av.push('O prazo de utilização terminou a ' + serv.map((u) => u.lim_util).sort().pop() + ' (SIFITO).');
    const maior = (campo, base) => { let m = null; vivos.forEach((u) => { const d = SF.dose(u[campo]); if (!d || d.base !== base) return; const v = SF.conv(d.max, d.un, q.un); if (v != null && (m == null || v > m.v)) m = { v, txt: d.max + ' ' + d.un + '/' + (base === 'hl' ? 'hL' : 'ha') }; }); return m; };
    const mHa = maior('dose', 'ha'), mHl = maior('concentracao', 'hl') || maior('dose', 'hl');
    if (q.ha && mHa && q.ha > mHa.v * 1.001) av.push('Dose de ' + fmt(q.ha) + ' ' + q.un + '/ha acima da maior autorizada nesta cultura (' + mHa.txt.replace('.', ',') + ').');
    if (q.hl && mHl && q.hl > mHl.v * 1.001) av.push('Concentração de ' + fmt(q.hl) + ' ' + q.un + '/hL acima da maior autorizada (' + mHl.txt.replace('.', ',') + ').');
    const maxN = Math.max(0, ...vivos.map((u) => N(u.max_n)));
    if (nAplic && maxN && nAplic > maxN) av.push('Seria a ' + nAplic + '.ª aplicação nesta subparcela no ciclo cultural; o máximo autorizado é ' + maxN + '.');
    const alvos = [...new Set(vivos.map((u) => u.inimigo).filter(Boolean))];
    if (alvo && alvos.length && !alvos.some((x) => SF.norm(x).includes(SF.norm(alvo)) || SF.norm(alvo).includes(SF.norm(x)))) av.push('O alvo «' + alvo + '» não consta dos usos autorizados nesta cultura.');
    const is = Math.max(0, ...vivos.map((u) => N(u.is_dias)));
    return { av, usos: vivos, alvos, is: is || '' };
  };
  // Limites oficiais de um produto nas culturas da unidade, para a ficha (lim, ver C.limDe em calc.js).
  // chaves: [{ k: cultura da subparcela, s: nome no SIFITO }]. Um limite de dose ou de n.º de aplicações só se guarda quando
  // todos os usos da cultura o indicam (senão haveria um uso sem esse limite); do IS guarda-se o maior.
  SF.fichaLimites = (usos, chaves, un, hoje, em) => {
    const resumo = (us) => {
      const v0 = us.filter((u) => !u.lim_util || !hoje || u.lim_util >= hoje), vs = v0.length ? v0 : us;
      const is = vs.map((u) => u.is_dias).filter((x) => x !== '' && x != null), n = vs.map((u) => N(u.max_n));
      const ha = vs.map((u) => { const d = SF.dose(u.dose); return d && d.base === 'ha' ? SF.conv(d.max, d.un, un) : null; });
      return { is: is.length ? Math.max(...is.map(N)) : '', n: n.length && n.every(Boolean) ? Math.max(...n) : '', ha: ha.length && ha.every((x) => x != null) ? Math.round(Math.max(...ha) * 1000) / 1000 : '' };
    };
    const c = {}; let rel = [];
    (chaves || []).forEach(({ k, s }) => {
      const nc = new Set(SF.compat(s).map(SF.norm)), us = (usos || []).filter((u) => nc.has(SF.norm(u.cultura)));
      if (us.length) { c[k] = { s, ...resumo(us) }; rel = rel.concat(us); } else c[k] = { s, nao: 1, is: '', n: '', ha: '' };
    });
    return { em: em || '', c, f: resumo(rel.length ? rel : usos || []) };
  };
  const N = (v) => { const n = Number(String(v == null ? '' : v).replace(',', '.')); return Number.isFinite(n) ? n : 0; };
  const fmt = (v) => INTL.dec(Math.round(v * 1000) / 1000);
  // Situação de um produto numa data: pode vender-se e aplicar-se; só aplicar (período de escoamento); ou já não pode ser aplicado nem vendido.
  // Venda até à data-limite de comercialização (ou ao fim da autorização); aplicação até à data-limite de utilização.
  SF.addMeses = (iso, m) => { if (!iso) return ''; const d = new Date(iso + 'T00:00:00Z'); d.setUTCMonth(d.getUTCMonth() + m); return d.toISOString().slice(0, 10); };
  SF.limites = (p) => { const lc = p.lc || p.val || '', lu = p.lu || (p.val ? SF.addMeses(p.val, 18) : ''); return { venda: lc, uso: lu }; };
  SF.estado = (p, data) => {
    const L = SF.limites(p), d = String(data || '').slice(0, 10);
    if (L.uso && d > L.uso) return { c: 'proibido', t: 'Não pode ser aplicado nem vendido', desde: L.uso };
    if (L.venda && d > L.venda) return { c: 'escoamento', t: 'Pode ser aplicado, mas já não vendido', ate: L.uso };
    return { c: 'autorizado', t: 'Autorizado (venda e aplicação)', ate: L.venda };
  };
  SF.ESTADOS = [['autorizado', 'Autorizados (venda e aplicação)'], ['escoamento', 'Só aplicação (venda terminada)'], ['proibido', 'Proibidos (nem aplicar nem vender)']];
  SF.N = N;

  if (typeof module !== 'undefined' && module.exports) module.exports = SF; else raiz.SF = SF;
})(typeof window !== 'undefined' ? window : globalThis);
