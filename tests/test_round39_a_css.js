/* 商店版 0.1.26 第三十九轮 A 区：CSS 数值/动效遗漏。
 * 方法：原版全部 JS 内嵌 CSS 与我方 src/*.css 全量比对——
 * 属性/属性值库存（冷门值 align-self:start、width:fit-content、
 * appearance/all/border-collapse 等）、自定义变量定义、
 * z-index、@media/@container/@keyframes 库存与同名帧体逐帧、
 * 伪类/属性选择器/组合符库存、hex/rgba/cubic-bezier/时长/
 * grid-template/box-shadow/border-radius/opacity/line-height/
 * gap/calc 表达式库存、transition/animation 简写拆分、
 * 复合/后代选择器类名组合映射（归一前缀）；逐候选回原版
 * 上下文与我方 JS 载体核对，改名等值/简写等值/继承等值/
 * 内联覆盖/结构不同剔除。
 * 真遗漏 3 组：vel-pill 图标尺寸、首行 ins-stream 金色、
 * 跟随分身卡回退头像 fb inset 内描边与深色变体。
 * 比例条去灰保留：.xwb-rbar-track 透明不改回原版 .ratio #cfd9de。
 * 残差（无载体/未移植/结构不同/既有口径/非 CSS 文件，不补）：
 * share-trial、post-markdown、desk 编辑器/标签/技能架整卡与
 * desk-floating sp-*、analysis an-question/an-details/an-log/
 * an-composer/an-welcome/an-thinker 简化形（无载体）、
 * membership pro-wait/pro-activate/image-quota/set-pq/
 * fol-seg-lock/pro-cloud-badge/perk-action、rg-history/
 * rg-all-done、celeb-sparks、paint 生图（含 cp-media .paint
 * 变量/cp-spell.paint）、cp-peek-vel、bm-perf-pill、ins-bars
 * 与 ins-spell-scholar orbit reverse（公式卡无 spell 载体）、
 * cp-persona-collapse、cp-bd-cards、set-group 分组结构、
 * set-select 自定义 chevron（既有口径）；ai-engine-card
 * grid 双列 gap 2px 7px 与咱们 flex 纵列 gap 3px 结构不同；
 * cp-mascot transition .62s 弹跳为施法飞行口径，咱们
 * xf-mascot 可点击 hover .25s 既有口径、施法走 cast-fly；
 * payout-celebration/update-peek/composer-polish/vel-badge/
 * vp/wm 卡/feed-views/period-reference/cp-posting 样式在
 * JS 内联（归 C 区）；.status-badge.is-off/is-neutral、
 * .cp-v-chip/.cp-vm-pill 基值、.set-gq-bar 基值我方无载体。 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8');
const wb = read('workbench.css'), af = read('ai-sprite-front.css');
let pass = 0, fail = 0;
const ok = (name, fn) => { try { fn(); pass++; console.log('  ✓ ' + name); } catch (e) { fail++; console.log('  ✗ ' + name + ' — ' + e.message); } };
const tail = (css) => css.slice(css.lastIndexOf('第三十九轮 A 区'));
const has = (css, s) => assert.ok(css.includes(s), '缺 ' + s);

ok('workbench：vel-pill 图标尺寸对齐 .vel-pill .xguru-vel-ic（原版 styles.js:2491,4246）', () => {
  has(tail(wb), '.xwb-vel-pill .xguru-vel-ic{width:15px;height:13px;display:block;flex:none;overflow:visible}');
  has(tail(wb), '.xwb-set-vel-tiers .xwb-vel-pill .xguru-vel-ic{width:13px;height:11px}');
});

ok('workbench：首行 ins-stream 金色对齐 .r1 > .ins-stream（原版 styles.js:370）', () => {
  has(tail(wb), '@media(prefers-reduced-motion:no-preference){.xwb-list>.xwb-pick:first-child>.xwb-ins-stream{color:var(--gold,#f5b301)}}');
});

ok('ai-sprite-front：回退头像 fb 对齐 .cp-tpl-native-ic.fb（原版 styles.js:3050-3057）', () => {
  has(tail(af), '.xf-style-ava.fb{color:var(--xf-blue);box-shadow:inset 0 0 0 1px rgba(29,155,240,.24)}');
  has(tail(af), 'html[data-xam-theme="dark"] .xf-style-ava.fb{background:rgba(29,155,240,.18);color:#5bc0ff;box-shadow:inset 0 0 0 1px rgba(91,192,255,.32)}');
});

ok('禁区保留：比例条轨道透明（Stone 去灰口径）', () => {
  const m = wb.match(/\.xwb-rbar-track\{[^}]*\}/);
  assert.ok(m && m[0].includes('background:transparent'), '.xwb-rbar-track 应保持 transparent');
});

console.log(`\n第三十九轮 A 区 CSS：${pass} 通过，${fail} 失败`);
process.exit(fail ? 1 : 0);
