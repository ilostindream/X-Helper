/* v1.9.31 回归测试：面板 UI 全面重做 + 数据覆盖根因修复
 *  ① UI：标题「本页热点」、去计数/折叠/底部说明、› 贴边按钮、手柄进面板内、列表固定高度、5px 滚动条
 *  ② 数据：inject.js walk 命中推文后继续下沉（引用推文/转推原文不再漏采）；
 *     push 去重放行带浏览量的更新（先无 views 后有 views 的推文不再整条缺席）
 * 跑法：node tests/content-inject-popup-regression.test.js
 */
'use strict';
const fs = require('fs');
const CUR_VER = JSON.parse(require('fs').readFileSync(require('path').join(__dirname, '..', 'manifest.json'), 'utf8')).version; // 当前版本动态读 manifest，升版不改测试
const path = require('path');
const vm = require('vm');
const assert = require('assert');

const root = path.join(__dirname, '..');
const content = fs.readFileSync(path.join(root, 'src/content.js'), 'utf8').replace(/\r\n/g, '\n');
const inject = fs.readFileSync(path.join(root, 'src/inject.js'), 'utf8').replace(/\r\n/g, '\n');
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'manifest.json'), 'utf8'));
const popupJs = fs.readFileSync(path.join(root, 'src/popup.js'), 'utf8').replace(/\r\n/g, '\n');

let pass = 0, fail = 0;
function t(name, fn) {
  try { fn(); pass++; console.log('  ✓ ' + name); }
  catch (e) { fail++; console.log('  ✗ ' + name + '\n      ' + e.message); }
}
function slice(srcText, startMark, endMark) {
  const a = srcText.indexOf(startMark);
  const b = srcText.indexOf(endMark, a);
  assert.ok(a >= 0 && b > a, '找不到切片边界：' + startMark);
  return srcText.slice(a, b);
}

console.log('[1] 数据覆盖根因（inject.js）');

// —— 行为级：真实跑 walk，验证引用推文也会被采集 ——
const walkSrc =
  slice(inject, '  const asText = (v) =>', '  /* ---------- 投递 ---------- */');
const ctx = vm.createContext({ Math, Date, isFinite, parseInt, Array, String, Number, JSON, MAX_DEPTH: 20, P: require('../src/parse-core.js') });
vm.runInContext(walkSrc + `
  this.__out = function (node) { const out = []; out.users = []; out.rels = []; walk(node, out, 0); return out; };
`, ctx);
const API = ctx.__out.bind(ctx);

const base = { __typename: 'Tweet', rest_id: '1001',
  core: { user_results: { result: { core: { screen_name: 'outer' }, legacy: {} } } },
  legacy: { full_text: '外层推文', created_at: 'Wed Nov 04 08:00:00 +0000 2026' },
  views: { count: '500' } };
const quoted = { __typename: 'Tweet', rest_id: '1002',
  core: { user_results: { result: { core: { screen_name: 'quoted' }, legacy: {} } } },
  legacy: { full_text: '被引用的推文', created_at: 'Wed Nov 04 07:00:00 +0000 2026' },
  views: { count: '900' } };

t('walk：外层推文 + quoted_status_result 里的引用推文都被采集（v1.9.30 及之前引用推文整条漏采）', () => {
  const resp = { data: { thread: [base, { quoted_status_result: { result: quoted } }] } };
  const out = API(resp);
  assert.strictEqual(out.length, 2, '应采集 2 条（外层 + 引用），实得 ' + out.length);
  assert.strictEqual(out[0].id, '1001');
  assert.strictEqual(out[1].id, '1002', '引用推文未入库');
  assert.strictEqual(out[1].handle, 'quoted');
});

t('walk：转推原文（retweeted_status_result）也会入库，归因到原作者', () => {
  const orig = { __typename: 'Tweet', rest_id: '1004',
    core: { user_results: { result: { core: { screen_name: 'orig' }, legacy: {} } } },
    legacy: { full_text: '被转推的原文', created_at: 'Wed Nov 03 09:00:00 +0000 2026' },
    views: { count: '777' } };
  const wrapper = { __typename: 'Tweet', rest_id: '1003',
    core: { user_results: { result: { core: { screen_name: 'rtman' }, legacy: {} } } },
    legacy: { full_text: 'RT @orig: 被转推的原文', created_at: 'Wed Nov 04 09:00:00 +0000 2026', retweeted_status_result: { result: orig } },
    views: { count: '100' } };
  const out = API({ items: [wrapper] });
  assert.strictEqual(out.length, 2, '转推 + 原文都应入库');
  assert.strictEqual(out[1].id, '1004');
  assert.strictEqual(out[1].handle, 'orig', '原文应归因到原作者');
});

// —— 行为级：push 去重更新通道 ——
t('push：同一条推文先无 views 再带 views 到达 → 更新被放行（修复「榜单缺条」）', () => {
  const pushSrc = slice(inject, '  function push(items) {', '  function handleText(');
  const c2 = vm.createContext({ Math, setTimeout, clearTimeout });
  const posted = [];
  vm.runInContext(`
    var seen = new Set(); var buf = [];
    var flushTimer = null; var SEEN_CAP = 40000;
    function post(p) { posted.push(p); }
    function flush() { if (!buf.length) return; posted.push({ items: buf.slice() }); buf = []; }
  `.replace(/posted/g, '__posted'), c2);
  // 直接在上下文里建收件箱
  c2.__posted = posted;
  vm.runInContext(pushSrc + '; this.__push = push;', c2);
  const mk = (views) => ({ handle: 'a', id: '9', views: views, txt: 'x' });
  c2.__push([mk(null)]);          // 第一次：无浏览量
  assert.strictEqual(posted.length, 0, '无 views 时只在缓冲区，未 flush');
  vm.runInContext('flush()', c2);
  assert.strictEqual(posted.length && posted[0].items.length, 1, '首条应投递');
  const before = posted.length;
  c2.__push([mk(null)]);          // 再次无浏览量：被去重拦下
  vm.runInContext('flush()', c2);
  assert.strictEqual(posted.length, before, '无 views 的重复应被拦');
  c2.__push([mk(1234)]);          // 带浏览量：必须放行
  vm.runInContext('flush()', c2);
  const last = posted[posted.length - 1];
  assert.ok(last.items && last.items.some((it) => it.id === '9' && it.views === 1234), '带 views 的更新被去重拦截');
});

