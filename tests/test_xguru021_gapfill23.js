'use strict';
/* gapfill23：低覆盖核心模块行为回归（jetfuel/onboarding/qr/insight/poster）。
 * 此前这些模块各只有 1–2 个测试文件引用，多为字符串守卫；
 * 本文件直接 require 纯逻辑做行为断言，含本轮修掉的三个真 bug：
 * jetfuel 接受非法日期、insight 未来帖流速虚高、日文分档回退中文。 */
const path = require('path');
const assert = require('assert');
const ROOT = path.join(__dirname, '..');
let pass = 0, fail = 0;
function t(name, fn) { try { fn(); console.log('  ✓ ' + name); pass++; } catch (e) { console.log('  ✗ ' + name + ' → ' + e.message); fail++; } }

const jet = require(path.join(ROOT, 'src', 'earnings-jetfuel-core.js'));
const ob = require(path.join(ROOT, 'src', 'onboarding-core.js'));
const qr = require(path.join(ROOT, 'src', 'qr-core.js'));
const ins = require(path.join(ROOT, 'src', 'insight-core.js'));
const poster = require(path.join(ROOT, 'src', 'poster-core.js'));

console.log('低覆盖核心行为回归 gapfill23');

t('jetfuel 日期：合法三格式解析、非法日历日拒绝', () => {
  assert.strictEqual(jet.parseDate('Dec 18, 2026'), '2026-12-18');
  assert.strictEqual(jet.parseDate('2026年12月18日'), '2026-12-18');
  assert.strictEqual(jet.parseDate('2026/2/3'), '2026-02-03');
  assert.strictEqual(jet.parseDate('Dec 99, 2026'), null);
  assert.strictEqual(jet.parseDate('2026-02-30'), null);
  assert.strictEqual(jet.parseDate('2026年13月1日'), null);
  assert.strictEqual(jet.parseDate('2024-02-29'), '2024-02-29');
  assert.strictEqual(jet.parseDate('2026-02-29'), null);
});

t('jetfuel 金额与配对：千分位、三位小数拒绝、累计优先', () => {
  assert.strictEqual(jet.parseMoney('$1,234.56'), 1234.56);
  assert.strictEqual(jet.parseMoney('$1.234'), null);
  assert.strictEqual(jet.parseMoney('-$5'), null);
  const out = jet.parseOcrLines(['$321.96', '累计收益', '下次发放', 'Dec 18, 2026', '$15.20', '2026-12-04', '$9.99', '2026-02-30']);
  assert.strictEqual(out.total, 321.96);
  assert.strictEqual(out.nextPayoutDate, '2026-12-18');
  assert.deepStrictEqual(out.payouts, [{ date: '2026-12-04', amount: 15.2 }]);
});

t('jetfuel 二进制帧：抽字符串、HTML 头与垃圾输入返回空', () => {
  const frame = (s) => { const b = Buffer.from(s, 'utf8'); return Buffer.concat([Buffer.from([0, b.length]), b]); };
  const buf = Buffer.concat([frame('$15.20'), frame('2026-12-04')]);
  assert.deepStrictEqual(jet.extractJetfuelStrings(new Uint8Array(buf)), ['$15.20', '2026-12-04']);
  assert.deepStrictEqual(jet.extractJetfuelStrings(new Uint8Array(Buffer.from('<html>err</html>'))), []);
  assert.strictEqual(jet.parseOcrJetfuel('!!!not-base64!!!').status, 'unknown');
  assert.strictEqual(jet.parseOcrJetfuel(null).total, null);
});

t('onboarding 阶段推进与完成判定', () => {
  assert.strictEqual(ob.nextStage({}).stage, 'welcome');
  assert.strictEqual(ob.nextStage({ seenWelcome: true }).stage, 'guide');
  assert.strictEqual(ob.nextStage({ seenWelcome: true, seenGuide: true }).stage, 'persona');
  assert.strictEqual(ob.nextStage({ completed: true }).stage, null);
  const full = { milestones: { earn: { updatedAt: 1 }, postCount: 2, relationCount: 3 } };
  assert.strictEqual(ob.nextStage(full).stage, 'reward');
  assert.strictEqual(ob.nextStage(Object.assign({ celebrated: true }, full)).stage, 'welcome');
  let s = {};
  s = ob.markSeen(s, 'welcome'); s = ob.markSeen(s, 'guide');
  assert.ok(!s.completed);
  s = ob.markSeen(s, 'persona');
  assert.strictEqual(s.completed, true);
  assert.deepStrictEqual(ob.markSeen({}, 'bogus'), {});
});

t('onboarding 风格归一化去重限量、persona 截断', () => {
  assert.deepStrictEqual(ob.normalizeStyles(['干货清单', '干货清单', '不存在', '口语短句']), ['干货清单', '口语短句']);
  assert.ok(ob.buildPersona(['口语短句'], 'x'.repeat(3000)).length <= 2100);
  assert.strictEqual(ob.dataMilestones({ earn: {}, postCount: -1, relationCount: NaN }).done, 0);
});

t('qr 编码：官网 URL 出方阵、超长返回 null、SVG 非空', () => {
  const m = qr.encode('https://xhelper.yoxp.com/');
  assert.ok(Array.isArray(m) && m.length >= 21 && m.every((r) => r.length === m.length));
  assert.strictEqual(qr.encode('x'.repeat(5000)), null);
  assert.ok(qr.toSvg('https://xhelper.yoxp.com/', 44).includes('<svg'));
});

t('insight 未来帖不虚高、日文分档、未知浏览量零分', () => {
  const now = Date.now();
  assert.strictEqual(ins.scoreTweet({ views: 100000, createdAt: now + 86400000, likes: 10 }, now).velocity, 0);
  assert.ok(ins.scoreTweet({ views: 10000, createdAt: now - 3600000, likes: 100 }, now).velocity > 9000);
  assert.strictEqual(ins.scoreTweet({ views: null, createdAt: now - 3600000 }, now).score, 0);
  assert.strictEqual(ins.tierLabel('viral', 'ja'), 'バズ級');
  assert.strictEqual(ins.tierLabel('sprout', 'en'), 'Sprout');
  assert.strictEqual(ins.classifyVelocity(NaN), 'sprout');
});

t('poster 模型容错：脏 daily/posts 不崩、标题截断', () => {
  const m = poster.buildModel({ title: 'x'.repeat(100), daily: [{ date: '2026-02-30', views: -5 }, null], posts: [null, { views: 3, text: 'hi' }], rpm: NaN });
  assert.ok(m.title.length <= 24);
  assert.ok(Array.isArray(m.series) && m.series.every((p) => p.value >= 0));
  assert.strictEqual(m.stats[2].value, '—');
});

console.log('\n合计：' + pass + ' 通过，' + fail + ' 失败');
if (fail) process.exitCode = 1;
