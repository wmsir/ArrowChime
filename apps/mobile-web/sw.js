const CACHE_NAME = 'arrowchime-v1.0.11';
const ASSETS = [
  './',
  './index.html',
  './styles.css',
  './manifest.webmanifest',
  './icons/icon.svg',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './src/main.js',
  './src/audio-web.js',
  './core/shapes.js',
  './core/solver.js',
  './core/generator.js',
  './core/levels.js',
  './core/melodies.js',
  './core/canvas-renderer.js',
  './core/analytics.js',
  './core/share-card.js',
  './core/share-codec.js',
  './core/tower.js',
  './core/journey.js',
  './core/engine.js',
  './core/version.js',
];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

/**
 * Network-First with Cache Fallback + ignoreSearch:
 * 在线优先拉取最新版本；离线时即使带 ?mode=...&level=... 深链参数也能精准命中缓存正常直玩！
 */
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  e.respondWith(
    fetch(e.request)
      .then((resp) => {
        if (resp && resp.status === 200 && resp.type === 'basic') {
          const clone = resp.clone();
          caches.open(CACHE_NAME).then((c) => c.put(e.request, clone));
        }
        return resp;
      })
      .catch(() => caches.match(e.request, { ignoreSearch: true }))
  );
});
