const fs=require('fs');
const h=fs.readFileSync('index.html','utf8');
console.log('html lang:', (h.match(/<html lang="([^"]*)"/)||[])[1]);
console.log('lang buttons:', (h.match(/data-lang="([a-z]{2})"/g)||[]).join(','));
const focusRules=(h.match(/:focus[^{]*{/g)||[]);
console.log('focus rules:', focusRules.length);
const outlineNone=/outline:/s*none/.test(h);
console.log('outline:none present:', outlineNone);
console.log('focus-visible present:', /focus-visible/.test(h));
// buttons without accessible name
const btns=[...h.matchAll(/<button[^>]*>([\s\S]*?)<\/button>/g)].map(m=>m[1].replace(/<[^>]*>/g,'').trim());
console.log('buttons without text:', btns.filter(b=>!b).length, 'of', btns.length);
