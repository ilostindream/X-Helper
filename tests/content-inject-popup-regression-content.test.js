/* v1.9.35 回归测试：悬停详情卡「除浏览/速度外互动数全为 —」修复
 *  ① inject.js countsOf 多源取值（legacy → 推文顶层 → 计数容器），兼容字符串数字
 *  ② content.js record() 解绑「互动数必须有 views 才入库」
 *  ③ 新增 domCountsOf / parseCountText，heatMarker 从 X 互动按钮兜底补齐并写回 meta.heat
 *  ④ DOM 兜底构造 d 时用 Object.assign 保留已入库的互动数
 * 跑法：node tests/content-inject-popup-regression-content.test.js
 */
'use strict';
const fs = require('fs');
const CUR_VER = JSON.parse(require('fs').readFileSync(require('path').join(__dirname, '..', 'manifest.json'), 'utf8')).version; // 当前版本动态读 manifest，升版不改测试
const path = require('path');
const assert = require('assert');
const vm = require('vm');

const root = path.join(__dirname, '..');
const content = fs.readFileSync(path.join(root, 'src/content.js'), 'utf8').replace(/\r\n/g, '\n');
const inject = fs.readFileSync(path.join(root, 'src/inject.js'), 'utf8').replace(/\r\n/g, '\n');
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'manifest.json'), 'utf8'));
const popupJs = fs.readFileSync(path.join(root, 'src/popup.js'), 'utf8').replace(/\r\n/g, '\n');

let pass = 0, fail = 0;
const queue = [];
let running = false;
function t(name, fn) {
  queue.push([name, fn]);
  if (!running) { running = true; runQueue(); }
}
function runQueue() {
  if (!queue.length) {
    console.log('\n合计：' + pass + ' 通过，' + fail + ' 失败');
    if (fail) process.exitCode = 1;
    return;
  }
  const [name, fn] = queue.shift();
  Promise.resolve().then(() => fn()).then(() => {
    pass++; console.log('  ✓ ' + name); runQueue();
  }).catch((e) => {
    fail++; console.log('  ✗ ' + name + '\n    ' + (e && e.message)); runQueue();
  });
}

/* ---------- 工具：从源码切出纯函数，在 vm 里真实执行 ---------- */
function slice(src, from, to) {
  const a = src.indexOf(from);
  assert.ok(a >= 0, '源码里找不到片段起点：' + from);
  const b = src.indexOf(to, a);
  assert.ok(b > a, '源码里找不到片段终点：' + to);
  return src.slice(a, b);
}
function runVm(code, exportName) {
  const ctx = { console, P: require('../src/parse-core.js'), window: { XAM: { Text: require('../src/text-core.js'), InsightCore: require('../src/insight-core.js') } } };
  vm.createContext(ctx);
  vm.runInContext(code + '\nglobalThis.__out = ' + exportName + ';', ctx);
  return ctx.__out;
}

const viewsBlock = 'const viewsOf = P.viewsOf;';
const countsBlock = slice(inject, '  const numLoose =', '  // 媒体组：'); // S2-11 解析核委托
const countsOf = runVm(viewsBlock + '\n' + countsBlock, 'countsOf');
const domBlock = slice(content, '  function parseCountText(s) {', '  function heatMarker(art, id) {');
const parseCountText = runVm(domBlock, 'parseCountText');
const domCountsOf = runVm(domBlock, 'domCountsOf');

/* ---------- ① countsOf 多源取值（行为级） ---------- */
t('countsOf：旧结构 legacy 完整时行为不变', () => {
  const L = { favorite_count: 694, retweet_count: 31, reply_count: 89, quote_count: 5, bookmark_count: 12 };
  const t = { legacy: L, views: { count: '593153' } };
  const c = countsOf(L, t);
  assert.strictEqual(c.like, 694);
  assert.strictEqual(c.rt, 31);
  assert.strictEqual(c.rep, 89);
  assert.strictEqual(c.quote, 5);
  assert.strictEqual(c.bm, 12);
  assert.strictEqual(c.view, 593153);
});

