/* MkT Toolkit — SPA router: hash routes render views into #app-view and
 * load the view's CSS + libraries + scripts on demand. No fetch of HTML
 * fragments, so it also works from file://. */
(function () {
  'use strict';

  var VIEWS = window.MKT_VIEWS || {};
  var REGISTRY = (window.MKT_REGISTRY && window.MKT_REGISTRY.byKey) || function () { return null; };

  var shell = document.getElementById('app-view');
  if (!shell) return;

  var currentKey = null;
  var cssLinks = [];
  var scriptTags = [];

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
    link.href = href;
    link.setAttribute('data-app-href', href);
    document.head.appendChild(link);
    cssLinks.push(link);
  }

  function loadScript(src, isLib) {
    if (isLib && document.querySelector('script[data-app-lib="' + src + '"]')) return;
    var script = document.createElement('script');
    // Scripts created with createElement run asynchronously in parallel —
    // force FIFO execution so utils -> parser -> renderer -> script.js
    // (and html-to-image before exporter.js) always run in registry order.
    script.async = false;
    script.src = src;
    if (isLib) script.setAttribute('data-app-lib', src);
    else scriptTags.push(script);
    document.body.appendChild(script);
  }

  function apply(route) {
    if (!route) route = '/';
    var key = route === '/maker' ? 'maker' : route.replace(/^\//, '');
    if (key === currentKey) return;

    var entry = REGISTRY(key);
    if (!entry || !VIEWS[key]) { key = 'home'; entry = null; }
    currentKey = key;

    clearDeps();
    shell.innerHTML = VIEWS[key] || '';

    if (entry) {
      (entry.css || []).forEach(loadCSS);
      (entry.libs || []).forEach(function (src) { loadScript(src, true); });
      (entry.scripts || []).forEach(function (src) { loadScript(src, false); });
    }

    document.title = entry ? entry.title + ' — mkt-toolkit' : 'mkt-toolkit — Your Daily Routine';
    if (window.mktRoute) window.mktRoute('/' + key, entry, VIEWS[key]);
    if (key === 'home' && window.mktMountHome) window.mktMountHome();

    var focus = shell.querySelector('h1');
    if (focus) { focus.setAttribute('tabindex', '-1'); focus.focus({ preventScroll: true }); }
    window.scrollTo(0, 0);
  }

  function onHash() {
    apply(location.hash.replace(/^#/, ''));
  }

  window.addEventListener('hashchange', onHash);
  window.addEventListener('load', onHash);
}());
