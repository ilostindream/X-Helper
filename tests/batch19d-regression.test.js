'use strict';
/* 第十九批轨D：面板最小化后小推飞到最小面板右上沿停靠。
 * 停靠节点创建/清理、reduced-motion 直达、pointer-events 不挡点击、
 * 重复收展不叠动画守卫、飞行弧线几何、皮肤同步。 */
const fs = require('fs');
const assert = require('assert');
const js = fs.readFileSync('src/workbench.js', 'utf8');
const css = fs.readFileSync('src/workbench.css', 'utf8');
let pass = 0;
const ok = (c, m) => { assert.ok(c, m); pass++; };

// —— 接线锁：节点在迷你卡内、收展/拖动/换肤三处钩子 ——
ok(js.includes('<span class="xwb-perch" id="xwbPerch" hidden>') && js.includes('xwb-perch-bubble') && js.includes('xwb-perch-fig" role="button"'),
  '停靠节点在 shellMiniHtml 迷你卡内');
ok(js.includes('syncPerch(); // 停靠小推随收展态就位/隐藏'), 'applyCollapse 同步停靠态');
ok(js.includes('const perchFrom = perchCaptureFrom(!!v);'), 'setCollapsed 切换前捕获飞行起点');
ok(js.includes('startPerchFlight(collapsed, perchFrom, to);'), 'setCollapsed 落位后起飞（双分支）');
ok((js.match(/startPerchFlight\(collapsed, perchFrom, to\)/g) || []).length === 2, '嵌入/悬浮两分支都起飞');
ok(js.includes('settlePerchFlight(); // 抓拖时停靠飞行先结算回锚'), '抓拖先结算飞行');
ok((js.match(/perchSkinSync\(\)/g) || []).length >= 3, 'applySpriteSkin 换装同步停靠形象');
ok(js.includes('Sprite.HERO_SPIRIT_BROOM_SVG'), '飞行复用现有扫帚形象不另造');
ok(js.includes('wireCustomBlink(el); // 自定义 main img 眨眼接线'), '自定义皮肤停靠眨眼接线');
ok(js.includes('const PERCH_FLY_IN_MS = 760;') && js.includes('const PERCH_FLY_OUT_MS = 640;'),
  '飞行时长 760/640ms 在 600-900 口径内');
ok(js.includes("easing: 'ease-in-out'"), '飞行 ease-in-out');