t('countsOf：legacy 精简、计数迁到推文顶层时仍能取到（本次根因场景）', () => {
  // X 新版响应：legacy 只保留 full_text/created_at，views 在 t.views.count，
  // 互动计数在 t 顶层 —— 旧写法会从 L 取到全 null，只剩 view 有值
  const L = { full_text: 'hello', created_at: 'Wed Nov 05 00:00:22 +0000 2026' };
  const t = {
    legacy: L,
    views: { count: '593153' },
    favorite_count: 694, retweet_count: 31, reply_count: 89, bookmark_count: 12
  };
  const c = countsOf(L, t);
  assert.strictEqual(c.view, 593153, '浏览量应有值（与截图一致）');
  assert.strictEqual(c.like, 694, '点赞应从顶层取到，不能为 null');
  assert.strictEqual(c.rt, 31, '转推应从顶层取到');
  assert.strictEqual(c.rep, 89, '回复应从顶层取到');
  assert.strictEqual(c.bm, 12, '书签应从顶层取到');
});

t('countsOf：字符串数字、常见别名、metrics 容器均可解析', () => {
  const L = { full_text: 'x' };
  const c = countsOf(L, {
    legacy: L,
    metrics: { favorite_count: '1200', retweet_count: '35' },
    replies: 7, bookmarks: '9'
  });
  assert.strictEqual(c.like, 1200, '字符串数字应解析');
  assert.strictEqual(c.rt, 35, 'metrics 容器应命中');
  assert.strictEqual(c.rep, 7, 'replies 别名应命中');
  assert.strictEqual(c.bm, 9, 'bookmarks 别名应命中');
});

t('countsOf：只有浏览量时返回对象但互动项为 null（下游必须能兜底）', () => {
  const L = { full_text: 'x' };
  const c = countsOf(L, { legacy: L, views: { count: '593153' } });
  assert.ok(c, '有浏览量时不应返回 null');
  assert.strictEqual(c.view, 593153);
  assert.strictEqual(c.like, null);
  assert.strictEqual(c.rt, null);
  assert.strictEqual(c.rep, null);
  assert.strictEqual(c.bm, null);
});

t('countsOf：完全无计数时返回 null', () => {
  const L = { full_text: 'x' };
  assert.strictEqual(countsOf(L, { legacy: L }), null);
});

/* ---------- ② parseCountText（行为级） ---------- */
t('parseCountText：千分位 / 中文万 / 英文 K·M / 中文标签 / 无数字', () => {
  assert.strictEqual(parseCountText('1,234'), 1234);
  assert.strictEqual(parseCountText('1.2万'), 12000);
  assert.strictEqual(parseCountText('59万'), 590000);
  assert.strictEqual(parseCountText('1.2K'), 1200);
  assert.strictEqual(parseCountText('3.4M'), 3400000);
  assert.strictEqual(parseCountText('89 回复、回复'), 89);
  assert.strictEqual(parseCountText('694 Likes. Like'), 694);
  assert.strictEqual(parseCountText('回复'), null, '无数字不得猜 0');
  assert.strictEqual(parseCountText(''), null);
  assert.strictEqual(parseCountText(null), null);
});

t('domCountsOf：假 DOM 里读出点赞/转推/回复，书签无数字则留空', () => {
  const labels = {
    '[data-testid="like"], [data-testid="unlike"]': '694 个赞、喜欢',
    '[data-testid="retweet"], [data-testid="unretweet"]': '31 转推、转推',
    '[data-testid="reply"]': '89 条回复',
    '[data-testid="bookmark"], [data-testid="removeBookmark"]': '书签'
  };
  const art = {
    querySelectorAll: (sel) => (labels[sel] ? [{
      closest: () => art,
      getAttribute: (k) => (k === 'aria-label' ? labels[sel] : null),
      querySelector: () => null,
      textContent: ''
    }] : [])
  };
  // X 的书签按钮原生不显示数字，不允许猜 0
  // 注：vm 里创建的对象原型与主 context 不同，不能用 deepStrictEqual
  const r = domCountsOf(art);
  assert.strictEqual(r.l, 694);
  assert.strictEqual(r.rt, 31);
  assert.strictEqual(r.rp, 89);
  assert.ok(!('bm' in r), '书签按钮无数字时不得填 0');
});

t('domCountsOf：aria-label 无数字时回退按钮内文本，中文缩写可解析', () => {
  const art = {
    querySelectorAll: (sel) => (sel.indexOf('like') >= 0 ? [{
      closest: () => art,
      getAttribute: () => '喜欢',
      querySelector: () => ({ textContent: '1.2万' }),
      textContent: '1.2万'
    }] : [])
  };
  const r = domCountsOf(art);
  assert.strictEqual(r.l, 12000);
  assert.strictEqual(Object.keys(r).length, 1, '只应解析出点赞一项');
});

