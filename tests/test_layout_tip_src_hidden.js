'use strict';
/* 面板布局错乱回归：悬浮源 .xwb-tip-src 带 hidden，但祖先作者规则
 * （.xwb-barlegend span / .xwb-expo-grid span 的 display:flex）会覆盖 UA 的
 * [hidden]{display:none}，整段悬浮文案被挤进图例与本期曝光区竖排错乱。
 * 全局守卫必须存在且带 !important，压过一切祖先 span 规则。 */
const fs = require('fs');
const assert = require('assert');
const read = (f) => fs.readFileSync(f, 'utf8');
let pass = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); pass++; };

const css = read('src/workbench.css');
const js = read('src/workbench.js');

ok(/\.xwb-root \.xwb-tip-src\{display:none!important\}/.test(css),
  '全局悬浮源守卫存在且 !important');
// 守卫须在文件前部（先于各祖先 span 规则声明，靠 !important 不靠顺序，但防误删）
ok(css.indexOf('.xwb-root .xwb-tip-src') < css.indexOf('.xwb-barlegend span'),
  '守卫位于图例 span 规则之前');
// 事故现场两条祖先规则仍在（守卫是唯一防线，不得靠删它们蒙混）
ok(css.includes('.xwb-barlegend span{display:flex'), '图例 span flex 规则在场');
ok(css.includes('.xwb-expo-grid>div>span{') && css.includes('display:flex;align-items:center;gap:4px'),
  '本期曝光 span flex 规则在场');
// 所有悬浮源标记都带 hidden（与守卫双保险）
const srcTags = js.match(/class="xwb-tip-src"[^>]*/g) || [];
ok(srcTags.length >= 7, '悬浮源标记数量正常: ' + srcTags.length);
ok(js.includes('class="xwb-tip-src" hidden'), 'tipSrc 助手带 hidden');
ok(srcTags.every((s) => s.includes('hidden')), '每个悬浮源都带 hidden');
// 浮层读取路径不受影响：仍从 :scope > .xwb-tip-src 取 innerHTML
ok(js.includes("querySelector(':scope > .xwb-tip-src')"), '浮层读取路径保留');

console.log('test_layout_tip_src_hidden: ' + pass + '/' + pass + ' pass');
