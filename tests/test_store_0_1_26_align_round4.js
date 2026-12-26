/* 商店版 0.1.26 深度对比第四轮：五区遗漏修复。
 * 出处：post-reply-all/index.js:141、net-tap.js:888、view.js:3818/4136/2155/2158/4474、
 * styles.js:2437/2565/1649/1294、pro/analysis/styles.js:4、exposure-advice.js:165、
 * store.js:14/412、reply-guard、copilot peek、estimate trend7、benchmarks、ai-brain。 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const read = (p) => fs.readFileSync(p, 'utf8');
let pass = 0, fail = 0;
const ok = (name, fn) => { try { fn(); pass++; console.log('  ✓ ' + name); } catch (e) { fail++; console.log('  ✗ ' + name + ' — ' + e.message); } };

ok('E29 一键条：标准路径 $ 锚，/i/web 靠 focal 作者判定', () => {
  const rr = read('src/reply-review.js');
  assert.ok(rr.includes("status\\/(\\d{1,25})\\/?$/i"));
  assert.ok(rr.includes('article a[href*="/status/'));
});
ok('D1 __xamFindGqlOp 已导出', () => {
  assert.ok(read('src/earnings-tap.js').includes('window.__xamFindGqlOp'));
});
ok('D2/D3/D10 popup 默认 1000/10000、RF on:false、吞吐 ms', () => {
  const pop = read('src/popup.js');
  assert.ok(pop.includes('XAM.settings.DEFAULTS')); // round8 默认值改读 settings.DEFAULTS，数值由 settings 侧锁定
  const set = read('src/settings.js');
  assert.ok(set.includes('heatRise: 1000') && set.includes('heatHot: 10000'));
  assert.ok(read('src/options.js').includes('60000 / Math.max(s.autoGap, 2000)'));
});
ok('D4/D5 错误文案走 errorText、xhelper 域 host 权限', () => {
  assert.ok(read('src/background.js').includes('BRAIN().errorText(cls'));
  assert.ok(JSON.parse(read('manifest.json')).host_permissions.includes('https://xhelper.pages.dev/*'));
});
ok('E8/E11/E22 徽章 9、engRate 兜底、柱高最小 2%', () => {
  const C = require('../src/workbench-core.js');
  assert.strictEqual(C.tabBadge(12, false), '9');
  const wb = read('src/workbench.js');
  assert.ok(wb.includes('Number(x.engRate||0)'));
  assert.ok(wb.includes('Math.max(2, Math.round(amt / max * 100))'));
});
ok('E1/E28 路由隐藏清浮层、更新挂件避弹窗', () => {
  const wb = read('src/workbench.js');
  assert.ok(wb.includes('hideTip(); } catch (e) {} try { hideSpotlight()'));
  assert.ok(wb.includes('metricQueue = []; closeMetric()'));
  assert.ok(wb.includes('analysisOpen || patrolOpen || expPortal'));
});
ok('C1/C2 analytics 深链路由触发+暗色参考面板', () => {
  const wb = read('src/workbench.js');
  assert.ok(wb.includes('showPeriodReference(); } catch (e) {} // 原版 main.js:3630'));
  assert.ok(wb.includes('--xam-pr-bg:#16181c'));
});
ok('B1/B4 曝光建议失败冷却+from/lang/48h 校验+covered 传入', () => {
  const C = require('../src/workbench-core.js');
  const now = Date.now();
  const entry = { revision: 2, at: now - 3600e3, signature: 's', from: '2026-12-01', lang: 'zh', cards: [], failedAt: now - 60e3 };
  assert.strictEqual(C.exposureAdviceDue(entry, 's2', now, { from: '2026-12-01', lang: 'zh' }), false, '失败冷却内不重烧');
  assert.strictEqual(C.exposureAdviceDue(entry, 's', now, { from: '2026-12-15', lang: 'zh' }), true, '周期变刷新');
  assert.strictEqual(C.exposureAdviceDue(entry, 's', now, { from: '2026-12-01', lang: 'en' }), true, '语言变刷新');
  assert.strictEqual(C.exposureAdviceDue({ revision: 2, at: now - 49 * 3600e3, signature: 's' }, 's', now, {}), true, '48h 上限');
  const wb = read('src/workbench.js');
  assert.ok(wb.includes('failedAt: Date.now()'));
  assert.ok(wb.includes('exposureAdviceSample(posts'));
});
ok('B5/B28 OCR 按日期合并、daily 400 天', () => {
  const ui = read('src/earnings-ui.js');
  assert.ok(ui.includes('byDate.set(String(p.date), p)'));
  assert.ok(ui.includes("meta.status === 'unknown'"));
  assert.ok(ui.includes('400 * 86400000'));
});
ok('B15/B18 巡检转帖过滤、peek reply/rt 过滤', () => {
  assert.ok(read('src/reply-review-core.js').includes('if (c.isRetweet) continue; // 原版 reply-guard'));
  assert.ok(read('src/workbench-core.js').includes('!x.isReply && !x.isRetweet'));
});
ok('B21 trend7 本周完整才对比', () => {
  assert.ok(read('src/earnings-core.js').includes('cur.covered === 7 && prev.covered === 7'));
});
ok('B13 benchmarks 译文保留+600 截断', () => {
  assert.ok(read('src/benchmarks-core.js').includes("translatedText: clipChars(String((hasNewTrans ? t.translatedText : (prev && prev.translatedText)) || ''), 600)")); // 第十三轮 B 区 hasNewTrans 门控
});
ok('B30 Grok 空成功 invalid_response、有增量生成中断', () => {
  const ab = read('src/ai-brain-core.js');
  assert.ok(ab.includes("code: 'invalid_response'"));
  assert.ok(ab.includes('Grok 生成中断，请重试'));
});
ok('A1/A3/A4/A5/A7 CSS 数值群', () => {
  const css = read('src/workbench.css');
  assert.ok(css.includes('width:min(456px,calc(100vw - 24px))'));
  assert.ok(css.includes('--an-border:#d5dfe6'));
  assert.ok(css.includes('.xwb-list{display:flex;flex-direction:column;gap:2px;margin-top:4px}'));
  assert.ok(css.includes('grid-template-rows:repeat(2,1fr);grid-auto-flow:column'));
  assert.ok(css.includes('.celeb-btn{flex:0 0 auto;min-width:176px;height:38px'));
  assert.ok(!css.includes('#9ca3af') && !css.includes('#333639'));
});
ok('A13 xguruSpin keyframes 补齐', () => {
  assert.ok(read('src/reply-review.css').includes('@keyframes xguruSpin'));
});
ok('E6/E12/E21 流速富卡、对标原帖链接、累计收益悬浮', () => {
  const wb = read('src/workbench.js');
  assert.ok(wb.includes('data-xwb-tip="velocity" tabindex="0"'));
  assert.ok(wb.includes('const metricKey = bmSort ==='));
  assert.ok(wb.includes('data-xwb-tip="total-earn"'));
});

console.log('align round4: ' + pass + ' pass, ' + fail + ' fail');
process.exit(fail ? 1 : 0);