/* ---------- ③ 代码结构：三处修复都在位 ---------- */
t('record()：互动数已与 views 解绑，仅 counts 到达也能入库', () => {
  assert.ok(content.includes('const hasCounts ='), '缺 hasCounts 判定');
  assert.ok(content.includes('if (hasViews || hasCounts)'), '缺解绑后的合并分支');
  assert.ok(!content.includes("if (typeof it.views === 'number' && it.views >= 0) {"),
    '仍在用「必须有 views」的旧绑定写法');
  assert.ok(content.includes('else if (prev && typeof prev.v === \'number\') rec.v = prev.v;'),
    '仅 counts 到达时应保留已有的浏览量');
});

t('heatMarker：新增 DOM 互动数兜底，补齐后写回 meta.heat', () => {
  assert.ok(content.includes('function domCountsOf(art)'), '缺 domCountsOf');
  assert.ok(content.includes('function parseCountText(s)'), '缺 parseCountText');
  assert.ok(content.includes('const dc = domCountsOf(art);'), 'heatMarker 未调用 domCountsOf');
  const hm = content.slice(content.indexOf('  function heatMarker(art, id) {'), content.indexOf('  /* ---------- 附加功能'));
  assert.ok(hm.includes("['l', 'rt', 'rp', 'bm']"), '缺互动数补齐循环');
  assert.ok(hm.includes('needFill') && hm.includes('idKey && needFill'),
    '缺「互动数已齐就跳过 DOM 查询」守卫，高频扫描会白做 4 次选择器');
  assert.ok(hm.includes('scheduleMetaSave()'), '补齐后未写回 meta.heat 持久化');
  assert.ok(hm.includes("meta.heat[idKey] !== d"), '缺 DOM 兜底结果落到 meta.heat 的分支');
  assert.ok(hm.includes('Object.assign({}, d || {}, { v: dom.views, ts: dom.ts })'),
    'DOM 兜底必须用 Object.assign 保留已入库的互动数，不能硬覆盖为 {v,ts}');
});

t('domCountsOf：按钮选择器覆盖 like/retweet/reply/bookmark 及已操作态', () => {
  const dm = content.slice(content.indexOf('  function domCountsOf(art) {'), content.indexOf('  function heatMarker(art, id) {'));
  for (const id of ['like', 'unlike', 'retweet', 'unretweet', 'reply', 'bookmark', 'removeBookmark']) {
    assert.ok(dm.includes('data-testid="' + id + '"'), '缺选择器 ' + id);
  }
  assert.ok(dm.includes('aria-label'), '应优先从 aria-label 读数字');
  assert.ok(dm.includes('app-text-transition-container'), '应有按钮内文本兜底');
  assert.ok(dm.includes("closest('article[data-testid=\"tweet\"]') === art"),
    '缺 article 归属守卫，会误读引用推文的按钮');
});

t('inject.js：countsOf 使用多源 srcs 与宽松数字解析', () => {
  assert.ok(inject.includes('numLoose'), '缺宽松数字解析');
  const pc = require('fs').readFileSync(require('path').join(__dirname, '..', 'src/parse-core.js'), 'utf8');
  assert.ok(pc.includes('countsOf'), '缺多源取值（S2-11 解析核）');
  assert.ok(pc.includes('favourites_count') && pc.includes('repost_count'),
    '缺新版字段别名');
});

/* ---------- ④ 版本 ---------- */
t('版本：manifest 与 popup CHANGELOG 一致，且含 v1.9.35 历史条目', () => {
  // 动态断言：升版本时无需再逐个改历史测试
  assert.ok(/^\d+\.\d+\.\d+$/.test(manifest.version), 'manifest 版本格式异常');
  assert.ok(popupJs.includes("'v" + manifest.version + "'"), 'CHANGELOG 缺当前版本条目');
  assert.ok(popupJs.includes("'v" + CUR_VER + "'"), 'popup CHANGELOG 缺 v1.9.35');
});
// 队列由 t() 首次调用自启动并串行排空；文件末尾不可再调 runQueue()，
// 否则两条链并行消费同一队列，会打印两次「合计」且断言统计被分摊
