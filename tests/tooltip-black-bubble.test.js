/* 黑底小气泡 tooltip 统一回归（2026-12-15 用户定版：图二「开通Pro」样式）
 * 纯文本/标题+说明提示全站同一规格：rgba(15,20,25,.92) 底、#e7e9ea 字、
 * 内边距 6px 10px、圆角 8px、宽随内容、居中于锚点、带小箭头。
 * 数据卡（rows/layout:'card'）保持卡片布局，不进气泡。
 * 自家注入元素残留原生 title 自动转黑气泡；X 自身 title 与 data-xwb-tip 富卡不碰。
 * 设置页/弹窗 tip.js 同规格且无「说明」面板头。无新增用户文案，三语不受影响。 */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8').replace(/\r\n/g, '\n');
let pass = 0, fail = 0;
function ok(cond, name) {
  if (cond) { pass++; console.log('  ✓ ' + name); }
  else { fail++; console.log('  ✗ ' + name); }
}

const core = read('src/tooltip-core.js');
const tipJs = read('src/tip.js');
const tipCss = read('src/tip.css');
const wbCss = read('src/workbench.css');

// ---- 气泡规格（tooltip-core）----
ok(core.includes('#xam-tt.xam-tt-bubble'), '气泡类存在');
ok(/\.xam-tt-bubble \{[^}]*background:rgba\(15,20,25,\.92\)/.test(core), '气泡黑底 rgba(15,20,25,.92)');
ok(/\.xam-tt-bubble \{[^}]*color:#e7e9ea/.test(core), '气泡白字 #e7e9ea');
ok(/\.xam-tt-bubble \{[^}]*padding:6px 10px/.test(core), '气泡内边距 6px 10px');
ok(/\.xam-tt-bubble \{[^}]*border-radius:8px/.test(core), '气泡圆角 8px');
ok(/\.xam-tt-bubble \{[^}]*width:max-content/.test(core) && core.includes('max-width:min(280px'), '气泡宽随内容、上限 280');
ok(core.includes('.xam-tt-bubble::after') && core.includes('[data-side="top"]::after') && core.includes('[data-side="bottom"]::after'), '气泡箭头双向');
ok(core.indexOf('.xam-tt-bubble {') > core.indexOf('#xam-tt[data-theme="dark"]'), '气泡规则在深色卡规则之后，深浅色同黑底');
// 数据卡规格保留
ok(core.includes('max-width:min(284px') && core.includes('border-radius:12px'), '数据卡统一黑底宽/圆角12');

// ---- isBubble / convertTitle 行为（vm 跑组件）----
const sandbox = {
  window: {}, document: {
    addEventListener() {}, getElementById: () => ({}),
    createElement: () => ({ style: {}, setAttribute() {} }),
    documentElement: { appendChild() {} }, body: {}
  },
  getComputedStyle: () => ({ backgroundColor: 'rgb(255,255,255)' })
};
sandbox.window = sandbox;
vm.createContext(sandbox);
vm.runInContext(core, sandbox);
const tt = sandbox.XAM && sandbox.XAM.tooltip;
ok(!!tt && typeof tt.isBubble === 'function' && typeof tt.convertTitle === 'undefined', 'v1.9.260 组件导出 isBubble、无 convertTitle（原生 title 恢复）');
ok(tt.isBubble({ text: '润色当前草稿（免费可用，生成后由你审核发布）' }) === true, '纯文本进气泡（截图场景）');
ok(tt.isBubble({ title: '@x · 粉丝 100', note: '点击同步' }) === true, '标题+说明进气泡');
ok(tt.isBubble({ title: '@x', rows: [['浏览', '1']], note: 'n' }) === false, '带数据行不进气泡');
ok(tt.isBubble({ layout: 'card', headline: '2.9k/h' }) === false, '流速卡不进气泡');
ok(tt.isBubble({ text: 'x', action: { label: '拆解' } }) === false, '带动作按钮不进气泡');

ok(!core.includes('convertTitle') && !core.includes('targetOrTitle'), 'v1.9.260 无 title→黑气泡自动转换');

// ---- 设置页/弹窗 tip 同规格 ----
ok(/\.xam-tip \{[^}]*background: rgba\(15, 20, 25, \.92\)/.test(tipCss), 'tip.css 黑底');
ok(/\.xam-tip \{[^}]*color: #e7e9ea/.test(tipCss) && /\.xam-tip \{[^}]*border-radius: 8px/.test(tipCss), 'tip.css 白字/圆角 8');
ok(!tipCss.includes('#fff') && !tipCss.includes('xam-tip-hd'), 'tip.css 无白底/无面板头样式');
ok(!tipJs.includes('xam-tip-hd') && !tipJs.includes("t('说明')"), 'tip.js 不再建「说明」面板头');
ok(/\.xam-tip-bd \{[^}]*padding: 6px 10px/.test(tipCss), 'tip 内边距 6px 10px');

// ---- 工作台窄提示深色同黑 ----
ok(!wbCss.includes('.xwb-tip-layer.narrow'), 'v1.9.260 窄 icon 气泡已改原生 title，无 narrow 档');
ok(wbCss.includes('.xwb-tip-layer{color:#0f1419;background:rgba(255,255,255,.94)') && !wbCss.includes('.xwb-tip-layer.narrow{color:#e7e9ea'), '工作台窄提示深色整层反白(U22)');

console.log('\n黑气泡 tooltip：' + pass + ' 通过 / ' + fail + ' 失败');
process.exit(fail ? 1 : 0);
