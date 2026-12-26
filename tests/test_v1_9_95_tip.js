// v1.9.95 回归：原生 title 悬浮说明改成面板式浮层
//   · 用户反馈：设置页长说明的原生 tooltip 太难看，要统一改成面板式
//   · 只作用于扩展自身页面（options / popup），不碰 X 页面注入的图标提示
//   · 原生 title 必须移除，否则会和自定义面板一起弹（双重显示）
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8').replace(/\r\n/g, '\n');
const tipJs = read('src/tip.js');
const tipCss = read('src/tip.css');
const optHtml = read('src/options.html');
const popHtml = read('src/popup.html');
const contentJs = read('src/content.js');
const man = JSON.parse(read('manifest.json'));

let pass = 0, fail = 0;
function t(name, fn) {
  try { fn(); pass++; console.log('  ok  ' + name); }
  catch (e) { fail++; console.log('  FAIL ' + name + ' :: ' + e.message); }
}

/* ---- 极简 DOM stub，够跑 tip.js 的 convert / place ---- */
function El(tag) {
  return {
    nodeType: 1, tagName: (tag || 'div').toUpperCase(),
    attrs: {}, children: [], style: { setProperty: function (k, v) { this[k] = v; } },
    classList: { _s: {}, add(c) { this._s[c] = 1; }, remove(c) { delete this._s[c]; }, contains(c) { return !!this._s[c]; } },
    getAttribute(k) { return Object.prototype.hasOwnProperty.call(this.attrs, k) ? this.attrs[k] : null; },
    setAttribute(k, v) { this.attrs[k] = String(v); },
    removeAttribute(k) { delete this.attrs[k]; },
    appendChild(c) { this.children.push(c); return c; },
    querySelector(sel) { return this.children.find((x) => x.className === sel.slice(1)) || null; },
    querySelectorAll() { return []; },
    addEventListener() {},
    getBoundingClientRect() { return this._r || { left: 100, top: 100, width: 40, height: 20, bottom: 120, right: 140 }; },
    contains() { return false; },
    closest() { return null; },
    set className(v) { this._cn = v; }, get className() { return this._cn || ''; },
    set textContent(v) { this._tx = v; }, get textContent() { return this._tx || ''; }
  };
}
function makeCtx(opts) {
  const o = opts || {};
  const body = El('body');
  const doc = {
    body: body, documentElement: body, readyState: 'complete',
    addEventListener: function (name, fn) { (this._ev || (this._ev = {}))[name] = fn; },
    createElement: function (tag) {
      const e = El(tag);
      if (!e.querySelector) e.querySelector = function (s) { return e.children.find((x) => x.className === s.slice(1)) || null; };
      return e;
    }
  };
  const win = { innerWidth: o.w || 1000, innerHeight: o.h || 700, addEventListener: function () {} };
  const ctx = { window: win, document: doc, setTimeout: () => 0, clearTimeout: () => {},
    MutationObserver: function () { this.observe = function () {}; } };
  vm.createContext(ctx);
  vm.runInContext(tipJs, ctx);
  return { ctx: ctx, win: win, doc: doc, body: body };
}

console.log('\n== 1. title 转换（防双重显示） ==');

t('convertOne 把 title 转存到 data-xam-tip 并移除原生 title', () => {
  const m = makeCtx();
  const e = El('label');
  e.setAttribute('title', '这是一段很长的说明文字');
  m.win.XamTip.convertOne(e);
  assert.strictEqual(e.getAttribute('title'), null, '原生 title 没移除，会和面板一起弹');
  assert.strictEqual(e.getAttribute('data-xam-tip'), '这是一段很长的说明文字', '说明文字没转存');
});

t('空 title / 无 title 不处理，不留空属性', () => {
  const m = makeCtx();
  const a = El('label'); a.setAttribute('title', '   ');
  const b = El('label');
  m.win.XamTip.convertOne(a); m.win.XamTip.convertOne(b);
  assert.strictEqual(a.getAttribute('data-xam-tip'), null, '空白 title 不该生成提示');
  assert.strictEqual(b.getAttribute('data-xam-tip'), null, '无 title 不该生成提示');
  assert.strictEqual(a.getAttribute('title'), '   ', '空白 title 不用动');
});

t('内容未变时不重复覆盖（JS 反复写同一个 title 的场景）', () => {
  const m = makeCtx();
  const e = El('label');
  e.setAttribute('data-xam-tip', '相同内容');
  e.setAttribute('title', '相同内容');
  m.win.XamTip.convertOne(e);
  assert.strictEqual(e.getAttribute('title'), null, '重复场景下原生 title 也要清掉');
  assert.strictEqual(e.getAttribute('data-xam-tip'), '相同内容');
});

console.log('\n== 2. 定位夹取 ==');

