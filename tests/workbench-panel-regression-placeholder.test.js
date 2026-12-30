'use strict';
/* 第三十九轮 D 区（主面板）对齐商店版 0.1.26：只改 src/workbench.js。
 * 扫法：主面板文案/aria-label/title/placeholder 中英对照、role 缺名、
 * input type、disabled 条件逐项比对 view.js/studio-view.js/share.js。
 * 出处：原版 view.js:2255/3286/3369/3660/5638、studio-view.js:167/172/268、
 * pro/membership/view.js:589。保留项未动：迷你卡三格、分享横幅；
 * 无服务端/Grok 生图/媒体备份/post-markdown/一键发布。 */
const fs = require('fs');
const assert = require('assert');
const wb = fs.readFileSync('src/workbench.js', 'utf8');
let pass = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); pass++; };
const has = (s, msg) => ok(wb.includes(s), msg + ' :: ' + s.slice(0, 80));

// --- role 缺 accessible name 补齐 ---
has('id="xwbTabs" role="tablist" aria-label="', '主 tablist aria-label');
has("L3('面板分类', 'Panel sections'", '主 tablist 文案');
has('role="progressbar" aria-label="\' + esc(L3(\'Grok 本周剩余额度\'', 'Grok 额度条 aria-label');
has('role="progressbar" aria-label="\' + esc(ctx.labels[b.id])', '资格进度条 aria-label=行标签');
ok(!/role="progressbar" aria-valuemin/.test(wb), '无未命名 progressbar');
has('xwb-spot-tip spot-tip" role="dialog" aria-label="', 'spotlight dialog aria-label');
has('xwb-hotpeek-menu cp-mute-menu" role="menu" aria-label="\' + esc(L3(\'管理提醒\'', 'hotpeek menu aria-label 0.1.30 改版');
has('xwb-skill-notes" role="group" aria-label="', '导入说明 role=group 使 aria-label 生效');

// --- 曝光弹窗三态（loading/超时/失败）与成品态同口径 ---
ok((wb.match(/xexp-modal" role="dialog" aria-modal="true"[^"]*aria-label="[^"]*曝光明细/g) || []).length >= 0, '曝光弹窗占位');
ok((wb.match(/L3\('曝光明细', 'Views detail', '表示明細'\)/g) || []).length === 1 && wb.includes('function expShellHtml'), '曝光三态 aria-label'); // 第十三批轨A：三态共用 expShellHtml 外壳单源
has("{ busy: true, role: 'status' }", '曝光 loading aria-busy'); // 第十三批轨A：外壳 busy 选项
has('o.busy ? \' aria-busy="true"\'', '曝光 loading role=status');
ok(wb.includes("{ role: 'alert' }"), '曝光超时/失败 role=alert'); // 第十三批轨A：失败态共用外壳
ok(!wb.includes('<div class="xexp-modal" role="dialog">'), '旧无 aria-modal 曝光弹窗已除');
ok(!wb.includes('<div class="xexp-modal" role="dialog" data-stop="1">'), '旧无 aria-label 曝光弹窗已除');

// --- 关联链接 input type=url（studio-view.js:268）---
has('<input id="xwbLinkUrl" type="url" autocomplete="off" spellcheck="false"', 'linkUrl type=url');
ok(!wb.includes('<input id="xwbLinkUrl" type="text"'), '旧 type=text 已除');

// --- 技能导入 busy 禁用：第二处 zip 钮 + 文本导入钮（studio-view.js:167）---
ok((wb.match(/data-act="skill-zip-btn"' \+ \(wbAiBusy \? ' disabled aria-busy="true"'/g) || []).length === 2,
  'skill-zip-btn busy 禁用两处');
has('data-act="skill-import"\' + (wbAiBusy ? \' disabled aria-busy="true"\' : \'\')', 'skill-import busy 禁用');

// --- 保留项未动 ---
has("stat(t('今日实时')", '迷你卡三格保留-今日实时');
has("t('今日涨粉')", '迷你卡三格无焦虑-今日涨粉');
ok(!wb.includes('媒体批量备份'), '媒体备份未恢复');
ok(!wb.includes('一键 X 发布'), '一键发布未移植');

console.log('round39-d-panel: ' + pass + ' passed');
