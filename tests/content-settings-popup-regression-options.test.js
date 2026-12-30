/* v1.9.32 回归测试：「今日活跃」面板复用本页热点全套骨架
 *  ① settings：panelEdgeHide / panelPosFree / panelHiddenEdge / panelH 归一化与夹紧
 *  ② content：PANEL_CSS 新样式（握把/贴边按钮/act 按钮/拉伸手柄/贴边态）、
 *     头部 markup、点击委托 closest、会话内关闭不因无关设置变更复活
 *  ③ 行为级：vm 里真实跑 makePanelChrome —— dock/undock/applyLayout/savePos
 * 跑法：node tests/content-settings-popup-regression-options.test.js
 */
'use strict';
const fs = require('fs');
const CUR_VER = JSON.parse(require('fs').readFileSync(require('path').join(__dirname, '..', 'manifest.json'), 'utf8')).version; // 当前版本动态读 manifest，升版不改测试
const path = require('path');
const vm = require('vm');
const assert = require('assert');

const root = path.join(__dirname, '..');
const content = fs.readFileSync(path.join(root, 'src/content.js'), 'utf8').replace(/\r\n/g, '\n');
const settingsSrc = fs.readFileSync(path.join(root, 'src/settings.js'), 'utf8').replace(/\r\n/g, '\n');
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'manifest.json'), 'utf8'));
const popupJs = fs.readFileSync(path.join(root, 'src/popup.js'), 'utf8').replace(/\r\n/g, '\n');
const optionsHtml = fs.readFileSync(path.join(root, 'src/options.html'), 'utf8').replace(/\r\n/g, '\n');
const optionsJs = fs.readFileSync(path.join(root, 'src/options.js'), 'utf8').replace(/\r\n/g, '\n');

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
    process.exit(fail ? 1 : 0);
    return;
  }
  const [name, fn] = queue.shift();
  Promise.resolve().then(() => fn()).then(() => {
    pass++; console.log('  ✓ ' + name); runQueue();
  }, (e) => {
    fail++; console.log('  ✗ ' + name + '\n      ' + e.message); runQueue();
  });
}
function slice(srcText, startMark, endMark) {
  const a = srcText.indexOf(startMark);
  const b = srcText.indexOf(endMark, a);
  assert.ok(a >= 0 && b > a, '找不到切片边界：' + startMark);
  return srcText.slice(a, b);
}

console.log('[1] 设置归一化（settings.js 行为级）');

function mkSettingsCtx() {
  const store = {};
  const listeners = [];
  const ctx = {
    window: {}, console, setTimeout, clearTimeout,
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
            const ch = {};
            for (const k in obj) ch[k] = { newValue: obj[k] };
            setTimeout(() => { listeners.forEach((fn) => fn(ch, 'local')); if (cb) cb(); }, 0);
          }
        },
        onChanged: { addListener(fn) { listeners.push(fn); } }
      }
    }
  };
  vm.createContext(ctx);
  vm.runInContext(settingsSrc, ctx);
  return { SET: ctx.window.XAM.settings, store: store };
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

t('默认：panelEdgeHide 开、panelPosFree/panelHiddenEdge/panelH 为空', async () => {
  const { SET } = mkSettingsCtx();
  let s = null;
  await new Promise((r) => SET.getSettings((v) => { s = v; r(); }));
  assert.strictEqual(s.panelEdgeHide, true);
  assert.strictEqual(s.panelPosFree, null);
  assert.strictEqual(s.panelHiddenEdge, null);
  assert.strictEqual(s.panelH, null);
  assert.strictEqual(s.panelWidth, 306);
});

t('拉伸保存：panelWidth 夹到 560 / panelH 夹到 960，其他面板设置不丢', async () => {
  const { SET } = mkSettingsCtx();
  await new Promise((r) => SET.saveSettings({ panelWidth: 900, panelH: 5000, listLimit: 30 }, (s) => {
    assert.strictEqual(s.panelWidth, 560);
    assert.strictEqual(s.panelH, 960);
    assert.strictEqual(s.listLimit, 30);
    r();
  }));
});

