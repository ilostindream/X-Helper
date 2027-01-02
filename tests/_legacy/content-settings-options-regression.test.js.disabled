/* v1.9.39 回归测试：新增「只看未关注」过滤
 *  需求：开启后首页时间线只保留我未关注账号的推文
 *  口径（用户确认）：保守 —— 只隐藏明确 f === true（我已关注）的推文；
 *                    关系未知 / 自己发的 / 探测不到作者一律保留；仅首页生效
 *  关键点：与流速过滤共用 cellInnerDiv 显隐，两套 dataset 标记必须互相协同；
 *          弹层（#layers）推文不参与；浮层路由沿用上次判定避免闪烁
 * 跑法：node tests/content-settings-options-regression.test.js
 */
'use strict';
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const vm = require('vm');

const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8').replace(/\r\n/g, '\n');
const content = read('src/content.js');
const settingsJs = read('src/settings.js');
const optionsHtml = read('src/options.html');
const optionsJs = read('src/options.js');
const popupHtml = read('src/popup.html');
const popupJs = read('src/popup.js');
const README = read('README.md');
const manifest = JSON.parse(read('manifest.json'));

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

function slice(src, from, to) {
  const a = src.indexOf(from);
  assert.ok(a >= 0, '源码里找不到片段起点：' + from);
  const b = src.indexOf(to, a);
  assert.ok(b > a, '源码里找不到片段终点：' + to);
  return src.slice(a, b);
}

/* ---------- ① 切片：只看未关注全套函数，在 vm 里真实执行 ---------- */
const ufBlock = slice(content, '  let ufLastHome = false;', '  /* ---------- ⑥ 内容屏蔽');
const META = {};
const ctx = {
  console,
  location: { pathname: '/' },
  state: { self: 'me' },
  S: { onlyUnfollowed: true },
  META: META,
  log: () => {},
  maskLogId: (v) => String(v == null ? '' : v)[0] + '***', // 第十八轮 C：log handle 掩码依赖
  document: { querySelectorAll: () => [] },
  isModalArticle: (art) => !!art.__modal
};
vm.createContext(ctx);
ctx.t = ctx.t || ((s) => s); ctx.MC = ctx.MC || { RESTRICTED: ['fake_account', 'timeout', 'suspended'] };
vm.runInContext(ufBlock + `
  function getRel(h) { return META[h] || null; }
  globalThis.__api = { ufHomeScope, shouldHideUnfollowed, unfollowedUnhide, unfollowedFilter };
`, ctx);
const UF = ctx.__api;

function mkArt(o) {
  o = o || {};
  const cell = { style: { display: '' } };
  const art = {
    __cell: cell,
    __modal: !!o.modal,
    dataset: {},
    style: { display: '' },
    closest: (sel) => (sel.indexOf('cellInnerDiv') >= 0 ? cell : null)
  };
  if (o.rateMarked) art.dataset.xamRate = '1';
  if (o.ufMarked) art.dataset.xamUnfollowed = '1';
  return art;
}
function resetEnv(on, pathname) {
  ctx.S = { onlyUnfollowed: on };
  ctx.location.pathname = pathname;
}

META.alice = { f: true, fb: true };      // 已关注 + 互关
META.nofb = { f: true, fb: false };      // 已关注 + 未回关
META.bob = { f: false, fb: false };      // 未关注
META.followme = { f: false, fb: true };  // 关注了我、我没关注 TA
META.carol = { f: null, fb: null };      // 关系未知
META.me = { f: true, fb: false };        // 自己（即使有 f:true 也要豁免）

