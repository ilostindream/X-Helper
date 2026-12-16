'use strict';
/* 面板页面显示规则对齐商店版 XGuru 0.1.22（parse.js isAllowedPanelRoute /
 * main.js isNoSidebarRoute+syncMount）：逐路由核白名单、无侧栏路由不嵌入、
 * 悬浮默认右下锚定、路由切换 2.5s 防闪等待。 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.join(__dirname, '..');
const sandbox = { console, setTimeout, clearTimeout };
sandbox.window = sandbox; sandbox.self = sandbox; sandbox.globalThis = sandbox;
vm.createContext(sandbox);
for (const f of ['src/text-core.js', 'src/workbench-core.js']) {
  vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), sandbox, { filename: f });
}
const C = sandbox.XAM && sandbox.XAM.WorkbenchCore;
assert.ok(C && C.panelRouteAllowed, 'WorkbenchCore.panelRouteAllowed 存在');

let n = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); n++; };

// --- 显示：静态白名单（含子路径） ---
for (const p of ['/home', '/explore', '/explore/tabs/for-you', '/notifications',
  '/notifications/mentions', '/i/history', '/i/account_analytics',
  '/i/account_analytics/content', '/i/jf/creators/studio',
  '/i/jf/creators/original_content_rewards', '/i/jf/creators/subscriptionsv2/dashboard',
  '/i/jf/creators/creator_academy', '/i/jf/creators/analytics_paywall'])
  ok(C.panelRouteAllowed(p, 'lostindream'), '显示 ' + p);
// --- 显示：搜索（仅精确）/ 帖子详情（与作者无关） ---
ok(C.panelRouteAllowed('/search', 'lostindream'), '显示 /search');
ok(C.panelRouteAllowed('/search?q=x', 'lostindream'), '显示 /search?q=x');
ok(C.panelRouteAllowed('/lostindream/status/2133105809655767223', 'lostindream'), '显示本人帖子详情');
ok(C.panelRouteAllowed('/someone_else/status/123456', 'lostindream'), '显示他人帖子详情');
ok(C.panelRouteAllowed('/i/web/status/123456', 'lostindream'), '显示 /i/web/status');
ok(C.panelRouteAllowed('/Someone/status/123/', ''), '无 handle 也显示帖子详情');
ok(C.panelRouteAllowed('/search', ''), '无 handle 也显示搜索');
// --- 显示：本人主页及子页签 ---
for (const p of ['/lostindream', '/LostInDream', '/lostindream/with_replies',
  '/lostindream/highlights', '/lostindream/articles', '/lostindream/media',
  '/lostindream/likes', '/lostindream/affiliates', '/lostindream/subs',
  '/lostindream/lists', '/lostindream/communities'])
  ok(C.panelRouteAllowed(p, 'lostindream'), '显示本人 ' + p);
ok(C.panelRouteAllowed('/lostindream', '@lostindream'), 'handle 带 @ 显示本人主页');

// --- 隐藏 ---
for (const p of ['/', '/other', '/other/with_replies', '/other/media',
  '/lostindream/following', '/lostindream/followers', '/lostindream/verified_followers',
  '/i/bookmarks', '/messages', '/messages/123-456', '/settings', '/settings/account',
  '/i/grok', '/compose/post', '/i/lists', '/i/communities', '/i/article/123456',
  '/lostindream/status/123/photo/1', '/lostindream/status/123/video/1',
  '/lostindream/status/123/analytics', '/lostindream/status/abc',
  '/search/advanced', '/i/jf/creators/other', '/i/flow/login', '/login'])
  ok(!C.panelRouteAllowed(p, 'lostindream'), '隐藏 ' + p);
ok(!C.panelRouteAllowed('/lostindream', ''), '无 handle 隐藏本人主页（原版同口径）');

// --- 形态接线：无侧栏路由不嵌入 / 防闪等待 / 悬浮默认位置 ---
const wb = fs.readFileSync(path.join(root, 'src/workbench.js'), 'utf8');
const css = fs.readFileSync(path.join(root, 'src/workbench.css'), 'utf8');
ok(wb.includes(String.raw`return /^\/(messages|i\/account_analytics|i\/jf\/|settings\/)/.test(location.pathname);`),
  'isNoSidebarRoute 与原版同正则');
ok(wb.includes('root.hidden || isNoSidebarRoute()) { stopDockObserver(); fallbackFloat();'),
  '无侧栏路由走悬浮不嵌入');
ok(wb.includes('dockWaitHide && Date.now() - dockRouteAt < 2500'),
  '路由切换 2.5s 防闪等待');
ok(css.includes('.xwb-root{position:fixed;right:96px;bottom:20px;'),
  '悬浮默认右下锚定 right:96 bottom:20（原版 applyPos 默认）');

console.log('结果: ' + n + ' 通过, 0 失败');
