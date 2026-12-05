// SEO build: generates per-model landing pages, sitemap.xml and robots.txt
// Run: node tools/build-seo.js
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const SITE = 'https://yitianshiyan.ccwu.cc';
// Netlify serves extension-less URLs as the canonical form (pretty URLs are on),
// so every absolute reference uses /injectors/<model> without .html.
const pageUrl = m => `${SITE}/injectors/${m}`;
const COMPANY = 'Henan Zhongjin Hongsheng Trading Co., Ltd.';
const BRAND = 'Zhongjin Hongsheng';
const WA = '8619137180477';
const EMAIL = '1544283815@qq.com';

const MODELS = vm.runInNewContext(
  fs.readFileSync(path.join(ROOT, 'models.js'), 'utf8') + ';MODELS;'
);

const META_PATH = path.join(ROOT, 'data', 'models-meta.json');
const META = fs.existsSync(META_PATH) ? JSON.parse(fs.readFileSync(META_PATH, 'utf8')) : {};

const today = new Date().toISOString().slice(0, 10);

// Bosch OE style: 0445110011 -> 0 445 110 011
function spaced(m) {
  return `${m[0]} ${m.slice(1, 4)} ${m.slice(4, 7)} ${m.slice(7)}`;
}

function seriesOf(m) {
  return m.slice(0, 8);
}

// Sibling models in the same series prefix, used for internal linking
function siblings(m, limit = 6) {
  const idx = MODELS.indexOf(m);
  const same = MODELS.filter(x => x !== m && seriesOf(x) === seriesOf(m));
  const after = same.filter(x => MODELS.indexOf(x) > idx);
  const before = same.filter(x => MODELS.indexOf(x) < idx);
  let pick = [...after.slice(0, 3), ...before.slice(-3)];
  if (pick.length < limit) pick = [...pick, ...after.slice(3)];
  return pick.slice(0, limit);
}

// Nearest models outside the current series prefix — adds cross-series internal
// links so crawlers can reach every page from every other page.
function neighbours(m, limit = 4) {
  const same = MODELS.filter(x => x !== m && seriesOf(x) !== seriesOf(m));
  const idx = MODELS.indexOf(m);
  const after = same.filter(x => MODELS.indexOf(x) > idx);
  const before = same.filter(x => MODELS.indexOf(x) < idx);
  return [...after.slice(0, Math.ceil(limit / 2)), ...before.slice(-Math.floor(limit / 2))].slice(0, limit);
}

// Human-readable series label, e.g. 04451106 -> "04451106 series"
function seriesLabel(s) {
  return `${s} series`;
}

