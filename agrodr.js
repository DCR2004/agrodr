// AgroDR — painel, recomendações, alertas configuráveis, anexos, mão de obra, fertilização,
// unidade de produção (parcelas, subparcelas, zonas homogéneas e mapa), documentos e dados do Wisecrop.
(function () {
  const AG = window.AG, AGDR = window.AGDR; if (!AG || !AGDR) return;
  const { esc, $, L, S, cfg, hoje, gravar, apagar, toast, RENDER, VIEWS, SCH, fmt0, fmt1, fmt2, fmt3, eur, kpi, vazio, ls, N, uid } = AG;
  const render = () => AG.render();
  const I = AGDR.ICON;
  const dt = (d) => (d ? String(d).slice(0, 10).split('-').reverse().join('/') : '');
  const ST = AG.ST;
  ['recomendacoes', 'Recomendações', 'fertilizacao', 'Fertilização', 'maodeobra', 'Mão de obra', 'ficheiros', 'Anexos', 'alertascfg', 'Alertas', 'documentos', 'Documentos', 'wisecrop', 'Dados do Wisecrop'].forEach((x, i, a) => { if (i % 2 === 0 && !VIEWS.some((v) => v[0] === x)) VIEWS.push([x, a[i + 1]]); });
  const box = (titulo, sub, corpo, o) => '<section class="box"' + (o && o.id ? ' id="' + o.id + '"' : '') + '><div class="bh"><div><h2>' + titulo + (o && o.link ? ' <a href="' + o.link + '" aria-label="Abrir">' + '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="3"><path d="M9 6l6 6-6 6"/></svg></a>' : '') + '</h2>' + (sub ? '<div class="sub">' + sub + '</div>' : '') + '</div>' + (o && o.r ? '<div class="r">' + o.r + '</div>' : '') + '</div><div class="bb"' + (o && o.pad === 0 ? ' style="padding:0"' : '') + '>' + corpo + '</div></section>';
  AGDR.box = box;

  // ---------- moldura ----------
  const TOOLS = {
    atividades: [['relatorios', 'Relatório', 'atividades'], ['ficheiros', 'Anexos'], ['definicoes', 'Definições']],
    fitossanidade: [['relatorios', 'Caderno de campo', 'caderno'], ['sifito', 'SIFITO'], ['recomendacoes', 'Recomendações']],
    rentabilidade: [['relatorios', 'Relatório', 'rentabilidade'], ['custos', 'Outros custos'], ['documentos', 'Documentos']],
    custos: [['relatorios', 'Relatório', 'custos'], ['documentos', 'Documentos']],
    vendas: [['relatorios', 'Relatório', 'vendas'], ['documentos', 'Documentos']],
    stock: [['relatorios', 'Relatório', 'stock'], ['sifito', 'SIFITO']],
    rega: [['relatorios', 'Relatório', 'rega'], ['clima', 'Previsão']],
    fertilizacao: [['relatorios', 'Relatório', 'fertilizacao']],
    maodeobra: [['relatorios', 'Relatório', 'maodeobra'], ['recursos', 'Equipa e máquinas']],
    exploracao: [['wisecrop', 'Dados do Wisecrop'], ['ficheiros', 'Anexos']],
  };
  const TIC = { relatorios: 'relatorios', ficheiros: 'ficheiros', definicoes: 'definicoes', sifito: 'livro', recomendacoes: 'recomendacao', custos: 'custos', documentos: 'atividades', clima: 'clima', recursos: 'maodeobra', wisecrop: 'mapa' };
  AGDR.after = (v) => {
    const c = cfg();
    const bl = $('#brandlogo'); if (bl && !bl.innerHTML) bl.innerHTML = AGDR.LOGO;
    const bi = $('#bellic'); if (bi && !bi.innerHTML) bi.innerHTML = I('sino', 22);
    const ap = $('#apps'); if (ap) ap.innerHTML = [['painel', 'inicio', 'Produção'], ['atividades', 'atividades', 'Atividades'], ['relatorios', 'relatorios', 'Relatórios'], ['sifito', 'livro', 'SIFITO'], ['ficheiros', 'ficheiros', 'Anexos']].map(([k, ic, t]) => '<a href="#' + k + '" class="' + (k === v ? 'on' : '') + '">' + I(ic, 20) + '<span>' + t + '</span></a>').join('');
    const fm = $('#farm'); if (fm) fm.textContent = c.nome_exploracao || 'A minha exploração';
    const ac = $('#acts'); if (ac && !ac.dataset.ok) { ac.dataset.ok = '1'; ac.innerHTML = '<button class="b blue" data-act="nova-rec">' + I('recomendacao', 18) + '<span>Nova Recomendação</span></button><div class="novo"><button class="b p" data-ui="novo">' + I('mais', 18) + '<span>Novo registo</span></button><div class="dropmenu" id="menunovo" hidden><div class="t">Atividades de Campo</div>' + Object.entries(C.TIPOS).map(([k, t]) => '<button data-act="new-atv" data-tipo="' + k + '">' + I(AGDR.TIPO_ICON[k], 22) + t + '</button>').join('') + '<div class="t">Gestão</div><button data-act="doc-ler" data-mov="Entrada">' + I('ler', 22) + 'Ler fatura (PDF ou foto)</button><button data-act="new" data-col="compra">' + I('fatura', 22) + 'Compra (fatura)</button><button data-act="new" data-col="venda">' + I('colheita', 22) + 'Venda (fatura)</button><button data-act="new" data-col="prod">' + I('catalogos', 22) + 'Produto do catálogo</button><button data-act="new" data-col="custo">' + I('custos', 22) + 'Custo</button><button data-act="new" data-col="presenca">' + I('maodeobra', 22) + 'Presença</button><button data-act="new" data-col="tarefa">' + I('atividades', 22) + 'Tarefa</button></div></div>'; }
    const av = $('#avatar'); if (av) { const s = ls.get('sb_sess'); av.textContent = s && s.user && s.user.email ? s.user.email.slice(0, 2).toUpperCase() : 'DR'; }
    const tl = $('#tools'); if (tl) tl.innerHTML = (TOOLS[v] || []).map(([k, t, rel]) => '<a href="#' + k + '"' + (rel ? ' data-act="tool-rel" data-id="' + rel + '"' : '') + '><span class="tic">' + I(TIC[k] || 'atividades', 20) + '</span>' + t + '</a>').join('');
  };
  AG.ACTS['tool-rel'] = (b, ev) => { ev.preventDefault(); AG.ACTS['rel-ver'](b); location.hash = 'relatorios'; };

  // ---------- esquemas novos ----------
  const TIPOS_TXT = Object.values(C.TIPOS);
  Object.assign(SCH, {
    parc: { t: 'Parcela', f: [['nome', 'Nome', 'text', 1], ['parcelario', 'N.º de parcelário (IFAP)'], ['area_ha', 'Área (ha)', 'number'], ['tipo_solo', 'Tipo de solo'], ['lat', 'Latitude', 'number'], ['lon', 'Longitude', 'number'], ['visivel', 'Visível', ['Sim', 'Não']], ['notas', 'Notas', 'textarea']] },
    zona: { t: 'Zona homogénea', f: [['nome', 'Nome', 'text', 1], ['subs', 'Subparcelas', 'subs'], ['cor', 'Cor', 'color'], ['visivel', 'Visível', ['Sim', 'Não']], ['notas', 'Notas', 'textarea']] },
    rec: { t: 'Recomendação', f: [['data', 'Data', 'date', 1], ['num', 'N.º de recomendação'], ['tipo', 'Atividade recomendada', TIPOS_TXT], ['subs', 'Subparcelas', 'subs'], ['produtos', 'Produtos e doses', 'textarea'], ['alvo', 'Alvo (praga, doença, objetivo)'], ['tecnico', 'Técnico'], ['validade', 'Aplicar até', 'date'], ['estado', 'Estado', ['Pendente', 'Aceite', 'Aplicada', 'Rejeitada']], ['notas', 'Notas', 'textarea']] },
    regra: { t: 'Alerta', f: [['nome', 'Nome do alerta', 'text', 1], ['parametro', 'Parâmetro', ['Temperatura mínima prevista (°C)', 'Temperatura máxima prevista (°C)', 'Vento máximo previsto (km/h)', 'Chuva prevista num dia (mm)', 'Stock de um produto', 'Custos da campanha (€)', 'Dias sem observações numa subparcela', 'Dias sem atividades registadas', 'Água de rega na campanha (m³)'], 1], ['condicao', 'Condição', ['abaixo de', 'acima de'], 1], ['valor', 'Valor', 'number', 1], ['prod', 'Produto (para o stock)', 'ref:prod'], ['sub', 'Subparcela (opcional)', 'ref:sub'], ['nivel', 'Gravidade', ['Aviso', 'Grave', 'Informação']], ['mensagem', 'Mensagem'], ['ativo', 'Ativo', ['Sim', 'Não']]] },
    presenca: { t: 'Presença', f: [['data', 'Data', 'date', 1], ['trab', 'Trabalhador', 'ref:trab', 1], ['entrada', 'Entrada', 'time'], ['saida', 'Saída', 'time'], ['pausa_min', 'Pausa (min)', 'number'], ['justificacao', 'Justificação', ['', 'Falta justificada', 'Falta injustificada', 'Baixa médica', 'Férias', 'Formação']], ['subs', 'Subparcelas', 'subs'], ['notas', 'Notas', 'textarea']] },
  });

  // ---------- anexos (IndexedDB + Supabase Storage) ----------
  const ANX = (AGDR.ANX = {
    de: (col, rid) => L('anexo').filter((a) => a.col === col && a.rid === rid),
    async blob(a) {
      if (a.idb) { try { const b = await AG.IDB.get(a.idb, 'ficheiros'); if (b) return b; } catch (e) {} }
      const k = AG.bdCli && AG.bdCli(); if (a.sb && k && k.sessao) { try { return await k.obterFicheiro(a.sb); } catch (e) {} }
      if (a.url_ext) { const r = await fetch(a.url_ext); if (r.ok) return r.blob(); }
      throw new Error('ficheiro indisponível');
    },
    async guardar(a, blob) {
      const key = a.idb || 'f-' + uid();
      await AG.IDB.set(key, blob, 'ficheiros');
      const o = { ...a, idb: key, tamanho: blob.size, mime: a.mime || blob.type };
      const k = AG.bdCli && AG.bdCli(), conf = AG.bdConf && AG.bdConf();
      if (k && k.sessao && conf && conf.exp && !o.sb) { try { o.sb = await k.enviarFicheiro(conf.exp + '/' + key + '-' + String(o.nome || 'ficheiro').replace(/[^\w.-]+/g, '_').slice(0, 80), blob, o.mime); } catch (e) {} }
      return gravar('anexo', o);
    },
    async adicionar(file, col, rid, sec) { return this.guardar({ nome: file.name, mime: file.type, col: col || '', rid: rid || '', sec: sec || '', data: hoje(), origem: 'Carregado' }, file); },
    async abrir(id, baixar) { const a = ST.data.anexo.get(id); if (!a) return; try { const b = await this.blob(a); if (baixar) { await AG.descarregar(a.nome || 'anexo', b); return; } const u = URL.createObjectURL(b); window.open(u, '_blank', 'noopener'); setTimeout(() => URL.revokeObjectURL(u), 60000); } catch (e) { toast('Não foi possível abrir o anexo: ' + e.message); } },
    lista(col, rid) {
      const xs = rid ? this.de(col, rid) : [];
      return '<div class="full"><span class="mut" style="font-size:13px">' + I('ficheiros', 16) + ' Anexos</span>' + (rid ? '<div class="anx" style="margin:6px 0">' + (xs.length ? xs.map((a) => '<a href="#" data-act="anx-abrir" data-id="' + esc(a.id) + '">' + (/^image\//.test(a.mime || '') && a.url_ext ? '<img src="' + esc(a.url_ext) + '" alt="" loading="lazy">' : '<span class="fi">' + I('ficheiros', 30) + '</span>') + esc(a.nome || 'anexo') + '</a>').join('') : '<span class="mut" style="font-size:13px">Sem anexos.</span>') + '</div><input type="file" multiple data-anexo="' + esc(col) + '" data-rid="' + esc(rid) + '" style="border:0">' : '<div class="mut" style="font-size:13px">Guarde o registo para lhe juntar anexos.</div>') + '</div>';
    },
    async copiarExternos(prog) {
      const xs = L('anexo').filter((a) => a.url_ext && !a.idb); let n = 0, f = 0;
      for (const a of xs) { try { const r = await fetch(a.url_ext); if (!r.ok) throw new Error(r.status); await this.guardar(a, await r.blob()); n++; } catch (e) { f++; } if (prog) prog(n, f, xs.length); }
      return { n, f, total: xs.length };
    },
    async enviarPendentes() { const k = AG.bdCli && AG.bdCli(); if (!k || !k.sessao) return 0; let n = 0; for (const a of L('anexo').filter((x) => x.idb && !x.sb)) { try { const b = await AG.IDB.get(a.idb, 'ficheiros'); if (b) { await this.guardar(a, b); n++; } } catch (e) {} } return n; },
  });
  AG.ACTS['anx-abrir'] = (b, ev) => { ev.preventDefault(); ANX.abrir(b.dataset.id); };
  AG.ACTS['anx-baixar'] = (b) => ANX.abrir(b.dataset.id, true);
  AG.ACTS['anx-apagar'] = async (b) => { const a = ST.data.anexo.get(b.dataset.id); if (!a) return; if (a.idb) await AG.IDB.del(a.idb, 'ficheiros'); const k = AG.bdCli && AG.bdCli(); if (a.sb && k && k.sessao) { try { await k.apagarFicheiro(a.sb); } catch (e) {} } await apagar('anexo', a.id); };
  AG.ACTS['anx-copiar'] = async (b) => { b.disabled = true; const r = await ANX.copiarExternos((n, f, t) => { b.textContent = 'A copiar… ' + (n + f) + ' de ' + t; }); toast(r.n + ' anexos copiados para o AgroDR' + (r.f ? ', ' + r.f + ' falharam' : '') + '.'); render(); };
  AG.ON.change.push(async (e) => {
    if (!(e.matches && e.matches('input[type=file][data-anexo]'))) return false;
    const files = [...e.files]; if (!files.length) return true;
    for (const f of files) await ANX.adicionar(f, e.dataset.anexo, e.dataset.rid, e.dataset.sec || '');
    toast(files.length + ' anexo(s) guardado(s).');
    const box = e.closest('.full'); if (box) box.outerHTML = ANX.lista(e.dataset.anexo, e.dataset.rid);
    return true;
  });
  // Anexos e campos extra nos formulários.
  AG.extraForm = (col, o) => (col === 'anexo' ? '' : ANX.lista(col, o.id) + wcDetalhes(o));
  AGDR.extraAtv = (a) => '<label>Hora de início<input name="hora_ini" type="time" value="' + esc(a.hora_ini || '') + '"></label><label>Data de fim<input name="data_fim" type="date" value="' + esc(a.data_fim || '') + '"></label>'
    + '<label>N.º de recomendação<input name="rec_num" value="' + esc(a.rec_num || '') + '"></label><label>Responsável pela decisão<input name="responsavel" value="' + esc(a.responsavel || '') + '"></label>'
    + (a.tipo === 'pulverizacao' ? '<label>Nebulosidade<select name="nebulosidade">' + ['', 'Céu limpo', 'Pouco nublado', 'Nublado', 'Céu muito nublado'].map((x) => '<option' + (a.nebulosidade === x ? ' selected' : '') + '>' + x + '</option>').join('') + '</select></label><label>Destino do excedente de calda<input name="exc_destino" value="' + esc(a.exc_destino || '') + '"></label><label>Excedente de calda (L)<input name="exc_q" type="number" step="any" value="' + esc(a.exc_q || '') + '"></label>' : '')
    + '<label>Incluir no relatório<select name="exportavel"><option' + (a.exportavel !== 'Não' ? ' selected' : '') + '>Sim</option><option' + (a.exportavel === 'Não' ? ' selected' : '') + '>Não</option></select></label>'
    + ANX.lista('atv', a.id) + wcDetalhes(a);
  function wcDetalhes(o) {
    if (!o || !o.wc || typeof o.wc !== 'object') return '';
    const ks = Object.entries(o.wc).filter(([k, v]) => v !== '' && v != null && !(Array.isArray(v) && !v.length));
    if (!ks.length) return '';
    return '<details class="full"><summary class="mut" style="cursor:pointer;font-size:13px">Detalhes vindos do Wisecrop (' + ks.length + ' campos)</summary><div class="det" style="margin-top:8px">' + ks.map(([k, v]) => '<div><b>' + esc(k) + '</b>' + esc(Array.isArray(v) ? v.join(', ') : typeof v === 'boolean' ? (v ? 'Sim' : 'Não') : v) + '</div>').join('') + '</div></details>';
  }
  AGDR.wcDetalhes = wcDetalhes;

  // ---------- recomendações ----------
  const keyTipo = (txt) => (Object.entries(C.TIPOS).find(([k, t]) => t === txt || k === txt) || ['pulverizacao'])[0];
  const proxNum = () => { const y = String(new Date().getFullYear()).slice(2); const n = L('rec').filter((r) => String(r.num || '').startsWith('R' + y)).length + 1; return 'R' + y + String(n).padStart(4, '0'); };
  AG.ACTS['nova-rec'] = () => AG.abrirForm('rec', { data: hoje(), num: proxNum(), estado: 'Pendente', tipo: 'Pulverização', tecnico: cfg().responsavel || '' });
  AG.ACTS['rec-aplicar'] = (b) => { const r = ST.data.rec.get(b.dataset.id); if (!r) return; AG.abrirAtv({ tipo: keyTipo(r.tipo), data: hoje(), subs: r.subs || [], prods: [], trab: [], maq: [], rec_num: r.num || '', rec_id: r.id, alvo: r.alvo || '', notas: [r.produtos, r.notas].filter(Boolean).join('\n') }); };
  AG.ACTS['rec-estado'] = async (b) => { const r = ST.data.rec.get(b.dataset.id); if (r) await gravar('rec', { ...r, estado: b.dataset.v }); };
  AG.HOOK.gravou.push((col, id, apagado) => { if (col !== 'atv' || apagado) return; const a = ST.data.atv.get(id); if (a && a.rec_id) { const r = ST.data.rec.get(a.rec_id); if (r && r.estado !== 'Aplicada') setTimeout(() => gravar('rec', { ...r, estado: 'Aplicada', atv: id, aplicada_em: a.data }), 0); } });
  const corEstado = { Pendente: 'wrn', Aceite: 'pos', Aplicada: 'pos', Rejeitada: 'neg' };
  RENDER.recomendacoes = () => {
    const rs = L('rec').sort((a, b) => String(b.data).localeCompare(String(a.data)));
    const pend = rs.filter((r) => r.estado === 'Pendente' || r.estado === 'Aceite');
    return { t: 'Recomendações', s: pend.length + ' por aplicar · ' + rs.length + ' no total', ctl: '<button class="b blue" data-act="nova-rec">' + I('recomendacao', 18) + 'Nova recomendação</button>',
      h: box('Recomendações técnicas', 'Do técnico para o campo: ao aplicar, abre o registo da atividade já preenchido', rs.length ? '<div class="scroll"><table class="stack"><thead><tr><th>Data</th><th>N.º</th><th>Atividade</th><th>Subparcelas</th><th>Produtos e doses</th><th>Técnico</th><th>Estado</th><th></th></tr></thead><tbody>' + rs.map((r) => '<tr><td class="d">' + dt(r.data) + '</td><td>' + esc(r.num || '') + '</td><td>' + esc(r.tipo || '') + (r.alvo ? '<div class="mut" style="font-size:12px">' + esc(r.alvo) + '</div>' : '') + '</td><td>' + AG.subsTags(r.subs) + '</td><td style="white-space:pre-wrap;max-width:320px">' + esc(r.produtos || '') + '</td><td>' + esc(r.tecnico || '') + '</td><td class="' + (corEstado[r.estado] || '') + '">' + esc(r.estado || '') + (r.validade && r.estado === 'Pendente' && r.validade < hoje() ? '<div class="neg" style="font-size:12px">fora do prazo</div>' : '') + '</td><td class="n">' + (r.estado !== 'Aplicada' && r.estado !== 'Rejeitada' ? '<button class="b s p" data-act="rec-aplicar" data-id="' + esc(r.id) + '">Aplicar</button> ' : '') + '<button class="b s" data-act="edit" data-col="rec" data-id="' + esc(r.id) + '">Editar</button></td></tr>').join('') + '</tbody></table></div>' : vazio('Sem recomendações', 'Crie uma recomendação com «Nova Recomendação». Ao aplicá-la, o registo de campo fica ligado a ela.'), { pad: rs.length ? 0 : undefined }) };
  };

  // ---------- alertas configuráveis ----------
  const alertasAntes = C.alertas;
  C.alertas = (Sx, c, h, m) => {
    const out = alertasAntes(Sx, c, h, m);
    const ix = C.index(Sx); let st = null;
    (Sx.regra || []).filter((r) => r.ativo !== 'Não').forEach((r) => {
      const v = N(r.valor), abaixo = r.condicao === 'abaixo de', bate = (x) => (abaixo ? x < v : x > v);
      const n = r.nivel === 'Grave' ? 'erro' : r.nivel === 'Informação' ? 'info' : 'aviso';
      const msg = (txt) => out.push({ n, a: 'Alertas configurados', t: (r.mensagem ? r.mensagem + ' — ' : '') + txt });
      const dias = (m && m.dias ? m.dias : []).filter((d) => d.data >= h).slice(0, 7);
      const P = r.parametro || '';
      if (/Temperatura mínima/.test(P)) dias.filter((d) => bate(N(d.tmin))).forEach((d) => msg(r.nome + ': mínima de ' + fmt1.format(N(d.tmin)) + ' °C a ' + dt(d.data) + '.'));
      else if (/Temperatura máxima/.test(P)) dias.filter((d) => bate(N(d.tmax))).forEach((d) => msg(r.nome + ': máxima de ' + fmt1.format(N(d.tmax)) + ' °C a ' + dt(d.data) + '.'));
      else if (/Vento/.test(P)) dias.filter((d) => bate(N(d.vento_kmh))).forEach((d) => msg(r.nome + ': vento até ' + fmt0.format(N(d.vento_kmh)) + ' km/h a ' + dt(d.data) + '.'));
      else if (/Chuva/.test(P)) dias.filter((d) => bate(N(d.chuva_mm))).forEach((d) => msg(r.nome + ': ' + fmt1.format(N(d.chuva_mm)) + ' mm de chuva a ' + dt(d.data) + '.'));
      else if (/Stock/.test(P)) { st = st || C.stock(Sx); const x = st[r.prod]; if (x && bate(x.stock)) msg(r.nome + ': ' + x.p.nome + ' com ' + fmt3.format(x.stock) + ' ' + (x.p.unidade || '') + '.'); }
      else if (/Custos da campanha/.test(P)) { const y = C.camp(h, c); const t = C.rentab(Sx, y, c).despesaTotal; if (bate(t)) msg(r.nome + ': custos da campanha em ' + eur(t) + '.'); }
      else if (/Dias sem observações/.test(P)) { (r.sub ? [ix.sub[r.sub]].filter(Boolean) : Sx.sub || []).forEach((s) => { const ult = (Sx.atv || []).filter((a) => a.tipo === 'observacao' && (a.subs || []).includes(s.id)).map((a) => a.data).sort().pop(); const d = ult ? Math.round((C.day(h) - C.day(ult)) / 864e5) : 9999; if (bate(d)) msg(r.nome + ': ' + s.nome + (ult ? ' sem observações há ' + d + ' dias.' : ' nunca teve observações.')); }); }
      else if (/Dias sem atividades/.test(P)) { const ult = (Sx.atv || []).filter((a) => !r.sub || (a.subs || []).includes(r.sub)).map((a) => a.data).sort().pop(); const d = ult ? Math.round((C.day(h) - C.day(ult)) / 864e5) : 9999; if (bate(d)) msg(r.nome + ': último registo há ' + d + ' dias.'); }
      else if (/Água de rega/.test(P)) { const y = C.camp(h, c); const m3 = (Sx.atv || []).filter((a) => a.tipo === 'rega' && C.inCamp(a.data, y, c) && (!r.sub || (a.subs || []).includes(r.sub))).reduce((t, a) => t + N(a.m3), 0); if (bate(m3)) msg(r.nome + ': ' + fmt0.format(m3) + ' m³ de rega na campanha.'); }
    });
    // Recomendações pendentes fora do prazo.
    (Sx.rec || []).filter((r) => r.estado === 'Pendente' && r.validade && r.validade < h).forEach((r) => out.push({ n: 'aviso', a: 'Recomendações', t: 'Recomendação ' + (r.num || '') + ' (' + (r.tipo || '') + ') por aplicar desde ' + dt(r.validade) + '.' }));
    return out;
  };
  RENDER.alertascfg = () => {
    const rs = L('regra').sort((a, b) => String(a.nome).localeCompare(String(b.nome)));
    return { t: 'Alertas', s: 'Regras suas, além dos automatismos: o sistema avisa em Notificações quando a condição se verifica', ctl: '<button class="b p" data-act="new" data-col="regra">' + I('mais', 18) + 'Configurar novo alerta</button>',
      h: box('Alertas configurados', rs.length + ' regras', rs.length ? AG.tabelaGen('regra', rs, [['nome', 'Alerta'], ['parametro', 'Parâmetro'], [(o) => esc((o.condicao || '') + ' ' + (o.valor != null ? o.valor : '')), 'Condição'], [(o) => esc((ST.data.prod.get(o.prod) || ST.data.sub.get(o.sub) || {}).nome || ''), 'Aplica-se a'], ['nivel', 'Gravidade'], [(o) => (o.ativo === 'Não' ? '<span class="mut">Inativo</span>' : '<span class="pos">Ativo</span>'), 'Estado']]) : vazio('Sem alertas configurados', 'Exemplos: avisar quando a mínima prevista descer abaixo de 1 °C, quando o stock de um produto baixar de 5 L, ou quando uma subparcela passar 14 dias sem observações.')) + box('Automatismos sempre ativos', 'Ligue ou desligue em Automatismos e conta', '<p class="mut" style="margin:0">Intervalo de segurança, dose máxima, número de aplicações, stock mínimo, validade dos lotes, autorizações SIFITO, manutenção de máquinas, tarefas em atraso, geada e qualidade dos dados de venda.</p><p><a class="b" href="#definicoes">Abrir automatismos</a></p>') };
  };

  // ---------- previsão horária e condições de pulverização ----------
  const MET = { a: false };
  async function meteoH() {
    const c = cfg(), m = AG.meteo && AG.meteo();
    const lat = N(c.lat) || (m && N(m.lat)), lon = N(c.lon) || (m && N(m.lon));
    if (!lat || !lon) return null;
    const g = ls.get('meteo_h');
    if (g && g.lat === lat && g.lon === lon && Date.now() - Date.parse(g.at) < 3 * 3600e3) return g;
    if (MET.a) return g; MET.a = true;
    try {
      const r = await fetch('https://api.open-meteo.com/v1/forecast?latitude=' + lat + '&longitude=' + lon + '&hourly=temperature_2m,relative_humidity_2m,precipitation,wind_speed_10m,wind_gusts_10m,dew_point_2m,leaf_wetness_probability&daily=temperature_2m_max,temperature_2m_min,precipitation_sum,wind_speed_10m_max,wind_gusts_10m_max,relative_humidity_2m_mean,weather_code&forecast_days=7&timezone=Europe%2FLisbon');
      const j = await r.json(); const H = j.hourly || {}, D = j.daily || {};
      const o = { at: new Date().toISOString(), lat, lon, horas: (H.time || []).map((t, i) => ({ t, temp: H.temperature_2m[i], hum: H.relative_humidity_2m[i], chuva: H.precipitation[i], vento: H.wind_speed_10m[i], rajada: H.wind_gusts_10m[i], orvalho: H.dew_point_2m ? H.dew_point_2m[i] : null, folha: H.leaf_wetness_probability ? H.leaf_wetness_probability[i] : null })),
        dias: (D.time || []).map((t, i) => ({ data: t, tmax: D.temperature_2m_max[i], tmin: D.temperature_2m_min[i], chuva: D.precipitation_sum[i], vento: D.wind_speed_10m_max[i], rajada: D.wind_gusts_10m_max[i], hum: D.relative_humidity_2m_mean ? D.relative_humidity_2m_mean[i] : null, cod: D.weather_code ? D.weather_code[i] : null })) };
      ls.set('meteo_h', o); MET.a = false; render(); return o;
    } catch (e) { MET.a = false; return g; }
  }
  const classe = (hh, c) => { const vm = N(c.vento_max) || 15, tm = N(c.temp_max) || 28; if (N(hh.chuva) > 0.1 || N(hh.vento) > vm || N(hh.temp) > tm || N(hh.temp) < 2) return 'no'; if (N(hh.vento) > vm * 0.66 || N(hh.temp) > tm - 3 || N(hh.hum) < 45 || N(hh.rajada) > vm * 1.6) return 'av'; return 'ok'; };
  AGDR.classeHora = classe;
  const DIAS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
  const nomeDia = (d, i) => (i === 0 ? 'Hoje' : DIAS[new Date(d + 'T12:00:00').getDay()]);
  const UI = { dia: 0, diaP: 0, periodo: ls.get('dash_periodo') || '30', trat: 'is', inv: '' };
  Object.assign(AG.ACTS, { 'dash-dia': (b) => { UI.dia = +b.dataset.v; render(); }, 'dash-diap': (b) => { UI.diaP = +b.dataset.v; render(); }, 'dash-trat': (b) => { UI.trat = b.dataset.v; render(); }, 'dash-inv': (b) => { UI.inv = b.dataset.v; render(); } });
  AG.ON.change.push((e) => { if (e.id === 'dash-periodo') { UI.periodo = e.value; ls.set('dash_periodo', e.value); render(); return true; } return false; });

  // ---------- painel (início) ----------
  const painelBase = RENDER.painel;
  RENDER.painel = (c, h, al) => {
    const base = painelBase(c, h, al);
    if (!L('sub').length) return base;
    const Sx = S(), ix = C.index(Sx), st = C.stock(Sx), y = AG.campanhaAtual(), r = C.rentab(Sx, y, c);
    // Estado de produção
    const cul = {}; L('sub').filter((s) => !s.arquivado && s.estado !== 'Inativo').forEach((s) => { const k = SF.culturaSifito(s) || s.cultura || 'Sem cultura'; const g = (cul[k] = cul[k] || { area: 0, n: 0, v: new Set() }); g.area += N(s.area_ha); g.n++; String(s.variedade || '').split(/[,;/]/).map((x) => x.trim()).filter(Boolean).forEach((x) => g.v.add(x)); });
    const estado = '<div class="crops">' + Object.entries(cul).sort((a, b) => b[1].area - a[1].area).map(([k, g]) => '<div class="crop"><div class="ring">' + esc(k.slice(0, 1)) + '</div><div><div><span class="nm">' + esc(k) + '</span><span class="ha">· ' + fmt2.format(g.area) + ' ha</span></div><div>' + I('parcela', 14) + ' <b>' + g.n + '</b> <small>subparcelas</small></div><small>' + g.v.size + ' variedades</small></div></div>').join('') + '</div>';
    // Previsão
    const mh = ls.get('meteo_h'); meteoH();
    let prev = '<p class="mut">Indique a localidade ou as coordenadas em Automatismos e conta para ver a previsão.</p>';
    if (mh && mh.dias && mh.dias.length) {
      const i = Math.min(UI.dia, mh.dias.length - 1), d = mh.dias[i];
      const hs = mh.horas.filter((x) => x.t.startsWith(d.data)); const hum = hs.length ? hs.reduce((t, x) => t + N(x.hum), 0) / hs.length : N(d.hum);
      const folha = hs.filter((x) => N(x.folha) >= 50).length;
      prev = '<div class="itabs" style="margin:-12px -18px 0">' + mh.dias.map((x, k) => '<button class="' + (k === i ? 'on' : '') + '" data-act="dash-dia" data-v="' + k + '"><span>' + nomeDia(x.data, k) + '</span><span><b style="color:#f5b400">' + fmt1.format(x.tmax) + '°</b> <span style="color:#4f9fe8">' + fmt1.format(x.tmin) + '°</span></span></button>').join('') + '</div>'
        + '<div class="fc"><div class="now">' + I('clima', 54) + '<span class="t1">' + fmt1.format(d.tmax) + '°</span><span class="t2">/ ' + fmt1.format(d.tmin) + '°</span></div><div class="grid"><div>' + fmt0.format(hum) + ' <small>% humidade</small></div><div>' + fmt1.format(d.chuva) + ' <small>mm</small></div><div>' + fmt0.format(d.vento) + ' <small>km/h vento</small></div><div>' + fmt0.format(d.rajada) + ' <small>km/h rajada</small></div><div>' + folha + ' <small>h folha molhada</small></div><div>' + fmt0.format(N(d.cod)) + ' <small>código WMO</small></div></div></div><p class="mut" style="font-size:11px;margin:8px 0 0">Previsão: Open-Meteo.</p>';
    }
    // Atividades aplicadas
    const desde = UI.periodo === 'camp' ? C.range(y, c)[0] : C.addDays(h, -N(UI.periodo));
    const atvP = L('atv').filter((a) => a.data >= desde && a.data <= h);
    const sel = '<select id="dash-periodo" style="width:auto;min-height:30px;font-size:12px">' + [['7', 'Últimos 7 dias'], ['30', 'Último mês'], ['90', 'Últimos 3 meses'], ['365', 'Último ano'], ['camp', 'Campanha ' + C.label(y)]].map(([v, t]) => '<option value="' + v + '"' + (UI.periodo === v ? ' selected' : '') + '>' + t + '</option>').join('') + '</select>';
    const aplic = '<div class="alist">' + Object.entries(C.TIPOS).map(([k, t]) => '<a class="it" href="#atividades">' + I(AGDR.TIPO_ICON[k], 30) + '<b>' + t + '</b><span class="n">' + atvP.filter((a) => a.tipo === k).length + '</span><span class="go">›</span></a>').join('') + '</div>';
    // Tratamentos
    const emIS = {}; L('atv').filter((a) => (a.prods || []).length && a.data <= h).forEach((a) => (a.prods || []).forEach((l) => { const p = ix.prod[l.p]; if (!p || !N(p.is_dias)) return; const fim = C.addDays(a.data, N(p.is_dias)); if (fim > h) (a.subs || []).forEach((s) => { if (!emIS[s] || emIS[s].fim < fim) emIS[s] = { fim, p: p.nome }; }); }));
    const pulv = atvP.filter((a) => a.tipo === 'pulverizacao'), recP = L('rec').filter((x) => x.estado === 'Pendente' || x.estado === 'Aceite');
    const tt = [['apl', 'Aplicado', pulv.length], ['is', 'Intervalo de segurança', Object.keys(emIS).length], ['rec', 'Recomendações', recP.length]];
    const tratC = UI.trat === 'apl' ? (pulv.length ? '<table><tbody>' + pulv.slice(-8).reverse().map((a) => '<tr><td class="d">' + dt(a.data) + '</td><td>' + AG.subsTags(a.subs) + '</td><td>' + esc((a.prods || []).map((l) => (ix.prod[l.p] || {}).nome).join(', ')) + '</td></tr>').join('') + '</tbody></table>' : '<p class="mut">Sem pulverizações no período.</p>')
      : UI.trat === 'rec' ? (recP.length ? '<table><tbody>' + recP.slice(0, 8).map((x) => '<tr><td class="d">' + dt(x.data) + '</td><td>' + esc(x.num || '') + ' · ' + esc(x.tipo || '') + '</td><td>' + AG.subsTags(x.subs) + '</td></tr>').join('') + '</tbody></table>' : '<p class="mut">Sem recomendações por aplicar.</p>')
      : (Object.keys(emIS).length ? '<table><tbody>' + Object.entries(emIS).map(([s, x]) => '<tr><td>' + esc((ix.sub[s] || {}).nome || '?') + '</td><td class="neg">não colher antes de ' + dt(x.fim) + '</td><td>' + esc(x.p) + '</td></tr>').join('') + '</tbody></table>' : '<p class="mut">Não existem tratamentos ativos.</p>');
    const trat = '<div class="itabs" style="margin:-12px -18px 12px">' + tt.map(([k, t, n]) => '<button class="' + (UI.trat === k ? 'on' : '') + '" data-act="dash-trat" data-v="' + k + '">' + I(k === 'apl' ? 'pulverizacao' : k === 'is' ? 'fitossanidade' : 'recomendacao', 26) + '<span>' + t + '</span><span class="n">' + n + '</span></button>').join('') + '</div>' + tratC;
    // Custos aplicados
    const subsC = r.rows.filter((x) => x.despesa > 0).sort((a, b) => b.despesa - a.despesa).slice(0, 8);
    const custos = subsC.length ? AG.barrasDiv(subsC, (x) => x.despesa, (v) => fmt0.format(v) + ' €', (x) => x.nome) + '<p class="mut" style="margin:10px 0 0;font-size:12px">Despesa da campanha ' + C.label(y) + ': <b>' + eur(r.despesaTotal) + '</b> · resultado <b class="' + (r.resultado < 0 ? 'neg' : 'pos') + '">' + AG.eurS(r.resultado) + '</b></p>' : '<p class="mut">Sem custos nesta campanha.</p>';
    // Inventário
    const tiposP = {}; Object.values(st).forEach((x) => { if (x.stock > 0.0001) { const t = x.p.tipo || 'Outro'; (tiposP[t] = tiposP[t] || []).push(x); } });
    const tInv = UI.inv && tiposP[UI.inv] ? UI.inv : Object.keys(tiposP)[0];
    const totInv = Object.values(st).reduce((t, x) => t + x.valor, 0), fito = (tiposP['Fitossanitário'] || []).reduce((t, x) => t + x.valor, 0);
    const itens = (tiposP[tInv] || []).sort((a, b) => b.valor - a.valor).slice(0, 5), mx = Math.max(1, ...itens.map((x) => x.valor));
    const inv = (Object.keys(tiposP).length ? '<div class="itabs" style="margin:-12px -18px 12px">' + Object.entries(tiposP).map(([t, xs]) => '<button class="' + (t === tInv ? 'on' : '') + '" data-act="dash-inv" data-v="' + esc(t) + '"><span>' + esc(t) + '</span><span class="n">' + xs.length + '</span></button>').join('') + '</div>' + itens.map((x) => '<div style="margin-bottom:8px"><div class="row" style="justify-content:space-between;font-size:12px"><span><b>' + esc(x.p.nome) + '</b> <span class="mut">' + fmt3.format(x.stock) + ' ' + esc(x.p.unidade || '') + '</span></span><span>' + eur(x.valor) + '</span></div><div class="prog"><i style="width:' + (x.valor / mx * 100) + '%"></i></div></div>').join('') : '<p class="mut">Sem produtos em stock.</p>') + '<div class="row" style="justify-content:space-between;margin-top:12px"><div><div class="mut" style="font-size:11px">Total do inventário</div><div style="font-size:22px;font-weight:300">' + eur(totInv) + '</div></div><div style="text-align:right"><div class="mut" style="font-size:11px">Fitossanitários em stock</div><div style="font-size:22px;font-weight:300">' + eur(fito) + '</div></div></div>';
    // Condições de pulverização
    let pulvC = '<p class="mut">Sem previsão horária.</p>';
    if (mh && mh.horas && mh.horas.length) {
      const ds = mh.dias.map((d) => d.data), j = Math.min(UI.diaP, ds.length - 1);
      const hs = mh.horas.filter((x) => x.t.startsWith(ds[j])), cl = hs.map((x) => classe(x, c));
      const cnt = (k) => cl.filter((x) => x === k).length;
      pulvC = '<div class="itabs" style="margin:-12px -18px 10px">' + ds.map((d, k) => { const cc = mh.horas.filter((x) => x.t.startsWith(d)).map((x) => classe(x, c)); return '<button class="' + (k === j ? 'on' : '') + '" data-act="dash-diap" data-v="' + k + '"><span>' + nomeDia(d, k) + '</span><span class="n">' + cc.filter((x) => x === 'ok').length + ' h boas</span></button>'; }).join('') + '</div><div class="daybar">' + cl.map((k, i) => '<i class="' + k + '" title="' + esc(hs[i].t.slice(11, 16) + ' · ' + fmt1.format(hs[i].temp) + ' °C · ' + fmt0.format(hs[i].vento) + ' km/h · ' + fmt0.format(hs[i].hum) + ' % · ' + fmt1.format(hs[i].chuva) + ' mm') + '"></i>').join('') + '</div><div class="hrs">' + ['00h', '03h', '06h', '09h', '12h', '15h', '18h', '21h', '23h'].map((x) => '<span>' + x + '</span>').join('') + '</div><div class="row" style="justify-content:space-around;margin-top:10px;text-align:center"><div><span class="pos">● Adequado</span><div style="font-size:20px">' + cnt('ok') + 'h</div></div><div><span class="wrn">● Aviso</span><div style="font-size:20px">' + cnt('av') + 'h</div></div><div><span class="neg">● Não aconselhável</span><div style="font-size:20px">' + cnt('no') + 'h</div></div></div><p class="mut" style="font-size:11px;margin:6px 0 0">Adequado: sem chuva, vento até ' + fmt0.format(N(c.vento_max) * 0.66) + ' km/h e temperatura até ' + (N(c.temp_max) - 3) + ' °C (limites em Automatismos e conta).</p>';
    }
    // Análises e últimas atividades
    const an = L('atv').filter((a) => a.tipo === 'analise'); const tiposA = ['Água', 'Solo', 'Foliar', 'Fruto'];
    const anal = '<div class="itabs" style="margin:-12px -18px 10px">' + tiposA.map((t) => '<a href="#fertilizacao"><span>' + t + '</span><span class="n">' + an.filter((a) => (a.tipo_analise || '') === t).length + '</span></a>').join('') + '</div>' + (an.length ? '<table><tbody>' + an.sort((a, b) => String(b.data).localeCompare(String(a.data))).slice(0, 4).map((a) => '<tr><td class="d">' + dt(a.data) + '</td><td>' + esc(a.tipo_analise || a.operacao || '') + '</td><td>' + AG.subsTags(a.subs) + '</td></tr>').join('') + '</tbody></table>' : '<p class="mut">Sem análises.</p>');
    const ult = L('atv').sort((a, b) => String(b.data).localeCompare(String(a.data))).slice(0, 8);
    const ultH = '<table><tbody>' + ult.map((a) => '<tr><td style="width:34px">' + I(AGDR.TIPO_ICON[a.tipo] || 'atividades', 24) + '</td><td class="d">' + dt(a.data) + '</td><td><b>' + esc(C.TIPOS[a.tipo] || a.tipo) + '</b><div class="mut" style="font-size:12px">' + esc(a.operacao || '') + '</div></td><td>' + AG.subsTags(a.subs) + '</td><td class="n"><button class="b s" data-act="edit-atv" data-id="' + esc(a.id) + '">Ver</button></td></tr>').join('') + '</tbody></table>';
    const alertas = al.length ? al.slice(0, 6).map((a) => '<div class="al"><span class="dot ' + a.n + '"></span><div style="flex:1"><div>' + esc(a.t) + '</div><div class="mut" style="font-size:12px">' + esc(a.a) + '</div></div></div>').join('') + (al.length > 6 ? '<p><a href="#alertas">Ver as ' + al.length + ' notificações</a></p>' : '') : '<p class="mut">Nada a assinalar.</p>';
    const hero = (base.h.match(/<section class="hero">[\s\S]*?<\/section>/) || [''])[0];
    const h1 = '<div class="dash">' + box('Estado de produção', 'Hoje · ' + fmt2.format(L('sub').reduce((t, s) => t + N(s.area_ha), 0)) + ' ha em ' + L('sub').length + ' subparcelas', estado, { link: '#exploracao' }) + box('Mapa', 'Parcelas e subparcelas', '<div id="mapa" class="map"></div>', { pad: 0, link: '#exploracao' }) + '</div>'
      + hero
      + '<div class="dash">' + box('Previsão', 'Próximos 7 dias', prev, { link: '#clima' }) + box('Atividades aplicadas', 'Desde ' + dt(desde), aplic, { link: '#atividades', r: sel }) + box('Tratamentos', 'Intervalos de segurança e recomendações', trat, { link: '#fitossanidade' }) + box('Custos aplicados', 'Por subparcela · campanha ' + C.label(y), custos, { link: '#rentabilidade' }) + box('Inventário de produtos', 'Agora', inv, { link: '#stock' }) + box('Condições de pulverização', 'Próximos 7 dias, hora a hora', pulvC, { link: '#clima' }) + box('Notificações', al.length + ' alertas', alertas, { link: '#alertas' }) + box('Análises', 'Sempre', anal, { link: '#fertilizacao' }) + '</div>'
      + box('Últimas atividades de campo', '', ultH, { link: '#atividades' });
    return { t: base.t, s: base.s, ctl: base.ctl, h: h1, after: () => { if (base.after) base.after(); mapa('mapa'); } };
  };

  // ---------- mapa (Leaflet) ----------
  AGDR.coords = (g) => {
    if (!g) return null;
    let v = g; if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { const pts = String(g).split(/[;|]/).map((p) => p.split(',').map(Number)).filter((p) => p.length === 2 && p.every(Number.isFinite)); return pts.length > 2 ? [pts] : null; } }
    if (v && v.type === 'FeatureCollection') v = v.features[0] && v.features[0].geometry;
    if (v && v.type === 'Feature') v = v.geometry;
    if (v && v.type === 'Polygon') v = v.coordinates.map((r) => r.map(([lng, lat]) => [lat, lng]));
    else if (v && v.type === 'MultiPolygon') v = v.coordinates.flatMap((p) => p.map((r) => r.map(([lng, lat]) => [lat, lng])));
    if (!Array.isArray(v)) return null;
    const plano = (a) => (Array.isArray(a) && a.length && typeof a[0] === 'number');
    let rings = plano(v[0]) ? [v] : plano((v[0] || [])[0]) ? v : (v[0] && plano(((v[0] || [])[0] || [])[0])) ? v.flat() : null;
    if (!rings) { if (v.length && v[0] && typeof v[0].lat === 'number') rings = [v.map((p) => [p.lat, p.lng != null ? p.lng : p.lon])]; else return null; }
    return rings.map((r) => r.map((p) => (Math.abs(p[0]) > 90 || (p[0] < 0 && p[1] > 20) ? [p[1], p[0]] : [p[0], p[1]])));
  };
  let LF = null;
  const carregarLeaflet = () => (window.L ? Promise.resolve() : (LF = LF || new Promise((ok, falha) => { const s = document.createElement('script'); s.src = 'vendor/leaflet/leaflet.js'; s.onload = ok; s.onerror = falha; document.head.appendChild(s); })));
  async function mapa(id, foco) {
    const el = document.getElementById(id); if (!el) return;
    try { await carregarLeaflet(); } catch (e) { el.innerHTML = '<p class="mut" style="padding:20px">Não foi possível carregar o mapa.</p>'; return; }
    if (!document.getElementById(id)) return;
    const m = window.L.map(el, { scrollWheelZoom: false });
    window.L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(m);
    const grupo = window.L.featureGroup().addTo(m);
    const add = (o, cor, peso, tipo) => { const r = AGDR.coords(o.geo); if (!r) return; const p = window.L.polygon(r, { color: cor, weight: peso, fillOpacity: tipo === 'parc' ? 0.05 : 0.3 }).addTo(grupo); p.bindTooltip(esc(o.nome) + (o.area_ha ? ' · ' + fmt3.format(N(o.area_ha)) + ' ha' : '') + (o.cultura ? ' · ' + esc(o.cultura) : '')); if (foco && foco === o.id) setTimeout(() => m.fitBounds(p.getBounds(), { maxZoom: 18 }), 50); };
    L('parc').forEach((o) => add(o, '#f5b400', 2, 'parc'));
    L('sub').forEach((o) => add(o, o.cor || '#37a864', 1.5, 'sub'));
    const c = cfg();
    if (grupo.getLayers().length) { if (!foco) m.fitBounds(grupo.getBounds(), { padding: [10, 10] }); }
    else { const lat = N(c.lat) || 39.5, lon = N(c.lon) || -8.5; m.setView([lat, lon], N(c.lat) ? 14 : 7); if (N(c.lat)) window.L.marker([lat, lon]).addTo(m).bindTooltip(esc(c.nome_exploracao || 'Exploração')); }
    setTimeout(() => m.invalidateSize(), 100);
  }
  AGDR.mapa = mapa;

  // ---------- unidade de produção ----------
  const EX = { tab: ls.get('expl_tab') || 'sub', det: '' };
  AG.ACTS['expl-tab'] = (b) => { EX.tab = b.dataset.v; EX.det = ''; ls.set('expl_tab', EX.tab); render(); };
  AG.ACTS['sub-det'] = (b) => { EX.det = b.dataset.id; render(); setTimeout(() => { const d = $('#subdet'); if (d) d.scrollIntoView({ block: 'start' }); }, 60); };
  const explBase = RENDER.exploracao;
  RENDER.exploracao = (c, h, al) => {
    const base = explBase(c, h, al);
    const tiles = '<div class="tiles">' + [['up', 'inicio', 'Unidade de produção'], ['parc', 'parcela', 'Parcelas'], ['sub', 'mapa', 'Subparcelas'], ['zona', 'zona', 'Zonas homogéneas']].map(([k, ic, t]) => '<button class="' + (EX.tab === k ? 'on' : '') + '" data-act="expl-tab" data-v="' + k + '">' + I(ic, 36) + t + '</button>').join('') + '</div>';
    let corpo = '', t = 'Unidade de produção', s = '', ctl = '';
    const area = (xs) => xs.reduce((a, x) => a + N(x.area_ha), 0);
    if (EX.tab === 'up') {
      const w = L('wcx').find((x) => x.model === 'farm');
      corpo = box(esc(c.nome_exploracao || 'A minha exploração'), [c.titular, c.nif ? 'NIF ' + c.nif : '', c.morada].filter(Boolean).map(esc).join(' · '), '<div class="det">' + [['Nome', c.nome_exploracao], ['Titular', c.titular], ['NIF', c.nif], ['NIFAP', c.nifap], ['Morada', c.morada], ['Responsável técnico', c.responsavel], ['Latitude', c.lat], ['Longitude', c.lon], ['Parcelas', L('parc').length], ['Subparcelas', L('sub').length], ['Zonas homogéneas', L('zona').length], ['Área das subparcelas', fmt2.format(area(L('sub'))) + ' ha']].map(([k, v]) => '<div><b>' + k + '</b>' + esc(v == null || v === '' ? '—' : v) + '</div>').join('') + '</div><p><a class="b" href="#definicoes">Editar os dados da exploração</a></p>' + (w ? wcDetalhes({ wc: w.campos }) : ''));
      t = 'Unidade de produção'; s = c.nome_exploracao || '';
    } else if (EX.tab === 'parc') {
      const ps = L('parc').sort((a, b) => String(a.nome).localeCompare(String(b.nome)));
      corpo = box('Parcelas', ps.length + ' parcelas · ' + fmt3.format(area(ps)) + ' ha', ps.length ? AG.tabelaGen('parc', ps, [['nome', 'Parcela'], ['parcelario', 'N.º parcelário'], [(o) => fmt3.format(N(o.area_ha)), 'Área (ha)', 1], [(o) => String(L('sub').filter((x) => x.parcela === o.nome).length), 'Subparcelas', 1], ['tipo_solo', 'Tipo de solo'], [(o) => (AGDR.coords(o.geo) ? '<span class="pos">desenhada</span>' : '—'), 'Mapa']]) : vazio('Sem parcelas', 'As parcelas agrupam subparcelas. Importe do Wisecrop ou crie uma nova.'));
      t = 'Parcelas'; ctl = '<button class="b p" data-act="new" data-col="parc">' + I('mais', 18) + 'Parcela</button>';
    } else if (EX.tab === 'zona') {
      const zs = L('zona').sort((a, b) => String(a.nome).localeCompare(String(b.nome)));
      corpo = box('Zonas homogéneas', zs.length + ' zonas', zs.length ? AG.tabelaGen('zona', zs, [['nome', 'Zona'], [(o) => AG.subsTags(o.subs), 'Subparcelas'], [(o) => fmt3.format(area((o.subs || []).map((x) => ST.data.sub.get(x)).filter(Boolean))), 'Área (ha)', 1]]) : vazio('Sem zonas homogéneas', 'Uma zona homogénea junta subparcelas tratadas da mesma maneira; no registo de campo, escolhe-as de uma vez.'));
      t = 'Zonas homogéneas'; ctl = '<button class="b p" data-act="new" data-col="zona">' + I('mais', 18) + 'Zona homogénea</button>';
    } else {
      const subs = L('sub').sort((a, b) => String(a.nome).localeCompare(String(b.nome)));
      const det = EX.det && ST.data.sub.get(EX.det);
      corpo = box('Subparcelas', subs.length + ' subparcelas · ' + fmt2.format(area(subs)) + ' ha', subs.length ? AG.tabelaGen('sub', subs, [['nome', 'Subparcela'], ['parcela', 'Parcela'], [(o) => esc(o.cultura || '') + (o.variedade ? '<div class="mut" style="font-size:12px">' + esc(o.variedade) + '</div>' : ''), 'Cultura'], [(o) => fmt3.format(N(o.area_ha)), 'Área (ha)', 1], [(o) => fmt0.format(N(o.plantas)), 'Plantas', 1], ['ano', 'Plantação'], [(o) => (o.arquivado ? '<span class="mut">Arquivada</span>' : '<span class="pos">Ativa</span>'), 'Estado']], (o) => '<button class="b s" data-act="sub-det" data-id="' + esc(o.id) + '">Detalhes</button> ') : vazio('Sem subparcelas', 'Importe do Wisecrop em Importar e cópias ou crie a primeira.'))
        + (det ? box('Detalhes · ' + esc(det.nome), esc([det.parcela, det.cultura, det.variedade].filter(Boolean).join(' · ')), '<div class="det">' + SCH.sub.f.filter(([k]) => det[k] !== undefined && det[k] !== '').map(([k, l]) => '<div><b>' + esc(l) + '</b>' + esc(k === 'setor' ? ((ST.data.setor.get(det[k]) || {}).nome || det[k]) : det[k]) + '</div>').join('') + '</div>' + (AGDR.coords(det.geo) ? '<div id="mapadet" class="map" style="height:300px;margin-top:12px"></div>' : '') + wcDetalhes(det) + '<div style="margin-top:12px">' + ANX.lista('sub', det.id) + '</div><p><button class="b" data-act="edit" data-col="sub" data-id="' + esc(det.id) + '">Editar</button></p>', { id: 'subdet' }) : '');
      t = 'Subparcelas'; ctl = '<button class="b p" data-act="new" data-col="sub">' + I('mais', 18) + 'Subparcela</button>';
    }
    const temGeo = L('sub').concat(L('parc')).some((o) => AGDR.coords(o.geo));
    return { t, s: s || base.s, ctl, h: tiles + (temGeo && EX.tab !== 'up' ? box('Mapa', 'Desenhos das parcelas e subparcelas', '<div id="mapaexp" class="map"></div>', { pad: 0 }) : '') + corpo, after: () => { mapa('mapaexp'); if (EX.det) mapa('mapadet', EX.det); } };
  };

  // ---------- mão de obra ----------
  const horasPres = (p) => { const [a, b] = [p.entrada, p.saida].map((x) => (/^\d{1,2}:\d{2}/.test(x || '') ? +x.slice(0, 2) + +x.slice(3, 5) / 60 : null)); return a != null && b != null ? Math.max(0, b - a - N(p.pausa_min) / 60) : 0; };
  RENDER.maodeobra = () => {
    const y = AG.campanhaAtual(), c = cfg();
    const ps = L('presenca').filter((p) => C.inCamp(p.data, y, c)).sort((a, b) => String(b.data).localeCompare(String(a.data)));
    const rp = AG.relGerar('maodeobra');
    return { t: 'Mão de obra', s: 'Horas por trabalhador, operação e subparcela, e presenças · campanha ' + C.label(y), ctl: AG.campSelect() + ' <button class="b p" data-act="new" data-col="presenca">' + I('mais', 18) + 'Presença</button>',
      h: box('Presenças', ps.length + ' registos · ' + fmt1.format(ps.reduce((t, p) => t + horasPres(p), 0)) + ' h', ps.length ? AG.tabelaGen('presenca', ps.slice(0, 200), [['data', 'Data'], [(o) => esc((ST.data.trab.get(o.trab) || {}).nome || '?'), 'Trabalhador'], ['entrada', 'Entrada'], ['saida', 'Saída'], [(o) => fmt1.format(horasPres(o)), 'Horas', 1], ['justificacao', 'Justificação']]) : vazio('Sem presenças', 'Registe entradas e saídas da equipa; as horas das atividades contam sozinhas no custo.')) + AG.relHtml(rp) };
  };
  // ---------- fertilização ----------
  RENDER.fertilizacao = () => {
    const y = AG.campanhaAtual(), c = cfg(); const rp = AG.relGerar('fertilizacao');
    const an = L('atv').filter((a) => a.tipo === 'analise').sort((a, b) => String(b.data).localeCompare(String(a.data)));
    const pl = L('atv').filter((a) => a.tipo === 'plano_fert' && C.inCamp(a.data, y, c));
    return { t: 'Fertilização', s: 'Nutrientes aplicados, planos de fertilização e análises · campanha ' + C.label(y), ctl: AG.campSelect() + ' <button class="b p" data-act="new-atv" data-tipo="fertilizacao">' + I('mais', 18) + 'Fertilização</button> <button class="b" data-act="new-atv" data-tipo="analise">Análise</button>',
      h: AG.relHtml(rp) + box('Planos de fertilização', pl.length + ' planos', pl.length ? '<table><tbody>' + pl.map((a) => '<tr><td class="d">' + dt(a.data) + '</td><td>' + AG.subsTags(a.subs) + '</td><td>' + esc(a.notas || '') + '</td><td class="n"><button class="b s" data-act="edit-atv" data-id="' + esc(a.id) + '">Ver</button></td></tr>').join('') + '</tbody></table>' : '<p class="mut">Sem planos nesta campanha.</p>')
        + box('Análises', an.length + ' análises (todas as campanhas)', an.length ? '<div class="scroll"><table class="stack"><thead><tr><th>Data</th><th>Tipo</th><th>Subparcelas</th><th>Laboratório</th><th>Resultados</th><th></th></tr></thead><tbody>' + an.map((a) => '<tr><td class="d">' + dt(a.data) + '</td><td>' + esc(a.tipo_analise || a.operacao || '') + '</td><td>' + AG.subsTags(a.subs) + '</td><td>' + esc(a.lab || '') + '</td><td style="white-space:pre-wrap;max-width:360px">' + esc(a.resultados || '') + '</td><td class="n"><button class="b s" data-act="edit-atv" data-id="' + esc(a.id) + '">Ver</button></td></tr>').join('') + '</tbody></table></div>' : '<p class="mut">Sem análises.</p>') };
  };
  // ---------- documentos ----------
  RENDER.documentos = () => {
    const ds = L('doc').sort((a, b) => String(b.data).localeCompare(String(a.data)));
    const ent = ds.filter((d) => d.mov === 'Entrada'), sai = ds.filter((d) => d.mov === 'Saída');
    const tab = (xs) => (xs.length ? '<div class="scroll"><table class="stack"><thead><tr><th>Data</th><th>Documento</th><th>Entidade</th><th>Itens</th><th class="n">Valor</th><th></th></tr></thead><tbody>' + xs.map((d) => '<tr><td class="d">' + dt(d.data) + '</td><td>' + esc(d.codigo || '') + '</td><td>' + esc(d.entidade || '') + '</td><td style="max-width:380px">' + esc((d.linhas || []).map((l) => l.produto + (l.quantidade ? ' ' + fmt3.format(N(l.quantidade)) + ' ' + (l.unidade || '') : '')).join('; ')) + '</td><td class="n">' + eur(N(d.valor)) + '</td><td class="n"><button class="b s" data-act="edit" data-col="doc" data-id="' + esc(d.id) + '">Ver</button></td></tr>').join('') + '</tbody></table></div>' : '<p class="mut">Sem documentos.</p>');
    return { t: 'Documentos', s: ent.length + ' de entrada (compras) e ' + sai.length + ' de saída (vendas)', h: box('Documentos de saída (vendas)', eur(sai.reduce((t, d) => t + N(d.valor), 0)), tab(sai), { pad: 0 }) + box('Documentos de entrada (compras)', eur(ent.reduce((t, d) => t + N(d.valor), 0)), tab(ent), { pad: 0 }) };
  };
  SCH.doc = { t: 'Documento', f: [['data', 'Data', 'date', 1], ['codigo', 'Código do documento'], ['mov', 'Movimento', ['Entrada', 'Saída']], ['entidade', 'Entidade'], ['valor', 'Valor (€)', 'number'], ['pago', 'Pago', ['Sim', 'Não']], ['notas', 'Notas', 'textarea']] };
  // ---------- anexos ----------
  const SEC = { atv: 'Atividades de Campo', sub: 'Subparcelas', parc: 'Parcelas', doc: 'Documentos', compra: 'Compras', venda: 'Vendas', custo: 'Custos', prod: 'Produtos', rec: 'Recomendações', '': 'Geral' };
  const FIL = { sec: '' };
  AG.ON.change.push((e) => { if (e.id === 'anx-sec') { FIL.sec = e.value; render(); return true; } return false; });
  const ligacao = (a) => { if (a.col === 'atv') { const x = ST.data.atv.get(a.rid); return x ? (C.TIPOS[x.tipo] || '') + ' de ' + dt(x.data) : ''; } const col = ST.data[a.col]; const x = col && col.get(a.rid); return x ? x.nome || x.codigo || x.desc || x.num || '' : ''; };
  RENDER.ficheiros = () => {
    const xs = L('anexo').filter((a) => !FIL.sec || (a.sec || SEC[a.col] || 'Geral') === FIL.sec).sort((a, b) => String(b.data).localeCompare(String(a.data)));
    const secs = [...new Set(L('anexo').map((a) => a.sec || SEC[a.col] || 'Geral'))].sort();
    const ext = L('anexo').filter((a) => a.url_ext && !a.idb).length, k = AG.bdCli && AG.bdCli();
    return { t: 'Anexos', s: L('anexo').length + ' ficheiros' + (ext ? ' · ' + ext + ' ainda só no Wisecrop' : ''), ctl: '<label class="b p" style="cursor:pointer">' + I('mais', 18) + 'Carregar ficheiro<input type="file" multiple data-anexo="" data-rid="" hidden></label>' + (ext ? ' <button class="b" data-act="anx-copiar">Copiar os ' + ext + ' anexos do Wisecrop</button>' : ''),
      h: (ext ? '<div class="banner">Há ' + ext + ' anexos que ainda estão nos servidores do Wisecrop. «Copiar» guarda-os neste dispositivo' + (k && k.sessao ? ' e na base de dados' : ' (e na base de dados quando entrar na sua conta)') + '.</div>' : '')
        + box('Ficheiros', 'Fotografias, faturas, análises e documentos anexados a registos e definições', '<div class="row" style="margin-bottom:12px"><select id="anx-sec" style="max-width:260px"><option value="">Todas as secções</option>' + secs.map((s) => '<option' + (s === FIL.sec ? ' selected' : '') + '>' + esc(s) + '</option>').join('') + '</select></div>' + (xs.length ? '<div class="scroll"><table class="stack"><thead><tr><th></th><th>Ficheiro</th><th>Secção</th><th>Ligado a</th><th>Data</th><th>Onde está</th><th></th></tr></thead><tbody>' + xs.map((a) => '<tr><td style="width:56px">' + (/^image\//.test(a.mime || '') || /\.(jpe?g|png|gif|webp)$/i.test(a.nome || '') ? (a.url_ext ? '<img src="' + esc(a.url_ext) + '" alt="" loading="lazy" style="width:48px;height:36px;object-fit:cover;border-radius:3px">' : I('ficheiros', 26)) : I('ficheiros', 26)) + '</td><td><a href="#" data-act="anx-abrir" data-id="' + esc(a.id) + '">' + esc(a.nome || 'anexo') + '</a>' + (a.tamanho ? '<div class="mut" style="font-size:12px">' + fmt0.format(a.tamanho / 1024) + ' KB</div>' : '') + '</td><td>' + esc(a.sec || SEC[a.col] || 'Geral') + '</td><td>' + esc(ligacao(a)) + '</td><td class="d">' + dt(a.data) + '</td><td>' + [a.idb ? 'neste dispositivo' : '', a.sb ? 'base de dados' : '', a.url_ext && !a.idb ? 'Wisecrop' : ''].filter(Boolean).join(' · ') + '</td><td class="n"><button class="b s" data-act="anx-baixar" data-id="' + esc(a.id) + '">Descarregar</button> <button class="b s d" data-act="anx-apagar" data-id="' + esc(a.id) + '">Apagar</button></td></tr>').join('') + '</tbody></table></div>' : vazio('Sem anexos', 'Junte fotografias e documentos a cada registo, ou carregue-os aqui.')), { pad: xs.length ? 0 : undefined }) };
  };
  // ---------- dados do Wisecrop ----------
  const WC = { m: '', id: '' };
  AG.ACTS['wc-m'] = (b) => { WC.m = b.dataset.v; WC.id = ''; render(); };
  AG.ACTS['wc-id'] = (b) => { WC.id = b.dataset.id; render(); };
  const NOME_MOD = { farm: 'Unidade de produção', field: 'Parcelas', crop: 'Subparcelas', homo_area: 'Zonas homogéneas', sector: 'Setores de rega', tank: 'Tanques', counter: 'Contadores', irrigation_system: 'Sistemas de rega', water_source: 'Origens da água', worker: 'Trabalhadores', worker_group: 'Grupos de trabalhadores', operation: 'Operações', justification: 'Justificações', break_motive: 'Motivos de pausa', equipment: 'Maquinaria', implement: 'Alfaias', tool: 'Ferramentas', working_width: 'Larguras de trabalho', package_type: 'Tipos de embalagem', operation_parameter: 'Parâmetros de operação', operation_parameter_category: 'Grupos de parâmetros', operation_parameter_qualifier: 'Qualificadores', harvest_objective: 'Objetivos de colheita', worker_contract: 'Contratos de mão de obra', farmware_contract: 'Contratos de equipamentos', infrastructure: 'Infraestruturas', bioclimatic: 'Bioclimáticos', catalogo: 'Catálogo de produtos', entidade: 'Entidades', contacto: 'Contactos', alerta: 'Alertas configurados', stock: 'Inventário (stock)', movimento: 'Movimentos de produtos', custo: 'Itens de custo' };
  AGDR.NOME_MOD = NOME_MOD;
  RENDER.wisecrop = () => {
    const xs = L('wcx'); const por = {}; xs.forEach((x) => (por[x.model] = por[x.model] || []).push(x));
    const m = WC.m && por[WC.m] ? WC.m : Object.keys(por)[0];
    const sel = WC.id && ST.data.wcx.get(WC.id);
    const lista = m ? por[m].sort((a, b) => String(a.nome).localeCompare(String(b.nome))) : [];
    return { t: 'Dados do Wisecrop', s: xs.length ? xs.length + ' configurações e listas importadas, com todos os campos' : 'Ainda não importou os dados completos do Wisecrop',
      h: xs.length ? '<div class="card"><div class="chips">' + Object.entries(por).sort((a, b) => (NOME_MOD[a[0]] || a[0]).localeCompare(NOME_MOD[b[0]] || b[0])).map(([k, v]) => '<button class="chip ' + (k === m ? 'on' : '') + '" data-act="wc-m" data-v="' + esc(k) + '">' + esc(NOME_MOD[k] || k) + ' (' + v.length + ')</button>').join('') + '</div></div>'
        + (sel ? box(esc(sel.nome || sel.wid), esc(NOME_MOD[sel.model] || sel.model) + ' · id Wisecrop ' + esc(sel.wid), wcDetalhes({ wc: sel.campos }).replace('<details class="full">', '<details open>') + (sel.lista ? '<p class="mut" style="font-size:12px">Linha da lista: ' + esc(sel.lista.filter(Boolean).join(' · ')) + '</p>' : '') + (sel.anexos && sel.anexos.length ? '<p>' + sel.anexos.length + ' anexos</p>' : '')) : '')
        + box(esc(NOME_MOD[m] || m), lista.length + ' registos', '<div class="scroll"><table><tbody>' + lista.slice(0, 600).map((x) => '<tr><td>' + esc(x.nome || x.wid) + '</td><td class="mut" style="font-size:12px">' + esc((x.lista || []).filter(Boolean).slice(1, 5).join(' · ').slice(0, 160)) + '</td><td class="n"><button class="b s" data-act="wc-id" data-id="' + esc(x.id) + '">Ver tudo</button></td></tr>').join('') + '</tbody></table></div>', { pad: 0 })
        : vazio('Sem dados do Wisecrop', 'Em Importar e cópias, importe o ficheiro completo do Wisecrop (todas as configurações, registos desde o primeiro e anexos).') };
  };
})();

// ---------- importação vinda do separador do Wisecrop e administração da base de dados ----------
(function () {
  const AG = window.AG, AGDR = window.AGDR; if (!AG || !AGDR) return;
  const { esc, $, toast, RENDER, VIEWS, fmt0, vazio } = AG;
  const render = () => AG.render(), I = AGDR.ICON, box = AGDR.box;
  const dt = (d) => (d ? String(d).slice(0, 16).replace('T', ' ') : '—');
  // Dados enviados pelo separador do Wisecrop (window.open + postMessage). Só se aceita essa origem e a importação pede confirmação.
  window.addEventListener('message', (e) => {
    if (e.origin !== 'https://app.wisecrop.com' || !e.data || e.data.tipo !== 'agrodr-wisecrop') return;
    AG.importarObj(e.data.dados); location.hash = 'dados'; toast('Dados do Wisecrop recebidos. Confirme a importação.');
    try { e.source.postMessage({ tipo: 'agrodr-recebido' }, e.origin); } catch (x) {}
  });
  if (window.opener) { try { window.opener.postMessage({ tipo: 'agrodr-pronto' }, 'https://app.wisecrop.com'); } catch (e) {} }

  if (!VIEWS.some((v) => v[0] === 'admin')) VIEWS.push(['admin', 'Administração']);
  const A = { estado: '', admin: null, ha: null, users: null, exps: null, ver: '', regs: null, col: '', edit: '', erro: '' };
  const k = () => (AG.bdCli ? AG.bdCli() : null);
  async function carregar() {
    const c = k(); if (!c || !c.sessao) return;
    A.estado = 'a carregar';
    try {
      A.admin = await c.rpc('e_admin');
      if (!A.admin) A.ha = await c.rpc('ha_admin');
      else { A.users = await c.rpc('admin_utilizadores'); A.exps = await c.rpc('admin_exploracoes'); }
      A.erro = '';
    } catch (e) { A.erro = e.message; }
    A.estado = 'ok'; render();
  }
  const accao = async (fn, ok) => { try { const r = await fn(); toast(String(r || ok || 'Feito.')); } catch (e) { toast('Não foi possível: ' + e.message); } A.estado = ''; render(); };
  Object.assign(AG.ACTS, {
    'adm-reclamar': () => accao(() => k().rpc('reclamar_admin')),
    'adm-admin': (b) => accao(() => k().rpc('admin_definir_admin', { alvo: b.dataset.id, sim: b.dataset.v === '1' })),
    'adm-confirmar': (b) => accao(() => k().rpc('admin_confirmar', { alvo: b.dataset.id })),
    'adm-reset': (b) => accao(() => k().recuperar(b.dataset.email), 'Enviado o e-mail para redefinir a palavra-passe.'),
    'adm-apagar': (b) => { if (b.dataset.conf !== '1') { b.dataset.conf = '1'; b.textContent = 'Confirmar apagar'; return; } accao(() => k().rpc('admin_apagar_utilizador', { alvo: b.dataset.id })); },
    'adm-apagar-exp': (b) => { if (b.dataset.conf !== '1') { b.dataset.conf = '1'; b.textContent = 'Confirmar: apagar tudo'; return; } accao(() => k().rpc('admin_apagar_exploracao', { exp: b.dataset.id })); },
    'adm-ver': async (b) => { A.ver = b.dataset.id; A.regs = null; A.col = ''; A.edit = ''; render(); try { A.regs = await k().puxar(A.ver, ''); } catch (e) { A.regs = []; toast('Erro: ' + e.message); } render(); },
    'adm-col': (b) => { A.col = b.dataset.v; A.edit = ''; render(); },
    'adm-edit': (b) => { A.edit = b.dataset.id; render(); },
    'adm-del-reg': async (b) => { const r = (A.regs || []).find((x) => x.colecao + '|' + x.id === b.dataset.id); if (!r) return; await accao(() => k().empurrar(A.ver, [{ colecao: r.colecao, id: r.id, dados: {}, atualizado: new Date().toISOString(), apagado: true }]), 'Registo apagado.'); r.apagado = true; render(); },
  });
  AG.ON.change.push(async (e) => {
    if (!e.dataset || !e.dataset.admMembro) return false;
    const [exp, alvo] = e.dataset.admMembro.split('|');
    await accao(() => k().rpc('admin_membro', { exp, alvo, papel_novo: e.value || null }));
    return true;
  });
  AG.ON.submit.fadmnovo = async (f) => {
    const email = f.elements.email.value.trim(), senha = f.elements.senha.value, exp = f.elements.exp.value, papel = f.elements.papel.value;
    if (!email || senha.length < 6) { toast('Indique o e-mail e uma palavra-passe com pelo menos 6 caracteres.'); return; }
    await accao(async () => { const id = await k().criarConta(email, senha); if (!id) throw new Error('o Supabase não devolveu o utilizador'); await k().rpc('admin_confirmar', { alvo: id }); if (exp) await k().rpc('admin_membro', { exp, alvo: id, papel_novo: papel }); return 'Utilizador ' + email + ' criado.' + (exp ? ' Já tem acesso à exploração.' : ''); });
  };
  AG.ON.submit.fadmreg = async (f) => {
    const r = (A.regs || []).find((x) => x.colecao + '|' + x.id === A.edit); if (!r) return;
    let dados; try { dados = JSON.parse(f.elements.json.value); } catch (e) { toast('JSON inválido: ' + e.message); return; }
    await accao(() => k().empurrar(A.ver, [{ colecao: r.colecao, id: r.id, dados, atualizado: new Date().toISOString(), apagado: false }]), 'Registo gravado.');
    r.dados = dados; A.edit = ''; render();
  };
  const PAP = ['', 'leitor', 'editor', 'dono'];
  RENDER.admin = () => {
    const c = k();
    const t = 'Administração', s = 'Utilizadores, acessos e todos os dados da base de dados';
    if (!c) return { t, s, h: box('Base de dados por ligar', '', '<p>Ligue primeiro a base de dados em <a href="#definicoes">Automatismos e conta</a>.</p>') };
    if (!c.sessao) return { t, s, h: box('Entre na sua conta', '', '<p>A administração só está disponível depois de entrar na conta em <a href="#definicoes">Automatismos e conta</a>.</p>') };
    if (!A.estado) carregar();
    if (A.admin == null) return { t, s, h: '<p class="mut">A verificar as permissões…</p>' + (A.erro ? '<p class="neg">' + esc(A.erro) + '</p>' : '') };
    if (!A.admin) return { t, s, h: box('Sem permissão de administrador', '', A.ha === false ? '<p>Ainda não há nenhum administrador nesta base de dados. Quem carregar primeiro no botão fica administrador.</p><button class="b p" data-act="adm-reclamar">Tornar-me administrador</button>' : '<p>Só os administradores veem esta página. Peça acesso a um administrador.</p>') };
    const us = A.users || [], es = A.exps || [];
    const exSel = '<select name="exp"><option value="">— sem exploração —</option>' + es.map((x) => '<option value="' + esc(x.id) + '">' + esc(x.nome) + '</option>').join('') + '</select>';
    let h = '<div class="kpis">' + AG.kpi('Utilizadores', String(us.length)) + AG.kpi('Administradores', String(us.filter((u) => u.admin).length)) + AG.kpi('Explorações', String(es.length)) + AG.kpi('Registos', fmt0.format(es.reduce((t2, x) => t2 + Number(x.registos || 0), 0))) + '</div>';
    h += box('Utilizadores e acessos', 'As palavras-passe ficam cifradas pelo Supabase e nunca são mostradas', '<div class="scroll"><table class="stack"><thead><tr><th>Utilizador</th><th>Criado</th><th>Último acesso</th><th>Conta</th><th>Explorações e papel</th><th></th></tr></thead><tbody>' + us.map((u) => '<tr><td><b>' + esc(u.email) + '</b>' + (u.admin ? ' <span class="tag pos">administrador</span>' : '') + '</td><td class="d">' + dt(u.criado_em) + '</td><td class="d">' + dt(u.ultimo_acesso) + '</td><td>' + (u.confirmado ? '<span class="pos">confirmada</span>' : '<button class="b s" data-act="adm-confirmar" data-id="' + esc(u.id) + '">Confirmar</button>') + '</td><td>' + es.map((x) => { const m = (u.exploracoes || []).find((y) => y.id === x.id); return '<div class="row" style="gap:6px;margin:2px 0"><span style="font-size:12px;min-width:120px">' + esc(x.nome) + '</span><select data-adm-membro="' + esc(x.id + '|' + u.id) + '" style="width:auto;min-height:28px;font-size:12px">' + PAP.map((p) => '<option value="' + p + '"' + ((m ? m.papel : '') === p ? ' selected' : '') + '>' + (p || 'sem acesso') + '</option>').join('') + '</select></div>'; }).join('') + '</td><td class="n"><button class="b s" data-act="adm-admin" data-id="' + esc(u.id) + '" data-v="' + (u.admin ? '0' : '1') + '">' + (u.admin ? 'Retirar admin' : 'Tornar admin') + '</button> <button class="b s" data-act="adm-reset" data-email="' + esc(u.email) + '">Redefinir palavra-passe</button> <button class="b s d" data-act="adm-apagar" data-id="' + esc(u.id) + '">Apagar</button></td></tr>').join('') + '</tbody></table></div>', { pad: 0 });
    h += box('Criar utilizador', 'A conta fica confirmada e com acesso à exploração escolhida', '<form id="fadmnovo" class="row" style="align-items:flex-end;gap:10px"><label style="flex:2;min-width:200px">E-mail<input name="email" type="email" autocomplete="off"></label><label style="flex:1;min-width:160px">Palavra-passe temporária<input name="senha" type="password" autocomplete="new-password"></label><label style="flex:1;min-width:160px">Exploração' + exSel + '</label><label style="width:130px">Papel<select name="papel"><option>editor</option><option>leitor</option><option>dono</option></select></label><button class="b p" type="submit">Criar</button></form>');
    h += box('Explorações e dados', 'Abra uma exploração para ver, editar ou apagar qualquer registo', es.length ? '<table class="stack"><thead><tr><th>Exploração</th><th>Dono</th><th class="n">Membros</th><th class="n">Registos</th><th>Última alteração</th><th></th></tr></thead><tbody>' + es.map((x) => '<tr><td><b>' + esc(x.nome) + '</b></td><td>' + esc(x.dono || '') + '</td><td class="n">' + x.membros + '</td><td class="n">' + fmt0.format(Number(x.registos || 0)) + '</td><td class="d">' + dt(x.ultima_alteracao) + '</td><td class="n"><button class="b s p" data-act="adm-ver" data-id="' + esc(x.id) + '">Ver dados</button> <button class="b s d" data-act="adm-apagar-exp" data-id="' + esc(x.id) + '">Apagar</button></td></tr>').join('') + '</tbody></table>' : '<p class="mut">Ainda não há explorações.</p>', { pad: es.length ? 0 : undefined });
    if (A.ver) {
      const ex = es.find((x) => x.id === A.ver) || {};
      if (!A.regs) h += box('Dados de ' + esc(ex.nome || ''), '', '<p class="mut">A carregar…</p>');
      else {
        const vivos = A.regs.filter((r) => !r.apagado), cols = {}; vivos.forEach((r) => { cols[r.colecao] = (cols[r.colecao] || 0) + 1; });
        const col = A.col && cols[A.col] ? A.col : Object.keys(cols)[0];
        const NM = { ...AGDR.NOMES, sub: 'Subparcelas', atv: 'Atividades', prod: 'Produtos', compra: 'Compras', venda: 'Vendas', custo: 'Custos', inv: 'Investimentos', trab: 'Trabalhadores', maq: 'Máquinas', tarefa: 'Tarefas', setor: 'Setores', ent: 'Entidades', parc: 'Parcelas', zona: 'Zonas', rec: 'Recomendações', regra: 'Alertas', anexo: 'Anexos', presenca: 'Presenças', doc: 'Documentos', wcx: 'Wisecrop', cfg: 'Definições', receita: 'Receitas' };
        const lista = vivos.filter((r) => r.colecao === col).slice(0, 400);
        const ed = A.edit && vivos.find((r) => r.colecao + '|' + r.id === A.edit);
        h += box('Dados de ' + esc(ex.nome || ''), vivos.length + ' registos', '<div class="chips" style="margin-bottom:10px">' + Object.entries(cols).sort().map(([c2, n]) => '<button class="chip ' + (c2 === col ? 'on' : '') + '" data-act="adm-col" data-v="' + esc(c2) + '">' + esc(NM[c2] || c2) + ' (' + n + ')</button>').join('') + '</div>'
          + (ed ? '<form id="fadmreg" style="margin-bottom:12px"><p class="mut" style="margin:0 0 6px">' + esc(ed.colecao + ' / ' + ed.id) + '</p><textarea name="json" style="min-height:260px;font-family:monospace;font-size:12px">' + esc(JSON.stringify(ed.dados, null, 2)) + '</textarea><div class="row" style="margin-top:8px"><button class="b p" type="submit">Gravar alterações</button><button class="b" type="button" data-act="adm-edit" data-id="">Fechar</button></div></form>' : '')
          + '<div class="scroll"><table><tbody>' + lista.map((r) => { const d = r.dados || {}; return '<tr><td>' + esc(d.nome || d.titulo || d.desc || d.codigo || d.num || (d.data ? d.data + ' · ' + (d.tipo || '') : r.id)) + '</td><td class="mut" style="font-size:12px">' + esc(r.id) + '</td><td class="d">' + dt(r.atualizado) + '</td><td class="n"><button class="b s" data-act="adm-edit" data-id="' + esc(r.colecao + '|' + r.id) + '">Editar</button> <button class="b s d" data-act="adm-del-reg" data-id="' + esc(r.colecao + '|' + r.id) + '">Apagar</button></td></tr>'; }).join('') + '</tbody></table></div>');
      }
    }
    return { t, s, h: h + (A.erro ? '<p class="neg">' + esc(A.erro) + '</p>' : ''), ctl: '<button class="b" data-act="adm-recarregar">Atualizar</button>' };
  };
  AG.ACTS['adm-recarregar'] = () => { A.estado = ''; A.admin = null; render(); };
})();
