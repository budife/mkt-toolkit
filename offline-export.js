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

  // Tools whose whole point is a remote service. They still ship in the file,
  // but the menu labels them instead of promising they work without network.
  var ONLINE_TOOLS = { 'tools/screenshot.html': true };

  // Dependencies a tool loads at runtime through createElement/innerHTML, so no
  // HTML scan can see them.
  var TOOL_EXTRAS = {
    'tools/screenshot.html': ['libs/html2canvas.min.js'] // screenshot.js: script.src
  };

  var SHARED_FILES = [
    'theme.css',
    'theme.js',
    'maker.js',
    'tools/footer.css',
    'tools/focus.css'
  ];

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

  // ../assets/... references that only exist inside JS strings or innerHTML.
  // Browser script src/paths resolve against the document, so callers pass the
  // page path for JS text and the stylesheet path for CSS text.
  function assetRefsInText(text, basePath) {
    var found = [];
    var re = /(?:\.\.\/)+assets\/[^"'\s)}]+/g;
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
  function inlineTool(pagePath, io) {
    var page = io.read(pagePath);
    if (!page || typeof page.text !== 'string') throw new Error('Missing tool page: ' + pagePath);
    var html = page.text;
    var refs = localRefs(html, pagePath);
    var extras = TOOL_EXTRAS[pagePath] || [];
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
        '../' + assetPath
      ];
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
    ':root{--red:#db0011;--ink:#17212b;--line:#dce3e8;--surface:#fff;--muted:#5b6b7a;--bg:#f6f8fa}',
    '[data-theme="dark"]{--ink:#e8eef4;--line:#2a3644;--surface:#111a24;--muted:#93a3b3;--bg:#0b131b}',
    '*{box-sizing:border-box}',
    'html,body{margin:0;height:100%}',
    'body{background:var(--bg);color:var(--ink);font-family:"Univers 45 Light",Arial,sans-serif;display:flex;flex-direction:column}',
    '.offline-bar{display:flex;align-items:center;gap:16px;padding:10px 18px;background:var(--surface);border-bottom:1px solid var(--line);flex:0 0 auto}',
    '.offline-brand{display:flex;align-items:center;gap:10px;font-weight:600;letter-spacing:.02em}',
    '.offline-brand img{width:26px;height:26px}',
    '.offline-brand span{font-size:11px;letter-spacing:.14em;text-transform:uppercase;color:var(--muted)}',
    '.offline-menu{display:flex;flex-wrap:wrap;gap:6px;margin-left:auto}',
    '.offline-menu button{border:1px solid var(--line);background:transparent;color:var(--ink);border-radius:999px;padding:6px 12px;font:inherit;font-size:13px;cursor:pointer}',
    '.offline-menu button:hover{border-color:var(--red)}',
    '.offline-menu button[aria-current="true"]{background:var(--red);border-color:var(--red);color:#fff}',
    '.offline-stage{flex:1 1 auto;min-height:0;position:relative}',
    '.offline-stage iframe{width:100%;height:100%;border:0;background:var(--surface);display:block}',
    '.offline-hint{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;color:var(--muted);font-size:14px}',
    '.offline-tag{font-size:11px;border:1px solid var(--line);border-radius:999px;padding:2px 8px;color:var(--muted);text-transform:uppercase;letter-spacing:.08em}',
    '@media (max-width:640px){.offline-bar{flex-wrap:wrap}.offline-menu{margin-left:0;width:100%}}'
  ].join('\n');

  var SHELL_JS = [
    '(function(){',
    '  var payload = JSON.parse(document.getElementById("mkt-payload").textContent);',
    '  var menu = document.getElementById("mkt-menu");',
    '  var stage = document.getElementById("mkt-stage");',
    '  var frame = null;',
    '  var logo = document.getElementById("mkt-logo");',
    '  if (logo && payload.logo) logo.src = payload.logo;',
    '  function open(tool) {',
    '    if (!frame) {',
    '      frame = document.createElement("iframe");',
    '      frame.setAttribute("sandbox", "allow-scripts allow-same-origin allow-downloads allow-forms allow-modals allow-popups");',
    '      frame.setAttribute("allow", "clipboard-write; clipboard-read");',
    '      frame.setAttribute("title", tool.label);',
    '      stage.innerHTML = "";',
    '      stage.appendChild(frame);',
    '    }',
    '    frame.srcdoc = tool.doc;',
    '    Array.prototype.forEach.call(menu.querySelectorAll("button"), function (button) {',
    '      button.setAttribute("aria-current", String(button.dataset.key === tool.key));',
    '    });',
    '    if (window.location.hash !== "#" + tool.key) {',
    '      try { history.replaceState(null, "", "#" + tool.key); } catch (error) {}',
    '    }',
    '  }',
    '  payload.tools.forEach(function (tool) {',
    '    var button = document.createElement("button");',
    '    button.type = "button";',
    '    button.dataset.key = tool.key;',
    '    button.innerHTML = (tool.icon ? tool.icon + " " : "") + tool.label + (tool.online ? " · online" : "");',
    '    button.addEventListener("click", function () { open(tool); });',
    '    menu.appendChild(button);',
    '  });',
    '  var initial = payload.tools.filter(function (tool) { return "#" + tool.key === window.location.hash; })[0] || payload.tools[0];',
    '  if (initial) open(initial); else stage.innerHTML = "<p class=\\"offline-hint\\">No tool selected.</p>";',
    '}());'
  ].join('\n');

  function serialisePayload(payload) {
    return JSON.stringify(payload).replace(/<\//g, '<\\/').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
  }

  /*
   * tools: [{key,label,icon,online,doc}]
   * meta:  {generatedAt, logo}
   */
  function renderShell(tools, meta) {
    var payload = serialisePayload({
      generatedAt: meta.generatedAt,
      logo: meta.logo,
      tools: tools
    });
    var title = 'mkt-toolkit — local';
    return [
      '<!doctype html>',
      '<html lang="en"><head><meta charset="utf-8">',
      '<meta name="viewport" content="width=device-width, initial-scale=1">',
      '<title>' + title + '</title>',
      '<style>\n' + SHELL_CSS + '\n</style>',
      '</head><body>',
      '<header class="offline-bar">',
      '<div class="offline-brand"><img id="mkt-logo" alt="MkT Toolkit"><div><strong>MkT Toolkit</strong><br><span>Local copy · ' + escapeHtmlAttr(meta.generatedAt) + '</span></div></div>',
      '<span class="offline-tag">' + tools.length + ' tool' + (tools.length === 1 ? '' : 's') + '</span>',
      '<nav class="offline-menu" id="mkt-menu" aria-label="Tools"></nav>',
      '</header>',
      '<main class="offline-stage" id="mkt-stage"></main>',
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
   * selected: ['tools/qrcode.html', ...] (repo-relative tool page paths)
   * cards:    maker.js CARDS entries ({href, icon, title})
   * io:       makeIo(fetcher)
   */
  function buildPackage(options) {
    var selected = options.selected || [];
    var cards = options.cards || [];
    var io = options.io;
    var generatedAt = options.generatedAt || '';
    if (!selected.length) throw new Error('Select at least one tool.');
    if (!io) throw new Error('Missing file reader.');

    var tools = selected.map(function (pagePath) {
      var card = cards.filter(function (entry) { return entry.href === pagePath; })[0];
      var key = pagePath.split('/').pop().replace(/\.html$/, '');
      return {
        key: key,
        label: card ? card.title : key,
        icon: card ? card.icon : '',
        online: !!ONLINE_TOOLS[pagePath],
        doc: inlineTool(pagePath, io)
      };
    }).sort(function (a, b) { return a.label.toLowerCase().localeCompare(b.label.toLowerCase()); });

    var logo = io.read('assets/mkt-logo.png');
    return renderShell(tools, {
      generatedAt: generatedAt,
      logo: logo ? 'data:' + (logo.mime || 'image/png') + ';base64,' + logo.base64 : ''
    });
  }

  return {
    ONLINE_TOOLS: ONLINE_TOOLS,
    TOOL_EXTRAS: TOOL_EXTRAS,
    SHARED_FILES: SHARED_FILES,
    resolvePath: resolvePath,
    localRefs: localRefs,
    assetRefsInText: assetRefsInText,
    neutraliseNavigation: neutraliseNavigation,
    stripManifestAndServiceWorker: stripManifestAndServiceWorker,
    inlineTool: inlineTool,
    renderShell: renderShell,
    makeIo: makeIo,
    base64FromBytes: base64FromBytes,
    assetMime: assetMime,
    buildPackage: buildPackage
  };
}));
