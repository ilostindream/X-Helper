'use strict';
/* 第二十三轮 A 专项回归：极简回复残片（a861a7d）/整合面板手柄（c3d1be4）/
 * 多账号隔离（7d56a8c）边界深挖。
 * 残片：尾随标点/反引号/星号、无引号键值、全角冒号、Risk 大小写、值带
 * 空格、嵌套对象、截断数组/截断键、长 riskNote、单引号整串、回退路径
 * 与主路径同源、巡检首行完整+次行截断抢救。
 * 手柄：静止左缘 32 纵向微调不误贴边、指针压边仍贴、第二指针不抢、
 * 标题栏拖贴边手柄焦点回退、左拉伸不压破 minW。
 * 多账号：force 清空陈旧守卫、盘上 self 不盖新识别章、后台 settled
 * self/rel 盖章门控、收益 tz/purge/AUTO/模板恢复补门、工作台复位补漏。 */
const fs = require('fs');
const path = require('path');
const T = require('../src/text-core.js');
require('../src/text-core.js');
const R = require('../src/reply-review-core.js');
let pass = 0, fail = 0;
const eq = (name, got, want) => { if (got === want) pass++; else { fail++; console.log('FAIL', name, JSON.stringify(got), '!=', JSON.stringify(want)); } };
const ok = (cond, name) => eq(name, !!cond, true);
const S = (x) => T.sanitizeDraft(x);

// —— 残片变体（主路径）——
const fragCases = [
  ['尾随句号', '说得对 {"risk":"none"}。', '说得对'],
  ['尾随感叹', '说得对 {"risk":"none"}！', '说得对'],
  ['行内代码包裹', '说得对 `{"risk":"none"}`', '说得对'],
  ['加粗包裹', '说得对 **{"risk":"none"}**', '说得对'],
  ['无引号键', '说得对 {risk:"none"}', '说得对'],
  ['无引号值', '说得对 {"risk":none}', '说得对'],
  ['全无引号', '说得对 {risk:none}', '说得对'],
  ['全角冒号', '说得对 {"risk"："none"}', '说得对'],
  ['Risk大写键', '说得对 {"Risk":"none"}', '说得对'],
  ['值带空格', '说得对 {"risk":" none "}', '说得对'],
  ['嵌套对象二层', '说得对 {"risk":"none","meta":{"a":{"b":1}}}', '说得对'],
  ['截断数组值', '说得对 {"risk":"none","tags":["a"', '说得对'],
  ['截断键带闭引号', '说得对 {"risk"', '说得对'],
  ['截断键ris', '说得对 {"ris', '说得对'],
  ['截断键ri', '说得对 {"ri', '说得对'],
  ['长riskNote', '说得对 {"risk":"none","riskNote":"' + '长'.repeat(1600) + '"}', '说得对'],
  ['无引号头部', '{risk:"none"}说得对', '说得对'],
  ['大写头部', '{"Risk":"none"}说得对', '说得对'],
  ['单引号整串', "{'reply':'说得对','risk':'none'}", '说得对'],
  ['无引号整串', "{reply:'说得对',risk:'none'}", '说得对'],
  ['括号元数据', '说得对 [risk: none]', '说得对'],
  ['非枚举不误删', '说得对 {"risk":"high"}', '说得对 {"risk":"high"}'],
  ['无引号非枚举不误删', '说得对 {risk:high}', '说得对 {risk:high}'],
  ['中间JSON后有话', '他说 {"risk":"none"} 然后走了', '他说 {"risk":"none"} 然后走了'],
  ['讨论字段', '这个字段叫 {"risk": "high"}', '这个字段叫 {"risk": "high"}'],
];
for (const [name, input, want] of fragCases) eq('残片·' + name, S(input), want);

// —— 回退路径（text-core 缺席）与主路径同口径 ——
{
  const saved = globalThis.XAM.Text;
  delete globalThis.XAM.Text;
  try {
    for (const [name, input, want] of fragCases) eq('回退·' + name, R.sanitizeDraft(input), want);
    eq('回退·头部数组', R.sanitizeDraft('[{"risk":"none"}]说得对'), '说得对');
    eq('回退·头部双对象', R.sanitizeDraft('{"risk":"none"}{"risk":"none"}说得对'), '说得对');
    eq('回退·括号元数据', R.sanitizeDraft('说得对 (risk: none)'), '说得对');
    eq('回退·null值', R.sanitizeDraft('说得对 {"risk":null}'), '说得对');
  } finally { globalThis.XAM.Text = saved; }
}

