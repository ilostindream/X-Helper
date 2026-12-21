'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
let pass = 0, fail = 0;
function ok(cond, name) { if (cond) pass++; else { fail++; console.log('FAIL', name); } }
const lic = fs.readFileSync(path.join(ROOT, 'src/license-core.js'), 'utf8');
ok(lic.includes("'monthly','quarterly','annual','lifetime'"), 'license kinds include monthly/quarterly');
ok(lic.includes('月付 ¥18/$3.9 · 季付 ¥45/$9.9 · 年付 ¥128/$29'), 'license pricing text');
const opts = fs.readFileSync(path.join(ROOT, 'src/options.html'), 'utf8');
ok(opts.includes('月付 ¥18 / $3.9，季付 ¥45 / $9.9，年付 ¥128 / $29'), 'options pricing text');
for (const f of ['src/license-core.js', 'src/options.html', 'src/monetization-config.js', 'src/i18n-core.js']) {
  const s = f === 'src/i18n-core.js' ? require('./helpers/i18n.js').virtualSource() : fs.readFileSync(path.join(ROOT, f), 'utf8');
  ok(!s.includes('¥88') && !s.includes('¥288'), f + ' no old prices');
}
const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'manifest.json'), 'utf8'));
ok(typeof manifest.version === 'string' && /^\d+\.\d+\.\d+$/.test(manifest.version), 'version matches manifest');
const content = fs.readFileSync(path.join(ROOT, 'src/content.js'), 'utf8');
ok(content.includes('function replaceEditorText'), 'latest editor functionality retained');
const review = fs.readFileSync(path.join(ROOT, 'src/reply-review.js'), 'utf8');
ok(review.includes('R.canPeek'), 'latest patrol functionality retained');
console.log(`v1.9.155 pricing tiers: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