/* ---------- ② 行为级：保守判定口径 ---------- */
t('shouldHideUnfollowed：只隐藏明确「我已关注」，其余全部保留', () => {
  assert.strictEqual(UF.shouldHideUnfollowed('alice'), true, '互关应隐藏');
  assert.strictEqual(UF.shouldHideUnfollowed('nofb'), true, '未回关应隐藏');
  assert.strictEqual(UF.shouldHideUnfollowed('bob'), false, '未关注应保留');
  assert.strictEqual(UF.shouldHideUnfollowed('followme'), false, '关注了我但我没关注 TA，应保留');
  assert.strictEqual(UF.shouldHideUnfollowed('carol'), false, '关系未知应保留');
  assert.strictEqual(UF.shouldHideUnfollowed('ghost'), false, '无关系记录应保留');
  assert.strictEqual(UF.shouldHideUnfollowed('me'), false, '自己的推文应保留');
  assert.strictEqual(UF.shouldHideUnfollowed(''), false, '探测不到作者应保留');
});

t('ufHomeScope：仅首页生效，浮层路由沿用上次判定', () => {
  const cases = [
    ['/', true], ['/home', true], ['/home?f=live', true],
    ['/compose/post?in_reply_to=123', true], ['/i/web/status/123', true],
    ['/explore', false], ['/jack', false], ['/jack/status/999', false],
    ['/i/lists/42', false], ['/compose/post', false], ['/', true]
  ];
  cases.forEach(([p, want]) => {
    ctx.location.pathname = p;
    assert.strictEqual(UF.ufHomeScope(), want, p + ' 作用域判定错误');
  });
});

t('unfollowedFilter：已关注推文整格隐藏并打标记', () => {
  resetEnv(true, '/home');
  const a = mkArt();
  UF.unfollowedFilter(a, 'alice');
  assert.strictEqual(a.__cell.style.display, 'none');
  assert.strictEqual(a.dataset.xamUnfollowed, '1');
});

t('unfollowedFilter：未关注 / 未知 / 自己 / 无 handle 都不隐藏', () => {
  resetEnv(true, '/home');
  ['bob', 'followme', 'carol', 'ghost', 'me', ''].forEach((h) => {
    const a = mkArt();
    UF.unfollowedFilter(a, h);
    assert.strictEqual(a.__cell.style.display, '', h + ' 不应被隐藏');
    assert.ok(!a.dataset.xamUnfollowed, h + ' 不应被打标记');
  });
});

t('关闭开关 / 离开首页时立即还原', () => {
  resetEnv(true, '/home');
  const a = mkArt();
  UF.unfollowedFilter(a, 'alice');
  assert.strictEqual(a.dataset.xamUnfollowed, '1');
  resetEnv(false, '/home');
  UF.unfollowedFilter(a, 'alice');
  assert.strictEqual(a.__cell.style.display, '', '关闭开关应还原');
  assert.ok(!a.dataset.xamUnfollowed, '关闭开关应清标记');

  const b = mkArt();
  resetEnv(true, '/home');
  UF.unfollowedFilter(b, 'alice');
  ctx.location.pathname = '/jack';
  UF.unfollowedFilter(b, 'alice');
  assert.strictEqual(b.__cell.style.display, '', '离开首页应还原');
  assert.ok(!b.dataset.xamUnfollowed);
});

t('弹层（#layers）里的推文不参与过滤，且清掉旧标记', () => {
  resetEnv(true, '/home');
  const a = mkArt({ modal: true, ufMarked: true });
  a.__cell.style.display = 'none';
  UF.unfollowedFilter(a, 'alice');
  assert.strictEqual(a.__cell.style.display, '', '弹层推文应还原显示');
  assert.ok(!a.dataset.xamUnfollowed, '弹层推文不应保留隐藏标记');
  assert.ok(ufBlock.includes('if (isModalArticle(art))'), '源码缺弹层守卫');
});

t('两套过滤协同：关流速过滤时不能误还原「只看未关注」隐藏的格子', () => {
  const rateBlock = slice(content, '  function rateUnhide(art) {', '  function unhideAllRate() {');
  const rctx = { console };
  vm.createContext(rctx);
  rctx.t = rctx.t || ((s) => s); rctx.MC = rctx.MC || { RESTRICTED: ['fake_account', 'timeout', 'suspended'] };
  vm.runInContext(rateBlock + '\nglobalThis.__rateUnhide = rateUnhide;', rctx);
  const rateUnhide = rctx.__rateUnhide;

  const a = mkArt({ ufMarked: true });
  a.dataset.xamRate = '1';
  a.__cell.style.display = 'none';
  rateUnhide(a);
  assert.strictEqual(a.__cell.style.display, 'none', '只看未关注仍隐藏时应保持隐藏');
  assert.ok(!a.dataset.xamRate);

  const b = mkArt();
  b.dataset.xamRate = '1';
  b.__cell.style.display = 'none';
  rateUnhide(b);
  assert.strictEqual(b.__cell.style.display, '', '无其它标记时应正常还原');
});

