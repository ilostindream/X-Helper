'use strict';
/* 0.1.30 新模块移植锁定（第一段，xbti/loading-dance 已完整移除）：post-tracking/
 * notification-people/notification-parent 注册、资源（payout-feedback 已删）、
 * 品牌残留零、上游域名 无请求、关键纯函数同 fixture 期望值
 * （期望值由 0.1.30 官方包同输入双跑取得，2026-12-20）。 */
const fs = require('fs'), path = require('path'), assert = require('assert'), vm = require('vm');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const exists = (p) => fs.existsSync(path.join(ROOT, p));
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };
const eq = (a, b, m) => { assert.deepStrictEqual(JSON.parse(JSON.stringify(a)), b, m); n++; }; // JSON 归一 vm realm 原型

const manifest = JSON.parse(read('manifest.json'));
ok(manifest.version === require('./helpers/version').EXPECTED_VERSION, '未升版');
eq(manifest.permissions, ['storage', 'unlimitedStorage'], '权限未扩大');
const isolated = manifest.content_scripts[1];
const js = [...isolated.js, ...manifest.content_scripts[2].js]; // 第五轮 B：面板模块挪 document_end，相对顺序按 start+end 拼接核
ok(js[0] === 'src/text-core.js', 'loading-dance 已移除，text-core 首载');
ok(isolated.css[0] === 'src/reply-review.css', 'spinner.css 已移除，reply-review.css 首载');
ok(!js.some((p) => p.includes('loading-dance')) && !exists('src/modules/loading-dance/page.js'), 'loading-dance 已完整移除');
const idx = (p) => js.indexOf(p);
ok(!js.some((p) => p.includes('xbti')), 'xbti content script 已移除');
ok(idx('src/workbench.js') === js.length - 1, 'workbench 仍末载');
js.forEach((p) => ok(exists(p), 'content script 存在 ' + p));
isolated.css.forEach((p) => ok(exists(p), 'css 存在 ' + p));
const war = manifest.web_accessible_resources[0].resources;
['icons/tpl-surprise.png', 'icons/draft-spirits.png', 'icons/loading-spirits.png'].forEach((p) =>
  ok(war.includes(p), 'WAR 含 ' + p));
ok(!war.some((p) => p.includes('xbti') || p.includes('loading-dance')), 'WAR 无 xbti/loading-dance 资源');
const newFiles = [];
(function walk(d) {
  for (const name of fs.readdirSync(path.join(ROOT, d))) {
    const rel = d + '/' + name;
    if (fs.statSync(path.join(ROOT, rel)).isDirectory()) walk(rel);
    else if (/\.(js|css)$/.test(name)) newFiles.push(rel);
  }
})('src/premium');
for (const f of newFiles) {
  const body = read(f).split('\n')
    .filter((l) => !/对齐 上游 0\.1\.\d+/.test(l) && !l.trim().startsWith('//'))
    .join('\n');
  ok(!/upstream|蓝 ?V ?大神/i.test(body), '品牌残留零 ' + f);
  ok(!/\bXP\b/.test(body), '命名空间 XP→XAM ' + f);
  ok(!/fetch\s*\([^)]*upstream\.org/.test(body), '无 上游域名 请求 ' + f);
}
ok(!exists('src/modules/payout-feedback/background.js'), 'payout-feedback 已完整删除');
ok(!read('src/background.js').includes('上游域名'), 'background 无 上游域名');
ok(read('tools/sync-load-directory.js').includes('glob 展开'), 'sync-load-directory WAR glob 展开校验');

// 加载冒烟：适配层装配注册表形状锁定（删减后仅 text-core + module-adapter）
const ctx = { console, URL, TextEncoder, setTimeout, clearTimeout, requestAnimationFrame: () => 0,
  chrome: { runtime: { getURL: (p) => 'chrome-extension://x/' + p, id: 'x' } } };
ctx.globalThis = ctx; ctx.window = ctx; ctx.XAM = {};
vm.createContext(ctx);
for (const f of ['src/text-core.js', 'src/module-adapter.js']) vm.runInContext(read(f), ctx, { filename: f });
const X = ctx.XAM;
ok(!X.xbti && !X.payoutHistory && !X.trackingDialog, '已删模块 API 不注册');
ok(typeof X.view.fmtCount === 'function' && typeof X.view.getTimezone === 'function', 'adapter view 依赖齐');
ok(Array.isArray(X.copilot.TEMPLATES) && Array.isArray(X.copilot.QUOTE_STYLES), 'adapter copilot 模板齐');
eq(X.view.fmtCount(123456), '12.3万', 'fmtCount zh 万');

console.log('align 0.1.30 new modules ok', n, 'assertions');
