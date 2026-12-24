// AgroDR — sistemas de rega ligados (menu Rega).
// RegaDR: ligação direta e segura pelo agente agrodr_ligacao.py no Raspberry (só saída, HTTPS).
//   * estado ao vivo: modo, setores a regar, programas;
//   * cada rega feita entra sozinha no caderno de campo (Rega/Fertirrega), no setor certo;
//   * RegaDR com a API 2 (painel 2026-12-18.2+): o AgroDR só gere os programas de rega e regista as
//     regas e as fertirregas — ver regadr-ligacao/REGADR.md: lista, cria, altera e apaga programas
//     (pedidos v2 assinados, um por programa de cada vez, cancelável enquanto está à espera); cada
//     fertirrega entra no caderno de campo como fertilização, com os produtos do depósito
//     (Definições › Rega › Depósitos de fertirrega → produtos);
//   * outros sistemas (se ligados NO Raspberry): parar a rega, repor automático, iniciar um programa.
//     Cada comando é assinado neste dispositivo com uma chave ECDSA P-256 que não se pode copiar
//     (fica guardada no navegador como chave não exportável); o Raspberry só aceita as chaves
//     que lá foram autorizadas.
// Agrónic (Progrés) e outros: o Agrónic só comunica com a nuvem VEGGA, sem API pública; o histórico
// de rega exportado (CSV) importa-se aqui. Qualquer outro sistema pode usar o mesmo protocolo seguro.
(function (C) {
  const AG = window.AG, AGDR = window.AGDR;
  if (!AG || !AGDR || !C) return;
  const { L, esc, N, hoje, toast, ls } = AG;
  const ST = { disp: null, carregado: 0, erro: '', a: false, papel: '', chave: undefined, novo: null, cmds: {}, csv: null, aberto: ls.get('rega_aberto') || '' };
  const SITE = 'https://dcr2004.github.io/agrodr/regadr-ligacao/';
  const cli = () => (AG.bdCli ? AG.bdCli() : null);
  const conf = () => (AG.bdConf ? AG.bdConf() : {});
  const ligado = () => { const c = cli(), f = conf(); return !!(c && c.sessao && f.exp); };
  const hhmm = (iso) => (iso ? String(iso).slice(11, 16) : '');
  const dataPt = (iso) => (iso ? String(iso).slice(0, 10).split('-').reverse().join('/') : '');
  const ha = (iso) => { const m = Math.round((Date.now() - Date.parse(iso)) / 60000); return m < 1 ? 'agora' : m < 60 ? 'há ' + m + ' min' : m < 1440 ? 'há ' + Math.round(m / 60) + ' h' : 'há ' + Math.round(m / 1440) + ' dias'; };
  const b64u = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const b64uTxt = (txt) => b64u(new TextEncoder().encode(txt));
  const deB64u = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (s.length % 4)) % 4)), (c) => c.charCodeAt(0));
  const canon = (o) => JSON.stringify(Object.keys(o).sort().reduce((a, k) => ((a[k] = o[k]), a), {}));
  const hex = (n) => Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) => b.toString(16).padStart(2, '0')).join('');
  const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
  const MODOS = { automatico: 'Automático', manual: 'Manual', paragem: 'Desligado (manutenção)', desligado: 'Desligado (manutenção)' };
  const parado = (m) => m === 'paragem' || m === 'desligado';

  // ---------- chave de assinatura deste dispositivo (não exportável) ----------
  async function minhaChave(criar) {
    if (ST.chave !== undefined && !(criar && !ST.chave)) return ST.chave;
    let k = null; try { k = await AG.IDB.get('rega_chave'); } catch (e) {}
    if (!k && criar) {
      const kp = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
      const jwk = await crypto.subtle.exportKey('jwk', kp.publicKey);
      const id = 'k' + Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new Uint8Array([...deB64u(jwk.x), ...deB64u(jwk.y)]))), (b) => b.toString(16).padStart(2, '0')).join('').slice(0, 16);
      const nome = (navigator.userAgentData && navigator.userAgentData.platform) || (/Android/.test(navigator.userAgent) ? 'Android' : /iPhone|iPad/.test(navigator.userAgent) ? 'iPhone/iPad' : /Windows/.test(navigator.userAgent) ? 'Windows' : 'navegador');
      k = { id, x: jwk.x, y: jwk.y, priv: kp.privateKey, nome: nome + ' · ' + new Date().toISOString().slice(0, 10) };
      await AG.IDB.set('rega_chave', k);
    }
    ST.chave = k || null; return ST.chave;
  }
  const codigoChave = (k) => 'AGRODRK1.' + b64uTxt(JSON.stringify({ k: { x: k.x, y: k.y, nome: k.nome } }));

  // ---------- leitura (dispositivos, eventos → caderno de campo, comandos) ----------
  async function carregar(forcar) {
    if (!ligado() || ST.a) return;
    if (!forcar && Date.now() - ST.carregado < 20000) return;
    ST.a = true;
    const c = cli(), f = conf();
    try {
      if (!ST.papel) { const u = c.sessao.user && c.sessao.user.id; const m = u ? await c.rest('membros?exploracao_id=eq.' + f.exp + '&user_id=eq.' + u + '&select=papel') : []; ST.papel = (m && m[0] && m[0].papel) || 'leitor'; }
      ST.disp = await c.rest('rega_dispositivos?exploracao=eq.' + f.exp + '&select=id,nome,tipo,comandos,chaves,estado,estado_em,versao,criado_em&order=criado_em');
      const cm = await c.rest('rega_comandos?exploracao=eq.' + f.exp + '&select=id,dispositivo,pedido,estado,resultado,criado_em,atualizado&order=criado_em.desc&limit=30');
      ST.cmds = {}; (cm || []).forEach((x) => { (ST.cmds[x.dispositivo] = ST.cmds[x.dispositivo] || []).push(x); });
      await importarEventos(c, f);
      ST.erro = '';
    } catch (e) { ST.erro = (e && e.message) || String(e); }
    await minhaChave(false);
    ST.carregado = Date.now(); ST.a = false;
    if (location.hash === '#rega') AG.render();
  }
  async function importarEventos(c, f) {
    const k = 'rega_ev_' + f.exp; let ult = N(ls.get(k)) || 0, n = 0;
    for (let pag = 0; pag < 20; pag++) {
      const evs = await c.rest('rega_eventos?exploracao=eq.' + f.exp + '&tipo=eq.rega&id=gt.' + ult + '&order=id&limit=500&select=id,dispositivo,chave,dados,quando');
      if (!evs || !evs.length) break;
      for (const e of evs) { if (await gravarRega(e)) n++; ult = e.id; }
      ls.set(k, ult);
      if (evs.length < 500) break;
    }
    if (n) toast(n + ' rega(s) do RegaDR registada(s) no caderno de campo.');
    // fertirregas (RegaDR API 2): uma atividade por depósito e por setor, com os litros estimados pelo painel
    const kf = 'rega_evf_' + f.exp; let ultf = N(ls.get(kf)) || 0, nf = 0;
    for (let pag = 0; pag < 20; pag++) {
      const evs = await c.rest('rega_eventos?exploracao=eq.' + f.exp + '&tipo=eq.fertirrega&id=gt.' + ultf + '&order=id&limit=500&select=id,dispositivo,chave,dados,quando');
      if (!evs || !evs.length) break;
      for (const e of evs) { nf += await gravarFert(e); ultf = e.id; }
      ls.set(kf, ultf);
      if (evs.length < 500) break;
    }
    if (nf) toast(nf + ' fertirrega(s) do RegaDR registada(s) no caderno de campo.');
  }
  // Depósitos de fertirrega do RegaDR → produtos do AgroDR (Definições › Rega): cfg «regadr_fert»
  //   { '<dispositivo>|<depósito>': [{ p: id do produto, q: quantidade por litro de solução }] }
  const cfgFert = () => (AG.ST.data.cfg && AG.ST.data.cfg.get('regadr_fert')) || { id: 'regadr_fert', map: {} };
  // A preparação do tanque mais recente desse depósito (até à data da fertirrega) manda sobre a configuração:
  //   quantidade por litro = quantidade do produto ÷ volume preparado.
  const tanqueDe = (disp, dep, data) => L('atv').filter((a) => a.tipo === 'tanque' && (a.deposito_fert === disp + '|' + dep || a.deposito_fert === dep) && N(a.volume_l) > 0 && (a.prods || []).length && (!data || String(a.data) <= data)).sort((a, b) => String(b.data).localeCompare(String(a.data)))[0];
  const prodsDep = (disp, dep, data) => { const t = tanqueDe(disp, dep, data); if (t) return t.prods.filter((x) => x && x.p && N(x.q) > 0).map((x) => ({ p: x.p, q: N(x.q) / N(t.volume_l), tanque: t.id })); return ((cfgFert().map || {})[disp + '|' + dep] || []).filter((x) => x && x.p && N(x.q) > 0); };
  AGDR.prodsDepositoFert = prodsDep;
  // depósitos de fertirrega de todos os sistemas RegaDR ligados (para a preparação do tanque)
  AGDR.depositosFert = () => (ST.disp || []).flatMap((d) => (((d.estado || {}).catalogo || {}).depositos_fert || []).map((x) => ({ k: d.id + '|' + x.nome, nome: (ST.disp.length > 1 ? (d.nome || 'RegaDR') + ' · ' : '') + x.nome })));
  const num = (v, c) => String(Math.round(N(v) * (c || 10)) / (c || 10)).replace('.', ',');
  // Uma fertirrega pode ter vários setores (rega simultânea): os litros dividem-se pela área das subparcelas
  // de cada setor (sem área, em partes iguais). Devolve quantas atividades novas gravou.
  function repartir(setoresR, litros) {
    const sts = setoresR.map((s) => ({ nome: s, st: setorDe(s) }));
    const area = (st) => (st ? (st.subs || []).reduce((t, id) => t + N((AG.ST.data.sub && AG.ST.data.sub.get(id) || {}).area_ha), 0) : 0);
    const as = sts.map((x) => area(x.st)), tot = as.reduce((a, b) => a + b, 0);
    return sts.map((x, i) => ({ ...x, litros: litros == null ? null : tot > 0 ? (litros * as[i]) / tot : litros / sts.length }));
  }
  async function gravarFert(e) {
    const d = e.dados || {}, ini = String(d.inicio || e.quando || ''), fim = String(d.fim || '');
    const setoresR = (Array.isArray(d.setores) && d.setores.length ? d.setores : ['']).map(String);
    let temL = d.litros != null && d.litros !== '' && N(d.litros) > 0, origemL = 'estimado pelo RegaDR';
    // sem caudal no painel: os litros indicados no programa (no AgroDR); sem esses, ficam por indicar e os alertas pedem-nos
    if (!temL && d.programa && litrosProg(e.dispositivo, d.programa, d.deposito) > 0) { d.litros = litrosProg(e.dispositivo, d.programa, d.deposito) * Math.max(1, (Array.isArray(d.setores) ? d.setores.length : 1)); temL = true; origemL = 'indicado no programa'; }
    const disp = (ST.disp || []).find((x) => x.id === e.dispositivo), nomeD = (disp && disp.nome) || 'RegaDR';
    let n = 0;
    for (const x of repartir(setoresR, temL ? N(d.litros) : null)) {
      const id = 'rdrf-' + String(e.dispositivo).slice(0, 8) + '-' + e.chave + '-' + x.nome;
      if (AG.ST.data.atv.has(id)) continue;
      const prods = temL ? prodsDep(e.dispositivo, d.deposito, ini.slice(0, 10)).map((p) => ({ p: p.p, q: Math.round(x.litros * N(p.q) * 1000) / 1000 })) : [];
      const notas = 'Registado pelo ' + nomeD + ': ' + (d.deposito || 'depósito') + (x.nome ? ' · ' + x.nome : '') + (d.programa ? ' · ' + d.programa : '') + ' · ' + hhmm(ini) + '–' + hhmm(fim)
        + ' (' + num(d.minutos) + ' min' + (temL ? ' · cerca de ' + num(x.litros) + ' L, ' + origemL : ' · litros por indicar') + ')' + (d.vazio ? ' · o depósito ficou vazio' : '')
        + (temL && !prods.length ? ' · sem produtos configurados para este depósito (Definições › Rega)' : '');
      await AG.gravar('atv', { id, tipo: 'fertilizacao', operacao: 'Fertirrega', data: ini.slice(0, 10) || hoje(), hora_ini: hhmm(ini), data_fim: fim.slice(0, 10),
        setor: x.st ? x.st.id : '', subs: x.st ? x.st.subs || [] : [], ...(prods.length ? { prods } : {}), notas, fonte: 'RegaDR', exportavel: 'Sim',
        regadr: { dispositivo: e.dispositivo, deposito: d.deposito || '', setores: setoresR, setor: x.nome, programa: d.programa || '', inicio: ini, fim, minutos: N(d.minutos), ...(temL ? { litros: Math.round(x.litros * 100) / 100, litros_total: N(d.litros), origem_litros: origemL } : { litros_pendentes: true }), litros_estimados: true, ...(d.vazio ? { vazio: true } : {}) } });
      n++;
    }
    return n;
  }
  function setorDe(nome) {
    const n = norm(nome);
    return L('setor').find((s) => norm(s.regadr_nome) === n) || L('setor').find((s) => norm(s.nome) === n) || null;
  }
  async function gravarRega(e) {
    const d = e.dados || {}, id = 'rdr-' + String(e.dispositivo).slice(0, 8) + '-' + e.chave;
    if (AG.ST.data.atv.has(id)) return false;
    const st = setorDe(d.setor), ini = String(d.inicio || e.quando || ''), fim = String(d.fim || '');
    const disp = (ST.disp || []).find((x) => x.id === e.dispositivo);
    await AG.gravar('atv', { id, tipo: 'rega', data: ini.slice(0, 10) || hoje(), hora_ini: hhmm(ini), data_fim: fim.slice(0, 10), operacao: 'Rega', setor: st ? st.id : '', subs: st ? st.subs || [] : [],
      horas_rega: Math.round((N(d.minutos) / 60) * 100) / 100, ...(N(d.m3) > 0 ? { m3: N(d.m3) } : {}), ...(d.ce != null && d.ce !== '' ? { ce: N(d.ce) } : {}), ...(d.ph != null && d.ph !== '' ? { ph: N(d.ph) } : {}), notas: 'Registado pelo ' + ((disp && disp.nome) || 'RegaDR') + ': ' + (d.setor || '') + (d.programa ? ' · ' + d.programa : '') + ' · ' + hhmm(ini) + '–' + hhmm(fim) + ' (' + String(N(d.minutos)).replace('.', ',') + ' min' + (N(d.m3) > 0 ? ' · ' + String(Math.round(N(d.m3) * 100) / 100).replace('.', ',') + ' m³' : '') + ')' + (Array.isArray(d.fertilizantes) && d.fertilizantes.length ? ' · fertilizantes: ' + d.fertilizantes.slice(0, 10).map((x) => String((x && x.nome) || '') + (x && x.litros ? ' ' + N(x.litros) + ' L' : '')).join(', ') : ''),
      fonte: 'RegaDR', regadr: { dispositivo: e.dispositivo, setor: d.setor || '', programa: d.programa || '', inicio: ini, fim, minutos: N(d.minutos), ...(N(d.m3) > 0 ? { m3: N(d.m3) } : {}) }, exportavel: 'Sim' });
    return true;
  }
  setInterval(() => { if (ligado() && !document.hidden) carregar(false); }, 60000);
  setTimeout(() => { if (ligado()) carregar(true); }, 4000);

  // ---------- comandos ----------
  async function comando(disp, acao, programa) {
    const k = await minhaChave(false);
    if (!k || !(disp.chaves || []).some((x) => x.id === k.id)) { toast('Este dispositivo não está autorizado no Raspberry do RegaDR.'); return; }
    const pedido = { v: 1, d: disp.id, acao, n: hex(16), t: Date.now(), ...(acao === 'programa' ? { programa } : {}) };
    const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, k.priv, new TextEncoder().encode(canon(pedido)));
    try {
      await cli().rpc('rega_enviar_comando', { p_disp: disp.id, p_pedido: pedido, p_assinatura: b64u(sig), p_chave: k.id });
      toast('Comando enviado. O RegaDR recebe-o na próxima ligação (até 30 s).');
    } catch (e) { toast('Não foi enviado: ' + ((e && e.message) || e)); }
    ST.carregado = 0; setTimeout(() => carregar(true), 1500);
    let n = 0; const t = setInterval(() => { n++; carregar(true); const ult = (ST.cmds[disp.id] || [])[0]; if (n > 16 || (ult && ['executado', 'recusado', 'expirado'].includes(ult.estado))) clearInterval(t); }, 8000);
  }
  const NOME_ACAO = { parar: 'Parar a rega agora', automatico: 'Repor o modo automático', programa: 'Iniciar o programa', programa_gravar: 'Gravar o programa', programa_apagar: 'Apagar o programa' };
  // RegaDR com a API 2 (painel 2026-12-18.2+, agente 2.0.0): o AgroDR só gere os programas e regista as regas e
  // as fertirregas; não pára a rega, não muda o modo nem inicia programas (ver regadr-ligacao/REGADR.md)
  const soProgramas = (d) => d.tipo === 'regadr';
  AG.ACTS['rega-cmd'] = (b) => {
    const disp = (ST.disp || []).find((x) => x.id === b.dataset.d); if (!disp) return;
    const acao = b.dataset.a, prog = b.dataset.p || '';
    const txt = acao === 'parar' ? 'Parar já toda a rega em «' + disp.nome + '»? O sistema fica em Manual até repor o automático.' : acao === 'automatico' ? 'Repor o modo automático em «' + disp.nome + '»? Os programas agendados voltam a iniciar à hora marcada.' : 'Iniciar agora o programa «' + prog + '» em «' + disp.nome + '»?';
    const d = document.getElementById('dlg');
    d.innerHTML = '<form method="dialog" id="frcmd"><header><h2>' + esc(NOME_ACAO[acao]) + '</h2><button type="button" class="b x" data-act="fechar" aria-label="Fechar" title="Fechar">×</button></header><div class="body"><p>' + esc(txt) + '</p><p class="mut" style="font-size:13px">O comando vai assinado por este dispositivo. O painel do RegaDR aplica todas as regras de segurança (pressostatos, relés de nível, autómatos sem comunicação) e pode recusá-lo.</p><input type="hidden" name="d" value="' + esc(disp.id) + '"><input type="hidden" name="a" value="' + esc(acao) + '"><input type="hidden" name="p" value="' + esc(prog) + '"></div><footer><button type="button" class="b" data-act="fechar">Cancelar</button><button type="submit" class="b ' + (acao === 'parar' ? 'd' : 'p') + '">' + esc(NOME_ACAO[acao]) + '</button></footer></form>';
    d.showModal();
  };
  AG.ON.submit.frcmd = async (f) => { const disp = (ST.disp || []).find((x) => x.id === f.elements.d.value); document.getElementById('dlg').close(); if (disp) await comando(disp, f.elements.a.value, f.elements.p.value); };

  // ---------- programas do RegaDR (API 2): criar, alterar e apagar (regadr-ligacao/REGADR.md, secções 4.1 e 5) ----------
  const DIAS = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];
  const api2 = (d) => soProgramas(d) && !!d.estado && N(d.estado.api) === 2;
  const nomePedido = (p) => { if (p.programa) return p.programa; try { return JSON.parse(p.def || '{}').nome || ''; } catch (e) { return ''; } };
  const emCurso = (d) => (ST.cmds[d.id] || []).filter((x) => x.estado === 'pendente' || x.estado === 'entregue');
  const temPedido = (d, nome) => emCurso(d).some((x) => [x.pedido.programa, nomePedido(x.pedido)].some((n) => n && norm(n) === norm(nome)));
  const durTxt = (m) => (N(m) >= 60 ? Math.floor(N(m) / 60) + ' h ' + (N(m) % 60 ? (N(m) % 60) + ' min' : '') : N(m) + ' min').trim();
  const podeGerir = (d) => { const k = ST.chave; return ST.papel === 'dono' && d.comandos && !!k && (d.chaves || []).some((x) => x.id === k.id) && api2(d) && !(d.estado || {}).programas_incompletos; };
  // As regras do formulário «Novo programa» do painel (secção 5.2). Devolve a lista de problemas (vazia = válido).
  function validarPrograma(def, cat, programas, atual) {
    const er = [], lim = (cat && cat.limites) || {}, nomes = (xs) => (xs || []).map((x) => x.nome);
    const setC = nomes(cat && cat.setores), bomC = nomes(cat && cat.bombas), depC = nomes(cat && cat.depositos_fert);
    const nome = String(def.nome || '').trim(), maxN = N(lim.nome) || 60;
    if (!nome || nome.length > maxN) er.push('O nome tem de ter entre 1 e ' + maxN + ' caracteres.');
    if (/["<>\\`]/.test(nome)) er.push('O nome não pode ter aspas, <, >, \\ nem o acento grave.');
    if ((programas || []).some((p) => norm(p.nome) === norm(nome) && (!atual || norm(p.nome) !== norm(atual)))) er.push('Já existe um programa com o nome «' + nome + '» no painel.');
    if (!atual && (programas || []).length >= (N(lim.programas) || 100)) er.push('O painel já tem o máximo de ' + (N(lim.programas) || 100) + ' programas.');
    if (!Array.isArray(def.dias) || def.dias.length !== 7) er.push('Escolha os dias da semana.');
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(String(def.hora || ''))) er.push('A hora tem de estar entre 00:00 e 23:59.');
    const maxD = N(lim.duracao_min) || 1499;
    if (!Number.isInteger(def.duracao_min) || def.duracao_min < 1 || def.duracao_min > maxD) er.push('A duração tem de ser de 1 a ' + maxD + ' minutos (' + durTxt(maxD) + ').');
    if (!['sequencial', 'simultanea'].includes(def.execucao)) er.push('Escolha a execução: sequencial ou simultânea.');
    const ss = def.setores || [];
    if (!ss.length) er.push('Escolha pelo menos um setor.');
    if (new Set(ss).size !== ss.length) er.push('Há setores repetidos.');
    ss.filter((s) => !setC.includes(s)).forEach((s) => er.push('Setor que não existe no painel: ' + s + '.'));
    const bs = def.bombas || [];
    if (new Set(bs).size !== bs.length) er.push('Há bombas repetidas.');
    bs.filter((b) => !bomC.includes(b)).forEach((b) => er.push('Bomba que não existe no painel: ' + b + '.'));
    if (!bs.length && def.sem_bomba !== true) er.push('Este programa não tem nenhuma bomba: confirme que só rega por gravidade.');
    if (bs.length && def.sem_bomba) er.push('«Sem bomba» só com nenhuma bomba escolhida.');
    const fe = def.fertirrega || {}, ds = fe.depositos || [];
    if (new Set(ds).size !== ds.length) er.push('Há depósitos de fertirrega repetidos.');
    ds.filter((x) => !depC.includes(x)).forEach((x) => er.push('Depósito de fertirrega que não existe no painel: ' + x + '.'));
    if (!['simultaneo', 'sequencial', 'esvaziar'].includes(fe.modo)) er.push('Modo de fertirrega inválido.');
    const maxR = N(lim.repeticoes) || 10;
    if (!Number.isInteger(def.repeticoes) || def.repeticoes < 1 || def.repeticoes > maxR) er.push('O número de regas tem de ser de 1 a ' + maxR + '.');
    if (def.repeticoes > 1 && !(def.pausa_min >= 1)) er.push('Com mais de uma rega, a pausa entre regas tem de ser de pelo menos 1 minuto.');
    if (def.repeticoes === 1 && def.pausa_min !== 0) er.push('Com uma só rega, a pausa entre regas é 0.');
    if (def.limpar_filtros_no_fim && !ss.some((s) => ((cat && cat.setores) || []).some((x) => x.nome === s && x.limpeza_filtros))) er.push('Nenhum dos setores escolhidos tem limpeza de filtros.');
    return er;
  }
  function defPorOmissao(cat, programas) {
    let i = 1; const ns = (programas || []).map((p) => norm(p.nome)); while (ns.includes(norm('Programa ' + i))) i++;
    const b = ((cat && cat.bombas) || [])[0];
    return { nome: 'Programa ' + i, ativo: true, dias: [true, true, true, true, true, true, true], hora: '06:00', duracao_min: 20, execucao: 'sequencial', setores: [], bombas: b ? [b.nome] : [], sem_bomba: false, fertirrega: { depositos: [], modo: 'simultaneo' }, repeticoes: 1, pausa_min: 0, limpar_filtros_no_fim: false };
  }
  // só os campos do contrato, pela ordem do contrato
  const limparDef = (x) => { const fe = x.fertirrega || {}, ds = fe.depositos || []; const rep = Math.round(N(x.repeticoes)) || 1;
    return { nome: String(x.nome || '').trim(), ativo: !!x.ativo, dias: (x.dias || []).slice(0, 7).map(Boolean), hora: String(x.hora || ''), duracao_min: Math.round(N(x.duracao_min)), execucao: x.execucao, setores: (x.setores || []).slice(), bombas: (x.bombas || []).slice(), sem_bomba: !(x.bombas || []).length && !!x.sem_bomba,
      fertirrega: { depositos: ds.slice(), modo: ds.length >= 2 ? fe.modo || 'simultaneo' : 'simultaneo' }, repeticoes: rep, pausa_min: rep > 1 ? Math.round(N(x.pausa_min)) : 0, limpar_filtros_no_fim: !!x.limpar_filtros_no_fim }; };
  async function pedidoV2(disp, acao, extra) {
    const k = await minhaChave(false);
    if (!k || !(disp.chaves || []).some((x) => x.id === k.id)) { toast('Este dispositivo não está autorizado no Raspberry do RegaDR.'); return false; }
    const pedido = { v: 2, d: disp.id, acao, n: hex(16), t: Date.now(), ...extra };
    const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, k.priv, new TextEncoder().encode(canon(pedido)));
    try { await cli().rpc('rega_enviar_comando', { p_disp: disp.id, p_pedido: pedido, p_assinatura: b64u(sig), p_chave: k.id }); }
    catch (e) { toast('Não foi enviado: ' + ((e && e.message) || e)); return false; }
    toast('Pedido enviado. O RegaDR aplica-o na próxima ligação do Raspberry (pode demorar até 7 dias, se estiver sem internet).');
    ST.carregado = 0; setTimeout(() => carregar(true), 1500);
    return true;
  }
  // Litros de solução por rega indicados no AgroDR, para depósitos sem caudal no painel (litros por minuto = 0).
  // Guardam-se na configuração «regadr_fert» (litros_prog: { '<disp>|<programa>|<depósito>': litros }).
  const litrosProg = (disp, prog, dep) => N(((cfgFert().litros_prog) || {})[disp + '|' + prog + '|' + dep]);
  function litrosProgHTML(P, cat, def) {
    const sem = (cat.depositos_fert || []).filter((x) => def.fertirrega.depositos.includes(x.nome) && !(N(x.litros_min) > 0));
    if (!sem.length) return '';
    return '<div class="warnbox" style="margin-top:8px;font-size:13px"><b>Sem caudal no painel:</b> o RegaDR não consegue estimar os litros de fertirrega destes depósitos. Indique os litros de solução que cada rega gasta (o AgroDR assume-os nos registos; se ficarem em branco, os alertas pedem os litros depois de cada fertirrega).<div class="row" style="gap:10px;margin-top:6px">'
      + sem.map((x) => '<label style="min-width:180px">' + esc(x.nome) + ' (L por setor, em cada rega)<input type="number" min="0" step="any" data-pf-litros="' + esc(x.nome) + '" value="' + esc(P.litros && P.litros[x.nome] != null ? P.litros[x.nome] : litrosProg(P.d, def.nome || P.atual, x.nome) || '') + '"></label>').join('') + '</div></div>';
  }
  async function gravarLitrosProg(P, nome, f) {
    const xs = [...f.querySelectorAll('[data-pf-litros]')]; if (!xs.length) return;
    const c = JSON.parse(JSON.stringify(cfgFert())); c.litros_prog = c.litros_prog || {};
    xs.forEach((i) => { const k = P.d + '|' + nome + '|' + i.dataset.pfLitros; if (N(i.value) > 0) c.litros_prog[k] = N(i.value); else delete c.litros_prog[k]; });
    await AG.gravar('cfg', c);
  }
  // formulário (ST.pf: { d: id do dispositivo, atual: nome atual ou '', versao, def, erros })
  function lerForm(f) {
    const P = ST.pf; if (!P || !f) return; const def = P.def, el = f.elements;
    def.nome = el.nome.value; def.ativo = el.ativo.checked; def.hora = el.hora.value; def.duracao_min = Math.round(N(el.duracao_min.value));
    def.dias = DIAS.map((x, i) => !!(el['dia' + i] && el['dia' + i].checked)); def.execucao = el.execucao.value;
    def.bombas = [...f.querySelectorAll('[data-pf-bomba]:checked')].map((x) => x.value); def.sem_bomba = !!(el.sem_bomba && el.sem_bomba.checked);
    def.fertirrega = { depositos: [...f.querySelectorAll('[data-pf-dep]:checked')].map((x) => x.value), modo: el.modo_fert ? el.modo_fert.value : 'simultaneo' };
    P.litros = P.litros || {}; f.querySelectorAll('[data-pf-litros]').forEach((i) => { P.litros[i.dataset.pfLitros] = i.value; });
    def.repeticoes = Math.round(N(el.repeticoes.value)) || 1; def.pausa_min = Math.round(N(el.pausa_min.value)); def.limpar_filtros_no_fim = !!(el.limpar && el.limpar.checked && !el.limpar.disabled);
  }
  function desenharForm() {
    const P = ST.pf, disp = (ST.disp || []).find((x) => x.id === P.d); if (!disp) return;
    const e = disp.estado || {}, cat = e.catalogo || {}, def = P.def, chk = (v) => (v ? ' checked' : '');
    const setC = cat.setores || [], livres = setC.filter((s) => !def.setores.includes(s.nome));
    const temLimpeza = def.setores.some((s) => setC.some((x) => x.nome === s && x.limpeza_filtros));
    const dlg = document.getElementById('dlg');
    dlg.innerHTML = '<form method="dialog" id="frprog" novalidate><header><h2>' + (P.atual ? 'Alterar o programa «' + esc(P.atual) + '»' : 'Novo programa de rega') + '</h2><button type="button" class="b x" data-act="fechar" aria-label="Fechar" title="Fechar">×</button></header><div class="body grid2">'
      + '<label>Nome<input name="nome" maxlength="' + (N((cat.limites || {}).nome) || 60) + '" value="' + esc(def.nome) + '" required></label><label class="chk" style="align-self:end"><input type="checkbox" name="ativo"' + chk(def.ativo) + '> Programa ativo</label>'
      + '<div class="full"><span class="lbl">Dias da semana</span><div class="row" style="gap:10px">' + DIAS.map((x, i) => '<label class="chk"><input type="checkbox" name="dia' + i + '"' + chk(def.dias[i]) + '> ' + x + '</label>').join('') + '</div></div>'
      + '<label>Hora de início<input name="hora" type="time" value="' + esc(def.hora) + '" required></label><label>Duração (minutos)<input name="duracao_min" type="number" min="1" max="' + (N((cat.limites || {}).duracao_min) || 1499) + '" step="1" value="' + esc(def.duracao_min) + '"></label>'
      + '<label class="full">Execução<select name="execucao"><option value="sequencial"' + (def.execucao === 'sequencial' ? ' selected' : '') + '>Sequencial: um setor de cada vez (a duração é de cada setor)</option><option value="simultanea"' + (def.execucao === 'simultanea' ? ' selected' : '') + '>Simultânea: todos os setores ao mesmo tempo (a duração é de todos juntos)</option></select></label>'
      + '<div class="full"><span class="lbl">Setores, pela ordem de rega</span>' + (def.setores.length ? '<ol class="pf-set">' + def.setores.map((s, i) => '<li><span>' + esc(s) + '</span> <button type="button" class="b s" data-act="pf-set" data-op="sobe" data-i="' + i + '"' + (i ? '' : ' disabled') + ' aria-label="Subir">↑</button><button type="button" class="b s" data-act="pf-set" data-op="desce" data-i="' + i + '"' + (i < def.setores.length - 1 ? '' : ' disabled') + ' aria-label="Descer">↓</button><button type="button" class="b s d" data-act="pf-set" data-op="tira" data-i="' + i + '" aria-label="Tirar">✕</button></li>').join('') + '</ol>' : '<p class="mut" style="margin:4px 0">Nenhum setor escolhido.</p>')
      + (livres.length ? '<div class="row" style="gap:6px"><select id="pf-novo-set">' + livres.map((s) => '<option>' + esc(s.nome) + '</option>').join('') + '</select><button type="button" class="b s" data-act="pf-set" data-op="junta">+ Juntar setor</button></div>' : '') + '</div>'
      + '<div class="full"><span class="lbl">Bombas</span><div class="row" style="gap:10px">' + ((cat.bombas || []).map((b) => '<label class="chk"><input type="checkbox" data-pf-bomba value="' + esc(b.nome) + '"' + chk(def.bombas.includes(b.nome)) + '> ' + esc(b.nome) + '</label>').join('') || '<span class="mut">O painel não tem bombas.</span>') + '</div>'
      + (!def.bombas.length ? '<label class="chk warnbox" style="margin-top:6px"><input type="checkbox" name="sem_bomba"' + chk(def.sem_bomba) + '> Este programa não tem nenhuma bomba: só rega se a água chegar por gravidade. Gravar assim.</label>' : '') + '</div>'
      + '<div class="full"><span class="lbl">Fertirrega</span><div class="row" style="gap:10px">' + ((cat.depositos_fert || []).map((x) => '<label class="chk"><input type="checkbox" data-pf-dep value="' + esc(x.nome) + '"' + chk(def.fertirrega.depositos.includes(x.nome)) + '> ' + esc(x.nome) + '</label>').join('') || '<span class="mut">O painel não tem depósitos de fertirrega.</span>') + '</div>'
      + (def.fertirrega.depositos.length >= 2 ? '<label style="margin-top:6px">Com vários depósitos<select name="modo_fert">' + [['simultaneo', 'Simultâneo (todos ao mesmo tempo)'], ['sequencial', 'Sequencial (um depois do outro)'], ['esvaziar', 'Esvaziar (um até ficar vazio, depois o seguinte)']].map(([v, t]) => '<option value="' + v + '"' + (def.fertirrega.modo === v ? ' selected' : '') + '>' + t + '</option>').join('') + '</select></label>' : '')
      + litrosProgHTML(P, cat, def)
      + (def.fertirrega.depositos.length ? '<p class="mut" style="font-size:13px;margin:6px 0 0">A fertirrega de cada setor começa depois da pré-rega (' + N(cat.prerega_min) + ' min) e acaba antes da pós-rega (' + N(cat.posrega_min) + ' min). Estes tempos mudam-se no painel.</p>' : '') + '</div>'
      + '<label>Número de regas (rega pulsada)<input name="repeticoes" type="number" min="1" max="' + (N((cat.limites || {}).repeticoes) || 10) + '" step="1" value="' + esc(def.repeticoes) + '"></label><label>Pausa entre regas (minutos)<input name="pausa_min" type="number" min="0" step="1" value="' + esc(def.pausa_min) + '"' + (def.repeticoes > 1 ? '' : ' disabled') + '></label>'
      + '<label class="chk full"><input type="checkbox" name="limpar"' + chk(def.limpar_filtros_no_fim && temLimpeza) + (temLimpeza ? '' : ' disabled') + '> Limpar os filtros no fim' + (temLimpeza ? '' : ' <span class="mut">(nenhum setor escolhido tem limpeza de filtros)</span>') + '</label>'
      + (P.erros && P.erros.length ? '<div class="full warnbox"><b>Corrija antes de gravar:</b><ul style="margin:4px 0 0 18px;padding:0">' + P.erros.map((x) => '<li>' + esc(x) + '</li>').join('') + '</ul></div>' : '')
      + '<p class="full mut" style="font-size:13px;margin:0">O pedido vai assinado por este dispositivo e espera pela próxima ligação do RegaDR (até 7 dias). O painel volta a conferir tudo e pode recusá-lo; o resultado aparece aqui, em «Pedidos ao RegaDR».</p>'
      + '</div><footer><button type="button" class="b" data-act="fechar">Cancelar</button><button type="submit" class="b p">' + (P.atual ? 'Gravar as alterações' : 'Criar o programa') + '</button></footer></form>';
    if (!dlg.open) dlg.showModal();
  }
  AG.ACTS['pf-novo'] = (b) => { const disp = (ST.disp || []).find((x) => x.id === b.dataset.d); if (!disp || !podeGerir(disp)) return; const e = disp.estado; ST.pf = { d: disp.id, atual: '', versao: '', def: defPorOmissao(e.catalogo, e.programas), erros: [] }; desenharForm(); };
  AG.ACTS['pf-alterar'] = (b) => {
    const disp = (ST.disp || []).find((x) => x.id === b.dataset.d); if (!disp || !podeGerir(disp)) return;
    const p = (disp.estado.programas || []).find((x) => x.nome === b.dataset.p); if (!p || !p.def) return;
    if (temPedido(disp, p.nome)) { toast('Já há um pedido à espera do RegaDR para este programa.'); return; }
    ST.pf = { d: disp.id, atual: p.nome, versao: p.versao || '', def: limparDef(JSON.parse(JSON.stringify(p.def))), erros: [] }; desenharForm();
  };
  AG.ACTS['pf-set'] = (b) => {
    const f = document.getElementById('frprog'); lerForm(f); const s = ST.pf.def.setores, i = N(b.dataset.i), op = b.dataset.op;
    if (op === 'junta') { const v = (document.getElementById('pf-novo-set') || {}).value; if (v && !s.includes(v)) s.push(v); }
    else if (op === 'tira') s.splice(i, 1);
    else if (op === 'sobe' && i > 0) [s[i - 1], s[i]] = [s[i], s[i - 1]];
    else if (op === 'desce' && i < s.length - 1) [s[i + 1], s[i]] = [s[i], s[i + 1]];
    desenharForm();
  };
  // ao mudar bombas, depósitos ou o número de regas, o formulário redesenha-se (aparecem/desaparecem campos)
  AG.ON.change.push((el) => { const f = el.closest && el.closest('#frprog'); if (!f || !(el.matches('[data-pf-bomba],[data-pf-dep],[name="repeticoes"]'))) return false; lerForm(f); if (el.name === 'repeticoes' && ST.pf.def.repeticoes > 1 && !ST.pf.def.pausa_min) ST.pf.def.pausa_min = 1; desenharForm(); return true; });
  AG.ON.submit.frprog = async (f) => {
    lerForm(f); const P = ST.pf, disp = (ST.disp || []).find((x) => x.id === P.d); if (!disp) return;
    const e = disp.estado || {}, def = limparDef(P.def);
    P.erros = validarPrograma(def, e.catalogo, (e.programas || []).filter((p) => p.tipo === 'rega' || !p.tipo || true), P.atual);
    if (P.erros.length) { desenharForm(); return; }
    const ok = await pedidoV2(disp, 'programa_gravar', { ...(P.atual ? { programa: P.atual, versao: P.versao } : {}), def: JSON.stringify(def) });
    if (ok) { await gravarLitrosProg(P, def.nome, f); document.getElementById('dlg').close(); ST.pf = null; }
  };
  AG.ACTS['pf-apagar'] = (b) => {
    const disp = (ST.disp || []).find((x) => x.id === b.dataset.d); if (!disp || !podeGerir(disp)) return;
    const p = (disp.estado.programas || []).find((x) => x.nome === b.dataset.p); if (!p) return;
    const dlg = document.getElementById('dlg');
    dlg.innerHTML = '<form method="dialog" id="frprogdel"><header><h2>Apagar o programa</h2><button type="button" class="b x" data-act="fechar" aria-label="Fechar" title="Fechar">×</button></header><div class="body"><p>Apagar o programa «' + esc(p.nome) + '» do painel do RegaDR?</p><p class="mut" style="font-size:13px">O pedido espera pela próxima ligação do RegaDR (até 7 dias). Se o programa estiver a decorrer, o painel recusa: tente quando terminar.</p><input type="hidden" name="d" value="' + esc(disp.id) + '"><input type="hidden" name="p" value="' + esc(p.nome) + '"><input type="hidden" name="v" value="' + esc(p.versao || '') + '"></div><footer><button type="button" class="b" data-act="fechar">Cancelar</button><button type="submit" class="b d">Apagar o programa</button></footer></form>';
    dlg.showModal();
  };
  AG.ON.submit.frprogdel = async (f) => { const disp = (ST.disp || []).find((x) => x.id === f.elements.d.value); document.getElementById('dlg').close(); if (disp) await pedidoV2(disp, 'programa_apagar', { programa: f.elements.p.value, versao: f.elements.v.value }); };
  AG.ACTS['rega-cancelar'] = async (b) => {
    if (ST.cancelar !== b.dataset.id) { ST.cancelar = b.dataset.id; AG.render(); return; }
    ST.cancelar = '';
    try { toast(await cli().rpc('rega_cancelar_comando', { p_cmd: b.dataset.id })); } catch (e) { toast('Não foi possível: ' + ((e && e.message) || e)); }
    ST.carregado = 0; carregar(true);
  };
  // lista dos programas do painel (só de rega se gerem daqui; os outros só para ver)
  function tabelaProgramas(d) {
    const e = d.estado || {}, ps = e.programas || [], gere = podeGerir(d), DS = ['S', 'T', 'Q', 'Q', 'S', 'S', 'D'];
    let h = '<div class="row" style="justify-content:space-between;align-items:center;margin:10px 0 4px"><b>Programas do painel</b>' + (gere ? '<button class="b s p" data-act="pf-novo" data-d="' + esc(d.id) + '">+ Novo programa</button>' : '') + '</div>';
    if (e.programas_incompletos) h += '<p class="warnbox">Há demasiados programas para editar daqui; edite-os no painel.</p>';
    else if (!api2(d)) h += '<p class="mut" style="font-size:13px">Para gerir os programas daqui, atualize o painel RegaDR para 2026-12-18.2 e o agente para 2.0.0 (regadr-ligacao/REGADR.md).</p>';
    else if (!gere && ST.papel === 'dono') h += '<p class="mut" style="font-size:13px">' + (!d.comandos ? 'Para gerir os programas daqui, ligue os comandos remotos no Raspberry: <code>sudo bash instalar_agrodr.sh --comandos sim</code>.' : 'Este dispositivo não está autorizado no Raspberry: autorize-o em <a href="#cfgrega">Definições › Rega</a>.') + '</p>';
    if (!ps.length) return h + '<p class="mut">O painel não tem programas.</p>';
    return h + '<div class="scroll"><table class="lp-t"><thead><tr><th>Programa</th><th>Hora</th><th>Dias</th><th>Setores</th><th>Duração</th><th>Fertirrega</th><th></th></tr></thead><tbody>' + ps.map((p) => {
      const df = p.def || {}, rega = (p.tipo || 'rega') === 'rega', ped = temPedido(d, p.nome);
      const est = (p.a_decorrer ? ' <span class="pill ok">a decorrer</span>' : '') + (df.ativo === false ? ' <span class="tag">desativado</span>' : '') + (p.suspenso_ate && Date.parse(p.suspenso_ate) > Date.now() ? ' <span class="tag">suspenso até ' + esc(new Date(p.suspenso_ate).toLocaleString('pt-PT', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })) + '</span>' : '') + (N(df.repeticoes) > 1 ? ' <span class="tag">' + N(df.repeticoes) + ' regas · pausa ' + N(df.pausa_min) + ' min</span>' : '') + (ped ? ' <span class="pill av">pedido à espera do RegaDR</span>' : '');
      if (!rega || !p.def) return '<tr><td>' + esc(p.nome) + est + '</td><td colspan="5" class="mut">' + (rega ? 'sem definição no estado' : ({ limpeza: 'Limpeza dos filtros', agitador: 'Agitador' }[p.tipo] || p.tipo) + ' · só no painel') + '</td><td></td></tr>';
      const fe = (df.fertirrega || {}).depositos || [];
      return '<tr><td><b>' + esc(p.nome) + '</b>' + est + '</td><td>' + esc(df.hora || '') + '</td><td>' + (df.dias || []).map((x, i) => (x ? DS[i] : '·')).join(' ') + '</td><td>' + esc((df.setores || []).join(', ')) + (df.execucao === 'simultanea' ? ' <span class="tag">simultânea</span>' : '') + '</td><td>' + esc(durTxt(df.duracao_min)) + '</td><td>' + (fe.length ? esc(fe.join(', ')) : '<span class="mut">—</span>') + '</td>'
        + '<td class="n">' + (gere && !ped ? '<button class="b s" data-act="pf-alterar" data-d="' + esc(d.id) + '" data-p="' + esc(p.nome) + '">Alterar</button> <button class="b s d" data-act="pf-apagar" data-d="' + esc(d.id) + '" data-p="' + esc(p.nome) + '">Apagar</button>' : '') + '</td></tr>';
    }).join('') + '</tbody></table></div>';
  }

  // ---------- ligar, renovar, desligar ----------
  AG.ACTS['rega-novo'] = () => {
    const d = document.getElementById('dlg');
    d.innerHTML = '<form method="dialog" id="frnovo"><header><h2>Ligar um sistema de rega</h2><button type="button" class="b x" data-act="fechar" aria-label="Fechar" title="Fechar">×</button></header><div class="body grid2">'
      + '<label class="full">Nome<input name="nome" required maxlength="80" value="RegaDR"></label>'
      + '<label class="full">Sistema<select name="tipo"><option value="regadr">RegaDR (Raspberry Pi) — ligação direta</option><option value="agronic">Agrónic (Progrés) — pacote de ligação para os programadores Agrónic</option><option value="outro">Outro sistema (integrador ou gateway próprio)</option></select></label>'
      + '<label class="full" style="flex-direction:row;align-items:center;gap:8px"><input type="checkbox" name="cmd" checked style="width:auto"> Permitir que ESTE dispositivo envie comandos (RegaDR: gerir os programas de rega; outros sistemas: parar, repor automático, iniciar programa). No Raspberry ainda terá de confirmar.</label>'
      + '<p class="full mut" style="font-size:13px">Vai receber um código para instalar no Raspberry. O código só aparece uma vez: guarde-o até terminar a instalação.</p>'
      + '</div><footer><button type="button" class="b" data-act="fechar">Cancelar</button><button type="submit" class="b p">Criar a ligação</button></footer></form>';
    d.showModal();
  };
  AG.ON.submit.frnovo = async (f) => {
    const nome = f.elements.nome.value.trim(), tipo = f.elements.tipo.value, cmd = f.elements.cmd.checked;
    document.getElementById('dlg').close();
    try {
      const r = await cli().rpc('rega_criar_dispositivo', { p_exp: conf().exp, p_nome: nome, p_tipo: tipo });
      const k = cmd ? await minhaChave(true) : null;
      if (tipo !== 'regadr') { ST.novo = { integrador: true, id: r.id, nome, tipo, token: r.token, url: conf().url, anon: conf().chave }; ST.carregado = 0; carregar(true); AG.render(); return; }
      ST.novo = { id: r.id, nome, tipo, codigo: 'AGRODR1.' + b64uTxt(JSON.stringify({ u: conf().url, a: conf().chave, d: r.id, t: r.token, n: nome, ...(k ? { k: { x: k.x, y: k.y, nome: k.nome } } : {}) })) };
      ST.carregado = 0; carregar(true); AG.render();
    } catch (e) { toast('Não foi possível: ' + ((e && e.message) || e)); }
  };
  AG.ACTS['rega-renovar'] = async (b) => {
    const disp = (ST.disp || []).find((x) => x.id === b.dataset.d); if (!disp) return;
    if (!confirm('Criar um código novo para «' + disp.nome + '»? O código antigo deixa de funcionar já e os comandos remotos ficam desligados até instalar o novo no Raspberry.')) return;
    try {
      const r = await cli().rpc('rega_renovar_token', { p_disp: disp.id });
      const k = await minhaChave(false);
      ST.novo = { id: r.id, nome: disp.nome, tipo: disp.tipo, codigo: 'AGRODR1.' + b64uTxt(JSON.stringify({ u: conf().url, a: conf().chave, d: r.id, t: r.token, n: disp.nome, ...(k ? { k: { x: k.x, y: k.y, nome: k.nome } } : {}) })) };
      AG.render();
    } catch (e) { toast('Não foi possível: ' + ((e && e.message) || e)); }
  };
  AG.ACTS['rega-apagar'] = async (b) => {
    const disp = (ST.disp || []).find((x) => x.id === b.dataset.d); if (!disp) return;
    if (!confirm('Desligar «' + disp.nome + '» do AgroDR? O Raspberry deixa de conseguir enviar dados e os comandos param. Os registos de rega já feitos ficam no caderno de campo.')) return;
    try { await cli().rpc('rega_apagar_dispositivo', { p_disp: disp.id }); toast('Sistema de rega desligado do AgroDR.'); ST.carregado = 0; carregar(true); } catch (e) { toast('Não foi possível: ' + ((e && e.message) || e)); }
  };
  AG.ACTS['rega-autorizar'] = async () => { await minhaChave(true); ST.mostrarChave = true; AG.render(); };
  AG.ACTS['rega-copiar'] = async (b) => { try { await navigator.clipboard.writeText(b.dataset.t); toast('Copiado.'); } catch (e) { toast('Selecione o texto e copie à mão.'); } };
  AG.ACTS['rega-fechar-novo'] = () => { ST.novo = null; ST.mostrarChave = false; AG.render(); };
  AG.ACTS['rega-atualizar'] = () => { ST.carregado = 0; carregar(true); };
  AG.ACTS['rega-abrir'] = (b) => { ST.aberto = ST.aberto === b.dataset.d ? '' : b.dataset.d; ls.set('rega_aberto', ST.aberto); AG.render(); };
  AG.ON.change.push(async (e) => {
    if (!e.dataset || !e.dataset.regaSetor) return false;
    const nomeR = e.dataset.regaSetor, novo = e.value;
    for (const s of L('setor')) {
      if (norm(s.regadr_nome) === norm(nomeR) && s.id !== novo) await AG.gravar('setor', { ...s, regadr_nome: '' });
      if (s.id === novo && norm(s.regadr_nome) !== norm(nomeR)) await AG.gravar('setor', { ...s, regadr_nome: nomeR });
    }
    toast('Ligação de setores guardada.'); return true;
  });

  // ---------- histórico importado (Agrónic/VEGGA, Agrónic PC ou outro sistema) ----------
  function lerCSV(txt) {
    txt = txt.replace(/^﻿/, '');
    const l1 = txt.split(/\r?\n/)[0] || '';
    const sep = [';', '\t', ','].sort((a, b) => l1.split(b).length - l1.split(a).length)[0];
    const linhas = []; let campo = '', linha = [], q = false;
    for (let i = 0; i < txt.length; i++) {
      const ch = txt[i];
      if (q) { if (ch === '"') { if (txt[i + 1] === '"') { campo += '"'; i++; } else q = false; } else campo += ch; continue; }
      if (ch === '"') q = true; else if (ch === sep) { linha.push(campo.trim()); campo = ''; } else if (ch === '\n' || ch === '\r') { if (ch === '\r' && txt[i + 1] === '\n') i++; linha.push(campo.trim()); campo = ''; if (linha.some((x) => x !== '')) linhas.push(linha); linha = []; } else campo += ch;
    }
    linha.push(campo.trim()); if (linha.some((x) => x !== '')) linhas.push(linha);
    return linhas;
  }
  const PISTAS = { data: /^(data|fecha|date|dia|d[ií]a|in[ií]cio|inicio|start|fecha inicio|data in[ií]cio)/i, hora: /^(hora|hour|time|hora inicio|hora in[ií]cio)$/i, setor: /(setor|sector|v[aá]lvula|valvula|station|estaci[oó]n|zona)/i, duracao: /(dura|tiempo|tempo|minut|min\b|horas|riego \(|tempo de rega)/i, volume: /(m3|m³|volume|volumen|litros|\bl\b|caudal acum)/i, programa: /(programa|program)/i };
  function adivinhar(cab) { const m = {}; Object.entries(PISTAS).forEach(([k, re]) => { const i = cab.findIndex((c, j) => re.test(c) && !Object.values(m).includes(j)); if (i >= 0) m[k] = i; }); return m; }
  function dataDe(v) {
    const s = String(v || '').trim(); let m;
    if ((m = s.match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{1,2}):(\d{2}))?/))) return { d: m[1] + '-' + m[2] + '-' + m[3], h: m[4] ? m[4].padStart(2, '0') + ':' + m[5] : '' };
    if ((m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})(?:\s+(\d{1,2}):(\d{2}))?/))) { const y = m[3].length === 2 ? '20' + m[3] : m[3]; return { d: y + '-' + m[2].padStart(2, '0') + '-' + m[1].padStart(2, '0'), h: m[4] ? m[4].padStart(2, '0') + ':' + m[5] : '' }; }
    return null;
  }
  function minutosDe(v, cab) {
    const s = String(v || '').trim().replace(',', '.'); let m;
    if ((m = s.match(/^(\d+):(\d{2})(?::(\d{2}))?$/))) return N(m[1]) * 60 + N(m[2]) + N(m[3]) / 60;
    if ((m = s.match(/^(\d+(?:\.\d+)?)\s*h/i))) return N(m[1]) * 60;
    if (/^\d+(\.\d+)?$/.test(s)) return /hora|horas|\(h\)/i.test(cab || '') ? N(s) * 60 : /seg|\(s\)/i.test(cab || '') ? N(s) / 60 : N(s);
    return 0;
  }
  AG.ON.change.push(async (e) => {
    if (e.id !== 'rega-csv') return false;
    const f = e.files && e.files[0]; if (!f) return true;
    const linhas = lerCSV(await f.text());
    if (linhas.length < 2) { toast('O ficheiro não tem linhas de dados.'); return true; }
    ST.csv = { nome: f.name, cab: linhas[0], linhas: linhas.slice(1), mapa: adivinhar(linhas[0]) };
    AG.render(); return true;
  });
  AG.ON.change.push((e) => { if (!e.dataset || !e.dataset.csvCampo || !ST.csv) return false; ST.csv.mapa[e.dataset.csvCampo] = e.value === '' ? undefined : Number(e.value); AG.render(); return true; });
  function linhasCSV() {
    const X = ST.csv; if (!X) return [];
    const m = X.mapa, val = (r, k) => (m[k] != null ? r[m[k]] : '');
    return X.linhas.map((r) => {
      const dt = dataDe(val(r, 'data')); if (!dt) return null;
      const hora = val(r, 'hora') ? String(val(r, 'hora')).slice(0, 5) : dt.h;
      const min = minutosDe(val(r, 'duracao'), m.duracao != null ? X.cab[m.duracao] : '');
      let vol = N(String(val(r, 'volume')).replace(',', '.')); if (vol && m.volume != null && /litro|\bl\b/i.test(X.cab[m.volume]) && !/m3|m³/i.test(X.cab[m.volume])) vol = vol / 1000;
      return { data: dt.d, hora, setor: String(val(r, 'setor') || ''), min, vol, programa: String(val(r, 'programa') || '') };
    }).filter((x) => x && (x.min > 0 || x.vol > 0));
  }
  AG.ACTS['rega-csv-importar'] = async () => {
    const xs = linhasCSV(); let n = 0;
    for (const x of xs) {
      const id = 'csv-rega-' + Array.from(new Uint8Array(await crypto.subtle.digest('SHA-1', new TextEncoder().encode([x.data, x.hora, x.setor, x.min, x.vol].join('|')))), (b) => b.toString(16).padStart(2, '0')).join('').slice(0, 20);
      if (AG.ST.data.atv.has(id)) continue;
      const st = setorDe(x.setor);
      await AG.gravar('atv', { id, tipo: 'rega', data: x.data, hora_ini: x.hora, operacao: 'Rega', setor: st ? st.id : '', subs: st ? st.subs || [] : [], horas_rega: Math.round((x.min / 60) * 100) / 100, m3: x.vol ? Math.round(x.vol * 1000) / 1000 : '', notas: 'Importado de ' + ST.csv.nome + ': ' + x.setor + (x.programa ? ' · ' + x.programa : ''), fonte: 'Importação de rega', exportavel: 'Sim' });
      n++;
    }
    toast(n + ' rega(s) importada(s)' + (xs.length - n ? ' (' + (xs.length - n) + ' já existiam)' : '') + '.');
    ST.csv = null; AG.render();
  };
  AG.ACTS['rega-csv-cancelar'] = () => { ST.csv = null; AG.render(); };

  // ---------- desenho ----------
  function cartaoNovo() {
    const X = ST.novo; if (!X) return '';
    if (X.integrador) {
      const ag = X.tipo === 'agronic', espec = SITE + 'INTEGRACAO.md';
      const msg = (ag ? 'Olá equipa Agrónic / Progrés,\n\nTenho um programador Agrónic e uso o AgroDR para o caderno de campo. Peço que o meu equipamento (ou a plataforma VEGGA) envie ao AgroDR as regas terminadas (setor, início, fim, minutos, m³ e fertilizantes), os alarmes e o estado dos programas.\n\n' : 'Olá,\n\nPeço a integração do sistema de rega «' + X.nome + '» com o AgroDR.\n\n')
        + 'A integração é só de saída (HTTPS 443, sem abrir portas) e está descrita aqui: ' + espec + '\n\nDados da ligação:\n- Endereço: ' + X.url + '/rest/v1/rpc/rega_sincronizar\n- apikey (chave pública): ' + X.anon + '\n- Token deste sistema: ' + X.token + '\n\nO token só permite enviar dados deste sistema; posso anulá-lo no AgroDR a qualquer momento.\n'
        + (ag ? '\n---\nHola equipo Agrónic / Progrés: solicito que mi programador (o VEGGA) envíe al AgroDR los riegos realizados, alarmas y estado de programas, según la especificación indicada arriba (solo conexiones salientes HTTPS). Gracias.\n' : '') + '\nObrigado.';
      return '<div class="box" style="border-left:4px solid var(--blue)"><div class="bh">' + (ag ? 'Pacote para os programadores Agrónic' : 'Pacote para o integrador') + ' · «' + esc(X.nome) + '»</div><div class="bb">'
        + '<p>A ligação está criada. Envie aos programadores a mensagem abaixo: tem tudo o que precisam (endereço, chave pública, token e a especificação). <b>O token só aparece agora</b>; se o perder, renove-o.</p>'
        + '<ol><li>Copie a mensagem, ou abra-a no seu e-mail e escreva o endereço de apoio ' + (ag ? 'da Progrés' : 'do integrador') + '.</li><li>Quando eles começarem a enviar dados, este sistema aparece em linha aqui e as regas entram sozinhas no caderno de campo.</li></ol>'
        + '<textarea readonly class="rega-msg" style="width:100%;min-height:220px;font-size:13px">' + esc(msg) + '</textarea>'
        + '<p class="row" style="gap:8px;flex-wrap:wrap"><button class="b p" data-act="rega-copiar" data-t="' + esc(msg) + '">Copiar a mensagem</button><a class="b" href="mailto:?subject=' + encodeURIComponent((ag ? 'Integração Agrónic' : 'Integração de rega') + ' com o AgroDR') + '&body=' + encodeURIComponent(msg) + '">Abrir no e-mail</a><a class="b" href="' + esc(espec) + '" target="_blank" rel="noopener">Ver a especificação</a><button class="b" data-act="rega-fechar-novo">Fechar</button></p>'
        + (ag ? '<p class="mut" style="font-size:13px">Enquanto a integração não estiver pronta, pode exportar o histórico de rega do VEGGA ou do Agrónic PC (CSV) e importá-lo em «Importar histórico de rega». Nunca dê a sua palavra-passe do VEGGA a outros programas.</p>' : '')
        + '</div></div>';
    }
    const cmd = [SITE + 'instalar_agrodr.sh', SITE + 'agrodr_ligacao.py', SITE + 'agrodr_ligacao.js'];
    return '<div class="box" style="border-left:4px solid var(--g)"><div class="bh">Instalar a ligação no Raspberry do «' + esc(X.nome) + '»</div><div class="bb">'
      + '<p><b>Este código só aparece agora.</b> Quem o tiver pode enviar dados em nome deste sistema de rega (não consegue mandar regar: isso exige a chave deste dispositivo). Se o perder, crie um código novo.</p>'
      + '<ol><li>Copie para o Raspberry (pen USB ou rede) os três ficheiros: ' + cmd.map((u) => '<a href="' + esc(u) + '" download>' + esc(u.split('/').pop()) + '</a>').join(', ') + '. Com internet no Raspberry também pode descarregá-los lá:<pre class="rega-pre">cd ~ && mkdir -p agrodr && cd agrodr\nfor f in instalar_agrodr.sh agrodr_ligacao.py agrodr_ligacao.js; do curl -fsSLO ' + esc(SITE) + '$f; done</pre></li>'
      + '<li>No terminal do Raspberry (SSH ou VNC), na pasta dos ficheiros:<pre class="rega-pre">sudo bash instalar_agrodr.sh \'' + esc(X.codigo) + '\'</pre><button class="b s" data-act="rega-copiar" data-t="sudo bash instalar_agrodr.sh \'' + esc(X.codigo) + '\'">Copiar o comando</button></li>'
      + '<li>O instalador pergunta se permite comandos remotos. Sem isso, o AgroDR só consulta.</li><li>Em menos de 1 minuto o sistema aparece aqui como «ligado». As regas feitas passam a entrar sozinhas no caderno de campo.</li></ol>'
      + '<p class="mut" style="font-size:13px">O Raspberry não abre nenhuma porta para a internet: é ele que contacta o AgroDR (HTTPS). Sem internet, guarda tudo e envia quando a ligação voltar.</p>'
      + '<p><button class="b" data-act="rega-fechar-novo">Já instalei</button></p></div></div>';
  }
  function cartaoChave() {
    if (!ST.mostrarChave || !ST.chave) return '';
    const c = codigoChave(ST.chave);
    return '<div class="box" style="border-left:4px solid var(--blue)"><div class="bh">Autorizar este dispositivo a enviar comandos</div><div class="bb"><p>No terminal do Raspberry, na pasta da ligação:</p><pre class="rega-pre">sudo bash instalar_agrodr.sh --autorizar \'' + esc(c) + '\'</pre><p><button class="b s" data-act="rega-copiar" data-t="sudo bash instalar_agrodr.sh --autorizar \'' + esc(c) + '\'">Copiar o comando</button> <button class="b s" data-act="rega-fechar-novo">Fechar</button></p><p class="mut" style="font-size:13px">Chave deste dispositivo: ' + esc(ST.chave.id) + ' (' + esc(ST.chave.nome) + '). A chave privada não sai deste navegador e não pode ser copiada. Este código só tem a parte pública: pode mostrá-lo sem perigo.</p></div></div>';
  }
  const ESTADO_CMD = { pendente: 'à espera', entregue: 'entregue ao painel', executado: 'feito', recusado: 'recusado', expirado: 'expirado' };
  // Definições › Rega: depósitos de fertirrega do painel → produtos do AgroDR e quantidade por litro de solução
  function cartaoFert(d) {
    const deps = ((d.estado || {}).catalogo || {}).depositos_fert || [];
    if (!deps.length) return '';
    const map = cfgFert().map || {}, dono = ST.papel === 'dono';
    const ps = L('prod').slice().sort((a, b) => (a.tipo === 'Fertilizante' ? 0 : 1) - (b.tipo === 'Fertilizante' ? 0 : 1) || String(a.nome).localeCompare(String(b.nome)));
    const opt = (sel) => '<option value="">— produto —</option>' + ps.map((p) => '<option value="' + esc(p.id) + '"' + (p.id === sel ? ' selected' : '') + '>' + esc(p.nome) + (p.tipo && p.tipo !== 'Fertilizante' ? ' (' + esc(p.tipo) + ')' : '') + '</option>').join('');
    let h = '<p style="margin:12px 0 4px"><b>Depósitos de fertirrega do RegaDR → produtos</b> <span class="mut" style="font-size:13px">(cada fertirrega entra no caderno de campo como fertilização; quantidade = litros de solução × quantidade por litro)</span></p><div class="scroll"><table class="lp-t"><thead><tr><th>Depósito</th><th>Litros por minuto (painel)</th><th>Produtos e quantidade por litro de solução</th></tr></thead><tbody>';
    h += deps.map((dep) => {
      const k = d.id + '|' + dep.nome, ls_ = map[k] || [], lm = N(dep.litros_min);
      const linhas = ls_.map((x, i) => { const p = AG.ST.data.prod && AG.ST.data.prod.get(x.p); return '<div class="fert-l"><select data-fert-k="' + esc(k) + '" data-fert-i="' + i + '" data-fert-c="p"' + (dono ? '' : ' disabled') + '>' + opt(x.p) + '</select><input type="number" min="0" step="any" value="' + esc(x.q == null ? '' : x.q) + '" data-fert-k="' + esc(k) + '" data-fert-i="' + i + '" data-fert-c="q" aria-label="Quantidade por litro"' + (dono ? '' : ' disabled') + '><span class="mut">' + esc(((p && p.unidade) || 'kg') + '/L') + '</span>' + (dono ? '<button type="button" class="b s" data-act="fert-rem" data-k="' + esc(k) + '" data-i="' + i + '" title="Tirar" aria-label="Tirar">✕</button>' : '') + '</div>'; }).join('');
      return '<tr><td style="white-space:nowrap"><b>' + esc(dep.nome) + '</b></td><td>' + (lm > 0 ? num(lm, 100) + ' L/min' : '<span class="mut">sem estimativa de litros: configure no painel (Configurações → Depósitos de fertirrega → Litros por minuto)</span>') + '</td><td>' + (linhas || '<span class="mut">sem produtos</span>') + (dono ? '<div><button type="button" class="b s" data-act="fert-add" data-k="' + esc(k) + '">+ Produto</button></div>' : '') + '</td></tr>';
    }).join('');
    return h + '</tbody></table></div>';
  }
  async function gravarMapaFert(fn) { const c = JSON.parse(JSON.stringify(cfgFert())); c.map = c.map || {}; fn(c.map); await AG.gravar('cfg', c); AG.render(); }
  AG.ACTS['fert-add'] = (b) => gravarMapaFert((m) => { (m[b.dataset.k] = m[b.dataset.k] || []).push({ p: '', q: '' }); });
  AG.ACTS['fert-rem'] = (b) => gravarMapaFert((m) => { (m[b.dataset.k] || []).splice(Number(b.dataset.i), 1); if (!m[b.dataset.k].length) delete m[b.dataset.k]; });
  AG.ON.change.push(async (el) => {
    if (!el.dataset || !el.dataset.fertK) return false;
    const k = el.dataset.fertK, i = Number(el.dataset.fertI), c = el.dataset.fertC;
    await gravarMapaFert((m) => { const l = (m[k] = m[k] || []); l[i] = l[i] || { p: '', q: '' }; l[i][c] = c === 'q' ? (el.value === '' ? '' : N(el.value)) : el.value; });
    toast('Produtos do depósito guardados.'); return true;
  });
  function cartaoDisp(d, cfgM) {
    const e = d.estado || {}, online = d.estado_em && Date.now() - Date.parse(d.estado_em) < 3 * 60000;
    const k = ST.chave, autor = k && (d.chaves || []).some((x) => x.id === k.id), dono = ST.papel === 'dono';
    const podeCmd = d.comandos && autor && dono;
    const aberto = cfgM || ST.aberto === d.id;
    let h = '<div class="rega-d"><div class="rega-cab"><div><b>' + esc(d.nome) + '</b> <span class="tag">' + esc({ regadr: 'RegaDR', agronic: 'Agrónic', outro: 'Outro' }[d.tipo] || d.tipo) + '</span> '
      + (d.estado_em ? '<span class="pill ' + (online ? 'ok' : 'av') + '">' + (online ? 'Ligado' : 'Sem contacto') + ' · ' + esc(ha(d.estado_em)) + '</span>' : '<span class="pill av">À espera da instalação no Raspberry</span>')
      + (e.regadr_sem_resposta ? ' <span class="pill no">O painel do RegaDR não responde</span>' : '') + '</div>'
      + '<div class="mut" style="font-size:13px">' + (e.modo ? 'Modo: <b>' + esc(MODOS[e.modo] || e.modo) + '</b> · ' : '') + (d.comandos ? 'comandos remotos ligados no Raspberry' : 'só consulta') + (d.versao ? ' · ' + esc(d.versao) : '') + '</div></div>';
    const er = e.em_rega || [];
    if (e.pausa && e.pausa.desde) h += '<p style="margin:6px 0"><span class="pill av">Rega em pausa no painel desde ' + esc(hhmm(e.pausa.desde)) + '</span></p>';
    h += '<div class="rega-agora">' + (er.length ? '<b>A regar agora:</b> ' + er.map((x) => esc(x.setor) + (x.programa ? ' <span class="mut">(' + esc(x.programa) + ')</span>' : '') + (x.desde ? ' desde ' + esc(hhmm(x.desde)) : '') + (x.fim_previsto ? ' até ' + esc(hhmm(x.fim_previsto)) : '')).join(' · ') : d.estado_em ? 'Nenhum setor a regar.' : '') + '</div>';
    const al = e.alarmes || [];
    if (al.length) h += '<div class="warnbox" style="margin:8px 0"><b>' + al.length + ' alarme(s) pendente(s) no RegaDR</b><br>' + al.slice(0, 5).map((a) => esc(a.data + ' — ' + a.desc)).join('<br>') + (al.length > 5 ? '<br>…' : '') + '</div>';
    if (podeCmd && !cfgM && !soProgramas(d)) h += '<div class="row" style="gap:8px;margin:8px 0"><button class="b d" data-act="rega-cmd" data-d="' + esc(d.id) + '" data-a="parar">Parar a rega agora</button>' + (e.modo === 'manual' ? '<button class="b p" data-act="rega-cmd" data-d="' + esc(d.id) + '" data-a="automatico">Repor o modo automático</button>' : '') + '</div>' + (parado(e.modo) ? '<p class="mut" style="font-size:13px;margin:0 0 6px">O painel está desligado (manutenção): o modo automático só se repõe no local.</p>' : '');
    else if (cfgM && d.estado_em && dono) h += '<p class="mut" style="font-size:13px;margin:6px 0">' + (!d.comandos ? 'Comandos remotos desligados no Raspberry (para ligar: <code>sudo bash instalar_agrodr.sh --comandos sim</code>).' : 'Este dispositivo não está autorizado a enviar comandos. <a href="#" data-act="rega-autorizar">Autorizar este dispositivo</a>') + '</p>';
    if (!cfgM) h += '<p style="margin:6px 0"><button class="b s" data-act="rega-abrir" data-d="' + esc(d.id) + '">' + (aberto ? 'Esconder detalhes' : 'Programas e últimos comandos') + '</button></p>';
    if (aberto) {
      const progs = (e.programas || []).filter((p) => (p.tipo || 'rega') === 'rega').map((p) => (p.def ? { ...p, ...p.def, dur: N(p.def.duracao_min) >= 60 ? Math.floor(N(p.def.duracao_min) / 60) + ' h ' + (N(p.def.duracao_min) % 60) + ' min' : N(p.def.duracao_min) + ' min' } : p));
      const DS = ['S', 'T', 'Q', 'Q', 'S', 'S', 'D'];
      if (!cfgM && soProgramas(d)) h += tabelaProgramas(d);
      else if (progs.length && !cfgM) h += '<div class="scroll"><table class="lp-t"><thead><tr><th>Programa</th><th>Hora</th><th>Dias</th><th>Setores</th><th>Duração</th><th></th></tr></thead><tbody>' + progs.map((p) => '<tr><td>' + esc(p.nome) + (p.ativo ? '' : ' <span class="tag">desativado</span>') + (p.suspenso_ate && Date.parse(p.suspenso_ate) > Date.now() ? ' <span class="tag">suspenso até ' + esc(new Date(p.suspenso_ate).toLocaleString('pt-PT', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })) + '</span>' : '') + (N(p.repeticoes) > 1 ? ' <span class="tag">' + N(p.repeticoes) + ' regas</span>' : '') + '</td><td>' + esc(p.hora) + '</td><td>' + (p.dias || []).map((x, i) => (x ? DS[i] : '·')).join(' ') + '</td><td>' + esc((p.setores || []).join(', ')) + '</td><td>' + esc(p.dur || '') + '</td><td>' + (podeCmd && !soProgramas(d) && p.ativo && e.modo === 'automatico' && !(e.pausa && e.pausa.desde) && !(p.suspenso_ate && Date.parse(p.suspenso_ate) > Date.now()) ? '<button class="b s p" data-act="rega-cmd" data-d="' + esc(d.id) + '" data-a="programa" data-p="' + esc(p.nome) + '">Iniciar agora</button>' : '') + '</td></tr>').join('') + '</tbody></table></div>';
      const setR = e.setores || [];
      if (setR.length && cfgM) {
        const opts = L('setor').sort((a, b) => String(a.nome).localeCompare(String(b.nome)));
        h += '<p style="margin:10px 0 4px"><b>Setores do RegaDR → setores do AgroDR</b> <span class="mut" style="font-size:13px">(cada rega entra no caderno de campo com as subparcelas do setor escolhido)</span></p><div class="scroll"><table class="lp-t"><tbody>' + setR.map((s) => { const at = setorDe(s); return '<tr><td>' + esc(s) + '</td><td><select data-rega-setor="' + esc(s) + '"><option value="">— sem setor —</option>' + opts.map((o) => '<option value="' + esc(o.id) + '"' + (at && at.id === o.id ? ' selected' : '') + '>' + esc(o.nome) + '</option>').join('') + '</select></td></tr>'; }).join('') + '</tbody></table></div>';
      }
      const cm = ST.cmds[d.id] || [];
      if (cm.length && !cfgM) h += '<p style="margin:10px 0 4px"><b>' + (soProgramas(d) ? 'Pedidos ao RegaDR' : 'Últimos comandos') + '</b></p><div class="scroll"><table class="lp-t"><tbody>' + cm.slice(0, 8).map((x) => '<tr><td>' + esc(new Date(x.criado_em).toLocaleString('pt-PT', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })) + '</td><td>' + esc(NOME_ACAO[x.pedido.acao] || x.pedido.acao) + (nomePedido(x.pedido) ? ' «' + esc(nomePedido(x.pedido)) + '»' : '') + '</td><td><span class="pill ' + (x.estado === 'executado' ? 'ok' : x.estado === 'recusado' || x.estado === 'expirado' ? 'no' : 'av') + '">' + esc(ESTADO_CMD[x.estado] || x.estado) + '</span></td><td class="mut">' + esc(x.resultado || (x.estado === 'pendente' ? 'À espera do RegaDR' + (d.estado_em && !online ? ' (sem ligação há ' + ha(d.estado_em).replace(/^há /, '') + ')' : '') : '')) + '</td><td>' + (dono && x.estado === 'pendente' ? '<button class="b s' + (ST.cancelar === x.id ? ' d' : '') + '" data-act="rega-cancelar" data-id="' + esc(x.id) + '">' + (ST.cancelar === x.id ? 'Confirmar o cancelamento' : 'Cancelar') + '</button>' : '') + '</td></tr>').join('') + '</tbody></table></div>';
      if (cfgM && soProgramas(d)) h += cartaoFert(d);
      if (dono && cfgM) h += '<p style="margin:10px 0 0"><button class="b s" data-act="rega-renovar" data-d="' + esc(d.id) + '">Novo código de instalação</button> <button class="b s d" data-act="rega-apagar" data-d="' + esc(d.id) + '">Desligar do AgroDR</button></p>';
    }
    return h + '</div>';
  }
  function cartaoCSV() {
    const X = ST.csv;
    let h = '<div class="box"><div class="bh">Importar histórico de rega (Agrónic/VEGGA, Agrónic PC ou outro sistema)</div><div class="bb">';
    if (!X) return h + '<p class="mut" style="margin-top:0">Ficheiro CSV exportado do programador (data, setor, duração e, se houver, volume). As colunas são reconhecidas sozinhas; pode corrigi-las antes de importar. Cada linha passa a um registo de rega no caderno de campo, sem duplicados.</p><label class="b" style="cursor:pointer">Escolher ficheiro CSV<input type="file" id="rega-csv" accept=".csv,.txt,text/csv" hidden></label></div></div>';
    const xs = linhasCSV(), nomes = { data: 'Data (e hora)', hora: 'Hora de início', setor: 'Setor', duracao: 'Duração', volume: 'Volume', programa: 'Programa' };
    const semSetor = [...new Set(xs.filter((x) => !setorDe(x.setor)).map((x) => x.setor))].filter(Boolean);
    h += '<p style="margin-top:0"><b>' + esc(X.nome) + '</b>: ' + X.linhas.length + ' linhas, ' + xs.length + ' regas reconhecidas.</p><div class="grid2">' + Object.entries(nomes).map(([k, n]) => '<label>' + n + '<select data-csv-campo="' + k + '"><option value="">—</option>' + X.cab.map((c, i) => '<option value="' + i + '"' + (X.mapa[k] === i ? ' selected' : '') + '>' + esc(c) + '</option>').join('') + '</select></label>').join('') + '</div>';
    if (xs.length) h += '<div class="scroll" style="margin-top:8px"><table class="lp-t"><thead><tr><th>Data</th><th>Hora</th><th>Setor</th><th>Minutos</th><th>m³</th></tr></thead><tbody>' + xs.slice(0, 6).map((x) => '<tr><td>' + esc(x.data) + '</td><td>' + esc(x.hora) + '</td><td>' + esc(x.setor) + (setorDe(x.setor) ? '' : ' <span class="tag">sem setor no AgroDR</span>') + '</td><td class="n">' + esc(String(Math.round(x.min * 10) / 10).replace('.', ',')) + '</td><td class="n">' + esc(x.vol ? String(Math.round(x.vol * 1000) / 1000).replace('.', ',') : '') + '</td></tr>').join('') + '</tbody></table></div>';
    if (semSetor.length) h += '<p class="mut" style="font-size:13px">Setores sem correspondência no AgroDR (ficam sem subparcela; pode criar setores com o mesmo nome antes de importar): ' + esc(semSetor.slice(0, 10).join(', ')) + (semSetor.length > 10 ? '…' : '') + '</p>';
    return h + '<p><button class="b p" data-act="rega-csv-importar"' + (xs.length ? '' : ' disabled') + '>Importar ' + xs.length + ' regas</button> <button class="b" data-act="rega-csv-cancelar">Cancelar</button></p></div></div>';
  }
  // Menu Rega: estado e comandos (operação). Definições › Rega: ligar, setores, autorizações e importação (configuração).
  function cartao(cfgM) {
    let h = '<div class="box"><div class="bh">' + (cfgM ? 'Ligação aos sistemas de rega' : 'Sistemas de rega') + ' <span class="mut" style="font-weight:400;font-size:13px">· RegaDR, Agrónic e outros</span></div><div class="bb">';
    if (!ligado()) return cfgM ? h + '<p style="margin-top:0">Para ligar o RegaDR (ou outro sistema de rega) ao AgroDR, entre na sua conta e escolha a unidade de exploração em <a href="#unidades">Unidades de exploração</a>.</p></div></div>' + cartaoCSV() : '';
    if (!ST.disp && !ST.erro) { carregar(true); return h + '<p class="mut" style="margin-top:0">A carregar…</p></div></div>'; }
    const tec = AG.eAdmin && AG.eAdmin();
    if (ST.erro) h += '<p class="warnbox">Não foi possível ler os sistemas de rega' + (tec ? ': ' + esc(ST.erro) + (/rega_dispositivos|does not exist|42P01|PGRST/.test(ST.erro) ? ' — corra outra vez o db/schema.sql no Supabase.' : '') : '. Tente mais tarde ou fale com o administrador.') + '</p>';
    if (!cfgM) { const ds = ST.disp || []; if (!ds.length && !ST.erro) return ''; return h + ds.map((d) => cartaoDisp(d, false)).join('') + '<p style="margin-bottom:0"><button class="b s" data-act="rega-atualizar">Atualizar</button> <a class="mut" style="font-size:13px" href="#cfgrega">Ligações e setores em Definições › Rega</a></p></div></div>'; }
    h += (ST.disp || []).map((d) => cartaoDisp(d, true)).join('') || '<p class="mut" style="margin-top:0">Ainda não há sistemas de rega ligados.</p>';
    h += '<p style="margin-bottom:0">' + (ST.papel === 'dono' ? '<button class="b p" data-act="rega-novo">+ Ligar um sistema de rega</button> ' : '<span class="mut" style="font-size:13px">Só o proprietário da exploração liga sistemas de rega e envia comandos.</span> ') + '<button class="b s" data-act="rega-atualizar">Atualizar</button></p>';
    return h + '</div></div>' + cartaoNovo() + cartaoChave() + cartaoCSV();
  }

  // menu Rega: os sistemas ligados aparecem no topo
  const base = AG.RENDER.rega;
  if (base) AG.RENDER.rega = (c) => { const r = base(c); return { ...r, h: cartao(false) + (r.h || '') }; };
  // Definições › Rega: setores de rega e ligações aos programadores.
  if (!AG.VIEWS.some((v) => v[0] === 'cfgrega')) AG.VIEWS.push(['cfgrega', 'Definições de rega']);
  AG.RENDER.cfgrega = () => {
    const setores = AG.L('setor').sort((a, b) => String(a.nome).localeCompare(String(b.nome)));
    const cts = AG.L('contador').sort((a, b) => String(a.nome).localeCompare(String(b.nome), 'pt', { numeric: true }));
    return { t: 'Definições › Rega', s: setores.length + ' setores de rega · ligações ao RegaDR, Agrónic e outros', ctl: '<button class="b p" data-act="new" data-col="setor">+ Setor de rega</button>',
      h: '<section class="card"><h2>Setores de rega</h2>' + (AG.regaSetores ? AG.regaSetores(setores) : '') + '</section>'
        + '<section class="card"><div class="row" style="justify-content:space-between;align-items:center"><h2 style="margin:0">Contadores de rega</h2><button class="b s p" data-act="new" data-col="contador">+ Contador</button></div>' + (cts.length ? AG.tabelaGen('contador', cts, [['nome', 'Nome'], ['codigo', 'Código do contador'], [(o) => (o.data_inst ? String(o.data_inst).split('-').reverse().join('/') : ''), 'Data de instalação'], [(o) => (o.setores || []).map((id) => { const x = AG.ST.data.setor.get(id); return x ? '<span class="tag">' + esc(x.nome) + '</span>' : ''; }).join(' '), 'Setores de rega'], [(o) => (o.visivel === 'Não' ? 'Não' : 'Sim'), 'Visível'], [(o) => { const u = AG.L('atv').filter((a) => a.tipo === 'contador' && a.contador_id === o.id).sort((a, b) => String(b.data).localeCompare(String(a.data)))[0]; return u ? AG.fmt1.format(AG.N(u.leitura)) + ' ' + esc(u.leitura_un || 'm³') + ' · ' + esc(String(u.data).split('-').reverse().join('/')) : '—'; }, 'Última leitura']]) : '<p class="mut">Ainda não há contadores. As leituras registam-se em Novo registo › Leitura de contador.</p>') + '</section>'
        + cartao(true) };
  };
  // setor de rega: nome do setor no RegaDR
  (function () { const f = AG.SCH.setor && AG.SCH.setor.f; if (f && !f.some((x) => x[0] === 'regadr_nome')) f.splice(1, 0, ['regadr_nome', 'Nome do setor no RegaDR (se for diferente)']); })();
  // Depois de o operador indicar os litros de uma fertirrega sem caudal: calcula os produtos do depósito e tira o aviso.
  if (AG.HOOK) AG.HOOK.gravou.push((col, id, apagado) => {
    if (col !== 'atv' || apagado) return; const a = AG.ST.data.atv.get(id);
    if (!a || !a.regadr || !a.regadr.litros_pendentes || !(N(a.litros_sol) > 0)) return;
    const L_ = N(a.litros_sol), r = { ...a.regadr, litros: L_, origem_litros: 'indicado pelo operador' }; delete r.litros_pendentes;
    const prods = (a.prods || []).length ? a.prods : prodsDep(r.dispositivo, r.deposito).map((p) => ({ p: p.p, q: Math.round(L_ * N(p.q) * 1000) / 1000 }));
    const notas = String(a.notas || '').replace(' · litros por indicar', ' · ' + num(L_) + ' L, indicado pelo operador');
    setTimeout(() => AG.gravar('atv', { ...a, regadr: r, notas, ...(prods.length ? { prods } : {}) }).then(() => AG.render()), 0);
  });
  AGDR.rega = { carregar, ST, validarPrograma, defPorOmissao, gravarFert, repartir, podeGerir, cartaoFert, tabelaProgramas };
})(typeof C !== 'undefined' ? C : null);
