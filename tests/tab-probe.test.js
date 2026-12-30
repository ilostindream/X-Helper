/* v1.9.72 回归：关系手帐「找不到 X 标签页」BUG
 * 根因：manifest 无 tabs 权限、host_permissions 不含 x.com，
 *       chrome.tabs.query() 返回的 tab 没有 url 字段，旧代码靠 URL 正则永远匹配不到。
 * 修复：改为向所有 tab 广播 ping，只有注入了助手 content script 的 X 页面会回 ok。
 * 零依赖：vm 真跑 findXTab 切片 + 源码级接线检查
 */
const fs = require('fs');
const vm = require('vm');
const path = require('path');
const assert = require('assert');

const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8').replace(/\r\n/g, '\n');
const optionsJs = read('src/options.js');
const manifest = JSON.parse(read('manifest.json'));

let pass = 0, fail = 0;
function t(name, fn) {
  try { fn(); pass++; process.stdout.write('.'); }
  catch (e) { fail++; console.log('\n✗ ' + name + '\n  ' + e.message); }
}

/* ---- vm 真跑 findXTab ---- */
const s = optionsJs.indexOf('    // v1.9.72：manifest 无 tabs 权限');
const e = optionsJs.indexOf('    function cmd(payload, cb) {');
assert.ok(s >= 0 && e > s, 'findXTab 切片标记缺失');
const FIND_SRC = optionsJs.slice(s, e) + '\nthis.__findXTab = findXTab;';

let mockTabs = [];
let xTabOk = [];         // 会回 ping 的 tab id 列表（v1.9.87：可以有多个）
let xTabPath = {};       // tab id -> 当前路径（用于「优先选列表页」判定）
let pingCount = 0;
const ctx = {
  console,
  chrome: {
    runtime: { lastError: null },
    tabs: {
      // 关键：故意不返回 url，复现无 tabs 权限的真实环境
      query: (q, cb) => cb(mockTabs.map((id) => ({ id }))),
      sendMessage: (id, msg, cb) => {
        if (msg && msg.cmd === 'ping') {
          pingCount++;
          if (xTabOk.indexOf(id) >= 0) cb({ ok: true, enabled: true, path: xTabPath[id] || '/' });
          else cb(undefined); // 无接收端
        } else cb({ ok: true });
      }
    }
  },
  xTabId: null
};
vm.createContext(ctx);
vm.runInContext(FIND_SRC, ctx);
const findXTab = ctx.__findXTab;
const run = () => { let r = 'unset'; findXTab((id) => { r = id; }); return r; };

console.log('\n--- findXTab 行为测试 ---');

t('标签页无 url 字段时，仍通过 ping 找到 X 页面', () => {
  ctx.xTabId = null; mockTabs = [1, 42, 7]; xTabOk = [42]; xTabPath = {}; pingCount = 0;
  assert.strictEqual(run(), 42);
  assert.strictEqual(pingCount, 3, '应向全部标签页广播');
});

t('没有任何 X 页面响应时返回 null', () => {
  ctx.xTabId = null; mockTabs = [1, 7]; xTabOk = [null]; xTabPath = {}; pingCount = 0;
  assert.strictEqual(run(), null);
  assert.strictEqual(pingCount, 2);
});

t('缓存命中也重新探测（否则先开粉丝页再重试，永远选到旧标签）', () => {
  ctx.xTabId = 42; mockTabs = [1, 42]; xTabOk = [42]; xTabPath = {}; pingCount = 0;
  assert.strictEqual(run(), 42);
  assert.strictEqual(pingCount, 2, 'v1.9.87 起不再用缓存短路，应重新广播');
});

t('同时有首页和粉丝页时，优先选粉丝页（滚动补齐只在列表页生效）', () => {
  ctx.xTabId = 42; mockTabs = [42, 9]; xTabOk = [42, 9];
  xTabPath = { 42: '/home', 9: '/someone/followers' }; pingCount = 0;
  assert.strictEqual(run(), 9);
});

t('缓存的 tab 已关闭时重新探测', () => {
  ctx.xTabId = 42; mockTabs = [1, 9]; xTabOk = [9]; xTabPath = {}; pingCount = 0;
  assert.strictEqual(run(), 9);
  assert.strictEqual(pingCount, 2);
});

console.log('\n--- 源码级接线检查 ---');

t('findXTab 不再依赖 tab.url 正则', () => {
  assert.ok(FIND_SRC.indexOf('x.url') < 0, '仍在使用 url 字段');
  assert.ok(FIND_SRC.indexOf('cmd: \'ping\'') >= 0, '未广播 ping');
});

t('两处提示语已改为可操作指引', () => {
  assert.ok(optionsJs.indexOf('没有找到已加载助手的 X 标签页') >= 0);
  assert.ok(optionsJs.indexOf('没有找到已打开的 X 标签页') < 0, '旧提示语仍残留');
});

t('发送失败会清缓存并如实报错', () => {
  assert.ok(optionsJs.indexOf('X 标签页已失效，请刷新页面后重试') >= 0);
  assert.ok(optionsJs.indexOf('if (err) { // tab 已关闭/导航') >= 0);
});

t('权限保持现状（无 tabs 权限、x.com 不在 host_permissions）', () => {
  assert.ok(manifest.permissions.indexOf('tabs') < 0, '不应新增 tabs 权限');
  assert.ok(!manifest.host_permissions.some((h) => /x\.com|twitter\.com/.test(h)), '不应新增 X 站点 host 权限');
});

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
