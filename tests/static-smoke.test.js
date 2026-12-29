'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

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
  const html = fs.readFileSync(path.join(root, page), 'utf8');
  const base = (html.match(/<base\s+href=["']([^"']+)["']/i) || [])[1];
  const dir = base ? path.posix.join(path.posix.dirname(page), base) : path.posix.dirname(page);
  return path.posix.normalize(path.posix.join(dir, href.split(/[?#]/, 1)[0]));
}

// Evaluate a browser script in a bare sandbox so we can read its globals.
function loadGlobal(file, globalName) {
  const sandbox = { window: {} };
  vm.runInNewContext(fs.readFileSync(path.join(root, file), 'utf8'), sandbox, { filename: file });
  return sandbox.window[globalName];
}

const appFiles = walk(root).map((file) => path.relative(root, file).split(path.sep).join('/')).sort();
const sw = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
// sw.js lazy-caches: SHELL is installed, app assets are cached per-group on demand.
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
  if (page === '404.html' || page.startsWith('the-maker/')) continue; // legacy redirects keep their own shell
  const html = fs.readFileSync(path.join(root, page), 'utf8');
  const title = (html.match(/<title>([^<]*)<\/title>/) || [])[1];
  assert.ok(title, `${page} must declare a <title>`);
  assert.ok(title.includes('MKT Toolkit'), `${page} title must name the product "MKT Toolkit", got: ${title}`);
  for (const match of html.matchAll(/\b(?:src|href)=["']([^"']+)["']/gi)) {
    const ref = match[1];
    if (/^(?:[a-z]+:|\/\/|#|data:)/i.test(ref)) continue;
    const target = relativeUrl(page, ref);
    assert.ok(fs.existsSync(path.join(root, target)), `${page} references missing local file ${ref}`);
  }
}

const themeCss = fs.readFileSync(path.join(root, 'theme.css'), 'utf8');
assert.ok(!themeCss.includes('.footer-alltools'), 'the old footer-alltools styles must be removed');
assert.ok(/\.page-footer\s*\{[^}]*background:\s*#FFFFFF[^}]*border-top:\s*1px solid #E4E1D8/.test(themeCss), '.page-footer must be white with a 1px #E4E1D8 top border');
assert.ok(/\.page-footer\s*\{[^}]*margin-top:\s*auto/.test(themeCss), '.page-footer must push to the bottom with margin-top: auto');
assert.ok(/\.footer-inner\s*\{[^}]*max-width:\s*1120px/.test(themeCss), '.footer-inner must be capped at 1120px');
assert.ok(/\.footer-inner\s*\{[^}]*display:\s*flex/.test(themeCss), '.footer-inner must be flex');
assert.ok(/\.footer-inner\s*\{[^}]*justify-content:\s*space-between/.test(themeCss), '.footer-inner must use space-between');
assert.ok(/\.footer-inner\s*\{[^}]*align-items:\s*center/.test(themeCss), '.footer-inner must align items to center');
assert.ok(/\.footer-inner\s*\{[^}]*gap:\s*16px/.test(themeCss), '.footer-inner desktop gap must be 16px');
assert.ok(/\.footer-inner\s*\{[^}]*padding:\s*20px 36px/.test(themeCss), '.footer-inner desktop padding must be 20px 36px');
assert.ok(/\.page-footer\s*\{[^}]*flex-shrink:\s*0[^}]*width:\s*100%/.test(themeCss), '.page-footer must be full width and non-shrinking');
assert.ok(/\.footer-inner\s*\{[^}]*width:\s*100%[^}]*margin:\s*0 auto[^}]*box-sizing:\s*border-box/.test(themeCss), '.footer-inner must be width 100%, centered and border-box');
assert.ok(/\.footer-inner\s*\{[^}]*line-height:\s*1\.5/.test(themeCss), '.footer-inner must use line-height 1.5');
assert.ok(/\.social-links\s*\{[^}]*gap:\s*10px/.test(themeCss), '.social-links must use a 10px gap');
assert.ok(/\.social-link\s*\{[^}]*display:\s*inline-flex[^}]*align-items:\s*center[^}]*justify-content:\s*center[^}]*background:\s*#F7F6F2[^}]*border:\s*1px solid #E4E1D8[^}]*color:\s*#5A6055/.test(themeCss), '.social-link must be a centered 34px icon button');
assert.ok(/\.social-link\s*\{[^}]*transition:\s*all\s+(?:0\.2s|\.2s)\s+ease/.test(themeCss), '.social-link must transition all properties for 0.2s');
assert.ok(/\.footer-brand-name\s*\{[^}]*font-size:\s*14px[^}]*font-weight:\s*700[^}]*color:\s*#1F241D/.test(themeCss), '.footer-brand-name must be 14px/700/#1F241D');
assert.ok(/\.footer-brand-sub\s*\{[^}]*font-size:\s*13px[^}]*color:\s*#5A6055/.test(themeCss), '.footer-brand-sub must be 13px/#5A6055');
assert.ok(/\.footer-meta\s*\{[^}]*font-size:\s*12px[^}]*color:\s*#888E83[^}]*margin-top:\s*2px/.test(themeCss), '.footer-meta must be 12px/#888E83 with 2px top margin');
assert.ok(/@media\s*\(max-width:\s*640px\)[\s\S]*?\.footer-inner\s*\{[^}]*text-align:\s*center/.test(themeCss), 'mobile footer must center text');
assert.ok(/\.footer-inner\s*\{[^}]*flex-direction:\s*column[^}]*align-items:\s*center[^}]*justify-content:\s*center[^}]*gap:\s*12px[^}]*padding:\s*20px 16px/.test(themeCss), 'mobile footer must stack, center and use 20px 16px padding');
assert.ok(/\.social-link\s*\{[^}]*width:\s*34px[^}]*height:\s*34px/.test(themeCss), '.social-link must be a 34px square');
assert.ok(/\.social-link\s*\{[^}]*border-radius:\s*8px/.test(themeCss), '.social-link must use an 8px radius');
assert.ok(/\.social-link:hover\s*\{[^}]*background:\s*#F1F5EA[^}]*border-color:\s*#5C7A29[^}]*color:\s*#5C7A29/.test(themeCss), '.social-link hover must use the accent state');
for (const page of htmlFiles) {
  if (page === '404.html' || page.startsWith('the-maker/')) continue; // legacy redirects keep their own shell
  const html = fs.readFileSync(path.join(root, page), 'utf8');
  assert.ok(html.includes('class="page-footer"'), `${page} must include the global footer`);
  const footer = html.match(/<footer class="page-footer">[\s\S]*?<\/footer>/);
  assert.ok(footer, `${page} must contain a global footer element`);
  assert.ok(!footer[0].includes('All Tools'), `${page} footer must not include "All Tools"`);
  assert.ok(footer[0].includes('MKT Toolkit'), `${page} footer must use the "MKT Toolkit" brand`);
  assert.ok(footer[0].includes('Your Daily Routine'), `${page} footer must include "Your Daily Routine"`);
  assert.ok(footer[0].includes('© 2026 · Crafted by budd'), `${page} footer must include the copyright line`);
  assert.ok((footer[0].match(/class="social-link"/g) || []).length === 3, `${page} footer must have three social icons`);
  assert.ok(!footer[0].includes('MkT Toolkit') && !footer[0].includes('MkTToolkit'), `${page} footer must use the "MKT Toolkit" casing`);
}

/* ---------- Clean-URL tool pages mirror the shell ---------- */

const assetRefs = (html) => [...html.matchAll(/\b(?:src|href)=["']([^"']+)["']/gi)]
  .map((m) => m[1].split(/[?#]/, 1)[0])
  .filter((ref) => /\.(?:css|js)$/.test(ref))
  .map((ref) => path.posix.basename(ref))
  .sort();

const shellAssets = assetRefs(fs.readFileSync(path.join(root, 'index.html'), 'utf8'));
const toolPages = htmlFiles.filter((page) => /^[a-z-]+\/index\.html$/.test(page)
  && !page.startsWith('the-maker/'));
for (const page of toolPages) {
  const tool = path.posix.basename(path.posix.dirname(page));
  const html = fs.readFileSync(path.join(root, page), 'utf8');
  assert.ok(html.includes(`<base href="../">`), `${page} must set <base href="../"> so app assets resolve from the repo root`);
  assert.ok(html.includes(`window.MKT_ROUTE="${tool}"`), `${page} must set window.MKT_ROUTE="${tool}"`);
  assert.deepEqual(assetRefs(html), shellAssets, `${page} must load the same scripts/styles as index.html`);
}

/* ---------- SPA: one shell, views + registry ---------- */

const shellHtml = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
assert.ok(shellHtml.includes('id="app-view"'), 'index.html must expose the #app-view SPA outlet');
for (const script of ['views.js', 'registry.js', 'app.js']) {
  assert.ok(shellHtml.includes(`src="${script}"`), `index.html must load ${script}`);
}
assert.ok(!/<main[^>]*class="[^"]*home/.test(shellHtml), 'home markup must live in views.js, not index.html');

const registry = loadGlobal('registry.js', 'MKT_APPS');
assert.equal(registry.length, 7, 'registry must define 7 apps');
const views = loadGlobal('views.js', 'MKT_VIEWS');
assert.ok(views.home && views.maker, 'views.js must define home and maker views');
for (const entry of registry) {
  assert.ok(views[entry.key], `views.js is missing the "${entry.key}" view`);
  for (const file of [...(entry.css || []), ...(entry.libs || []), ...(entry.scripts || [])]) {
    assert.ok(fs.existsSync(path.join(root, file)), `registry entry "${entry.key}" points to missing file ${file}`);
  }
  assert.ok(entry.title && entry.icon && entry.desc, `registry entry "${entry.key}" needs title, icon and desc`);
}

const appJs = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
assert.ok(/hashchange/.test(appJs), 'router must react to hashchange');
assert.ok(!/fetch\(/.test(appJs), 'router must not fetch HTML fragments (file:// support)');

const maker = fs.readFileSync(path.join(root, 'maker.js'), 'utf8');
assert.ok(maker.includes('window.MKT_APPS'), 'home grid must build from the registry');
assert.ok(maker.includes("href=\"#/'"), 'home cards must link to hash routes');

const makerData = fs.readFileSync(path.join(root, 'maker-data.js'), 'utf8');
const latest = makerData.match(/\{version:'([^']+)',date:'([^']+)'/);
const changelog = fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8');
const latestHeading = changelog.match(/^## (v\S+) — (.+)$/m);
assert.ok(latest && latestHeading, 'maker data and changelog must declare latest release');
assert.equal(latest[1], latestHeading[1], 'latest changelog version must match maker data');
assert.equal(latest[2], latestHeading[2], 'latest changelog date must match maker data');

const currencyPage = views.currency;
const currencyScript = fs.readFileSync(path.join(root, 'apps/script.js'), 'utf8');
const currencyStyles = fs.readFileSync(path.join(root, 'apps/style.css'), 'utf8');
for (const id of ['orientation-toggle', 'orientation-horizontal', 'orientation-vertical', 'orientation-dimensions', 'generate-button', 'download-button', 'download-both-button']) {
  assert.ok(currencyPage.includes(`id="${id}"`), `currency report sidebar must render #${id}`);
}
assert.ok(currencyPage.indexOf('id="orientation-toggle"') < currencyPage.indexOf('id="download-button"'), 'orientation toggle must sit above the download actions');
assert.ok(/id="generate-button"[^>]*>Generate Preview</.test(currencyPage), 'primary action must read "Generate Preview"');
assert.ok(!currencyPage.includes('Generate Preview — '), 'orientation toggle replaces the "Generate Preview — Vertical" flip button');
assert.ok(currencyScript.includes("'#download-both-button'"), 'download-both button must be wired');
assert.ok(currencyScript.includes("'#orientation-vertical'"), 'vertical orientation tab must be wired');
assert.ok(/\.segmented\s*\{([^}]*?)background:\s*var\(--surface-2\)/.test(currencyStyles), 'orientation toggle must use the surface-2 pill container');
assert.ok(/\.segment\.is-active \{[^}]*background:var\(--surface\)[^}]*color:var\(--accent-dark\)/.test(currencyStyles), 'active tab must be white with accent green text');
assert.ok(/\.sidebar-actions \.primary \{[^}]*background:var\(--accent\)/.test(currencyStyles), 'primary action must use accent green');

const diff = registry.find((entry) => entry.key === 'diff');
assert.ok(diff, 'registry must include the File Diff tool');
assert.ok(diff.lazyLibs && diff.lazyLibs.length >= 3, 'File Diff must lazy-load Word/Excel/PDF libraries');
const diffView = views.diff;
assert.ok(diffView && diffView.includes('id="diff-old"') && diffView.includes('id="diff-new"'), 'File Diff view must expose two file inputs');
assert.ok(/\.diff-row/.test(fs.readFileSync(path.join(root, 'apps/diff.css'), 'utf8')), 'diff css must define diff row styles');

console.log(`Static smoke checks passed: ${htmlFiles.length} HTML pages, ${registry.length} app views, ${appFiles.length - 1} cached assets.`);
