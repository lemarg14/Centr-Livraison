/* Garde l'app chauffeur ouvrable sans réseau. Réseau d'abord, copie locale en secours. Changer V à chaque mise en ligne. */
const V = 'ctl-v1', F = ['chauffeur', 'commun.css', 'chauffeur.css', 'config.js', 'moteur.js', 'commun.js', 'chauffeur.js', 'icone.svg'];
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(V).then(c => Promise.allSettled(F.map(f => c.add(f))))); });
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('ctl-') && x !== V).map(x => caches.delete(x)))).then(() => clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || !(u.origin === location.origin || /jsdelivr|fonts\.g/.test(u.hostname))) return;
  if (u.origin === location.origin && !F.includes(u.pathname.slice(1).replace(/\.html$/, ''))) return;
  e.respondWith(fetch(e.request).then(r => { if (r.ok) { const c = r.clone(); caches.open(V).then(k => k.put(e.request, c)); } return r; }).catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || Response.error())));
});