// —— CSS：右上沿压边、pointer-events none、呼吸、reduced-motion ——
for (const frag of [
  '.xwb-perch{position:absolute;right:8px;top:-34px;width:46px;height:42px;z-index:5;display:block;pointer-events:none}',
  '.xwb-perch[hidden]{display:none}',
  '.xwb-perch.fly-right .xwb-perch-fig{transform:scaleX(-1)}',
  '.xwb-perch-flying{position:fixed;right:auto;width:76px;height:47px;z-index:2147483500;',
  '@keyframes xwb-perch-breathe{0%,100%{transform:translateY(0) scale(1,1)}50%{transform:translateY(-1.6px) scale(1.015,.985)}}',
  '@media (prefers-reduced-motion:reduce){.xwb-perch-fig>*{animation:none!important}}',
]) ok(css.includes(frag), 'css 含 ' + frag);
ok(/@media \(prefers-reduced-motion:no-preference\)\{\n\.xwb-perch:not\(\.xwb-perch-flying\)/.test(css),
  '停靠呼吸仅 no-preference');

// —— 真执行停靠状态机（抽源码 + 假 DOM）——
class FakeEl {
  constructor(cls) {
    this.className = cls || ''; this.children = []; this.parentNode = null;
    this.hidden = false; this.style = {}; this.innerHTML = ''; this.removed = false;
    this.animateCalls = [];
    const set = new Set(this.className.split(' ').filter(Boolean));
    this._set = set;
    this.classList = {
      add: (...c) => c.forEach((x) => set.add(x)),
      remove: (...c) => c.forEach((x) => set.delete(x)),
      toggle: (c, f) => { if (f) set.add(c); else set.delete(c); },
      contains: (c) => set.has(c),
    };
  }
  get firstChild() { return this.innerHTML ? {} : null; }
  querySelector(sel) { return sel === '.xwb-perch-fig' ? this._fig : null; }
  appendChild(n) { if (n.parentNode) n.parentNode.children = n.parentNode.children.filter((x) => x !== n); n.parentNode = this; this.children.push(n); return n; }
  remove() { this.removed = true; if (this.parentNode) this.parentNode.children = this.parentNode.children.filter((x) => x !== this); this.parentNode = null; }
  removeAttribute() { this.style = {}; }
  getBoundingClientRect() { return this._rect || { left: 600, top: 700, width: 46, height: 42, right: 646, bottom: 742 }; }
  animate(frames, opts) {
    const anim = { frames, opts, cancelled: 0, onfinish: null, oncancel: null,
      cancel() { this.cancelled++; } };
    this.animateCalls.push(anim);
    return anim;
  }
}
function makeWorld(reduced) {
  const fab = new FakeEl('xwb-minicard');
  fab._rect = { left: 500, top: 720, width: 300, height: 110, right: 800, bottom: 830 };
  const perch = new FakeEl('xwb-perch');
  perch.hidden = true;
  perch._fig = new FakeEl('xwb-perch-fig');
  fab.appendChild(perch);
  const body = new FakeEl('body');
  const strays = [];
  const settings = { aiSpriteSkin: 'fox' };
  let blinkWired = 0;
  const src = js.slice(js.indexOf('const PERCH_FLY_IN_MS'), js.indexOf('function applyCollapse()'));
  const factory = new Function('deps', `
    let collapsed = deps.collapsed;
    const $ = deps.$, document = deps.document, window = deps.window, root = null;
    const appliedSpriteSkin = '', settings = deps.settings;
    const normalizeSpriteSkin = (id) => id || 'fox';
    const spriteSkinSvg = (id) => '<svg data-skin="' + id + '"></svg>';
    const Sprite = { HERO_SPIRIT_BROOM_SVG: '<svg data-broom="1"></svg>', HERO_SPIRIT_SVG: '', SPRITE_SVG: '' };
    const wireCustomBlink = () => { deps.blink(); return 1; };
    ${src}
    return { syncPerch, startPerchFlight, settlePerchFlight, perchSkinSync, perchFlightFrames,
      perchDockRect, setCollapsed: (v) => { collapsed = v; } };`);
  const api = factory({
    collapsed: true, settings,
    $: (id) => (id === 'xwbFab' ? fab : id === 'xwbPerch' ? perch : null),
    document: { body, querySelectorAll: () => [perch, ...strays] },
    window: { matchMedia: () => ({ matches: !!reduced }) },
    blink: () => { blinkWired++; },
  });
  return { fab, perch, body, strays, settings, api, blink: () => blinkWired };
}

// 创建/停靠：collapsed 同步后节点在迷你卡内可见、皮肤已绘、眨眼接线
{
  const w = makeWorld(false);
  w.api.syncPerch();
  ok(w.perch.parentNode === w.fab && w.perch.hidden === false, '停靠节点锚迷你卡且可见');
  ok(w.perch._fig.innerHTML.includes('data-skin="fox"'), '停靠形象按当前皮肤绘制');
  ok(w.blink() >= 1, '停靠绘制后接自定义眨眼');
  const dock = w.api.perchDockRect();
  ok(dock.left === 800 - 8 - 46 && dock.top === 720 - 34 && dock.width === 46 && dock.height === 42,
    '停靠位=迷你卡右上沿压边 8px');
  // 皮肤切换同步换装
  w.settings.aiSpriteSkin = 'lucky-cat';
  w.api.perchSkinSync();
  ok(w.perch._fig.innerHTML.includes('data-skin="lucky-cat"'), '皮肤切换停靠形象同步换');
  // 展开清理：隐藏且仍锚迷你卡，不残留 body
  w.api.setCollapsed(false);
  w.api.syncPerch();
  ok(w.perch.hidden === true && w.perch.parentNode === w.fab, '展开后停靠节点隐藏回锚');
  // stray 节点清理
  const stray = new FakeEl('xwb-perch'); w.body.appendChild(stray); w.strays.push(stray);
  w.api.syncPerch();
  ok(stray.removed === true, 'stray 停靠节点被清理不残留');
}

// reduced-motion：直接就位不飞
{
  const w = makeWorld(true);
  const flew = w.api.startPerchFlight(true, { left: 700, top: 500, width: 50, height: 46 }, w.api.perchDockRect());
  ok(flew === false && w.perch.animateCalls.length === 0, 'reduced-motion 不起飞');
  ok(w.perch.parentNode === w.fab && w.perch.hidden === false, 'reduced-motion 直接停靠就位');
}

// 飞行入/不叠动画/落地结算
{
  const w = makeWorld(false);
  w.api.syncPerch();
  const from = { left: 720, top: 520, width: 50, height: 46 };
  ok(w.api.startPerchFlight(true, from, w.api.perchDockRect()) === true, '最小化起飞');
  ok(w.perch.parentNode === w.body && w.perch.classList.contains('xwb-perch-flying'), '飞行层临时挂 body');
  ok(w.perch._fig.innerHTML.includes('data-broom'), '飞行形象为扫帚');
  const a1 = w.perch.animateCalls[0];
  ok(a1.opts.duration === 760 && a1.opts.easing === 'ease-in-out', '飞入 760ms ease-in-out');
  // 重复触发：先取消在飞再起新飞，不叠
  w.api.startPerchFlight(true, from, w.api.perchDockRect());
  ok(a1.cancelled === 1 && w.perch.animateCalls.length === 2, '重复最小化取消旧动画不叠');
  const a2 = w.perch.animateCalls[1];
  a1.onfinish && a1.onfinish(); // 旧收尾已被摘除/守卫，不抢结算
  ok(w.perch.parentNode === w.body, '旧动画收尾不抢新飞行结算');
  a2.onfinish();
  ok(w.perch.parentNode === w.fab && w.perch.hidden === false
    && !w.perch.classList.contains('xwb-perch-flying'), '落地回锚迷你卡停靠');
  ok(w.perch._fig.innerHTML.includes('data-skin='), '落地重绘 main 停靠形象（非扫帚）');
  // 展开飞回（无 hero 上飘淡出）后隐藏清理
  w.api.setCollapsed(false);
  ok(w.api.startPerchFlight(false, w.api.perchDockRect(), null) === true, '展开起飞');
  const a3 = w.perch.animateCalls[2];
  ok(a3.opts.duration === 640 && a3.frames[a3.frames.length - 1].opacity === 0, '无 hero 上飘淡出 640ms');
  a3.onfinish();
  ok(w.perch.hidden === true && w.perch.parentNode === w.fab, '飞回后隐藏回锚不残留');
  // 抓拖结算：飞行中 settle 立即回锚
  w.api.setCollapsed(true);
  w.api.startPerchFlight(true, from, w.api.perchDockRect());
  w.api.settlePerchFlight();
  ok(w.perch.parentNode === w.fab && w.perch.hidden === false, '抓拖结算飞行回锚停靠');
}

// 弧线几何：起终中心对齐、中段抬升、倾斜方向、尺寸收束
{
  const w = makeWorld(false);
  const from = { left: 700, top: 500, width: 50, height: 46 }; // 中心 725,523
  const to = { left: 746, top: 686, width: 46, height: 42 }; // 中心 769,707
  const frames = w.api.perchFlightFrames(from, to, false);
  ok(frames.length === 4 && frames[0].offset === 0 && frames[3].offset === 1, '四关键帧起终 offset');
  const center = (f) => {
    const m = /translate\((-?[\d.]+)px,(-?[\d.]+)px\)/.exec(f.transform);
    return { x: 725 + Number(m[1]) + (parseFloat(f.width) - 76) / 2,
      y: 523 + Number(m[2]) + (parseFloat(f.height) - 47) / 2 };
  };
  const c0 = center(frames[0]), c3 = center(frames[3]), c1 = center(frames[1]);
  ok(Math.abs(c0.x - 725) < 0.01 && Math.abs(c0.y - 523) < 0.01, '起点中心=hero 中心');
  ok(Math.abs(c3.x - 769) < 0.01 && Math.abs(c3.y - 707) < 0.01, '终点中心=停靠中心');
  ok(c1.y < 523 + (707 - 523) * 0.38 - 10, '中段弧线抬升');
  ok(/rotate\(11deg\)/.test(frames[1].transform), '向右飞轻微倾斜');
  ok(frames[0].width === '76px' && frames[3].width === '46px' && frames[3].height === '42px',
    '尺寸扫帚 76x47 收束停靠 46x42');
  const back = w.api.perchFlightFrames(to, from, false);
  ok(/rotate\(-11deg\)/.test(back[1].transform), '向左飞反向倾斜');
}

console.log('batch19d_regression: ' + pass + ' passed');
