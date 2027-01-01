// AgroDR — filtros de pesquisa das listas (caderno de campo, vendas, custos, stock, documentos, recomendações, tarefas, anexos, subparcelas).
// Cada lista tem: texto livre, as datas (no topo) e filtros de escolha múltipla com o número de registos de cada opção:
// parcela, subparcela, zona homogénea, cultura, variedade, tipo de registo, operação, trabalhador, máquina ou alfaia, produto,
// substância ativa, estado, responsável, fornecedor ou cliente, categoria, exportável. Os filtros ficam guardados enquanto o separador está aberto.
(function (C) {
  const AG = window.AG;
  if (!AG || !C) return;
  const { L, esc, N } = AG;
  const F = (window.AGF = {});
  const norm = (s) => String(s == null ? '' : s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const EST = {};
  const ler = (ch) => {
    if (!EST[ch]) { let o = null; try { o = JSON.parse(sessionStorage.getItem('ag:f:' + ch)); } catch (e) {} EST[ch] = o && typeof o === 'object' ? { txt: o.txt || '', v: o.v || {}, aberto: !!o.aberto } : { txt: '', v: {}, aberto: false }; }
    return EST[ch];
  };
  const grava = (ch) => { try { sessionStorage.setItem('ag:f:' + ch, JSON.stringify(EST[ch])); } catch (e) {} };
  F.estado = ler;
  const indice = () => {
    const S = AG.S(), m = (k) => Object.fromEntries((S[k] || []).map((x) => [x.id, x]));
    return { sub: m('sub'), zona: m('zona'), zonas: S.zona || [], trab: m('trab'), maq: m('maq'), prod: m('prod'), ent: m('ent') };
  };
  // Registos ligados a subparcelas; uma subparcela liga-se a si própria (tem área e parcela).
  const subsDe = (o) => (Array.isArray(o.subs) ? o.subs : o.sub ? [o.sub] : o.area_ha !== undefined && 'parcela' in o ? [o.id] : []);
  const uniq = (xs) => [...new Set(xs.filter((x) => x != null && x !== ''))];
  const nomeDe = (map) => (v, ix) => ((ix[map] || {})[v] || {}).nome || v;
  // Dimensões: t = título, de(o, ix) = valores do registo, nome(v, ix) = texto da opção.
  F.DIM = {
    parcela: { t: 'Parcela', de: (o, ix) => uniq(subsDe(o).map((s) => (ix.sub[s] || {}).parcela)) },
    sub: { t: 'Subparcela', de: (o) => { const ss = subsDe(o); return ss.length ? ss : o.area_ha !== undefined ? [] : ['__sem']; }, nome: (v, ix) => (v === '__sem' ? 'Não alocado a subparcelas' : ((ix.sub[v] || {}).nome || 'Subparcela apagada')) },
    zona: { t: 'Zona homogénea', de: (o, ix) => { const ss = subsDe(o); return ix.zonas.filter((z) => (z.subs || []).some((s) => ss.includes(s))).map((z) => z.id); }, nome: nomeDe('zona') },
    cultura: { t: 'Cultura', de: (o, ix) => uniq(subsDe(o).map((s) => (ix.sub[s] || {}).cultura).concat(o.cultura ? [o.cultura] : [])) },
    variedade: { t: 'Variedade', de: (o, ix) => uniq(subsDe(o).map((s) => (ix.sub[s] || {}).variedade).concat(o.variedade ? [o.variedade] : [])) },
    tipo: { t: 'Tipo de registo', de: (o) => uniq([o.tipo]), nome: (v) => (C.TIPOS || {})[v] || v },
    operacao: { t: 'Operação', de: (o) => uniq([o.operacao]) },
    trab: { t: 'Trabalhador', de: (o) => uniq((o.trab || []).map((l) => l.t)), nome: nomeDe('trab') },
    maq: { t: 'Máquina ou alfaia', de: (o) => uniq((o.maq || []).map((l) => l.m)), nome: nomeDe('maq') },
    maquina: { t: 'Maquinaria', de: (o, ix) => uniq((o.maq || []).map((l) => l.m).filter((m) => /trator|veículo|veiculo|máquina|maquina|carrinha/i.test((ix.maq[m] || {}).tipo || ''))), nome: nomeDe('maq') },
    alfaia: { t: 'Alfaias', de: (o, ix) => uniq((o.maq || []).map((l) => l.m).filter((m) => !/trator|veículo|veiculo|máquina|maquina|carrinha/i.test((ix.maq[m] || {}).tipo || ''))), nome: nomeDe('maq') },
    origem: { t: 'Mostrar', de: (o) => (o.tipo ? [o.rec || o.rec_num ? 'Recomendações aplicadas' : 'Registos'] : []) },
    prod: { t: 'Produto', de: (o) => uniq((o.prods || []).map((l) => l.p).concat(o.prod ? [o.prod] : []).concat((o.linhas || []).map((l) => l.prod || l.produto))), nome: nomeDe('prod') },
    sa: { t: 'Substância ativa', de: (o, ix) => uniq((o.prods || []).concat(o.prod ? [{ p: o.prod }] : []).flatMap((l) => String((ix.prod[l.p] || {}).substancia || '').split(/[,;+]/).map((x) => x.trim()))) },
    tipoProd: { t: 'Tipo de produto', de: (o, ix) => uniq([(o.p || ix.prod[o.prod] || o).tipo]) },
    estado: { t: 'Estado', de: (o) => uniq([o.estado || (o.tipo ? 'Feito' : '')]) },
    resp: { t: 'Responsável', de: (o) => uniq([o.responsavel || o.resp]) },
    entidade: { t: 'Fornecedor ou cliente', de: (o) => uniq([o.fornecedor, o.cliente, o.entidade, o.prestador]) },
    funcao: { t: 'Função', de: (o) => uniq(window.AGDR && AGDR.funcoesDe ? AGDR.funcoesDe(o) : [o.tipo]) },
    cat: { t: 'Categoria', de: (o) => uniq([o.cat]) },
    fruta: { t: 'Fruta', de: (o) => uniq([o.fruta]) },
    pago: { t: 'Pagamento', de: (o) => (o.pago == null && o.valor == null ? [] : [o.pago === 'Sim' ? 'Pago' : o.pago === 'Não' ? 'Por pagar' : 'Sem indicação']) },
    exportavel: { t: 'Exportável', de: (o) => (o.exportavel == null ? [] : [o.exportavel === false || o.exportavel === 'Não' ? 'Não exportável' : 'Exportável']) },
    emb_modo: { t: 'Movimento', de: (o) => uniq([o.modo]), nome: (v) => ({ rec: 'Recebidas', fruta: 'Entregues com a fruta', vazias: 'Entregues sem venda', acerto: 'Acerto' })[v] || v },
    emb_tipo: { t: 'Embalagem', de: (o) => uniq([o.tipo]) },
    sec: { t: 'Secção', de: (o) => uniq([o.sec]) },
    formato: { t: 'Tipo de ficheiro', de: (o) => uniq([String(o.nome || o.tipo || '').split('.').pop().toUpperCase()].filter((x) => x && x.length <= 5)) },
  };
  // Procura de texto: junta os campos de texto e os nomes ligados (subparcelas, produtos, pessoas, máquinas).
  const texto = (o, ix) => norm([o.desc, o.operacao, o.notas, o.titulo, o.nome, o.fruta, o.lote, o.doc, o.codigo, o.cliente, o.fornecedor, o.entidade, o.nif, o.praga, o.cultura, o.variedade, o.parcela, o.cat, o.tipo && (C.TIPOS || {})[o.tipo],
    ...subsDe(o).map((s) => (ix.sub[s] || {}).nome), ...(o.prods || []).flatMap((l) => [(ix.prod[l.p] || {}).nome, (ix.prod[l.p] || {}).substancia]), o.prod && (ix.prod[o.prod] || {}).nome, ...(o.trab || []).map((l) => (ix.trab[l.t] || {}).nome), ...(o.maq || []).map((l) => (ix.maq[l.m] || {}).nome),
    ...(o.linhas || []).map((l) => l.produto || l.desc), C.embTxt(o.embs), o.empresa, o.p && o.p.nome, o.p && o.p.substancia].filter(Boolean).join(' · '));
  // Aplica o texto e os filtros escolhidos. extra(o) devolve texto adicional para procurar.
  F.aplicar = (ch, rows, dims, extra) => {
    const e = ler(ch), ix = indice(), q = norm(e.txt).trim();
    return rows.filter((o) => {
      if (q && !q.split(/\s+/).every((w) => (texto(o, ix) + ' ' + norm(extra ? extra(o) : '')).includes(w))) return false;
      return dims.every((k) => { const sel = e.v[k]; if (!sel || !sel.length || !F.DIM[k]) return true; const vs = F.DIM[k].de(o, ix).map(String); return sel.some((s) => vs.includes(String(s))); });
    });
  };
  F.ativos = (ch) => { const e = ler(ch); return (e.txt ? 1 : 0) + Object.values(e.v).filter((x) => x && x.length).length; };
  // Barra: procura, botão «Filtros» com contagem, painel com as opções (só as que existem na lista) e etiquetas dos filtros ativos.
  F.barra = (ch, rows, dims, o) => {
    o = o || {};
    const e = ler(ch), ix = indice(), n = F.ativos(ch);
    const ops = dims.map((k) => {
      const D = F.DIM[k]; if (!D) return '';
      const cont = {}; rows.forEach((r) => D.de(r, ix).forEach((v) => { cont[v] = (cont[v] || 0) + 1; }));
      (e.v[k] || []).forEach((v) => { if (!(v in cont)) cont[v] = 0; });
      const vs = Object.keys(cont); if (!vs.length || (vs.length === 1 && !(e.v[k] || []).length && !o.mostrarUnicos)) return '';
      const nm = (v) => (D.nome ? D.nome(v, ix) : v) || v;
      const sel = new Set((e.v[k] || []).map(String));
      return '<fieldset class="fgrp"><legend>' + esc(D.t) + (sel.size ? ' <span class="cnt">' + sel.size + '</span>' : '') + '</legend><div class="fops">' + vs.sort((a, b) => String(nm(a)).localeCompare(String(nm(b)), 'pt', { numeric: true })).map((v) => '<label><input type="checkbox" data-fch="' + esc(ch) + '" data-fk="' + k + '" value="' + esc(v) + '"' + (sel.has(String(v)) ? ' checked' : '') + '> <span>' + esc(nm(v)) + '</span> <small>' + cont[v] + '</small></label>').join('') + '</div></fieldset>';
    }).join('');
    const chips = dims.flatMap((k) => (e.v[k] || []).map((v) => { const D = F.DIM[k]; const nm = (D && D.nome ? D.nome(v, ix) : v) || v; return '<button class="chip on" data-act="f-tira" data-fch="' + esc(ch) + '" data-fk="' + k + '" data-v="' + esc(v) + '" title="Tirar este filtro">' + esc(D ? D.t : k) + ': ' + esc(nm) + ' ×</button>'; })).join('');
    return '<div class="fbar"><div class="row" style="gap:8px;align-items:center">' + (o.semTexto ? '' : '<input type="search" class="ftxt" data-fch="' + esc(ch) + '" placeholder="' + esc(o.ph || 'Procurar…') + '" value="' + esc(e.txt) + '" aria-label="Procurar">') + '<button class="b' + (e.aberto ? ' on' : '') + '" data-act="f-abrir" data-fch="' + esc(ch) + '" aria-expanded="' + (e.aberto ? 'true' : 'false') + '">Filtros' + (n ? ' (' + n + ')' : '') + '</button>' + (n ? '<button class="b" data-act="f-limpar" data-fch="' + esc(ch) + '">Limpar filtros</button>' : '') + (o.total != null ? '<span class="mut" style="font-size:13px">' + o.total + '</span>' : '') + '</div>'
      + (chips ? '<div class="chips" style="margin-top:8px">' + chips + '</div>' : '')
      + (e.aberto ? '<div class="fpainel">' + (ops || '<p class="mut">Não há opções para filtrar nesta lista.</p>') + '</div>' : '') + '</div>';
  };
  const ACTS = AG.ACTS;
  ACTS['f-abrir'] = (b) => { const e = ler(b.dataset.fch); e.aberto = !e.aberto; grava(b.dataset.fch); AG.render(); };
  ACTS['f-limpar'] = (b) => { const e = ler(b.dataset.fch); e.txt = ''; e.v = {}; grava(b.dataset.fch); AG.render(); };
  ACTS['f-tira'] = (b) => { const e = ler(b.dataset.fch); e.v[b.dataset.fk] = (e.v[b.dataset.fk] || []).filter((x) => String(x) !== b.dataset.v); grava(b.dataset.fch); AG.render(); };
  AG.ON.change.push((el) => {
    if (!el.dataset || !el.dataset.fch || !el.dataset.fk) return false;
    const e = ler(el.dataset.fch), k = el.dataset.fk, s = new Set((e.v[k] || []).map(String));
    if (el.checked) s.add(el.value); else s.delete(el.value);
    e.v[k] = [...s]; grava(el.dataset.fch); AG.render(); return true;
  });
  AG.ON.input.push((el) => {
    if (!el.classList || !el.classList.contains('ftxt')) return false;
    const ch = el.dataset.fch, e = ler(ch); e.txt = el.value; grava(ch);
    clearTimeout(F.t); F.t = setTimeout(() => { const pos = el.selectionStart; AG.render(); const n = document.querySelector('.ftxt[data-fch="' + ch + '"]'); if (n) { n.focus(); try { n.setSelectionRange(pos, pos); } catch (x) {} } }, 300);
    return true;
  });
})(typeof C !== 'undefined' ? C : null);
