'use strict';
/* 设置页整页对齐商店版 0.1.22（view.js renderSettings/renderTimezonePicker/MODE_SVGS/
 * FLAG_SVGS、styles.js set-vel/tz/mode、core/store.js 默认值、core/tz.js 选项）。 */
const fs = require('fs'), path = require('path');
const read = p => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');
let pass = 0, fail = 0;
const ok = (c, n) => { if (c) pass++; else { fail++; console.log('FAIL: ' + n); } };
const wb = read('src/workbench.js'), css = read('src/workbench.css'), core = read('src/workbench-core.js'), set = read('src/settings.js');
// 语言：仅跟随浏览器/简体中文/English，无日本語选项；存量 ja 归 auto（原版 renderSettings）
ok(wb.includes("langBtn('auto', '跟随浏览器') + langBtn('zh', '简体中文') + langBtn('en', 'English')"), '语言三档原版文案');
ok(!wb.includes("langBtn('ja'"), '语言无日本語选项');
ok(wb.includes("['auto', 'zh', 'en'].indexOf(settings.lang)"), '存量 ja 归 auto');
ok(/\.xwb-lang-segs\{display:flex[^}]*border-radius:8px[^}]*padding:2px/.test(css) &&
   /\.xwb-lang-segs \.xwb-set-seg\{flex:1;text-align:center;padding:5px 0;font-size:12px/.test(css), '语言分段等宽（原版 lang-segs）');
// 时区：默认 auto（与此前审计 auto 结论一致，商店版 core/store.js timezone:'auto'），
// 触发器显示解析城市+默认标签+偏移，弹层搜索+旗帜列表（原版 renderTimezonePicker）
ok(set.includes("timezone: 'auto'"), '时区默认 auto');
ok(wb.includes('tzPickerHtml') && wb.includes('xwb-tz-trigger') && wb.includes("t('默认')") && wb.includes('flagIconHtml'), '时区 picker 触发器/默认标签/旗帜');
ok(wb.includes("data-act=\"tz-toggle\"") && wb.includes("data-act=\"tz-pick\"") && wb.includes('搜索城市、地区或 UTC+8…'), '时区弹层搜索占位原版文案');
ok(!wb.includes('xwbSetTz') && !wb.includes('自动（按语言）'), '旧搜索框+select 已移除');
ok(core.indexOf("'Asia/Shanghai', '北京 / 上海'") < core.indexOf("'America/New_York', '纽约'") &&
   core.indexOf("'America/New_York'") < core.indexOf("'America/Los_Angeles'"), '时区选项原版顺序');
ok(core.includes("'CN', '中国'") && core.includes("'US', '美东'"), '时区旗帜/地区字段');
ok(/\.xwb-tz-trigger\{[^}]*height:36px[^}]*border-radius:10px/.test(css) &&
   /\.xwb-tz-pop\{position:absolute[^}]*top:calc\(100% \+ 5px\)[^}]*z-index:40/.test(css) &&
   /\.xwb-tz-list\{max-height:210px/.test(css), '时区 picker CSS 逐值');
// 显示方式：原版 MODE_SVGS 卡面
ok(wb.includes('MODE_SVGS.sidebar') && wb.includes('MODE_SVGS.float') && wb.includes('xwb-ms-hl-float'), '显示方式原版 SVG');
ok(!wb.includes('xwb-set-mock'), '自绘 mock 已移除');
// 流速徽章：骨架预览 + 三档示例 + 关态淡出（原版 set-vel-stage）；默认开（原版 feedVelocityBadge:true，截图关为存量状态）
ok(set.includes('showHeat: true'), '流速徽章默认开（原版 feedVelocityBadge:true）');
ok(wb.includes('velStageHtml') && wb.includes('2.8k/h') && wb.includes('&lt;1k/h') && wb.includes('1k–10k/h') && wb.includes('10k+/h'), '徽章骨架+三档示例');
ok(css.includes('.xwb-set-vel-stage.is-off .xwb-set-vel-live{opacity:0;transform:scale(.86)}') &&
   css.includes('.xwb-set-vel-stage.is-off .xwb-set-vel-tiers{opacity:.38;filter:grayscale(.45)}'), '关态预览淡出原版值');
ok(/\.xwb-switch\.on\{background:var\(--ok/.test(css), '开关开态绿色（原版 --ok）');
// 其余原版项：导出日志/五星好评卡、AI 全局大脑、快捷入口文案
ok(wb.includes('导出日志') && wb.includes('含账号信息，分享前请检查') && wb.includes('给个五星好评') && wb.includes('去评价 →'), '导出/好评卡原版文案');
ok(wb.includes('AI 模型 · 全局大脑') && wb.includes('写稿、拆解、公式与评论巡检共用'), 'AI 全局大脑标题');
ok(wb.includes('在推文、文章和评论旁显示创作入口'), '快捷入口原版说明');
console.log(pass + ' pass, ' + fail + ' fail');
if (fail) process.exit(1);