t('位置保存：panelPosFree 负坐标取 0、panelHiddenEdge 只收四边值', async () => {
  const { SET } = mkSettingsCtx();
  await new Promise((r) => SET.saveSettings({ panelPosFree: { left: -20, top: 88.4 }, panelHiddenEdge: 'right' }, (s) => {
    assert.deepStrictEqual(JSON.parse(JSON.stringify(s.panelPosFree)), { left: 0, top: 88 });
    assert.strictEqual(s.panelHiddenEdge, 'right');
    r();
  }));
  await new Promise((r) => SET.saveSettings({ panelHiddenEdge: 'diagonal' }, (s) => {
    assert.strictEqual(s.panelHiddenEdge, null, '非法边应洗成 null');
    r();
  }));
});

t('贴边开关：panelEdgeHide=false 会写回并广播', async () => {
  const { SET } = mkSettingsCtx();
  let received = null;
  SET.onSettings((s) => { received = s; });
  await new Promise((r) => SET.saveSettings({ panelEdgeHide: false }, () => r()));
  await wait(60);
  assert.strictEqual(received.panelEdgeHide, false);
});

console.log('\n[2] 面板结构与样式（content.js 源断言）');

t('头部：› 贴边开关 + 身份行 + ▾ 收起 + ✕ 关闭（2026-12-22 照工作台重排，grip 已删整头可拖）', () => {
  const m = content.match(/wrap\.innerHTML = `([\s\S]*?)`;/);
  assert.ok(m, '找不到面板 markup');
  const html = m[1];
  assert.ok(!html.includes('<span class="grip">'), 'grip 应已删（整头可拖）');
  assert.ok(html.includes('data-act="edge"'), '缺贴边开关');
  assert.ok(html.includes('今日活跃'), '标题丢失');
  assert.ok(html.includes('data-act="toggle"'), '缺收起按钮');
  assert.ok(html.includes('data-act="close"'), '缺关闭按钮');
  assert.ok(/<svg[^>]*><path d="M6 6l12 12M18 6L6 18"/.test(html), '关闭按钮应为 SVG ✕');
});

t('PANEL_CSS：拉伸手柄 + 贴边态 + 拖动态样式齐全', () => {
  const css = content.match(/const PANEL_CSS = `([\s\S]*?)`;/)[1];
  assert.ok(/\.wrap \{[^}]*position: relative/.test(css), '.wrap 需要 relative 承载手柄');
  assert.ok(css.includes('.rsz-r {'), '缺右手柄');
  assert.ok(css.includes('.rsz-b {'), '缺底手柄');
  assert.ok(css.includes('.rsz-l {'), '缺左热区');
  assert.ok(css.includes('.rsz-t {'), '缺上热区');
  assert.ok(css.includes('.wrap.docked .rsz { display: none; }'), '贴边态手柄未隐藏');
  assert.ok(css.includes('.wrap.dragging'), '缺拖动态阴影');
  assert.ok(css.includes('button.edge {'), '缺贴边开关样式');
  assert.ok(css.includes('.hd {') && /cursor: grab/.test(css), '标题栏应为可拖动光标');
});

t('点击委托用 closest 上溯（SVG/链接都能命中）', () => {
  const i = content.indexOf("wrap.addEventListener('click', (e) => {", content.indexOf('function ensurePanel'));
  assert.ok(i > 0, '找不到面板点击委托');
  const seg = content.slice(i, i + 1400);   // 动态速览选项卡分支在前，窗口放宽
  assert.ok(seg.includes("e.target.closest('[data-act]')"), '应 closest 上溯');
  assert.ok(seg.includes("panelChrome.state.pinned = true"), '贴边展开时点面板应固定展开');
});

