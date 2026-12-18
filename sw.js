// ATOM SPACE — عمل أوفلاين بعد أول تحميل. مفيش أي رفع للكاميرا ولا طلبات خارجية.
const CACHE = 'atomspace-v1';
const ASSETS = [
  './', './index.html', './app.css', './app.js', './hands.js', './manifest.webmanifest',
  './vision_bundle.mjs', './vision_wasm_internal.js', './vision_wasm_internal.wasm',
  './hand_landmarker.task', './cairo-arabic.woff2', './cairo-latin.woff2',
  './icon-192.png', './icon-512.png'
];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith(
    caches.match(req).then(hit => hit || fetch(req).then(res => {
      const copy = res.clone();
      caches.open(CACHE).then(c => c.put(req, copy)).catch(() => {});
      return res;
    }).catch(() => caches.match('./index.html')))
  );
});
