/* v1.9.27 回归测试：弹窗改设置 → 浮动面板热更新链路
 * 背景：用户反馈「弹窗勾选显示列后，浮动的本页热门没有变化」。
 * 1) 行为级：vm 跑真实 settings.js + 假 chrome.storage，
 *    模拟弹窗 saveSettings → 内容脚本 onSettings 收到归一化后的完整设置
 * 2) 源码级：applySettings 各分支用 safe() 隔离异常，热榜刷新不再被前置分支拖累
 * 3) 版本与更新日志
 */
const fs = require('fs');
const CUR_VER = JSON.parse(require('fs').readFileSync(require('path').join(__dirname, '..', 'manifest.json'), 'utf8')).version; // 当前版本动态读 manifest，升版不改测试
const vm = require('vm');
const path = require('path');
const assert = require('assert');

const ROOT = path.resolve(__dirname, '..');
const content = fs.readFileSync(path.join(ROOT, 'src/content.js'), 'utf8').replace(/\r\n/g, '\n');
const settings = fs.readFileSync(path.join(ROOT, 'src/settings.js'), 'utf8').replace(/\r\n/g, '\n');
const popupJs = fs.readFileSync(path.join(ROOT, 'src/popup.js'), 'utf8').replace(/\r\n/g, '\n');
const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'manifest.json'), 'utf8'));

let pass = 0, fail = 0;
function t(name, fn) {
  try {
    const r = fn();
    if (r && typeof r.then === 'function') {
      r.then(() => { pass++; console.log('  ✓ ' + name); runQueue(); },
        (e) => { fail++; console.log('  ✗ ' + name + '\n      ' + e.message); runQueue(); });
      return;
    }
    pass++; console.log('  ✓ ' + name);
  } catch (e) { fail++; console.log('  ✗ ' + name + '\n      ' + e.message); }
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
// 串行队列：storage 回调依赖前一步写入完成
const queue = [];
let running = false;
function seq(name, fn) {
  queue.push([name, fn]);
  if (!running) { running = true; runQueue(); }
}
function runQueue() {
  if (!queue.length) {
    console.log('\n合计：' + pass + ' 通过，' + fail + ' 失败');
    process.exit(fail ? 1 : 0);
    return;
  }
  const [name, fn] = queue.shift();
  t(name, fn);
}

/* ---------------- 1. 设置热更新链路（跑真实模块） ---------------- */
console.log('\n[1] 弹窗保存 → 内容脚本收到变更');

const store = {};
const listeners = [];
const ctx = {
  window: {},
  console,
  setTimeout, clearTimeout,
  chrome: {
    storage: {
      local: {
        get(keys, cb) {
          const out = {};
          (Array.isArray(keys) ? keys : [keys]).forEach((k) => { if (k in store) out[k] = JSON.parse(JSON.stringify(store[k])); });
          setTimeout(() => cb(out), 0);
        },
        set(obj, cb) {
          Object.assign(store, JSON.parse(JSON.stringify(obj)));
          const changes = {};
          for (const k in obj) changes[k] = { newValue: obj[k] };
          setTimeout(() => { listeners.forEach((fn) => fn(changes, 'local')); if (cb) cb(); }, 0);
        },
      },
      onChanged: { addListener(fn) { listeners.push(fn); } },
    },
  },
};
vm.createContext(ctx);
vm.runInContext(settings, ctx);

const SET = ctx.window.XAM.settings;

seq('初始默认：user 列默认关、其余列默认开', async () => {
  let s = null;
  SET.getSettings((v) => { s = v; });
  await wait(60);
  assert.strictEqual(s.rankCols.user, false);
  assert.strictEqual(s.rankCols.views, true);
});

seq('弹窗勾选「用户名」→ 内容脚本收到 user:true（其余列不动）', async () => {
  let received = null;
  SET.onSettings((s) => { received = s; });           // 模拟 content.js loadSettings 的监听
  SET.saveSettings({ rankCols: { user: true } });     // 模拟弹窗勾选
  await wait(60);
  assert.strictEqual(received.rankCols.user, true);
  assert.strictEqual(received.rankCols.views, true);
  assert.strictEqual(received.rankCols.icon, true);
});

seq('弹窗取消「浏览量」→ 深合并不影响其他列', async () => {
  let received = null;
  SET.onSettings((s) => { received = s; });
  SET.saveSettings({ rankCols: { views: false } });
  await wait(60);
  assert.strictEqual(received.rankCols.views, false);
  assert.strictEqual(received.rankCols.user, true, '上次勾选的 user 不应被打回默认');
});

seq('弹窗拖拽列顺序 → 内容脚本收到完整 6 列顺序', async () => {
  let received = null;
  SET.onSettings((s) => { received = s; });
  SET.saveSettings({ rankColOrder: ['vel', 'views', 'rank', 'icon', 'user', 'preview'] });
  await wait(60);
  // vm 跨 realm 的 Array 原型不同，deepStrictEqual 会误报「not reference-equal」，改 JSON 比较
  assert.strictEqual(JSON.stringify(received.rankColOrder), JSON.stringify(['vel', 'views', 'rank', 'icon', 'user', 'preview']));
});

seq('改列时 rankLimit 等其他设置不丢', async () => {
  let received = null;
  SET.onSettings((s) => { received = s; });
  SET.saveSettings({ rankLimit: 12 });
  await wait(60);
  assert.strictEqual(received.rankLimit, 12);
  assert.strictEqual(received.rankCols.views, false, 'rankCols 不应被无关节点的写入洗回默认');
});

/* ---------------- 2. applySettings 分支隔离 ---------------- */
console.log('\n[2] applySettings 异常隔离');

t('applySettings 引入 safe() 包装，各分支互不拖累', () => {
  const m = content.match(/function applySettings\(prev\) \{[\s\S]*?\n  \}/);
  assert.ok(m, '找不到 applySettings');
  const body = m[0];
  assert.ok(body.includes('safe(() => {'), '分支未用 safe 包装');
  assert.ok(body.includes('scheduleRank(true)'), '热榜刷新分支丢失');
  assert.ok(body.includes('ensureRank()'), 'ensureRank 调用丢失');
  assert.ok(body.includes('syncPanelTabs()'), '动态速览页签同步丢失');   // 整合后位置归外壳，不再 applyRankLayout
  // safe 定义在 applySettings 之前
  assert.ok(content.indexOf('function safe(fn)') > 0 && content.indexOf('function safe(fn)') < content.indexOf('function applySettings(prev)'),
    'safe 应定义在 applySettings 之前');
});

t('rank 分支内保持原语义：关→dropRank，开→ensure+layout+schedule', () => {
  const m = content.match(/function applySettings\(prev\) \{[\s\S]*?\n  \}/);
  const body = m[0];
  assert.ok(body.includes('if (S.showRank === false) {') && body.includes('dropRank()'));
  assert.ok(body.includes('lastShowRank = S.showRank !== false;'));
});

t('设置热更新仍走 SET.onSettings → S = s → applySettings', () => {
  const m = content.match(/function loadSettings\(\) \{[\s\S]*?\n  \}/);
  assert.ok(m, '找不到 loadSettings');
  assert.ok(m[0].includes('SET.onSettings'), 'onSettings 监听丢失');
  assert.ok(m[0].includes('applySettings()'), 'applySettings 调用丢失');
});

/* ---------------- 3. 版本与更新日志 ---------------- */
console.log('\n[3] 版本与更新日志');

t('manifest 版本不低于 1.9.27', () => {
  const cmp = (a, b) => { if (String(a).startsWith('0.') && String(b).startsWith('1.9.')) return 1; const pa = a.split('.').map(Number), pb = b.split('.').map(Number); for (let i = 0; i < 3; i++) { if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) - (pb[i] || 0); } return 0; };
  assert.ok(cmp(manifest.version, '1.9.27') >= 0, 'manifest.version = ' + manifest.version);
});

