// AgroDR — painel, recomendações, alertas configuráveis, anexos, mão de obra, fertilização,
// unidade de produção (parcelas, subparcelas, zonas homogéneas e mapa), documentos e dados do sistema anterior.
(function () {
  const AG = window.AG, AGDR = window.AGDR; if (!AG || !AGDR) return;
  const { esc, $, L, S, cfg, hoje, gravar, apagar, toast, RENDER, VIEWS, SCH, fmt0, fmt1, fmt2, fmt3, eur, kpi, vazio, ls, N, uid } = AG;
  const render = () => AG.render();
  const I = AGDR.ICON;
  const dt = (d) => (d ? String(d).slice(0, 10).split('-').reverse().join('/') : '');
  const ST = AG.ST;
  ['recomendacoes', 'Recomendações', 'fertilizacao', 'Fertilização', 'maodeobra', 'Mão de obra', 'ficheiros', 'Anexos', 'alertascfg', 'Alertas', 'documentos', 'Documentos', 'importados', 'Importar dados'].forEach((x, i, a) => { if (i % 2 === 0 && !VIEWS.some((v) => v[0] === x)) VIEWS.push([x, a[i + 1]]); });
  const box = (titulo, sub, corpo, o) => '<section class="box"' + (o && o.id ? ' id="' + o.id + '"' : '') + '><div class="bh"><div><h2>' + titulo + (o && o.link ? ' <a href="' + o.link + '" aria-label="Abrir">' + '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="3"><path d="M9 6l6 6-6 6"/></svg></a>' : '') + '</h2>' + (sub ? '<div class="sub">' + sub + '</div>' : '') + '</div>' + (o && o.r ? '<div class="r">' + o.r + '</div>' : '') + '</div><div class="bb"' + (o && o.pad === 0 ? ' style="padding:0"' : '') + '>' + corpo + '</div></section>';
  AGDR.box = box;

  // ---------- moldura ----------
  // Barra de ferramentas de cada menu (como no sistema de referência): atalhos próprios + «Relatório» e «Anexos» desse menu.
  const TOOLS = {
    atividades: [['definicoes', 'Definições']],
    fitossanidade: [['sifito', 'SIFITO'], ['recomendacoes', 'Recomendações']],
    rentabilidade: [['custos', 'Outros custos'], ['documentos', 'Documentos']],
    custos: [['documentos', 'Documentos']],
    vendas: [['documentos', 'Documentos']],
    stock: [['catalogos', 'Produtos (Definições)'], ['sifito', 'SIFITO']],
    rega: [['clima', 'Previsão'], ['cfgrega', 'Definições']],
    painel: [],
    clima: [['definicoes', 'Definições']],
    maodeobra: [['recursos', 'Definições']],
    exploracao: [['importados', 'Importar dados']],
  };
  const secDe = (v) => { if (v === 'relatorios') return AG.relSec ? AG.relSec() : ''; if (v === 'ficheiros') return FIL.g || ''; const m = AGDR.MENU.find((x) => x[2].includes(v)); return m ? m[0] : ''; };
  AGDR.secDe = secDe;
  let RELAB = false;
  const TIC = { cfgrega: 'definicoes', exploracao: 'definicoes', relatorios: 'relatorios', ficheiros: 'ficheiros', definicoes: 'definicoes', suporte: 'suporte', sifito: 'livro', recomendacoes: 'recomendacao', custos: 'custos', documentos: 'atividades', clima: 'clima', recursos: 'maodeobra', importados: 'mapa', importar: 'ficheiros' };
  // Todas as listas com o mesmo desenho: «Detalhes» de cada registo à esquerda (ao lado dos 3 pontos, quando há).
  const detEsquerda = () => document.querySelectorAll('#view table').forEach((t) => {
    if (t.dataset.ac || t.querySelector('td.ac')) return; t.dataset.ac = '1';
    const linhas = [...t.querySelectorAll(':scope > tbody > tr')]; if (!linhas.length) return;
    const achar = (tr) => { const td = tr.lastElementChild; if (!td) return null; const bs = [...td.querySelectorAll('button, a.b')]; return bs.find((b) => /^(Editar|Detalhes|Ver|Abrir)\b/.test(b.textContent.trim())) || null; };
    const com = linhas.filter((tr) => achar(tr)); if (com.length < Math.max(1, linhas.length / 2)) return;
    const hr = t.querySelector(':scope > thead > tr'); if (hr) hr.insertAdjacentHTML('afterbegin', '<th style="width:1%"></th>');
    let vazias = 0;
    linhas.forEach((tr) => { const b = achar(tr), td = document.createElement('td'); td.className = 'ac'; if (b) { const ult = tr.lastElementChild; b.classList.add('bdet'); if (/^(Editar|Ver|Detalhes)\b/.test(b.textContent.trim()) && !/›/.test(b.textContent)) b.textContent = 'Detalhes ›'; td.appendChild(b); if (!ult.textContent.trim() && !ult.querySelector('button, a, input, select')) { ult.remove(); vazias++; } } tr.insertBefore(td, tr.firstElementChild); });
    if (vazias === linhas.length && hr && hr.lastElementChild && !hr.lastElementChild.textContent.trim()) hr.lastElementChild.remove();
    else if (vazias) linhas.forEach((tr) => { if (tr.children.length < (hr ? hr.children.length : 0)) tr.insertAdjacentHTML('beforeend', '<td></td>'); });
  });
  AGDR.detEsquerda = detEsquerda;
  // Listas compridas: 10 registos por página, com escolha de 25, 50 ou 100 (a mesma escolha vale para todas as listas).
  const PAGS = {};
  function paginar() {
    const por = () => Number(AG.ls.get('por_pag')) || 10;
    // tabelas e listas de cartões (data-pag-lista: cada filho é um registo)
    [...document.querySelectorAll('#view table:not(.reg):not(.gantt):not(.lp-t), #view [data-pag-lista]')].forEach((t, ti) => {
      if (t.closest('dialog') || t.dataset.pag || t.dataset.semPag) return;
      const linhas = t.tagName === 'TABLE' ? [...t.querySelectorAll(':scope > tbody > tr')] : [...t.children];
      if (linhas.length <= 10) return;
      t.dataset.pag = '1';
      const chave = location.hash + '#' + ti;
      const nav = document.createElement('div'); nav.className = 'pag-nav';
      const sc = t.closest('.scroll') || t; sc.insertAdjacentElement('afterend', nav);
      const mostrar = () => {
        const n = por(), np = Math.max(1, Math.ceil(linhas.length / n)); let p = Math.min(PAGS[chave] || 0, np - 1); PAGS[chave] = p;
        linhas.forEach((tr, i) => { tr.hidden = i < p * n || i >= (p + 1) * n; });
        nav.innerHTML = '<label class="mut">Mostrar <select class="pag-por" aria-label="Registos por página">' + [10, 25, 50, 100].map((x) => '<option' + (x === n ? ' selected' : '') + '>' + x + '</option>').join('') + '</select> registos</label>'
          + '<span class="mut">' + (p * n + 1) + '–' + Math.min(linhas.length, (p + 1) * n) + ' de ' + linhas.length + '</span>'
          + '<span class="pag-bt"><button type="button" class="b s" data-d="-1"' + (p ? '' : ' disabled') + ' aria-label="Página anterior">‹</button><span class="mut">' + (p + 1) + ' / ' + np + '</span><button type="button" class="b s" data-d="1"' + (p + 1 < np ? '' : ' disabled') + ' aria-label="Página seguinte">›</button></span>';
      };
      nav.addEventListener('click', (e) => { const b = e.target.closest('button[data-d]'); if (!b) return; PAGS[chave] = (PAGS[chave] || 0) + Number(b.dataset.d); mostrar(); });
      nav.addEventListener('change', (e) => { if (!e.target.classList.contains('pag-por')) return; e.stopPropagation(); AG.ls.set('por_pag', Number(e.target.value)); PAGS[chave] = 0; mostrar(); });
      mostrar();
    });
  }
  AGDR.paginar = paginar;
  AGDR.after = (v) => {
    setTimeout(detEsquerda, 0); setTimeout(paginar, 0);
    const c = cfg();
    const bl = $('#brandlogo'); if (bl && !bl.innerHTML) bl.innerHTML = AGDR.LOGO;
    const bi = $('#bellic'); if (bi && !bi.innerHTML) bi.innerHTML = I('sino', 22);
    const ap = $('#apps'); if (ap) ap.innerHTML = [['painel', 'inicio', 'Produção'], ['atividades', 'atividades', 'Atividades'], ['sifito', 'livro', 'SIFITO']].map(([k, ic, t]) => '<a href="#' + k + '" class="' + (k === v ? 'on' : '') + '">' + I(ic, 20) + '<span>' + t + '</span></a>').join('');
    // nome da unidade de exploração aberta; com conta, abre a lista para mudar ou criar outra unidade
    const fm = $('#farm'); if (fm) { const u = AGDR.minhaUnidade && AGDR.minhaUnidade(), nm = AG.DEMO ? 'Quinta de Demonstração' : c.nome_exploracao || (u && u.nome) || 'A minha exploração'; fm.innerHTML = AG.modo && AG.modo() === 'admin' && AG.eAdmin && AG.eAdmin() ? esc('Administração do site') : ls.get('sb_sess') && !AG.DEMO && !AG.APOIO && AGDR.farmHTML ? AGDR.farmHTML(nm) : esc(nm); }
    const ac = $('#acts'); if (ac && !ac.dataset.ok) { ac.dataset.ok = '1'; ac.innerHTML = '<button class="b blue" data-act="nova-rec">' + I('recomendacao', 18) + '<span>Nova Recomendação</span></button><div class="novo"><button class="b p" data-ui="novo">' + I('mais', 18) + '<span>Novo registo</span></button><div class="dropmenu" id="menunovo" hidden><div class="t">Atividades de Campo</div>' + Object.entries(C.TIPOS_NOVO || C.TIPOS).map(([k, t]) => '<button data-act="new-atv" data-tipo="' + k + '">' + I(AGDR.TIPO_ICON[k], 22) + t + '</button>').join('') + '<div class="t">Gestão</div><button data-act="doc-ler" data-mov="Entrada">' + I('ler', 22) + 'Ler fatura (PDF, foto ou código QR)</button><button data-act="doc-novo" data-mov="Entrada">' + I('fatura', 22) + 'Documento de compra</button><button data-act="doc-novo" data-mov="Saída">' + I('colheita', 22) + 'Documento de venda</button><button data-act="guia-nova">' + I('colheita', 22) + 'Guia de remessa</button><button data-act="new" data-col="custo">' + I('custos', 22) + 'Custo</button><button data-act="new" data-col="tarefa">' + I('atividades', 22) + 'Tarefa</button></div></div>'; }
    const av = $('#avatar'); if (av && !AG.DEMO && AGDR.contaAvatar) AGDR.contaAvatar(); else if (av && !AG.DEMO) { const s = ls.get('sb_sess'); av.textContent = s && s.user && s.user.email ? s.user.email.slice(0, 2).toUpperCase() : 'DR'; }
    const g = secDe(v), semBarra = /^(relatorios|ficheiros|entrada|alertas|admin)$/.test(v);
    const tl = $('#tools'); if (tl) tl.innerHTML = (TOOLS[v] || []).filter(([k]) => AGDR.podeVer(k)).map(([k, t]) => '<a href="#' + k + '"><span class="tic">' + I(TIC[k] || 'atividades', 20, 'duo') + '</span>' + t + '</a>').join('')
      + (!semBarra && AG.REL_GRUPOS && AG.REL_GRUPOS[g] ? '<div class="relw"><button type="button" data-act="tool-relm" aria-expanded="' + RELAB + '"><span class="tic">' + I('relatorios', 20, 'duo') + '</span>Relatório</button>' + (RELAB ? AG.relCaixa(g) : '') + '</div>' : '')
      + (!semBarra && g ? '<a href="#ficheiros" data-act="tool-anx" data-g="' + g + '"><span class="tic">' + I('ficheiros', 20, 'duo') + '</span>Anexos</a>' : '');
    RELAB = false;
  };
  AG.ACTS['tool-relm'] = () => { AG.relModal(secDe(location.hash.slice(1).split(/[?&]/)[0] || 'painel')); };
  document.addEventListener('click', (e) => { if (!e.target.closest('.relw')) document.querySelectorAll('.relpop').forEach((x) => x.remove()); });
  AG.ACTS['tool-anx'] = (b, ev) => { ev.preventDefault(); FIL.g = b.dataset.g || ''; FIL.sec = ''; if (location.hash !== '#ficheiros') location.hash = 'ficheiros'; else render(); };

  // ---------- esquemas novos ----------
  const TIPOS_TXT = Object.values(C.TIPOS);
  Object.assign(SCH, {
    parc: { t: 'Parcela', f: [['nome', 'Nome', 'text', 1], ['parcelario', 'N.º de parcelário (IFAP)'], ['area_ha', 'Área (ha)', 'number'], ['tipo_solo', 'Tipo de solo'], ['lat', 'Latitude', 'number'], ['lon', 'Longitude', 'number'], ['visivel', 'Visível', ['Sim', 'Não']], ['notas', 'Notas', 'textarea']] },
    zona: { t: 'Zona homogénea', f: [['nome', 'Nome', 'text', 1], ['subs', 'Subparcelas', 'subs'], ['cor', 'Cor', 'color'], ['visivel', 'Visível', ['Sim', 'Não']], ['notas', 'Notas', 'textarea']] },
    rec: { t: 'Recomendação', f: [['data', 'Data', 'date', 1], ['num', 'N.º de recomendação'], ['tipo', 'Atividade recomendada', TIPOS_TXT], ['subs', 'Subparcelas', 'subs'], ['produtos', 'Produtos e doses', 'textarea'], ['alvo', 'Alvo (praga, doença, objetivo)'], ['tecnico', 'Técnico'], ['validade', 'Aplicar até', 'date'], ['estado', 'Estado', ['Pendente', 'Aceite', 'Aplicada', 'Rejeitada']], ['notas', 'Notas', 'textarea']] },
    regra: { t: 'Alerta', f: [['nome', 'Nome do alerta', 'text', 1], ['parametro', 'Parâmetro', ['Temperatura mínima prevista (°C)', 'Temperatura máxima prevista (°C)', 'Vento máximo previsto (km/h)', 'Chuva prevista num dia (mm)', 'Stock de um produto', 'Custos dos últimos 12 meses (€)', 'Dias sem observações numa subparcela', 'Dias sem atividades registadas', 'Água de rega nos últimos 12 meses (m³)'], 1], ['condicao', 'Condição', ['abaixo de', 'acima de'], 1], ['valor', 'Valor', 'number', 1], ['prod', 'Produto (para o stock)', 'ref:prod'], ['sub', 'Subparcela (opcional)', 'ref:sub'], ['nivel', 'Gravidade', ['Aviso', 'Grave', 'Informação']], ['mensagem', 'Mensagem'], ['ativo', 'Ativo', ['Sim', 'Não']]] },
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
      if (k && k.sessao && conf && conf.exp && !o.sb) { try { o.sb = await k.enviarFicheiro(this.caminho(conf.exp, o), blob, o.mime); } catch (e) {} } // sem rede: segue com enviarPendentes
      return gravar('anexo', o);
    },
    caminho: (exp, a) => exp + '/' + a.idb + '-' + String(a.nome || 'ficheiro').replace(/[^\w.-]+/g, '_').slice(0, 80),
    async adicionar(file, col, rid, sec) { return this.guardar({ nome: file.name, mime: file.type, col: col || '', rid: rid || '', sec: sec || '', data: hoje(), origem: 'Carregado' }, file); },
    async abrir(id, baixar) { const a = ST.data.anexo.get(id); if (!a) return; try { const b = await this.blob(a); if (baixar) { await AG.descarregar(a.nome || 'anexo', b); return; } const u = URL.createObjectURL(b); window.open(u, '_blank', 'noopener'); setTimeout(() => URL.revokeObjectURL(u), 60000); } catch (e) { toast('Não foi possível abrir o anexo: ' + e.message); } },
    // registo ainda por guardar: os ficheiros escolhidos ficam à espera e juntam-se quando o registo for gravado
    pend: null,
    pendHtml(col) { const fs = (this.pend && this.pend.files) || []; return '<div class="anx" style="margin:6px 0">' + (fs.length ? fs.map((f, i) => '<span class="anx-p"><span class="fi">' + I('ficheiros', 30) + '</span>' + esc(f.name) + ' <button type="button" class="b s" data-act="anx-pend-x" data-i="' + i + '" aria-label="Retirar ' + esc(f.name) + '">×</button></span>').join('') : '<span class="mut" style="font-size:13px">Sem anexos. Os ficheiros que escolher juntam-se ao registo quando o guardar.</span>') + '</div><input type="file" multiple data-anexo="' + esc(col || '') + '" data-rid="" data-pend="1" style="border:0">'; },
    lista(col, rid) {
      const xs = rid ? this.de(col, rid) : [];
      return '<div class="full"><span class="mut" style="font-size:13px">' + I('ficheiros', 16) + ' Anexos</span>' + (rid ? '<div class="anx" style="margin:6px 0">' + (xs.length ? xs.map((a) => '<a href="#" data-act="anx-abrir" data-id="' + esc(a.id) + '">' + (/^image\//.test(a.mime || '') && a.url_ext ? '<img src="' + esc(a.url_ext) + '" alt="" loading="lazy">' : '<span class="fi">' + I('ficheiros', 30) + '</span>') + esc(a.nome || 'anexo') + '</a>').join('') : '<span class="mut" style="font-size:13px">Sem anexos.</span>') + '</div><input type="file" multiple data-anexo="' + esc(col) + '" data-rid="' + esc(rid) + '" style="border:0">' : (ANX.pend = { col: col || '', files: [] }, ANX.pendHtml(col))) + '</div>';
    },
    async copiarExternos(prog) {
      const xs = L('anexo').filter((a) => a.url_ext && !a.idb && !a.sb); let n = 0, f = 0;
      for (const a of xs) { try { const r = await fetch(a.url_ext); if (!r.ok) throw new Error(r.status); await this.guardar(a, await r.blob()); n++; } catch (e) { f++; } if (prog) prog(n, f, xs.length); }
      return { n, f, total: xs.length };
    },
    // Anexos guardados só neste dispositivo (escolhidos sem rede ou antes de entrar na conta): seguem para a conta
    // depois de cada sincronização, um de cada vez, para ficarem protegidos e abrirem nos outros dispositivos.
    porEnviar() { return L('anexo').filter((a) => a.idb && !a.sb); },
    recusados: new Map(), // id -> motivo, até recarregar a página
    async enviarPendentes(prog) {
      const k = AG.bdCli && AG.bdCli(), exp = ((AG.bdConf && AG.bdConf()) || {}).exp, r = { n: 0, f: 0, total: 0 };
      if (this.aEnviar || AG.DEMO || !k || !k.sessao || !exp || navigator.onLine === false) return r;
      const xs = this.porEnviar().filter((a) => !this.recusados.has(a.id) && (!AGDR.podeGravar || AGDR.podeGravar('anexo', a))); r.total = xs.length; if (!xs.length) return r;
      const enviar = async () => {
        for (const a of xs) {
          const b = await AG.IDB.get(a.idb, 'ficheiros').catch(() => null);
          if (!b) { this.recusados.set(a.id, 'o envio faz-se no equipamento onde o ficheiro foi escolhido'); r.f++; continue; }
          let sb;
          try { sb = await k.enviarFicheiro(this.caminho(exp, a), b, a.mime || b.type); }
          catch (e) { if (!e.status || e.status === 401 || e.status === 429 || e.status >= 500) break; this.recusados.set(a.id, e.message); r.f++; continue; } // sem rede ou sessão: tenta na próxima vez
          if (AG.bdConf().exp !== exp) break; // mudou de unidade a meio
          const x = ST.data.anexo.get(a.id); if (x && !x.sb) await gravar('anexo', { ...x, sb, tamanho: b.size });
          r.n++; if (prog) prog(r.n, r.f, r.total);
        }
      };
      this.aEnviar = true;
      try { if (navigator.locks) await navigator.locks.request('agrodr-anexos', { ifAvailable: true }, (l) => (l ? enviar() : null)); else await enviar(); } finally { this.aEnviar = false; }
      return r;
    },
  });
  AG.ACTS['anx-pend-x'] = (b) => { if (!ANX.pend) return; ANX.pend.files.splice(+b.dataset.i, 1); const bx = b.closest('.full'); if (bx) { const cab = bx.querySelector('.mut'); bx.innerHTML = (cab ? cab.outerHTML : '') + ANX.pendHtml(ANX.pend.col); } };
  AG.HOOK.gravou.push((col, id) => { const p = ANX.pend; if (!p || !p.files.length || col === 'anexo' || (p.col && p.col !== col)) return; ANX.pend = null; (async () => { for (const f of p.files) await ANX.adicionar(f, col, id, ''); toast(p.files.length + (p.files.length === 1 ? ' anexo junto' : ' anexos juntos') + ' ao registo.'); })(); });
  AG.ACTS['anx-abrir'] = (b, ev) => { ev.preventDefault(); ANX.abrir(b.dataset.id); };
  AG.ACTS['anx-baixar'] = (b) => ANX.abrir(b.dataset.id, true);
  AG.ACTS['anx-apagar'] = async (b) => { const a = ST.data.anexo.get(b.dataset.id); if (!a) return; if (a.idb) await AG.IDB.del(a.idb, 'ficheiros'); const k = AG.bdCli && AG.bdCli(); if (a.sb && k && k.sessao) { try { await k.apagarFicheiro(a.sb); } catch (e) {} } await apagar('anexo', a.id); };
  AG.ACTS['anx-enviar'] = async (b) => { b.disabled = true; ANX.recusados.clear(); const r = await ANX.enviarPendentes((n, f, t) => { b.textContent = 'A enviar… ' + (n + f) + ' de ' + t; }); toast(r.total ? r.n + ' de ' + r.total + ' anexos enviados para a sua conta.' : ANX.aEnviar ? 'O envio já está a decorrer.' : 'Não há anexos por enviar.'); render(); };
  AG.ACTS['anx-copiar'] = async (b) => { b.disabled = true; const r = await ANX.copiarExternos((n, f, t) => { b.textContent = 'A copiar… ' + (n + f) + ' de ' + t; }); toast(r.n + ' anexos copiados para o AgroDR' + (r.f ? ', ' + r.f + ' falharam' : '') + '.'); render(); };
  AG.ON.change.push(async (e) => {
    if (!(e.matches && e.matches('input[type=file][data-anexo]'))) return false;
    const files = [...e.files]; if (!files.length) return true;
    if (e.dataset.pend && ANX.pend) { ANX.pend.files.push(...files); const bx = e.closest('.full'); if (bx) { const cab = bx.querySelector('.mut'); bx.innerHTML = (cab ? cab.outerHTML : '') + ANX.pendHtml(ANX.pend.col); } return true; }
    for (const f of files) await ANX.adicionar(f, e.dataset.anexo, e.dataset.rid, e.dataset.sec || '');
    toast(files.length + ' anexo(s) guardado(s).');
    const box = e.closest('.full'); if (box) box.outerHTML = ANX.lista(e.dataset.anexo, e.dataset.rid);
    return true;
  });
  // Anexos e campos extra nos formulários.
  AG.extraForm = (col, o) => (col === 'anexo' ? '' : ANX.lista(col, o.id) + wcDetalhes(o));
  AGDR.extraAtv = (a) => '<label>Hora de início<input name="hora_ini" type="time" value="' + esc(a.hora_ini || '') + '"></label><label>Data de fim<input name="data_fim" type="date" value="' + esc(a.data_fim || '') + '"></label><label>Hora de fim<input name="hora_fim" type="time" value="' + esc(a.hora_fim || '') + '"></label>'
    + '<label>N.º de recomendação<input name="rec_num" value="' + esc(a.rec_num || '') + '"></label><label>Responsável pela decisão<input name="responsavel" value="' + esc(a.responsavel || '') + '"></label>'
    + (a.tipo === 'pulverizacao' ? '<label>Nebulosidade<select name="nebulosidade">' + ['', 'Céu limpo', 'Pouco nublado', 'Nublado', 'Céu muito nublado'].map((x) => '<option' + (a.nebulosidade === x ? ' selected' : '') + '>' + x + '</option>').join('') + '</select></label><label>Destino do excedente de calda<input name="exc_destino" value="' + esc(a.exc_destino || '') + '"></label><label>Excedente de calda (L)<input name="exc_q" type="number" step="any" value="' + esc(a.exc_q || '') + '"></label>' : '')
    + '<label>Incluir no relatório<select name="exportavel"><option' + (a.exportavel !== 'Não' ? ' selected' : '') + '>Sim</option><option' + (a.exportavel === 'Não' ? ' selected' : '') + '>Não</option></select></label>'
    + ANX.lista('atv', a.id) + wcDetalhes(a);
  function wcDetalhes(o) {
    if (!o || !o.wc || typeof o.wc !== 'object') return '';
    const ks = Object.entries(o.wc).filter(([k, v]) => v !== '' && v != null && !(Array.isArray(v) && !v.length));
    if (!ks.length) return '';
    return '<details class="full"><summary class="mut" style="cursor:pointer;font-size:13px">Detalhes da importação (' + ks.length + ' campos)</summary><div class="det" style="margin-top:8px">' + ks.map(([k, v]) => '<div><b>' + esc(k) + '</b>' + esc(Array.isArray(v) ? v.join(', ') : typeof v === 'boolean' ? (v ? 'Sim' : 'Não') : v) + '</div>').join('') + '</div></details>';
  }
  AGDR.wcDetalhes = wcDetalhes;

  // ---------- recomendações ----------
  const keyTipo = (txt) => (Object.entries(C.TIPOS).find(([k, t]) => t === txt || k === txt) || ['pulverizacao'])[0];
  const proxNum = () => { const y = String(new Date().getFullYear()).slice(2); const n = L('rec').filter((r) => String(r.num || '').startsWith('R' + y)).length + 1; return 'R' + y + String(n).padStart(4, '0'); };
  // Nova recomendação: o mesmo menu e o mesmo formulário do «Novo registo»; grava-se como recomendação (rec.dados)
  // e, ao aplicar, abre o registo novo já preenchido, que se pode alterar antes de guardar.
  const menuRec = () => '<div class="dropmenu" id="menurec" hidden><div class="t">Recomendar</div>' + Object.entries(C.TIPOS_NOVO || C.TIPOS).filter(([k]) => k !== 'contador').map(([k, t]) => '<button data-act="rec-nova-tipo" data-tipo="' + k + '">' + I(AGDR.TIPO_ICON[k], 22) + t + '</button>').join('') + '</div>';
  AG.ACTS['nova-rec'] = (b) => {
    let m = document.getElementById('menurec');
    if (!m) { (b.closest('.novo-rec') || b).insertAdjacentHTML('afterend', menuRec()); m = document.getElementById('menurec'); }
    const r = b.getBoundingClientRect(); m.style.position = 'fixed'; m.style.top = (r.bottom + 4) + 'px'; m.style.right = Math.max(8, innerWidth - r.right) + 'px'; m.style.left = 'auto';
    m.hidden = !m.hidden;
    if (!m.hidden) setTimeout(() => document.addEventListener('click', function fx(e) { if (!e.target.closest('#menurec') && !e.target.closest('[data-act="nova-rec"]')) { m.hidden = true; document.removeEventListener('click', fx); } }), 0);
  };
  const abrirRec = (k, dados, r) => {
    AG.abrirAtv({ prods: [], trab: [], maq: [], subs: [], ...(dados || {}), tipo: k, data: (r && r.data) || (dados && dados.data) || hoje(), id: undefined, _rec: true, _rec_id: r ? r.id : '', _rec_num: r ? r.num : proxNum(), _rec_tec: r ? r.tecnico || '' : cfg().responsavel || '', _rec_val: r ? r.validade || '' : '', _rec_est: r ? r.estado || 'Pendente' : 'Pendente' });
  };
  AG.ACTS['rec-nova-tipo'] = (b) => { const m = document.getElementById('menurec'); if (m) m.hidden = true; abrirRec(b.dataset.tipo); };
  AGDR.intercetar = AGDR.intercetar || {};
  AGDR.intercetar.rec = { ...(AGDR.intercetar.rec || {}), novo: () => { const b = document.querySelector('[data-act="nova-rec"]'); if (b) AG.ACTS['nova-rec'](b); }, editar: (r) => { if (!r.dados) return false; abrirRec(r.tipo_k || keyTipo(r.tipo), r.dados, r); } };
  // o formulário em modo recomendação: título, campos da recomendação e gravação em «rec»
  new MutationObserver(() => {
    const fm = document.getElementById('fatv'), e = AG.edit; if (!fm || fm.dataset.recm || !e || !e._rec) return; fm.dataset.recm = '1';
    const t = document.getElementById('dlgt'); if (t) t.textContent = 'Recomendação - ' + (C.TIPOS[e.tipo] || '');
    const dup = fm.querySelector('[data-act="atv-guardar-dup"]'); if (dup) dup.remove();
    const sw = fm.querySelector('footer #sw-exp'); if (sw) (sw.closest('label') || sw).remove();
    const sub = fm.querySelector('footer button[type="submit"]'); if (sub) sub.textContent = 'Guardar recomendação';
    const rn = fm.querySelector('[name="rec_num"]'); if (rn && rn.closest('label')) rn.closest('label').hidden = true;
    const reg = fm.querySelector('.aba-p[data-aba="registo"], [data-painel="registo"]') || fm.querySelector('.body');
    reg.insertAdjacentHTML('afterbegin', '<div class="full rec-cab"><label>N.º de recomendação<input class="rec-num" value="' + esc(e._rec_num || '') + '"></label><label>Técnico' + (AGDR.tecSelect ? AGDR.tecSelect(e._rec_tec || '') : '<input class="rec-tec" value="' + esc(e._rec_tec || '') + '">') + '</label><label>Aplicar até<input type="date" class="rec-val" value="' + esc(e._rec_val || '') + '"></label><label>Estado<select class="rec-est">' + ['Pendente', 'Aceite', 'Aplicada', 'Rejeitada'].map((x) => '<option' + (x === e._rec_est ? ' selected' : '') + '>' + x + '</option>').join('') + '</select></label>'
      + (AGDR.recAtribuirHtml ? AGDR.recAtribuirHtml(e._rec_id ? ST.data.rec.get(e._rec_id) : null) : '') + '</div>');
  }).observe(document.documentElement, { childList: true, subtree: true });
  const resumoProds = (o) => { const ix = C.index(AG.S()); return (o.prods || []).map((l) => { const p = ix.prod[l.p]; return p ? p.nome + ' ' + AG.fmt3.format(N(l.q)) + ' ' + (p.unidade || '') : ''; }).filter(Boolean).join('\n'); };
  document.addEventListener('submit', async (ev) => {
    const fm = ev.target, e = AG.edit; if (fm.id !== 'fatv' || !e || !e._rec) return;
    ev.preventDefault(); ev.stopImmediatePropagation();
    const o = AG.lerAtv(); const dados = {}; Object.keys(o).forEach((k) => { if (!/^_/.test(k) && !['id', 'criado', 'criado_por', 'atualizado', 'por', 'rec_id', 'rec_num'].includes(k)) dados[k] = o[k]; });
    const q = (s) => (fm.querySelector(s) || {}).value || '';
    const r = { ...(e._rec_id ? ST.data.rec.get(e._rec_id) || {} : {}), id: e._rec_id || undefined, data: o.data || hoje(), num: q('.rec-num'), tecnico: q('.rec-tec'), validade: q('.rec-val'), estado: q('.rec-est') || 'Pendente', tipo: C.TIPOS[o.tipo] || o.tipo, tipo_k: o.tipo, subs: o.subs || [], alvo: o.alvo || '', produtos: resumoProds(o), notas: o.notas || '', dados,
      atribuidos: [...fm.querySelectorAll('.rec-atr input:checked')].map((i) => i.value), emails_extra: q('.rec-emails').trim() };
    if (!r.id) delete r.id;
    document.getElementById('dlg').close(); const rid = await gravar('rec', r); toast('Recomendação guardada.');
    if (rid && AGDR.recEnviar && ((r.atribuidos || []).length || r.emails_extra) && AGDR.confirmar && (await AGDR.confirmar('Enviar a recomendação', 'Enviar agora a recomendação por e-mail às pessoas atribuídas?'))) AGDR.recEnviar(rid);
  }, true);
  AG.ACTS['rec-aplicar'] = (b) => { const r = ST.data.rec.get(b.dataset.id); if (!r) return; if (r.dados) { AG.abrirAtv({ prods: [], trab: [], maq: [], subs: [], ...r.dados, tipo: r.tipo_k || keyTipo(r.tipo), data: hoje(), rec_num: r.num || '', rec_id: r.id }); return; } AG.abrirAtv({ tipo: keyTipo(r.tipo), data: hoje(), subs: r.subs || [], prods: [], trab: [], maq: [], rec_num: r.num || '', rec_id: r.id, alvo: r.alvo || '', notas: [r.produtos, r.notas].filter(Boolean).join('\n') }); };
  AG.ACTS['rec-estado'] = async (b) => { const r = ST.data.rec.get(b.dataset.id); if (r) await gravar('rec', { ...r, estado: b.dataset.v }); };
  AG.HOOK.gravou.push((col, id, apagado) => { if (col !== 'atv' || apagado) return; const a = ST.data.atv.get(id); if (a && a.rec_id) { const r = ST.data.rec.get(a.rec_id); if (r && r.estado !== 'Aplicada') setTimeout(() => gravar('rec', { ...r, estado: 'Aplicada', atv: id, aplicada_em: a.data }), 0); } });
  const corEstado = { Pendente: 'wrn', Aceite: 'pos', Aplicada: 'pos', Rejeitada: 'neg' };
  RENDER.recomendacoes = () => {
    const rb = L('rec').sort((a, b) => String(b.data).localeCompare(String(a.data))), DR = ['estado', 'parcela', 'sub', 'prod', 'resp'];
    const rs = window.AGF ? AGF.aplicar('rec', rb, DR) : rb;
    const pend = rs.filter((r) => r.estado === 'Pendente' || r.estado === 'Aceite');
    return { t: 'Recomendações', s: pend.length + ' por aplicar · ' + rs.length + ' no total', ctl: '<button class="b blue" data-act="nova-rec">' + I('recomendacao', 18) + 'Nova recomendação</button>',
      h: (window.AGF && rb.length ? '<div class="card">' + AGF.barra('rec', rb, DR, { ph: 'Procurar n.º, atividade, produto, notas…', total: rs.length + ' de ' + rb.length + ' recomendações' }) + '</div>' : '') + box('Recomendações técnicas', 'Do técnico para o campo: ao aplicar, abre o registo da atividade já preenchido', rs.length ? '<div class="scroll"><table class="stack"><thead><tr><th>Data</th><th>N.º</th><th>Atividade</th><th>Subparcelas</th><th>Produtos e doses</th><th>Técnico</th><th>Estado</th><th></th></tr></thead><tbody>' + rs.map((r) => '<tr><td class="d">' + dt(r.data) + '</td><td>' + esc(r.num || '') + '</td><td>' + esc(r.tipo || '') + (r.alvo ? '<div class="mut" style="font-size:12px">' + esc(r.alvo) + '</div>' : '') + '</td><td>' + AG.subsTags(r.subs) + '</td><td style="white-space:pre-wrap;max-width:320px">' + esc(r.produtos || '') + '</td><td>' + esc(r.tecnico || '') + '</td><td class="' + (corEstado[r.estado] || '') + '">' + esc(r.estado || '') + (r.validade && r.estado === 'Pendente' && r.validade < hoje() ? '<div class="neg" style="font-size:12px">fora do prazo</div>' : '') + '</td><td class="n">' + (r.estado !== 'Aplicada' && r.estado !== 'Rejeitada' ? '<button class="b s p" data-act="rec-aplicar" data-id="' + esc(r.id) + '">Aplicar</button> ' : '') + '<button class="b s" data-act="edit" data-col="rec" data-id="' + esc(r.id) + '">Editar</button> <button class="b s" data-act="rec-mail" data-id="' + esc(r.id) + '" title="Relatório da recomendação em PDF e e-mail às pessoas atribuídas">Enviar</button>' + ((r.atribuidos || []).length ? '<div class="mut" style="font-size:12px">' + esc((r.atribuidos || []).map((id) => (ST.data.trab.get(id) || {}).nome).filter(Boolean).join(', ')) + '</div>' : '') + '</td></tr>').join('') + '</tbody></table></div>' : vazio('Sem recomendações', 'Crie uma recomendação com «Nova Recomendação». Ao aplicá-la, o registo de campo fica ligado a ela.'), { pad: rs.length ? 0 : undefined }) };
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
      else if (/Custos d(a campanha|os últimos 12 meses)/.test(P)) { const y = C.periodo('12m', h); const t = C.rentabVer(Sx, y, c).despesaTotal; if (bate(t)) msg(r.nome + ': custos dos últimos 12 meses em ' + eur(t) + '.'); }
      else if (/Dias sem observações/.test(P)) { (r.sub ? [ix.sub[r.sub]].filter(Boolean) : Sx.sub || []).forEach((s) => { const ult = (Sx.atv || []).filter((a) => a.tipo === 'observacao' && (a.subs || []).includes(s.id)).map((a) => a.data).sort().pop(); const d = ult ? Math.round((C.day(h) - C.day(ult)) / 864e5) : 9999; if (bate(d)) msg(r.nome + ': ' + s.nome + (ult ? ' sem observações há ' + d + ' dias.' : ' nunca teve observações.')); }); }
      else if (/Dias sem atividades/.test(P)) { const ult = (Sx.atv || []).filter((a) => !r.sub || (a.subs || []).includes(r.sub)).map((a) => a.data).sort().pop(); const d = ult ? Math.round((C.day(h) - C.day(ult)) / 864e5) : 9999; if (bate(d)) msg(r.nome + ': último registo há ' + d + ' dias.'); }
      else if (/Água de rega/.test(P)) { const y = C.periodo('12m', h); const m3 = (Sx.atv || []).filter((a) => a.tipo === 'rega' && C.inCamp(a.data, y, c) && (!r.sub || (a.subs || []).includes(r.sub))).reduce((t, a) => t + N(a.m3), 0); if (bate(m3)) msg(r.nome + ': ' + fmt0.format(m3) + ' m³ de rega nos últimos 12 meses.'); }
    });
    // Recomendações pendentes fora do prazo.
    (Sx.rec || []).filter((r) => r.estado === 'Pendente' && r.validade && r.validade < h).forEach((r) => out.push({ n: 'aviso', a: 'Recomendações', t: 'Recomendação ' + (r.num || '') + ' (' + (r.tipo || '') + ') por aplicar desde ' + dt(r.validade) + '.' }));
    return out;
  };
  RENDER.alertascfg = () => {
    const rs = L('regra').sort((a, b) => String(a.nome).localeCompare(String(b.nome)));
    return { t: 'Alertas', s: 'Regras suas, além dos automatismos: o sistema avisa em Notificações quando a condição se verifica', ctl: '<button class="b p" data-act="new" data-col="regra">' + I('mais', 18) + 'Configurar novo alerta</button>',
      h: box('Alertas configurados', rs.length + ' regras', rs.length ? AG.tabelaGen('regra', rs, [['nome', 'Alerta'], ['parametro', 'Parâmetro'], [(o) => esc((o.condicao || '') + ' ' + (o.valor != null ? o.valor : '')), 'Condição'], [(o) => esc((ST.data.prod.get(o.prod) || ST.data.sub.get(o.sub) || {}).nome || ''), 'Aplica-se a'], ['nivel', 'Gravidade'], [(o) => (o.ativo === 'Não' ? '<span class="mut">Inativo</span>' : '<span class="pos">Ativo</span>'), 'Estado']]) : vazio('Sem alertas configurados', 'Exemplos: avisar quando a mínima prevista descer abaixo de 1 °C, quando o stock de um produto baixar de 5 L, ou quando uma subparcela passar 14 dias sem observações.')) + box('Avisos automáticos', 'Ligue ou desligue em Definições › Automatismos', '<p class="mut" style="margin:0">Intervalo de segurança, dose máxima, número de aplicações, stock mínimo, validade dos lotes, manutenção de máquinas, tarefas em atraso, geada e preços de venda anormais. Sempre ativos: vendas sem valor, guias por faturar, fertirregas sem litros e recomendações fora do prazo.</p><p><a class="b" href="#definicoes">Abrir automatismos</a></p>') };
  };

  // ---------- previsão horária e condições de pulverização ----------
  const MET = { a: false };
  async function meteoH() {
    const c = cfg(), m = AG.meteo && AG.meteo();
    const lat = N(c.lat) || (m && N(m.lat)), lon = N(c.lon) || (m && N(m.lon));
    if (!lat || !lon) return null;
    const g = ls.get('meteo_h');
    if (g && g.lat === lat && g.lon === lon && Date.now() - Date.parse(g.at) < 15 * 60e3) return g;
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
    const Sx = S(), ix = C.index(Sx), st = C.stock(Sx), y = AG.campanhaAtual(), r = C.rentabVer(Sx, y, c);
    // Estado de produção
    const cul = {}; L('sub').filter((s) => !s.arquivado && s.estado !== 'Inativo').forEach((s) => { const k = SF.culturaSifito(s) || s.cultura || 'Sem cultura'; const g = (cul[k] = cul[k] || { area: 0, n: 0, v: new Set(), ic: [s.cultura, s.variedade, k].filter(Boolean).join(' ') }); g.area += N(s.area_ha); g.n++; String(s.variedade || '').split(/[,;/]/).map((x) => x.trim()).filter(Boolean).forEach((x) => g.v.add(x)); });
    const estado = '<div class="crops">' + Object.entries(cul).sort((a, b) => b[1].area - a[1].area).map(([k, g]) => '<div class="crop"><div class="ring">' + (AGDR.FRUTO ? AGDR.FRUTO(g.ic, 44) : esc(k.slice(0, 1))) + '</div><div><div><span class="nm">' + esc(AGDR.FRUTO_NOME ? AGDR.FRUTO_NOME(k) : k) + '</span>' + (AGDR.FRUTO_NOME && AGDR.FRUTO_NOME(k) !== k ? '<small class="mut"> (' + esc(k) + ')</small>' : '') + '<span class="ha"> · ' + fmt2.format(g.area) + ' ha</span></div><div>' + I('parcela', 14) + ' <b>' + g.n + '</b> <small>' + (g.n === 1 ? 'subparcela' : 'subparcelas') + '</small></div><small>' + (g.v.size === 1 ? '1 variedade' : g.v.size ? g.v.size + ' variedades' : 'sem variedades') + '</small></div></div>').join('') + '</div>';
    // Previsão
    const mh = ls.get('meteo_h'); meteoH();
    let prev = '<p class="mut">Indique a localidade ou as coordenadas em <a href="#exploracao" data-act="up-editar">Unidade de produção › Editar os dados da unidade</a> para ver a previsão.</p>';
    if (mh && mh.dias && mh.dias.length) {
      const i = Math.min(UI.dia, mh.dias.length - 1), d = mh.dias[i];
      const hs = mh.horas.filter((x) => x.t.startsWith(d.data)); const hum = hs.length ? hs.reduce((t, x) => t + N(x.hum), 0) / hs.length : N(d.hum);
      const folha = hs.filter((x) => N(x.folha) >= 50).length;
      prev = '<div class="itabs" style="margin:-12px -18px 0">' + mh.dias.map((x, k) => '<button class="' + (k === i ? 'on' : '') + '" data-act="dash-dia" data-v="' + k + '"><span>' + nomeDia(x.data, k) + '</span><span><b style="color:#f5b400">' + fmt1.format(x.tmax) + '°</b> <span style="color:#4f9fe8">' + fmt1.format(x.tmin) + '°</span></span></button>').join('') + '</div>'
        + '<div class="fc"><div class="now">' + I('clima', 54) + '<span class="t1">' + fmt1.format(d.tmax) + '°</span><span class="t2">/ ' + fmt1.format(d.tmin) + '°</span></div><div class="grid"><div>' + fmt0.format(hum) + ' <small>% humidade</small></div><div>' + fmt1.format(d.chuva) + ' <small>mm</small></div><div>' + fmt0.format(d.vento) + ' <small>km/h vento</small></div><div>' + fmt0.format(d.rajada) + ' <small>km/h rajada</small></div><div>' + folha + ' <small>h folha molhada</small></div><div>' + fmt0.format(N(d.cod)) + ' <small>código WMO</small></div></div></div><p class="mut" style="font-size:11px;margin:8px 0 0">Previsão: Open-Meteo.</p>';
    }
    // Atividades aplicadas
    const desde = UI.periodo === 'per' ? C.range(y, c)[0] : C.addDays(h, -N(UI.periodo));
    const atvP = L('atv').filter((a) => a.data >= desde && a.data <= h);
    const sel = '<select id="dash-periodo" style="width:auto;min-height:30px;font-size:12px">' + [['7', 'Últimos 7 dias'], ['30', 'Último mês'], ['90', 'Últimos 3 meses'], ['365', 'Último ano'], ['per', 'Datas escolhidas (' + C.label(y) + ')']].map(([v, t]) => '<option value="' + v + '"' + (UI.periodo === v ? ' selected' : '') + '>' + t + '</option>').join('') + '</select>';
    const aplic = '<div class="alist">' + Object.entries(C.TIPOS).map(([k, t]) => '<a class="it" href="#atividades">' + I(AGDR.TIPO_ICON[k], 30) + '<b>' + t + '</b><span class="n">' + atvP.filter((a) => a.tipo === k).length + '</span><span class="go">›</span></a>').join('') + '</div>';
    // Tratamentos
    const emIS = {}; L('atv').filter((a) => (a.prods || []).length && a.data <= h).forEach((a) => (a.prods || []).forEach((l) => { const p = ix.prod[l.p]; if (!p) return; (a.subs || []).forEach((s) => { const d = C.limDe(p, ix.sub[s], 'is'), fim = d ? C.addDays(a.data, d) : ''; if (fim > h && (!emIS[s] || emIS[s].fim < fim)) emIS[s] = { fim, p: p.nome }; }); }));
    const pulv = atvP.filter((a) => a.tipo === 'pulverizacao'), recP = L('rec').filter((x) => x.estado === 'Pendente' || x.estado === 'Aceite');
    const tt = [['apl', 'Aplicado', pulv.length], ['is', 'Intervalo de segurança', Object.keys(emIS).length], ['rec', 'Recomendações', recP.length]];
    const tratC = UI.trat === 'apl' ? (pulv.length ? '<table><tbody>' + pulv.slice(-8).reverse().map((a) => '<tr><td class="d">' + dt(a.data) + '</td><td>' + AG.subsTags(a.subs) + '</td><td>' + esc((a.prods || []).map((l) => (ix.prod[l.p] || {}).nome).join(', ')) + '</td></tr>').join('') + '</tbody></table>' : '<p class="mut">Sem pulverizações no período.</p>')
      : UI.trat === 'rec' ? (recP.length ? '<table><tbody>' + recP.slice(0, 8).map((x) => '<tr><td class="d">' + dt(x.data) + '</td><td>' + esc(x.num || '') + ' · ' + esc(x.tipo || '') + '</td><td>' + AG.subsTags(x.subs) + '</td></tr>').join('') + '</tbody></table>' : '<p class="mut">Sem recomendações por aplicar.</p>')
      : (Object.keys(emIS).length ? '<table><tbody>' + Object.entries(emIS).map(([s, x]) => '<tr><td>' + esc((ix.sub[s] || {}).nome || '?') + '</td><td class="neg">não colher antes de ' + dt(x.fim) + '</td><td>' + esc(x.p) + '</td></tr>').join('') + '</tbody></table>' : '<p class="mut">Não existem tratamentos ativos.</p>');
    const trat = '<div class="itabs" style="margin:-12px -18px 12px">' + tt.map(([k, t, n]) => '<button class="' + (UI.trat === k ? 'on' : '') + '" data-act="dash-trat" data-v="' + k + '">' + I(k === 'apl' ? 'pulverizacao' : k === 'is' ? 'fitossanidade' : 'recomendacao', 26) + '<span>' + t + '</span><span class="n">' + n + '</span></button>').join('') + '</div>' + tratC;
    // Custos aplicados
    const subsC = r.rows.filter((x) => x.despesa > 0).sort((a, b) => b.despesa - a.despesa).slice(0, 8);
    const custos = subsC.length ? AG.barrasDiv(subsC, (x) => x.despesa, (v) => fmt0.format(v) + ' €', (x) => x.nome) + '<p class="mut" style="margin:10px 0 0;font-size:12px">Total aplicado: <b>' + eur(r.despesaTotal) + '</b></p>' : '<p class="mut">Sem custos neste período.</p>';
    // Inventário
    const tiposP = {}; Object.values(st).forEach((x) => { if (x.stock > 0.0001) { const t = x.p.tipo || 'Outro'; (tiposP[t] = tiposP[t] || []).push(x); } });
    const tInv = UI.inv && tiposP[UI.inv] ? UI.inv : Object.keys(tiposP)[0];
    const tS = C.taxasStock(Sx, c), vS = (x) => (C.ivaOn(c) ? C.comIva(x.valor, tS(x.p)) : x.valor), totInv = Object.values(st).reduce((t, x) => t + vS(x), 0), fito = (tiposP['Fitossanitário'] || []).reduce((t, x) => t + vS(x), 0);
    const itens = (tiposP[tInv] || []).sort((a, b) => vS(b) - vS(a)).slice(0, 5), mx = Math.max(1, ...itens.map(vS));
    const inv = (Object.keys(tiposP).length ? '<div class="itabs" style="margin:-12px -18px 12px">' + Object.entries(tiposP).map(([t, xs]) => '<button class="' + (t === tInv ? 'on' : '') + '" data-act="dash-inv" data-v="' + esc(t) + '"><span>' + esc(t) + '</span><span class="n">' + xs.length + '</span></button>').join('') + '</div>' + itens.map((x) => '<div style="margin-bottom:8px"><div class="row" style="justify-content:space-between;font-size:12px"><span><b>' + esc(x.p.nome) + '</b> <span class="mut">' + fmt3.format(x.stock) + ' ' + esc(x.p.unidade || '') + '</span></span><span>' + eur(vS(x)) + '</span></div><div class="prog"><i style="width:' + (vS(x) / mx * 100) + '%"></i></div></div>').join('') : '<p class="mut">Sem produtos em stock.</p>') + '<div class="row" style="justify-content:space-between;margin-top:12px"><div><div class="mut" style="font-size:11px">Total do inventário</div><div style="font-size:22px;font-weight:300">' + eur(totInv) + '</div></div><div style="text-align:right"><div class="mut" style="font-size:11px">Fitossanitários em stock</div><div style="font-size:22px;font-weight:300">' + eur(fito) + '</div></div></div>';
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
    const alertas = al.length ? al.slice(0, 6).map((a) => '<div class="al"><span class="dot ' + a.n + '"></span><div style="flex:1"><div>' + esc(AG.txtPt(a.t)) + '</div><div class="mut" style="font-size:12px">' + esc(a.a) + '</div></div>' + (a.edit && a.edit.id ? '<button class="b s p" data-act="edit" data-col="' + esc(a.edit.col) + '" data-id="' + esc(a.edit.id) + '">Inserir valor</button>' : '') + '</div>').join('') + (al.length > 6 ? '<p><a href="#alertas">Ver as ' + al.length + ' notificações</a></p>' : '') : '<p class="mut">Nada a assinalar.</p>';
    const hero = (base.h.match(/<section class="hero">[\s\S]*?<\/section>/) || [''])[0];
    const h1 = '<div class="dash dash-ini">' + box('Estado de produção', 'Hoje · ' + fmt2.format(L('sub').reduce((t, s) => t + N(s.area_ha), 0)) + ' ha em ' + L('sub').length + ' subparcelas', estado, { link: '#exploracao' }) + box('Mapa', 'Parcelas e subparcelas', '<div id="mapa" class="map"></div>', { pad: 0, link: '#exploracao' })
      + box('Previsão', 'Próximos 7 dias', prev, { link: '#clima' }) + box('Atividades aplicadas', 'Desde ' + dt(desde), aplic, { link: '#atividades', r: sel }) + box('Tratamentos', 'Intervalos de segurança e recomendações', trat, { link: '#fitossanidade' }) + box('Custos aplicados', 'Por subparcela · ' + C.label(y), custos, { link: '#rentabilidade' }) + box('Inventário de produtos', 'Agora', inv, { link: '#stock' }) + box('Condições de pulverização', 'Próximos 7 dias, hora a hora', pulvC, { link: '#clima' }) + box('Análises', 'Sempre', anal, { link: '#fertilizacao' }) + box('Notificações', al.length + ' alertas', alertas, { link: '#alertas' }) + '</div>'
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

  // ---------- desenhar parcelas e subparcelas no mapa, com a área calculada logo ----------
  // Área geodésica de um polígono (lat/lng em graus) em m², pela fórmula do excesso esférico usada nos SIG.
  AGDR.areaM2 = (pts) => {
    if (!pts || pts.length < 3) return 0; const R = 6378137, rad = Math.PI / 180; let a = 0;
    for (let i = 0; i < pts.length; i++) { const p1 = pts[i], p2 = pts[(i + 1) % pts.length]; a += (p2[1] - p1[1]) * rad * (2 + Math.sin(p1[0] * rad) + Math.sin(p2[0] * rad)); }
    return Math.abs(a * R * R / 2);
  };
  const DES = { m: null, pts: [], camada: null, marcas: null };
  const desenhoHtml = (col, o) => '<div class="full des"><div class="row" style="justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap"><span class="lbl2"><b>Limites no mapa</b> · toque no mapa para marcar os cantos da ' + (col === 'parc' ? 'parcela' : 'subparcela') + '</span><span class="row" style="gap:6px"><button type="button" class="b s" data-act="des-desfazer">Desfazer ponto</button><button type="button" class="b s" data-act="des-limpar">Apagar desenho</button><button type="button" class="b s" data-act="des-aqui">A minha localização</button>' + (col === 'sub' && window.AGDR && AGDR.satJanela ? '<button type="button" class="b s p" data-act="des-sat" title="Estima a entrelinha, o n.º e o comprimento das linhas e a distância entre plantas a partir do ortofoto da DGT">Analisar imagem aérea</button>' : '') + '</span></div>'
    + '<div class="des-proc"><input id="des-q" type="search" autocomplete="off" placeholder="Procurar a localização: localidade, morada ou coordenadas (ex.: Cadaval ou 39.243, -9.103)" aria-label="Procurar a localização no mapa"><button type="button" class="b s p" data-act="des-procurar">Procurar</button></div><div id="des-res" class="des-res" hidden></div>'
    + '<div id="des-mapa" class="des-mapa"></div><p class="mut" style="margin:6px 0 0;font-size:13px" id="des-info">' + (AGDR.coords(o.geo) ? 'Limite desenhado. Pode marcar outra vez para o substituir.' : 'Sem limite desenhado.') + '</p><input type="hidden" id="des-geo"></div>';
  function desenhoAtualizar() {
    const W = window.L, m = DES.m; if (!m) return;
    if (DES.camada) DES.camada.remove(); if (DES.marcas) DES.marcas.remove();
    DES.marcas = W.layerGroup(DES.pts.map((p) => W.circleMarker(p, { radius: 5, color: '#fff', weight: 2, fillColor: '#2b7a4b', fillOpacity: 1 }))).addTo(m);
    DES.camada = DES.pts.length > 1 ? (DES.pts.length > 2 ? W.polygon(DES.pts, { color: '#f5b400', weight: 2, fillOpacity: 0.25 }) : W.polyline(DES.pts, { color: '#f5b400', weight: 2 })).addTo(m) : null;
    const ha = AGDR.areaM2(DES.pts) / 10000, fm = $('#fgen'), inf = $('#des-info'), g = $('#des-geo');
    if (inf) inf.innerHTML = DES.pts.length > 2 ? 'Área calculada: <b>' + fmt3.format(ha) + ' ha</b> (' + fmt0.format(ha * 10000) + ' m²) · ' + DES.pts.length + ' pontos' : DES.pts.length ? 'Marque pelo menos 3 pontos (' + DES.pts.length + ' marcados).' : 'Sem limite desenhado.';
    if (g && DES.mudou) { g.name = 'geo'; g.value = DES.pts.length > 2 ? JSON.stringify({ type: 'Polygon', coordinates: [DES.pts.concat([DES.pts[0]]).map(([la, lo]) => [Math.round(lo * 1e7) / 1e7, Math.round(la * 1e7) / 1e7])] }) : ''; }
    const ar = fm && fm.querySelector('[name="area_ha"]'); if (ar && DES.mudou && DES.pts.length > 2) ar.value = Math.round(ha * 10000) / 10000;
  }
  async function desenhoIniciar(col, o) {
    const el = $('#des-mapa'); if (!el) return;
    // o desenho fica logo a seguir à área, para a área calculada se ver ao desenhar
    const ar0 = $('#fgen [name="area_ha"]'), bl = el.closest('.des'); if (ar0 && bl) { const lb = ar0.closest('label'); if (lb && lb.nextSibling !== bl) lb.after(bl); }
    try { await carregarLeaflet(); } catch (e) { el.innerHTML = '<p class="mut" style="padding:20px">Não foi possível carregar o mapa.</p>'; return; }
    if (!$('#des-mapa')) return;
    const W = window.L; if (DES.m) { try { DES.m.remove(); } catch (e) {} }
    const m = DES.m = W.map(el, { scrollWheelZoom: true, doubleClickZoom: false });
    const osm = W.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' });
    const sat = W.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', { maxZoom: 19, attribution: 'Imagens © Esri' });
    // ortofotos de 25 cm da Direção-Geral do Território (WMS público, CC BY 4.0), mais recentes e nítidos em Portugal continental
    const orto = W.tileLayer.wms('https://geo.dgterritorio.gov.pt/wms/ortos2025', { layers: 'Ortos2025-RGB', format: 'image/png', transparent: true, maxZoom: 21, attribution: 'Ortofotos 2025 © DGT (CC BY 4.0)' });
    sat.addTo(m); W.control.layers({ 'Satélite': sat, 'Ortofotos DGT (Portugal)': orto, 'Mapa': osm }, null, { position: 'topright' }).addTo(m);
    const ref = W.featureGroup().addTo(m);
    L('parc').concat(L('sub')).forEach((x) => { if (x.id === o.id) return; const r = AGDR.coords(x.geo); if (r) W.polygon(r, { color: '#fff', weight: 1, dashArray: '4 3', fillOpacity: 0.05, interactive: false }).addTo(ref); });
    const r0 = AGDR.coords(o.geo); DES.pts = r0 ? r0[0].slice() : []; DES.mudou = false;
    if (DES.pts.length > 3 && DES.pts[0][0] === DES.pts[DES.pts.length - 1][0] && DES.pts[0][1] === DES.pts[DES.pts.length - 1][1]) DES.pts.pop();
    const c = cfg();
    if (DES.pts.length) m.fitBounds(W.latLngBounds(DES.pts), { padding: [20, 20] });
    else if (ref.getLayers().length) m.fitBounds(ref.getBounds(), { padding: [10, 10] });
    else m.setView([N(c.lat) || 39.5, N(c.lon) || -8.5], N(c.lat) ? 16 : 7);
    m.on('click', (e) => { DES.pts.push([e.latlng.lat, e.latlng.lng]); DES.mudou = true; desenhoAtualizar(); });
    desenhoAtualizar(); setTimeout(() => m.invalidateSize(), 120);
  }
  // procurar uma localização (localidade, morada ou coordenadas) para o mapa ir lá; pesquisa do OpenStreetMap (Nominatim),
  // só quando se carrega em Procurar ou Enter (regras de utilização: https://operations.osmfoundation.org/policies/nominatim/)
  const irPara = (lat, lon, bb) => { if (!DES.m) return; if (bb) DES.m.fitBounds([[+bb[0], +bb[2]], [+bb[1], +bb[3]]], { maxZoom: 18 }); else DES.m.setView([lat, lon], 17); if (DES.alvo) DES.alvo.remove(); DES.alvo = window.L.circleMarker([lat, lon], { radius: 7, color: '#f5b400', weight: 3, fillOpacity: 0 }).addTo(DES.m); };
  let ultPesq = 0;
  async function procurarLocal() {
    const q = ($('#des-q') || {}).value ? $('#des-q').value.trim() : '', box = $('#des-res'); if (!q || !box) return;
    const c = q.match(/^\s*(-?\d{1,2}(?:[.,]\d+)?)\s*[,; ]\s*(-?\d{1,3}(?:[.,]\d+)?)\s*$/);
    if (c) { const la = +c[1].replace(',', '.'), lo = +c[2].replace(',', '.'); if (Math.abs(la) <= 90 && Math.abs(lo) <= 180) { irPara(la, lo); box.hidden = true; return; } }
    if (Date.now() - ultPesq < 1100) return; ultPesq = Date.now();
    box.hidden = false; box.innerHTML = '<span class="mut">A procurar…</span>';
    try {
      const r = await fetch('https://nominatim.openstreetmap.org/search?format=jsonv2&limit=6&accept-language=pt-PT&countrycodes=pt,es&q=' + encodeURIComponent(q), { headers: { Accept: 'application/json' } });
      const xs = r.ok ? await r.json() : [];
      if (!xs.length) { box.innerHTML = '<span class="mut">Não encontrei «' + esc(q) + '». Experimente o nome da localidade e do concelho, ou as coordenadas.</span>'; return; }
      if (xs.length === 1) { irPara(+xs[0].lat, +xs[0].lon, xs[0].boundingbox); box.hidden = true; return; }
      box.innerHTML = xs.map((x, i) => '<button type="button" class="des-r" data-act="des-ir" data-i="' + i + '">' + esc(x.display_name) + '</button>').join('') + '<small class="mut">Pesquisa: © contribuidores do OpenStreetMap</small>';
      DES.res = xs;
    } catch (e) { box.innerHTML = '<span class="mut">Sem ligação à pesquisa de localizações. Pode escrever as coordenadas (ex.: 39.243, -9.103) ou usar «A minha localização».</span>'; }
  }
  AG.ACTS['des-procurar'] = () => procurarLocal();
  AG.ACTS['des-ir'] = (b) => { const x = (DES.res || [])[+b.dataset.i]; if (x) irPara(+x.lat, +x.lon, x.boundingbox); const box = $('#des-res'); if (box) box.hidden = true; };
  document.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target && e.target.id === 'des-q') { e.preventDefault(); procurarLocal(); } });
  AG.ACTS['up-editar'] = () => { AG.UP_EDITAR = true; EX.tab = 'up'; if (location.hash !== '#exploracao') location.hash = 'exploracao'; else render(); };
  AG.ACTS['up-cancelar'] = () => { AG.UP_EDITAR = false; render(); };
  AG.ACTS['des-sat'] = () => { if (DES.pts.length < 3) { toast('Desenhe primeiro os limites da subparcela no mapa (pelo menos 3 pontos).'); return; } AGDR.satJanela([DES.pts.slice()], $('#fgen')); };
  AG.ACTS['des-desfazer'] = () => { DES.pts.pop(); DES.mudou = true; desenhoAtualizar(); };
  AG.ACTS['des-limpar'] = () => { DES.pts = []; DES.mudou = true; desenhoAtualizar(); };
  AG.ACTS['des-aqui'] = () => { if (!navigator.geolocation || !DES.m) { toast('Este dispositivo não dá a localização.'); return; } navigator.geolocation.getCurrentPosition((p) => DES.m.setView([p.coords.latitude, p.coords.longitude], 18), () => toast('Não foi possível obter a localização.'), { enableHighAccuracy: true, timeout: 10000 }); };
  const extraBase = AG.extraForm;
  AG.extraForm = (col, o) => { if (col === 'parc' || col === 'sub') { setTimeout(() => desenhoIniciar(col, o), 60); return desenhoHtml(col, o) + extraBase(col, o); } return extraBase(col, o); };

  // ---------- unidade de produção ----------
  const EX = { tab: ls.get('expl_tab') || 'sub', det: '' };
  AG.ACTS['expl-tab'] = (b) => { EX.tab = b.dataset.v; EX.det = ''; AG.UP_EDITAR = false; ls.set('expl_tab', EX.tab); render(); };
  AG.ACTS['sub-det'] = (b) => { EX.det = b.dataset.id; render(); setTimeout(() => { const d = $('#subdet'); if (d) d.scrollIntoView({ block: 'start' }); }, 60); };
  const explBase = RENDER.exploracao;
  RENDER.exploracao = (c, h, al) => {
    const base = explBase(c, h, al);
    const tiles = '<div class="tiles">' + [['up', 'inicio', 'Unidade de produção'], ['parc', 'parcela', 'Parcelas'], ['sub', 'mapa', 'Subparcelas'], ['zona', 'zona', 'Zonas homogéneas']].map(([k, ic, t]) => '<button class="' + (EX.tab === k ? 'on' : '') + '" data-act="expl-tab" data-v="' + k + '">' + I(ic, 36) + t + '</button>').join('') + '</div>';
    let corpo = '', t = 'Unidade de produção', s = '', ctl = '';
    const area = (xs) => xs.reduce((a, x) => a + N(x.area_ha), 0);
    if (EX.tab === 'up' && AG.UP_EDITAR && AG.cardExploracao) { corpo = AG.cardExploracao(c); t = 'Unidade de produção'; s = c.nome_exploracao || ''; }
    else if (EX.tab === 'up') {
      const w = L('wcx').find((x) => x.model === 'farm');
      corpo = box(esc(c.nome_exploracao || 'A minha exploração'), [c.titular, c.nif ? 'NIF ' + c.nif : '', c.morada].filter(Boolean).map(esc).join(' · '), (c.logo ? '<p><img src="' + esc(c.logo) + '" alt="Logótipo da unidade" style="max-height:64px;max-width:200px"></p>' : '') + '<div class="det">' + [['Nome', c.nome_exploracao], ['Administrador / titular', c.titular], ['Assistente técnico', c.responsavel], ['Código interno', c.codigo_interno], ['Empresa', c.empresa], ['NIF', c.nif], ['NIFAP', c.nifap], ['Telefone', c.telefone], ['E-mail', c.email], ['Morada', [c.morada, [c.cp, c.localidade].filter(Boolean).join(' '), c.freguesia, c.distrito, c.pais].filter(Boolean).join(', ')], ['Certificações', (c.certificacoes || []).map((x) => x.cert + (x.codigo ? ' (' + x.codigo + ')' : '') + (x.fim ? ' até ' + x.fim.split('-').reverse().join('/') : '')).join('; ')], ['Latitude', c.lat], ['Longitude', c.lon], ['Parcelas', L('parc').length], ['Subparcelas', L('sub').length], ['Zonas homogéneas', L('zona').length], ['Área das subparcelas', fmt2.format(area(L('sub'))) + ' ha']].map(([k, v]) => '<div><b>' + k + '</b>' + esc(v == null || v === '' ? '—' : v) + '</div>').join('') + '</div><p><button class="b" data-act="up-editar">Editar os dados da unidade</button></p>' + (w ? wcDetalhes({ wc: w.campos }) : ''));
      t = 'Unidade de produção'; s = c.nome_exploracao || '';
    } else if (EX.tab === 'parc') {
      const ps = L('parc').sort((a, b) => String(a.nome).localeCompare(String(b.nome)));
      corpo = box('Parcelas', ps.length + ' parcelas · ' + fmt3.format(area(ps)) + ' ha', ps.length ? AG.tabelaGen('parc', ps, [['nome', 'Parcela'], ['parcelario', 'N.º parcelário'], [(o) => fmt3.format(N(o.area_ha)), 'Área (ha)', 1], [(o) => String(L('sub').filter((x) => x.parcela === o.nome).length), 'Subparcelas', 1], ['tipo_solo', 'Tipo de solo'], [(o) => (AGDR.coords(o.geo) ? '<span class="pos">desenhada</span>' : '—'), 'Mapa']]) : vazio('Sem parcelas', 'As parcelas agrupam subparcelas. Importe os dados em Importar e cópias ou crie uma nova.'));
      t = 'Parcelas'; ctl = '<button class="b p" data-act="new" data-col="parc">' + I('mais', 18) + 'Parcela</button>';
    } else if (EX.tab === 'zona') {
      const zs = L('zona').sort((a, b) => String(a.nome).localeCompare(String(b.nome)));
      corpo = box('Zonas homogéneas', zs.length + ' zonas', zs.length ? AG.tabelaGen('zona', zs, [['nome', 'Zona'], [(o) => AG.subsTags(o.subs), 'Subparcelas'], [(o) => fmt3.format(area((o.subs || []).map((x) => ST.data.sub.get(x)).filter(Boolean))), 'Área (ha)', 1]]) : vazio('Sem zonas homogéneas', 'Uma zona homogénea junta subparcelas tratadas da mesma maneira; no registo de campo, escolhe-as de uma vez.'));
      t = 'Zonas homogéneas'; ctl = '<button class="b p" data-act="new" data-col="zona">' + I('mais', 18) + 'Zona homogénea</button>';
    } else {
      const sb = L('sub').sort((a, b) => String(a.nome).localeCompare(String(b.nome))), DS = ['parcela', 'zona', 'cultura', 'variedade'];
      const subs = window.AGF ? AGF.aplicar('subs', sb, DS) : sb;
      const det = EX.det && ST.data.sub.get(EX.det);
      corpo = (window.AGF && sb.length > 1 ? '<div class="card">' + AGF.barra('subs', sb, DS, { ph: 'Procurar subparcela, cultura, variedade…', total: subs.length + ' de ' + sb.length + ' subparcelas' }) + '</div>' : '') + box('Subparcelas', subs.length + ' subparcelas · ' + fmt2.format(area(subs)) + ' ha', subs.length ? AG.tabelaGen('sub', subs, [['nome', 'Subparcela'], ['parcela', 'Parcela'], [(o) => esc(o.cultura || '') + (o.variedade ? '<div class="mut" style="font-size:12px">' + esc(o.variedade) + '</div>' : ''), 'Cultura'], [(o) => fmt3.format(N(o.area_ha)), 'Área (ha)', 1], [(o) => fmt0.format(N(o.plantas)), 'Plantas', 1], ['ano', 'Plantação'], [(o) => (o.arquivado ? '<span class="mut">Arquivada</span>' : '<span class="pos">Ativa</span>'), 'Estado']], null, (o) => 'data-act="sub-det" data-id="' + esc(o.id) + '"') : vazio('Sem subparcelas', 'Importe os dados em Importar e cópias ou crie a primeira.'))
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
    return { t: 'Mão de obra', s: 'Horas por trabalhador, operação e subparcela, e presenças · ' + C.label(y), ctl: AG.campSelect() + ' <button class="b p" data-act="new" data-col="presenca">' + I('mais', 18) + 'Presença</button>',
      h: box('Presenças', ps.length + ' registos · ' + fmt1.format(ps.reduce((t, p) => t + horasPres(p), 0)) + ' h', ps.length ? AG.tabelaGen('presenca', ps.slice(0, 200), [['data', 'Data'], [(o) => esc((ST.data.trab.get(o.trab) || {}).nome || '?'), 'Trabalhador'], ['entrada', 'Entrada'], ['saida', 'Saída'], [(o) => fmt1.format(horasPres(o)), 'Horas', 1], ['justificacao', 'Justificação']]) : vazio('Sem presenças', 'Registe entradas e saídas da equipa; as horas das atividades contam sozinhas no custo.')) + AG.relHtml(rp) };
  };
  // ---------- análises: lista com o design dos registos e os valores em etiquetas ----------
  const ANF = { tipo: '' };
  const nfA = (v) => { const n = Number(String(v).replace(',', '.')); return Number.isFinite(n) && String(v).trim() !== '' ? n.toLocaleString('pt-PT', { maximumFractionDigits: 3 }) : String(v); };
  const valoresAnalise = (a) => {
    const tipo = a.tipo_analise || 'Solo', lista = (AGDR.AN && AGDR.AN[tipo]) || [], wc = (a.wc && typeof a.wc === 'object') ? a.wc : {};
    const out = [];
    lista.forEach(([k, rot]) => { const v = a['an_' + k] != null && a['an_' + k] !== '' ? a['an_' + k] : wc[k]; if (v == null || v === '') return; const m = /^(.*?)\s*\(([^()]*)\)\s*$/.exec(rot); const eUn = !!(m && /%|\/|cm|mm|º|kg/.test(m[2])); out.push({ n: eUn ? m[1] : rot, v: nfA(v), u: eUn ? m[2] : '' }); });
    (a.residuos || []).forEach((r) => { if (!r || !r.sa) return; const v = Number(r.valor), l = Number(r.lmr); out.push({ n: r.sa, v: r.valor === '' || r.valor == null ? '—' : nfA(r.valor), u: 'mg/kg' + (r.lmr ? ' · LMR ' + nfA(r.lmr) : ''), mau: Number.isFinite(v) && Number.isFinite(l) && l > 0 && v > l }); });
    if (!out.length && a.resultados) String(a.resultados).split(/[;\n]+|,\s+(?=[A-Za-zÀ-ú])/).map((x) => x.trim()).filter(Boolean).forEach((x) => { const m = /^(.+?)\s*[:=]?\s*(-?\d+(?:[.,]\d+)?)\s*(.*)$/.exec(x); out.push(m ? { n: m[1].replace(/[:=]\s*$/, ''), v: m[2].replace('.', ','), u: m[3] } : { n: x, v: '', u: '' }); });
    return out;
  };
  AGDR.valoresAnalise = valoresAnalise;
  const chipsAnalise = (a, max) => {
    const vs = valoresAnalise(a); if (!vs.length) return '<span class="mut">Sem valores</span>';
    const ver = vs.slice(0, max || 8);
    return '<div class="an-vals">' + ver.map((x) => '<span class="an-v' + (x.mau ? ' mau' : '') + '"' + (x.mau ? ' title="Acima do limite máximo de resíduos (LMR)"' : '') + '><i>' + esc(x.n) + '</i><b>' + esc(x.v) + '</b>' + (x.u ? '<small>' + esc(x.u) + '</small>' : '') + '</span>').join('') + (vs.length > ver.length ? '<button class="an-mais" data-act="edit-atv" data-id="' + esc(a.id) + '">+' + (vs.length - ver.length) + (vs.length - ver.length === 1 ? ' valor' : ' valores') + '</button>' : '') + '</div>';
  };
  const analisesHtml = (an) => {
    const tipos = [...new Set(an.map((a) => a.tipo_analise || 'Solo'))].sort((x, y) => x.localeCompare(y, 'pt'));
    if (ANF.tipo && !tipos.includes(ANF.tipo)) ANF.tipo = '';
    const vis = an.filter((a) => !ANF.tipo || (a.tipo_analise || 'Solo') === ANF.tipo);
    const tabs = tipos.length > 1 ? '<div class="an-tabs" role="tablist">' + [['', 'Todas', an.length]].concat(tipos.map((t) => [t, t, an.filter((a) => (a.tipo_analise || 'Solo') === t).length])).map(([k, t, n]) => '<button role="tab" aria-selected="' + (ANF.tipo === k) + '" class="' + (ANF.tipo === k ? 'on' : '') + '" data-act="an-tipo" data-t="' + esc(k) + '">' + esc(t) + ' <span>' + n + '</span></button>').join('') + '</div>' : '';
    return tabs + '<div class="scroll"><table class="stack rel-reg an-tab"><thead><tr><th style="width:1%"></th><th>Data</th><th>Tipo</th><th>Subparcelas</th><th>Laboratório</th><th>Resultados</th></tr></thead><tbody>'
      + vis.map((a) => '<tr class="reg-l" data-id="' + esc(a.id) + '">' + AG.acReg(a.id) + '<td class="d"><b>' + dt(a.data) + '</b></td><td><span class="tp">' + I('analise', 18) + ' ' + esc(a.tipo_analise || 'Solo') + '</span>' + (a.an_ref ? '<div class="mut" style="font-size:12px">Amostra ' + esc(a.an_ref) + '</div>' : '') + '</td><td>' + AG.subsTags(a.subs) + '</td><td>' + esc(a.lab || '—') + '</td><td>' + chipsAnalise(a) + '</td></tr>').join('') + '</tbody></table></div>';
  };
  AG.ACTS['an-tipo'] = (b) => { ANF.tipo = b.dataset.t || ''; render(); };
  const planosHtml = (pl) => '<div class="scroll"><table class="stack rel-reg"><thead><tr><th style="width:1%"></th><th>Data</th><th>Subparcelas</th><th>Produção esperada</th><th>Recomendado N-P₂O₅-K₂O (kg/ha)</th><th>Notas</th></tr></thead><tbody>'
    + pl.map((a) => { const rec = ['n', 'p', 'k'].map((n) => { const r = a['pf_' + n + '_rec']; if (r != null && r !== '') return N(r); const f = ['minmo', 'org', 'verde', 'agua', 'outros'].reduce((t, k) => t + N(a['pf_' + n + '_' + k]), 0); return Math.max(0, N(a['pf_' + n + '_cons']) - f); }); return '<tr class="reg-l" data-id="' + esc(a.id) + '">' + AG.acReg(a.id) + '<td class="d"><b>' + dt(a.data) + '</b></td><td>' + AG.subsTags(a.subs) + '</td><td>' + (N(a.pf_prod) ? fmt1.format(N(a.pf_prod)) + ' t/ha' : '—') + '</td><td><span class="tp">' + rec.map((v) => fmt0.format(v)).join('-') + '</span></td><td>' + esc(a.notas || '') + '</td></tr>'; }).join('') + '</tbody></table></div>';
  // ---------- fertilização ----------
  RENDER.fertilizacao = () => {
    const y = AG.campanhaAtual(), c = cfg(); const rp = AG.relGerar('fertilizacao');
    const an = L('atv').filter((a) => a.tipo === 'analise').sort((a, b) => String(b.data).localeCompare(String(a.data)));
    const pl = L('atv').filter((a) => a.tipo === 'plano_fert' && C.inCamp(a.data, y, c));
    return { t: 'Fertilização', s: 'Nutrientes aplicados, planos de fertilização e análises · ' + C.label(y), ctl: AG.campSelect() + ' <button class="b p" data-act="new-atv" data-tipo="fertilizacao">' + I('mais', 18) + 'Fertilização</button> <button class="b" data-act="new-atv" data-tipo="analise">Análise</button>',
      h: AG.relHtml(rp) + box('Planos de fertilização', pl.length + (pl.length === 1 ? ' plano' : ' planos'), pl.length ? planosHtml(pl) : vazio('Sem planos neste período', 'Crie um plano com o balanço de nutrientes (consumo, fornecimentos e recomendação).'))
        + box('Análises', an.length + (an.length === 1 ? ' análise' : ' análises') + ' (todas as datas)', an.length ? analisesHtml(an) : vazio('Sem análises', 'Registe as análises de solo, água, folhas, seiva ou fruto com os valores do laboratório.')) };
  };
  // ---------- documentos ----------
  RENDER.documentos = () => {
    const ds = L('doc').sort((a, b) => String(b.data).localeCompare(String(a.data)));
    const ent = ds.filter((d) => d.mov === 'Entrada'), sai = ds.filter((d) => d.mov === 'Saída');
    const tab = (xs) => (xs.length ? '<div class="scroll"><table class="stack"><thead><tr><th>Data</th><th>Documento</th><th>Entidade</th><th>Itens</th><th class="n">Valor</th><th></th></tr></thead><tbody>' + xs.map((d) => '<tr><td class="d">' + dt(d.data) + '</td><td>' + esc(d.codigo || '') + '</td><td>' + esc(d.entidade || '') + '</td><td style="max-width:380px">' + esc((d.linhas || []).map((l) => l.produto + (l.quantidade ? ' ' + fmt3.format(N(l.quantidade)) + ' ' + (l.unidade || '') : '')).join('; ')) + '</td><td class="n">' + eur(N(d.valor)) + '</td><td class="n"><button class="b s" data-act="edit" data-col="doc" data-id="' + esc(d.id) + '">Ver</button></td></tr>').join('') + '</tbody></table></div>' : '<p class="mut">Sem documentos.</p>');
    return { t: 'Documentos', s: ent.length + ' de entrada (compras) e ' + sai.length + ' de saída (vendas)', h: box('Documentos de saída (vendas)', eur(sai.reduce((t, d) => t + N(d.valor), 0)), tab(sai), { pad: 0 }) + box('Documentos de entrada (compras)', eur(ent.reduce((t, d) => t + N(d.valor), 0)), tab(ent), { pad: 0 }) };
  };
  SCH.doc = { t: 'Documento', f: [['data', 'Data', 'date', 1], ['codigo', 'Código do documento'], ['mov', 'Movimento', ['Entrada', 'Saída']], ['entidade', 'Entidade'], ['valor', 'Valor sem IVA (€)', 'number'], ['pago', 'Pago', ['Sim', 'Não']], ['notas', 'Notas', 'textarea']] };
  // ---------- anexos ----------
  const SEC = { atv: 'Atividades de Campo', sub: 'Subparcelas', parc: 'Parcelas', doc: 'Documentos', compra: 'Compras', venda: 'Vendas', custo: 'Custos', prod: 'Produtos', rec: 'Recomendações', '': 'Geral' };
  const FIL = { sec: '', g: '' };
  const GSEC = { atividades: ['Atividades de Campo'], fitossanidade: ['Atividades de Campo', 'Recomendações'], fertilizacao: ['Atividades de Campo'], rega: ['Atividades de Campo'], maodeobra: ['Atividades de Campo'], custos: ['Documentos', 'Compras', 'Vendas', 'Custos'], catalogos: ['Produtos'], definicoes: ['Parcelas', 'Subparcelas', 'Geral', 'Produtos'] };
  AG.ON.change.push((e) => { if (e.id === 'anx-sec') { FIL.sec = e.value; render(); return true; } return false; });
  const ligacao = (a) => { if (a.col === 'atv') { const x = ST.data.atv.get(a.rid); return x ? (C.TIPOS[x.tipo] || '') + ' de ' + dt(x.data) : ''; } const col = ST.data[a.col]; const x = col && col.get(a.rid); return x ? x.nome || x.codigo || x.desc || x.num || '' : ''; };
  RENDER.ficheiros = () => {
    const secA = (a) => a.sec || SEC[a.col] || 'Geral', gs = FIL.g && GSEC[FIL.g];
    const xb = L('anexo').filter((a) => (!gs || gs.includes(secA(a))) && (!FIL.sec || secA(a) === FIL.sec)).sort((a, b) => String(b.data).localeCompare(String(a.data)));
    const xs = window.AGF ? AGF.aplicar('anexo', xb, ['formato'], (a) => [a.nome, a.sec, a.desc].join(' ')) : xb;
    const secs = [...new Set(L('anexo').map((a) => a.sec || SEC[a.col] || 'Geral'))].sort();
    const ext = L('anexo').filter((a) => a.url_ext && !a.idb && !a.sb).length, k = AG.bdCli && AG.bdCli(), pe = k && k.sessao ? ANX.porEnviar().length : 0, rec = ANX.porEnviar().filter((a) => ANX.recusados.has(a.id));
    const gm = FIL.g && AGDR.MENU.find((m) => m[0] === FIL.g);
    return { t: gm ? 'Anexos · ' + gm[1] : 'Anexos', s: xb.length + ' ficheiros' + (ext ? ' · ' + ext + ' ainda só no sistema anterior' : '') + (pe > rec.length ? ' · a enviar ' + (pe - rec.length) + ' para a sua conta' : ''), ctl: '<label class="b p" style="cursor:pointer">' + I('mais', 18) + 'Carregar ficheiro<input type="file" multiple data-anexo="" data-rid="" hidden></label>' + (ext ? ' <button class="b" data-act="anx-copiar">Copiar ' + (ext === 1 ? 'o anexo' : 'os ' + ext + ' anexos') + ' do sistema anterior</button>' : '') + (rec.length ? ' <button class="b" data-act="anx-enviar">Enviar de novo</button>' : ''),
      h: (gm ? '<p style="margin:0 0 10px"><a href="#' + gm[2][0] + '">‹ Voltar a ' + esc(gm[1]) + '</a> · <a href="#ficheiros" data-act="tool-anx" data-g="">Ver os anexos de todos os menus</a></p>' : '') + (window.AGF && xb.length ? '<div class="card">' + AGF.barra('anexo', xb, ['formato'], { ph: 'Procurar nome do ficheiro…', total: xs.length + ' de ' + xb.length + ' ficheiros' }) + '</div>' : '') + (ext ? '<div class="banner">Há ' + ext + ' anexo' + (ext === 1 ? ' que ainda está' : 's que ainda estão') + ' só no sistema anterior. «Copiar» guarda-os na sua conta.</div>' : '')
        + (rec.length ? '<div class="banner">' + (rec.length === 1 ? 'Um anexo não seguiu' : rec.length + ' anexos não seguiram') + ' para a sua conta: ' + esc([...new Set(rec.map((a) => ANX.recusados.get(a.id)))].join('; ')) + '.</div>' : '')
        + box('Ficheiros', 'Fotografias, faturas, análises e documentos anexados a registos e definições', '<div class="row" style="margin-bottom:12px"><select id="anx-sec" style="max-width:260px"><option value="">Todas as secções</option>' + secs.map((s) => '<option' + (s === FIL.sec ? ' selected' : '') + '>' + esc(s) + '</option>').join('') + '</select></div>' + (xs.length ? '<div class="scroll"><table class="stack"><thead><tr><th></th><th>Ficheiro</th><th>Secção</th><th>Ligado a</th><th>Data</th><th></th></tr></thead><tbody>' + xs.map((a) => '<tr><td style="width:56px">' + (/^image\//.test(a.mime || '') || /\.(jpe?g|png|gif|webp)$/i.test(a.nome || '') ? (a.url_ext ? '<img src="' + esc(a.url_ext) + '" alt="" loading="lazy" style="width:48px;height:36px;object-fit:cover;border-radius:3px">' : I('ficheiros', 26)) : I('ficheiros', 26)) + '</td><td><a href="#" data-act="anx-abrir" data-id="' + esc(a.id) + '">' + esc(a.nome || 'anexo') + '</a>' + (a.tamanho ? '<div class="mut" style="font-size:12px">' + fmt0.format(a.tamanho / 1024) + ' KB</div>' : '') + '</td><td>' + esc(a.sec || SEC[a.col] || 'Geral') + '</td><td>' + esc(ligacao(a)) + '</td><td class="d">' + dt(a.data) + '</td><td class="n"><button class="b s" data-act="anx-baixar" data-id="' + esc(a.id) + '">Descarregar</button> <button class="b s d" data-act="anx-apagar" data-id="' + esc(a.id) + '">Apagar</button></td></tr>').join('') + '</tbody></table></div>' : vazio('Sem anexos', 'Junte fotografias e documentos a cada registo, ou carregue-os aqui.')), { pad: xs.length ? 0 : undefined }) };
  };
  // ---------- dados do sistema anterior ----------
  const WC = { m: '', id: '' };
  AG.ACTS['wc-m'] = (b) => { WC.m = b.dataset.v; WC.id = ''; render(); };
  AG.ACTS['wc-id'] = (b) => { WC.id = b.dataset.id; render(); };
  const NOME_MOD = { farm: 'Unidade de produção', field: 'Parcelas', crop: 'Subparcelas', homo_area: 'Zonas homogéneas', sector: 'Setores de rega', tank: 'Tanques', counter: 'Contadores', irrigation_system: 'Sistemas de rega', water_source: 'Origens da água', worker: 'Trabalhadores', worker_group: 'Grupos de trabalhadores', operation: 'Operações', justification: 'Justificações', break_motive: 'Motivos de pausa', equipment: 'Maquinaria', implement: 'Alfaias', tool: 'Ferramentas', working_width: 'Larguras de trabalho', package_type: 'Tipos de embalagem', operation_parameter: 'Parâmetros de operação', operation_parameter_category: 'Grupos de parâmetros', operation_parameter_qualifier: 'Qualificadores', harvest_objective: 'Objetivos de colheita', worker_contract: 'Contratos de mão de obra', farmware_contract: 'Contratos de equipamentos', infrastructure: 'Infraestruturas', bioclimatic: 'Bioclimáticos', catalogo: 'Catálogo de produtos', entidade: 'Entidades', contacto: 'Contactos', alerta: 'Alertas configurados', stock: 'Inventário (stock)', movimento: 'Movimentos de produtos', custo: 'Itens de custo' };
  AGDR.NOME_MOD = NOME_MOD;
  RENDER.importados = () => {
    const xs = L('wcx'); const por = {}; xs.forEach((x) => (por[x.model] = por[x.model] || []).push(x));
    const m = WC.m && por[WC.m] ? WC.m : Object.keys(por)[0];
    const sel = WC.id && ST.data.wcx.get(WC.id);
    const lista = m ? por[m].sort((a, b) => String(a.nome).localeCompare(String(b.nome))) : [];
    return { t: 'Dados importados', s: xs.length ? xs.length + ' configurações e listas importadas, com todos os campos' : 'Ainda não importou os dados completos do sistema anterior',
      h: xs.length ? '<div class="card"><div class="chips">' + Object.entries(por).sort((a, b) => (NOME_MOD[a[0]] || a[0]).localeCompare(NOME_MOD[b[0]] || b[0])).map(([k, v]) => '<button class="chip ' + (k === m ? 'on' : '') + '" data-act="wc-m" data-v="' + esc(k) + '">' + esc(NOME_MOD[k] || k) + ' (' + v.length + ')</button>').join('') + '</div></div>'
        + (sel ? box(esc(sel.nome || sel.wid), esc(NOME_MOD[sel.model] || sel.model) + ' · id de origem ' + esc(sel.wid), wcDetalhes({ wc: sel.campos }).replace('<details class="full">', '<details open>') + (sel.lista ? '<p class="mut" style="font-size:12px">Linha da lista: ' + esc(sel.lista.filter(Boolean).join(' · ')) + '</p>' : '') + (sel.anexos && sel.anexos.length ? '<p>' + sel.anexos.length + ' anexos</p>' : '')) : '')
        + box(esc(NOME_MOD[m] || m), lista.length + ' registos', '<div class="scroll"><table><tbody>' + lista.slice(0, 600).map((x) => '<tr><td>' + esc(x.nome || x.wid) + '</td><td class="mut" style="font-size:12px">' + esc((x.lista || []).filter(Boolean).slice(1, 5).join(' · ').slice(0, 160)) + '</td><td class="n"><button class="b s" data-act="wc-id" data-id="' + esc(x.id) + '">Ver tudo</button> <button class="b s" data-act="wcx-editar" data-id="' + esc(x.id) + '">Editar</button> <button class="b s neg" data-act="wcx-apagar" data-id="' + esc(x.id) + '">Apagar</button></td></tr>').join('') + '</tbody></table></div>', { pad: 0 })
        : vazio('Sem dados importados', 'Em Importar e cópias, importe a extração completa do sistema anterior (todas as configurações, registos desde o primeiro e anexos).') };
  };
  // Configurações do sistema anterior: editar os campos simples ou apagar
  AG.ACTS['wcx-apagar'] = async (b) => { const x = ST.data.wcx.get(b.dataset.id); if (!x) return; if (AGDR.confirmar && !(await AGDR.confirmar('Apagar', 'Apagar «' + (x.nome || x.wid) + '» dos dados importados?'))) return; await AG.apagar('wcx', x.id, true); if (WC.id === x.id) WC.id = ''; toast('Apagado.'); render(); };
  AG.ACTS['wcx-editar'] = (b) => {
    const x = ST.data.wcx.get(b.dataset.id); if (!x) return;
    const cs = Object.entries(x.campos || {}).filter(([, v]) => v == null || ['string', 'number', 'boolean'].includes(typeof v));
    let d = document.getElementById('dlg-wcx'); if (!d) { document.body.insertAdjacentHTML('beforeend', '<dialog id="dlg-wcx" class="dlg2"></dialog>'); d = document.getElementById('dlg-wcx'); }
    d.innerHTML = '<form method="dialog" id="fwcx" data-id="' + esc(x.id) + '"><header><h2>Editar: ' + esc(x.nome || x.wid) + '</h2><button type="button" class="b x" data-wcx="x" aria-label="Fechar">×</button></header><div class="body grid2">'
      + '<label class="full">Nome<input name="__nome" value="' + esc(x.nome || '') + '"></label>'
      + cs.map(([k, v]) => '<label>' + esc(k) + (typeof v === 'boolean' ? '<select name="' + esc(k) + '" data-t="b"><option value="1"' + (v ? ' selected' : '') + '>Sim</option><option value="0"' + (v ? '' : ' selected') + '>Não</option></select>' : '<input name="' + esc(k) + '" data-t="' + (typeof v === 'number' ? 'n' : 's') + '" value="' + esc(v == null ? '' : v) + '">') + '</label>').join('')
      + '<p class="full mut" style="font-size:13px;margin:0">As listas e campos compostos não se editam aqui.</p></div><footer><button type="button" class="b" data-wcx="x">Cancelar</button><button type="submit" class="b p">Guardar</button></footer></form>';
    d.showModal();
  };
  document.addEventListener('click', (e) => { if (e.target.closest && e.target.closest('[data-wcx="x"]')) document.getElementById('dlg-wcx').close(); });
  document.addEventListener('submit', async (e) => {
    if (e.target.id !== 'fwcx') return; e.preventDefault(); const f = e.target, x = ST.data.wcx.get(f.dataset.id); if (!x) return;
    const campos = { ...(x.campos || {}) }; let nome = x.nome;
    f.querySelectorAll('[name]').forEach((i) => { if (i.name === '__nome') { nome = i.value.trim(); return; } campos[i.name] = i.dataset.t === 'b' ? i.value === '1' : i.dataset.t === 'n' ? (i.value === '' ? null : Number(String(i.value).replace(',', '.'))) : i.value; });
    await AG.gravar('wcx', { ...x, nome, campos }); document.getElementById('dlg-wcx').close(); toast('Guardado.'); render();
  });
  // Separadores: registos importados (de ficheiros e do sistema anterior) e configurações do sistema anterior
  const IMPV = { aba: 'reg', col: '' };
  const COLS_IMP = [['atv', 'Atividades'], ['compra', 'Compras'], ['venda', 'Vendas'], ['custo', 'Custos'], ['receita', 'Receitas'], ['inv', 'Investimentos'], ['prod', 'Produtos'], ['trab', 'Trabalhadores'], ['maq', 'Máquinas'], ['ent', 'Entidades'], ['sub', 'Subparcelas'], ['parc', 'Parcelas']];
  const eImp = (o) => o && (o.fonte === 'Importação' || o.imp);
  AG.ACTS['impv-aba'] = (b) => { IMPV.aba = b.dataset.v; render(); };
  AG.ACTS['impv-col'] = (b) => { IMPV.col = b.dataset.v; render(); };
  const antigo = RENDER.importados;
  RENDER.importados = () => {
    const por = COLS_IMP.map(([c, n]) => [c, n, (ST.data[c] ? [...ST.data[c].values()] : []).filter(eImp)]).filter((x) => x[2].length);
    const nReg = por.reduce((t, x) => t + x[2].length, 0), nCfg = L('wcx').length;
    const abas = '<div class="itabs">' + [['reg', 'Registos importados (' + nReg + ')', 'atividades'], ['cfg', 'Configurações (' + nCfg + ')', 'definicoes']].map(([v, tt, ic]) => '<button class="' + (IMPV.aba === v ? 'on' : '') + '" data-act="impv-aba" data-v="' + v + '">' + I(ic, 26) + '<span>' + tt + '</span></button>').join('') + '</div>';
    if (IMPV.aba === 'cfg') { const r = antigo(); return { ...r, h: abas + r.h }; }
    const c = IMPV.col && por.some((x) => x[0] === IMPV.col) ? IMPV.col : por.length ? por[0][0] : '';
    const rows = c ? por.find((x) => x[0] === c)[2].slice().sort((a, b) => String(b.data || '').localeCompare(String(a.data || '')) || String(a.nome || '').localeCompare(String(b.nome || ''))) : [];
    const desc = (o) => esc(o.nome || o.operacao || o.desc || o.fruta || (o.prod && (ST.data.prod.get(o.prod) || {}).nome) || '');
    const tC = C.taxasCompra(S(), AG.cfg()), tD = C.docTotais(S(), AG.cfg());
    const taxaDe = (o) => (c === 'compra' ? tC(o) : c === 'venda' ? C.ivaVenda(o, AG.cfg()) : c === 'receita' ? C.ivaReceita(o, AG.cfg()) : c === 'inv' ? C.ivaInv(o, AG.cfg()) : c === 'doc' ? (N(o.valor) ? (tD(o).total / N(o.valor) - 1) * 100 : 0) : C.ivaCusto(o, AG.cfg()));
    const orig = (o) => esc(o.imp && o.imp.ficheiro ? o.imp.ficheiro + (o.imp.linha ? ' (linha ' + o.imp.linha + ')' : '') : 'Sistema anterior');
    const cols = [['data', 'Data'], [desc, 'Registo'], [(o) => esc(o.cliente || o.fornecedor || (c === 'atv' && window.IMPF && IMPF.NOME_TIPO[o.tipo]) || o.tipo || ''), 'Tipo / entidade'], [(o) => (o.valor != null && o.valor !== '' ? AGDR.vIva(N(o.valor), N(o.valor_iva) > 0 ? N(o.valor_iva) : C.comIva(o.valor, taxaDe(o)), AG.eur) : o.kg ? AG.fmt0(o.kg) + ' kg' : ''), 'Valor / kg', 1], [orig, 'Origem']];
    const h = abas + (nReg ? '<div class="card"><div class="chips">' + por.map(([k, n, xs]) => '<button class="chip ' + (k === c ? 'on' : '') + '" data-act="impv-col" data-v="' + k + '">' + n + ' (' + xs.length + ')</button>').join('') + '</div></div><div class="card">' + AG.tabelaGen(c, rows, cols) + '</div>'
      : vazio('Sem registos importados', 'Os registos vindos do sistema anterior ou de ficheiros (Definições › Importar dados) aparecem aqui para ver, editar ou apagar.'));
    return { t: 'Dados importados', s: nReg + ' registos importados e ' + nCfg + ' configurações do sistema anterior. Veja, edite ou apague cada um.', h };
  };
})();

// ---------- importação vinda do separador do sistema anterior e administração da base de dados ----------
(function () {
  const AG = window.AG, AGDR = window.AGDR; if (!AG || !AGDR) return;
  const { esc, $, toast, RENDER, VIEWS, fmt0, vazio } = AG;
  const render = () => AG.render(), I = AGDR.ICON, box = AGDR.box;
  const dt = (d) => (d ? AG.dataHora(d) : '—');
  // Dados enviados pelo separador do sistema anterior (window.open + postMessage). Só se aceita essa origem e a importação pede confirmação.
  window.addEventListener('message', (e) => {
    if (e.origin !== 'https://app.wisecrop.com' || !e.data || e.data.tipo !== 'agrodr-wisecrop') return;
    AG.importarObj(e.data.dados); location.hash = 'dados'; toast('Dados recebidos. Confirme a importação.');
    try { e.source.postMessage({ tipo: 'agrodr-recebido' }, e.origin); } catch (x) {}
  });
  if (window.opener) { try { window.opener.postMessage({ tipo: 'agrodr-pronto' }, 'https://app.wisecrop.com'); } catch (e) {} }

  // A administração (utilizadores, explorações, auditoria e sistema) está em agrodr-admin.js.

})();
