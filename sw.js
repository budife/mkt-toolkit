// Service worker: precache the whole toolkit so every tool works offline.
const CACHE = 'mkt-toolkit-v15';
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
  './theme.js',
  './tools/assembler.css',
  './tools/assembler.html',
  './tools/color-studio.css',
  './tools/color-studio.html',
  './tools/color-studio.js',
  './tools/converttext.css',
  './tools/converttext.html',
  './tools/converttext.js',
  './tools/daily-currency.html',
  './tools/design-qa.css',
  './tools/design-qa.html',
  './tools/design-qa.js',
  './tools/focus.css',
  './tools/footer.css',
  './tools/gas/appsscript.json',
  './tools/image-studio.css',
  './tools/image-studio.html',
  './tools/image-studio.js',
  './tools/js/assembler.js',
  './tools/js/exporter.js',
  './tools/js/parser.js',
  './tools/js/renderer.js',
  './tools/js/screenshot.js',
  './tools/js/utils.js',
  './tools/pdf-tools.css',
  './tools/pdf-tools.html',
  './tools/pdf-tools.js',
  './tools/presentation-board.css',
  './tools/presentation-board.html',
  './tools/presentation-board.js',
  './tools/qr-overrides.css',
  './tools/qr.css',
  './tools/qr.js',
  './tools/qrcode.html',
  './tools/screenshot-reference-board.css',
  './tools/screenshot-reference-board.html',
  './tools/screenshot-reference-board.js',
  './tools/screenshot.css',
  './tools/screenshot.html',
  './tools/script.js',
  './tools/social-canvas.css',
  './tools/social-canvas.html',
  './tools/social-canvas.js',
  './tools/style.css',
  './tools/typography-helper.css',
  './tools/typography-helper.html',
  './tools/typography-helper.js',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) =>
      // Per-file add so one missing asset cannot abort the whole install.
      Promise.all(
        PRECACHE.map((url) => cache.add(url).catch(() => null))
      )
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
