const CACHE_NAME = 'arrowchime-v1.0.14';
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
  './core/telemetry.js',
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
 * 同源静态资源一律向服务器重新验证（no-cache → 304 极轻量），避免浏览器 HTTP 缓存
 * 在发版后 10 分钟内混用新旧 ES 模块（例如新 main.js + 旧 engine.js）导致白屏。
 */
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  const sameOrigin = new URL(e.request.url).origin === self.location.origin;
  const netReq = sameOrigin && e.request.mode !== 'navigate' ? fetch(e.request, { cache: 'no-cache' }) : fetch(e.request);
  e.respondWith(
    netReq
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
