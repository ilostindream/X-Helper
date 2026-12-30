'use strict';
/* 设置页整页对齐商店版 0.1.22（view.js renderSettings/renderTimezonePicker/MODE_SVGS/
 * FLAG_SVGS、styles.js set-vel/tz/mode、core/store.js 默认值、core/tz.js 选项）。 */
const fs = require('fs'), path = require('path');
const read = p => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');
let pass = 0, fail = 0;
const ok = (c, n) => { if (c) pass++; else { fail++; console.log('FAIL: ' + n); } };
const wb = read('src/workbench.js'), css = read('src/workbench.css'), core = read('src/workbench-core.js'), set = read('src/settings.js');
// 语言：原版 auto/zh/en（view.js:3331/3394）；咱们多 ja 且 options 可选，面板须保留 ja
// 否则 ja 用户保存面板设置被覆盖成 auto（第36轮 D 修真 bug，推翻旧无日本語断言）
ok(wb.includes("[['auto', '跟随浏览器'], ['zh', '简体中文'], ['en', 'English'], ['ja', '日本語']]"), '语言四档文案');
ok(wb.includes("pickStr(['auto', 'zh', 'en', 'ja'], 'auto'), ns.lang"), '存量 ja 保留不归 auto');
ok(/\.xwb-lang-segs\{display:flex[^}]*border-radius:9px[^}]*padding:3px/.test(css) &&
   /\.xwb-lang-segs \.xwb-set-seg\{flex:1;text-align:center;padding:6px 0;font-size:12.5px/.test(css), '语言分段等宽（自有数值）');
// 时区：默认 auto（与此前审计 auto 结论一致，商店版 core/store.js timezone:'auto'），
// 触发器显示解析城市+默认标签+偏移，弹层搜索+旗帜列表（原版 renderTimezonePicker）
ok(set.includes("timezone: 'auto'"), '时区默认 auto');
ok(wb.includes('tzPickerHtml') && wb.includes('xwb-tz-trigger') && wb.includes("L3('默认', 'Auto'") && wb.includes('flagIconHtml'), '时区 picker 触发器/默认标签/旗帜');
ok(wb.includes("data-act=\"tz-toggle\"") && wb.includes("data-act=\"tz-pick\"") && wb.includes('搜索城市、地区或 UTC+8…'), '时区弹层搜索占位原版文案');
ok(!wb.includes('xwbSetTz') && !wb.includes('自动（按语言）'), '旧搜索框+select 已移除');
ok(core.indexOf("'Asia/Shanghai', '北京 / 上海'") < core.indexOf("'America/New_York', '纽约'") &&
   core.indexOf("'America/New_York'") < core.indexOf("'America/Los_Angeles'"), '时区选项原版顺序');
ok(core.includes("'CN', '中国'") && core.includes("'US', '美东'"), '时区旗帜/地区字段');
ok(/\.xwb-tz-trigger\{[^}]*height:38px[^}]*border-radius:11px/.test(css) &&
   /\.xwb-tz-pop\{position:absolute[^}]*top:calc\(100% \+ 6px\)[^}]*z-index:40/.test(css) &&
   /\.xwb-tz-list\{max-height:218px/.test(css), '时区 picker CSS 自有数值');
// 显示方式：自绘 MODE_SVGS 卡面
ok(wb.includes('MODE_SVGS.sidebar') && wb.includes('MODE_SVGS.float') && wb.includes('xwb-ms-hl-float'), '显示方式自绘 SVG');
ok(!wb.includes('xwb-set-mock'), '自绘 mock 已移除');
// 流速徽章：骨架预览 + 三档示例 + 关态淡出（原版 set-vel-stage）；默认开（原版 feedVelocityBadge:true，截图关为存量状态）
ok(set.includes('showHeat: true'), '流速徽章默认开（原版 feedVelocityBadge:true）');
ok(wb.includes('velStageHtml') && wb.includes('2.8k/h') && wb.includes('&lt;1k/h') && wb.includes('1k–10k/h') && wb.includes('10k+/h'), '徽章骨架+三档示例');
ok(css.includes('.xwb-set-vel-stage.is-off .xwb-set-vel-live{opacity:0;transform:scale(.86)}') &&
   css.includes('.xwb-set-vel-stage.is-off .xwb-set-vel-tiers{opacity:.38;filter:grayscale(.45)}'), '关态预览淡出原版值');
ok(css.includes('.xwb-switch.on{background:#009e66}'), '开关开态绿色（自有 #009e66）');
// 其余原版项：导出日志/五星好评卡、AI 全局大脑、快捷入口文案
ok(wb.includes('导出日志') && wb.includes('含账号信息，分享前请检查') && wb.includes('给个五星好评') && wb.includes('去评价 →'), '导出/好评卡原版文案');
ok(wb.includes('AI 模型 · 全局大脑') && wb.includes('写稿、拆解、公式与评论巡检共用'), 'AI 全局大脑标题');
ok(wb.includes('在推文、文章和评论旁显示创作入口'), '快捷入口原版说明');
console.log(pass + ' pass, ' + fail + ' fail');
if (fail) process.exit(1);
