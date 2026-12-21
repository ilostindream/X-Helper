/* XGuru 0.1.29 round2 part2：年度口径/作者洞察门禁/漂移修复锁定 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
let pass = 0, fail = 0;
const check = (name, fn) => { try { fn(); pass++; console.log('✓ ' + name); } catch (e) { fail++; console.log('✗ ' + name + ': ' + e.message); } };
const checkAsync = async (name, fn) => { try { await fn(); pass++; console.log('✓ ' + name); } catch (e) { fail++; console.log('✗ ' + name + ': ' + e.message); } };

(async () => {
  // 适配层装配：Timezone/EarningsCore + store-adapter（同 manifest 顺序语义）
  global.XAM = {};
  global.XAM.Timezone = require(path.join(ROOT, 'src/earnings-tz.js'));
  global.XAM.EarningsCore = require(path.join(ROOT, 'src/earnings-core.js'));
  delete require.cache[require.resolve(path.join(ROOT, 'src/store-adapter.js'))];
  require(path.join(ROOT, 'src/store-adapter.js'));
  const data = require(path.join(ROOT, 'src/annual-report-data.js'));
  const pro = require(path.join(ROOT, 'src/annual-report-pro.js'));

  check('annual fixture 数字口径（tz 年界/recent/体裁/Top/连更）', () => {
    const acct = { handle: 'stone', displayName: 'Stone', followers: 1000, verifiedFollowers: 600, isBlueVerified: true,
      daily: { '2026-01-01': { imp: 1000, impV: 100 }, '2026-06-15': { imp: 5000, impV: 900 }, '2026-12-18': { imp: 3000, impV: 300 }, '2025-12-31': { imp: 9999, impV: 999 } },
      recent: { '2026-12-19': 777, '2026-12-18': 555 },
      posts: [
        { id: '1', createdAt: Date.parse('2025-12-31T16:30:00Z'), kind: 'post', media: 'image', text: 'AI 工作流实测', impressions: 5000, likes: 10, bookmarks: 5, replies: 2, reposts: 1, follows: 3 },
        { id: '2', createdAt: Date.parse('2026-06-15T14:00:00Z'), kind: 'reply', text: '回复', impressions: 99999, likes: 1, bookmarks: 0, replies: 0, reposts: 0 },
        { id: '3', createdAt: Date.parse('2026-06-15T15:00:00Z'), kind: 'article', articleId: 'a1', title: '长文', text: '正文', impressions: 8000, likes: 20, bookmarks: 9, replies: 3, reposts: 2, follows: 7 },
        { id: '4', createdAt: Date.parse('2026-12-18T20:00:00Z'), kind: 'post', media: 'video', text: '视频', impressions: 2000, likes: 5, bookmarks: 1, replies: 1, reposts: 0 },
        { id: '5', createdAt: Date.parse('2025-06-01T00:00:00Z'), kind: 'post', text: '旧帖', impressions: 123456, likes: 99, bookmarks: 99, replies: 9, reposts: 9 },
      ],
      ocr: { status: 'enrolled', payouts: [{ date: '2026-03-01', amount: 100.005 }, { date: '2026-11-01', amount: 250.5 }, { date: '2025-11-01', amount: 999 }], total: 1349.505 } };
    const model = { now: Date.parse('2026-12-19T12:00:00Z'), lang: 'zh', tz: 'Asia/Shanghai',
      payouts: acct.ocr.payouts, earnings: { total: 1349.505 }, isEnrolled: true, isBlueVerified: true,
      verifiedFollowers: 600, followers: 1000,
      progress: { impressions: { current: 450000, target: 500000, source: 'page' }, followers: { current: 600, target: 500, source: 'page' } } };
    const s = data.collectAnnualData(acct, model, model.now);
    // 与原版 data.js 同 fixture 实测值一致（2026-12-19 对照跑）
    assert.strictEqual(s.totalImpressions, 9777); // daily 年内 9000 + recent 未汇总日 777，已汇总日不重复
    assert.strictEqual(s.verifiedImpressions, 1300);
    assert.strictEqual(s.activeDays, 4);
    assert.strictEqual(s.longestStreak, 2);
    assert.strictEqual(s.coveredDays, 3);
    assert.strictEqual(s.postCount, 4); // tz 年界：2025-12-31T16:30Z = 上海 2026-01-01 计入，旧帖不计
    assert.strictEqual(s.originalCount, 3);
    assert.strictEqual(s.topPost.id, '3'); // 回复 99999 不进 Top
    assert.deepStrictEqual(s.formatBreakdown.map((f) => f.pct), [0, 33, 33, 33]);
    assert.strictEqual(s.yearEarnings, 350.51);
    assert.strictEqual(s.viewsPct, 100); // 已变现 viewsReached
    assert.strictEqual(s.mbti.code, 'OFVN');
    const bg = pro.collectBlackGoldData(s);
    assert.ok(bg && Array.isArray(bg.hours) && bg.hours.length === 24);
    // 黑金填充不冒充：Top 不足占位文案诚实、词云无示例词、无帖时钟全零
    assert.strictEqual(bg.topPosts.length, 3);
    assert.ok(bg.keywords.every((k) => k.score > 0.5 || ['AI 与工作流','时间线交流','灵感输出'].includes(k.word)));
    const bgEmpty = pro.collectBlackGoldData({ lang: 'zh', yearPosts: [], totalImpressions: 100, monthlyImpressions: [100] });
    assert.ok(bgEmpty.hours.every((h) => h === 0));
    assert.ok(bgEmpty.topPosts.every((t) => t.isPlaceholder && t.text.includes('刷新主面板')));
    const sample = pro.buildSampleStats(s);
    assert.strictEqual(sample._isProSample, true);
    assert.strictEqual(s._isProSample, undefined); // 真实 stats 不带示例标记
  });

  check('无数据不冒充：canShow/hasData 门禁', () => {
    const now = Date.parse('2026-12-19T12:00:00Z');
    assert.strictEqual(data.canShowAnnualReport({ handle: 'x', daily: {}, posts: [] }, { now, tz: 'Asia/Shanghai' }, now), false);
    const s = data.collectAnnualData({ handle: 'x', daily: {}, posts: [] }, { now, tz: 'Asia/Shanghai', lang: 'zh' }, now);
    assert.strictEqual(s.hasData, false);
    assert.strictEqual(s.totalImpressions, 0);
    assert.strictEqual(s.postCount, 0);
  });

  check('workbench 年度接线 tz/recent/handle/source/解锁', () => {
    const wb = read('src/workbench.js');
    assert.ok(wb.includes('tz: resolveZone()'));
    assert.ok(wb.includes('earnMeta.recent'));
    assert.ok(wb.includes("source: 'page'"));
    assert.ok(wb.includes('syncHandle === meLc'));
    assert.ok(wb.includes('annualReportModal.close'));
  });

  check('adapter proUi css/rolling90/access 语义', () => {
    const X = global.XAM;
    assert.ok(X.proUi.css.includes('.xam-pro-corner{display:inline-block'));
    assert.ok(X.proUi.css.includes('linear-gradient(120deg,#fff1b8,#ffc655 80%)'));
    assert.strictEqual(typeof X.estimate.rolling90, 'function');
    const r = X.estimate.rolling90({ '2026-12-18': { impV: 10 }, '2026-12-19': { impV: 5 } }, 'impV');
    assert.strictEqual(r.value, 15);
  });

  await checkAsync('adapter access 未开通不假造、开通直达', async () => {
    const X = global.XAM;
    let opened = 0;
    const authOff = X.proUi.access({ verify: async () => false, active: () => false, open: () => { opened++; return null; } }, () => {}, (zh) => zh);
    assert.strictEqual(await authOff(() => true), false);
    assert.strictEqual(opened, 1);
    const authOn = X.proUi.access({ verify: async () => true, active: () => true, open: () => null }, () => {}, (zh) => zh);
    assert.strictEqual(await authOn(() => true), true);
    assert.strictEqual(await authOn(() => false), false);
  });

  check('作者洞察 AI 免费/非 AI Pro 门禁', () => {
    const src = read('src/author-insights.js');
    assert.ok(src.includes('AI 全免费 BYOK：拆解不查 Pro'));
    assert.ok(!/ai-run[\s\S]{0,200}authorizeAction/.test(src));
    assert.ok(src.includes('lockHtml'));
    // 锁定态渲染：AI 盒 + 锁卡，无底细网格/对标/备注
    const ins = require(path.join(ROOT, 'src/author-insights.js'));
    const inst = ins.create();
    const slot = { innerHTML: '', isConnected: true, querySelector: () => null };
    inst.renderSlot(slot, { handle: 'someone', profile: { name: 'S', followers: 10 }, metrics: null,
      source: { text: 'hi' }, tweetContainer: null, lang: 'zh', tweetId: '1', rerender: () => {},
      host: { membership: { active: () => false, open: () => {} }, local: null,
        hasBenchmark: () => false, generateAi: async () => ({ ok: false }) } });
    assert.ok(slot.innerHTML.includes('data-xgai-act="ai-run"'), 'AI 拆解免费可见');
    assert.ok(slot.innerHTML.includes('data-xgai-act="unlock"'), '非 AI 锁卡');
    assert.ok(!slot.innerHTML.includes('xgai-grid'), '底细网格锁定');
    assert.ok(!slot.innerHTML.includes('bench-add'), '加入对标锁定');
    assert.ok(!slot.innerHTML.includes('note-edit'), '备注锁定');
  });

  check('锁定态可复制文案不用示例数字 + 品牌去重', () => {
    const modal = read('src/annual-report-modal.js');
    assert.ok(modal.includes('const copyStats = stats;'));
    assert.ok(!read('src/annual-report-copy.js').includes('#X助手 #X助手'));
    assert.ok(!read('src/annual-report-pro.js').includes('X助手 X助手'));
  });

  check('设置开关 en 文案同原版 view.js', () => {
    const i18n = require('./helpers/i18n.js').virtualSource();
    assert.ok(i18n.includes('"推文作者背景卡片": "Tweet author dossier"'));
    assert.ok(i18n.includes('Show followers, account age, bio & relationship below author names'));
  });

  console.log(pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})();
