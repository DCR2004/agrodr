/* AgroDR — IVA em todo o site.
   Os registos guardam os valores sem IVA; o site mostra-os com IVA em destaque e o valor sem IVA ao lado
   (ou só com IVA, ou só sem IVA), conforme Definições › Custos e IVA.
   Taxas por omissão do Código do IVA (art. 18.º e Lista I, continente): 6 % para adubos e fertilizantes (verba 3.1),
   fitofarmacêuticos (3.4), sementes e plantas (3.5), fruta (1.6.4) e serviços agrícolas (4.2); 23 % para o resto.
   Fonte: Portal das Finanças, Código do IVA, Listas anexas. */
(() => {
  const AG = window.AG, AGDR = (window.AGDR = window.AGDR || {});
  if (!AG || typeof C === 'undefined') return;
  const { esc, N } = AG;
  const geral = () => (AG.ST.data.cfg && AG.ST.data.cfg.get('geral')) || {};
  AGDR.ivaModo = () => geral().iva_modo || 'com';
  AGDR.ivaOn = () => AGDR.ivaModo() !== 'sem';
  // valor para mostrar: sem = sem IVA, com = com IVA; f = formatação (por omissão euros com 2 casas)
  AGDR.vIva = (sem, com, f) => {
    f = f || AG.eur2; const m = AGDR.ivaModo();
    if (com == null || isNaN(com)) com = sem;
    if (m === 'sem') return f(sem);
    if (m === 'so_com' || Math.abs(N(com) - N(sem)) < 0.005) return f(com) + (m === 'so_com' || Math.abs(N(sem)) < 0.005 ? '' : '<small class="vi-s">sem IVA</small>');
    return f(com) + '<small class="vi-s">' + f(sem) + ' sem IVA</small>';
  };
  // preço unitário: abaixo de 1 € com 4 casas (0,4567 €/kg), o resto com 2; sem = valor sem IVA, com = valor com IVA, q = quantidade
  AGDR.eurU = (v) => { v = N(v); const certo = (k) => Math.abs(v * k - Math.round(v * k)) < 1e-6; return Math.abs(v) >= 1 || certo(100) ? AG.eur2(v) : INTL.dinheiro(v, certo(1000) ? 3 : 4); };
  AGDR.precoU = (sem, com, q, un) => (N(q) ? AGDR.vIva(N(sem) / N(q), com == null || com === '' ? null : N(com) / N(q), (v) => AGDR.eurU(v) + '/' + esc(un || 'un')) : '');
  // só o número que manda (para gráficos e ordenações)
  AGDR.vNum = (sem, com) => (AGDR.ivaOn() ? (com == null ? sem : com) : sem);
  AGDR.ivaTexto = () => ({ com: 'Valores com IVA (o valor sem IVA aparece por baixo)', so_com: 'Valores com IVA', sem: 'Valores sem IVA' }[AGDR.ivaModo()]);

  // ---------- Definições › Custos e IVA ----------
  const { VIEWS, RENDER } = AG;
  if (!VIEWS.some((v) => v[0] === 'cfgiva')) VIEWS.push(['cfgiva', 'Custos e IVA']);
  if (AGDR.NOMES) AGDR.NOMES.cfgiva = 'Custos e IVA';
  if (AGDR.MENU) { const d = AGDR.MENU.find((x) => x[0] === 'definicoes'); if (d && !d[2].includes('cfgiva')) d[2].splice(Math.max(0, d[2].indexOf('sifito')) + 1, 0, 'cfgiva'); }
  const TAXAS = [
    ['iva_fito', 'Produtos fitofarmacêuticos', 'Lista I, verba 3.4'], ['iva_fert', 'Adubos, fertilizantes e corretivos', 'Lista I, verba 3.1'], ['iva_sem', 'Sementes e plantas', 'Lista I, verba 3.5'],
    ['iva_prod', 'Outros produtos (combustível, embalagens…)', 'taxa normal'], ['iva_maq', 'Máquinas e alfaias (custo por hora)', 'taxa normal; aluguer para fins agrícolas: Lista I, verba 4.2 e)'],
    ['iva_serv', 'Serviços sem taxa indicada (ex.: trabalho temporário)', 'taxa normal; serviços agrícolas: Lista I, verba 4.2'], ['iva_mo', 'Mão de obra própria', 'salários não têm IVA'],
    ['iva_custo', 'Outros custos sem taxa indicada', 'taxa normal'], ['iva_inv', 'Investimentos e amortizações', 'taxa normal'], ['iva_venda', 'Vendas de fruta', 'Lista I, verba 1.6.4'], ['iva_receita', 'Outras receitas (subsídios…)', 'subsídios não têm IVA'],
  ];
  RENDER.cfgiva = () => {
    const g = geral(), m = AGDR.ivaModo(), pt = INTL.eDe('PT'), cp = INTL.atual().pais;
    const fonte = pt ? 'As taxas vêm do Código do IVA (continente: 6 % reduzida, 13 % intermédia, 23 % normal; Açores e Madeira têm taxas próprias). Fonte: <a href="https://info.portaldasfinancas.gov.pt/pt/informacao_fiscal/codigos_tributarios/civa_rep/pages/c-iva-listas.aspx" target="_blank" rel="noopener">Portal das Finanças, Código do IVA, Lista I</a>.'
      : INTL.IVA_UE[cp] ? 'Enquanto não indicar outra, usa-se a taxa normal do país da unidade: ' + INTL.dec(INTL.IVA_UE[cp][0]) + ' %. Taxas reduzidas do mesmo país: ' + INTL.IVA_UE[cp].slice(1).map((x) => INTL.dec(x) + ' %').join(', ') + '. Confirme qual se aplica a cada caso. Fonte: <a href="' + INTL.IVA_FONTE + '" target="_blank" rel="noopener">Comissão Europeia, taxas de IVA (13/07/2026)</a>.'
      : 'O AgroDR não traz as taxas do país da unidade: indique aqui as que se aplicam.';
    const op = (v, t) => '<option value="' + v + '"' + (m === v ? ' selected' : '') + '>' + t + '</option>';
    return { t: 'Custos e IVA', s: 'Como os valores aparecem em todo o site e as taxas de IVA do caderno de campo',
      h: '<form id="fiva" class="card"><h2>Como mostrar os valores</h2><div class="grid2"><label>Valores<select name="iva_modo">' + op('com', 'Com IVA em destaque e sem IVA ao lado') + op('so_com', 'Só com IVA') + op('sem', 'Só sem IVA') + '</select></label></div>'
        + '<h2 style="margin-top:18px">Taxas de IVA por omissão (%)</h2><p class="mut" style="margin-top:0">Em cada compra, venda, custo, receita ou serviço, o IVA abre em branco e é quem regista que o indica. Estas taxas servem para o que não tem campo de IVA (horas de trabalho e de máquinas, produtos aplicados sem compra registada) e, só como estimativa, para os registos antigos com «IVA por indicar». ' + fonte + '</p>'
        + '<div class="grid3 iva-t">' + TAXAS.map(([k, t, s]) => '<label>' + esc(t) + '<span class="cc-u"><input type="number" name="' + k + '" min="0" max="100" step="any" value="' + esc(C.taxaIva(k, g)) + '"><i>%</i></span>' + (pt ? '<small class="mut">' + esc(s) + '</small>' : '') + '</label>').join('') + '</div>'
        + '<div class="row" style="margin-top:14px"><button type="submit" class="b p">Guardar</button></div></form>' };
  };
  AG.ON.submit.fiva = async (f) => {
    const g = { ...geral(), id: 'geral' };
    f.querySelectorAll('[name]').forEach((e) => { g[e.name] = e.type === 'number' ? (e.value === '' ? '' : Number(e.value)) : e.value; });
    if (AG.antesGravarPreco && (await AG.antesGravarPreco('cfg', g)) === false) return;
    await AG.gravar('cfg', g); AG.toast('Definições do IVA guardadas.'); AG.render();
  };
  const css = '.pu .vi-s{display:inline;font-size:inherit;white-space:nowrap;margin-left:4px}.pu .vi-s::before{content:"("}.pu .vi-s::after{content:")"}td .pu.mut,.dl-i .pu{font-size:12px}.lp-pu{margin:4px 0}.vi-s{display:block;font-size:11.5px;font-weight:400;color:var(--mut,#6b7a72);line-height:1.2;white-space:nowrap}.kpi .v .vi-s{font-size:12.5px;margin-top:2px}.rc-i b .vi-s{font-size:11px}'
    + '.grid3.iva-t{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px 18px}.iva-t label small{font-size:12px}@media(max-width:800px){.grid3.iva-t{grid-template-columns:1fr}}';
  document.head.insertAdjacentHTML('beforeend', '<style>' + css + '</style>');

  // ---------- alerta: registos com valor e sem taxa de IVA ----------
  const alIva = C.alertas;
  C.alertas = (S, c, h, m) => {
    const out = alIva(S, c, h, m);
    try {
      const falta = (col) => (S[col] || []).filter((o) => N(o.valor) > 0 && C.vazio(o.iva) && !(N(o.valor_iva) > 0)).length;
      [['venda', 'venda', 'vendas', '#vendas'], ['receita', 'receita', 'receitas', '#vendas'], ['custo', 'custo', 'custos', '#custos'], ['inv', 'investimento', 'investimentos', '#custos']].forEach(([col, um, varios, ir]) => { const n = falta(col); if (n) out.push({ n: 'aviso', a: 'IVA', ir, botao: 'Ver', t: n + ' ' + (n === 1 ? um : varios) + ' com o IVA por indicar. Até indicar a taxa, a conta usa a das Definições, só como estimativa.' }); });
    } catch (e) { console.warn('iva por indicar', e); }
    return out;
  };
})();
