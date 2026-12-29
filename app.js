/* MKT Toolkit — SPA router: hash routes render views into #app-view and
 * load the view's CSS + libraries + scripts on demand. No fetch of HTML
 * fragments, so it also works from file://. */
(function () {
  'use strict';

  var VIEWS = window.MKT_VIEWS || {};
  var REGISTRY = (window.MKT_REGISTRY && window.MKT_REGISTRY.byKey) || function () { return null; };

  var shell = document.getElementById('app-view');
  if (!shell) return;

  // Tool pages live at /<tool>/, one level below the app root. Resolve the
  // root once at load so later pushState calls cannot break asset URLs.
  var APP_ROOT = new URL(window.MKT_ROUTE ? '../' : './', location.href).href;

  var currentKey = null;
  var cssLinks = [];
  var scriptTags = [];

  // Self-heal: if a tool view mounts but renders no interactive controls
  // (e.g. a stale cached tool script), reload once, then offer a retry.
  var healTimer = null;
  function viewIsBlank() {
    var view = document.getElementById('app-view');
    if (!view) return true;
    // Count content-entry controls only: text/file/number/date inputs, textarea, canvas.
    // Exclude config/selection pickers (color/range/checkbox/radio) and static buttons/
    // selects. The qr input is injected by apps/qr.js into #input-area, so a stale qr.js
    // leaves only chrome + a color picker — that must count as blank, not healthy.
    return view.querySelectorAll('input:not([type=color]):not([type=range]):not([type=checkbox]):not([type=radio]), textarea, canvas').length === 0;
  }
  function scheduleHeal() {
    if (healTimer) clearTimeout(healTimer);
    healTimer = setTimeout(function () {
      healTimer = null;
      if (!toolPage) return;
      if (!REGISTRY(currentKey) || currentKey === 'home') return;
      if (!viewIsBlank()) { sessionStorage.removeItem('mtk_heal_at'); return; }
      var last = parseInt(sessionStorage.getItem('mtk_heal_at') || '0', 10);
      if (Date.now() - last < 10000) {
        var view = document.getElementById('app-view');
        if (view) view.innerHTML = '<div style="padding:24px;font:16px/1.6 system-ui,sans-serif;text-align:center"><p>Gagal memuat alat ini.</p><button style="margin-top:12px;padding:10px 18px;cursor:pointer" onclick="location.reload()">Muat ulang</button></div>';
        return;
      }
      sessionStorage.setItem('mtk_heal_at', String(Date.now()));
      location.reload();
    }, 4000);
  }

  function clearDeps() {
    cssLinks.forEach(function (node) { if (node.parentNode) node.parentNode.removeChild(node); });
    cssLinks = [];
    scriptTags.forEach(function (node) { if (node.parentNode) node.parentNode.removeChild(node); });
    scriptTags = [];
  }

  function loadCSS(href) {
    if (document.querySelector('link[data-app-href="' + href + '"]')) return;
    var link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = APP_ROOT + href;
    link.setAttribute('data-app-href', href);
    document.head.appendChild(link);
    cssLinks.push(link);
  }

  // Libraries an app defers until a feature needs them (pdf-lib for PDF export).
  // Loads on demand and returns a promise; files stay in the offline export.
  var lazyPromises = {};
  function loadLibrary(src) {
    if (lazyPromises[src]) return lazyPromises[src];
    if (document.querySelector('script[data-app-lib="' + src + '"]')) return Promise.resolve();
    lazyPromises[src] = new Promise(function (resolveLib, rejectLib) {
      var script = document.createElement('script');
      script.async = false;
      script.src = APP_ROOT + src;
      script.setAttribute('data-app-lib', src);
      script.onload = function () { resolveLib(); };
      script.onerror = function () { rejectLib(new Error('Failed to load ' + src)); delete lazyPromises[src]; };
      document.body.appendChild(script);
    });
    return lazyPromises[src];
  }
  window.MKT_LOAD_LIB = loadLibrary;

  function loadScript(src, isLib) {
    if (isLib && document.querySelector('script[data-app-lib="' + src + '"]')) return;
    var script = document.createElement('script');
    // Scripts created with createElement run asynchronously in parallel —
    // force FIFO execution so utils -> parser -> renderer -> script.js
    // (and html-to-image before exporter.js) always run in registry order.
    script.async = false;
    script.src = APP_ROOT + src;
    if (isLib) script.setAttribute('data-app-lib', src);
    else scriptTags.push(script);
    document.body.appendChild(script);
  }

  function normalize(route) {
    if (!route) return '/';
    var clean = String(route).split('?')[0];
    // Accept #, / and #/mkt-toolkit/<tool> so shared/short links land on the tool.
    clean = clean.replace(/^\/(?:mkt-toolkit\/)?/, '/');
    while (clean.length > 1 && clean.endsWith('/')) clean = clean.slice(0, -1);
    return clean || '/';
  }

  function apply(route) {
    route = normalize(route);
    var key = route === '/maker' ? 'maker' : route.replace(/^\//, '');
    if (key === currentKey) return;

    var entry = REGISTRY(key);
    if (!entry || !VIEWS[key]) { key = 'home'; entry = null; }
    currentKey = key;
    if (healTimer) { clearTimeout(healTimer); healTimer = null; }

    clearDeps();
    shell.innerHTML = VIEWS[key] || '';

    if (entry) {
      (entry.css || []).forEach(loadCSS);
      (entry.libs || []).forEach(function (src) { loadScript(src, true); });
      (entry.scripts || []).forEach(function (src) { loadScript(src, false); });
    }

    document.title = entry ? entry.title + ' — MKT Toolkit' : 'MKT Toolkit — Your Daily Routine';
    if (window.mktRoute) window.mktRoute('/' + key, entry, VIEWS[key]);
    if (window.MKT_ROUTE) {
      shell.querySelectorAll('a[href^="#/"]').forEach(function (anchor) {
        var target = anchor.getAttribute('href').replace(/^#\/?/, '');
        anchor.setAttribute('href', target ? APP_ROOT + target + '/' : APP_ROOT);
      });
    }

    var focus = shell.querySelector('h1');
    if (focus) { focus.setAttribute('tabindex', '-1'); focus.focus({ preventScroll: true }); }
    window.scrollTo(0, 0);
    if (entry) scheduleHeal();
  }

  var toolPage = !!window.MKT_ROUTE;

  function toolFromPath() {
    var m = location.pathname.match(/\/([a-z-]+)\/?$/);
    if (!m || m[1] === 'index') return '';
    return REGISTRY(m[1]) ? m[1] : '';
  }

  function boot() {
    if (toolPage) {
      // /<tool>/ is a real URL for the tool; hash links still work from here.
      apply('/' + (toolFromPath() || window.MKT_ROUTE));
      window.__mktBooted = true;
      return;
    }
    apply(location.hash.replace(/^#/, ''));
  }

  function onHash() {
    // Tool pages own their URL; a hash naming another tool goes to its page.
    if (toolPage) {
      var route = normalize(location.hash.replace(/^#/, ''));
      if (location.protocol === 'file:') { apply(route); return; }
      var here = toolFromPath() || window.MKT_ROUTE;
      if (route === '/' + here) return;
      if (route === '/') { location.replace(new URL('../', location.href).href); return; }
      location.replace(new URL('../' + route.replace(/^\//, '') + '/', location.href).href);
      return;
    }
    if (location.protocol !== 'file:' && location.hash) {
      var clean = normalize(location.hash.replace(/^#/, ''));
      var target = clean.replace(/^\//, '');
      if (target && REGISTRY(target)) {
        location.replace(APP_ROOT + target + '/');
        return;
      }
    }
    apply(location.hash.replace(/^#/, ''));
  }

  // On http(s) the real URL of a tool is /<tool>/, so cards and footer links
  // do a normal navigation there instead of a #hash route. file:// keeps hashes.
  document.addEventListener('click', function (event) {
    if (toolPage || location.protocol === 'file:') return;
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    var anchor = event.target && event.target.closest ? event.target.closest('a[href^="#/"]') : null;
    if (!anchor) return;
    var target = normalize(anchor.getAttribute('href').replace(/^#/, '')).replace(/^\//, '');
    if (!target || !REGISTRY(target)) return;
    event.preventDefault();
    location.href = APP_ROOT + target + '/';
  });

  window.addEventListener('hashchange', onHash);
  window.addEventListener('load', boot);
}());