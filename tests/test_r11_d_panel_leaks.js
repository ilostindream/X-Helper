/* 第十一轮 D：长会话面板内存与监听清理。
 * 整合面板/热榜反复开关（设置两开关全关拆除→重开、showRank 关→开）此前每轮
 * 净增全局监听与 tick 任务且永不摘除：makePanelChrome bind/installDrag/
 * installResize 共 5 个 document/window 监听、ensurePanel 主题 tick 1 个、
 * installRankDrag/installRankResize 各 1 个 window blur。
 * 模拟证据（抽取真实 makePanelChrome 执行 20 轮开关）：修复前 window 60 +
 * document 40 个监听残留、tick 任务 20 个；修复后均为 0（tick 存续期恒 1）。
 * 本测试锁定：destroy 摘全部全局监听、主题 tick 取消句柄、热榜 blur 单槽。 */
'use strict';
const fs = require('fs');
let pass = 0, fail = 0;
function ok(cond, name) { if (cond) { pass++; } else { fail++; console.log('FAIL: ' + name); } }

const content = fs.readFileSync('src/content.js', 'utf8');

// 1. makePanelChrome 全局监听走登记表，destroy 逐个摘除
ok(content.includes('const globalOffs = [];') && content.includes('const onGlobal = (target, type, fn, opts) => {'), '全局监听登记表');
ok((content.match(/onGlobal\((window|document),/g) || []).length === 5, 'chrome 五处全局监听全走登记表');
ok(content.includes('function destroy() {') && content.includes('while (globalOffs.length)'), 'destroy 摘全部全局监听');
ok(content.includes('resetPos: resetPos, destroy: destroy,'), 'destroy 对外暴露');
ok(content.includes('if (panelChrome && panelChrome.destroy) panelChrome.destroy();'), '面板拆除路径调用 destroy');

// 2. 主题 tick 取消句柄：重注册前取消旧、拆除时取消
ok(content.includes('let panelThemeTickOff = null;'), '主题 tick 取消句柄声明');
ok(content.includes('panelThemeTickOff = onTick800(() => {'), '主题 tick 保存取消句柄');
ok((content.match(/panelThemeTickOff\(\)/g) || []).length === 2, '重注册前与拆除时各取消一次');

// 3. 热榜 blur 单槽：重装先摘旧、dropRank 摘除
ok(content.includes('let rankDragBlur = null, rankResizeBlur = null;'), '热榜 blur 单槽声明');
ok(content.includes("if (rankResizeBlur) window.removeEventListener('blur', rankResizeBlur);"), '拉伸 blur 重装先摘旧');
ok(content.includes("if (rankDragBlur) window.removeEventListener('blur', rankDragBlur);"), '拖榜 blur 重装先摘旧');
ok(content.includes("window.removeEventListener('blur', rankDragBlur); rankDragBlur = null;"), 'dropRank 摘拖榜 blur');
ok(content.includes("window.removeEventListener('blur', rankResizeBlur); rankResizeBlur = null;"), 'dropRank 摘拉伸 blur');
ok(!content.includes("window.addEventListener('blur', (e) => { if (e.isTrusted === false) return; if (rankResize)"), '无匿名热榜拉伸 blur 残留');
ok(!content.includes("window.addEventListener('blur', (e) => { if (e.isTrusted === false) return; if (st) up({ pointerId: st.id }); }); // 合成 blur 不结束拖榜"), '无匿名热榜拖榜 blur 残留');

// 4. 模拟：抽取真实 makePanelChrome，20 轮创建→拆除后全局监听归零
(function simulate() {
  const start = content.indexOf('function makePanelChrome(cfg)');
  let depth = 0, end = -1;
  for (let j = content.indexOf('{', start); j < content.length; j++) {
    if (content[j] === '{') depth++;
    else if (content[j] === '}') { depth--; if (!depth) { end = j; break; } }
  }
  ok(start >= 0 && end > start, 'makePanelChrome 可抽取');
  function countingTarget() {
    const map = new Map();
    return {
      addEventListener(type, fn, opts) {
        const k = type + '|' + !!(opts && (opts === true || opts.capture));
        if (!map.has(k)) map.set(k, new Set());
        map.get(k).add(fn);
      },
      removeEventListener(type, fn, opts) {
        const s = map.get(type + '|' + !!(opts && (opts === true || opts.capture)));
        if (s) s.delete(fn);
      },
      count() { let n = 0; map.forEach((s) => { n += s.size; }); return n; }
    };
  }
  const win = countingTarget(); win.innerWidth = 1600; win.innerHeight = 900;
  const doc = countingTarget();
  function fakeEl() {
    const el = countingTarget();
    el.classList = { add() {}, remove() {}, toggle() {}, contains: () => false };
    el.style = {};
    el.querySelector = () => fakeEl();
    el.querySelectorAll = () => [];
    el.getBoundingClientRect = () => ({ width: 306, height: 380, left: 0, top: 0, right: 306, bottom: 380 });
    el.matches = () => false;
    return el;
  }
  const factory = new Function('window', 'document', 'hideHeatTip', 'hideBadgeTip',
    'requestAnimationFrame', 'cancelAnimationFrame',
    'let dragClickSuppressUntil = 0; return (' + content.slice(start, end + 1) + ');');
  const makePanelChrome = factory(win, doc, () => {}, () => {}, () => 1, () => {});
  let peak = 0;
  for (let cycle = 0; cycle < 20; cycle++) {
    const wrap = fakeEl(), host = fakeEl();
    const chrome = makePanelChrome({
      host: () => host, wrap: () => wrap, baseCss: '', peek: 34, snap: 14, pinPt: 8,
      minW: 260, maxW: 560, minH: 180,
      edgeEnabled: () => true, freeGet: () => null, freeSet() {}, edgeGet: () => null,
      edgeSet() {}, savePos() {}, saveWH() {}, getW: () => 306, getH: () => 380,
      setWH() {}, applySize() {}, cornerCss: () => '', defaultPos: () => ({ left: 0, top: 0 }),
      onDockChange() {}
    });
    chrome.installDrag(); chrome.installResize(); chrome.bind();
    peak = Math.max(peak, win.count() + doc.count());
    chrome.destroy();
  }
  ok(peak === 5, '存续期全局监听恒 5（实测峰值 ' + peak + '）');
  ok(win.count() === 0 && doc.count() === 0,
    '20 轮开关后全局监听归零（window ' + win.count() + ' / document ' + doc.count() + '）');
})();

console.log('r11-d panel leaks: ' + pass + ' pass, ' + fail + ' fail');
process.exit(fail ? 1 : 0);
