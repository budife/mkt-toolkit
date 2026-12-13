'use strict';

// Builds the real single-file artifact in node and asserts it is genuinely
// self-contained: no relative paths, no manifest/service-worker, every tool
// present, assets embedded.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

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

const maker = fs.readFileSync(path.join(root, 'maker.js'), 'utf8');
const cards = [...maker.matchAll(/\{href:'([^']+)',icon:'([^']*)',title:'([^']+)'/g)]
  .map(([, href, icon, title]) => ({ href, icon, title }));
assert.equal(cards.length, 6, 'expected 6 tool cards to build from');
const allPages = cards.map((card) => card.href).sort();

/* ---------- path resolution ---------- */

assert.equal(api.resolvePath('tools/qrcode.html', 'qr.css'), 'tools/qr.css');
assert.equal(api.resolvePath('tools/screenshot.html', '../libs/html2canvas.min.js'), 'libs/html2canvas.min.js');
assert.equal(api.resolvePath('tools/js/screenshot.js', '../libs/html2canvas.min.js'), 'tools/libs/html2canvas.min.js');
assert.equal(api.resolvePath('tools/script.js', '../assets/HSBC%20Logo_2026.png'), 'assets/HSBC Logo_2026.png');
assert.equal(api.resolvePath('tools/qrcode.html', 'https://example.com/x.js'), null);
assert.equal(api.resolvePath('tools/qrcode.html', 'data:image/png;base64,aa'), null);

/* ---------- dependency scan ---------- */

const qrRefs = api.localRefs(read('tools/qrcode.html').text, 'tools/qrcode.html');
assert.deepEqual(qrRefs.css, ['tools/qr.css', 'tools/qr-overrides.css', 'tools/footer.css', 'theme.css', 'tools/focus.css'], 'QR stylesheet order must be preserved');
assert.deepEqual(qrRefs.js, ['libs/qrcode-generator.js', 'libs/pdf-lib.min.js', 'tools/qr.js', 'maker.js', 'theme.js'], 'QR script order must be preserved');
assert.ok(!qrRefs.css.includes('manifest.json'), 'manifest link must not be treated as a stylesheet');

/* ---------- navigation + service worker stripping ---------- */

const neutral = api.neutraliseNavigation('<a href="../index.html">home</a><a href="../the-maker.html">maker</a>');
assert.ok(!neutral.includes('../index.html') && !neutral.includes('../the-maker.html'), 'index/maker links must be neutralised');
const noSw = api.stripManifestAndServiceWorker('<link rel="manifest" href="../manifest.json"><script>if("serviceWorker" in navigator){navigator.serviceWorker.register("../sw.js");}</script>');
assert.ok(!noSw.includes('manifest.json'), 'manifest link must be stripped');
assert.ok(!noSw.includes('serviceWorker'), 'service worker registration must be stripped');

/* ---------- full artifact ---------- */

const html = api.buildPackage({ selected: allPages, cards, io, generatedAt: '2026-12-10' });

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
assert.equal(payload.tools.length, cards.length, 'payload must carry every selected tool');
assert.ok(payload.logo.startsWith('data:image/png;base64,'), 'shell logo must be embedded');
assert.ok(html.includes('.offline-stage{position:fixed;inset:0;z-index:0}'), 'tool stage must use full browser viewport rather than lose height to navigation');
assert.ok(html.includes('.offline-stage iframe{width:100vw;height:100vh;border:0;background:var(--surface);display:block}'), 'embedded tools must receive full viewport dimensions');
assert.ok(html.includes('id="mkt-tools-toggle"'), 'tool switcher must remain reachable from the full-screen tool view');
assert.ok(html.includes('id="mkt-menu-panel" hidden'), 'tool switcher panel must start closed so it does not consume viewport');
assert.ok(html.includes('data-mkt-theme'), 'shell must restate the active theme inside every embedded tool');
assert.ok(html.includes('MutationObserver'), 'shell must follow theme changes made inside an embedded tool');
assert.ok(html.includes('localStorage.setItem(THEME_KEY, theme)'), 'shell must persist the chosen theme across tools and reloads');

const embedded = new Set(payload.tools.map((tool) => tool.key));
for (const card of cards) {
  const key = card.href.split('/').pop().replace(/\.html$/, '');
  assert.ok(embedded.has(key), `payload is missing ${key}`);
}
for (const tool of payload.tools) {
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
assert.equal(payload.tools.filter((tool) => tool.online).length, 1, 'only the screenshot tool needs network');

const currency = payload.tools.find((tool) => tool.key === 'daily-currency');
assert.ok(currency.doc.includes('data:image/png;base64,'), 'currency report must embed the HSBC logo it renders at runtime');
assert.ok(currency.doc.includes('id="orientation-vertical"'), 'currency report must keep its orientation controls');
const assembler = payload.tools.find((tool) => tool.key === 'assembler');
assert.ok(assembler.doc.includes('data:image/jpeg;base64,'), 'assembler must embed its header/footer templates');
const screenshot = payload.tools.find((tool) => tool.key === 'screenshot');
assert.ok(screenshot.doc.includes('window.MKT_PRELOADED_HTML2CANVAS = true;'), 'screenshot must mark its bundled html2canvas runtime as preloaded');
assert.ok(screenshot.doc.includes('html2canvas'), 'screenshot must inline html2canvas because it loads it at runtime');
assert.ok(screenshot.online, 'screenshot must be flagged as needing network');

assert.ok(html.length < 8 * 1024 * 1024, `artifact must stay under 8 MB, got ${(html.length / 1024 / 1024).toFixed(2)} MB`);

/* ---------- subset build ---------- */

const small = api.buildPackage({ selected: ['tools/converttext.html'], cards, io, generatedAt: '2026-12-10' });
const smallPayload = JSON.parse(small.match(/<script type="application\/json" id="mkt-payload">([\s\S]*?)<\/script>/)[1]);
assert.equal(smallPayload.tools.length, 1, 'subset build must carry only the selected tool');
assert.equal(smallPayload.tools[0].label, 'Convert Text', 'tool label must come from the home card');
assert.ok(small.length < html.length, 'subset build must be smaller than the full build');
assert.ok(!small.includes('header.jpg'), 'subset build must not drag in other tools\' assets');

assert.throws(() => api.buildPackage({ selected: [], cards, io }), /Select at least one tool/, 'empty selection must fail fast');

console.log(`Offline export checks passed: ${payload.tools.length} tools, ${(html.length / 1024 / 1024).toFixed(2)} MB single file.`);
