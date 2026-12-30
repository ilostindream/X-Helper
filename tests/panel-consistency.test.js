/* 第十一轮 C 路：全扩展面板理念一致性（Stone 2026-12-22「同一款扩展的两个面板，
 * 基本理念要差不多」）。基准=工作台 .xwb-card（圆角16/阴影 0 8 28 .18）、
 * .xwb-ico（26×26/圆角8/hover soft/transition .15s）、.xwb-foot（状态左/操作右）、
 * 标题 14px、正文 13px/1.45、入场 xp-pop .2s。只锁本轮修的自有面板数值；
 * 原版照搬面板（深度解读/海报/巡检模态等）不在此改，差异清单待 Stone 拍板。 */
'use strict';
const fs = require('fs');
let pass = 0, fail = 0;
function ok(cond, name) { if (cond) { pass++; } else { fail++; console.log('FAIL: ' + name); } }
const count = (s, sub) => s.split(sub).length - 1;

const art = fs.readFileSync('src/article-import.js', 'utf8');
const content = fs.readFileSync('src/content.js', 'utf8');
const rank = fs.readFileSync('src/x-rank.css', 'utf8');
const sprite = fs.readFileSync('src/ai-sprite.css', 'utf8');

// 文章导入（自有）：卡片/标题/工具钮/动效照工作台，暖色边框保留待拍板
ok(art.includes('border-radius:var(--xh-radius-panel,16px);box-shadow:var(--xh-shadow-panel,0 8px 28px rgba(0,0,0,.18));padding:14px'), '导入面板圆角16/阴影/左缘14照工作台');
ok(art.includes('font-size:13px;line-height:1.45;animation:xp-pop .2s cubic-bezier(.2,.8,.2,1)'), '导入面板正文13/1.45+入场xp-pop.2s');
ok(art.includes('#xam-art-panel h3{margin:0 0 8px;font-size:14px;cursor:grab'), '导入标题14+整头拖grab照工作台');
ok(art.includes('.xam-art-toggle{flex:none;height:26px') && art.includes('border-radius:8px;padding:0 10px;font-size:12px'), '导入收起钮高26/圆角8照工具钮');
ok(art.includes('prefers-reduced-motion:reduce){#xam-art-panel{animation:none}'), '导入面板reduced-motion停动效');
ok(!art.includes('border-radius:14px;box-shadow:0 18px 40px'), '导入面板旧圆角14/重阴影已去');

// 三张 AI 结果卡（自有）：圆角/阴影/关闭钮26/底栏操作右/标题14
ok(count(content, 'border-radius:var(--xh-radius-panel,16px);overflow:hidden') === 1 && count(content, '= makeResultCard(title,') === 3, 'AI结果卡工厂圆角16×3卡');
ok(count(content, 'box-shadow:0 8px 28px rgba(0,0,0,.18);font-family:inherit;animation:xp-pop .2s') === 1, 'AI结果卡工厂阴影+入场');
ok(count(content, 'width:26px;height:26px;padding:0;display:inline-flex;align-items:center;justify-content:center;border-radius:8px') === 1, 'AI结果卡工厂关闭钮26×26圆角8');
ok(count(content, "ft.style.cssText = 'display:flex;justify-content:flex-end;gap:8px;padding:10px 14px;") === 3, 'AI结果卡底栏操作右×3');
ok(count(content, "hd.style.cssText = 'display:flex;align-items:center;gap:6px;padding:10px 14px;font-weight:700;font-size:14px;") === 1, 'AI结果卡工厂标题14');
ok(count(content, "xBtn.addEventListener('mouseenter'") === 1, 'AI结果卡工厂关闭钮hover soft');
ok(content.includes('border-radius: 16px; overflow: hidden;\n  background: #fffcf6'), '书签文件夹弹层圆角16（暖色保留）');

// 榜单工具钮照 .xwb-ico
ok(rank.includes('.xrk-tools { display: flex; gap: 2px;'), '榜单工具组gap2照工作台');
ok(/\.xrk-btn \{\n  border: 0;\n  background: transparent;\n  color: var\(--xrk-muted\);\n  border-radius: 8px;/.test(rank), '榜单工具钮透明底/圆角8照工作台');
ok(rank.includes('.xrk-btn:hover { background: var(--xrk-bg-soft); color: var(--xrk-text); }'), '榜单工具钮hover soft照工作台');

// 设置页 AI 工作台弹窗照工作台圆角/工具钮/标题
ok(sprite.includes('border-radius:16px 16px 0 0') && sprite.includes('border-radius:0 0 16px 16px'), 'AI工作台弹窗圆角16');
ok(sprite.includes('.as-close{margin-left:auto;width:26px;height:26px;border:0;border-radius:8px'), 'AI工作台关闭钮26/圆角8');
ok(sprite.includes('.as-panel-hd b{display:block;font-size:14px'), 'AI工作台标题14');

console.log(`panel-consistency-r11c: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
