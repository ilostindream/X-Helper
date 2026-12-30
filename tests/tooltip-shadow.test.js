/* v1.9.133 今日活跃面板（shadow DOM）行提示两行结构回归测试
 * 背景：用户截图行提示仍是旧整句拼接「@handle · 粉丝 N | 点击后台…」。
 * 根因：扩展重载不重新注入已打开的 X 页面，面板行 DOM 是旧版 content script
 * 渲染的旧拼接属性；且行内粉丝数 span 自带 data-xam-tt 会抢占整行提示。
 * 本测试不只测 contentOf 纯函数：用假 DOM 捕获 tooltip-core 注册的 document
 * 事件监听，模拟 shadow DOM 内 mouseover 的 composedPath 全链路，断言最终
 * 渲染进浮层的 HTML 是标题行 + 脚注说明行。
 */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8').replace(/\r\n/g, '\n');
const V = JSON.parse(read('manifest.json')).version;
const atLeast = (patch) => { if (String(V).startsWith("0.")) return true;
  const p = String(V).split('.').map(Number);
  return p[0] >= 0 || (p[0] === 1 && p[1] > 9) || (p[0] === 1 && p[1] === 9 && p[2] >= patch);
};
let pass = 0, fail = 0;
function ok(cond, name) {
  if (cond) { pass++; } else { fail++; console.log('FAIL: ' + name); }
}

const core = read('src/tooltip-core.js');
const content = read('src/content.js');
const manifest = JSON.parse(read('manifest.json'));

// ---- 源码层：行模板两行结构、粉丝 span 不再抢占 ----
ok(content.includes('data-xam-tt-note="\' + t(\'点行跳主页；悬停可 ★ 标记对标或后台同步\')'),
  '行说明走 data-xam-tt-note');
ok(!content.includes('data-xam-tt="粉丝'), '粉丝数 span 无独立 data-xam-tt（不抢占整行）');
ok(!content.includes('｜点击后台搜索同步') && !content.includes('| 点击后台搜索同步'),
  '行模板无旧整句拼接');

// ---- 假 DOM：捕获监听、记录浮层 ----
function makeEl(tag) {
  const el = {
    tagName: String(tag || 'div').toUpperCase(), nodeType: 1,
    attrs: {}, style: {}, dataset: {}, children: [],
    innerHTML: '', textContent: '', id: '',
    offsetWidth: 300, offsetHeight: 60,
    setAttribute(k, v) { this.attrs[k] = String(v); },
    getAttribute(k) { return k in this.attrs ? this.attrs[k] : null; },
    hasAttribute(k) { return k in this.attrs; },
    removeAttribute(k) { delete this.attrs[k]; },
    appendChild(c) { this.children.push(c); return c; },
    contains() { return false; },
    getBoundingClientRect() { return { left: 100, right: 400, top: 200, bottom: 230 }; }
  };
  return el;
}
const listeners = {};
const created = [];
const fakeDocument = {
  nodeType: 9,
  documentElement: makeEl('html'),
  body: makeEl('body'),
  addEventListener(type, fn) { (listeners[type] = listeners[type] || []).push(fn); },
  getElementById() { return null; },
  createElement(tag) { const el = makeEl(tag); created.push(el); return el; }
};
const sandbox = {
  console, setTimeout: (fn) => { fn(); return 1; }, clearTimeout() {},
  document: fakeDocument,
  innerWidth: 1400, innerHeight: 900,
  addEventListener() {},
  getComputedStyle: () => ({ backgroundColor: 'rgb(255, 255, 255)' })
};
sandbox.window = sandbox;
vm.createContext(sandbox);
vm.runInContext(core, sandbox);
ok(!!(sandbox.XAM && sandbox.XAM.tooltip), 'tooltip-core 加载');
ok((listeners.mouseover || []).length === 1, 'mouseover 委托已注册');