// —— 巡检解析抢救 ——
{
  const cand = [{ id: '111', text: '原评论' }, { id: '222', text: '另一条' }];
  const d = (raw) => R.parseDraftResponse(raw, cand).map((x) => [x.draft, x.risk]);
  eq('巡检·单引号整批', JSON.stringify(d("[{'id':'111','reply':'说得对','risk':'none'},{'id':'222','reply':'第二条','risk':'bot'}]")),
    JSON.stringify([['说得对', 'none'], ['第二条', 'bot']]));
  eq('巡检·首行完整次行截断', JSON.stringify(d('[{"id":"111","reply":"说得对","risk":"none"},{"id":"222","reply":"第二条截断')),
    JSON.stringify([['说得对', 'none'], ['第二条截断', 'review']]));
  eq('巡检·已解析不被抢救覆盖', d('[{"id":"111","reply":"说得对","risk":"none"}]')[0][0], '说得对');
}

// —— 手柄行为模拟（抽取真实 makePanelChrome）——
(function simulateGrip() {
  const content = fs.readFileSync(path.join(__dirname, '..', 'src', 'content.js'), 'utf8');
  const start = content.indexOf('function makePanelChrome(cfg)');
  let depth = 0, end = -1;
  for (let j = content.indexOf('{', start); j < content.length; j++) {
    if (content[j] === '{') depth++;
    else if (content[j] === '}') { depth--; if (!depth) { end = j; break; } }
  }
  ok(start >= 0 && end > start, '手柄·makePanelChrome 可抽取');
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
  const rect = { left: 32, top: 100, width: 308, height: 380, right: 340, bottom: 480 };
  const wrap = fakeEl();
  wrap.getBoundingClientRect = () => ({ ...rect });
  const hd = fakeEl(); const edgeBtn = fakeEl(); const grip = fakeEl(); const rszL = fakeEl();
  rszL.dataset.rsz = 'l';
  grip.closest = () => grip;
  wrap.querySelector = (sel) => (sel === '.hd' ? hd : sel === '[data-act="edge"]' ? edgeBtn : null);
  wrap.querySelectorAll = (sel) => (sel === '.rsz' ? [rszL] : []);
  let activeEl = null;
  wrap.getRootNode = () => ({ activeElement: activeEl });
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
  let free = null, edge = null; const savedWH = [];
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
      savePos() {}, saveWH() {},
      getW: () => 306, getH: () => 380, setWH: (w, h) => savedWH.push([w, h]), applySize() {},
      cornerCss: () => '', defaultPos: () => ({ left: 32, top: 100 }), onDockChange() {},
    });
    chrome.installDrag(); chrome.installResize(); chrome.bind();
    const ev = (x, y, extra) => Object.assign({
      button: 0, isPrimary: true, isTrusted: true, pointerId: 1, buttons: 1,
      clientX: x, clientY: y, target: grip, preventDefault() {}, stopPropagation() {},
    }, extra || {});

    // 静止左缘 32 纵向拖 60px 松手：不误贴边，自由落盘
    grip.fire('pointerdown', ev(20, 110));
    grip.fire('pointermove', ev(20, 170));
    grip.fire('pointerup', ev(20, 170, { buttons: 0 }));
    runTimers();
    ok(!chrome.state.dock && rect.left === 32 && rect.top === 160, '手柄·静止左缘纵拖不误贴边');

    // 静止左缘向右微拖到 36 松手：仍在判定区内但非新进入，不贴边
    grip.fire('pointerdown', ev(20, 170));
    grip.fire('pointermove', ev(24, 170));
    grip.fire('pointerup', ev(24, 170, { buttons: 0 }));
    runTimers();
    ok(!chrome.state.dock && rect.left === 36, '手柄·判定区内微拖不贴边');

    // 静止左缘把指针压到屏幕边（pinPt 内）：明确贴边意图，贴边
    grip.fire('pointerdown', ev(24, 170));
    grip.fire('pointermove', ev(0, 170));
    grip.fire('pointerup', ev(0, 170, { buttons: 0 }));
    ok(chrome.state.dock === 'left', '手柄·指针压边仍贴边');
    chrome.undock(false); runTimers();
    rect.left = 100; rect.right = 408; rect.top = 100; rect.bottom = 480;

    // 从判定区外拖入左钳制位：贴边（既有口径不回归）
    grip.fire('pointerdown', ev(90, 110));
    grip.fire('pointermove', ev(0, 110));
    grip.fire('pointerup', ev(0, 110, { buttons: 0 }));
    ok(chrome.state.dock === 'left', '手柄·区外拖入仍贴边');
    chrome.undock(false); runTimers();

    // 第二指针不抢：拖动中另一 pointerId 按下标题栏，首指针照常收尾
    rect.left = 200; rect.right = 508; rect.top = 100; rect.bottom = 480;
    grip.fire('pointerdown', ev(190, 110));
    hd.fire('pointerdown', ev(300, 110, { pointerId: 2, target: hd }));
    grip.fire('pointermove', ev(240, 110));
    grip.fire('pointerup', ev(240, 110, { buttons: 0 }));
    runTimers();
    ok(!chrome.state.dock && rect.left === 250 && !chrome.state.dragging, '手柄·第二指针不抢状态机');

    // 标题栏拖到右缘贴边、手柄持焦点：焦点回退 peek 把手
    activeEl = grip;
    hd.fire('pointerdown', ev(300, 110, { target: hd }));
    hd.fire('pointermove', ev(1590, 110, { target: hd }));
    hd.fire('pointerup', ev(1590, 110, { buttons: 0, target: hd }));
    ok(chrome.state.dock === 'right' && edgeBtn.focused >= 1, '手柄·标题栏拖贴边焦点回退');
    chrome.undock(false); runTimers();
    activeEl = null;

    // 左拉伸：右缘 232 时上限 right-32=200 < minW 260，宽度不压破下限
    rect.left = 32; rect.width = 200; rect.right = 232; rect.top = 100; rect.bottom = 480;
    rszL.fire('pointerdown', ev(32, 200, { target: rszL }));
    rszL.fire('pointermove', ev(0, 200, { target: rszL }));
    ok(savedWH.length && savedWH[savedWH.length - 1][0] === 260, '手柄·左拉伸不压破 minW');
    rszL.fire('pointerup', ev(0, 200, { buttons: 0, target: rszL }));
    chrome.destroy();
  } finally {
    global.setTimeout = realSetTimeout; global.clearTimeout = realClearTimeout;
  }
})();

