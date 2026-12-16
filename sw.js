// Service worker: precache the whole toolkit so every tool works offline.
const CACHE = 'mkt-toolkit-v33';
// Core shell: cached immediately on install.
const SHELL = [
  './index.html',
  './home.css',
  './theme.css',
  './offline-ui.css',
  './offline-ui.js',
  './offline-export.js',
  './maker.js',
  './maker-data.js',
  './manifest.json',
  './404.html',
  './app.js',
  './registry.js',
  './views.js',
  './qr/index.html',
  './convert/index.html',
  './screenshot/index.html',
  './assembler/index.html',
  './pdf/index.html',
  './currency/index.html',
  './maker/index.html'
];

// Tool asset groups. Each page preloads only its own group when it loads,
// so a first visit to the home screen stays cheap.
const GROUPS = {
  home: ['./assets/mkt-logo.png','./assets/HSBC Logo_2026.png','./assets/HSBC Logo_2026.svg','./the-maker.css','./the-maker/index.html','./apps/qr.css','./apps/qr.js',
         './apps/converttext.css','./apps/converttext.js',
         './apps/screenshot.css','./apps/js/screenshot.js',
         './apps/assembler.css','./apps/js/assembler.js','./apps/js/parser.js','./apps/js/renderer.js',
         './apps/js/exporter.js','./apps/assembler.html','./apps/pdf-merge.css','./apps/pdf-merge.js','./apps/pdf-drop.js',
         './apps/daily-currency.html','./apps/style.css','./assets/HSBC Logo_2026.png','./assets/HSBC Logo_2026.svg',
         './apps/js/utils.js','./libs/html2canvas.min.js','./libs/html-to-image.min.js','./libs/pdf-lib.min.js','./apps/maker-page.js','./apps/gas/appsscript.json'],
  qr: ['./apps/qr.css','./apps/qr.js','./libs/qrcode-generator.js','./libs/pdf-lib.min.js','./apps/qrcode.html'],
  convert: ['./apps/converttext.css','./apps/converttext.js','./apps/converttext.html'],
  screenshot: ['./apps/screenshot.css','./apps/gas/appsscript.json','./apps/js/screenshot.js','./apps/screenshot.html','./libs/html-to-image.min.js','./libs/pdf-lib.min.js'],
  assembler: ['./apps/assembler.css','./assets/header.jpg','./assets/footer.jpg','./assets/header-premier.jpg','./assets/footer-with-mobile.jpg','./apps/js/assembler.js','./apps/js/parser.js','./apps/js/renderer.js','./apps/js/exporter.js','./apps/assembler.html','./libs/html-to-image.min.js','./apps/maker-page.js'],
  pdf: ['./apps/pdf-merge.css','./apps/pdf-merge.js','./apps/pdf-drop.js','./libs/pdf-lib.min.js'],
  currency: ['./apps/daily-currency.html','./apps/script.js','./apps/style.css','./assets/HSBC Logo_2026.png','./assets/HSBC Logo_2026.svg','./apps/js/utils.js','./apps/js/parser.js','./apps/js/renderer.js','./apps/js/exporter.js','./libs/xlsx.full.min.js','./libs/html-to-image.min.js'],
  maker: ['./the-maker.css','./apps/maker-page.js']
};

self.addEventListener('install', (event) => {
  // Warm the shell only. Tool assets are cached on demand so the first
  // visit does not download everything at once.
  event.waitUntil(
    caches.open(CACHE).then((cache) =>
      Promise.all(SHELL.map((url) => cache.add(url).catch(() => null)))
    )
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key)))
    )
  );
  self.clients.claim();
});

// Called from any page once it knows which tool it is.
self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'precache-apps') {
    event.waitUntil(
      caches.open(CACHE).then((cache) =>
        Promise.all((GROUPS[event.data.group] || []).map((url) => cache.add(url).catch(() => null)))
      )
    );
  }
});
self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  // Documents: network-first so a deploy shows up immediately, cache when offline.
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          const copy = response.clone();
          caches.open(CACHE).then((cache) => cache.put(request, copy)).catch(() => {});
          return response;
        })
        .catch(() => caches.match(request, { ignoreSearch: true }).then((cached) => cached || caches.match('./index.html')))
    );
    return;
  }

  // Static assets: return cached content quickly, but keep network refresh alive.
  const cachedResponse = caches.match(request);
  const networkUpdate = fetch(request)
    .then((response) => {
      if (response && response.status === 200 && response.type === 'basic') {
        const copy = response.clone();
        return caches.open(CACHE).then((cache) => cache.put(request, copy)).then(() => response);
      }
      return response;
    });
  event.waitUntil(networkUpdate.catch(() => {}));
  event.respondWith(
    cachedResponse.then((cached) => cached || networkUpdate).catch(() => Response.error())
  );
});