t('统一规格：优先放元素上方，水平居中', () => {
  const m = makeCtx({ w: 1000, h: 700 });
  const el = El('label'); el._r = { left: 100, top: 100, width: 40, height: 20, bottom: 120, right: 140 };
  const panel = El('div'); panel.offsetWidth = 200; panel.offsetHeight = 60;
  const p = m.win.XamTip.place(el, panel, 1000, 700);
  assert.strictEqual(p.top, 30, '应在上方 10px：100-60-10');
  assert.strictEqual(p.side, 'top', '气泡在上方');
  assert.strictEqual(p.arrow, 'bottom', '箭头朝下指向元素');
  assert.strictEqual(p.left, 20, '水平居中：120-100=20');
});

t('下方空间不够时翻到上方，箭头朝下', () => {
  const m = makeCtx();
  const el = El('label'); el._r = { left: 100, top: 660, width: 40, height: 20, bottom: 680, right: 140 };
  const panel = El('div'); panel.offsetWidth = 200; panel.offsetHeight = 60;
  const p = m.win.XamTip.place(el, panel, 1000, 700);
  assert.strictEqual(p.top, 590, '应翻到上方：660-60-10');
  assert.strictEqual(p.arrow, 'bottom', '箭头应朝下');
});

t('左右越界时夹在视口内，箭头也跟着夹住', () => {
  const m = makeCtx({ w: 1000, h: 700 });
  const el = El('label'); el._r = { left: 5, top: 100, width: 20, height: 20, bottom: 120, right: 25 };
  const panel = El('div'); panel.offsetWidth = 200; panel.offsetHeight = 60;
  const p = m.win.XamTip.place(el, panel, 1000, 700);
  assert.ok(p.left >= 8, '左边界被吃掉：' + p.left);
  assert.ok(p.ax >= 14, '箭头跑到圆角外：' + p.ax);
});

t('极窄视口（弹窗 380px）也不溢出', () => {
  const m = makeCtx();
  const el = El('label'); el._r = { left: 360, top: 100, width: 18, height: 18, bottom: 118, right: 378 };
  const panel = El('div'); panel.offsetWidth = 340; panel.offsetHeight = 80;
  const p = m.win.XamTip.place(el, panel, 380, 560);
  assert.ok(p.left >= 8 && p.left + 340 <= 380 - 8, '弹窗内越界：' + p.left);
});

console.log('\n== 3. 事件委托与动态元素 ==');

t('用 mouseover/mouseout 事件委托，不逐元素绑定', () => {
  assert.ok(/addEventListener\('mouseover', onOver, true\)/.test(tipJs), '缺 mouseover 委托');
  assert.ok(/addEventListener\('mouseout', onOut, true\)/.test(tipJs), '缺 mouseout 委托');
  assert.ok(/target\.closest\(SEL\)/.test(tipJs), '没用 closest 找提示元素');
});

t('MutationObserver 覆盖动态写入的 title（render 后重建的列表）', () => {
  assert.ok(/childList: true, subtree: true, attributes: true, attributeFilter: \['title'\]/.test(tipJs),
    '没监听 title 属性与子节点');
  assert.ok(/r\.attributeName === 'title'/.test(tipJs), '属性回调没认 title');
  assert.ok(/convert\(r\.addedNodes\[j\]\)/.test(tipJs), '新增节点没转换');
});

t('键盘 focus 也能看到说明（可访问性）', () => {
  assert.ok(/addEventListener\('focusin'/.test(tipJs), '缺 focusin');
  assert.ok(/addEventListener\('scroll', hide, \{ capture: true, passive: true \}\)/.test(tipJs), '滚动时没隐藏，浮层会飘'); // r54a passive
});

t('浮层 pointer-events:none，不挡鼠标', () => {
  assert.ok(/pointer-events: none/.test(tipCss), '浮层会挡住下面的元素');
  assert.ok(/position: fixed/.test(tipCss), '浮层必须 fixed');
});

console.log('\n== 4. 页面接入 ==');

t('两个页面都引入了 tip.js 与 tip.css', () => {
  [['设置页', optHtml], ['弹窗', popHtml]].forEach(function (pair) {
    assert.ok(/href="tip\.css"/.test(pair[1]), pair[0] + ' 缺 tip.css');
    assert.ok(/src="tip\.js"/.test(pair[1]), pair[0] + ' 缺 tip.js');
  });
});

t('tip.js 在主脚本之前加载（动态 title 才能被接住）', () => {
  [['设置页', optHtml, 'options.js'], ['弹窗', popHtml, 'popup.js']].forEach(function (pair) {
    assert.ok(pair[1].indexOf('src="tip.js"') < pair[1].indexOf('src="' + pair[2] + '"'),
      pair[0] + ' 的 tip.js 加载太晚');
  });
});

t('X 页面注入脚本未被改动（不违反零 UI 注入）', () => {
  assert.ok(!/xam-tip|XamTip/.test(contentJs), 'content.js 被误接入面板提示');
});

console.log('\n== 5. 版本 ==');

t('版本已升到 1.9.95', () => {
  const vn = man.version.split('.').map(Number);
  assert.ok(vn[0] > 1 || (vn[0] === 1 && vn[1] > 9) || (vn[0] === 1 && vn[1] === 9 && vn[2] >= 95), '版本未升: ' + man.version);
});

console.log('\nPASS=' + pass + ' FAIL=' + fail);
process.exit(fail ? 1 : 0);
