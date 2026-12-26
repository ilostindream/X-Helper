/* 第二十四轮 A 路：账号健康页头部对齐（Stone 截图：返回箭头带方框、
 * 标题字重/字号、提醒设置描边样式）。
 * 根因：panel.js 头部 CSS 本已与原版 0.1.45 逐字一致，但 layer 挂在
 * shadow 根、.xwb-root 外，丢 --bg/--soft/--line/--mute 变量与字体栈，
 * 且宿主无原版 styles.js:291 全局 button 重置，露出 UA button 边框/底。
 * 锁定：挂载点回 .xwb-root（原版 .wrap 等价）、.vis-sheet 作用域 button
 * 重置数值同原版、proUi 徽章样式随 panel.css 注入、头部数值不变。 */
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
let pass = 0, fail = 0;
const ok = (cond, msg) => { if (cond) pass++; else { fail++; console.log('FAIL', msg); } };
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');

const idx = read('src/store/visibility/index.js');
ok(idx.includes("querySelector('.xwb-root')||current().shadow"), 'index: layer/toast 挂 .xwb-root 内（原版 .wrap）');
ok(idx.includes('const wrap=mount();'), 'index: draw 用 mount()');
ok(idx.includes('mount()?.append(el);'), 'index: reminder toast 用 mount()');
ok(idx.includes("(shadow.querySelector('.xwb-root')||shadow).append(layer)"), 'index: paint 重挂回 root 内');
ok(!idx.includes('const wrap=current().shadow;'), 'index: 不再挂 shadow 根');
ok(idx.includes("const cssText=panel.css+(xp.proUi?.css||'')"), 'index: Pro 徽章样式注入（原版 xp.styles 含 pro/ui.js）');
// r25a 更正：宿主 shadow 为 light DOM div 无 activeElement，须读 document
ok(idx.includes('const ae=current().shadow?.activeElement||document.activeElement;'), 'index: keyboardFocus 读 document.activeElement（r25a 宿主适配）');

globalThis.XAM = globalThis.XAM || {};
globalThis.XAM.visibilityText = () => ({});
globalThis.XAM.proUi = { badge: '<sup class="xam-pro-corner">Pro</sup>' };
globalThis.XAM.view = { ICONS: { clock: '<svg></svg>', bell: '<svg></svg>' }, MASCOT_CLOUD_SVG: '<svg></svg>' };
const panel = require(path.join(ROOT, 'src/store/visibility/panel.js'));
const css = panel.css;
// 原版 styles.js:291 button{font:inherit;color:inherit;background:none;border:0;cursor:pointer;padding:0}
ok(css.includes('.vis-sheet button{font:inherit;color:inherit;background:none;border:0;cursor:pointer;padding:0}'),
  'panel: button 重置数值同原版 styles.js:291（返回箭头无框）');
// 原版 panel.js:24-36 头部数值
ok(css.includes('.vis-sheet header,.vis-sheet footer{padding:10px 14px;flex:none}'), 'panel: header padding 10px 14px');
ok(css.includes('.vis-sheet header{border-bottom:1px solid var(--line);font-size:16px}'), 'panel: 标题 16px+底边线');
ok(css.includes('.vis-sheet header strong{margin-right:auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}'), 'panel: 标题左推+窄宽省略（r25a ja 长标题）');
ok(css.includes('.vis-sheet header button{color:var(--mute);font-size:13px;min-height:28px}'), 'panel: header 按钮 13px/mute');
ok(css.includes('.vis-sheet header button:first-child{color:inherit;font-size:22px;width:26px;flex:none}'), 'panel: 返回箭头 22px/26px 无框不收缩（r25a）');
ok(css.includes('.vis-sheet .v-settings{display:inline-flex;flex:none;align-items:center;gap:5px;white-space:nowrap;position:relative;padding:0 19px 0 10px;margin-right:7px;min-height:30px;border-radius:16px;background:var(--soft);font-weight:500;line-height:1}'),
  'panel: 提醒设置浅灰胶囊（soft 底/16 圆角/30 高）');
ok(css.includes('.vis-sheet .v-settings .xam-pro-corner{position:absolute;right:-9px;top:-3px;transform:rotate(-9deg)}'),
  'panel: Pro 徽章右上角外 -9/-3 倾 -9deg');
ok(css.includes('.vis-sheet .v-settings:enabled:hover{color:var(--fg);background:var(--line)}'), 'panel: 提醒设置 hover 变 line 底');
ok(css.includes('.vis-sheet .v-settings:disabled{cursor:default;opacity:.7}'), 'panel: 提醒设置 disabled 态');
ok(css.includes('.vis-notice{position:absolute;z-index:60;top:52px;inset-inline:10px;background:var(--soft);padding:12px;border:0;'),
  'panel: vis-notice 无 UA 边框');
// 宿主变量口径：.xwb-root 变量与原版 .wrap 同值（styles.js:281/289）
const wb = read('src/workbench.css');
ok(wb.includes('--bg:#fff;--fg:#0f1419;--mute:#536471;--line:#eff3f4;--soft:#f7f9f9'), 'workbench: root 浅色变量同原版 .wrap');
ok(wb.includes('.xwb-root{--bg:#16181c;--fg:#e7e9ea;--mute:#8b98a5;--line:#2f3336;--soft:#202327'), 'workbench: root 暗色变量同原版 .wrap.dark');
// 铃铛图标与原版 view.js:2509 同串
ok(read('src/store-adapter.js').includes('bell: \'<svg viewBox="0 0 24 24" width="15" height="15"'), 'store-adapter: 铃铛 15px 图标');

console.log(`r24a-visibility-header: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
