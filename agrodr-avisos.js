// AgroDR · avisos no telemóvel ou no computador, com o site fechado.
//  · cada pessoa liga-os em cada aparelho (Definições › Alertas) e escolhe a hora e se quer todos ou só os urgentes;
//  · o que há para avisar nos próximos 30 dias calcula-se aqui, com o que essa pessoa pode ver, e guarda-se na conta dela;
//    o servidor só entrega o texto do dia (db/funcoes/avisos/index.ts);
//  · cada aviso é dado uma vez: no dia em que aparece ou, se só surgir depois da hora da entrega, no dia seguinte.
//    Ao ligar, o primeiro diz tudo o que está por tratar.
(function (C) {
  'use strict';
  const AG = window.AG, AGDR = window.AGDR; if (!AG || !AGDR || !C) return;
  const { esc, ls, toast, RENDER } = AG, DIAS = 30, LS = 'avisos';
  const k = () => AG.bdCli && AG.bdCli(), exp = () => (AG.bdConf ? AG.bdConf().exp : ''), comSessao = () => !AG.DEMO && !AG.APOIO && !!(k() && k().sessao);
  const IOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
  const instalado = () => (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true;
  const podeAqui = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  const nomeAparelho = () => { const u = navigator.userAgent, b = /Edg\//.test(u) ? 'Edge' : /OPR\//.test(u) ? 'Opera' : /SamsungBrowser/.test(u) ? 'Samsung Internet' : /Firefox\//.test(u) ? 'Firefox' : /Chrome\//.test(u) ? 'Chrome' : /Safari\//.test(u) ? 'Safari' : '', s = /iPhone/.test(u) ? 'iPhone' : IOS ? 'iPad' : /Android/.test(u) ? 'Android' : /Windows/.test(u) ? 'Windows' : /Mac OS/.test(u) ? 'Mac' : /Linux/.test(u) ? 'Linux' : ''; return [b, s].filter(Boolean).join(' · ') || 'Aparelho'; };
  const de64 = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0)), em64 = (b) => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

  // ---------- o que há para avisar em cada dia ----------
  const VISTOS = 'avisos_v'; // alertas que já existiam, por unidade: { marca: quando se viu pela primeira vez }
  const marca = (a) => a.a + '|' + String(a.t).replace(/\d+([.,/-]\d+)*/g, '#'); // «faltam 5 dias» e «faltam 4 dias» são o mesmo aviso
  const agora = () => new Date().toLocaleString('sv-SE', { timeZone: INTL.atual().fuso || 'Europe/Lisbon' }); // 2026-12-30 21:05:00
  // hora: a primeira entrega do dia; vistos: null se nada se sabe do que havia antes, {} para dizer tudo o que está por tratar
  AGDR.avisosDias = async (dias, pausa, hora, vistos) => {
    const S = AG.S(), c = AG.cfg(), h = AG.hoje(), m = AG.meteo ? AG.meteo() : null, out = [], ag = agora(), primeira = vistos && !Object.keys(vistos).length, novoV = {};
    const de = (d) => { const o = new Map(); C.alertas(S, c, d, m).filter((a) => !AG.alAtivo || AG.alAtivo(a)).forEach((a) => { const x = marca(a); if (!o.has(x)) o.set(x, a); }); return o; };
    const entrega = (v) => (v ? (Number(v.slice(11, 13)) < hora ? v.slice(0, 10) : C.addDays(v.slice(0, 10), 1)) : ''), ontem = de(C.addDays(h, -1));
    let antes = null;
    for (let i = 0; i < dias; i++) {
      if (pausa) await new Promise((r) => setTimeout(r, pausa));
      const d = C.addDays(h, i), xs = de(d), novos = [];
      // o que já se passava ontem só é novo se apareceu depois da última vez (um stock que ficou baixo, por exemplo)
      if (!i) xs.forEach((a, x) => { novoV[x] = vistos && vistos[x] != null ? vistos[x] : primeira ? ag : !ontem.has(x) ? h + ' 00' : vistos ? ag : ''; });
      xs.forEach((a, x) => { if (novoV[x] != null ? entrega(novoV[x]) === d : antes && !antes.has(x)) novos.push({ t: INTL.t(String((AG.txtPt || String)(a.t)).replace(/\s+/g, ' ').trim()).slice(0, 238), n: a.n || 'info' }); });
      if (i === dias - 1) novos.push({ t: INTL.t('Abra o AgroDR para continuar a receber avisos: há 30 dias que não o abre neste aparelho.'), n: 'aviso' });
      const P = { erro: 0, aviso: 1, info: 2 }; novos.sort((a, b) => P[a.n] - P[b.n]); if (novos.length) out.push({ dia: d, avisos: novos.slice(0, 12) }); antes = xs;
    }
    return { dias: out, vistos: novoV };
  };

  // ---------- guardar na conta, sem atrasar quem está a trabalhar ----------
  let LISTA = null, ERRO = '', aCalcular = false, ultimo = 0, mudou = false, tmr = 0, ultima = '';
  async function lerLista() { if (!comSessao()) return; try { LISTA = await k().rpc('avisos_aparelhos_meus'); ERRO = ''; } catch (e) { ERRO = navigator.onLine === false ? 'rede' : 'falta'; LISTA = null; } }
  async function guardar(ja) {
    if (aCalcular || !comSessao() || !exp() || !LISTA || !LISTA.length || (AG.ST.mode === 'loading') || document.hidden && !ja) return; aCalcular = true; mudou = false; const e = exp();
    try { const V = ls.get(VISTOS) || {}, r = await AGDR.avisosDias(DIAS, ja ? 0 : 60, Math.min(...LISTA.map((x) => x.hora)), V[e] || null), t = e + JSON.stringify(r.dias); if (e !== exp()) return; if (t !== ultima) { await k().rpc('avisos_guardar', { p_exp: e, p_dias: r.dias }); ultima = t; } ls.set(VISTOS, { ...(ls.get(VISTOS) || {}), [e]: r.vistos }); ultimo = Date.now(); } catch (x) { console.warn('avisos', x); } finally { aCalcular = false; }
  }
  const maisTarde = (ms) => { clearTimeout(tmr); tmr = setTimeout(() => guardar(), ms); };
  AG.HOOK.gravou.push((col, id) => { if (col === 'cfg' && id === 'meteo') return; mudou = true; if (LISTA && LISTA.length) maisTarde(45000); });
  const rever = () => { if (LISTA && LISTA.length && (mudou || Date.now() - ultimo > 18e5)) maisTarde(4000); };
  window.addEventListener('hashchange', rever); document.addEventListener('visibilitychange', () => { if (!document.hidden) rever(); });

  // ---------- ligar e desligar neste aparelho ----------
  const subscricao = async () => { if (!podeAqui()) return null; const r = await navigator.serviceWorker.getRegistration(); return r ? r.pushManager.getSubscription() : null; };
  const registo = () => Promise.race([navigator.serviceWorker.ready, new Promise((_, x) => setTimeout(() => x(new Error('sem registo')), 8000))]);
  async function subscrever() {
    const r = await registo(), chave = (await k().funcao('avisos', { acao: 'chave' })).chave; let s = await r.pushManager.getSubscription();
    if (s && s.options && s.options.applicationServerKey && em64(s.options.applicationServerKey) !== chave) { await s.unsubscribe(); s = null; }
    return s || r.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: de64(chave) });
  }
  const dados = (s) => ({ endereco: s.endpoint, p256dh: em64(s.getKey('p256dh')), auth: em64(s.getKey('auth')) });
  async function ligar(hora, nivel, novo) {
    if ((await Notification.requestPermission()) !== 'granted') { toast(Notification.permission === 'denied' ? 'O navegador está a bloquear as notificações deste site. Autorize-as nas definições do navegador e tente outra vez.' : 'Sem a sua autorização, o navegador não mostra os avisos.'); return false; }
    const s = await subscrever(), x = dados(s);
    await k().rpc('avisos_ligar', { p_endereco: x.endereco, p_p256dh: x.p256dh, p_auth: x.auth, p_nome: nomeAparelho(), p_hora: hora, p_fuso: INTL.atual().fuso || 'Europe/Lisbon', p_nivel: nivel });
    ls.set(LS, { e: x.endereco, hora, nivel }); await lerLista(); ultima = ''; if (novo && exp()) ls.set(VISTOS, { ...(ls.get(VISTOS) || {}), [exp()]: {} }); guardar(true); return x;
  }
  async function desligarAqui() { const g = ls.get(LS), s = await subscricao().catch(() => null), e = (s && s.endpoint) || (g && g.e); if (e && comSessao()) await k().rpc('avisos_desligar', { p_endereco: e }); if (s) await s.unsubscribe().catch(() => {}); ls.set(LS, null); ls.set(VISTOS, null); }

  // ---------- Definições › Alertas ----------
  let AQUI = (ls.get(LS) || {}).e || ''; // endereço deste aparelho, quando tem os avisos ligados
  let ESC = null; // o que está a escolher e ainda não guardou: a página pode redesenhar-se entretanto
  document.addEventListener('change', (e) => { const f = e.target.closest && e.target.closest('#favisos'); if (f) ESC = { hora: Number(f.hora.value), nivel: f.nivel.value }; });
  const HORAS = Array.from({ length: 18 }, (_, i) => i + 5), hTxt = (h) => INTL.hora(String(h).padStart(2, '0') + ':00');
  const cartao = () => {
    const eu = (LISTA || []).find((x) => x.endereco === AQUI), g = ls.get(LS) || {}, hora = ESC ? ESC.hora : eu ? eu.hora : g.hora == null ? 7 : g.hora, nivel = ESC ? ESC.nivel : eu ? eu.nivel : g.nivel || 'todos', pt = (t) => '<p class="mut" style="margin:0">' + t + '</p>';
    let h = '<p style="margin-top:0">Receba os alertas do dia no telemóvel ou no computador, mesmo com o AgroDR fechado: prazos a acabar, inspeções, stock baixo, intervalos de segurança e os alertas que configurar.</p>';
    if (AG.DEMO) return h + pt('Na demonstração não se podem ligar: precisam de uma conta.');
    if (!comSessao()) return h + pt('Inicie sessão para os ligar.');
    if (ERRO === 'rede') return h + pt('Sem ligação à Internet.');
    if (ERRO) return h + pt('Os avisos fora do site ainda não estão disponíveis.');
    if (!LISTA) return h + pt('A carregar…');
    if (IOS && !instalado() && !podeAqui()) h += '<div class="warnbox">No iPhone e no iPad, junte primeiro o AgroDR ao ecrã principal: botão Partilhar › Adicionar ao ecrã principal. Depois abra-o por aí e ligue os avisos.</div>';
    else if (!podeAqui()) h += '<div class="warnbox">Este navegador não recebe avisos. Use o Chrome, o Edge, o Firefox ou o Safari atualizados.</div>';
    else h += '<form id="favisos" class="row" style="gap:12px;align-items:flex-end;flex-wrap:wrap"><label>A que horas<select name="hora">' + HORAS.map((x) => '<option value="' + x + '"' + (x === hora ? ' selected' : '') + '>' + esc(hTxt(x)) + '</option>').join('') + '</select></label><label>O que avisar<select name="nivel"><option value="todos">Todos os alertas</option><option value="urgentes"' + (nivel === 'urgentes' ? ' selected' : '') + '>Só os que pedem atenção</option></select></label>'
      + (eu ? '<button type="submit" class="b p">Guardar</button><button type="button" class="b" data-act="avisos-teste">Enviar um aviso de teste</button><button type="button" class="b" data-act="avisos-off">Desligar neste aparelho</button>' : '<button type="submit" class="b p">Ligar neste aparelho</button>') + '</form>';
    if (LISTA && LISTA.length) h += '<h3 style="margin:18px 0 6px">Aparelhos com os avisos ligados</h3><ul class="av-l">' + LISTA.map((x) => '<li><span><b>' + esc(x.nome || 'Aparelho') + '</b>' + (x.endereco === AQUI ? ' <span class="tag pos">este aparelho</span>' : '') + '<br><span class="mut">' + esc('às ' + hTxt(x.hora)) + ' · ' + (x.nivel === 'urgentes' ? 'só os que pedem atenção' : 'todos os alertas') + (x.ultimo_em ? ' · último aviso a ' + esc(INTL.dataHora(x.ultimo_em)) : '') + '</span></span>' + (x.endereco === AQUI ? '' : '<button type="button" class="b s" data-act="avisos-tira" data-e="' + esc(x.endereco) + '">Desligar</button>') + '</li>').join('') + '</ul>';
    return h + '<p class="mut" style="margin:14px 0 0;font-size:13px">O primeiro aviso diz tudo o que está por tratar; depois, cada alerta é dado uma vez. O texto vai cifrado até ao seu aparelho. Quem o entrega é o serviço de notificações do próprio navegador.</p>';
  };
  const mostra = () => { const x = document.getElementById('av-c'); if (x) x.innerHTML = cartao(); };
  async function atualiza() { if (comSessao()) { const s = await subscricao().catch(() => null); AQUI = s && Notification.permission === 'granted' ? s.endpoint : ''; await lerLista(); } mostra(); }
  const base = RENDER.alertascfg;
  if (base) RENDER.alertascfg = (...a) => { const o = base(...a), af = o.after; return { ...o, h: '<div class="card"><h2>Avisos com o AgroDR fechado</h2><div id="av-c">' + cartao() + '</div></div>' + o.h, after: (...z) => { if (af) af(...z); atualiza(); } }; };
  const erroTxt = (e) => 'Não foi possível: ' + (/sem registo/.test(e.message) ? 'atualize a página e tente outra vez.' : e.status === 404 ? 'os avisos fora do site ainda não estão disponíveis.' : /AbortError|push service/i.test(e.name + e.message) ? 'o navegador não conseguiu ligar-se ao serviço de notificações.' : e.message);
  AG.ON.submit.favisos = async (f, ev) => {
    if (ev && ev.preventDefault) ev.preventDefault(); const b = f.querySelector('[type="submit"]'), novo = !AQUI; b.disabled = true;
    try { const x = await ligar(Number(f.hora.value), f.nivel.value, novo); if (x) { AQUI = x.endereco; ESC = null; if (novo) await k().funcao('avisos', { acao: 'teste', ...x, texto: INTL.t('Os avisos estão ligados neste aparelho.') }).catch(() => {}); toast(novo ? 'Avisos ligados neste aparelho.' : 'Avisos atualizados.'); } } catch (e) { console.error(e); toast(erroTxt(e)); }
    mostra(); b.disabled = false;
  };
  AG.ACTS['avisos-teste'] = async (b) => { b.disabled = true; try { const s = await subscricao(); if (!s) throw new Error('ligue primeiro os avisos neste aparelho.'); await k().funcao('avisos', { acao: 'teste', ...dados(s), texto: INTL.t('Os avisos estão ligados neste aparelho.') }); toast('Aviso de teste enviado: deve aparecer dentro de instantes.'); } catch (e) { console.error(e); toast(erroTxt(e)); } b.disabled = false; };
  AG.ACTS['avisos-off'] = async () => { try { await desligarAqui(); AQUI = ''; toast('Avisos desligados neste aparelho.'); } catch (e) { toast(erroTxt(e)); } await atualiza(); };
  AG.ACTS['avisos-tira'] = async (b) => { b.disabled = true; try { await k().rpc('avisos_desligar', { p_endereco: b.dataset.e }); toast('Avisos desligados nesse aparelho.'); } catch (e) { toast(erroTxt(e)); } await atualiza(); };
  // ao terminar a sessão, este aparelho deixa de receber os avisos dessa conta
  ['conta-sair', 'conta-sair-todos'].forEach((n) => { const o = AG.ACTS[n]; if (o) AG.ACTS[n] = async (...a) => { if (ls.get(LS)) await Promise.race([desligarAqui().catch(() => {}), new Promise((r) => setTimeout(r, 3000))]); return o(...a); }; });
  // ao abrir: se o navegador trocou o endereço deste aparelho, volta a ligá-lo; depois calcula os próximos dias
  setTimeout(async () => {
    if (!comSessao()) return; await lerLista(); if (!LISTA) return; const g = ls.get(LS);
    if (g && podeAqui() && Notification.permission === 'granted') { const s = await subscricao().catch(() => null); if (!s || s.endpoint !== g.e || !LISTA.some((x) => x.endereco === g.e)) { try { await ligar(g.hora, g.nivel); } catch (e) { console.warn('avisos', e); } } }
    if (LISTA.length) maisTarde(8000);
  }, 6000);
  document.head.insertAdjacentHTML('beforeend', '<style>.av-l{list-style:none;margin:0;padding:0}.av-l li{display:flex;justify-content:space-between;align-items:center;gap:12px;padding:10px 0;border-bottom:1px solid var(--line)}.av-l li:last-child{border-bottom:0}#favisos label{min-width:150px}@media(max-width:600px){#favisos label,#favisos .b{flex:1 1 100%}#favisos .b{justify-content:center;text-align:center}}</style>');
})(window.C || (typeof C !== 'undefined' ? C : null));
