// AgroDR — formulário dos registos com separadores (e mais completo):
//  Registo · Produtos · Mão de obra · Equipamentos · Serviços · Parâmetros de operação ·
//  Planta · Pragas, doenças e auxiliares · Localização · Anexos — conforme o tipo de registo.
// Acrescenta o que o sistema anterior tem em cada separador: linhas de serviços (fornecedor, custo, IVA),
// parâmetros de operação, dados da planta (estado fenológico com índice, medidas, carências,
// produtividade e perdas), pragas/doenças/armadilhas/auxiliares por linha, georreferenciação,
// análises de solo, água, foliar, seiva e resíduos com todos os parâmetros, plano de fertilização
// com o balanço de N, P, K, Ca, Mg e S, calibração do pulverizador e do distribuidor de adubo,
// zonas homogéneas para escolher subparcelas e «Guardar e duplicar».
(function (C) {
  const AG = window.AG, AGDR = window.AGDR;
  if (!AG || !AGDR || !C) return;
  const { L, esc, $, N, toast } = AG;
  const I = (k, s) => (AGDR.ICON ? AGDR.ICON(k, s || 20) : '');
  const nf = (v, d) => (Number.isFinite(v) ? INTL.loc(v, 0, d == null ? 2 : d) : '');

  const ABAS = {
    observacao: ['registo', 'planta', 'pragas', 'mao', 'equip', 'local', 'anexos'],
    operacao: ['registo', 'produtos', 'mao', 'equip', 'serv', 'param', 'anexos'],
    tarefa: ['registo', 'produtos', 'mao', 'equip', 'serv', 'param', 'anexos'], // trabalho geral: como a operação cultural, mas a subparcela é opcional
    pulverizacao: ['registo', 'produtos', 'mao', 'equip', 'serv', 'anexos'],
    fertilizacao: ['registo', 'produtos', 'mao', 'equip', 'serv', 'anexos'],
    biologico: ['registo', 'produtos', 'mao', 'equip', 'serv', 'anexos'],
    plano_fert: ['registo', 'produtos', 'serv', 'anexos'],
    analise: ['registo', 'serv', 'local', 'anexos'],
    colheita: ['registo', 'param', 'mao', 'equip', 'serv', 'local', 'anexos'],
    rega: ['registo', 'produtos', 'mao', 'equip', 'serv', 'anexos'],
    tanque: ['registo', 'produtos', 'mao', 'anexos'],
    contador: ['registo', 'anexos'],
  };
  const NOME = { produtos: 'Produtos', mao: 'Mão de obra', equip: 'Equipamentos', serv: 'Serviços', param: 'Parâmetros de operação', planta: 'Planta', pragas: 'Pragas, doenças e auxiliares', local: 'Localização', anexos: 'Anexos' };
  const ICONE = { produtos: 'fertilizacao', mao: 'maodeobra', equip: 'operacao', serv: 'custos', param: 'definicoes', planta: 'parcela', pragas: 'fitossanidade', local: 'mapa', anexos: 'ficheiros' };

  // ---------- editor de linhas genérico (guarda em JSON num campo escondido) ----------
  function linhas(chave, cols, dados, rotuloAdd) {
    const rows = (Array.isArray(dados) && dados.length ? dados : []).map((d) => linha(cols, d)).join('');
    return '<div class="full le" data-le="' + chave + '"><div class="le-cab" style="grid-template-columns:' + cols.map((c) => c.w || '1fr').join(' ') + ' 34px">' + cols.map((c) => '<span>' + esc(c.l) + '</span>').join('') + '<span></span></div><div class="le-linhas" data-cols="' + esc(JSON.stringify(cols)) + '">' + rows + '</div>'
      + '<button type="button" class="b s" data-act="le-add" data-le="' + chave + '">+ ' + esc(rotuloAdd || 'Adicionar') + '</button><input type="hidden" name="' + chave + '_json" value="' + esc(JSON.stringify(dados || [])) + '"></div>';
  }
  function linha(cols, d) {
    d = d || {};
    return '<div class="le-l" style="grid-template-columns:' + cols.map((c) => c.w || '1fr').join(' ') + ' 34px">' + cols.map((c) => {
      const v = d[c.k] == null ? '' : d[c.k];
      const cel = (h) => '<span class="cel" data-l="' + esc(c.l) + '">' + h + '</span>'; // no telemóvel o nome do campo aparece por cima dele
      if (c.t === 'select') { const os = (c.o || []).slice(); if (c.lista === 'ent' && v && !os.some((o) => String(Array.isArray(o) ? o[0] : o) === String(v))) { const e = AG.ST.data.ent.get(v); if (e) os.push([e.id, e.nome]); } return cel('<select data-c="' + c.k + '" aria-label="' + esc(c.l) + '"' + (c.lista ? ' data-lista="' + esc(c.lista) + '"' + (c.func ? ' data-ent-func="' + esc(c.func) + '"' : '') : '') + '><option value=""></option>' + os.map((o) => { const [val, txt] = Array.isArray(o) ? o : [o, o]; return '<option value="' + esc(val) + '"' + (String(v) === String(val) ? ' selected' : '') + '>' + esc(txt) + '</option>'; }).join('') + (c.lista ? '<option value="__novo__">' + esc(c.novo || '+ Criar nova…') + '</option>' : '') + '</select>'); }
      return cel('<input data-c="' + c.k + '" aria-label="' + esc(c.l) + '"' + (c.t === 'number' ? ' type="number" step="any" inputmode="decimal"' : '') + (c.dl ? ' list="' + c.dl + '"' : '') + (c.ph ? ' placeholder="' + esc(c.ph) + '"' : '') + (c.ro ? ' readonly tabindex="-1" class="le-ro"' : '') + ' value="' + esc(v) + '">');
    }).join('') + '<button type="button" class="b s" data-act="le-rm" aria-label="Remover">×</button>' + nota(cols, d) + '</div>';
  }
  // o que a linha tem e não está nas colunas (hora, pausa, subparcelas próprias): mostra-se por baixo e volta a guardar-se
  function nota(cols, d) {
    const ex = Object.entries(d).filter(([k, v]) => !cols.some((c) => c.k === k) && v !== '' && v != null); if (!ex.length) return '';
    const p = [d.ini ? 'das ' + INTL.hora(d.ini) + (d.fim ? ' às ' + INTL.hora(d.fim) : '') : '', N(d.pausa) ? 'pausa de ' + INTL.dec(N(d.pausa)) + ' h' : '', (d.subs || []).length ? 'só em ' + d.subs.map((s) => (AG.ST.data.sub.get(s) || {}).nome || '?').join(', ') : ''].filter(Boolean);
    return '<span class="le-ex mut" style="grid-column:1/-1;font-size:13px' + (p.length ? '' : ';display:none') + '" data-ex="' + esc(JSON.stringify(Object.fromEntries(ex))) + '">' + esc(p.length ? 'Esta linha: ' + p.join(' · ') + '.' : '') + '</span>';
  }
  function guardarLE(le) {
    const cols = JSON.parse(le.querySelector('.le-linhas').dataset.cols);
    const dados = [...le.querySelectorAll('.le-l')].map((r) => { const o = {}; cols.forEach((c) => { const e = r.querySelector('[data-c="' + c.k + '"]'); const v = e ? e.value.trim() : ''; if (v !== '') o[c.k] = c.t === 'number' ? Number(v) : v; }); const ex = r.querySelector('.le-ex'); if (ex && Object.keys(o).length) try { Object.assign(o, { ...JSON.parse(ex.dataset.ex), ...o }); } catch (e) { /* sem extras */ } return o; }).filter((o) => Object.keys(o).length);
    // serviços pagos à hora (ex.: empresa de trabalho temporário): custo = n.º de trabalhadores × horas × €/hora
    if (le.dataset.le === 'serv') [...le.querySelectorAll('.le-l')].forEach((r, i) => { const d = dados[i]; const g = (k) => r.querySelector('[data-c="' + k + '"]'); if (!d || !N(d.preco_h) || !N(d.horas)) return; d.custo = Math.round((N(d.trab) || 1) * N(d.horas) * N(d.preco_h) * 100) / 100; const c = g('custo'); if (c) c.value = d.custo; });
    if (le.dataset.le === 'serv') [...le.querySelectorAll('.le-l')].forEach((r, i) => { const d = dados[i]; const e = r.querySelector('[data-c="custo_iva"]'); if (!d || !e) return; const tx = N(d.iva); if (N(d.custo) && !C.vazio(d.iva)) { d.custo_iva = Math.round(N(d.custo) * (1 + tx / 100) * 100) / 100; e.value = d.custo_iva; } else { delete d.custo_iva; e.value = ''; } });
    le.querySelector('input[type="hidden"]').value = JSON.stringify(dados);
    if (le.dataset.le === 'serv') somaServicos();
    contarAbas();
  }
  AG.ACTS['le-add'] = (b) => { const le = b.closest('.le'); const cols = JSON.parse(le.querySelector('.le-linhas').dataset.cols); le.querySelector('.le-linhas').insertAdjacentHTML('beforeend', linha(cols, {})); const ult = le.querySelector('.le-l:last-child [data-c]'); if (ult) ult.focus(); };
  AG.ACTS['le-rm'] = (b) => { const le = b.closest('.le'); b.closest('.le-l').remove(); guardarLE(le); disparar(); };
  const disparar = () => { const fm = $('#fatv'); if (fm) { const e = fm.querySelector('input, select'); if (e) e.dispatchEvent(new Event('input', { bubbles: true })); } };

  // ---------- serviços ----------
  function somaServicos() {
    const fm = $('#fatv'); if (!fm) return;
    const h = fm.querySelector('input[name="serv_json"]'), s = fm.querySelector('input[name="servico"]'); if (!h || !s) return;
    let xs = []; try { xs = JSON.parse(h.value || '[]'); } catch (e) {}
    if (xs.length) s.value = String(Math.round(xs.reduce((t, x) => t + N(x.custo), 0) * 100) / 100);
    const tot = document.getElementById('serv-tot'); const semT = xs.some((x) => N(x.custo) && C.vazio(x.iva)); if (tot) tot.innerHTML = xs.length ? '<b>Total com IVA: ' + (semT ? 'indique a taxa de IVA' : AG.eur2(xs.reduce((t, x) => t + N(x.custo) * (1 + N(x.iva) / 100), 0))) + '</b> · sem IVA: ' + AG.eur2(xs.reduce((t, x) => t + N(x.custo), 0)) : '';
  }
  function abaServicos(a) {
    // fornecedores: entidades da unidade com a função de prestador de serviços (ou empresa de trabalho temporário)
    const fz = (e) => (AGDR.funcoesDe ? AGDR.funcoesDe(e) : [e.tipo]);
    const prest = L('ent').filter((e) => fz(e).some((f) => /prestador|trabalho tempor/i.test(f || '')));
    const ents = (prest.length ? prest : L('ent')).sort((x, y) => String(x.nome).localeCompare(String(y.nome))).map((e) => [e.id, e.nome]);
    let xs = a.serv;
    if (!Array.isArray(xs) || !xs.length) xs = N(a.servico) ? [{ nome: 'Serviço', custo: N(a.servico) }] : [];
    const nomes = [...new Set(L('atv').flatMap((x) => (x.serv || []).map((s) => s.nome)).concat(['Trabalho temporário', 'Pulverização', 'Colheita', 'Poda', 'Transporte', 'Fertilização', 'Mobilização do solo', 'Análise laboratorial']).filter(Boolean))];
    return '<datalist id="dl-serv">' + nomes.map((n) => '<option value="' + esc(n) + '">').join('') + '</datalist>'
      + '<p class="full mut" style="margin:0;font-size:13px">Serviços contratados (prestadores). Para uma empresa de trabalho temporário, indique o n.º de trabalhadores desse dia, as horas de cada um e o preço por hora: o custo calcula-se automaticamente. O custo entra na rentabilidade das subparcelas escolhidas.</p>'
      + linhas('serv', [{ k: 'nome', l: 'Serviço', dl: 'dl-serv', w: '1.4fr' }, { k: 'ent', l: 'Fornecedor', t: 'select', o: ents, w: '1.4fr', lista: 'ent', func: 'Prestador de serviços', novo: '+ Criar nova entidade…' }, { k: 'trab', l: 'N.º trab.', t: 'number', w: '.6fr' }, { k: 'horas', l: 'Horas', t: 'number', w: '.6fr' }, { k: 'preco_h', l: '€/hora s/ IVA', t: 'number', w: '.7fr' }, { k: 'custo', l: 'Custo s/ IVA (€)', t: 'number', w: '.8fr' }, { k: 'iva', l: 'IVA %', t: 'number', w: '.5fr', ph: '%', dl: 'dl-taxas' }, { k: 'custo_iva', l: 'Custo c/ IVA (€)', t: 'number', w: '.8fr', ro: 1 }, { k: 'desc', l: 'Descrição', w: '1.2fr' }], xs, 'Serviço')
      + '<div class="full mut" id="serv-tot" style="font-size:13px"></div>';
  }

  // ---------- parâmetros de operação ----------
  function abaParam(a) {
    const nomes = [...new Set(L('atv').flatMap((x) => (x.param || []).map((p) => p.param)).concat(['Calibre', 'Categoria', 'Variedade', 'Profundidade', 'Distância entre plantas', 'N.º de plantas', 'Altura de corte']).filter(Boolean))];
    return '<datalist id="dl-param">' + nomes.map((n) => '<option value="' + esc(n) + '">').join('') + '</datalist><datalist id="dl-un">' + ['kg', 'L', 'un', 'm', 'cm', 'mm', 'h', '%', 'ha', 'plantas'].map((n) => '<option value="' + n + '">').join('') + '</datalist>'
      + linhas('param', [{ k: 'param', l: 'Parâmetro', dl: 'dl-param', w: '1.3fr' }, { k: 'qual', l: 'Qualificador', w: '1fr' }, { k: 'q', l: 'Quantidade', t: 'number', w: '.7fr' }, { k: 'un', l: 'Unidade', dl: 'dl-un', w: '.6fr' }, { k: 'notas', l: 'Notas', w: '1.3fr' }], a.param, 'Parâmetro');
  }

  // ---------- planta (observação) ----------
  const CARENCIAS = ['Azoto (N)', 'Fósforo (P)', 'Potássio (K)', 'Magnésio (Mg)', 'Enxofre (S)', 'Boro (B)', 'Ferro (Fe)', 'Zinco (Zn)', 'Cloreto (Cl)', 'Molibdénio (Mo)', 'Manganês (Mn)', 'Cobre (Cu)', 'Cálcio (Ca)', 'Sódio (Na)', 'Silício (Si)', 'Cobalto (Co)', 'Alumínio (Al)', 'Aminoácidos'];
  const CAUSAS = ['Animais', 'Calibre', 'Deslizamento de terra', 'Dilúvio', 'Escaldão', 'Geada', 'Granizo', 'Humidade', 'Incêndio', 'Nevão', 'Peso', 'Rajadas de vento', 'Seca', 'Tempestade', 'Tornado', 'Vaga de calor', 'Vandalismo', 'Pragas', 'Doenças'];
  const UNID = ['%', 'kg', 'g', 'kg/planta', 'un/planta', 'ton', 'un', 'un/ha'];
  const campo = (rot, nome, a, tipo, extra) => '<label>' + rot + '<input name="' + nome + '"' + (tipo === 'number' ? ' type="number" step="any" inputmode="decimal"' : tipo === 'date' ? ' type="date"' : '') + ' value="' + esc(a[nome] == null ? '' : a[nome]) + '"' + (extra || '') + '></label>';
  const escolha = (rot, nome, a, ops, lista, novo) => (lista && AGDR.optsLista
    ? '<label>' + rot + '<select name="' + nome + '" data-lista="' + lista + '" data-lista-txt="' + esc(novo || 'Novo valor') + '">' + AGDR.optsLista(lista, ops, a[nome], '+ ' + (novo || 'Criar novo') + '…') + '</select></label>'
    : '<label>' + rot + '<select name="' + nome + '"><option value=""></option>' + ops.map((o) => '<option' + (a[nome] === o ? ' selected' : '') + '>' + esc(o) + '</option>').join('') + (a[nome] && !ops.includes(a[nome]) ? '<option selected>' + esc(a[nome]) + '</option>' : '') + '</select></label>');
  function abaPlanta(a) {
    return '<div class="full aba-tit">Estado e medidas da planta</div>'
      + campo('Estado fenológico — índice (%)', 'estado_pct', a, 'number', ' min="0" max="100"') + campo('Data possível de colheita', 'data_colheita_prev', a, 'date')
      + campo('Tamanho da raiz (cm)', 'raiz_cm', a, 'number') + campo('Altura da planta (cm)', 'altura_cm', a, 'number') + campo('Largura da planta (cm)', 'largura_cm', a, 'number')
      + campo('Brix (º)', 'brix', a, 'number') + campo('Amido (índice)', 'amido', a) + campo('Dureza (kg/cm²)', 'dureza', a) + campo('Potencial hídrico (bar)', 'pot_hidrico', a, 'number')
      + escolha('Carência', 'carencia', a, CARENCIAS, 'carencia', 'Criar nova carência') + campo('Sintomatologia', 'sintomas', a)
      + '<div class="full aba-tit">Produtividade</div>' + linhas('produtividade', [{ k: 'tipo', l: 'Tipo (flor, fruto, vingamento…)', w: '1.6fr' }, { k: 'leitura', l: 'Leitura', t: 'number', w: '.7fr' }, { k: 'un', l: 'Unidade', t: 'select', o: UNID, w: '.8fr' }], a.produtividade, 'Leitura de produtividade')
      + '<div class="full aba-tit">Perdas e estragos</div>' + linhas('perdas', [{ k: 'tipo', l: 'O que se perdeu', w: '1.3fr' }, { k: 'leitura', l: 'Leitura', t: 'number', w: '.7fr' }, { k: 'un', l: 'Unidade', t: 'select', o: UNID, w: '.8fr' }, { k: 'causa', l: 'Causa', t: 'select', o: CAUSAS, w: '1fr' }], a.perdas, 'Perda');
  }
  // ---------- pragas, doenças, armadilhas e auxiliares ----------
  let INIM = null;
  function inimigos() {
    if (INIM) return INIM;
    INIM = [];
    { fetch('dados/sifito/inimigos.json').then((r) => (r.ok ? r.json() : [])).then((xs) => { INIM = xs || []; ['dl-inim', 'dl-inim2'].forEach((id) => { const dl = document.getElementById(id); if (dl) dl.innerHTML = INIM.map((n) => '<option value="' + esc(n) + '">').join(''); }); }, () => {}); }
    return INIM;
  }
  function abaPragas(a) {
    const nivel = ['0 – ausente', '1 – baixo', '2 – médio', '3 – alto (tratar)'];
    return '<datalist id="dl-inim">' + inimigos().map((n) => '<option value="' + esc(n) + '">').join('') + '</datalist>'
      + '<div class="full aba-tit">Pragas</div>' + linhas('pragas', [{ k: 'nome', l: 'Praga', dl: 'dl-inim', w: '1.5fr' }, { k: 'fase', l: 'Fase', t: 'select', o: ['Adulto', 'Lagarta', 'Larva', 'Ninfa', 'Ovo', 'Pupa'], w: '.8fr' }, { k: 'nivel', l: 'Nível', t: 'select', o: nivel, w: '.9fr' }, { k: 'risco', l: 'Estimativa de risco', w: '1.2fr' }], a.pragas, 'Praga')
      + '<div class="full aba-tit">Doenças</div>' + linhas('doencas', [{ k: 'nome', l: 'Doença', dl: 'dl-inim', w: '1.5fr' }, { k: 'fase', l: 'Fase', t: 'select', o: ['Infeção primária', 'Infeção secundária'], w: '.9fr' }, { k: 'nivel', l: 'Nível', t: 'select', o: nivel, w: '.9fr' }, { k: 'risco', l: 'Estimativa de risco', w: '1.1fr' }], a.doencas, 'Doença')
      + '<div class="full aba-tit">Armadilhas</div>' + linhas('armadilhas', [{ k: 'armadilha', l: 'Armadilha', w: '1.2fr' }, { k: 'tipo', l: 'Tipo', t: 'select', o: ['Leitura', 'Instalação', 'Remoção', 'Troca de placa/atrativo'], w: '1fr' }, { k: 'praga', l: 'Praga', dl: 'dl-inim', w: '1.2fr' }, { k: 'leitura', l: 'Capturas', t: 'number', w: '.6fr' }], a.armadilhas, 'Armadilha')
      + '<div class="full aba-tit">Auxiliares (inimigos naturais)</div>' + linhas('auxiliares', [{ k: 'nome', l: 'Auxiliar', w: '1.5fr' }, { k: 'leitura', l: 'Contagem', t: 'number', w: '.6fr' }, { k: 'notas', l: 'Notas', w: '1.2fr' }], a.auxiliares, 'Auxiliar');
  }
  // ---------- localização ----------
  // O registo fica associado à subparcela, à parcela ou à zona homogénea (o ponto é o centro do contorno desenhado),
  // ou a um ponto marcado no mapa / dado pelo GPS do telemóvel.
  const centro = (g) => { const r = AGDR.coords ? AGDR.coords(g) : null; const pts = r && (Array.isArray(r[0]) && Array.isArray(r[0][0]) ? r[0] : r); if (!pts || !pts.length) return null; const n = pts.length - (pts.length > 2 && pts[0][0] === pts[pts.length - 1][0] && pts[0][1] === pts[pts.length - 1][1] ? 1 : 0); let la = 0, lo = 0; for (let k = 0; k < n; k++) { la += +pts[k][0]; lo += +pts[k][1]; } return n ? [la / n, lo / n] : null; };
  AGDR.geoCentro = centro;
  const subsDoForm = (fm) => [...fm.querySelectorAll('#subsel input:checked')].map((e) => e.value).concat(fm.querySelector('#subsel') ? [] : ((AG.edit && AG.edit.subs) || []));
  function alvosGeo(fm) {
    const ss = [...new Set(subsDoForm(fm))].map((id) => AG.ST.data.sub.get(id)).filter(Boolean), out = [];
    ss.forEach((s) => out.push({ v: 'sub:' + s.id, t: 'Subparcela', nome: s.nome, geo: s.geo }));
    const ps = AG.L('parc'); const vistos = new Set();
    ss.forEach((s) => { const p = ps.find((x) => x.id === s.parcela || x.id === s.parc || (x.nome && x.nome === s.parcela)); if (p && !vistos.has(p.id)) { vistos.add(p.id); out.push({ v: 'parc:' + p.id, t: 'Parcela', nome: p.nome, geo: p.geo }); } });
    AG.L('zona').filter((z) => (z.subs || []).some((x) => ss.some((s) => s.id === x))).forEach((z) => { const g = z.geo || ((z.subs || []).map((x) => AG.ST.data.sub.get(x)).find((s) => s && s.geo) || {}).geo; out.push({ v: 'zona:' + z.id, t: 'Zona homogénea', nome: z.nome, geo: g, aprox: !z.geo }); });
    return out;
  }
  const optsGeo = (fm, v) => { const xs = alvosGeo(fm); return '<option value="ponto"' + (!v || v === 'ponto' ? ' selected' : '') + '>Ponto marcado no mapa ou pelo GPS</option>' + xs.map((x) => '<option value="' + esc(x.v) + '"' + (x.v === v ? ' selected' : '') + (centro(x.geo) ? '' : ' data-semgeo="1"') + '>' + esc(x.t + ': ' + x.nome) + (centro(x.geo) ? '' : ' (sem contorno no mapa)') + '</option>').join('') + (v && v !== 'ponto' && !xs.some((x) => x.v === v) ? '<option value="' + esc(v) + '" selected>' + esc(v) + '</option>' : ''); };
  function abaLocal(a) {
    return '<label class="full">Localização do registo<select name="geo_ref" id="geo-ref">' + '<option value="ponto">Ponto marcado no mapa ou pelo GPS</option>' + (a.geo_ref && a.geo_ref !== 'ponto' ? '<option value="' + esc(a.geo_ref) + '" selected>' + esc(a.geo_ref) + '</option>' : '') + '</select></label>'
      + '<div class="full mut" id="geo-ref-msg" style="font-size:13px;margin-top:-4px">Escolha a subparcela, a parcela ou a zona homogénea do registo: o ponto fica no centro do contorno desenhado em Parcelas.</div>'
      + campo('Latitude', 'geo_lat', a, 'number') + campo('Longitude', 'geo_lon', a, 'number')
      + '<div class="full row" style="gap:8px"><button type="button" class="b s" data-act="geo-aqui">' + I('mapa', 16) + ' Usar a localização atual</button><button type="button" class="b s" data-act="geo-limpar">Limpar</button><span class="mut" style="font-size:13px">ou toque no mapa</span></div><div class="full map" id="geo-mapa" style="height:280px"></div>';
  }
  let MAPA = null;
  function iniciarMapa() {
    const el = document.getElementById('geo-mapa'); const LF = window.L;
    const fm = $('#fatv'); if (!fm) return; const la = fm.querySelector('[name="geo_lat"]'), lo = fm.querySelector('[name="geo_lon"]'), sel = fm.querySelector('#geo-ref');
    // lista de subparcelas/parcelas/zonas do registo (muda com as subparcelas escolhidas)
    if (sel) { let v = sel.value; const xs = alvosGeo(fm); if ((!v || v === 'ponto') && !N(la.value) && !(AG.edit && AG.edit.geo_ref)) { const x = xs.find((y) => y.t === 'Subparcela' && centro(y.geo)) || xs.find((y) => centro(y.geo)); if (x) v = x.v; } sel.innerHTML = optsGeo(fm, v); if (v !== 'ponto' && !N(la.value)) { const x = xs.find((y) => y.v === v), c0 = x && centro(x.geo); if (c0) { la.value = Math.round(c0[0] * 1e6) / 1e6; lo.value = Math.round(c0[1] * 1e6) / 1e6; } } }
    if (!el || !LF || !LF.map) return;
    if (MAPA) { try { MAPA.remove(); } catch (e) {} MAPA = null; }
    const c = AG.cfg(), m = AG.meteo && AG.meteo();
    const p0 = N(la.value) && N(lo.value) ? [N(la.value), N(lo.value)] : [N(c.lat) || (m && N(m.lat)) || 39.4, N(c.lon) || (m && N(m.lon)) || -9.1];
    MAPA = LF.map(el).setView(p0, N(la.value) ? 17 : 14);
    LF.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(MAPA);
    // contornos das subparcelas, parcelas e zonas do registo; o escolhido fica realçado
    const camadas = {}; const grupo = LF.featureGroup().addTo(MAPA);
    alvosGeo(fm).forEach((x) => { const r = AGDR.coords && AGDR.coords(x.geo); if (!r) return; camadas[x.v] = LF.polygon(r, { color: x.t === 'Parcela' ? '#1f6f8b' : x.t === 'Zona homogénea' ? '#8a5cf6' : '#2f8f5b', weight: 2, dashArray: x.t === 'Subparcela' ? null : '5 4', fillOpacity: 0.08 }).addTo(grupo).bindTooltip(x.t + ': ' + x.nome); camadas[x.v].on('click', (ev) => { if (sel) { sel.value = x.v; sel.dispatchEvent(new Event('change', { bubbles: true })); } LF.DomEvent.stopPropagation(ev); }); });
    const realcar = () => Object.entries(camadas).forEach(([k, p]) => p.setStyle({ weight: sel && sel.value === k ? 4 : 2, fillOpacity: sel && sel.value === k ? 0.25 : 0.08 }));
    realcar();
    if (!N(la.value) && Object.keys(camadas).length) { try { MAPA.fitBounds(grupo.getBounds(), { padding: [20, 20] }); } catch (e) {} }
    let mk = N(la.value) ? LF.marker(p0).addTo(MAPA) : null;
    const por = (lat, lon) => { la.value = Math.round(lat * 1e6) / 1e6; lo.value = Math.round(lon * 1e6) / 1e6; if (mk) mk.setLatLng([lat, lon]); else mk = LF.marker([lat, lon]).addTo(MAPA); };
    MAPA.on('click', (ev) => { por(ev.latlng.lat, ev.latlng.lng); if (sel) { sel.value = 'ponto'; realcar(); } });
    AGDR.geoPor = (lat, lon, manter) => { por(lat, lon); MAPA.setView([lat, lon], 17); if (sel && !manter) { sel.value = 'ponto'; realcar(); } };
    AGDR.geoRealcar = realcar;
    setTimeout(() => MAPA && MAPA._mapPane && MAPA.invalidateSize(), 50);
  }
  // escolher a subparcela/parcela/zona: o ponto vai para o centro do contorno
  document.addEventListener('change', (e) => {
    if (!e.target || e.target.id !== 'geo-ref') return;
    const fm = e.target.closest('form'), v = e.target.value, x = alvosGeo(fm).find((y) => y.v === v), c0 = x && centro(x.geo), msg = $('#geo-ref-msg');
    if (v === 'ponto') { if (msg) msg.textContent = 'Toque no mapa ou use a localização atual para marcar o ponto.'; if (AGDR.geoRealcar) AGDR.geoRealcar(); return; }
    if (!c0) { if (msg) msg.textContent = 'Esta ' + (x ? x.t.toLowerCase() : 'área') + ' ainda não tem contorno desenhado: desenhe-o em Parcelas ou marque o ponto no mapa.'; return; }
    if (msg) msg.textContent = x.t + ' «' + x.nome + '»' + (x.aprox ? ' (centro de uma das suas subparcelas)' : '') + ': o ponto fica no centro do contorno.';
    if (AGDR.geoPor) AGDR.geoPor(c0[0], c0[1], true); else { fm.querySelector('[name="geo_lat"]').value = Math.round(c0[0] * 1e6) / 1e6; fm.querySelector('[name="geo_lon"]').value = Math.round(c0[1] * 1e6) / 1e6; }
    if (AGDR.geoRealcar) AGDR.geoRealcar();
  });
  AG.ACTS['geo-aqui'] = () => { if (!navigator.geolocation) { toast('Este dispositivo não dá a localização.'); return; } navigator.geolocation.getCurrentPosition((p) => { if (AGDR.geoPor) AGDR.geoPor(p.coords.latitude, p.coords.longitude); else { const fm = $('#fatv'); fm.querySelector('[name="geo_lat"]').value = p.coords.latitude.toFixed(6); fm.querySelector('[name="geo_lon"]').value = p.coords.longitude.toFixed(6); } toast('Localização com precisão de ' + Math.round(p.coords.accuracy) + ' m.'); }, () => toast('Não foi possível obter a localização (autorize-a no navegador).'), { enableHighAccuracy: true, timeout: 15000 }); };
  AG.ACTS['geo-limpar'] = () => { const fm = $('#fatv'); fm.querySelector('[name="geo_lat"]').value = ''; fm.querySelector('[name="geo_lon"]').value = ''; const sl = fm.querySelector('#geo-ref'); if (sl) sl.value = 'ponto'; iniciarMapa(); };

  // ---------- análises: todos os parâmetros por tipo) ----------
  const AN = {
    Solo: [['depth', 'Profundidade inicial (cm)'], ['sand', 'Areia (%)'], ['clay', 'Argila (%)'], ['slime', 'Limo (%)'], ['texture', 'Classe textural', 't'], ['ph_h2o', 'pH (H₂O)'], ['ph_cacl2', 'pH (CaCl₂)'], ['ph_kcl', 'pH (KCl)'], ['conductivity', 'Condutividade (mS/cm)'], ['organic_matter', 'Matéria orgânica (%)'], ['organic_carbon', 'Carbono orgânico (%)'], ['total_nitrogen', 'Azoto total (N) (mg/g)'], ['ext_phosphorus', 'Fósforo extraível (P₂O₅) (mg/kg)'], ['ext_potassium', 'Potássio extraível (K₂O) (mg/kg)'], ['ext_calcium', 'Cálcio extraível (Ca) (mg/kg)'], ['ext_magnesium', 'Magnésio extraível (Mg) (mg/kg)'], ['ext_sulfur', 'Enxofre extraível (S) (mg/kg)'], ['calcium_carbonate', 'Carbonato de cálcio (CaCO₃) (%)'], ['active_lime', 'Calcário ativo (%)'], ['ct_cation_exchange_capacity', 'CTC (cmol/kg)'], ['ct_calcium', 'Ca de troca (cmol/kg)'], ['ct_magnesium', 'Mg de troca (cmol/kg)'], ['ct_potassium', 'K de troca (cmol/kg)'], ['ct_sodium', 'Na de troca (cmol/kg)'], ['ct_sum_trade_ins', 'Soma das bases de troca (cmol/kg)'], ['ct_saturation_percentage', 'Percentagem de saturação (%)'], ['ct_exchangeable_acidity', 'Acidez de troca (cmol/kg)'], ['exchangeable_acidity_al', 'Alumínio (Al) (cmol/kg)'], ['exchangeable_acidity_h', 'Hidrogénio (H) (cmol/kg)'], ['gs_total', 'Grau de saturação total (%)'], ['ext_copper', 'Cobre extraível (Cu) (mg/kg)'], ['ext_iron', 'Ferro extraível (Fe) (mg/kg)'], ['ext_manganese', 'Manganês extraível (Mn) (mg/kg)'], ['ext_zinc', 'Zinco extraível (Zn) (mg/kg)'], ['ext_molybdenum', 'Molibdénio extraível (Mo) (mg/kg)'], ['ext_sodium', 'Sódio extraível (mg/kg)'], ['boron', 'Boro (B) (mg/kg)'], ['chlorides', 'Cloretos (Cl) (mg/kg)'], ['rel_ca_mg', 'Relação Ca/Mg'], ['rel_c_n', 'Relação C/N'], ['rel_k_mg', 'Relação K/Mg'], ['lime_need', 'Necessidade em cal (CaCO₃) (t/ha)'], ['density', 'Densidade (g/cm³)']],
    'Água': [['conductivity', 'Condutividade (mS/cm)'], ['ph', 'pH'], ['suspended_solids', 'Sólidos em suspensão (mg/L)'], ['chloride', 'Cloretos (Cl) (mg/L)'], ['sulphate', 'Sulfatos (SO₄) (mg/L)'], ['carbonate', 'Carbonatos (CO₃) (mg/L)'], ['bicarbonate', 'Bicarbonatos (HCO₃) (mg/L)'], ['nitrates', 'Nitratos (NO₃) (mg/L)'], ['nitrites', 'Nitritos (NO₂) (mg/L)'], ['phosphorus', 'Fosfatos (P₂O₅) (mg/L)'], ['fluoride', 'Fluoretos (F) (mg/L)'], ['calcium', 'Cálcio (Ca) (mg/L)'], ['magnesium', 'Magnésio (Mg) (mg/L)'], ['sodium', 'Sódio (Na) (mg/L)'], ['potassium', 'Potássio (K) (mg/L)'], ['ammonium', 'Amónio (NH₄) (mg/L)'], ['nitrogen_kjeldahl', 'Azoto Kjeldahl (mg/L)'], ['boron', 'Boro (B) (mg/L)'], ['iron', 'Ferro (Fe) (mg/L)'], ['manganese', 'Manganês (Mn) (mg/L)'], ['zinc', 'Zinco (Zn) (mg/L)'], ['copper', 'Cobre (Cu) (mg/L)'], ['sodium_adsorption_ratio', 'Razão de adsorção de sódio (SAR)'], ['adjusted_sodium_adsorption_ratio', 'SAR ajustado'], ['residual_sodium_carbonate', 'Carbonato de sódio residual (meq/L)'], ['hardness', 'Dureza (mg/L)'], ['langelier_index', 'Índice de Langelier'], ['salinity', 'Salinidade']],
    Foliar: [['nitrogen', 'Azoto (N) (%)'], ['phosphorus', 'Fósforo (P) (%)'], ['potassium', 'Potássio (K) (%)'], ['calcium', 'Cálcio (Ca) (%)'], ['magnesium', 'Magnésio (Mg) (%)'], ['sulfur', 'Enxofre (S) (%)'], ['sodium', 'Sódio (Na) (mg/kg)'], ['chlorides', 'Cloretos (Cl) (mg/kg)'], ['iron', 'Ferro (Fe) (mg/kg)'], ['manganese', 'Manganês (Mn) (mg/kg)'], ['zinc', 'Zinco (Zn) (mg/kg)'], ['copper', 'Cobre (Cu) (mg/kg)'], ['boron', 'Boro (B) (mg/kg)'], ['molybdenum', 'Molibdénio (Mo) (mg/kg)']],
    Seiva: [['nitrogen', 'Azoto (N)'], ['potassium', 'Potássio (K)'], ['calcium', 'Cálcio (Ca)'], ['magnesium', 'Magnésio (Mg)'], ['sodium', 'Sódio (Na)'], ['ce', 'Condutividade (mS/cm)'], ['ph', 'pH'], ['brix', 'Brix (º)']],
    'Resíduos fitossanitários': [],
    Fruto: [['brix', 'Brix (º)'], ['toughness', 'Dureza (kg/cm²)'], ['starch', 'Índice de amido'], ['acidity', 'Acidez (g/L)'], ['calibre', 'Calibre (mm)'], ['dry_matter', 'Matéria seca (%)']],
  };
  AGDR.AN = AN;
  function abaAnaliseCampos(a) {
    const tipo = a.tipo_analise || 'Solo', lista = AN[tipo] || [];
    const wc = (a.wc && typeof a.wc === 'object') ? a.wc : {};
    const val = (k) => (a['an_' + k] != null && a['an_' + k] !== '' ? a['an_' + k] : wc[k] != null ? wc[k] : '');
    let h = '<div class="full aba-tit" id="an-tit">Parâmetros da análise de ' + esc(tipo.toLowerCase()) + '</div>' + campo('Referência da amostra', 'an_ref', a) + campo('Data da análise', 'an_data', a, 'date');
    if (tipo === 'Resíduos fitossanitários') h += linhas('residuos', [{ k: 'sa', l: 'Substância ativa', w: '1.5fr' }, { k: 'valor', l: 'Resultado (mg/kg)', t: 'number', w: '.8fr' }, { k: 'lmr', l: 'LMR (mg/kg)', t: 'number', w: '.8fr' }], a.residuos, 'Substância');
    else h += lista.map(([k, rot, t]) => '<label>' + esc(rot) + '<input name="an_' + k + '"' + (t ? '' : ' type="number" step="any" inputmode="decimal"') + ' value="' + esc(val(k)) + '"></label>').join('');
    return '<div class="full an-campos" style="display:contents">' + h + '</div>';
  }
  AGDR.analiseResiduos = (fm, res) => { const box = fm.querySelector('.an-campos'); if (box) box.outerHTML = abaAnaliseCampos({ ...(AG.edit || {}), tipo_analise: 'Resíduos fitossanitários', residuos: res }); };
  // ---------- plano de fertilização (balanço de nutrientes) ----------
  const NUT = [['n', 'N'], ['p', 'P₂O₅'], ['k', 'K₂O'], ['ca', 'CaO'], ['mg', 'MgO'], ['s', 'SO₃']];
  const FORN = [['cons', 'Consumo estimado'], ['minmo', 'Mineralização da MO'], ['org', 'Correções orgânicas'], ['verde', 'Adubos verdes'], ['agua', 'Água de rega'], ['outros', 'Outros fornecimentos'], ['rec', 'Recomendado']];
  function abaPlano(a) {
    return '<div class="full aba-tit">Balanço de nutrientes (kg/ha)</div>' + campo('Produção esperada (t/ha)', 'pf_prod', a, 'number')
      + '<div class="full scroll"><table class="lp-t pf-t"><thead><tr><th></th>' + NUT.map(([, n]) => '<th>' + n + '</th>').join('') + '</tr></thead><tbody>'
      + FORN.map(([k, rot]) => '<tr><td><b>' + rot + '</b>' + (k === 'rec' ? '<br><span class="mut" style="font-size:11px">vazio = consumo − fornecimentos</span>' : '') + '</td>' + NUT.map(([n]) => (k === 'minmo' || k === 'org' || k === 'verde') && n !== 'n' ? '<td></td>' : '<td><input name="pf_' + n + '_' + k + '" type="number" step="any" inputmode="decimal" style="width:80px" value="' + esc(a['pf_' + n + '_' + k] == null ? '' : a['pf_' + n + '_' + k]) + '"></td>').join('') + '</tr>').join('')
      + '<tr class="pf-calc"><td><b>Recomendado (calculado)</b></td>' + NUT.map(([n]) => '<td class="n" data-pf-rec="' + n + '"></td>').join('') + '</tr><tr class="pf-calc"><td><b>Fornecido pelos produtos do plano</b></td>' + NUT.map(([n]) => '<td class="n" data-pf-apl="' + n + '"></td>').join('') + '</tr><tr class="pf-calc"><td><b>Diferença</b></td>' + NUT.map(([n]) => '<td class="n" data-pf-dif="' + n + '"></td>').join('') + '</tr>'
      + '</tbody></table></div>';
  }
  function calcPlano() {
    const fm = $('#fatv'); if (!fm || !fm.querySelector('.pf-t')) return;
    const v = (n, k) => N((fm.querySelector('[name="pf_' + n + '_' + k + '"]') || {}).value);
    const ix = C.index(AG.S()); const subs = [...fm.querySelectorAll('#subsel input:checked')].map((e) => e.value);
    const at = fm.querySelector('[name="area_trab"]'); const area = at && N(at.value) > 0 ? N(at.value) : C.areaSubs(subs, ix);
    const linhasP = [...fm.querySelectorAll('#lprods .lp')].map((r) => (AGDR.lerProd ? AGDR.lerProd(r) : null)).filter(Boolean);
    const campoP = { n: 'n', p: 'p2o5', k: 'k2o', ca: 'cao', mg: 'mgo', s: 'so3' };
    NUT.forEach(([n]) => {
      const rec = fm.querySelector('[name="pf_' + n + '_rec"]').value !== '' ? v(n, 'rec') : Math.max(0, v(n, 'cons') - ['minmo', 'org', 'verde', 'agua', 'outros'].reduce((t, k) => t + v(n, k), 0));
      const apl = area > 0 ? linhasP.reduce((t, l) => { const p = AG.ST.data.prod.get(l.p); return t + (p ? (N(l.q) * N(p[campoP[n]])) / 100 : 0); }, 0) / area : 0;
      const put = (sel, x) => { const td = fm.querySelector(sel); if (td) td.textContent = x || x === 0 ? nf(x, 1) : ''; };
      put('[data-pf-rec="' + n + '"]', rec || ''); put('[data-pf-apl="' + n + '"]', apl || ''); put('[data-pf-dif="' + n + '"]', rec || apl ? apl - rec : '');
    });
  }
  // ---------- calibração (pulverizador e distribuidor de adubo) ----------
  function abaCalib(a) {
    if (a.tipo === 'pulverizacao') return '<div class="full aba-tit">Calibração do pulverizador</div>'
      + campo('Capacidade do tanque (L)', 'cal_tanque', a, 'number') + campo('Pressão dos bicos (bar)', 'cal_pressao', a, 'number') + campo('N.º de bicos', 'cal_bicos', a, 'number') + campo('Débito médio por bico (L/min)', 'cal_debito', a, 'number')
      + campo('Largura de trabalho (m)', 'cal_largura', a, 'number') + campo('Distância percorrida no teste (m)', 'cal_dist', a, 'number') + campo('Tempo do teste (s)', 'cal_tempo', a, 'number') + campo('Velocidade (km/h)', 'cal_vel', a, 'number')
      + '<div class="full calc" id="cal-res"></div>';
    if (a.tipo === 'fertilizacao') return '<div class="full aba-tit">Calibração do distribuidor de adubo</div>'
      + campo('Dose recomendada (kg/ha)', 'cal_dose_rec', a, 'number') + campo('Adubo debitado em 30 s (kg, total)', 'cal_30s', a, 'number') + campo('Largura de trabalho (m)', 'cal_largura', a, 'number') + campo('Velocidade (km/h)', 'cal_vel', a, 'number')
      + '<div class="full calc" id="cal-res"></div>';
    return '';
  }
  function calcCalib() {
    const fm = $('#fatv'), box = document.getElementById('cal-res'); if (!fm || !box) return;
    const v = (n) => N((fm.querySelector('[name="' + n + '"]') || {}).value);
    let vel = v('cal_vel'); const velT = v('cal_dist') && v('cal_tempo') ? (v('cal_dist') / v('cal_tempo')) * 3.6 : 0;
    if (!vel && velT) vel = velT;
    if (fm.querySelector('[name="cal_bicos"]')) {
      const tot = v('cal_bicos') * v('cal_debito'), larg = v('cal_largura');
      const lha = tot && larg && vel ? (tot * 600) / (larg * vel) : 0;
      const calda = N((fm.querySelector('[name="calda"]') || {}).value), tanques = calda && v('cal_tanque') ? calda / v('cal_tanque') : 0;
      box.innerHTML = 'Débito total dos bicos: <b>' + nf(tot) + ' L/min</b>' + (velT ? ' · velocidade medida: <b>' + nf(velT, 1) + ' km/h</b>' : '') + (lha ? ' · volume de calda: <b>' + nf(lha, 0) + ' L/ha</b> <button type="button" class="b s" data-act="cal-usar" data-v="' + Math.round(lha) + '">Usar este volume de calda</button>' : ' · indique bicos, débito, largura e velocidade para calcular o volume de calda') + (tanques ? '<br>Calda total ' + nf(calda, 0) + ' L → <b>' + nf(Math.ceil(tanques * 10) / 10, 1) + ' tanques</b> (' + Math.ceil(tanques) + ' cargas)' : '');
    } else {
      const kgmin = v('cal_30s') * 2, larg = v('cal_largura');
      const kgha = kgmin && larg && vel ? (kgmin * 600) / (larg * vel) : 0, rec = v('cal_dose_rec');
      box.innerHTML = kgha ? 'O distribuidor está a aplicar <b>' + nf(kgha, 0) + ' kg/ha</b>' + (rec ? ' · recomendado ' + nf(rec, 0) + ' kg/ha → ' + (Math.abs(kgha - rec) / rec <= 0.05 ? '<b>certo</b>' : '<b>' + (kgha > rec ? 'reduzir' : 'aumentar') + ' ' + nf(Math.abs(kgha - rec) / rec * 100, 0) + ' %</b>') : '') : 'Indique o adubo debitado em 30 s, a largura e a velocidade.';
    }
  }
  AG.ACTS['cal-usar'] = (b) => { const fm = $('#fatv'); const ch = fm.querySelector('[name="calda_ha"]'); if (ch) { ch.value = b.dataset.v; ch.dispatchEvent(new Event('input', { bubbles: true })); toast('Volume de calda: ' + b.dataset.v + ' L/ha.'); } };

  // ---------- montar os separadores no formulário ----------
  function classe(el) {
    if (!el.querySelector) return 'registo';
    if (el.id === 'calcbox' || el.id === 'warnbox') return 'fixo';
    if (el.querySelector('#lprods')) return 'produtos';
    if (el.querySelector('#ltrab')) return 'mao';
    if (el.querySelector('#lmaq')) return 'equip';
    if (el.querySelector('input[name="servico"]')) return 'serv';
    if (/^\s*Anexos/.test(INTL.orig(el) || '') && el.classList.contains('full')) return 'anexos';
    if (el.querySelector('[name="estado"]')) return 'planta';
    if (el.querySelector('[name="praga"], [name="nivel"], [name="capturas"]')) return 'pragas';
    return 'registo';
  }
  function contarAbas() {
    const d = $('#dlg'); if (!d) return;
    const n = { produtos: d.querySelectorAll('#lprods .ln').length, mao: d.querySelectorAll('#ltrab .ln').length, equip: d.querySelectorAll('#lmaq .ln').length };
    ['serv', 'param', 'pragas', 'planta'].forEach((k) => { let t = 0; d.querySelectorAll('.aba-p[data-aba="' + k + '"] .le').forEach((le) => { t += le.querySelectorAll('.le-l').length; }); if (t) n[k] = t; });
    d.querySelectorAll('.abas [data-aba]').forEach((b) => { const c = b.querySelector('.aba-n'); const x = n[b.dataset.aba]; if (c) c.textContent = x ? x : ''; });
  }
  // ---------- leitura de contador: contador de rega, leitura e unidade, última leitura, leitura anterior e variação ----------
  const leiturasDe = (id, semId) => L('atv').filter((x) => x.tipo === 'contador' && x.contador_id === id && x.id !== semId && x.leitura !== '' && x.leitura != null).sort((x, y) => String(x.data + ' ' + (x.hora_ini || '')).localeCompare(String(y.data + ' ' + (y.hora_ini || ''))));
  const emM3 = (v, un) => (un === 'L' ? N(v) / 1000 : N(v));
  const deM3 = (v, un) => (un === 'L' ? v * 1000 : v);
  const nf1 = { format: (v) => INTL.loc(v, 0, 2) };
  const info = (t) => ' <span class="info" title="' + esc(t) + '" aria-label="' + esc(t) + '">i</span>';
  function montarContador(fm, reg, a) {
    if (!reg || reg.querySelector('.ct')) return;
    ['area_trab', 'data_fim', 'hora_fim', 'operacao', 'servico'].forEach((n) => { const e = reg.querySelector('[name="' + n + '"]'); const lb = e && e.closest('label'); if (lb) lb.hidden = true; });
    const ss = reg.querySelector('#subsel'); if (ss) { let b = ss; while (b.parentElement && b.parentElement !== reg) b = b.parentElement; b.hidden = true; }
    [...reg.querySelectorAll('.sep')].forEach((x, i) => { if (i < 2) x.hidden = true; });
    const hl = reg.querySelector('[name="hora_ini"]'); if (hl) { const t = [...hl.closest('label').childNodes].find((n) => n.nodeType === 3 && n.textContent.trim()); if (t) t.textContent = 'Hora'; }
    const cts = L('contador').filter((c) => c.visivel !== 'Não' || c.id === a.contador_id).sort((x, y) => String(x.nome).localeCompare(String(y.nome), 'pt', { numeric: true }));
    const un = a.leitura_un || ((cts.find((c) => c.id === a.contador_id) || {}).unidade) || 'm³';
    const bl = document.createElement('div'); bl.className = 'full ct';
    bl.innerHTML = '<label><span class="lbl">Contador de rega<span class="req"> *</span></span><select name="contador_id" required><option value=""></option>' + cts.map((c) => '<option value="' + esc(c.id) + '"' + (c.id === a.contador_id ? ' selected' : '') + '>' + esc(c.nome) + (c.codigo ? ' (' + esc(c.codigo) + ')' : '') + '</option>').join('') + '<option value="__novo">+ Adicionar novo contador</option></select></label>'
      + '<div class="ct-v"><span class="lbl2">Última leitura' + info('Última leitura registada para este contador') + '</span><b id="ct-ult">-</b></div>'
      + '<div class="ct-novo full" hidden><label>Nome do novo contador<input name="ct_nome" autocomplete="off"></label><label>Código do contador<input name="ct_codigo" autocomplete="off"></label><p class="mut full" style="margin:0;font-size:12.5px">O contador fica guardado em Definições › Rega, onde pode indicar os setores que mede.</p></div>'
      + '<div class="ct-dt"></div>'
      + '<label><span class="lbl">Leitura<span class="req"> *</span>' + info('Leitura do contador de rega') + '</span><div class="ct-l"><input name="leitura" type="number" step="any" min="0" inputmode="decimal" required value="' + esc(a.leitura == null ? '' : a.leitura) + '"><select name="leitura_un" aria-label="Unidade"><option' + (un === 'L' ? '' : ' selected') + '>m³</option><option' + (un === 'L' ? ' selected' : '') + '>L</option></select></div></label>'
      + '<div class="ct-v"><span class="lbl2">Leitura anterior' + info('Leitura anterior à data selecionada') + '</span><b id="ct-ant">-</b></div>'
      + '<div class="ct-v"><span class="lbl2">Variação' + info('Diferença entre a leitura atual e a anterior') + '</span><b id="ct-var">-</b><input type="hidden" name="variacao" value=""></div>';
    reg.insertBefore(bl, reg.firstChild);
    // data e hora da leitura ao lado do contador, como no registo de referência
    const dt = bl.querySelector('.ct-dt'); ['data', 'hora_ini'].forEach((n) => { const e = reg.querySelector('[name="' + n + '"]'); const lb = e && e.closest('label'); if (lb) dt.appendChild(lb); });
    reg.querySelectorAll('.dt-par,.dt-bl').forEach((w) => { if (![...w.children].some((c) => !c.hidden)) w.hidden = true; });
    { const e = dt.querySelector('[name="data"]'), lb = e && e.closest('label'); if (lb) { const w = document.createTreeWalker(lb, NodeFilter.SHOW_TEXT, { acceptNode: (n) => (n.textContent.trim() ? 1 : 2) }); const t = w.nextNode(); if (t) t.textContent = 'Data'; } }
    const calc = () => {
      const sel = fm.querySelector('[name="contador_id"]'), id = sel.value, u = fm.querySelector('[name="leitura_un"]').value;
      bl.querySelector('.ct-novo').hidden = id !== '__novo'; const nm = fm.querySelector('[name="ct_nome"]'); nm.required = id === '__novo';
      const xs = id && id !== '__novo' ? leiturasDe(id, a.id) : [];
      const d = fm.querySelector('[name="data"]').value, h = (fm.querySelector('[name="hora_ini"]') || {}).value || '';
      const chave = (x) => String(x.data) + ' ' + (x.hora_ini || '');
      const ult = xs[xs.length - 1], ant = xs.filter((x) => chave(x) <= d + ' ' + h).pop();
      const txt = (x) => (x ? nf1.format(N(x.leitura)) + ' ' + (x.leitura_un || 'm³') + ' · ' + INTL.data(String(x.data)) : '-');
      fm.querySelector('#ct-ult').textContent = txt(ult); fm.querySelector('#ct-ant').textContent = txt(ant);
      const lv = fm.querySelector('[name="leitura"]').value; let v = '';
      if (ant && lv !== '') v = Math.round(deM3(emM3(lv, u) - emM3(ant.leitura, ant.leitura_un || 'm³'), u) * 1000) / 1000;
      fm.querySelector('#ct-var').textContent = v === '' ? '-' : nf1.format(v) + ' ' + u; fm.querySelector('#ct-var').className = v !== '' && v < 0 ? 'neg' : '';
      fm.querySelector('[name="variacao"]').value = v;
      // subparcelas da leitura: as dos setores que o contador mede
      const ct = id && AG.ST.data.contador.get(id); if (ct && (ct.setores || []).length) { const subs = new Set(); ct.setores.forEach((sid) => { const st = AG.ST.data.setor.get(sid); (st && st.subs || []).forEach((x) => subs.add(x)); }); fm.querySelectorAll('#subsel input').forEach((i) => { i.checked = subs.has(i.value); }); }
    };
    fm.addEventListener('input', calc); fm.addEventListener('change', (e) => { if (e.target.name === 'contador_id' && e.target.value && e.target.value !== '__novo') { const ct = AG.ST.data.contador.get(e.target.value); if (ct && ct.unidade) fm.querySelector('[name="leitura_un"]').value = ct.unidade; } calc(); });
    // contador novo: é criado ao guardar a leitura
    fm.addEventListener('submit', () => {
      const sel = fm.querySelector('[name="contador_id"]'); if (sel.value !== '__novo') return;
      const nome = fm.querySelector('[name="ct_nome"]').value.trim(); if (!nome) return;
      const id = AG.uid(); AG.gravar('contador', { id, nome, codigo: fm.querySelector('[name="ct_codigo"]').value.trim(), unidade: fm.querySelector('[name="leitura_un"]').value, visivel: 'Sim', setores: [] });
      sel.insertAdjacentHTML('beforeend', '<option value="' + esc(id) + '">' + esc(nome) + '</option>'); sel.value = id;
      bl.querySelector('.ct-novo').remove();
    }, true);
    calc();
  }
  AGDR.depoisAtv = (d, a) => {
    const fm = d.querySelector('#fatv'), body = fm && fm.querySelector('.body'); if (!body) return;
    const T = a.tipo, abas = ABAS[T] || ['registo', 'anexos'];
    const paineis = {}; abas.forEach((k) => { const p = document.createElement('div'); p.className = 'aba-p'; p.dataset.aba = k; paineis[k] = p; });
    const fixos = [];
    [...body.children].forEach((el) => {
      let k = classe(el); if (k === 'fixo') { fixos.push(el); return; }
      if (!paineis[k]) { if ((k === 'mao' || k === 'equip') && !el.querySelector('.ln')) el.hidden = true; k = 'registo'; }
      paineis[k].appendChild(el);
    });
    // conteúdo novo de cada separador
    const add = (k, html) => { if (paineis[k] && html) paineis[k].insertAdjacentHTML('beforeend', html); };
    if (paineis.serv) {
      const lab = paineis.serv.querySelector('input[name="servico"]');
      if (lab) { lab.type = 'hidden'; const l = lab.closest('label'); if (l) { l.style.display = 'none'; } }
      add('serv', abaServicos(a));
    }
    add('param', paineis.param ? abaParam(a) : '');
    add('planta', paineis.planta ? abaPlanta(a) : '');
    add('pragas', paineis.pragas ? abaPragas(a) : '');
    add('local', paineis.local ? abaLocal(a) : '');
    if (T === 'analise') {
      const sel = paineis.registo.querySelector('select[name="tipo_analise"]');
      if (sel) { const v = a.tipo_analise || sel.value; sel.innerHTML = AGDR.optsLista ? AGDR.optsLista('tipo_analise', Object.keys(AN), v, '+ Criar novo tipo de análise…', false) : Object.keys(AN).map((k) => '<option' + (k === v ? ' selected' : '') + '>' + k + '</option>').join(''); }
      add('registo', (AGDR.analiseLerHTML ? AGDR.analiseLerHTML() : '') + abaAnaliseCampos(a));
    }
    if (T === 'plano_fert') add('registo', abaPlano(a));
    if (T === 'pulverizacao' || T === 'fertilizacao') add('equip', abaCalib(a));
    if (T === 'colheita') add('registo', escolha('Tipo de embalagem', 'emb_tipo', a, ['Caixa', 'Palote', 'Reboque', 'Saco', 'Granel'], 'emb_tipo', 'Criar novo tipo de embalagem') + escolha('Desperdício em', 'desperdicio_un', a, ['kg', '%']) + campo('Destino', 'destino', a) + campo('Dureza (kg/cm²)', 'dureza', a) + campo('Temperatura da fruta (°C)', 'temp_fruta', a, 'number') + escolha('Terminar as subparcelas (fim da cultura)', 'terminar_subs', a, ['Não', 'Sim']));
    if (T === 'colheita') {
      add('registo', campo('Peso por embalagem (kg)', 'peso_emb', a, 'number', ' placeholder="ex.: 20"'));
      // lote: escolher um lote já usado ou criar um novo com designação sugerida
      const lotes = [...new Set(L('atv').filter((x) => x.tipo === 'colheita' && x.lote).sort((x, y) => String(y.data).localeCompare(String(x.data))).map((x) => x.lote))];
      const li = paineis.registo.querySelector('input[name="lote"]');
      if (li) {
        li.setAttribute('list', 'dl-lotes'); li.placeholder = 'Usado ou novo';
        li.insertAdjacentHTML('afterend', '<datalist id="dl-lotes">' + lotes.map((n) => '<option value="' + esc(n) + '">').join('') + '</datalist><button type="button" class="b s" data-act="lote-novo" style="margin-top:4px;align-self:flex-start">+ Novo lote</button>');
      }
      const kg = paineis.registo.querySelector('input[name="kg"]');
      if (kg) kg.insertAdjacentHTML('afterend', '<button type="button" class="b s" data-act="kg-emb" title="Peso = embalagens × peso por embalagem" style="margin-top:4px;align-self:flex-start">↻ Calcular pelas embalagens</button>');
    }
    if (T === 'biologico' || T === 'operacao' || T === 'tarefa') add('registo', campo(T === 'biologico' ? 'Alvos (pragas a controlar)' : 'Motivo / finalidade', T === 'biologico' ? 'alvos' : 'motivo', a, '', T === 'biologico' ? ' list="dl-inim2"' : '') + (T === 'biologico' ? '<datalist id="dl-inim2">' + inimigos().map((n) => '<option value="' + esc(n) + '">').join('') + '</datalist>' : ''));
    // zonas homogéneas: escolher as subparcelas de uma zona com um toque
    const chips = body.querySelector('.chips') || paineis.registo.querySelector('.chips');
    if (chips && L('zona').length) chips.insertAdjacentHTML('afterbegin', L('zona').filter((z) => (z.subs || []).length && z.visivel !== 'Não').sort((x, y) => String(x.nome).localeCompare(String(y.nome))).map((z) => '<button type="button" class="chip chip-z" data-act="zona-sel" data-z="' + esc(z.id) + '" title="Zona homogénea">' + esc(z.nome) + '</button>').join(''));
    // barra de separadores
    const barra = document.createElement('div'); barra.className = 'abas'; barra.setAttribute('role', 'tablist');
    barra.innerHTML = abas.map((k) => '<button type="button" role="tab" data-act="aba" data-aba="' + k + '" class="' + (k === 'registo' ? 'on' : '') + '">' + I(k === 'registo' ? T : ICONE[k], 22) + '<span>' + esc(k === 'registo' ? C.TIPOS[T] : NOME[k]) + '</span><i class="aba-n"></i></button>').join('');
    body.innerHTML = ''; fm.insertBefore(barra, body);
    abas.forEach((k) => { paineis[k].hidden = k !== 'registo'; if (!paineis[k].children.length) paineis[k].insertAdjacentHTML('beforeend', '<p class="full mut">Nada a registar aqui.</p>'); body.appendChild(paineis[k]); });
    fixos.forEach((el) => body.appendChild(el));
    // «Guardar e duplicar»
    const foot = fm.querySelector('footer');
    if (foot && !foot.querySelector('[data-act="atv-guardar-dup"]')) { const s = foot.querySelector('button[type="submit"]'); if (s) s.insertAdjacentHTML('beforebegin', '<button type="button" class="b" data-act="atv-guardar-dup">Guardar e duplicar</button>'); }
    // Rodapé como nos registos: «Apagar» à esquerda, interruptor «Incluir no relatório», Cancelar, Guardar e duplicar, Guardar.
    if (foot && !foot.querySelector('.sw-exp')) {
      const selE = fm.querySelector('select[name="exportavel"]'); const on = !selE || selE.value !== 'Não';
      const del = foot.querySelector('[data-act="del-atv"]');
      const sw = '<label class="sw-exp" title="O registo entra nos relatórios e no caderno de campo"><input type="checkbox" id="sw-exp"' + (on ? ' checked' : '') + '><span class="sw"></span><span>Incluir no relatório</span></label>';
      if (del) del.insertAdjacentHTML('afterend', sw); else foot.insertAdjacentHTML('afterbegin', sw);
      if (selE) { const lb = selE.closest('label'); if (lb) lb.hidden = true; }
    }
    // Ordem dos campos como nos registos: subparcelas; área trabalhada e datas; operação e campos do tipo; recomendação e responsável; notas.
    ordenarRegisto(paineis.registo, T);
    const reqs = fm.querySelectorAll('[required]'); reqs.forEach((i) => { const lb = i.closest('label'); if (lb && !lb.querySelector('.req')) { const t = [...lb.childNodes].find((n) => n.nodeType === 3 && n.textContent.trim()); if (t) { const w = document.createElement('span'); w.className = 'lbl'; w.textContent = t.textContent; w.insertAdjacentHTML('beforeend', '<span class="req"> *</span>'); t.replaceWith(w); } } });
    if (!paineis.registo.querySelector('.req-nota')) paineis.registo.insertAdjacentHTML('beforeend', '<p class="full req-nota mut">Campos obrigatórios <span class="req">*</span></p>');
    const resp = fm.querySelector('input[name="responsavel"]');
    if (resp && !resp.getAttribute('list') && !resp.dataset.dl) { const nomes = [...new Set(L('trab').map((t) => t.nome).concat(L('atv').map((x) => x.responsavel)).filter(Boolean))].sort(); resp.setAttribute('list', 'dl-resp'); resp.insertAdjacentHTML('afterend', '<datalist id="dl-resp">' + nomes.map((n) => '<option value="' + esc(n) + '">').join('') + '</datalist>'); if (!resp.value && !a.id) { const p0 = AGDR.contaPerfil && AGDR.contaPerfil(); if (p0 && p0.nome) resp.value = [p0.nome, p0.apelido].filter(Boolean).join(' '); } }
    const at = fm.querySelector('input[name="area_trab"]'); if (at && !at.placeholder) at.placeholder = 'área das subparcelas';
    // área trabalhada: começa com a área das subparcelas escolhidas; em ha ou em % (10, 50, 100 %) dessa área
    if (at && !at.dataset.pct) {
      at.dataset.pct = '1';
      const baseA = () => { const ix = C.index(AG.S()); return C.areaSubs([...fm.querySelectorAll('#subsel input:checked')].map((e) => e.value), ix); };
      const r4 = (x) => Math.round(x * 10000) / 10000;
      at.insertAdjacentHTML('afterend', '<span class="at-pct"><span class="seg"><button type="button" data-un="ha" class="on">ha</button><button type="button" data-un="%">%</button></span><input type="number" class="at-p" min="0" max="100" step="any" aria-label="Percentagem da área das subparcelas" hidden><button type="button" class="chip" data-p="10">10 %</button><button type="button" class="chip" data-p="50">50 %</button><button type="button" class="chip" data-p="100">100 %</button></span>');
      const box = at.nextElementSibling, ip = box.querySelector('.at-p');
      let manual = !!(a.id && N(a.area_trab));
      const mostrar = () => {}; // o texto «x % de y ha» já aparece por baixo (lp-pct)
      const porPct = (p) => { const b = baseA(); at.value = b ? r4(b * p / 100) : ''; ip.value = p; manual = p !== 100; at.dispatchEvent(new Event('input', { bubbles: true })); mostrar(); };
      box.addEventListener('click', (e) => {
        const u = e.target.closest('[data-un]'); if (u) { box.querySelectorAll('[data-un]').forEach((x) => x.classList.toggle('on', x === u)); const pct = u.dataset.un === '%'; ip.hidden = !pct; at.hidden = pct; if (pct) { const b = baseA(); ip.value = b && N(at.value) ? Math.round(N(at.value) / b * 1000) / 10 : 100; ip.focus(); } return; }
        const c = e.target.closest('[data-p]'); if (c) porPct(N(c.dataset.p));
      });
      ip.addEventListener('input', () => { if (ip.value !== '') porPct(N(ip.value)); });
      at.addEventListener('input', (e) => { if (e.isTrusted) manual = true; mostrar(); });
      fm.addEventListener('change', (e) => { if (e.target.closest && e.target.closest('#subsel') && !manual) { const b = baseA(); at.value = b ? r4(b) : ''; at.dispatchEvent(new Event('input', { bubbles: true })); } if (e.target.closest && e.target.closest('#subsel')) mostrar(); });
      if (!a.id && !N(at.value)) { const b = baseA(); if (b) at.value = r4(b); }
      mostrar();
    }
    const tit = $('#dlgt'); if (tit && !/^Registo/.test(INTL.orig(tit))) tit.textContent = 'Registo - ' + (C.TIPOS[T] || INTL.orig(tit)) + (a.id ? ' (editar)' : '');
    if (T === 'contador') montarContador(fm, paineis.registo, a);
    fm.querySelectorAll('.le').forEach((le) => guardarLE(le));
    somaServicos(); contarAbas(); calcPlano(); calcCalib();
  };
  AG.ACTS.aba = (b) => {
    const d = b.closest('#dlg'); const k = b.dataset.aba;
    d.querySelectorAll('.abas [data-aba]').forEach((x) => x.classList.toggle('on', x === b));
    d.querySelectorAll('.aba-p').forEach((p) => { p.hidden = p.dataset.aba !== k; });
    if (k === 'local') iniciarMapa();
    const body = d.querySelector('#fatv .body'); if (body) body.scrollTop = 0;
  };
  AG.ACTS['kg-emb'] = (b) => {
    const f = b.closest('form'); const e = f.querySelector('[name="embalagens"]'), p = f.querySelector('[name="peso_emb"]'), k = f.querySelector('[name="kg"]');
    if (!e || !p || !k) return; if (!N(e.value) || !N(p.value)) { toast('Indique o número de embalagens e o peso por embalagem.'); return; }
    k.value = Math.round(N(e.value) * N(p.value) * 100) / 100; k.dispatchEvent(new Event('input', { bubbles: true }));
  };
  AG.ACTS['lote-novo'] = (b) => {
    const f = b.closest('form'); const li = f.querySelector('[name="lote"]'); if (!li) return;
    const fr = (f.querySelector('[name="fruta"]') || {}).value || 'Lote', d = (f.querySelector('[name="data"]') || {}).value || AG.hoje();
    const base = fr.trim() + '-' + String(d).slice(0, 4) + '-'; const usados = new Set(L('atv').map((x) => x.lote).filter(Boolean));
    let n = 1; while (usados.has(base + String(n).padStart(2, '0'))) n++;
    li.value = base + String(n).padStart(2, '0'); li.dispatchEvent(new Event('input', { bubbles: true })); li.focus();
  };
  AG.ACTS['zona-sel'] = (b) => {
    const z = AG.ST.data.zona && AG.ST.data.zona.get(b.dataset.z); if (!z) return;
    const fm = $('#fatv'); const ids = new Set(z.subs || []);
    fm.querySelectorAll('#subsel input').forEach((e) => { if (ids.has(e.value)) e.checked = true; });
    disparar(); toast('Subparcelas da zona «' + z.nome + '» escolhidas.');
  };
  let DUP = false;
  AG.ACTS['atv-guardar-dup'] = (b) => { DUP = true; const fm = b.closest('form'); if (fm.requestSubmit) fm.requestSubmit(); else fm.querySelector('button[type="submit"]').click(); setTimeout(() => { DUP = false; }, 3000); };
  AG.HOOK.gravou.push((col, id) => {
    if (col !== 'atv' || !DUP) return; DUP = false;
    const a = AG.ST.data.atv.get(id); if (!a) return;
    setTimeout(() => { AG.abrirAtv({ ...JSON.parse(JSON.stringify(a)), id: undefined, fonte: undefined, wc: undefined, wc_custos: undefined, regadr: undefined, rep_ok: undefined }); toast('Registo guardado. Esta é a cópia: mude o que for diferente e guarde.'); }, 150);
  });

  // linhas e cálculos acompanham o que se escreve
  AG.ON.input.push((e) => {
    const le = e.closest && e.closest('.le'); if (le) { guardarLE(le); return false; }
    if (e.closest && e.closest('#fatv')) {
      if (/^pf_/.test(e.name || '') || e.closest('#lprods')) setTimeout(calcPlano, 0);
      if (/^cal_|^calda/.test(e.name || '')) calcCalib();
    }
    return false;
  });
  AG.ON.change.push((e) => {
    const le = e.closest && e.closest('.le'); if (le) { guardarLE(le); return false; }
    if (e.name === 'tipo_analise' && e.closest('#fatv')) {
      const fm = e.closest('#fatv'), op = fm.querySelector('input[name="operacao"]'); if (op && typeof C !== 'undefined' && C.opAnalise) op.value = C.opAnalise(e.value);
      const box = fm.querySelector('.an-campos'); if (box) { const a = { ...(AG.edit || {}), tipo_analise: e.value }; box.outerHTML = abaAnaliseCampos(a); }
    }
    return false;
  });
  // antes de gravar: as linhas passam de JSON para listas; os campos vazios novos não se guardam
  const antes = AG.antesGravarAtv;
  AG.antesGravarAtv = async (o) => {
    Object.keys(o).forEach((k) => {
      if (k.endsWith('_json')) { let v = []; try { v = JSON.parse(o[k] || '[]'); } catch (e) {} delete o[k]; const nk = k.slice(0, -5); if (v.length || (o[nk] && o[nk].length)) o[nk] = v; }
      else if (/^(an_|pf_|cal_|geo_)/.test(k) && (o[k] === '' || o[k] == null)) delete o[k];
    });
    // o IVA de cada serviço é indicado por quem regista
    const vS = o.id && AG.ST.data.atv.get(o.id), semIva = (xs) => (Array.isArray(xs) ? xs : []).filter((x) => N(x.custo) && C.vazio(x.iva)).length;
    if (semIva(o.serv) > semIva(vS && vS.serv)) { AG.toast('Indique a taxa de IVA do serviço (0 se não tiver IVA).'); const t = document.querySelector('#fatv .abas [data-aba="serv"]'); if (t) t.click(); const x = [...document.querySelectorAll('#fatv .le[data-le="serv"] [data-c="iva"]')].find((i) => !i.value); if (x) x.focus(); const e = new Error('cancelado'); e.cancelado = true; throw e; }
    if (Array.isArray(o.serv) && o.serv.length) o.servico = Math.round(o.serv.reduce((t, x) => t + N(x.custo), 0) * 100) / 100;
    if (antes) await antes(o);
  };
  // lista de pragas e doenças do SIFITO para as linhas de pragas
  const ORDEM = {
    colheita: ['operacao', 'fruta', 'terminar_subs', '|', 'emb_tipo', 'embalagens', 'peso_emb', 'kg', '|', 'desperdicio', 'desperdicio_un', 'lote', 'destino', '|', 'dureza', 'brix', 'temp_fruta'],
    pulverizacao: ['operacao', 'alvo', '|', 'calda', 'calda_ha', '|', 'temp', 'hum', '|', 'vento', 'vento_txt', 'nebulosidade', '|', 'exc_destino', 'exc_q'],
    operacao: ['operacao', 'motivo'], tarefa: ['operacao', 'motivo'], observacao: ['operacao'], biologico: ['operacao', 'alvos'],
  };
  function ordenarRegisto(P, T) {
    if (!P || P.dataset.ordenado) return; P.dataset.ordenado = '1';
    const porNome = {}; [...P.children].forEach((c) => { if (c.tagName === 'LABEL') { const i = c.querySelector('[name]'); if (i && !porNome[i.name]) porNome[i.name] = c; } });
    const sep = () => Object.assign(document.createElement('div'), { className: 'full sep' });
    const tira = (n) => { const el = porNome[n]; delete porNome[n]; return el; };
    if (T === 'tanque' && porNome.operacao) porNome.operacao.classList.add('dois'); // nome comprido
    const blocos = [...P.children].filter((c) => c.tagName !== 'LABEL' && (c.querySelector && (c.querySelector('#subsel') || c.querySelector('.chips'))));
    const seq = [];
    blocos.forEach((b) => seq.push(b));
    seq.push(sep()); // início e fim, cada um com a sua hora, com atalhos e resumo (agrodr-quando.js)
    const bl = Object.assign(document.createElement('div'), { className: 'full dt-bl' });
    [['data', 'hora_ini', 'Data de início'], ['data_fim', 'hora_fim', 'Data de fim']].forEach(([d, h, rot]) => {
      const ld = tira(d), lh = tira(h); if (!ld) return;
      if (!lh) { seq.push(ld); return; }
      const w = Object.assign(document.createElement('div'), { className: 'dt-par' });
      const t = [...ld.childNodes].find((n) => n.nodeType === 3 && n.textContent.trim()); if (t && d === 'data') t.textContent = rot;
      const th = [...lh.childNodes].find((n) => n.nodeType === 3 && n.textContent.trim()); if (th) th.textContent = 'Hora';
      w.append(ld, lh); bl.appendChild(w);
    });
    if (bl.children.length) seq.push(bl);
    seq.push(sep()); { const el = tira('area_trab'); if (el) seq.push(el); }
    (ORDEM[T] || ['operacao']).forEach((n) => { if (n === '|') seq.push(sep()); else { const el = tira(n); if (el) seq.push(el); } });
    const fim = ['rec_num', 'responsavel', 'exportavel', 'notas'].map(tira).filter(Boolean);
    const resto = [...P.children].filter((c) => !seq.includes(c) && !fim.includes(c) && !blocos.includes(c));
    const frag = document.createDocumentFragment();
    seq.concat(resto.length ? [sep()].concat(resto) : []).concat([sep()], fim).forEach((el) => frag.appendChild(el));
    P.innerHTML = ''; P.appendChild(frag);
    P.querySelectorAll('.sep + .sep').forEach((x) => x.remove());
    if (AGDR.quando && T !== 'contador' && bl.isConnected) AGDR.quando(bl, T, !(AG.edit && AG.edit.id));
    const nt = P.querySelector('textarea[name="notas"]'); if (nt) { const lb = nt.closest('label'); if (lb) lb.classList.add('full'); }
  }
  // Fechar um registo com alterações por guardar pede confirmação.
  document.addEventListener('input', (ev) => { const d = ev.target.closest && ev.target.closest('#dlg'); if (d && ev.target.closest('form')) d.dataset.sujo = '1'; }, true);
  document.addEventListener('change', (ev) => { const d = ev.target.closest && ev.target.closest('#dlg'); if (d && ev.target.closest('form') && ev.target.id !== 'sw-exp') d.dataset.sujo = '1'; }, true);
  const confirmar = (titulo, texto) => new Promise((ok) => {
    const w = document.createElement('div'); w.className = 'conf-w'; w.innerHTML = '<div class="conf" role="alertdialog" aria-modal="true" aria-labelledby="conf-t"><div class="conf-i">!</div><h3 id="conf-t">' + esc(titulo) + '</h3><p>' + esc(texto) + '</p><div class="row" style="justify-content:center"><button type="button" class="b" data-r="0">Não</button><button type="button" class="b p" data-r="1">Sim</button></div></div>';
    (document.querySelector('#hist[open]') || document.querySelector('#dlg[open]') || [...document.querySelectorAll('dialog[open]')].pop() || document.body).appendChild(w); w.querySelector('[data-r="0"]').focus();
    w.addEventListener('click', (e) => { const b = e.target.closest('[data-r]'); if (!b) return; e.stopPropagation(); w.remove(); ok(b.dataset.r === '1'); });
  });
  AGDR.confirmar = confirmar;
  const fecharSeguro = async () => { const d = $('#dlg'); if (!d) return; if (d.dataset.sujo === '1' && d.querySelector('form') && !(await confirmar('Tem a certeza?', 'Todas as alterações não guardadas serão perdidas!'))) return; delete d.dataset.sujo; d.close(); };
  AG.ACTS.fechar = () => fecharSeguro();
  AG.ACTS['del-atv'] = async () => { const e = AG.edit; if (!e || !e.id) return; if (!(await confirmar('Apagar este registo?', 'O registo sai do caderno de campo e dos relatórios.'))) return; const d = $('#dlg'); delete d.dataset.sujo; d.close(); await AG.apagar('atv', e.id); AG.render(); };
  // clicar no fundo, fora da janela, é o mesmo que o ×: fecha, ou pergunta se houver alterações por guardar
  { let fundo = null; const naBorda = (d, e) => { const r = d.getBoundingClientRect(); return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom; };
    document.addEventListener('pointerdown', (e) => { const d = e.target; fundo = d && d.tagName === 'DIALOG' && /^(dlg|dlg-fh|dlg-wcx)$/.test(d.id) && naBorda(d, e) ? d : null; }, true);
    document.addEventListener('click', (e) => { const d = fundo; fundo = null; if (!d || e.target !== d || !d.open || !naBorda(d, e) || (AGDR.sobreFechou && AGDR.sobreFechou()) || document.querySelector('.conf-w')) return; if (d.id === 'dlg') fecharSeguro(); else d.close(); }); }
  // Esc: responde «Não» à pergunta aberta; com alterações por guardar, pergunta sempre (o navegador só deixa travar o Esc uma vez por cada toque)
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || e.defaultPrevented) return; const q = [...document.querySelectorAll('.conf-w [data-r="0"]')].pop(); if (q) { e.preventDefault(); q.click(); return; }
    const d = $('#dlg'), ab = [...document.querySelectorAll('dialog[open]')]; if (d && d.open && d.dataset.sujo === '1' && ab.length === 1) { e.preventDefault(); fecharSeguro(); }
  });
  document.addEventListener('cancel', (ev) => { const d = $('#dlg'); if (ev.target === d && d.dataset.sujo === '1' && !ev.defaultPrevented) { ev.preventDefault(); fecharSeguro(); } });
  new MutationObserver(() => { const d = $('#dlg'); if (d && !d.open) delete d.dataset.sujo; }).observe(document.getElementById('dlg') || document.body, { attributes: true, attributeFilter: ['open'] });
  AG.ON.change.push((e) => {
    if (e.id !== 'sw-exp') return false;
    const fm = e.closest('form'); let selE = fm && fm.querySelector('[name="exportavel"]');
    if (fm && !selE) { fm.querySelector('.body').insertAdjacentHTML('beforeend', '<input type="hidden" name="exportavel">'); selE = fm.querySelector('[name="exportavel"]'); }
    if (selE) selE.value = e.checked ? 'Sim' : 'Não';
    return true;
  });
  AGDR.form = { AN, ABAS };
})(typeof C !== 'undefined' ? C : null);
