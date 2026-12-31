// Держит копию приложения на телефоне, чтобы оно открывалось без интернета.
// С интернетом всегда берёт свежую версию, поэтому обновления приходят сами.
const CACHE = 'montazhka';
const FILES = [
  './',
  'style.css',
  'manifest.webmanifest',
  'js/app.js',
  'js/clip.js',
  'js/media.js',
  'js/timeline.js',
  'vendor/mediabunny.min.mjs',
  'icons/icon.svg',
  'icons/mark.svg',
  'icons/icon-192.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(FILES)));
  self.skipWaiting();
});

self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || new URL(request.url).origin !== location.origin) return;
  event.respondWith(fresh(request));
});

async function fresh(request) {
  const cache = await caches.open(CACHE);
  try {
    const response = await fetch(request.url, { cache: 'no-cache' });
    if (response.ok) await cache.put(request.url, response.clone());
    return response;
  } catch (error) {
    const saved = await cache.match(request.url, { ignoreSearch: true });
    if (saved) return saved;
    throw error;
  }
}
