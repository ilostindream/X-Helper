'use strict';
/* 0.1.30 第二轮整合锁定（2026-12-20）：宿主接线（readPost/metadata/
 * targets timeEl+url/spiritPause 跨刷新回填）+ C 区待整合收口
 * （子域 sender、post-tracking action 白名单、legacy 键清理、ja lang
 * 对齐 UI 中文回退、card-tab 孤儿清扫、文章封面 pbs 门、copilot
 * 账号封顶 20）。 */
const fs = require('fs'), path = require('path'), assert = require('assert');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };

const content = read('src/content.js');
ok(/readPost: async \(id, owner\)/.test(content), 'readPost id/owner 签名');
ok(content.includes('observedCounts'), 'readPost/metadata observedCounts');
ok(!content.includes('metadata: () => null'), 'metadata 不再恒 null');
ok(content.includes("art.querySelector('time')") && content.includes('timeEl'), 'targets 带 timeEl');
ok(/url: tid \? location\.origin/.test(content), 'linkInfo.url 供给');
ok(content.includes('loadSpiritPauseFor(state.self)') && content.includes('loadSpiritPauseFor(h)'),
  'spiritPause 账号确认后回填');

for (const f of ['src/store/xbti/background.js', 'src/pro/post-tracking/background.js',
                 'src/store/payout-feedback/background.js']) {
  const s = read(f);
  ok(s.includes('(?:[a-z0-9-]+\\.)?(?:x|twitter)'), f + ' 子域 sender 放行');
  ok(!s.includes("lang:msg.lang==='zh'?'zh':'en'"), f + ' ja lang 不再误送 en');
}
const pt = read('src/pro/post-tracking/background.js');
ok(pt.includes("['list','get','next','sample','save','stop'].includes(input.action)"),
  'post-tracking action 白名单');
ok(pt.includes('await local.remove(legacy)'), 'legacy 键迁移后清理');

const actions = read('src/store/notification-people/actions.js');
ok(actions.includes('sweepCardTabKeys') && (actions.match(/sweepCardTabKeys\(storage\)/g) || []).length >= 3,
  'card-tab open/claim 双清扫');
const parent = read('src/store/notification-parent/index.js');
ok((parent.match(/pbs\\\.twimg\\\.com/g) || []).length >= 2, '文章封面 pbs 门同 renderTile');
const adapter = read('src/store-adapter.js');
ok(adapter.includes('keys.length - 20'), 'copilot 账号封顶 20');
ok(read('manifest.json').includes('"version": "1.9.280"'), '定版升版');
console.log('test_align_0130_round2_d: ' + n + ' assertions passed');
