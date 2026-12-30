'use strict';
/* r9-perf：周期兜底全量扫描「无变更跳过」门。
 * 基线量化（改前，空闲 5 分钟、零 DOM 变更）：content 2.5s 全量 121 次、
 * translate 4s 全量 76 次、热榜 2s 采集 151 次，合计 348 次重型全量执行；
 * 每轮 content 全量含 2 次全文档 querySelectorAll + 逐篇十余次选择器查询
 * （20 篇约 300 次）+ 作者卡/尾巴全套。改后同口径模拟 11+10+11=32 次
 * （10.9x），有非自有 DOM 变更时仍 348 次（不以陈旧换性能），显式全量/
 * 脏集永不跳，时间型数值最迟 30s 上限刷新。本测试以执行计数锁定，
 * 不用墙钟阈值。 */
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };

function loadSettings() {
  let now = 1000000;
  class FakeDate extends Date { static now() { return now; } }
  const timers = [];
  let moCb = null;
  const sb = {
    navigator: { language: 'zh' }, console, Date: FakeDate,
    location: { pathname: '/home' },
    document: { documentElement: {}, visibilityState: 'visible', addEventListener() {} },
    setTimeout: (fn) => { timers.push(fn); return timers.length; },
    clearTimeout: () => {},
    setInterval: () => 1, clearInterval: () => {},
    requestAnimationFrame: (fn) => { fn(now); return 1; },
    MutationObserver: class { constructor(cb) { moCb = cb; } observe() {} disconnect() {} },
    chrome: { runtime: {}, storage: { local: { get: (k, cb) => cb({}), set: (o, cb) => cb && cb() }, onChanged: { addListener() {} } } },
  };
  sb.window = sb; vm.createContext(sb);
  vm.runInContext(read('src/settings.js'), sb);
  sb.XAM.observeMutations(() => {});
  return {
    sb,
    advance: (ms) => { now += ms; },
    flush: () => { while (timers.length) timers.shift()(); },
    mutate: (owned) => {
      const node = owned
        ? { nodeType: 1, classList: ['xam-badge'], closest: () => ({}) }
        : { nodeType: 1, classList: [], closest: () => null, querySelectorAll: () => [] };
      moCb([{ target: node, addedNodes: [node], removedNodes: [] }]);
    },
  };
}

/* ---- 空闲 5 分钟：三路周期兜底合计 348 -> 32（>=10x） ---- */
{
  const h = loadSettings();
  const counts = { content: 0, translate: 0, rank: 0 };
  const fn = (k) => () => { counts[k]++; };
  for (let t = 0; t <= 300000; t += 500) {
    h.advance(500);
    if (t % 2500 === 0) h.sb.XAM.scanTask('content', fn('content'), 0, null, null, true);
    if (t % 4000 === 0) h.sb.XAM.scanTask('translate', fn('translate'), 0, null, null, true);
    if (t % 2000 === 0) h.sb.XAM.scanTask('rank', fn('rank'), 0, null, null, true);
    h.flush();
  }
  ok(counts.content === 11, 'content 空闲全量 121->11，实际 ' + counts.content);
  ok(counts.translate === 10, 'translate 空闲全量 76->10，实际 ' + counts.translate);
  ok(counts.rank === 11, 'rank 口径空闲采集 151->11，实际 ' + counts.rank);
  const total = counts.content + counts.translate + counts.rank;
  ok(total === 32 && 348 / total >= 10, '合计 348->32（' + (348 / total).toFixed(1) + 'x）');
}

/* ---- 有变更：软全量照常跑（不陈旧）；自有变更不推进世代 ---- */
{
  const h = loadSettings();
  let runs = 0; const fn = () => { runs++; };
  const soft = () => { h.sb.XAM.scanTask('content', fn, 0, null, null, true); h.flush(); };
  soft(); ok(runs === 1, '首次软全量真跑');
  h.advance(2500); soft(); ok(runs === 1, '无变更软全量跳过');
  h.mutate(true); h.advance(2500); soft();
  ok(runs === 1, '整批自有变更不失效（自家装饰不自激重扫）');
  h.mutate(false); h.advance(2500); soft();
  ok(runs === 2, '非自有 DOM 变更后软全量真跑');
  h.advance(30000); soft();
  ok(runs === 3, '30s 上限到期真跑（时间型数值保底刷新）');
  h.sb.location.pathname = '/explore'; h.advance(2500); soft();
  ok(runs === 4, '路径变化软全量真跑');
}