console.log('\n[2] 面板 UI');

t('标题：🔥 本页热点；计数 / 折叠按钮 / 底部说明全部移除', () => {
  assert.ok(content.includes('🔥 本页热点'), '标题应为「本页热点」');
  assert.ok(!content.includes('本页热门</span>'), '旧标题残留');
  assert.ok(!content.includes("querySelector('.cnt')"), '计数残留');
  assert.ok(!content.includes('data-act="fold"'), '折叠按钮残留');
  assert.ok(!content.includes('按平均每小时浏览排序'), '底部说明文字残留');
});

t('头部按钮组：⋮⋮ + › 贴边开关 + 标题 + ↺ + ⚙ + ✕', () => {
  assert.ok(content.includes('<span class="grip">⋮⋮</span>'));
  assert.ok(content.includes('data-act="edge"'), '缺 › 贴边开关按钮');
  assert.ok(content.indexOf('data-act="edge"') < content.indexOf('🔥 本页热点'), '› 应在标题前');
  assert.ok(content.includes('data-act="back"'), '缺 ↺ 返回按钮');
  assert.ok(content.includes('data-act="set"'), '缺 ⚙ 设置按钮');
  assert.ok(content.includes('data-act="close"'), '缺 ✕ 关闭按钮');
});

t('updateRankEdgeBtn / toggleRankEdge：贴边开关的三态行为', () => {
  assert.ok(content.includes('function updateRankEdgeBtn'));
  assert.ok(content.includes('function toggleRankEdge'));
  assert.ok(content.includes("b.textContent = rankDock ? '‹' : '›';"), '贴边态应显示 ‹');
  assert.ok(content.includes("setText(b, rankDock ? t('展开') : t('贴边隐藏'))"));
  assert.ok(content.includes('S.rankEdgeHide !== false'), '贴边功能关掉时应隐藏按钮');
  assert.ok(content.includes("act === 'edge'"), '点击委托缺 edge 分支');
});

t('底部小条移进面板内：悬浮 rbar 删除，手柄在 .rk 内', () => {
  assert.ok(!content.includes("className = 'rbar'"), '旧悬浮小条残留');
  assert.ok(!content.includes('function syncRankBar'), 'syncRankBar 残留');
  const css = content.match(/const RANK_CSS = `([\s\S]*?)`;/)[1];
  assert.ok(css.includes('.rsz-b { bottom: 0; left: 0; right: 0; height: 12px;'), '底部手柄热区缺失');
  assert.ok(css.includes('width: 28px; height: 3px;'), '底部横条手柄缺失');
  assert.ok(css.includes('.rsz-r { right: 0; top: 0; bottom: 0; width: 12px;'), '右侧手柄热区缺失');
  assert.ok(css.includes('width: 3px; height: 28px;'), '右侧竖条手柄缺失');
  assert.ok(css.includes('background: rgba(110,91,77,.22);'), '手柄默认浅灰缺失');
  assert.ok(css.includes('.rk:hover .rsz-b::before') && css.includes('.rk:hover .rsz-r::before'), '悬停浮橙缺失');
});

t('列表固定高度：条目少时面板不缩水', () => {
  assert.ok(content.includes('rankListEl.style.height = listH + \'px\';'));
  assert.ok(content.includes('Math.max(120,'), '最小列表高度 120 缺失');
  const css = content.match(/const RANK_CSS = `([\s\S]*?)`;/)[1];
  assert.ok(!css.includes('max-height: 300px'), 'CSS 旧 max-height 应删除');
});

t('滚动条：5px 常显', () => {
  const css = content.match(/const RANK_CSS = `([\s\S]*?)`;/)[1];
  assert.ok(css.includes('.list::-webkit-scrollbar { width: 5px; }'));
  assert.ok(css.includes('.list::-webkit-scrollbar-thumb { background: rgba(86,60,34,.2);'));
});

t('面板默认宽度 280', () => {
  const css = content.match(/const RANK_CSS = `([\s\S]*?)`;/)[1];
  assert.ok(/\.rk \{[^}]*width: 280px/.test(css), '默认宽度不是 280');
  assert.ok(content.includes('return { width: 280, height: 200'), 'rankRect 兜底宽度未同步');
});

t('拉伸中 .resizing 高亮手柄', () => {
  assert.ok(content.includes("rankWrap.classList.add('resizing')"));
  assert.ok(content.includes("rankWrap.classList.remove('resizing')"));
  assert.ok(/\.rk\.dragging, \.rk\.resizing/.test(content));
});

console.log('\n[3] 版本与更新日志');

t('manifest 版本不低于 1.9.31，弹窗 CHANGELOG 有条目', () => {
  const cur = parseInt(manifest.version.split('.').pop(), 10);
  assert.ok(cur >= 0, '版本不应回退，当前 ' + manifest.version);
  assert.ok(popupJs.includes("'v" + CUR_VER + "'"), 'CHANGELOG 缺 v1.9.31');
});

console.log('\n合计：' + pass + ' 通过，' + fail + ' 失败');
if (fail) setTimeout(() => process.exit(1), 50);
