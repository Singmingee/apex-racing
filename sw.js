// SPRINT — lightweight network-first service worker (offline fallback)
const CACHE = 'sprint-v34';
// NOTE: audio/BGM MP3 files and the v26.1 finish beat loops are intentionally NOT precached (streamed with preload="none" / decoded on demand).
const CORE = [
  './', './index.html', './css/style.css', './manifest.json',
  './js/game.js', './js/physics29.js', './js/tracks.js', './js/roadmaps.js', './js/world.js', './js/car.js', './js/audio.js', './js/util.js', './js/post27.js', './js/world27.js', './js/vfx27.js',
  './js/garage.js', './js/showroom.js', './js/bgm.js', './js/cloud.js', './js/multiplayer.js', './js/admin.js', './js/mail.js', './js/career.js', './js/pad.js', './js/qr.js',
  './js/modeldb.js', './js/models.js', './js/presence.js', './js/props.js', './js/norddata.js', './js/icons.js', './js/coupons.js',
  './vendor/three.module.min.js',
  './vendor/loaders/GLTFLoader.js', './vendor/loaders/DRACOLoader.js', './vendor/loaders/KTX2Loader.js',
  './vendor/utils/BufferGeometryUtils.js', './vendor/utils/WorkerPool.js',
  './vendor/libs/meshopt_decoder.module.js', './vendor/libs/ktx-parse.module.js', './vendor/libs/zstddec.module.js',
  './vendor/libs/draco/gltf/draco_wasm_wrapper.js', './vendor/libs/basis/basis_transcoder.js',
  './assets/icons/icon-192.png', './assets/icons/icon-512.png', './assets/favicon-64.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(CORE).catch(() => {})).then(() => self.skipWaiting()));
});

self.addEventListener('message', (e) => {
  if (e.data && e.data.type === 'SKIP_WAITING') self.skipWaiting();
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
