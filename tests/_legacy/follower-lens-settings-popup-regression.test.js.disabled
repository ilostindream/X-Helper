/* v1.9.64 回归测试：修复「下拉看评论到某个阶段，页面左侧堆出几十行用户透镜徽标」
 *  根因：flLayout 默认 below → placeBelow 用 row.after(line) 把徽标行插到 article 之外；
 *        headerRow 只按「向上三层 + flex 方向」猜插入点，可能命中布局外层容器；
 *        placed 以 User-Name 元素为 WeakMap 键，X 虚拟列表回收节点后旧行无人清理。
 *  覆盖：插入点收紧、失败时不移动 badge、回收 N 轮不累积、孤儿清理幂等且不误删、版本同步。
 *  跑法：node tests/follower-lens-settings-popup-regression.test.js
 */
'use strict';
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const vm = require('vm');

const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8').replace(/\r\n/g, '\n');
const fl = read('src/follower-lens.js');
const settings = read('src/settings.js');
const manifest = JSON.parse(read('manifest.json'));
const CHANGELOG = read('CHANGELOG.md');
const popupJs = read('src/popup.js');
const README = read('README.md');
const STORE = read('LISTING.md');
const mobileManifest = JSON.parse(read('mobile-ai/manifest.json'));

const queue = [];
let pass = 0, fail = 0, running = false;
function t(name, fn) { queue.push([name, fn]); if (!running) { running = true; runQueue(); } }
function runQueue() {
  if (!queue.length) {
    console.log('\n合计：' + pass + ' 通过，' + fail + ' 失败');
    if (fail) process.exitCode = 1;
    return;
  }
  const [name, fn] = queue.shift();
  Promise.resolve().then(() => fn()).then(() => {
    pass++; console.log('  ✓ ' + name); runQueue();
  }, (e) => {
    fail++; console.log('  ✗ ' + name + '\n      ' + e.message); runQueue();
  });
}
console.log('[v1.9.64] 用户透镜孤儿徽标行：插入点收紧 + 每轮清理');

/* ---------------- 极简 DOM mock ---------------- */
class El {
  constructor(tag) {
    this.tag = tag; this.children = []; this.parent = null;
    this.className = ''; this.dataset = {}; this.style = {}; this._cs = {}; this.attrs = {};
  }
  get parentElement() { return this.parent; }
  get isConnected() { let n = this; while (n.parent) n = n.parent; return n === domRoot; }
  append(c) {
    if (c.parent) { const i = c.parent.children.indexOf(c); if (i >= 0) c.parent.children.splice(i, 1); }
    c.parent = this; this.children.push(c); return c;
  }
  after(n) {
    const p = this.parent; if (!p) return;
    if (n.parent) { const i = n.parent.children.indexOf(n); if (i >= 0) n.parent.children.splice(i, 1); }
    const i = p.children.indexOf(this); n.parent = p; p.children.splice(i + 1, 0, n);
  }
  remove() {
    if (this.parent) { const i = this.parent.children.indexOf(this); if (i >= 0) this.parent.children.splice(i, 1); this.parent = null; }
  }
  contains(n) { let p = n; while (p) { if (p === this) return true; p = p.parent; } return false; }
  closest(sel) {
    let n = this;
    const sels = sel.split(',').map((s) => s.trim()).filter(Boolean);
    while (n) { if (sels.some((s) => match(n, s))) return n; n = n.parent; }
    return null;
  }
  getBoundingClientRect() { return { top: 0, bottom: 100, left: 0, right: 100 }; }
  get clientWidth() { return 100; }
  get scrollWidth() { return 100; }
  addEventListener() {}
  setAttribute(k, v) { this.attrs[k] = String(v); } // S5-03 placeBelow 标 data-xam-owned
  querySelectorAll(sel) {
    const out = [];
    const walk = (n) => { for (const c of n.children) { if (match(c, sel)) out.push(c); walk(c); } };
    walk(this); return out;
  }
}
function match(el, sel) {
  if (sel === '*') return true;
  if (sel.startsWith('.')) return el.className.split(' ').indexOf(sel.slice(1)) >= 0;
  const m = sel.match(/^(\w+)\[data-testid="([^"]+)"\]$/);
  if (m) return el.tag === m[1] && el.attrs['data-testid'] === m[2];
  const m2 = sel.match(/^\[data-testid="([^"]+)"\]$/);
  if (m2) return el.attrs['data-testid'] === m2[1];
  return el.tag === sel;
}
let domRoot = new El('html');
const document = {
  createElement: (tag) => new El(tag),
  querySelectorAll: (sel) => domRoot.querySelectorAll(sel),
  documentElement: domRoot
};
const getComputedStyle = (el) => Object.assign({ display: 'block', flexDirection: 'row' }, el._cs || {});

