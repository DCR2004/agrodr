// AgroDR — atualizar ao mudar de menu: traz os registos novos da base de dados e verifica se há uma versão nova do AgroDR.
// Quando há versão nova, a página recarrega sozinha na mudança de menu seguinte (nunca com um formulário aberto).
(function () {
  const AG = window.AG; if (!AG) return;
  let ultimo = 0, novaVersao = false, reg = null;
  const dlgAberto = () => { const d = document.getElementById('dlg'); return !!(d && d.open); };
  if ('serviceWorker' in navigator && location.protocol === 'https:' && !AG.CLAUDE) {
    navigator.serviceWorker.getRegistration().then((r) => { reg = r || null; });
    let tinha = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (!tinha) { tinha = true; return; } novaVersao = true; if (!dlgAberto()) location.reload(); });
  }
  function atualizar() {
    if (novaVersao && !dlgAberto()) { location.reload(); return; }
    const agora = Date.now(); if (agora - ultimo < 10000) return; ultimo = agora;
    if (reg) reg.update().catch(() => {});
    if (AG.bdSync && !AG.DEMO) AG.bdSync(true).catch(() => {});
  }
  // menus com previsão do tempo: atualiza-a ao abrir o menu ou recarregar a página
  const COM_METEO = /^(painel|clima|rega|fitossanidade|fertilizacao|bioclima|balanco)?$/;
  const meteoSeFor = () => { const v = (location.hash || '').slice(1).split(/[?&]/)[0]; if (COM_METEO.test(v) && AG.meteoAuto) AG.meteoAuto(); };
  window.addEventListener('hashchange', meteoSeFor); setTimeout(meteoSeFor, 1500);
  window.addEventListener('hashchange', atualizar);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') atualizar(); });
  AG.atualizar = atualizar;
})();
