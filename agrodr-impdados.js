/* AgroDR — Definições › Importar dados.
   Uma só página para o produtor trazer os registos que tem em tabelas (Excel, CSV, PDF, Word ou fotografia):
   - «Importar ficheiro»: lê o ficheiro no dispositivo, reconhece as colunas e propõe os registos para confirmar;
   - «Modelos Excel»: livro em branco, uma folha por tipo de registo, com os cabeçalhos que o AgroDR reconhece
     e uma folha com os nomes da unidade (subparcelas, produtos, trabalhadores, máquinas) para copiar sem erros;
   - «Registos importados»: ver, editar, apagar ou desfazer o que entrou por importação;
   - «Sistema anterior»: configurações vindas do sistema anterior (só o administrador do site vê). */
(function () {
  const AG = window.AG, AGDR = window.AGDR;
  if (!AG || !AGDR || !AG.RENDER.importados || !AG.RENDER.importar) return;
  const { esc, L, RENDER, toast } = AG;
  const reg = RENDER.importados, imp = RENDER.importar;
  const ST = { aba: 'imp' };
  const adm = () => !!(AG.eAdmin && AG.eAdmin());

  // ---------- modelos ----------
  const D = { f: 'data' };
  const MODELOS = [
    ['pulverizacao', 'Tratamentos', [['Data', D], ['Subparcela'], ['Produto'], ['Dose'], ['Unidade'], ['Área (ha)'], ['Alvo'], ['Calda (L)'], ['Trabalhador'], ['Horas'], ['Máquina'], ['Notas']]],
    ['fertilizacao', 'Fertilizações', [['Data', D], ['Subparcela'], ['Produto'], ['Quantidade'], ['Unidade'], ['Área (ha)'], ['Trabalhador'], ['Horas'], ['Máquina'], ['Notas']]],
    ['colheita', 'Colheitas', [['Data', D], ['Subparcela'], ['Fruta'], ['Quilos'], ['Lote'], ['Trabalhador'], ['Horas'], ['Notas']]],
    ['rega', 'Regas', [['Data', D], ['Subparcela'], ['Horas'], ['Água de rega (m³)'], ['Notas']]],
    ['operacao', 'Operações culturais', [['Data', D], ['Subparcela'], ['Operação'], ['Área (ha)'], ['Trabalhador'], ['Horas'], ['Máquina'], ['Notas']]],
    ['compra', 'Compras', [['Data', D], ['Fornecedor'], ['Documento'], ['Produto'], ['Quantidade'], ['Unidade'], ['Valor sem IVA (€)'], ['Taxa de IVA (%)'], ['Lote'], ['Notas']]],
    ['venda', 'Vendas', [['Data', D], ['Cliente'], ['Documento'], ['Fruta'], ['Quilos'], ['Tipo de embalagem'], ['N.º de embalagens'], ['Valor sem IVA (€)'], ['Taxa de IVA (%)'], ['Lote'], ['Notas']]],
    ['custo', 'Custos', [['Data', D], ['Descrição'], ['Fornecedor'], ['Documento'], ['Valor sem IVA (€)'], ['Taxa de IVA (%)'], ['Subparcela'], ['Notas']]],
  ];
  // nome da folha → tipo de registo (para o modelo ser reconhecido sozinho)
  const norm = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  AGDR.tipoDaFolha = (nome) => { const n = norm(nome); const m = MODELOS.find(([, t]) => norm(t) === n || norm(INTL.t(t)) === n); return m ? m[0] : ''; };
  AGDR.FOLHAS_AJUDA = ['instrucoes', 'nomes da unidade', 'instructions', 'farm names', 'instrucciones', 'nombres de la explotacion', 'noms de l’exploitation'];
  const nomes = (col, f) => L(col).filter((x) => !C.arquivado(x) && x.ativo !== 'Não' && x.visivel !== 'Não' && (!f || f(x))).map((x) => x.nome).filter(Boolean).sort((a, b) => a.localeCompare(b, 'pt'));
  function livro(tipos) {
    const ms = MODELOS.filter(([k]) => !tipos || tipos.includes(k));
    const folhas = ms.map(([, t, cs]) => ({ nome: t, cols: cs.map(([h, o]) => ({ h, f: (o && o.f) || 'txt' })), rows: [] }));
    const ins = [
      ['1', 'Preencha uma linha por registo, a partir da linha 2, sem mudar os cabeçalhos.'],
      ['2', 'Data no formato dia/mês/ano (ex.: 15/03/2024). Números com vírgula (ex.: 2,5).'],
      ['3', 'Escreva os nomes como estão no AgroDR (folha «Nomes da unidade»): subparcelas, produtos, trabalhadores e máquinas. Os produtos e trabalhadores novos são criados ao importar.'],
      ['4', 'Vários trabalhadores na mesma linha: separe-os por vírgula. As horas são as de cada um.'],
      ['5', 'Valores em euros sem IVA. Escreva a taxa de IVA de cada linha (0 se não tiver IVA): o AgroDR não a adivinha. Se só tiver o valor com IVA, mude o nome da coluna para «Valor com IVA».'],
      ['6', 'Pode apagar as folhas de que não precisa. Em Definições › Importar dados, escolha o ficheiro: cada folha importa-se à vez (escolha a folha na lista) e pode rever e corrigir cada linha antes de importar.'],
    ];
    folhas.push({ nome: 'Instruções', titulo: 'Como preencher este modelo', cols: [{ h: 'Passo' }, { h: 'O que fazer' }], rows: ins });
    const ls = [['Subparcelas', nomes('sub')], ['Produtos', nomes('prod')], ['Trabalhadores', nomes('trab')], ['Máquinas e alfaias', nomes('maq')], ['Clientes e fornecedores', nomes('ent')]];
    const n = Math.max(1, ...ls.map(([, xs]) => xs.length));
    folhas.push({ nome: 'Nomes da unidade', cru: 1, titulo: 'Nomes registados na unidade de exploração', cols: ls.map(([h]) => ({ h: h + ' (para copiar)' })), rows: Array.from({ length: n }, (_, i) => ls.map(([, xs]) => xs[i] || '')) });
    return window.XL.livro(folhas, { titulo: 'Modelo de registos AgroDR' });
  }
  async function baixar(tipos, nome) {
    try { const u8 = livro(tipos); await AG.descarregar(nome, new Blob([u8], { type: window.XL.MIME })); toast('Modelo descarregado: ' + nome + '.'); }
    catch (e) { toast('Não consegui criar o modelo: ' + e.message); }
  }
  AG.ACTS['impd-modelo'] = (b) => { const k = b.dataset.v; const m = MODELOS.find((x) => x[0] === k); baixar(k ? [k] : null, k ? 'modelo-' + norm(m[1]).replace(/\s+/g, '-') + '.xlsx' : 'modelo-registos-agrodr.xlsx'); };
  function modelosHTML() {
    return '<div class="card"><h2>Modelos Excel para preencher</h2><p class="mut" style="margin-top:0">Descarregue o modelo, preencha os registos no Excel (ou noutra folha de cálculo) e importe-o em «Importar ficheiro». Os cabeçalhos são reconhecidos sozinhos e a folha «Nomes da unidade» tem os nomes das suas subparcelas, produtos, trabalhadores e máquinas para copiar.</p>'
      + '<p><button class="b p" data-act="impd-modelo" data-v="">Descarregar o modelo completo (todas as folhas)</button></p>'
      + '<div class="scroll"><table><thead><tr><th>Folha</th><th>Colunas</th><th></th></tr></thead><tbody>' + MODELOS.map(([k, t, cs]) => '<tr><td><b>' + esc(t) + '</b></td><td class="mut" style="font-size:13px">' + cs.map(([h]) => esc(h)).join(' · ') + '</td><td class="n"><button class="b s" data-act="impd-modelo" data-v="' + k + '">Descarregar</button></td></tr>').join('') + '</tbody></table></div>'
      + '<p class="mut" style="font-size:13px">Também pode importar as suas próprias tabelas, com outros cabeçalhos: o AgroDR propõe a correspondência de cada coluna e pode corrigi-la antes de importar.</p></div>';
  }

  // ---------- página ----------
  const tirarAbas = (h) => String(h || '').replace(/^<div class="itabs">[\s\S]*?<\/div>/, '');
  RENDER.importados = (...a) => {
    if (ST.aba === 'cfg' && !adm()) ST.aba = 'imp';
    const I = (k) => (AGDR.ICON ? AGDR.ICON(k, 26) : '');
    let r;
    if (ST.aba === 'imp') r = imp(...a);
    else if (ST.aba === 'reg' || ST.aba === 'cfg') r = reg(...a);
    const nReg = (() => { let n = 0; ['atv', 'compra', 'venda', 'custo', 'receita', 'inv', 'prod', 'trab', 'maq', 'ent', 'sub', 'parc'].forEach((c) => { n += L(c).filter((o) => o && (o.fonte === 'Importação' || o.imp)).length; }); return n; })();
    const abas = [['imp', 'Importar ficheiro', 'ler'], ['mod', 'Modelos Excel', 'relatorios'], ['reg', 'Registos importados (' + nReg + ')', 'atividades']].concat(adm() ? [['cfg', 'Sistema anterior (' + L('wcx').length + ')', 'definicoes']] : []);
    const tabs = '<div class="itabs">' + abas.map(([v, t, ic]) => '<button class="' + (ST.aba === v ? 'on' : '') + '" data-act="impd-aba" data-v="' + v + '">' + I(ic) + '<span>' + esc(t) + '</span></button>').join('') + '</div>';
    const corpo = ST.aba === 'mod' ? modelosHTML() : tirarAbas(r && r.h);
    return { t: 'Importar dados', s: 'Traga para o AgroDR os registos que tem em Excel ou noutros ficheiros: confirme cada um antes de importar', h: tabs + corpo };
  };
  AG.ACTS['impd-aba'] = (b) => {
    ST.aba = b.dataset.v;
    if ((ST.aba === 'reg' || ST.aba === 'cfg') && AG.ACTS['impv-aba']) { AG.ACTS['impv-aba']({ dataset: { v: ST.aba } }); return; }
    AG.render();
  };
  // a antiga página «Importar registos antigos» abre agora este separador
  RENDER.importar = (...a) => { ST.aba = 'imp'; if (location.hash === '#importar') { history.replaceState(null, '', location.pathname + location.search + '#importados'); } return RENDER.importados(...a); };
  // a caixa de importação desenha-se dentro de #imp-box, que continua a existir no separador «Importar ficheiro»
  AGDR.IMPD = ST;

  // ---------- menus: «Importar dados» para todos; o sistema anterior só para o administrador ----------
  if (AGDR.SO_ADMIN) { const i = AGDR.SO_ADMIN.indexOf('importados'); if (i >= 0) AGDR.SO_ADMIN.splice(i, 1); }
  if (AGDR.MENU) { const d = AGDR.MENU.find((x) => x[0] === 'definicoes'); if (d) { const i = d[2].indexOf('importar'); if (i >= 0) d[2].splice(i, 1); const j = d[2].indexOf('importados'); if (j >= 0) { d[2].splice(j, 1); const k = d[2].indexOf('alertascfg'); d[2].splice(k >= 0 ? k + 1 : d[2].length, 0, 'importados'); } } }
  if (AGDR.NOMES) AGDR.NOMES.importados = 'Importar dados';
  const v = AG.VIEWS.find((x) => x[0] === 'importados'); if (v) v[1] = 'Importar dados';
})();
