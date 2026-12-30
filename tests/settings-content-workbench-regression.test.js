'use strict';
/* 0.1.30 第十一轮 B 锁定：常驻唤醒合并单 800ms tick（原版 main.js:3847-3870
 * 单 800ms 轮询 + :9616 30s 自动同步 + :9609 整分钟刷新）、collectRanked
 * 采集前置守卫、scan 尾巴门控。 */
const fs = require('fs'), path = require('path'), assert = require('assert');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };

ok(JSON.parse(read('manifest.json')).version === require('./helpers/version').EXPECTED_VERSION, '未升版');

/* ---- settings 单 tick 分发器 ---- */
const set = read('src/settings.js');
ok(set.includes('tickTimer=setInterval(tickDispatch,800)'), '单一 800ms 分发 interval');
ok((set.match(/setInterval/g) || []).length === 2, 'settings 只剩分发器 + claim 续约两个 setInterval');
ok(set.includes("typeof ms==='number'&&isFinite(ms)&&ms>=100"), '间隔下限守卫保留（round37）');
ok(set.includes('root.XAM.onTick=') && set.includes('root.XAM.everyVisible='), 'onTick/everyVisible 双入口');

/* 分发器行为：切片实跑（假时钟 + 捕获 interval） */
{
  const seg = set.slice(set.indexOf('  const tickTasks=new Set();'),
    set.indexOf('  const claimTimers=new Map();'));
  let dispatch = null, visFn = null, now = 1000000;
  const document = { visibilityState: 'visible', addEventListener: (ev, fn) => { visFn = fn; } };
  const fakeSetInterval = (fn, ms) => { dispatch = fn; assert.strictEqual(ms, 800); return 1; };
  const api = new Function('document', 'setInterval', 'clearInterval', 'Date', 'root',
    seg + '\nreturn root.XAM;')(document, fakeSetInterval, () => {},
    { now: () => now }, { XAM: {} });
  const runs = { a: 0, b: 0, c: 0 };
  api.onTick(() => runs.a++, 800);          // 800 周期
  api.onTick(() => runs.b++, 1000);         // 1000 周期：平均周期不变
  const cancelC = api.everyVisible(() => runs.c++, 5000);
  for (let i = 0; i < 40; i++) { now += 800; dispatch(); } // 32 秒
  ok(runs.a === 40, '800ms 任务 32s 跑 40 次，实际 ' + runs.a);
  ok(runs.b >= 31 && runs.b <= 33, '1000ms 任务平均周期不变（32s 约 32 次），实际 ' + runs.b);
  ok(runs.c === 6, '5000ms 任务 32s 跑 6 次，实际 ' + runs.c);
  document.visibilityState = 'hidden';
  now += 8000; dispatch();
  ok(runs.a === 40, '不可见整表不跑');
  document.visibilityState = 'visible'; visFn();
  ok(runs.c === 7, '回可见 everyVisible 立即补一轮');
  ok(runs.a === 40, '回可见 onTick 不立即补（下一 tick 内补）');
  now += 800; dispatch();
  ok(runs.a === 41, '落后整周期只补一轮不连发');
  cancelC(); now += 20000; dispatch();
  ok(runs.c === 7, '取消后不再跑');
  api.onTick('x', 1000)(); api.everyVisible(null, true)(); // 非函数不抛错（round40）
  ok(true, '非函数登记不抛错');
}

