'use strict';
/* 第十轮 D 区：content 逻辑 + 路由感知轮询对原版（商店版 0.1.26 出处见各注释） */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8');
const wb = read('workbench.js');
const content = read('content.js');
const front = read('ai-sprite-front.js');
const rr = read('reply-review.js');
const earn = read('earnings-ui.js');

// main.js:3661-3688 路由感知轮询 800ms（此前 workbench 1200ms）
assert.ok(wb.includes('onTick800(() => { if (!document.hidden) applyVisibility(); }, 800);'), 'workbench 路由轮询 800');
assert.ok(!wb.includes('applyVisibility(); }, 1200)'), '旧 1200 已清');

// view.js:2832-2853 postAge/refreshPostTimes：抽真实 hotPostAge 实跑秒级口径
{
  const start = wb.indexOf('function hotPostAge');
  const end = wb.indexOf('function hotPostFullTime');
  assert.ok(start > 0 && end > start, 'hotPostAge 切片定位');
  const hotPostAge = new Function(wb.slice(start, end) + '\nreturn hotPostAge;')();
  const now = 1700000000000;
  assert.strictEqual(hotPostAge(now - 5000, now, 'zh'), '刚刚');
  assert.strictEqual(hotPostAge(now - 5000, now, 'en'), 'Just now');
  assert.strictEqual(hotPostAge(now - 30000, now, 'zh'), '30秒前');
  assert.strictEqual(hotPostAge(now - 30000, now, 'en'), '30s ago');
  assert.strictEqual(hotPostAge(now - 5 * 60000, now, 'zh'), '5分钟前', '分钟无空格（原版 postAge）');
  assert.strictEqual(hotPostAge(now - 5 * 60000, now, 'en'), '5m ago');
  assert.strictEqual(hotPostAge(now - 3 * 3600000, now, 'zh'), '3小时前');
  assert.strictEqual(hotPostAge(now - 2 * 86400000, now, 'zh'), '2 天前', '>=24h fmtAgo round 天前');
  assert.strictEqual(hotPostAge(now - 36 * 3600000, now, 'zh'), '2 天前', '1.5 天 round=2');
  assert.strictEqual(hotPostAge(0, now, 'zh'), '—');
  // view.js:4226 time[data-posted-at]+title 完整时间；main.js:3679 热点/创作页才刷新
  assert.ok(wb.includes("'<time data-posted-at=\"'"), '热点行 data-posted-at');
  assert.ok(wb.includes("if (tab !== 'hot' && tab !== 'studio') return;"), 'refreshHotPostTimes tab 门');
  assert.ok(wb.includes('root.getBoundingClientRect().width < 200'), 'hostVisible width>=200 门');
}

// main.js:3433-3535 watchOcrPage/watchAnalyticsPaywall：700ms 有界轮询
{
  assert.ok(wb.includes('const limit = onRewards ? 30 : 15;'), '收益 30 次/付费墙 15 次上限');
  assert.ok(wb.includes('rewardsWatchTimer = setInterval(check, 700);'), '700ms 轮询');
  assert.ok(wb.includes('if (sig && sig === lastSig)'), '签名稳定即停');
  assert.ok(wb.includes('try { watchRewardsPage(); } catch (e) {}'), '路由变化重启 watcher');
  // 不再在路由巡检里无上限读 innerText
  const av = wb.slice(wb.indexOf('function applyVisibility'), wb.indexOf('function checkRewardsPage'));
  assert.ok(!av.includes('checkRewardsPage()'), 'applyVisibility 不直调 checkRewardsPage');
  // main.js:3520-3523 付费墙 texts 含 dialog
  assert.ok(wb.includes("document.querySelectorAll('[role=\"dialog\"]')"), 'paywall 读 dialog 文案');
  assert.ok(wb.includes('SC.isAnalyticsPaywall(path, texts)'), 'paywall texts 数组判定');
}

// main.js:9368-9385 整分钟刷新 + 30s 自动同步检查 + 回可见补轮
{
  assert.ok(wb.includes('60000 - Date.now() % 60000'), '整分钟对齐');
  assert.ok(wb.includes("onTick800(() => { if (document.visibilityState === 'visible') bmAutoSync(); }, 30000);"), '对标自动同步 30s 检查');
  assert.ok(!wb.includes('everyVisible(wbTick, 60000)'), '旧 60s 不对齐 tick 已清');
}

// main.js:450-451 首查：收益 3000、热点（radar tab）1500
assert.ok(earn.includes('const FIRST_CHECK_MS = 3000;') && earn.includes('setTimeout(() => { restoreTpl(); autoSyncOnce(false); }, FIRST_CHECK_MS);'), '收益首查 3000');
assert.ok(wb.includes("if (tab === 'hot') setTimeout(() => hotSyncOnce(false), 1500);"), '热点首刷 1500');

// main.js:3637-3644 路由变化关 copilot，quote 目标/compose 例外
{
  assert.ok(front.includes('let spriteLastPath = location.pathname;'), 'front 路由感知');
  assert.ok(front.includes("location.pathname === '/compose/post'"), 'compose 例外');
  assert.ok(front.includes("sourceCtx.mode === 'quote'"), 'quote 例外判定');
  assert.ok(front.includes('if (!keep) closePanel();'), '路由变化关写作面板');
}

// main.js:3661+3645-3652 巡检路由 tick 800 与扫描 tick 分离
{
  assert.ok(rr.includes('window.XAM.everyVisible(routeTick,800)'), 'routeTick 800');
  assert.ok(rr.includes('window.XAM.everyVisible(tick,5000)'), '扫描 tick 仍 5000');
  const routeSeg = rr.slice(rr.indexOf('const routeTick'), rr.indexOf('const tick='));
  assert.ok(!routeSeg.includes('syncNowBtn()') && routeSeg.includes('syncPostReplyAllBar()'), 'routeTick 管 bar，浮动巡检钮已删');
  assert.ok(!routeSeg.includes('scheduleScan'), 'routeTick 不重置扫描防抖');
}

// main.js:241-246 RESERVED_X_PATHS + :286-312 detectHandle 链 + :3661 切号感知 800
{
  for (const k of ['lists', 'bookmarks', 'communities', 'grok', 'download', 'about', 'help',
    'money', 'calls', 'chat', 'articles', 'history', 'verified', 'creators']) {
    assert.ok(content.includes("'" + k + "'"), 'RESERVED_X_PATHS 含 ' + k);
  }
  assert.ok(content.includes('nav a[aria-label="Profile" i]'), 'aria 个人资料兜底');
  assert.ok(content.includes("nav.querySelector('a[href=\"/home\"], a[href=\"/explore\"]')"), '主导航单段兜底');
  assert.ok(content.includes('/@([A-Za-z0-9_]{1,15})/.exec(btn.textContent'), '切换钮 @handle 正则');
  const bootSeg = content.slice(content.indexOf('800ms 只跑轻量账号识别'));
  assert.ok(bootSeg.includes('}, 800);') && bootSeg.includes('}, 2500);'), '800 轻轮询 + 2500 扫描兜底分离');
}

console.log('round10_d_content ok');
