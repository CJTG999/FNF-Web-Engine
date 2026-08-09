const CACHE_NAME = 'fnfwe-v1.0';
const ASSETS_TO_CACHE = [
  'FNFWE.html',
  'FNFWESettings.html',
  'index.json',
  'favicon.png',
  'index.html',
  'packager.html',
  'songpacktools.html',
  '/game/songpacks/SetlistVolume1.wem',
  '/game/songpacks/SetlistVolume2.wem',
  '/game/songpacks/SetlistVolume3.wem',
  '/game/songpacks/SetlistVolume4.wem',
  '/game/songpacks/ShucksV5.wem'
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