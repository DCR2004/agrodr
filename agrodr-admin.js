// AgroDR — administração do sistema (só para administradores; o servidor confirma em cada pedido):
//  · Utilizadores: dados pessoais e da empresa, estado da conta, último acesso, explorações e papéis;
//    ficha de cada utilizador para corrigir dados, dar ou tirar acessos, confirmar a conta, enviar a ligação
//    para mudar a palavra-passe, dar uma palavra-passe temporária, terminar sessões, suspender, apagar;
//  · Explorações e dados: abrir qualquer exploração em modo de apoio (para ajudar o utilizador, sem misturar
//    com os dados deste dispositivo), ver e corrigir qualquer registo, apagar;
//  · Auditoria: tudo o que os administradores fazem fica registado (e o dono vê-o na sua conta);
//  · Cópias de segurança: as últimas 3 e a ligação ao Google Drive (agrodr-copias.js);
//  · Sistema: contas, registos, anexos, tamanho da base de dados.
(function () {
  const AG = window.AG, AGDR = window.AGDR;
  if (!AG || !AGDR) return;
  const { esc, $, toast, RENDER, VIEWS, fmt0 } = AG;
  const render = () => AG.render(), I = (k, s) => (AGDR.ICON ? AGDR.ICON(k, s || 20) : ''), box = AGDR.box;
  const dt = (d) => (d ? AG.dataHora(d) : '—');
  const mb = (b) => INTL.loc(Number(b) / 1048576, 0, 1) + ' MB';
  if (!VIEWS.some((v) => v[0] === 'admin')) VIEWS.push(['admin', 'Administração']);
  const A = { estado: '', admin: null, ha: null, users: null, exps: null, sis: null, aud: null, tab: 'users', q: '', ver: '', regs: null, col: '', edit: '', erro: '', ficha: '', fichaAba: 'perfil', senhaNova: '' };
  const k = () => (AG.bdCli ? AG.bdCli() : null);
  // Só o administrador vê a informação técnica (base de dados, sincronização, instalação).
  AG.eAdmin = () => {
    if (AG.DEMO) return false; const c = k(); if (!c || !c.sessao) return false;
    if (A.admin != null) return A.admin === true;
    if (!A.chk) { A.chk = 1; c.rpc('e_admin').then((v) => { A.admin = !!v; if (A.admin) render(); }).catch(() => { A.admin = false; }); }
    return false;
  };
  async function carregar() {
    const c = k(); if (!c || !c.sessao) return;
    A.estado = 'a carregar';
    try {
      A.admin = await c.rpc('e_admin');
      if (!A.admin) A.ha = await c.rpc('ha_admin');
      else {
        [A.users, A.exps] = await Promise.all([c.rpc('admin_utilizadores'), c.rpc('admin_exploracoes')]);
        try { A.sis = await c.rpc('admin_sistema'); } catch (e) { A.sis = null; }
        if (AGDR.copias) await AGDR.copias.carregar(c);
      }
      A.erro = '';
    } catch (e) { A.erro = e.message; }
    A.estado = 'ok'; render(); if (A.ficha) abrirFicha(A.ficha, A.fichaAba);
  }
  const accao = async (fn, ok) => { try { const r = await fn(); toast(String(r || ok || 'Feito.')); } catch (e) { toast('Não foi possível: ' + e.message); } A.estado = ''; A.aud = null; render(); };
  const nomeDe = (u) => { const p = u.perfil || {}; return [p.nome, p.apelido].filter(Boolean).join(' '); };
  const estado = (u) => (u.suspenso ? '<span class="pill no">Suspensa</span>' : !u.confirmado ? '<span class="pill av">Por confirmar</span>' : '<span class="pill ok">Ativa</span>') + (u.trocar_senha ? ' <span class="pill av">Tem de mudar a palavra-passe</span>' : '');

  // ---------- ficha do utilizador ----------
  const CAMPOS = [['nome', 'Nome'], ['apelido', 'Apelido'], ['telefone', 'Telemóvel', 'tel'], ['data_nascimento', 'Data de nascimento', 'date'], ['pais', 'País'], ['localidade', 'Localidade'], ['profissao', 'Profissão'], ['empresa', 'Empresa / produtor'], ['categoria', 'Categoria'], ['empresa_nif', 'NIF'], ['nifap', 'NIFAP'], ['n_aplicador', 'N.º de aplicador'], ['ggn', 'GLOBALG.A.P. (GGN)'], ['morada', 'Morada'], ['codigo_postal', 'Código postal'], ['empresa_localidade', 'Localidade da empresa'], ['empresa_telefone', 'Telefone da empresa', 'tel'], ['empresa_email', 'E-mail da empresa', 'email'], ['site', 'Site', 'url']];
  function abrirFicha(id, aba) {
    const u = (A.users || []).find((x) => x.id === id); if (!u) return;
    A.ficha = id; A.fichaAba = aba || A.fichaAba || 'perfil';
    const p = u.perfil || {}, es = A.exps || [], eu = (k().sessao.user || {}).id === u.id;
    const abas = [['perfil', 'Dados pessoais', 'maodeobra'], ['acessos', 'Explorações', 'exploracao'], ['seguranca', 'Conta e segurança', 'alertas'], ['hist', 'Histórico', 'relatorios']];
    const pain = {
      perfil: CAMPOS.map(([n, l, t]) => '<label>' + l + '<input name="' + n + '" type="' + (t || 'text') + '" value="' + esc(p[n] == null ? '' : p[n]) + '"></label>').join('') + '<label class="full">Sobre<textarea name="sobre" rows="2">' + esc(p.sobre || '') + '</textarea></label><p class="full mut" style="font-size:13px;margin:0">Conta criada em ' + dt(u.criado_em) + (p.aceitou_termos_em ? ' · aceitou os termos em ' + dt(p.aceitou_termos_em) : '') + ' · perfil alterado em ' + dt(p.atualizado_em) + '</p>',
      acessos: '<div class="full"><table class="stack"><thead><tr><th>Exploração</th><th>Proprietário</th><th>Papel</th><th></th></tr></thead><tbody>' + es.map((x) => { const m = (u.exploracoes || []).find((y) => y.id === x.id); return '<tr><td><b>' + esc(x.nome) + '</b></td><td>' + esc(x.dono || '') + '</td><td><select data-adm-membro="' + esc(x.id + '|' + u.id) + '">' + ['', 'leitor', 'editor', 'dono'].map((pp) => '<option value="' + pp + '"' + ((m ? m.papel : '') === pp ? ' selected' : '') + '>' + (pp === 'dono' ? 'proprietário' : pp || '— sem acesso —') + '</option>').join('') + '</select></td><td class="n">' + (m ? '<button type="button" class="b s" data-act="adm-apoio" data-id="' + esc(x.id) + '">Modo de apoio</button>' : '') + '</td></tr>'; }).join('') + '</tbody></table></div>',
      seguranca: '<div class="full"><p style="margin:0 0 10px">' + esc(u.email) + ' · ' + estado(u) + (u.admin ? ' <span class="pill ok">administrador</span>' : '') + '<br><span class="mut" style="font-size:13px">Último acesso: ' + dt(u.ultimo_acesso) + '. As palavras-passe ficam cifradas no Supabase: ninguém as pode ver, nem o administrador.</span></p>'
        + '<div class="adm-acoes">'
        + (u.confirmado ? '' : '<button type="button" class="b" data-act="adm-confirmar" data-id="' + esc(u.id) + '">Confirmar a conta</button>')
        + '<button type="button" class="b" data-act="adm-reset" data-email="' + esc(u.email) + '">Enviar a ligação para mudar a palavra-passe</button>'
        + '<button type="button" class="b" data-act="adm-senha" data-id="' + esc(u.id) + '">Dar uma palavra-passe temporária</button>'
        + '<button type="button" class="b" data-act="adm-sessoes" data-id="' + esc(u.id) + '">Terminar as sessões</button>'
        + (eu ? '' : '<button type="button" class="b' + (u.suspenso ? '' : ' d') + '" data-act="adm-suspender" data-id="' + esc(u.id) + '" data-v="' + (u.suspenso ? '0' : '1') + '">' + (u.suspenso ? 'Reativar a conta' : 'Suspender a conta') + '</button>')
        + '<button type="button" class="b" data-act="adm-admin" data-id="' + esc(u.id) + '" data-v="' + (u.admin ? '0' : '1') + '">' + (u.admin ? 'Despromover de administrador do site' : 'Promover a administrador do site') + '</button>'
        + (eu ? '' : '<button type="button" class="b d" data-act="adm-apagar" data-id="' + esc(u.id) + '">Apagar a conta</button>') + '</div>'
        + (A.senhaNova && A.senhaNova.id === u.id ? '<div class="banner" style="margin-top:12px">Palavra-passe temporária: <b class="mono">' + esc(A.senhaNova.s) + '</b> · dê-a à pessoa por um meio seguro (pessoalmente ou por telefone). Só aparece agora; ao entrar, a pessoa tem de escolher outra.</div>' : '') + '</div>',
      hist: '<div class="full" id="adm-hist-u">' + histUser(u) + '</div>',
    };
    $('#dlg').innerHTML = '<form method="dialog" id="fadmuser"><header><h2 id="dlgt">' + esc(nomeDe(u) || u.email) + '</h2><button type="button" class="b s" data-act="adm-ficha-fechar">Fechar</button></header>'
      + '<nav class="abas" role="tablist">' + abas.map(([v, t, ic]) => '<button type="button" data-act="aba" data-aba="' + v + '" class="' + (v === A.fichaAba ? 'on' : '') + '">' + I(ic, 22) + '<span>' + t + '</span><i class="aba-n"></i></button>').join('') + '</nav>'
      + '<div class="body">' + abas.map(([v]) => '<div class="aba-p" data-aba="' + v + '"' + (v === A.fichaAba ? '' : ' hidden') + '>' + pain[v] + '</div>').join('') + '</div>'
      + '<footer><button type="button" class="b" data-act="adm-ficha-fechar">Fechar</button><button type="submit" class="b p">Guardar os dados pessoais</button></footer></form>';
    const d = $('#dlg'); if (!d.open) d.showModal();
  }
  function histUser(u) {
    if (!A.aud) { A.aud = 'a carregar'; k().rpc('admin_auditoria', { limite: 1000 }).then((r) => { A.aud = r || []; const box2 = $('#adm-hist-u'); if (box2) box2.innerHTML = histUser(u); if (A.tab === 'aud') render(); }, (e) => { A.aud = { erro: e.message }; }); }
    if (A.aud === 'a carregar') return '<p class="mut">A carregar…</p>';
    if (A.aud.erro) return '<p class="neg">' + esc(A.aud.erro) + '</p>';
    const xs = A.aud.filter((a) => a.alvo === u.email || a.quem === u.email).slice(0, 100);
    return xs.length ? '<table class="stack"><tbody>' + xs.map((a) => '<tr><td class="d">' + dt(a.em) + '</td><td>' + esc(a.quem) + '</td><td>' + esc(a.acao) + (a.exploracao ? ' · ' + esc(a.exploracao) : '') + '</td></tr>').join('') + '</tbody></table>' : '<p class="mut">Sem registos.</p>';
  }
  document.addEventListener('click', (ev) => { const b = ev.target.closest && ev.target.closest('#fadmuser .abas [data-aba]'); if (b) A.fichaAba = b.dataset.aba; }, true);
  AG.ON.submit.fadmuser = async (f) => {
    const dados = {}; CAMPOS.forEach(([n]) => { dados[n] = f.elements[n].value.trim(); }); dados.sobre = f.elements.sobre.value.trim();
    const id = A.ficha;
    try { toast(await k().rpc('admin_perfil', { alvo: id, dados })); $('#dlg').close(); A.ficha = ''; A.estado = ''; A.aud = null; render(); }
    catch (e) { toast('Não foi possível: ' + e.message); }
  };
  // ações da ficha: correm e voltam a abrir a ficha atualizada
  const naFicha = async (fn) => { try { const r = await fn(); toast(String(r || 'Feito.')); } catch (e) { toast('Não foi possível: ' + e.message); } A.estado = ''; A.aud = null; await carregar(); };
  Object.assign(AG.ACTS, {
    'adm-reclamar': () => accao(() => k().rpc('reclamar_admin')),
    'adm-tab': (b) => { A.tab = b.dataset.v; if (A.tab === 'aud') A.aud = null; if (A.tab === 'apag') A.apag = null; render(); },
    'adm-ficha': (b) => { A.senhaNova = ''; abrirFicha(b.dataset.id, 'perfil'); },
    'adm-ficha-fechar': () => { A.ficha = ''; A.senhaNova = ''; $('#dlg').close(); },
    'adm-admin': (b) => naFicha(() => k().rpc('admin_definir_admin', { alvo: b.dataset.id, sim: b.dataset.v === '1' })),
    'adm-confirmar': (b) => naFicha(() => k().rpc('admin_confirmar', { alvo: b.dataset.id })),
    'adm-reset': (b) => naFicha(async () => { await k().recuperar(b.dataset.email, location.origin + location.pathname + '#conta'); return 'Enviado o e-mail para ' + b.dataset.email + ' escolher uma palavra-passe nova.'; }),
    'adm-senha': (b) => { if (b.dataset.conf !== '1') { b.dataset.conf = '1'; b.textContent = 'Confirmar: gerar e definir'; return; } const s = AGDR.gerarSenha(); A.senhaNova = { id: b.dataset.id, s }; naFicha(() => k().rpc('admin_senha_temporaria', { alvo: b.dataset.id, senha: s })); },
    'adm-sessoes': (b) => naFicha(() => k().rpc('admin_terminar_sessoes', { alvo: b.dataset.id })),
    'adm-suspender': (b) => { if (b.dataset.v === '1' && b.dataset.conf !== '1') { b.dataset.conf = '1'; b.textContent = 'Confirmar: suspender'; return; } naFicha(() => k().rpc('admin_suspender', { alvo: b.dataset.id, sim: b.dataset.v === '1' })); },
    'adm-apagar': (b) => { if (b.dataset.conf !== '1') { b.dataset.conf = '1'; b.textContent = 'Confirmar: apagar a conta'; return; } A.ficha = ''; $('#dlg').close(); accao(() => k().rpc('admin_apagar_utilizador', { alvo: b.dataset.id })); },
    'adm-restaurar': async (b) => { try { toast(String(await k().rpc(b.dataset.tipo === 'conta' ? 'admin_restaurar_conta' : 'admin_restaurar_exploracao', b.dataset.tipo === 'conta' ? { alvo: b.dataset.id } : { exp: b.dataset.id }))); } catch (e) { toast('Não foi possível: ' + e.message); } A.apag = null; A.estado = ''; await carregar(); render(); },
    'adm-apagar-def': async (b) => { if (!(await AGDR.confirmar('Apagar definitivamente?', b.dataset.tipo === 'conta' ? 'A conta e o acesso desta pessoa são apagados de vez. Não é possível desfazer.' : 'A unidade de exploração e todos os registos são apagados de vez. Não é possível desfazer.'))) return; try { toast(String(await k().rpc(b.dataset.tipo === 'conta' ? 'admin_apagar_utilizador' : 'admin_apagar_exploracao', b.dataset.tipo === 'conta' ? { alvo: b.dataset.id } : { exp: b.dataset.id }))); } catch (e) { toast('Não foi possível: ' + e.message); } A.apag = null; A.estado = ''; await carregar(); render(); },
    'adm-apagar-exp': (b) => { if (b.dataset.conf !== '1') { b.dataset.conf = '1'; b.textContent = 'Confirmar: apagar tudo'; return; } accao(() => k().rpc('admin_apagar_exploracao', { exp: b.dataset.id })); },
    'adm-apoio': (b) => { window.open(location.pathname + '?apoio=' + encodeURIComponent(b.dataset.id) + '#painel', '_blank', 'noopener'); },
    'adm-ver': async (b) => { A.tab = 'exps'; A.ver = b.dataset.id; A.regs = null; A.col = ''; A.edit = ''; render(); try { A.regs = await k().puxar(A.ver, ''); } catch (e) { A.regs = []; toast('Erro: ' + e.message); } render(); },
    'adm-col': (b) => { A.col = b.dataset.v; A.edit = ''; render(); },
    'adm-edit': (b) => { A.edit = b.dataset.id; render(); },
    'adm-del-reg': async (b) => { const r = (A.regs || []).find((x) => x.colecao + '|' + x.id === b.dataset.id); if (!r) return; await accao(() => k().empurrar(A.ver, [{ colecao: r.colecao, id: r.id, dados: {}, atualizado: new Date().toISOString(), apagado: true }]), 'Registo apagado.'); r.apagado = true; render(); },
    'adm-recarregar': () => { A.estado = ''; A.admin = null; A.aud = null; A.apag = null; render(); },
    'adm-gerar': (b) => { const f = b.closest('form'); if (f) { f.elements.senha.value = AGDR.gerarSenha(); f.elements.senha.type = 'text'; } },
  });
  AG.ON.change.push(async (e) => {
    if (!e.dataset || !e.dataset.admMembro) return false;
    const [exp, alvo] = e.dataset.admMembro.split('|');
    await naFicha(() => k().rpc('admin_membro', { exp, alvo, papel_novo: e.value || null }));
    return true;
  });
  AG.ON.input.push((e) => { if (e.id !== 'adm-q') return false; A.q = e.value; clearTimeout(A.t); A.t = setTimeout(() => { const pos = e.selectionStart; render(); const n = $('#adm-q'); if (n) { n.focus(); try { n.setSelectionRange(pos, pos); } catch (x) {} } }, 250); return true; });
  AG.ON.submit.fadmnovo = async (f) => {
    const g = (n) => (f.elements[n] ? f.elements[n].value.trim() : '');
    const email = g('email'), senha = f.elements.senha.value, exp = g('exp'), papel = g('papel');
    if (!email) { toast('Indique o e-mail.'); return; }
    if (senha.length < 10 || !AGDR.forcaSenha(senha, email).ok) { toast('A palavra-passe temporária precisa de 10 ou mais caracteres com letras e algarismos (use «Gerar»).'); return; }
    await accao(async () => {
      const id = await k().criarConta(email, senha, { nome: g('nome'), apelido: g('apelido'), telefone: g('telefone') });
      if (!id) throw new Error('o Supabase não devolveu o utilizador');
      await k().rpc('admin_confirmar', { alvo: id });
      try { await k().rpc('admin_senha_temporaria', { alvo: id, senha }); } catch (e) {}
      if (exp) await k().rpc('admin_membro', { exp, alvo: id, papel_novo: papel });
      return 'Utilizador ' + email + ' criado' + (exp ? ' com acesso à exploração' : '') + '. Ao entrar, tem de escolher a sua palavra-passe.';
    });
  };
  AG.ON.submit.fadmreg = async (f) => {
    const r = (A.regs || []).find((x) => x.colecao + '|' + x.id === A.edit); if (!r) return;
    let dados; try { dados = JSON.parse(f.elements.json.value); } catch (e) { toast('JSON inválido: ' + e.message); return; }
    await accao(() => k().empurrar(A.ver, [{ colecao: r.colecao, id: r.id, dados, atualizado: new Date().toISOString(), apagado: false }]), 'Registo gravado.');
    r.dados = dados; A.edit = ''; render();
  };

  // ---------- página ----------
  const NM = () => ({ ...AGDR.NOMES, sub: 'Subparcelas', atv: 'Atividades', prod: 'Produtos', compra: 'Compras', venda: 'Vendas', custo: 'Custos', inv: 'Investimentos', trab: 'Trabalhadores', maq: 'Máquinas', tarefa: 'Tarefas', setor: 'Setores', ent: 'Entidades', parc: 'Parcelas', zona: 'Zonas', rec: 'Recomendações', regra: 'Alertas', anexo: 'Anexos', presenca: 'Presenças', doc: 'Documentos', wcx: 'Dados importados', cfg: 'Definições', receita: 'Receitas', acerto: 'Acertos de colheita', fixo: 'Custos que se repetem', orcam: 'Orçamentos', entrega: 'Entregas de embalagens vazias', lcompra: 'Itens da lista de compras', ordem: 'Ordens de trabalho', oper: 'Operações', justif: 'Justificações', embal: 'Tipos de embalagem', contador: 'Contadores de rega' });
  RENDER.admin = () => {
    const c = k();
    const t = 'Administração do site', s = 'Utilizadores, acessos, auditoria e todos os dados do sistema';
    if (AG.DEMO) return { t, s, h: box('Sem administração na demonstração', '', '<p>A demonstração não tem contas nem utilizadores. Esta página só funciona com sessão iniciada numa conta de administrador.</p>') };
    if (!c) return { t, s, h: AG.cardBD ? AG.cardBD() : box('Base de dados por ligar', '', '<p>Indique o endereço e a chave do projeto Supabase.</p>') };
    if (!c.sessao) return { t, s, h: box('Entre na sua conta', '', '<p>A administração só está disponível depois de <a href="apresentacao.html#entrar">entrar na sua conta</a>.</p>') };
    if (!A.estado) carregar();
    if (A.admin == null) return { t, s, h: '<p class="mut">A verificar as permissões…</p>' + (A.erro ? '<p class="neg">' + esc(A.erro) + '</p>' : '') };
    if (!A.admin) return { t, s, h: box('Sem permissão de administrador', '', A.ha === false ? '<p>Ainda não há nenhum administrador nesta base de dados. Quem carregar primeiro no botão fica administrador.</p><button class="b p" data-act="adm-reclamar">Tornar-me administrador</button>' : '<p>Só os administradores veem esta página. Peça acesso a um administrador.</p>') };
    const us = A.users || [], es = A.exps || [], sis = A.sis || {};
    const tabs = '<div class="chips" style="margin-bottom:14px">' + [['users', 'Utilizadores (' + us.length + ')'], ['exps', 'Explorações e dados (' + es.length + ')'], ['apag', 'Apagados' + (Array.isArray(A.apag) && A.apag.length ? ' (' + A.apag.length + ')' : '')], ['copias', 'Cópias de segurança' + (AGDR.copias && AGDR.copias.mau() ? ' (!)' : '')], ['aud', 'Auditoria'], ['sis', 'Sistema']].map(([v, tt]) => '<button class="chip ' + (A.tab === v ? 'on' : '') + '" data-act="adm-tab" data-v="' + v + '">' + tt + '</button>').join('') + '</div>';
    let h = (AGDR.copias && A.tab !== 'copias' ? AGDR.copias.aviso() : '') + '<div class="kpis">' + AG.kpi('Utilizadores', String(us.length), (sis.ativos_30d != null ? sis.ativos_30d + ' ativos nos últimos 30 dias' : '')) + AG.kpi('Explorações', String(es.length), us.filter((u) => u.admin).length + ' administradores') + AG.kpi('Registos', fmt0.format(Number(sis.registos != null ? sis.registos : es.reduce((t2, x) => t2 + Number(x.registos || 0), 0))), sis.registos_7d != null ? fmt0.format(sis.registos_7d) + ' alterados em 7 dias' : '') + AG.kpi('Contas suspensas', String(us.filter((u) => u.suspenso).length), us.filter((u) => !u.confirmado).length + ' por confirmar') + '</div>' + tabs;
    if (A.tab === 'users') {
      const q = (window.FATURA ? window.FATURA.norm : (x) => String(x || '').toLowerCase())(A.q);
      const nq = window.FATURA ? window.FATURA.norm : (x) => String(x || '').toLowerCase();
      const lista = us.filter((u) => !q || nq([u.email, nomeDe(u), (u.perfil || {}).telefone, (u.perfil || {}).empresa, (u.perfil || {}).empresa_nif, ...(u.exploracoes || []).map((x) => x.nome)].join(' ')).includes(q));
      const exSel = '<select name="exp"><option value="">— sem exploração —</option>' + es.map((x) => '<option value="' + esc(x.id) + '">' + esc(x.nome) + '</option>').join('') + '</select>';
      h += box('Utilizadores', 'Dados pessoais, estado da conta e acessos · as palavras-passe ficam cifradas e nunca são mostradas', '<div style="padding:12px 16px 0"><input id="adm-q" type="search" placeholder="Procurar por nome, e-mail, telefone, empresa, NIF ou exploração" value="' + esc(A.q) + '"></div><div class="scroll"><table class="stack"><thead><tr><th>Utilizador</th><th>Contacto</th><th>Empresa</th><th>Conta</th><th>Último acesso</th><th>Explorações</th><th>Administrador do site</th><th></th></tr></thead><tbody>'
        + lista.map((u) => { const p = u.perfil || {}; return '<tr><td><b>' + esc(nomeDe(u) || '—') + '</b>' + (u.admin ? ' <span class="pill ok">admin</span>' : '') + '<br><span class="mut" style="font-size:12px">' + esc(u.email) + '</span></td><td>' + esc(p.telefone || '') + (p.localidade ? '<br><span class="mut" style="font-size:12px">' + esc(p.localidade) + '</span>' : '') + '</td><td>' + esc(p.empresa || '') + (p.empresa_nif ? '<br><span class="mut" style="font-size:12px">NIF ' + esc(p.empresa_nif) + '</span>' : '') + '</td><td>' + estado(u) + '</td><td class="d">' + dt(u.ultimo_acesso) + '</td><td>' + (u.exploracoes || []).map((x) => esc(x.nome) + ' <span class="mut">(' + esc(x.papel === 'dono' ? 'proprietário' : x.papel) + ')</span>').join('<br>') + '</td><td>' + (u.admin ? '<span class="pill ok">Sim</span> <button class="b s d" data-act="adm-admin" data-id="' + esc(u.id) + '" data-v="0" title="Deixa de ter acesso à administração do site">Despromover</button>' : '<button class="b s" data-act="adm-admin" data-id="' + esc(u.id) + '" data-v="1" title="Passa a ter acesso à administração do site">Promover</button>') + '</td><td class="n"><button class="b s p" data-act="adm-ficha" data-id="' + esc(u.id) + '">Ficha</button></td></tr>'; }).join('') + '</tbody></table></div>', { pad: 0 });
      h += box('Criar utilizador', 'A conta fica confirmada; ao entrar pela primeira vez, a pessoa escolhe a sua palavra-passe', '<form id="fadmnovo" class="adm-novo"><label>Nome<input name="nome" autocomplete="off"></label><label>Apelido<input name="apelido" autocomplete="off"></label><label>E-mail<input name="email" type="email" autocomplete="off" required></label><label>Telemóvel<input name="telefone" type="tel" autocomplete="off"></label><label>Palavra-passe temporária<span class="row" style="gap:6px;flex-wrap:nowrap"><input name="senha" type="password" autocomplete="new-password" required><button class="b s" type="button" data-act="adm-gerar">Gerar</button></span></label><label>Exploração' + exSel + '</label><label>Papel<select name="papel"><option>editor</option><option>leitor</option><option value="dono">proprietário</option></select></label><div><button class="b p" type="submit">Criar</button></div></form>');
    } else if (A.tab === 'exps') {
      h += box('Explorações', 'Modo de apoio: abre a exploração noutro separador, à parte dos dados deste dispositivo, e fica registado na auditoria', es.length ? '<div class="scroll"><table class="stack"><thead><tr><th>Exploração</th><th>Proprietário</th><th class="n">Membros</th><th class="n">Registos</th><th>Última alteração</th><th></th></tr></thead><tbody>' + es.map((x) => '<tr><td><b>' + esc(x.nome) + '</b><br><span class="mut" style="font-size:12px">criada em ' + dt(x.criado_em) + '</span></td><td>' + esc(x.dono || '') + '</td><td class="n">' + x.membros + '</td><td class="n">' + fmt0.format(Number(x.registos || 0)) + '</td><td class="d">' + dt(x.ultima_alteracao) + '</td><td class="n"><button class="b s p" data-act="adm-apoio" data-id="' + esc(x.id) + '">Modo de apoio</button> <button class="b s" data-act="adm-ver" data-id="' + esc(x.id) + '">Ver dados</button> <button class="b s d" data-act="adm-apagar-exp" data-id="' + esc(x.id) + '">Apagar</button></td></tr>').join('') + '</tbody></table></div>' : '<p class="mut">Ainda não há explorações.</p>', { pad: es.length ? 0 : undefined });
      if (A.ver) {
        const ex = es.find((x) => x.id === A.ver) || {};
        if (!A.regs) h += box('Dados de ' + esc(ex.nome || ''), '', '<p class="mut">A carregar…</p>');
        else {
          const vivos = A.regs.filter((r) => !r.apagado), cols = {}; vivos.forEach((r) => { cols[r.colecao] = (cols[r.colecao] || 0) + 1; });
          const col = A.col && cols[A.col] ? A.col : Object.keys(cols)[0], nm = NM();
          const lista = vivos.filter((r) => r.colecao === col).slice(0, 400);
          const ed = A.edit && vivos.find((r) => r.colecao + '|' + r.id === A.edit);
          h += box('Dados de ' + esc(ex.nome || ''), C.nq(vivos.length, 'registo', 'registos'), '<div class="chips" style="margin-bottom:10px">' + Object.entries(cols).sort().map(([c2, n]) => '<button class="chip ' + (c2 === col ? 'on' : '') + '" data-act="adm-col" data-v="' + esc(c2) + '">' + esc(nm[c2] || c2) + ' (' + n + ')</button>').join('') + '</div>'
            + (ed ? '<form id="fadmreg" style="margin-bottom:12px"><p class="mut" style="margin:0 0 6px">' + esc(ed.colecao + ' / ' + ed.id) + '</p><textarea name="json" style="min-height:260px;font-family:monospace;font-size:12px">' + esc(JSON.stringify(ed.dados, null, 2)) + '</textarea><div class="row" style="margin-top:8px"><button class="b p" type="submit">Gravar alterações</button><button class="b" type="button" data-act="adm-edit" data-id="">Fechar</button></div></form>' : '')
            + '<div class="scroll"><table><tbody>' + lista.map((r) => { const d = r.dados || {}; return '<tr><td>' + esc(d.nome || d.titulo || d.desc || d.codigo || d.num || (d.data ? d.data + ' · ' + (d.tipo || '') : r.id)) + '</td><td class="mut" style="font-size:12px">' + esc(r.id) + '</td><td class="d">' + dt(r.atualizado) + '</td><td class="n"><button class="b s" data-act="adm-edit" data-id="' + esc(r.colecao + '|' + r.id) + '">Editar</button> <button class="b s d" data-act="adm-del-reg" data-id="' + esc(r.colecao + '|' + r.id) + '">Apagar</button></td></tr>'; }).join('') + '</tbody></table></div>');
        }
      }
    } else if (A.tab === 'apag') {
      if (!A.apag) { A.apag = 'a carregar'; c.rpc('admin_apagados').then((r) => { A.apag = r || []; render(); }, (e) => { A.apag = { erro: /admin_apagados/.test(e.message) ? 'Falta aplicar na base de dados o ficheiro db/2026-12-24-apagados-recuperaveis.sql.' : e.message }; render(); }); }
      const xs = Array.isArray(A.apag) ? A.apag : [];
      h += box('Contas e unidades apagadas', 'Quando alguém apaga a sua conta ou a sua unidade de exploração, os dados ficam guardados aqui: pode restaurá-los (por exemplo, se a conta tiver sido usada por outra pessoa) ou apagá-los definitivamente', A.apag === 'a carregar' ? '<p class="mut">A carregar…</p>' : A.apag && A.apag.erro ? '<p class="neg">' + esc(A.apag.erro) + '</p>' : xs.length ? '<div class="scroll"><table class="stack"><thead><tr><th>Tipo</th><th>Nome</th><th>E-mail / proprietário</th><th>Apagada em</th><th>Por</th><th class="n">Registos</th><th></th></tr></thead><tbody>' + xs.map((x) => '<tr><td>' + (x.tipo === 'conta' ? 'Conta' : 'Unidade de exploração') + '</td><td><b>' + esc(x.nome || '—') + '</b></td><td>' + esc(x.email || '') + '</td><td class="d">' + dt(x.apagada_em) + '</td><td>' + esc(x.apagada_por || '') + '</td><td class="n">' + (x.tipo === 'conta' ? '' : fmt0.format(Number(x.registos || 0))) + '</td><td class="n" style="white-space:nowrap"><button class="b s p" data-act="adm-restaurar" data-tipo="' + esc(x.tipo) + '" data-id="' + esc(x.id) + '">Restaurar</button> <button class="b s d" data-act="adm-apagar-def" data-tipo="' + esc(x.tipo) + '" data-id="' + esc(x.id) + '">Apagar definitivamente</button></td></tr>').join('') + '</tbody></table></div>' : '<p class="mut">Não há contas nem unidades apagadas.</p>');
    } else if (A.tab === 'copias') {
      h += AGDR.copias ? AGDR.copias.painel() : '';
    } else if (A.tab === 'aud') {
      if (!A.aud) { A.aud = 'a carregar'; c.rpc('admin_auditoria', { limite: 1000 }).then((r) => { A.aud = r || []; render(); }, (e) => { A.aud = { erro: e.message }; render(); }); }
      const xs = Array.isArray(A.aud) ? A.aud : [];
      h += box('Auditoria', 'Ações dos administradores e alterações às contas (as palavras-passe nunca ficam registadas)', A.aud === 'a carregar' ? '<p class="mut">A carregar…</p>' : A.aud && A.aud.erro ? '<p class="neg">' + esc(A.aud.erro) + '</p>' : xs.length ? '<div class="scroll"><table class="stack"><thead><tr><th>Quando</th><th>Quem</th><th>Ação</th><th>Utilizador</th><th>Exploração</th></tr></thead><tbody>' + xs.slice(0, 500).map((a) => '<tr><td class="d">' + dt(a.em) + '</td><td>' + esc(a.quem) + '</td><td>' + esc(a.acao) + '</td><td>' + esc(a.alvo || (a.detalhe && a.detalhe.email) || '') + '</td><td>' + esc(a.exploracao || (a.detalhe && a.detalhe.exploracao) || '') + '</td></tr>').join('') + '</tbody></table></div>' : '<p class="mut">Sem registos.</p>', { pad: xs.length ? 0 : undefined });
    } else {
      const pc = sis.por_colecao || {}, nm = NM();
      h += box('Estado do sistema', sis.agora ? 'Atualizado a ' + dt(sis.agora) : '', '<table class="stack"><tbody>'
        + [['Contas', (sis.utilizadores || 0) + ' (' + (sis.confirmados || 0) + ' confirmadas, ' + (sis.suspensos || 0) + ' suspensas, ' + (sis.admins || 0) + ' administradores)'], ['Ativos nos últimos 30 dias', sis.ativos_30d], ['Explorações', sis.exploracoes], ['Registos', fmt0.format(Number(sis.registos || 0)) + ' (' + fmt0.format(Number(sis.apagados || 0)) + ' apagados guardados para sincronizar)'], ['Anexos', sis.anexos && sis.anexos.ficheiros != null ? sis.anexos.ficheiros + ' ficheiros · ' + mb(sis.anexos.bytes) : '—'], ['Sistemas de rega ligados', sis.rega_dispositivos], ['Tamanho da base de dados', sis.tamanho_bd ? mb(sis.tamanho_bd) + ' (o plano gratuito do Supabase vai até 500 MB)' : '—'], ['PostgreSQL', sis.versao_pg]].map(([a, b]) => '<tr><td>' + a + '</td><td><b>' + esc(b == null ? '—' : String(b)) + '</b></td></tr>').join('') + '</tbody></table>'
        + (Object.keys(pc).length ? '<h3>Registos por tipo</h3><div class="chips">' + Object.entries(pc).sort((a, b) => b[1] - a[1]).map(([c2, n]) => '<span class="chip">' + esc(nm[c2] || c2) + ' · ' + fmt0.format(n) + '</span>').join('') + '</div>' : '')
        + '<h3>Segurança</h3><ul class="mut" style="font-size:14px;margin-top:4px"><li>Palavras-passe cifradas pelo Supabase Auth (bcrypt); o AgroDR nunca as guarda nem as mostra.</li><li>Cada pedido à base de dados é verificado no servidor (segurança por linha): cada pessoa só vê as suas explorações; os administradores veem tudo e cada ação fica na auditoria.</li><li>Contas suspensas perdem o acesso de imediato, mesmo com a sessão aberta.</li><li>O modo de apoio abre os dados do utilizador à parte, sem os misturar com os deste dispositivo.</li></ul>');
      // ligação à base de dados (só aqui, na administração)
      h += (AG.cardBD ? AG.cardBD() : '');
    }
    return { t, s, h: h + (A.erro ? '<p class="neg">' + esc(A.erro) + '</p>' : ''), ctl: '<button class="b" data-act="adm-recarregar">Atualizar</button> <button class="b p" data-act="modo-unid">Ir para as unidades de exploração</button> <a class="b" href="#conta">A minha conta</a> <button class="b" data-act="conta-sair">Sair</button>' };
  };
})();
