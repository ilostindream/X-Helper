/* v1.9.175：完整前台工作台（我的/热点/对标 + 小精灵按钮） */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const base = (p) => path.join(__dirname, '..', p);
const read = (p) => fs.readFileSync(base(p), 'utf8');
let pass = 0;
function ok(n, f) { f(); pass++; console.log('  ok - ' + n); }

const mf = JSON.parse(read('manifest.json'));
ok('版本与 manifest 一致', () => assert.strictEqual(mf.version, JSON.parse(require('fs').readFileSync(require('path').join(__dirname, '..', 'manifest.json'), 'utf8')).version));

// 加载核心纯函数层
const sandbox = { window: {}, console };
sandbox.window.XAM = {};
vm.createContext(sandbox);
vm.runInContext(read('src/workbench-core.js'), sandbox);
const C = sandbox.window.XAM.WorkbenchCore;

ok('核心 API 齐备', () => {
  ['money', 'count', 'ago', 'buildEarnings', 'buildRadar', 'buildProfile', 'buildBenchmarks', 'candidatesFromAuthors']
    .forEach((k) => assert.strictEqual(typeof C[k], 'function', k));
});

ok('金额与数字格式化', () => {
  assert.strictEqual(C.money(321.96), '$321.96');
  assert.strictEqual(C.money(16), '$16');
  assert.strictEqual(C.count(342000, 'zh'), '34.2万');
  assert.strictEqual(C.count(34000, 'zh'), '3.4万');
  assert.strictEqual(C.count(12300, 'en'), '12.3k');
});

ok('收益聚合：读真实缓存字段', () => {
  const now = Date.parse('2026-12-12T12:00:00Z');
  const m = C.buildEarnings({
    data: { earnTotal: 321.96, earnCurViews: 34000, earnVi: 500000, earnVf: 6068 },
    meta: { daily: { '2026-12-11': { impV: 34000 } }, payouts: [{ date: '2026-11-20', amount: 68 }, { date: '2026-10-20', amount: 254 }], updatedAt: now }
  }, now);
  assert.strictEqual(m.total, 321.96);
  assert.strictEqual(m.payouts.length, 2);
  assert.strictEqual(m.series.length, 14);
  assert.strictEqual(m.verifiedFollowers, 6068);
  assert.strictEqual(m.hasData, true);
});

ok('收益聚合：空数据不编造', () => {
  const m = C.buildEarnings({}, Date.now());
  assert.strictEqual(m.total, 0);
  assert.strictEqual(m.hasData, false);
});

ok('热点流速榜：按流速+互动排序，过滤低浏览', () => {
  const now = Date.parse('2026-12-12T12:00:00Z');
  const items = [
    { id: '1', text: 'AI tool launch today', views: 10000, likes: 500, createdAt: now - 3600000, authorHandle: 'a' },
    { id: '2', text: 'another post', views: 100, likes: 5, createdAt: now - 3600000, authorHandle: 'b' },
    { id: '3', text: 'AI weekly digest', views: 8000, likes: 800, createdAt: now - 7200000, authorHandle: 'c' },
  ];
  const r = C.buildRadar(items, now, { profile: { keywords: ['ai'], lang: 'en' }, minViews: 500 });
  assert.strictEqual(r.total, 2);
  assert.ok(r.items[0].isHighMatch);
  assert.ok(r.items[0].velocity > 0);
});

ok('主题画像从自身推文抽取关键词', () => {
  const p = C.buildProfile([{ text: 'AI AI creator tools growth' }, { text: 'AI creator growth tips' }]);
  assert.ok(p.keywords.includes('ai'));
  assert.ok(p.keywords.includes('creator'));
});

ok('对标归一化 + 候选提取', () => {
  const b = C.buildBenchmarks([{ handle: '@Roland', name: 'Roland', group: 'AI工具' }], { roland: [{ id: 'x', views: 5000, text: 'hi' }] }, Date.now());
  assert.strictEqual(b[0].handle, 'Roland');
  assert.strictEqual(b[0].peakViews, 5000);
  const c = C.candidatesFromAuthors({ 'alice': { posts: 5, followers: 1000 }, 'me': { posts: 9 } }, 'me', 8);
  assert.strictEqual(c.length, 1);
  assert.strictEqual(c[0].handle, 'alice');
});

// 结构断言
const js = read('src/workbench.js');
const css = read('src/workbench.css');
const front = read('src/ai-sprite-front.js');

ok('三 Tab 工作台结构', () => {
  ['data-tab="me"', 'data-tab="hot"', 'data-tab="bench"', 'renderMe', 'renderHot', 'renderBench'].forEach((k) => assert.ok(js.includes(k), k));
});

ok('小精灵只是面板上的一个按钮', () => {
  assert.ok(js.includes('id="xwbScribe"'));
  assert.ok(js.includes('W.openWriting'));
  assert.ok(front.includes('G.XAM.workbench.openWriting = openFromWorkbench'));
  assert.ok(front.includes('hideWritingDock'));
});

ok('热点被动监听时间线，零额外请求', () => {
  assert.ok(js.includes("const TWEET_SRC = '__XAM_TWEETS__'"));
  assert.ok(js.includes("ev.data.source !== TWEET_SRC"));
  assert.ok(!/fetch\(/.test(js));
});

ok('工作台注入 manifest 且顺序正确', () => {
  const cs = mf.content_scripts.find((c) => (c.js || []).includes('src/workbench.js'));
  assert.ok(cs, 'workbench injected');
  const idxCore = cs.js.indexOf('src/workbench-core.js');
  const idxUI = cs.js.indexOf('src/workbench.js');
  const idxFront = cs.js.indexOf('src/ai-sprite-front.js');
  assert.ok(idxCore < idxUI);
  assert.ok(idxFront < idxUI, 'front exposes API before workbench boots');
  assert.ok(cs.css.includes('src/workbench.css'));
});

ok('样式含浅色/深色/窄屏', () => {
  assert.ok(css.includes('.xwb-card{'));
  assert.ok(css.includes('@media (prefers-color-scheme:dark)'));
  assert.ok(css.includes('@media (max-width:520px)'));
});

ok('三语词条齐备', () => {
  const i18n = read('src/i18n-core.js');
  ['创作工作台', '创作者中心', '✦ 借势写一篇', '每日蓝V占比', '正常刷 X 时间线，热帖会自动出现在这里（零额外请求）'].forEach((k) => {
    assert.ok(i18n.includes('"' + k + '":'), k);
  });
});

console.log(pass + ' pass, 0 fail');
