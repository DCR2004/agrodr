// AgroDR · histórico de alterações: quem criou, alterou ou apagou cada registo, quando, e o valor antes e depois.
//  · no fim de cada registo aberto, «Histórico de alterações»; em Definições, o histórico de toda a unidade;
//  · uma alteração pode desfazer-se e um registo apagado pode voltar;
//  · quem guarda é o servidor (db/2026-12-30-historico-e-avisos.sql), com as permissões de cada pessoa; na demonstração fica só nesta visita.
(function (C) {
  'use strict';
  const AG = window.AG, AGDR = window.AGDR; if (!AG || !AGDR || !C) return;
  const { S, esc, ST, toast, RENDER } = AG, dt = (s) => INTL.data(String(s).slice(0, 10));
  const TEC = new Set(['id', 'atualizado', 'por', 'criado', 'criado_por', 'fonte', 'rep_ok', 'wc', 'fit', 'geo', 'iva_reg']); // dados que não se mostram pelo nome
  const NOME = { sub: 'Subparcela', parc: 'Parcela', zona: 'Zona homogénea', prod: 'Produto', compra: 'Compra', venda: 'Venda', receita: 'Outra receita', custo: 'Custo', inv: 'Investimento', trab: 'Trabalhador', maq: 'Máquina ou alfaia', ent: 'Entidade', setor: 'Setor de rega', contador: 'Contador de rega', tarefa: 'Tarefa', doc: 'Documento', rec: 'Recomendação', anexo: 'Anexo', ordem: 'Ordem de trabalho', presenca: 'Presença', oper: 'Operação', justif: 'Justificação', valdia: 'Valor por dia', embal: 'Tipo de embalagem', regra: 'Alerta', acerto: 'Acerto de colheita', fixo: 'Custo que se repete', orcam: 'Orçamento do ano', entrega: 'Entrega de embalagens vazias', lcompra: 'Item da lista de compras', cfg: 'Definições' };
  const ROT = {
    data: 'Data', data_fim: 'Data de fim', hora_ini: 'Hora de início', hora_fim: 'Hora de fim', tipo: 'Tipo', operacao: 'Operação', subs: 'Subparcelas', prods: 'Produtos', trab: 'Mão de obra', maq: 'Equipamentos', serv: 'Serviços', servico: 'Serviço contratado (€)', notas: 'Notas', kg: 'Quilos', fruta: 'Fruta', lote: 'Lote', brix: 'Brix (º)', desperdicio: 'Desperdício (kg)', embalagens: 'Embalagens',
    alvo: 'Alvo (praga ou doença)', calda: 'Volume de calda (L)', temp: 'Temperatura (°C)', vento: 'Vento (km/h)', hum: 'Humidade (%)', setor: 'Setor de rega', horas_rega: 'Horas de rega', volume_m3: 'Volume de água (m³)', contador_id: 'Contador de rega', contador: 'Contador de rega', leitura: 'Leitura', estado: 'Estado', praga: 'Praga ou doença', nivel: 'Nível', capturas: 'Capturas em armadilha', lab: 'Laboratório', resultados: 'Resultados',
    exportavel: 'Incluir no relatório', arquivado: 'Arquivado', arquivado_em: 'Arquivado em', visivel: 'Visível', ativo: 'Ativo', num: 'Número', tecnico: 'Técnico', validade: 'Validade', produtos: 'Produtos', atribuidos: 'Atribuída a', dados: 'Dados da recomendação', titulo: 'Tarefa', resp: 'Responsável', doc: 'Documento', cliente: 'Cliente', fornecedor: 'Fornecedor', valor: 'Valor sem IVA (€)', iva: 'Taxa de IVA (%)', pago: 'Pago',
    mov: 'Movimento', tipo_doc: 'Tipo de documento', tipo_mov: 'Tipo de movimento', codigo: 'Código do documento', entidade: 'Entidade', nif: 'NIF', origem: 'Origem', destino: 'Destino', linhas: 'Produtos', servicos: 'Serviços', embs: 'Embalagens', data_venc: 'Data de vencimento', nome: 'Nome', area_ha: 'Área (ha)', plantas: 'Nº de plantas', cultura: 'Cultura', variedade: 'Variedade', grupo: 'Grupo (zona homogénea)', limites: 'Limites por cultura', turnos: 'Horário', geo: 'Desenho no mapa',
    ano: 'Ano', pr: 'Produtos', mo: 'Mão de obra', eq: 'Equipamentos', sv: 'Serviços', inf: 'Infraestruturas', out: 'Outros', receita: 'Receita prevista', anexos: 'Anexos', recorrencia: 'Repetir a cada (dias)', contactos: 'Contactos', funcoes: 'Funções',
  };
  const REF = ['sub', 'prod', 'trab', 'maq', 'setor', 'parc', 'zona', 'contador', 'ent', 'oper', 'justif'], EUR = /€/;
  const limpo = (l) => String(l).replace(/\s*[–(](?=\s*(vazi|se ainda|0 se|para |pode|recebe|ex\.|ainda|zona homog)).*$/i, '').replace(/ \*$/, '').trim();
  const rotulo = (col, k) => { const f = (((AG.SCH[col] || {}).f) || []).find((x) => x[0] === k); return f && typeof f[1] === 'string' ? limpo(f[1]) : /^an_/.test(k) ? 'Resultados da análise' : ROT[k] || ''; };
  const nomeId = (v) => { for (const c of REF) { const o = ST.data[c] && ST.data[c].get(v); if (o) return o.nome || o.codigo || ''; } return null; };
  // um valor como se lê: nomes em vez de identificadores, datas e números no formato do país
  const val = (v, l) => {
    if (v === null || v === undefined || v === '') return '';
    if (typeof v === 'boolean') return v ? 'Sim' : 'Não';
    if (typeof v === 'number') return EUR.test(l || '') ? AG.eur2(v) : INTL.loc(v, 0, 4);
    if (typeof v === 'string') { if (/^data:/.test(v)) return 'imagem'; if (/^\d{4}-\d{2}-\d{2}$/.test(v)) return dt(v); if (/^\d{4}-\d{2}-\d{2}T/.test(v)) return INTL.dataHora(v); const n = nomeId(v); if (n != null) return n; if (/^-?\d+(\.\d+)?$/.test(v) && EUR.test(l || '')) return AG.eur2(Number(v)); return v.length > 160 ? v.slice(0, 157) + '…' : v; }
    if (Array.isArray(v)) return v.map((x) => val(x)).filter(Boolean).join(v.some((x) => x && typeof x === 'object') ? '; ' : ', ');
    const un = v.p && ST.data.prod.get(v.p) ? ' ' + (ST.data.prod.get(v.p).unidade || '') : '';
    return Object.entries(v).filter(([k, x]) => !TEC.has(k) && !/^_|_id$|^custo/.test(k) && x !== '' && x != null && x !== false).slice(0, 8).map(([k, x]) => (k === 'q' ? INTL.loc(C.N(x), 0, 4) + un : k === 'h' ? INTL.loc(C.N(x), 0, 2) + ' h' : k === 'iva' ? 'IVA ' + INTL.loc(C.N(x)) + ' %' : k === 'valor' || k === 'preco' ? AG.eur2(C.N(x)) : k === 'ini' || k === 'i' || k === 'fim' || k === 'f' ? String(x) : val(x))).filter(Boolean).join(' ');
  };
  // o que mudou, campo a campo. Nas listas (produtos, pessoas…) mostram-se só as linhas que entraram, saíram ou mudaram.
  AGDR.histDif = (h) => {
    const out = []; let outros = 0; const an = [];
    Object.keys(h.antes || {}).forEach((k) => {
      const l = rotulo(h.colecao, k), a = h.antes[k], d = (h.depois || {})[k]; if ((TEC.has(k) && k !== 'geo') || !l || /^_/.test(k)) { outros++; return; }
      if (k === 'geo') { out.push({ l, a: '', d: d ? (a ? 'alterado' : 'acrescentado') : 'apagado' }); return; }
      let va, vd; if (Array.isArray(a) || Array.isArray(d)) { const A = (a || []).map((x) => val(x)), B = (d || []).map((x) => val(x)), t = (x, y) => { const r = y.slice(); return x.filter((z) => { const i = r.indexOf(z); if (i >= 0) { r.splice(i, 1); return false; } return true; }); }; va = t(A, B).filter(Boolean).join('; '); vd = t(B, A).filter(Boolean).join('; '); if (!va && !vd) { outros++; return; } } else { va = val(a, l); vd = val(d, l); }
      if (va === vd) { outros++; return; } if (l === 'Resultados da análise') { an.push(1); return; } out.push({ l, a: va, d: vd });
    });
    if (an.length) out.push({ l: 'Resultados da análise', a: '', d: 'alterado' }); return { ls: out, outros };
  };
  const titulo = (h) => {
    const o = (ST.data[h.colecao] && ST.data[h.colecao].get(h.registo)) || (h.acao === 'apagado' ? h.antes : null) || h.ult || {}, sb = (o.subs || []).map((x) => (ST.data.sub.get(x) || {}).nome).filter(Boolean).join(', ');
    if (h.colecao === 'cfg') return ['Definições', ''];
    if (h.colecao === 'atv') return [o.operacao || C.TIPOS[o.tipo] || 'Registo do caderno de campo', [o.data && dt(o.data), sb, o.fruta].filter(Boolean).join(' · ')];
    const n = o.nome || o.titulo || o.desc || (h.colecao === 'doc' ? [o.tipo_doc, o.codigo].filter(Boolean).join(' ') : h.colecao === 'compra' ? (ST.data.prod.get(o.prod) || {}).nome : h.colecao === 'rec' ? o.num : h.colecao === 'orcam' ? [o.cultura, o.ano].filter(Boolean).join(' ') : h.colecao === 'presenca' ? (ST.data.trab.get(o.trab) || {}).nome : o.fruta) || '';
    return [NOME[h.colecao] || 'Registo', [n, o.data && dt(o.data), o.entidade || o.cliente || ''].filter(Boolean).join(' · ')];
  };
  const pode = (h, a) => { const o = (ST.data[h.colecao] && ST.data[h.colecao].get(h.registo)) || h.antes || {}; return !AGDR.pode || AGDR.pode(AGDR.menuDe(h.colecao, h.colecao === 'atv' && !o.tipo ? { tipo: (h.antes || {}).tipo } : o), a); };
  const ACAO = { criado: ['Criado', 'pos'], alterado: ['Alterado', ''], apagado: ['Apagado', 'neg'], reposto: ['Voltou', 'pos'] };

  // ---------- de onde vem ----------
  // na demonstração não há servidor: as alterações desta visita ficam na memória
  const MEM = []; let sombra = null, seq = 1e6;
  const difere = (a, b) => { const antes = {}, depois = {}; new Set([...Object.keys(a), ...Object.keys(b)]).forEach((k) => { if (['id', 'atualizado', 'por', 'criado', 'criado_por'].includes(k) || JSON.stringify(a[k]) === JSON.stringify(b[k])) return; antes[k] = a[k] === undefined ? null : a[k]; depois[k] = b[k] === undefined ? null : b[k]; }); return { antes, depois }; };
  const copia = (o) => JSON.parse(JSON.stringify(o));
  const juntaMem = (colecao, registo, acao, x, em, quem) => MEM.unshift({ id: seq++, colecao, registo, acao, em: em || new Date().toISOString(), quem: quem || 'Visitante', antes: x.antes || {}, depois: x.depois || {} });
  function iniciarDemo() {
    if (sombra || !AG.DEMO) return; sombra = new Map(); AG.COLS.forEach((c) => ST.data[c] && ST.data[c].forEach((o, id) => sombra.set(c + '|' + id, copia(o))));
    const ha = (d, h) => new Date(Date.now() - d * 864e5 - h * 36e5).toISOString(), tb = (AG.L('trab')[0] || {}).nome || 'Operador', cl = AG.L('atv').filter((a) => a.tipo === 'colheita').sort((a, b) => (a.data < b.data ? 1 : -1))[0], pr = AG.L('prod').find((p) => p.stock_min);
    juntaMem('tarefa', 'ex-hist-t', 'apagado', { antes: { titulo: 'Comprar fita de rega', data: AG.hoje(), estado: 'aberta' } }, ha(3, 2), tb);
    if (pr) juntaMem('prod', pr.id, 'alterado', { antes: { stock_min: Math.round(pr.stock_min / 2) }, depois: { stock_min: pr.stock_min } }, ha(2, 1), tb); if (cl) juntaMem('atv', cl.id, 'alterado', { antes: { kg: C.N(cl.kg) + 300, notas: null }, depois: { kg: cl.kg, notas: cl.notas || 'Peso da balança' } }, ha(1, 3), tb);
  }
  AG.HOOK.gravou.push((col, id, apagado) => {
    if (!AG.DEMO || !sombra) return; const k = col + '|' + id, a = sombra.get(k), o = ST.data[col] && ST.data[col].get(id); if (col === 'cfg' && id === 'meteo') return;
    if (apagado) { if (a) { const { id: _i, ...r } = a; juntaMem(col, id, 'apagado', { antes: r }); sombra.set(k + '|x', 1); sombra.delete(k); } return; }
    if (!o) return; if (!a) juntaMem(col, id, sombra.get(k + '|x') ? 'reposto' : 'criado', {}); else { const d = difere(a, o); if (Object.keys(d.antes).length) juntaMem(col, id, 'alterado', d); } sombra.set(k, copia(o));
  });
  const LIM = 60;
  async function ler(f) {
    if (AG.DEMO) { iniciarDemo(); return MEM.filter((h) => (!f.col || h.colecao === f.col) && (!f.id || h.registo === f.id) && (!f.ate || h.id < f.ate) && (!f.acao || h.acao === f.acao)).sort((a, b) => b.id - a.id).slice(0, f.n || LIM); }
    const k = AG.bdCli && AG.bdCli(), e = AG.bdConf ? AG.bdConf().exp : ''; if (!k || !k.sessao || !e) throw new Error('sem sessão');
    return k.rpc('historico', { p_exp: e, p_colecao: f.col || null, p_registo: f.id || null, p_ate: f.ate || null, p_acao: f.acao || null, p_limite: f.n || LIM });
  }
  const falha = (e) => { console.error(e); return '<p class="mut">' + (navigator.onLine === false ? 'Sem ligação à Internet.' : 'Não foi possível ler o histórico agora. Tente outra vez daqui a pouco.') + '</p>'; };

  // ---------- mostrar ----------
  let VISTOS = new Map();
  const linha = (h, semTit) => {
    VISTOS.set(String(h.id), h); const [n, s] = titulo(h), a = ACAO[h.acao] || ACAO.alterado, d = h.acao === 'alterado' ? AGDR.histDif(h) : { ls: [], outros: 0 }, vivo = ST.data[h.colecao] && ST.data[h.colecao].has(h.registo), e = pode(h, 'e');
    const ligado = h.colecao === 'doc' || (h.antes || {}).doc_id || ((vivo && ST.data[h.colecao].get(h.registo)) || {}).doc_id; // vêm de um documento: corrigem-se no documento
    const bot = h.acao === 'apagado' && !vivo && e && (!(h.antes || {}).doc_id) ? '<button type="button" class="b s" data-act="hist-repor" data-id="' + h.id + '">Repor registo</button>' : h.acao === 'alterado' && vivo && e && !ligado && h.colecao !== 'cfg' && (d.ls.length || d.outros) ? '<button type="button" class="b s" data-act="hist-desfazer" data-id="' + h.id + '">Desfazer esta alteração</button>' : '';
    return '<li class="hs-i"><div class="hs-c"><span class="tag ' + a[1] + '">' + a[0] + '</span>' + (semTit ? '' : '<b>' + esc(n) + '</b>' + (s ? '<span>' + esc(s) + '</span>' : '')) + '<span class="mut">' + esc(INTL.dataHora(h.em)) + (h.quem ? ' · ' + esc(h.quem) : '') + '</span></div>'
      + (d.ls.length ? '<dl class="hs-d">' + d.ls.slice(0, 8).map((x) => '<div><dt>' + esc(x.l) + '</dt><dd>' + (x.a ? '<del>' + esc(x.a) + '</del> ' : '') + (x.a || x.d ? '<span aria-hidden="true">→</span> ' : '') + (x.d ? '<ins>' + esc(x.d) + '</ins>' : '<span class="mut">sem valor</span>') + '</dd></div>').join('') + '</dl>' : '')
      + (d.ls.length > 8 ? '<p class="mut hs-m">Mais ' + C.nq(d.ls.length - 8, 'campo', 'campos') + '.</p>' : !d.ls.length && h.acao === 'alterado' ? '<p class="mut hs-m">Dados calculados pelo AgroDR.</p>' : '')
      + (bot || (vivo && !semTit && h.colecao !== 'cfg' && h.colecao !== 'anexo') ? '<div class="row hs-b">' + bot + (vivo && !semTit && h.colecao !== 'cfg' && h.colecao !== 'anexo' ? '<button type="button" class="b s" data-act="edit" data-col="' + esc(h.colecao) + '" data-id="' + esc(h.registo) + '">Abrir registo</button>' : '') + '</div>' : '') + '</li>';
  };
  // janela por cima do registo aberto
  const D = document.createElement('dialog'); D.id = 'hist'; D.setAttribute('aria-labelledby', 'hist-t'); document.body.appendChild(D);
  const abrirReg = async (col, id) => {
    const o = ST.data[col] && ST.data[col].get(id) || {}; D.innerHTML = '<div class="hs-h"><h2 id="hist-t">Histórico de alterações</h2><button type="button" class="b x" data-hx aria-label="Fechar" title="Fechar">×</button></div><div class="hs-r"><p class="mut">A carregar…</p></div>'; if (!D.open) D.showModal(); const r = D.querySelector('.hs-r');
    try {
      const xs = await ler({ col, id, n: 200 }), tem = xs.some((h) => h.acao === 'criado'); if (!D.open) return;
      r.innerHTML = (xs.length ? '<ul class="hs-l">' + xs.map((h) => linha(h, true)).join('') + '</ul>' : '') + (tem ? '' : '<p class="mut hs-f">' + (o.criado ? 'Criado a ' + esc(INTL.dataHora(o.criado)) + (o.criado_por ? ' por ' + esc(o.criado_por) : '') + '. ' : '') + (xs.length ? 'As alterações anteriores não ficaram guardadas.' : 'Ainda sem alterações guardadas. A partir de agora, cada alteração aparece aqui.') + '</p>');
    } catch (e) { r.innerHTML = falha(e); }
  };
  D.addEventListener('click', (e) => { if (e.target === D || e.target.closest('[data-hx]')) D.close(); });
  AGDR.histBotao = (col, id) => (!id || col === 'cfg' ? '' : '<div class="full hs-ab"><button type="button" class="b s" data-act="hist-reg" data-col="' + esc(col) + '" data-id="' + esc(id) + '">Histórico de alterações</button></div>');
  const exF = AG.extraForm, exA = AGDR.extraAtv;
  AG.extraForm = (col, o) => (exF ? exF(col, o) : '') + (o && o.id ? AGDR.histBotao(col, o.id) : '');
  AGDR.extraAtv = (a) => (exA ? exA(a) : '') + (a && a.id ? AGDR.histBotao('atv', a.id) : '');
  AG.ACTS['hist-reg'] = (b) => abrirReg(b.dataset.col, b.dataset.id);

  // ---------- desfazer e repor ----------
  const fecharTudo = () => { if (D.open) D.close(); const d = document.getElementById('dlg'); if (d.open) { delete d.dataset.sujo; d.close(); } };
  const sincroniza = () => { AG.render(); if (AG.bdSync && !AG.DEMO) AG.bdSync(true); };
  AG.ACTS['hist-desfazer'] = async (b) => {
    const h = VISTOS.get(b.dataset.id), o = h && ST.data[h.colecao].get(h.registo); if (!o) return; const d = AGDR.histDif(h);
    if (!(await AGDR.confirmar('Desfazer esta alteração?', (d.ls.length ? 'O registo volta a ter: ' + d.ls.slice(0, 6).map((x) => INTL.t(x.l) + ': ' + (x.a || INTL.t('sem valor'))).join('; ') + '. ' : '') + 'O resto do registo não muda.'))) return;
    const antes = copia(o), n = copia(o); Object.entries(h.antes).forEach(([k, v]) => { if (v === null) delete n[k]; else n[k] = v; });
    if ((await AG.gravar(h.colecao, n, { repor: 1 })) === null) return; fecharTudo(); sincroniza(); toast('Alteração desfeita.', 'Voltar atrás', async () => { await AG.gravar(h.colecao, antes, { repor: 1 }); AG.render(); });
  };
  AG.ACTS['hist-repor'] = async (b) => {
    const h = VISTOS.get(b.dataset.id); if (!h || ST.data[h.colecao].has(h.registo)) return; b.disabled = true;
    const lst = [[h.colecao, { ...h.antes, id: h.registo }]];
    // um documento volta com as compras e as vendas que foram apagadas com ele
    if (h.colecao === 'doc') { try { (await ler({ acao: 'apagado', n: 500 })).filter((x) => (x.antes || {}).doc_id === h.registo && Math.abs(new Date(x.em) - new Date(h.em)) < 6e4 && !ST.data[x.colecao].has(x.registo)).forEach((x) => { if (!lst.some((y) => y[1].id === x.registo)) lst.push([x.colecao, { ...x.antes, id: x.registo }]); }); } catch (e) { console.error(e); } }
    for (const [c, o] of lst) if ((await AG.gravar(c, o, { repor: 1 })) === null) { b.disabled = false; return; }
    fecharTudo(); sincroniza(); toast('Registo reposto.'); const pg = document.getElementById('hs-p'); if (pg) carregar(true);
  };

  // ---------- página da unidade ----------
  AGDR.novaPagina('historico', 'Histórico de alterações', 'definicoes', 'alertascfg');
  let FA = '', XS = [], FIM = false, VEZ = 0;
  async function carregar(novo) {
    const v = ++VEZ; if (novo) { XS = []; FIM = false; }
    const alvo = document.getElementById('hs-p'); if (!alvo) return;
    try {
      const n = await ler({ acao: FA, ate: XS.length ? XS[XS.length - 1].id : null }); if (v !== VEZ) return; FIM = n.length < LIM; XS = XS.concat(n.filter((h) => pode(h, 'v'))); desenhar();
    } catch (e) { if (v === VEZ && document.getElementById('hs-p')) document.getElementById('hs-p').innerHTML = falha(e); }
  }
  function desenhar() {
    const p = document.getElementById('hs-p'); if (!p) return; let dia = '';
    p.innerHTML = XS.length ? '<ul class="hs-l">' + XS.map((h) => { const d = dt(new Date(h.em).toLocaleDateString('sv-SE')), t = d !== dia ? '<li class="hs-dia">' + esc(d) + '</li>' : ''; dia = d; return t + linha(h); }).join('') + '</ul>' + (FIM ? '' : '<button type="button" class="b" data-act="hist-mais">Ver mais</button>')
      : '<p class="mut">' + (FA === 'apagado' ? 'Nenhum registo apagado.' : 'Ainda sem alterações guardadas. A partir de agora, cada alteração aparece aqui.') + '</p>';
  }
  RENDER.historico = () => ({
    t: 'Histórico de alterações', s: 'Quem criou, alterou ou apagou cada registo, e o valor que tinha antes',
    h: '<div class="card"><div class="chips hs-f1" role="group" aria-label="Mostrar">' + [['', 'Todas'], ['alterado', 'Alterações'], ['apagado', 'Apagados'], ['criado', 'Criados']].map(([k, t]) => '<button type="button" class="chip' + (FA === k ? ' on' : '') + '" data-act="hist-f" data-v="' + k + '" aria-pressed="' + (FA === k) + '">' + t + '</button>').join('') + '</div><div id="hs-p"><p class="mut">A carregar…</p></div></div>',
    after: () => { if (XS.length) desenhar(); carregar(true); },
  });
  AG.ACTS['hist-f'] = (b) => { FA = b.dataset.v; XS = []; AG.render(); };
  AG.ACTS['hist-mais'] = (b) => { b.disabled = true; carregar(); };
  document.head.insertAdjacentHTML('beforeend', '<style>.hs-l{list-style:none;margin:0;padding:0}.hs-i{padding:12px 0;border-bottom:1px solid var(--line)}.hs-i:last-child{border-bottom:0}.hs-dia{font-weight:600;padding:16px 0 2px;color:var(--g2)}.hs-c{display:flex;flex-wrap:wrap;gap:4px 10px;align-items:baseline}.hs-c span{overflow-wrap:anywhere}.hs-d{margin:8px 0 0;display:grid;gap:4px}.hs-d div{display:grid;grid-template-columns:minmax(120px,200px) 1fr;gap:10px}.hs-d dt{color:#5b6b62}.hs-d dd{margin:0;overflow-wrap:anywhere;min-width:0}.hs-d del{color:#9a3412;text-decoration-thickness:1px}.hs-d ins{text-decoration:none;font-weight:600}.hs-m{margin:6px 0 0}.hs-b{margin-top:8px;gap:8px}.hs-ab{margin-top:4px}.hs-f1{margin-bottom:8px}.tag.neg{background:#fde8e6;color:#a12b1f}'
    + '#hist{width:min(720px,calc(100vw - 24px));max-height:min(760px,calc(100vh - 40px));padding:0;border:0;border-radius:8px;overflow:hidden;flex-direction:column;box-shadow:0 20px 60px rgba(0,0,0,.3)}#hist[open]{display:flex}.hs-h{display:flex;justify-content:space-between;align-items:center;padding:12px 12px 12px 20px;border-bottom:1px solid var(--line);flex:none}.hs-h h2{margin:0;font-size:19px}.hs-r{overflow-y:auto;overscroll-behavior:contain;padding:6px 20px 20px}'
    + '@media(max-width:600px){#hist{width:100vw;max-width:100vw;margin:0;height:100dvh;max-height:100dvh;border-radius:0}.hs-d div{grid-template-columns:1fr;gap:0}.hs-r{padding:6px 16px 20px}.hs-b .b,.hs-ab .b{min-height:42px}}</style>');
  if (AG.HOOK.iniciou) AG.HOOK.iniciou.push(iniciarDemo);
})(window.C || (typeof C !== 'undefined' ? C : null));
