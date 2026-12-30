// AgroGestor — ligação à base de dados PostgreSQL no Supabase (API REST, sem dependências).
// Tabela «registos»: uma linha por registo (exploracao_id, colecao, id, dados jsonb, atualizado, apagado).
(function (raiz) {
  const SB = {};
  SB.criar = (opc) => {
    const url = String(opc.url || '').replace(/\/+$/, ''), chave = opc.chave, F0 = opc.fetch || ((...a) => fetch(...a));
    // pedido sem resposta nenhuma (não é um erro do servidor): avisa agrodr-rede.js, que confirma se há Internet
    const F = async (...a) => { try { return await F0(...a); } catch (e) { if (typeof window !== 'undefined' && window.dispatchEvent) window.dispatchEvent(new Event('agrodr-sem-resposta')); throw Object.assign(new Error('sem acesso à Internet'), { semRede: true, causa: e }); } };
    const guarda = opc.guarda || { ler: () => null, gravar: () => {} };
    let sess = guarda.ler();
    const agora = () => Math.floor(Date.now() / 1000);
    const erro = async (r) => { let m = ''; try { const j = await r.json(); m = j.msg || j.message || j.error_description || j.error || ''; } catch (e) {} const x = new Error(m || 'HTTP ' + r.status); x.status = r.status; return x; };
    async function auth(caminho, corpo) {
      const r = await F(url + '/auth/v1/' + caminho, { method: 'POST', headers: { apikey: chave, 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) });
      if (!r.ok) throw await erro(r);
      const j = await r.json();
      if (j.access_token) { sess = { access_token: j.access_token, refresh_token: j.refresh_token, expires_at: j.expires_at || agora() + (j.expires_in || 3600), user: j.user ? { id: j.user.id, email: j.user.email } : (sess && sess.user) }; guarda.gravar(sess); }
      return j;
    }
    let renova = null; // renovação a decorrer: pedidos ao mesmo tempo esperam pela mesma
    async function token(forcar) {
      // Outra janela do AgroDR pode já ter renovado a sessão (o Supabase só aceita cada renovação uma vez).
      const g = guarda.ler(); if (g && g.access_token && (!sess || (g.expires_at || 0) > (sess.expires_at || 0))) sess = g;
      if (!sess) throw Object.assign(new Error('sem sessão'), { status: 401 });
      if (forcar || sess.expires_at - agora() < 60) {
        const rt = sess.refresh_token;
        renova = renova || auth('token?grant_type=refresh_token', { refresh_token: rt }).finally(() => { renova = null; });
        try { await renova; } catch (e) {
          // sem Internet ou com o servidor ocupado a sessão continua válida: tenta-se de novo mais tarde
          if (!(e.status >= 400 && e.status < 500) || e.status === 429) throw e;
          const h = guarda.ler(); if (h && h.access_token && h.refresh_token !== rt) { sess = h; return sess.access_token; }
          sess = null; guarda.gravar(null); throw Object.assign(new Error('a sessão expirou, entre de novo'), { status: 401 });
        }
      }
      return sess.access_token;
    }
    async function rest(caminho, o) {
      o = o || {};
      const r = await F(url + '/rest/v1/' + caminho, { method: o.method || 'GET', headers: { apikey: chave, Authorization: 'Bearer ' + (await token()), 'Content-Type': 'application/json', Accept: 'application/json', ...(o.headers || {}) }, body: o.body ? JSON.stringify(o.body) : undefined });
      // relógio do dispositivo atrasado: o servidor já não aceita a sessão que aqui parecia válida
      if (r.status === 401 && !o.repetido) { await token(true); return rest(caminho, { ...o, repetido: true }); }
      if (!r.ok) throw await erro(r);
      if (r.status === 204) return null;
      const t = await r.text(); return t ? JSON.parse(t) : null;
    }
    return {
      get sessao() { return sess; },
      entrar: (email, senha) => auth('token?grant_type=password', { email, password: senha }),
      // Criar conta com os dados pessoais (ficam no perfil) e a aceitação dos termos.
      registar: (email, senha, dados) => auth('signup', { email, password: senha, ...(dados ? { data: dados } : {}) }),
      sair: () => { sess = null; guarda.gravar(null); },
      // Sessão vinda da ligação do e-mail (confirmação ou recuperação da palavra-passe): #access_token=…&refresh_token=…&type=…
      sessaoDaLigacao: async (hash) => {
        const q = new URLSearchParams(String(hash || '').replace(/^#/, ''));
        const at = q.get('access_token'), rt = q.get('refresh_token');
        if (!at || !rt) return null;
        const r = await F(url + '/auth/v1/user', { headers: { apikey: chave, Authorization: 'Bearer ' + at } });
        if (!r.ok) throw await erro(r);
        const u = await r.json();
        sess = { access_token: at, refresh_token: rt, expires_at: Number(q.get('expires_at')) || agora() + (Number(q.get('expires_in')) || 3600), user: { id: u.id, email: u.email } }; guarda.gravar(sess);
        return { tipo: q.get('type') || '', user: sess.user };
      },
      // Alterar a palavra-passe ou o e-mail da própria conta (o e-mail novo tem de ser confirmado).
      atualizarConta: async (campos) => {
        const r = await F(url + '/auth/v1/user', { method: 'PUT', headers: { apikey: chave, Authorization: 'Bearer ' + (await token()), 'Content-Type': 'application/json' }, body: JSON.stringify(campos) });
        if (!r.ok) throw await erro(r);
        const u = await r.json(); if (sess && u && u.email && !campos.email) { sess.user = { id: u.id, email: u.email }; guarda.gravar(sess); }
        return u;
      },
      // Terminar a sessão em todos os dispositivos.
      sairTodos: async () => { try { await F(url + '/auth/v1/logout?scope=global', { method: 'POST', headers: { apikey: chave, Authorization: 'Bearer ' + (await token()) } }); } finally { sess = null; guarda.gravar(null); } },
      // as unidades apagadas continuam ligadas à pessoa (o administrador pode restaurá-las), mas já não entram na lista dela
      perfil: async () => {
        const [p, vivas] = await Promise.all([rest('rpc/meu_perfil', { method: 'POST', body: {} }), rest('exploracoes?select=id&apagada_em=is.null').catch(() => null)]);
        if (p && Array.isArray(p.exploracoes) && Array.isArray(vivas)) { const v = new Set(vivas.map((x) => x.id)); p.exploracoes = p.exploracoes.filter((x) => v.has(x.id)); }
        return p;
      },
      nomeExploracao: (id, nome) => rest('exploracoes?id=eq.' + encodeURIComponent(id), { method: 'PATCH', body: { nome } }),
      guardarPerfil: async (dados) => { const id = sess && sess.user && sess.user.id; if (!id) throw new Error('sem sessão'); return rest('perfis?user_id=eq.' + encodeURIComponent(id), { method: 'PATCH', body: dados, headers: { Prefer: 'return=representation' } }); },
      rpc: (nome, args) => rest('rpc/' + nome, { method: 'POST', body: args || {} }),
      // Funções do servidor (Edge Functions), por exemplo a consulta do NIF no VIES
      funcao: async (nome, corpo) => {
        const r = await F(url + '/functions/v1/' + nome, { method: 'POST', headers: { apikey: chave, Authorization: 'Bearer ' + (await token()), 'Content-Type': 'application/json' }, body: JSON.stringify(corpo || {}) });
        if (!r.ok) throw await erro(r);
        return r.json();
      },
      rest: (caminho, o) => rest(caminho, o),
      // Cria a conta de outra pessoa (administrador) sem mudar a sessão de quem está ligado.
      criarConta: async (email, senha, dados) => { const r = await F(url + '/auth/v1/signup', { method: 'POST', headers: { apikey: chave, 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password: senha, ...(dados ? { data: dados } : {}) }) }); if (!r.ok) throw await erro(r); const j = await r.json(); return (j.user && j.user.id) || j.id; },
      recuperar: async (email, voltar) => { const r = await F(url + '/auth/v1/recover' + (voltar ? '?redirect_to=' + encodeURIComponent(voltar) : ''), { method: 'POST', headers: { apikey: chave, 'Content-Type': 'application/json' }, body: JSON.stringify({ email }) }); if (!r.ok) throw await erro(r); },
      exploracoes: () => rest('exploracoes?select=id,nome,criado_em&order=criado_em.asc'),
      criarExploracao: async (nome) => (await rest('exploracoes', { method: 'POST', body: { nome }, headers: { Prefer: 'return=representation' } }))[0],
      membros: (exp) => rest('membros?select=user_id,papel,email&exploracao_id=eq.' + encodeURIComponent(exp)),
      convidar: (exp, email, papel) => rest('rpc/convidar', { method: 'POST', body: { exp, email_convidado: email, papel_convidado: papel || 'editor' } }),
      // Ficheiros (Supabase Storage, contentor privado «anexos», pasta = id da exploração).
      enviarFicheiro: async (caminho, blob, tipo) => {
        const r = await F(url + '/storage/v1/object/anexos/' + caminho.split('/').map(encodeURIComponent).join('/'), { method: 'POST', headers: { apikey: chave, Authorization: 'Bearer ' + (await token()), 'Content-Type': tipo || blob.type || 'application/octet-stream', 'x-upsert': 'true' }, body: blob });
        if (!r.ok) throw await erro(r);
        return caminho;
      },
      obterFicheiro: async (caminho) => {
        const r = await F(url + '/storage/v1/object/authenticated/anexos/' + caminho.split('/').map(encodeURIComponent).join('/'), { headers: { apikey: chave, Authorization: 'Bearer ' + (await token()) } });
        if (!r.ok) throw await erro(r);
        return r.blob();
      },
      apagarFicheiro: async (caminho) => {
        const r = await F(url + '/storage/v1/object/anexos', { method: 'DELETE', headers: { apikey: chave, Authorization: 'Bearer ' + (await token()), 'Content-Type': 'application/json' }, body: JSON.stringify({ prefixes: [caminho] }) });
        if (!r.ok) throw await erro(r);
      },
      // Registos alterados no servidor depois de «desde» (ISO), por páginas de 1000.
      puxar: async (exp, desde) => {
        const out = []; let off = 0;
        for (;;) {
          const q = 'registos?select=colecao,id,dados,atualizado,apagado,servidor_em&exploracao_id=eq.' + encodeURIComponent(exp) + (desde ? '&servidor_em=gt.' + encodeURIComponent(desde) : '') + '&order=servidor_em.asc,colecao.asc,id.asc&limit=1000&offset=' + off;
          const p = await rest(q); out.push(...p); if (p.length < 1000) break; off += 1000;
        }
        return out;
      },
      // Envia registos (upsert). O servidor só aceita a alteração se «atualizado» for mais recente.
      empurrar: async (exp, linhas) => {
        for (let i = 0; i < linhas.length; i += 500) {
          await rest('registos?on_conflict=exploracao_id,colecao,id', { method: 'POST', body: linhas.slice(i, i + 500).map((l) => ({ exploracao_id: exp, colecao: l.colecao, id: l.id, dados: l.dados, atualizado: l.atualizado, apagado: !!l.apagado })), headers: { Prefer: 'resolution=merge-duplicates,return=minimal' } });
        }
      },
    };
  };

  // Junta o que veio do servidor com os dados locais (vence o registo com «atualizado» mais recente).
  // dados: { colecao: Map(id -> obj) }, tomb: { colecao: { id: iso } }. Devolve quantos registos mudaram.
  SB.juntar = (linhas, dados, tomb, cols) => {
    let n = 0;
    linhas.forEach((l) => {
      if (!cols.includes(l.colecao)) return;
      const m = dados[l.colecao], loc = m.get(l.id), ts = String(l.atualizado || '');
      const tsLoc = loc ? String(loc.atualizado || '') : String((tomb[l.colecao] || {})[l.id] || '');
      if (l.apagado) { if (loc && tsLoc <= ts) { m.delete(l.id); (tomb[l.colecao] = tomb[l.colecao] || {})[l.id] = ts; n++; } return; }
      if (ts > tsLoc) { m.set(l.id, { ...(l.dados || {}), id: l.id, atualizado: ts }); if (tomb[l.colecao]) delete tomb[l.colecao][l.id]; n++; }
    });
    return n;
  };
  // Dois separadores da mesma unidade partilham a cópia deste navegador. Antes de a substituir, este separador traz de lá
  // o que o outro tem de mais recente. guardado: { colecao: { id: obj } }. Devolve quantos registos mudaram.
  SB.fundir = (guardado, dados, tomb, cols) => {
    let n = 0;
    cols.forEach((c) => {
      const m = dados[c], tb = tomb[c] || {};
      Object.entries((guardado && guardado[c]) || {}).forEach(([id, o]) => {
        const loc = m.get(id), ts = String((o && o.atualizado) || '');
        if (loc ? ts > String(loc.atualizado || '') : ts > String(tb[id] || '')) { m.set(id, { ...o, id }); n++; }
      });
      Object.entries(tb).forEach(([id, ts]) => { const o = m.get(id); if (o && String(o.atualizado || '') <= String(ts)) { m.delete(id); n++; } });
    });
    return n;
  };
  // a data em que cada registo foi apagado, juntando as dos dois separadores (fica a mais recente)
  SB.fundirTomb = (a, b) => { const o = {}; [a, b].forEach((x) => Object.entries(x || {}).forEach(([c, m]) => { o[c] = o[c] || {}; Object.entries(m || {}).forEach(([id, ts]) => { if (String(ts) > String(o[c][id] || '')) o[c][id] = ts; }); })); return o; };
  // Linhas a enviar para as chaves «colecao|id» alteradas localmente.
  SB.pendentes = (chaves, dados, tomb) => [...chaves].map((k) => {
    const i = k.indexOf('|'), c = k.slice(0, i), id = k.slice(i + 1);
    const o = dados[c] && dados[c].get(id);
    if (o) { const { id: _x, ...resto } = o; return { colecao: c, id, dados: resto, atualizado: o.atualizado || new Date().toISOString(), apagado: false }; }
    const ts = (tomb[c] || {})[id]; return ts ? { colecao: c, id, dados: {}, atualizado: ts, apagado: true } : null;
  }).filter(Boolean);

  if (typeof module !== 'undefined' && module.exports) module.exports = SB; else raiz.SB = SB;
})(typeof window !== 'undefined' ? window : globalThis);
