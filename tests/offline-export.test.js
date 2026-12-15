'use strict';

// Builds the real single-file artifact in node and asserts it is genuinely
// self-contained: no relative paths, no manifest/service-worker, every tool
// present, assets embedded.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const api = require(path.join(root, 'offline-export.js'));

const binaryExtensions = new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif', '.ico']);

function read(assetPath) {
  const absolute = path.join(root, assetPath);
  if (!fs.existsSync(absolute)) return null;
  if (binaryExtensions.has(path.extname(assetPath).toLowerCase())) {
    return { base64: fs.readFileSync(absolute).toString('base64'), mime: api.assetMime(assetPath) };
  }
  return { text: fs.readFileSync(absolute, 'utf8') };
}

// Fail loudly if the builder asks for a file that does not exist.
const io = { read: (assetPath) => {
  const file = read(assetPath);
  assert.ok(file, `builder requested missing file ${assetPath}`);
  return file;
} };

// Evaluate a browser script in a bare sandbox so we can read its globals.
function loadGlobal(file, globalName) {
  const sandbox = { window: {} };
  vm.runInNewContext(fs.readFileSync(path.join(root, file), 'utf8'), sandbox, { filename: file });
  return sandbox.window[globalName];
}

const registry = loadGlobal('registry.js', 'MKT_APPS');
const views = loadGlobal('views.js', 'MKT_VIEWS');

const selectedKeys = registry.map((item) => item.key);

/* ---------- path resolution ---------- */

assert.equal(api.resolvePath('apps/qrcode.html', 'qr.css'), 'apps/qr.css');
assert.equal(api.resolvePath('apps/screenshot.html', '../libs/html2canvas.min.js'), 'libs/html2canvas.min.js');
assert.equal(api.resolvePath('apps/js/screenshot.js', '../libs/html2canvas.min.js'), 'apps/libs/html2canvas.min.js');
assert.equal(api.resolvePath('apps/script.js', '../assets/HSBC%20Logo_2026.png'), 'assets/HSBC Logo_2026.png');
assert.equal(api.resolvePath('apps/qrcode.html', 'https://example.com/x.js'), null);
assert.equal(api.resolvePath('apps/qrcode.html', 'data:image/png;base64,aa'), null);

/* ---------- dependency scan ---------- */

const qrRefs = api.localRefs(
  '<link rel="stylesheet" href="theme.css">\n<link rel="stylesheet" href="apps/qr.css">\n',
  'index.html'
);
assert.deepEqual(qrRefs.css, ['theme.css', 'apps/qr.css'], 'QR stylesheet order must be preserved');
assert.ok(!qrRefs.css.includes('manifest.json'), 'manifest link must not be treated as a stylesheet');

/* ---------- navigation + service worker stripping ---------- */

const neutral = api.neutraliseNavigation('<a href="../index.html">home</a><a href="../the-maker.html">maker</a>');
assert.ok(!neutral.includes('../index.html') && !neutral.includes('../the-maker.html'), 'index/maker links must be neutralised');
const noSw = api.stripManifestAndServiceWorker('<link rel="manifest" href="../manifest.json"><script>if("serviceWorker" in navigator){navigator.serviceWorker.register("../sw.js");}</script>');
assert.ok(!noSw.includes('manifest.json'), 'manifest link must be stripped');
assert.ok(!noSw.includes('serviceWorker'), 'service worker registration must be stripped');

/* ---------- build from views ---------- */

const html = api.buildPackage({
  selected: selectedKeys,
  views: views,
  registry: registry,
  io: io,
  generatedAt: '2026-12-10'
});

