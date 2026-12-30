/* 第五轮 D 区：精灵菜单 portal 定位 + 候选博主抽屉形态
 * 出处：商店版 0.1.26 view.js spiritMenuPosition:2083/clampFloatingPos:6240/
 * renderHeroSpirit template:2072/renderBenchmarksTab addDrawer:4522，
 * main.js positionSpiritMenu:4764，styles.js .hero-spirit-hover:3880/.bm-*:2539 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const C = require(path.join(ROOT, 'src/workbench-core.js'));
const js = read('src/workbench.js'), css = read('src/workbench.css');
let pass = 0;
const t = (name, fn) => { fn(); pass++; console.log('  ✓ ' + name); };

t('spiritMenuPosition 左侧：gap6 贴精灵左、垂直居中、不压收益数字', () => {
  const pos = C.spiritMenuPosition({ left: 900, right: 946, top: 300, bottom: 346 }, 700,
    { width: 90, height: 56 }, { width: 1280, height: 800 });
  assert.deepStrictEqual(pos, { side: 'left', right: 386, bottom: 449 });
});
t('spiritMenuPosition 左侧不够宽→上方（右对齐精灵右缘）', () => {
  const pos = C.spiritMenuPosition({ left: 200, right: 246, top: 300, bottom: 346 }, 150,
    { width: 90, height: 56 }, { width: 360, height: 640 });
  assert.deepStrictEqual(pos, { side: 'above', right: 114, bottom: 346 });
});
t('spiritMenuPosition 上方不够高→下方', () => {
  const pos = C.spiritMenuPosition({ left: 200, right: 246, top: 40, bottom: 86 }, 150,
    { width: 90, height: 56 }, { width: 360, height: 640 });
  assert.deepStrictEqual(pos, { side: 'below', right: 114, bottom: 492 });
});
t('spiritMenuPosition 边界：恰好 amountRight+3 走左侧、差 1px 走上方', () => {
  const menu = { width: 90, height: 56 }, vp = { width: 1280, height: 800 };
  assert.strictEqual(C.spiritMenuPosition({ left: 900, right: 946, top: 300, bottom: 346 }, 801, menu, vp).side, 'left');
  assert.strictEqual(C.spiritMenuPosition({ left: 900, right: 946, top: 300, bottom: 346 }, 802, menu, vp).side, 'above');
});
t('clampFloatingPosRB 四边钳制/超视口居中/更大贴边（原版 clampFloatingPos）', () => {
  assert.deepStrictEqual(C.clampFloatingPosRB({ right: -50, bottom: 9999 }, { width: 90, height: 56 }, { width: 360, height: 640 }, 6), { right: 6, bottom: 578 });
  assert.deepStrictEqual(C.clampFloatingPosRB({ right: 100, bottom: 100 }, { width: 355, height: 635 }, { width: 360, height: 640 }, 6), { right: 2, bottom: 2 });
  assert.deepStrictEqual(C.clampFloatingPosRB({ right: 100, bottom: 100 }, { width: 400, height: 700 }, { width: 360, height: 640 }, 6), { right: 0, bottom: -60 });
});
t('菜单 portal：template 克隆进 tip portal、force-hover、hoverIntent 260', () => {
  assert.ok(js.includes('<template><span class="xwb-spirit-menu"'));
  assert.ok(js.includes('const portal = ensureTip().parentElement;'));
  assert.ok(js.includes("wrap.classList.add('force-hover')"));
  assert.ok(js.includes('closeDelay: 260') && js.includes('spiritHover().attach(wrap, el, { side: pos.side })'));
  assert.ok(js.includes('C.spiritMenuPosition(wrap.getBoundingClientRect()'));
  assert.ok(js.includes("if (pos.side !== 'left') el.classList.add(pos.side);"));
});
t('菜单关闭口径：重绘/路由隐藏/resize/内容滚动/揉脸/点击先关后分发', () => {
  assert.ok(js.includes('if (html !== lastBodyHtml) { hideSpiritMenu(); hideTip();'));
  assert.ok(js.includes('if (root.hidden) hidePanelLayers();'));
  assert.ok(js.includes("window.addEventListener('resize', settleFloatingLayers)")); // 第十七批：浮层收起收口 settleFloatingLayers
  assert.ok(js.includes("if (ev.target && ev.target.id === 'xwbBody') hideSpiritMenu();"));
  assert.ok(js.includes('hideSpiritMenu();\n    const wrap = heroWrap();'));
  assert.ok(js.includes('const a = btn.getAttribute(\'data-act\');\n      hideSpiritMenu();'));
});
t('菜单键盘：ArrowDown/Tab 进菜单、Esc/Shift+Tab 回精灵、上下切换首尾', () => {
  assert.ok(js.includes("ev.key === 'ArrowDown' || (ev.key === 'Tab' && !ev.shiftKey)"));
  assert.ok(js.includes("event.key === 'Escape' || (event.shiftKey && event.key === 'Tab' && event.target === first)"));
  assert.ok(js.includes('(event.target === first ? last : first).focus({ preventScroll: true });'));
});
t('菜单 CSS 原版数值：fixed/阴影 hex/桥/箭头三向/无过渡', () => {
  assert.ok(css.includes('position:fixed;z-index:10;pointer-events:auto'));
  assert.ok(css.includes('box-shadow:0 2px 10px #0f141925,0 0 0 1px #53647135'));
  assert.ok(css.includes('.xwb-spirit-menu::before{content:"";position:absolute;left:100%;height:100%;width:10px}'));
  assert.ok(css.includes('.xwb-spirit-menu.above::after{top:100%;right:20px;transform:translateY(-50%) rotate(135deg)}'));
  assert.ok(css.includes('.xwb-spirit-menu.below::after{top:0;right:20px;transform:translateY(-50%) rotate(-45deg)}'));
  assert.ok(!/\.xwb-spirit-menu\{[^}]*transition/.test(css), '无入场过渡');
  assert.ok(!css.includes('.xwb-spirit-menu{position:absolute'), '不再内联 absolute');
});
t('候选并入抽屉：排序/去重/is-cand/×忽略/角标，抽屉外列表已删', () => {
  assert.ok(js.includes('const candByHandle = new Map();') && js.includes('const seenHandles = new Set();'));
  assert.ok(js.includes("if (bmGroup === 'all') {") && js.includes('pushCard(c, candByHandle.get(k))'));
  assert.ok(js.includes("'<div class=\"xwb-bmpreset is-cand\" role=\"button\" tabindex=\"0\""));
  assert.ok(js.includes('class="xwb-bmpresetdismiss" data-act="bm-cand-dismiss"'));
  assert.ok(js.includes("c.maxViews > 0 ? '🔥 ' + C.count(c.maxViews, lang())"));
  assert.ok(js.includes("L3('同频爆款', 'Spotted', '注目')"));
  assert.ok(!js.includes('xwb-bmcands') && !js.includes('刷推发现的候选博主'));
});
t('抽屉 CSS 原版数值：盒/头/网格/卡/徽章/忽略/头像/角标/chev', () => {
  assert.ok(css.includes('.xwb-bmdrawer{margin:0 0 8px;padding:9px 10px;border-radius:12px;background:var(--soft)'));
  assert.ok(css.includes('scroll-snap-type:x proximity'));
  assert.ok(css.includes('.xwb-bmpreset.is-cand:not(.added){border-color:rgba(234,88,12,.22)}'));
  assert.ok(css.includes('.xwb-bmpresetdismiss{position:absolute;top:4px;left:4px;z-index:2;width:15px;height:15px'));
  assert.ok(css.includes('.xwb-bmpreset:hover .xwb-bmpresetdismiss,.xwb-bmpreset:focus-within .xwb-bmpresetdismiss{opacity:1;pointer-events:auto}'));
  assert.ok(css.includes('background:linear-gradient(135deg,rgba(29,155,240,.18),rgba(59,130,246,.12))'));
  assert.ok(css.includes('.xwb-bmpresettag{position:absolute;right:0;bottom:0'));
  assert.ok(css.includes('border-radius:8px 0 11px 0'));
  assert.ok(css.includes('.xwb-bmchev{flex:none;transition:transform .18s ease}'));
  assert.ok(css.includes('.xwb-bmdrawerbtn.on{background:rgba(59,130,246,.12)'));
});
console.log('\nround5d: ' + pass + ' passed');
