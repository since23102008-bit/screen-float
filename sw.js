// ATOM SPACE — أوفلاين + تحديث تلقائي. مفيش أي رفع للكاميرا ولا طلبات خارجية.
const CACHE = 'atomspace-v3';
const ASSETS = [
  './', './index.html', './app.css', './app.js', './hands.js', './windows.js', './browser.js',
  './keyboard.js', './games.js', './productivity.js', './media.js', './system.js', './onboarding.js',
  './start.html', './manifest.webmanifest',
  './vision_bundle.mjs', './vision_wasm_internal.js', './vision_wasm_internal.wasm',
  './hand_landmarker.task', './cairo-arabic.woff2', './cairo-latin.woff2',
  './icon-192.png', './icon-512.png'
];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
// الشبكة الأول (أي تحديث يبان فورًا)، والكاش بديل لما النت يقطع
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith(fetch(req).then(res => {
    const copy = res.clone();
    caches.open(CACHE).then(c => c.put(req, copy)).catch(() => {});
    return res;
  }).catch(() => caches.match(req).then(hit => hit || caches.match('./index.html'))));
});
