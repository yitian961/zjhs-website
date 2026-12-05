// Injects the ItemList structured data into the homepage JSON-LD.
// The list is always generated from models.js so the published part numbers
// can never drift from the real catalogue.
//
// Run: node tools/build-itemlist.js
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const SITE = 'https://yitianshiyan.ccwu.cc';

const MODELS = vm.runInNewContext(
  fs.readFileSync(path.join(ROOT, 'models.js'), 'utf8') + ';MODELS;'
);

const idxPath = path.join(ROOT, 'index.html');
let html = fs.readFileSync(idxPath, 'utf8');

const m = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
if (!m) {
  console.error('FAIL: no JSON-LD block found in index.html');
  process.exit(1);
}
if (html.length < 50000) {
  console.error('FAIL: index.html looks truncated (' + html.length + ' bytes) — aborting');
  process.exit(1);
}

let json;
try {
  json = JSON.parse(m[1]);
} catch (e) {
  console.error('FAIL: homepage JSON-LD does not parse — ' + e.message);
  process.exit(1);
}

const graph = json['@graph'] || (json['@graph'] = []);
const itemList = {
  '@type': 'ItemList',
  '@id': SITE + '/#itemlist',
  name: 'Diesel common rail injector part numbers',
  numberOfItems: MODELS.length,
  itemListOrder: 'https://schema.org/ItemListOrderAscending',
  itemListElement: MODELS.map((m, i) => ({
    '@type': 'ListItem',
    position: i + 1,
    url: `${SITE}/injectors/${m}`,
    name: `${m} common rail injector`
  }))
};

const existing = graph.findIndex(x => x['@type'] === 'ItemList');
if (existing >= 0) graph[existing] = itemList;
else graph.push(itemList);

// Keep WebPage node so the homepage itself is described, not only the org.
if (!graph.find(x => x['@type'] === 'WebPage')) {
  graph.push({
    '@type': 'WebPage',
    '@id': SITE + '/#webpage',
    url: SITE + '/',
    name: 'Diesel Common Rail Injectors — 102 Part Numbers',
    isPartOf: { '@id': SITE + '/#site' },
    about: { '@id': SITE + '/#org' },
    inLanguage: ['en', 'zh', 'es', 'fr']
  });
}

// Replace ONLY the JSON-LD block, keep the rest of the document intact.
const rebuilt = `<script type="application/ld+json">${JSON.stringify(json)}</script>`;
const out = html.slice(0, m.index) + rebuilt + html.slice(m.index + m[0].length);

if (out.length < html.length - 5000) {
  console.error('FAIL: replacement would shrink the page — aborting');
  process.exit(1);
}

fs.writeFileSync(idxPath, out, 'utf8');
console.log(`ItemList written: ${MODELS.length} entries (index.html now ${out.length} bytes)`);