/* ---- 常驻任务迁入清册（文件:周期） ---- */
const content = read('src/content.js'), wb = read('src/workbench.js');
const sprite = read('src/ai-sprite-front.js'), earn = read('src/earnings-ui.js');
for (const [src, frag, name] of [
  [content, 'scheduleRank(false, true); // r9-perf 周期兜底软采集：无 DOM 变更不重采（30s 上限）\n  }, 2000);', 'content 热榜兜底 2000（r9-perf 软采集）'],
  [content, '}, 4000);', 'content 主题同步 4000'],
  [content, 'onTick800(() => { if (!document.hidden) asTick(); }, 5000);', 'content 自动补全 5000'],
  [content, 'onTick800(() => {\n      if (document.hidden) return;   // v1.9.110', 'content 全量扫描兜底 2500'],
  [wb, 'hotTimer = onTick800(', 'workbench 热点自动同步检查 30000'],
  [wb, 'nextHomeScanAt = Date.now() + 1500;', 'workbench 首页可见帖扫描 1500'],
  [wb, 'trendTickTimer = onTick800(', 'workbench 趋势巡检 60000'],
  [wb, 'onTick800(() => { if (!document.hidden) applyVisibility(); }, 800);', 'workbench 路由/显隐 800'],
  [wb, "onTick800(() => { if (document.visibilityState === 'visible') bmAutoSync(); }, 30000);", 'workbench 对标自动同步 30000'],
  [sprite, 'entryTimer = onTick800(syncEntry, 700);', 'sprite 入口同步 700→800 网格'],
  [earn, 'autoTimer = onTick800(', 'earnings 自动同步检查 30000'],
]) ok(src.includes(frag), name + ' 已迁入单 tick');
ok(content.includes('onTick800(() => {\n      if (document.hidden) return;\n      syncRouteTracking(true);'), 'content 路由轮询 800 已迁入');
ok(wb.includes('onTick800(() => { try {\n          if (!document.body) return;'), 'workbench 看门狗 2000 已迁入');
/* everyVisible 消费方零改动自动合并（idle 文件不碰） */
ok(read('src/translate.js').includes('everyVisible('), 'translate 4000 经 everyVisible 合并');
ok(read('src/article-import.js').includes('everyVisible(tick, 1200)'), 'article-import 1200 经 everyVisible 合并');
ok(read('src/x-rank.js').includes('everyVisible(syncTheme,5000)'), 'x-rank 主题 5000 经 everyVisible 合并');
ok(read('src/reply-review.js').includes('everyVisible(routeTick,800)'), 'reply-review 路由 800 经 everyVisible 合并');
/* 保留独立 interval 的均为任务绑定/hover/路由门控（与原版同口径） */
ok(wb.includes('rewardsWatchTimer = setInterval(check, 700);'), '收益页 700 路由门控自清保留（原版 main.js:3682/3720）');
ok(wb.includes('G.XAM.isScrolling()) return; positionHotPeek(); }, 250)'), 'hot peek 定位 hover 期保留（r32d 滚动期跳过）');
ok(wb.includes('60000 - Date.now() % 60000'), '整分钟刷新保留（原版 main.js:9609 同款）');

/* ---- collectRanked 前置守卫 ---- */
const cr = content.slice(content.indexOf('  function collectRanked() {'),
  content.indexOf('  function renderRank(manual, soft) {'));
ok(cr.includes('if (document.hidden || !S.showRank || rankClosed || !rankScopeOn()) return [];'),
  'collectRanked 无需要不采集');
ok(cr.indexOf('return [];') < cr.indexOf("querySelectorAll('article"), '守卫在 DOM 遍历之前');
const rr = content.slice(content.indexOf('  function renderRank(manual, soft) {'),
  content.indexOf('  function ensureRankSettings() {'));
ok(rr.includes('if (document.hidden) { rankStale = true; return; }'), 'renderRank 隐藏页早退');
ok(rr.includes('panelChrome.state.dock && !panelChrome.state.open') && rr.includes('rankStale = true; return;'), '贴边收起不采集（整合外壳口径）');
ok(rr.indexOf('!S.showRank') < rr.indexOf('panelChrome.state.dock && !panelChrome.state.open'), '关榜/离范围先隐藏面板再谈贴边跳过');
ok(content.includes('if (rankStale && (!docked || panelChrome.state.open)'), '展开贴边即补采');

/* ---- scan 尾巴门控 ---- */
const scan = content.slice(content.indexOf('  function scan(dirty) {'),
  content.indexOf('  // 推文本体 id'));
ok(scan.includes('if (document.hidden) return;'), 'scan 尾巴不可见早退');
ok(scan.includes('if (dirty)') && scan.includes('scanTailTimer = setTimeout') && scan.includes('now - scanTailAt < tailGap') /* r38b tailGap 非滚动=700 */,
  '脏集尾巴（作者卡外）700ms 节流 + trailing 补跑（r42 扩围）');
ok(scan.includes('function scanTailRest()'), '尾巴其余项收拢 scanTailRest');
ok(content.includes('if (cfWasApplied) { cfWasApplied = false; cfRevokeAll(); }'),
  'cf 未应用不跑撤销全文档查询');

console.log('round11b tick/guard: ' + n + ' pass, 0 fail');
