/* AgroDR · Definições › País, hora e moeda.
   O país da unidade propõe a moeda, o fuso horário, a data, a hora, os números, o imposto e o número fiscal (contas em intl.js).
   Cada opção pode ser mudada à parte. Mudar a moeda não converte os valores já registados. */
(() => {
  const AG = window.AG, AGDR = (window.AGDR = window.AGDR || {});
  if (!AG || typeof INTL === 'undefined') return;
  const { esc, VIEWS, RENDER } = AG;
  const geral = () => (AG.ST.data.cfg && AG.ST.data.cfg.get('geral')) || {};
  if (!VIEWS.some((v) => v[0] === 'cfgpais')) VIEWS.push(['cfgpais', 'País, hora e moeda']);
  if (AGDR.NOMES) AGDR.NOMES.cfgpais = 'País, hora e moeda';
  if (AGDR.MENU) { const d = AGDR.MENU.find((x) => x[0] === 'definicoes'); if (d && !d[2].includes('cfgpais')) d[2].splice(1, 0, 'cfgpais'); }

  const CAMPOS = ['fuso', 'fmt_hora', 'fmt_data', 'semana_ini', 'moeda', 'fmt_num', 'imposto_nome', 'fiscal_nome'];
  const DIAS = [[1, 'segunda-feira'], [0, 'domingo'], [6, 'sábado']];
  const op = (v, t, a) => '<option value="' + esc(v) + '"' + (String(a) === String(v) ? ' selected' : '') + '>' + esc(t) + '</option>';
  // lista de países para qualquer formulário (guarda o código; o nome fica no campo «pais»)
  AGDR.selPais = (nome, atual, extra) => '<select name="' + nome + '"' + (extra || '') + '>' + INTL.paises().map(([c, t]) => op(c, t, atual)).join('') + '</select>';
  const nomeMoeda = (m) => { const s = INTL.resolver({ moeda: m }).moeda.simb; return INTL.nomeMoeda(m) + ' (' + m + (s && s !== m ? ', ' + s : '') + ')'; };
  let R = null; // rascunho enquanto se escolhe
  const auto = (t) => 'Do país: ' + t;

  function exemplo(g) {
    const guarda = geral(); INTL.definir(g);
    const h = '<div class="pm-ex"><div><small class="mut">Um valor</small><b>' + esc(INTL.dinheiro(1234.5)) + '</b></div><div><small class="mut">Uma quantidade</small><b>' + esc(INTL.num(12345.678, 0, 3)) + ' kg</b></div><div><small class="mut">Uma data</small><b>' + esc(INTL.data('2026-12-31')) + '</b></div><div><small class="mut">Agora, na unidade</small><b>' + esc(INTL.dataHora(new Date().toISOString())) + '</b></div><div><small class="mut">Imposto e n.º fiscal</small><b>' + esc(INTL.imposto() + ' · ' + INTL.fiscal()) + '</b></div></div>';
    INTL.definir(guarda); return h;
  }
  function notas(g, antes) {
    const c = INTL.codPais(g.pais_c) || 'PT', o = INTL.resolver(g), v = INTL.resolver(antes), out = [];
    if (o.moeda.cod !== v.moeda.cod) out.push('Os valores já registados não são convertidos: passam só a aparecer com o símbolo da nova moeda. Mude a moeda antes de começar a registar.');
    if (c !== 'PT') {
      out.push(o.ue ? 'Imposto: enquanto não indicar outra em «Custos e IVA», o AgroDR usa a taxa normal deste país, ' + INTL.dec(INTL.IVA_UE[c][0]) + ' % (fonte: Comissão Europeia, 13/07/2026). Confirme as taxas reduzidas da agricultura.' : 'Imposto: o AgroDR não traz as taxas deste país. Indique-as em «Custos e IVA».');
      out.push('Só em Portugal: catálogo de fitofármacos do SIFITO, limites legais que vêm dele, consulta do NIF e folha da DGAV. Nos outros países, escreva os dados do rótulo na ficha de cada produto.');
    }
    if (o.sul) out.push('Hemisfério sul: enquanto não indicar outras datas, o ciclo cultural começa a ' + INTL.data('2026-04-01').slice(0, 5) + ', as horas de frio a ' + INTL.data('2026-05-01').slice(0, 5) + ' e os graus-dia a ' + INTL.data('2026-09-01').slice(0, 5) + '.');
    if (c !== v.pais && Object.keys(C.IVA_PADRAO).some((k) => !C.vazio(antes[k]))) out.push('<label class="chk"><input type="checkbox" name="limpar_iva" checked> Trocar também as taxas guardadas em «Custos e IVA» pelas propostas para este país</label>');
    return out.map((x) => '<li>' + x + '</li>').join('');
  }
  function corpo(g, antes) {
    const c = INTL.codPais(g.pais_c || g.pais) || 'PT', d = INTL.resolver({ pais_c: c }), o = INTL.omissao(c), fs = INTL.fusosDe(c), s = (k) => (g[k] == null ? '' : g[k]);
    const lista = (k, rot, auto_, xs, dica) => '<label>' + rot + '<select name="' + k + '">' + op('', auto(auto_), s(k)) + xs + '</select>' + (dica ? '<small class="mut">' + dica + '</small>' : '') + '</label>';
    const moedas = INTL.moedas(), outra = s('moeda') && !moedas.some((m) => m[0] === s('moeda'));
    return '<h2>País</h2><div class="grid2"><label>País da unidade de exploração' + AGDR.selPais('pais_c', c) + '<small class="mut">Ao mudar o país, as opções «Do país» mudam com ele.</small></label></div>'
      + '<h2 class="pm-t">Data e hora</h2><div class="grid2">'
      + lista('fuso', 'Fuso horário', INTL.nomeFuso(o.fuso), (fs.length > 1 ? '<optgroup label="' + esc(INTL.nomePais(c)) + '">' + fs.map((f) => op(f, INTL.nomeFuso(f), s('fuso'))).join('') + '</optgroup>' : '') + '<optgroup label="Todos">' + INTL.fusos().filter((f) => !(fs.length > 1 && fs.includes(f))).map((f) => op(f, f.replace(/_/g, ' '), s('fuso'))).join('') + '</optgroup>', 'É a hora usada em «hoje», «agora», nos avisos e nos relatórios.')
      + lista('fmt_hora', 'Formato da hora', o.hora === 12 ? '12 horas (3:05 PM)' : '24 horas (15:05)', op(24, '24 horas (15:05)', s('fmt_hora')) + op(12, '12 horas (3:05 PM)', s('fmt_hora')))
      + lista('fmt_data', 'Formato da data', INTL.DATAS.find((x) => x[0] === o.data)[1], INTL.DATAS.map((x) => op(x[0], x[1], s('fmt_data'))).join(''))
      + lista('semana_ini', 'Primeiro dia da semana', DIAS.find((x) => x[0] === o.semana)[1], DIAS.map((x) => op(x[0], x[1], s('semana_ini'))).join(''), 'No calendário de escolha das datas.') + '</div>'
      + '<h2 class="pm-t">Moeda e números</h2><div class="grid2">'
      + lista('moeda', 'Moeda', nomeMoeda(o.moeda), moedas.map((m) => op(m[0], nomeMoeda(m[0]), s('moeda'))).join('') + (outra ? op(s('moeda'), s('moeda'), s('moeda')) : '') + '<option value="__outra__">+ Outra moeda…</option>')
      + lista('fmt_num', 'Formato dos números', INTL.NUMS.find((x) => x[0] === o.num)[1], INTL.NUMS.map((x) => op(x[0], x[1], s('fmt_num'))).join('')) + '</div>'
      + '<h2 class="pm-t">Imposto e número fiscal</h2><div class="grid2">'
      + '<label>Nome do imposto sobre as vendas<input name="imposto_nome" maxlength="20" value="' + esc(s('imposto_nome')) + '" placeholder="' + esc(d.imposto || INTL.imposto()) + '"><small class="mut">Vazio: o nome habitual. As taxas indicam-se em <a href="#cfgiva">Custos e IVA</a>.</small></label>'
      + '<label>Nome do número fiscal<input name="fiscal_nome" maxlength="20" value="' + esc(s('fiscal_nome')) + '" placeholder="' + esc(d.fiscal || INTL.fiscal()) + '"><small class="mut">Vazio: o nome habitual no país.</small></label></div>'
      + '<h2 class="pm-t">Como fica</h2><div class="pm-como">' + exemplo(g) + '</div><ul class="mut pm-n">' + notas(g, antes) + '</ul>'
      + '<div class="row" style="margin-top:14px"><button type="submit" class="b p">Guardar</button><button type="button" class="b" data-act="pais-cancelar">Cancelar</button></div>';
  }
  RENDER.cfgpais = () => {
    const g = R || geral();
    return { t: 'País, hora e moeda', s: 'Para usar o AgroDR em qualquer país: estas opções valem para toda a unidade de exploração',
      h: (AGDR.linguaCartao ? AGDR.linguaCartao() : '') + '<form id="fpais" class="card">' + corpo(g, geral()) + '</form><p class="mut" style="font-size:13px">Os países, as moedas, os fusos horários e os formatos vêm do Unicode CLDR 49 e da base de dados de fusos horários da IANA. As áreas, os pesos e os volumes estão sempre em unidades métricas (ha, kg, L).</p>' };
  };
  const ler = (f) => { const g = { ...geral(), id: 'geral' }, c = f.elements.pais_c.value; g.pais_c = c; g.pais = INTL.nomePais(c, 'pt'); CAMPOS.forEach((k) => { const v = f.elements[k].value.trim(); if (v === '') delete g[k]; else g[k] = /^(fmt_hora|semana_ini)$/.test(k) ? Number(v) : v; }); return g; };
  AG.ON.change.push((e) => {
    const f = e.closest && e.closest('#fpais'); if (!f || e.name === 'limpar_iva') return false;
    if (e.name === 'moeda' && e.value === '__outra__') { // «criar novo»: moeda que não está na lista
      const l = e.closest('label'); if (!l.querySelector('.pm-nova')) l.insertAdjacentHTML('beforeend', '<span class="pm-nova"><input maxlength="3" placeholder="Código de 3 letras (ISO 4217), ex.: EUR" aria-label="Código da moeda"><button type="button" class="b s" data-act="pais-moeda">Usar</button></span>');
      l.querySelector('.pm-nova input').focus(); return true;
    }
    R = ler(f); if (R.moeda === '__outra__') delete R.moeda;
    const foco = e.name; f.innerHTML = corpo(R, geral()); const x = f.elements[foco]; if (x && x.focus) x.focus({ preventScroll: true }); return true;
  });
  AG.ACTS['pais-moeda'] = (b) => {
    const f = b.closest('form'), v = b.parentNode.querySelector('input').value.trim().toUpperCase();
    if (!/^[A-Z]{3}$/.test(v)) { AG.toast('Escreva o código da moeda com três letras, por exemplo EUR.'); return; }
    f.elements.moeda.value = ''; R = ler(f); R.moeda = v; f.innerHTML = corpo(R, geral());
  };
  AG.ACTS['pais-cancelar'] = () => { R = null; AG.render(); };
  AG.ON.submit.fpais = async (f) => {
    const g = ler(f); if (g.moeda === '__outra__') delete g.moeda;
    if (f.elements.limpar_iva && f.elements.limpar_iva.checked) Object.keys(C.IVA_PADRAO).forEach((k) => { delete g[k]; });
    R = null; await AG.gravar('cfg', g); AG.toast('País, hora e moeda guardados.'); AG.render();
  };
  window.addEventListener('hashchange', () => { if (location.hash !== '#cfgpais') R = null; });

  // ---------- língua do ecrã ----------
  AGDR.linguaCartao = () => (INTL.selLingua ? '<section class="card pm-lg"><h2>Língua</h2><div class="grid2"><label>Língua do AgroDR' + INTL.selLingua() + '<small class="mut">É só para si: cada pessoa da unidade escolhe a sua. Os registos ficam iguais para todos.</small></label></div></section>' : '');

  // ---------- o que muda com o país no resto do sistema ----------
  // o catálogo de fitofármacos do SIFITO só tem produtos autorizados em Portugal
  const podeVer = AGDR.podeVer; if (podeVer) AGDR.podeVer = (k, ...a) => !(k === 'sifito' && !INTL.eDe('PT')) && podeVer(k, ...a);
  // taxas propostas nos campos de imposto: as do país, ou as que a unidade indicou em «Custos e IVA»
  Object.defineProperty(AGDR, 'TAXAS_IVA', { configurable: true, get: () => INTL.taxas(geral()) });
  const taxas = () => { const d = document.getElementById('dl-taxas'); if (d) d.innerHTML = AGDR.TAXAS_IVA.map((x) => '<option value="' + x + '">').join(''); };
  let ultimo = INTL.atual().pais;
  INTL.aoMudar.push(() => { taxas(); const c = INTL.atual().pais; if (c !== ultimo) { ultimo = c; if (AG.sifPais) AG.sifPais(); } });
  taxas();
  document.head.insertAdjacentHTML('beforeend', '<style>.pm-lg{margin-bottom:14px}.pm-t{margin-top:20px!important}.pm-ex{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:10px}.pm-ex>div{border:1px solid var(--line,#e3e6e3);border-radius:10px;padding:8px 12px;min-width:0}.pm-ex small{display:block;font-size:12px}.pm-ex b{overflow-wrap:anywhere}.pm-n{margin:12px 0 0;padding-left:18px;font-size:13.5px}.pm-n li{margin:4px 0}.pm-n .chk{color:var(--ink,#444)}.pm-nova{display:flex;gap:6px;margin-top:6px}.pm-nova input{flex:1;min-width:0}#fpais label small{font-size:12px}</style>');
})();
