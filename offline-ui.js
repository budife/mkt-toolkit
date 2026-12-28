/*
 * Home-page UI for the offline export: pick apps, download one .html.
 * Loaded after app.js on index.html only; re-attaches whenever the home view
 * is rendered again by the SPA router.
 */
(function initOfflineExport() {
  'use strict';

  var api = window.MKT_OFFLINE_EXPORT;
  if (!api) return;

  var TEXT_EXT = /\.(?:css|js|html|json|svg|txt)$/i;
  var cache = Object.create(null);
  var busy = false;
  var bar = null;
  var note = null;
  var startBtn = null;
  var downloadBtn = null;
  var cancelBtn = null;
  var grid = null;

  function makeBar() {
    bar = document.createElement('div');
    bar.className = 'offline-bar';
    bar.innerHTML = '<p class="offline-bar-note">Simpan yang dipilih jadi satu file HTML yang bisa dibuka langsung dari PC.</p>'
      + '<div class="offline-bar-actions">'
      + '<button type="button" class="offline-start" data-state="idle">Pilih untuk offline</button>'
      + '<button type="button" class="offline-download" hidden disabled>Unduh file</button>'
      + '<button type="button" class="offline-cancel" hidden>Batal</button>'
      + '</div>';
    note = bar.querySelector('.offline-bar-note');
    startBtn = bar.querySelector('.offline-start');
    downloadBtn = bar.querySelector('.offline-download');
    cancelBtn = bar.querySelector('.offline-cancel');

    startBtn.addEventListener('click', function () { setMode(true); });
    cancelBtn.addEventListener('click', function () { if (!busy) setMode(false); });
    downloadBtn.addEventListener('click', onDownloadClick);
  }

  function cards() {
    if (!grid) return [];
    return Array.prototype.slice.call(grid.querySelectorAll('.app-card'));
  }

  function selectedCards() {
    return cards().filter(function (card) { return card.classList.contains('is-selected'); });
  }

  function syncState() {
    var count = selectedCards().length;
    downloadBtn.textContent = count ? 'Unduh file (' + count + ')' : 'Unduh file';
    downloadBtn.disabled = count === 0 || busy;
    note.textContent = count
      ? count + ' dipilih · hasilnya satu file HTML.'
      : 'Simpan yang dipilih jadi satu file HTML yang bisa dibuka langsung dari PC.';
  }

  function ensureBadge(card) {
    if (card.querySelector('.select-badge')) return;
    var badge = document.createElement('span');
    badge.className = 'select-badge';
    badge.setAttribute('aria-hidden', 'true');
    card.appendChild(badge);
  }

  function setMode(on) {
    document.body.classList.toggle('offline-select', on);
    if (!bar) return;
    startBtn.hidden = on;
    downloadBtn.hidden = !on;
    cancelBtn.hidden = !on;
    cards().forEach(function (card) {
      if (on) {
        ensureBadge(card);
        card.setAttribute('role', 'button');
        card.setAttribute('tabindex', '0');
        card.setAttribute('aria-pressed', 'false');
      } else {
        card.classList.remove('is-selected');
        card.removeAttribute('role');
        card.removeAttribute('tabindex');
        card.removeAttribute('aria-pressed');
        var badge = card.querySelector('.select-badge');
        if (badge) badge.remove();
      }
    });
    syncState();
  }

  function toggleCard(card) {
    var next = !card.classList.contains('is-selected');
    card.classList.toggle('is-selected', next);
    card.setAttribute('aria-pressed', String(next));
    syncState();
  }

  function wireGrid(nextGrid) {
    if (!nextGrid || nextGrid === grid) return;
    grid = nextGrid;
    grid.addEventListener('click', function (event) {
      if (!document.body.classList.contains('offline-select')) return;
      var card = event.target.closest('.app-card');
      if (!card) return;
      event.preventDefault();
      toggleCard(card);
    }, true);
    grid.addEventListener('keydown', function (event) {
      if (!document.body.classList.contains('offline-select')) return;
      if (event.key !== 'Enter' && event.key !== ' ') return;
      var card = event.target.closest('.app-card');
      if (!card) return;
      event.preventDefault();
      toggleCard(card);
    });
  }

  /* Mount the bar into whatever home header the router just rendered. */
  function mount() {
    var header = document.querySelector('.home-header');
    var nextGrid = document.querySelector('.app-grid');
    if (!header || !nextGrid) return;
    if (!bar) makeBar();
    if (bar.parentNode !== header) header.appendChild(bar);
    wireGrid(nextGrid);
    setMode(document.body.classList.contains('offline-select'));
  }

  /* ---------- file reading ---------- */

  function bytesToBase64(buffer) {
    var bytes = new Uint8Array(buffer);
    return api.base64FromBytes(bytes);
  }

  function readFile(path) {
    if (cache[path]) return cache[path];
    cache[path] = fetch(path, { cache: 'no-store' }).then(function (response) {
      if (!response.ok) throw new Error('Gagal membaca ' + path + ' (' + response.status + ')');
      if (TEXT_EXT.test(path)) return response.text().then(function (text) { return { text: text }; });
      return response.arrayBuffer().then(function (buffer) {
        return { base64: bytesToBase64(buffer), mime: api.assetMime(path) };
      });
    });
    return cache[path];
  }

  function prefetch(keys, registry) {
    cache = Object.create(null);
    var queue = Object.create(null);
    registry.forEach(function (entry) {
      if (keys.indexOf(entry.key) < 0) return;
      queue[entry.key] = true;
      (entry.css || []).forEach(function (path) { queue[path] = true; });
      (entry.libs || []).forEach(function (path) { queue[path] = true; });
      (entry.lazyLibs || []).forEach(function (path) { queue[path] = true; });
      (entry.scripts || []).forEach(function (path) { queue[path] = true; });
      (api.APP_EXTRAS[entry.key] || []).forEach(function (path) { queue[path] = true; });
    });
    api.SHARED_FILES.forEach(function (path) { queue[path] = true; });
    queue['views.js'] = true;
    queue['registry.js'] = true;
    queue['assets/mkt-logo.png'] = true;

    // Resolve dependencies breadth-first (css/js -> assets), then read
    // everything in parallel and hand a synchronous reader to buildPackage.
    return (async function walk() {
      var scanned = Object.create(null);
      var pending = Object.keys(queue);
      while (pending.length) {
        var batch = pending.filter(function (path) { return !scanned[path]; });
        if (!batch.length) break;
        batch.forEach(function (path) { scanned[path] = true; });
        var results = await Promise.all(batch.map(readFile));
        batch.forEach(function (path, position) {
          var file = results[position];
          if (!file || typeof file.text !== 'string') return;
          api.assetRefsInText(file.text, path).forEach(function (ref) {
            if (!queue[ref]) queue[ref] = true;
          });
        });
        pending = Object.keys(queue);
      }

      var all = Object.keys(queue);
      var loaded = await Promise.all(all.map(readFile));
      var sync = Object.create(null);
      all.forEach(function (path, position) { sync[path] = loaded[position]; });
      return sync;
    }());
  }

  async function onDownloadClick() {
    if (busy) return;
    var picked = selectedCards();
    if (!picked.length) return;
    busy = true;
    syncState();
    var originalLabel = downloadBtn.textContent;
    var resultNote = '';
    downloadBtn.textContent = 'Menyiapkan…';
    try {
      var keys = picked.map(function (card) { return card.getAttribute('data-app-key'); });
      var registry = window.MKT_APPS || [];
      var files = await prefetch(keys, registry);
      var html = api.buildPackage({
        selected: keys,
        views: window.MKT_VIEWS,
        registry: registry,
        io: { read: function (path) { return files[path] || null; } },
        generatedAt: new Date().toISOString().slice(0, 10)
      });
      var blob = new Blob([html], { type: 'text/html' });
      var url = URL.createObjectURL(blob);
      var link = document.createElement('a');
      link.href = url;
      link.download = 'mkt-toolkit-local.html';
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
      resultNote = 'File siap: mkt-toolkit-local.html (' + (html.length / 1024 / 1024).toFixed(2) + ' MB).';
      setMode(false);
    } catch (error) {
      resultNote = 'Gagal membuat file: ' + (error && error.message ? error.message : error);
    } finally {
      busy = false;
      downloadBtn.textContent = originalLabel;
      syncState();
      if (resultNote) note.textContent = resultNote;
    }
  }

  window.mktMountHome = mount;
  mount();
}());
