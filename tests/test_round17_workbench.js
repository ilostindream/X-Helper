'use strict';
/* 第十七轮 D 区主面板：偏好落盘/趋势冷却禁用/对标限流底栏/导入覆盖开关/
 * 庆祝关闭与跳过分离/引导动态间隔/风格卡样本口径/发薪查收时区日。
 * 出处见各 src 注释（商店版 0.1.26 view.js/main.js/copilot.js 行号）。比例条去灰保留。 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8');
const wb = read('workbench.js');
const bx = read('benchmarks-ui.js');
const eu = read('earnings-ui.js');
const pc = read('payout-history.js');
const oc = require('../src/onboarding-core.js');
let n = 0;
const t = (name, fn) => { fn(); n++; console.log('ok -', name); };

t('面板偏好点击落盘且二值校验', () => {
  assert.ok(wb.includes("a === 'bench-group') { bmGroup = v; saveUiPrefs();"));
  assert.ok(wb.includes("bmRange = Number(v) === 30 ? 30 : 7; saveUiPrefs();"));
  assert.ok(wb.includes("bmSort = v === 'velocity' ? 'velocity' : 'views'; saveUiPrefs();"));
  assert.ok(wb.includes("hitDays = Number(v) === 30 ? 30 : 7; saveUiPrefs();"));
  assert.ok(wb.includes("hitKind = v === 'article' ? 'article' : 'short'; saveUiPrefs();"));
  assert.ok(wb.includes("hitSort = v === 'eng' ? 'eng' : 'views'; saveUiPrefs();"));
});

t('趋势解读刷新冷却中可点显倒计时（既有偏离保留）', () => {
  assert.ok(wb.includes("(trendBusy || tooFew || hotSyncing ? ' disabled' : '')"));
});

t('对标底栏限流态文案与禁用', () => {
  assert.ok(wb.includes("限流冷却中（约 ' + bmCoolMin + 'm）"));
  assert.ok(wb.includes("bmSync ? ' disabled aria-busy"));
});

t('对标写按钮无加号带 sparkle，范围标签带空格', () => {
  assert.ok(!wb.includes("'>+ ' + t('用 TA 风格写')"));
  assert.ok(!wb.includes("'>+ ' + t('写')"));
  assert.ok(wb.includes("L3('近 ' + d + ' 天'"));
});

t('分身包导入 rows/已关注/覆盖开关默认关', () => {
  assert.ok(wb.includes('id="xwbBmImportText" class="xwb-bmimporttext" rows="3"'));
  assert.ok(wb.includes('，已关注 '));
  assert.ok(wb.includes('用分享包里的风格卡覆盖已有分身'));
  assert.ok(wb.includes('let bmImportOpen = false, bmImportUpdateCards = false;'));
  assert.ok(wb.includes('updateExistingStyleCard: !!bmImportUpdateCards'));
  assert.ok(!wb.includes('updateExistingStyleCard: true'));
});

t('风格卡编辑器 rows 与 placeholder 对齐', () => {
  assert.ok(wb.includes('id="xwbBmCardEdit" rows="4"'));
  assert.ok(wb.includes('写下你希望复刻的开场方式、段落节奏、语气习惯…'));
});

t('风格卡提炼 busy/空样本守卫/失败文案', () => {
  assert.ok(wb.includes('bmStyleBusyHandle === b.handle'));
  assert.ok(wb.includes('暂无足够近期推文，请先刷新该账号后再试'));
  assert.ok(wb.includes('风格卡提炼失败，请稍后重试'));
  assert.ok(wb.includes('未能解析出有效风格卡，请重试'));
  assert.ok(wb.includes('AI 解读失败，请稍后重试'));
  assert.ok(wb.includes('未能解析出有效公式，请重试'));
});

t('庆祝关闭不跳主页、跳过与保存回主页', () => {
  assert.ok(wb.includes("a === 'celebrate-dismiss'"));
  assert.ok(wb.includes('data-act="celebrate-dismiss"'));
  assert.ok(wb.includes("function goHomeIfNeeded()"));
  assert.ok(wb.includes("location.assign('https://x.com/home')"));
  const skip = wb.slice(wb.indexOf("a === 'celebrate-skip'"), wb.indexOf("a === 'celebrate-skip'") + 200);
  assert.ok(skip.includes('goHomeIfNeeded()'));
});

t('庆祝第二步文案与按钮顺序', () => {
  assert.ok(wb.includes('定制你的 X助手小精灵'));
  assert.ok(wb.includes('告诉我你喜欢的口吻，我会记在「我的风格」里。'));
  assert.ok(wb.includes('例如：口语短句、少用破折号、多讲实操细节…'));
  assert.ok(wb.includes('id="xwbCelePersona" maxlength="2500" rows="3"'));
  assert.ok(wb.includes('选择常用写作风格'));
  const btns = wb.slice(wb.indexOf('xwb-cele-btns'), wb.indexOf('xwb-cele-btns') + 600);
  assert.ok(btns.indexOf('稍后再设') < btns.indexOf('保存并回主页'));
});

t('新手引导 aria/动态间隔/底部稍后再说', () => {
  assert.ok(wb.includes('X助手新手引导'));
  assert.ok(wb.includes('[3, 5, 10, 15, 30].includes(Number(settings.earnSyncIntervalMin))'));
  assert.ok(wb.includes("'<div class=\"xwb-ob-foot\"><button type=\"button\" data-act=\"dismiss-onboard\">'"));
});

t('benchmarks-ui 默认样本数与风格卡 prompt', () => {
  assert.ok(!bx.includes('maxCount: o.maxCount || 5'));
  assert.ok(!bx.includes('maxCount: 8'));
  assert.ok(bx.includes('if (o.maxCount) extractOpts.maxCount = o.maxCount;'));
  assert.ok(bx.includes('总字数控制在 90–220 字'));
  assert.ok(bx.includes('total 120-320 characters'));
  assert.ok(bx.includes("'[' + (i + 1) + ']\\n'"));
  assert.ok(bx.includes('[Persona Voice Guardrails]'));
  assert.ok(bx.includes('你只是借用其表达结构、断句节奏与观察视角来替当前创作者写稿'));
});

t('发薪查收浮卡已删（2026-12-22 精简）', () => {
  assert.ok(!eu.includes('maybeShowPayoutChecking') && !eu.includes('showChecking'));
});

t('onboarding 信任文案与聚光灯日文', () => {
  assert.strictEqual(oc.CELEBRATE_TRUST[0].zh, '默认使用你自己的 X Grok');
  assert.ok(oc.SPOTLIGHT_STEPS.step1.titleJa && oc.SPOTLIGHT_STEPS.homeCard.badgeJa);
  assert.ok(wb.includes('cfg.titleJa'));
});

t('payout fmtMoney 严格数值', () => {
  const fm = pc.slice(pc.indexOf('function fmtMoney'), pc.indexOf('function fmtMoney') + 300);
  assert.ok(fm.includes('!Number.isFinite(n)) return'));
  assert.ok(!fm.includes('Number.isFinite(Number(n))'));
});

t('比例条去灰保留', () => {
  assert.ok(wb.includes('function ratioBarHtml'));
});

console.log('\n' + n + ' passed');
