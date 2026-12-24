const CACHE_NAME = 'arrowchime-v1.0.21';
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
  './core/season.js',
  './core/companion.js',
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
 * 版本化静态资源 Cache-First + 导航 HTML Network-First：
 *  - 同源预缓存的静态脚本/样式/图标直接命中版本缓存秒开（零冷启动 RTT 阻塞），
 *    未命中预缓存的非导航同源资源使用 no-cache 向服务器重新验证并写入当前版本缓存，
 *    配合版本号隔离的 CACHE_NAME 与 activate 清理旧缓存，彻底避免新旧 ES 模块混用。
 *  - 导航 HTML 请求保持 Network-First，在线优先拉取最新入口，离线时 ignoreSearch 回退缓存。
 */
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  const sameOrigin = new URL(e.request.url).origin === self.location.origin;

  if (e.request.mode === 'navigate') {
    e.respondWith(
      fetch(e.request)
        .then((resp) => {
          if (resp && resp.status === 200 && resp.type === 'basic') {
            const clone = resp.clone();
            caches.open(CACHE_NAME).then((c) => c.put(e.request, clone));
          }
          return resp;
        })
        .catch(() => caches.match(e.request, { ignoreSearch: true }).then((r) => r || caches.match('./index.html')))
    );
    return;
  }

  if (sameOrigin && e.request.mode !== 'navigate') {
    e.respondWith(
      caches.open(CACHE_NAME).then((cache) =>
        cache.match(e.request, { ignoreSearch: true }).then((cached) => {
          if (cached) return cached;
          return fetch(e.request, { cache: 'no-cache' }).then((resp) => {
            if (resp && resp.status === 200 && resp.type === 'basic') {
              cache.put(e.request, resp.clone());
            }
            return resp;
          });
        })
      )
    );
    return;
  }

  e.respondWith(
    fetch(e.request).catch(() => caches.match(e.request, { ignoreSearch: true }))
  );
});
