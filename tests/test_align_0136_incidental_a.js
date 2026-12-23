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
  const adapter = read('src/store-adapter.js');
  for (const v of ['rgb(26 122 221/.86)', 'rgb(75 169 252/.77)', '--rim-time-unit:2.5s',
    'width: 42px; height: 24px', 'background: #008f5d', 'translateX(18px)']) {
    assert.ok(adapter.includes(v), v);
  }
  for (const f of ['src/share-poster.js', 'src/share-poster.css', 'src/ai-sprite-front.js' , 'src/ai-sprite-front.css']) {
    const body = read(f);
    assert.ok(!body.includes('ld-waves') && !body.includes('startLoadingWaves'), f);
    assert.ok(body.includes('ld-edge'), f);
  }
});

t('payout 历史自定义期段/空态/焦点陷阱', () => {
  const body = read('src/payout-history.js');
  for (const v of ['data-count="custom"', 'pc-history-range', '暂无可对照的发放记录',
    'pc-history-backdrop', "ev.key !== 'Tab'", '起始期', 'pc-history-difference']) {
    assert.ok(body.includes(v), v);
  }
  assert.ok(!body.includes('pc-history-chart'), '偏差图已移除（原版同）');
});

t('author-card 疑似互粉 pill/fresh 配色/已互关', () => {
  const card = read('src/author-card.js');
  for (const v of ['--xgac-fresh-fg: #376d50', '--xgac-fresh-fg: #78a58b',
    '.xgac-pill.suspect', 'followBackLabel(profile.following, profile.followers, lang)',
    'margin: 2px 0 5px']) assert.ok(card.includes(v), v);
  assert.ok(!card.includes('authorTopic'), '作者话题不跟');
  const fmt = require(path.join(root, 'src/author-card-format.js'));
  assert.strictEqual(fmt.followBackLabel(2000, 1500, 'zh'), '疑似互粉号');
  assert.strictEqual(fmt.followBackLabel(900, 1500, 'zh'), '');
  assert.strictEqual(fmt.formatRelation({ isFollowing: true, followedBy: true }, 'zh').label, '已互关');
});

console.log(`\n顺带批A: ${pass} 通过, ${fail} 失败`);
if (fail) process.exit(1);
