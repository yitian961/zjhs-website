// Post-deploy verification: checks live pages for SEO tags, links and analytics
// Run: node tools/verify-live.js
const fs = require('fs');
const { execSync } = require('child_process');

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const SITE = 'https://yitianshiyan.ccwu.cc';

function dom(url, budget = 8000) {
  const out = `_verify_${Date.now()}_${Math.random().toString(36).slice(2)}.html`;
  try {
    execSync(
      `"${CHROME}" --headless --disable-gpu --no-sandbox --virtual-time-budget=${budget} --dump-dom "${url}" > "${out}" 2>/dev/null`,
      { shell: 'C:/Users/Administrator/.workbuddy/binaries/PortableGit/versions/1.3.0/bin/bash.exe', stdio: 'ignore' }
    );
    return fs.readFileSync(out, 'utf8');
  } finally {
    try { fs.unlinkSync(out); } catch (e) {}
  }
}

const ok = (label, cond) => console.log((cond ? 'OK   ' : 'FAIL ') + label);

console.log('--- model page ' + SITE + '/injectors/0445110011.html ---');
const p = dom(SITE + '/injectors/0445110011.html');
ok('h1 is part number', /<h1>0445110011<\/h1>/.test(p));
ok('title present', /<title>0445110011 Common Rail Injector/.test(p));
ok('canonical absolute', p.includes('rel="canonical" href="' + SITE + '/injectors/0445110011"'));
ok('Product json-ld', p.includes('"@type": "Product"'));
ok('og:image set', p.includes('og:image" content="' + SITE + '/images_jpg/0445110011.jpg"'));
ok('related model links', (p.match(/class="rcard"/g) || []).length >= 3);
ok('whatsapp cta', p.includes('wa.me/8619137180477'));
ok('no Bosch brand claim', !/brand[^,]*Bosch/i.test(p));

console.log('--- home page ' + SITE + '/ ---');
const h = dom(SITE + '/');
ok('canonical root', h.includes('rel="canonical" href="' + SITE + '/"'));
const idxLinks = new Set((h.match(/injectors\/\d{10}/g) || []));
ok('static model index links (' + idxLinks.size + ')', idxLinks.size === 102);
ok('Organization json-ld', h.includes('"@type":"Organization"'));
ok('catalogue still locked', h.includes('catalog-locked'));
ok('analytics beacon', h.includes('beacon.min.js'));

console.log('--- static files ---');
for (const f of ['/sitemap.xml', '/robots.txt']) {
  let res = 'ERR';
  try {
    res = execSync(
      `curl -s --max-time 15 -x http://127.0.0.1:7897 -w "%{http_code}" -o _tmp_verify.out "${SITE}${f}"`
    ).toString().trim();
  } catch (e) {
    res = (e.stdout || Buffer.from('')).toString().trim() || 'ERR';
  }
  ok(f + ' -> ' + res, res === '200');
}
try { fs.unlinkSync('_tmp_verify.out'); } catch (e) {}
