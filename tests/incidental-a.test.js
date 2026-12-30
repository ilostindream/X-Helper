'use strict';
/* 0.1.36 顺带批 A：edge tide/switch 共享样式、annual 空态与文案、payout 历史、
 * author-card 疑似互粉 pill/fresh 配色。 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
let pass = 0, fail = 0;
function t(name, fn) {
  try { fn(); pass++; console.log('  ✓ ' + name); }
  catch (e) { fail++; console.log('  ✗ ' + name + ' → ' + (e && e.message)); }
}

t('edgeLight/switch 共享样式数值照搬且无波纹残留', () => {
  const adapter = read('src/ai-sprite-front.css');
  for (const v of ['rgb(26 122 221/.86)', 'rgb(75 169 252/.77)', '--rim-time-unit:2.5s',
    'xam-edge-tide']) {
    assert.ok(adapter.includes(v), v);
  }
  for (const f of ['src/ai-sprite-front.js', 'src/ai-sprite-front.css']) {
    const body = read(f);
    assert.ok(!body.includes('ld-waves') && !body.includes('startLoadingWaves'), f);
    assert.ok(body.includes('ld-edge'), f);
  }
});



console.log(`\n顺带批A: ${pass} 通过, ${fail} 失败`);
if (fail) process.exit(1);
