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
const cacheMatch = sw.match(/const PRECACHE = \[([\s\S]*?)\];/);
assert.ok(cacheMatch, 'sw.js must declare PRECACHE list');
const precache = new Set([...cacheMatch[1].matchAll(/['"]([^'"]+)['"]/g)].map(([, url]) => decodeURIComponent(url.replace(/^\.\//, ''))));

for (const file of appFiles) {
  if (file === 'sw.js') continue;
  assert.ok(precache.has(file), `Service worker PRECACHE is missing ${file}`);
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
assert.equal(cards.length, 13, 'home grid must define 13 tool cards');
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

console.log(`Static smoke checks passed: ${htmlFiles.length} HTML pages, ${cards.length} tool cards, ${appFiles.length - 1} cached assets.`);