assert.ok(html.startsWith('<!doctype html>'), 'artifact must be a complete HTML document');
assert.ok(html.trimEnd().endsWith('</html>'), 'artifact must close </html>');
// Markup only: inlined libraries legitimately contain relative-looking strings.
const markup = html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '').replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, '');
assert.ok(!/["'(]\.\.\//.test(markup), 'artifact markup must not contain any ../ reference');
assert.ok(!/src=["'](?!data:|https?:)[^"']+["']/i.test(markup), 'artifact must not load scripts from a relative src');
assert.ok(!/href=["'](?!data:|https?:|#)[^"']+["']/i.test(markup), 'artifact must not link to a relative href');
assert.ok(!html.includes('manifest.json'), 'artifact must not reference the web manifest');
assert.ok(!html.includes('serviceWorker'), 'artifact must not register a service worker');
assert.ok(!/assets\/[A-Za-z0-9%-]+\.(?:png|jpe?g|svg)/.test(html), 'artifact must embed images rather than point at assets/');

const payloadMatch = html.match(/<script type="application\/json" id="mkt-payload">([\s\S]*?)<\/script>/);
assert.ok(payloadMatch, 'artifact must embed a JSON payload');
const payload = JSON.parse(payloadMatch[1]);
assert.equal(payload.apps.length, registry.length, 'payload must carry every selected app');
assert.ok(payload.logo.startsWith('data:image/png;base64,'), 'shell logo must be embedded');
assert.ok(html.includes('.offline-stage{position:fixed;inset:0;z-index:0}'), 'tool stage must use full browser viewport rather than lose height to navigation');
assert.ok(html.includes('.offline-stage iframe{width:100vw;height:100vh;border:0;background:var(--surface);display:block}'), 'embedded tools must receive full viewport dimensions');
assert.ok(html.includes('id="mkt-apps-toggle"'), 'tool switcher must remain reachable from the full-screen tool view');
assert.ok(html.includes('id="mkt-menu-panel" hidden'), 'tool switcher panel must start closed so it does not consume viewport');

const embedded = new Set(payload.apps.map((tool) => tool.key));
for (const entry of registry) {
  assert.ok(embedded.has(entry.key), `payload is missing "${entry.key}"`);
}
for (const tool of payload.apps) {
  assert.ok(tool.doc.startsWith('<!doctype html>'), `${tool.key} document must be complete`);
  assert.ok(/<\/html>\s*$/.test(tool.doc), `${tool.key} document must close </html>`);
  // data-mkt-src is our own provenance attribute, not an external reference.
  const doc = tool.doc.replace(/ data-mkt-src="[^"]*"/g, '');
  assert.ok(!/<script\b[^>]*\ssrc=/i.test(doc), `${tool.key} must not keep external script tags`);
  assert.ok(!/<link\b[^>]*stylesheet/i.test(doc), `${tool.key} must not keep external stylesheet tags`);
  assert.ok(!/tools\/assets\/[^"'\s)]+/i.test(doc.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')), `${tool.key} markup must resolve JS-relative image assets against repository asset path`);
  assert.ok(!/["'(]\.\.\//.test(doc.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')), `${tool.key} markup must not keep ../ references`);
  assert.ok(tool.doc.includes('<style data-mkt-src='), `${tool.key} must inline its stylesheets`);
  assert.ok(tool.doc.includes('<script data-mkt-src='), `${tool.key} must inline its scripts`);
}
assert.equal(payload.apps.filter((tool) => tool.online).length, 1, 'only the screenshot tool needs network');

const currency = payload.apps.find((tool) => tool.key === 'currency');
assert.ok(currency.doc.includes('data:image/png;base64,'), 'currency report must embed the HSBC logo it renders at runtime');
assert.ok(currency.doc.includes('id="orientation-vertical"'), 'currency report must keep its orientation controls');
const assembler = payload.apps.find((tool) => tool.key === 'assembler');
assert.ok(assembler.doc.includes('data:image/jpeg;base64,'), 'assembler must embed its header/footer templates');
const screenshot = payload.apps.find((app) => app.key === 'screenshot');
assert.ok(screenshot.doc.includes('window.MKT_PRELOADED_HTML2CANVAS = true;'), 'screenshot must mark its bundled html2canvas runtime as preloaded');
assert.ok(screenshot.doc.includes('html2canvas'), 'screenshot must inline html2canvas because it loads it at runtime');
assert.ok(screenshot.online, 'screenshot must be flagged as needing network');

assert.ok(html.length < 8 * 1024 * 1024, `artifact must stay under 8 MB, got ${(html.length / 1024 / 1024).toFixed(2)} MB`);

/* ---------- subset build ---------- */

const small = api.buildPackage({
  selected: ['convert'],
  views: views,
  registry: registry,
  io: io,
  generatedAt: '2026-12-10'
});
const smallPayload = JSON.parse(small.match(/<script type="application\/json" id="mkt-payload">([\s\S]*?)<\/script>/)[1]);
assert.equal(smallPayload.apps.length, 1, 'subset build must carry only the selected app');
assert.equal(smallPayload.apps[0].label, 'Convert Text', 'app label must come from registry');
assert.ok(small.length < html.length, 'subset build must be smaller than the full build');
assert.ok(!small.includes('header.jpg'), 'subset build must not drag in other tools\' assets');

assert.throws(() => api.buildPackage({ selected: [], views, registry, io }), /Select at least one app/, 'empty selection must fail fast');

console.log(`Offline export checks passed: ${payload.apps.length} apps, ${(html.length / 1024 / 1024).toFixed(2)} MB single file.`);
