// AgroGestor — ligação à base de dados PostgreSQL no Supabase (API REST, sem dependências).
// Tabela «registos»: uma linha por registo (exploracao_id, colecao, id, dados jsonb, atualizado, apagado).
(function (raiz) {
  const SB = {};
  SB.criar = (opc) => {
    const url = String(opc.url || '').replace(/\/+$/, ''), chave = opc.chave, F = opc.fetch || ((...a) => fetch(...a));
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
    async function token() {
      if (!sess) throw Object.assign(new Error('sem sessão'), { status: 401 });
      if (sess.expires_at - agora() < 60) { try { await auth('token?grant_type=refresh_token', { refresh_token: sess.refresh_token }); } catch (e) { sess = null; guarda.gravar(null); throw Object.assign(new Error('a sessão expirou, entre de novo'), { status: 401 }); } }
      return sess.access_token;
    }
    async function rest(caminho, o) {
      o = o || {};
      const r = await F(url + '/rest/v1/' + caminho, { method: o.method || 'GET', headers: { apikey: chave, Authorization: 'Bearer ' + (await token()), 'Content-Type': 'application/json', Accept: 'application/json', ...(o.headers || {}) }, body: o.body ? JSON.stringify(o.body) : undefined });
      if (!r.ok) throw await erro(r);
      if (r.status === 204) return null;
      const t = await r.text(); return t ? JSON.parse(t) : null;
    }
    return {
      get sessao() { return sess; },
      entrar: (email, senha) => auth('token?grant_type=password', { email, password: senha }),
      registar: (email, senha) => auth('signup', { email, password: senha }),
      sair: () => { sess = null; guarda.gravar(null); },
      exploracoes: () => rest('exploracoes?select=id,nome,criado_em&order=criado_em.asc'),
      criarExploracao: async (nome) => (await rest('exploracoes', { method: 'POST', body: { nome }, headers: { Prefer: 'return=representation' } }))[0],
      membros: (exp) => rest('membros?select=user_id,papel,email&exploracao_id=eq.' + encodeURIComponent(exp)),
      convidar: (exp, email, papel) => rest('rpc/convidar', { method: 'POST', body: { exp, email_convidado: email, papel_convidado: papel || 'editor' } }),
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
  // Linhas a enviar para as chaves «colecao|id» alteradas localmente.
  SB.pendentes = (chaves, dados, tomb) => [...chaves].map((k) => {
    const i = k.indexOf('|'), c = k.slice(0, i), id = k.slice(i + 1);
    const o = dados[c] && dados[c].get(id);
    if (o) { const { id: _x, ...resto } = o; return { colecao: c, id, dados: resto, atualizado: o.atualizado || new Date().toISOString(), apagado: false }; }
    const ts = (tomb[c] || {})[id]; return ts ? { colecao: c, id, dados: {}, atualizado: ts, apagado: true } : null;
  }).filter(Boolean);

  if (typeof module !== 'undefined' && module.exports) module.exports = SB; else raiz.SB = SB;
})(typeof window !== 'undefined' ? window : globalThis);
