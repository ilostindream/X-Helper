/* 商店版 0.1.26 第三十七轮 A 区：CSS 数值/悬浮/点击态/动效/
 * 深色/窄屏/reduced-motion 遗漏。
 * 方法：原版全部 JS 内嵌 CSS 与我方 src/*.css 全量比对——
 * 冷门属性库存（cursor/letter-spacing/filter/clip-path/
 * transform-origin/animation-delay/line-clamp 等）、伪元素/
 * 伪类库存、@media/@container 断点块逐块载体核查、
 * reduced-motion 名单、后缀映射有效值漂移、disabled/
 * focus-visible/:active/:on/aria 态清单、.wrap.dark 深色
 * 变体清单、同选择器级联覆盖；逐候选回原版上下文与我方
 * 载体核对，改名等值/简写等值/内联覆盖/结构不同剔除。
 * 真遗漏 3 组：lang-seg 选中阴影借 set-tab 数值、tz-opt
 * 选中底色与城市名蓝字缺失、reading-src chip pri 浅色
 * 基值/hover 被后置同特异性规则压成深色口径。
 * 比例条去灰保留：.xwb-rbar-track 透明不改回原版 .ratio #cfd9de。
 * 残差（无载体/未移植/结构不同/既有口径/非 CSS 文件，不补）：
 * share-trial、post-markdown、desk 编辑器/标签/技能架整卡与
 * 248/255/265/284 容器块、analysis an-* 简化形、membership
 * pro-wait/pro-activate/image-quota/set-pq/fol-seg-lock
 * （我方涨粉档位无 Pro 锁）、rg-history/rg-all-done、
 * celeb-sparks、paint 生图、cp-peek-vel、bm-perf-pill、
 * ins-bars、cp-persona-collapse、cp-bd-cards、set-group
 * 分组结构、set-select 自定义 chevron（既有口径）；
 * .cp-src-body-text.is-long line-clamp6 仅 pureTextDiscover
 * 非 compact 形，我方只有 compact 富卡（clamp3）；payout-
 * celebration/update-peek/composer-polish 样式在 JS 内联
 * （归 C 区）；.xwb-cal-sticker 无 JS 载体（死样式）；
 * max-height:440 is-discover 收缩我方无 is-discover 载体。 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8');
const wb = read('workbench.css');
let pass = 0, fail = 0;
const ok = (name, fn) => { try { fn(); pass++; console.log('  ✓ ' + name); } catch (e) { fail++; console.log('  ✗ ' + name + ' — ' + e.message); } };
const tail = (css) => css.slice(css.lastIndexOf('第三十七轮 A 区'));
const has = (css, s) => assert.ok(css.includes(s), '缺 ' + s);

ok('workbench：lang-seg 选中阴影对齐 .seg::before（原版 styles.js:248-258）', () => {
  has(tail(wb), '.xwb-lang-segs .xwb-set-seg.on{box-shadow:0 1px 4px rgba(29,155,240,.26)}');
});

ok('workbench：tz-opt 选中态对齐 .tz-opt.on（原版 styles.js:4991-4992）', () => {
  has(tail(wb), '.xwb-tz-opt.on{background:rgba(59,130,246,.12)}');
  has(tail(wb), '.xwb-tz-opt.on .xwb-tz-opt-city{color:var(--blue)}');
});

ok('workbench：reading-src chip pri 对齐 .reading-source .chip-xs.pri（原版 styles.js:2295-2301）', () => {
  has(tail(wb), '.xwb-reading-src .xwb-chip-xs.pri{background:#fff}');
  has(tail(wb), '.xwb-reading-src .xwb-chip-xs.pri:hover{background:#fff;border-color:var(--blue)}');
  has(tail(wb), 'html[data-xam-theme="dark"] .xwb-reading-src .xwb-chip-xs.pri:hover{background:#f0f2f4}');
});

ok('禁区保留：比例条轨道透明（Stone 去灰口径）', () => {
  const m = wb.match(/\.xwb-rbar-track\{[^}]*\}/);
  assert.ok(m && m[0].includes('background:transparent'), '.xwb-rbar-track 应保持 transparent');
});

console.log(`\n第三十七轮 A 区 CSS：${pass} 通过，${fail} 失败`);
process.exit(fail ? 1 : 0);
