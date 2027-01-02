// AgroDR — moldura da aplicação: ícones, menu lateral por secções, barra superior e menu «Novo registo».
(function () {
  const AGDR = (window.AGDR = window.AGDR || {});
  // Ícones de traço (24×24). Desenhados para o AgroDR.
  const P = {
    inicio: 'M3 11 12 4l9 7M5 10v10h5v-6h4v6h5V10',
    funil: 'M3 4h18l-7 8.5V19l-4 2v-8.5z',
    partilhar: 'M18 8a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM6 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM18 22a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM8.6 13.5l6.8 4M15.4 6.5l-6.8 4',
    casa: 'M3 21h18M5 21V10l7-5 7 5v11M9 21v-6h6v6M3 11l9-7 9 7',
    servicos: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3 12h18M12 3c2.5 2.5 3.8 5.5 3.8 9s-1.3 6.5-3.8 9M12 3c-2.5 2.5-3.8 5.5-3.8 9s1.3 6.5 3.8 9',
    pontos: 'M4.5 12a1.5 1.5 0 1 0 3 0 1.5 1.5 0 0 0-3 0zM10.5 12a1.5 1.5 0 1 0 3 0 1.5 1.5 0 0 0-3 0zM16.5 12a1.5 1.5 0 1 0 3 0 1.5 1.5 0 0 0-3 0z',
    clima: 'M7 18h10a4 4 0 0 0 .5-7.97A5.5 5.5 0 0 0 7 9.5 4.25 4.25 0 0 0 7 18zM8 21l1-2M12 21l1-2M16 21l1-2',
    rega: 'M12 21v-8M12 13c-3-2-6-2-8-1M12 13c3-2 6-2 8-1M12 13c-1-3-1-6 0-9M12 13c1-3 3-5 6-6M12 13c-1-3-3-5-6-6M4 4l.01 0M20 4l.01 0M2 8l.01 0M22 8l.01 0',
    fertilizacao: 'M7 3h10l2 5v11a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V8zM5 8h14M9 16c0-3 2-5 6-5-0 4-2 6-6 5zM9 16l3-3',
    fitossanidade: 'M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6zM12 9v6M9 12h6',
    atividades: 'M9 4h6v3H9zM7 5H5v16h14V5h-2M8 11h8M8 15h8M8 19h5',
    custos: 'M15.5 7.5A5 5 0 1 0 15.5 16.5M6 10.5h7M6 13.5h7M18 4l2 2-2 2M20 6h-3',
    maodeobra: 'M6 9h12M8 9a4 4 0 0 0 8 0M7 9c0-3 2-5 5-5s5 2 5 5M4 21c1-4 4-6 8-6s7 2 8 6',
    relatorios: 'M6 3h9l4 4v14H6zM14 3v5h5M9 17v-3M12 17v-6M15 17v-4',
    definicoes: 'M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM19.4 15a1.6 1.6 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.6 1.6 0 0 0-2.7 1.1V21a2 2 0 1 1-4 0v-.1a1.6 1.6 0 0 0-2.7-1.1l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1A1.6 1.6 0 0 0 3.6 15H3a2 2 0 1 1 0-4h.1a1.6 1.6 0 0 0 1.1-2.7l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1A1.6 1.6 0 0 0 9.7 3.6V3a2 2 0 1 1 4 0v.1a1.6 1.6 0 0 0 2.7 1.1l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.6 1.6 0 0 0 1.1 2.7H21a2 2 0 1 1 0 4h-.1a1.6 1.6 0 0 0-1.5 1.3z',
    ficheiros: 'M20 11.5 12.5 19a5 5 0 0 1-7-7L13 4.5a3.3 3.3 0 0 1 4.7 4.7L10.2 16.7a1.7 1.7 0 0 1-2.4-2.4L14.5 7.6',
    sino: 'M6 16V11a6 6 0 1 1 12 0v5l2 2H4zM10 20a2 2 0 0 0 4 0',
    livro: 'M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2zM4 21V5M8 7h7M8 11h7',
    assistente: 'M4 5h16v11H8l-4 4zM8 9h8M8 12h5',
    mapa: 'M9 4 3 6v14l6-2 6 2 6-2V4l-6 2zM9 4v14M15 6v14',
    tarefa: 'M6 4h12a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM9 2.5h6v3H9zM7.5 11l1.5 1.5L11.5 10M14 11.5h3M7.5 16.5 9 18l2.5-2.5M14 17h3',
    observacao: 'M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13zM15.5 15.5 21 21M7 10.5h7M10.5 7v7',
    operacao: 'M3 17a3 3 0 1 0 6 0 3 3 0 0 0-6 0zM15 18a2 2 0 1 0 4 0 2 2 0 0 0-4 0zM6 14V8h6l2 4h5v6M9 17h6M12 8V5h3',
    pulverizacao: 'M9 9h6v12H9zM12 9V6M10 6h4M14 6h3l2-2M17 9l3 2M17 7l4 0M12 13v5M10 15.5h4',
    biologico: 'M12 7a3 3 0 0 0-3 3v4a3 3 0 0 0 6 0v-4a3 3 0 0 0-3-3zM9 11H5M15 11h4M9 15H6l-2 2M15 15h3l2 2M10 7 8 4M14 7l2-3M12 10v7',
    analise: 'M9 3h6M10 3v6L5 19a1.5 1.5 0 0 0 1.3 2h11.4A1.5 1.5 0 0 0 19 19l-5-10V3M7.5 14h9',
    colheita: 'M3 9h18l-2 11H5zM7 9V6M12 9V5M17 9V6M7 13h10M8 16.5h8',
    plano_fert: 'M5 4h14v17H5zM9 2v4M15 2v4M5 9h14M9 15c0-2 1.5-3.5 4-3.5 0 2.5-1.5 4-4 3.5z',
    tanque: 'M6 5h12v13a3 3 0 0 1-3 3H9a3 3 0 0 1-3-3zM6 10h12M10 14h4M12 2v3',
    contador: 'M12 4a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 13l4-4M7 13h1M16 13h1M12 8v1',
    parcela: 'M4 7l8-4 8 4-8 4zM4 7v10l8 4 8-4V7M12 11v10',
    zona: 'M4 4h16v16H4zM4 12h16M12 4v16',
    mais: 'M12 5v14M5 12h14',
    seta: 'M9 6l6 6-6 6',
    menu: 'M4 6h16M4 12h16M4 18h16',
    recomendacao: 'M5 4h10l4 4v12H5zM14 4v5h5M8 13l2 2 5-5',
    sair: 'M15 4h4v16h-4M10 8l-4 4 4 4M6 12h10',
    catalogos: 'M4 4h5v16H4zM9 4h4v16H9zM14.6 5.3l3.9-1.1 3.9 15.4-3.9 1.1zM6 8h1M11 8h0M6 16h1',
    armadilha: 'M3 18 12 5l9 13zM7.5 18 12 11.5l4.5 6.5M12 5V2.5M9 21h6',
    planta: 'M12 21v-9M12 12c0-4 3-7 8-7 0 5-3 7-8 7zM12 14.5c0-3-2.5-5.5-7-5.5 0 4 2.5 5.5 7 5.5zM8 21h8',
    semente: 'M12 3c4 3 6 7 6 10a6 6 0 0 1-12 0c0-3 2-7 6-10zM12 9v10M12 13l-2.5-2M12 16l2.5-2',
    caixa: 'M3 7.5 12 3l9 4.5v9L12 21l-9-4.5zM3 7.5l9 4.5 9-4.5M12 12v9M7.5 5.2l9 4.6',
    fatura: 'M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6M9 16h3.5',
    ler: 'M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4M7 12h10M9 8.5h6M9 15.5h6',
    suporte: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM5.6 5.6l3.6 3.6M14.8 14.8l3.6 3.6M18.4 5.6l-3.6 3.6M9.2 14.8l-3.6 3.6',
    fabrica: 'M3 21V11l5 3v-3l5 3v-3l5 3V4h3v17zM7 18h2M12 18h2',
    chapeu: 'M7 13c0-5 2-8 5-8s5 3 5 8zM3 14c3 1.5 15 1.5 18 0M8 17c1 2 2.5 3 4 3s3-1 4-3',
  };
  // Duas cores: cada parte do desenho pode ser destaque (a, laranja), água (w, azul) ou preenchida (f, verde claro; fa, laranja claro; fw, azul claro).
  // As cores só aparecem nos separadores, cartões e menu de novo registo; o menu lateral fica a cinzento.
  const D = {
    tarefa: { 0: 'f', 2: 'a', 4: 'a' }, observacao: { 0: 'f', 2: 'a', 3: 'a' }, operacao: { 0: 'a', 1: 'a', 2: 'f' }, rega: { 1: 'w', 2: 'w', 3: 'w', 4: 'w', 5: 'w', 6: 'w', 7: 'w', 8: 'w', 9: 'w' },
    fertilizacao: { 0: 'a fa', 1: 'a', 2: 'f' }, fitossanidade: { 0: 'f', 1: 'a', 2: 'a' }, atividades: { 0: 'a fa', 1: 'f' }, custos: { 0: 'a', 1: 'a', 2: 'a' },
    maodeobra: { 0: 'a', 2: 'a fa' }, relatorios: { 0: 'f', 2: 'a', 3: 'a', 4: 'a' }, definicoes: { 0: 'a', 1: 'f' }, ficheiros: { 0: 'g' }, mapa: { 0: 'f', 1: 'a' },
    pulverizacao: { 0: 'f', 3: 'w', 4: 'w', 5: 'w', 6: 'a', 7: 'a' }, biologico: { 0: 'a fa' }, analise: { 1: 'f', 2: 'w' }, colheita: { 0: 'f', 1: 'a', 2: 'a', 3: 'a' },
    plano_fert: { 0: 'f', 1: 'a', 2: 'a' }, tanque: { 0: 'fw', 1: 'w', 2: 'w' }, contador: { 0: 'f', 1: 'a' }, parcela: { 0: 'f' }, zona: { 0: 'f', 1: 'a', 2: 'a' },
    fatura: { 0: 'f', 1: 'a', 2: 'a', 3: 'a' }, servicos: { 0: 'w fw', 1: 'w', 2: 'w', 3: 'w' }, casa: { 1: 'f', 2: 'a', 3: 'a' }, pontos: { 0: 'a', 1: 'a', 2: 'a' },
    caixa: { 0: 'f', 3: 'a' }, recomendacao: { 0: 'f', 2: 'a' }, clima: { 0: 'f', 1: 'w', 2: 'w', 3: 'w' }, livro: { 0: 'f', 2: 'a', 3: 'a' }, catalogos: { 0: 'f', 2: 'a fa' },
    planta: { 1: 'f', 2: 'f', 3: 'a' }, armadilha: { 0: 'a fa' }, ler: { 0: 'a', 1: 'a', 2: 'a', 3: 'a' }, semente: { 0: 'f' }, assistente: { 0: 'f', 1: 'a', 2: 'a' }, sino: { 0: 'f' },
    inicio: { 1: 'f' }, suporte: { 0: 'f', 2: 'a', 3: 'a', 4: 'a', 5: 'a' }, fabrica: { 0: 'f', 1: 'a', 2: 'a' }, chapeu: { 0: 'a fa' },
  };
  const partes = (k) => { const d = P[k] || P.atividades, m = D[k]; if (!m) return '<path d="' + d + '"/>'; return d.split(/(?=M)/).map((x, i) => '<path' + (m[i] ? ' class="' + m[i] + '"' : '') + ' d="' + x + '"/>').join(''); };
  AGDR.ICON = (k, s, cls) => '<svg class="ic ' + (cls || '') + '" width="' + (s || 22) + '" height="' + (s || 22) + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + partes(k) + '</svg>';
  AGDR.LOGO = '<svg width="30" height="30" viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="16" r="15" fill="#fff"/><path d="M9 22c0-8 5-13 14-13-0 9-5 14-14 13z" fill="#37a864"/><path d="M9 22l8-8" stroke="#fff" stroke-width="1.6" stroke-linecap="round"/><path d="M7 25h18" stroke="#2b7a4b" stroke-width="2" stroke-linecap="round"/></svg>';
  AGDR.TIPO_ICON = { observacao: 'observacao', operacao: 'operacao', tarefa: 'tarefa', rega: 'rega', fertilizacao: 'fertilizacao', biologico: 'biologico', pulverizacao: 'pulverizacao', analise: 'analise', colheita: 'colheita', plano_fert: 'plano_fert', tanque: 'tanque', contador: 'contador' };

  // Menu lateral: secções e páginas. Uma página só aparece se existir na aplicação.
  AGDR.MENU = [
    ['inicio', 'Início', ['painel']],
    ['clima', 'Clima', ['clima']],
    ['rega', 'Rega', ['rega']],
    ['fertilizacao', 'Fertilização', ['fertilizacao']],
    ['fitossanidade', 'Fitossanidade', ['fitossanidade', 'registoue', 'recomendacoes']],
    ['atividades', 'Atividades de Campo', ['atividades', 'tarefas', 'rastreio', 'repetidos']],
    ['custos', 'Custos', ['rentabilidade', 'custos', 'documentos', 'vendas', 'stock']],
    ['maodeobra', 'Mão de Obra', ['maodeobra']],
    ['definicoes', 'Definições', ['exploracao', 'cfgrega', 'recursos', 'catalogos', 'sifito', 'entidades', 'alertascfg', 'importar', 'conta', 'definicoes', 'admin', 'importados', 'dados']],
    ['assistente', 'Assistente', ['assistente']],
  ];
  // Importações, cópias e a página de administração (base de dados, sincronização, ligações) só aparecem ao administrador.
  AGDR.SO_ADMIN = ['importados', 'dados', 'admin'];
  AGDR.podeVer = (k) => !AGDR.SO_ADMIN.includes(k) || (window.AG && (AG.DEMO || (AG.eAdmin && AG.eAdmin())));
  // na demonstração o menu não mostra a conta, a administração, os dados importados nem as cópias (não há conta nem dados reais)
  const ocultoDemo = (k) => !!(window.AG && AG.DEMO) && ['conta', 'admin', 'importados', 'dados'].includes(k);
  AGDR.NOMES = { painel: 'Painel', clima: 'Previsão e tratamentos', rega: 'Rega', fertilizacao: 'Nutrientes e análises', fitossanidade: 'Tratamentos', recomendacoes: 'Recomendações', registoue: 'Registo eletrónico', sifito: 'Catálogo SIFITO (DGAV)', catalogos: 'Produtos e catálogos', conta: 'A minha conta', atividades: 'Registos', tarefas: 'Tarefas', rastreio: 'Rastreabilidade', repetidos: 'Registos repetidos', rentabilidade: 'Rentabilidade', custos: 'Outros custos', vendas: 'Vendas', stock: 'Inventário de produtos', documentos: 'Faturas e documentos', maodeobra: 'Trabalho e horas', recursos: 'Mão de obra e máquinas', cfgrega: 'Rega', relatorios: 'Relatórios PDF e Excel', ficheiros: 'Anexos', exploracao: 'Unidade de produção', entidades: 'Entidades', importar: 'Importar registos antigos', alertascfg: 'Alertas', definicoes: 'Automatismos', importados: 'Dados importados', dados: 'Importar e cópias', assistente: 'Assistente', alertas: 'Notificações', admin: 'Administração' };
  // Só o menu aberto mostra os seus submenus; abrir outro fecha o anterior. FECH guarda o menu ativo que o utilizador fechou.
  let FECH = '', VANT = '';
  AGDR.navs = (VIEWS, v, nAl) => {
    const existe = new Set(VIEWS.map((x) => x[0]));
    const nome = (k) => AGDR.NOMES[k] || (VIEWS.find((x) => x[0] === k) || [k, k])[1];
    const html = AGDR.MENU.map(([ic, t, ks]) => {
      const vis = ks.filter((k) => existe.has(k) && AGDR.podeVer(k) && !ocultoDemo(k)); if (!vis.length) return '';
      const sv = AGDR.secDe && /^(relatorios|ficheiros)$/.test(v) ? AGDR.secDe(v) : '';
      const ativo = vis.includes(v) || sv === ic, exp = ativo && FECH !== ic;
      const sub = vis.length > 1 ? '<div class="subm"' + (exp ? '' : ' hidden') + '>' + vis.map((k) => '<a href="#' + k + '" class="' + (k === v ? 'on' : '') + '">' + nome(k) + '</a>').join('') + '</div>' : '';
      return '<div class="sec' + (ativo ? ' on' : '') + '"><a href="#' + vis[0] + '" class="top-l" data-sec="' + ic + '"' + (vis.length > 1 ? ' data-expand="1"' : '') + '>' + AGDR.ICON(ic) + '<span>' + t + '</span>' + (vis.length > 1 ? '<svg class="chev' + (exp ? ' rot' : '') + '" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 6l6 6-6 6"/></svg>' : '') + '</a>' + sub + '</div>';
    }).join('');
    const nl = document.getElementById('navlinks'); if (nl) nl.innerHTML = html;
    const sec = AGDR.MENU.find((m) => m[2].includes(v)) || (AGDR.secDe ? AGDR.MENU.find((m) => m[0] === AGDR.secDe(v)) : null);
    const se = document.getElementById('secname'); if (se) se.innerHTML = AGDR.ICON(sec ? sec[0] : 'inicio', 20) + '<span>' + (sec ? sec[1] : 'Início') + '</span>';
    const b = document.getElementById('bellcnt'); if (b) { b.textContent = nAl ? String(nAl) : ''; b.hidden = !nAl; }
    const mob = document.getElementById('mobnav'); if (mob) mob.innerHTML = '';
    if (v !== VANT) menuTel(false); VANT = v; // um redesenho da mesma página (dados que chegam) não fecha o menu que está a ser usado
    if (AGDR.after) { try { AGDR.after(v); } catch (e) { console.error(e); } }
  };
  // No telemóvel o menu abre por cima da página: tocar num menu mostra os seus submenus e o menu só se fecha
  // quando se escolhe uma página, se toca fora ou se volta a tocar no botão.
  const estreito = () => window.matchMedia('(max-width:900px)').matches;
  const menuTel = (abrir) => { document.body.classList.toggle('menu-aberto', abrir); const h = document.querySelector('.hamb'); if (h) { h.setAttribute('aria-expanded', String(abrir)); h.setAttribute('aria-label', abrir ? 'Fechar o menu' : 'Abrir o menu'); } if (!abrir) { const n = document.getElementById('navfarm'); if (n) n.hidden = true; } };
  // ao mudar de página não fica nenhum menu aberto por cima dela
  window.addEventListener('hashchange', () => { document.querySelectorAll('.dropmenu').forEach((m) => { m.hidden = true; }); });
  document.addEventListener('keydown', (ev) => { if (ev.key === 'Escape' && document.body.classList.contains('menu-aberto')) menuTel(false); });
  document.addEventListener('click', (ev) => {
    const a = ev.target.closest('a.top-l[data-expand]');
    if (a && estreito()) {
      ev.preventDefault(); const s = a.dataset.sec, sec = a.parentElement, sub = sec.querySelector('.subm'), abrir = sub.hidden;
      document.querySelectorAll('#navlinks .subm').forEach((x) => { x.hidden = x !== sub || !abrir; }); document.querySelectorAll('#navlinks .chev').forEach((x) => { x.classList.toggle('rot', abrir && sec.contains(x)); });
      if (sec.classList.contains('on')) FECH = abrir ? '' : s;
      if (abrir) sec.scrollIntoView({ block: 'nearest' });
      return;
    }
    if (document.body.classList.contains('menu-aberto') && (ev.target.closest('.menu-fundo') || ev.target.closest('nav.side a[href]') || ev.target.closest('.topbar a[href]') || ev.target.closest('#acts') || ev.target.closest('#navfarm [data-act]'))) menuTel(false);
    if (a) {
      const s = a.dataset.sec, sec = a.parentElement, sub = sec.querySelector('.subm');
      if (sub && sec.classList.contains('on')) { ev.preventDefault(); const abrir = sub.hidden; sub.hidden = !abrir; FECH = abrir ? '' : s; a.querySelector('.chev').classList.toggle('rot', abrir); }
      else { FECH = ''; document.querySelectorAll('#navlinks .subm').forEach((x) => { if (x !== sub) x.hidden = true; }); document.querySelectorAll('#navlinks .chev').forEach((x) => { if (!sub || !sec.contains(x)) x.classList.remove('rot'); }); }
    }
    if (ev.target.closest('.dropmenu [data-act]')) document.querySelectorAll('.dropmenu').forEach((m) => { m.hidden = true; });
    const t = ev.target.closest('[data-ui]'); if (!t) { if (!ev.target.closest('.novo') && !ev.target.closest('.kebab')) document.querySelectorAll('.dropmenu').forEach((m) => { m.hidden = true; }); return; }
    const k = t.dataset.ui;
    if (k === 'menu') menuTel(!document.body.classList.contains('menu-aberto'));
    if (k === 'navfarm') { const m = document.getElementById('navfarm'); if (m) { m.hidden = !m.hidden; t.setAttribute('aria-expanded', String(!m.hidden)); } }
    if (k === 'novo') { const m = document.getElementById('menunovo'); m.hidden = !m.hidden; }
    if (k === 'novotrab') { const m = document.getElementById('menutrab'); if (m) m.hidden = !m.hidden; }
    if (k === 'farm') { const m = document.getElementById('menufarm'); if (m) m.hidden = !m.hidden; }
    if (k === 'recolher') { document.body.classList.toggle('recolhido'); try { localStorage.setItem('ag:recolhido', document.body.classList.contains('recolhido') ? '1' : ''); } catch (e) {} }
  });
  // ---------- listas e menus abertos por cima da página: fecham-se ao clicar ou tocar fora, com Esc ou ao passar para outro campo ----------
  // Cada um diz o que está aberto, o que lhe pertence (a caixa e o botão que a abre) e como se fecha. Os outros ficheiros juntam os seus.
  const todos = (s) => [...document.querySelectorAll(s)], perto = (t, s) => !!(t && t.closest && t.closest(s));
  const SOBRE = (AGDR.sobrepostos = AGDR.sobrepostos || []);
  SOBRE.push(
    { abertos: () => todos('.dropmenu:not([hidden])'), dentro: (t, m) => { const p = m.closest('.kebab,.novo'); return p ? p.contains(t) : perto(t, '[data-act="nova-rec"],[data-ui="farm"]'); }, fecha: (m) => { m.hidden = true; } },
    { abertos: () => todos('details.dl-subs[open]'), fecha: (d) => { d.open = false; } },
    { abertos: () => todos('#navfarm:not([hidden])'), dentro: (t) => perto(t, '[data-ui="navfarm"]'), fecha: (m) => { m.hidden = true; const b = document.querySelector('[data-ui="navfarm"]'); if (b) b.setAttribute('aria-expanded', 'false'); } },
    { abertos: () => todos('.relpop'), dentro: (t) => perto(t, '.relw'), fecha: (m) => m.remove() });
  let fechou = 0; AGDR.sobreFechou = () => Date.now() - fechou < 500; // este toque serviu para fechar uma lista: não fecha também a janela
  const fecharFora = (alvo) => { let n = 0; if (perto(alvo, '.dp-pop,.cb-pop')) return 0; /* calendário ou lista de um campo que pode estar dentro de outra caixa */ SOBRE.forEach((x) => x.abertos().forEach((e) => { if (alvo && (e.contains(alvo) || (x.dentro && x.dentro(alvo, e)))) return; x.fecha(e); n++; })); if (n) fechou = Date.now(); return n; };
  let cru = null, toque = null; // com o dedo só conta se não estiver a deslizar a página
  document.addEventListener('pointerdown', (e) => { toque = null; if (e.pointerType === 'mouse' || !e.pointerType) fecharFora(e.target); else { const r = document.elementFromPoint(e.clientX, e.clientY); toque = { x: e.clientX, y: e.clientY, t: r && !e.target.contains(r) && !e.target.closest('button,a,input,select,textarea,label,summary') ? r : e.target }; } }, true);
  document.addEventListener('pointerup', (e) => { const k = toque; toque = null; cru = null; if (k && Math.hypot(e.clientX - k.x, e.clientY - k.y) < 12 && fecharFora(k.t)) cru = k.t; }, true);
  // no telemóvel o navegador aproxima o toque do campo mais perto: um toque no vazio que serviu para fechar não pode abrir o campo do lado
  ['mousedown', 'click'].forEach((n) => document.addEventListener(n, (e) => { if (cru && AGDR.sobreFechou() && e.isTrusted && e.target !== cru && !e.target.contains(cru)) { e.preventDefault(); e.stopImmediatePropagation(); } if (n === 'click') cru = null; }, true));
  document.addEventListener('pointercancel', () => { toque = null; }, true);
  document.addEventListener('click', (e) => { if (e.detail === 0) fecharFora(e.target); }, true); // feito pelo teclado
  document.addEventListener('focusin', (e) => { if (e.target !== document.body && !toque) fecharFora(e.target); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && fecharFora(null)) { e.preventDefault(); e.stopImmediatePropagation(); } }, true);
  try { if (localStorage.getItem('ag:recolhido')) document.body.classList.add('recolhido'); } catch (e) {}
  // os menus ⋮ abertos por cima da página fecham-se quando a página ou a caixa se desloca
  const fecharFixos = (e) => { if (e && e.target && e.target.closest && e.target.closest('.dm-fixo')) return; document.querySelectorAll('.dropmenu.dm-fixo:not([hidden])').forEach((m) => { m.hidden = true; }); };
  window.addEventListener('scroll', fecharFixos, true); window.addEventListener('resize', fecharFixos);
})();
