// AgroDR — guarda a aplicação em cache para abrir depressa; usa sempre a versão do servidor quando há Internet.
// Sem Internet, a cache só serve para mostrar o ecrã «Sem acesso à Internet» (agrodr-rede.js).
const VERSAO = 'agrodr-v108';
const FICHEIROS = ['./', './index.html', './apresentacao.html', './config.js', './paises.js', './intl.js', './agrodr-lingua.js', './agrodr-ui.js', './agrodr-data.js', './agrodr-listas.js', './copias.js', './agrodr-rede.js', './agrodr-copias.js', './agrodr-equip.js', './agrodr-ent.js', './agrodr-precos.js', './agrodr-prazos.js', './agrodr-limites.js', './agrodr-registo.js', './agrodr-repetidos.js', './registo-ue.js', './repetidos.js', './fruta.js', './tempos.js', './campo.js', './planear.js', './exemplo.js', './agrodr-campo.js', './agrodr-planear.js', './agrodr-pesquisa.js', './agrodr-hist.js', './agrodr-avisos.js', './completar.js', './agrodr-completar.js', './agrodr-arquivo.js', './agrodr-fruta.js', './agrodr-tempos.js', './agrodr-impia.js', './agrodr-analise.js', './agrodr-recmail.js', './agrodr-gerir.js', './agrodr-combo.js', './agrodr-iva.js', './agrodr-internacional.js', './agrodr-eu.js', './agrodr-impdados.js', './agrodr-sat.js', './linhas.js', './agrodr-linhas.js', './agrodr-culturas.js', './agrodr.js', './agrodr-prod.js', './agrodr-rega.js', './agrodr-quando.js', './agrodr-form.js', './agrodr-cat.js', './agrodr-docs.js', './agrodr-remessa.js', './agrodr-embalagens.js', './agrodr-custo.js', './agrodr-contas.js', './agrodr-admin.js', './agrodr-mais.js', './agrodr-filtros.js', './agrodr-atualizar.js', './agrodr-msel.js', './agrodr-mao.js', './agrodr-pro.js', './agrodr-unidades.js', './agrodr-parcelas.js', './agrodr-modelos.js', './agrodr-fatura.js', './agrodr-wc.js', './agrodr-wc2.js', './agrodr-wc3.js', './vendor/leaflet/leaflet.css', './calc.js', './sifito-core.js', './xlsx-lite.js', './relatorios.js', './ficha.js', './db-supabase.js', './app.js', './modulos.js', './manifest.webmanifest', './icon-192.png', './icon-512.png', './favicon.svg'];
// Marca do ficheiro único do programa (posta ao publicar, scripts/site.mjs). Vazia quando se trabalha com os ficheiros separados.
const TUDO = '';
const eTudo = (u) => !!TUDO && u.pathname.endsWith('/agrodr-tudo.js') && u.searchParams.get('v') === TUDO;
// O programa só fica guardado se for mesmo o desta versão: durante uns minutos depois de publicar, o servidor pode ainda dar o anterior.
const guardar = async (c, pedido, r) => { if (eTudo(new URL(pedido.url)) && !(await r.clone().text()).includes('/* agrodr ' + TUDO + ' */')) return false; await c.put(pedido, r); return true; };
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSAO).then((c) => Promise.all(FICHEIROS.map(async (f) => {
    const p = new Request(new URL(f, self.registration.scope).href, { cache: 'reload' }), r = await fetch(p); if (!r.ok) throw new Error(f + ': ' + r.status);
    if (!(await guardar(c, p, r))) throw new Error('versão ainda não publicada por inteiro'); // tenta outra vez na próxima visita
  }))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== VERSAO).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
// Avisos com o AgroDR fechado (Definições › Alertas): o texto vem pronto do servidor.
self.addEventListener('push', (e) => {
  let m = {}; try { m = e.data ? e.data.json() : {}; } catch (x) { /* sem texto */ }
  e.waitUntil(self.registration.showNotification(String(m.titulo || 'AgroDR'), { body: String(m.texto || ''), icon: './icon-192.png', badge: './icon-192.png', tag: String(m.tag || 'agrodr'), renotify: true, data: { url: /^#[a-z]+$/.test(m.url || '') ? m.url : '#alertas' } }));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close(); const url = new URL('./' + ((e.notification.data || {}).url || '#alertas'), self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(async (js) => { const j = js.find((x) => new URL(x.url).pathname.replace(/index\.html$/, '') === new URL(self.registration.scope).pathname); if (j) { await j.focus(); if (j.navigate) return j.navigate(url).catch(() => null); return null; } return self.clients.openWindow(url); }));
});
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  // Revalida sempre com o servidor (o GitHub Pages guarda ficheiros em cache 10 minutos), menos o programa: a marca no endereço diz que é o certo.
  const rede = () => {
    const pedido = e.request.mode === 'navigate' ? new Request(u.href, { cache: 'no-cache', credentials: 'same-origin' }) : new Request(e.request, { cache: 'no-cache' });
    return fetch(pedido).then((r) => { if (r.ok) { const copia = r.clone(); caches.open(VERSAO).then((c) => guardar(c, e.request, copia)).catch(() => {}); } return r; });
  };
  if (eTudo(u)) { e.respondWith(caches.match(e.request.url).then((r) => r || rede())); return; }
  e.respondWith(rede().catch(() => caches.match(e.request).then((r) => r || (e.request.mode === 'navigate' ? caches.match('./index.html') : Response.error()))));
});