function esc(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

// FAQ items are model-aware where possible. Everything here is written to be
// truthful about how we work (no fitment claims we cannot back with a
// verified part number), so no model needs external data to render them.
function faqItems(m, apps) {
  const s = seriesOf(m);
  const oe = spaced(m);
  const appAnswer = apps.length
    ? `This reference is used on ${apps.join(', ')}. Send a photo of the engraved marking on your old injector and we confirm the fitment against your engine before quoting.`
    : `We do not publish fitment lists without checking them against a real part, because a wrong fitment means a return. Send a photo of the laser marking on your old injector and we confirm the application before quoting.`;
  return [
    {
      q: `What is the cross-reference for injector ${m}?`,
      a: `The Bosch cross-reference for ${m} is ${oe}. The same unit is often supplied by other brands under their own numbering, so the cross-reference is the safest way to match a part when your supplier uses a different reference system.`
    },
    {
      q: `Which vehicles does ${m} fit?`,
      a: appAnswer
    },
    {
      q: `How do I confirm ${m} is the right injector for my engine?`,
      a: `Read the number engraved on the body or on the old injector and send us a clear photo of it. We compare that marking with the ${s} family and with the engine you tell us, then confirm in writing before you pay. No guessing, no part that arrives and does not fit.`
    },
    {
      q: `Are your injectors new or used?`,
      a: `New. Every unit we ship is brand new and unused. We inspect the outer finish of each injector before packing and confirm the model and quantity against your order list before dispatch.`
    },
    {
      q: `How is the injector packed for shipping?`,
      a: `Neutral packing — plain boxes and bags with no third-party branding, so there is no trademark issue at your end and no clearance problem on import. Parts are packed securely for international transit so they arrive in good condition.`
    },
    {
      q: `How long does a quotation take?`,
      a: `Quotation within 24 hours once we have the part number or the photo of your old unit. You receive pricing and shipping options for your quantity, and we accept mixed models in one order.`
    },
    {
      q: `Can I order several part numbers together?`,
      a: `Yes. Mixed models in a single order are accepted, which is useful when you are topping up a workshop stock across several references. Send us the list with quantities and we will price the whole list in one quotation.`
    },
    {
      q: `What if my part number is not listed on this site?`,
      a: `The site lists the references we stock most often, but we supply more than are shown online. Email ${EMAIL} or send us the number on WhatsApp and we will check availability and quote it.`
    }
  ];
}

function page(m) {
  const meta = META[m] || {};
  const apps = Array.isArray(meta.apps) ? meta.apps.filter(Boolean) : [];
  const notes = meta.note ? String(meta.note) : '';
  const verified = meta.verified === true;
  const sib = siblings(m);
  const near = neighbours(m);
  const faq = faqItems(m, apps);
  const s = seriesOf(m);
  const oe = spaced(m);

  const title = `${m} Common Rail Injector | ${BRAND}`;
  const desc = apps.length
    ? `${m} diesel common rail injector, cross-reference ${spaced(m)} — fits ${apps.slice(0, 3).join(', ')}. Real photo of the exact unit, neutral packing, worldwide shipping.`
    : `${m} diesel common rail injector, cross-reference ${spaced(m)}. Real photo of the exact unit, neutral packing, quotation within 24 hours.`;

  const appRows = apps.length
    ? apps.map(a => `<tr><td>Application</td><td>${esc(a)}</td></tr>`).join('')
    : `<tr><td>Application</td><td class="muted">Send a photo of the old unit's laser marking — we verify the application before quoting.</td></tr>`;

  const faqHtml = faq.map(f => `
      <div class="faq">
        <h3>${esc(f.q)}</h3>
        <p>${esc(f.a)}</p>
      </div>`).join('\n');

  // BreadcrumbList + FAQPage + Product in one graph
  const jsonldGraph = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Product',
        '@id': `${pageUrl(m)}#product`,
        name: `Diesel Common Rail Injector ${m}`,
        sku: m,
        mpn: m,
        alternateName: oe,
        image: [`${SITE}/images_jpg/${m}.jpg`],
        description: desc,
        category: 'Diesel common rail fuel injector',
        brand: { '@type': 'Brand', name: BRAND },
        additionalProperty: [
          { '@type': 'PropertyValue', name: 'Cross-reference', value: oe },
          { '@type': 'PropertyValue', name: 'Fuel system', value: 'Common rail (diesel)' },
          { '@type': 'PropertyValue', name: 'Series', value: `${s} family` },
          { '@type': 'PropertyValue', name: 'Condition', value: 'New' },
          { '@type': 'PropertyValue', name: 'Packing', value: 'Neutral packing, no third-party branding' }
        ],
        offers: {
          '@type': 'Offer',
          url: pageUrl(m),
          availability: 'https://schema.org/InStock',
          itemCondition: 'https://schema.org/NewCondition',
          priceCurrency: 'USD',
          priceSpecification: { '@type': 'PriceSpecification', valueAddedTaxIncluded: false },
          seller: { '@type': 'Organization', name: COMPANY, url: SITE }
        }
      },
      {
        '@type': 'BreadcrumbList',
        '@id': `${pageUrl(m)}#breadcrumb`,
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Home', item: `${SITE}/` },
          { '@type': 'ListItem', position: 2, name: 'Catalogue', item: `${SITE}/#catalog` },
          { '@type': 'ListItem', position: 3, name: `${s} series`, item: `${SITE}/#series` },
          { '@type': 'ListItem', position: 4, name: m, item: pageUrl(m) }
        ]
      },
      {
        '@type': 'FAQPage',
        '@id': `${pageUrl(m)}#faq`,
        mainEntity: faq.map(f => ({
          '@type': 'Question',
          name: f.q,
          acceptedAnswer: { '@type': 'Answer', text: f.a }
        }))
      }
    ]
  };
  const jsonld = JSON.stringify(jsonldGraph, null, 1);

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${pageUrl(m)}">
<meta name="robots" content="index,follow">
<meta property="og:type" content="product">
<meta property="og:site_name" content="${esc(BRAND)}">
<meta property="og:locale" content="en_US">
<meta property="og:title" content="${esc(m)} Common Rail Injector — cross-ref ${spaced(m)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${pageUrl(m)}">
<meta property="og:image" content="${SITE}/images_jpg/${m}.jpg">
<meta property="og:image:width" content="1080">
<meta property="og:image:height" content="1080">
<meta property="og:image:alt" content="Diesel common rail injector ${m}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(m)} Common Rail Injector">
<meta name="twitter:description" content="${esc(desc)}">
<meta name="twitter:image" content="${SITE}/images_jpg/${m}.jpg">
<link rel="icon" href="../favicon.ico" sizes="any">
<link rel="icon" type="image/png" sizes="32x32" href="../assets/favicon-32.png">
<link rel="apple-touch-icon" sizes="180x180" href="../assets/favicon-180.png">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@500;600;700;800&family=IBM+Plex+Mono:wght@400;500;600&family=IBM+Plex+Sans:wght@400;500;600&display=swap" rel="stylesheet">
<script type="application/ld+json">${jsonld}</script>
<style>
:root{--ink:#15191C;--panel:#22282D;--paper:#ECEFEC;--signal:#FF5A1F;--steel:#98A1A6;--line:#2E3539}
*{box-sizing:border-box;margin:0;padding:0}
body{background:var(--ink);color:var(--paper);font-family:"IBM Plex Sans",-apple-system,"Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif;line-height:1.6;-webkit-font-smoothing:antialiased}
a{color:inherit;text-decoration:none}
.wrap{max-width:1080px;margin:0 auto;padding:0 24px}
header{border-bottom:1px solid var(--line);padding:18px 0}
.bar{display:flex;align-items:center;justify-content:space-between;gap:16px;flex-wrap:wrap}
.brand{font-family:"Barlow Condensed",Impact,sans-serif;font-size:1.05rem;letter-spacing:.14em;text-transform:uppercase;font-weight:600}
.brand b{color:var(--signal);margin:0 6px;font-weight:400}
.brand small{display:block;font-size:.58rem;letter-spacing:.22em;color:var(--steel);font-family:"IBM Plex Mono",monospace;font-weight:400;margin-top:2px}
.nav{display:flex;gap:18px;font-family:"IBM Plex Mono",monospace;font-size:.7rem;letter-spacing:.12em;text-transform:uppercase;color:var(--steel)}
.nav a:hover{color:var(--signal)}
.crumb{font-family:"IBM Plex Mono",monospace;font-size:.66rem;letter-spacing:.1em;text-transform:uppercase;color:var(--steel);padding:26px 0 0}
.crumb a:hover{color:var(--signal)}
.hero{display:grid;grid-template-columns:1.05fr 1fr;gap:44px;padding:28px 0 52px;align-items:start}
.shot{background:var(--panel);border:1px solid var(--line);border-radius:3px;padding:18px;position:relative}
.shot img{width:100%;height:auto;display:block;border-radius:2px}
.shot .tag{position:absolute;top:12px;left:12px;font-family:"IBM Plex Mono",monospace;font-size:.6rem;letter-spacing:.16em;background:var(--signal);color:#15191C;padding:3px 8px;font-weight:700}
.eyebrow{font-family:"IBM Plex Mono",monospace;font-size:.66rem;letter-spacing:.2em;text-transform:uppercase;color:var(--signal);margin-bottom:14px}
h1{font-family:"Barlow Condensed",Impact,sans-serif;font-size:3.2rem;line-height:.95;letter-spacing:.01em;font-weight:600;margin-bottom:8px}
.oe{font-family:"IBM Plex Mono",monospace;font-size:.86rem;color:var(--steel);margin-bottom:22px;letter-spacing:.06em}
.spec{width:100%;border-collapse:collapse;margin-bottom:26px;font-size:.87rem}
.spec td{padding:9px 0;border-bottom:1px solid var(--line);vertical-align:top}
.spec td:first-child{color:var(--steel);font-family:"IBM Plex Mono",monospace;font-size:.68rem;letter-spacing:.1em;text-transform:uppercase;width:38%;padding-right:14px}
.spec .muted{color:var(--steel);font-size:.82rem}
.cta{display:flex;gap:10px;flex-wrap:wrap;margin-bottom:16px}
.btn{display:inline-flex;align-items:center;justify-content:center;padding:13px 22px;font-family:"IBM Plex Mono",monospace;font-size:.72rem;letter-spacing:.12em;text-transform:uppercase;border:1px solid var(--signal);background:var(--signal);color:#15191C;font-weight:700;border-radius:2px}
.btn.ghost{background:transparent;color:var(--paper);border-color:#3A4247}
.btn:hover{opacity:.86}
.note{font-family:"IBM Plex Mono",monospace;font-size:.66rem;color:var(--steel);line-height:1.7}
section{border-top:1px solid var(--line);padding:40px 0}
h2{font-family:"Barlow Condensed",Impact,sans-serif;font-size:1.5rem;letter-spacing:.04em;text-transform:uppercase;font-weight:600;margin-bottom:18px}
.related{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:12px}
.rcard{border:1px solid var(--line);border-radius:3px;padding:10px;background:var(--panel);transition:border-color .18s}
.rcard:hover{border-color:var(--signal)}
.rcard img{width:100%;height:auto;display:block;margin-bottom:8px;border-radius:2px}
.rcard span{font-family:"IBM Plex Mono",monospace;font-size:.68rem;letter-spacing:.06em;color:var(--paper)}
.intro p{font-size:.92rem;color:#C6CDCA;max-width:74ch;margin-bottom:12px}
.intro strong{color:var(--paper)}
.steps{list-style:none;display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:14px;counter-reset:st}
.steps li{border:1px solid var(--line);border-radius:3px;padding:16px 16px 16px 18px;background:var(--panel);counter-increment:st;position:relative}
.steps li::before{content:counter(st);position:absolute;top:14px;right:14px;font-family:"IBM Plex Mono",monospace;font-size:1.5rem;color:var(--signal);opacity:.4;line-height:1}
.steps strong{display:block;font-size:.86rem;margin-bottom:6px;color:var(--paper)}
.steps span{display:block;font-size:.8rem;color:var(--steel);line-height:1.55}
.faqs{display:grid;gap:14px}
.faq{border:1px solid var(--line);border-left:2px solid var(--signal);border-radius:3px;padding:14px 16px;background:var(--panel)}
.faq h3{font-size:.92rem;color:var(--paper);margin-bottom:7px;font-weight:600}
.faq p{font-size:.85rem;color:#AEB7B3;line-height:1.65}
h2.mt{margin-top:32px}
footer{border-top:1px solid var(--line);padding:30px 0 100px;font-family:"IBM Plex Mono",monospace;font-size:.66rem;color:var(--steel);line-height:1.9}
footer a:hover{color:var(--signal)}
.fab{position:fixed;right:18px;bottom:18px;z-index:160;display:inline-flex;align-items:center;gap:9px;background:var(--signal);color:#15191C;padding:12px 16px;font-family:"IBM Plex Mono",monospace;font-size:.68rem;letter-spacing:.1em;text-transform:uppercase;font-weight:700;box-shadow:0 8px 26px rgba(0,0,0,.35);transition:transform .16s,background .16s}
.fab:hover{background:#ff7440;color:#15191C;transform:translateY(-2px)}
.fab svg{flex:none;width:18px;height:18px;fill:currentColor}
:focus-visible{outline:2px solid var(--signal);outline-offset:3px}
@media(prefers-reduced-motion:reduce){*{animation:none!important;transition:none!important}}
@media(max-width:820px){.hero{grid-template-columns:1fr;gap:28px}h1{font-size:2.4rem}}
</style>
</head>
<body>
<header><div class="wrap bar">
  <a class="brand" href="../index.html">Zhongjin Hongsheng<b>/</b>AUTO PARTS<small>FUEL INJECTION SYSTEMS</small></a>
  <nav class="nav">
    <a href="../index.html#catalog">Catalogue</a>
    <a href="../index.html#inspection">Inspection</a>
    <a href="../index.html#inquiry">Contact</a>
    <a href="https://wa.me/${WA}" target="_blank" rel="noopener">WhatsApp</a>
  </nav>
</div></header>

<main class="wrap">
  <div class="crumb"><a href="../index.html">Home</a> / <a href="../index.html#catalog">Catalogue</a> / <a href="../index.html#series">${s} series</a> / ${m}</div>

  <div class="hero">
    <div class="shot"><span class="tag">REF ${s}</span><img src="../images_jpg/${m}.jpg" srcset="../images_thumb/${m}.jpg 300w, ../images_mid/${m}.jpg 600w, ../images_jpg/${m}.jpg 1080w" sizes="(max-width:820px) 92vw, 480px" alt="Diesel common rail injector ${m} — the exact unit we stock" width="1080" height="1080" loading="eager" fetchpriority="high"></div>
    <div>
      <div class="eyebrow">Common rail · diesel injector</div>
      <h1>${m}</h1>
      <div class="oe">Cross-reference &nbsp;${oe}</div>
      <table class="spec">
        <tr><td>Part number</td><td><strong>${m}</strong></td></tr>
        <tr><td>Cross-reference</td><td>${oe}</td></tr>
        <tr><td>System</td><td>Common rail (diesel)</td></tr>
        <tr><td>Series</td><td>${s} family</td></tr>
        <tr><td>Condition</td><td>New</td></tr>
        <tr><td>Packing</td><td>Neutral packing (no third-party branding)</td></tr>
        ${appRows}
      </table>
      <div class="cta">
        <a class="btn" href="../index.html?model=${m}#inquiry">Request quotation</a>
        <a class="btn ghost" href="https://wa.me/${WA}?text=${encodeURIComponent('Hello, please quote this injector:\n' + m + '\nQuantity:')}" target="_blank" rel="noopener">WhatsApp</a>
      </div>
      <p class="note">Photo shows the exact unit we stock — not a stock image.<br>More series available than listed online. Email ${EMAIL} if your number is not shown.</p>
    </div>
  </div>

  <section class="intro">
    <h2>About ${m}</h2>
    <p>${m} is a diesel common rail injector from the ${s} family, supplied by ${esc(COMPANY)} in Henan, China. The Bosch cross-reference for this unit is <strong>${oe}</strong>. The photograph above is of the actual injector we ship, so what you receive is what you saw.</p>
    <p>We are a trading company supplying diesel fuel injection parts — common rail injectors, nozzles and related components — to distributors, workshops and importers across Africa, South America and other markets. Every unit is checked before it leaves: the engraved marking is verified against your order, the outer finish is inspected, the parts are packed securely for international transit, and the model and quantity are confirmed against your list before dispatch.</p>
    <p>${apps.length
      ? `This reference is used on ${apps.join(', ')}. `
      : `We do not publish a fitment list for ${m} without checking it against a real part, because a wrong fitment ends as a return and a return costs both of us. `}Send a photo of the laser marking on your old injector and we confirm the application against your engine before quoting. Mixed models in one order are accepted, and quotation is issued within 24 hours of receiving the part number or the photo.</p>
  </section>

  ${notes ? `<section><h2>Notes</h2><p style="font-size:.92rem;color:#C6CDCA">${esc(notes)}</p></section>` : ''}

  <section>
    <h2>Ordering ${m} — four steps</h2>
    <ol class="steps">
      <li><strong>Send the part number or a photo</strong><span>Either the reference itself or a clear photo of the marking on your old injector.</span></li>
      <li><strong>We verify the reference</strong><span>We check the marking and the application with you, and confirm availability in writing.</span></li>
      <li><strong>Pricing and shipping</strong><span>You get the unit price for your quantity, plus shipping options and packing details.</span></li>
      <li><strong>Delivery</strong><span>After your confirmation, we dispatch to your country with the neutral packing described above.</span></li>
    </ol>
  </section>

  <section>
    <h2>Frequently asked about ${m}</h2>
    <div class="faqs">${faqHtml}
    </div>
  </section>

  <section>
    <h2>Other references in the ${s} series</h2>
    <div class="related">
      ${sib.map(x => `<a class="rcard" href="${x}.html"><img src="../images_thumb/${x}.jpg" alt="Common rail injector ${x}" loading="lazy" width="300" height="300"><span>${x}</span></a>`).join('\n      ')}
    </div>
    <h2 class="mt">Other part numbers we supply</h2>
    <div class="related">
      ${near.map(x => `<a class="rcard" href="${x}.html"><img src="../images_thumb/${x}.jpg" alt="Common rail injector ${x}" loading="lazy" width="300" height="300"><span>${x}</span></a>`).join('\n      ')}
    </div>
  </section>

  <section>
    <h2>Before you order</h2>
    <p style="font-size:.92rem;color:#C6CDCA;max-width:70ch">Send a photo of the laser marking on your old injector. We confirm the reference against your engine before quoting, so you do not receive a part that does not fit. Mixed models in one order are accepted. Quotation within 24 hours.</p>
  </section>
</main>

<footer><div class="wrap">
  ${esc(COMPANY)} · Henan, China<br>
  WhatsApp +86 191 3718 0477 · Email <a href="mailto:${EMAIL}">${EMAIL}</a><br>
  <a href="../index.html">← Back to catalogue</a>
</div></footer>

<a class="fab" href="https://wa.me/${WA}?text=${encodeURIComponent('Hello, I would like to enquire about common rail injectors. Please send your catalogue and prices.')}" target="_blank" rel="noopener" aria-label="Chat with us on WhatsApp">
  <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2 22l5.25-1.38a9.9 9.9 0 0 0 4.79 1.22h.01c5.46 0 9.91-4.45 9.91-9.91 0-2.65-1.03-5.14-2.9-7.01A9.82 9.82 0 0 0 12.04 2Zm0 18.15a8.2 8.2 0 0 1-4.19-1.15l-.3-.18-3.12.82.83-3.04-.2-.31a8.16 8.16 0 0 1-1.26-4.38c0-4.54 3.7-8.24 8.25-8.24 2.2 0 4.27.86 5.83 2.42a8.18 8.18 0 0 1 2.41 5.83c0 4.54-3.7 8.23-8.25 8.23Zm4.52-6.16c-.25-.13-1.47-.72-1.69-.81-.23-.08-.39-.13-.56.13-.16.25-.64.81-.79.97-.14.17-.29.19-.54.06-.25-.13-1.05-.39-2-1.23-.74-.66-1.24-1.47-1.38-1.72-.15-.25-.02-.38.11-.51.11-.11.25-.29.37-.43.13-.15.17-.25.25-.42.08-.17.04-.31-.02-.44-.06-.13-.56-1.34-.76-1.84-.2-.48-.4-.42-.56-.43h-.48c-.17 0-.44.06-.67.31-.23.25-.88.86-.88 2.1s.9 2.43 1.03 2.6c.13.17 1.77 2.7 4.29 3.79.6.26 1.07.41 1.43.53.6.19 1.15.16 1.58.1.48-.07 1.47-.6 1.68-1.18.21-.58.21-1.07.15-1.18-.06-.11-.23-.17-.48-.3Z"/></svg>
  WhatsApp
</a>
</body>
</html>
`;
}

// --- write pages ---
let n = 0;
for (const m of MODELS) {
  fs.writeFileSync(path.join(ROOT, 'injectors', `${m}.html`), page(m), 'utf8');
  n++;
}

// --- sitemap ---
// Image entries are included per model page: product photos are how buyers
// search for parts, and image search is a real traffic source for this trade.
const urls = [
  { loc: `${SITE}/`, pr: '1.0', cf: 'daily', images: [] },
  ...MODELS.map(m => ({
    loc: pageUrl(m),
    pr: '0.8',
    cf: 'monthly',
    images: [{
      loc: `${SITE}/images_jpg/${m}.jpg`,
      title: `${m} diesel common rail injector`,
      caption: `Common rail injector ${m}, cross-reference ${spaced(m)} — the exact unit supplied by ${BRAND}`
    }]
  }))
];const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">
${urls.map(u => `  <url>
    <loc>${u.loc}</loc>
    <lastmod>${today}</lastmod>
    <changefreq>${u.cf}</changefreq>
    <priority>${u.pr}</priority>${u.images.length ? '\n' + u.images.map(im => `    <image:image>
      <image:loc>${im.loc}</image:loc>
      <image:title>${im.title.replace(/&/g, '&amp;')}</image:title>
      <image:caption>${im.caption.replace(/&/g, '&amp;')}</image:caption>
    </image:image>`).join('\n') : ''}
  </url>`).join('\n')}
</urlset>
`;
fs.writeFileSync(path.join(ROOT, 'sitemap.xml'), sitemap, 'utf8');

// --- robots ---
fs.writeFileSync(path.join(ROOT, 'robots.txt'), `User-agent: *
Allow: /
Disallow: /thanks
Disallow: /thanks.html

Sitemap: ${SITE}/sitemap.xml
`, 'utf8');

console.log(`pages written: ${n}`);
console.log(`sitemap urls: ${urls.length}`);
console.log(`models with verified apps: ${MODELS.filter(m => (META[m] || {}).verified).length}`);
