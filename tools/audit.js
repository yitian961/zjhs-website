// Consistency audit — guards against part-number drift across the site.
// Every number we publish must match models.js exactly. A wrong part number
// on a product page costs a customer a return, so this runs on every build.
//
// Run: node tools/audit.js
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const SITE = 'https://yitianshiyan.ccwu.cc';

const MODELS = vm.runInNewContext(
  fs.readFileSync(path.join(ROOT, 'models.js'), 'utf8') + ';MODELS;'
);
const MODEL_SET = new Set(MODELS);

let failures = 0;
const ok = (label, cond, detail) => {
  if (cond) {
    console.log('OK   ' + label);
  } else {
    failures++;
    console.log('FAIL ' + label + (detail ? ' — ' + detail : ''));
  }
};

// ---- 1. every model has a page, and every page is a known model ----
const pageDir = path.join(ROOT, 'injectors');
const pages = fs.readdirSync(pageDir).filter(f => f.endsWith('.html')).map(f => f.replace('.html', ''));
ok(`model pages = ${MODELS.length}`, pages.length === MODELS.length, `got ${pages.length}`);
const orphanPages = pages.filter(p => !MODEL_SET.has(p));
ok('no orphan pages', orphanPages.length === 0, orphanPages.join(','));
const missingPages = MODELS.filter(m => !pages.includes(m));
ok('no missing pages', missingPages.length === 0, missingPages.join(','));

// ---- 2. no page leaks a part number that is not in models.js ----
const knownPrefixes = new Set(MODELS.map(m => m.slice(0, 8)));
let foreignNumbers = [];
for (const p of pages) {
  const html = fs.readFileSync(path.join(pageDir, p + '.html'), 'utf8');
  // every 10-digit 0445... string on the page
  const found = html.match(/\b0\d{9}\b/g) || [];
  for (const n of found) {
    if (!MODEL_SET.has(n)) foreignNumbers.push(`${p}: ${n}`);
  }
}
ok('no foreign part numbers on pages', foreignNumbers.length === 0, foreignNumbers.slice(0, 8).join(' | '));

// ---- 3. homepage ItemList matches models.js exactly ----
const home = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const ldBlock = home.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
ok('homepage has JSON-LD', !!ldBlock);
if (ldBlock) {
  let json = null;
  try { json = JSON.parse(ldBlock[1]); } catch (e) {}
  ok('homepage JSON-LD parses', !!json);
  if (json) {
    const il = (json['@graph'] || []).find(x => x['@type'] === 'ItemList');
    ok('homepage has ItemList', !!il);
    if (il) {
      const listed = (il.itemListElement || []).map(x => (x.name || '').split(' ')[0]);
      ok('ItemList count matches', listed.length === MODELS.length, `${listed.length} vs ${MODELS.length}`);
      ok('ItemList numberOfItems matches', il.numberOfItems === MODELS.length);
      ok('ItemList exact match with models.js', JSON.stringify(listed) === JSON.stringify(MODELS));
    }
  }
}

// ---- 4. every page references only images that exist on disk ----
const imgDirs = ['images_jpg', 'images_thumb', 'images_mid'];
let brokenImgs = [];
for (const p of pages) {
  const html = fs.readFileSync(path.join(pageDir, p + '.html'), 'utf8');
  const refs = [...html.matchAll(/\.\.\/(images_(?:jpg|thumb|mid))\/([0-9]{10})\.jpg/g)].map(m => `${m[1]}/${m[2]}.jpg`);
  for (const r of refs) {
    const [dir, file] = r.split('/');
    if (!fs.existsSync(path.join(ROOT, dir, file))) brokenImgs.push(`${p}: ${r}`);
  }
}
ok('all referenced images exist', brokenImgs.length === 0, brokenImgs.slice(0, 6).join(' | '));

// ---- 5. sitemap lists every page, with image entries ----
const sitemap = fs.readFileSync(path.join(ROOT, 'sitemap.xml'), 'utf8');
const locs = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1]);
ok('sitemap has home + all models', locs.length === MODELS.length + 1, `got ${locs.length}`);
const missingInSitemap = MODELS.filter(m => !locs.includes(`${SITE}/injectors/${m}`));
ok('sitemap covers every model', missingInSitemap.length === 0, missingInSitemap.slice(0, 6).join(','));
ok('sitemap has image namespace', sitemap.includes('xmlns:image='));
const imgEntries = (sitemap.match(/<image:image>/g) || []).length;
ok('sitemap has one image entry per model', imgEntries === MODELS.length, `got ${imgEntries}`);

// ---- 6. every page carries the required SEO tags ----
let tagIssues = [];
for (const p of pages) {
  const html = fs.readFileSync(path.join(pageDir, p + '.html'), 'utf8');
  const need = [
    [`<title>${p} Common Rail Injector`, 'title'],
    [`rel="canonical" href="${SITE}/injectors/${p}"`, 'canonical'],
    ['"@type": "Product"', 'Product schema'],
    ['"@type": "FAQPage"', 'FAQ schema'],
    ['"@type": "BreadcrumbList"', 'breadcrumb schema'],
    [`og:image" content="${SITE}/images_jpg/${p}.jpg"`, 'og:image'],
    ['srcset=', 'srcset'],
    ['loading="lazy"', 'lazy images'],
    ['width="1080" height="1080"', 'explicit dimensions'],
    ['name="description"', 'description'],
    ['name="robots"', 'robots']
  ];
  for (const [needle, label] of need) {
    if (!html.includes(needle)) tagIssues.push(`${p}: missing ${label}`);
  }
}
ok('all pages have full SEO tag set', tagIssues.length === 0, tagIssues.slice(0, 6).join(' | '));

// ---- 7. accessibility: every image has a non-empty alt ----
let altIssues = [];
for (const p of pages) {
  const html = fs.readFileSync(path.join(pageDir, p + '.html'), 'utf8');
  for (const m of html.matchAll(/<img[^>]*>/g)) {
    const alt = m[0].match(/alt="([^"]*)"/);
    if (!alt || !alt[1].trim()) altIssues.push(`${p}: empty alt`);
  }
}
ok('all page images have alt text', altIssues.length === 0, altIssues.slice(0, 6).join(' | '));

// ---- 8. internal link graph: every page reachable from others ----
let noInbound = [];
for (const p of pages) {
  const html = fs.readFileSync(path.join(pageDir, p + '.html'), 'utf8');
  const links = (html.match(/href="([0-9]{10})\.html"/g) || []).length;
  if (links < 3) noInbound.push(`${p}: only ${links} internal links`);
}
ok('every page has >=3 internal links', noInbound.length === 0, noInbound.slice(0, 6).join(' | '));

console.log('');
console.log(failures === 0 ? `ALL CHECKS PASSED (${MODELS.length} models)` : `${failures} CHECK(S) FAILED`);
process.exitCode = failures === 0 ? 0 : 1;
