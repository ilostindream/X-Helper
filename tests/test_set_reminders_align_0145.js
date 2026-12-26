'use strict';
// 设置页页签+主动提醒组对齐原版 0.1.45（view.js:3487-3536 / styles.js:137-151,492-507,843-866,4451-4479）
const fs = require('fs'), path = require('path');
const read = p => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');
let pass = 0, fail = 0;
const ok = (c, n) => { if (c) pass++; else { fail++; console.log('FAIL: ' + n); } };
const wb = read('src/workbench.js'), css = read('src/workbench.css');

// 页签：原版 tabGeneral 13x13 图标（view.js:2500）+ sparkle 12x12，文字包 span（view.js:3534-3535）
ok(wb.includes("tabGeneral: '<svg class=\"tab-ic\" viewBox=\"0 0 16 16\" width=\"13\" height=\"13\""), 'tabGeneral 图标 13x13');
ok(wb.includes("ic('tabGeneral') + '<span>' + esc(t('通用设置'))"), '通用设置页签图标+span');
ok(wb.includes("ic('sparkle') + '<span>' + esc(t('小精灵设置'))"), '小精灵设置页签图标+span');
// 页签数值 styles.js:843-852 + 506 font-weight:500，选中蓝底白字700+阴影（497-505）
ok(css.includes('.xwb-set-tabs{display:flex;width:100%;box-sizing:border-box;padding:3px;border-radius:10px;background:var(--soft);gap:2px;margin-bottom:8px}'), 'set-tabs 数值');
ok(/\.xwb-set-tab\{[^}]*gap:5px;[^}]*padding:6px 8px;[^}]*border-radius:7px;[^}]*font-size:12\.5px;font-weight:500/.test(css), 'set-tab 数值+字重500');
ok(css.includes('.xwb-set-tab.on{background:var(--blue);color:#fff;font-weight:700;box-shadow:0 2px 6px rgba(29,155,240,.26)}'), 'set-tab 选中态');
ok(css.includes('.xwb-set-tab:hover:not(.on){color:var(--fg)}'), 'set-tab hover');

// 主动提醒组结构 view.js:3504-3519：标题+列表卡四行原序+推文旁独立列表，既有键不改
const seg = wb.slice(wb.indexOf('xwb-set-reminders-title'), wb.indexOf('xwb-set-peeknums'));
ok(seg.includes("esc(t('主动提醒'))"), '组标题主动提醒');
const order = ["setToggle('aiSpriteQuotes'", "setToggle('metricAutoPeek'", "setToggle('replyReviewAuto'", "setToggle('updateAutoPeek'", "setToggle('aiSpriteTweetEntry'"];
ok(order.every((k, i) => seg.indexOf(k) > (i ? seg.indexOf(order[i - 1]) : -1)), '四行原序+推文旁在后');
ok((seg.match(/xwb-set-toggle-list/g) || []).length === 2, '两个列表卡');
ok(seg.includes('class="xwb-set-more-link" data-act="patrol-more"') && seg.includes("esc(t('更多设置'))"), '评论巡检更多设置链接');
ok(seg.includes('xwb-set-freq-bar') && seg.includes('data-act="set-rg-freq-normal"'), '巡检频率条');
ok(!seg.includes('xguru.org'), '不接 xguru.org');

// 组 CSS 数值 styles.js:4451-4479
for (const v of [
  '.xwb-set-reminders-title{margin:0 0 7px;font-size:13px;font-weight:600;color:var(--fg)}',
  '.xwb-set-toggle-list{margin:0 0 10px;border-radius:10px;background:var(--soft);border:1px solid var(--line);overflow:hidden}',
  '.xwb-set-toggle-list .xwb-set-row+.xwb-set-row,.xwb-set-freq-bar+.xwb-set-row{border-top:1px solid var(--line)}',
  '.xwb-set-toggle-head{display:flex;align-items:baseline;gap:7px;flex-wrap:wrap}',
  '.xwb-set-more-link{border:0;font:inherit;font-size:11px;font-weight:400;color:var(--blue);padding:0;line-height:1.3;background:transparent;cursor:pointer}',
  '.xwb-set-more-link:hover{text-decoration:underline}',
  '.xwb-set-freq-bar{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:6px 10px;border-top:1px solid var(--line);background:var(--neutral);font-size:11px;color:var(--neutral-ink)}',
  '.xwb-set-row{padding:9px 10px', '.xwb-set-rowmeta b{font-size:12.5px;font-weight:600;line-height:1.3;color:var(--fg)}',
  '.xwb-set-rowmeta span{font-size:11px;color:var(--mute);line-height:1.35}',
]) ok(css.includes(v.replace('.xwb-set-row{padding', 'gap:10px;padding')) || css.includes(v), 'CSS ' + v.slice(0, 48));

// 开关 styles.js:137-151：42x24/圆角12/关#a4a8ad/暗#62666b/开#008f5d/钮20/位移18/.18s
ok(/\.xwb-switch\{[^}]*width:42px;height:24px;[^}]*border-radius:12px;background:#a4a8ad;[^}]*transition:background \.18s ease/.test(css), 'switch 尺寸关态');
ok(css.includes('.xwb-switch i{display:block;width:20px;height:20px;border-radius:50%;background:#fff;box-shadow:0 1px 3px rgba(0,0,0,.22);transition:transform .18s cubic-bezier(.4,0,.2,1)}'), 'switch 钮');
ok(css.includes('.xwb-switch.on i{transform:translateX(18px)}'), 'switch 位移18');
ok(css.includes('@media (prefers-reduced-motion:reduce){.xwb-switch,.xwb-switch i{transition:none}}'), 'switch reduced-motion');

// 三语：组标题/更多设置词条齐全
const i18n = require('./helpers/i18n.js').virtualSource();
for (const k of ['主动提醒', '更多设置', '数据变化', '版本更新', '推文旁快捷入口'])
  ok(i18n.split('"' + k + '"').length - 1 >= 2, k + ' 三语');

console.log(pass + ' pass, ' + fail + ' fail');
if (fail) process.exit(1);
