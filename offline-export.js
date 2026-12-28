/*
 * Offline single-file export for mkt-toolkit.
 *
 * Builds ONE standalone .html from the selected tools: every tool's HTML, CSS,
 * JS, vendor library and image asset is inlined, so the result runs from
 * file:// with no companion files and no request back to GitHub Pages.
 *
 * Exposed as window.MKT_OFFLINE_EXPORT in the browser and module.exports in
 * node, so tests can build the artifact without a browser.
 */
(function (root, factory) {
  var api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.MKT_OFFLINE_EXPORT = api;
}(typeof window !== 'undefined' ? window : null, function () {
  'use strict';

  // Apps whose whole point is a remote service. They still ship in the file,
  // but the menu labels them instead of promising they work without network.
  var ONLINE_APPS = { screenshot: true };

  // Dependencies an app loads at runtime through createElement/innerHTML, so no
  // HTML scan can see them.
  var APP_EXTRAS = {
    screenshot: ['libs/html2canvas.min.js'] // screenshot.js: script.src
  };

  // Loaded on every app document in the exported file.
  var SHARED_FILES = [
    'theme.css'
  ];

  function appKeyOf(path) {
    return String(path).split('/').pop().replace(/\.html$/, '').replace(/-merge$/, '')
      .replace('qrcode', 'qr').replace('converttext', 'convert').replace('daily-currency', 'currency');
  }

  function scriptTag(path) {
    return '<script src="' + escapeHtmlAttr(path) + '"></script>';
  }

  function linkTag(path) {
    return '<link rel="stylesheet" href="' + escapeHtmlAttr(path) + '">';
  }

  // Views live in views.js; registry.js lists each app's CSS and scripts.
  function parseViews(text) {
    var match = /window\.MKT_VIEWS\s*=\s*(\{[\s\S]*\});/.exec(String(text));
    if (!match) throw new Error('Could not read views.js');
    return JSON.parse(match[1]);
  }

  function parseRegistry(text) {
    var match = /window\.MKT_APPS\s*=\s*(\[[\s\S]*?\]);/.exec(String(text));
    if (!match) throw new Error('Could not read registry.js');
    return JSON.parse(match[1]);
  }

  var BINARY_ASSETS = { 'assets/mkt-logo.png': 'image/png' };

  function dirname(path) {
    var cut = path.lastIndexOf('/');
    return cut < 0 ? '' : path.slice(0, cut);
  }

  function stripQuery(url) {
    return String(url).split(/[?#]/)[0];
  }

  function isRemote(url) {
    return /^(?:[a-z][a-z0-9+.-]*:|\/\/|data:|#)/i.test(String(url));
  }

  // Resolve a reference found inside `fromPath` to a repo-root-relative path.
  function resolvePath(fromPath, url) {
    var clean = stripQuery(url);
    if (isRemote(clean)) return null;
    try { clean = decodeURIComponent(clean); } catch (error) {}
    var base = dirname(fromPath);
    var parts = (base ? base + '/' : '') + clean;
    var out = [];
    parts.split('/').forEach(function (segment) {
      if (!segment || segment === '.') return;
      if (segment === '..') { out.pop(); return; }
      out.push(segment);
    });
    return out.join('/');
  }

  function decodeAssetPath(path) {
    return path.replace(/%20/g, ' ').replace(/%[0-9a-f]{2}/gi, function (match) {
      return String.fromCharCode(parseInt(match.slice(1), 16));
    });
  }

  function encodeAssetUrl(path) {
    return path.split('/').map(function (segment) {
      return encodeURIComponent(segment).replace(/%2F/g, '/');
    }).join('/');
  }

  function escapeHtmlAttr(value) {
    return String(value).replace(/&/g, '&amp;').replace(/"/g, '&quot;');
  }

  // A literal "</script" inside inlined JS would end the element early.
  // "<\/script" is identical to "</script" inside a JS string or regex,
  // which is the only place such a sequence can legally appear.
  function escapeScriptText(text) {
    return String(text).replace(/<\/script/gi, '<\\/script');
  }

  // Local stylesheet + script references declared in a tool page.
  function localRefs(htmlText, pagePath) {
    var css = [];
    var js = [];
    var linkRe = /<link\b[^>]*>/gi;
    var match;
    while ((match = linkRe.exec(htmlText))) {
      var tag = match[0];
      if (!/rel=["']?\s*stylesheet/i.test(tag)) continue;
      var href = /href=["']([^"']+)["']/i.exec(tag);
      if (!href) continue;
      var resolved = resolvePath(pagePath, href[1]);
      if (resolved && css.indexOf(resolved) < 0) css.push(resolved);
    }
    var scriptRe = /<script\b[^>]*src=["']([^"']+)["'][^>]*>\s*<\/script>/gi;
    while ((match = scriptRe.exec(htmlText))) {
      var scriptPath = resolvePath(pagePath, match[1]);
      if (scriptPath && js.indexOf(scriptPath) < 0) js.push(scriptPath);
    }
    return { css: css, js: js };
  }

  // ../assets/... (and bare assets/... like the SPA slide logo) references
  // that only exist inside JS strings or innerHTML. Browser script src/paths
  // resolve against the document, so callers pass the page path for JS text
  // and the stylesheet path for CSS text.
  function assetRefsInText(text, basePath) {
    var found = [];
    var re = /(?:\.\.\/)?assets\/[^"'\s)}\\]+/g;
    var match;
    while ((match = re.exec(text))) {
      var resolved = resolvePath(basePath, match[0]);
      if (resolved && found.indexOf(resolved) < 0) found.push(resolved);
    }
    return found;
  }

  function stripManifestAndServiceWorker(htmlText) {
    return htmlText
      .replace(/<link\b[^>]*rel=["']?manifest["']?[^>]*>/gi, '')
      .replace(/<script\b[^>]*>\s*if\(["']serviceWorker["']\s+in\s+navigator\)[\s\S]*?<\/script>/gi, '')
      .replace(/<script\b[^>]*>\s*if\s*\(\s*["']serviceWorker["']\s+in\s+navigator\s*\)[\s\S]*?<\/script>/gi, '');
  }

  function neutraliseNavigation(htmlText) {
    return htmlText
      .replace(/href=["']\.\.\/index\.html["']/gi, 'href="#"')
      .replace(/href=["']\.\.\/the-maker\.html["']/gi, 'href="#"')
      .replace(/href=["']index\.html["']/gi, 'href="#"')
      .replace(/href=["']the-maker\.html["']/gi, 'href="#"');
  }

  function stripDefer(attributes) {
    return String(attributes || '').replace(/\sdefer\b/gi, ' ');
  }

  /*
   * Turn one tool page into a self-contained document.
   * io.read(path) -> { text } | { base64, mime }
   */
  function inlineApp(pagePath, io) {
    var page = io.read(pagePath);
    if (!page || typeof page.text !== 'string') throw new Error('Missing tool page: ' + pagePath);
    return inlineDoc(page.text, pagePath, io);
  }

  function inlineDoc(source, pagePath, io, appKey) {
    var html = source;
    var refs = localRefs(html, pagePath);
    var extras = APP_EXTRAS[appKey || appKeyOf(pagePath)] || [];
    var assetPaths = assetRefsInText(html, pagePath);

    // Stylesheets -> <style>, in source order. Replace the whole <link> tag so
    // two files sharing a basename cannot collide.
    refs.css.forEach(function (cssPath) {
      var css = io.read(cssPath);
      if (!css || typeof css.text !== 'string') throw new Error('Missing stylesheet: ' + cssPath);
      assetPaths = assetPaths.concat(assetRefsInText(css.text, cssPath));
      var replaced = false;
      html = html.replace(/<link\b[^>]*>/gi, function (tag) {
        if (replaced || !/rel=["']?\s*stylesheet/i.test(tag)) return tag;
        var href = /href=["']([^"']+)["']/i.exec(tag);
        if (!href || resolvePath(pagePath, href[1]) !== cssPath) return tag;
        replaced = true;
        return '<style data-mkt-src="' + escapeHtmlAttr(cssPath) + '">\n' + css.text + '\n</style>';
      });
      if (!replaced) throw new Error('Could not inline stylesheet ' + cssPath + ' into ' + pagePath);
    });

    // Scripts -> inline <script>, order preserved.
    refs.js.forEach(function (jsPath) {
      var script = io.read(jsPath);
      if (!script || typeof script.text !== 'string') throw new Error('Missing script: ' + jsPath);
      assetPaths = assetPaths.concat(assetRefsInText(script.text, pagePath));
      var replaced = false;
      html = html.replace(/<script\b[^>]*src=["'][^"']+["'][^>]*>\s*<\/script>/gi, function (tag) {
        if (replaced) return tag;
        var src = /src=["']([^"']+)["']/i.exec(tag);
        if (!src || resolvePath(pagePath, src[1]) !== jsPath) return tag;
        replaced = true;
        var openTag = /^<script\b([^>]*)>/i.exec(tag);
        var kept = stripDefer(openTag ? openTag[1].replace(/src=["'][^"']+["']/i, '') : '');
        return '<script data-mkt-src="' + escapeHtmlAttr(jsPath) + '"' + kept + '>\n' + escapeScriptText(script.text) + '\n</script>';
      });
      if (!replaced) throw new Error('Could not inline script ' + jsPath + ' into ' + pagePath);
    });

    // Runtime-only library loads (screenshot.js sets script.src itself).
    // It checks window.html2canvas first, so inlining the library up front
    // means the relative src string is never used.
    var extraScript = '';
    extras.forEach(function (libPath) {
      var lib = io.read(libPath);
      if (!lib || typeof lib.text !== 'string') throw new Error('Missing runtime library: ' + libPath);
      extraScript += '<script data-mkt-src="' + escapeHtmlAttr(libPath) + '">\n' + (libPath === 'libs/html2canvas.min.js' ? 'window.MKT_PRELOADED_HTML2CANVAS = true;\n' : '') + escapeScriptText(lib.text) + '\n</script>\n';
    });
    html = html.replace(/<\/head>/i, extraScript + '</head>');

    html = stripManifestAndServiceWorker(html);
    html = neutraliseNavigation(html);

    // Remaining ../assets refs (JS strings, innerHTML, favicon) -> data URLs.
    var seen = {};
    assetPaths.forEach(function (assetPath) {
      if (seen[assetPath]) return;
      seen[assetPath] = true;
      var file = io.read(assetPath);
      if (!file) throw new Error('Missing asset: ' + assetPath);
      var dataUrl = 'data:' + (file.mime || 'application/octet-stream') + ';base64,' + file.base64;
      var variants = [
        '../' + encodeAssetUrl(assetPath),
        '../' + assetPath,
        encodeAssetUrl(assetPath),
        assetPath
      ];
      // Bare `assets/...` relative to the document root (SPA slide logo).
      if (assetPath.indexOf('assets/') === 0) {
        variants.push(encodeAssetUrl(assetPath.slice('assets/'.length)).replace(/^/, 'assets/'));
        // also catch the encoded and raw forms as written
        if (encodeAssetUrl(assetPath) !== assetPath) variants.push(encodeAssetUrl(assetPath));
      }
      variants.forEach(function (variant) { html = html.split(variant).join(dataUrl); });
    });

    // Any surviving ../ reference would break on file://; fail loudly instead.
    // Script/style bodies are excluded: inlined libraries legitimately contain
    // strings like "../drawings/drawing" (xlsx zip entry paths).
    var markup = html
      .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
      .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, '');
    var leftover = markup.match(/["'(](\.\.\/[^"')]+)/) || html.match(/\.\.\/assets\//);
    if (leftover) throw new Error('Unresolved relative reference in ' + pagePath + ': ' + leftover[1]);

    return html;
  }

  /* ---------- shell (menu + iframe stage) ---------- */

  var SHELL_CSS = [
    ':root{--matcha:#72a832;--matcha-dark:#5b8b1a;--matcha-tint:#e8f4df;--ink:#2d2b28;--line:#e5e1d9;--surface:#fff;--muted:#8b857a;--bg:#f9f7f2}',
    '*{box-sizing:border-box}',
    'html,body{margin:0;height:100%;overflow:hidden}',
    'body{background:var(--bg);color:var(--ink);font-family:"Univers 45 Light",Arial,sans-serif}',
    '.offline-stage{position:fixed;inset:0;z-index:0}',
    '.offline-stage iframe{width:100vw;height:100vh;border:0;background:var(--surface);display:block}',
    '.offline-hint{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;color:var(--muted);font-size:14px}',
    '.offline-toggle{position:fixed;left:16px;bottom:16px;z-index:2;display:flex;align-items:center;gap:8px;padding:7px 13px;border:1px solid var(--line);border-radius:999px;background:var(--surface);color:var(--ink);font:inherit;font-size:12px;cursor:pointer;box-shadow:0 2px 10px rgba(15,23,42,.14)}',
    '.offline-toggle:hover{border-color:var(--matcha)}',
    '.offline-toggle img{width:16px;height:16px;display:block}',
    '.offline-panel{position:fixed;left:16px;bottom:58px;z-index:2;width:min(300px,calc(100vw - 32px));max-height:min(62vh,440px);overflow:auto;padding:10px;background:var(--surface);border:1px solid var(--line);border-radius:8px;box-shadow:0 14px 34px rgba(15,23,42,.2)}',
    '.offline-panel-head{display:flex;align-items:center;gap:8px;padding:2px 4px 9px;margin-bottom:8px;border-bottom:1px solid var(--line);font-size:10px;letter-spacing:.12em;text-transform:uppercase;color:var(--muted)}',
    '.offline-panel-head img{width:18px;height:18px}',
    '.offline-menu{display:grid;gap:2px}',
    '.offline-menu button{border:0;background:transparent;color:var(--ink);text-align:left;padding:7px 9px;border-radius:6px;font:inherit;font-size:13px;cursor:pointer}',
    '.offline-menu button[aria-current="true"]{background:var(--matcha);color:#fff}',
    '.offline-menu .offline-online{color:var(--muted);font-size:11px}',
    '.offline-menu button[aria-current="true"] .offline-online{color:rgba(255,255,255,.8)}'
  ].join('\n');

  var SHELL_JS = [
    '(function(){',
    '  var payload = JSON.parse(document.getElementById("mkt-payload").textContent);',
    '  var menu = document.getElementById("mkt-menu");',
    '  var panel = document.getElementById("mkt-menu-panel");',
    '  var toggle = document.getElementById("mkt-apps-toggle");',
    '  var stage = document.getElementById("mkt-stage");',
    '  var frame = null;',
    '  var logo = document.getElementById("mkt-logo");',
    '  function setPanel(open) {',
    '    panel.hidden = !open;',
    '    toggle.setAttribute("aria-expanded", String(open));',
    '  }',
    '  function open(tool) {',
    '    if (!frame) {',
    '      frame = document.createElement("iframe");',
    '      frame.setAttribute("sandbox", "allow-scripts allow-same-origin allow-downloads allow-forms allow-modals allow-popups");',
    '      frame.setAttribute("allow", "clipboard-write; clipboard-read");',
    '      frame.addEventListener("load", function () { });',
    '      stage.innerHTML = "";',
    '      stage.appendChild(frame);',
    '    }',
    '    frame.setAttribute("title", tool.label);',
    '    frame.srcdoc = tool.doc;',
    '    Array.prototype.forEach.call(menu.querySelectorAll("button"), function (button) {',
    '      button.setAttribute("aria-current", String(button.dataset.key === tool.key));',
    '    });',
    '    if (window.location.hash !== "#" + tool.key) {',
    '      try { history.replaceState(null, "", "#" + tool.key); } catch (error) {}',
    '    }',
    '    setPanel(false);',
    '  }',
    '  var initial = payload.apps.filter(function (tool) { return "#" + tool.key === window.location.hash; })[0] || payload.apps[0];',
    '  payload.apps.forEach(function (tool) {',
    '    var button = document.createElement("button");',
    '    button.type = "button";',
    '    button.dataset.key = tool.key;',
    '    button.innerHTML = (tool.icon ? tool.icon + " " : "") + tool.label + (tool.online ? " <span class=\\"offline-online\\">online</span>" : "");',
    '    button.addEventListener("click", function () { open(tool); });',
    '    menu.appendChild(button);',
    '  });',
    '  toggle.addEventListener("click", function () { setPanel(panel.hidden); });',
    '  document.addEventListener("click", function (event) {',
    '    if (panel.hidden) return;',
    '    if (panel.contains(event.target) || toggle.contains(event.target)) return;',
    '    setPanel(false);',
    '  });',
    '  document.addEventListener("keydown", function (event) {',
    '    if (event.key === "Escape" && !panel.hidden) {',
    '      setPanel(false);',
    '      toggle.focus();',
    '    }',
    '  });',
    '  if (initial) {',
    '    open(initial);',
    '  } else {',
    '    stage.innerHTML = "<p class=\\"offline-hint\\">No tool selected.</p>";',
    '    setPanel(false);',
    '  }',
    '}());'
  ].join('\n');

  function serialisePayload(payload) {
    return JSON.stringify(payload).replace(/<\//g, '<\\/').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
  }

  /*
   *
   * apps: [{key,label,icon,online,doc}]
   * meta:  {generatedAt, logo}
   */
  function renderShell(apps, meta) {
    var payload = serialisePayload({
      generatedAt: meta.generatedAt,
      logo: meta.logo,
      apps: apps
    });
    var title = 'mkt-toolkit — local';
    return [
      '<!doctype html>',
      '<html lang="en"><head><meta charset="utf-8">',
      '<meta name="viewport" content="width=device-width, initial-scale=1">',
      '<title>' + title + '</title>',
      '<style>\n' + SHELL_CSS + '\n</style>',
      '</head><body>',
      '<main class="offline-stage" id="mkt-stage"></main>',
      '<div class="offline-panel" id="mkt-menu-panel" hidden>',
      '<div class="offline-panel-head"><img id="mkt-logo" alt="" aria-hidden="true"><span>MkT Toolkit · local copy · ' + escapeHtmlAttr(meta.generatedAt) + '</span></div>',
      '<nav class="offline-menu" id="mkt-menu" aria-label="Apps"></nav>',
      '</div>',
      '<button type="button" class="offline-toggle" id="mkt-apps-toggle" aria-expanded="false" aria-controls="mkt-menu-panel">Apps (' + apps.length + ')</button>',
      '<script type="application/json" id="mkt-payload">' + payload + '</script>',
      '<script>\n' + SHELL_JS + '\n</script>',
      '</body></html>'
    ].join('\n');
  }

  function base64FromBytes(bytes) {
    var binary = '';
    for (var index = 0; index < bytes.length; index += 1) binary += String.fromCharCode(bytes[index]);
    if (typeof btoa === 'function') return btoa(binary);
    return Buffer.from(bytes).toString('base64');
  }

  function assetMime(path) {
    if (BINARY_ASSETS[path]) return BINARY_ASSETS[path];
    if (/\.svg$/i.test(path)) return 'image/svg+xml';
    if (/\.png$/i.test(path)) return 'image/png';
    if (/\.jpe?g$/i.test(path)) return 'image/jpeg';
    if (/\.webp$/i.test(path)) return 'image/webp';
    return 'application/octet-stream';
  }

  function makeIo(fetcher) {
    return {
      read: function (path) {
        var file = fetcher(path, assetMime(path));
        if (!file) return null;
        return file;
      }
    };
  }

  /*
   * Build the artifact.
   * selected: ['apps/qrcode.html', ...] (repo-relative app page paths)
   * cards:    maker.js CARDS entries ({href, icon, title})
   * io:       makeIo(fetcher)
   */
  function buildPackage(options) {
    var selected = options.selected || [];
    var io = options.io;
    var generatedAt = options.generatedAt || '';
    if (!selected.length) throw new Error('Select at least one app.');
    if (!io) throw new Error('Missing file reader.');

    var views = options.views || parseViews(io.read('views.js').text);
    var registry = options.registry || parseRegistry(io.read('registry.js').text);

    var apps = selected.map(function (selection) {
      var key = typeof selection === 'string' ? appKeyOf(selection) : selection.key;
      var entry = registry.filter(function (item) { return item.key === key; })[0];
      if (!entry) throw new Error('Unknown app: ' + key);
      var view = views[key];
      if (typeof view !== 'string') throw new Error('Missing view: ' + key);

      var doc = [
        '<!doctype html>',
        '<html lang="en"><head><meta charset="utf-8">',
        '<meta name="viewport" content="width=device-width, initial-scale=1">',
        '<title>' + escapeHtmlAttr(entry.title) + '</title>',
        SHARED_FILES.map(linkTag).join(''),
        (entry.css || []).map(linkTag).join(''),
        '</head><body>',
        view,
        (entry.libs || []).concat(entry.lazyLibs || []).map(scriptTag).join(''),
        (entry.scripts || []).map(scriptTag).join(''),
        '</body></html>'
      ].join('\n');

      return {
        key: key,
        label: entry.title,
        icon: entry.icon || '',
        online: !!ONLINE_APPS[key],
        doc: inlineDoc(doc, 'index.html', io, entry.key)
      };
    }).sort(function (a, b) { return a.label.toLowerCase().localeCompare(b.label.toLowerCase()); });

    var logo = io.read('assets/mkt-logo.png');
    return renderShell(apps, {
      generatedAt: generatedAt,
      logo: logo ? 'data:' + (logo.mime || 'image/png') + ';base64,' + logo.base64 : ''
    });
  }

  return {
    ONLINE_APPS: ONLINE_APPS,
    APP_EXTRAS: APP_EXTRAS,
    SHARED_FILES: SHARED_FILES,
    resolvePath: resolvePath,
    localRefs: localRefs,
    assetRefsInText: assetRefsInText,
    neutraliseNavigation: neutraliseNavigation,
    stripManifestAndServiceWorker: stripManifestAndServiceWorker,
    inlineApp: inlineApp,
    inlineDoc: inlineDoc,
    parseViews: parseViews,
    parseRegistry: parseRegistry,
    appKeyOf: appKeyOf,
    renderShell: renderShell,
    makeIo: makeIo,
    base64FromBytes: base64FromBytes,
    assetMime: assetMime,
    buildPackage: buildPackage
  };
}));