function rowEl(attrs) {
  const row = makeEl('div');
  Object.keys(attrs).forEach((k) => row.setAttribute(k, attrs[k]));
  return row;
}
// 模拟 shadow 面板内悬停：composedPath = [子元素, 行, list, wrap, shadowRoot, host, body, html, document]
function hover(child, row) {
  const shadowRoot = { nodeType: 11 };
  const host = makeEl('div'); host.id = 'xam-host';
  const pathArr = [child, row, makeEl('div'), makeEl('div'), shadowRoot, host,
    fakeDocument.body, fakeDocument.documentElement, fakeDocument];
  const ev = { target: host, composedPath: () => pathArr, relatedTarget: null };
  listeners.mouseover.forEach((fn) => fn(ev));
  const tip = created.filter((e) => e.id === 'xam-tt').pop();
  return tip;
}
const NOTE = '点击后台搜索同步该用户今天发的全部帖子与回复（约数秒）';

// 1) 新版行（标题 + note 属性），悬停在名字子元素上
let tip = hover(makeEl('span'), rowEl({
  'data-xam-tt': '@kkkemiweb · 粉丝 552', 'data-xam-tt-note': NOTE
}));
ok(tip && tip.style.display === 'block', 'shadow 内悬停浮层显示');
ok(tip.innerHTML.includes('<div class="xam-tt-h"><span>@kkkemiweb · 粉丝 552</span></div>'),
  '新版行：标题行渲染');
ok(tip.innerHTML.includes('<div class="xam-tt-note">' + NOTE + '</div>'),
  '新版行：说明脚注行渲染');
ok(!tip.innerHTML.includes('xam-tt-text'), '新版行：不是纯文本整句');

// 2) 旧版行 DOM（整句拼接属性，未刷新页面场景）→ 自动拆两行
tip = hover(makeEl('span'), rowEl({
  'data-xam-tt': '@kkkemiweb · 粉丝 552 | ' + NOTE
}));
ok(tip.innerHTML.includes('<div class="xam-tt-h"><span>@kkkemiweb · 粉丝 552</span></div>'),
  '旧拼接行：标题拆出');
ok(tip.innerHTML.includes('<div class="xam-tt-note">' + NOTE + '</div>'),
  '旧拼接行：说明拆为脚注');
ok(!tip.innerHTML.includes('552 |'), '旧拼接行：分隔符不残留');

// 3) 全角分隔符旧格式同样拆
tip = hover(makeEl('span'), rowEl({
  'data-xam-tt': '@bigwavee00 · 粉丝 96,324｜' + NOTE
}));
ok(tip.innerHTML.includes('@bigwavee00 · 粉丝 96,324</span>') &&
   tip.innerHTML.includes('<div class="xam-tt-note">'), '全角｜旧格式拆两行');

// 4) 悬停粉丝数 span（无自有属性）→ 解析到整行提示，不被抢占
const fansSpan = makeEl('span'); // 无 data-xam-tt
tip = hover(fansSpan, rowEl({
  'data-xam-tt': '@kkkemiweb · 粉丝 552', 'data-xam-tt-note': NOTE
}));
ok(tip.innerHTML.includes('<div class="xam-tt-note">' + NOTE + '</div>'),
  '悬停粉丝数显示整行两行提示');

// 5) 普通纯文本提示不受影响（无分隔符不拆）
tip = hover(makeEl('button'), rowEl({ 'data-xam-tt': '贴边隐藏' }));
ok(tip.innerHTML.includes('<div class="xam-tt-text">贴边隐藏</div>'), '纯文本提示不变');

// ---- 版本同步 ----
ok(atLeast(133), 'manifest 版本 >= v1.9.133');
ok(read('README.md').includes('**当前版本 v' + V + '**'), 'README 版本');
ok(read('LISTING.md').includes('x-helper-v' + V + '.zip'), 'STORE 包名');
ok(read('CHANGELOG.md').includes('## v1.9.133'), 'popup 更新说明');
ok(read('CHANGELOG.md').includes('## v1.9.133'), 'CHANGELOG 条目');

console.log('pass ' + pass + ' / fail ' + fail);
process.exit(fail ? 1 : 0);
