// AgroDR — sem acesso à Internet: um ecrã por cima de tudo diz que não é possível aceder ao site.
// O AgroDR trabalha sempre na conta, na Internet; sem ligação não se consulta nem se altera nada. O ecrã sai sozinho
// quando a ligação volta e o que estava aberto por baixo (um formulário a meio, por exemplo) continua como estava.
// Usado em index.html e em apresentacao.html; não depende do resto da aplicação.
(function () {
  let sem = false, aVer = null, relogio = 0;
  const espera = (ms) => new Promise((f) => setTimeout(f, ms));
  // Pedido pequeno ao próprio site (HEAD não passa pela cache da aplicação instalada).
  async function responde() {
    if (navigator.onLine === false) return false;
    const c = new AbortController(), fim = setTimeout(() => c.abort(), 15000);
    try { await fetch('config.js?rede=' + Date.now(), { method: 'HEAD', cache: 'no-store', signal: c.signal }); return true; } catch (e) { return false; } finally { clearTimeout(fim); }
  }
  function ecra() {
    let d = document.getElementById('semrede'); if (d) return d;
    const st = document.createElement('style');
    st.textContent = '#semrede{position:fixed;inset:0;width:100vw;height:100vh;height:100dvh;max-width:none;max-height:none;margin:0;padding:24px;border:0;border-radius:0;box-shadow:none;background:#f4f7f5;color:#444;text-align:center;font:16px/1.5 "Open Sans","Helvetica Neue",Helvetica,Arial,sans-serif;overflow:auto}#semrede[open]{display:flex;align-items:center;justify-content:center}#semrede::backdrop{background:#f4f7f5}'
      + '#semrede .sr{max-width:460px}#semrede svg{width:72px;height:72px;color:#37a864}#semrede h2{margin:14px 0 8px;font-size:26px;font-weight:400;color:#2c8f53;line-height:1.25}#semrede p{margin:0 0 20px}#semrede button{min-height:44px;padding:0 22px;border:0;border-radius:4px;background:#37a864;color:#fff;font:inherit;font-weight:600;cursor:pointer}#semrede button:disabled{opacity:.7;cursor:default}#semrede button:focus-visible{outline:3px solid #a9dcbd;outline-offset:2px}';
    document.head.appendChild(st);
    d = document.createElement('dialog'); d.id = 'semrede'; d.setAttribute('role', 'alertdialog'); d.setAttribute('aria-labelledby', 'semrede-t'); d.setAttribute('aria-describedby', 'semrede-p');
    d.innerHTML = '<div class="sr"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.5 9.2a14 14 0 0 1 5-3M11 5.1a14 14 0 0 1 10.5 4.1M5.8 12.7a9.3 9.3 0 0 1 4.2-2.4M14.6 10.5a9.3 9.3 0 0 1 3.6 2.2M9 16.1a4.7 4.7 0 0 1 6 0M12 19.5h.01M3.500 3l17 18"/></svg><h2 id="semrede-t">Sem acesso à Internet</h2><p id="semrede-p">Não é possível aceder ao site. Verifique a ligação deste equipamento. O AgroDR volta a abrir sozinho quando houver Internet.</p><button type="button">Tentar de novo</button></div>';
    d.addEventListener('cancel', (e) => e.preventDefault());
    d.addEventListener('close', () => { if (sem) abrir(d); }); // a tecla Esc não o fecha
    const b = d.querySelector('button');
    b.addEventListener('click', async () => { b.disabled = true; b.textContent = 'A verificar…'; await Promise.all([verificar(), espera(600)]); b.disabled = false; b.textContent = 'Tentar de novo'; });
    document.body.appendChild(d); return d;
  }
  // showModal põe o ecrã por cima de qualquer janela aberta
  function abrir(d) { if (d.open) return; try { d.showModal(); } catch (e) { d.setAttribute('open', ''); } }
  function mostrar() { if (!sem) { sem = true; relogio = setInterval(verificar, 5000); } abrir(ecra()); }
  function esconder() {
    if (!sem) return; sem = false; clearInterval(relogio);
    const d = document.getElementById('semrede'); if (d && d.open) { if (d.close) d.close(); else d.removeAttribute('open'); }
    window.dispatchEvent(new Event('agrodr-rede')); // a sincronização recomeça logo
  }
  // Uma falha só não chega: confirma ao fim de 2 segundos, para uma quebra curta não tapar o ecrã.
  function verificar() {
    if (!aVer) aVer = (async () => { let ok = await responde(); if (!ok && !sem && navigator.onLine !== false) { await espera(2000); ok = await responde(); } if (ok) esconder(); else mostrar(); return ok; })().finally(() => { aVer = null; });
    return aVer;
  }
  window.addEventListener('offline', verificar);
  window.addEventListener('online', verificar);
  window.addEventListener('agrodr-sem-resposta', verificar); // um pedido à conta ficou sem resposta (db-supabase.js)
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && (sem || navigator.onLine === false)) verificar(); });
  if (navigator.onLine === false) verificar();
  window.AGREDE = { verificar, sem: () => sem };
})();
