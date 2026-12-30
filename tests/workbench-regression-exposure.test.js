/* 商店版 0.1.26 第五轮 A 区：曝光建议样本配对/方向复核。
 * 出处：src/core/exposure-advice.js 全套（sample/relatedPosts/
 * comparableRates/compare/resolve/parse/readings/buildPrompt/due）、
 * content/view.js:386/1623-1658/1717-1731、content/main.js:2877-2940、
 * content/styles.js:1319-1332、core/copilot.js:26-27、core/radar.js:849-866。 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const C = require('../src/workbench-core.js');
let pass = 0, fail = 0;
const ok = (name, fn) => { try { fn(); pass++; console.log('  ✓ ' + name); } catch (e) { fail++; console.log('  ✗ ' + name + ' — ' + e.message); } };

const now = Date.parse('2026-12-10T12:00:00Z');
const D = (d) => Date.parse(d + 'T10:00:00Z');
const posts = [
  { id: '1', kind: 'post', createdAt: D('2026-12-08'), views: 5000, follows: 50, bookmarks: 20, engagements: 200, text: '人工智能工作流入门清单分享' },
  { id: '2', kind: 'post', createdAt: D('2026-12-05'), views: 4000, follows: 8, bookmarks: 40, engagements: 160, text: '人工智能工作流进阶避坑记录' },
  { id: '3', kind: 'post', createdAt: D('2026-12-01'), views: 3000, follows: 30, bookmarks: 5, engagements: 90, text: '提示词写作方法完整拆解' },
  { id: '4', kind: 'article', createdAt: D('2026-12-07'), views: 8000, follows: 80, bookmarks: 100, engagements: 300, title: '独立开发变现复盘', text: '从零到首单的完整过程记录' },
  { id: '5', kind: 'article', createdAt: D('2026-11-30'), views: 6000, follows: 12, bookmarks: 90, engagements: 240, title: '独立开发工具选择', text: '工具选型对比与取舍说明' },
  { id: '6', kind: 'post', createdAt: D('2026-11-28'), views: 4500, follows: 45, bookmarks: 10, engagements: 100, text: '人工智能工作流旧帖对照' },
  { id: '7', kind: 'reply', createdAt: D('2026-12-08'), views: 9000, follows: 90, bookmarks: 9, engagements: 9, text: '回复不该入池' },
];
const days = [];
for (let i = 0; i < 16; i++) {
  const d = new Date(Date.parse('2026-11-24T00:00:00Z') + i * 864e5).toISOString().slice(0, 10);
  days.push({ key: d, views: 10000 + i * 100, verified: 2000 + i * 50 });
}
const sample = () => C.exposureAdviceSample(posts, days, { now, from: '2026-12-01', lang: 'zh' });
const cardText = (smp, extra) => JSON.stringify({ cards: [Object.assign({
  n: smp.sources.findIndex((p) => p.id === '1') + 1,
  peer: smp.sources.findIndex((p) => p.id === '2') + 1,
  metric: 'follows', quote: '人工智能工作流入门', peerQuote: '人工智能工作流进阶',
  why: '互动接近，转粉却拉开，可能新手更想持续跟学。',
  action: '拿一个新手最常卡住的步骤做前后对照演示。',
}, extra || {})] });

ok('样本配对：leaders+同题材对照+上周同日入选顺序，reply 不入池', () => {
  const smp = sample();
  assert.deepStrictEqual(smp.sources.map((p) => p.id), ['4', '1', '2', '6', '5', '3']);
  const data = JSON.parse(smp.data);
  assert.strictEqual(data.from, '2026-12-01');
  assert.strictEqual(data.rows[1].follows, 1); // 50/5000 百分数
  assert.strictEqual(data.rows[2].bookmarks, 1);
  assert.strictEqual(data.accountDays[0].weekAgo.date, '2026-11-24');
  assert.strictEqual(data.accountDays.length, 9); // 12-01..12-09，不含今天
});

ok('无可比配对/无账号日/无 from 返回 null，不烧 AI', () => {
  assert.strictEqual(C.exposureAdviceSample(posts.slice(0, 1), days, { now, from: '2026-12-01' }), null);
  assert.strictEqual(C.exposureAdviceSample(posts, [], { now, from: '2026-12-01' }), null);
  assert.strictEqual(C.exposureAdviceSample(posts, days, { now }), null);
  // 曝光相差十倍以上且 share 同日不可比时无配对
  const far = [
    { id: 'a', kind: 'post', createdAt: D('2026-12-08'), views: 100000, follows: 100, bookmarks: 10, engagements: 100, text: '甲主题内容分享记录' },
    { id: 'b', kind: 'post', createdAt: D('2026-12-08'), views: 1000, follows: 1, bookmarks: 10, engagements: 100, text: '乙主题内容分享记录' },
  ];
  assert.strictEqual(C.exposureAdviceSample(far, days, { now, from: '2026-12-01' }), null);
});

ok('提示词自有表达：配对/双引文/指标口径齐全（E类第二批）', () => {
  const prompt = C.exposureAdvicePrompt(sample(), 'zh');
  for (const s of ['第二步配对', 'peerQuote', '曝光相差超过十倍时不要比', 'accountDays', '"peer":2', '没有可靠建议就返回', '第一步查重', '最后反查']) {
    assert.ok(prompt.includes(s), s);
  }
});

ok('parse 配对卡：entry 带 id/peerId/direction，空 cards 合法、全剔返回 null', () => {
  const smp = sample();
  const entry = C.parseExposureAdvice(cardText(smp), smp, now);
  assert.strictEqual(entry.revision, 2);
  assert.strictEqual(entry.from, '2026-12-01');
  assert.deepStrictEqual(entry.cards.map((c) => [c.id, c.peerId, c.direction]), [['1', '2', 1]]);
  assert.strictEqual(C.parseExposureAdvice('{"cards":[]}', smp, now).cards.length, 0);
  assert.strictEqual(C.parseExposureAdvice(cardText(smp, { quote: '不存在的引文啊' }), smp, now), null);
  assert.strictEqual(C.parseExposureAdvice(cardText(smp, { metric: 'likes' }), smp, now), null, '未知 metric 方向核不过');
  assert.strictEqual(C.parseExposureAdvice('不是 JSON', smp, now), null);
});

ok('parse 校验：引文限长/why-action 限长/数字断言/问句 action/已覆盖动作', () => {
  const smp = sample();
  assert.strictEqual(C.parseExposureAdvice(cardText(smp, { quote: '人工智能工作流入门清单分享完整版' }), smp, now), null, 'zh 引文>16');
  assert.strictEqual(C.parseExposureAdvice(cardText(smp, { why: '太短' }), smp, now), null);
  assert.strictEqual(C.parseExposureAdvice(cardText(smp, { action: '曝光涨了 50% 就继续这样写下去吧。' }), smp, now), null);
  assert.strictEqual(C.parseExposureAdvice(cardText(smp, { action: '要不要再写一篇工作流入门清单呢？' }), smp, now), null);
  assert.strictEqual(C.parseExposureAdvice(cardText(smp, { action: '人工智能工作流入门清单分享' }), smp, now), null, '照抄已有段落');
});

ok('readings 方向复核：当前值重算，方向反了丢卡，entry 过期整段不用', () => {
  const smp = sample();
  const entry = C.parseExposureAdvice(cardText(smp), smp, now);
  const opts = { now: now + 3600e3, from: '2026-12-01', lang: 'zh' };
  const readings = C.exposureAdviceReadings(entry, posts, days, opts);
  assert.strictEqual(readings.length, 1);
  assert.deepStrictEqual([readings[0].first, readings[0].second, readings[0].direction], [1, 0.2, 1]);
  const flipped = posts.map((p) => p.id === '1' ? Object.assign({}, p, { follows: 1 })
    : p.id === '2' ? Object.assign({}, p, { follows: 80 }) : p);
  assert.strictEqual(C.exposureAdviceReadings(entry, flipped, days, opts).length, 0, '方向反转丢弃');
  assert.strictEqual(C.exposureAdviceReadings(entry, posts, days,
    { now: now + 49 * 3600e3, from: '2026-12-01', lang: 'zh' }), null, '48h 不算 current');
  assert.strictEqual(C.exposureAdviceReadings(entry, posts, days,
    { now: now + 3600e3, from: '2026-12-15', lang: 'zh' }), null, '周期变不用旧卡');
  // 作者已把建议发了：updatedAt 后新帖覆盖 action
  const published = posts.concat([{ id: '9', kind: 'post', createdAt: now + 1800e3, views: 100,
    text: '拿一个新手最常卡住的步骤做前后对照演示，完整记录在这里' }]);
  assert.strictEqual(C.exposureAdviceReadings(entry, published, days, opts).length, 0);
});

ok('share 配对：不同日可比，跨期须正好相隔 7 天', () => {
  const smp = sample();
  // n=12-08 篇(1) peer=12-01 篇(3)：share 23.7 vs 22.0
  const text = JSON.stringify({ cards: [{
    n: smp.sources.findIndex((p) => p.id === '1') + 1,
    peer: smp.sources.findIndex((p) => p.id === '3') + 1,
    metric: 'share', quote: '人工智能工作流入门', peerQuote: '提示词写作方法',
    why: '蓝V占比更高那天发的是入门清单，可能更对认证读者胃口。',
    action: '下一篇继续用入门清单开篇，换一个具体场景演示。',
  }] });
  const entry = C.parseExposureAdvice(text, smp, now);
  assert.ok(entry && entry.cards.length === 1 && entry.cards[0].direction === 1);
});

ok('due：24h 必刷新/6h signature 变刷新/失败冷却/from-lang 校验', () => {
  const entry = { revision: 2, at: now - 3600e3, updatedAt: now - 3600e3, signature: 's', from: '2026-12-01', lang: 'zh', cards: [] };
  assert.strictEqual(C.exposureAdviceDue(entry, 's', now, { from: '2026-12-01', lang: 'zh' }), false);
  assert.strictEqual(C.exposureAdviceDue(entry, 's2', now, { from: '2026-12-01', lang: 'zh' }), false, '6h 内 signature 变不刷新');
  assert.strictEqual(C.exposureAdviceDue(Object.assign({}, entry, { at: now - 7 * 3600e3, updatedAt: now - 7 * 3600e3 }),
    's2', now, { from: '2026-12-01', lang: 'zh' }), true);
  assert.strictEqual(C.exposureAdviceDue(Object.assign({}, entry, { failedAt: now - 60e3 }),
    's2', now, { from: '2026-12-01', lang: 'zh' }), false, '失败冷却');
  assert.strictEqual(C.exposureAdviceDue(null, 's', now, { from: '2026-12-01', lang: 'zh' }), true);
});

ok('接线：since.from 样本、parse entry 落缓存、readings 配对渲染、vi-pair CSS', () => {
  const wb = fs.readFileSync('src/workbench.js', 'utf8');
  const css = fs.readFileSync('src/workbench.css', 'utf8');
  assert.ok(wb.includes('cyc.since && cyc.since.from'));
  assert.ok(wb.includes('if (!sample) return; // 无可比配对不烧 AI'));
  assert.ok(wb.includes('C.parseExposureAdvice(out, sample, Date.now())'));
  assert.ok(wb.includes('C.exposureAdviceReadings(adviceEntry'));
  assert.ok(wb.includes('xwb-vi-pair'));
  assert.ok(css.includes('.xwb-vi-pair{display:grid;grid-template-columns:max-content minmax(0,1fr);column-gap:9px'));
});

console.log('round5a ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