t('两套过滤协同：关「只看未关注」时不能误还原流速过滤隐藏的格子', () => {
  const a = mkArt({ rateMarked: true, ufMarked: true });
  a.__cell.style.display = 'none';
  UF.unfollowedUnhide(a);
  assert.strictEqual(a.__cell.style.display, 'none', '流速过滤仍隐藏时应保持隐藏');
  assert.ok(!a.dataset.xamUnfollowed);
  assert.strictEqual(a.dataset.xamRate, '1');
});

/* ---------- ③ 设置归一化 ---------- */
t('settings：onlyUnfollowed 默认关、严格布尔化', () => {
  const sctx = {
    window: {},
    chrome: {
      storage: {
        local: { get: (k, cb) => cb({}), set: (o, cb) => { if (cb) cb(); } },
        onChanged: { addListener: () => {} }
      }
    }
  };
  vm.createContext(sctx);
  sctx.t = sctx.t || ((s) => s); sctx.MC = sctx.MC || { RESTRICTED: ['fake_account', 'timeout', 'suspended'] };
  vm.runInContext(settingsJs, sctx);
  const SET = sctx.window.XAM.settings;
  assert.strictEqual(SET.DEFAULTS.onlyUnfollowed, false, '默认必须关');
  assert.strictEqual(SET.normSettings(null).onlyUnfollowed, false);
  assert.strictEqual(SET.normSettings({ onlyUnfollowed: true }).onlyUnfollowed, true);
  assert.strictEqual(SET.normSettings({ onlyUnfollowed: 'true' }).onlyUnfollowed, false);
  assert.strictEqual(SET.normSettings({ onlyUnfollowed: 1 }).onlyUnfollowed, false);
});

/* ---------- ④ 接入点与文档 ---------- */
t('设置页与弹窗开关都接好，扫描/设置变更都会触发', () => {
  assert.ok(optionsHtml.includes('id="onlyUnfollowed"'), '设置页缺开关');
  assert.ok(optionsHtml.includes('只看未关注'), '设置页缺说明');
  assert.ok(optionsJs.includes("bindToggle('onlyUnfollowed', 'onlyUnfollowed')"), '设置页缺绑定');
  assert.ok(optionsJs.includes("$('onlyUnfollowed').checked"), '设置页缺初始值回填');
  assert.ok(popupHtml.includes('id="qOnlyUnfollowed"'), '弹窗缺快捷开关');
  assert.ok(popupJs.includes("id: 'qOnlyUnfollowed', key: 'onlyUnfollowed'"), '弹窗 FILTERS 缺项');
  assert.ok(content.includes('unfollowedFilter(art, hl);'), '扫描循环缺调用');
  assert.ok(content.includes('if (!S.onlyUnfollowed) unhideAllUnfollowed();'), '设置变更缺批量还原');
  assert.ok(content.includes('return !!(rel && rel.f === true);'), '保守口径被改坏');
});

t('版本与文档一致（动态读 manifest，升版本无需逐个改）', () => {
  assert.ok(/^\d+\.\d+\.\d+$/.test(manifest.version), 'manifest 版本格式异常');
  assert.ok(popupJs.includes("'v" + manifest.version + "'"), 'CHANGELOG 缺当前版本条目');
  assert.ok(README.includes('**当前版本 v' + manifest.version + '**'), 'README 版本行未同步');
  assert.ok(README.includes('**只看未关注**（v1.9.39）'), 'README 缺 v1.9.39 历史功能说明');
});

// 注意：t() 自启动排空队列，文件末尾不要再调 runQueue()（会双链消费导致统计分摊）
