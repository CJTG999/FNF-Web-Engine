const CACHE_NAME = 'fnfwe-v1.0';
const ASSETS_TO_CACHE = [
  'FNFWE.html',
  'FNFWESettings.html',
  'manifest.json',
  'favicon.png',
  'index.html',
  'packager.html',
  'songpacktools.html'
];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS_TO_CACHE))
  );
});

self.addEventListener('fetch', (e) => {
  e.respondWith(
    caches.match(e.request).then((res) => res || fetch(e.request))
  );
});