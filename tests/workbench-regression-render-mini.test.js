'use strict';
/* gapfill69：最小化摘要卡对齐原版 renderMini + 用户指定替换（头像/用户名/今日实时/本期预估） */
const fs = require('fs'); const assert = require('assert');
const wb = fs.readFileSync('src/workbench.js', 'utf8');
const css = fs.readFileSync('src/workbench.css', 'utf8');
const C = require('../src/workbench-core.js');
let n = 0; const ok = (c, m) => { assert(c, m); n++; };
// 纯函数：14 段进度与位置钳制
ok(C.miniSegElapsed(2) === 12 && C.miniSegElapsed(0) === 14 && C.miniSegElapsed(14) === 0, 'seg elapsed');
ok(C.miniSegElapsed(20) === 0 && C.miniSegElapsed(null) === null && C.miniSegElapsed(-1) === null, 'seg clamp/null');
const cl = C.clampPanelPos(-50, 9999, 300, 150, 1000, 800, 8);
ok(cl.x === 8 && cl.y === 642, 'clamp 8px margin: ' + JSON.stringify(cl));
ok(C.clampPanelPos(100, 100, 2000, 2000, 800, 600, 8).x === 8, 'oversize sticks margin');
// 结构：整卡 data-drag、role button、chevron 18、黑气泡
ok(wb.includes('class="xwb-minicard" id="xwbFab"') && !wb.includes('data-drag='), 'mini 无死属性 data-drag');
ok(wb.includes('role="button" tabindex="0"'), 'mini keyboard focusable');
ok(wb.includes('width="18" height="18"') && wb.includes('M6 9l6 6 6-6'), 'chevron 18');
ok(!wb.slice(wb.indexOf('最小化摘要卡'), wb.indexOf('最小化摘要卡') + 1600).includes('蓝V大神'), 'mini 无蓝V大神');
// 用户指定替换三列 + 中列保留
ok(wb.includes("stat(t('今日实时')") && wb.includes("t('今日涨粉')") && wb.includes("stat(t('本期蓝V曝光')") && !wb.includes("stat(t('本期预估')"), '无焦虑三列：今日实时/今日涨粉/本期蓝V，隐藏金额');
ok(!wb.includes("stat(t('下次预估')") && !wb.includes("stat(t('累计收益')"), '旧两列已去');
ok(wb.includes("md + ' 发放'") && wb.includes("' 天后'") && wb.includes("'今天'"), '发放副行');
ok(wb.includes('xwb-mini-seg14') && wb.includes('C.miniSegElapsed(days)'), '14段进度');
ok(wb.includes('xwb-mini-hot') && wb.includes('data-mini-hot-toggle') && wb.includes('buildHitPosts(hitPool()'), '爆款行同池可切换');
ok(wb.includes("t('90天认证曝光')") && wb.includes("t('认证粉丝')"), '未开通达标两列');
ok(wb.includes("t('点击展开查看收益与爆款')"), '空态文案');
// 拖动：阈值3、拖后抑制点击、钳制8、落盘、窄屏不禁拖、dock 不拖
ok(wb.includes('Math.abs(dx) + Math.abs(dy) <= 3'), 'drag threshold 3');
ok(wb.includes('dragMoved && e.detail > 0'), 'drag suppresses click');
ok(wb.includes('C.clampPanelPos(ox + dx, oy + dy'), 'drag clamp');
ok(!wb.includes('window.innerWidth <= 520 || dragging'), '窄屏也可拖');
ok(wb.includes('const dock = isDockMode();') && wb.includes('if (dock) { const to = perchTo(); animatePanelToggle(from, !collapsed); startPerchFlight(collapsed, perchFrom, to); return; }'), 'dock 收展只动画不落盘（第23轮E，原 if(dock)return 直切；第十九批轨D 加停靠飞行）');
ok(wb.includes('[head, mini, grip].forEach'), '标题栏+整卡共用拖动');
// 切换：右下锚点、折叠落盘、键盘展开
ok(wb.includes('r0.right - root.offsetWidth') && wb.includes('r0.bottom - root.offsetHeight'), '右下锚点');
ok(wb.includes('function setCollapsed') && wb.includes('saveUiPrefs();'), '折叠落盘');
ok(wb.includes("e.key === 'Enter' || e.key === ' '"), '键盘展开');
// CSS 数值逐项
for (const frag of [
  '.xwb-minicard{position:relative;width:300px;max-width:calc(100vw - 16px);box-sizing:border-box;padding:10px 14px 11px;border-radius:var(--xh-radius-panel)',
  'box-shadow:0 8px 28px rgba(0,0,0,.18),0 0 0 1px var(--line);cursor:pointer;user-select:none',
  'display:flex;flex-direction:column;gap:8px;transition:box-shadow .15s ease',
  '.xwb-minicard:hover{box-shadow:0 10px 32px rgba(0,0,0,.22),0 0 0 1px var(--blue)}',
  '.xwb-minicard:focus-visible{outline:2px solid var(--blue);outline-offset:2px}',
  '.xwb-mini-h{display:flex;align-items:center;gap:6px}',
  'font-weight:800;font-size:14px;flex:none',
  '.xwb-mini-sub{font-size:11.5px;',
  '.xwb-mini-open{margin-left:auto;color:var(--mute);display:inline-flex',
  '.xwb-mini-row{display:flex;gap:6px}',
  '.xwb-mini-k{font-size:11px;color:var(--mute);white-space:nowrap}',
  '.xwb-mini-v{font-size:17px;font-weight:800;letter-spacing:-.3px',
  'line-height:1.3}',
  '.xwb-mini-bar{height:6px;border-radius:3px;background:var(--line);overflow:hidden}',
  '.xwb-mini-seg14{display:flex;gap:2px;background:none;height:6px',
  '.xwb-mini-hot{display:flex;align-items:center;gap:6px;font-size:12px;padding-top:7px;border-top:1px solid var(--line)',
  '.xwb-mini-tag{flex:none;font-size:10px;font-weight:700;color:#b07d00;background:rgba(245,179,1,.16);padding:1px 6px;border-radius:6px}',
  'touch-action:none',
]) ok(css.includes(frag), 'css: ' + frag.slice(0, 60));
// 三语新词条
global.window = global; require('./helpers/i18n.js').loadGlobal();
const I = global.XAM.I18n;
for (const k of ['天后', '90天认证曝光', '近7天认证曝光', '曝光已达标', '开通原创内容奖励进度', '点击展开查看收益与爆款']) {
  ok(I.EN[k] && I.JA[k] && I.JA[k] !== I.EN[k], 'i18n ' + k);
}
// 精灵菜单气泡大小字号对齐原版 hero-spirit-hover/thought
for (const frag of [
  'position:fixed;z-index:10;pointer-events:auto;display:flex;flex-direction:column',
  'padding:1px 4px;border-radius:10px',
  'font-size:12px;font-weight:600;white-space:nowrap',
  '.xwb-spirit-menu button{display:flex;align-items:center;justify-content:center;gap:5px;padding:4px 3px;border:0;border-radius:6px',
  '.xwb-spirit-menu svg{width:14px;height:14px;flex:none;color:var(--blue)}',
  'max-width:148px',
  'padding:4.5px 9px',
  'font-size:9.5px',
  'box-shadow:0 5px 14px rgba(15,20,25,.1),0 1px 2px rgba(59,130,246,.12)',
  '.xwb-scribe-bubble::before{width:4.5px;height:4.5px;right:-5px;top:52%}',
  '.xwb-scribe-bubble::after{width:3px;height:3px;right:-9px;top:64%}',
  'animation:xwb-thought-bob 3.2s ease-in-out infinite',
]) ok(css.includes(frag), 'menu css: ' + frag.slice(0, 55));
console.log('gapfill69 ' + n + '/' + n);
// 布局防撞名：摘要卡不得与火花线 .xwb-mini 同名（后者 height:22px 会压扁卡片）
ok(css.includes('.xwb-minicard{position:relative;width:300px') && wb.includes('class="xwb-minicard"'), 'minicard 独立类名');
ok((css.match(/^\.xwb-mini\{/gm) || []).length === 1, '火花线 .xwb-mini 只剩一处');
console.log('gapfill69 layout ok');
