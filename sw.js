// Service worker: precache the whole toolkit so every tool works offline.
const CACHE = 'mkt-toolkit-v18';
const PRECACHE = [
  './404.html',
  './assets/HSBC Logo_2026.png',
  './assets/HSBC Logo_2026.svg',
  './assets/footer-with-mobile.jpg',
  './assets/footer.jpg',
  './assets/header-premier.jpg',
  './assets/header.jpg',
  './assets/mkt-logo.png',
  './home-layout.css',
  './home.css',
  './index.html',
  './libs/html-to-image.min.js',
  './libs/html2canvas.min.js',
  './libs/pdf-lib.min.js',
  './libs/qrcode-generator.js',
  './libs/xlsx.full.min.js',
  './maker-data.js',
  './offline-export.js',
  './offline-ui.css',
  './offline-ui.js',
  './maker.js',
  './manifest.json',
  './the-maker.css',
  './the-maker.html',
  './the-maker/index.html',
  './theme.css',
  './tools/assembler.css',
  './tools/assembler.html',
  './tools/converttext.css',
  './tools/converttext.html',
  './tools/converttext.js',
  './tools/daily-currency.html',
  './tools/focus.css',
  './tools/footer.css',
  './tools/gas/appsscript.json',
  './tools/js/assembler.js',
  './tools/js/exporter.js',
  './tools/js/parser.js',
  './tools/js/renderer.js',
  './tools/js/screenshot.js',
  './tools/js/utils.js',
  './tools/pdf-tools.css',
  './tools/pdf-tools.html',
  './tools/pdf-tools.js',
  './tools/qr-overrides.css',
  './tools/qr.css',
  './tools/qr.js',
  './tools/qrcode.html',
  './tools/screenshot.css',
  './tools/screenshot.html',
  './tools/script.js',
  './tools/style.css',
];

const SHELL = [
  './index.html',
  './theme.css',
  './tools/footer.css',
  './tools/focus.css',
  './maker.js',
  './maker-data.js',
  './manifest.json'
];

// Tool asset groups. Each page preloads only its own group when it loads,
// so a first visit to the home screen stays cheap.
const GROUPS = {
  home: ['./tools/qr.css','./tools/qr-overrides.css','./tools/qr.js','./tools/qrcode.html',
         './tools/converttext.css','./tools/converttext.js','./tools/converttext.html',
         './tools/screenshot.css','./tools/js/screenshot.js','./tools/screenshot.html',
         './tools/assembler.css','./tools/js/assembler.js','./tools/js/parser.js','./tools/js/renderer.js',
         './tools/js/exporter.js','./tools/assembler.html','./tools/pdf-tools.css','./tools/pdf-tools.js',
         './tools/pdf-tools.html','./tools/daily-currency.html','./tools/style.css',
         './tools/js/utils.js','./libs/html2canvas.min.js','./libs/html-to-image.min.js','./libs/pdf-lib.min.js'],
  qr: ['./tools/qr.css','./tools/qr-overrides.css','./tools/qr.js','./libs/qrcode-generator.js','./libs/pdf-lib.min.js','./tools/qrcode.html'],
  convert: ['./tools/converttext.css','./tools/converttext.js','./tools/converttext.html'],
  screenshot: ['./tools/screenshot.css','./tools/js/screenshot.js','./tools/screenshot.html','./libs/html-to-image.min.js','./libs/pdf-lib.min.js'],
  assembler: ['./tools/assembler.css','./tools/js/assembler.js','./tools/js/parser.js','./tools/js/renderer.js','./tools/js/exporter.js','./tools/assembler.html','./libs/html-to-image.min.js'],
  pdf: ['./tools/pdf-tools.css','./tools/pdf-tools.js','./tools/pdf-tools.html','./libs/pdf-lib.min.js'],
  currency: ['./tools/daily-currency.html','./tools/style.css','./tools/js/utils.js','./tools/js/parser.js','./tools/js/renderer.js','./tools/js/exporter.js','./libs/xlsx.full.min.js','./libs/html-to-image.min.js'],
  maker: ['./the-maker.html','./the-maker.css']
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
  if (event.data && event.data.type === 'precache-tools') {
    event.waitUntil(
      caches.open(CACHE).then((cache) =>
        Promise.all((GROUPS[event.data.group] || []).map((url) => cache.add(url).catch(() => null)))
      )
    );
  }
});
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key)))
    )
  );
  self.clients.claim();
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
