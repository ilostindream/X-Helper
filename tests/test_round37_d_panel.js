'use strict';
/* 第三十七轮 D 区（主面板）对齐商店版 0.1.26：只改 src/workbench.js、
 * src/benchmarks-ui.js、src/earnings-ui.js、src/share-poster.js。
 * 出处：原版 pro/membership/view.js、content/view.js、core/radar.js 对应行。
 * 未碰 CSS/core/content/设置/i18n 词典；保留项：迷你卡三格、比例条去灰；
 * 无服务端/Grok 生图/媒体备份/post-markdown。 */
const fs = require('fs');
const assert = require('assert');
const wb = fs.readFileSync('src/workbench.js', 'utf8');
const bm = fs.readFileSync('src/benchmarks-ui.js', 'utf8');
const eu = fs.readFileSync('src/earnings-ui.js', 'utf8');
const sp = fs.readFileSync('src/share-poster.js', 'utf8');
let pass = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); pass++; };
const has = (s, msg) => ok(wb.includes(s), msg + ' :: ' + s.slice(0, 80));

// --- 会员 perk/引擎卡缺译（i18n 无此 7 键，en/ja 此前裸露中文；
//     en 照商店版 pro/membership/view.js:248-262 Cloud Sync/Official
//     Packs/Hosted AI Quota，ja 自译）---
has("perk(L3('Pro 云端 AI（待上线）', 'Hosted AI Quota (coming soon)'", 'perk Pro 云端 AI 三语');
has("perk(L3('云同步备份（待上线）', 'Cloud Sync (coming soon)'", 'perk 云同步备份三语');
has("perk(L3('官方分身包（待上线）', 'Official Packs (coming soon)'", 'perk 官方分身包三语');
has("engCard('pro', L3('Pro 云端', 'Pro Cloud'", '引擎卡 Pro 云端三语');
ok(!wb.includes("perk('Pro 云端 AI'"), '旧 perk 裸中文已除');

// --- ja 支付徽章回退英文组（商店版 pro/membership/view.js:263-270
//     en 组 visa/mastercard/apple/google；ja 此前落中文组）---
has("(lang() !== 'zh'", 'ja 支付徽章走英文组');

// --- 切换类按钮 aria-pressed 遗漏（商店版 view.js:4281 pill 口径）---
has("'\" data-act=\"bm-range\" data-v=\"' + d + '\" aria-pressed=\"' + (bmRange === d)", 'bm-range aria-pressed');
has("'\" data-act=\"bm-sort\" data-v=\"' + k + '\" aria-pressed=\"' + (bmSort === k)", 'bm-sort aria-pressed');
has("'\" data-act=\"bench-group\" data-v=\"' + esc(g.id) + '\" aria-pressed=\"' + (bmGroup === g.id)", 'bench-group aria-pressed');
has("'\" data-act=\"bm-voice\" data-v=\"' + esc(b.handle) + '\" aria-pressed=\"' + !!isVoice", 'bm-voice aria-pressed');

// --- busy/live（商店版 view.js:2255 loading role=status、5638 sync aria-busy）---
has('xwb-an-answer" role="status" aria-live="polite"', '分析结果 live 区（聊天阶段 an-answer）');
has("(analysisBusy ? ' disabled aria-busy=\"true\"' : '')", '分析钮 aria-busy');
has('role="status" aria-live="polite">\' + esc(wbLicMsg)', '会员反馈 live 区');
ok((wb.match(/proBusy \? ' disabled aria-busy="true"'/g) || []).length === 4, 'proBusy 四钮 aria-busy');
ok((wb.match(/expSyncing \? ' disabled aria-busy="true"'/g) || []).length === 3, 'exp-sync 三处 aria-busy');
has("(bmSync ? ' disabled aria-busy=\"true\"'", '对标全部刷新 aria-busy');
has("(hotSyncing ? ' disabled aria-busy=\"true\"'", '热点刷新 aria-busy');

// --- 输入框 aria-label（此前只有 placeholder，读屏无名）---
for (const id of ['xwbAnalysisQ', 'xwbTzQuery', 'xwbLicKey', 'xwbPatrolBlInput',
  'xwbSetPersona', 'xwbSetReplyStyle', 'xwbCelePersona', 'xwbLibQuery', 'xwbLinkUrl',
  'xwbLibNew', 'xwbProfExtra', 'xwbSkillImport', 'xwbSkillFile', 'xwbArticleTopic',
  'xwbArticleMaterial', 'xwbCompareTopic', 'xwbPersonaName', 'xwbBenchInput',
  'xwbBmImportText', 'xwbTrialUrl']) {
  const line = wb.split('\n').find((l) => l.includes('id="' + id + '"'));
  ok(line && line.includes('aria-label'), id + ' 有 aria-label');
}
has("L3('https://x.com/账号/status/数字', 'https://x.com/handle/status/id'", '试用链接 placeholder 三语');
ok(!wb.includes('placeholder="https://x.com/账号/status/数字"'), '旧 placeholder 裸中文已除');

// --- benchmarks 解析判定字段（商店版 core/radar.js:392/417/519-520；
//     行为变化：带 in_reply_to_user_id_str / retweeted_status_result
//     的帖此前误入对标样本，现按原版判回复/转推排除）---
ok(bm.includes('legacy.in_reply_to_user_id_str'), 'isReply 含 in_reply_to_user_id_str');
ok(bm.includes('legacy.retweeted_status_result') && bm.includes('legacy.retweeted_status_id_str'), 'isRetweet 含 retweeted_status_result/id_str');
ok(bm.includes('/^RT\\s+@/i'), 'RT 正则 \\s+ 照原版');

// --- earnings busy（行为变化：涨粉回填中 autoSyncOnce 不再先落
//     AUTO 时间戳，避免本次被跳过还吞掉整个自动同步间隔）---
ok(eu.includes('if (followerBackfilling) { done(); return; }'), '回填中自动同步不落 AUTO');

// --- 分享海报（商店版 view.js:2255 loading role=status 口径）---
ok(sp.includes('xsp-ld-copy" role="status" aria-live="polite"'), '海报生成中 live 区');
ok(sp.includes("'<img alt=\"' + dialogTitle + '\" data-xsp-img>"), '海报预览图 alt=标题');
ok(sp.includes('data-xsp="copy" aria-live="polite"'), '复制钮反馈播报');
ok(!sp.includes('一键 X 发布'), '一键发布未移植');

// --- 保留项未动 ---
has("stat(t('今日实时')", '迷你卡三格保留-今日实时');
has("stat(t('本期预估')", '迷你卡三格保留-本期预估');
ok(!wb.includes('媒体批量备份'), '媒体备份未恢复');

console.log('round37-d-panel: ' + pass + ' passed');
