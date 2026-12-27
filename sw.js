// AgroDR — guarda a aplicação em cache para abrir depressa; usa sempre a versão do servidor quando há Internet.
// Sem Internet, a cache só serve para mostrar o ecrã «Sem acesso à Internet» (agrodr-rede.js).
const VERSAO = 'agrodr-v76';
const FICHEIROS = ['./', './index.html', './apresentacao.html', './config.js', './agrodr-ui.js', './agrodr-data.js', './agrodr-listas.js', './copias.js', './agrodr-rede.js', './agrodr-copias.js', './agrodr-equip.js', './agrodr-ent.js', './agrodr-precos.js', './agrodr-prazos.js', './agrodr-limites.js', './agrodr-registo.js', './agrodr-repetidos.js', './registo-ue.js', './repetidos.js', './agrodr-impia.js', './agrodr-analise.js', './agrodr-recmail.js', './agrodr-gerir.js', './agrodr-combo.js', './agrodr-iva.js', './agrodr-eu.js', './agrodr-impdados.js', './agrodr-sat.js', './agrodr-culturas.js', './agrodr.js', './agrodr-prod.js', './agrodr-rega.js', './agrodr-form.js', './agrodr-cat.js', './agrodr-docs.js', './agrodr-remessa.js', './agrodr-embalagens.js', './agrodr-custo.js', './agrodr-contas.js', './agrodr-admin.js', './agrodr-mais.js', './agrodr-filtros.js', './agrodr-atualizar.js', './agrodr-msel.js', './agrodr-mao.js', './agrodr-pro.js', './agrodr-unidades.js', './agrodr-parcelas.js', './agrodr-modelos.js', './agrodr-fatura.js', './agrodr-wc.js', './agrodr-wc2.js', './vendor/leaflet/leaflet.css', './calc.js', './sifito-core.js', './xlsx-lite.js', './relatorios.js', './db-supabase.js', './app.js', './modulos.js', './manifest.webmanifest', './icon-192.png', './icon-512.png', './favicon.svg'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(VERSAO).then((c) => c.addAll(FICHEIROS)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== VERSAO).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  // Revalida sempre com o servidor (o GitHub Pages guarda ficheiros em cache 10 minutos).
  const pedido = e.request.mode === 'navigate' ? new Request(u.href, { cache: 'no-cache', credentials: 'same-origin' }) : new Request(e.request, { cache: 'no-cache' });
  e.respondWith(fetch(pedido).then((r) => { if (r.ok) { const copia = r.clone(); caches.open(VERSAO).then((c) => c.put(e.request, copia)); } return r; }).catch(() => caches.match(e.request).then((r) => r || (e.request.mode === 'navigate' ? caches.match('./index.html') : Response.error()))));
});
