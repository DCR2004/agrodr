// AgroDR — formulários de parcela, subparcela e zona homogénea, como no registo de referência.
//  · Parcela: dados do parcelário (IFAP), tipo de solo em lista, freguesia e concelho, zona vulnerável.
//  · Subparcela: secções Geral, Cultura, Plantação e compasso, Solo e proteção, Produção e Outros;
//    um só campo «Cultura» com a lista de culturas do SIFITO (DGAV) e as variedades dessa cultura sugeridas:
//    as do Registo Nacional de Variedades de Fruteiras (DGAV, 2023) e as que já usa na sua unidade.
//  · Valores por omissão nos registos novos: visível, ar livre, sistema tradicional, plantas no total,
//    tipo de solo da parcela.
(function () {
  const AG = window.AG, AGDR = window.AGDR;
  if (!AG || !AGDR || !AG.SCH) return;
  const { L, esc, $, N } = AG;

  // Classes de textura do solo (triângulo textural do USDA, usado pela FAO) e substratos de cultura sem solo.
  const SOLOS = ['Arenoso', 'Areno-franco', 'Franco-arenoso', 'Franco', 'Franco-limoso', 'Limoso', 'Franco-argilo-arenoso', 'Franco-argiloso', 'Franco-argilo-limoso', 'Argilo-arenoso', 'Argilo-limoso', 'Argiloso', 'Muito argiloso', 'Turfa',
    'Substrato: fibra de coco', 'Substrato: fibra de coco com perlite', 'Substrato: casca de pinheiro', 'Substrato: lã de rocha', 'Substrato: perlite', 'Substrato: vermiculite', 'Substrato: argila expandida', 'Substrato: areia'];
  const SN = ['Sim', 'Não'], NS = ['Não', 'Sim'];
  const PROTECAO = ['Ar livre', 'Túnel', 'Estufa', 'Rede anti-granizo'];
  const SISTEMA = ['Tradicional', 'Intensivo', 'Superintensivo'];
  const CULTIVO = ['Permanente', 'Rotação', 'Consociação', 'Sucessão', 'Escalonamento', 'Culturas intercalares'];
  const CONDUCAO = ['Eixo', 'Palmeta', 'Sebe', 'Vaso', 'Outro'];
  // porta-enxertos mais usados em Portugal (pomóideas, prunóideas e vinha); a unidade junta os seus com «criar novo»
  const PORTA = ['Franco (pé franco)', 'Marmeleiro BA29', 'Marmeleiro EM-A (MA)', 'Marmeleiro Adams', 'Marmeleiro Sydo', 'OHxF 87', 'Farold 40', 'M9', 'M26', 'MM106', 'MM111', 'GF 677', 'Mirabolano 29C', 'Garnem', 'Colt', 'Gisela 5', 'Gisela 6', 'SO4', '1103 Paulsen', '110 Richter', '99 Richter', '140 Ruggeri', '161-49 Couderc', '196-17 Castel'];
  const COBERTURA = ['Solo desprotegido', 'Enrelvamento espontâneo', 'Enrelvamento semeado', 'Enrelvamento natural', 'Mulching inorgânico (plástico)', 'Mulching orgânico (palha)', 'Enrelvamento e mulching'];
  const MODO = ['Convencional', 'Produção integrada', 'Proteção integrada', 'Agricultura biológica', 'Agricultura biológica (em conversão)'];

  // Registo Nacional de Variedades de Fruteiras, DGAV, 2.ª edição 2023 (https://iniav.pt/images/Noticias/DGAV_RNVF_2023_2Edi.pdf).
  const RNVF = {
    Ameixeira: 'Caroço de Damasco; De Carne; Pêssego; São João; Rainha Cláudia UE11',
    Amendoeira: 'Boa Casta; Bonita; Bonita de São Brás; Coco; Duro Amarelo; Duro da Estrada; Ferragudo; Galamba; Lourencinha; Molar da Fuzeta; Molar Sales; Zé Dias',
    Castanheiro: 'Amarelal; Aveleira; Bária; Bebim; Benfeita; Boaventura; Colarinha; ColUTAD; Côta; Demanda; Do Tarde; Formosa; Judia; Lada; Lamela; Longal; Martaínha; Misericórdia; Moreira; Negral; Negrinha; Passã; Rebordã; Trigueira; Verdeal; Viana',
    Cerejeira: 'De Saco; Francesa Alenquer; Lisboeta; Maringa; Miúda; Preta Miúda; Távora',
    Figueira: 'Bebera Branca; Bêbera Preta; Belmandil; Burjassote Branco; Castelhana Branca; Côtea; Da Ponte de Quarteira; Euxária Branca; Euxária Preta; Figo Doce; Lampa Branca; Lampa Preta; Moscatel; Pingo de Mel; Princesa; Verdeal',
    Laranjeira: 'Dom João; De Amares; Do Tua; Prata; Sanguínea; Selecta',
    Macieira: 'Bravo de Esmolfe; Camoesa; Camoesa Rosa; Casa Nova; Malápio; Malápio da Serra; Pardo Lindo; Pêro Coimbra; Pêro Pipo; Porta da Loja; Riscadinha; Três ao Prato; Verdeal; Verde de Inverno',
    Marmeleiro: 'De Portugal; Gamboa',
    Morangueiro: 'UCD Moxie; UCD Royal Royce; UCD Valiant; UCD Victor; UCD Warrior',
    Nogueira: 'Rego',
    Oliveira: 'Blanqueta de Elvas; Bical de Castelo Branco; Carrasquenha de Elvas; Cobrançosa; Cordovil de Castelo Branco; Cordovil de Serpa; Cordovil de Trás-os-Montes; Galega; Galega Grada de Serpa; Madural; Maçanilha Algarvia; Negrinha de Freixo; Redondil; Santulhana; Verdeal Alentejana; Verdeal Transmontana',
    Pereira: 'Rocha; Água; Amêndoa; Amêndoa da Guia; Amorim; Bela Feia; Bojarda; Bonita; Carapinheira; Carapinheira Roxa; Codorno; Cristo; Dona Joaquina; Do Santo; Formosa; Marmela; Marquezinha; Melão; Pão; Pérola; Rabiça; São Bartolomeu; São Bento; Sete Cotovelos; Tenra de São Jorge; Torrão de Açúcar; Vindima',
    Ginjeira: 'Capuchos; Folha no Pé; Galega; Garrafal Negra; Da Madeira',
    Diospireiro: 'Coroa de Rei',
    Aveleira: 'Grada de Viseu',
  };
  const norm = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  let CULT = null;
  const carregarCult = () => (CULT ? Promise.resolve(CULT) : fetch('dados/sifito/culturas.json').then((r) => r.json()).then((d) => { CULT = (d && d.nomes) || []; return CULT; }).catch(() => []));
  carregarCult();
  const culturasSifito = () => { const dl = document.getElementById('sifito-culturas'); const xs = (CULT && CULT.length ? CULT : dl ? [...dl.options].map((o) => o.value) : []); return xs.filter((x) => x && !/[;]/.test(x) && x.length <= 60 && !/^(Desinfetante|Plantas ornamentais)/i.test(x)); };
  const variedadesDe = (cult) => {
    const k = norm(cult), out = new Set();
    Object.entries(RNVF).forEach(([c, v]) => { if (norm(c) === k || (k && k.startsWith(norm(c)))) v.split(';').forEach((x) => out.add(x.trim())); });
    L('sub').filter((s) => norm(s.cultura) === k || norm(s.cultura_sifito) === k).forEach((s) => String(s.variedade || '').split(/\s*[,;]\s*/).forEach((x) => { if (x) out.add(x); }));
    return [...out].sort((a, b) => a.localeCompare(b, 'pt'));
  };
  AGDR.variedadesDe = variedadesDe;

  // ---------- campos ----------
  AG.SCH.parc.f = [
    ['', 'Parcela', 'tit'],
    ['nome', 'Nome da parcela', 'text', 1], ['parcelario', 'N.º de parcelário (IFAP)'],
    ['area_ha', 'Área (ha)', 'number', 1], ['tipo_solo', 'Tipo de solo', { l: 'tipo_solo', o: SOLOS, novo: '+ Criar novo tipo de solo…' }],
    ['codigo', 'Código interno'], ['cor', 'Cor', 'color'],
    ['visivel', 'Visível', SN], ['arquivado', 'Arquivada', NS],
    ['freguesia', 'Freguesia'], ['concelho', 'Concelho'],
    ['', 'Dados do IFAP', 'tit'],
    ['iqfp', 'IQFP (índice de qualificação fisiográfica)', 'number'], ['seq_ifap', 'N.º de sequência (IFAP)'],
    ['zona_ifap', 'Zona homogénea (IFAP)'], ['zona_vuln', 'Em zona vulnerável aos nitratos', SN], ['zv_area', 'Área em zona vulnerável (ha)', 'number'],
    ['lat', 'Latitude', 'number'], ['lon', 'Longitude', 'number'],
    ['notas', 'Sobre a parcela', 'textarea'],
  ];
  AG.SCH.sub.f = [
    ['', 'Geral', 'tit'],
    ['nome', 'Nome da subparcela', 'text', 1], ['parcela', 'Parcela associada', { l: 'parc', novo: '+ Criar nova parcela…' }, 1], ['area_ha', 'Área plantada (ha)', 'number', 1],
    ['data_plant', 'Data de plantação / sementeira', 'date'], ['data_remocao', 'Data de remoção da subparcela', 'date'], ['ocupacao', 'N.º de ocupação do solo'],
    ['', 'Cultura', 'tit'],
    ['cultura', 'Cultura', 'list:dl-culturas', 1], ['variedade', 'Variedades', 'variedades'], ['oepp', 'Código OEPP da cultura', 'oepp'],
    ['porta_enxerto', 'Porta-enxerto', { l: 'porta_enxerto', o: PORTA, novo: '+ Criar novo porta-enxerto…' }], ['data_enxertia', 'Data de enxertia', 'date'], ['lote', 'Lote', { l: 'lote', novo: '+ Criar novo lote…' }], ['dias_colheita', 'Dias até à colheita', 'number'],
    ['', 'Plantação e compasso', 'tit'],
    ['dist_linha', 'Distância entre plantas na linha (m)', 'number'], ['entrelinha', 'Espaçamento da entrelinha (m)', 'number'], ['larg_planta', 'Largura da planta na linha (m)', 'number'],
    ['plantas', 'N.º de plantas', 'number'], ['plantas_un', 'Contagem das plantas', ['Total', 'Plantas/ha']], ['conducao', 'Sistema de condução', { l: 'conducao', o: CONDUCAO, novo: '+ Criar novo sistema…' }],
    ['n_linhas', 'N.º de linhas', 'number'], ['comp_linha', 'Comprimento médio da linha (m)', 'number'], ['prof_cm', 'Profundidade de plantação / sementeira (cm)', 'number'],
    ['', 'Solo, rega e proteção', 'tit'],
    ['tipo_solo', 'Tipo de solo', { l: 'tipo_solo', o: SOLOS, novo: '+ Criar novo tipo de solo…' }], ['cobertura', 'Cobertura do solo', { l: 'cobertura', o: COBERTURA, novo: '+ Criar nova cobertura…' }], ['rega', 'Tem sistema de rega', NS], ['setor', 'Setor de rega', 'ref:setor'],
    ['protecao', 'Tipo de proteção', PROTECAO], ['sistema', 'Tipo de sistema agrícola', SISTEMA], ['cultivo', 'Sistema de cultivo', CULTIVO],
    ['modo_producao', 'Modo de produção', MODO], ['kc', 'Kc em plena atividade (rega; vazio = FAO-56)', 'number'],
    ['', 'Produção', 'tit'],
    ['prev_colheita', 'Início previsto da colheita (vale para todos os anos)', 'date'], ['prev_kg_ha', 'Produção esperada (kg/ha)', 'number'], ['prev_preco', 'Preço previsto sem IVA (€/kg)', 'number'],
    ['', 'Outros', 'tit'],
    ['parcelario', 'N.º de parcelário (IFAP)'], ['codigo', 'Código interno'], ['cor', 'Cor', 'color'],
    ['viveiro', 'É um viveiro', NS], ['viveiro_origem', 'Plantas vindas do viveiro', 'viveiros'], ['arquivado', 'Arquivada', NS], ['notas', 'Notas', 'textarea'],
  ];
  if (AG.SCH.zona) AG.SCH.zona.f = [['nome', 'Nome', 'text', 1], ['codigo', 'Código interno'], ['subs', 'Subparcelas associadas', 'subs'], ['visivel', 'Visível', SN], ['cor', 'Cor', 'color'], ['notas', 'Notas', 'textarea']];

  // ---------- valores por omissão nos registos novos ----------
  const NOVO = {
    parc: () => ({ visivel: 'Sim', arquivado: 'Não', cor: '#f5b400', zv_area: 0 }),
    sub: () => ({ protecao: 'Ar livre', sistema: 'Tradicional', cultivo: 'Permanente', plantas_un: 'Total', modo_producao: 'Produção integrada', viveiro: 'Não', arquivado: 'Não', cor: '#37a864' }),
    zona: () => ({ visivel: 'Sim', cor: '#4f9fe8' }),
  };
  AGDR.intercetar = AGDR.intercetar || {};
  Object.keys(NOVO).forEach((col) => { const ant = AGDR.intercetar[col] || {}; AGDR.intercetar[col] = { ...ant, novo: ant.novo || (() => AG.abrirForm(col, NOVO[col]())) }; });

  // ---------- comportamento do formulário ----------
  function montar(fm) {
    if (!fm || fm.dataset.parcF) return; fm.dataset.parcF = '1';
    const cult = fm.querySelector('[name="cultura"]'), varBox = fm.querySelector('.var-box'), parc = fm.querySelector('[name="parcela"]');
    // listas: parcelas e culturas do SIFITO
    if (parc && !document.getElementById('dl-parcelas')) document.body.insertAdjacentHTML('beforeend', '<datalist id="dl-parcelas"></datalist>');
    const dlp = document.getElementById('dl-parcelas'); if (dlp) dlp.innerHTML = L('parc').map((p) => p.nome).filter(Boolean).sort((a, b) => a.localeCompare(b, 'pt')).map((n) => '<option value="' + esc(n) + '">').join('');
    if (cult) {
      let dlc = document.getElementById('dl-culturas'); if (!dlc) { document.body.insertAdjacentHTML('beforeend', '<datalist id="dl-culturas"></datalist>'); dlc = document.getElementById('dl-culturas'); }
      const usadas = L('sub').map((s) => s.cultura).filter(Boolean);
      const encher = () => { dlc.innerHTML = [...new Set([...culturasSifito(), ...usadas])].sort((a, b) => a.localeCompare(b, 'pt')).map((n) => '<option value="' + esc(n) + '">').join(''); };
      encher(); carregarCult().then(encher);
      cult.placeholder = 'Escolha da lista de culturas do SIFITO';
      cult.addEventListener('change', () => { if (varBox) desenharVar(varBox, cult.value); });
    }
    if (varBox) desenharVar(varBox, cult ? cult.value : '');
    // tipo de solo: o da parcela, num registo novo
    const solo = fm.querySelector('[name="tipo_solo"]');
    if (parc && solo) parc.addEventListener('change', () => { const p = L('parc').find((x) => norm(x.nome) === norm(parc.value)); if (p && p.tipo_solo && !solo.value) solo.value = p.tipo_solo; });
    // marcar obrigatórios como no resto do sistema
    fm.querySelectorAll('[required]').forEach((i) => { const lb = i.closest('label'); if (lb && !lb.querySelector('.req')) { const w = document.createTreeWalker(lb, NodeFilter.SHOW_TEXT, { acceptNode: (n) => (n.textContent.trim() ? 1 : 2) }); const t = w.nextNode(); if (t) { const s = document.createElement('span'); s.className = 'lbl'; s.textContent = t.textContent; s.appendChild(Object.assign(document.createElement('span'), { className: 'req', textContent: ' *' })); t.replaceWith(s); } } });
  }
  // variedades: etiquetas escolhidas + caixa com as sugestões da cultura
  function desenharVar(box, cultura) {
    const inp = box.querySelector('input[name="variedade"]');
    const sel = String(inp.value || '').split(/\s*[,;]\s*/).filter(Boolean);
    const sug = variedadesDe(cultura).filter((v) => !sel.includes(v));
    box.querySelector('.var-chips').innerHTML = sel.map((v, i) => '<span class="var-c">' + esc(v) + '<button type="button" data-var-rm="' + i + '" aria-label="Retirar ' + esc(v) + '">×</button></span>').join('') || '<span class="mut" style="font-size:13px">Nenhuma variedade escolhida.</span>';
    const dl = box.querySelector('datalist'); dl.innerHTML = sug.map((v) => '<option value="' + esc(v) + '">').join('');
    const q = box.querySelector('.var-q'); q.placeholder = cultura ? (sug.length ? 'Escolha (' + sug.length + ' variedades de ' + cultura + ') ou escreva uma nova e carregue em Enter' : 'Escreva a variedade nova e carregue em Enter') : 'Escolha primeiro a cultura';
  }
  document.addEventListener('click', (e) => {
    const b = e.target.closest && e.target.closest('[data-var-rm]'); if (!b) return;
    const box = b.closest('.var-box'), inp = box.querySelector('input[name="variedade"]');
    const xs = String(inp.value || '').split(/\s*[,;]\s*/).filter(Boolean); xs.splice(+b.dataset.varRm, 1); inp.value = xs.join(', ');
    const c = box.closest('form').querySelector('[name="cultura"]'); desenharVar(box, c ? c.value : '');
  });
  const juntarVar = (q) => {
    const box = q.closest('.var-box'), inp = box.querySelector('input[name="variedade"]'), v = q.value.trim(); if (!v) return;
    const xs = String(inp.value || '').split(/\s*[,;]\s*/).filter(Boolean); if (!xs.some((x) => norm(x) === norm(v))) xs.push(v); inp.value = xs.join(', '); q.value = '';
    const c = box.closest('form').querySelector('[name="cultura"]'); desenharVar(box, c ? c.value : '');
  };
  document.addEventListener('change', (e) => { if (e.target.classList && e.target.classList.contains('var-q')) juntarVar(e.target); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.classList && e.target.classList.contains('var-q')) { e.preventDefault(); juntarVar(e.target); } });

  // o tipo «variedades» do formulário genérico: caixa própria (o valor continua em «variedade», separado por vírgulas)
  AG.ctlExtra = AG.ctlExtra || {};
  // viveiro de onde vieram as plantas: subparcelas da unidade marcadas como viveiro (atuais ou já removidas)
  AG.ctlExtra.viveiros = (k, lbl, v, o) => { const xs = L('sub').filter((s) => s.viveiro === 'Sim' && s.id !== o.id).sort((a, b) => String(a.nome).localeCompare(String(b.nome), 'pt')); return '<label>' + esc(lbl) + '<select name="' + esc(k) + '"><option value="">' + (xs.length ? '' : 'Sem viveiros na unidade') + '</option>' + xs.map((s) => '<option value="' + esc(s.id) + '"' + (v === s.id ? ' selected' : '') + '>' + esc(s.nome) + (s.data_remocao || s.arquivado === 'Sim' ? ' (removido)' : '') + '</option>').join('') + '</select></label>'; };
  AG.ctlExtra.variedades = (k, lbl, v) => '<div class="full var-box"><span class="lbl2">' + esc(lbl) + '</span><div class="var-chips"></div><input class="var-q" list="dl-var" autocomplete="off" aria-label="Juntar variedade"><datalist id="dl-var"></datalist><input type="hidden" name="' + esc(k) + '" value="' + esc(v || '') + '"><span class="mut" style="font-size:12px">Lista do Registo Nacional de Variedades de Fruteiras (DGAV) e as variedades já usadas na unidade. Outras variedades registadas na União Europeia: <a href="https://ec.europa.eu/food/plant-variety-portal/" target="_blank" rel="noopener">Portal Europeu de Variedades Vegetais</a>.</span></div>';
  new MutationObserver(() => {
    const fm = document.getElementById('fgen'); if (!fm || fm.dataset.parcF) return;
    if (fm.querySelector('[name="cultura"]') || fm.querySelector('[name="tipo_solo"]')) montar(fm);
  }).observe(document.documentElement, { childList: true, subtree: true });

  // ---------- ao guardar ----------
  const base = AG.antesGravarGen;
  AG.antesGravarGen = (col, o) => {
    if (base) base(col, o);
    if (col !== 'sub') return;
    const nomes = culturasSifito();
    const c = nomes.find((n) => norm(n) === norm(o.cultura));
    if (c) { o.cultura = c; o.cultura_sifito = c; }
    if (o.data_plant) o.ano = Number(String(o.data_plant).slice(0, 4)) || o.ano;
    if (N(o.dist_linha) && N(o.entrelinha)) o.compasso = INTL.dec(N(o.entrelinha)) + ' x ' + INTL.dec(N(o.dist_linha));
  };
})();
