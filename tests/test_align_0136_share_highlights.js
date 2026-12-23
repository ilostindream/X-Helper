'use strict';
/* 0.1.36 分享高光对齐回归：share-highlights 照搬双跑、dataCardCopy 统一尾、
 * 高光句拼接/海报口径、诚实空态、manifest 接线、无 xguru.org/xbti。 */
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

const ours = require(path.join(root, 'src/store/share-highlights.js'));
const upstreamPath = path.join(root, '..', 'xguru-store', '0.1.36_0', 'src/store/share-highlights.js');
const upstream = fs.existsSync(upstreamPath) ? require(upstreamPath) : null;

function dailyFixture(days, fn) {
  const daily = {};
  const end = Date.parse('2026-12-20T00:00:00Z');
  for (let i = 0; i < days; i++) {
    const key = new Date(end - i * 86400000).toISOString().slice(0, 10);
    daily[key] = fn(i);
  }
  return daily;
}
const model = { trendTotal: { to: '2026-12-20', estimated: false } };
const syncedAfter = Date.parse('2026-12-21T12:00:00Z');

t('高光计算与原版同 fixture 双跑一致（增长/无增长/缺日/末日未完整/impV 回退）', () => {
  const cases = [
    { daily: dailyFixture(60, (i) => ({ imp: i < 7 ? 2000 : 1000, impV: i < 7 ? 200 : 100 })), updated: syncedAfter },
    { daily: dailyFixture(60, () => ({ imp: 1000, impV: 100 })), updated: syncedAfter },
    { daily: dailyFixture(60, (i) => (i === 3 ? { impV: 100 } : { imp: 1000, impV: 100 })), updated: syncedAfter },
    { daily: dailyFixture(60, (i) => ({ imp: i < 7 ? 99999 : i < 14 ? 2000 : 1000, impV: 100 })), updated: Date.parse('2026-12-20T12:00:00Z') },
    { daily: dailyFixture(14, (i) => ({ impV: i < 7 ? 300 : 100 })), updated: syncedAfter },
    { daily: {}, updated: syncedAfter },
    { daily: dailyFixture(6, () => ({ imp: 500, impV: 50 })), updated: syncedAfter },
  ];
  for (const c of cases) {
    const acct = { daily: c.daily, updated: { overview: c.updated } };
    const a = ours.highlight(acct, model);
    if (upstream) assert.deepStrictEqual(a, upstream.highlight(acct, model));
    if (a) {
      assert.strictEqual(ours.changeText(a, true), upstream ? upstream.changeText(a, true) : ours.changeText(a, true));
      assert.strictEqual(ours.changeText(a, false), upstream ? upstream.changeText(a, false) : ours.changeText(a, false));
    }
  }
  const grow = ours.highlight({ daily: cases[0].daily, updated: { overview: syncedAfter } }, model);
  assert.strictEqual(grow.days, 7); assert.strictEqual(grow.metric, 'imp');
  assert.strictEqual(grow.sum, 14000); assert.strictEqual(grow.delta, 7000); assert.strictEqual(grow.pct, '100%');
  assert.ok(ours.changeText(grow, true).includes('多了 7,000 次曝光'));
  const impVOnly = ours.highlight({ daily: cases[4].daily, updated: { overview: syncedAfter } }, model);
  assert.strictEqual(impVOnly.metric, 'impV');
  assert.strictEqual(ours.highlight({ daily: {}, updated: { overview: syncedAfter } }, model), null);
});

globalThis.XAM = globalThis.XAM || {};
globalThis.XAM.shareHighlights = ours;
const poster = require(path.join(root, 'src/share-poster.js'));

t('dataCardCopy 统一邀请尾（中/英）', () => {
  assert.strictEqual(poster.dataCardCopy('正文', 'Body', 'zh'),
    '正文\n\n装个 X助手（X-Helper），一键生成你的 X 数据卡片 👇\nhttps://xhelper.yoxp.com/');
  assert.strictEqual(poster.dataCardCopy('正文', 'Body', 'en'),
    'Body\n\nGet X-Helper and create your X data card in one click 👇\nhttps://xhelper.yoxp.com/');
});

t('computeHighlight 本地数据/诚实空态', () => {
  const daily = dailyFixture(14, (i) => ({ imp: i < 7 ? 2000 : 1000, impV: 100 }));
  const hl = poster.computeHighlight({ daily, trendTotalTo: '2026-12-20', overviewUpdatedAt: syncedAfter }, 'zh');
  assert.ok(hl && hl.highlight.sum === 14000 && hl.highlightSentence.includes('7,000'));
  assert.strictEqual(poster.computeHighlight({ daily: {}, trendTotalTo: '2026-12-20' }, 'zh'), null);
  assert.strictEqual(poster.computeHighlight({}, 'zh'), null);
  assert.strictEqual(poster.computeHighlight(null, 'zh'), null);
});

t('未开通模板拼高光句且去掉 trend 数字；enrolled 不拼（原版口径）', () => {
  const daily = dailyFixture(14, (i) => ({ imp: i < 7 ? 2000 : 1000, impV: 100 }));
  const hl = poster.computeHighlight({ daily, trendTotalTo: '2026-12-20', overviewUpdatedAt: syncedAfter }, 'zh');
  const data = Object.assign({ enrolled: false, trendSum: 999, progress: null }, hl);
  const tpls = poster.buildTemplates(data, 'zh');
  assert.strictEqual(tpls.length, 2);
  for (const tpl of tpls) {
    assert.ok(tpl.text.includes(hl.highlightSentence), tpl.id);
    assert.ok(tpl.text.endsWith('https://xhelper.yoxp.com/'), tpl.id);
    assert.ok(!tpl.text.includes('装个 X-Helper 试试'), tpl.id);
  }
  const enrolled = poster.buildTemplates(Object.assign({ enrolled: true, total: 100 }, hl), 'zh');
  for (const tpl of enrolled) assert.ok(!tpl.text.includes(hl.highlightSentence), tpl.id);
});

t('曝光模板统一尾 + 曝光 hero 守卫（payout 海报卡已随发薪庆祝删除）', () => {
  assert.strictEqual(poster.payoutTemplates, undefined);
  const exp = poster.exposureTemplates({ scope: '7d', heroHasValue: true, heroValue: 5000, total7d: null, verified7d: 300, items: [], itemCount: 0 }, 'zh');
  for (const tpl of exp) {
    assert.ok(tpl.text.includes('一键生成你的 X 数据卡片'), tpl.id);
    assert.ok(!tpl.text.includes('5,000'), tpl.id + ' hero 应被守卫挡住');
  }
});

t('manifest idle 包含 share-highlights 且在 share-poster 前；无 xguru.org/xbti', () => {
  const manifest = JSON.parse(read('manifest.json'));
  const bundle = manifest.content_scripts.find((c) => (c.js || []).includes('src/share-poster.js'));
  assert.ok(bundle.js.indexOf('src/store/share-highlights.js') < bundle.js.indexOf('src/share-poster.js'));
  for (const f of ['src/store/share-highlights.js', 'src/share-poster.js']) {
    assert.ok(!read(f).includes('xguru.org'), f);
    assert.ok(!/xbti/i.test(read(f)), f);
  }
  const wb = read('src/workbench.js');
  assert.ok(wb.includes('trendTotalTo') && wb.includes('overviewUpdatedAt'));
});

console.log(`\n分享高光: ${pass} 通过, ${fail} 失败`);
if (fail) process.exit(1);
