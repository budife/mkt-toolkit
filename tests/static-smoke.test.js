'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const staticExtensions = new Set(['.html', '.css', '.js', '.json', '.png', '.jpg', '.jpeg', '.svg']);
const excludedDirectories = new Set(['.git', '.tmp-ppt', '.vscode', 'node_modules', 'tests']);

function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    if (entry.isDirectory()) {
      return excludedDirectories.has(entry.name) ? [] : walk(path.join(dir, entry.name));
    }
    return staticExtensions.has(path.extname(entry.name).toLowerCase()) ? [path.join(dir, entry.name)] : [];
  });
}

function relativeUrl(page, href) {
  return path.posix.normalize(path.posix.join(path.posix.dirname(page), href.split(/[?#]/, 1)[0]));
}

const appFiles = walk(root).map((file) => path.relative(root, file).split(path.sep).join('/')).sort();
const sw = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
// sw.js now lazy-caches: SHELL is installed, tool assets are cached per-group on demand.
const shellMatch = sw.match(/const SHELL = \[([\s\S]*?)\];/);
assert.ok(shellMatch, 'sw.js must declare SHELL list');
const groupsMatch = sw.match(/const GROUPS = \{([\s\S]*?)\n\};/);
assert.ok(groupsMatch, 'sw.js must declare GROUPS map');
const covered = new Set([
  ...shellMatch[1].matchAll(/['"]([^'"]+)['"]/g),
  ...groupsMatch[1].matchAll(/['"]([^'"]+)['"]/g)
].map(([, url]) => decodeURIComponent(url.replace(/^\.\//, ''))));

for (const file of appFiles) {
  if (file === 'sw.js') continue;
  assert.ok(covered.has(file), `Service worker is missing ${file} from both SHELL and GROUPS`);
}

const htmlFiles = appFiles.filter((file) => file.endsWith('.html'));
for (const page of htmlFiles) {
  const html = fs.readFileSync(path.join(root, page), 'utf8');
  const title = (html.match(/<title>([^<]*)<\/title>/) || [])[1];
  assert.ok(title, `${page} must declare a <title>`);
  assert.ok(title.includes('mkt-toolkit'), `${page} title must name the product "mkt-toolkit", got: ${title}`);
  assert.ok(!title.includes('MkT Toolkit'), `${page} title still uses the old "MkT Toolkit" casing, got: ${title}`);
  for (const match of html.matchAll(/\b(?:src|href)=["']([^"']+)["']/gi)) {
    const ref = match[1];
    if (/^(?:[a-z]+:|\/\/|#|data:)/i.test(ref)) continue;
    const target = relativeUrl(page, ref);
    assert.ok(fs.existsSync(path.join(root, target)), `${page} references missing local file ${ref}`);
  }
}

const maker = fs.readFileSync(path.join(root, 'maker.js'), 'utf8');
const cards = [...maker.matchAll(/\{href:'([^']+)',icon:'[^']*',title:'([^']+)'/g)];
assert.equal(cards.length, 6, 'home grid must define 6 tool cards');
for (const [, href] of cards) {
  assert.ok(fs.existsSync(path.join(root, href)), `home card points to missing page ${href}`);
}

const makerData = fs.readFileSync(path.join(root, 'maker-data.js'), 'utf8');
const latest = makerData.match(/\{version:'([^']+)',date:'([^']+)'/);
const changelog = fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8');
const latestHeading = changelog.match(/^## (v\S+) — (.+)$/m);
assert.ok(latest && latestHeading, 'maker data and changelog must declare latest release');
assert.equal(latest[1], latestHeading[1], 'latest changelog version must match maker data');
assert.equal(latest[2], latestHeading[2], 'latest changelog date must match maker data');

const currencyPage = fs.readFileSync(path.join(root, 'tools/daily-currency.html'), 'utf8');
const currencyScript = fs.readFileSync(path.join(root, 'tools/script.js'), 'utf8');
const currencyStyles = fs.readFileSync(path.join(root, 'tools/style.css'), 'utf8');
for (const id of ['orientation-toggle', 'orientation-horizontal', 'orientation-vertical', 'orientation-dimensions', 'generate-button', 'download-button', 'download-both-button']) {
  assert.ok(currencyPage.includes(`id="${id}"`), `currency report sidebar must render #${id}`);
}
assert.ok(currencyPage.indexOf('id="orientation-toggle"') < currencyPage.indexOf('id="download-button"'), 'orientation toggle must sit above the download actions');
assert.ok(/id="generate-button"[^>]*>Generate Preview</.test(currencyPage), 'primary action must read "Generate Preview"');
assert.ok(!currencyPage.includes('Generate Preview — '), 'orientation toggle replaces the "Generate Preview — Vertical" flip button');
assert.ok(currencyScript.includes("'#download-both-button'"), 'download-both button must be wired');
assert.ok(currencyScript.includes("'#orientation-vertical'"), 'vertical orientation tab must be wired');
assert.ok(/\.segmented \{[^}]*background:var\(--surface-2\)/.test(currencyStyles), 'orientation toggle must use the surface-2 pill container');
assert.ok(/\.segment\.is-active \{[^}]*background:var\(--surface\)[^}]*color:var\(--matcha-dark\)/.test(currencyStyles), 'active tab must be white with matcha green text');
assert.ok(/\.sidebar-actions \.primary \{[^}]*background:var\(--matcha\)/.test(currencyStyles), 'primary action must use matcha green');

console.log(`Static smoke checks passed: ${htmlFiles.length} HTML pages, ${cards.length} tool cards, ${appFiles.length - 1} cached assets.`);