t('骨架接线：ensurePanel 创建 makePanelChrome 并挂载拖动/拉伸/全局监听', () => {
  assert.ok(content.includes('function makePanelChrome(cfg) {'), '缺工厂');
  const seg = slice(content, 'panelChrome = makePanelChrome({', 'applyPanelLayout();');
  ['installDrag', 'installResize', 'bind', 'peek: 34', 'snap: 14', 'panelPosFree', 'panelHiddenEdge', 'panelEdgeHide'].forEach((k) => {
    assert.ok(seg.includes(k), '配置缺 ' + k);
  });
  assert.ok(seg.includes('saveWH: () => SET.saveSettings({ panelWidth: S.panelWidth, panelH: S.panelH })'), '拉伸结束应保存尺寸');
});

t('会话内关闭：host 隐藏 + 布局跳过；只在「关→重新开启」时恢复', () => {
  assert.ok(content.includes("else if (act === 'close')") && content.includes('panelClosed = true;'), '缺关闭分支');
  assert.ok(content.includes('if (!host || !wrap || panelClosed) return;'), '布局应跳过已关闭面板');
  assert.ok(content.includes('if (lastPanelEnabled === false && panelClosed)'), '无关设置变更不应复活面板');
  assert.ok(content.includes('panelChrome = null; panelClosed = false;'), '面板移除时应清骨架状态');
});

t('贴边开关被关掉 → 立即展开（照热榜）', () => {
  assert.ok(content.includes("if (panelChrome && panelChrome.state.dock && S.panelEdgeHide === false) panelChrome.undock(true);"), '缺 undock 分支');
});

t('折叠态贴边锚点重算', () => {
  const i = content.indexOf('function applyCollapsed()');
  const seg = content.slice(i, content.indexOf('function scheduleRender()', i));
  assert.ok(seg.includes("applyPanelLayout()"), '折叠后应重排（贴边锚点/自由位钳位）');
});

t('设置页：贴边隐藏开关 + 宽度上限 560', () => {
  assert.ok(optionsHtml.includes('id="panelEdgeHide"'), 'options 缺贴边开关');
  assert.ok(optionsHtml.includes('id="panelWidth" min="260" max="560"'), '宽度滑条上限应为 560');
  assert.ok(optionsJs.includes("bindToggle('panelEdgeHide', 'panelEdgeHide')"), 'options 未绑定贴边开关');
});

console.log('\n[3] makePanelChrome 行为级（vm 真实跑骨架）');

const chromeSrc = slice(content, '  function makePanelChrome(cfg) {', '  const PANEL_CSS = `');

function mkChromeSandbox() {
  const clsLog = [];
  const hostObj = { style: { cssText: '' } };
  const rectState = { left: 100, top: 50, width: 306, height: 380 };
  rectState.right = rectState.left + rectState.width;
  rectState.bottom = rectState.top + rectState.height;
  const wrapObj = {
    classList: {
      add(c) { if (clsLog.indexOf('+' + c) < 0) clsLog.push('+' + c); },
      remove(c) { if (clsLog.indexOf('-' + c) < 0) clsLog.push('-' + c); },
      toggle() {}
    },
    children: [], dataset: {},
    querySelector: () => null,
    addEventListener() {},
    getBoundingClientRect: () => Object.assign({}, rectState),
    matches: () => false
  };
  const saved = { pos: [], wh: 0 };
  const cfg = {
    host: () => hostObj,
    wrap: () => wrapObj,
    baseCss: 'BASE;',
    peek: 34, snap: 14, pinPt: 8,
    minW: 260, maxW: 560, minH: 180,
    edgeEnabled: () => true,
    freeGet: () => cfg._free || null,
    freeSet: (p) => { cfg._free = p; },
    edgeGet: () => cfg._edge || null,
    edgeSet: (e) => { cfg._edge = e; },
    savePos: () => { saved.pos.push({ free: cfg._free, edge: cfg._edge }); },
    saveWH: () => { saved.wh++; },
    getW: () => 306, getH: () => null,
    setWH: () => {},
    applySize: null,
    cornerCss: () => 'CORNER;',
    defaultPos: () => ({ left: 500, top: 20 }),
    onDockChange: null
  };
  const ctx = {
    window: { innerWidth: 1280, innerHeight: 800, addEventListener() {} },
    document: { addEventListener() {} },
    requestAnimationFrame: () => 0,
    setTimeout, clearTimeout, console
  };
  vm.createContext(ctx);
  vm.runInContext(chromeSrc + '\nthis.__mk = makePanelChrome;', ctx);
  return { mk: ctx.__mk, cfg, hostObj, wrapObj, clsLog, saved, rectState };
}

