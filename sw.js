// APEX RACING — lightweight network-first service worker (offline fallback)
const CACHE = 'apex-racing-v4';
const CORE = [
  './', './index.html', './css/style.css', './manifest.json',
  './js/game.js', './js/tracks.js', './js/world.js', './js/car.js', './js/audio.js', './js/util.js',
  './js/garage.js', './js/showroom.js',
  './vendor/three.module.min.js',
  './assets/icon-192.png', './assets/icon-512.png', './assets/favicon-64.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(CORE).catch(() => {})).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  e.respondWith(
    fetch(req)
      .then((res) => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => {});
        }
        return res;
      })
      .catch(() => caches.match(req).then((hit) => hit || (req.mode === 'navigate' ? caches.match('./index.html') : undefined)))
  );
});