/* ---------------- 真实代码切片 ---------------- */
const core0 = fl.indexOf('  // 头部整行：名字区 + 其它小标 + 菜单');
const core1 = fl.indexOf('  // 关注 / 粉丝列表里的用户行');
const coreSrc = fl.slice(core0, core1);           // headerRow / crowded / placeBelow / decorateTweet
const prune0 = fl.indexOf('  const FL_HOST_SEL');
const prune1 = fl.indexOf('  function decorateAll(', prune0); // S5-03 decorateAll 已带 dirty 参数
const pruneSrc = fl.slice(prune0, prune1);         // FL_HOST_SEL / pruneOrphans
assert.ok(core0 >= 0 && core1 > core0 && prune0 >= 0 && prune1 > prune0, '真实代码切片锚点失效');

const stub = `
const handleOf = () => 'testhandle';
const users = new Map([['testhandle', { followers: 22744 }]]);
const sigOf = () => 'same-sig';
const buildBadge = () => { const w = document.createElement('span'); w.className = 'xamfl-badge'; return { wrap: w }; };
const S = { flLayout: 'below' };
`;
const ctx = { console, document, getComputedStyle, WeakMap, Map };
vm.createContext(ctx);
vm.runInContext(stub + '\n' + coreSrc + '\n' + pruneSrc +
  '\nthis.decorateTweet = decorateTweet; this.pruneOrphans = pruneOrphans; this.placeBelow = placeBelow;', ctx);
const { decorateTweet, pruneOrphans } = ctx;

// 合法结构：row 的父节点 host 位于 article 内 → 徽标行随 article 一起被回收
function makeTree(hostInsideArticle) {
  domRoot = new El('html');
  const art = new El('article'); art.attrs['data-testid'] = 'tweet';
  const host = new El('div');
  const row = new El('div');
  const mid = new El('div');
  const un = new El('div'); un.attrs['data-testid'] = 'User-Name';
  if (hostInsideArticle) {
    // html → article → host → row → mid → un
    // headerRow 取的是 un 的第三层父（host），其父（article）须为 column flex
    domRoot.append(art); art.append(host); host.append(row); row.append(mid); mid.append(un);
    host._cs = { display: 'flex', flexDirection: 'row' };
    art._cs = { flexDirection: 'column' };
  } else {
    // html → host → row → mid → article → un （旧实现会命中 row，把行插到 article 外）
    domRoot.append(host); host.append(row); row.append(mid); mid.append(art); art.append(un);
    row._cs = { display: 'flex', flexDirection: 'row' };
    host._cs = { flexDirection: 'column' };
  }
  return { art, host, row, un };
}

t('静态：placeBelow 要求插入点父节点位于 article 内，且校验在移动 badge 之前', () => {
  const i = fl.indexOf('function placeBelow(');
  const j = fl.indexOf('  const placed =', i);
  const seg = fl.slice(i, j > i ? j : i + 800);
  assert.ok(seg.indexOf("un.closest('article')") >= 0, '缺 un.closest(article) 判定');
  assert.ok(seg.indexOf('art.contains(host)') >= 0, '缺「插入点父节点在 article 内」判定');
  const guard = seg.indexOf('if (!art || !host || !art.contains(host)) return null;');
  const moved = seg.indexOf('line.append(badge);');
  assert.ok(guard >= 0 && moved > guard, '校验必须在 line.append(badge) 之前，否则失败时 badge 被移进游离 div');
});

t('静态：decorateAll 节流 pruneOrphans，cleanup 仍只在关闭总开关时调用', () => {
  const i = fl.indexOf('function decorateAll('); // S5-03 脏集路径孤儿清理节流 2s，全量照常
  const seg = fl.slice(i, fl.indexOf('function cleanup()', i));
  assert.ok(seg.indexOf('pruneOrphans()') >= 0, '缺每轮孤儿清理');
  assert.ok(seg.indexOf('if (!S || !S.flEnabled) { cleanup(); return; }') >= 0, '关闭开关时仍须全量清理');
  assert.ok(fl.indexOf('function pruneOrphans()') >= 0, '缺 pruneOrphans 定义');
  assert.ok(fl.indexOf("'article, [data-testid=\"UserCell\"], [data-testid=\"UserName\"]'") >= 0, '宿主选择器被改');
  const p = fl.slice(prune0, prune1);
  assert.ok(p.indexOf(".xamfl-line") >= 0 && p.indexOf('.xamfl-badge') >= 0, '两类孤儿都要清');
});

t('行为：合法结构下徽标行插在 article 内部', () => {
  const { art, un } = makeTree(true);
  decorateTweet(un);
  const lines = domRoot.querySelectorAll('.xamfl-line');
  assert.strictEqual(lines.length, 1, '应生成 1 行徽标');
  assert.ok(lines[0].closest('article') === art, '徽标行必须位于 article 内，才能随虚拟列表一起回收');
});

t('行为：插入点落在 article 外时回退行内挂载，badge 不会消失', () => {
  const { un } = makeTree(false);
  decorateTweet(un);
  assert.strictEqual(domRoot.querySelectorAll('.xamfl-line').length, 0, '不得在推文外创建徽标行');
  const badges = domRoot.querySelectorAll('.xamfl-badge');
  assert.strictEqual(badges.length, 1, '徽标必须回退挂到 User-Name 内');
  assert.ok(badges[0].parent === un, '徽标应直接挂在 User-Name 内');
});

