// Offline-Cache: App-Shell beim Installieren, Texterkennung (ca. 5 MB) beim ersten Gebrauch.
const CACHE = 'scan-ablage-v3';
const ASSETS = [
  './',
  './index.html',
  './styles.css',
  './manifest.webmanifest',
  './icons/icon.svg',
  './icons/icon-192.png',
  './icons/apple-touch-icon.png',
  './js/app.js',
  './js/backup.js',
  './js/config.js',
  './js/db.js',
  './js/icloud.js',
  './js/icons.js',
  './js/store.js',
  './js/ui.js',
  './js/util.js',
  './js/scan/classify.js',
  './js/scan/editor.js',
  './js/scan/image.js',
  './js/scan/ocr.js',
  './js/scan/pdf.js',
  './js/views/common.js',
  './js/views/doc.js',
  './js/views/home.js',
  './js/views/mehr.js',
  './js/views/scan.js',
  './vendor/tesseract/tesseract.min.js',
  './vendor/tesseract/worker.min.js',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)));
  self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))));
  self.clients.claim();
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  const isVendor = new URL(req.url).pathname.includes('/vendor/');
  e.respondWith(
    caches.open(CACHE).then(async (cache) => {
      const cached = await cache.match(req, { ignoreSearch: true });
      // Große, versionierte Bibliotheksdateien: einmal laden, dann nur noch aus dem Cache.
      if (isVendor && cached) return cached;
      const network = fetch(req)
        .then((res) => {
          if (res.ok) cache.put(req, res.clone());
          return res;
        })
        .catch(() => cached);
      return cached || network;
    }),
  );
});
