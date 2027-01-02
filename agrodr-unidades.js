// AgroDR — unidades de exploração e permissões por menu.
//  · depois de entrar, a pessoa escolhe a unidade de exploração (ou cria a primeira); muda de unidade no cabeçalho;
//  · o dono partilha a unidade e escolhe, para cada pessoa, os menus a que tem direito e se vê, edita ou exporta;
//  · as mesmas regras estão na base de dados (db/schema.sql: menu_de, pode_menu, pode_ler, pode_gravar).
(function () {
  const AG = window.AG, AGDR = window.AGDR; if (!AG || !AGDR) return;
  const { esc, toast, RENDER, VIEWS, ls } = AG;
  const render = () => AG.render(), I = (k, s) => (AGDR.ICON ? AGDR.ICON(k, s || 22) : '');

  // Menus que se podem dar ou tirar (o Início e a conta de cada pessoa ficam sempre).
  const MENUS = [['clima', 'Clima'], ['rega', 'Rega'], ['fertilizacao', 'Fertilização'], ['fitossanidade', 'Fitossanidade'], ['atividades', 'Atividades de Campo'], ['custos', 'Custos'], ['maodeobra', 'Mão de Obra'], ['definicoes', 'Definições']];
  const ACOES = [['v', 'Ver'], ['e', 'Editar'], ['x', 'Exportar']];
  AGDR.PERM_MENUS = MENUS;
  // Igual à função menu_de da base de dados.
  const TIPO_MENU = { rega: 'rega', contador: 'rega', tanque: 'rega', fertilizacao: 'fertilizacao', analise: 'fertilizacao', plano_fert: 'fertilizacao', pulverizacao: 'fitossanidade', biologico: 'fitossanidade' };
  const menuDe = (col, o) => {
    if (['custo', 'receita', 'venda', 'compra', 'doc', 'inv', 'ent', 'acerto', 'fixo', 'orcam', 'lcompra'].includes(col)) return 'custos';
    if (['trab', 'presenca', 'justif', 'valdia', 'ordem'].includes(col)) return 'maodeobra';
    if (['setor', 'contador'].includes(col)) return 'rega';
    if (['rec', 'entrega'].includes(col)) return 'fitossanidade';
    if (['tarefa', 'embal'].includes(col)) return 'atividades';
    if (col === 'anexo') return '';
    if (col === 'atv') return TIPO_MENU[(o && o.tipo) || ''] || 'atividades';
    return 'definicoes';
  };
  AGDR.menuDe = menuDe;

  // A ligação desta pessoa à unidade aberta neste dispositivo: papel e permissões.
  const conf = () => (AG.bdConf ? AG.bdConf() : {});
  const perfil = () => (AGDR.contaPerfil && AGDR.contaPerfil()) || null;
  const minha = () => { const p = perfil(), e = conf().exp; return p && e ? (p.exploracoes || []).find((x) => x.id === e) || null : null; };
  AGDR.minhaUnidade = minha;
  const semRegras = () => AG.DEMO || AG.APOIO || AG.CLAUDE || !ls.get('sb_sess') || !conf().exp || (AG.eAdmin && AG.eAdmin());
  // pode(menu, 'v'|'e'|'x'); menu '' = algum menu
  const pode = (menu, acao) => {
    if (semRegras()) return true;
    const m = minha(); if (!m) return true; // perfil ainda a carregar: a base de dados decide
    if (m.papel === 'dono') return true;
    if (acao === 'e' && m.papel !== 'editor') return false;
    const ps = m.permissoes; if (!ps) return true;
    if (!menu) return Object.values(ps).some((v) => String(v).includes(acao));
    return String(ps[menu] || '').includes(acao);
  };
  AGDR.pode = pode;
  AGDR.podeGravar = (col, o) => pode(menuDe(col, o), 'e');
  // Páginas: cada uma pertence a um menu; sem «ver» nesse menu, desaparece do menu lateral.
  const secDe = (k) => { const s = AGDR.MENU.find((m) => m[2].includes(k)); return s ? s[0] : ''; };
  const podeVerBase = AGDR.podeVer;
  AGDR.podeVer = (k) => { if (!podeVerBase(k)) return false; if (k === 'conta' || k === 'unidades' || k === 'painel') return true; const s = secDe(k); return !MENUS.some((m) => m[0] === s) || pode(s, 'v'); };
  AGDR.podeExportarAqui = () => AGDR.podeExportar(secDe((location.hash || '').slice(1).split(/[?&]/)[0] || 'painel'));
  AGDR.podeExportar = (sec) => pode(MENUS.some((m) => m[0] === sec) ? sec : '', 'x');
  // Marca o corpo da página: sem «editar» no menu aberto escondem-se os botões de criar; sem «exportar», os de relatórios.
  const marcar = (v) => { const s = secDe(v), so = MENUS.some((m) => m[0] === s); document.body.classList.toggle('so-ver', so && !pode(s, 'e')); document.body.classList.toggle('sem-exp', so ? !pode(s, 'x') : !pode('', 'x')); };
  const after0 = AGDR.after; AGDR.after = (v) => { marcar(v); if (after0) after0(v); };

  // ---------- página «As minhas unidades de exploração» ----------
  if (!VIEWS.some((v) => v[0] === 'unidades')) VIEWS.push(['unidades', 'Unidades de exploração']);
  AGDR.NOMES.unidades = 'Unidades de exploração';
  const PAPEL = { dono: 'Proprietário', editor: 'Editor', leitor: 'Leitor' };
  const resumoPerm = (x) => (x.papel === 'dono' ? 'Acesso total' : !x.permissoes ? (x.papel === 'leitor' ? 'Vê todos os menus' : 'Vê e edita todos os menus') : MENUS.filter(([k]) => String(x.permissoes[k] || '').includes('v')).map(([, t]) => t).join(', ') || 'Sem menus');
  RENDER.unidades = () => {
    const p = perfil(), c = conf(), k = AG.bdCli && AG.bdCli();
    const t = 'Unidades de exploração';
    if (!k || !k.sessao) return { t, s: '', h: '<div class="card"><p>Entre primeiro na sua conta.</p><a class="b p" href="#conta">Entrar</a></div>' };
    if (!p) { if (AGDR.contaRecarregar) AGDR.contaRecarregar(); return { t, s: 'A carregar…', h: '<p class="mut">A carregar as suas unidades…</p>' }; }
    const xs = p.exploracoes || [];
    const cartoes = xs.map((x) => '<div class="un-c' + (x.id === c.exp ? ' on' : '') + '"><div class="un-ic">' + I('exploracao', 34) + '</div><div class="un-t"><b>' + esc(x.nome) + '</b><span class="mut">' + esc(PAPEL[x.papel] || x.papel) + ' · ' + esc(resumoPerm(x)) + '</span></div>'
      + (x.id === c.exp ? '<span class="pill ok">aberta</span><a class="b" href="#painel">Continuar</a>' : '<button class="b p" data-act="un-abrir" data-id="' + esc(x.id) + '">Abrir</button>') + (podeMudar(x) ? '<button class="b" data-act="un-editar" data-id="' + esc(x.id) + '" title="Mudar o nome e os outros dados desta unidade de exploração">Editar</button>' : '') + (x.papel === 'dono' ? '<button class="b s d un-del" data-act="un-apagar" data-id="' + esc(x.id) + '" data-nome="' + esc(x.nome) + '" title="Apagar esta unidade de exploração">Apagar</button>' : '') + '</div>').join('');
    const nova = '<form id="fun-nova" class="un-nova"><h3>' + (xs.length ? 'Criar outra unidade de exploração' : 'Criar a sua unidade de exploração') + '</h3><p class="mut" style="margin-top:0">A unidade de exploração junta as parcelas, os registos, a equipa e os custos de uma exploração. Pode partilhá-la depois com outras pessoas.</p>'
      + '<div class="grid2"><label>Nome da unidade *<input name="nome" required maxlength="120" placeholder="Ex.: Quinta do Vale"></label><label>Titular<input name="titular" maxlength="120"></label><label>NIF<input name="nif" maxlength="20"></label><label>Morada<input name="morada" maxlength="200"></label><label>País' + AGDR.selPais('pais_c', INTL.adivinhar()) + '<small class="mut">Define a moeda, o fuso horário, as datas e o imposto. Pode mudar depois em Definições › País, hora e moeda.</small></label></div>'
      + '<div class="row" style="margin-top:10px"><button class="b p" type="submit">Criar unidade de exploração</button></div></form>';
    return { t, ctl: (xs.length ? '<button class="b p" data-act="un-nova">' + I('mais', 18) + 'Nova unidade de exploração</button>' : '') + '<button class="b" data-act="conta-sair">Sair</button>', s: xs.length ? xs.length + (xs.length === 1 ? ' unidade' : ' unidades') + ' na sua conta' : 'Ainda não tem nenhuma unidade de exploração',
      h: '<section class="card"><h2>' + (xs.length ? 'Escolha a unidade de exploração' : 'Bem-vindo ao AgroDR') + '</h2>'
        + (xs.length ? '<div class="un-l" data-pag-lista>' + cartoes + '</div>' : '<p>Crie a sua unidade de exploração para começar. Se alguém já partilhou uma consigo, peça-lhe que o convide com o e-mail da sua conta (<b>' + esc(p.email || '') + '</b>) e carregue em «Atualizar».</p>')
        + '<div class="row" style="margin-top:10px"><button class="b" data-act="un-atualizar">Atualizar</button></div></section><section class="card">' + nova + '</section>', after: irNova };
  };
  // quem pode mudar os dados da unidade: o proprietário e os editores com «Editar» em Definições (a base de dados tem a mesma regra)
  const podeMudar = (x) => x.papel === 'dono' || (x.papel === 'editor' && (!x.permissoes || String(x.permissoes.definicoes || '').includes('e')));
  // «Criar nova unidade»: abre a página das unidades já no formulário, com o nome pronto a escrever
  let NOVA = false;
  function irNova() { if (!NOVA) return; setTimeout(() => { const f = document.getElementById('fun-nova'); if (!f || !NOVA) return; NOVA = false; f.scrollIntoView({ block: 'center' }); f.elements.nome.focus({ preventScroll: true }); }, 60); }
  AG.ACTS['un-nova'] = () => { NOVA = true; setTimeout(() => { NOVA = false; }, 20000); if (location.hash !== '#unidades') location.hash = 'unidades'; else irNova(); };
  // «Editar»: se não for a unidade aberta, abre-a primeiro
  AG.ACTS['un-editar'] = async (b) => { const id = b.dataset.id; b.disabled = true; try { if (id !== conf().exp) await AG.trocarUnidade(id, { semIr: true }); } finally { b.disabled = false; } if (conf().exp === id) AG.ACTS['up-editar'](); };
  AG.ACTS['un-abrir'] = async (b) => { b.disabled = true; await AG.trocarUnidade(b.dataset.id); };
  // o proprietário apaga a unidade: fica guardada na administração do site, que a pode restaurar
  AG.ACTS['un-apagar'] = (b) => {
    const d = AG.$('#dlg'); if (!d) return;
    d.innerHTML = '<form method="dialog" id="fun-apagar" data-id="' + esc(b.dataset.id) + '"><header><h2>Apagar a unidade de exploração</h2><button type="button" class="b x" data-act="fechar" aria-label="Fechar">×</button></header><div class="body">'
      + '<p>A unidade «<b>' + esc(b.dataset.nome) + '</b>» deixa de estar acessível para si e para a equipa. Os registos não se perdem: ficam guardados e o administrador do site pode restaurá-la, por exemplo se a conta tiver sido usada por outra pessoa.</p>'
      + '<label>Escreva o nome da unidade para confirmar<input name="nome" autocomplete="off" required></label></div><footer><button type="button" class="b" data-act="fechar">Cancelar</button><button type="submit" class="b d">Apagar a unidade</button></footer></form>';
    d.showModal(); d.querySelector('[name=nome]').focus();
  };
  AG.ON.submit['fun-apagar'] = async (f) => {
    const id = f.dataset.id, bt = f.querySelector('button[type=submit]'); bt.disabled = true;
    try {
      toast(String(await AG.bdCli().rpc('apagar_exploracao', { exp: id, confirmacao: f.elements.nome.value })));
      AG.$('#dlg').close();
      if (conf().exp === id && AG.bdSairLimpo) { AG.bdSairLimpo(); }
      if (AGDR.contaRecarregar) await AGDR.contaRecarregar(); location.hash = 'unidades'; render();
    } catch (e) { toast('Não foi possível apagar: ' + (/apagar_exploracao/.test(e.message) ? 'avise o administrador do site.' : e.message)); bt.disabled = false; }
  };
  AG.ACTS['un-atualizar'] = async () => { if (AGDR.contaRecarregar) await AGDR.contaRecarregar(); render(); };
  AG.ON.submit['fun-nova'] = async (f) => {
    const v = (n) => f.elements[n].value.trim(), nome = v('nome'); if (!nome) return;
    const bt = f.querySelector('button[type=submit]'); bt.disabled = true;
    try {
      const pais_c = v('pais_c') || 'PT', x = await AG.bdCli().criarExploracao(nome);
      await AG.trocarUnidade(x.id, { novo: true });
      const g = (AG.ST.data.cfg.get('geral')) || {};
      await AG.gravar('cfg', { ...g, id: 'geral', nome_exploracao: nome, pais_c, pais: INTL.nomePais(pais_c, 'pt'), titular: v('titular') || g.titular || '', nif: v('nif') || g.nif || '', morada: v('morada') || g.morada || '' });
      if (AGDR.contaRecarregar) await AGDR.contaRecarregar();
      toast('Unidade de exploração «' + nome + '» criada.');
    } catch (e) { toast('Não foi possível criar: ' + e.message); bt.disabled = false; }
  };

  // ---------- administrador do site: gestão do sistema separada da operação das unidades ----------
  // sessionStorage «ag:modo»: 'admin' (administração do site) ou 'unid' (unidades de exploração), por separador.
  AG.modo = () => { try { return sessionStorage.getItem('ag:modo') || ''; } catch (e) { return ''; } };
  const definirModo = (m) => { try { if (m) sessionStorage.setItem('ag:modo', m); else sessionStorage.removeItem('ag:modo'); } catch (e) {} };
  AG.definirModo = definirModo;
  if (!VIEWS.some((v) => v[0] === 'escolher')) VIEWS.push(['escolher', 'Escolher a área de trabalho']);
  AGDR.NOMES.escolher = 'Escolher a área de trabalho';
  RENDER.escolher = () => {
    const p = perfil(), xs = (p && p.exploracoes) || [], nome = p && p.nome ? ', ' + p.nome : '';
    const ult = xs.find((x) => x.id === ultimaUnid()) || (xs.length === 1 ? xs[0] : null);
    return { t: 'Olá' + nome, s: 'Tem acesso de administrador do site. Escolha onde quer trabalhar agora.',
      h: '<div class="esc-g"><button class="esc-c" data-act="modo-admin">' + I('definicoes', 40) + '<b>Administração do site</b><span>Utilizadores, administradores, unidades de exploração de todas as contas, apoio aos utilizadores, auditoria e sistema.</span></button>'
        + '<button class="esc-c" data-act="modo-unid">' + I('exploracao', 40) + '<b>As minhas unidades de exploração</b><span>' + (ult ? 'Continuar em «' + esc(ult.nome) + '»' + (xs.length > 1 ? ' ou escolher outra das ' + xs.length + ' unidades.' : '.') : xs.length ? 'Escolher uma das ' + xs.length + ' unidades.' : 'Criar a sua unidade de exploração.') + '</span></button></div>'
        + '<p class="mut" style="text-align:center;font-size:13px">Pode mudar de área a qualquer momento: em «A minha conta › Administração do site» ou, na administração, em «Unidades de exploração».</p>' };
  };
  AG.ACTS['modo-admin'] = () => { definirModo('admin'); location.hash = 'admin'; render(); };
  AG.ACTS['modo-unid'] = async () => {
    definirModo('unid');
    if (conf().exp) { location.hash = 'painel'; render(); return; }
    const p = perfil(), xs = (p && p.exploracoes) || [], u = xs.find((x) => x.id === ultimaUnid()) || (xs.length === 1 ? xs[0] : null);
    if (u) await AG.trocarUnidade(u.id); else { location.hash = 'unidades'; render(); }
  };

  // ---------- última unidade aberta (abre-se sozinha ao entrar, como nos programas de gestão agrícola) ----------
  const uid = () => { const k = AG.bdCli && AG.bdCli(); return (k && k.sessao && k.sessao.user && k.sessao.user.id) || ''; };
  function ultimaUnid() { const p = perfil(); let l = ''; try { l = localStorage.getItem('ag:ultima_unid:' + uid()) || ''; } catch (e) {} return l || (p && p.ultima_exploracao) || ''; }
  AGDR.ultimaUnidade = ultimaUnid;
  AGDR.marcarUnidade = (id) => {
    try { localStorage.setItem('ag:ultima_unid:' + uid(), id); } catch (e) {}
    const k = AG.bdCli && AG.bdCli(); if (k && k.sessao) k.rpc('marcar_unidade', { p_exp: id }).catch(() => {});
  };

  // ---------- mudar de unidade no cabeçalho (lista suspensa) ----------
  AGDR.farmHTML = (nm) => {
    const p = perfil(), e = conf().exp, xs = p ? p.exploracoes || [] : e ? [{ id: e, nome: nm, papel: '' }] : [];
    return '<div class="novo farm-m"><button type="button" class="farm-l" data-ui="farm" title="Editar, mudar ou criar uma unidade de exploração" aria-haspopup="menu"><span>' + esc(nm) + '</span> <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg></button>'
      + '<div class="dropmenu" id="menufarm" hidden><div class="t">Unidades de exploração</div>' + xs.map((x) => { const ed = podeMudar(x), ab = x.id === e; return '<div class="fm-l' + (ab ? ' on' : '') + '">' + (ab && !ed ? '<span class="fm-n">' : '<button class="fm-n" data-act="' + (ab ? 'un-editar' : 'un-abrir') + '" data-id="' + esc(x.id) + '" title="' + (ab ? 'Editar os dados desta unidade' : 'Abrir esta unidade') + '">') + I('exploracao', 18) + '<span>' + esc(x.nome) + '</span>' + (ab ? '<span class="pill ok">aberta</span>' : '') + (ab && !ed ? '</span>' : '</button>') + (ed ? '<button class="fm-e" data-act="un-editar" data-id="' + esc(x.id) + '">Editar</button>' : '') + '</div>'; }).join('')
      + '<button class="fm-x" data-act="un-nova">' + I('mais', 18) + '<span>Criar nova unidade</span></button><a href="#unidades">' + I('exploracao', 18) + '<span>Ver todas as unidades</span></a></div></div>';
  };

  // no telemóvel o nome da unidade e a troca de unidade ficam no cimo do menu
  AGDR.farmNav = (nm, troca) => {
    const p = perfil(), xs = (p && p.exploracoes) || [], e = conf().exp;
    if (!troca) return '<div class="nav-un">' + I('exploracao', 20) + '<span>' + esc(nm) + '</span></div>';
    return '<button type="button" class="nav-un" data-ui="navfarm" aria-expanded="false" aria-controls="navfarm">' + I('exploracao', 20) + '<span>' + esc(nm) + '</span><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg></button>'
      + '<div class="nav-un-l" id="navfarm" hidden>' + (minha() && podeMudar(minha()) ? '<button type="button" data-act="un-editar" data-id="' + esc(e) + '">Editar os dados desta unidade</button>' : '') + xs.filter((x) => x.id !== e).map((x) => '<button type="button" data-act="un-abrir" data-id="' + esc(x.id) + '">Abrir «' + esc(x.nome) + '»</button>').join('') + '<button type="button" data-act="un-nova">Criar nova unidade</button><a href="#unidades">Ver todas as unidades</a></div>';
  };

  // ---------- editor de permissões (usado na Equipa) ----------
  // ps: null (tudo o que o papel permite) ou { menu: 'vex' }
  // Submenus de cada menu (páginas do menu lateral): podem ter permissões próprias (chave «p» + página);
  // sem chave própria, seguem as do menu. Ex.: um financeiro que vê os registos mas não os altera.
  const SUBS = (k) => ((AGDR.MENU.find((m) => m[0] === k) || [])[2] || []).filter((p) => !AGDR.SO_ADMIN.includes(p) && !['conta', 'definicoes', 'admin'].includes(p));
  AGDR.PERM_SUBS = SUBS;
  const PERFIS = {
    operador: ['Operador de campo', { clima: 'v', rega: 've', fertilizacao: 've', fitossanidade: 've', atividades: 've', maodeobra: 'v' }],
    tecnico: ['Técnico', { clima: 'vx', rega: 'vex', fertilizacao: 'vex', fitossanidade: 'vex', atividades: 'vex', custos: 'v', maodeobra: 'v', definicoes: 'v' }],
    financeiro: ['Financeiro', { clima: 'v', rega: 'vx', fertilizacao: 'vx', fitossanidade: 'vx', atividades: 'vx', custos: 'vex', maodeobra: 'vx', definicoes: 'v' }],
    consulta: ['Só consulta', { clima: 'vx', rega: 'vx', fertilizacao: 'vx', fitossanidade: 'vx', atividades: 'vx', custos: 'vx', maodeobra: 'vx', definicoes: 'v' }],
  };
  const linhaPerm = (k, t, ps, lei, sub, menu) => '<tr' + (sub ? ' class="perm-sub" data-menu="' + esc(menu) + '"' : '') + '><td>' + (sub ? '<span class="perm-ind">↳</span> ' + esc(t) + ' <label class="perm-h"><input type="checkbox" class="tog" data-herda="' + esc(k) + '"' + (ps && ps[k] !== undefined ? '' : ' checked') + '> igual ao menu</label>' : I(k, 18) + ' ' + esc(t)) + '</td>'
    + ACOES.map(([a]) => '<td><input type="checkbox" data-pm="' + k + '" data-pa="' + a + '"' + (String(((ps || {})[k] !== undefined ? ps[k] : sub ? (ps || {})[menu] : '') || '').includes(a) ? ' checked' : '') + (a === 'e' && lei ? ' disabled title="O leitor não edita"' : '') + (sub && !(ps && ps[k] !== undefined) ? ' data-bloq="1"' : '') + ' aria-label="' + esc(t) + ': ' + a + '"></td>').join('') + '</tr>';
  AGDR.permEditor = (id, ps, papel) => {
    const tudo = !ps, lei = papel === 'leitor';
    return '<div class="perm" data-perm="' + esc(id) + '"><label class="chk"><input type="checkbox" class="tog" data-perm-tudo' + (tudo ? ' checked' : '') + '> Todos os menus (' + (lei ? 'ver e exportar' : 'ver, editar e exportar') + ')</label>'
      + '<div class="perm-c"' + (tudo ? ' hidden' : '') + '><div class="row perm-perfis"><span class="mut" style="font-size:13px">Perfis rápidos:</span>' + Object.entries(PERFIS).map(([k, [t]]) => '<button type="button" class="chip" data-perfil="' + k + '">' + esc(t) + '</button>').join('') + '</div>'
      + '<div class="scroll"><table class="perm-t"><thead><tr><th>Menu e submenus</th>' + ACOES.map(([, t]) => '<th>' + t + '</th>').join('') + '</tr></thead><tbody>'
      + MENUS.map(([k, t]) => linhaPerm(k, t, ps, lei) + (SUBS(k).length > 1 ? SUBS(k).map((p) => linhaPerm('p' + p, AGDR.NOMES[p] || p, ps, lei, true, k)).join('') : '')).join('')
      + '</tbody></table></div><p class="mut" style="font-size:12px;margin:6px 0 0">Os submenus seguem o menu, a não ser que tire «igual ao menu» e escolha outras permissões (por exemplo, ver os registos sem os poder alterar).</p></div></div>';
  };
  AGDR.permLer = (el) => {
    if (!el || el.querySelector('[data-perm-tudo]').checked) return null;
    const o = {}; const herda = new Set([...el.querySelectorAll('[data-herda]')].filter((c) => c.checked).map((c) => c.dataset.herda));
    el.querySelectorAll('input[data-pm]').forEach((c) => { const k = c.dataset.pm; if (herda.has(k)) return; if (!(k in o)) o[k] = ''; if (c.checked && !c.disabled) o[k] += c.dataset.pa; });
    // editar ou exportar sem ver não faz sentido: passa a ver também; menus sem nada saem da lista
    Object.keys(o).forEach((k) => { if (o[k] && !o[k].includes('v')) o[k] = 'v' + o[k]; if (!o[k] && !/^p/.test(k)) delete o[k]; });
    return o;
  };
  // permissões próprias de uma página (submenu), se as tiver
  const permPag = (k) => { if (semRegras()) return null; const m = minha(); if (!m || m.papel === 'dono' || !m.permissoes) return null; const v = m.permissoes['p' + k]; return v === undefined ? null : String(v); };
  const podeVer2 = AGDR.podeVer; AGDR.podeVer = (k) => { if (!podeVer2(k)) return false; const pp = permPag(k); return pp === null || pp.includes('v'); };
  const podeGravar0 = AGDR.podeGravar; AGDR.podeGravar = (col, o) => { if (!podeGravar0(col, o)) return false; const v = (location.hash || '').slice(1).split(/[?&]/)[0]; const pp = permPag(v); return pp === null || pp.includes('e') || menuDe(col, o) !== secDe(v); };
  const after1 = AGDR.after; AGDR.after = (v) => { if (after1) after1(v); const pp = permPag(v); if (pp !== null) { document.body.classList.toggle('so-ver', !pp.includes('e')); document.body.classList.toggle('sem-exp', !pp.includes('x')); } };
  document.addEventListener('click', (e) => {
    const b = e.target.closest && e.target.closest('[data-perfil]'); if (!b) return;
    const el = b.closest('.perm'), p = PERFIS[b.dataset.perfil]; if (!el || !p) return;
    el.querySelectorAll('[data-herda]').forEach((c) => { c.checked = true; });
    el.querySelectorAll('input[data-pm]').forEach((c) => { const k = c.dataset.pm, m = /^p/.test(k) ? c.closest('tr').dataset.menu : k; c.checked = String(p[1][m] || '').includes(c.dataset.pa) && !c.disabled; if (/^p/.test(k)) c.dataset.bloq = '1'; });
  });
  AG.ON.change.push((e) => {
    if (e.matches && e.matches('[data-perm-tudo]')) { const t = e.closest('.perm').querySelector('.perm-c'); if (t) t.hidden = e.checked; return true; }
    if (e.matches && e.matches('[data-herda]')) { const tr = e.closest('tr'); if (e.checked) { const el = e.closest('.perm'), m = tr.dataset.menu; tr.querySelectorAll('input[data-pm]').forEach((c) => { const mc = el.querySelector('input[data-pm="' + m + '"][data-pa="' + c.dataset.pa + '"]'); c.checked = !!(mc && mc.checked); }); } return true; }
    if (e.matches && e.matches('input[data-pm]')) {
      const tr = e.closest('tr'), v = tr.querySelector('[data-pa="v"]'); if (e.dataset.pa !== 'v' && e.checked) v.checked = true; if (e.dataset.pa === 'v' && !e.checked) tr.querySelectorAll('input[data-pm]').forEach((x) => { x.checked = false; });
      const el = e.closest('.perm');
      if (tr.classList.contains('perm-sub')) { const h = tr.querySelector('[data-herda]'); if (h) h.checked = false; }
      else el.querySelectorAll('tr.perm-sub[data-menu="' + e.dataset.pm + '"]').forEach((st) => { const h = st.querySelector('[data-herda]'); if (h && h.checked) st.querySelectorAll('input[data-pm]').forEach((c) => { const mc = tr.querySelector('[data-pa="' + c.dataset.pa + '"]'); c.checked = !!(mc && mc.checked); }); });
      return true;
    }
    return false;
  });
})();