t('dock(right)：面板收到 peek 条位置并标记 docked，savePos 防抖后写入设置', async () => {
  const { mk, cfg, hostObj, clsLog, saved } = mkChromeSandbox();
  const c = mk(cfg);
  c.dock('right');
  // 展开位 (100,50) 被记住；贴边后 left = innerWidth - peek
  assert.ok(hostObj.style.cssText.includes('left:' + (1280 - 34) + 'px;'), '应收到 peek 条位置，实际：' + hostObj.style.cssText);
  assert.ok(clsLog.indexOf('+docked') >= 0, '应加 docked 类');
  await wait(460);
  assert.ok(saved.pos.length >= 1, 'savePos 应被调用');
  assert.strictEqual(cfg._edge, 'right');
  assert.deepStrictEqual(JSON.parse(JSON.stringify(cfg._free)), { left: 100, top: 50 });
});

t('undock：面板回到展开位、清除 docked 类与贴边记忆', async () => {
  const { mk, cfg, hostObj, clsLog, saved } = mkChromeSandbox();
  const c = mk(cfg);
  c.dock('right');
  await wait(460);
  c.undock(true);
  await wait(460);
  assert.ok(hostObj.style.cssText.includes('left:' + (1280 - 306 - 8) + 'px;'), '应回到屏内展开位（留 8px 边距），实际：' + hostObj.style.cssText);
  assert.ok(clsLog.indexOf('-docked') >= 0, '应移除 docked 类');
  assert.strictEqual(cfg._edge, null, '贴边记忆应清空');
  assert.strictEqual(saved.pos.length >= 2, true);
});

t('applyLayout：从设置恢复贴边（有自由位置 → 用它还原锚点）', () => {
  const { mk, cfg, hostObj, clsLog } = mkChromeSandbox();
  cfg._edge = 'left';
  cfg._free = { left: 200, top: 120 };
  const c = mk(cfg);
  c.applyLayout();
  // 左贴边收起：left = peek - width
  assert.ok(hostObj.style.cssText.includes('left:' + (34 - 306) + 'px;'), '应恢复左贴边，实际：' + hostObj.style.cssText);
  assert.ok(clsLog.indexOf('+docked') >= 0, '应恢复 docked 类');
});

t('applyLayout：贴边开关被关 → 清记忆、走自由位置', () => {
  const { mk, cfg, hostObj } = mkChromeSandbox();
  cfg._edge = 'right';
  cfg._free = { left: 200, top: 120 };
  cfg.edgeEnabled = () => false;
  const c = mk(cfg);
  c.applyLayout();
  assert.ok(hostObj.style.cssText.includes('left:200px;') && hostObj.style.cssText.includes('top:120px;'), '应用自由位置，实际：' + hostObj.style.cssText);
});

t('applyLayout：无自由位置也无贴边 → 四角默认位', () => {
  const { mk, cfg, hostObj } = mkChromeSandbox();
  const c = mk(cfg);
  c.applyLayout();
  assert.strictEqual(hostObj.style.cssText, 'CORNER;', '应走 cornerCss，实际：' + hostObj.style.cssText);
});

console.log('\n[4] 版本与文案');

t('manifest 版本与弹窗 CHANGELOG 有条目', () => {
  // 动态断言：升版本时无需再逐个改历史测试，同时校验 CHANGELOG 有当前版本条目
  assert.ok(/^\d+\.\d+\.\d+$/.test(manifest.version), 'manifest 版本格式异常');
  assert.ok(popupJs.includes("'v" + manifest.version + "'"), 'CHANGELOG 缺当前版本条目');
  assert.ok(popupJs.includes("'v" + CUR_VER + "'"), 'CHANGELOG 缺 v1.9.32（历史条目应保留）');
});
