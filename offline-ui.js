/*
 * Home-page UI for the offline export: pick tools, download one .html.
 * Loaded after maker.js on index.html only.
 */
(function initOfflineExport() {
  'use strict';

  var api = window.MKT_OFFLINE_EXPORT;
  var header = document.querySelector('.home-header');
  var grid = document.querySelector('.tool-grid');
  if (!api || !header || !grid) return;

  var TEXT_EXT = /\.(?:css|js|html|json|svg|txt)$/i;
  var cache = Object.create(null);
  var busy = false;

  var bar = document.createElement('div');
  bar.className = 'offline-toolbar';
  bar.innerHTML = '<p class="offline-toolbar-note">Simpan tool terpilih jadi satu file HTML yang bisa dibuka langsung dari PC.</p>'
    + '<div class="offline-toolbar-actions">'
    + '<button type="button" class="offline-start" data-state="idle">Pilih untuk offline</button>'
    + '<button type="button" class="offline-download" hidden disabled>Unduh file</button>'
    + '<button type="button" class="offline-cancel" hidden>Batal</button>'
    + '</div>';
  header.appendChild(bar);

  var note = bar.querySelector('.offline-toolbar-note');
  var startBtn = bar.querySelector('.offline-start');
  var downloadBtn = bar.querySelector('.offline-download');
  var cancelBtn = bar.querySelector('.offline-cancel');

  function cards() {
    return Array.prototype.slice.call(grid.querySelectorAll('.tool-card'));
  }

  function selectedCards() {
    return cards().filter(function (card) { return card.classList.contains('is-selected'); });
  }

  function syncState() {
    var count = selectedCards().length;
    downloadBtn.textContent = count ? 'Unduh file (' + count + ')' : 'Unduh file';
    downloadBtn.disabled = count === 0 || busy;
    note.textContent = count
      ? count + ' tool dipilih · hasilnya satu file HTML.'
      : 'Simpan tool terpilih jadi satu file HTML yang bisa dibuka langsung dari PC.';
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

  grid.addEventListener('click', function (event) {
    if (!document.body.classList.contains('offline-select')) return;
    var card = event.target.closest('.tool-card');
    if (!card) return;
    event.preventDefault();
    toggleCard(card);
  }, true);

  grid.addEventListener('keydown', function (event) {
    if (!document.body.classList.contains('offline-select')) return;
    if (event.key !== 'Enter' && event.key !== ' ') return;
    var card = event.target.closest('.tool-card');
    if (!card) return;
    event.preventDefault();
    toggleCard(card);
  });

  startBtn.addEventListener('click', function () { setMode(true); });
  cancelBtn.addEventListener('click', function () { if (!busy) setMode(false); });

  /* ---------- file reading ---------- */

  function bytesToBase64(buffer) {
    var bytes = new Uint8Array(buffer);
    return api.base64FromBytes(bytes);
  }

  function resolveFileAlias(path) {
    if (path.indexOf('tools/assets/') === 0) return 'assets/' + path.slice('tools/assets/'.length);
    return path;
  }

  function readFile(path) {
    var fetchPath = resolveFileAlias(path);
    if (cache[path]) return cache[path];
    cache[path] = fetch(fetchPath, { cache: 'no-store' }).then(function (response) {
      if (!response.ok) throw new Error('Gagal membaca ' + path + ' (' + response.status + ')');
      if (TEXT_EXT.test(path)) return response.text().then(function (text) { return { text: text }; });
      return response.arrayBuffer().then(function (buffer) {
        return { base64: bytesToBase64(buffer), mime: api.assetMime(path) };
      });
    });
    return cache[path];
  }

  function prefetch(selected) {
    cache = Object.create(null);
    var queue = Object.create(null);
    selected.forEach(function (pagePath) {
      queue[pagePath] = true;
      (api.TOOL_EXTRAS[pagePath] || []).forEach(function (path) { queue[path] = true; });
    });
    api.SHARED_FILES.forEach(function (path) { queue[path] = true; });
    queue['assets/mkt-logo.png'] = true;

    // Resolve dependencies breadth-first (page -> css/js -> assets), then read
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
          var extra = [];
          if (/\.html$/i.test(path)) {
            var refs = api.localRefs(file.text, path);
            extra = refs.css.concat(refs.js);
          }
          extra = extra.concat(api.assetRefsInText(file.text, path));
          extra.forEach(function (ref) {
            if (/^tools\/assets\//.test(ref)) {
              var rootAsset = 'assets/' + ref.slice('tools/assets/'.length);
              if (!queue[rootAsset]) queue[rootAsset] = true;
            }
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

  downloadBtn.addEventListener('click', async function () {
    if (busy) return;
    var picked = selectedCards();
    if (!picked.length) return;
    busy = true;
    syncState();
    var originalLabel = downloadBtn.textContent;
    var resultNote = '';
    downloadBtn.textContent = 'Menyiapkan…';
    try {
      var selected = picked.map(function (card) { return card.getAttribute('href'); });
      var files = await prefetch(selected);
      var html = api.buildPackage({
        selected: selected,
        cards: cards().map(function (card) {
          return {
            href: card.getAttribute('href'),
            icon: (card.querySelector('.tool-icon') || {}).textContent || '',
            title: (card.querySelector('h3') || {}).textContent || ''
          };
        }),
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
  });
}());
