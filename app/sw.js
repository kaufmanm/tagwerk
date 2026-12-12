// Service Worker: macht Tagwerk offline nutzbar und installierbar.
// Strategie: sofort aus dem Cache antworten und im Hintergrund aktualisieren
// (neue Versionen sind beim nächsten Start aktiv). Auf localhost: immer zuerst das Netz.

const CACHE = 'tagwerk-__BUILD__';
const ASSETS = [
  './',
  'index.html',
  'manifest.webmanifest',
  'css/app.css',
  'js/app.js',
  'js/config.js',
  'js/dates.js',
  'js/dropbox.js',
  'js/format.js',
  'js/i18n.js',
  'js/model.js',
  'js/privacy.js',
  'js/stats.js',
  'js/store.js',
  'js/sync-core.js',
  'js/sync.js',
  'js/ui.js',
  'icons/apple-touch-icon.png',
  'icons/favicon-32.png',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/maskable-512.png',
];
const INDEX = new URL('./', self.location).href;
const DEV = ['localhost', '127.0.0.1', '[::1]'].includes(self.location.hostname);

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(ASSETS.map((path) => new Request(path, { cache: 'reload' }))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys()) if (key !== CACHE) await caches.delete(key);
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return; // Dropbox-Anfragen nicht anfassen
  const key = request.mode === 'navigate' ? INDEX : url.origin + url.pathname;
  event.respondWith(respond(event, key));
});

async function respond(event, key) {
  const cache = await caches.open(CACHE);
  const update = fetch(key, { cache: 'no-cache' })
    .then(async (response) => {
      if (response.ok && response.type === 'basic') await cache.put(key, response.clone());
      return response;
    })
    .catch(() => undefined);

  if (DEV) return (await update) ?? (await cache.match(key)) ?? Response.error();

  const cached = await cache.match(key);
  if (cached) {
    event.waitUntil(update);
    return cached;
  }
  return (await update) ?? Response.error();
}
