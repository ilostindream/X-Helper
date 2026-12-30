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
ok(wb.includes("ic('sparkle') + '<span>' + esc(t('小推设置'))"), '小推设置页签图标+span');
// 页签数值 styles.js:843-852 + 506 font-weight:500，选中蓝底白字700+阴影（497-505）
ok(css.includes('.xwb-set-tabs{display:flex;width:100%;box-sizing:border-box;padding:3px;border-radius:10px;background:var(--soft);gap:2px;margin-bottom:8px}'), 'set-tabs 数值');
ok(/\.xwb-set-tab\{[^}]*gap:5px;[^}]*padding:6px 8px;[^}]*border-radius:7px;[^}]*font-size:12\.5px;font-weight:500/.test(css), 'set-tab 数值+字重500');
ok(css.includes('.xwb-set-tab.on{background:var(--blue);color:#fff;font-weight:700;box-shadow:0 2px 6px rgba(29,155,240,.26)}'), 'set-tab 选中态');
ok(css.includes('.xwb-set-tab:hover:not(.on){color:var(--fg)}'), 'set-tab hover');

// 主动提醒组结构 view.js:3504-3519：标题+列表卡四行原序+推文旁独立列表，既有键不改
const seg = wb.slice(wb.indexOf('xwb-set-reminders-title'), wb.indexOf('xwb-set-peeknums'));
ok(seg.includes("esc(t('主动提醒'))"), '组标题主动提醒');