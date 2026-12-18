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
    if (['custo', 'receita', 'venda', 'compra', 'doc', 'inv', 'ent'].includes(col)) return 'custos';
    if (['trab', 'presenca', 'justif', 'valdia', 'ordem'].includes(col)) return 'maodeobra';
    if (['setor', 'contador'].includes(col)) return 'rega';
    if (col === 'rec') return 'fitossanidade';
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
  const PAPEL = { dono: 'Dono', editor: 'Editor', leitor: 'Leitor' };
  const resumoPerm = (x) => (x.papel === 'dono' ? 'Acesso total' : !x.permissoes ? (x.papel === 'leitor' ? 'Vê todos os menus' : 'Vê e edita todos os menus') : MENUS.filter(([k]) => String(x.permissoes[k] || '').includes('v')).map(([, t]) => t).join(', ') || 'Sem menus');
  RENDER.unidades = () => {
    const p = perfil(), c = conf(), k = AG.bdCli && AG.bdCli();
    const t = 'Unidades de exploração';
    if (!k || !k.sessao) return { t, s: '', h: '<div class="card"><p>Entre primeiro na sua conta.</p><a class="b p" href="#conta">Entrar</a></div>' };
    if (!p) { if (AGDR.contaRecarregar) AGDR.contaRecarregar(); return { t, s: 'A carregar…', h: '<p class="mut">A carregar as suas unidades…</p>' }; }
    const xs = p.exploracoes || [];
    const cartoes = xs.map((x) => '<div class="un-c' + (x.id === c.exp ? ' on' : '') + '"><div class="un-ic">' + I('exploracao', 34) + '</div><div class="un-t"><b>' + esc(x.nome) + '</b><span class="mut">' + esc(PAPEL[x.papel] || x.papel) + ' · ' + esc(resumoPerm(x)) + '</span></div>'
      + (x.id === c.exp ? '<span class="pill ok">aberta</span><a class="b" href="#painel">Continuar</a>' : '<button class="b p" data-act="un-abrir" data-id="' + esc(x.id) + '">Abrir</button>') + '</div>').join('');
    const nova = '<form id="fun-nova" class="un-nova"><h3>' + (xs.length ? 'Criar outra unidade de exploração' : 'Criar a sua unidade de exploração') + '</h3><p class="mut" style="margin-top:0">A unidade de exploração junta as parcelas, os registos, a equipa e os custos de uma exploração. Pode partilhá-la depois com outras pessoas.</p>'
      + '<div class="grid2"><label>Nome da unidade *<input name="nome" required maxlength="120" placeholder="Ex.: Quinta do Vale"></label><label>Titular<input name="titular" maxlength="120"></label><label>NIF<input name="nif" maxlength="20" inputmode="numeric"></label><label>Morada<input name="morada" maxlength="200"></label></div>'
      + '<div class="row" style="margin-top:10px"><button class="b p" type="submit">Criar unidade de exploração</button></div></form>';
    return { t, ctl: '<button class="b" data-act="conta-sair">Sair</button>', s: xs.length ? xs.length + (xs.length === 1 ? ' unidade' : ' unidades') + ' na sua conta' : 'Ainda não tem nenhuma unidade de exploração',
      h: '<section class="card"><h2>' + (xs.length ? 'Escolha a unidade de exploração' : 'Bem-vindo ao AgroDR') + '</h2>'
        + (xs.length ? '<div class="un-l">' + cartoes + '</div>' : '<p>Crie a sua unidade de exploração para começar. Se alguém já partilhou uma consigo, peça-lhe que o convide com o e-mail da sua conta (<b>' + esc(p.email || '') + '</b>) e carregue em «Atualizar».</p>')
        + '<div class="row" style="margin-top:10px"><button class="b" data-act="un-atualizar">Atualizar</button></div></section><section class="card">' + nova + '</section>' };
  };
  AG.ACTS['un-abrir'] = async (b) => { b.disabled = true; await AG.trocarUnidade(b.dataset.id); };
  AG.ACTS['un-atualizar'] = async () => { if (AGDR.contaRecarregar) await AGDR.contaRecarregar(); render(); };
  AG.ON.submit['fun-nova'] = async (f) => {
    const v = (n) => f.elements[n].value.trim(), nome = v('nome'); if (!nome) return;
    const bt = f.querySelector('button[type=submit]'); bt.disabled = true;
    try {
      const x = await AG.bdCli().criarExploracao(nome);
      await AG.trocarUnidade(x.id, { novo: true });
      const g = (AG.ST.data.cfg.get('geral')) || {};
      await AG.gravar('cfg', { ...g, id: 'geral', nome_exploracao: nome, titular: v('titular') || g.titular || '', nif: v('nif') || g.nif || '', morada: v('morada') || g.morada || '' });
      if (AGDR.contaRecarregar) await AGDR.contaRecarregar();
      toast('Unidade de exploração «' + nome + '» criada.');
    } catch (e) { toast('Não foi possível criar: ' + e.message); bt.disabled = false; }
  };

  // ---------- editor de permissões (usado na Equipa) ----------
  // ps: null (tudo o que o papel permite) ou { menu: 'vex' }
  AGDR.permEditor = (id, ps, papel) => {
    const tudo = !ps, lei = papel === 'leitor';
    return '<div class="perm" data-perm="' + esc(id) + '"><label class="chk"><input type="checkbox" data-perm-tudo' + (tudo ? ' checked' : '') + '> Todos os menus (' + (lei ? 'ver e exportar' : 'ver, editar e exportar') + ')</label>'
      + '<div class="scroll"' + (tudo ? ' hidden' : '') + '><table class="perm-t"><thead><tr><th>Menu</th>' + ACOES.map(([, t]) => '<th>' + t + '</th>').join('') + '</tr></thead><tbody>'
      + MENUS.map(([k, t]) => '<tr><td>' + I(k, 18) + ' ' + esc(t) + '</td>' + ACOES.map(([a]) => '<td><input type="checkbox" data-pm="' + k + '" data-pa="' + a + '"' + (String((ps || {})[k] || '').includes(a) ? ' checked' : '') + (a === 'e' && lei ? ' disabled title="O leitor não edita"' : '') + ' aria-label="' + esc(t) + ': ' + a + '"></td>').join('') + '</tr>').join('')
      + '</tbody></table></div></div>';
  };
  AGDR.permLer = (el) => {
    if (!el || el.querySelector('[data-perm-tudo]').checked) return null;
    const o = {}; el.querySelectorAll('input[data-pm]').forEach((c) => { if (c.checked && !c.disabled) o[c.dataset.pm] = (o[c.dataset.pm] || '') + c.dataset.pa; });
    // editar ou exportar sem ver não faz sentido: passa a ver também
    Object.keys(o).forEach((k) => { if (!o[k].includes('v')) o[k] = 'v' + o[k]; });
    return o;
  };
  AG.ON.change.push((e) => {
    if (e.matches && e.matches('[data-perm-tudo]')) { const t = e.closest('.perm').querySelector('.scroll'); if (t) t.hidden = e.checked; return true; }
    if (e.matches && e.matches('input[data-pm]')) { const tr = e.closest('tr'), v = tr.querySelector('[data-pa="v"]'); if (e.dataset.pa !== 'v' && e.checked) v.checked = true; if (e.dataset.pa === 'v' && !e.checked) tr.querySelectorAll('input').forEach((x) => { x.checked = false; }); return true; }
    return false;
  });
})();
