'use strict';
/* 整合面板（今日活跃/本页热点选项卡）左侧 hover 拖动手柄（Stone 2026-12-24
 * 截图要求，第二十二轮 E 路）：与迷你卡 c3cdfd9/大工作台 e1e81e7 同一套
 * panel-grip 数值（原版 styles.js:280 --grip-width / 4668-4696 .panel-grip、
 * main.js:6240-6248 方向键 16px）——24x38 点阵、贴左缘外、hover 才出现
 * .12s、focus/active 可见、收起/贴边 peek 隐藏、拖动阈值 3px、左缘钳制
 * 预留手柄空间（32）、松手/方向键落盘、拖后不吞页签点击、三语标签。 */
const fs = require('fs');
const assert = require('assert');
const content = fs.readFileSync('src/content.js', 'utf8');
let pass = 0;
const ok = (c, m) => { assert.ok(c, m); pass++; };

// 结构：手柄按钮挂 wrap 外兄弟节点（wrap overflow:hidden 会裁左缘外）、三语标签
ok(content.includes("panelGrip.className = 'panel-grip';"), '手柄按钮存在');
ok(content.includes('root.appendChild(panelGrip);'), '手柄挂 shadow 根（wrap 外）');
ok(content.includes("L3('拖动或用方向键移动窗口', 'Drag or use the arrow keys to move this window', 'ドラッグまたは方向キーでウィンドウを移動')"), '三语标签同工作台手柄');
ok(content.includes('grip: () => panelGrip,'), '手柄接入 panelChrome 配置');
ok(!content.includes('xguru.org'), '不接 xguru.org');

// 样式数值对齐 panel-grip（配色映射整合面板暖色/蓝白）
for (const frag of [
  '.panel-grip { position: absolute; right: 100%; top: 10px; width: 24px; height: 38px;',
  'border-right: 0; border-radius: 10px 0 0 10px;',
  'box-shadow: -4px 3px 10px rgba(0,0,0,.09);',
  'width: 14px; height: 21px;',
  'background: radial-gradient(circle, currentColor 2px, transparent 2.3px) 0 0/7px 7px;',
  '.panel-grip:is(:hover, :focus-visible, :active)',
  '.panel-grip:active, .wrap.dragging ~ .panel-grip { cursor: grabbing; }',
  '.panel-grip:focus-visible { outline: 2px solid #1d9bf0; outline-offset: 1px; }',
  ':host(:not(:hover)) .panel-grip:not(:focus-visible, :active) { opacity: 0; pointer-events: none; }',
  '.panel-grip { transition: opacity .12s ease; }',
  '.wrap.collapsed ~ .panel-grip, .wrap.docked:not(.docked-open) ~ .panel-grip,',
  '.wrap.docked[data-dock="left"] ~ .panel-grip { display: none; }',
  '.wrap.skin-blue ~ .panel-grip { background: #fff; border-color: #eff3f4;',
]) ok(content.includes(frag), 'css 含 ' + frag);

// 左缘钳制预留手柄空间 + 窄屏限宽 + 左拉伸上限 + 贴边判定同步
ok(content.includes('return Math.max(Math.min(32, hi), Math.min(l, hi));'), 'clampX 左下限 32（手柄 24+边距 8）');
ok(content.includes('Math.max(160, window.innerWidth - 40)'), '窄屏限宽预留手柄位');
ok(content.includes("stR.dir === 'l' ? stR.rect.right - 32"), '左拉伸上限预留手柄位');
ok(content.includes('r.left <= cfg.snap + 24 && entered('), '左贴边判定阈值同步 +24（r23a 新进入判定区才贴）');

// 拖后不吞页签点击：抑制豁免页签（尾随 click 经指针捕获落在拖动元素上）
ok(content.includes('if (!tabBtn && e.detail > 0 && Date.now() < dragClickSuppressUntil) return;'), '页签点击豁免拖后抑制');

