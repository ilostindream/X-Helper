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
ok(!!tt && typeof tt.isBubble === 'function' && typeof tt.convertTitle === 'function', '组件导出 isBubble/convertTitle');
ok(tt.isBubble({ text: '润色当前草稿（免费可用，生成后由你审核发布）' }) === true, '纯文本进气泡（截图场景）');
ok(tt.isBubble({ title: '@x · 粉丝 100', note: '点击同步' }) === true, '标题+说明进气泡');
ok(tt.isBubble({ title: '@x', rows: [['浏览', '1']], note: 'n' }) === false, '带数据行不进气泡');
ok(tt.isBubble({ layout: 'card', headline: '2.9k/h' }) === false, '流速卡不进气泡');
ok(tt.isBubble({ text: 'x', action: { label: '拆解' } }) === false, '带动作按钮不进气泡');

function el(cls, attrs) {
  const a = Object.assign({}, attrs || {});
  return {
    nodeType: 1, className: cls || '', id: '',
    hasAttribute: (k) => k in a,
    getAttribute: (k) => (k in a ? a[k] : null),
    setAttribute: (k, v) => { a[k] = String(v); },
    removeAttribute: (k) => { delete a[k]; },
    _a: a
  };
}
const ownBtn = el('xwb-chip-xs', { title: '复制 Markdown' });
ok(tt.convertTitle([ownBtn]) === ownBtn && ownBtn._a['data-xam-tt'] === '复制 Markdown' && !('title' in ownBtn._a),
  '自家元素 title 转 data-xam-tt 并移除原生 title');
const innerSpan = el('', { title: '2026/12/15 15:09' });
ok(tt.convertTitle([innerSpan, el('xwb-pick-txt'), el('xwb-root')]) === innerSpan,
  '自家面板内无类名后代（time/span）也转');
const xEl = el('css-1jxf684', { title: 'X 自身提示' });
ok(tt.convertTitle([xEl, el('css-175oi2r')]) === null && xEl._a.title === 'X 自身提示',
  'X 自身 title 不碰');
const xWrap = el('css-175oi2r', { title: 'X 容器' });
ok(tt.convertTitle([el('xam-badge'), xWrap]) === null && xWrap._a.title === 'X 容器',
  '仅后代是自家元素时不转 X 容器 title');
const rich = el('xwb-probadge', { title: '开通Pro', 'data-xwb-tip': 'icon' });
ok(tt.convertTitle([rich]) === null && rich._a.title === '开通Pro',
  'data-xwb-tip 富卡宿主不碰，防双弹');
ok(tt.convertTitle([el('xf-persona-ava', { title: '  ' })]) === null, '空白 title 不转');
ok(core.includes('targetOrTitle') && /focusin[\s\S]{0,120}targetOrTitle/.test(core), '悬停与聚焦都走转换');

// ---- 设置页/弹窗 tip 同规格 ----
ok(/\.xam-tip \{[^}]*background: rgba\(15, 20, 25, \.92\)/.test(tipCss), 'tip.css 黑底');
ok(/\.xam-tip \{[^}]*color: #e7e9ea/.test(tipCss) && /\.xam-tip \{[^}]*border-radius: 8px/.test(tipCss), 'tip.css 白字/圆角 8');
ok(!tipCss.includes('#fff') && !tipCss.includes('xam-tip-hd'), 'tip.css 无白底/无面板头样式');
ok(!tipJs.includes('xam-tip-hd') && !tipJs.includes("t('说明')"), 'tip.js 不再建「说明」面板头');
ok(/\.xam-tip-bd \{[^}]*padding: 6px 10px/.test(tipCss), 'tip 内边距 6px 10px');

// ---- 工作台窄提示深色同黑 ----
ok(wbCss.includes('.xwb-tip-layer.narrow{min-width:0;max-width:min(280px'), '工作台窄提示规格（图二来源）');
ok(wbCss.includes('.xwb-tip-layer{color:#0f1419;background:rgba(255,255,255,.94)') && !wbCss.includes('.xwb-tip-layer.narrow{color:#e7e9ea'), '工作台窄提示深色整层反白(U22)');

console.log('\n黑气泡 tooltip：' + pass + ' 通过 / ' + fail + ' 失败');
process.exit(fail ? 1 : 0);
