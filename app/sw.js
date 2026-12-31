// Service Worker: macht Lebenswerk offline nutzbar und installierbar.
//
// Updates: Jede Version liegt vollständig in einem eigenen Cache (tagwerk-<build>). Der Browser
// erkennt eine neue Version an der geänderten sw.js, lädt beim Installieren alle Dateien auf einmal
// (scheitert eine, bleibt die alte Version aktiv) und schaltet dann um. Geantwortet wird nur aus dem
// Cache der aktiven Version – nie ein Mix aus alten und neuen Dateien. Die App zeigt danach
// „Neue Version – Neu laden“; spätestens beim nächsten Start läuft die neue Version.
// Die Daten (localStorage) fasst der Service Worker nicht an.
//
// Auf localhost: immer zuerst das Netz (Entwicklung).

const CACHE = 'tagwerk-__BUILD__';
const ASSETS = [
  './',
  'index.html',
  'manifest.webmanifest',
  'css/app.css',
  'js/app.js',
  'js/companion.js',
  'js/config.js',
  'js/dates.js',
  'js/dropbox.js',
  'js/examples.js',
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
      // GitHub Pages versions use seven hexadecimal build characters; never prune another app's cache.
      for (const key of await caches.keys()) {
        if (/^tagwerk-[0-9a-f]{7}$/.test(key) && key !== CACHE) await caches.delete(key);
      }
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
  const network = () => fetch(key, { cache: 'no-cache' }).catch(() => undefined);
  if (DEV) return (await network()) ?? (await cache.match(key)) ?? Response.error();
  return (await cache.match(key)) ?? (await network()) ?? Response.error();
}
