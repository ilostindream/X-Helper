/* E 类切除第三批回归：core 六段（相对时间/雷达入池评分/爆款排序/
 * 波形 pending/数据提醒/可读性/趋势解读）自有重写后口径不变，
 * CSS 八段数值自有化后布局类名与交互选择器不变。 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const C = require('../src/workbench-core.js');
let pass = 0, fail = 0;
const ok = (name, fn) => { try { fn(); pass++; console.log('  ✓ ' + name); } catch (e) { fail++; console.log('  ✗ ' + name + ' — ' + e.message); } };

const NOW = Date.parse('2026-12-29T12:00:00Z');
const H = 3600000, D = 86400000;

ok('ago 分档四舍五入口径不变', () => {
  assert.strictEqual(C.ago(NOW - 89e3, NOW), '刚刚');
  assert.strictEqual(C.ago(NOW - 90e3, NOW), '2 分钟前');
  assert.strictEqual(C.ago(NOW - 90 * 60e3, NOW), '2 小时前');
  assert.strictEqual(C.ago(NOW - 36 * H, NOW), '2 天前');
  assert.strictEqual(C.ago(NOW - 2 * H, NOW, 'en'), '2h ago');
  assert.strictEqual(C.ago(NOW - 2 * H, NOW, 'ja'), '2時間前');
  assert.strictEqual(C.ago((NOW - 2 * H) / 1000, NOW), '2 小时前'); // 秒级戳
  assert.strictEqual(C.ago(NOW + 10 * 60e3, NOW), '—'); // 未来脏值
});

ok('buildRadar 入池过滤/计数钳制/去重排序不变', () => {
  const items = [
    { id: '1', authorHandle: 'amy', text: 'AI 工具效率', views: 50000, likes: 500, reposts: 80, replies: 40, bookmarks: 120, createdAt: NOW - 2 * H },
    { id: '1', authorHandle: 'amy', text: 'dup', views: 40000, createdAt: NOW - 2 * H },
    { id: '2', authorHandle: 'bob', text: 'said education', views: 30000, likes: -5, retweets: 10, replies: 2, createdAt: NOW - H },
    { id: '3', authorHandle: 'me', text: 'self', views: 90000, createdAt: NOW - H },
    { id: '4', authorHandle: 'cy', text: 'reply', views: 90000, createdAt: NOW - H, isReply: true },
    { id: '5', authorHandle: 'di', text: 'future ok', views: 20000, createdAt: NOW + 30 * 60e3 },
  ];
  const r = C.buildRadar(items, NOW, { excludeHandle: 'me', profile: { keywords: ['ai', '工具'] } });
  assert.deepStrictEqual(r.items.map((x) => x.id), ['5', '2', '1']);
  assert.strictEqual(r.total, 3);
  assert.strictEqual(r.items[2].velocity, 25000);
  assert.strictEqual(r.items[1].engRate, 12 / 30000); // 负赞钳 0，互动=0+10+2
});

ok('buildHitPosts 三档排序与回复占比不变', () => {
  const hit = [];
  for (let i = 0; i < 6; i++) {
    hit.push({ id: 'h' + i, authorHandle: 'me', kind: 'post', text: '帖' + i,
      views: 500 + i * 2000, likes: 10 + i * 30, reposts: i * 3, replies: i * 2,
      createdAt: NOW - D, hasImage: i % 2 === 0 });
  }
  hit.push({ id: 'r1', authorHandle: 'me', kind: 'reply', isReply: true, text: '回', views: 4000, createdAt: NOW - D });
  const byViews = C.buildHitPosts(hit, 'me', NOW, { sortBy: 'views', hourOf: () => 9 });
  assert.strictEqual(byViews.items[0].id, 'h5');
  assert.strictEqual(byViews.replyViews, 4000);
  const byEng = C.buildHitPosts(hit, 'me', NOW, { sortBy: 'engagements', hourOf: () => 9 });
  assert.strictEqual(byEng.items[0].id, 'h5');
  const low = C.buildHitPosts(hit.slice(0, 1), 'me', NOW, { sortBy: 'eng', hourOf: () => 9 });
  assert.strictEqual(low.total, 1); // 互动率池逐级回退不误报空
});

ok('waveSlots pending 只补过去缺失日', () => {
  const slots = C.waveSlots([
    { key: '2026-12-27', views: 2000, verified: 900, share: 0.45 },
    { key: '2026-12-29', views: 0, verified: 0, share: null },
  ], { from: '2026-12-26', to: '2026-12-31', today: '2026-12-29' });
  assert.deepStrictEqual(slots.map((x) => x.key), ['2026-12-26', '2026-12-27', '2026-12-28']);
  assert.deepStrictEqual(slots.map((x) => x.pending), [true, false, true]);
});

ok('数据提醒快照/对比/提醒口径不变', () => {
  const a = C.metricSnapshot({ account: 'Me', at: NOW - D, due: '2027-01-05', estimate: 100.4,
    from: '2026-12-15', total: 100000, verified: 40000, extra: 60000, share: 0.4,
    date: '2026-12-28', source: 'live', today: 9000, week: 50000, weekEnd: '2026-12-27',
    prior: 45000, rate: 0.11, followers: 1000 });
  assert.deepStrictEqual(Object.keys(a), ['account', 'at', 'due', 'estimate', 'earned', 'from',
    'total', 'verified', 'extra', 'share', 'date', 'source', 'today', 'week', 'weekEnd',
    'prior', 'rate', 'followers']);
  assert.strictEqual(a.estimate, 100);
  assert.strictEqual(a.share, 40);
  const b = C.metricSnapshot({ account: 'me', at: NOW, due: '2027-01-05', estimate: 121,
    from: '2026-12-15', total: 115000, verified: 46000, extra: 69000, share: 0.4,
    date: '2026-12-28', source: 'live', today: 15000, week: 56000, weekEnd: '2026-12-28',
    prior: 45000, rate: 0.11, followers: 1035 });
  assert.deepStrictEqual(C.metricCompare(a, b).map((x) => x.kind),
    ['estimate', 'period', 'today', 'week', 'followers']);
  assert.deepStrictEqual(C.metricCompare(a, a), []);
  const alerts = C.metricAlerts({ today: 900, ratio: 0.4, estimate: 100, followers: 1000 },
    { today: 12000, ratio: 0.43, estimate: 120, followers: 1050 });
  assert.deepStrictEqual(alerts.map((x) => x.kind),
    ['today-milestone', 'verified-ratio', 'estimate', 'followers']);
  assert.strictEqual(alerts[0].milestone, 10000);
});

ok('可读性样本/清单/亲历拦截不变', () => {
  assert.strictEqual(C.sampleText('a\r\nb  \n\n\n\nc', 100), 'a\nb\n\nc');
  assert.strictEqual(C.spaceChecklist('引言如下。1. 第一条 2. 第二条'),
    '引言如下。\n\n1. 第一条\n\n2. 第二条');
  assert.strictEqual(C.spaceChecklist('1. 甲 3. 丙'), '1. 甲 3. 丙');
  assert.strictEqual(C.hasUnsupportedExperience('我实测了这个工具，效果很好。', ''), true);
  assert.strictEqual(C.hasUnsupportedExperience('我实测了这个工具，效果很好。', '我实测了这个工具'), false);
  assert.strictEqual(C.hasUnsupportedExperience('他说“我实测过”。', ''), false);
});

ok('趋势解读解析/快照/重读判定不变', () => {
  const pool = [];
  for (let i = 0; i < 12; i++) {
    pool.push({ id: 't' + i, authorHandle: 'u' + (i % 4), text: '工具效率话题' + i,
      views: 10000 + i * 1000, likes: 100, reposts: 10, replies: 5, bookmarks: 20,
      createdAt: NOW - 2 * H });
  }
  assert.deepStrictEqual(C.parseTrendReading('{"summary":"升温","sources":[1,2,2,3]}', pool, 'zh'),
    { summary: '升温', ids: ['t0', 't1', 't2'] });
  assert.strictEqual(C.parseTrendReading('{"summary":"x","sources":["1",2]}', pool, 'zh'), null);
  const snap = C.trendSnapshot(pool);
  assert.strictEqual(snap.length, 12);
  assert.strictEqual(snap[0].eng, 135);
  assert.strictEqual(C.trendShouldReread(snap, pool, NOW - 10 * 60e3, NOW, false), false);
  assert.strictEqual(C.trendShouldReread(snap, pool, NOW - 70 * 60e3, NOW, false), false);
  assert.strictEqual(C.trendShouldReread(null, pool, NOW, NOW, false), true);
  assert.strictEqual(C.trendShouldReread([], pool, NOW - 20 * 60e3, NOW, false), true);
});

ok('CSS 八段自有数值且交互选择器保留', () => {
  const css = fs.readFileSync(path.join(__dirname, '..', 'src/workbench.css'), 'utf8');
  for (const s of [
    '.xwb-chart-pin{flex:none;width:56px', '.xwb-chart-scroll .xwb-barcol.slot-a{flex:none;width:44px}',
    '.xwb-chart-scroll:focus-visible{outline:2px solid var(--xh-blue)',
    '.xwb-pay-badge{display:inline-flex', 'height:23px',
    '.xwb-paycal{position:absolute;top:0;right:11px', 'rotate(14deg)',
    '.xwb-pick .xwb-chip-xs.pri:hover{', '.xwb-radar-write:hover .xwb-radar-quote',
    '.xwb-ins-stream i{width:5.5px', '@keyframes xwb-ins-gather{0%{opacity:0;transform:translateY(5px)}8%',
    '.xwb-tz-trigger{width:100%;display:flex;align-items:center;gap:9px;height:38px',
    '.xwb-tz-opt:hover{background:var(--soft)}',
    '.xwb-rbar-track>i{display:flex', 'padding:0 7px', '.xwb-chart{height:46px}',
    '.xwb-root .cp-gallery-item{display:block;position:relative;flex:0 0 min(84px,29%)',
    '.xwb-root .cp-photo-pick[aria-pressed=true]{background:var(--blue)',
    '.xwb-an-log{scrollbar-gutter:stable;height:min(402px',
    '.xwb-an-composer:focus-within{border-color:var(--blue)',
    '.celeb-badge{position:relative;z-index:2;width:71px',
    '.xwb-sk-chart{width:100%;height:100px',
    '.xwb-bmsharechip.on{background:rgba(59,130,246,.12)',
    '.xwb-set-engine{display:grid', 'padding:9px 5px 8px',
    '.xwb-bm-opack-list{position:relative;display:flex;gap:9px',
    'scroll-snap-type:x mandatory',
    '@media (prefers-reduced-motion:reduce){.xwb-sk{animation:none}}',
  ]) assert.ok(css.includes(s), s);
  const core = fs.readFileSync(path.join(__dirname, '..', 'src/workbench-core.js'), 'utf8');
  for (const gone of ['mergeRadar 入池过滤', 'topPosts 三档排序', 'metric-alerts.js snapshot',
    'writing-readability.js', 'radar-trend.js', 'sincePayout pendingDates', 'fmtAgo']) {
    assert.ok(!core.includes(gone), gone);
  }
});

console.log('e-class-batch3 ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
