'use strict';
/* 第三十四轮 D 区（主面板）对齐商店版 0.1.26：只改 src/workbench.js。
 * 出处：原版 src/content/studio-view.js、studio-actions.js、view.js、
 * voice-avatars.js、gallery.js 对应行（见各断言注释）。
 * 未碰 CSS/core/content/设置/i18n 词典；保留项：迷你卡三格、比例条去灰（CSS 未动）；
 * 无服务端/Grok 生图/媒体备份/post-markdown。 */
const fs = require('fs');
const assert = require('assert');
const wb = fs.readFileSync('src/workbench.js', 'utf8');
let pass = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); pass++; };
const has = (s, msg) => ok(wb.includes(s), msg + ' :: ' + s.slice(0, 80));

// --- 学习日历全部记录展开（studio-view.js:124-149 / studio-actions.js:180-183,228-232）---
has("let learnHistoryOpen = false", '全部记录展开状态');
has("a === 'learn-history'", '切换动作');
has("L3('返回当天', 'Back to day'", '返回当天中英逐字');
has("L3('查看全部记录', 'View all activity'", '查看全部记录中英逐字（非分析历史 View all history）');
has('aria-expanded="\' + learnHistoryOpen', '切换钮 aria-expanded');
has("(learnHistoryOpen ? '‹' : '›')", '展开方向字形');
has('studioDay = v; learnHistoryOpen = false; resetArm = false', '点日期收全部记录并清重置确认');
has('learnHistoryOpen = !learnHistoryOpen; resetArm = false', '切换清重置确认');
has('!learnHistoryOpen && d.key === selDay', '展开时星期无选中态');
has("L3('加入选题', 'Added to Topics'", '学习标签 save 英文逐字 studio-view.js:121');
ok(wb.includes('allSignals.map'), '全量历史列表');
has("L3('重置学习记录', 'Reset learning history'", '展开区重置钮 studio-view.js:148');
has("L3('只清除学习记录，保留分身设定、技能和作品'", '重置确认说明 studio-view.js:147');
ok(wb.includes("data-act=\"learn-forget\"") && wb.includes('allSignals'), '全量行可移除');

// --- 对标详情刷新 busy（view.js:4386 fetching||limited 禁用）---
has("t('刷新归档')", '工具行刷新钮保留');
ok(/data-act="bm-fetch"[^;]*bmLoading\[String\(b\.handle\)\.toLowerCase\(\)\] \|\| Date\.now\(\) < bmRateLimitedUntil \? ' disabled'/.test(wb), '工具行刷新钮 busy/限流禁用');

// --- 分身形象钮（voice-avatars.js:52-58 title/aria-label 本地化名 + aria-pressed）---
has("function voiceLookLabel(lk)", '形象名本地化');
has("cloud: ['云朵', 'Cloud'", '云朵中英逐字');
has("wizard: ['魔法师', 'Wizard'", '魔法师中英逐字');
ok(!wb.includes("aria-label=\"' + esc(lk.id)"), '形象钮不再裸报 id');
ok((wb.match(/voiceLookLabel\(lk\)/g) || []).length >= 4, '两处形象行 title+aria-label');
ok(wb.includes('aria-pressed="\' + (personaLookSel === lk.id)'), '命名分身形象 aria-pressed');
ok(wb.includes("aria-pressed=\"' + ((voiceLooks[String(b.handle).toLowerCase()] || 'star-blue') === lk.id)"), '对标形象 aria-pressed');

// --- 巡检分身 chip / 分享包开关 aria（view.js:4773/4786、4656）---
has('data-patrol="voice" data-v="\' + esc(handle) + \'" aria-pressed="\' + on', '巡检分身 chip aria-pressed');
has('data-act="bm-share-cards" aria-pressed="\' + bmShareCards', '附带风格卡开关 aria-pressed');

// --- 版本钮更新态（view.js:671-676）---
has("b.classList.add('has-update'); b.classList.remove('is-copied')", '更新态钮摘复制态');
has("b.classList.toggle('is-copied', versionCopied)", '更新消失恢复复制态');

// --- body 级 portal 合成事件守卫（原版 dialog 在 shadow 内，咱们 light DOM 自守）---
has('合成 click 不跑分析/删历史', '分析 portal 守卫');
has('合成 Enter 不触发 AI 分析', '分析输入 Enter 守卫');
has('合成 click 不保存巡检设置/不立即巡检/不拉黑', '巡检 portal 守卫');
has('合成 click 不关灯箱/不翻页', '图库守卫');
has('合成 Esc/方向键不关灯箱不翻页', '图库键盘守卫');
has('合成 click 不重新拆解/不复制/不加入选题', '拆解 portal 守卫');
has('合成 click 不触发撤销恢复', '撤销 toast 守卫');
has('合成 click 不清指标队列', '指标提醒守卫');
has('portalSyntheticOk = true; e.target.click(); portalSyntheticOk = false', '键盘 Enter 内部 click 放行');
has('portalSyntheticOk = true; btn.click(); portalSyntheticOk = false', '巡检 Enter 内部 click 放行');

// --- 保留项未动 ---
has("stat(t('今日实时')", '迷你卡三格保留-今日实时');
has("stat(t('本期预估')", '迷你卡三格保留-本期预估');
ok(!wb.includes('媒体批量备份'), '媒体备份未恢复');

console.log('round34-d-panel: ' + pass + ' passed');
