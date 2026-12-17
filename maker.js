/* Home page card grid: real-time search + category pills. */
(function () {
  var apps = window.MKT_APPS || [];
  var state = { query: '', category: 'all' };

  function esc(s) {
    return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
  }

  function norm(s) { return String(s || '').toLowerCase().replace(/[\s_]+/g, ' '); }

  function cardMarkup(entry) {
    return '<a class="app-card" href="#/' + esc(entry.key) + '" data-app-key="' + esc(entry.key) + '">'
      + '<span class="app-icon" aria-hidden="true">' + esc(entry.icon) + '</span>'
      + '<h3>' + esc(entry.title) + '</h3>'
      + '<p>' + esc(entry.desc) + '</p>'
      + '<span class="app-arrow">Open <span class="app-arrow-icon" aria-hidden="true">→</span></span>'
      + '<span class="select-badge" aria-hidden="true"></span></a>';
  }

  function updatePills() {
    document.querySelectorAll('[data-filter-pill]').forEach(function (btn) {
      var active = btn.dataset.filterPill === state.category;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
  }

  function render() {
    var q = norm(state.query).trim();
    var filtered = apps.filter(function (entry) {
      var inCat = state.category === 'all' || entry.category === state.category;
      if (!inCat) return false;
      if (!q) return true;
      var hay = norm([entry.title, entry.desc].join(' '));
      var words = q.split(' ').filter(Boolean);
      return words.every(function (word) { return hay.indexOf(word) !== -1; });
    });

    var grid = document.getElementById('app-grid');
    if (grid) grid.innerHTML = filtered.map(cardMarkup).join('');

    var empty = document.getElementById('home-empty');
    if (empty) {
      empty.hidden = filtered.length !== 0;
      empty.textContent = q ? 'Tidak ada tool untuk “' + state.query.trim() + '”.' : 'Tidak ada tool yang cocok.';
    }
    var clear = document.getElementById('app-search-clear');
    if (clear) clear.hidden = !state.query;
    updatePills();
    if (window.MKT_SET_CARD_COUNT) window.MKT_SET_CARD_COUNT(filtered.length);
  }

  function bind() {
    var input = document.getElementById('app-search');
    if (input) {
      input.addEventListener('input', function () {
        state.query = input.value;
        render();
      });
      input.addEventListener('keydown', function (e) {
        if (e.key === 'Escape') {
          input.value = '';
          state.query = '';
          render();
        }
      });
    }
    var clear = document.getElementById('app-search-clear');
    if (clear) {
      clear.addEventListener('click', function () {
        var inp = document.getElementById('app-search');
        if (inp) { inp.value = ''; state.query = ''; render(); inp.focus(); }
      });
    }
    document.querySelectorAll('[data-filter-pill]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        state.category = btn.dataset.filterPill;
        render();
      });
    });
  }

  // Called by app.js after each route render — re-binds because the view
  // markup is replaced on every navigation.
  window.mktRoute = function (route, entry, view) {
    if (route === '/' || route === '/home') {
      setTimeout(function () {
        bind();
        render();
        if (window.mktMountHome) window.mktMountHome();
      }, 0);
    }
  };

  // Initial paint if the home view already exists when this script runs.
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () {
      if (document.getElementById('app-grid')) {
        bind();
        render();
      }
    });
  } else if (document.getElementById('app-grid')) {
    bind();
    render();
  }
}());
