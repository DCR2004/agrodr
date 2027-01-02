// AgroDR · registo eletrónico das aplicações de produtos fitofarmacêuticos (cálculo, sem interface).
// Conteúdo exigido:
//  · Regulamento de Execução (UE) 2023/564, anexo: produto e n.º de autorização, data (e hora de início, se aplicável), dose por hectare,
//    localização, área tratada, cultura com o código OEPP e estado de desenvolvimento BBCH, em formato eletrónico legível por máquina;
//  · Lei n.º 26/2013, artigo 17.º: estabelecimento de venda e o seu n.º de autorização, volume de calda e inimigo; conservar pelo menos 3 anos;
//  · modelo «Registo de aplicações de PF – tratamento de superfícies» da DGAV (novembro de 2026): as colunas da folha exportada.
// Os códigos OEPP vêm do SIFITO (DGAV). Os estados BBCH seguem a monografia BBCH do Julius Kühn-Institut (Meier, 2018), com descrições próprias.
(function (raiz, Cg) {
  'use strict';
  const C = Cg || (typeof require !== 'undefined' ? require('./calc.js') : null);
  const SFm = () => raiz.SF || require('./sifito-core.js');
  const RU = {}, N = (v) => (C ? C.N(v) : Number(v) || 0);
  const norm = (s) => String(s == null ? '' : s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  const r3 = (v) => Math.round(v * 1000) / 1000;
  RU.DESDE = '2027-01-01'; // DGAV: os registos anteriores a esta data só têm de passar a formato eletrónico depois dela
  RU.PRAZO = 30; // dias para passar a formato eletrónico (artigo 3.º)
  RU.NA = 'NA'; // «se aplicável»: sem cultura (solo, caminhos, bordaduras)

  // ---------- estados BBCH ----------
  const G = (t) => Object.fromEntries(t.trim().split('\n').map((l) => [l.trim().slice(0, 2), l.trim().slice(3)]));
  RU.ESCALAS = {
    pomo: ['Pomóideas', /^(pereira|macieira|marmeleiro|nespereira-da-europa|pomoideas)/, G(`
      00 Repouso: gomos fechados
      01 Gomos foliares a inchar
      03 Gomos foliares inchados, escamas claras
      07 Início do abrolhamento
      09 Pontas verdes 5 mm acima das escamas
      10 Orelha de rato: primeiras folhas a separar-se
      11 Primeiras folhas abertas
      15 Mais folhas abertas, ainda pequenas
      19 Primeiras folhas com o tamanho final
      31 Início do crescimento dos lançamentos
      32 Lançamentos com 20 % do tamanho final
      33 Lançamentos com 30 % do tamanho final
      39 Lançamentos com 90 % do tamanho final
      51 Gomos florais a inchar
      52 Gomos florais inchados
      53 Abertura do gomo: pontas verdes à volta das flores
      54 Orelha de rato nos gomos florais
      55 Botões florais visíveis, ainda fechados
      56 Botões verdes a separar-se
      57 Botão rosa ou branco: pétalas a alongar
      59 Balão: a maioria das flores em forma de balão
      60 Primeiras flores abertas
      61 Início da floração: 10 % das flores abertas
      62 20 % das flores abertas
      63 30 % das flores abertas
      64 40 % das flores abertas
      65 Plena floração: 50 % ou mais das flores abertas
      67 Flores a murchar, maioria das pétalas caídas
      69 Fim da floração: todas as pétalas caídas
      71 Fruto até 10 mm; queda depois da floração
      72 Fruto até 20 mm
      73 Segunda queda de frutos
      74 Fruto até 40 mm
      75 Fruto com metade do tamanho final
      76 Fruto com 60 % do tamanho final
      77 Fruto com 70 % do tamanho final
      78 Fruto com 80 % do tamanho final
      79 Fruto com 90 % do tamanho final
      81 Início da maturação: a cor começa a mudar
      85 Maturação avançada: cor mais intensa
      87 Maturação de colheita
      89 Maturação de consumo
      91 Lançamentos parados, folhas ainda verdes
      92 Folhas a perder a cor
      93 Início da queda da folha
      95 50 % das folhas caídas
      97 Todas as folhas caídas
      99 Produto colhido`)],
    caroco: ['Prunóideas', /^(ameixeira|abrunheiro|pessegueiro|nectarina|damasqueiro|cerejeira|ginjeira|amendoeira|prunoideas)/, G(`
      00 Repouso: gomos fechados
      01 Gomos foliares a inchar
      03 Gomos foliares inchados
      09 Pontas verdes visíveis
      10 Primeiras folhas a separar-se
      11 Primeiras folhas abertas
      19 Primeiras folhas com o tamanho final
      31 Início do crescimento dos lançamentos
      32 Lançamentos com 20 % do tamanho final
      33 Lançamentos com 30 % do tamanho final
      39 Lançamentos com 90 % do tamanho final
      51 Gomos florais a inchar
      53 Abertura do gomo floral
      54 Flores ainda envolvidas por escamas claras
      55 Botões florais visíveis, ainda fechados
      56 Pedúnculos a alongar, botões a separar-se
      57 Sépalas abertas, pontas das pétalas visíveis
      59 Balão: a maioria das flores em forma de balão
      60 Primeiras flores abertas
      61 Início da floração: 10 % das flores abertas
      62 20 % das flores abertas
      63 30 % das flores abertas
      64 40 % das flores abertas
      65 Plena floração: 50 % ou mais das flores abertas
      67 Flores a murchar, maioria das pétalas caídas
      69 Fim da floração: todas as pétalas caídas
      71 Ovário a crescer; queda depois da floração
      72 Fruto verde ainda com a coroa de sépalas
      73 Segunda queda de frutos
      75 Fruto com metade do tamanho final
      76 Fruto com 60 % do tamanho final
      77 Fruto com 70 % do tamanho final
      78 Fruto com 80 % do tamanho final
      79 Fruto com 90 % do tamanho final
      81 Início da maturação: o fruto começa a ganhar cor
      85 Maturação avançada: cor mais intensa
      87 Maturação de colheita
      89 Maturação de consumo
      91 Lançamentos parados, folhas ainda verdes
      92 Folhas a perder a cor
      93 Início da queda da folha
      95 50 % das folhas caídas
      97 Todas as folhas caídas
      99 Produto colhido`)],
    videira: ['Videira', /^(videira|vinha)/, G(`
      00 Repouso de inverno
      01 Olhos a inchar
      03 Olhos inchados, ainda não verdes
      05 Algodão: lanugem castanha visível
      07 Início do abrolhamento: ponta verde a aparecer
      09 Abrolhamento: pontas verdes bem visíveis
      11 Primeira folha aberta
      12 2 folhas abertas
      13 3 folhas abertas
      14 4 folhas abertas
      15 5 folhas abertas
      16 6 folhas abertas
      19 9 ou mais folhas abertas
      53 Cachos visíveis
      55 Cachos a crescer, flores juntas
      57 Cachos formados, flores a separar-se
      60 Primeiras caliptras caídas
      61 Início da floração: 10 % das caliptras caídas
      62 20 % das caliptras caídas
      63 30 % das caliptras caídas
      64 40 % das caliptras caídas
      65 Plena floração: 50 % das caliptras caídas
      66 60 % das caliptras caídas
      67 70 % das caliptras caídas
      68 80 % das caliptras caídas
      69 Fim da floração
      71 Vingamento: bagos a formar-se
      73 Bago de chumbo, cachos a inclinar
      75 Bago de ervilha, cachos pendentes
      77 Bagos a tocar-se
      79 Fecho do cacho: a maioria dos bagos a tocar-se
      81 Início da maturação (pintor)
      83 Bagos a ganhar cor
      85 Bagos a amolecer
      89 Maturação de vindima
      91 Depois da vindima: atempamento terminado
      92 Folhas a mudar de cor
      93 Início da queda da folha
      95 50 % das folhas caídas
      97 Todas as folhas caídas
      99 Produto colhido`)],
    citrinos: ['Citrinos', /^(laranjeira|limoeiro|lima\b|toranjeira|tangerineira|pomelo|tangelo|citrinos|bergamota)/, G(`
      00 Repouso: gomos fechados
      01 Gomos a inchar
      03 Gomos inchados, escamas a separar-se
      07 Início do abrolhamento
      09 Primeiras folhas visíveis
      10 Primeiras folhas a separar-se
      11 Primeiras folhas abertas
      15 Mais folhas abertas, ainda pequenas
      19 Primeiras folhas com o tamanho final
      31 Início do crescimento dos lançamentos
      32 Lançamentos com 20 % do tamanho final
      39 Lançamentos com 90 % do tamanho final
      51 Gomos florais a inchar
      53 Abertura do gomo floral
      55 Botões verdes visíveis, ainda fechados
      56 Pétalas a alongar, botão branco ou roxo
      57 Sépalas abertas, pontas das pétalas visíveis
      59 Balão: a maioria das flores em forma de balão
      60 Primeiras flores abertas
      61 Início da floração: 10 % das flores abertas
      65 Plena floração: 50 % das flores abertas
      67 Flores a murchar, maioria das pétalas caídas
      69 Fim da floração: todas as pétalas caídas
      71 Vingamento: início do crescimento do ovário
      72 Fruto verde com a coroa de sépalas
      73 Frutos a amarelecer; início da queda natural
      74 Fruto com 40 % do tamanho final; fim da queda natural
      79 Fruto com 90 % do tamanho final
      81 Início da mudança de cor
      83 Fruto apto para colheita, ainda sem a cor da variedade
      85 Maturação avançada
      89 Maturação de consumo
      91 Lançamentos parados
      93 Início da queda das folhas velhas
      97 Repouso de inverno`)],
    oliveira: ['Oliveira', /^oliveira/, G(`
      00 Repouso: gomos fechados
      01 Gomos a inchar e a abrir
      03 Folhas novas a alongar, separadas na base
      07 Folhas exteriores a abrir
      09 Folhas mais abertas, pontas a cruzar-se
      11 Primeiras folhas separadas
      15 Mais folhas separadas
      19 Folhas com o tamanho da variedade
      31 Lançamentos com 10 % do tamanho final
      33 Lançamentos com 30 % do tamanho final
      37 Lançamentos com 70 % do tamanho final
      50 Gomos florais fechados
      51 Gomos florais a inchar
      52 Gomos florais abertos, cacho a desenvolver-se
      54 Cacho floral a crescer
      55 Cacho floral formado, botões a abrir
      57 Corola verde maior do que o cálice
      59 Corola a passar de verde a branca
      60 Primeiras flores abertas
      61 Início da floração: 10 % das flores abertas
      65 Plena floração: 50 % das flores abertas
      67 Primeiras pétalas a cair
      68 Maioria das pétalas caídas
      69 Fim da floração, vingamento
      71 Fruto com 10 % do tamanho final
      75 Fruto com 50 % do tamanho final; caroço a endurecer
      79 Fruto com 90 % do tamanho final, apto para azeitona verde
      80 O verde-escuro passa a verde-claro
      81 Início da mudança de cor
      85 Mais fruto com a cor da variedade
      89 Maturação de colheita
      92 Sobrematuração; início da queda do fruto`)],
    geral: ['Escala geral', null, G(`
      00 Repouso, ou semente seca
      01 Semente ou gomo a inchar
      07 Início do abrolhamento ou da saída da plântula
      09 Emergência, ou pontas verdes visíveis
      10 Primeiras folhas a separar-se, ou cotilédones
      11 1.ª folha verdadeira aberta
      12 2 folhas verdadeiras abertas
      13 3 folhas verdadeiras abertas
      15 5 folhas verdadeiras abertas
      19 9 ou mais folhas abertas
      21 Primeiro rebento lateral ou afilhamento
      25 5 rebentos laterais
      29 9 ou mais rebentos laterais
      31 Início do alongamento do caule ou da roseta (10 %)
      35 Caule ou roseta com 50 % do tamanho final
      39 Caule ou roseta com o tamanho final
      41 Início da formação da parte vegetativa a colher
      45 Parte vegetativa a colher com 50 % do tamanho final
      49 Parte vegetativa a colher com o tamanho final
      51 Botões ou inflorescências visíveis
      55 Primeiras flores visíveis, ainda fechadas
      59 Primeiras pétalas visíveis, flores ainda fechadas
      60 Primeiras flores abertas
      61 Início da floração: 10 % das flores abertas
      63 30 % das flores abertas
      65 Plena floração: 50 % das flores abertas
      67 Floração a terminar
      69 Fim da floração, vingamento
      71 Fruto com 10 % do tamanho final
      73 Fruto com 30 % do tamanho final
      75 Fruto com 50 % do tamanho final
      77 Fruto com 70 % do tamanho final
      79 Fruto com o tamanho final
      81 Início da maturação
      85 Maturação avançada
      89 Maturação completa
      91 Crescimento terminado, folhas ainda verdes
      93 Início da queda da folha
      95 50 % das folhas caídas
      97 Repouso, ou planta seca
      99 Produto colhido`)],
  };
  RU.escala = (cult) => { const c = norm(cult); return Object.keys(RU.ESCALAS).find((k) => RU.ESCALAS[k][1] && RU.ESCALAS[k][1].test(c)) || 'geral'; };
  // «65 – Plena floração» → «65»; «Não aplicável» → «NA»; sem código → ''
  RU.codigo = (v) => { const s = String(v == null ? '' : v).trim(); if (/^(na\b|n\/a|nao aplicavel|não aplicável)/i.test(s)) return RU.NA; const m = s.match(/^(?:bbch\s*)?(\d{2,3})(?!\d)/i); return m ? m[1] : ''; };
  RU.desc = (cult, cod) => (cod === RU.NA ? 'Não aplicável' : (RU.ESCALAS[RU.escala(cult)][2][cod] || RU.ESCALAS.geral[2][cod] || ''));
  RU.rotulo = (cult, cod) => { if (cod === RU.NA) return 'NA – Não aplicável (sem cultura)'; const d = RU.desc(cult, cod); return d ? cod + ' – ' + d : cod; };
  RU.opcoes = (cult) => { const e = RU.ESCALAS[RU.escala(cult)][2]; return Object.keys(e).sort().map((k) => k + ' – ' + e[k]).concat(['NA – Não aplicável (sem cultura)']); };
  // Épocas autorizadas escritas no SIFITO («BBCH 11-89») → [[11, 89]]. O texto é livre: se houver um estado solto («até à floração,
  // BBCH 69») não se adivinha o intervalo e devolve [] (sem limite conhecido), para nunca dar um aviso errado.
  RU.epocas = (txt) => {
    const s = norm(txt).replace(/[–—|]/g, (c) => (c === '|' ? ' ' : '-')).replace(/\s+/g, ' '), out = [];
    const resto = s.replace(/bbch\s*:?\s*\(?(\d{2})(?:\/\d{2})?\s*(?:-|a|ate)\s*(?:(?:ao?|a) )?(?:bbch\s*)?(\d{2})(?!\d)/g, (m, a, b) => { out.push([Math.min(+a, +b), Math.max(+a, +b)]); return ' '; });
    return /bbch/.test(resto) ? [] : out;
  };
  // usos: usos do SIFITO já filtrados pela cultura. Devolve as épocas quando o estado fica fora de todas; '' se está dentro ou não há limite.
  RU.foraEpoca = (cod, usos, alvo) => {
    if (!/^\d{2}$/.test(cod || '') || !usos || !usos.length) return '';
    const al = norm(alvo), doAlvo = al ? usos.filter((u) => { const i = norm(u.inimigo); return i && (i.includes(al) || al.includes(i)); }) : [];
    const es = (doAlvo.length ? doAlvo : usos).map((u) => RU.epocas(u.epoca)); if (es.some((e) => !e.length)) return '';
    const x = +cod, todas = es.flat(); if (todas.some(([a, b]) => x >= a && x <= b)) return '';
    return [...new Set(todas.map(([a, b]) => String(a).padStart(2, '0') + (a === b ? '' : '-' + String(b).padStart(2, '0'))))].sort().join(', ');
  };

  // ---------- códigos OEPP ----------
  RU.mapa = {}; // cultura (nome do SIFITO) → código OEPP; preenchido com o catálogo
  RU.lerCatalogo = (culturas) => { const m = {}; ((culturas && culturas.nomes) || []).forEach((n, i) => { const c = culturas.oepp && culturas.oepp[i]; if (/^[0-9A-Z]{3,}/.test(c || '')) m[n] = c; }); if (Object.keys(m).length) RU.mapa = m; return RU.mapa; };
  let ixMapa = null, dono = null;
  // cultura escrita na ficha → [nome no SIFITO, código]: igual, sem a variedade («Pereira (Rocha)») ou «Vinha» = «Videira»
  const noMapa = (cult) => {
    if (dono !== RU.mapa) { dono = RU.mapa; ixMapa = new Map(Object.entries(RU.mapa).map(([k, v]) => [norm(k), [k, v]])); }
    const c = norm(cult); return (c && (ixMapa.get(c) || ixMapa.get(c.replace(/\s*[(;,–].*$|\s+-\s.*$/, '')) || ixMapa.get(norm(SFm().culturaSifito({ cultura: String(cult) }, Object.keys(RU.mapa)))))) || null;
  };
  RU.oeppDe = (cult) => (noMapa(cult) || ['', ''])[1];
  RU.cultDe = (s) => { if (!s) return ''; const k = C.chaveCult(s) || String(s.cultura || ''); return (noMapa(k) || [k])[0]; };
  RU.oeppSub = (s) => (s ? String(s.oepp || '').trim().toUpperCase() || RU.oeppDe(RU.cultDe(s)) : '');

  // ---------- dados gravados em cada tratamento ----------
  RU.ehTrat = (a, ix) => !!a && (a.tipo === 'pulverizacao' || a.tipo === 'biologico' || (a.prods || []).some((l) => ((ix && ix.prod[l.p]) || {}).tipo === 'Fitossanitário'));
  // linhas a declarar: produtos fitofarmacêuticos (um adubo foliar na mesma calda não entra)
  RU.linhasPF = (a, ix) => (a.prods || []).filter((l) => { const p = ix.prod[l.p]; return p && (p.tipo === 'Fitossanitário' || p.num_aut || p.sifito_k || (!p.tipo && a.tipo === 'pulverizacao')); });
  // a.fit = { [subparcela]: { c: cultura, o: OEPP, b: BBCH } }: fica com o tratamento, mesmo que a subparcela mude de cultura mais tarde.
  // No formulário o estado vem em campos «bbch__<cultura>» (um por cultura das subparcelas escolhidas).
  RU.carimbar = (o, velho, ix) => {
    const form = {}; let tem = false;
    Object.keys(o).forEach((k) => { if (k.startsWith('bbch__')) { form[k.slice(6)] = RU.codigo(o[k]); tem = true; delete o[k]; } });
    if (!RU.ehTrat(o, ix)) { if (o.fit) delete o.fit; return o; }
    const ant = { ...((velho && velho.fit) || {}), ...(o.fit || {}) }, fit = {};
    (o.subs || []).forEach((id) => {
      const s = ix.sub[id]; if (!s) { if (ant[id]) fit[id] = ant[id]; return; }
      const p = ant[id] || {}, c = p.c || RU.cultDe(s), f = { c, o: p.o || RU.oeppSub(s) };
      const b = tem && c in form ? form[c] : p.b || ''; if (b) f.b = b;
      fit[id] = f;
    });
    if (Object.keys(fit).length) o.fit = fit; else delete o.fit;
    return o;
  };
  RU.fitDe = (a, s) => { const f = (a.fit || {})[s && s.id] || {}; return { c: f.c || RU.cultDe(s), o: f.o || RU.oeppSub(s), b: f.b || '' }; };

  // ---------- localização ----------
  // centro de um limite desenhado (anel [[lat, lon], …]); RU.coords é dado pela interface (AGDR.coords)
  RU.coords = null;
  RU.centro = (geo) => {
    const rs = geo && RU.coords ? RU.coords(geo) : Array.isArray(geo) && Array.isArray(geo[0]) && typeof geo[0][0] === 'number' ? [geo] : null, p = rs && rs[0]; if (!p || p.length < 3) return null;
    let A = 0, x = 0, y = 0; const [y0, x0] = p[0];
    for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length], ax = a[1] - x0, ay = a[0] - y0, bx = b[1] - x0, by = b[0] - y0, k = ax * by - bx * ay; A += k; x += (ax + bx) * k; y += (ay + by) * k; }
    if (Math.abs(A) < 1e-14) return [p.reduce((t, q) => t + q[0], 0) / p.length, p.reduce((t, q) => t + q[1], 0) / p.length];
    return [y0 + y / (3 * A), x0 + x / (3 * A)];
  };
  RU.local = (s, parcs) => {
    if (!s) return { v: '', t: '' };
    const p = (parcs || []).find((x) => (s.parcela && x.nome === s.parcela) || x.id === s.parcela || x.id === s.parc) || {};
    const n = String(s.parcelario || p.parcelario || '').trim(); if (n) return { v: n, t: 'parcelario' };
    const la = N(p.lat), lo = N(p.lon), c = RU.centro(s.geo) || RU.centro(p.geo) || (la && lo ? [la, lo] : null);
    return c ? { v: c[0].toFixed(5) + '; ' + c[1].toFixed(5), t: 'coordenadas', lat: +c[0].toFixed(5), lon: +c[1].toFixed(5) } : { v: '', t: '' };
  };
  // estabelecimento de venda: fornecedor da última compra do produto até à data do tratamento
  RU.compraDe = (S, prod, data) => { const cs = (S.compra || []).filter((c) => c.prod === prod && c.fornecedor).sort((a, b) => String(a.data || '').localeCompare(String(b.data || ''))); return cs.filter((c) => String(c.data || '') <= data).pop() || cs[0] || null; };
  RU.estab = (S, prod, data) => { const c = RU.compraDe(S, prod, data); if (!c) return { nome: '', num: '' }; const e = (S.ent || []).find((x) => norm(x.nome) === norm(c.fornecedor)); return { nome: c.fornecedor, num: String((e && e.aut_venda) || '').trim(), id: e && e.id }; };

  // ---------- registo ----------
  RU.FALTAS = {
    bbch: 'estado BBCH', oepp: 'código OEPP da cultura', loc: 'n.º de parcelário ou limite no mapa', area: 'área tratada', num: 'n.º de autorização do produto', q: 'quantidade aplicada',
    alvo: 'inimigo', calda: 'volume de calda', aplic: 'n.º de aplicador', estab: 'estabelecimento de venda', estabn: 'n.º de autorização do estabelecimento',
  };
  const kgL = (q, un) => { const u = norm(un); return u === 'g' ? [q / 1000, 'kg'] : u === 'ml' ? [q / 1000, 'L'] : u === 'l' ? [q, 'L'] : u === 'kg' ? [q, 'kg'] : [q, un || '']; };
  // uma linha por tratamento, produto e subparcela; quantidade, calda e área repartidas pela área de cada subparcela
  RU.linhas = (S, atvs, ix) => {
    ix = ix || C.index(S); const out = [], est = {};
    (atvs || S.atv || []).filter((a) => RU.ehTrat(a, ix)).forEach((a) => {
      const area = C.areaAtv(a, ix), pes = C.pesos(a.subs, ix), ls = RU.linhasPF(a, ix);
      const ps = (a.trab || []).map((t) => ix.trab[t.t]).filter(Boolean), comN = ps.filter((t) => t.num_aplicador);
      ls.forEach((l) => {
        const p = ix.prod[l.p] || {}, ek = l.p + '|' + a.data, e = (est[ek] = est[ek] || RU.estab(S, l.p, a.data)), [q, un] = kgL(N(l.q), p.unidade);
        (pes.length ? pes : [[null, 1]]).forEach(([sid, w]) => {
          const s = ix.sub[sid] || null, f = s ? RU.fitDe(a, s) : { c: '', o: '', b: '' }, lo = RU.local(s, S.parc), alvo = String(l.mot || a.alvo || '').trim();
          const x = { a: a.id, p: l.p, s: sid, e: e.id || '', data: a.data, hora: a.hora_ini || '', sub: s ? s.nome : '', loc: lo, cultura: f.c, oepp: f.o, bbch: f.b, inimigo: alvo, area: r3(area * w), aplicador: comN.map((t) => t.num_aplicador).join(', '), pessoas: ps.map((t) => t.id),
            produto: p.nome || '', num_aut: String(p.num_aut || '').trim(), estab: e.nome, estab_num: e.num, q: r3(q * w), un, dose: area > 0 ? r3(q / area) : 0, calda: N(a.calda) > 0 ? Math.round(N(a.calda) * w) : 0 };
          x.falta = [];
          if (!x.bbch) x.falta.push('bbch'); if (!x.oepp && x.bbch !== RU.NA) x.falta.push('oepp'); if (!lo.v) x.falta.push('loc'); if (!(x.area > 0)) x.falta.push('area'); if (!x.num_aut) x.falta.push('num'); if (!(x.q > 0)) x.falta.push('q');
          if (!x.inimigo) x.falta.push('alvo'); if (!x.calda && a.tipo === 'pulverizacao') x.falta.push('calda'); if (!x.aplicador) x.falta.push('aplic'); if (!x.estab) x.falta.push('estab'); else if (!x.estab_num) x.falta.push('estabn');
          out.push(x);
        });
      });
    });
    // os produtos do mesmo tratamento ficam sempre seguidos
    return out.sort((a, b) => (a.data + a.hora).localeCompare(b.data + b.hora) || String(a.a || '').localeCompare(String(b.a || '')) || String(a.sub || '').localeCompare(String(b.sub || '')));
  };
  // resumo por tratamento: { id → { a, data, falta: Set } }, com as faltas de todas as suas linhas
  RU.porTrat = (linhas) => { const m = new Map(); linhas.forEach((x) => { const g = m.get(x.a) || { id: x.a, data: x.data, falta: new Set(), linhas: [] }; x.falta.forEach((f) => g.falta.add(f)); g.linhas.push(x); m.set(x.a, g); }); return [...m.values()]; };

  // ---------- alertas ----------
  RU.alertas = (S, cfg, h) => {
    if (((cfg && cfg.auto) || {}).regue === false) return [];
    const ix = C.index(S), ts = (S.atv || []).filter((a) => a.data >= C.addDays(h, -365) && a.data <= h && RU.ehTrat(a, ix)); if (!ts.length) return [];
    const conta = (gs) => { const n = {}; gs.forEach((g) => g.falta.forEach((f) => { n[f] = (n[f] || 0) + 1; })); return Object.keys(RU.FALTAS).filter((f) => n[f]).map((f) => RU.FALTAS[f] + (gs.length > 1 ? ' (' + n[f] + ')' : '')).join(', '); };
    const dt = (d) => INTL.data(d), out = [];
    const novos = RU.porTrat(RU.linhas(S, ts.filter((a) => a.data >= RU.DESDE), ix)).filter((g) => g.falta.size).sort((a, b) => String(a.data || '').localeCompare(String(b.data || '')));
    if (novos.length) {
      const lim = C.addDays(novos[0].data, RU.PRAZO);
      out.push({ n: lim < h ? 'erro' : 'aviso', a: 'Fitossanidade', ir: '#registoue', botao: 'Abrir', d: lim, t: (novos.length === 1 ? 'Registo eletrónico: o tratamento de ' + dt(novos[0].data) + ' está' : 'Registo eletrónico: ' + novos.length + ' tratamentos estão') + ' por completar. Falta: ' + conta(novos) + '. ' + (lim < h ? 'O prazo de 30 dias terminou a ' : 'Complete até ') + dt(lim) + ' em Fitossanidade › Registo eletrónico.' });
    } else if (h < RU.DESDE) {
      // até 31-12-2026: o que falta nas fichas (serve para todos os tratamentos seguintes)
      const f = new Set(RU.linhas(S, ts, ix).flatMap((x) => x.falta).filter((k) => ['oepp', 'loc', 'num', 'aplic', 'estabn'].includes(k)));
      if (f.size) out.push({ n: 'info', a: 'Fitossanidade', ir: '#registoue', botao: 'Abrir', t: 'O registo eletrónico dos tratamentos é obrigatório a partir de 01/01/2027. Falta nas fichas: ' + Object.keys(RU.FALTAS).filter((k) => f.has(k)).map((k) => RU.FALTAS[k]).join(', ') + '. Veja em Fitossanidade › Registo eletrónico.' });
    }
    return out;
  };

  // ---------- ficheiro no modelo da DGAV ----------
  const pt = (v) => INTL.dec(v);
  RU.CAB = ['Data (e hora de início, se aplicável)', 'Localização*', 'Tipo de utilização/cultura (código OEPP)', 'Estado fenológico (BBCH)', 'Inimigo', 'Área tratada (ha)', 'N.º de aplicador', 'Nome', 'Número de autorização', 'Estabelecimento de venda', 'N.º de autorização de exercício de atividade', 'Quant. de produto aplicado (kg ou L) e dose (kg ou L/ha)', 'Volume de calda (L)'];
  RU.linhaDgav = (x) => [INTL.data(x.data) + (x.hora ? ' ' + x.hora : ''), x.loc.v, x.cultura + (x.oepp ? ' (' + x.oepp + ')' : ''), x.bbch, x.inimigo, x.area, x.aplicador, x.produto, x.num_aut, x.estab, x.estab_num, pt(x.q) + ' ' + x.un + (x.dose ? ' (' + pt(x.dose) + ' ' + x.un + '/ha)' : ''), x.calda || ''];
  // colunas da folha «Dados»: um valor por célula, para ser lida por outros programas
  RU.COLS = [['Data', 'data', (x) => x.data], ['Hora de início', 'txt', (x) => x.hora], ['Subparcela', 'txt', (x) => x.sub], ['N.º de parcelário', 'txt', (x) => (x.loc.t === 'parcelario' ? x.loc.v : '')], ['Latitude', 'txt', (x) => (x.loc.lat == null ? '' : x.loc.lat)], ['Longitude', 'txt', (x) => (x.loc.lon == null ? '' : x.loc.lon)],
    ['Cultura', 'txt', (x) => x.cultura], ['Código OEPP', 'txt', (x) => x.oepp], ['BBCH', 'txt', (x) => x.bbch], ['Inimigo', 'txt', (x) => x.inimigo], ['Área tratada (ha)', 'n3', (x) => x.area], ['N.º de aplicador', 'txt', (x) => x.aplicador], ['Produto', 'txt', (x) => x.produto], ['N.º de autorização', 'txt', (x) => x.num_aut],
    ['Estabelecimento de venda', 'txt', (x) => x.estab], ['N.º aut. do estabelecimento', 'txt', (x) => x.estab_num], ['Quantidade', 'n3', (x) => x.q], ['Un.', 'txt', (x) => x.un], ['Dose por ha', 'n3', (x) => x.dose || ''], ['Volume de calda (L)', 'n0', (x) => x.calda || ''], ['Dados em falta', 'txt', (x) => x.falta.map((f) => RU.FALTAS[f]).join('; ')]];
  RU.folhas = (linhas, cab) => {
    const c = cab || {}, n = linhas.length, T = (v, s) => ({ v, s }), vz = (k) => Array(k).fill({ v: '', s: 'cab' });
    const grelha = [[T('Tratamento de superfícies (tais como campos agrícolas ou florestais, zonas urbanas, zonas de lazer, vias de comunicação, vias férreas, áreas industriais, áreas não cultivadas ou estufas não permanentes)', 'cab')], [T('Nome do produtor/empresa ou entidade autorizada: ' + [c.titular, c.exploracao].filter((x, i, a) => x && a.indexOf(x) === i).join(' · ') + (c.nif ? ' · NIF ' + c.nif : ''), 'neg')],
      [T('Tratamento fitossanitário', 'cab'), ...vz(6), T('Produto fitofarmacêutico', 'cab'), ...vz(5)], RU.CAB.map((h) => T(h, 'cab')), ...linhas.map((x) => RU.linhaDgav(x).map((v, i) => ({ v, f: i === 5 ? 'n3' : i === 12 ? 'n0' : '' }))),
      [T('Obs.: ' + (n ? '' : 'sem tratamentos no período')), ...Array(12).fill('')], [T('* Localização: n.º de parcelário (iSIP) ou, quando tal não for possível, coordenadas geográficas no formato latitude; longitude.', 'nota')]];
    return [{ nome: 'Tratamento de superfícies', grelha, juntar: ['A1:M1', 'A2:M2', 'A3:G3', 'H3:M3', 'A' + (n + 5) + ':M' + (n + 5), 'A' + (n + 6) + ':M' + (n + 6)], larg: [17, 20, 24, 12, 22, 11, 16, 24, 16, 26, 20, 28, 12], alt: { 1: 32, 4: 62 }, fixar: 4 },
      { nome: 'Dados', cols: RU.COLS.map(([h, f]) => ({ h, f })), rows: linhas.map((x) => RU.COLS.map((k) => k[2](x))) }];
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = RU; else raiz.RU = RU;
})(typeof window !== 'undefined' ? window : globalThis, typeof C !== 'undefined' ? C : null);
