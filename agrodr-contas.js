// AgroDR — contas de utilizador, «A minha conta» (Perfil, A minha empresa, Configurações, Equipa):
//  · entrar, criar conta com os dados pessoais e a aceitação dos termos, recuperar a palavra-passe pelo e-mail;
//  · perfil e dados da empresa (NIF, NIFAP, n.º de aplicador, GLOBALG.A.P.…), preferências e avisos;
//  · segurança: mudar a palavra-passe (pede a atual), mudar o e-mail, sair de todos os dispositivos, apagar a conta;
//  · equipa da exploração: quem tem acesso, com que papel (dono, editor, leitor), convites;
//  · histórico: o que o administrador fez na sua conta ou exploração (auditoria);
//  · palavra-passe temporária dada pelo administrador: obriga a escolher outra ao entrar.
// As palavras-passe nunca passam pelo AgroDR: vão diretas para o Supabase Auth, que as guarda cifradas.
(function () {
  const AG = window.AG, AGDR = window.AGDR;
  if (!AG || !AGDR) return;
  const { esc, $, toast, RENDER, VIEWS } = AG;
  const render = () => AG.render();
  const I = (k, s) => (AGDR.ICON ? AGDR.ICON(k, s || 20) : '');
  const box = AGDR.box;
  const k = () => (AG.bdCli ? AG.bdCli() : null);
  const dt = (d) => (d ? AG.dataHora(d) : '—');
  if (!VIEWS.some((v) => v[0] === 'conta')) VIEWS.push(['conta', 'A minha conta']);

  const CT = { perfil: null, estado: '', erro: '', aba: 'perfil', modo: 'entrar', equipa: null, equipaExp: '', aud: null };
  const PROF = ['Produtor', 'Gestor de produção', 'Técnico/a', 'Consultor', 'Contabilidade', 'Gestor de equipa', 'Gestor de colheita', 'Investigador(a)', 'Estudante', 'Administração', 'Diretor(a)', 'Financeiro(a)', 'Operações', 'Coordenador(a)', 'Trabalhador de campo', 'Maquinista', 'Outro'];
  const CATEG = ['Produção agrícola', 'Associação de produtores', 'Consultora técnica', 'Fornecedor de serviços', 'Fornecedor de produtos', 'Viveirista', 'Universidade / investigação', 'Indústria', 'Administração pública', 'Outro'];
  const PAISES = INTL.paises().map((x) => INTL.nomePais(x[0], 'pt')).sort((a, b) => a.localeCompare(b, 'pt'));
  AGDR.CONTAS = { PROF, CATEG, PAISES };

  // ---------- palavra-passe ----------
  const FRACAS = ['12345678', '123456789', 'password', 'palavrapasse', 'qwertyui', 'agrodr', '11111111', 'abcdefgh', 'portugal'];
  // Força da palavra-passe (0 a 4) e o que falta. Mínimo aceite: 8 caracteres com letras e algarismos.
  const forca = (p, email) => {
    p = String(p || ''); const f = [];
    let n = 0;
    if (p.length >= 8) n++; else f.push('pelo menos 8 caracteres');
    if (/[a-zA-Z]/.test(p) && /\d/.test(p)) n++; else f.push('letras e algarismos');
    if (/[a-z]/.test(p) && /[A-Z]/.test(p)) n++; else f.push('maiúsculas e minúsculas');
    if (p.length >= 12 || /[^A-Za-z0-9]/.test(p)) n++; else f.push('12 caracteres ou um símbolo');
    const base = p.toLowerCase().replace(/[^a-z0-9]/g, '');
    if (FRACAS.some((x) => base.includes(x)) || (email && base && String(email).toLowerCase().split('@')[0].replace(/[^a-z0-9]/g, '').includes(base))) { n = Math.min(n, 1); f.unshift('evite palavras óbvias ou o seu e-mail'); }
    return { n, ok: p.length >= 8 && /[a-zA-Z]/.test(p) && /\d/.test(p) && n >= 2, falta: f };
  };
  AGDR.forcaSenha = forca;
  const faltaTxt = (r, n) => { const e = r.falta.filter((x) => /^evite/.test(x)), o = r.falta.filter((x) => !/^evite/.test(x)).slice(0, n); return [...e, o.length ? 'falta ' + o.join(' e ') : ''].filter(Boolean).join('; '); };
  const medidor = (id) => '<div class="pw-m" id="' + id + '"><i></i><i></i><i></i><i></i><span class="mut"></span></div>';
  AG.ON.input.push((e) => {
    if (!e.matches || !e.matches('input[data-forca]')) return false;
    const m = document.getElementById(e.dataset.forca); if (!m) return true;
    const r = forca(e.value, (CT.perfil && CT.perfil.email) || '');
    m.querySelectorAll('i').forEach((x, i) => { x.className = i < r.n ? 'on n' + r.n : ''; });
    m.querySelector('span').textContent = !e.value ? '' : r.ok ? (r.n >= 4 ? 'Muito forte' : r.n === 3 ? 'Forte' : 'Aceitável') + (r.falta.length && r.n < 4 ? ' · melhor com ' + r.falta[0] : '') : 'Fraca: ' + faltaTxt(r, 2);
    return true;
  });
  // Palavra-passe aleatória forte (para o administrador dar a quem não recebe o e-mail).
  AGDR.gerarSenha = () => { const a = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789'; const v = new Uint32Array(14); crypto.getRandomValues(v); let s = [...v].map((x) => a[x % a.length]).join(''); return s.slice(0, 5) + '-' + s.slice(5, 10) + '-' + s.slice(10) + (/\d/.test(s) ? '' : '7'); };

  // ---------- carregar o perfil ----------
  async function carregar() {
    const c = k(); if (!c || !c.sessao) return;
    CT.estado = 'a carregar';
    try { CT.perfil = await c.perfil(); CT.erro = ''; INTL.daConta(CT.perfil); } catch (e) { CT.erro = /meu_perfil|404|function/i.test(e.message) ? 'Não foi possível ler o seu perfil: avise o administrador do site.' : e.message; CT.perfil = CT.perfil || null; }
    CT.estado = 'ok';
    if (CT.perfil && CT.perfil.trocar_senha) pedirNovaSenha('A sua palavra-passe foi definida pelo administrador. Escolha agora uma só sua.', true);
    avatar(); render(); if (CT.perfil && !CT.erro && AG.bdAcesso) await AG.bdAcesso(CT.perfil);
  }
  AGDR.contaPerfil = () => CT.perfil;
  AGDR.contaRecarregar = carregar;
  AGDR.equipaLista = () => (Array.isArray(CT.equipa) ? CT.equipa : []);
  function avatar() {
    const av = $('#avatar'); if (!av) return;
    if (AG.DEMO) { av.textContent = ''; av.title = ''; return; }
    const p = CT.perfil, s = k() && k().sessao;
    av.href = '#conta'; av.title = s ? 'A minha conta' + (s.user && s.user.email ? ' (' + s.user.email + ')' : '') : 'Entrar ou criar conta';
    const ini = p && (p.nome || p.apelido) ? ((p.nome || '')[0] || '') + ((p.apelido || '')[0] || (p.nome || '').split(' ').slice(-1)[0][1] || '') : s && s.user && s.user.email ? s.user.email.slice(0, 2) : 'DR';
    av.textContent = ini.toUpperCase();
    if (AGDR.avatarAplicar) AGDR.avatarAplicar(av, p, s);
  }
  AGDR.contaAvatar = avatar;
  setTimeout(avatar, 0);

  // ---------- ligação do e-mail: confirmação da conta ou recuperação da palavra-passe ----------
  async function ligacaoEmail() {
    const h = location.hash || '';
    if (/error_description=/.test(h)) { const q = new URLSearchParams(h.slice(1)); history.replaceState(null, '', location.pathname + location.search + '#conta'); toast('A ligação do e-mail não é válida: ' + (q.get('error_description') || q.get('error')) + '. Peça outra.'); render(); return; }
    if (!/access_token=/.test(h) || !k()) return;
    let r = null;
    try { r = await k().sessaoDaLigacao(h); } catch (e) { toast('Não consegui usar a ligação do e-mail: ' + e.message); }
    history.replaceState(null, '', location.pathname + location.search + '#conta');
    if (!r) { render(); return; }
    await carregar();
    if (r.tipo === 'recovery') pedirNovaSenha('Escolha a palavra-passe nova da sua conta (' + esc(r.user.email) + ').', true);
    else if (r.tipo === 'signup' || r.tipo === 'email_change') toast(r.tipo === 'signup' ? 'Conta confirmada. Bem-vindo ao AgroDR!' : 'E-mail alterado.');
    if (AG.bdAuto) await AG.bdAuto();
    if (AG.bdSync) AG.bdSync(true);
  }
  setTimeout(ligacaoEmail, 50);
  setTimeout(async () => { if (k() && k().sessao) { await carregar(); if (AG.bdAuto) AG.bdAuto(); } }, 800);

  // Janela para escolher a palavra-passe nova (recuperação ou palavra-passe temporária): não se pode fechar sem a mudar.
  function pedirNovaSenha(texto, obrigatoria) {
    const d = $('#dlg'); if (!d) return;
    d.innerHTML = '<form method="dialog" id="fnovasenha"><header><h2 id="dlgt">Nova palavra-passe</h2>' + (obrigatoria ? '' : '<button type="button" class="b x" data-act="fechar" aria-label="Fechar" title="Fechar">×</button>') + '</header><div class="body"><p class="full" style="margin:0">' + texto + '</p>'
      + '<label class="full">Palavra-passe nova<input name="senha" type="password" autocomplete="new-password" data-forca="pw-nova" required></label>' + medidor('pw-nova')
      + '<label class="full">Repita a palavra-passe<input name="senha2" type="password" autocomplete="new-password" required></label></div><footer><button type="submit" class="b p">Guardar a palavra-passe</button></footer></form>';
    d.dataset.obrigatorio = obrigatoria ? '1' : '';
    if (!d.open) d.showModal();
  }
  document.addEventListener('cancel', (ev) => { const d = $('#dlg'); if (ev.target === d && d.dataset.obrigatorio === '1' && d.querySelector('#fnovasenha')) ev.preventDefault(); }, true);
  AG.ON.submit.fnovasenha = async (f) => {
    const s1 = f.elements.senha.value, s2 = f.elements.senha2.value, r = forca(s1, (CT.perfil && CT.perfil.email) || '');
    if (s1 !== s2) { toast('As duas palavras-passe não são iguais.'); return; }
    if (!r.ok) { toast('Palavra-passe fraca: ' + faltaTxt(r, 2) + '.'); return; }
    try {
      await k().atualizarConta({ password: s1 });
      try { await k().rpc('senha_trocada'); } catch (e) {}
      const d = $('#dlg'); d.dataset.obrigatorio = ''; d.close();
      if (CT.perfil) CT.perfil.trocar_senha = false;
      toast('Palavra-passe alterada.');
    } catch (e) { toast('Não foi possível mudar a palavra-passe: ' + traduz(e.message)); }
  };
  const traduz = (m) => (/same.*password|different from the old/i.test(m) ? 'tem de ser diferente da anterior' : /weak|short|at least/i.test(m) ? 'o sistema não a aceita por ser fraca' : /invalid login/i.test(m) ? 'e-mail ou palavra-passe errados' : /banned/i.test(m) ? 'esta conta está suspensa ou foi apagada: fale com o administrador do site' : /not confirmed/i.test(m) ? 'confirme primeiro o e-mail (veja a caixa de correio)' : /rate limit|too many|seconds/i.test(m) ? 'muitas tentativas seguidas: espere um minuto' : /already registered|already exists/i.test(m) ? 'já existe uma conta com este e-mail' : m);
  AGDR.traduzErroConta = traduz;

  // ---------- página «A minha conta» ----------
  const fld = (n, l, t, v, extra) => '<label>' + l + '<input name="' + n + '" type="' + (t || 'text') + '" value="' + esc(v == null ? '' : v) + '"' + (extra || '') + '></label>';
  const sel = (n, l, xs, v) => '<label>' + l + '<select name="' + n + '"><option value=""></option>' + xs.map((x) => '<option' + (x === v ? ' selected' : '') + '>' + esc(x) + '</option>').join('') + (v && !xs.includes(v) ? '<option selected>' + esc(v) + '</option>' : '') + '</select></label>';
  const chk = (n, l, v) => '<label class="chk"><input type="checkbox" name="' + n + '"' + (v ? ' checked' : '') + '> ' + l + '</label>';
  const ABAS = [['perfil', 'Perfil', 'maodeobra'], ['empresa', 'A minha empresa', 'exploracao'], ['seguranca', 'Segurança', 'alertas'], ['pref', 'Preferências', 'definicoes'], ['equipa', 'Equipa e partilha', 'maodeobra'], ['hist', 'Histórico', 'relatorios']];
  function paginaFora(c) {
    const m = CT.modo;
    const tabs = '<div class="chips" style="margin-bottom:14px">' + [['entrar', 'Entrar'], ['criar', 'Criar conta'], ['recuperar', 'Esqueci-me da palavra-passe']].map(([v, t]) => '<button class="chip ' + (m === v ? 'on' : '') + '" data-act="conta-modo" data-v="' + v + '">' + t + '</button>').join('') + '</div>';
    let f = '';
    if (m === 'entrar') f = '<form id="fcentrar" class="conta-f">' + fld('email', 'E-mail', 'email', '', ' autocomplete="username" required') + fld('senha', 'Palavra-passe', 'password', '', ' autocomplete="current-password" required') + '<div class="row"><button class="b p" type="submit">Entrar</button><a href="#conta" data-act="conta-modo" data-v="recuperar">Esqueci-me da palavra-passe</a></div></form>';
    else if (m === 'criar') f = '<form id="fccriar" class="conta-f"><div class="grid2">' + fld('nome', 'Nome', 'text', '', ' autocomplete="given-name" required') + fld('apelido', 'Apelido', 'text', '', ' autocomplete="family-name"') + fld('email', 'E-mail', 'email', '', ' autocomplete="email" required') + fld('telefone', 'Telemóvel', 'tel', '', ' autocomplete="tel" placeholder="+351 9xx xxx xxx"') + fld('senha', 'Palavra-passe', 'password', '', ' autocomplete="new-password" data-forca="pw-criar" required') + fld('senha2', 'Repita a palavra-passe', 'password', '', ' autocomplete="new-password" required') + '</div>' + medidor('pw-criar')
      + '<label class="chk" style="margin:10px 0"><input type="checkbox" name="termos" required> Aceito que o AgroDR guarde os meus dados pessoais, também em cópias de segurança, só para eu usar a aplicação (posso vê-los, corrigi-los e apagar a conta quando quiser, como prevê o RGPD).</label><div class="row"><button class="b p" type="submit">Criar conta</button></div></form>';
    else f = '<form id="fcrecuperar" class="conta-f">' + fld('email', 'E-mail da conta', 'email', '', ' autocomplete="email" required') + '<p class="mut" style="font-size:13px;margin:6px 0 10px">Enviamos-lhe uma ligação para escolher uma palavra-passe nova. Se o e-mail não chegar, peça ajuda ao administrador.</p><div class="row"><button class="b p" type="submit">Enviar a ligação</button></div></form>';
    return box('Entrar no AgroDR', 'Uma conta para guardar os registos e os ter no telemóvel e no computador', (INTL.selLingua ? '<div class="row" style="justify-content:flex-end;margin:-6px 0 10px">' + INTL.selLingua(' style="width:auto"') + '</div>' : '') + tabs + f + (CT.erro ? '<p class="neg">' + esc(CT.erro) + '</p>' : ''));
  }
  // Página de entrada (depois da apresentação): entrar, criar conta, recuperar a palavra-passe ou ver a demonstração.
  RENDER.entrada = () => {
    const hm = (location.hash || '').slice(1);
    if (/^(entrar|criar|recuperar)$/.test(hm) && CT.hashModo !== hm) { CT.hashModo = hm; CT.modo = hm; CT.erro = ''; }
    return { t: 'Bem-vindo ao AgroDR', s: 'A gestão da exploração agrícola, simples e completa',
      h: '<section class="entrada ent-so"><div class="ent-conta">' + paginaFora() + '</div>'
        + '<div class="row ent-links"><a class="b" href="apresentacao.html">‹ Conhecer o AgroDR</a><button class="b" data-act="demo-entrar">Ver a demonstração</button></div>'
        + '<p class="mut" style="font-size:13px;text-align:center;margin-top:14px">Depois de entrar, abre a sua unidade de exploração ou cria uma nova. Os dados ficam protegidos por palavra-passe e por regras de acesso. <a href="apresentacao.html#seguranca">Saber mais</a></p></section>' };
  };
  RENDER.conta = () => {
    const t = 'A minha conta', c = k();
    if (AG.DEMO) return { t, s: 'Demonstração', h: box('Está na unidade de demonstração', 'A unidade de demonstração não se mistura com a sua conta', '<p>Para guardar os seus registos, saia da demonstração e entre ou crie a sua conta.</p><button class="b p" data-act="demo-sair">Sair da demonstração</button>') };
    if (!c) return { t, s: 'Contas de utilizador', h: box('Base de dados por ligar', '', '<p>A base de dados ainda não está ligada. O administrador do site liga-a na página de administração.</p>') };
    if (!c.sessao) return { t, s: 'Entrar ou criar conta', h: paginaFora() };
    if (!CT.estado) carregar();
    const p = CT.perfil;
    if (!p) return { t, s: (c.sessao.user && c.sessao.user.email) || '', h: CT.erro ? box('Perfil indisponível', '', '<p class="neg">' + esc(CT.erro) + '</p><button class="b" data-act="conta-sair">Sair</button>') : '<p class="mut">A carregar o seu perfil…</p>' };
    const nome = [p.nome, p.apelido].filter(Boolean).join(' ');
    const exps = p.exploracoes || [];
    const abas = '<div class="itabs">' + ABAS.map(([v, tt, ic]) => '<button class="' + (CT.aba === v ? 'on' : '') + '" data-act="conta-aba" data-v="' + v + '">' + I(ic, 26) + '<span>' + tt + '</span></button>').join('') + '</div>';
    let corpo = '';
    if (CT.aba === 'perfil') corpo = (AGDR.avatarEditor ? AGDR.avatarEditor(p) : '') + '<form id="fcperfil" class="grid2">' + fld('nome', 'Nome', 'text', p.nome, ' required') + fld('apelido', 'Apelido', 'text', p.apelido) + fld('telefone', 'Telemóvel', 'tel', p.telefone) + fld('data_nascimento', 'Data de nascimento', 'date', p.data_nascimento) + sel('pais', 'País', PAISES, p.pais) + fld('localidade', 'Localidade', 'text', p.localidade) + sel('profissao', 'Profissão', PROF, p.profissao) + '<label class="full">Sobre mim<textarea name="sobre" rows="3">' + esc(p.sobre || '') + '</textarea></label><div class="full"><button class="b p" type="submit">Guardar</button></div></form>';
    else if (CT.aba === 'empresa') corpo = '<form id="fcempresa" class="grid2">' + fld('empresa', 'Nome da empresa ou produtor', 'text', p.empresa) + sel('categoria', 'Categoria', CATEG, p.categoria) + fld('empresa_nif', 'NIF', 'text', p.empresa_nif, ' inputmode="numeric"') + fld('nifap', 'NIFAP', 'text', p.nifap) + fld('n_aplicador', 'N.º de aplicador de fitofármacos', 'text', p.n_aplicador) + fld('ggn', 'GLOBALG.A.P. (GGN)', 'text', p.ggn) + fld('morada', 'Morada', 'text', p.morada) + fld('codigo_postal', 'Código postal', 'text', p.codigo_postal, ' placeholder="0000-000"') + fld('empresa_localidade', 'Localidade', 'text', p.empresa_localidade) + fld('empresa_telefone', 'Telefone', 'tel', p.empresa_telefone) + fld('empresa_email', 'E-mail', 'email', p.empresa_email) + fld('site', 'Site', 'url', p.site, ' placeholder="https://"') + '<div class="full row"><button class="b p" type="submit">Guardar</button><button class="b" type="button" data-act="conta-para-exp">Usar nos dados da exploração (relatórios)</button></div></form>';
    else if (CT.aba === 'seguranca') corpo = '<div class="grid2"><form id="fcsenha"><h3>Palavra-passe</h3>' + fld('atual', 'Palavra-passe atual', 'password', '', ' autocomplete="current-password" required') + fld('senha', 'Palavra-passe nova', 'password', '', ' autocomplete="new-password" data-forca="pw-seg" required') + medidor('pw-seg') + fld('senha2', 'Repita a nova', 'password', '', ' autocomplete="new-password" required') + '<div class="row" style="margin-top:8px"><button class="b p" type="submit">Mudar a palavra-passe</button></div></form>'
      + '<form id="fcemail"><h3>E-mail</h3><p class="mut" style="font-size:14px;margin:0 0 6px">Atual: <b>' + esc(p.email || '') + '</b></p>' + fld('email', 'E-mail novo', 'email', '', ' autocomplete="email" required') + fld('atual', 'Palavra-passe atual', 'password', '', ' autocomplete="current-password" required') + '<div class="row" style="margin-top:8px"><button class="b" type="submit">Mudar o e-mail</button></div><p class="mut" style="font-size:13px">Enviamos uma confirmação para o e-mail novo.</p></form></div>'
      + '<h3 style="margin-top:18px">Sessões</h3><div class="row"><button class="b" data-act="conta-sair">Sair deste dispositivo</button><button class="b" data-act="conta-sair-todos">Sair de todos os dispositivos</button></div>'
      + '<h3 style="margin-top:18px">Apagar a conta</h3><form id="fcapagar" class="row" style="align-items:flex-end"><label style="flex:1;min-width:240px">Escreva o seu e-mail para confirmar<input name="email" type="email" autocomplete="off"></label><button class="b d" type="submit">Apagar a minha conta</button></form><p class="mut" style="font-size:13px">Apaga o perfil e o acesso. As explorações partilhadas passam para outro proprietário; as que são só suas são apagadas com os registos.</p>';
    else if (CT.aba === 'pref') corpo = '<form id="fcpref" class="grid2">' + '<label>Idioma<select name="idioma" translate="no">' + INTL.LINGUAS.map(([k, n]) => { const c = k === 'pt' ? 'pt-PT' : k; return '<option value="' + c + '"' + (k === INTL.lingua ? ' selected' : '') + '>' + n + '</option>'; }).join('') + '</select></label>' + sel('unid_temp', 'Temperatura', ['°C', '°F'], p.unid_temp || '°C') + sel('unid_vento', 'Vento', ['km/h', 'm/s'], p.unid_vento || 'km/h') + '<div class="full chk-grupo"><span class="lbl2">Avisos por e-mail</span>' + chk('avisos_email', 'Alertas da exploração (intervalos de segurança, stock, rega)', p.avisos_email) + chk('recomendacoes_email', 'Recomendações técnicas', p.recomendacoes_email) + chk('convites_email', 'Convites para explorações', p.convites_email) + chk('novidades_email', 'Novidades do AgroDR', p.novidades_email) + '</div><div class="full"><button class="b p" type="submit">Guardar</button></div></form>';
    else if (CT.aba === 'equipa') corpo = equipaHTML(p, exps);
    else corpo = histHTML();
    const resumo = '<div class="conta-cab">' + (AGDR.avatarHTML ? AGDR.avatarHTML(p, 'avatar g') : '<div class="avatar g">' + esc((document.getElementById('avatar') || {}).textContent || '') + '</div>') + '<div><b>' + esc(nome || p.email || '') + '</b>' + (p.admin ? ' <span class="pill ok">administrador</span>' : '') + '<br><span class="mut" style="font-size:13px">' + esc(p.email || '') + (p.profissao ? ' · ' + esc(p.profissao) : '') + (exps.length ? ' · ' + exps.length + ' exploraç' + (exps.length === 1 ? 'ão' : 'ões') : '') + '</span></div>' + (!p.nome ? '<span class="pill av">Complete o seu perfil</span>' : '') + '</div>';
    return { t, s: 'Perfil, empresa, segurança, preferências e equipa', ctl: (p.admin && AG.modo() !== 'admin' ? '<button class="b" data-act="modo-admin">Administração do site</button> ' : p.admin ? '<button class="b" data-act="modo-unid">Unidades de exploração</button> ' : '') + '<button class="b" data-act="conta-sair">Sair</button>', h: '<div class="card" style="padding:0">' + resumo + abas + '<div style="padding:16px 18px">' + corpo + '</div></div>' };
  };
  function equipaHTML(p, exps) {
    const c = AG.bdConf ? AG.bdConf() : {}, exp = c.exp;
    const minha = exps.find((x) => x.id === exp);
    let h = '<div class="row" style="align-items:center;gap:10px;margin-bottom:12px"><span>Unidade de exploração: <b>' + esc((minha && minha.nome) || '—') + '</b>' + (minha ? ' <span class="mut">(' + esc(minha.papel === 'dono' ? 'proprietário' : minha.papel) + ')</span>' : '') + '</span>' + (AG.APOIO ? '' : '<a class="b s" href="#unidades">Mudar ou criar unidade</a>') + '</div>';
    if (!exp) return h + '<p class="mut">Abra ou crie a unidade de exploração para ver e gerir a equipa.</p>';
    if (CT.equipaExp !== exp) { CT.equipaExp = exp; CT.equipa = null; k().rpc('equipa', { exp }).then((r) => { CT.equipa = r || []; render(); }, (e) => { CT.equipa = { erro: e.message }; render(); }); }
    const dono = (minha && minha.papel === 'dono') || p.admin, eu = (k().sessao.user || {}).id;
    if (!CT.equipa) return h + '<p class="mut">A carregar a equipa…</p>';
    if (CT.equipa.erro) return h + '<p class="neg">' + esc(CT.equipa.erro) + '</p>';
    const MEN = AGDR.PERM_MENUS || [];
    const menus = (m) => (m.papel === 'dono' ? 'Todos (proprietário)' : !m.permissoes ? 'Todos' + (m.papel === 'leitor' ? ' (só ver)' : '') : MEN.filter(([x]) => String(m.permissoes[x] || '').includes('v')).map(([x, t]) => t + (String(m.permissoes[x]).includes('e') ? '' : ' (ver)')).join(', ') || 'Nenhum');
    const ncol = dono ? 6 : 5;
    h += '<div class="scroll"><table class="stack"><thead><tr><th>Pessoa</th><th>Contacto</th><th>Papel</th><th>Menus a que tem direito</th><th>Último acesso</th>' + (dono ? '<th></th>' : '') + '</tr></thead><tbody>' + CT.equipa.map((m) => {
      const outro = dono && m.user_id !== eu;
      return '<tr><td><b>' + esc(m.nome || m.email) + '</b>' + (m.profissao ? '<br><span class="mut" style="font-size:12px">' + esc(m.profissao) + '</span>' : '') + '</td><td>' + esc(m.email || '') + (m.telefone ? '<br><span class="mut" style="font-size:12px">' + esc(m.telefone) + '</span>' : '') + '</td><td>' + (outro ? '<select data-equipa="' + esc(m.user_id) + '">' + ['dono', 'editor', 'leitor'].map((x) => '<option value="' + x + '"' + (x === m.papel ? ' selected' : '') + '>' + (x === 'dono' ? 'proprietário' : x) + '</option>').join('') + '</select>' : esc(m.papel === 'dono' ? 'proprietário' : m.papel)) + '</td><td>' + esc(menus(m)) + '</td><td class="d">' + dt(m.ultimo_acesso) + '</td>'
        + (dono ? '<td class="n">' + (outro ? (m.papel !== 'dono' ? '<button class="b s" data-act="equipa-perm" data-id="' + esc(m.user_id) + '">Permissões</button> ' : '') + '<button class="b s d" data-act="equipa-tirar" data-id="' + esc(m.user_id) + '">Retirar acesso</button>' : '') + '</td>' : '') + '</tr>'
        + (outro && CT.permAberta === m.user_id ? '<tr class="perm-l"><td colspan="' + ncol + '"><form id="fcperm" data-id="' + esc(m.user_id) + '"><p style="margin:0 0 6px">Menus a que <b>' + esc(m.nome || m.email) + '</b> tem direito e o que pode fazer em cada um:</p>' + AGDR.permEditor('m' + m.user_id, m.permissoes, m.papel) + '<div class="row" style="margin-top:8px"><button class="b p" type="submit">Guardar permissões</button><button class="b" type="button" data-act="equipa-perm" data-id="">Cancelar</button></div></form></td></tr>' : '');
    }).join('') + '</tbody></table></div>';
    h += '<p class="mut" style="font-size:13px">Proprietário: gere tudo, incluindo a equipa e as permissões · Editor: regista e altera nos menus a que tem direito · Leitor: só consulta. Ver: o menu aparece · Editar: pode criar, alterar e apagar · Exportar: pode tirar relatórios em PDF e Excel.</p>';
    if (dono) h += '<h3>Partilhar a unidade de exploração</h3><form id="fcconvidar"><div class="row" style="gap:6px;align-items:flex-end"><label style="flex:1;min-width:220px">E-mail da pessoa<input name="email" type="email" required></label><label style="width:140px">Papel<select name="papel" data-papel-conv><option>editor</option><option>leitor</option><option value="dono">proprietário</option></select></label></div>'
      + '<div style="margin-top:8px">' + AGDR.permEditor('novo', null, 'editor') + '</div><div class="row" style="margin-top:8px"><button class="b p" type="submit">Convidar</button></div></form><p class="mut" style="font-size:13px">A pessoa tem de ter conta: se ainda não tiver, peça-lhe que a crie em ' + esc(location.origin + location.pathname) + '#criar e volte a convidar. Depois de entrar, a unidade aparece-lhe na lista das unidades de exploração.</p>';
    return h;
  }
  AG.ACTS['equipa-perm'] = (b) => { CT.permAberta = b.dataset.id || ''; render(); };
  AG.ON.submit.fcperm = async (f) => {
    const perms = AGDR.permLer(f.querySelector('.perm'));
    try { toast(await k().rpc('equipa_permissoes', { exp: CT.equipaExp, alvo: f.dataset.id, perms })); CT.permAberta = ''; CT.equipaExp = ''; render(); }
    catch (e) { toast('Não foi possível: ' + e.message); }
  };
  AG.ON.change.push((e) => { if (!e.matches || !e.matches('[data-papel-conv]')) return false; const f = e.closest('form'), el = f.querySelector('.perm'), ps = AGDR.permLer(el); el.outerHTML = AGDR.permEditor('novo', ps, e.value); if (e.value === 'dono') f.querySelector('.perm').hidden = true; return true; });
  function histHTML() {
    if (!CT.aud) { CT.aud = 'a carregar'; k().rest('auditoria?select=em,quem_email,acao,detalhe&order=em.desc&limit=100').then((r) => { CT.aud = r || []; render(); }, (e) => { CT.aud = { erro: e.message }; render(); }); }
    if (CT.aud === 'a carregar') return '<p class="mut">A carregar…</p>';
    if (CT.aud.erro) return '<p class="neg">' + esc(CT.aud.erro) + '</p>';
    return '<p class="mut" style="margin-top:0">Ações na sua conta e nas explorações de que é proprietário, incluindo os acessos do administrador para dar apoio.</p>' + (CT.aud.length ? '<div class="scroll"><table class="stack"><thead><tr><th>Quando</th><th>Quem</th><th>O quê</th></tr></thead><tbody>' + CT.aud.map((a) => '<tr><td class="d">' + dt(a.em) + '</td><td>' + esc(a.quem_email || 'sistema') + '</td><td>' + esc(a.acao) + (a.detalhe && a.detalhe.exploracao ? ' · ' + esc(a.detalhe.exploracao) : '') + '</td></tr>').join('') + '</tbody></table></div>' : '<p class="mut">Sem registos.</p>');
  }
  AG.ACTS['conta-modo'] = (b, ev) => { if (ev) ev.preventDefault(); CT.modo = b.dataset.v; CT.erro = ''; render(); };
  AG.ACTS['conta-aba'] = (b) => { CT.aba = b.dataset.v; if (CT.aba === 'hist') CT.aud = null; render(); };
  AG.ACTS['conta-sair'] = async () => { if (AG.bdSync && (AG.ls.get('sb_sujos') || []).length) await AG.bdSync(true); if (window.AGREDE && AGREDE.sem()) return; if (AG.definirModo) AG.definirModo(''); const c = k(); const pend = AG.bdSairLimpo ? AG.bdSairLimpo() : 0; if (pend) toast('Falta enviar ' + pend + ' alterações para a sua conta: entre de novo para as enviar.'); if (c) c.sair(); CT.perfil = null; CT.estado = ''; CT.equipa = null; CT.equipaExp = ''; CT.aud = null; avatar(); toast('Sessão terminada.'); location.href = location.pathname.replace(/[^/]*$/, '') + 'apresentacao.html'; };
  AG.ACTS['conta-sair-todos'] = async () => { try { await k().sairTodos(); } catch (e) {} CT.perfil = null; CT.estado = ''; avatar(); toast('Saiu de todos os dispositivos.'); render(); };
  AG.ACTS['equipa-tirar'] = async (b) => { if (b.dataset.conf !== '1') { b.dataset.conf = '1'; b.textContent = 'Confirmar'; return; } try { toast(await k().rpc('equipa_papel', { exp: CT.equipaExp, alvo: b.dataset.id, papel_novo: '' })); } catch (e) { toast('Não foi possível: ' + e.message); } CT.equipaExp = ''; render(); };
  AG.ON.change.push(async (e) => { if (!e.dataset || !e.dataset.equipa) return false; try { toast(await k().rpc('equipa_papel', { exp: CT.equipaExp, alvo: e.dataset.equipa, papel_novo: e.value })); } catch (x) { toast('Não foi possível: ' + x.message); } CT.equipaExp = ''; render(); return true; });
  AG.ACTS['conta-para-exp'] = async () => {
    const p = CT.perfil; if (!p) return;
    const atual = AG.L('cfg').find((x) => x.id === 'geral') || { id: 'geral' };
    await AG.gravar('cfg', { ...atual, titular: atual.titular || [p.nome, p.apelido].filter(Boolean).join(' '), nome_exploracao: atual.nome_exploracao || p.empresa || '', empresa: atual.empresa || (p.empresa && p.empresa !== atual.nome_exploracao ? p.empresa : ''), nif: atual.nif || p.empresa_nif || '', nifap: atual.nifap || p.nifap || '', telefone: atual.telefone || p.empresa_telefone || '', email: atual.email || p.empresa_email || '', morada: atual.morada || [p.morada, p.codigo_postal, p.empresa_localidade].filter(Boolean).join(', ') });
    toast('Dados copiados para a exploração (só os campos que estavam vazios).');
  };

  // ---------- formulários ----------
  const ler = (f, campos) => { const o = {}; campos.forEach((n) => { const e = f.elements[n]; if (!e) return; o[n] = e.type === 'checkbox' ? e.checked : e.value.trim() === '' ? null : e.value.trim(); }); return o; };
  async function guardarPerfil(f, campos) {
    try { const r = await k().guardarPerfil(ler(f, campos)); if (Array.isArray(r) && r[0]) CT.perfil = { ...CT.perfil, ...r[0] }; toast('Dados guardados.'); INTL.daConta(CT.perfil); avatar(); render(); return true; }
    catch (e) { toast('Não foi possível guardar: ' + e.message); }
  }
  AG.ON.submit.fcperfil = (f) => guardarPerfil(f, ['nome', 'apelido', 'telefone', 'data_nascimento', 'pais', 'localidade', 'profissao', 'sobre']);
  AG.ON.submit.fcempresa = (f) => { const nif = f.elements.empresa_nif.value.replace(/\s/g, ''); if (nif && /^\d{9}$/.test(nif) && window.FATURA && !window.FATURA.nifValido(nif)) { toast('O NIF ' + nif + ' não é válido (dígito de controlo).'); return; } f.elements.empresa_nif.value = nif; return guardarPerfil(f, ['empresa', 'categoria', 'empresa_nif', 'nifap', 'n_aplicador', 'ggn', 'morada', 'codigo_postal', 'empresa_localidade', 'empresa_telefone', 'empresa_email', 'site']); };
  AG.ON.submit.fcpref = async (f) => { const l = (INTL.LINGUAS.find(([k]) => (k === 'pt' ? 'pt-PT' : k) === f.elements.idioma.value) || [])[0]; if (await guardarPerfil(f, ['idioma', 'unid_temp', 'unid_vento', 'avisos_email', 'recomendacoes_email', 'convites_email', 'novidades_email']) && l && l !== INTL.lingua) INTL.escolherLingua(l); };
  AG.ON.submit.fcentrar = async (f) => {
    const email = f.elements.email.value.trim(), senha = f.elements.senha.value;
    try { await k().entrar(email, senha); CT.erro = ''; CT.estado = ''; if (/^#(entrar|criar|recuperar)$/.test(location.hash)) history.replaceState(null, '', location.pathname + location.search + '#painel'); toast('Sessão iniciada.'); await carregar(); if (AG.bdAuto) await AG.bdAuto(); if (AG.bdSync) AG.bdSync(true); }
    catch (e) { CT.erro = traduz(e.message); render(); }
  };
  AG.ON.submit.fccriar = async (f) => {
    const g = (n) => f.elements[n].value.trim();
    const email = g('email'), s1 = f.elements.senha.value, s2 = f.elements.senha2.value, r = forca(s1, email);
    if (!g('nome')) { CT.erro = 'Indique o seu nome.'; render(); return; }
    if (s1 !== s2) { CT.erro = 'As duas palavras-passe não são iguais.'; render(); return; }
    if (!r.ok) { CT.erro = 'Palavra-passe fraca: ' + faltaTxt(r, 2) + '.'; render(); return; }
    if (!f.elements.termos.checked) { CT.erro = 'Para criar a conta tem de aceitar a forma como guardamos os seus dados.'; render(); return; }
    try {
      const j = await k().registar(email, s1, { nome: g('nome'), apelido: g('apelido'), telefone: g('telefone'), termos: true });
      CT.erro = '';
      if (j && j.access_token) { toast('Conta criada. Bem-vindo!'); CT.estado = ''; if (/^#(entrar|criar|recuperar)$/.test(location.hash)) history.replaceState(null, '', location.pathname + location.search + '#painel'); await carregar(); if (AG.bdAuto) await AG.bdAuto(); }
      else { CT.modo = 'entrar'; toast('Conta criada. Abra o e-mail que lhe enviámos para a confirmar e depois entre.'); render(); }
    } catch (e) { CT.erro = traduz(e.message); render(); }
  };
  AG.ON.submit.fcrecuperar = async (f) => {
    const email = f.elements.email.value.trim();
    try { await k().recuperar(email, location.origin + location.pathname + '#conta'); toast('Se houver uma conta com ' + email + ', vai receber a ligação dentro de minutos.'); CT.modo = 'entrar'; CT.erro = ''; render(); }
    catch (e) { CT.erro = traduz(e.message); render(); }
  };
  AG.ON.submit.fcsenha = async (f) => {
    const p = CT.perfil || {}, s1 = f.elements.senha.value, r = forca(s1, p.email);
    if (s1 !== f.elements.senha2.value) { toast('As duas palavras-passe novas não são iguais.'); return; }
    if (!r.ok) { toast('Palavra-passe fraca: ' + faltaTxt(r, 2) + '.'); return; }
    try { await k().entrar(p.email, f.elements.atual.value); } catch (e) { toast(/invalid/i.test(e.message) ? 'A palavra-passe atual não está certa.' : 'Não foi possível: ' + traduz(e.message)); return; }
    try { await k().atualizarConta({ password: s1 }); try { await k().rpc('senha_trocada'); } catch (e) {} f.reset(); toast('Palavra-passe alterada.'); }
    catch (e) { toast('Não foi possível: ' + traduz(e.message)); }
  };
  AG.ON.submit.fcemail = async (f) => {
    const p = CT.perfil || {};
    try { await k().entrar(p.email, f.elements.atual.value); } catch (e) { toast(/invalid/i.test(e.message) ? 'A palavra-passe atual não está certa.' : 'Não foi possível: ' + traduz(e.message)); return; }
    try { await k().atualizarConta({ email: f.elements.email.value.trim() }); f.reset(); toast('Enviámos a confirmação para o e-mail novo. A mudança fica feita quando a abrir.'); }
    catch (e) { toast('Não foi possível: ' + traduz(e.message)); }
  };
  AG.ON.submit.fcapagar = async (f) => {
    const email = f.elements.email.value.trim();
    if (!CT.perfil || email.toLowerCase() !== String(CT.perfil.email || '').toLowerCase()) { toast('Escreva o e-mail da sua conta para confirmar.'); return; }
    if (!(await AGDR.confirmar('Apagar a sua conta?', 'Deixa de poder entrar e os registos saem deste navegador. Se mudar de ideias, só o administrador do site a pode restaurar.'))) return;
    try {
      const m = await k().rpc('apagar_minha_conta', { confirmacao: email });
      if (AG.definirModo) AG.definirModo(''); AG.bdLargar(); k().sair(); CT.perfil = null; CT.estado = ''; CT.equipa = null; CT.equipaExp = ''; CT.aud = null; avatar(); location.hash = 'entrar'; toast(m); render();
    }
    catch (e) { toast('Não foi possível: ' + e.message); }
  };
  AG.ON.submit.fcconvidar = async (f) => {
    const email = f.elements.email.value.trim(), papel = f.elements.papel.value, perms = papel === 'dono' ? null : AGDR.permLer(f.querySelector('.perm'));
    try {
      const r = String((await k().convidar(CT.equipaExp, email, papel)) || 'Feito.');
      if (/feito/i.test(r) && perms) { const eq = (await k().rpc('equipa', { exp: CT.equipaExp })) || []; const m = eq.find((x) => String(x.email || '').toLowerCase() === email.toLowerCase()); if (m) await k().rpc('equipa_permissoes', { exp: CT.equipaExp, alvo: m.user_id, perms }); }
      toast(r); if (!/feito/i.test(r)) return; // sem conta: o e-mail e as permissões escolhidas ficam no formulário
      CT.equipaExp = ''; render();
    }
    catch (e) { toast('Não foi possível convidar: ' + e.message); }
  };

  // ---------- modo de apoio ----------
  if (AG.APOIO) {
    document.title = 'AgroDR — apoio';
    (async () => {
      const c = k();
      if (!c || !c.sessao) { AG.APOIO.erro = 'Entre primeiro na sua conta de administrador (A minha conta).'; render(); return; }
      try {
        const admin = await c.rpc('e_admin');
        if (!admin) { AG.APOIO.erro = 'Só os administradores podem abrir o modo de apoio.'; render(); return; }
        const xs = await c.rpc('admin_exploracoes'); const x = (xs || []).find((e) => e.id === AG.APOIO.exp);
        if (!x) { AG.APOIO.erro = 'Essa exploração já não existe.'; render(); return; }
        AG.APOIO.nome = x.nome; AG.APOIO.dono = x.dono;
        const chave = 'ag:apoio_reg_' + AG.APOIO.exp;
        if (!sessionStorage.getItem(chave)) { await c.rpc('registar_apoio', { exp: AG.APOIO.exp }); sessionStorage.setItem(chave, '1'); }
        render();
      } catch (e) { AG.APOIO.erro = 'Modo de apoio: ' + e.message; render(); }
    })();
  }
  AG.ACTS['apoio-sair'] = async (b, ev) => {
    if (ev) ev.preventDefault();
    if (AG.APOIO && AG.bdSync) { try { await AG.bdSync(true); } catch (e) {} }
    // apaga a cópia local da exploração do utilizador (os dados ficam na conta dele)
    try { await AG.IDB.del('apoio:' + AG.APOIO.exp); Object.keys(localStorage).filter((x) => x.startsWith('ag:apoio_' + AG.APOIO.exp + '_')).forEach((x) => localStorage.removeItem(x)); } catch (e) {}
    if (AG.definirModo) AG.definirModo('admin'); // volta à administração, sem perguntar outra vez a área de trabalho
    location.href = location.pathname + '#admin';
  };
})();
