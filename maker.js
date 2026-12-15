/* MkT Toolkit — home grid builder (single source: window.MKT_APPS). */
(function initHomeCategories() {
  function buildGrid() {
    var appsWrap = document.querySelector('.apps-wrap');
    var grid = appsWrap && appsWrap.querySelector('.app-grid');
    if (!appsWrap || !grid) return;

    var apps = window.MKT_APPS || [];
    grid.innerHTML = apps.map(function (card) {
      return '<a class="app-card" href="#/' + card.key + '" data-app-key="' + card.key + '">'
        + '<div class="app-icon">' + card.icon + '</div>'
        + '<h3>' + card.title + '</h3>'
        + '<p>' + card.desc + '</p>'
        + '<span class="app-arrow">Open →</span></a>';
    }).join('');

    Array.from(grid.querySelectorAll('.app-card')).sort(function (a, b) {
      var ta = (a.querySelector('h3') || {}).textContent || '';
      var tb = (b.querySelector('h3') || {}).textContent || '';
      return ta.toLowerCase().localeCompare(tb.toLowerCase());
    }).forEach(function (card) { grid.appendChild(card); });
  }

  window.mktRoute = function (route, entry, view) {
    if (route === '/' || route === '/home') {
      setTimeout(function () {
        buildGrid();
        if (window.mktMountHome) window.mktMountHome();
      }, 0);
    }
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', buildGrid);
  } else {
    buildGrid();
  }
}());