// —— 多账号接线守卫 ——
{
  const content = fs.readFileSync('src/content.js', 'utf8');
  const bg = fs.readFileSync('src/background.js', 'utf8');
  const earn = fs.readFileSync('src/earnings-ui.js', 'utf8');
  const wb = fs.readFileSync('src/workbench.js', 'utf8');
  ok(content.includes('陈旧页签点「清空」走 force 直写'), '多账号·force 清空陈旧守卫');
  ok(content.includes('盘上 self 不是本页新识别，不盖 selfChangedAt'), '多账号·盘上 self 不洗陈旧判定');
  ok(content.includes("owner: String(state.self || '').toLowerCase()"), '多账号·rel 增量盖账号章');
  ok(bg.includes('activeBg === curSelfBg && self !== activeBg'), '多账号·后台 settled 异账号 self 不翻身份');
  ok(bg.includes('activeM !== ownerM'), '多账号·后台 rel 盖章不一致丢弃');
  ok(earn.includes('时区快照写账号域 META'), '多账号·收益时区快照补门');
  ok(earn.includes('换仓/陈旧页签不清新分账逐小时桶'), '多账号·收益 purge 补门');
  ok(earn.includes('claim 是异步的，等待期切号'), '多账号·AUTO 重放前复查门控');
  ok(earn.includes('旧账号文章补全不把旧模板/userId 重放到新账号会话'), '多账号·文章补全模板补门');
  ok(earn.includes('盖章失败（handle='), '多账号·pageHandle 识别源扩导航按钮');
  for (const frag of ['earnings = null; earnMeta = null; earnLoaded = false;', "polishOut = '';",
    'studioDraftInputs = {};', "articleProposalText = '';", 'bmBreak = null;']) {
    ok(wb.includes(frag), '多账号·复位补漏 ' + frag.slice(0, 28));
  }
  ok(wb.includes('排队者合并成一次重探'), '多账号·换仓队列合并排空');
  ok(content.includes("new Intl.Segmenter(undefined, { granularity: 'grapheme' })"), '极简·字素簇截字');
}

console.log('test_r23a_regression: ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
