'use strict';
/* 第三十六轮 D 区（主面板）对齐商店版 0.1.26：只改 src/workbench.js、
 * src/share-poster.js、src/payout-celebration.js、src/onboarding-core.js。
 * 出处：原版 src/content/view.js、main.js、studio-view.js、share.js 对应行。
 * 未碰 CSS/core/content/设置/i18n 词典；保留项：迷你卡三格、比例条去灰；
 * 无服务端/Grok 生图/媒体备份/post-markdown。 */
const fs = require('fs');
const assert = require('assert');
const wb = fs.readFileSync('src/workbench.js', 'utf8');
const sp = fs.readFileSync('src/share-poster.js', 'utf8');
const pc = fs.readFileSync('src/payout-celebration.js', 'utf8');
const OC = require('../src/onboarding-core.js');
let pass = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); pass++; };
const has = (s, msg) => ok(wb.includes(s), msg + ' :: ' + s.slice(0, 80));

// --- ja 语言不被面板设置保存覆盖（原版 view.js:3331/3394 auto/zh/en；
//     咱们多 ja 且 options 可选，草稿白名单此前漏 ja → 保存即覆盖成 auto）---
has("lang: ['auto', 'zh', 'en', 'ja'].indexOf(settings.lang) >= 0 ? settings.lang : 'auto'", '草稿保留 ja');
has("langBtn('ja', '日本語')", '语言段 ja 钮');
has("data-act=\"set-lang\" data-v=\"' + v + '\" aria-pressed=\"' + (d.lang === v)", '语言段 aria-pressed');
has("data-act=\"set-mode\" data-v=\"' + v + '\" aria-pressed=\"' + (d.wbDisplayMode === v)", '显示方式 aria-pressed');
has("data-act=\"set-syncmin\" data-v=\"' + n + '\" aria-pressed=\"' + (d.earnSyncIntervalMin === n)", '同步间隔 aria-pressed');
has("data-act=\"set-hotmin\" data-v=\"' + n + '\" aria-pressed=\"' + (d.hotSyncIntervalMin === n)", '热点间隔 aria-pressed');

// --- 聚光灯与弹窗互斥（原版 main.js:7227 collapsed/showSettings/
//     onboardModal/celebrateModal/exposureModal 时不显示）---
has("panelOpen: wbSetOpen || wbMemberOpen || analysisOpen || !!expPortal || !!(root && root.querySelector('.xwb-celeb-modal, .xwb-ob-modal'))",
  '聚光灯避开分析/曝光/庆祝/引导弹窗');
ok(OC.spotlightStep({ panelOpen: true, pathname: '/home', hasRewards: false }) === null, 'panelOpen 时 spotlightStep 为 null');

// --- 庆祝第二步 persona ja（原版 view.js:3711-3748 中/英；ja 此前回退英文 chip/信任行）---
ok(OC.PERSONA_CHIPS.every((c) => c.labelJa && c.valJa), 'persona chips 全有 labelJa/valJa');
ok(OC.CELEBRATE_TRUST.every((x) => x.ja), '信任行全有 ja');
has("const ja = lang() === 'ja', en = lang() === 'en'", '庆祝 persona 三语判定');
has('const val = ja ? (c.valJa || c.valEn) : en ? c.valEn : c.valZh', 'chip val ja');
has('esc(ja ? (c.labelJa || c.labelEn) : en ? c.labelEn : c.labelZh)', 'chip label ja');
has("lang() === 'ja' ? (x.ja || x.en)", '信任行 ja');
ok(OC.SPOTLIGHT_STEPS.homeCard.descJa && OC.SPOTLIGHT_STEPS.homeCard.hintJa === '', 'homeCard descJa/hintJa 补齐');
for (const k of ['step1', 'step2', 'stepContent', 'homeCard']) {
  const c = OC.SPOTLIGHT_STEPS[k];
  ok(c.badgeJa && c.titleJa && c.descJa && c.hintJa != null, k + ' 三语字段齐');
}

// --- 切换类按钮 aria-pressed 遗漏（对照原版 studio-view.js:194 desk-line、
//     view.js:6350 巡检段 aria-pressed 口径）---
has("data-analysis=\"suggest\" data-v=\"' + esc(q) + '\" aria-pressed=\"' + (analysisQ === q)", '分析建议 aria-pressed');
has("data-act=\"exp-chart\" data-v=\"blue\" aria-pressed=\"' + (!showTotal)", '曝光图蓝V段 aria-pressed');
has("data-act=\"exp-chart\" data-v=\"total\" aria-pressed=\"' + (!!showTotal)", '曝光图总段 aria-pressed');
has("data-act=\"exp-kind\" data-v=\"' + k + '\" aria-pressed=\"' + (expState.kind === k)", '曝光 kind 段 aria-pressed');
has("'\" data-act=\"' + act + '\" data-v=\"' + v + '\" aria-pressed=\"' + (cur === v)", '曝光 mode 段 aria-pressed');
has("data-act=\"skill-toggle\" data-v=\"' + sk.id + '\" aria-pressed=\"' + (lib.skills.indexOf(sk.id) >= 0)", '技能 chip aria-pressed');
has("class=\"xwb-chip on\" data-act=\"skill-toggle\" data-v=\"' + esc(x) + '\" aria-pressed=\"true\"", '自定义技能 chip aria-pressed');

// --- 分享海报反馈播报（原版 share.js:4292 say()；msg 无 live 区为遗漏）---
ok(sp.includes('data-xsp-note role="status" aria-live="polite"'), '海报 note live 区');
ok(!sp.includes('一键 X 发布'), '一键发布未移植');

// --- 收益庆祝趋势图可读名（原版 payout-celebration.js 趋势 svg aria-hidden）---
ok(pc.includes('role="img" aria-label="${esc(title)}"'), '趋势图 role=img + 标题 aria-label');
ok(!pc.includes('pc-trend-svg" viewBox="0 0 360 92" preserveAspectRatio="none" aria-hidden'), '趋势图不再 aria-hidden');

// --- 保留项未动 ---
has("stat(t('今日实时')", '迷你卡三格保留-今日实时');
has("stat(t('本期预估')", '迷你卡三格保留-本期预估');
ok(!wb.includes('媒体批量备份'), '媒体备份未恢复');

console.log('round36-d-panel: ' + pass + ' passed');