// 行为模拟：抽取真实 makePanelChrome，假 DOM 驱动手柄拖动/方向键
(function simulate() {
  const start = content.indexOf('function makePanelChrome(cfg)');
  let depth = 0, end = -1;
  for (let j = content.indexOf('{', start); j < content.length; j++) {
    if (content[j] === '{') depth++;
    else if (content[j] === '}') { depth--; if (!depth) { end = j; break; } }
  }
  ok(start >= 0 && end > start, 'makePanelChrome 可抽取');

  function fakeEl() {
    const map = new Map(); const classes = new Set();
    const el = {
      dataset: {}, style: {}, focused: 0,
      classList: {
        add: (...c) => c.forEach((x) => classes.add(x)),
        remove: (...c) => c.forEach((x) => classes.delete(x)),
        toggle: (c, f) => { if (f) classes.add(c); else classes.delete(c); },
        contains: (c) => classes.has(c),
      },
      addEventListener(type, fn) { if (!map.has(type)) map.set(type, []); map.get(type).push(fn); },
      removeEventListener() {},
      fire(type, ev) { (map.get(type) || []).slice().forEach((fn) => fn(ev)); },
      setPointerCapture() {}, releasePointerCapture() {},
      focus() { el.focused++; },
      matches: () => false,
      querySelector: () => null, querySelectorAll: () => [],
    };
    return el;
  }

  const win = fakeEl(); win.innerWidth = 1600; win.innerHeight = 900;
  const doc = fakeEl();
  const rect = { left: 100, top: 100, width: 308, height: 380, right: 408, bottom: 480 };
  const wrap = fakeEl();
  wrap.getBoundingClientRect = () => ({ ...rect });
  const hd = fakeEl(); const edgeBtn = fakeEl(); const grip = fakeEl();
  grip.getBoundingClientRect = () => ({ left: rect.left - 24, top: rect.top + 10, width: 24, height: 38, right: rect.left, bottom: rect.top + 48 });
  grip.closest = () => grip;   // 手柄本身是 button：拖动不得被标题栏按钮排除挡下
  wrap.querySelector = (sel) => (sel === '.hd' ? hd : sel === '[data-act="edge"]' ? edgeBtn : null);
  const host = fakeEl();
  Object.defineProperty(host.style, 'cssText', {
    get: () => host.__css || '',
    set: (v) => {
      host.__css = v;
      const ml = /left:(-?\d+)px/.exec(v), mt = /top:(-?\d+)px/.exec(v);
      if (ml) { rect.left = +ml[1]; rect.right = rect.left + rect.width; }
      if (mt) { rect.top = +mt[1]; rect.bottom = rect.top + rect.height; }
    },
  });

  const timers = [];
  const realSetTimeout = global.setTimeout, realClearTimeout = global.clearTimeout;
  global.setTimeout = (fn) => { timers.push(fn); return timers.length; };
  global.clearTimeout = () => {};
  const runTimers = () => { while (timers.length) timers.shift()(); };

  let free = null, edge = null; const saved = [];
  try {
    const factory = new Function('window', 'document', 'hideHeatTip', 'hideBadgeTip',
      'requestAnimationFrame', 'cancelAnimationFrame',
      'let dragClickSuppressUntil = 0; return (' + content.slice(start, end + 1) + ');');
    const makePanelChrome = factory(win, doc, () => {}, () => {}, (cb) => { cb(); return 1; }, () => {});
    const chrome = makePanelChrome({
      host: () => host, wrap: () => wrap, grip: () => grip, baseCss: '',
      peek: 34, snap: 14, pinPt: 8, minW: 260, maxW: 560, minH: 180,
      edgeEnabled: () => true,
      freeGet: () => free, freeSet: (p) => { free = p; },
      edgeGet: () => edge, edgeSet: (e) => { edge = e; },
      savePos: (f, e) => saved.push([f, e]), saveWH() {},
      getW: () => 306, getH: () => 380, setWH() {}, applySize() {},
      cornerCss: () => '', defaultPos: () => ({ left: 100, top: 100 }), onDockChange() {},
    });
    chrome.installDrag(); chrome.bind();

    // 左缘钳制：贴左缘手柄 8..32 完整在屏；旧存量 x=8 读回右移；右缘留 8
    ok(chrome.clampX(0) === 32 && chrome.clampX(8) === 32, 'clampX 左钳 32');
    ok(chrome.clampX(9999) === 1600 - 308 - 8, 'clampX 右缘留 8');
    win.innerWidth = 360; rect.width = 320;
    ok(chrome.clampX(0) === 32, '窄屏 360 宽 320（限宽后）左缘 32');
    rect.width = 340;
    ok(chrome.clampX(0) === 12, '放不下时左留白让步、右缘优先在屏');
    win.innerWidth = 1600; rect.width = 308; rect.right = rect.left + 308;

    const ev = (x, y, extra) => Object.assign({
      button: 0, isPrimary: true, isTrusted: true, pointerId: 1, buttons: 1,
      clientX: x, clientY: y, target: grip, preventDefault() {}, stopPropagation() {},
    }, extra || {});

    // 阈值内纯点击手柄：不移位、不落盘
    grip.fire('pointerdown', ev(90, 110));
    grip.fire('pointermove', ev(92, 111));
    grip.fire('pointerup', ev(92, 111, { buttons: 0 }));
    ok(rect.left === 100 && saved.length === 0 && !free, '阈值 3px 内点击手柄不拖不存');

    // 手柄拖动：越过阈值跟随，松手落盘 panelPosFree
    grip.fire('pointerdown', ev(90, 110));
    grip.fire('pointermove', ev(40, 110));
    ok(rect.left === 50, '手柄拖动面板跟随（left 50）');
    grip.fire('pointerup', ev(40, 110, { buttons: 0 }));
    runTimers();
    ok(free && free.left === 50 && free.top === 100, '松手落盘自由位置');
    ok(saved.length === 1 && saved[0][0].left === 50 && saved[0][1] === null, 'savePos 落盘回调');

    // 拖到左钳制位松手：贴边收起（判定阈值已含手柄宽），焦点回退 peek 把手
    grip.fire('pointerdown', ev(40, 110));
    grip.fire('pointermove', ev(0, 110));
    ok(rect.left === 32, '拖到左缘钳制 32，手柄不出屏');
    grip.fire('pointerup', ev(0, 110, { buttons: 0 }));
    ok(chrome.state.dock === 'left' && edge === 'left', '左钳制位松手贴边');
    ok(edgeBtn.focused === 1, '贴边后焦点回退 peek 把手');

    // 方向键：贴边态先 undock 再 16px 移动落盘；左界钳 32
    const key = (k, extra) => Object.assign({ key: k, isTrusted: true, preventDefault() {}, stopPropagation() {} }, extra || {});
    grip.fire('keydown', key('ArrowRight'));
    runTimers();
    ok(!chrome.state.dock && rect.left === 48 && free.left === 48, '方向键 undock 后 +16 落盘');
    grip.fire('keydown', key('ArrowLeft'));
    ok(rect.left === 32, '方向键左移 16');
    grip.fire('keydown', key('ArrowLeft'));
    ok(rect.left === 32, '方向键左界钳 32');
    grip.fire('keydown', key('ArrowDown'));
    ok(rect.top === 116, '方向键下移 16');

    // 收起态/合成/带修饰键方向键不响应
    wrap.classList.add('collapsed');
    grip.fire('keydown', key('ArrowRight'));
    ok(rect.left === 32, '收起态方向键不移（手柄隐藏）');
    wrap.classList.remove('collapsed');
    grip.fire('keydown', key('ArrowRight', { isTrusted: false }));
    grip.fire('keydown', key('ArrowRight', { ctrlKey: true }));
    ok(rect.left === 32, '合成/带修饰键方向键不移');

    // 合成 pointerdown 不拖
    grip.fire('pointerdown', ev(20, 120, { isTrusted: false }));
    grip.fire('pointermove', ev(200, 120));
    ok(rect.left === 32, '合成 pointerdown 不拖面板');
    chrome.destroy();
  } finally {
    global.setTimeout = realSetTimeout; global.clearTimeout = realClearTimeout;
  }
})();

console.log('test_panel_grip_hover: ' + pass + ' passed');
