// 第22轮 D 区：技能二次分类接线/品牌残留/计划顺序/IME 守卫（商店版 studio-view.js:196、studio-actions.js:296-302、pro/membership/view.js:276-298、view.js:6753-6763）
const fs = require('fs'); const assert = require('assert');
const wb = fs.readFileSync('src/workbench.js', 'utf8');
const css = fs.readFileSync('src/workbench.css', 'utf8');
let n = 0; const ok = (c, m) => { assert(c, m); n++; };
// 二次分类 UI：excerpt 才显、busy/reviewed 禁用、文案照原版
ok(wb.includes("skillPreview.parsed && skillPreview.parsed.excerpt"), 'excerpt 门');
ok(wb.includes('查看将发送的文字') && wb.includes('Review text before sharing'), 'details 文案');
ok(wb.includes('可让当前 AI 读取说明和部分正文来识别用途，会消耗一次生成额度'), '额度说明');
ok(wb.includes('data-act="skill-analyze"') && wb.includes('wbAiBusy || skillPreview.parsed.reviewed'), '按钮禁用口径');
ok(wb.includes("'已识别'") && wb.includes("'AI 识别用途'"), '按钮两态文案');
// 接线：action 分发 + aiCast + classifiedSkill，失败不动预览、预览已换不回写
ok(wb.includes("a === 'skill-analyze'") && wb.includes('analyzeSkillPreview()'), 'action 分发');
ok(wb.includes('C.classifySkillPrompt(parsed)') && wb.includes('C.classifiedSkill(parsed, out)'), 'core 纯函数调用');
ok(wb.includes('skillPreview.parsed !== parsed'), '预览已换不回写');
ok(wb.includes('skillPreview.candidates = r.rules'), '成功替换 candidates');
// 品牌残留清零
ok(!wb.includes('定制你的蓝V小精灵') && !wb.includes('蓝V大神新手引导'), '品牌残留');
ok(wb.includes('X助手新手引导'), '新手引导新名');
// 计划顺序 monthly/annual/quarterly
const i1 = wb.indexOf("['monthly', '月付'"), i2 = wb.indexOf("['annual', '年付'"), i3 = wb.indexOf("['quarterly', '季付'");
ok(i1 > 0 && i1 < i2 && i2 < i3, '计划顺序');
// IME 守卫挂面板根捕获
ok(wb.includes('__xwbImeGuardBound') && wb.includes("closest('dialog[open]')"), 'IME 守卫');
// CSS desk-sample 数值
ok(css.includes('.xwb-skill-sample{background:var(--soft);padding:11px;border-radius:13px'), 'sample 样式');
console.log('round22_d_panel', n, 'ok');