t('行为：模拟 X 虚拟列表回收 8 轮，页面残留徽标行始终为 0', () => {
  domRoot = new El('html');
  const counts = [];
  for (let i = 0; i < 8; i++) {
    const { art, un } = (() => {
      const a = new El('article'); a.attrs['data-testid'] = 'tweet'; a._cs = { flexDirection: 'column' };
      const h = new El('div'); h._cs = { display: 'flex', flexDirection: 'row' };
      const r = new El('div');
      const m = new El('div');
      const u = new El('div'); u.attrs['data-testid'] = 'User-Name';
      domRoot.append(a); a.append(h); h.append(r); r.append(m); m.append(u);
      return { art: a, un: u };
    })();
    decorateTweet(un);
    art.remove();                       // X 回收该推文节点
    counts.push(domRoot.querySelectorAll('.xamfl-line').length);
  }
  assert.deepStrictEqual(counts, [0, 0, 0, 0, 0, 0, 0, 0],
    '修复后不应再出现「每轮 +1」的孤儿累积，实测：' + counts.join(','));
});

t('行为：pruneOrphans 清掉历史孤儿、保留正常徽标，且可重复调用', () => {
  domRoot = new El('html');
  const { art, un } = makeTree(true);
  decorateTweet(un);
  const normalLine = domRoot.querySelectorAll('.xamfl-line')[0];
  const normalBadge = domRoot.querySelectorAll('.xamfl-badge')[0];
  // 升级前 / 其它路径残留的孤儿：直接挂在 html 下，不在任何有效宿主内
  for (let i = 0; i < 6; i++) {
    const l = new El('div'); l.className = 'xamfl-line';
    const b = new El('span'); b.className = 'xamfl-badge'; l.append(b);
    domRoot.append(l);
  }
  for (let i = 0; i < 4; i++) { const b = new El('span'); b.className = 'xamfl-badge'; domRoot.append(b); }
  assert.strictEqual(domRoot.querySelectorAll('.xamfl-line').length, 7);
  pruneOrphans();
  assert.strictEqual(domRoot.querySelectorAll('.xamfl-line').length, 1, '孤儿行必须全部清掉');
  assert.strictEqual(domRoot.querySelectorAll('.xamfl-badge').length, 1, '孤儿徽标必须全部清掉');
  assert.ok(normalLine.isConnected && normalBadge.isConnected, 'article 内的正常徽标不得误删');
  pruneOrphans();
  assert.strictEqual(domRoot.querySelectorAll('.xamfl-badge').length, 1, '重复调用须幂等');
});

t('默认值未变：flLayout 仍是 below，没有靠改默认值规避问题', () => {
  assert.ok(settings.indexOf("flLayout: 'below'") >= 0, '默认布局被改动');
  assert.ok(settings.indexOf("['below', 'auto', 'inline']") >= 0, '布局白名单被改动');
});

t('版本同步：manifest / CHANGELOG 首项 / 弹窗 / README / STORE（相对定位）', () => {
  const V = manifest.version;
  assert.ok(/^\d+\.\d+\.\d+$/.test(V), '版本号格式不对');
  const heads = CHANGELOG.match(/^## v\d+\.\d+\.\d+/gm) || [];
  assert.strictEqual(heads[0], '## v' + V);
  assert.ok(CHANGELOG.indexOf('孤儿') >= 0 && CHANGELOG.indexOf('pruneOrphans') >= 0, 'CHANGELOG 缺修复说明');
  assert.ok(popupJs.indexOf("'v" + V + "'") >= 0, '弹窗更新说明缺少当前版本');
  assert.ok(popupJs.indexOf("'v" + V + "'") >= 0, '弹窗更新说明缺少当前版本');
  assert.ok(README.indexOf('**当前版本 v' + V + '**') >= 0);
  assert.ok(README.indexOf('v1.9.64 修复「下拉评论时左侧堆出几十行粉丝徽标」') >= 0, 'README 缺修复条目');
  assert.ok(STORE.indexOf('x-helper-v' + V + '.zip') >= 0);
  assert.ok(STORE.indexOf('x-helper-v' + V + '.zip') >= 0);
});

t('未越界：无 downloads 权限、inject.js 在 MAIN 段，手机端不含用户透镜（S5-03）', () => {
  assert.ok(!manifest.permissions.includes('downloads'), '不应含 downloads'); // 精确集见 permissions.test.js
  const main = manifest.content_scripts.find((c) => c.world === 'MAIN');
  assert.ok(main && main.js.includes('src/inject.js'), 'inject.js 应在 MAIN 段');
  assert.ok(/^\d+\.\d+\.\d+$/.test(mobileManifest.version), '手机版本号格式不对');
  assert.strictEqual(mobileManifest.content_scripts.length, 1);
  assert.ok(fs.readFileSync(path.join(root, 'mobile-ai/src/content.js'), 'utf8').indexOf('xamfl-') < 0,
    '手机端不应引入用户透镜徽标');
});
