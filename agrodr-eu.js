/* AgroDR — menu do utilizador (ícone no canto superior direito) e ícone de utilizador escolhido em A minha conta.
   - Clicar no ícone abre um pequeno menu: a minha conta, preferências, segurança, unidades de exploração,
     definições, administração (só administradores), ajuda e terminar sessão.
   - O ícone pode ser as iniciais numa cor à escolha ou uma fotografia (reduzida no dispositivo a 128 × 128 px).
     Guarda-se no perfil (perfis.avatar_cor / perfis.avatar) e fica em cache neste dispositivo. */
(function () {
  const AG = window.AG, AGDR = window.AGDR;
  if (!AG || !AGDR) return;
  const { esc, toast } = AG;
  const CORES = ['#2f8f5b', '#1f6f8b', '#3b5bdb', '#7048e8', '#c2255c', '#e8590c', '#b08900', '#495057'];
  const CACHE = 'ag:avatar';
  const lerCache = () => { try { return JSON.parse(localStorage.getItem(CACHE) || 'null'); } catch (e) { return null; } };
  const gravarCache = (o) => { try { if (o) localStorage.setItem(CACHE, JSON.stringify(o)); else localStorage.removeItem(CACHE); } catch (e) {} };
  const cli = () => (AG.bdCli ? AG.bdCli() : null);
  const sessao = () => { const c = cli(); return c && c.sessao; };
  const uidAtual = () => { const s = sessao(); return s && s.user && s.user.id; };

  // Cor e fotografia do utilizador: o perfil manda; sem perfil carregado, usa a cache deste dispositivo.
  function dados(p) {
    const u = uidAtual(), c = lerCache();
    if (p && (p.avatar !== undefined || p.avatar_cor !== undefined)) return { cor: p.avatar_cor || '', foto: p.avatar || '' };
    return c && c.u === u ? { cor: c.cor || '', foto: c.foto || '' } : { cor: '', foto: '' };
  }
  const iniciais = () => ((document.getElementById('avatar') || {}).textContent || '').trim() || 'DR';

  // Aplica a cor ou a fotografia ao ícone do cabeçalho (chamado sempre que o ícone é atualizado).
  AGDR.avatarAplicar = (av, p) => {
    if (!av || AG.DEMO) return;
    const d = dados(p), s = sessao();
    av.classList.toggle('com-foto', !!d.foto);
    av.style.backgroundImage = d.foto ? 'url("' + d.foto + '")' : '';
    av.style.backgroundColor = d.foto ? '#fff' : d.cor || '';
    av.style.color = d.cor && !d.foto ? '#fff' : '';
    av.style.borderColor = d.cor && !d.foto ? 'rgba(255,255,255,.85)' : '';
    if (p && s) gravarCache({ u: uidAtual(), cor: d.cor, foto: d.foto });
    av.setAttribute('role', 'button'); av.setAttribute('aria-haspopup', 'menu'); av.setAttribute('aria-expanded', String(!!document.querySelector('#eu-menu:not([hidden])')));
  };
  AGDR.avatarHTML = (p, cls) => {
    const d = dados(p);
    const st = d.foto ? 'background-image:url(&quot;' + esc(d.foto) + '&quot;);background-size:cover;background-position:center;color:transparent' : d.cor ? 'background:' + esc(d.cor) : '';
    return '<div class="' + (cls || 'avatar') + '"' + (st ? ' style="' + st + '"' : '') + '>' + esc(iniciais()) + '</div>';
  };

  // ---------- editor do ícone (A minha conta › Perfil) ----------
  AGDR.avatarEditor = (p) => {
    const d = dados(p);
    return '<section class="eu-ed"><div class="eu-ed-pv">' + AGDR.avatarHTML(p, 'avatar g eu-pv') + '</div><div class="eu-ed-c"><span class="lbl2">Ícone de utilizador</span>'
      + '<div class="eu-cores" role="radiogroup" aria-label="Cor do ícone">' + CORES.map((c) => '<button type="button" class="eu-cor' + ((d.cor || CORES[0]) === c && !d.foto ? ' on' : '') + '" style="background:' + c + '" data-act="eu-cor" data-v="' + c + '" role="radio" aria-checked="' + ((d.cor || CORES[0]) === c && !d.foto) + '" aria-label="Cor ' + c + '"></button>').join('') + '</div>'
      + '<div class="row" style="gap:8px;margin-top:8px"><label class="b s eu-foto-b">' + (AGDR.ICON ? AGDR.ICON('ficheiros', 16) : '') + ' Escolher fotografia<input type="file" accept="image/*" id="eu-foto" hidden></label>'
      + (d.foto ? '<button type="button" class="b s" data-act="eu-foto-tirar">Tirar a fotografia</button>' : '') + '</div>'
      + '<p class="mut" style="font-size:12px;margin:6px 0 0">Sem fotografia, o ícone mostra as iniciais do nome na cor escolhida.</p></div></section>';
  };
  async function guardar(campos) {
    const c = cli(); if (!c || !c.sessao) { toast('Entre na sua conta para mudar o ícone.'); return; }
    try {
      const r = await c.guardarPerfil(campos);
      const p = (AGDR.contaPerfil && AGDR.contaPerfil()) || null;
      if (p) Object.assign(p, Array.isArray(r) && r[0] ? r[0] : campos);
      toast('Ícone atualizado.');
    } catch (e) {
      if (/avatar/i.test(e.message || '') && /column|coluna|schema|permission/i.test(e.message || '')) { toast('Não foi possível guardar o ícone: avise o administrador do site.'); return; }
      toast('Não consegui guardar o ícone: ' + e.message); return;
    }
    if (AGDR.contaAvatar) AGDR.contaAvatar();
    AG.render();
  }
  AG.ACTS['eu-cor'] = (b) => guardar({ avatar_cor: b.dataset.v, avatar: null });
  AG.ACTS['eu-foto-tirar'] = () => guardar({ avatar: null });
  // Reduz a fotografia no dispositivo (corte quadrado ao centro, 128 px, JPEG) antes de a guardar.
  function reduzir(file) {
    return new Promise((ok, falha) => {
      const img = new Image(), url = URL.createObjectURL(file);
      img.onload = () => {
        const n = 128, cv = document.createElement('canvas'); cv.width = n; cv.height = n;
        const m = Math.min(img.naturalWidth, img.naturalHeight), sx = (img.naturalWidth - m) / 2, sy = (img.naturalHeight - m) / 2;
        const g = cv.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, n, n); g.drawImage(img, sx, sy, m, m, 0, 0, n, n);
        URL.revokeObjectURL(url); ok(cv.toDataURL('image/jpeg', 0.82));
      };
      img.onerror = () => { URL.revokeObjectURL(url); falha(new Error('não é uma imagem')); };
      img.src = url;
    });
  }
  AG.ON.change.push((e) => {
    if (!e || e.id !== 'eu-foto') return false;
    const f = e.files && e.files[0]; if (!f) return true;
    if (!/^image\//.test(f.type)) { toast('Escolha uma imagem (JPEG, PNG ou WebP).'); return true; }
    reduzir(f).then((u) => guardar({ avatar: u })).catch((er) => toast('Não consegui ler a imagem: ' + er.message));
    return true;
  });

  // ---------- menu do utilizador ----------
  function itens() {
    const s = sessao();
    if (!s) return [['#entrar', 'maodeobra', 'Entrar'], ['#criar', 'maodeobra', 'Criar conta'], ['apresentacao.html', 'inicio', 'Conhecer o AgroDR']];
    const adm = !!(AG.eAdmin && AG.eAdmin()), modo = AG.modo ? AG.modo() : '';
    const temUnid = !!((AG.bdConf && AG.bdConf()) || {}).exp;
    const l = [['#conta', 'maodeobra', 'A minha conta', 'perfil'], ['#conta', 'definicoes', 'Preferências', 'pref'], ['#conta', 'fitossanidade', 'Segurança e palavra-passe', 'seguranca']];
    if (modo !== 'admin') {
      l.push(['#unidades', 'casa', 'Unidades de exploração']);
      if (temUnid) l.push(['#exploracao', 'definicoes', 'Definições']);
    }
    if (adm) l.push(modo === 'admin' ? ['act:modo-unid', 'inicio', 'Trabalhar nas unidades'] : ['act:modo-admin', 'definicoes', 'Administração do site']);
    return l;
  }
  function abrir(av) {
    let m = document.getElementById('eu-menu');
    if (!m) { m = document.createElement('div'); m.id = 'eu-menu'; m.className = 'eu-menu'; m.setAttribute('role', 'menu'); document.body.appendChild(m); }
    const s = sessao(), p = (AGDR.contaPerfil && AGDR.contaPerfil()) || {};
    const nome = [p.nome, p.apelido].filter(Boolean).join(' ');
    const mail = (s && s.user && s.user.email) || p.email || '';
    const I = (k) => (AGDR.ICON ? AGDR.ICON(k, 18) : '');
    m.innerHTML = (s ? '<div class="eu-cab">' + AGDR.avatarHTML(p, 'avatar g') + '<div><b>' + esc(nome || mail) + '</b>' + (p.admin ? ' <span class="pill ok">administrador</span>' : '') + (nome && mail ? '<br><span class="mut">' + esc(mail) + '</span>' : '') + '</div></div>' : '<div class="eu-cab"><div><b>Sem sessão iniciada</b><br><span class="mut">Entre para guardar os registos na base de dados</span></div></div>')
      + itens().map(([h, ic, t, aba]) => h.startsWith('act:') ? '<button type="button" role="menuitem" data-act="' + h.slice(4) + '" data-eu-fechar>' + I(ic) + '<span>' + esc(t) + '</span></button>'
        : '<a role="menuitem" href="' + esc(h) + '"' + (aba ? ' data-act="eu-aba" data-v="' + aba + '"' : ' data-eu-fechar') + '>' + I(ic) + '<span>' + esc(t) + '</span></a>').join('')
      + (s ? '<hr><button type="button" role="menuitem" class="eu-sair" data-act="conta-sair" data-eu-fechar>' + I('sair') + '<span>Terminar sessão</span></button>' : '');
    const r = av.getBoundingClientRect();
    m.style.top = Math.round(r.bottom + 8) + 'px'; m.style.right = Math.max(8, Math.round(window.innerWidth - r.right)) + 'px';
    m.hidden = false; av.setAttribute('aria-expanded', 'true');
    const f = m.querySelector('a,button'); if (f) f.focus({ preventScroll: true });
  }
  function fechar() { const m = document.getElementById('eu-menu'); if (m && !m.hidden) { m.hidden = true; const av = document.getElementById('avatar'); if (av) { av.setAttribute('aria-expanded', 'false'); } } }
  AGDR.euFechar = fechar;
  AG.ACTS['eu-aba'] = (b) => {
    fechar();
    const v = b.dataset.v;
    AGDR.contaPedida = true; // pedida no menu: abre a conta mesmo antes de o administrador escolher a área
    if (location.hash !== '#conta') location.hash = '#conta';
    setTimeout(() => { const t = document.querySelector('[data-act="conta-aba"][data-v="' + v + '"]'); if (t) t.click(); }, 60);
  };
  (AGDR.sobrepostos = AGDR.sobrepostos || []).push({ abertos: () => document.querySelectorAll('#eu-menu:not([hidden])'), dentro: (t) => !!(t.closest && t.closest('#avatar')), fecha: fechar });
  document.addEventListener('click', (e) => {
    const av = e.target.closest && e.target.closest('#avatar');
    if (av) {
      if (AG.DEMO) return;
      e.preventDefault(); e.stopPropagation();
      const m = document.getElementById('eu-menu');
      if (m && !m.hidden) fechar(); else abrir(av);
      return;
    }
    const m = document.getElementById('eu-menu');
    if (!m || m.hidden) return;
    if (!m.contains(e.target)) { fechar(); return; }
    if (e.target.closest('[data-eu-fechar]')) setTimeout(fechar, 0);
  }, true);
  document.addEventListener('keydown', (e) => {
    const m = document.getElementById('eu-menu'); if (!m || m.hidden) return;
    if (e.key === 'Escape') { fechar(); const av = document.getElementById('avatar'); if (av) av.focus(); return; }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      const it = [...m.querySelectorAll('a,button')], i = it.indexOf(document.activeElement);
      const n = it[(i + (e.key === 'ArrowDown' ? 1 : -1) + it.length) % it.length]; if (n) { e.preventDefault(); n.focus(); }
    }
  });
  window.addEventListener('hashchange', () => { fechar(); if (location.hash !== '#conta') AGDR.contaPedida = false; });
  window.addEventListener('resize', fechar);
  // ao terminar sessão a cache do ícone deixa de valer
  const sairOrig = AG.ACTS['conta-sair'];
  if (sairOrig) AG.ACTS['conta-sair'] = (...a) => { gravarCache(null); return sairOrig(...a); };
  setTimeout(() => { const av = document.getElementById('avatar'); if (av) AGDR.avatarAplicar(av, AGDR.contaPerfil && AGDR.contaPerfil()); }, 0);

  const css = document.createElement('style');
  css.textContent = 'body.portao.sess #avatar{display:flex!important}.avatar.com-foto{background-size:cover;background-position:center;color:transparent!important}'
    + '.eu-menu{position:fixed;z-index:1200;min-width:250px;max-width:calc(100vw - 16px);background:#fff;border:1px solid var(--line,#e3e9e5);border-radius:12px;box-shadow:0 10px 30px rgba(0,0,0,.18);padding:6px;display:flex;flex-direction:column}'
    + '.eu-menu[hidden]{display:none}'
    + '.eu-cab{display:flex;align-items:center;gap:10px;padding:10px 10px 12px;border-bottom:1px solid var(--line,#e3e9e5);margin-bottom:4px;font-size:14px;line-height:1.35}.eu-cab .avatar{width:40px;height:40px;font-size:14px;flex:none}.eu-cab .mut{font-size:12px}'
    + '.eu-menu a,.eu-menu button{display:flex;align-items:center;gap:10px;padding:9px 10px;border-radius:8px;color:var(--ink,#22302a);text-decoration:none;font-size:14px;background:none;border:0;text-align:left;cursor:pointer;width:100%;font-family:inherit;min-height:0}'
    + '.eu-menu a:hover,.eu-menu button:hover,.eu-menu a:focus-visible,.eu-menu button:focus-visible{background:var(--g-l,#eaf5ee);outline:none}'
    + '.eu-menu svg{color:var(--g,#2f8f5b);flex:none}.eu-menu hr{border:0;border-top:1px solid var(--line,#e3e9e5);margin:4px 0}'
    + '.eu-menu .eu-sair{color:#c92a2a}.eu-menu .eu-sair svg{color:#c92a2a}'
    + '.eu-ed{display:flex;gap:16px;align-items:center;padding:4px 0 16px;margin-bottom:14px;border-bottom:1px solid var(--line,#e3e9e5);flex-wrap:wrap}.eu-ed .avatar.eu-pv{width:64px;height:64px;font-size:22px}'
    + '.eu-cores{display:flex;gap:8px;flex-wrap:wrap;margin-top:6px}.eu-cor{width:28px;height:28px;border-radius:50%;border:2px solid #fff;box-shadow:0 0 0 1px #cfd8d3;cursor:pointer;padding:0;min-height:0}.eu-cor.on{box-shadow:0 0 0 2px var(--ink,#22302a)}'
    + '.eu-foto-b{cursor:pointer;display:inline-flex;align-items:center;gap:6px}';
  document.head.appendChild(css);
})();
