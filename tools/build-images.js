// Generates the thumbnail and mid-size image sets from the full product
// photos. Related-part cards and catalogue cards load these instead of the
// 1080px originals, which cuts page weight by roughly 85%.
//
// Run: node tools/build-images.js
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const SRC = path.join(ROOT, 'images_jpg');
const OUTS = [
  { dir: 'images_thumb', size: 300, quality: 76 },
  { dir: 'images_mid', size: 600, quality: 80 }
];

const py = process.env.PYTHON || 'python';
const script = `
import os, sys
from PIL import Image
src, outdir, size, quality = sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4])
os.makedirs(outdir, exist_ok=True)
files = sorted(f for f in os.listdir(src) if f.lower().endswith('.jpg'))
n = 0
for f in files:
    base = os.path.splitext(f)[0]
    im = Image.open(os.path.join(src, f)).convert('RGB')
    im.resize((size, size), Image.LANCZOS).save(
        os.path.join(outdir, base + '.jpg'), 'JPEG',
        quality=quality, optimize=True, progressive=True)
    n += 1
print(n)
`;

for (const o of OUTS) {
  const outDir = path.join(ROOT, o.dir);
  const scriptFile = path.join(ROOT, 'tools', '_resize_tmp.py');
  fs.writeFileSync(scriptFile, script, 'utf8');
  try {
    const out = execFileSync(py, [scriptFile, SRC, outDir, String(o.size), String(o.quality)], { encoding: 'utf8' });
    console.log(`${o.dir}: ${out.trim()} files at ${o.size}px q${o.quality}`);
  } finally {
    try { fs.unlinkSync(scriptFile); } catch (e) {}
  }
}

// Report the size saving so the benefit stays visible.
function dirSize(dir) {
  let total = 0;
  for (const f of fs.readdirSync(dir)) {
    const st = fs.statSync(path.join(dir, f));
    if (st.isFile()) total += st.size;
  }
  return total;
}
const full = dirSize(SRC);
const th = dirSize(path.join(ROOT, 'images_thumb'));
const md = dirSize(path.join(ROOT, 'images_mid'));
console.log(`originals ${(full / 1048576).toFixed(1)}MB | thumbs ${(th / 1024).toFixed(0)}KB | mid ${(md / 1048576).toFixed(1)}MB`);