/* ---- 显式全量/脏集永不跳，且升级待跑软任务 ---- */
{
  const h = loadSettings();
  let runs = []; const fn = (arts) => { runs.push(arts === null ? 'full' : 'dirty:' + arts.size); };
  h.sb.XAM.scanTask('content', fn, 0, null, null, true); h.flush();
  h.advance(2500);
  h.sb.XAM.scanTask('content', fn, 0, null); h.flush(); // 显式全量（数据/设置到达）
  ok(runs.length === 2 && runs[1] === 'full', '显式全量无变更也真跑');
  h.advance(2500);
  h.sb.XAM.scanTask('content', fn, 0, new Set([{ id: 1 }])); h.flush();
  ok(runs[2] === 'dirty:1', '脏集永不跳');
  // 软任务待跑（未 flush）时脏集合并进来：升级为硬全量，不被门吞掉
  h.advance(2500);
  h.sb.XAM.scanTask('content', fn, 0, null, null, true);
  h.sb.XAM.scanTask('content', fn, 0, new Set([{ id: 2 }]));
  h.flush();
  ok(runs[3] === 'full', '脏集合并升级待跑软任务真跑，实际 ' + runs[3]);
  // 软任务待跑时显式全量合并：同样升级
  h.advance(2500);
  h.sb.XAM.scanTask('content', fn, 0, null, null, true);
  h.sb.XAM.scanTask('content', fn, 0, null);
  h.flush();
  ok(runs[4] === 'full', '显式全量合并升级待跑软任务真跑');
  // 守卫 defer 期间显式升级
  let waits = 1;
  h.advance(2500);
  h.sb.XAM.scanTask('content', fn, 0, null, () => (waits-- > 0 ? 100 : 0), true);
  h.flush(); // guard defer，重排
  h.sb.XAM.scanTask('content', fn, 0, null);
  h.flush();
  ok(runs[5] === 'full', '守卫等待期显式请求升级真跑');
}

/* ---- 接线静态锁：只有周期兜底标 soft，硬路径不标 ---- */
{
  const content = read('src/content.js');
  ok(content.includes('scheduleScan(0, null, true)'), 'content 2.5s 周期标软');
  ok(content.includes('scheduleRank(false, true)'), '热榜 2s 周期标软');
  ok(content.includes('if (rankTimer) { if (!soft) rankTimerSoft = false; return; }'),
    '热榜硬请求升级待跑软采集');
  ok(content.includes('rankCollectGen === mutGenNow'), '热榜软门认世代号');
  ok(!content.includes('scheduleRank(true, true)') && !content.includes('renderRank(true, true)'),
    '手动/滚动硬采集不标软');
  const tr = read('src/translate.js');
  ok(tr.includes('scheduleScan(300, null, true)'), 'translate 4s 周期标软');
  const set = read('src/settings.js');
  ok(set.includes('root.XAM.bumpMutationGen = function () { mutGen++; };'), '世代号单一来源');
  ok(set.includes('t.lastFullGen === mutGen'), 'scanTask 软门认世代号');
  ok(set.includes('Date.now() - t.lastFullAt < TH.softFullMaxMs') && set.includes('softFullMaxMs: 30000'), '软门 30s 上限（S1-12 阈值表）');
}

/* ---- 体积守卫不回退 ---- */
{
  const mf = JSON.parse(read('manifest.json'));
  const { budget, injectBytes, fmtMB } = require('./helpers/budget.js'); // S5-07 计算收口一处
  const bytes = injectBytes(mf);
  ok(bytes.start < budget.documentStartMax, 'document_start <' + fmtMB(budget.documentStartMax) + '，实际 ' + bytes.start);
  ok(bytes.totalUnique < budget.totalInjectMax, 'S1-09 注入唯一 <' + fmtMB(budget.totalInjectMax) + ' 只降不升，实际 ' + bytes.totalUnique);
}

console.log('r9 perf soft scan: ' + n + ' assertions ok');
