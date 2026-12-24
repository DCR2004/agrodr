/* AgroDR — «Registar novo…» no fim das listas dos registos.
   Ao escolher, o registo que está a ser preenchido fica guardado à parte (tal como está, com tudo o que já foi escrito),
   o operador vai ao menu de gestão (máquinas e alfaias, trabalhadores, produtos, subparcelas, setores)
   e, quando grava o novo elemento, volta ao registo com ele já escolhido. «Voltar ao registo» regressa sem criar nada.
   Também aqui: ficha da máquina e da alfaia (como nos cadernos de campo de referência) e funções dos trabalhadores
   (quem tem a função «Técnico» aparece na lista de técnicos das recomendações). */
(() => {
  const AG = window.AG, AGDR = (window.AGDR = window.AGDR || {});
  if (!AG) return;
  const { esc, L, $, SCH } = AG;
  const nomeCmp = (a, b) => String(a.nome || '').localeCompare(String(b.nome || ''), 'pt');
  const vis = (o) => o && o.visivel !== 'Não' && o.ativo !== 'Não';

  // ---------- máquinas e alfaias ----------
  AGDR.TIPOS_MAQ = ['Trator', 'Adubadora automotriz', 'Atomizador', 'Bulldozer', 'Camião', 'Camião de água', 'Carrinha', 'Ceifeira debulhadora', 'Colhedora', 'Empilhadora', 'Enfardadeira', 'Ensiladora', 'Gadanheira', 'Máquina de plantação', 'Moedor', 'Pivô', 'Pré-podadora', 'Pulverizador automotriz', 'Retroescavadora', 'Roçadeira', 'Semeadora', 'Vindimadora', 'Veículo', 'Outro'];
  AGDR.TIPOS_ALF = ['Acondicionador', 'Capinadeira', 'Cavadeira', 'Charrua', 'Chísel', 'Destroçador', 'Distribuidor de adubo', 'Distribuidor de estrume', 'Escarificador', 'Fresa', 'Grade de discos', 'Pulverizador', 'Reboque', 'Semeador', 'Subsolador', 'Triturador', 'Vibrocultor', 'Alfaia', 'Outro'];
  const RX_ALF = /alfaia|pulverizador|atomizador|grade|fresa|charrua|escarificador|destroçador|triturador|semeador|distribuidor|reboque|capinadeira|cavadeira|chísel|subsolador|vibrocultor|acondicionador/i;
  AGDR.eAlfaia = (m) => !!m && (m.classe ? m.classe === 'Alfaia' : RX_ALF.test(m.tipo || '') && !/automotriz/i.test(m.tipo || '') && !/^atomizador$/i.test(m.tipo || ''));
  const classeDe = (o) => (o && o.classe) || (o && o.id ? (AGDR.eAlfaia(o) ? 'Alfaia' : 'Maquinaria') : 'Maquinaria');
  const FABRICANTES = ['Agria', 'Antonio Carraro', 'BCS', 'Case IH', 'CLAAS', 'Deutz-Fahr', 'Fendt', 'Fiat', 'Ford', 'Galucho', 'Goldoni', 'Hardi', 'Herculano', 'John Deere', 'Kubota', 'Kuhn', 'Lamborghini', 'Landini', 'Massey Ferguson', 'McCormick', 'New Holland', 'Pasquali', 'Same', 'Solano Horizonte', 'Valtra'];
  const tiposDe = (cl, v) => { const base = AGDR.listaValores ? AGDR.listaValores(cl === 'Alfaia' ? 'tipo_alfaia' : 'tipo_maquinaria', cl === 'Alfaia' ? AGDR.TIPOS_ALF : AGDR.TIPOS_MAQ) : []; return v && !base.includes(v) ? base.concat([v]) : base; };
  const tipoOpts = (cl, v) => '<option value=""></option>' + tiposDe(cl, v).map((x) => '<option' + (x === v ? ' selected' : '') + '>' + esc(x) + '</option>').join('') + '<option value="__novo__">+ Criar novo tipo…</option>';
  AG.ctlExtra = AG.ctlExtra || {};
  AG.ctlExtra.maqclasse = (k, lbl, v, o) => { const c = v || classeDe(o); return '<label><span class="lbl">' + esc(lbl) + '<span class="req"> *</span></span><span class="seg mq-cl">' + ['Maquinaria', 'Alfaia'].map((x) => '<button type="button" data-mqcl="' + x + '"' + (x === c ? ' class="on"' : '') + '>' + x + '</button>').join('') + '</span><input type="hidden" name="' + esc(k) + '" value="' + esc(c) + '"></label>'; };
  AG.ctlExtra.maqtipo = (k, lbl, v, o) => { const cl = classeDe(o); return '<label>' + esc(lbl) + '<select name="' + esc(k) + '" class="mq-tipo" data-lista="' + (cl === 'Alfaia' ? 'tipo_alfaia' : 'tipo_maquinaria') + '" data-lista-txt="Nome do novo tipo">' + tipoOpts(cl, v || '') + '</select></label>'; };
  AG.ctlExtra.maqamort = () => '<div class="full mut mq-am" style="font-size:13px"></div>';
  const fab = { l: 'fabricante', novo: '+ Criar novo fabricante…', txt: 'Nome do fabricante', get o() { return [...new Set(FABRICANTES.concat(L('maq').map((m) => m.fabricante).filter(Boolean)))].sort((a, b) => a.localeCompare(b, 'pt')); } };
  SCH.maq = { t: 'Máquina ou alfaia', f: [
    ['classe', 'Categoria', 'maqclasse'], ['nome', 'Nome', 'text', 1], ['tipo', 'Tipo', 'maqtipo'], ['codigo', 'Código interno'],
    ['fabricante', 'Fabricante', fab], ['modelo', 'Modelo'], ['ano', 'Ano', 'number'], ['data_aquisicao', 'Data de aquisição', 'date'], ['matricula', 'Matrícula'], ['n_serie', 'Número de série'],
    ['_mq1', 'Custos', 'tit'], ['custo_hora', 'Custo médio por hora sem IVA (€)', 'number'], ['alugado', 'Alugado', ['Não', 'Sim']], ['preco_aquisicao', 'Preço de aquisição sem IVA (€)', 'number'], ['iva', 'IVA (%)', 'number'],
    ['amortizacao', 'Considerar amortização', ['Não', 'Sim']], ['valor_residual', 'Valor residual de venda (€)', 'number'], ['vida_anos', 'Tempo de vida (anos)', 'number'], ['horas_ano', 'Horas de trabalho por ano (estimativa)', 'number'], ['_mqa', '', 'maqamort'],
    ['fornecedor', 'Fornecedor', { l: 'ent', func: 'Fornecedor', novo: '+ Criar nova entidade…' }],
    ['_mq2', 'Motor e combustível', 'tit'], ['combustivel', 'Tipo de combustível', ['Gasóleo agrícola', 'Gasóleo', 'Gasolina', 'Biodiesel', 'Gás', 'Elétrico']], ['preco_comb', 'Preço do combustível (€/L)', 'number'], ['consumo', 'Consumo médio (L/h)', 'number'], ['potencia_cv', 'Potência do motor (cv)', 'number'], ['tara', 'Tara (kg)', 'number'], ['peso_bruto', 'Peso bruto (kg)', 'number'],
    ['_mq3', 'Trabalho da alfaia', 'tit'], ['largura', 'Largura de trabalho (m)', 'number'], ['capacidade', 'Capacidade (L ou kg)', 'number'],
    ['_mq4', 'Inspeção e manutenção', 'tit'], ['inspecao_meses', 'Frequência de inspeção (meses)', 'number'], ['inspecao_validade', 'Validade da inspeção', 'date'], ['horas_base', 'Horas no contador ao registar', 'number'], ['manut_cada_h', 'Manutenção a cada (h)', 'number'], ['ultima_manut_h', 'Última manutenção às (h)', 'number'],
    ['_mq5', 'Outros dados', 'tit'], ['cor', 'Cor', 'color'], ['visivel', 'Visível', ['Sim', 'Não']], ['notas', 'Notas', 'textarea'],
  ] };
  const SO_MAQ = ['combustivel', 'preco_comb', 'consumo', 'potencia_cv', 'tara', 'peso_bruto', 'ano'], SO_ALF = ['largura', 'capacidade'];
  const N = AG.N;
  AGDR.amortHora = (m) => { const p = N(m.preco_aquisicao) - N(m.valor_residual), v = N(m.vida_anos), h = N(m.horas_ano); return m.amortizacao === 'Sim' && p > 0 && v > 0 && h > 0 ? p / (v * h) : 0; };
  function ajustarMaq(f) {
    if (!f || !f.querySelector('.mq-cl')) return;
    const cl = f.querySelector('[name="classe"]').value;
    const mostra = (n, s) => { const e = f.querySelector('[name="' + n + '"]'); const lb = e && e.closest('label'); if (lb) lb.hidden = !s; };
    SO_MAQ.forEach((n) => mostra(n, cl !== 'Alfaia')); SO_ALF.forEach((n) => mostra(n, cl === 'Alfaia'));
    f.querySelectorAll('h3.sec-t').forEach((h) => { const t = h.textContent; if (t === 'Motor e combustível') h.hidden = cl === 'Alfaia'; if (t === 'Trabalho da alfaia') h.hidden = cl !== 'Alfaia'; });
    const am = f.querySelector('.mq-am'); if (am) { const g = (n) => (f.querySelector('[name="' + n + '"]') || {}).value; const v = AGDR.amortHora({ amortizar: g('amortizacao'), preco_aquisicao: g('preco_aquisicao'), valor_residual: g('valor_residual'), vida_anos: g('vida_anos'), horas_ano: g('horas_ano') }); am.textContent = v ? 'Custo de amortização por hora: ' + AG.eur2(v) + ' (preço de aquisição menos o valor residual, a dividir pelos anos de vida e pelas horas por ano).' : ''; }
  }
  document.addEventListener('click', (e) => {
    const b = e.target.closest && e.target.closest('.mq-cl [data-mqcl]'); if (!b) return;
    const f = b.closest('form'), cl = b.dataset.mqcl;
    b.parentNode.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b));
    f.querySelector('[name="classe"]').value = cl;
    const s = f.querySelector('.mq-tipo'); if (s) { const v = s.value; s.dataset.lista = cl === 'Alfaia' ? 'tipo_alfaia' : 'tipo_maquinaria'; s.innerHTML = tipoOpts(cl, tiposDe(cl).includes(v) ? v : ''); }
    ajustarMaq(f); f.dispatchEvent(new Event('change', { bubbles: true }));
  });
  document.addEventListener('input', (e) => { const f = e.target.closest && e.target.closest('form'); if (f && f.querySelector('.mq-cl')) ajustarMaq(f); });
  document.addEventListener('change', (e) => { const f = e.target.closest && e.target.closest('form'); if (f && f.querySelector('.mq-cl')) ajustarMaq(f); });

  // ---------- funções dos trabalhadores ----------
  AGDR.FUNCOES_TRAB = ['Técnico', 'Encarregado', 'Tratorista', 'Aplicador de produtos fitofarmacêuticos', 'Trabalhador agrícola', 'Administrativo'];
  const funcoesT = (v) => String(v || '').split(/\s*[,;]\s*/).filter(Boolean);
  AGDR.eTecnico = (t) => funcoesT(t && t.funcao).some((x) => /^t[ée]cnic/i.test(x));
  AGDR.tecnicos = () => L('trab').filter((t) => vis(t) && AGDR.eTecnico(t)).sort(nomeCmp);
  AG.ctlExtra.funcoestrab = (k, lbl, v) => {
    const sel = funcoesT(v), base = AGDR.listaValores ? AGDR.listaValores('funcao_trab', AGDR.FUNCOES_TRAB) : AGDR.FUNCOES_TRAB;
    const xs = [...new Set(base.concat(sel))];
    return '<div class="full"><span class="lbl2">' + esc(lbl) + '</span><div class="chips trab-fz">' + xs.map((f) => '<label class="chip' + (sel.includes(f) ? ' on' : '') + '"><input type="checkbox" value="' + esc(f) + '"' + (sel.includes(f) ? ' checked' : '') + ' hidden>' + esc(f) + '</label>').join('')
      + '<span class="trab-fz-n"><input type="text" maxlength="60" placeholder="Outra função" aria-label="Outra função"><button type="button" class="b s" data-act="trab-fz-add">+ Criar função</button></span></div><input type="hidden" name="' + esc(k) + '" value="' + esc(sel.join(', ')) + '"><small class="mut">Quem tem a função «Técnico» aparece na lista de técnicos das recomendações.</small></div>';
  };
  const sincF = (c) => { c.querySelectorAll('label').forEach((l) => l.classList.toggle('on', l.querySelector('input').checked)); c.nextElementSibling.value = [...c.querySelectorAll('label input:checked')].map((i) => i.value).join(', '); };
  document.addEventListener('change', (e) => { const c = e.target.closest && e.target.closest('.trab-fz'); if (c && e.target.type === 'checkbox') sincF(c); });
  AG.ACTS['trab-fz-add'] = async (b) => {
    const c = b.closest('.trab-fz'), i = c.querySelector('.trab-fz-n input'), v = i.value.trim().replace(/\s+/g, ' ');
    if (!v) { i.focus(); return; }
    let lab = [...c.querySelectorAll('label')].find((l) => l.querySelector('input').value.toLowerCase() === v.toLowerCase());
    if (!lab) {
      const l = (AG.ST.data.cfg && AG.ST.data.cfg.get('listas')) || {};
      await AG.gravar('cfg', { ...l, id: 'listas', funcao_trab: [...new Set((l.funcao_trab || []).concat(v))] });
      c.querySelector('.trab-fz-n').insertAdjacentHTML('beforebegin', '<label class="chip"><input type="checkbox" value="' + esc(v) + '" hidden>' + esc(v) + '</label>');
      lab = c.querySelector('.trab-fz-n').previousElementSibling;
    }
    lab.querySelector('input').checked = true; sincF(c); i.value = '';
    lab.closest('form').dispatchEvent(new Event('change', { bubbles: true }));
  };
  SCH.trab.f = SCH.trab.f.map((x) => (x[0] === 'funcao' ? ['funcao', 'Funções (pode ter várias)', 'funcoestrab'] : x));
  // lista de técnicos da recomendação (o valor guardado continua a ser o nome, como nas recomendações antigas)
  AGDR.tecSelect = (v) => { const xs = AGDR.tecnicos().map((t) => t.nome); const ys = v && !xs.includes(v) ? xs.concat([v]) : xs; return '<select class="rec-tec" data-gerir="tec"><option value=""></option>' + ys.map((x) => '<option' + (x === v ? ' selected' : '') + '>' + esc(x) + '</option>').join('') + '<option value="__gerir__">+ Novo técnico…</option></select>'; };

  // ---------- «Registar novo…» ----------
  const KIND = {
    maq: { col: 'maq', txt: '+ Registar nova máquina…', rota: 'recursos', aba: 'equip', novo: () => ({ classe: 'Maquinaria', visivel: 'Sim' }), aceita: (o) => !AGDR.eAlfaia(o), quem: 'a máquina' },
    alf: { col: 'maq', txt: '+ Registar nova alfaia…', rota: 'recursos', aba: 'equip', novo: () => ({ classe: 'Alfaia', visivel: 'Sim' }), aceita: (o) => AGDR.eAlfaia(o), quem: 'a alfaia' },
    trab: { col: 'trab', txt: '+ Registar novo trabalhador…', rota: 'recursos', aba: 'trab', novo: () => ({ ativo: 'Sim' }), quem: 'o trabalhador' },
    tec: { col: 'trab', txt: '+ Novo técnico…', rota: 'recursos', aba: 'trab', semForm: true, aceita: (o) => AGDR.eTecnico(o), valor: (o) => o.nome, quem: 'o técnico' },
    prod: { col: 'prod', txt: '+ Registar novo produto…', rota: 'catalogos', quem: 'o produto' },
    sub: { col: 'sub', txt: '+ Registar nova subparcela', rota: 'exploracao', quem: 'a subparcela' },
    setor: { col: 'setor', txt: '+ Registar novo setor de rega', rota: 'cfgrega', quem: 'o setor' },
    embal: { col: 'embal', txt: '+ Registar novo tipo de embalagem…', rota: 'recursos', aba: 'colh', quem: 'o tipo de embalagem' },
  };
  AGDR.GERIR = KIND;
  let pend = null;
  const barra = (k) => {
    let b = document.getElementById('gerir-barra'); if (b) b.remove();
    if (!k) return;
    document.body.insertAdjacentHTML('beforeend', '<div id="gerir-barra" role="status"><span>' + (k.semForm ? 'Abra a ficha de um trabalhador e marque a função «Técnico», ou crie um novo técnico. Quando gravar, volta à recomendação com o técnico escolhido.' : 'O registo que estava a preencher ficou guardado à parte. Quando gravar ' + esc(k.quem) + ', volta ao registo com ' + esc(k.quem) + ' já escolhid' + (/^a /.test(k.quem) ? 'a' : 'o') + '.') + '</span>'
      + (k.semForm ? '<button type="button" class="b p s" data-act="gerir-novo">+ Novo técnico</button>' : '<button type="button" class="b s" data-act="gerir-novo">Abrir a ficha</button>') + '<button type="button" class="b s" data-act="gerir-voltar">Voltar ao registo</button></div>');
  };
  const abrirNovo = (k) => {
    if (k === KIND.tec) { AG.abrirForm('trab', { ativo: 'Sim', funcao: 'Técnico' }); return; }
    const x = AGDR.intercetar && AGDR.intercetar[k.col];
    if (!k.novo && x && x.novo) { x.novo({ dataset: { col: k.col } }); return; }
    AG.abrirForm(k.col, k.novo ? k.novo() : {});
  };
  function ir(kind, el) {
    const k = KIND[kind], d = $('#dlg'); if (!k || !d || !d.open || !el.closest('#dlg')) return;
    if (el.tagName === 'SELECT') { const v = el.dataset.prev; el.value = [...el.options].some((o) => o.value === v) ? v : ''; }
    const body = d.querySelector('.body');
    const frag = document.createDocumentFragment(); while (d.firstChild) frag.appendChild(d.firstChild);
    pend = { kind, k, el, frag, edit: AG.edit, sujo: d.dataset.sujo === '1', hash: location.hash || '#painel', scroll: body ? body.scrollTop : 0, novoId: null };
    delete d.dataset.sujo; d.close();
    if (k.aba && AG.ACTS['mo-aba']) AG.ACTS['mo-aba']({ dataset: { aba: k.aba } });
    if (location.hash !== '#' + k.rota) location.hash = k.rota; else AG.render();
    barra(k);
    if (!k.semForm) setTimeout(() => abrirNovo(k), 120);
  }
  AGDR.gerirIr = ir;
  async function voltar() {
    const p = pend; if (!p) return; pend = null; barra(null);
    const d = $('#dlg'); if (d.open) { delete d.dataset.sujo; d.close(); }
    if ((location.hash || '#painel') !== p.hash) { location.hash = p.hash; await new Promise((r) => setTimeout(r, 80)); }
    d.innerHTML = ''; d.appendChild(p.frag); if (AG.setEdit) AG.setEdit(p.edit);
    d.showModal(); if (p.sujo) d.dataset.sujo = '1';
    const body = d.querySelector('.body'); if (body) body.scrollTop = p.scroll;
    if (p.novoId) inserir(p, p.novoId);
    if (p.el && p.el.focus) p.el.focus();
  }
  AGDR.gerirVoltar = voltar;
  function inserir(p, id) {
    const k = p.k, o = AG.ST.data[k.col] && AG.ST.data[k.col].get(id), d = $('#dlg'); if (!o) return;
    if (k.col === 'prod' && AGDR.prodRefrescar) AGDR.prodRefrescar();
    d.querySelectorAll('select[data-gerir]').forEach((s) => {
      const kk = KIND[s.dataset.gerir]; if (!kk || kk.col !== k.col || (kk.aceita && !kk.aceita(o))) return;
      const v = kk.valor ? kk.valor(o) : id; if ([...s.options].some((x) => x.value === v)) return;
      const op = document.createElement('option'); op.value = v; op.textContent = o.nome || v; s.insertBefore(op, s.querySelector('option[value="__gerir__"]'));
    });
    d.querySelectorAll('[data-gerir-box]').forEach((b) => {
      const kk = KIND[b.dataset.gerirBox]; if (!kk || kk.col !== k.col || b.querySelector('input[value="' + CSS.escape(id) + '"]')) return;
      b.insertAdjacentHTML('beforeend', '<label><input type="checkbox" value="' + esc(id) + '" data-grupo="' + esc(o.grupo || '') + '">' + esc(o.nome || id) + (o.area_ha != null && k.col === 'sub' ? ' <span class="mut">' + AG.fmt3.format(N(o.area_ha)) + ' ha</span>' : '') + '</label>');
    });
    const el = p.el; if (!el) return;
    if (el.tagName === 'SELECT') { const v = k.valor ? k.valor(o) : id; if ([...el.options].some((x) => x.value === v)) { el.value = v; el.dataset.prev = v; el.dispatchEvent(new Event('change', { bubbles: true })); } }
    else if (el.dataset && el.dataset.gerirBox) { const i = el.querySelector('input[value="' + CSS.escape(id) + '"]'); if (i) { i.checked = true; i.dispatchEvent(new Event('change', { bubbles: true })); } }
    else if (el.tagName === 'INPUT') { el.value = (AGDR.prodTexto && k.col === 'prod' ? AGDR.prodTexto(id) : '') || o.nome || ''; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); }
    AG.toast('«' + (o.nome || '') + '» escolhid' + (/^a /.test(k.quem) ? 'a' : 'o') + ' no registo.');
  }
  AG.HOOK.gravou.push((col, id, apagado) => {
    const p = pend; if (!p || apagado || col !== p.k.col) return;
    const o = AG.ST.data[col] && AG.ST.data[col].get(id); if (!o || (p.k.aceita && !p.k.aceita(o))) return;
    p.novoId = id; setTimeout(() => { if (pend === p && !$('#dlg').open) voltar(); else if (pend === p) { const t = setInterval(() => { if (pend !== p) clearInterval(t); else if (!$('#dlg').open) { clearInterval(t); voltar(); } }, 200); } }, 150);
  });
  AG.ACTS['gerir-voltar'] = () => voltar();
  AG.ACTS['gerir-novo'] = () => { if (pend) abrirNovo(pend.k); };
  AG.ACTS.gerir = (b) => { const box = b._box || (b.previousElementSibling && b.previousElementSibling.querySelector && (b.previousElementSibling.matches('[data-gerir-box]') ? b.previousElementSibling : b.previousElementSibling.querySelector('[data-gerir-box]'))); if (box) ir(b.dataset.kind, box); };
  // marca as listas dos formulários abertos e acrescenta a opção no fim
  const REF = { trab: 'trab', prod: 'prod', maq: 'maq', setor: 'setor', embal: 'embal' };
  function marcar(root) {
    root.querySelectorAll('select.le-m:not([data-gerir])').forEach((s) => { s.dataset.gerir = 'maq'; });
    root.querySelectorAll('select.le-a:not([data-gerir])').forEach((s) => { s.dataset.gerir = 'alf'; });
    root.querySelectorAll('select.le-t:not([data-gerir])').forEach((s) => { s.dataset.gerir = 'trab'; });
    root.querySelectorAll('select[data-ref]:not([data-gerir])').forEach((s) => { if (REF[s.dataset.ref]) s.dataset.gerir = REF[s.dataset.ref]; });
    root.querySelectorAll('select[data-gerir]').forEach((s) => { if (!s.querySelector('option[value="__gerir__"]') && KIND[s.dataset.gerir]) { const o = document.createElement('option'); o.value = '__gerir__'; o.textContent = KIND[s.dataset.gerir].txt; s.appendChild(o); } });
    root.querySelectorAll('.lt-trab:not([data-gerir-box])').forEach((b) => { b.dataset.gerirBox = 'trab'; });
    root.querySelectorAll('#subsel:not([data-gerir-box]), .subsel[data-name="subs"]:not([data-gerir-box])').forEach((b) => { b.dataset.gerirBox = 'sub'; });
    root.querySelectorAll('.subsel[data-name="setores"]:not([data-gerir-box])').forEach((b) => { b.dataset.gerirBox = 'setor'; });
    root.querySelectorAll('[data-gerir-box]:not([data-gerir-bt])').forEach((b) => {
      const k = KIND[b.dataset.gerirBox]; if (!k) return; b.dataset.gerirBt = '1';
      const bt = document.createElement('button'); bt.type = 'button'; bt.className = 'b s gerir-bt'; bt.dataset.act = 'gerir'; bt.dataset.kind = b.dataset.gerirBox; bt.textContent = k.txt.replace(/…$/, ''); bt._box = b;
      const alvo = b.closest('.msel') || b; alvo.insertAdjacentElement('afterend', bt);
    });
    root.querySelectorAll('form').forEach((f) => { if (f.querySelector('.mq-cl') && !f.dataset.mqaj) { f.dataset.mqaj = '1'; ajustarMaq(f); } });
  }
  AGDR.gerirMarcar = marcar;
  let agendado = false;
  const obs = new MutationObserver(() => { if (agendado) return; agendado = true; queueMicrotask(() => { agendado = false; const d = $('#dlg'); if (d) marcar(d); }); });
  const ligar = () => { const d = $('#dlg'); if (d) { obs.observe(d, { childList: true, subtree: true }); marcar(d); } };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ligar); else ligar();
  document.addEventListener('focusin', (e) => { const s = e.target; if (s.tagName === 'SELECT' && s.dataset.gerir && s.value !== '__gerir__') s.dataset.prev = s.value; });
  document.addEventListener('mousedown', (e) => { const s = e.target.closest && e.target.closest('select[data-gerir]'); if (s && s.value !== '__gerir__') s.dataset.prev = s.value; }, true);
  document.addEventListener('change', (e) => {
    const s = e.target; if (s.tagName !== 'SELECT' || !s.dataset.gerir) return;
    if (s.value === '__gerir__') { e.stopImmediatePropagation(); ir(s.dataset.gerir, s); } else s.dataset.prev = s.value;
  }, true);
  const css = '#gerir-barra{position:fixed;left:50%;bottom:18px;transform:translateX(-50%);z-index:60;display:flex;gap:10px;align-items:center;flex-wrap:wrap;max-width:min(760px,calc(100% - 24px));background:var(--bg,#fff);border:1px solid var(--g,#2f8f5b);border-left:5px solid var(--g,#2f8f5b);border-radius:10px;box-shadow:0 8px 28px rgba(0,0,0,.18);padding:10px 14px;font-size:14px}#gerir-barra span{flex:1;min-width:220px}'
    + '.gerir-bt{margin-top:6px}.trab-fz label.chip{cursor:pointer}.trab-fz label.chip.on{background:var(--g3);border-color:var(--g);color:var(--g2);font-weight:600}.trab-fz-n{display:inline-flex;gap:6px;align-items:center}.trab-fz-n input{width:150px;min-height:32px}'
    + '.mq-cl{display:inline-flex}.mq-cl button{min-height:36px}';
  document.head.insertAdjacentHTML('beforeend', '<style>' + css + '</style>');
})();
