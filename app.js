// AgroDR — interface
{
  const COLS = ['sub', 'atv', 'prod', 'compra', 'venda', 'receita', 'custo', 'inv', 'trab', 'maq', 'tarefa', 'setor', 'ent', 'parc', 'zona', 'rec', 'regra', 'anexo', 'presenca', 'doc', 'wcx', 'cfg', 'contador', 'oper', 'justif', 'embal', 'valdia', 'ordem', 'acerto', 'fixo', 'orcam', 'entrega', 'lcompra'];
  const HOOK = { gravou: [], iniciou: [] };
  const CLAUDE = !!(window.claude && window.claude.use);
  // meta: unidade de exploração a que pertencem os registos deste separador e até onde já recebeu os do servidor (guarda-se com eles)
  const ST = { db: null, mode: 'loading', data: {}, ok: new Set(), erro: '', undo: null, tomb: {}, meta: null };
  COLS.forEach((c) => { ST.data[c] = new Map(); });
  const N = C.N;
  // números, moeda e datas seguem o país da unidade (intl.js)
  const fmt0 = { format: (v) => INTL.num(v, 0, 0) }, fmt1 = { format: (v) => INTL.num(v, 1, 1) }, fmt2 = { format: (v) => INTL.num(v, 2, 2) }, fmt3 = { format: (v) => INTL.num(v, 0, 3) };
  const eur = (v) => INTL.dinheiro(v, 0);
  const eur2 = (v) => INTL.dinheiro(v, 2);
  const eurS = (v) => (v > 0.5 ? '+' : v < -0.5 ? '−' : '') + INTL.dinheiro(Math.abs(v), 0);
  const cls = (v) => (v > 0.5 ? 'pos' : v < -0.5 ? 'neg' : '');
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const hoje = () => INTL.hoje();
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  const $ = (s, r = document) => r.querySelector(s);
  const L = (c) => [...ST.data[c].values()];
  const S = () => { const o = {}; COLS.forEach((c) => { o[c] = L(c); }); return o; };
  const DEF = { camp_inicio: '10-01', custo_hora: 7.5, janela_dias: 10, reparticao: 'nao', invest_modo: 'amortizar', localidade: 'Lisboa, Portugal', vento_max: 15, temp_max: 28, geada: 1, emb_dias: 60, vazias_dias: 365, fruta_tol: 0.5, fruta_dias: 120, validade_dias: 30, prazo_aviso_dias: 30, manut_aviso_h: 10, frio_inicio: '11-01', gd_inicio: '03-01', lat: '', lon: '', auto: {} };
  let geralVisto = null; // o país, a moeda e os formatos acompanham as definições da unidade aberta
  const cfg = () => { const g = ST.data.cfg.get('geral') || null; if (g !== geralVisto) { geralVisto = g; INTL.definir(g); } return { ...DEF, ...INTL.partida(INTL.atual().pais), ...(g || {}), auto: { ...((g || {}).auto || {}) } }; };
  const meteo = () => ST.data.cfg.get('meteo') || null;
  // Modo de apoio (administrador): ?apoio=<id da exploração>. Os dados dessa exploração ficam numa cópia à parte,
  // sem tocar nos registos deste dispositivo, e cada alteração vai direta para a conta do utilizador.
  const APOIO = (() => { const m = /[?&]apoio=([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})(?:&|$)/i.exec(location.search); return m ? { exp: m[1].toLowerCase() } : null; })();
  const ISOLADO = /^(tomb|sb_sujos|sb_stat|sb_desde_.*|local|camp)$/;
  // Demonstração (?demo=1): dados de exemplo à parte, sem conta e sem base de dados; não toca nos registos deste dispositivo.
  const DEMO = !APOIO && (/[?&]demo=1(?:&|$)/.test(location.search) || (() => { try { return sessionStorage.getItem('ag:demo') === '1'; } catch (e) { return false; } })());
  if (DEMO) { try { sessionStorage.setItem('ag:demo', '1'); } catch (e) {} }
  const lsK = (k) => 'ag:' + (DEMO ? 'demo_' + k : APOIO && ISOLADO.test(k) ? 'apoio_' + APOIO.exp + '_' + k : k);
  const ls = { get(k) { try { return JSON.parse(localStorage.getItem(lsK(k))); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(lsK(k), JSON.stringify(v)); } catch (e) {} } };
  const IDB_LOCAL = APOIO ? 'apoio:' + APOIO.exp : DEMO ? 'demo' : 'local';
  // Datas mostradas: por omissão as das Definições (normalmente todos os registos); o operador escolhe outras quando quiser.
  let PER = (() => { try { return JSON.parse(sessionStorage.getItem('ag:periodo')) || null; } catch (e) { return null; } })();
  const guardaPer = () => { try { sessionStorage.setItem('ag:periodo', JSON.stringify(PER)); } catch (e) {} };
  // Registos locais em IndexedDB (sem o limite de 5 MB do localStorage).
  const IDB = { db: null,
    abrir() { if (this.db) return this.db; this.db = new Promise((ok, falha) => { try { const r = indexedDB.open('agrodr', 2); r.onupgradeneeded = () => { const d = r.result; if (!d.objectStoreNames.contains('kv')) d.createObjectStore('kv'); if (!d.objectStoreNames.contains('ficheiros')) d.createObjectStore('ficheiros'); }; r.onsuccess = () => ok(r.result); r.onerror = () => falha(r.error); } catch (e) { falha(e); } }); return this.db; },
    async get(k, loja) { const d = await this.abrir(); return new Promise((ok, falha) => { const t = d.transaction(loja || 'kv').objectStore(loja || 'kv').get(k); t.onsuccess = () => ok(t.result); t.onerror = () => falha(t.error); }); },
    async set(k, v, loja) { const d = await this.abrir(); return new Promise((ok, falha) => { const tx = d.transaction(loja || 'kv', 'readwrite'); tx.objectStore(loja || 'kv').put(v, k); tx.oncomplete = () => ok(); tx.onerror = () => falha(tx.error); }); },
    async del(k, loja) { const d = await this.abrir(); return new Promise((ok) => { const tx = d.transaction(loja || 'kv', 'readwrite'); tx.objectStore(loja || 'kv').delete(k); tx.oncomplete = () => ok(); tx.onerror = () => ok(); }); },
  };

  // ---------- armazenamento ----------
  // Os registos importados guardam a origem como «Importação» (versões antigas guardavam o nome do sistema de onde vieram).
  function limparOrigem() {
    const VELHO = new RegExp(['W', 'i', 's', 'e', 'c', 'r', 'o', 'p'].join(''), 'i'); let n = 0;
    COLS.forEach((c) => ST.data[c].forEach((o) => {
      let m = false;
      ['fonte', 'origem'].forEach((k) => { if (typeof o[k] === 'string' && VELHO.test(o[k])) { o[k] = 'Importação'; m = true; } });
      ['desc', 'nome', 'notas'].forEach((k) => { if (typeof o[k] === 'string' && VELHO.test(o[k])) { o[k] = o[k].replace(new RegExp('\\s+(no|do|ao|pelo)\\s+' + VELHO.source, 'gi'), ' importados').replace(new RegExp(VELHO.source, 'gi'), 'sistema anterior'); m = true; } });
      if (m) n++;
    }));
    return n;
  }
  async function carregarExemplo() { const ex = C.exemploCompleto ? C.exemploCompleto(hoje(), DEMO) : C.exemplo(hoje()); let n = 0; for (const [k, arr] of Object.entries(ex)) for (const o of arr) { await gravar(k, o, { repor: 1 }); n++; } toast(DEMO ? 'Unidade de demonstração pronta.' : n + ' registos de exemplo carregados.'); }
  async function iniciar() {
    render();
    let db = null;
    if (CLAUDE) {
      const t = setTimeout(() => { if (ST.mode === 'loading') { ST.mode = 'lento'; render(); } }, 10000);
      try { db = await window.claude.use('db'); } catch (e) { db = null; }
      clearTimeout(t);
      if (db) {
        ST.db = db;
        const t2 = setTimeout(() => { if (ST.mode === 'loading') { ST.mode = 'lento'; agendar(); } }, 10000);
        COLS.forEach((c) => {
          db.collection(c).onSnapshot((snap) => {
            ST.data[c] = new Map(snap.docs.map((d) => [d.id, { ...d.data(), id: d.id }]));
            if (!snap.metadata.fromCache) ST.ok.add(c);
            if (ST.ok.size === COLS.length && ST.mode !== 'ok') { clearTimeout(t2); ST.mode = 'ok'; }
            agendar();
          }, (e) => { clearTimeout(t2); ST.mode = 'erro'; ST.erro = e && e.code; agendar(); });
        });
        return;
      }
    }
    let saved = null;
    // demonstração: ao atualizar a página começa sempre de novo (as alterações feitas antes apagam-se)
    if (DEMO) { saved = {}; try { Object.keys(localStorage).filter((k) => k.startsWith('ag:demo_') && !/meteo/.test(k)).forEach((k) => localStorage.removeItem(k)); } catch (e) {} IDB.del(IDB_LOCAL).catch(() => {}); }
    else try { saved = await IDB.get(IDB_LOCAL); } catch (e) { saved = null; }
    let migrar = false;
    if (!saved) { saved = ls.get('local') || {}; migrar = Object.keys(saved).length > 0; }
    ST.mode = 'local';
    if (migrar) setTimeout(() => guardarLocal(), 500);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && tGuardar) { clearTimeout(tGuardar); escreverLocal(); } });
    { const uni = unidadeAberta(), m = saved._meta || {}; if (uni && m.exp && m.exp !== uni) saved = {}; ST.meta = { exp: uni, desde: (uni && m.exp === uni && m.desde) || '', ...(uni && m.exp === uni && m.acesso ? { acesso: m.acesso } : {}) }; }
    COLS.forEach((c) => { ST.data[c] = new Map(Object.entries(saved[c] || {})); });
    if (limparOrigem()) setTimeout(() => guardarLocal(), 800);
    // culturas com o nome da planta (Pera Rocha → Pereira, variedade Rocha; Ameixa → Ameixeira; Uva → Videira)
    { let n = 0; ST.data.sub.forEach((s, id) => { const p = C.culturaPlanta(s.cultura); if (s.cultura && p.cultura && p.cultura !== s.cultura) { ST.data.sub.set(id, { ...s, cultura: p.cultura, variedade: s.variedade || p.variedade, cultura_sifito: s.cultura_sifito || p.cultura }); n++; } }); if (n && !ST.db) setTimeout(() => guardarLocal(), 900); }
    if (DEMO && !L('sub').length) setTimeout(async () => { await carregarExemplo(); HOOK.iniciou.forEach((f) => f()); render(); }, 0);
    ST.tomb = ls.get('tomb') || {};
    render();
    // a sincronização com um repositório saiu do AgroDR (há cópias de segurança todos os dias): esquece a chave que tenha ficado guardada
    try { ['gh', 'ghstat'].forEach((k) => localStorage.removeItem('ag:' + k)); } catch (e) {}
    if (!CLAUDE && 'serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
  }
  let tGuardar = null;
  // Apaga os registos guardados neste dispositivo (ao mudar de unidade de exploração ou de conta).
  function limparLocal() { COLS.forEach((c) => ST.data[c].clear()); ST.tomb = {}; ls.set('tomb', {}); semFundir = true; guardarLocal(); }
  let semFundir = false;
  const unidadeAberta = () => (APOIO ? APOIO.exp : DEMO ? '' : (ls.get('sb_conf') || {}).exp || '');
  function guardarLocal() { clearTimeout(tGuardar); tGuardar = setTimeout(escreverLocal, 150); }
  // A cópia deste navegador é uma só para todos os separadores: lê-se e escreve-se de uma vez, sem perder o que outro separador
  // guardou entretanto. Se outro separador abriu outra unidade de exploração, este já não escreve nela.
  async function escreverLocal() {
    tGuardar = null; const m = ST.meta || {}; if (unidadeAberta() !== (m.exp || '')) return;
    const tudo = () => { const o = { _meta: { ...m, lido: undefined } }; COLS.forEach((c) => { o[c] = Object.fromEntries(ST.data[c]); }); return o; }, limpo = semFundir; semFundir = false; let n = 0;
    try {
      const d = await IDB.abrir();
      await new Promise((ok, falha) => {
        const tx = d.transaction('kv', 'readwrite'), kv = tx.objectStore('kv'), r = kv.get(IDB_LOCAL); tx.oncomplete = () => ok(); tx.onerror = () => falha(tx.error); tx.onabort = () => falha(tx.error);
        r.onsuccess = () => { const g = r.result; if (!limpo && !CLAUDE && window.SB && m.exp && m === ST.meta && g && g._meta && g._meta.exp === m.exp) { ST.tomb = SB.fundirTomb(ST.tomb, ls.get('tomb')); n = SB.fundir(g, ST.data, ST.tomb, COLS); } kv.put(tudo(), IDB_LOCAL); };
      });
      try { localStorage.removeItem(lsK('local')); } catch (e) {}
    } catch (e) { ls.set('local', tudo()); }
    if (n) agendar();
  }
  // ---------- fichas arquivadas ----------
  // O que está arquivado (ou inativo) guarda os registos que já tem, mas não entra em registos novos (regras em calc.js, C.emUso).
  const usaveis = (col, sel) => C.usaveis({ [col]: L(col), parc: L('parc') }, col, sel);
  const emUso = (col, o) => C.emUso(col === 'sub' ? { parc: L('parc') } : null, col, o);
  const nomeUso = (col, o) => esc(o.nome) + (emUso(col, o) ? '' : ' (' + (/^(sub|parc|zona|maq|oper|justif|ent)$/.test(col) ? 'arquivada' : 'arquivado') + ')');
  const avisaFora = (xs) => { const um = xs.length === 1 && window.AGDR && AGDR.voltarUso ? xs[0] : null; toast(C.foraTxt(xs.map((x) => x.o.nome || '?')), um ? 'Voltar a usar' : '', um ? () => AGDR.voltarUso(um.col, um.o.id) : null); };
  const recusaFora = (col, o, velho) => { const fora = C.foraNovas(S(), col, o, velho !== undefined ? velho : o.id && ST.data[col] && ST.data[col].get(o.id)); if (fora.length) avisaFora(fora); return fora.length > 0; };
  // «op.repor»: volta a pôr o que já existia (desfazer, juntar repetidos, cópias de segurança)
  async function gravar(col, obj, op) {
    // permissões da unidade partilhada: sem «editar» no menu deste registo não grava (a cache do tempo grava-se só neste dispositivo)
    if (window.AGDR && AGDR.podeGravar && !AGDR.podeGravar(col, obj) && !(col === 'cfg' && obj.id === 'meteo')) { toast('Não tem permissão para editar este menu nesta unidade de exploração. Peça ao proprietário da unidade.'); return null; }
    const id = obj.id || uid();
    { const ant = ST.data[col] && obj.id && ST.data[col].get(obj.id), volta = (op && op.repor) || (obj.id && !ant && (obj.criado || obj.atualizado));
      if (!volta) {
        if (recusaFora(col, obj)) return null;
        // guarda o dia em que a ficha foi arquivada; quando volta a uso, a data sai
        if (C.FICHAS_USO[col]) { const fora = !C.emUso(null, '', obj), era = !!ant && !C.emUso(null, '', ant); if (fora && !era) obj = { ...obj, arquivado_em: hoje() }; else if (!fora && obj.arquivado_em) { obj = { ...obj }; delete obj.arquivado_em; } }
      } }
    // cada registo guarda a taxa de IVA em vigor quando é gravado (o Estado pode mudar as taxas)
    if (window.AG && AG.carimbarIva && ['atv', 'venda', 'receita', 'inv', 'custo'].includes(col)) { obj = JSON.parse(JSON.stringify(obj)); AG.carimbarIva(col, obj, ST.data[col] && obj.id && ST.data[col].get(obj.id)); }
    // cada tratamento guarda a cultura, o código OEPP e o estado BBCH do dia (registo eletrónico, UE 2023/564)
    if (col === 'atv' && window.RU) { obj = { ...obj }; const de = (k, ids) => Object.fromEntries(ids.map((x) => [x, ST.data[k].get(x)])); RU.carimbar(obj, obj.id && ST.data.atv.get(obj.id), { sub: de('sub', obj.subs || []), prod: de('prod', (obj.prods || []).map((l) => l.p)) }); }
    // quem grava: nome do perfil do utilizador; sem nome, o e-mail da conta
    const quem = (() => { try { const p = window.AGDR && AGDR.contaPerfil && AGDR.contaPerfil(); if (p && (p.nome || p.apelido)) return [p.nome, p.apelido].filter(Boolean).join(' '); const k = AG.bdCli && AG.bdCli(); return (k && k.sessao && k.sessao.user && k.sessao.user.email) || ''; } catch (e) { return ''; } })();
    const agora = new Date().toISOString(), velho = ST.data[col] && obj.id && ST.data[col].get(obj.id);
    const criado = velho ? { criado: velho.criado || obj.criado || velho.atualizado || agora, criado_por: velho.criado_por || obj.criado_por || velho.por || '' }
      // registo apagado que volta com «Desfazer» (traz o id e a data): mantém quem o criou e quando
      : obj.id && obj.criado ? { criado: obj.criado, criado_por: obj.criado_por || obj.por || quem } : { criado: agora, criado_por: quem };
    const data = JSON.parse(JSON.stringify({ ...obj, ...criado, id: undefined, atualizado: agora, ...(quem ? { por: quem } : {}) }));
    ST.data[col].set(id, { ...data, id });
    if (ST.db) { try { await ST.db.doc(col + '/' + id).set(data); } catch (e) { toast(e && e.code === 'quota_exceeded' ? 'A base de dados está cheia: apague registos antigos.' : 'Não foi possível gravar (' + ((e && e.code) || 'erro') + ').'); } }
    else { guardarLocal(); }
    HOOK.gravou.forEach((f) => { try { f(col, id); } catch (e) {} });
    agendar();
    return id;
  }
  async function apagar(col, id, silencioso) {
    const old = ST.data[col].get(id);
    if (old && window.AGDR && AGDR.podeGravar && !AGDR.podeGravar(col, old)) { toast('Não tem permissão para apagar neste menu desta unidade de exploração.'); return; }
    ST.data[col].delete(id);
    if (ST.db) { try { await ST.db.doc(col + '/' + id).delete(); } catch (e) { toast('Não foi possível apagar.'); } } else { ST.tomb[col] = ST.tomb[col] || {}; ST.tomb[col][id] = new Date().toISOString(); ls.set('tomb', ST.tomb); guardarLocal(); }
    HOOK.gravou.forEach((f) => { try { f(col, id, true); } catch (e) {} });
    agendar();
    if (old && !silencioso) toast('Registo apagado.', 'Desfazer', () => gravar(col, old, { repor: 1 }));
  }
  let tmr = null;
  function agendar() { if (tmr) return; tmr = requestAnimationFrame(() => { tmr = null; const ae = document.activeElement; if (ae && $('#view').contains(ae) && /INPUT|TEXTAREA|SELECT/.test(ae.tagName)) { ae.addEventListener('blur', agendar, { once: true }); return; } render(); }); }
  function toast(msg, btn, fn) {
    // com uma janela aberta, a mensagem vai para dentro dela: por baixo não se via nem se podia carregar em «Desfazer»
    const t = toast.el || (toast.el = $('#toast')), jan = document.querySelector('#hist[open]') || document.querySelector('#dlg[open]') || [...document.querySelectorAll('dialog[open]')].pop() || document.body; if (t.parentNode !== jan) jan.appendChild(t);
    // numa janela, a mensagem fica acima dos botões do fundo: por cima deles, no telemóvel, não se podia carregar em «Guardar»
    const pe = jan.querySelector && jan !== document.body ? jan.querySelector('form > footer') : null, r = pe && pe.getBoundingClientRect(); t.style.bottom = r && r.height && r.bottom > innerHeight - 90 ? Math.round(innerHeight - r.top + 10) + 'px' : '';
    t.replaceChildren(); const s = document.createElement('span'); s.textContent = msg; t.appendChild(s);
    if (btn) { const b = document.createElement('button'); b.textContent = btn; b.addEventListener('click', () => { t.hidden = true; fn(); }); t.appendChild(b); }
    t.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => { t.hidden = true; }, 6000);
  }

  document.addEventListener('close', (e) => { if (toast.el && e.target.contains && e.target.contains(toast.el)) { document.body.appendChild(toast.el); toast.el.style.bottom = ''; } }, true);
  // a janela foi desenhada outra vez por cima da mensagem que estava dentro dela: a mensagem volta a aparecer
  { const d = $('#dlg'); if (d && window.MutationObserver) new MutationObserver(() => { const t = toast.el; if (t && !t.isConnected) (d.open ? d : document.body).appendChild(t); }).observe(d, { childList: true }); }

  // ---------- navegação ----------
  const VIEWS = [
    ['g', 'Dia a dia'], ['painel', 'Painel'], ['atividades', 'Caderno de campo'], ['tarefas', 'Tarefas'], ['alertas', 'Notificações'], ['clima', 'Clima e tratamentos'],
    ['g', 'Gestão'], ['rentabilidade', 'Custos e rentabilidade'], ['vendas', 'Vendas'], ['stock', 'Stock de produtos'], ['custos', 'Outros custos e investimentos'],
    ['g', 'Exploração'], ['exploracao', 'Subparcelas'], ['recursos', 'Equipa e máquinas'], ['rastreio', 'Rastreabilidade'],
    ['g', 'Ferramentas'], ['assistente', 'Assistente'], ['dados', 'Relatórios e dados'], ['definicoes', 'Automatismos'],
  ];
  if (!CLAUDE) VIEWS.splice(VIEWS.findIndex((v) => v[0] === 'assistente'), 1);
  const vista = () => { const h = (location.hash || '').slice(1); return VIEWS.some((v) => v[0] === h) ? h : 'painel'; };
  function navs(nAl) {
    const v = vista();
    $('#navlinks').innerHTML = VIEWS.map(([k, t]) => (k === 'g' ? '<div class="grp">' + t + '</div>' : '<a href="#' + k + '" class="' + (k === v ? 'on' : '') + '">' + t + (k === 'alertas' && nAl ? '<span class="cnt">' + nAl + '</span>' : '') + '</a>')).join('');
    $('#mobnav').innerHTML = VIEWS.filter((x) => x[0] !== 'g').map(([k, t]) => '<a href="#' + k + '" class="' + (k === v ? 'on' : '') + '">' + t + '</a>').join('');
  }
  window.addEventListener('hashchange', () => { render(); $('#main').focus({ preventScroll: true }); window.scrollTo(0, 0); });

  // ---------- utilidades de vista ----------
  const subNome = (id) => { const s = ST.data.sub.get(id); return s ? s.nome : '?'; };
  const subsTags = (ids) => (ids || []).map((s) => '<span class="tag">' + esc(subNome(s)) + '</span>').join('') || '<span class="mut">Geral</span>';
  const campanhaAtual = () => { const p = PER || { tipo: cfg().periodo_padrao || 'tudo' }; return C.periodo(p.tipo, hoje(), p.de, p.ate); };
  // Filtros como no Wisecrop: ícone de filtro com o período escrito ao lado; ao tocar abre as datas rápidas, as datas
  // à escolha e os filtros da lista da página (subparcelas, zonas, culturas, pessoas, máquinas…).
  let PERAB = sessionStorage.getItem('ag:perab') === '1';
  const PER_RAP = [['hoje', 'Hoje'], ['ontem', 'Ontem'], ['7d', 'Última semana'], ['30d', 'Último mês'], ['3m', 'Últimos 3 meses'], ['mes', 'Este mês'], ['ano', 'Este ano'], ['12m', 'Último ano'], ['ano_ant', 'Ano passado'], ['tudo', 'Sempre']];
  const perTexto = (p) => { if (p.tipo === 'datas') { const d = (x) => INTL.data(x); return p.de && p.ate ? 'De ' + d(p.de) + ' a ' + d(p.ate) : p.de ? 'Desde ' + d(p.de) : p.ate ? 'Até ' + d(p.ate) : 'Sempre'; } const r = PER_RAP.find((x) => x[0] === p.tipo); return r ? r[1] : (C.PERIODOS.find((x) => x[0] === p.tipo) || [0, 'Sempre'])[1]; };
  function campSelect() {
    const p = campanhaAtual();
    const ic = window.AGDR && AGDR.ICON ? AGDR.ICON('funil', 22) : '⛉';
    return '<span class="per"><button type="button" class="b fil' + (PERAB ? ' on' : '') + '" data-act="per-abrir" title="Filtros" aria-label="Filtros" aria-expanded="' + PERAB + '">' + ic + '</button><span class="per-l" data-act="per-abrir">' + esc(perTexto(p)) + '</span>'
      + (PERAB ? '<div class="per-p" role="dialog" aria-label="Filtrar por datas"><div class="mut" style="font-size:12.5px;margin-bottom:6px">Data</div><div class="seg">' + PER_RAP.map(([k, t]) => '<button type="button" class="' + (p.tipo === k ? 'on' : '') + '" data-act="per-q" data-v="' + k + '">' + t + '</button>').join('') + '</div>'
        + '<div class="row" style="gap:6px;margin-top:10px;align-items:center"><input type="date" id="per-de" value="' + (p.de || '') + '" aria-label="Desde" title="Desde (vazio: desde o primeiro registo)"><span class="mut">a</span><input type="date" id="per-ate" value="' + (p.ate || '') + '" aria-label="Até" title="Até (vazio: até hoje)"></div>'
        + '<div class="row" style="justify-content:flex-end;margin-top:10px"><button type="button" class="b s" data-act="per-abrir">Fechar</button></div></div>' : '') + '</span>';
  }

  function barrasDiv(rows, val, fmtv, nome) {
    const max = Math.max(1, ...rows.map((r) => Math.abs(val(r)))), so = rows.every((r) => val(r) >= 0); // sem valores negativos a barra usa a largura toda
    const lbl = (v, w, lado) => { const dentro = w > (so ? 40 : 55); const sd = dentro ? (lado === 'left' ? 'right' : 'left') : lado; return '<span class="vv' + (dentro ? ' in' : '') + '" style="' + sd + ':' + (dentro ? 100 - w + 2 : w + 1) + '%">' + esc(fmtv(v)) + '</span>'; };
    return '<div class="bars' + (so ? ' so' : '') + '">' + rows.map((r) => { const v = val(r), w = Math.abs(v) / max * 100; return '<div class="bar"><span class="nm" title="' + esc(nome(r)) + '">' + esc(nome(r)) + '</span><div class="t"><div class="h l">' + (v < 0 ? '<i style="width:' + w + '%"></i>' + lbl(v, w, 'right') : '') + '</div><div class="h r">' + (v >= 0 ? '<i style="width:' + w + '%"></i>' + lbl(v, w, 'left') : '') + '</div></div></div>'; }).join('') + '</div>';
  }

  const COR = ['#2f6b48', '#d9b416', '#7a2e63', '#3b82a6', '#a15c00', '#8a9a8e', '#5b4636', '#c06c84'];
  // datas e horas como se escrevem no país da unidade e no seu fuso horário (os registos guardam a hora UTC)
  const dataPt = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(String(v)) ? INTL.data(String(v)) : v);
  const dataHora = (v) => { const t = String(v == null ? '' : v); if (!t) return ''; if (/T.*(Z|[+-]\d{2}:?\d{2})$/.test(t) && !isNaN(new Date(t))) return INTL.dataHora(t); const h = t.slice(11, 16); return dataPt(t.slice(0, 10)) + (h ? ' ' + INTL.hora(h) : ''); };
  // valor com IVA em destaque e sem IVA ao lado (Definições › Custos e IVA)
  const vI = (s, c, f) => (window.AGDR && AGDR.vIva ? AGDR.vIva(s, c, f) : (f || eur2)(s));
  const vN = (s, c) => (window.AGDR && AGDR.vNum ? AGDR.vNum(s, c) : s);
  const kpi = (l, v, s, c) => '<div class="kpi"><div class="l">' + l + '</div><div class="v ' + (c || '') + '">' + v + '</div>' + (s ? '<div class="s">' + s + '</div>' : '') + '</div>';
  const vazio = (t, b) => '<div class="empty"><h3>' + t + '</h3><p class="mut">' + b + '</p></div>';

  // Estado de cada alerta (guardado na unidade): informação → «Lido»; ação → «Resolver» ou «Suspender» (sai da contagem e continua na lista)
  const alKey = (a) => a.a + '|' + (a.edit && a.edit.id ? a.edit.col + ':' + a.edit.id + '|' + String(a.t).split(':')[0] : a.t);
  const alMapa = () => ((ST.data.cfg && ST.data.cfg.get('alertas_estado')) || {}).map || {};
  const alEstado = (a) => { const e = alMapa()[alKey(a)]; if (!e) return null; if (e.e === 'suspenso' && e.ate && e.ate < hoje()) return null; return e; };
  const alAtivo = (a) => !alEstado(a);
  async function alGravar(k, v) {
    const g = (ST.data.cfg && ST.data.cfg.get('alertas_estado')) || { id: 'alertas_estado', map: {} }; const map = { ...(g.map || {}) };
    if (v) map[k] = { ...v, em: hoje() }; else delete map[k];
    const lim = new Date(Date.now() - 180 * 864e5).toISOString().slice(0, 10); Object.keys(map).forEach((x) => { if ((map[x].em || '') < lim) delete map[x]; });
    await gravar('cfg', { ...g, id: 'alertas_estado', map }); render();
  }
  const AL_ATUAL = []; // alertas da última vista, para os botões
  const AL_ACTS = {};
  AL_ACTS['al-lido'] = (b) => { const a = AL_ATUAL[Number(b.dataset.i)]; if (a) alGravar(alKey(a), { e: 'lido' }); };
  AL_ACTS['al-resolver'] = (b) => { const a = AL_ATUAL[Number(b.dataset.i)]; if (a) alGravar(alKey(a), { e: 'resolvido' }); };
  AL_ACTS['al-suspender'] = (b) => { const a = AL_ATUAL[Number(b.dataset.i)]; if (!a) return; const d = new Date(Date.now() + Number(b.dataset.d || 7) * 864e5).toISOString().slice(0, 10); alGravar(alKey(a), { e: 'suspenso', ate: d }); };
  AL_ACTS['al-reabrir'] = (b) => { const a = AL_ATUAL[Number(b.dataset.i)]; if (a) alGravar(alKey(a), null); };
  const dmy = (d) => INTL.data(String(d || ''));
  const alBotoes = (a) => {
    const i = AL_ATUAL.push(a) - 1, e = alEstado(a);
    if (e) return '<span class="tag">' + (e.e === 'lido' ? 'Lido' : e.e === 'resolvido' ? 'Resolvido a ' + dmy(e.em) : 'Suspenso até ' + dmy(e.ate)) + '</span><button class="b s" data-act="al-reabrir" data-i="' + i + '">' + (e.e === 'lido' ? 'Marcar como não lido' : 'Reabrir') + '</button>';
    if (a.n === 'info') return '<button class="b s" data-act="al-lido" data-i="' + i + '">Lido</button>';
    return '<button class="b s" data-act="al-resolver" data-i="' + i + '" title="O assunto está tratado: sai da contagem">Resolver</button><div class="kebab"><button class="b s" data-act="atv-menu" aria-haspopup="menu" title="Suspender o alerta durante uns dias">Suspender ▾</button><div class="dropmenu" hidden role="menu">' + [[1, '1 dia'], [7, '7 dias'], [30, '30 dias']].map(([d, t]) => '<button data-act="al-suspender" data-i="' + i + '" data-d="' + d + '">' + t + '</button>').join('') + '</div></div>';
  };
  // ---------- render ----------
  function render() {
    // enquanto a página carrega, os módulos (entrada, contas, unidades…) ainda não existem: desenha-se no fim (DOMContentLoaded)
    if (document.readyState === 'loading') return;
    const c = cfg(), h = hoje();
    const al = ST.mode === 'loading' ? [] : C.alertas(S(), c, h, meteo());
    AL_ATUAL.length = 0;
    { const nAl = al.filter((a) => a.n !== 'info' && alAtivo(a)).length; if (window.AGDR && AGDR.navs) AGDR.navs(VIEWS, vista(), nAl); else navs(nAl); }
    const b = $('#banner');
    const bd = ls.get('sb_sess') && (ls.get('sb_conf') || {}).exp;
    b.innerHTML = APOIO ? '<div class="banner apoio"><b>Modo de apoio</b> · está a ver e a editar a exploração «' + esc(APOIO.nome || 'do utilizador') + '»' + (APOIO.dono ? ' de ' + esc(APOIO.dono) : '') + '. As alterações gravam-se diretamente na conta do utilizador e ficam registadas. <a href="' + esc(location.pathname) + '#admin" data-act="apoio-sair">Sair do modo de apoio</a></div>' + (APOIO.erro ? '<div class="banner">' + esc(APOIO.erro) + '</div>' : '') : DEMO ? '<div class="banner"><b>Unidade de demonstração</b> · está a ver uma unidade de exploração fictícia, sem sessão iniciada. O que alterar apaga-se quando atualizar a página. <a href="#" data-act="demo-sair">Sair da demonstração</a></div>' : ST.mode === 'local' && bd ? '' : ST.mode === 'local' && ls.get('sb_sess') ? (window.AG && AG.bdEstado && AG.bdEstado() === 'escolher' ? '<div class="banner">A sua conta tem várias explorações: escolha a que quer usar em <a href="#conta">A minha conta › Equipa</a>.</div>' : window.AG && AG.bdEstado && AG.bdEstado() === 'erro' ? '<div class="banner">Não foi possível abrir a unidade de exploração. Tente de novo em <a href="#conta">A minha conta › Equipa</a>.</div>' : '<div class="banner">A abrir a sua unidade de exploração…</div>') : ST.mode === 'local' ? '<div class="banner">Para gerir a exploração, entre ou crie a sua conta em <a href="#conta">A minha conta</a>.</div>'
      : ST.mode === 'lento' ? '<div class="banner">A base de dados ainda não respondeu. Os dados podem estar incompletos.</div>'
      : ST.mode === 'erro' ? '<div class="banner">Perdeu-se a ligação à base de dados (' + esc(ST.erro) + '). Recarregue a página mais tarde.</div>' : '';
    // Sem sessão iniciada, o AgroDR abre na página de entrada (apresentação, entrar, criar conta e demonstração).
    const portao = !APOIO && !DEMO && !CLAUDE && !ls.get('sb_sess') && !!RENDER.entrada;
    // Ao abrir o site sem sessão aparece a apresentação; «Entrar» e «Criar conta» voltam aqui (#entrar, #criar).
    // As ligações dos e-mails (#...=...) abrem logo a entrada.
    const hs = (location.hash || '').slice(1);
    // (o desvio para a apresentação faz-se no início de index.html, antes de a aplicação abrir a base de dados local)
    // sem sessão e sem pedir para entrar: a página inicial é a apresentação (também na aplicação instalada)
    if (portao && !hs && !/[?&]entrar\b/.test(location.search)) { location.replace(location.pathname.replace(/[^/]*$/, '') + 'apresentacao.html'); return; }
    // dentro da aplicação o endereço diz sempre a página aberta: sem isso, atualizar voltaria à apresentação
    if (!portao && !hs && !CLAUDE) history.replaceState(history.state, '', location.pathname + location.search + '#' + vista());
    if (portao && hs && !/^(entrar|criar|recuperar|conta)$/.test(hs) && !/=/.test(hs)) { history.replaceState(null, '', location.pathname + location.search + '#entrar'); }
    // Com sessão mas sem unidade de exploração aberta neste dispositivo: escolher ou criar a unidade.
    const semUnidade = !portao && !APOIO && !DEMO && !CLAUDE && !ST.db && !!ls.get('sb_sess') && !(ls.get('sb_conf') || {}).exp && !!RENDER.unidades;
    // Administrador do site: ao entrar escolhe entre gerir o sistema e trabalhar nas unidades de exploração;
    // as duas partes ficam separadas (no modo de administração não aparecem os menus da unidade).
    const modo = AG.modo ? AG.modo() : '', soConta = !portao && !APOIO && !DEMO && !CLAUDE && !!ls.get('sb_sess');
    const escolher = soConta && !modo && !!(AG.eAdmin && AG.eAdmin()) && !!RENDER.escolher;
    const modoAdm = soConta && modo === 'admin' && !escolher;
    document.body.classList.toggle('portao', portao || (semUnidade && !modoAdm) || escolher); document.body.classList.toggle('unid', semUnidade && !modoAdm && !escolher); document.body.classList.toggle('demo', DEMO); document.body.classList.toggle('modo-admin', modoAdm); document.body.classList.toggle('sess', soConta); document.documentElement.classList.remove('pre-portao');
    if (portao || semUnidade || escolher || modoAdm) b.innerHTML = '';
    let v = portao ? 'entrada' : escolher ? (vista() === 'conta' && window.AGDR && AGDR.contaPedida ? 'conta' : 'escolher') : modoAdm ? (vista() === 'conta' ? 'conta' : 'admin') : semUnidade ? 'unidades' : vista();
    if (!portao && !escolher && !modoAdm && window.AGDR && AGDR.podeVer && !AGDR.podeVer(v)) v = 'painel';
    const R = RENDER[v];
    const out = R(c, h, al);
    $('#vtitle').textContent = out.t;
    $('#vsub').textContent = out.s || '';
    $('#topctl').innerHTML = (out.ctl || '') + (!portao && AG.relBotao ? AG.relBotao(v) : '');
    const rsc = rascunhos(), foc = emEscrita();
    $('#view').innerHTML = out.h;
    repor(rsc);
    if (out.after) out.after();
    continuarAEscrever(foc);
    // as listas compridas ficam por páginas antes de o ecrã se desenhar: as linhas escondidas não custam tempo
    if (window.AGDR && AGDR.paginar) { AGDR.detEsquerda(); AGDR.paginar(); }
  }
  const RENDER = {};

  RENDER.painel = (c, h, al) => {
    const y = campanhaAtual(), r = C.rentabVer(S(), y, c);
    const atv = L('atv').sort((a, b) => String(b.data).localeCompare(a.data)).slice(0, 8);
    const tar = L('tarefa').filter((t) => t.estado !== 'feita').sort((a, b) => String(a.data).localeCompare(b.data)).slice(0, 6);
    const m = meteo(), jan = C.janelas(m, c).filter((d) => d.data >= h).slice(0, 7);
    if (!L('sub').length) return { t: 'Bem-vindo ao AgroDR', s: 'A exploração ainda não tem subparcelas.', h: vazio('Comece pela exploração', 'Crie as subparcelas em «Subparcelas» ou importe os dados de outro sistema em «Definições › Importar e cópias».') + '<p class="row"><a class="b p" href="#exploracao" style="display:inline-flex;align-items:center">Criar subparcelas</a> <a class="b" href="#dados" style="display:inline-flex;align-items:center">Importar dados</a> <button class="b" data-act="exemplo">Experimentar com dados de exemplo</button></p>' };
    const best = r.culturas.filter((x) => x.receita > 0)[0];
    return {
      t: 'Painel da exploração', s: C.titulo(y) + ' · ' + fmt2.format(r.area) + ' ha em ' + C.nq(L('sub').length, 'subparcela', 'subparcelas'), ctl: campSelect(),
      h: '<section class="hero"><div><div class="mut">Resultado do período (receita − despesa)</div><div class="big">' + eurS(r.resultado) + '</div><p class="mut" style="margin:8px 0 0">' + eurS(r.res_ha) + ' por hectare · margem de ' + fmt1.format(r.margem * 100) + ' %' + (best ? ' · melhor cultura: ' + esc(best.cultura) + ' (' + eurS(best.res_ha) + '/ha)' : '') + '</p></div>'
        + '<div class="kpis" style="margin:0;grid-template-columns:repeat(2,minmax(0,1fr))">' + kpi('Receita', eur(r.receitaTotal)) + kpi('Despesa', eur(r.despesaTotal)) + kpi('Alertas', String(al.length), al.filter((a) => a.n === 'erro').length + ' graves') + kpi('Tarefas abertas', String(L('tarefa').filter((t) => t.estado !== 'feita').length)) + '</div></section>'
        + '<div class="grid2"><section class="card"><h2>Alertas</h2>' + (al.filter(alAtivo).length ? al.filter(alAtivo).slice(0, 6).map(alHtml).join('') + (al.filter(alAtivo).length > 6 ? '<p><a href="#alertas">Ver todos (' + al.filter(alAtivo).length + ')</a></p>' : '') : '<p class="mut">Nada a assinalar.</p>') + '</section>'
        + '<section class="card"><h2>Lucro ou prejuízo por hectare</h2>' + barrasDiv(r.rows.filter((x) => x.receita || x.despesa).sort((a, b) => b.res_ha - a.res_ha), (x) => x.res_ha, (v) => eurS(v) + '/ha', (x) => x.nome) + '</section></div>'
        + '<div class="grid2"><section class="card"><h2>Próximas tarefas</h2>' + (tar.length ? '<table class="stack"><thead><tr><th>Data</th><th>Tarefa</th><th>Onde</th></tr></thead><tbody>' + tar.map((t) => '<tr><td>' + esc(t.data ? dataPt(t.data) : '—') + '</td><td>' + esc(t.titulo) + '</td><td>' + subsTags(t.subs) + '</td></tr>').join('') + '</tbody></table>' : '<p class="mut">Sem tarefas abertas.</p>') + '</section>'
        + '<section class="card"><h2>Janelas de pulverização</h2>' + (jan.length ? wxHtml(jan) : '<p class="mut">Sem previsão guardada. Peça-a em «Clima e tratamentos».</p>') + '</section></div>'
        + '<section class="card"><h2>Últimos registos</h2>' + atvTabela(atv) + '</section>',
    };
  };
  // texto dos alertas como se escreve no país da unidade: 07/07/2025 e 8,00 kg (a chave de cada alerta continua a ser o texto original)
  const txtPt = (t) => INTL.txt(t);
  const alHtml = (a, i) => '<div class="al' + (alEstado(a) ? ' al-feito' : '') + '"><span class="dot ' + a.n + '"></span><div style="flex:1"><div>' + esc(txtPt(a.t)) + '</div><div class="mut" style="font-size:13px">' + esc(a.a) + '</div></div>' + (a.tarefa ? '<button class="b s" data-act="al-tarefa" data-t="' + esc(a.tarefa) + '">Criar tarefa</button>' : '') + (a.guia ? '<button class="b s p" data-act="guia-faturar" data-id="' + esc(a.guia) + '">' + esc(a.botao || 'Faturar') + '</button>' : a.edit && a.edit.id ? '<button class="b s p" data-act="edit" data-col="' + esc(a.edit.col) + '" data-id="' + esc(a.edit.id) + '">' + esc(a.botao || 'Inserir valor') + '</button>' : a.ir ? '<a class="b s p" href="' + esc(a.ir) + '">' + esc(a.botao || 'Ver') + '</a>' : '') + '<span class="al-bt">' + alBotoes(a) + '</span></div>';
  const wxHtml = (jan) => '<div class="wx">' + jan.map((d) => '<div class="' + (d.ok ? 'ok' : 'no') + '"><b>' + esc(new Date(C.day(d.data)).toLocaleDateString(INTL.LOC(), { weekday: 'short', day: 'numeric', timeZone: 'UTC' })) + '</b><br>' + esc(d.tmin) + '–' + esc(d.tmax) + ' °C<br>' + esc(d.chuva_mm) + ' mm · ' + esc(d.vento_kmh) + ' km/h<br><span class="' + (d.ok ? 'pos' : 'neg') + '">' + (d.ok ? 'Bom para pulverização' : 'Evitar: ' + esc(d.motivos.join(', '))) + '</span></div>').join('') + '</div>';

  // ---------- caderno de campo ----------
  let fTipo = '', fSub = '', fTxt = '';
  let ACTS_REG = {};
  // Lista de registos: menu de cada linha (editar, duplicar, incluir ou não no relatório, relatório do registo, apagar),
  // coluna «Exp.» (entra nos relatórios), data e hora, subparcelas, detalhes, notas, quem atualizou e quando, origem e «Detalhes ›».
  const ORD = { k: 'data', d: -1 }; let PAG_ATV = 0, POR_ATV = Number(ls.get('por_pag')) || 10;
  // preço de cada L, kg ou unidade do produto aplicado (o mesmo que entra no custo do registo)
  const puAtv = (l, a, ix, st, c) => { const pu = C.puProd(l, a, st, c); return pu > 0 && window.AGDR && AGDR.precoU ? AGDR.precoU(pu, C.comIva(pu, C.ivaProdL(l, ix, c)), 1, (ix.prod[l.p] || {}).unidade) : ''; };
  function atvDetalhe(a, ix, st, c) {
    const pr = (a.prods || []).map((l) => { const pu = st ? puAtv(l, a, ix, st, c) : ''; return esc((ix.prod[l.p] || (AG.prodVirtual && AG.prodVirtual(l.p)) || {}).nome || '?') + ' ' + fmt3.format(N(l.q)) + ' ' + esc((ix.prod[l.p] || {}).unidade || '') + (pu ? ' <span class="pu mut">× ' + pu + '</span>' : ''); });
    if (a.tipo === 'contador') { const ct = ST.data.contador && ST.data.contador.get(a.contador_id); return '<b>' + esc(ct ? ct.nome : 'Contador') + ':</b> ' + fmt1.format(N(a.leitura)) + ' ' + esc(a.leitura_un || 'm³') + (a.variacao !== '' && a.variacao != null ? '<br><b>Variação:</b> ' + fmt1.format(N(a.variacao)) + ' ' + esc(a.leitura_un || 'm³') : ''); }
    if (a.tipo === 'colheita') return '<b>Colheita:</b> ' + fmt0.format(N(a.kg)) + ' kg de ' + esc(a.fruta || '') + (a.lote ? '<br><b>Lote:</b> ' + esc(a.lote) : '');
    if (a.tipo === 'observacao') return [a.estado ? '<b>Estado fenológico:</b> ' + esc(a.estado) : '', a.estado_pct !== '' && a.estado_pct != null ? '<b>Índice:</b> ' + esc(a.estado_pct) + ' %' : '', a.praga ? '<b>Praga/doença:</b> ' + esc(a.praga) + (a.nivel ? ' (' + esc(a.nivel) + ')' : '') : '', (a.pragas || []).length ? '<b>Pragas:</b> ' + esc(a.pragas.map((x) => x.nome).filter(Boolean).join(', ')) : ''].filter(Boolean).join('<br>') || esc(a.operacao || '');
    return [a.operacao ? '<b>' + esc(a.operacao) + '</b>' : '', pr.length ? pr.join('<br>') : '', a.m3 ? fmt1.format(N(a.m3)) + ' m³' : ''].filter(Boolean).join('<br>');
  }
  // início e fim de uma atividade, cada um com a sua hora (uma leitura de contador é um só momento). Sem data de fim, a atividade acaba no próprio dia.
  const fimDe = (a) => (/^\d{4}-/.test(a.data_fim || '') && a.data_fim > (a.data || '') ? a.data_fim : a.data);
  const quandoTxt = (a) => { const d = dataPt(a.data), f = fimDe(a), hi = INTL.hora(a.hora_ini || a.hora || ''), hf = a.tipo === 'contador' ? '' : INTL.hora(a.hora_fim || ''); return f !== a.data ? d + (hi ? ' ' + hi : '') + ' a ' + dataPt(f) + (hf ? ' ' + hf : '') : d + (hi && hf ? ', ' + hi + ' – ' + hf : hi ? ', ' + hi : hf ? ', até às ' + hf : ''); };
  const quando = (a) => { const l = (t, d, h) => '<span class="qd-l"><small>' + t + '</small> <b>' + esc(d) + '</b>' + (h ? ' <span class="mut">' + esc(INTL.hora(h)) + '</span>' : '') + '</span>'; if (a.tipo === 'contador') return '<div class="qd"><span class="qd-l"><b>' + esc(dataPt(a.data)) + '</b>' + (a.hora_ini ? ' <span class="mut">' + esc(INTL.hora(a.hora_ini)) + '</span>' : '') + '</span></div>'; return '<div class="qd">' + l('Início', dataPt(a.data), a.hora_ini || a.hora) + l('Fim', dataPt(fimDe(a)), a.hora_fim) + '</div>'; };
  function atvTabela(rows, acoes, ac) {
    if (!rows.length) return '<p class="mut">Sem registos.</p>';
    const ix = C.index(S()), st = C.stock(S()), c = cfg();
    if (!acoes) return '<div class="scroll"><table class="stack"><thead><tr>' + (ac ? '<th style="width:1%"></th>' : '') + '<th>Início e fim</th><th>Tipo</th><th>Subparcelas</th><th>Detalhe</th><th class="n">Custo</th></tr></thead><tbody>' + rows.map((a) => { const k = C.custoAtv(a, ix, st, c); return '<tr' + (ac ? ' class="reg-l" data-id="' + esc(a.id) + '"' : '') + '>' + (ac && window.AG.acReg ? AG.acReg(a.id) : '') + '<td class="d">' + quando(a) + '</td><td>' + esc(C.TIPOS[a.tipo] || a.tipo) + '</td><td>' + subsTags(a.subs) + '</td><td>' + atvDetalhe(a, ix, st, c) + '</td><td class="n">' + (k.total ? vI(k.total, k.total_iva) : '—') + '</td></tr>'; }).join('') + '</tbody></table></div>';
    const val = { data: (a) => String(a.data || '') + ' ' + (a.hora_ini || a.hora || ''), tipo: (a) => C.TIPOS[a.tipo] || a.tipo, notas: (a) => a.notas || '', atualizado: (a) => a.atualizado || '', custo: (a) => C.custoAtv(a, ix, st, c).total, exp: (a) => (a.exportavel === 'Não' || a.exportavel === false ? 0 : 1) };
    const v = val[ORD.k] || val.data;
    rows = rows.slice().sort((a, b) => { const x = v(a), y = v(b); return (typeof x === 'number' ? x - y : String(x).localeCompare(String(y), 'pt')) * ORD.d; });
    const np = Math.max(1, Math.ceil(rows.length / POR_ATV)); PAG_ATV = Math.min(PAG_ATV, np - 1);
    const th = (k, t, cl) => '<th class="' + (cl || '') + ' ord' + (ORD.k === k ? ' on' : '') + '" data-act="atv-ord" data-k="' + k + '" title="Ordenar">' + t + (ORD.k === k ? (ORD.d < 0 ? ' ▾' : ' ▴') : ' ⇅') + '</th>';
    const fonte = (a) => (a.rec_num || a.rec_id ? 'Recomendação' + (a.rec_num ? ' ' + esc(a.rec_num) : '') : a.fonte && /import|extra|wc/i.test(a.fonte + (a.id || '')) ? 'Importado' : /^wc-/.test(a.id || '') ? 'Importado' : a.regadr ? 'RegaDR' : 'Registo');
    const pag = rows.slice(PAG_ATV * POR_ATV, PAG_ATV * POR_ATV + POR_ATV);
    return '<div class="scroll"><table class="stack reg"><thead><tr><th style="width:110px"></th>' + th('exp', 'Exp.', 'n') + th('data', 'Início e fim') + th('tipo', 'Tipo') + '<th>Subparcelas</th><th>Detalhes</th>' + th('notas', 'Notas') + th('custo', 'Custo', 'n') + th('atualizado', 'Atualizado') + '</tr></thead><tbody>' + pag.map((a) => {
      const k = C.custoAtv(a, ix, st, c), exp = !(a.exportavel === 'Não' || a.exportavel === false);
      return '<tr class="reg-l" data-id="' + esc(a.id) + '"><td class="ac"><div class="kebab"><button class="b s ic" data-act="atv-menu" data-id="' + esc(a.id) + '" aria-label="Opções do registo" aria-haspopup="menu">⋮</button><div class="dropmenu" hidden role="menu"><button data-act="edit-atv" data-id="' + esc(a.id) + '">Editar</button><button data-act="dup-atv" data-id="' + esc(a.id) + '">Duplicar</button><button data-act="atv-exp" data-id="' + esc(a.id) + '">' + (exp ? 'Não incluir no relatório' : 'Incluir no relatório') + '</button><button data-act="atv-rel" data-id="' + esc(a.id) + '">Relatório deste registo (PDF)</button><button class="neg" data-act="atv-apagar" data-id="' + esc(a.id) + '">Apagar</button></div></div><button class="b s bdet" data-act="edit-atv" data-id="' + esc(a.id) + '" title="Ver os detalhes do registo">Detalhes ›</button></td>'
        + '<td class="n" title="' + (exp ? 'Entra nos relatórios' : 'Não entra nos relatórios') + '">' + (exp ? '<span class="pos">✔</span>' : '<span class="mut">—</span>') + '</td>'
        + '<td class="d">' + quando(a) + '</td><td><span class="tp-i">' + (window.AGDR ? AGDR.ICON(AGDR.TIPO_ICON[a.tipo] || 'atividades', 18) + ' ' : '') + '<span>' + esc(C.TIPOS[a.tipo] || a.tipo) + '</span></span></td><td>' + subsTags(a.subs) + '</td><td>' + atvDetalhe(a, ix, st, c) + '</td><td>' + (a.notas ? '<span class="mut" style="font-size:13px">' + esc(String(a.notas).slice(0, 140)) + '</span>' : '') + '</td><td class="n">' + (k.total ? vI(k.total, k.total_iva) : '—') + '</td>'
        + '<td>' + (a.por ? '<b>' + esc(a.por) + '</b><br>' : '') + '<span class="mut" style="font-size:12px">' + esc(dataHora(a.atualizado)) + '</span><br>' + (a.criado_por ? '<b>' + esc(a.criado_por) + '</b><br><span class="mut" style="font-size:12px">' + esc(dataHora(a.criado)) + '</span><br>' : '') + '<span class="tag">' + fonte(a) + '</span></td></tr>';
    }).join('') + '</tbody></table></div>'
      + '<div class="pag-nav"><label class="mut">Mostrar <select id="atv-por" aria-label="Registos por página">' + [10, 25, 50, 100].map((n) => '<option' + (n === POR_ATV ? ' selected' : '') + '>' + n + '</option>').join('') + '</select> registos</label><span class="mut">' + (rows.length ? (PAG_ATV * POR_ATV + 1) + '–' + Math.min(rows.length, (PAG_ATV + 1) * POR_ATV) : 0) + ' de ' + rows.length + '</span><span class="pag-bt"><button class="b s" data-act="atv-pag" data-d="-1"' + (PAG_ATV ? '' : ' disabled') + ' aria-label="Página anterior">‹</button><span class="mut">' + (PAG_ATV + 1) + ' / ' + np + '</span><button class="b s" data-act="atv-pag" data-d="1"' + (PAG_ATV + 1 < np ? '' : ' disabled') + ' aria-label="Página seguinte">›</button></span></div>';
  }
  ACTS_REG = {
    'atv-ord': (b) => { const k = b.dataset.k; if (ORD.k === k) ORD.d = -ORD.d; else { ORD.k = k; ORD.d = k === 'data' || k === 'atualizado' || k === 'custo' ? -1 : 1; } render(); },
    'atv-pag': (b) => { PAG_ATV = Math.max(0, PAG_ATV + Number(b.dataset.d)); render(); },
    // o menu ⋮ abre por cima da página (fora da caixa com scroll), para baixo ou para cima conforme o espaço
    'atv-menu': (b) => {
      const m = b.parentElement.querySelector('.dropmenu'); const ab = m.hidden; document.querySelectorAll('.dropmenu').forEach((x) => { x.hidden = true; }); m.hidden = !ab; if (m.hidden) return;
      m.classList.add('dm-fixo'); m.style.left = '0px'; m.style.top = '0px';
      const r = b.getBoundingClientRect(), w = m.offsetWidth, hgt = m.offsetHeight, vw = window.innerWidth, vh = window.innerHeight;
      const baixo = vh - r.bottom >= hgt + 8 || r.top < hgt + 8;
      m.style.left = Math.max(8, Math.min(r.left, vw - w - 8)) + 'px';
      m.style.top = (baixo ? Math.min(r.bottom + 4, vh - hgt - 8) : Math.max(8, r.top - hgt - 4)) + 'px';
    },
    'atv-exp': async (b) => { const a = ST.data.atv.get(b.dataset.id); if (!a) return; const exp = !(a.exportavel === 'Não' || a.exportavel === false); await gravar('atv', { ...a, exportavel: exp ? 'Não' : 'Sim' }); toast(exp ? 'O registo deixou de entrar nos relatórios.' : 'O registo volta a entrar nos relatórios.'); render(); },
    'gen-dup': (b) => { if (window.AGDR && AGDR.intercetar && AGDR.intercetar[b.dataset.col]) { AG.ACTS.edit(b); return; } const o = ST.data[b.dataset.col] && ST.data[b.dataset.col].get(b.dataset.id); if (!o) return; const { id, fonte, atualizado, por, criado, criado_por, ...resto } = JSON.parse(JSON.stringify(o)); if (IVA_REG.includes(b.dataset.col)) { delete resto.iva; delete resto.valor_iva; } abrirForm(b.dataset.col, { ...resto, nome: resto.nome ? resto.nome + ' (cópia)' : resto.nome }); },
    'gen-apagar': async (b) => { const col = b.dataset.col, o = ST.data[col] && ST.data[col].get(b.dataset.id); if (!o) return; const X = window.AGDR && AGDR.intercetar && AGDR.intercetar[col]; if (X && X.apagar && (await X.apagar(o))) { render(); return; } if (window.AGDR && AGDR.confirmar && !(await AGDR.confirmar('Apagar', 'Tem a certeza de que quer apagar «' + (o.nome || o.desc || 'este registo') + '»?'))) return; await apagar(col, o.id); render(); },
    'atv-apagar': async (b) => { const a = ST.data.atv.get(b.dataset.id); if (!a) return; await apagar('atv', a.id); render(); },
    'atv-rel': async (b) => { const a = ST.data.atv.get(b.dataset.id); if (!a || !AG.gerarRegisto) return; if (window.AGDR && AGDR.podeExportar && !AGDR.podeExportar(AGDR.menuDe('atv', a))) { toast('Não tem permissão para exportar relatórios deste menu.'); return; } await AG.gerarRegisto(a); },
  };
  const DATV = ['parcela', 'sub', 'zona', 'cultura', 'variedade', 'operacao', 'trab', 'maquina', 'alfaia', 'prod', 'sa', 'estado', 'resp', 'exportavel', 'origem'];
  RENDER.atividades = (c) => {
    const y = campanhaAtual();
    let rows = L('atv').filter((a) => C.inCamp(a.data, y, c));
    if (fTipo) rows = rows.filter((a) => a.tipo === fTipo);
    const base = rows;
    if (window.AGF) rows = AGF.aplicar('atv', rows, DATV);
    rows.sort((a, b) => String(b.data).localeCompare(a.data));
    const ix = C.index(S()), st = C.stock(S());
    const tot = rows.reduce((t, a) => t + C.custoAtv(a, ix, st, c).total, 0);
    return {
      t: 'Caderno de campo', s: C.nq(rows.length, 'registo', 'registos') + ' ' + C.label(y) + ' · custo calculado ' + (C.ivaOn(c) ? eur(rows.reduce((t, a) => t + C.custoAtv(a, ix, st, c).total_iva, 0)) + ' com IVA (' + eur(tot) + ' sem IVA)' : eur(tot) + ' sem IVA'), ctl: campSelect(),
      h: '<div class="card"><div class="row" style="margin-bottom:10px">' + Object.entries(C.TIPOS_NOVO || C.TIPOS).map(([k, t]) => '<button class="b s" data-act="new-atv" data-tipo="' + k + '">+ ' + t + '</button>').join('') + '</div>'
        + (window.AGDR ? '<div class="itabs duo" style="margin:12px -18px 0;border-top:1px solid #eee"><button class="' + (!fTipo ? 'on' : '') + '" data-act="ftipo" data-v="">' + AGDR.ICON('atividades', 30) + '<span>Todos</span><span class="n">' + L('atv').filter((a) => C.inCamp(a.data, y, c)).length + '</span></button>' + Object.entries(C.TIPOS).map(([k, t]) => '<button class="' + (fTipo === k ? 'on' : '') + '" data-act="ftipo" data-v="' + k + '">' + AGDR.ICON(AGDR.TIPO_ICON[k], 30) + '<span>' + t.replace('/', '/<wbr>') + '</span><span class="n">' + L('atv').filter((a) => a.tipo === k && C.inCamp(a.data, y, c)).length + '</span></button>').join('') + '</div>' : '<div class="row"><div class="chips"><button class="chip ' + (!fTipo ? 'on' : '') + '" data-act="ftipo" data-v="">Todos</button>' + Object.entries(C.TIPOS).map(([k, t]) => '<button class="chip ' + (fTipo === k ? 'on' : '') + '" data-act="ftipo" data-v="' + k + '">' + t + '</button>').join('') + '</div></div>')
        + '<div style="margin-top:12px">' + (window.AGF ? AGF.barra('atv', base, DATV, { ph: 'Procurar produto, operação, lote, notas, pessoa…', total: rows.length + ' de ' + base.length + ' registos' }) : '') + '</div></div>'
        + '<div class="card">' + atvTabela(rows, true) + '</div>',
    };
  };

  // ---------- formulário de atividade ----------
  const OPS = { plano_fert: ['Plano de fertilização'], tanque: ['Preparação do tanque de fertirrega'], contador: ['Leitura de contador'], pulverizacao: ['Pulverização', 'Tratamento de inverno', 'Herbicida'], fertilizacao: ['Fertilização do solo', 'Fertirrega', 'Adubação foliar', 'Correção do solo (calagem)', 'Correção orgânica (estrume ou composto)'], tarefa: ['Operação geral', 'Limpeza e arrumação', 'Manutenção de máquinas', 'Manutenção de instalações', 'Cargas e descargas', 'Transporte', 'Formação', 'Reunião'], operacao: ['Poda', 'Monda', 'Limpezas', 'Manutenção de campo', 'Frezar', 'Triturar', 'Plantação', 'Enxertia', 'Ripar', 'Instalação de armadilhas'], colheita: ['Colheita'], rega: ['Rega', 'Fertirrega', C.OP_TANQUE, 'Rega antigeada', 'Rega de lavagem do solo'], observacao: ['Observação', 'Contagem de armadilhas', 'Estado fenológico'], analise: ['Análise de solo', 'Análise de água', 'Análise foliar', 'Resíduos em fruto'], biologico: ['Largada de auxiliares', 'Confusão sexual'] };
  const FENO = ['A – Repouso', 'B – Gomo inchado', 'C – Ponta verde', 'D – Botões visíveis', 'E – Botões separados', 'F – Início da floração', 'F2 – Plena floração', 'G – Queda das pétalas', 'H – Queda da última pétala', 'I – Vingamento', 'J – Crescimento do fruto', 'Maturação', 'Colheita', 'Pós-colheita', 'Queda da folha'];
  let edit = null;
  function abrirAtv(a) {
    edit = JSON.parse(JSON.stringify(a));
    // registo novo a partir de outro (duplicar, tarefa, recomendação, modelo): o que entretanto foi arquivado não passa
    const saiu = edit.id || edit._rec_id ? null : C.semFora(S(), 'atv', edit); if (saiu) edit = saiu.o;
    const T = edit.tipo, d = $('#dlg');
    const subs = usaveis('sub', edit.subs);
    const grupos = [...new Set(subs.map((s) => s.grupo).filter(Boolean))];
    const sel = new Set(edit.subs || []);
    const f = (lbl, html, full) => '<label class="' + (full ? 'full' : '') + '">' + lbl + html + '</label>';
    const inp = (k, type, extra) => '<input name="' + k + '" type="' + (type || 'text') + '" value="' + esc(edit[k] == null ? '' : edit[k]) + '" ' + (extra || '') + '>';
    let h = '<form method="dialog" id="fatv"><header><h2 id="dlgt">' + esc(C.TIPOS[T]) + '</h2><button type="button" class="b x" data-act="fechar" aria-label="Fechar" title="Fechar">×</button></header><div class="body">';
    // análise: a operação É o tipo de análise (um só campo, com «criar novo»)
    const anT = T === 'analise' ? (edit.tipo_analise || C.tipoAnaliseDe(edit.operacao) || 'Solo') : '';
    h += f('Data', inp('data', 'date', 'required')) + (T === 'analise' ? f('Tipo de análise', '<select name="tipo_analise" required data-lista="tipo_analise" data-lista-txt="Novo tipo de análise">' + (window.AGDR && AGDR.optsLista ? AGDR.optsLista('tipo_analise', ['Solo', 'Água', 'Foliar', 'Seiva', 'Resíduos fitossanitários', 'Fruto'], anT, '+ Criar novo tipo de análise…', false) : '<option selected>' + esc(anT) + '</option>') + '</select>') + '<input type="hidden" name="operacao" value="' + esc(C.opAnalise(anT)) + '">' : f(T === 'tarefa' ? 'Tarefa' : 'Operação', (() => {
      // lista predefinida (como nas definições da mão de obra): as habituais do tipo + as operações da unidade do mesmo tipo + «criar nova»
      const TOP = { operacao: ['Operação geral', 'Poda', 'Manutenção'], tarefa: ['Operação geral', 'Manutenção'], colheita: ['Colheita'], fertilizacao: ['Fertilização', 'Fertirrega'], pulverizacao: ['Pulverização'], rega: ['Rega', 'Fertirrega'], biologico: ['Controlo biológico'], analise: ['Análise'], observacao: ['Observação'], contador: ['Leitura de contador'], plano_fert: ['Plano de fertilização'], tanque: ['Fertirrega'] }[T] || [];
      const vis = (o) => o.visivel !== 'Não' && o.ativo !== 'Não';
      const ops = [...new Set(OPS[T].concat(L('oper').filter((o) => vis(o) && TOP.includes(o.tipo || 'Operação geral')).map((o) => o.nome).sort((a, b) => String(a).localeCompare(String(b), 'pt'))).concat(edit.operacao && !OPS[T].includes(edit.operacao) ? [edit.operacao] : []))];
      const v = edit.operacao || OPS[T][0];
      return '<select name="operacao" required data-lista="oper" data-oper-tipo="' + esc(TOP[0] || '') + '">' + ops.map((o) => '<option' + (o === v ? ' selected' : '') + '>' + esc(o) + '</option>').join('') + (TOP.length ? '<option value="__novo__">' + (T === 'tarefa' ? '+ Criar nova tarefa…' : '+ Criar nova operação…') + '</option>' : '') + '</select>';
    })()));
    // preparação do tanque de fertirrega: depósito do sistema de rega e volume preparado (as fertirregas seguintes usam esta mistura)
    if (T === 'tanque' || T === 'rega') {
      const ds = window.AGDR && AGDR.depositosFert ? AGDR.depositosFert() : [], v0 = edit.deposito_fert || '';
      const so = T === 'rega' && (edit.operacao || OPS[T][0]) !== C.OP_TANQUE;
      h += '<div class="full grid2" id="tanquebox"' + (so ? ' hidden' : '') + ' style="display:' + (so ? 'none' : 'contents') + '">' + f('Depósito de fertirrega', ds.length ? '<select name="deposito_fert"><option value=""></option>' + ds.concat(v0 && !ds.some((x) => x.k === v0) ? [{ k: v0, nome: v0 }] : []).map((x) => '<option value="' + esc(x.k) + '"' + (x.k === v0 ? ' selected' : '') + '>' + esc(x.nome) + '</option>').join('') + '</select>' : inp('deposito_fert', 'text', 'placeholder="Nome do depósito"'))
        + f('Volume de solução preparado (L)', inp('volume_l', 'number', 'min="0" step="any"')) + '</div>';
    }
    h += '<div class="full"><div class="row" style="justify-content:space-between"><span class="mut" style="font-size:14px">Subparcelas</span><span class="chips">' + grupos.map((g) => '<button type="button" class="chip" data-act="grp" data-g="' + esc(g) + '">' + esc(g) + '</button>').join('') + '<button type="button" class="chip" data-act="grp" data-g="*">Todas</button></span></div><div class="subsel" id="subsel">' + subs.map((s) => '<label><input type="checkbox" value="' + esc(s.id) + '"' + (sel.has(s.id) ? ' checked' : '') + ' data-grupo="' + esc(s.grupo || '') + '">' + nomeUso('sub', s) + ' <span class="mut">' + fmt3.format(N(s.area_ha)) + ' ha</span></label>').join('') + '</div></div>';
    if (['operacao', 'tarefa', 'pulverizacao', 'fertilizacao', 'biologico', 'rega', 'plano_fert', 'tanque'].includes(T)) h += '<div class="full"><span class="mut" style="font-size:14px">Produtos (quantidade total gasta)</span><div class="lines" id="lprods"></div><button type="button" class="b s" data-act="add-ln" data-l="prods" style="margin-top:6px">+ Produto</button></div>';
    if (T === 'pulverizacao') h += f('Volume de calda (L)', inp('calda', 'number', 'step="any" min="0"')) + f('Alvo (praga ou doença)', inp('alvo')) + f('Temperatura (°C)', inp('temp', 'number', 'step="any"')) + f('Vento (km/h)', inp('vento', 'number', 'step="any" min="0"')) + f('Humidade (%)', inp('hum', 'number', 'step="any" min="0" max="100"'));
    if (T === 'fertilizacao' && edit.regadr) h += f('Litros de solução aplicados (L)' + (edit.regadr.litros_pendentes ? ' *' : ''), inp('litros_sol', 'number', 'step="any" min="0"' + (edit.regadr.litros_pendentes ? ' required' : '')));
    if (T === 'colheita') h += f('Fruta', '<input name="fruta" list="frutas" value="' + esc(edit.fruta || '') + '" required><datalist id="frutas">' + [...new Set(L('atv').map((x) => x.fruta).concat(L('venda').map((x) => x.fruta)).filter(Boolean))].map((x) => '<option value="' + esc(x) + '">').join('') + '</datalist>') + f('Quilos colhidos', inp('kg', 'number', 'step="any" min="0" required')) + f('Lote', inp('lote', 'text', 'placeholder="ex.: Pera (Rocha-2026)"')) + f('Embalagens', inp('embalagens')) + f('Brix (º)', inp('brix', 'number', 'step="any"')) + f('Desperdício (kg)', inp('desperdicio', 'number', 'step="any" min="0"'));
    if (T === 'rega') h += f('Setor de rega', '<select name="setor"><option value=""></option>' + usaveis('setor', edit.setor).map((x) => '<option value="' + esc(x.id) + '"' + (edit.setor === x.id ? ' selected' : '') + '>' + nomeUso('setor', x) + '</option>').join('') + '</select>') + f('Duração (horas:minutos)', (() => { const hh = N(edit.horas_rega); const t = hh ? String(Math.floor(hh)).padStart(2, '0') + ':' + String(Math.round((hh - Math.floor(hh)) * 60) % 60).padStart(2, '0') : ''; return '<input type="time" data-dur="horas_rega" value="' + t + '" aria-label="Duração da rega"><input type="hidden" data-num="1" name="horas_rega" value="' + esc(edit.horas_rega == null ? '' : edit.horas_rega) + '">'; })()) + f('Volume de água (m³) – vazio: horas × caudal do setor', inp('m3', 'number', 'step="any" min="0"')) + f('Leitura do contador (m³)', inp('contador', 'number', 'step="any" min="0"'));
    if (T === 'observacao') h += f('Estado fenológico', '<select name="estado"><option value=""></option>' + FENO.map((x) => '<option' + (edit.estado === x ? ' selected' : '') + '>' + esc(x) + '</option>').join('') + '</select>') + f('Praga ou doença', inp('praga')) + f('Nível (0 a 3)', '<select name="nivel">' + ['', '0 – ausente', '1 – baixo', '2 – médio', '3 – alto (tratar)'].map((x) => '<option' + (edit.nivel === x ? ' selected' : '') + '>' + x + '</option>').join('') + '</select>') + f('Capturas em armadilha', inp('capturas', 'number', 'min="0"'));
    if (T === 'analise') h += f('Laboratório', window.AGDR && AGDR.entSelect ? AGDR.entSelect('lab', edit.lab, 'Laboratório', '', true) : inp('lab')) + f('Resultados (pH, MO, N, P, K…)', '<textarea name="resultados">' + esc(edit.resultados || '') + '</textarea>', true);
    h += '<div class="full"><span class="mut" style="font-size:14px">Mão de obra</span><div class="lines" id="ltrab"></div><button type="button" class="b s" data-act="add-ln" data-l="trab" style="margin-top:6px">+ Adicionar novo</button></div>';
    h += '<div class="full"><span class="mut" style="font-size:14px">Equipamentos (trabalhador, máquina e alfaias)</span><div class="lines" id="lmaq"></div><button type="button" class="b s" data-act="add-ln" data-l="maq" style="margin-top:6px">+ Adicionar equipamento</button></div>';
    h += f('Serviço contratado (€)', inp('servico', 'number', 'step="any" min="0"')) + f('Notas', '<textarea name="notas">' + esc(edit.notas || '') + '</textarea>', true);
    h += (window.AGDR && AGDR.extraAtv ? AGDR.extraAtv(edit) : '');
    h += '<div class="full calc" id="calcbox"></div><div class="full" id="warnbox"></div></div><footer>' + (edit.id ? '<button type="button" class="b d" data-act="del-atv">Apagar</button>' : '') + '<button type="button" class="b" data-act="fechar">Cancelar</button><button type="submit" class="b p">Guardar</button></footer></form>';
    d.innerHTML = h;
    ['prods', 'trab', 'maq'].forEach((k) => (edit[k] || []).forEach((l) => addLn(k, l)));
    if (!(edit.trab || []).length && T !== 'analise' && T !== 'observacao' && edit.id == null) {}
    d.showModal();
    if (window.AGDR && AGDR.depoisAtv) { try { AGDR.depoisAtv(d, edit); } catch (e) { console.error(e); } }
    atualizaCalc();
    if (saiu && saiu.nomes.length) toast(C.foraTxt(saiu.nomes));
  }
  function addLn(k, l) {
    const box = $('#l' + k); if (!box) return;
    if (k === 'prods' && window.AGDR && AGDR.addProd) return AGDR.addProd(box, l, edit);
    if (k === 'trab' && window.AGDR && AGDR.addTrab) return AGDR.addTrab(box, l, edit);
    if (k === 'maq' && window.AGDR && AGDR.addMaq) return AGDR.addMaq(box, l, edit);
    const src = usaveis(k === 'prods' ? 'prod' : k, l && l[k === 'prods' ? 'p' : k === 'trab' ? 't' : 'm']);
    const key = k === 'prods' ? 'p' : k === 'trab' ? 't' : 'm', qk = k === 'prods' ? 'q' : 'h';
    const st = C.stock(S());
    const row = document.createElement('div'); row.className = 'ln'; row.dataset.k = k;
    row.innerHTML = '<select aria-label="Escolher">' + '<option value=""></option>' + src.sort((a, b) => String(a.nome || '').localeCompare(String(b.nome || ''))).map((o) => '<option value="' + esc(o.id) + '"' + (l && l[key] === o.id ? ' selected' : '') + '>' + esc(o.nome) + (k === 'prods' ? ' (' + fmt3.format(st[o.id] ? st[o.id].stock : 0) + ' ' + esc(o.unidade || '') + ')' : '') + '</option>').join('') + '</select><input type="number" step="any" min="0" aria-label="' + (k === 'prods' ? 'Quantidade' : 'Horas') + '" placeholder="' + (k === 'prods' ? 'Quantidade' : 'Horas') + '" value="' + esc(l ? l[qk] : '') + '"><button type="button" class="b s" data-act="rm-ln" aria-label="Remover">×</button>';
    box.appendChild(row);
  }
  function lerForm() {
    const fm = $('#fatv'); const o = { ...edit }; Object.keys(o).forEach((k) => { if (/^ltch-/.test(k)) delete o[k]; }); // os botões «Definições» e «Único» de cada linha não são campos do registo
    fm.querySelectorAll('[name]:not([name^="ltch-"])').forEach((e) => { o[e.name] = e.type === 'number' || e.dataset.num ? (e.value === '' ? '' : Number(e.value)) : e.value; });
    o.subs = [...fm.querySelectorAll('#subsel input:checked')].map((e) => e.value);
    ['prods', 'trab', 'maq'].forEach((k) => { const key = k === 'prods' ? 'p' : k === 'trab' ? 't' : 'm', qk = k === 'prods' ? 'q' : 'h'; o[k] = [...fm.querySelectorAll('.ln[data-k="' + k + '"]')].flatMap((r) => (r.classList.contains('lm') && window.AGDR && AGDR.lerMaq ? AGDR.lerMaq(r) : r.classList.contains('lt') && window.AGDR && AGDR.lerTrab ? AGDR.lerTrab(r) : r.classList.contains('lp') && window.AGDR && AGDR.lerProd ? AGDR.lerProd(r) : { [key]: r.children[0].value, [qk]: Number(r.children[1].value) || 0 })).filter((x) => x[key]); });
    return o;
  }
  function atualizaCalc() {
    const fm = $('#fatv'); if (!fm) return;
    const o = lerForm(), Sx = S(), ix = C.index(Sx), st = C.stock(Sx), c = cfg();
    if (o.serv_json) try { o.serv = JSON.parse(o.serv_json); } catch (e) { /* fica o que estava gravado */ } // taxa de IVA de cada serviço, como está escrita
    const k = C.custoAtv(o, ix, st, c), area = N(o.area_trab) > 0 ? N(o.area_trab) : C.areaSubs(o.subs, ix);
    // resumo do custo: uma caixa por parcela do custo, o total e o custo por hectare
    const cx = (l, v, s, cl) => '<div class="rc-i' + (cl ? ' ' + cl : '') + '"><span>' + l + '</span><b>' + v + '</b>' + (s ? '<small>' + s + '</small>' : '') + '</div>';
    let txt = '<div class="rc-t">Resumo do custo deste registo</div><div class="rc">' + cx('Produtos', vI(k.pr, k.pr_iva), 'preço da última compra') + cx('Mão de obra', vI(k.mo, k.mo_iva)) + cx('Equipamentos', vI(k.eq, k.eq_iva)) + cx('Serviços', vI(k.sv, k.sv_iva)) + cx('Total', vI(k.total, k.total_iva), area > 0 ? eur2(vN(k.total, k.total_iva) / area) + '/ha · ' + fmt3.format(area) + ' ha' : fmt3.format(area) + ' ha', 'tot') + '</div>';
    const w = [];
    (o.prods || []).forEach((l) => { const p = ix.prod[l.p]; if (!p) return; const dose = area > 0 ? l.q / area : 0, isD = C.isSubs(p, o.subs, ix), dMx = C.limSubs(p, o.subs, ix, 'ha'); txt += '<br>' + esc(p.nome) + ': ' + fmt3.format(dose) + ' ' + esc(p.unidade || '') + '/ha' + (o.calda && area ? ' · calda ' + fmt0.format(o.calda / area) + ' L/ha' : '') + (isD ? ' · IS ' + isD + (Number(isD) === 1 ? ' dia' : ' dias') + ' (colher a partir de ' + dataPt(C.addDays(o.data || hoje(), isD)) + ')' : ''); if (dMx && dose > dMx * 1.01) w.push('Dose de ' + p.nome + ' acima do máximo (' + dMx + ' ' + (p.unidade || '') + '/ha).'); const s = st[l.p]; const prev = edit.id ? ((L('atv').find((x) => x.id === edit.id) || {}).prods || []).filter((x) => x.p === l.p).reduce((t, x) => t + N(x.q), 0) : 0; if (s && s.stock + prev - l.q < -0.0001) w.push('Stock insuficiente de ' + p.nome + ': há ' + fmt3.format(s.stock + prev) + ' ' + (p.unidade || '') + '.'); });
    if (o.tipo === 'pulverizacao') { if (N(o.vento) > N(c.vento_max)) w.push('Vento acima de ' + c.vento_max + ' km/h: risco de deriva.'); if (N(o.temp) > N(c.temp_max)) w.push('Temperatura acima de ' + c.temp_max + ' °C.'); }
    if (o.tipo === 'colheita' && o.data) L('atv').filter((a) => (a.prods || []).length && a.data <= o.data && (a.subs || []).some((s) => o.subs.includes(s))).forEach((a) => (a.prods || []).forEach((l) => { const p = ix.prod[l.p], isD = p ? C.isSubs(p, (a.subs || []).filter((s) => o.subs.includes(s)), ix) : 0; if (isD && o.data < C.addDays(a.data, isD)) w.push('Dentro do intervalo de segurança de ' + p.nome + ' (aplicado a ' + dataPt(a.data) + '): só colher a partir de ' + dataPt(C.addDays(a.data, isD)) + '.'); }));
    if (o.tipo === 'contador') { const cb = $('#calcbox'); if (cb) cb.hidden = true; $('#warnbox').innerHTML = ''; return; }
    if (!o.subs.length && o.tipo !== 'analise' && o.tipo !== 'tarefa') w.push('Escolha pelo menos uma subparcela (sem subparcela, o custo fica nos custos gerais).');
    if (window.AG && AG.avisosAtv) { const ex = AG.avisosAtv(o, area); w.push(...ex.w); if (ex.txt) txt += ex.txt; }
    $('#calcbox').innerHTML = txt;
    $('#warnbox').innerHTML = w.length ? '<div class="warnbox">' + w.map(esc).join('<br>') + '</div>' : '';
  }

  // ---------- tarefas ----------
  // Marca uma tarefa como feita; se se repete, a seguinte fica logo marcada.
  const fechaTarefa = async (t, dia) => { await gravar('tarefa', { ...t, estado: 'feita', feita_em: dia }); if (N(t.recorrencia) > 0 && !C.soFora(S(), t)) await gravar('tarefa', { ...C.semFora(S(), 'tarefa', t).o, id: undefined, estado: 'aberta', feita_em: '', data: C.addDays(t.data || dia, N(t.recorrencia)) }); };
  // registar no caderno uma tarefa que estava por fazer marca-a como feita
  HOOK.gravou.push((col, id, apagado) => { if (col !== 'atv' || apagado) return; const a = ST.data.atv.get(id), t = a && a.tarefa_id && ST.data.tarefa.get(a.tarefa_id); if (t && t.estado !== 'feita') setTimeout(() => fechaTarefa(t, a.data_fim || a.data || hoje())); });
  RENDER.tarefas = () => {
    const tb = L('tarefa'), DT = ['parcela', 'sub', 'resp'], tf = window.AGF ? AGF.aplicar('tarefa', tb, DT) : tb;
    const ab = tf.filter((t) => t.estado !== 'feita').sort((a, b) => String(a.data).localeCompare(b.data));
    const fe = tf.filter((t) => t.estado === 'feita').sort((a, b) => String(b.feita_em || '').localeCompare(a.feita_em || '')).slice(0, 15);
    const Sx = S();
    const lin = (t) => '<tr><td class="d">' + esc(t.data ? dataPt(t.data) : '—') + '</td><td>' + esc(t.titulo) + (t.recorrencia ? ' <span class="tag">a cada ' + esc(t.recorrencia) + (Number(t.recorrencia) === 1 ? ' dia' : ' dias') + '</span>' : '') + (t.estado !== 'feita' && C.soFora(Sx, t) ? ' <span class="pill">Subparcela arquivada</span>' : '') + (t.notas ? '<div class="mut" style="font-size:13px">' + esc(t.notas) + '</div>' : '') + '</td><td>' + subsTags(t.subs) + '</td><td>' + esc(t.resp || '') + '</td><td class="n">' + (t.estado !== 'feita' ? '<button class="b s p" data-act="t-registar" data-id="' + esc(t.id) + '" title="Abre o registo com esta tarefa: horas, mão de obra, equipamentos e produtos">Registar</button> <button class="b s" data-act="t-feita" data-id="' + esc(t.id) + '" title="Marca como feita sem registar horas nem custos">Feita</button> ' : '') + '<button class="b s" data-act="edit" data-col="tarefa" data-id="' + esc(t.id) + '">Editar</button></td></tr>';
    const th = '<thead><tr><th>Data</th><th>Tarefa</th><th>Onde</th><th>Responsável</th><th></th></tr></thead>';
    const rg = L('atv').filter((a) => a.tipo === 'tarefa').sort((a, b) => String(b.data + (b.hora_ini || '')).localeCompare(String(a.data + (a.hora_ini || '')))), rgH = rg.length ? '<div class="card"><div class="row" style="justify-content:space-between;align-items:baseline;gap:8px"><h2>Tarefas registadas</h2>' + (rg.length > 10 ? '<button class="b s" data-act="t-todas">Ver as ' + rg.length + '</button>' : '') + '</div>' + atvTabela(rg.slice(0, 10), false, true) + '</div>' : '';
    return { t: 'Tarefas', s: ab.length + (ab.length === 1 ? ' aberta' : ' abertas') + ' · as recorrentes reaparecem sozinhas quando as marca como feitas', ctl: '<button class="b" data-act="new" data-col="tarefa" title="Marcar um trabalho para fazer">+ Tarefa por fazer</button> <button class="b p" data-act="new-atv" data-tipo="tarefa" title="Registar um trabalho feito, com horas, pessoas e equipamentos">+ Registar tarefa</button>',
      h: '<div class="card">' + (window.AGF ? AGF.barra('tarefa', tb, DT, { ph: 'Procurar tarefa, notas…' }) : '') + (ab.length ? '<div class="scroll"><table class="stack">' + th + '<tbody>' + ab.map(lin).join('') + '</tbody></table></div>' : vazio('Sem tarefas abertas', 'Crie tarefas aqui ou a partir dos alertas (por exemplo, comprar um produto em falta ou fazer a manutenção de uma máquina).')) + '</div>' + rgH + (fe.length ? '<div class="card"><h2>Feitas recentemente</h2><div class="scroll"><table class="stack">' + th + '<tbody>' + fe.map(lin).join('') + '</tbody></table></div></div>' : '') };
  };

  RENDER.alertas = (c, h, al) => {
    const grupos = {}; al.slice().sort((x, y) => (alAtivo(x) ? 0 : 1) - (alAtivo(y) ? 0 : 1)).forEach((a) => (grupos[a.a] = grupos[a.a] || []).push(a));
    const nAt = al.filter(alAtivo).length;
    return { t: 'Alertas', s: nAt + ' alertas por tratar' + (al.length > nAt ? ' · ' + (al.length - nAt) + ' lidos, resolvidos ou suspensos (continuam na lista)' : '') + ' · gerados automaticamente a partir dos registos', h: al.length ? Object.entries(grupos).sort((x, y) => (x[1].some(alAtivo) ? 0 : 1) - (y[1].some(alAtivo) ? 0 : 1)).map(([g, xs]) => '<section class="card"><h2>' + esc(g) + ' <span class="mut" style="font-size:14px;font-weight:400">(' + xs.filter(alAtivo).length + (xs.some((a) => !alAtivo(a)) ? ' de ' + xs.length : '') + ')</span></h2><div data-pag-lista>' + xs.map(alHtml).join('') + '</div></section>').join('') : vazio('Tudo em ordem', 'Os alertas aparecem aqui quando um registo o justifica: intervalos de segurança, stock, validades, manutenções, tarefas em atraso, geada ou vendas sem valor.') };
  };

  // ---------- clima e tratamentos ----------
  RENDER.clima = (c, h) => {
    const m = meteo(), jan = C.janelas(m, c).filter((d) => d.data >= h);
    const ix = C.index(S()), y = campanhaAtual();
    const ativos = []; L('atv').filter((a) => (a.prods || []).length).forEach((a) => (a.prods || []).forEach((l) => { const p = ix.prod[l.p]; const isD = p ? C.isSubs(p, a.subs, ix) : 0; if (isD) { const fim = C.addDays(a.data, isD); if (fim >= h && a.data <= h) ativos.push({ a, p, fim }); } }));
    const sa = {}; L('atv').filter((a) => C.inCamp(a.data, y, c)).forEach((a) => (a.prods || []).forEach((l) => { const p = ix.prod[l.p]; if (!p || !p.substancia) return; C.pesos(a.subs, ix).forEach(([s, w]) => { const k = s + '|' + p.substancia; sa[k] = sa[k] || { s, sub: p.substancia, q: 0, n: 0, u: p.unidade || '' }; sa[k].q += N(l.q) * w; sa[k].n++; }); }));
    const gd = jan.reduce((t, d) => t + d.gd, 0);
    const rega = C.rega(S(), m, h);
    return {
      t: 'Clima e tratamentos', s: (String(c.localidade || '').trim() ? 'Previsão para ' + c.localidade : 'Previsão do tempo') + (m && m.obtido ? ' · atualizada a ' + dataHora(m.obtido) : ''),
      ctl: '<button class="b p" data-act="meteo">Atualizar previsão</button>' + (CLAUDE ? ' <button class="b" data-act="avisos">Avisos agrícolas da região</button>' : ''),
      h: (m && (m.frio || m.gd) ? '<div class="kpis">' + (m.frio ? kpi('Horas de frio', fmt0.format(m.frio.horas) + ' h', 'abaixo de 7,2 °C desde ' + esc(dataPt(m.frio.desde))) : '') + (m.gd ? kpi('Graus-dia', fmt0.format(m.gd.valor), 'base 10 °C desde ' + esc(dataPt(m.gd.desde))) : '') + kpi('Evapotranspiração prevista', fmt1.format(jan.reduce((t, d) => t + N(d.et0), 0)) + ' mm', 'próximos 7 dias') + kpi('Chuva prevista', fmt1.format(jan.reduce((t, d) => t + N(d.chuva_mm), 0)) + ' mm', 'próximos 7 dias') + '</div>' : '')
        + '<section class="card"><h2>Janelas de pulverização</h2><p class="mut">Bom para pulverização quando não chove, o vento máximo fica abaixo de ' + c.vento_max + ' km/h e a máxima abaixo de ' + c.temp_max + ' °C.' + (jan.length ? ' Graus-dia (base 10 °C) previstos: ' + fmt0.format(gd) + '.' : '') + '</p>' + (jan.length ? wxHtml(jan) : vazio('Sem previsão', String(c.localidade || '').trim() || (N(c.lat) && N(c.lon)) ? 'Carregue em «Atualizar previsão». A previsão vem do serviço Open-Meteo para a localidade das definições.' : 'Indique a localidade ou as coordenadas em Unidade de produção › Editar os dados da unidade.')) + (m && m.fonte ? '<p class="mut" style="font-size:13px">Fonte: ' + (String(m.fonte).startsWith('https://') ? '<a href="' + esc(m.fonte) + '">' + esc(m.fonte) + '</a>' : esc(m.fonte)) + (m.local ? ' · ' + esc(m.local) : '') + '</p>' : '') + '<div id="avisosbox"></div></section>'
        + (jan.length && rega.length ? '<section class="card"><h2>Necessidade de rega nos próximos 7 dias</h2><p class="mut" style="margin-top:0">Evapotranspiração de referência × Kc da cultura na fase em que está, menos 80 % da chuva prevista. Kc (coeficiente cultural) diz quanta água a cultura gasta em comparação com uma relva de referência: Kc 1 = o mesmo, Kc 0,5 = metade. Muda ao longo do ano (FAO-56, Quadro 12): nas fruteiras de folha caduca e na vinha, em repouso vegetativo (15 de novembro a fevereiro), a necessidade é nula. Valor indicativo: pode ajustar o Kc em cada subparcela.</p>' + (rega.every((x) => !x.mm) ? '<p style="margin:0 0 10px;padding:10px 12px;border-radius:8px;background:#ebf8ef;border-left:4px solid var(--g)"><b>Sem necessidade de rega nos próximos 7 dias</b> ' + (rega.some((x) => x.fase === 'repouso vegetativo') ? '· as culturas de folha caduca estão em repouso vegetativo.' : '· a chuva prevista cobre a evapotranspiração.') + '</p>' : '') + '<div class="scroll"><table class="stack"><thead><tr><th>Subparcela</th><th>Fase</th><th class="n">Kc</th><th class="n">mm</th><th class="n">m³</th></tr></thead><tbody>' + rega.map((x) => '<tr><td>' + esc(x.nome) + '</td><td class="mut">' + esc(x.fase || '—') + '</td><td class="n">' + fmt2.format(x.kc) + '</td><td class="n">' + fmt1.format(x.mm) + '</td><td class="n">' + fmt0.format(x.m3) + '</td></tr>').join('') + '</tbody></table></div></section>' : '')
        + '<section class="card"><h2>Intervalos de segurança a decorrer</h2>' + (ativos.length ? '<div class="scroll"><table class="stack"><thead><tr><th>Produto</th><th>Aplicado</th><th>Subparcelas</th><th>Colher a partir de</th></tr></thead><tbody>' + ativos.sort((a, b) => String(a.fim || '').localeCompare(String(b.fim || ''))).map((x) => '<tr><td>' + esc(x.p.nome) + '</td><td>' + esc(dataPt(x.a.data)) + '</td><td>' + subsTags(x.a.subs) + '</td><td><b>' + esc(dataPt(x.fim)) + '</b></td></tr>').join('') + '</tbody></table></div>' : '<p class="mut">Nenhum. Indique os dias de intervalo de segurança de cada produto em «Stock de produtos» para os ver aqui.</p>') + '</section>'
        + '<section class="card"><h2>Substâncias ativas aplicadas ' + C.label(y) + '</h2>' + (Object.keys(sa).length ? '<div class="scroll"><table class="stack"><thead><tr><th>Subparcela</th><th>Substância ativa</th><th class="n">Aplicações</th><th class="n">Produto aplicado</th></tr></thead><tbody>' + Object.values(sa).sort((a, b) => String(subNome(a.s)).localeCompare(String(subNome(b.s)))).map((x) => '<tr><td>' + esc(subNome(x.s)) + '</td><td>' + esc(x.sub) + '</td><td class="n">' + x.n + '</td><td class="n">' + fmt2.format(x.q) + ' ' + esc(x.u) + '</td></tr>').join('') + '</tbody></table></div>' : '<p class="mut">Indique a substância ativa dos produtos para acompanhar as quantidades por subparcela.</p>') + '</section>',
    };
  };

  // ---------- rentabilidade ----------
  RENDER.rentabilidade = (c) => {
    const y = campanhaAtual(), r = C.rentabVer(S(), y, c), V = (x, k, f) => { const g = typeof k === 'function' ? k : (o) => o[k]; return vI(g(x.s || x), g(x), f); }, recT = (x) => x.receita + x.outras;
    const rows = r.rows.filter((x) => x.receita || x.despesa);
    const keys = [['pr', 'Produtos'], ['mo', 'Mão de obra'], ['eq', 'Equipamentos'], ['sv', 'Serviços'], ['inf', 'Infraestrutura'], ['out', 'Outros'], ['am', 'Amortizações'], ['rep', 'Custos gerais repartidos']];
    const maxD = Math.max(1, ...rows.map((x) => x.despesa));
    const opt = (k, v, t) => '<option value="' + v + '"' + (c[k] === v ? ' selected' : '') + '>' + t + '</option>';
    return {
      t: 'Custos e rentabilidade', s: C.titulo(y) + ' · receita das vendas atribuída às subparcelas pelas colheitas', ctl: campSelect(),
      h: '<div class="kpis">' + kpi('Receita', V(r, 'receitaTotal', eur), r.outrasTotal ? 'vendas ' + eur(r.receitaVendas) + ' + outras ' + eur(r.outrasTotal) : 'vendas de fruta') + kpi('Despesa total', V(r, 'despesaTotal', eur), 'inclui ' + eur(r.geralTot) + ' de custos gerais') + kpi('Resultado', V(r, 'resultado', eurS), 'margem ' + fmt1.format(r.margem * 100) + ' %', cls(r.resultado)) + kpi('Por hectare', V(r, 'res_ha', (v) => eurS(v) + '/ha'), fmt2.format(r.area) + ' ha', cls(r.res_ha)) + kpi('Vendas sem colheita', eurS(r.semColheita), 'diferença entre vendas e colheitas valorizadas') + '</div>'
        + (C.semVendaTxt(r) ? '<div class="card" role="status"><b>Colheitas sem receita.</b> ' + esc(C.semVendaTxt(r)) + ' <a href="#vendas">Ver as vendas</a></div>' : '')
        + '<div class="card row"><label class="mut" for="reparticao" style="font-size:14px">Custos gerais e amortizações sem subparcela</label><select id="reparticao" style="max-width:300px">' + opt('reparticao', 'nao', 'Mostrar à parte') + opt('reparticao', 'area', 'Repartir por área') + opt('reparticao', 'plantas', 'Repartir por nº de plantas') + '</select><label class="mut" for="invest_modo" style="font-size:14px">Investimentos</label><select id="invest_modo" style="max-width:300px">' + opt('invest_modo', 'amortizar', 'Amortizar pela vida útil') + opt('invest_modo', 'total', 'Todo no ano da compra') + '</select></div>'
        + '<div class="grid2"><section class="card"><h2>Lucro ou prejuízo por hectare, por subparcela</h2>' + barrasDiv(rows.slice().sort((a, b) => b.res_ha - a.res_ha), (x) => x.res_ha, (v) => eurS(v) + '/ha', (x) => x.nome) + '</section>'
        + '<section class="card"><h2>Lucro ou prejuízo por subparcela</h2>' + barrasDiv(rows.slice().sort((a, b) => b.resultado - a.resultado), (x) => x.resultado, eurS, (x) => x.nome) + '</section></div>'
        + '<section class="card"><h2>Por cultura</h2>' + barrasDiv(r.culturas.filter((x) => x.receita || x.despesa), (x) => x.res_ha, (v) => eurS(v) + '/ha', (x) => x.cultura) + '<div class="scroll" style="margin-top:14px"><table class="stack"><thead><tr><th>Cultura</th><th class="n">Área (ha)</th><th class="n">Colhido (kg)</th><th class="n">Receita</th><th class="n">Despesa</th><th class="n">Resultado</th><th class="n">€/ha</th><th class="n">Custo €/kg</th></tr></thead><tbody>' + r.culturas.map((g) => '<tr><td>' + (window.AGDR && AGDR.FRUTO ? '<span class="fr-i">' + AGDR.FRUTO(g.cultura, 22) + '</span>' : '') + esc(g.cultura) + '</td><td class="n">' + fmt3.format(g.area) + '</td><td class="n">' + fmt0.format(g.kg) + '</td><td class="n">' + V(g, recT, eur) + '</td><td class="n">' + V(g, 'despesa', eur) + '</td><td class="n ' + cls(g.resultado) + '">' + V(g, 'resultado', eurS) + '</td><td class="n ' + cls(g.res_ha) + '">' + eurS(g.res_ha) + '</td><td class="n">' + (g.kg ? fmt3.format(g.custo_kg) : '—') + '</td></tr>').join('') + '</tbody></table></div></section>'
        + '<section class="card"><h2>Despesa por subparcela</h2><div class="legend">' + keys.map(([k, t], i) => '<span style="--c:' + COR[i] + '">' + t + '</span>').join('') + '</div><div class="bars">' + rows.slice().sort((a, b) => b.despesa - a.despesa).map((x) => '<div class="bar"><span class="nm">' + esc(x.nome) + '</span><div class="row" style="gap:8px;flex-wrap:nowrap"><div class="stk" style="width:' + (x.despesa / maxD * 80) + '%">' + keys.map(([k, t], i) => (x[k] > 0 ? '<i style="background:' + COR[i] + ';width:' + (x[k] / x.despesa * 100) + '%" title="' + esc(t + ': ' + eur(x[k])) + '"></i>' : '')).join('') + '</div><span style="font-size:13px;white-space:nowrap">' + V(x, 'despesa', eur) + '</span></div></div>').join('') + '</div></section>'
        + '<section class="card"><h2>Detalhe por subparcela</h2><div class="scroll"><table class="stack"><thead><tr><th>Subparcela</th><th>Cultura</th><th class="n">Área</th><th class="n">kg/ha</th><th class="n">Receita</th><th class="n">Despesa</th><th class="n">Resultado</th><th class="n">€/ha</th><th class="n">Custo €/kg</th><th class="n">Venda €/kg</th></tr></thead><tbody>' + r.rows.slice().sort((a, b) => b.resultado - a.resultado).map((x) => '<tr><td>' + esc(x.nome) + '</td><td>' + (window.AGDR && AGDR.FRUTO ? '<span class="fr-i">' + AGDR.FRUTO(x.cultura + ' ' + (x.variedade || ''), 22) + '</span>' : '') + esc(x.cultura) + '</td><td class="n">' + fmt3.format(x.area) + '</td><td class="n">' + fmt0.format(x.kg_ha) + '</td><td class="n">' + V(x, recT, eur) + '</td><td class="n">' + V(x, 'despesa', eur) + '</td><td class="n ' + cls(x.resultado) + '">' + V(x, 'resultado', eurS) + '</td><td class="n ' + cls(x.res_ha) + '">' + eurS(x.res_ha) + '</td><td class="n">' + (x.kg ? fmt3.format(x.custo_kg) : '—') + '</td><td class="n">' + (x.kg ? fmt3.format(x.rec_kg) : '—') + '</td></tr>').join('') + '</tbody></table></div><p class="mut" style="font-size:13px">O custo por kg é o preço mínimo de venda para não perder dinheiro nessa subparcela.</p></section>'
        + (r.prev_rec ? '<section class="card"><h2>Previsto e real</h2><p class="mut" style="margin-top:0">Com a produção e o preço previstos de cada subparcela (em «Subparcelas»). Previsto por ano: ' + fmt0.format(r.prev_kg / r.prev_anos) + ' kg e ' + eur(r.prev_rec / r.prev_anos) + '.' + (r.prev_anos > 1 ? ' Estas datas têm colheitas de ' + r.prev_anos + ' anos: a tabela compara com o previsto para os ' + r.prev_anos + ' anos.' : '') + '</p><div class="scroll"><table class="stack"><thead><tr><th>Subparcela</th><th class="n">kg previstos</th><th class="n">kg reais</th><th class="n">% da produção</th><th class="n">Receita prevista</th><th class="n">Receita real</th><th class="n">Diferença</th></tr></thead><tbody>' + r.rows.filter((x) => x.prev_kg).map((x) => '<tr><td>' + esc(x.nome) + '</td><td class="n">' + fmt0.format(x.prev_kg) + '</td><td class="n">' + fmt0.format(x.kg) + '</td><td class="n">' + fmt0.format(x.kg / x.prev_kg * 100) + ' %</td><td class="n">' + eur(x.prev_rec) + '</td><td class="n">' + eur(x.receita) + '</td><td class="n ' + cls(x.receita - x.prev_rec) + '">' + eurS(x.receita - x.prev_rec) + '</td></tr>').join('') + '</tbody></table></div></section>' : '')
        + (r.modo === 'nao' && r.geralTot ? '<section class="card"><h2>Custos gerais sem subparcela: ' + eur(r.geralTot) + '</h2><div class="kpis">' + keys.slice(0, 7).filter(([k]) => r.geral[k]).map(([k, t]) => kpi(t, eur(r.geral[k]))).join('') + '</div></section>' : ''),
    };
  };

  // ---------- listas genéricas ----------
  // valor sem taxa de IVA gravada: a conta usa a das Definições até alguém a indicar
  const ivaPill = (o) => (N(o.valor) > 0 && C.vazio(o.iva) && !(N(o.valor_iva) > 0) ? ' <span class="pill warn" title="Este registo não tem a taxa de IVA gravada: a conta usa a das Definições. Abra-o, indique a taxa e guarde.">IVA por indicar</span>' : '');
  const IVA_REG = ['compra', 'venda', 'receita', 'custo', 'inv', 'fixo']; // registos com valor e taxa de IVA indicada por quem regista
  const SCH = {
    sub: { t: 'Subparcela', f: [['nome', 'Nome', 'text', 1], ['parcela', 'Parcela'], ['cultura', 'Cultura (para agrupar)', 'text', 1], ['variedade', 'Variedade'], ['grupo', 'Grupo (zona homogénea)'], ['area_ha', 'Área (ha)', 'number', 1], ['plantas', 'Nº de plantas', 'number'], ['ano', 'Ano de plantação', 'number'], ['compasso', 'Compasso (m)'], ['setor', 'Setor de rega', 'ref:setor'], ['cultura_sifito', 'Cultura no SIFITO (para verificar os produtos autorizados)', 'list:sifito-culturas'], ['parcelario', 'N.º de parcelário (IFAP)'], ['kc', 'Kc em plena atividade (rega; vazio = FAO-56)', 'number'], ['prev_kg_ha', 'Produção prevista (kg/ha)', 'number'], ['prev_preco', 'Preço previsto sem IVA (€/kg)', 'number'], ['notas', 'Notas', 'textarea']] },
    prod: { t: 'Produto', f: [['nome', 'Nome comercial', 'text', 1], ['tipo', 'Tipo', ['Fitossanitário', 'Fertilizante', 'Combustível', 'Embalagem', 'Semente/planta', 'Outro']], ['unidade', 'Unidade', ['L', 'kg', 'g', 'mL', 'un']], ['substancia', 'Substância ativa'], ['num_aut', 'N.º de autorização de venda'], ['titular', 'Titular / fabricante'], ['formulacao', 'Formulação e teor'], ['func', 'Função (inseticida, fungicida…)'], ['validade_aut', 'Autorização: utilizar até', 'date'], ['is_dias', 'Intervalo de segurança (dias)', 'number'], ['dose_max_ha', 'Dose máxima por ha', 'number'], ['max_apl', 'Máx. aplicações por ciclo cultural', 'number'], ['n', 'N (%)', 'number'], ['p2o5', 'P₂O₅ (%)', 'number'], ['k2o', 'K₂O (%)', 'number'], ['stock_inicial', 'Stock inicial', 'number'], ['preco_ref', 'Preço de referência por unidade sem IVA (€)', 'number'], ['stock_min', 'Stock mínimo', 'number'], ['notas', 'Notas', 'textarea']] },
    compra: { t: 'Compra', f: [['data', 'Data', 'date', 1], ['prod', 'Produto', 'ref:prod', 1], ['q', 'Quantidade', 'number', 1], ['valor', 'Valor total sem IVA (€)', 'number', 1], ['iva', 'Taxa de IVA (%) – 0 se não tiver IVA', 'number'], ['fornecedor', 'Fornecedor', { l: 'ent', func: 'Fornecedor', novo: '+ Criar nova entidade…' }], ['doc', 'Documento'], ['lote', 'Lote'], ['validade', 'Validade', 'date'], ['pago', 'Pago', ['Sim', 'Não']]] },
    venda: { t: 'Venda', f: [['data', 'Data', 'date', 1], ['doc', 'Documento'], ['cliente', 'Cliente', { l: 'ent', func: 'Cliente', novo: '+ Criar nova entidade…' }], ['fruta', 'Fruta', 'text', 1], ['kg', 'Quilos', 'number', 1], ['valor', 'Valor (€, sem IVA) – vazio se ainda não souber', 'number'], ['iva', 'Taxa de IVA (%) – 0 se não tiver IVA', 'number'], ['emb_tipo', 'Embalagens que foram com a fruta', { l: 'emb_tipo', get o() { return C.embTipos(S()); }, novo: '+ Criar novo tipo de embalagem…', txt: 'Nome do novo tipo de embalagem' }], ['emb_n', 'N.º de embalagens entregues', 'number'], ['lote', 'Lote (liga a colheitas)'], ['sub', 'Subparcela (opcional)', 'ref:sub'], ['pago', 'Recebido', ['Sim', 'Não']], ['notas', 'Notas', 'textarea']] },
    acerto: { t: 'Acerto de colheita', f: [['ano', 'Ano da colheita', 'number', 1], ['fruta', 'Fruta', { l: 'fruta', get o() { return [...new Set(L('atv').filter((a) => a.tipo === 'colheita').map((a) => a.fruta).concat(L('venda').map((v) => v.fruta)).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pt')); }, novo: '+ Criar nova fruta…', txt: 'Nome da fruta' }, 1], ['sentido', 'O que acerta', 'acsentido'], ['kg', 'Quilos', 'number', 1], ['motivo', 'Motivo', { l: 'acerto_motivo', get o() { return [...new Set(Object.values(C.ACERTO_MOTIVOS || {}).flat())]; }, novo: '+ Criar novo motivo…', txt: 'Novo motivo' }, 1], ['notas', 'Notas', 'textarea']] },
    receita: { t: 'Outra receita', f: [['data', 'Data', 'date', 1], ['desc', 'Descrição', 'text', 1], ['tipo', 'Tipo', ['Subsídio', 'Serviço prestado', 'Venda de material', 'Indemnização de seguro', 'Outro']], ['valor', 'Valor sem IVA (€)', 'number', 1], ['iva', 'Taxa de IVA (%) – 0 se não tiver IVA', 'number'], ['subs', 'Subparcelas (vazio = geral)', 'subs'], ['pago', 'Recebido', ['Sim', 'Não']]] },
    custo: { t: 'Custo', f: [['data', 'Data', 'date', 1], ['desc', 'Descrição', 'text', 1], ['cat', 'Categoria', C.CATS.slice(0, 6)], ['valor', 'Valor sem IVA (€)', 'number', 1], ['iva', 'Taxa de IVA (%) – 0 se não tiver IVA', 'number'], ['subs', 'Subparcelas (vazio = custo geral)', 'subs'], ['fornecedor', 'Fornecedor', { l: 'ent', func: 'Fornecedor', novo: '+ Criar nova entidade…' }], ['pago', 'Pago', ['Sim', 'Não']]] },
    inv: { t: 'Investimento', f: [['data', 'Data de compra', 'date', 1], ['desc', 'Descrição', 'text', 1], ['cat', 'Tipo', ['Equipamento', 'Infraestrutura', 'Plantação', 'Rega', 'Outro']], ['valor', 'Valor sem IVA (€)', 'number', 1], ['iva', 'Taxa de IVA (%) – 0 se não tiver IVA', 'number'], ['vida', 'Vida útil (anos)', 'number', 1], ['residual', 'Valor residual sem IVA (€)', 'number'], ['subs', 'Subparcelas (vazio = geral)', 'subs']] },
    trab: { t: 'Trabalhador', f: [['nome', 'Nome', 'text', 1], ['funcao', 'Função'], ['custo_hora', 'Custo por hora sem IVA (€)', 'number'], ['tipo', 'Vínculo', ['Próprio', 'Familiar', 'Temporário', 'Prestador']], ['email', 'E-mail (recebe as recomendações atribuídas)', 'email'], ['telefone', 'Telefone', 'tel'], ['num_aplicador', 'N.º de aplicador de produtos fitofarmacêuticos'], ['aplicador_validade', 'Validade da habilitação de aplicador', 'date'], ['ativo', 'Ativo', ['Sim', 'Não']]] },
    contador: { t: 'Contador de rega', f: [['nome', 'Nome', 'text', 1], ['codigo', 'Código do contador', 'text'], ['data_inst', 'Data de instalação', 'date'], ['setores', 'Setores de rega', 'setores'], ['unidade', 'Unidade', ['m³', 'L']], ['visivel', 'Visível', ['Sim', 'Não']], ['notas', 'Notas', 'textarea']] },
    setor: { t: 'Setor de rega', f: [['nome', 'Nome', 'text', 1], ['subs', 'Subparcelas regadas', 'subs'], ['sistema', 'Sistema', ['Gota a gota', 'Microaspersão', 'Aspersão', 'Pivô', 'Gravidade', 'Outro']], ['emissores', 'N.º de emissores', 'number'], ['debito_lh', 'Débito por emissor (L/h)', 'number'], ['caudal_m3h', 'Caudal do setor (m³/h) – vazio: emissores × débito', 'number'], ['contador', 'Código do contador'], ['origem', 'Origem da água', ['Furo', 'Poço', 'Barragem', 'Rede pública', 'Associação de regantes', 'Outra']], ['notas', 'Notas', 'textarea']] },
    ent: { t: 'Entidade', f: [['nome', 'Nome', 'text', 1], ['funcoes', 'Funções (pode ter várias)', 'funcoes'], ['nif', 'NIF'], ['contacto', 'Pessoa de contacto'], ['telefone', 'Telefone', 'tel'], ['email', 'E-mail', 'email'], ['morada', 'Morada'], ['notas', 'Notas', 'textarea']] },
    maq: { t: 'Máquina ou alfaia', f: [['nome', 'Nome', 'text', 1], ['tipo', 'Tipo', ['Trator', 'Pulverizador', 'Alfaia', 'Veículo', 'Outro']], ['custo_hora', 'Custo por hora sem IVA (€)', 'number'], ['horas_base', 'Horas no contador ao registar', 'number'], ['manut_cada_h', 'Manutenção a cada (h)', 'number'], ['ultima_manut_h', 'Última manutenção às (h)', 'number'], ['notas', 'Notas', 'textarea']] },
    tarefa: { t: 'Tarefa', f: [['titulo', 'Tarefa', 'text', 1], ['data', 'Data', 'date'], ['subs', 'Subparcelas', 'subs'], ['resp', 'Responsável'], ['recorrencia', 'Repetir a cada (dias)', 'number'], ['notas', 'Notas', 'textarea']] },
  };
  // Áreas, horas, quilos e preços não podem ser negativos. Um registo antigo que já esteja fora do limite continua a poder ser guardado.
  const LIM_NUM = { lat: [-90, 90], lon: [-180, 180], ano: [1900, 2100], horas_dia: [0, 24], pausa_min: [0, 1440], eficiencia: [0, 100] };
  const limNum = (col, k, v) => { if (col === 'regra') return ''; const [a, b] = LIM_NUM[k] || [0, null], n = v === '' ? null : Number(v); if (n != null && (n < a || (b != null && n > b))) return ''; return ' min="' + a + '"' + (b != null ? ' max="' + b + '"' : ''); };
  // Datas que não podem estar trocadas: a do fim nunca é anterior à do início.
  const PAR_DATA = [['data', 'data_fim', 'A data do fim é anterior à do início.'], ['aluguer_inicio', 'aluguer_fim', 'O fim do aluguer é anterior ao início.'], ['data_inst', 'data_remocao', 'A data de remoção é anterior à de instalação.'], ['data_plant', 'data_remocao', 'A data de remoção é anterior à de plantação.'], ['data', 'data_venc', 'O vencimento é anterior à data do documento.'], ['inicio', 'fim', 'A última data é anterior à primeira.']];
  const datasTrocadas = (o, velho) => { const p = PAR_DATA.find(([a, b]) => /^\d{4}-/.test(o[a] || '') && /^\d{4}-/.test(o[b] || '') && o[b] < o[a] && !(velho && velho[a] === o[a] && velho[b] === o[b])); return p ? { campo: p[1], msg: p[2] } : null; };
  const recusaDatas = (f, o, col) => { const t = datasTrocadas(o, o.id && ST.data[col] ? ST.data[col].get(o.id) : null); if (!t) return false; const x = f.querySelector('[name="' + t.campo + '"]'); mostraCampo(x); if (x) x.focus(); toast(t.msg + ' Corrija e guarde outra vez.'); return true; };
  // Um campo por corrigir pode estar noutro separador da janela: sem isto, o botão «Guardar» não fazia nada nem dizia porquê.
  const mostraCampo = (e) => { if (!e || e.offsetParent !== null) return false; const p = e.closest('.aba-p'), f = e.closest('form'); if (p && p.hidden && f) { const b = f.querySelector('.abas [data-aba="' + p.dataset.aba + '"]'); if (b) b.click(); } for (let d = e.closest('details'); d; d = d.parentElement && d.parentElement.closest('details')) d.open = true; return true; };
  // o que falta corrigir, na língua do AgroDR (a mensagem do navegador vem na língua do navegador)
  const porCorrigir = (e) => { const v = e.validity || {}; return v.customError ? e.validationMessage : v.valueMissing ? 'preencha este campo.' : v.rangeUnderflow ? 'o valor mínimo é ' + e.min + '.' : v.rangeOverflow ? 'o valor máximo é ' + e.max + '.' : v.badInput ? 'escreva um número.' : v.typeMismatch && e.type === 'email' ? 'escreva um endereço de e-mail completo.' : e.validationMessage; };
  let invalidoVisto = 0;
  document.addEventListener('invalid', (ev) => {
    const e = ev.target, f = e.form; if (!f || Date.now() - invalidoVisto < 60 || e.offsetParent !== null) return; invalidoVisto = Date.now();
    if (f.querySelector(':invalid') !== e && [...f.querySelectorAll(':invalid')].some((x) => x !== e && x.matches('input,select,textarea') && x.offsetParent !== null)) return; // o navegador mostra o que está à vista
    mostraCampo(e); const lb = e.closest('label'), nome = (e.getAttribute('aria-label') || (lb && [...lb.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent.trim()).join(' ').trim()) || (lb && lb.innerText.trim().split('\n')[0]) || '').replace(/\s*\*$/, '').trim();
    setTimeout(() => { if (e.offsetParent !== null && f.isConnected) { e.reportValidity(); } { const q = INTL.t(porCorrigir(e)); toast(nome ? nome + ': ' + q : q.charAt(0).toUpperCase() + q.slice(1)); } }, 70);
  }, true);
  function abrirForm(col, o) {
    const sc = SCH[col]; if (!sc) return; // coleções sem formulário próprio
    const saiu = o.id ? null : C.semFora(S(), col, o); if (saiu) o = saiu.o;
    edit = { ...o, _col: col };
    const ctl = ([k, lbl0, type, req]) => {
      const v = o[k] == null ? '' : o[k], r = req ? ' required' : '', lbl = req ? '<span class="lbl-o">' + lbl0 + '<span class="req"> *</span></span>' : lbl0;
      if (Array.isArray(type)) return '<label>' + lbl + '<select name="' + k + '"' + r + '><option value=""></option>' + type.map((x) => '<option' + (v === x ? ' selected' : '') + '>' + esc(x) + '</option>').join('') + '</select></label>';
      // lista predefinida da unidade com «criar novo» no fim ({ l: chave, o: valores base })
      if (type && typeof type === 'object' && type.l) { const base = type.l === 'ent' ? (window.AGDR && AGDR.entNomes ? AGDR.entNomes(type.func) : L('ent').map((e) => e.nome).filter(Boolean)) : type.l === 'parc' ? [...new Set(L('parc').map((p) => p.nome).concat(L('sub').map((s) => s.parcela)).filter(Boolean))].filter((n) => emUso('sub', { parcela: n })).sort((a, b) => a.localeCompare(b, 'pt')) : (window.AGDR && AGDR.listaValores ? AGDR.listaValores(type.l, type.o || []) : (type.o || [])); const xs = v && !base.includes(v) ? base.concat([v]) : base; return '<label' + (type.full ? ' class="full"' : '') + '>' + lbl + '<select name="' + k + '" data-lista="' + esc(type.l) + '"' + (type.l === 'ent' ? ' data-ent-val="nome"' + (type.func ? ' data-ent-func="' + esc(type.func) + '"' : '') : '') + (type.txt ? ' data-lista-txt="' + esc(type.txt) + '"' : '') + r + '><option value=""></option>' + xs.map((x) => '<option' + (v === x ? ' selected' : '') + '>' + esc(x) + '</option>').join('') + '<option value="__novo__">' + esc(type.novo || '+ Criar novo…') + '</option></select></label>'; }
      if (window.AG && AG.ctlExtra && AG.ctlExtra[type]) return AG.ctlExtra[type](k, lbl0, v, o);
      if (type === 'tit') return '<h3 class="full sec-t">' + esc(lbl0) + '</h3>';
      if (type === 'textarea') return '<label class="full">' + lbl + '<textarea name="' + k + '">' + esc(v) + '</textarea></label>';
      if (type && type.startsWith('ref:')) { const src = usaveis(type.slice(4), v); return '<label>' + lbl + '<select name="' + k + '" data-ref="' + esc(type.slice(4)) + '"' + r + '><option value=""></option>' + src.map((x) => '<option value="' + esc(x.id) + '"' + (v === x.id ? ' selected' : '') + '>' + nomeUso(type.slice(4), x) + '</option>').join('') + '</select></label>'; }
      if (type === 'subs') { const sel = new Set(o[k] || []); return '<div class="full"><span class="mut" style="font-size:14px">' + lbl + '</span><div class="subsel" data-name="' + k + '">' + usaveis('sub', o[k]).map((s) => '<label><input type="checkbox" value="' + esc(s.id) + '"' + (sel.has(s.id) ? ' checked' : '') + '>' + nomeUso('sub', s) + '</label>').join('') + '</div></div>'; }
      if (type === 'setores') { const sel = new Set(o[k] || []); return '<div class="full"><span class="mut" style="font-size:14px">' + lbl + '</span><div class="subsel" data-name="' + k + '">' + usaveis('setor', o[k]).map((s) => '<label><input type="checkbox" value="' + esc(s.id) + '"' + (sel.has(s.id) ? ' checked' : '') + '>' + nomeUso('setor', s) + '</label>').join('') + '</div></div>'; }
      if (type && type.startsWith('list:')) return '<label>' + lbl + '<input name="' + k + '" list="' + type.slice(5) + '" value="' + esc(v) + '"' + r + '></label>';
      return '<label' + (k === 'titulo' ? ' class="full"' : '') + '>' + lbl + '<input name="' + k + '" type="' + (type || 'text') + '"' + (type === 'number' ? ' step="any"' : '') + (type === 'number' && k !== 'iva' ? limNum(col, k, v) : '') + (k === 'iva' ? ' min="0" max="100" list="dl-taxas" placeholder="ex.: 6"' : '') + ' value="' + esc(type === 'color' && (!v || v === '#000000') ? '#37a864' : v) + '"' + r + '></label>'; // sem cor escolhida, o campo de cor do navegador daria preto
    };
    $('#dlg').innerHTML = '<form method="dialog" id="fgen"><header><h2 id="dlgt">' + (o.id ? 'Editar ' : 'Novo registo: ') + sc.t.toLowerCase() + '</h2><button type="button" class="b x" data-act="fechar" aria-label="Fechar" title="Fechar">×</button></header><div class="body">' + sc.f.map(ctl).join('') + (window.AG && AG.extraForm ? AG.extraForm(col, o) : '') + '</div><footer>' + (o.id ? '<button type="button" class="b d" data-act="del-gen">Apagar</button>' : '') + (REG_REL.includes(col) ? swExp(o) : '') + '<button type="button" class="b" data-act="fechar">Cancelar</button><button type="submit" class="b p">Guardar</button></footer></form>';
    $('#dlg').showModal();
    if (saiu && saiu.nomes.length) toast(C.foraTxt(saiu.nomes));
  }
  // Registos (não catálogos) podem ficar de fora dos relatórios: interruptor «Incluir no relatório» no rodapé.
  const REG_REL = ['compra', 'venda', 'receita', 'custo', 'inv', 'tarefa', 'doc', 'presenca', 'acerto'];
  const swExp = (o) => { const on = !(o.exportavel === 'Não' || o.exportavel === false); return '<label class="sw-exp" title="O registo entra nos relatórios"><input type="checkbox" id="sw-exp"' + (on ? ' checked' : '') + '><span class="sw"></span><span>Incluir no relatório</span></label><input type="hidden" name="exportavel" value="' + (on ? 'Sim' : 'Não') + '">'; };
  // nas listas de fichas, as arquivadas ficam no fim e com a indicação; o menu ⋮ tem «Arquivar» e «Voltar a usar»
  const porUso = (col, rows) => { if (!C.FICHAS_USO[col]) return rows; const f = rows.filter((o) => !emUso(col, o)); return f.length ? rows.filter((o) => emUso(col, o)).concat(f) : rows; };
  const tabelaGen = (col, rows0, cols, extra, detAtr) => tabelaG(col, porUso(col, rows0), cols, extra, detAtr);
  const colNome = (col, cols) => (col === 'sub' ? -1 : cols.findIndex((c) => /^(Nome|Setor|Zona|Motivo|Parcela|Contador)$/.test(c[1]))); // as subparcelas têm a coluna «Estado»
  const tabelaG = (col, rows, cols, extra, detAtr) => (rows.length ? '<div class="scroll"><table class="stack"><thead><tr><th style="width:110px"></th>' + cols.map((c) => '<th' + (c[2] ? ' class="n"' : '') + '>' + c[1] + '</th>').join('') + (extra ? '<th></th>' : '') + '</tr></thead><tbody>' + rows.map((o) => '<tr' + (C.FICHAS_USO[col] && !emUso(col, o) ? ' class="fora"' : '') + '><td class="ac"><div class="kebab"><button class="b s ic" data-act="atv-menu" aria-label="Opções" aria-haspopup="menu">⋮</button><div class="dropmenu" hidden role="menu"><button data-act="edit" data-col="' + col + '" data-id="' + esc(o.id) + '">Editar</button><button data-act="gen-dup" data-col="' + col + '" data-id="' + esc(o.id) + '">Duplicar</button>' + (window.AGDR && AGDR.usoBotao ? AGDR.usoBotao(col, o) : '') + '<button class="neg" data-act="gen-apagar" data-col="' + col + '" data-id="' + esc(o.id) + '">Apagar</button></div></div><button class="b s bdet" ' + (detAtr ? detAtr(o) : 'data-act="edit" data-col="' + col + '" data-id="' + esc(o.id) + '"') + ' title="Ver os detalhes">Detalhes ›</button></td>' + cols.map((c, i) => '<td' + (c[2] ? ' class="n"' : c[0] === 'data' || c[0] === 'validade' ? ' class="d"' : '') + '>' + (typeof c[0] === 'function' ? c[0](o) : esc(o[c[0]] == null ? '' : dataPt(o[c[0]]))) + (i === colNome(col, cols) && window.AGDR && AGDR.usoPill ? AGDR.usoPill(col, o) : '') + '</td>').join('') + (extra ? '<td class="n">' + extra(o) + '</td>' : '') + '</tr>').join('') + '</tbody></table></div>' : '<p class="mut">Sem registos.</p>');

  RENDER.exploracao = () => {
    const subs = L('sub').sort((a, b) => (a.cultura || '').localeCompare(b.cultura || '') || String(a.nome || '').localeCompare(String(b.nome || '')));
    const area = subs.reduce((t, s) => t + N(s.area_ha), 0);
    return { t: 'Subparcelas', s: C.nq(subs.length, 'subparcela', 'subparcelas') + ' · ' + fmt2.format(area) + ' ha', ctl: '<button class="b p" data-act="new" data-col="sub">+ Subparcela</button>',
      h: '<div class="card">' + (subs.length ? tabelaGen('sub', subs, [['nome', 'Subparcela'], ['cultura', 'Cultura'], ['variedade', 'Variedade'], ['grupo', 'Grupo'], [(o) => fmt3.format(N(o.area_ha)), 'Área (ha)', 1], [(o) => fmt0.format(C.plantas(o)), 'Plantas', 1], [(o) => (N(o.area_ha) ? fmt0.format(C.plantas(o) / N(o.area_ha)) : '—'), 'Plantas/ha', 1]]) : vazio('Ainda sem subparcelas', 'Cada subparcela é uma parte da exploração com a mesma cultura e variedade. Pode importá-las em «Definições › Importar e cópias».')) + '</div>' };
  };
  RENDER.vendas = (c) => {
    const y = campanhaAtual(), Sx = S();
    const base = L('venda').filter((v) => C.inCamp(v.data, y, c)).sort((a, b) => String(b.data).localeCompare(a.data)), DV = ['parcela', 'sub', 'cultura', 'fruta', 'entidade', 'pago'];
    const rows = window.AGF ? AGF.aplicar('venda', base, DV, (v) => C.embTxt(C.embsVenda(v))) : base;
    // uma linha por venda: as frutas do mesmo documento e as embalagens que foram com elas
    const gs = C.vendasJuntas(rows, Sx), nB = C.vendasJuntas(base, Sx).length, nv = (n) => n + (n === 1 ? ' venda' : ' vendas');
    const F = {}; rows.forEach((v) => { const nf = v.fruta || 'Fruta por indicar', f = (F[nf] = F[nf] || { kg: 0, kgv: 0, v: 0, n: 0, pend: 0, sv: 0 }); f.kg += N(v.kg); f.v += N(v.valor); f.vi = (f.vi || 0) + N(v.valor) * (1 + C.ivaVenda(v, c) / 100); f.n++; if (N(v.valor) > 0) f.kgv += N(v.kg); else f.sv++; if (v.pago === 'Não') f.pend += vN(N(v.valor), C.comIva(v.valor, C.ivaVenda(v, c))); });
    const E = {}; gs.forEach((g) => g.todas.forEach((e) => { E[e.tipo] = (E[e.tipo] || 0) + e.n; }));
    const linhas = (g, f) => g.vs.map((v) => '<div class="vj">' + f(v) + '</div>').join('');
    const valor = (o) => (N(o.valor) > 0 ? vI(N(o.valor), C.comIva(o.valor, C.ivaVenda(o, c))) + ivaPill(o) : '<span class="pill bad">Sem valor</span>');
    const emb = (g) => { if (!g.todas.length) return '<span class="mut">—</span>'; const um = g.todas.length === 1 ? g.todas[0] : null; return '<b>' + esc(C.embTxt(g.todas)) + '</b>' + (um && g.kg > 0 ? '<br><span class="mut" style="font-size:12px">' + fmt0.format(g.kg / um.n) + ' kg em cada</span>' : '') + (g.guias.length ? '<br><span class="mut" style="font-size:12px">com a guia ' + esc(g.guias.map((x) => x.codigo).filter(Boolean).join(', ')) + '</span>' : ''); };
    return { t: 'Vendas', s: nv(gs.length) + ' ' + C.label(y), ctl: campSelect() + ' <button class="b p" data-act="new" data-col="venda">+ Venda</button>',
      h: '<div class="kpis">' + Object.entries(F).map(([f, x]) => kpi(esc(f), vI(x.v, x.vi || 0, eur), fmt0.format(x.kg) + ' kg' + (x.kgv && x.v ? ' · ' + INTL.moeda(fmt3.format(vN(x.v, x.vi || 0) / x.kgv)) + '/kg' : '') + (x.pend ? ' · por receber ' + eur(x.pend) : '') + (x.sv ? ' · ' + nv(x.sv) + ' sem valor' : ''))).join('')
        + Object.entries(E).map(([t, n]) => kpi(esc(C.embPl(t, 2).replace(/^./, (z) => z.toUpperCase())), fmt0.format(n), 'entregues com a fruta · <a href="#embalagens">ver a conta por empresa</a>')).join('') + '</div><div class="card">' + (window.AGF ? AGF.barra('venda', base, DV, { ph: 'Procurar cliente, documento, fruta, lote…', total: gs.length + ' de ' + nv(nB) }) : '')
        + tabelaGen('venda', gs, [['data', 'Data'], ['doc', 'Documento'], ['cliente', 'Cliente'], [(g) => linhas(g, (v) => esc(v.fruta || '')), 'Fruta'], [(g) => linhas(g, (v) => fmt0.format(N(v.kg))), 'kg', 1], [emb, 'Embalagens entregues'], [(g) => linhas(g, valor), 'Valor', 1], [(g) => linhas(g, (o) => (N(o.kg) && N(o.valor) > 0 ? vI(N(o.valor) / N(o.kg), C.comIva(o.valor, C.ivaVenda(o, c)) / N(o.kg), (x) => fmt3.format(x)) : '—')), '€/kg', 1], [(g) => esc([...new Set(g.vs.map((v) => v.lote).filter(Boolean))].join(', ')), 'Lote']]) + '</div>'
        + '<div class="card"><div class="row" style="justify-content:space-between;margin-bottom:10px"><h2>Outras receitas</h2><button class="b" data-act="new" data-col="receita">+ Outra receita</button></div><p class="mut" style="margin-top:0">Subsídios, serviços prestados a terceiros, indemnizações de seguros. Contam no resultado da exploração e, se indicar subparcelas, no resultado delas.</p>' + tabelaGen('receita', L('receita').filter((v) => C.inCamp(v.data, y, c)).sort((a, b) => String(b.data).localeCompare(a.data)), [['data', 'Data'], ['desc', 'Descrição'], ['tipo', 'Tipo'], [(o) => subsTags(o.subs), 'Subparcelas'], [(o) => vI(N(o.valor), C.comIva(o.valor, C.ivaReceita(o, c))) + ivaPill(o), 'Valor', 1]]) + '</div>' };
  };
  RENDER.stock = () => {
    const st = C.stock(S());
    const base = Object.values(st).filter((r) => r.p.tipo !== 'Embalagem' || (r.compras || []).length).sort((a, b) => String(a.p.nome || '').localeCompare(String(b.p.nome || '')));
    const rows = window.AGF ? AGF.aplicar('stock', base, ['tipoProd'], (r) => [r.p.nome, r.p.sa, r.p.tipo, r.p.titular].join(' ')) : base;
    const cb = L('compra').sort((a, b) => String(b.data).localeCompare(a.data)), compras = (window.AGF ? AGF.aplicar('compra', cb, ['prod', 'entidade']) : cb).slice(0, 200);
    const tS = C.taxasStock(S(), cfg()), tC = C.taxasCompra(S(), cfg()), tot = rows.reduce((t, r) => t + vN(r.valor, C.comIva(r.valor, tS(r.p))), 0);
    return { t: 'Stock de produtos', s: C.nq(rows.length, 'produto', 'produtos') + ' · valor em armazém ' + eur(tot) + (C.ivaOn(cfg()) ? ' com IVA' : ' sem IVA') + ' · o stock desce sozinho com cada aplicação registada', ctl: '<button class="b p" data-act="new" data-col="compra">+ Compra</button> <button class="b" data-act="new" data-col="prod">+ Produto</button>',
      h: '<div class="card"><h2>Inventário</h2>' + (window.AGF ? AGF.barra('stock', base, ['tipoProd'], { ph: 'Procurar produto, substância ativa, titular…', total: rows.length + ' de ' + base.length + ' produtos' }) : '') + (rows.length ? '<div class="scroll"><table class="stack"><thead><tr><th>Produto</th><th>Tipo</th><th>Substância ativa</th><th class="n">IS (dias)</th><th class="n">Entradas</th><th class="n">Gasto</th><th class="n">Stock</th><th class="n">Preço médio</th><th class="n">Valor</th><th></th></tr></thead><tbody>' + rows.map((r) => '<tr><td>' + esc(r.p.nome) + '</td><td>' + esc(r.p.tipo || '') + '</td><td>' + esc(r.p.substancia || '') + '</td><td class="n">' + esc(r.p.is_dias || '') + '</td><td class="n">' + fmt3.format(r.ent) + '</td><td class="n">' + fmt3.format(r.sai) + '</td><td class="n ' + (r.stock < 0 || (N(r.p.stock_min) && r.stock < N(r.p.stock_min)) ? 'neg' : '') + '">' + fmt3.format(r.stock) + '\u00a0' + esc(r.p.unidade || '') + '</td><td class="n">' + (r.pm ? vI(r.pm, C.comIva(r.pm, tS(r.p))) : '—') + '</td><td class="n">' + vI(r.valor, C.comIva(r.valor, tS(r.p)), eur) + '</td><td class="n"><button class="b s" data-act="edit" data-col="prod" data-id="' + esc(r.p.id) + '">Editar</button></td></tr>').join('') + '</tbody></table></div>' : vazio('Sem produtos', 'Registe os produtos com o intervalo de segurança e a dose máxima para ativar os avisos automáticos.')) + '</div>'
        + '<div class="card"><h2>Compras</h2>' + (window.AGF ? AGF.barra('compra', cb, ['prod', 'entidade'], { ph: 'Procurar produto, fornecedor, lote…', total: compras.length + ' de ' + cb.length + ' compras' }) : '') + tabelaGen('compra', compras, [['data', 'Data'], [(o) => esc((ST.data.prod.get(o.prod) || {}).nome || '?'), 'Produto'], [(o) => fmt3.format(N(o.q)) + '\u00a0' + esc((ST.data.prod.get(o.prod) || {}).unidade || ''), 'Qtd.', 1], [(o) => (N(o.q) && N(o.valor) ? AGDR.precoU(o.valor, C.comIva(o.valor, tC(o)), o.q, (ST.data.prod.get(o.prod) || {}).unidade) : '—'), 'Preço unitário', 1], [(o) => vI(N(o.valor), C.comIva(o.valor, tC(o))), 'Valor', 1], ['fornecedor', 'Fornecedor'], ['lote', 'Lote'], ['validade', 'Validade']]) + '</div>' };
  };
  RENDER.custos = (c) => {
    const y = campanhaAtual();
    const cb = L('custo').filter((x) => C.inCamp(x.data, y, c)).sort((a, b) => String(b.data).localeCompare(a.data)), DC = ['cat', 'parcela', 'sub', 'cultura', 'entidade'];
    const cs = window.AGF ? AGF.aplicar('custo', cb, DC) : cb;
    const ib = L('inv').sort((a, b) => String(b.data).localeCompare(a.data)), inv = window.AGF ? AGF.aplicar('inv', ib, ['cat', 'sub']) : ib;
    return { t: 'Outros custos e investimentos', s: 'Custos que não vêm das atividades (rendas, seguros, eletricidade, custos importados) e amortizações', ctl: campSelect() + ' <button class="b p" data-act="new" data-col="custo">+ Custo</button> <button class="b" data-act="new" data-col="inv">+ Investimento</button>',
      h: '<div class="card"><h2>Custos ' + C.label(y) + ': ' + eur(vN(cs.reduce((t, x) => t + N(x.valor), 0), cs.reduce((t, x) => t + (N(x.valor_iva) > 0 ? N(x.valor_iva) : C.comIva(x.valor, x.iva !== undefined && x.iva !== '' ? x.iva : C.taxaIva('iva_custo', c))), 0))) + (window.AGDR && AGDR.ivaOn && AGDR.ivaOn() ? ' com IVA' : ' sem IVA') + '</h2>' + (window.AGF ? AGF.barra('custo', cb, DC, { ph: 'Procurar descrição, fornecedor…', total: cs.length + ' de ' + cb.length + ' custos' }) : '') + tabelaGen('custo', cs, [['data', 'Data'], ['desc', 'Descrição'], ['cat', 'Categoria'], [(o) => esc(o.tipo || ''), 'Tipo'], [(o) => esc(o.fornecedor || ''), 'Fornecedor'], [(o) => subsTags(o.subs), 'Subparcelas'], [(o) => vI(N(o.valor), N(o.valor_iva) > 0 ? N(o.valor_iva) : C.comIva(o.valor, C.ivaCusto(o, c))) + ivaPill(o), 'Valor', 1], [(o) => (o.pago === 'Sim' ? '<span class="pill">Pago</span>' : o.pago === 'Não' ? '<span class="pill warn">Por pagar</span>' : ''), 'Pago']]) + '</div>'
        + '<div class="card"><h2>Investimentos e amortização</h2>' + (window.AGF ? AGF.barra('inv', ib, ['cat', 'sub'], { ph: 'Procurar investimento…' }) : '') + tabelaGen('inv', inv, [['data', 'Compra'], ['desc', 'Descrição'], ['cat', 'Tipo'], [(o) => vI(N(o.valor), C.comIva(o.valor, C.ivaInv(o, c)), eur) + ivaPill(o), 'Valor', 1], [(o) => esc(o.vida || '') + ' anos', 'Vida útil', 1], [(o) => vI(C.amortizacao(o, y, c), C.comIva(C.amortizacao(o, y, c), o.iva !== undefined && o.iva !== '' ? o.iva : C.taxaIva('iva_inv', c)), eur), 'Neste período', 1]]) + '</div>' };
  };
  RENDER.recursos = () => {
    const usadas = (m) => N(m.horas_base) + L('atv').reduce((t, a) => t + (a.maq || []).filter((l) => l.m === m.id).reduce((u, l) => u + N(l.h), 0), 0);
    const horasT = (t) => L('atv').reduce((s, a) => s + (a.trab || []).filter((l) => l.t === t.id).reduce((u, l) => u + N(l.h), 0), 0);
    return { t: 'Equipa e máquinas', s: 'O custo por hora entra sozinho no custo de cada atividade', ctl: '<button class="b p" data-act="new" data-col="trab">+ Trabalhador</button> <button class="b" data-act="new" data-col="maq">+ Máquina</button>',
      h: '<div class="card"><h2>Equipa</h2>' + tabelaGen('trab', L('trab').sort((a, b) => String(a.nome || '').localeCompare(String(b.nome || ''))), [['nome', 'Nome'], ['funcao', 'Função'], ['tipo', 'Vínculo'], [(o) => (o.custo_hora !== '' && o.custo_hora != null ? vI(N(o.custo_hora), C.comIva(o.custo_hora, C.taxaIva('iva_mo', cfg()))) : 'pré-definido'), '€/h', 1], [(o) => fmt1.format(horasT(o)), 'Horas registadas', 1], [(o) => { const ix = C.index(S()), v = L('atv').reduce((g, a) => { (a.trab || []).filter((l) => l.t === o.id).forEach((l) => { const x = C.valTrab(l, a, ix, cfg()); g.s += x; g.c += C.comIva(x, C.ivaTrabL(l, cfg())); }); return g; }, { s: 0, c: 0 }); return vI(v.s, v.c, eur); }, 'Custo', 1]]) + '</div>'
        + '<div class="card"><h2>Máquinas e alfaias</h2>' + tabelaGen('maq', L('maq').sort((a, b) => String(a.nome || '').localeCompare(String(b.nome || ''))), [['nome', 'Nome'], ['tipo', 'Tipo'], [(o) => { const ch = C.custoHoraMaq(o); return vI(ch, C.comIva(ch, C.ivaMaqL({ m: o.id }, { maq: { [o.id]: o } }, cfg()))); }, '€/h', 1], [(o) => fmt1.format(usadas(o)), 'Horas', 1], [(o) => (N(o.manut_cada_h) ? fmt0.format(N(o.ultima_manut_h) + N(o.manut_cada_h)) + ' h' : '—'), 'Próx. manutenção', 1]], (o) => (N(o.manut_cada_h) ? '<button class="b s" data-act="manut" data-id="' + esc(o.id) + '">Manutenção feita</button> ' : '')) + '</div>' };
  };

  // ---------- rastreabilidade ----------
  let loteSel = '';
  RENDER.rastreio = () => {
    const ultL = {}; L('atv').filter((a) => a.tipo === 'colheita' && a.lote).forEach((a) => { if (!(ultL[a.lote] > String(a.data || ''))) ultL[a.lote] = String(a.data || ''); });
    const lotes = Object.keys(ultL).sort((a, b) => ultL[b].localeCompare(ultL[a]) || a.localeCompare(b, 'pt', { numeric: true })); // o lote colhido há menos tempo primeiro
    if (!loteSel || !lotes.includes(loteSel)) loteSel = lotes[0] || '';
    const ix = C.index(S());
    const colh = L('atv').filter((a) => a.tipo === 'colheita' && a.lote === loteSel).sort((a, b) => String(a.data || '').localeCompare(String(b.data || '')));
    const subs = new Set(colh.flatMap((a) => a.subs || []));
    const ini = colh.length ? C.addDays(colh[0].data, -240) : '';
    const trat = L('atv').filter((a) => (a.prods || []).length && a.data >= ini && colh.length && a.data <= colh[colh.length - 1].data && (a.subs || []).some((s) => subs.has(s))).sort((a, b) => String(a.data || '').localeCompare(String(b.data || '')));
    const fruta = colh[0] ? colh[0].fruta : '', PG = '--pg:minmax(0,1.3fr) minmax(0,1.5fr) minmax(0,1.4fr)'; // uma linha por aplicação, com todos os produtos dela
    const vend = L('venda').filter((v) => v.lote === loteSel || (!v.lote && v.fruta === fruta && colh.some((cc) => v.data >= cc.data && v.data <= C.addDays(cc.data, N(cfg().janela_dias) || 10))));
    return { t: 'Rastreabilidade de lotes', s: 'Do tratamento à venda: o que foi aplicado, onde, quando foi colhido e a quem foi vendido', ctl: lotes.length ? '<label class="mut" for="lote" style="font-size:14px">Lote</label><select id="lote">' + lotes.map((l) => '<option' + (l === loteSel ? ' selected' : '') + '>' + esc(l) + '</option>').join('') + '</select>' : '',
      h: !lotes.length ? vazio('Sem lotes', 'Indique o lote ao registar uma colheita para seguir a fruta até ao cliente.') : '<div class="card"><h2>Colheitas do lote</h2><div class="scroll"><table class="stack"><thead><tr><th>Data</th><th>Subparcelas</th><th class="n">kg</th><th>Embalagens</th></tr></thead><tbody>' + colh.map((a) => '<tr><td>' + esc(dataPt(a.data)) + '</td><td>' + subsTags(a.subs) + '</td><td class="n">' + fmt0.format(N(a.kg)) + '</td><td>' + esc(a.embalagens || '') + '</td></tr>').join('') + '</tbody></table></div></div>'
        + '<div class="card"><h2>Tratamentos nas subparcelas de origem (8 meses antes)</h2>' + (trat.length ? '<div class="scroll"><table class="stack rel-gr"><thead><tr><th>Data</th><th>Subparcelas</th><th class="pg-c"><div class="pg" style="' + PG + '"><span>Produto</span><span>Substância</span><span>Intervalo de segurança</span></div></th></tr></thead><tbody>' + trat.map((a) => '<tr><td class="d">' + esc(dataPt(a.data)) + '</td><td>' + subsTags(a.subs) + '</td><td class="pg-c" data-l="" style="--pgw:430px">' + (a.prods || []).map((l) => { const p = ix.prod[l.p] || {}; const isD = C.isSubs(p, (a.subs || []).filter((s) => subs.has(s)), ix), fim = isD ? C.addDays(a.data, isD) : ''; const okIS = !fim || colh.every((cc) => cc.data >= fim || !(cc.subs || []).some((s) => (a.subs || []).includes(s))); return '<div class="pg" style="' + PG + '"><span class="p1">' + esc(p.nome || '?') + '</span><span' + (p.substancia ? ' data-r="Substância"' : '') + '>' + esc(p.substancia || '') + '</span><span data-r="Intervalo de segurança" class="' + (okIS ? 'pos' : 'neg') + '">' + (fim ? (okIS ? 'Cumprido (' + esc(dataPt(fim)) + ')' : 'NÃO cumprido (' + esc(dataPt(fim)) + ')') : '—') + '</span></div>'; }).join('') + '</td></tr>').join('') + '</tbody></table></div>' : '<p class="mut">Sem tratamentos registados nessas subparcelas.</p>') + '</div>'
        + '<div class="card"><h2>Vendas ligadas</h2>' + (vend.length ? '<div class="scroll"><table class="stack"><thead><tr><th>Data</th><th>Documento</th><th>Cliente</th><th class="n">kg</th><th>Embalagens</th><th class="n">Valor</th></tr></thead><tbody>' + vend.map((v) => '<tr><td>' + esc(dataPt(v.data)) + '</td><td>' + esc(v.doc || '') + '</td><td>' + esc(v.cliente || '') + '</td><td class="n">' + fmt0.format(N(v.kg)) + '</td><td>' + esc(C.embTxt(C.embsVenda(v))) + '</td><td class="n">' + vI(N(v.valor), C.comIva(v.valor, C.ivaVenda(v, cfg()))) + '</td></tr>').join('') + '</tbody></table></div><p class="mut" style="font-size:13px">Vendas com o mesmo lote, ou da mesma fruta até ' + (cfg().janela_dias || 10) + ' dias depois da colheita.</p>' : '<p class="mut">Sem vendas ligadas.</p>') + '</div>' };
  };

  // ---------- assistente ----------
  const chat = [];
  function resumo() {
    const c = cfg(), y = campanhaAtual(), r = C.rentabVer(S(), y, c), ix = C.index(S());
    const linhas = ['Exploração em ' + c.localidade + '. Período: ' + C.label(y) + '. Área ' + r.area.toFixed(2) + ' ha. Valores ' + (C.ivaOn(c) ? 'com' : 'sem') + ' IVA. Vendas ' + r.receitaVendas.toFixed(0) + ' €, despesa ' + r.despesaTotal.toFixed(0) + ' €, resultado ' + r.resultado.toFixed(0) + ' €.', 'Subparcelas (nome; cultura; área ha; kg colhidos; receita €; despesa €; resultado €/ha):'];
    r.rows.forEach((x) => linhas.push('- ' + x.nome + '; ' + x.cultura + '; ' + x.area + '; ' + x.kg.toFixed(0) + '; ' + x.receita.toFixed(0) + '; ' + x.despesa.toFixed(0) + '; ' + x.res_ha.toFixed(0)));
    linhas.push('Últimos tratamentos:');
    L('atv').filter((a) => (a.prods || []).length).sort((a, b) => String(b.data || '').localeCompare(String(a.data || ''))).slice(0, 15).forEach((a) => linhas.push('- ' + a.data + ' ' + (a.subs || []).map((s) => (ix.sub[s] || {}).nome).join('/') + ': ' + (a.prods || []).map((l) => ((ix.prod[l.p] || {}).nome || '?') + ' ' + l.q).join(', ')));
    linhas.push('Alertas: ' + C.alertas(S(), c, hoje(), meteo()).slice(0, 10).map((a) => a.t).join(' | '));
    return linhas.join('\n');
  }
  RENDER.assistente = () => ({ t: 'Assistente agrícola', s: 'Pergunte sobre a sua exploração: o assistente recebe um resumo dos seus dados e pode pesquisar na web', h: '<div class="card"><div class="chat" id="chatbox">' + (chat.length ? chat.map((m) => '<div class="msg ' + m.r + '">' + esc(m.t) + (m.src && m.src.length ? '<div style="font-size:13px;margin-top:6px">' + m.src.filter((s) => String(s.url).startsWith('https://')).map((s) => '<a href="' + esc(s.url) + '">' + esc(s.title || s.url) + '</a>').join(' · ') + '</div>' : '') + '</div>').join('') : '<p class="mut">Exemplos: «Que subparcela tem o custo por quilo mais alto e porquê?», «Que tratamento devo fazer nas pereiras na queda da pétala?», «Compensa repartir os custos gerais por área?»</p>') + '</div><form id="fchat" class="row" style="margin-top:12px"><textarea id="pergunta" placeholder="Escreva a pergunta…" style="flex:1;min-height:60px"></textarea><label class="row" style="font-size:14px;color:var(--mut)"><input type="checkbox" class="tog" id="websearch"> Pesquisar na web</label><button class="b p" type="submit">Perguntar</button></form></div>' });

  // ---------- relatórios e dados ----------
  RENDER.dados = () => ({ t: 'Relatórios e dados', s: 'Exportar o caderno de campo e os relatórios, fazer cópia de segurança e importar dados',
    h: '<div class="grid2"><section class="card"><h2>Exportar</h2><p class="mut">Ficheiros CSV abrem no Excel. As datas são as escolhidas nos outros ecrãs.</p><div class="row"><button class="b" data-act="exp" data-x="caderno">Caderno de campo (tratamentos)</button><button class="b" data-act="exp" data-x="atividades">Todas as atividades</button><button class="b" data-act="exp" data-x="rentab">Rentabilidade por subparcela</button><button class="b" data-act="exp" data-x="stock">Inventário</button><button class="b" data-act="exp" data-x="transacoes">Entradas e saídas de dinheiro</button><button class="b p" data-act="exp" data-x="backup">Cópia de segurança (JSON)</button></div><textarea id="exptxt" hidden readonly style="margin-top:10px;min-height:160px"></textarea><button class="b s" id="expcopy" hidden data-act="copiar">Copiar</button></section>'
      + '<section class="card"><h2>Importar</h2><p class="mut">Aceita a extração completa do sistema anterior (JSON), o relatório de custos exportado (subparcelas, custos, colheitas e vendas) ou uma cópia de segurança do AgroDR. Os registos importados substituem os da mesma origem, sem duplicar.</p><input type="file" id="impfile" accept=".json,.gz,application/json,application/gzip"><div id="impinfo" style="margin-top:10px">' + (ST.imp ? '<p>' + esc(ST.imp.msg) + '</p>' + (ST.imp.estado === 'pronto' ? '<button class="b p" data-act="importar">Importar ' + ST.imp.total + ' registos</button>' : ST.imp.estado === 'a importar' ? '<button class="b p" disabled>A importar… ' + ST.imp.n + ' de ' + ST.imp.total + '</button>' : ST.imp.estado === 'feito' ? '<button class="b" disabled>Importação concluída: ' + ST.imp.n + ' registos</button>' : '') : '') + '</div></section></div>'
      + '<section class="card"><h2>Unidade de exploração de demonstração</h2><p class="mut">Uma unidade de exploração fictícia, com subparcelas, tratamentos, regas, colheitas e vendas, para conhecer o sistema sem mexer nos seus dados. Abre num separador próprio e não se mistura com a sua unidade.</p><div class="row">' + (DEMO ? '<span class="mut">Está agora na unidade de demonstração.</span>' : '<a class="b" href="' + esc(location.pathname) + '?demo=1#painel" target="_blank" rel="noopener">Abrir a unidade de demonstração</a>') + (!DEMO && COLS.some((c) => L(c).some((o) => o.fonte === 'Exemplo')) ? '<button class="b d" data-act="apagar-exemplo">Apagar os registos de exemplo antigos</button>' : '') + '</div></section>' });

  // ---------- definições ----------
  // Automatismos: avisos que o sistema calcula sozinho (cada um com o seu parâmetro ao lado) e valores por omissão.
  // Os dados da unidade e a localização ficam em Definições › Unidade de produção; a base de dados, na Administração.
  const AUTOS = [
    ['is', 'Intervalo de segurança', 'Avisa até ao fim do IS de cada tratamento e assinala colheitas feitas dentro dele.'],
    ['dose', 'Dose máxima', 'Avisa quando a dose por hectare passa a máxima do produto.'],
    ['maxapl', 'Número de aplicações', 'Avisa quando um produto passa o máximo de aplicações por ciclo cultural numa subparcela.', [['camp_inicio', 'Início do ciclo cultural', 'diames']]],
    ['siflim', 'Limites do SIFITO', 'Preenche sozinho, na ficha de cada produto ligado ao SIFITO, o intervalo de segurança, a dose máxima e o n.º de aplicações de cada cultura da unidade, e atualiza-os quando o catálogo da DGAV muda. Se escrever na ficha um valor mais exigente, os alertas usam o seu.'],
    ['regue', 'Registo eletrónico dos tratamentos', 'Avisa quando falta um dado obrigatório num tratamento (estado BBCH, código OEPP, parcelário, n.º de autorização…) e conta os 30 dias para o completar. Obrigatório a partir de 01/01/2027.'],
    ['repet', 'Registos repetidos', 'Ao guardar, pergunta se o registo, documento, compra, venda ou custo é o mesmo que já lá está, e avisa quando há repetidos por rever.'],
    ['stock', 'Stock mínimo e negativo', 'Desconta o stock a cada aplicação e avisa quando fica abaixo do mínimo do produto.'],
    ['validade', 'Validade dos produtos', 'Avisa antes de um lote em stock perder a validade.', [['validade_dias', 'Dias de antecedência', 'number']]],
    ['manut', 'Manutenção de máquinas', 'Soma as horas das atividades e avisa quando chega a manutenção.', [['manut_aviso_h', 'Horas de antecedência', 'number']]],
    ['prazos', 'Prazos e validades', 'Avisa antes de terminar a inspeção das máquinas e dos pulverizadores, a habilitação dos aplicadores e as certificações da unidade, e quando uma fatura passa o vencimento sem estar paga ou recebida.', [['prazo_aviso_dias', 'Dias de antecedência', 'number']]],
    ['tarefas', 'Tarefas em atraso', 'Lembra as tarefas com data passada; as recorrentes renovam-se ao marcar como feitas.'],
    ['meteo', 'Geada', 'Avisa quando a previsão traz temperaturas mínimas abaixo do limite.', [['geada', 'Limite (°C)', 'number']]],
    ['embal', 'Embalagens de quem compra a fruta', 'Compara as embalagens (palotes, caixas…) recebidas com guia e as entregues com a fruta: avisa quando saíram mais do que as que entraram e quando há embalagens por devolver há muito tempo.', [['emb_dias', 'Dias sem movimentos', 'number']]],
    ['fruta', 'Colheita e vendas da fruta', 'Compara, em cada ano, os quilos colhidos com os vendidos: avisa quando foi vendida mais fruta do que a colhida e quando uma colheita antiga ficou sem venda nem destino.', [['fruta_tol', 'Diferença aceite (%)', 'number'], ['fruta_dias', 'Dias depois da última colheita', 'number']]],
    ['fixos', 'Custos que se repetem', 'Lembra a renda, os seguros, a eletricidade e outros custos que se repetem, em cada data, até os confirmar.'],
    ['orcam', 'Orçamento do ano', 'Avisa quando uma cultura chega a 90 % do orçamento do ano e quando o passa.'],
    ['colheita', 'Tratamentos antes da colheita', 'Avisa quando o intervalo de segurança de um tratamento acaba depois do início previsto da colheita.'],
    ['vazias', 'Embalagens vazias de fitofármacos', 'Lembra a entrega das embalagens vazias no ponto de retoma.', [['vazias_dias', 'Dias depois da última entrega', 'number']]],
    ['azoto', 'Azoto em zona vulnerável', 'Avisa quando o azoto aplicado passa o máximo da Portaria n.º 259/2012 numa parcela em zona vulnerável aos nitratos.'],
    ['qualidade', 'Preços de venda anormais', 'Assinala vendas com preço por quilo muito baixo (provável erro de unidade ou de valor).'],
  ];
  const SEMPRE = ['Vendas sem valor, até se inserir o valor (a fruta é paga mais tarde).', 'Guias de remessa ainda sem fatura.', 'Fertirregas do RegaDR sem litros indicados.', 'Fertirregas do RegaDR sem produtos (para preencher o registo de fertirrigação).', 'Recomendações pendentes depois do prazo para aplicar.', 'Custo de cada atividade: mão de obra, produtos ao preço da última compra antes da aplicação, máquinas e serviços, repartido pela área das subparcelas.', 'Receita das colheitas e lotes atribuída às subparcelas, e amortização dos investimentos.'];
  const campo = (c, k, l, t) => '<label class="lbl">' + l + '<input name="' + k + '" type="' + t + '" step="any" value="' + esc(c[k] == null ? '' : c[k]) + '"></label>';
  // dia do ano (guardado como MM-DD): escolhe-se o dia e o mês pelo nome
  const DIAS_MES = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  const diaMes = (c, k, l, at) => { const m = /^(\d{2})-(\d{2})$/.exec(c[k] || '') || ['', '01', '01'], op = (v, t, s) => '<option value="' + v + '"' + (+v === +s ? ' selected' : '') + '>' + t + '</option>', p2 = (n) => String(n).padStart(2, '0');
    return '<div class="lbl dia-mes"><span>' + l + '</span><span class="dm-l"><select data-dm="d" aria-label="Dia">' + Array.from({ length: DIAS_MES[+m[1] - 1] || 31 }, (_, i) => op(p2(i + 1), i + 1, m[2])).join('') + '</select><select data-dm="m" aria-label="Mês">' + INTL.meses().map((n, i) => op(p2(i + 1), esc(n), m[1])).join('') + '</select><input type="hidden" ' + at + '="' + k + '" value="' + m[1] + '-' + m[2] + '"></span></div>'; };
  document.addEventListener('change', (ev) => { const e = ev.target, x = e.dataset && e.dataset.dm && e.closest('.dia-mes'); if (!x) return; const d = x.querySelector('[data-dm="d"]'), m = x.querySelector('[data-dm="m"]'), h = x.querySelector('input[type="hidden"]'), mx = DIAS_MES[+m.value - 1], v = Math.min(+d.value, mx);
    if (e === m) d.innerHTML = Array.from({ length: mx }, (_, i) => '<option value="' + String(i + 1).padStart(2, '0') + '"' + (i + 1 === v ? ' selected' : '') + '>' + (i + 1) + '</option>').join('');
    h.value = m.value + '-' + String(v).padStart(2, '0'); if (h.dataset.cfgn) h.dispatchEvent(new Event('change', { bubbles: true })); });
  RENDER.definicoes = (c) => ({ t: 'Automatismos', s: 'O que o sistema calcula e avisa sozinho, e os valores por omissão',
    h: '<section class="card"><h2>Avisos automáticos</h2><p class="mut" style="margin-top:0">Ligue ou desligue cada aviso. Os avisos aparecem no sino e em Alertas.</p><div class="aut-l">' + AUTOS.map(([k, t, d, ps]) => '<div class="aut"><label class="aut-t"><input type="checkbox" class="tog" data-auto="' + k + '"' + (c.auto[k] !== false ? ' checked' : '') + '><span><b>' + t + '</b><small class="mut">' + d + '</small></span></label>' + (ps ? '<div class="aut-p">' + ps.map(([pk, pl, pt]) => pt === 'diames' ? diaMes(c, pk, pl, 'data-cfgn') : '<label class="lbl">' + pl + '<input data-cfgn="' + pk + '" type="' + pt + '" step="any" min="' + (pk === 'geada' ? '-50' : '0') + '" value="' + esc(c[pk] == null ? '' : c[pk]) + '"></label>').join('') + '</div>' : '') + '</div>').join('') + '</div>'
      + '<h3 style="margin:18px 0 6px">Sempre ativos</h3><ul class="mut aut-s">' + SEMPRE.map((x) => '<li>' + esc(x) + '</li>').join('') + '</ul><p class="mut" style="font-size:14px">Para avisos à sua medida (temperatura, vento, chuva, stock de um produto, dias sem observações…) use <a href="#alertascfg">Alertas configurados</a>.</p></section>'
      + '<section class="card"><h2>Valores por omissão</h2><form id="fcfg">'
      + '<h3 class="aut-h">Tratamentos</h3><div class="grid2" style="gap:12px">' + campo(c, 'vento_max', 'Vento máximo para tratar (km/h)', 'number') + campo(c, 'temp_max', 'Temperatura máxima para tratar (°C)', 'number') + '</div>'
      + '<h3 class="aut-h">Clima</h3><div class="grid2" style="gap:12px">' + diaMes(c, 'frio_inicio', 'Contar horas de frio desde', 'name') + diaMes(c, 'gd_inicio', 'Contar graus-dia desde', 'name') + '</div>'
      + '<h3 class="aut-h">Custos e vendas</h3><div class="grid2" style="gap:12px">' + campo(c, 'custo_hora', 'Custo por hora da mão de obra, quando o trabalhador não tem o seu (€)', 'number') + campo(c, 'janela_dias', 'Dias entre colheita e venda para valorizar a fruta', 'number') + '</div>'
      + '<h3 class="aut-h">Ecrãs</h3><div class="grid2" style="gap:12px"><label class="lbl">Datas mostradas ao abrir (pode mudar em cada ecrã)<select name="periodo_padrao">' + C.PERIODOS.filter(([k]) => k !== 'datas').map(([k, t]) => '<option value="' + k + '"' + ((c.periodo_padrao || 'tudo') === k ? ' selected' : '') + '>' + t + '</option>').join('') + '</select></label></div>'
      + '<div style="margin-top:14px"><button class="b p" type="submit">Guardar valores</button></div></form></section>' });
  // a caixa das datas fica por cima da página: um clique fora fecha-a (os outros filtros, que estão na página, ficam como estavam)
  if (window.AGDR) (AGDR.sobrepostos = AGDR.sobrepostos || []).push({ abertos: () => document.querySelectorAll('.per-p'), dentro: (t) => !!(t.closest && t.closest('.per')), fecha: (x) => { PERAB = false; try { sessionStorage.setItem('ag:perab', '0'); } catch (e) {} const b = x.parentElement && x.parentElement.querySelector('.fil'); if (b) { b.classList.remove('on'); b.setAttribute('aria-expanded', 'false'); } x.remove(); } });
  // ---------- eventos ----------
  document.addEventListener('click', async (ev) => {
    const b = ev.target.closest('[data-act]'); if (!b) return;
    const act = b.dataset.act, id = b.dataset.id;
    if (AG.ACTS[act]) { await AG.ACTS[act](b, ev); return; }
    if (act === 'fechar') { $('#dlg').close(); return; }
    if (act === 'per-abrir') { PERAB = !PERAB; try { sessionStorage.setItem('ag:perab', PERAB ? '1' : '0'); } catch (x) {} document.querySelectorAll('#view .fbar [data-fch]').forEach((el) => { if (window.AGF) { const st = AGF.estado(el.dataset.fch); st.aberto = PERAB; try { sessionStorage.setItem('ag:f:' + el.dataset.fch, JSON.stringify(st)); } catch (x) {} } }); render(); return; }
    if (act === 'per-q') { PER = { tipo: b.dataset.v }; guardaPer(); render(); return; }
    if (act === 'new-atv') { abrirAtv({ tipo: b.dataset.tipo, data: hoje(), subs: [], prods: [], trab: [], maq: [] }); return; }
    if (act === 'edit-atv') { const a = ST.data.atv.get(id); if (a) abrirAtv(a); return; }
    if (act === 'dup-atv') { const a = ST.data.atv.get(id); if (a) abrirAtv({ ...JSON.parse(JSON.stringify(a)), id: undefined, data: hoje(), fonte: undefined, criado: undefined, criado_por: undefined, por: undefined, rep_ok: undefined }); return; }
    if (act === 'add-ln') { addLn(b.dataset.l); return; }
    if (act === 'rm-ln') { b.closest('.ln').remove(); atualizaCalc(); return; }
    if (act === 'grp') { const g = b.dataset.g; $('#subsel').querySelectorAll('input').forEach((e) => { if (g === '*' || e.dataset.grupo === g) e.checked = true; }); atualizaCalc(); return; }
    if (act === 'del-atv') { $('#dlg').close(); await apagar('atv', edit.id); return; }
    if (act === 'del-gen') { $('#dlg').close(); await apagar(edit._col, edit.id); return; }
    if (act === 'ftipo') { fTipo = b.dataset.v; render(); return; }
    if (act === 'new') { const col = b.dataset.col; abrirForm(col, col === 'compra' || col === 'custo' || col === 'venda' || col === 'inv' ? { data: hoje() } : col === 'tarefa' ? { data: hoje() } : {}); return; }
    if (act === 'edit') { const o = ST.data[b.dataset.col].get(id); if (o && b.dataset.col === 'atv') abrirAtv(o); else if (o) abrirForm(b.dataset.col, o); return; }
    if (act === 't-registar') { const t = ST.data.tarefa.get(id); if (!t) return; if (C.soFora(S(), t)) { toast(C.foraTxt((t.subs || []).map((x) => (ST.data.sub.get(x) || {}).nome).filter(Boolean))); return; } const r = L('trab').find((x) => x.nome && x.nome === t.resp); abrirAtv({ tipo: 'tarefa', operacao: t.titulo, data: hoje(), subs: (t.subs || []).slice(), notas: t.notas || '', prods: [], maq: [], trab: r ? [{ t: r.id, h: N(cfg().mo_horas_dia) || 8 }] : [], tarefa_id: t.id }); return; }
    if (act === 'ver-tipo') { fTipo = b.dataset.v; PAG_ATV = 0; location.hash = 'atividades'; return; } // «Atividades aplicadas» no Início
    if (act === 't-todas') { fTipo = 'tarefa'; PAG_ATV = 0; location.hash = 'atividades'; return; }
    if (act === 't-feita') { const t = ST.data.tarefa.get(id); if (!t) return; await fechaTarefa(t, hoje()); toast('Tarefa feita.' + (N(t.recorrencia) ? ' A próxima ficou marcada.' : '')); return; }
    if (act === 'al-tarefa') { abrirForm('tarefa', { titulo: b.dataset.t, data: hoje() }); return; }
    if (act === 'manut') { const m = ST.data.maq.get(id); if (!m) return; const usadas = N(m.horas_base) + L('atv').reduce((t, a) => t + (a.maq || []).filter((l) => l.m === m.id).reduce((u, l) => u + N(l.h), 0), 0); await gravar('maq', { ...m, ultima_manut_h: Math.round(usadas) }); toast('Manutenção registada às ' + Math.round(usadas) + ' h.'); return; }
    if (act === 'meteo') { await pedirMeteo(b); return; }
    if (act === 'exemplo') { await carregarExemplo(); location.hash = '#painel'; render(); return; }
    if (act === 'demo-entrar') { try { sessionStorage.setItem('ag:demo', '1'); } catch (x) {} location.href = location.pathname + '?demo=1#painel'; return; }
    if (act === 'demo-sair') { let s = null; try { sessionStorage.removeItem('ag:demo'); s = JSON.parse(localStorage.getItem('ag:sb_sess') || 'null'); } catch (x) {} location.href = s ? location.pathname + '#unidades' : location.pathname.replace(/[^/]*$/, '') + 'apresentacao.html'; return; }
    if (act === 'apagar-exemplo') { let n = 0; for (const c of COLS) for (const o of L(c)) if (o.fonte === 'Exemplo') { ST.data[c].delete(o.id); if (ST.db) { try { await ST.db.doc(c + '/' + o.id).delete(); } catch (e) {} } else { ST.tomb[c] = ST.tomb[c] || {}; ST.tomb[c][o.id] = new Date().toISOString(); } n++; } if (!ST.db) { ls.set('tomb', ST.tomb); guardarLocal(); } toast(n + ' registos de exemplo apagados.'); render(); return; }
    if (act === 'importar') { await correrImport(); return; }
    if (act === 'avisos') { await pedirAvisos(b); return; }
    if (act === 'exp') { await exportar(b.dataset.x); return; }
    if (act === 'copiar') { try { await navigator.clipboard.writeText($('#exptxt').value); toast('Copiado.'); } catch (e) { $('#exptxt').select(); toast('Selecione e copie o texto.'); } return; }
  });
  document.addEventListener('change', async (ev) => {
    const e = ev.target;
    for (const fn of AG.ON.change) if (await fn(e)) return;
    if (e.id === 'per-tipo') { const p0 = campanhaAtual(); PER = e.value === 'datas' ? { tipo: 'datas', de: p0.de, ate: p0.ate } : { tipo: e.value }; guardaPer(); render(); return; }
    if (e.id === 'per-de' || e.id === 'per-ate') { let de = ($('#per-de') || {}).value || '', ate = ($('#per-ate') || {}).value || ''; if (de && ate && de > ate) [de, ate] = [ate, de]; PER = { tipo: 'datas', de, ate }; guardaPer(); render(); return; }
    if (e.name === 'operacao' && $('#tanquebox')) { const tb = $('#tanquebox'), so = e.value !== C.OP_TANQUE; tb.hidden = so; tb.style.display = so ? 'none' : 'contents'; }
    if (e.id === 'fsub') { fSub = e.value; render(); return; }
    if (e.id === 'lote') { loteSel = e.value; render(); return; }
    if (e.id === 'reparticao' || e.id === 'invest_modo') { const g = ST.data.cfg.get('geral') || {}; await gravar('cfg', { ...g, id: 'geral', [e.id]: e.value }); return; }
    if (e.dataset && e.dataset.cfgn) { const g = ST.data.cfg.get('geral') || {}; const v = e.type === 'number' ? (e.value === '' ? '' : Number(e.value)) : e.value.trim(); if (e.dataset.cfgn === 'camp_inicio' && v && !/^\d{2}-\d{2}$/.test(v)) return; await gravar('cfg', { ...g, id: 'geral', [e.dataset.cfgn]: v }); toast('Guardado.'); return; }
    if (e.dataset && e.dataset.auto) { const g = ST.data.cfg.get('geral') || {}; await gravar('cfg', { ...g, id: 'geral', auto: { ...(g.auto || {}), [e.dataset.auto]: e.checked } }); return; }
    if (e.id === 'impfile') { await importar(e.files[0]); return; }
    if (e.closest && e.closest('#fatv')) atualizaCalc();
  });
  document.addEventListener('input', (ev) => {
    const e = ev.target;
    for (const fn of AG.ON.input) if (fn(e)) return;
    if (e.id === 'ftxt') { fTxt = e.value; clearTimeout(document.ft); document.ft = setTimeout(() => { const pos = e.selectionStart; render(); const n = $('#ftxt'); if (n) { n.focus(); n.setSelectionRange(pos, pos); } }, 300); return; }
    if (e.closest && e.closest('#fatv')) atualizaCalc();
  });
  // O que se está a escrever num formulário da página não se perde quando a página se redesenha
  // (sincronização, meteorologia, etc.): os formulários alterados voltam a ter os valores escritos.
  document.addEventListener('input', (ev) => { const f = ev.target && ev.target.closest && ev.target.closest('#view form[id]'); if (f) f.dataset.sujo = '1'; }, true);
  document.addEventListener('change', (ev) => { const f = ev.target && ev.target.closest && ev.target.closest('#view form[id]'); if (f) f.dataset.sujo = '1'; }, true);
  const rascunhos = () => { const r = {}; document.querySelectorAll('#view form[id][data-sujo="1"]').forEach((f) => { const v = {}; f.querySelectorAll('[name]').forEach((e) => { if (e.type !== 'file' && e.type !== 'submit' && e.type !== 'button') v[e.name] = e.type === 'checkbox' || e.type === 'radio' ? e.checked : e.value; }); r[f.id] = v; }); return r; };
  const repor = (r) => Object.entries(r).forEach(([id, v]) => { const f = document.getElementById(id); if (!f || !f.closest('#view')) return; f.querySelectorAll('[name]').forEach((e) => { if (!(e.name in v)) return; if (e.type === 'checkbox' || e.type === 'radio') e.checked = v[e.name]; else if (e.type !== 'file') e.value = v[e.name]; }); f.dataset.sujo = '1'; });
  // e o cursor volta ao campo e à posição em que estava: quem está a escrever continua sem dar por nada (no telemóvel o teclado não se fecha)
  const mesmoNome = (f, n) => [...f.querySelectorAll('[name]')].filter((x) => x.name === n);
  const emEscrita = () => { const e = document.activeElement, f = e && e.name && /^(INPUT|TEXTAREA)$/.test(e.tagName) && !/^(checkbox|radio|file|submit|button|range|color)$/.test(e.type) && !e.classList.contains('cb-in') && e.closest('#view form[id]'); if (!f) return null; let s = null; try { s = [e.selectionStart, e.selectionEnd]; } catch (x) { /* números e datas não têm cursor */ } return { f: f.id, n: e.name, i: mesmoNome(f, e.name).indexOf(e), s }; };
  const continuarAEscrever = (r) => { if (!r || (document.activeElement && document.activeElement !== document.body)) return; const f = document.getElementById(r.f), e = f && f.closest('#view') && mesmoNome(f, r.n)[r.i]; if (!e || e.disabled) return; e.focus({ preventScroll: true }); if (r.s && r.s[0] != null) try { e.setSelectionRange(r.s[0], r.s[1]); } catch (x) { /* idem */ } };
  document.addEventListener('submit', async (ev) => {
    const f = ev.target; ev.preventDefault();
    if (AG.ON.submit[f.id]) { await AG.ON.submit[f.id](f, ev); return; }
    if (f.id === 'fatv') { const o = lerForm(); if (!o.data) { toast('Indique a data.'); return; } if (recusaDatas(f, o, 'atv')) return; const { _col, ...rest } = o; if (rest.tipo === 'rega' && rest.operacao !== C.OP_TANQUE) { delete rest.deposito_fert; delete rest.volume_l; } if (rest.tipo === 'analise' && rest.tipo_analise) rest.operacao = C.opAnalise(rest.tipo_analise); if (recusaFora('atv', rest)) return; if (AG.antesGravarAtv) { try { await AG.antesGravarAtv(rest); } catch (e) { if (e && e.cancelado) return; toast('Não consegui preparar os produtos: ' + (e.message || e)); return; } } $('#dlg').close(); await gravar('atv', rest); toast('Registo guardado.'); return; }
    if (f.id === 'fgen') {
      const o = { ...edit }; const col = o._col; delete o._col;
      f.querySelectorAll('[name]').forEach((e) => { o[e.name] = e.type === 'number' ? (e.value === '' ? '' : Number(e.value)) : e.value; });
      if (col === 'regra' && /Stock/.test(o.parametro || '') && !o.prod) { const x = f.querySelector('[name="prod"]'); if (x) x.focus(); toast('Escolha o produto deste alerta de stock.'); return; }
      f.querySelectorAll('.subsel[data-name]').forEach((box) => { o[box.dataset.name] = [...box.querySelectorAll('input:checked')].map((x) => x.value); });
      if (col === 'tarefa' && !o.estado) o.estado = 'aberta';
      if (recusaDatas(f, o, col) || recusaFora(col, o)) return;
      // o IVA é sempre indicado por quem regista (uma venda antiga ainda sem taxa pode guardar-se como estava)
      if (IVA_REG.includes(col) && N(o.valor) && C.vazio(o.iva) && !(o.id && ST.data[col].get(o.id) && C.vazio(ST.data[col].get(o.id).iva))) { const x = f.querySelector('[name="iva"]'); if (x) x.focus(); toast('Indique a taxa de IVA (0 se não tiver IVA).'); return; }
      if (window.AG && AG.antesGravarGen) AG.antesGravarGen(col, o);
      if (window.AG && AG.antesRepetido && !(await AG.antesRepetido(col, o))) return;
      if (window.AG && AG.antesGravarPreco && (await AG.antesGravarPreco(col, o)) === false) return;
      $('#dlg').close(); await gravar(col, o); toast('Guardado.'); return;
    }
    if (f.id === 'fcfg') { const g = ST.data.cfg.get('geral') || {}; const o = { ...g, id: 'geral' }; f.querySelectorAll('[name]').forEach((e) => { o[e.name] = e.type === 'number' ? Number(e.value) : e.value.trim(); }); if (window.AG && AG.antesGravarPreco && (await AG.antesGravarPreco('cfg', o)) === false) return; await gravar('cfg', o); toast('Definições guardadas.'); return; }
    if (f.id === 'fchat') { await perguntar(); return; }
  });

  // ---------- assistente, previsão e avisos ----------
  async function amostra() { try { return window.claude && window.claude.use ? await window.claude.use('sample') : null; } catch (e) { return null; } }
  async function perguntar() {
    const q = ($('#pergunta').value || '').trim(); if (!q) return;
    const web = $('#websearch') && $('#websearch').checked;
    const sample = await amostra();
    if (!sample) { toast('O assistente não está disponível nesta vista.'); return; }
    chat.push({ r: 'u', t: q }); const resp = { r: 'a', t: 'A pensar…' }; chat.push(resp); render();
    const hist = chat.slice(0, -1).map((m) => ({ role: m.r === 'u' ? 'user' : 'assistant', content: m.t }));
    hist[hist.length - 1] = { role: 'user', content: 'És um técnico agrícola português experiente em pomóideas, prunóideas e vinha. Responde em português de Portugal, de forma prática e curta. Baseia-te nestes dados da exploração quando forem relevantes; não inventes números.\n\nDADOS:\n' + resumo() + '\n\nPERGUNTA: ' + q };
    try {
      const r = await sample(hist, { webSearch: !!web, onText: ({ text }) => { resp.t = text; const box = $('#chatbox'); if (box && box.lastElementChild) box.lastElementChild.textContent = text; } });
      resp.t = r.text; resp.src = r.sources || [];
    } catch (e) { resp.t = e && e.code === 'rate_limited' ? 'Limite de pedidos atingido. Tente daqui a pouco.' : 'Não foi possível obter resposta (' + ((e && e.code) || 'erro') + ').'; }
    render();
  }
  async function meteoOpen(c, h) {
    const j = async (u) => { const r = await fetch(u); if (!r.ok) throw { code: 'http_' + r.status }; return r.json(); };
    let lat = N(c.lat), lon = N(c.lon), local = c.localidade;
    if (!lat || !lon) {
      const nome = String(c.localidade || '').split(',')[0].trim(); if (!nome) throw { code: 'indique a localidade da unidade em Definições' };
      const g = await j('https://geocoding-api.open-meteo.com/v1/search?count=5&language=' + INTL.lingua + '&format=json&name=' + encodeURIComponent(nome));
      const r0 = (g.results || []).find((x) => x.country_code === INTL.atual().pais) || (g.results || [])[0];
      if (!r0) throw { code: 'não encontrei a localidade «' + nome + '»' };
      lat = r0.latitude; lon = r0.longitude; local = r0.name + (r0.admin1 ? ', ' + r0.admin1 : '');
    }
    const f = await j('https://api.open-meteo.com/v1/forecast?latitude=' + lat + '&longitude=' + lon + '&daily=temperature_2m_max,temperature_2m_min,precipitation_sum,wind_speed_10m_max,relative_humidity_2m_mean,et0_fao_evapotranspiration&hourly=temperature_2m&past_days=92&forecast_days=7&timezone=' + encodeURIComponent(INTL.atual().fuso));
    const D = f.daily || {};
    const todos = (D.time || []).map((t, i) => ({ data: t, tmin: D.temperature_2m_min[i], tmax: D.temperature_2m_max[i], chuva_mm: D.precipitation_sum[i], vento_kmh: D.wind_speed_10m_max[i], humidade: D.relative_humidity_2m_mean ? D.relative_humidity_2m_mean[i] : null, et0: D.et0_fao_evapotranspiration ? D.et0_fao_evapotranspiration[i] : null }));
    const yh = +h.slice(0, 4), desde = (md) => { const a = yh + '-' + md; return a <= h ? a : (yh - 1) + '-' + md; }; // a última vez que esse dia passou
    const fd = desde(c.frio_inicio || '11-01'), gdd = desde(c.gd_inicio || '03-01');
    const ontem = C.addDays(h, -1);
    let horasFrio = 0, gdv = 0, cobre = '';
    const H = f.hourly || {};
    (H.time || []).forEach((t, i) => { const d = t.slice(0, 10); if (d >= fd && d <= ontem && H.temperature_2m[i] != null && H.temperature_2m[i] <= 7.2) horasFrio++; });
    todos.forEach((d) => { if (d.data >= gdd && d.data <= ontem && d.tmax != null) gdv += Math.max(0, (d.tmax + d.tmin) / 2 - 10); });
    const ini = (D.time || [])[0] || h;
    if (fd < ini || gdd < ini) {
      try {
        const arcIni = fd < gdd ? fd : gdd, arcFim = C.addDays(ini, -1);
        if (arcIni <= arcFim) {
          const a = await j('https://archive-api.open-meteo.com/v1/archive?latitude=' + lat + '&longitude=' + lon + '&start_date=' + arcIni + '&end_date=' + arcFim + '&daily=temperature_2m_max,temperature_2m_min&hourly=temperature_2m&timezone=' + encodeURIComponent(INTL.atual().fuso));
          (a.hourly && a.hourly.time || []).forEach((t, i) => { const d = t.slice(0, 10); if (d >= fd && a.hourly.temperature_2m[i] != null && a.hourly.temperature_2m[i] <= 7.2) horasFrio++; });
          (a.daily && a.daily.time || []).forEach((t, i) => { if (t >= gdd && a.daily.temperature_2m_max[i] != null) gdv += Math.max(0, (a.daily.temperature_2m_max[i] + a.daily.temperature_2m_min[i]) / 2 - 10); });
        }
      } catch (e) { cobre = 'parcial'; }
    }
    return { dias: todos.filter((d) => d.data >= h), fonte: 'https://open-meteo.com/', local, lat, lon, obtido: new Date().toISOString(), localidade: c.localidade, frio: { desde: fd, horas: horasFrio }, gd: { desde: gdd, valor: Math.round(gdv) }, cobertura: cobre };
  }
  async function pedirMeteo(b) {
    const c = cfg(), h = hoje();
    b.disabled = true; b.textContent = 'A obter a previsão…';
    try {
      let m = null;
      try { m = await meteoOpen(c, h); } catch (e) { if (!CLAUDE) throw e; }
      if (!m) {
        const sample = await amostra(); if (!sample) throw { code: 'sem_servico' };
        const v = await sample.json('Pesquisa na web a previsão meteorológica diária para ' + c.localidade + ' para os 7 dias a partir de ' + h + ' (de preferência IPMA). Responde só com JSON: {"fonte":"URL https da fonte","dias":[{"data":"AAAA-MM-DD","tmin":número °C,"tmax":número °C,"chuva_mm":número,"vento_kmh":número,"humidade":número %}]}', { webSearch: true });
        if (!v || !Array.isArray(v.dias) || !v.dias.length) throw { code: 'sem_dados' };
        m = { dias: v.dias.filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(String(d.data))).map((d) => ({ data: String(d.data), tmin: N(d.tmin), tmax: N(d.tmax), chuva_mm: N(d.chuva_mm), vento_kmh: N(d.vento_kmh), humidade: N(d.humidade) })), fonte: String(v.fonte || ''), obtido: new Date().toISOString(), localidade: c.localidade };
      }
      await gravar('cfg', { id: 'meteo', ...m });
      toast('Previsão atualizada.');
    } catch (e) { const k = String((e && e.code) || ''); toast(/localidade/.test(k) ? 'Não foi possível obter a previsão: ' + k + '.' : 'Não foi possível obter a previsão. Verifique a ligação à Internet e tente outra vez.'); }
    b.disabled = false; b.textContent = 'Atualizar previsão';
  }
  // Previsão atualizada sozinha ao abrir (ou recarregar) os menus que a usam; no máximo uma vez a cada 15 minutos.
  let meteoUlt = 0;
  async function meteoAuto(forcar) {
    if (DEMO || CLAUDE || !navigator.onLine) return; const c = cfg(); if (!c.localidade && !N(c.lat)) return;
    const m = meteo(), idade = m && m.obtido ? Date.now() - Date.parse(m.obtido) : Infinity;
    if ((!forcar && idade < 15 * 60e3) || Date.now() - meteoUlt < 60e3) return; meteoUlt = Date.now();
    try { const n = await meteoOpen(c, hoje()); if (n) await gravar('cfg', { id: 'meteo', ...n }); } catch (e) { /* sem rede: fica a última previsão */ }
  }
  async function pedirAvisos(b) {
    const sample = await amostra(); if (!sample) { toast('A pesquisa não está disponível nesta vista.'); return; }
    const culturas = [...new Set(L('sub').map((s) => s.cultura).filter(Boolean))].join(', ');
    b.disabled = true; b.textContent = 'A pesquisar…';
    try {
      const r = await sample('Pesquisa os avisos agrícolas mais recentes (estações de avisos da DRAP ou DGAV) para a região de ' + cfg().localidade + ' e para estas culturas: ' + culturas + '. Resume em português de Portugal, em pontos curtos: o aviso, a cultura, a data e o que recomenda fazer. Indica a data de cada aviso.', { webSearch: true });
      const box = $('#avisosbox'); if (box) { box.replaceChildren(); const h3 = document.createElement('h3'); h3.textContent = 'Avisos agrícolas'; h3.style.marginTop = '16px'; const p = document.createElement('div'); p.className = 'msg a'; p.textContent = r.text; box.append(h3, p); (r.sources || []).filter((s) => String(s.url).startsWith('https://')).forEach((s) => { const a = document.createElement('a'); a.href = s.url; a.textContent = s.title || s.url; a.style.display = 'block'; a.style.fontSize = '13px'; box.appendChild(a); }); }
    } catch (e) { toast('Não foi possível obter os avisos (' + ((e && e.code) || 'erro') + ').'); }
    b.disabled = false; b.textContent = 'Avisos agrícolas da região';
  }

  // ---------- exportar e importar ----------
  const csv = (rows) => rows.map((r) => r.map((v) => { const s = String(v == null ? '' : v); return /[";,\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }).join(INTL.sepCsv())).join('\n');
  async function exportar(x) {
    const c = cfg(), y = campanhaAtual(), Sx = S(), ix = C.index(Sx), st = C.stock(Sx);
    let nome = '', txt = '';
    const n2 = (v) => INTL.dec(Math.round(N(v) * 100) / 100);
    const eI = C.ivaOn(c) ? 'com IVA (€)' : 'sem IVA (€)';
    if (x === 'caderno') { nome = 'caderno-de-campo-' + C.ficheiro(y) + '.csv'; let n = 0; const rows = [['Aplicação n.º', 'Data', 'Tipo', 'Subparcelas', 'Área (ha)', 'Produto', 'Substância ativa', 'Quantidade', 'Unidade', 'Dose/ha', 'Calda (L)', 'IS (dias)', 'Alvo', 'Operadores', 'Máquinas', 'Temp. (°C)', 'Vento (km/h)']]; Sx.atv.filter((a) => (a.prods || []).length && C.inCamp(a.data, y, c)).sort((a, b) => String(a.data || '').localeCompare(String(b.data || ''))).forEach((a) => { const ar = C.areaSubs(a.subs, ix); n++; (a.prods || []).forEach((l) => { const p = ix.prod[l.p] || {}; rows.push([n, a.data, C.TIPOS[a.tipo], (a.subs || []).map((s) => (ix.sub[s] || {}).nome).join(' + '), n2(ar), p.nome, p.substancia || '', n2(l.q), p.unidade || '', ar ? n2(l.q / ar) : '', a.calda || '', C.isSubs(p, a.subs, ix) || '', a.alvo || '', (a.trab || []).map((t) => (ix.trab[t.t] || {}).nome).join(' + '), (a.maq || []).map((m) => (ix.maq[m.m] || {}).nome).join(' + '), a.temp || '', a.vento || '']); }); }); txt = csv(rows); }
    if (x === 'atividades') { nome = 'atividades-' + C.ficheiro(y) + '.csv'; const rows = [['Data', 'Tipo', 'Operação', 'Subparcelas', 'Produtos', 'Horas mão de obra', 'Horas máquinas', 'Custo ' + eI, 'kg colhidos', 'Lote', 'Notas']]; Sx.atv.filter((a) => C.inCamp(a.data, y, c)).sort((a, b) => String(a.data || '').localeCompare(String(b.data || ''))).forEach((a) => rows.push([a.data, C.TIPOS[a.tipo], a.operacao || '', (a.subs || []).map((s) => (ix.sub[s] || {}).nome).join(' + '), (a.prods || []).map((l) => (ix.prod[l.p] || {}).nome + ' ' + l.q).join(' + '), n2((a.trab || []).reduce((t, l) => t + N(l.h), 0)), n2((a.maq || []).reduce((t, l) => t + N(l.h), 0)), n2(vN(C.custoAtv(a, ix, st, c).total, C.custoAtv(a, ix, st, c).total_iva)), a.kg || '', a.lote || '', a.notas || ''])); txt = csv(rows); }
    if (x === 'rentab') { nome = 'rentabilidade-' + C.ficheiro(y) + '.csv'; const r = C.rentabVer(Sx, y, c); const rows = [['Subparcela', 'Cultura', 'Área (ha)', 'kg', 'Receita ' + eI, 'Produtos', 'Mão de obra', 'Equipamentos', 'Serviços', 'Infraestrutura', 'Outros', 'Amortizações', 'Gerais repartidos', 'Despesa ' + eI, 'Resultado ' + eI, 'Resultado/ha', 'Custo €/kg']]; r.rows.forEach((s) => rows.push([s.nome, s.cultura, n2(s.area), Math.round(s.kg), n2(s.receita), n2(s.pr), n2(s.mo), n2(s.eq), n2(s.sv), n2(s.inf), n2(s.out), n2(s.am), n2(s.rep), n2(s.despesa), n2(s.resultado), n2(s.res_ha), s.kg ? String(Math.round(s.custo_kg * 1000) / 1000).replace('.', ',') : ''])); rows.push(['Custos gerais não repartidos', '', '', '', '', '', '', '', '', '', '', '', '', r.modo === 'nao' ? n2(r.geralTot) : '0']); rows.push(['Exploração', '', n2(r.area), '', n2(r.receitaVendas), '', '', '', '', '', '', '', '', n2(r.despesaTotal), n2(r.resultado), n2(r.res_ha)]); txt = csv(rows); }
    if (x === 'stock') { nome = 'inventario.csv'; const rows = [['Produto', 'Tipo', 'Unidade', 'Entradas', 'Gasto', 'Stock', 'Preço médio ' + eI, 'Valor ' + eI]]; const tS = C.taxasStock(Sx, c); Object.values(st).forEach((r) => rows.push([r.p.nome, r.p.tipo || '', r.p.unidade || '', n2(r.ent), n2(r.sai), n2(r.stock), n2(vN(r.pm, C.comIva(r.pm, tS(r.p)))), n2(vN(r.valor, C.comIva(r.valor, tS(r.p))))])); txt = csv(rows); }
    if (x === 'transacoes') { nome = 'transacoes-' + C.ficheiro(y) + '.csv'; const rows = [['Data', 'Tipo', 'Categoria', 'Descrição', 'Subparcelas', 'Entrada ' + eI, 'Saída ' + eI]]; const tC = C.taxasCompra(Sx, c), ci = (v, t) => n2(vN(N(v), C.comIva(v, t))), sn = (ids) => (ids || []).map((s) => (ix.sub[s] || {}).nome).join(' + ');
      Sx.venda.filter((v) => C.inCamp(v.data, y, c)).forEach((v) => rows.push([v.data, 'Venda', v.fruta || '', (v.doc || '') + ' ' + (v.cliente || ''), v.sub ? sn([v.sub]) : '', ci(v.valor, C.ivaVenda(v, c)), '']));
      Sx.receita.filter((v) => C.inCamp(v.data, y, c)).forEach((v) => rows.push([v.data, 'Outra receita', v.tipo || '', v.desc || '', sn(v.subs), ci(v.valor, C.ivaReceita(v, c)), '']));
      Sx.compra.filter((v) => C.inCamp(v.data, y, c)).forEach((v) => rows.push([v.data, 'Compra', (ix.prod[v.prod] || {}).tipo || '', ((ix.prod[v.prod] || {}).nome || '') + ' ' + (v.fornecedor || ''), '', '', ci(v.valor, tC(v))]));
      Sx.custo.filter((v) => C.inCamp(v.data, y, c)).forEach((v) => rows.push([v.data, 'Custo', v.cat || '', v.desc || '', sn(v.subs), '', N(v.valor_iva) > 0 ? n2(vN(N(v.valor), N(v.valor_iva))) : ci(v.valor, C.ivaCusto(v, c))]));
      Sx.inv.filter((v) => C.inCamp(v.data, y, c)).forEach((v) => rows.push([v.data, 'Investimento', v.cat || '', v.desc || '', sn(v.subs), '', ci(v.valor, C.ivaInv(v, c))]));
      Sx.atv.filter((a) => C.inCamp(a.data, y, c) && N(a.servico)).forEach((a) => rows.push([a.data, 'Serviço contratado', C.TIPOS[a.tipo], a.operacao || '', sn(a.subs), '', n2((({ sv, sv_iva }) => vN(sv, sv_iva))(C.custoAtv(a, ix, st, c)))]));
      rows.splice(1, rows.length - 1, ...rows.slice(1).sort((p, q) => String(p[0]).localeCompare(q[0]))); txt = csv(rows); }
    if (x === 'backup') { nome = 'agrodr-copia-' + hoje() + '.json'; const o = { versao: 1, criado: new Date().toISOString(), dados: {} }; COLS.forEach((k) => { o.dados[k] = L(k); }); txt = JSON.stringify(o); }
    const conteudo = (nome.endsWith('.csv') ? '\ufeff' : '') + txt;
    if (!CLAUDE) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([conteudo], { type: nome.endsWith('.csv') ? 'text/csv;charset=utf-8' : 'application/json' })); a.download = nome; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000); toast('Ficheiro ' + nome + ' descarregado.'); return; }
    let dl = null; try { dl = await window.claude.use('downloads'); } catch (e) { dl = null; }
    if (dl) { try { await dl.save({ filename: nome, data: conteudo }); toast('Ficheiro ' + nome + ' pronto.'); return; } catch (e) {} }
    const t = $('#exptxt'); t.hidden = false; t.value = txt; $('#expcopy').hidden = false; toast('Copie o texto e cole num ficheiro ' + nome + '.');
  }
  // Aceita JSON simples ou comprimido com gzip (.json.gz), para extrações grandes do sistema anterior.
  async function lerTexto(file) {
    const cab = new Uint8Array(await file.slice(0, 2).arrayBuffer());
    if (cab[0] === 0x1f && cab[1] === 0x8b && typeof DecompressionStream !== 'undefined') return new Response(file.stream().pipeThrough(new DecompressionStream('gzip'))).text();
    return file.text();
  }
  async function importar(file) {
    if (!file) return;
    let W; try { W = JSON.parse(await lerTexto(file)); } catch (e) { ST.imp = { msg: 'O ficheiro não é JSON válido.' }; render(); return; }
    importarObj(W);
  }
  function importarObj(W) {
    let lotes = null, apagarIds = null;
    if (W && W.versao && W.dados) lotes = W.dados;
    else if (window.WCI && WCI.e(W)) { const r = WCI.converter(W, S()); lotes = r.lotes; apagarIds = r.apagar; }
    else if (window.WCI && WCI.eCat && WCI.eCat(W)) { lotes = WCI.catalogo(W, S()).lotes; }
    else if (W && W.subparcelas && W.custos && W.colheitas) lotes = C.fromRelatorio(W);
    if (!lotes) { ST.imp = { msg: 'Não reconheço este ficheiro: esperava uma extração de dados agrícolas ou uma cópia de segurança do AgroDR.' }; render(); return; }
    const total = Object.entries(lotes).reduce((t, [k, a]) => t + (COLS.includes(k) && Array.isArray(a) ? a.length : 0), 0);
    ST.imp = { lotes, apagar: apagarIds, total, n: 0, estado: 'pronto', msg: (apagarIds ? 'Extração completa. ' : '') + 'Encontrei ' + total + ' registos: ' + Object.entries(lotes).filter(([k, a]) => COLS.includes(k) && Array.isArray(a) && a.length).map(([k, a]) => INTL.t(C.nq(a.length, ...(NOME_COL[k] || ['outro registo', 'outros registos'])))).join(', ') + '. Os registos com o mesmo identificador são substituídos.' };
    render();
  }
  const NOME_COL = { sub: ['subparcela', 'subparcelas'], parc: ['parcela', 'parcelas'], zona: ['zona', 'zonas'], atv: ['atividade', 'atividades'], prod: ['produto', 'produtos'], compra: ['compra', 'compras'], venda: ['venda', 'vendas'], receita: ['receita', 'receitas'], custo: ['custo', 'custos'], inv: ['investimento', 'investimentos'], trab: ['trabalhador', 'trabalhadores'], maq: ['máquina', 'máquinas'], tarefa: ['tarefa', 'tarefas'], setor: ['setor de rega', 'setores de rega'], contador: ['contador', 'contadores'], ent: ['entidade', 'entidades'], doc: ['documento', 'documentos'], oper: ['operação', 'operações'], rec: ['recomendação', 'recomendações'], anexo: ['anexo', 'anexos'], regra: ['alerta', 'alertas'], presenca: ['presença', 'presenças'], acerto: ['acerto de colheita', 'acertos de colheita'], fixo: ['custo que se repete', 'custos que se repetem'], orcam: ['orçamento', 'orçamentos'], entrega: ['entrega de embalagens', 'entregas de embalagens'], lcompra: ['item da lista de compras', 'itens da lista de compras'], cfg: ['definição', 'definições'] };
  async function correrImport() {
    const I = ST.imp; if (!I || I.estado !== 'pronto') return;
    I.estado = 'a importar'; render();
    // Importar outra vez não perde as cópias dos anexos já guardadas neste dispositivo ou na base de dados.
    (I.lotes.anexo || []).forEach((o) => { const ex = ST.data.anexo && ST.data.anexo.get(o.id); if (ex) ['idb', 'sb', 'tamanho', 'mime'].forEach((k) => { if (ex[k] != null && ex[k] !== '' && (k === 'idb' || k === 'sb' || o[k] == null || o[k] === '')) o[k] = ex[k]; }); });
    if (I.apagar) for (const [k, ids] of Object.entries(I.apagar)) for (const id of ids || []) { if (ST.db) await apagar(k, id); else if (ST.data[k] && ST.data[k].has(id)) { ST.data[k].delete(id); ST.tomb[k] = ST.tomb[k] || {}; ST.tomb[k][id] = new Date().toISOString(); HOOK.gravou.forEach((f) => { try { f(k, id, true); } catch (e) {} }); } }
    if (!ST.db) {
      // Em lote: grava tudo de uma vez neste dispositivo e marca para a base de dados.
      const agora = new Date().toISOString();
      for (const [k, arr] of Object.entries(I.lotes)) { if (!COLS.includes(k) || !Array.isArray(arr)) continue; for (const o of arr) { const id = o.id || uid(); ST.data[k].set(id, { ...JSON.parse(JSON.stringify({ ...o, id: undefined })), id, atualizado: agora }); if (ST.tomb[k]) delete ST.tomb[k][id]; HOOK.gravou.forEach((f) => { try { f(k, id); } catch (e) {} }); I.n++; } if (I.n % 500 < arr.length) { render(); await new Promise((r) => setTimeout(r, 0)); } }
      ls.set('tomb', ST.tomb); guardarLocal();
    } else for (const [k, arr] of Object.entries(I.lotes)) { if (!COLS.includes(k) || !Array.isArray(arr)) continue; for (const o of arr) { await gravar(k, o, { repor: 1 }); I.n++; await new Promise((r) => setTimeout(r, 40)); } }
    I.estado = 'feito'; render(); toast('Importação concluída: ' + C.nq(I.n, 'registo', 'registos') + '.');
  }
    const AG = (window.AG = { usaveis, emUso, nomeUso, recusaFora, quando, quandoTxt, lerAtv: () => lerForm(), abrirAtv, meteoAuto, swExp, APOIO, DEMO, importarObj, recusaDatas, IDB, ST, COLS, HOOK, L, S, cfg, hoje, uid, esc, $, gravar, apagar, render, agendar, toast, RENDER, VIEWS, SCH, fmt0, fmt1, fmt2, fmt3, eur, eur2, eurS, cls, kpi, vazio, barrasDiv, campSelect, campanhaAtual, subsTags, tabelaGen, abrirForm, abrirAtv, ls, N, CLAUDE, meteo, guardarLocal, limparLocal, ACTS: {}, ON: { change: [], input: [], submit: {} }, get edit() { return edit; }, setEdit: (x) => { edit = x; } });
    Object.assign(AG.ACTS, AL_ACTS); AG.txtPt = txtPt; AG.dataPt = dataPt; AG.dataHora = dataHora; AG.alAtivo = alAtivo; AG.alEstado = alEstado; AG.vista = vista;
  Object.assign(AG.ACTS, ACTS_REG);
  AG.ON.change.push((e) => { if (e.id !== 'atv-por') return false; POR_ATV = Number(e.value) || 10; ls.set('por_pag', POR_ATV); PAG_ATV = 0; render(); return true; });
  iniciar();
  // Os módulos carregados depois de app.js (entrada, contas, unidades…) só existem no fim do carregamento da página:
  // desenhar de novo nessa altura, para não ficar a página errada (por exemplo, o Início em vez de «Entrar» sem sessão).
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => render()); else setTimeout(() => render(), 0);
}