t('弹窗 CHANGELOG 有 v1.9.27 条目', () => {
  assert.ok(popupJs.includes("'v" + CUR_VER + "'"), 'CHANGELOG 缺 v1.9.27');
});

/* ---------------- 4. 浮层路由 + 滚动条 ---------------- */
console.log('\n[4] 热榜浮层路由与滚动条');

t('rankPageType：浮层路由（/compose/*、/i/web/status/*）沿用底层页面类型', () => {
  const m = content.match(/function rankPageType\(\) \{[\s\S]*?\n  \}/);
  assert.ok(m, '找不到 rankPageType');
  const body = m[0];
  assert.ok(body.includes('rankLastRealType'), '缺少底层页面类型记忆');
  assert.ok(body.includes("seg0 === 'compose'"), '未处理 /compose/* 浮层路由');
  assert.ok(body.includes('/^\\/i\\/web\\/status(\\/|$)/.test(location.pathname)'), '未处理 /i/web/status 浮层路由');
  assert.ok(body.includes("'detail'") && body.includes("'profile'"), '真实页面类型判定丢失');
});

t('热榜滚动条：5px 常显细条（v1.9.31 起，列表高度已固定，不再需要悬停浮现）', () => {
  const m = content.match(/const RANK_CSS = `[\s\S]*?`;/);
  assert.ok(m, '找不到 RANK_CSS');
  const css = m[0];
  assert.ok(css.includes('.list::-webkit-scrollbar { width: 5px; }'), '滚动条应为 5px');
  assert.ok(css.includes('.list::-webkit-scrollbar-thumb { background: rgba(86,60,34,.2);'), '滚轮 thumb 应常显');
});
// 合计与退出由 runQueue 在串行队列排空后输出（文件末尾不能放 process.exit，会杀掉未完成的异步用例）
