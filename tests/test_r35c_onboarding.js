/* 第三十五轮 C：新手引导（onboarding）深挖——此前未单独深挖模块。
 * 修：畸形 earn 字段假报数据齐备、三段看完缺 completed 隔久补弹庆祝、
 * 聚光灯路径前缀冒充、persona chip 子串掏空原句/重复段清不净/半截残文、
 * PERSONA_MAX 与输入框 2500 不一致静默截字、options 数据未齐演庆祝段。 */
'use strict';
const fs = require('fs'), path = require('path'), assert = require('assert');
const O = require('../src/onboarding-core.js');
const ROOT = path.join(__dirname, '..');
let n = 0; const ok = (c, m) => { assert(c, m); n++; };
const eq = (a, b, m) => { assert.strictEqual(a, b, m + ' (got ' + a + ', want ' + b + ')'); n++; };

// dataMilestones：畸形不算到位，0/数值字符串算
eq(O.dataMilestones({ earn: { verifiedFollowers: false }, postCount: 1, relationCount: 1 }).earnDone, false, 'false 不算同步');
eq(O.dataMilestones({ earn: { updatedAt: 'garbage' }, postCount: 1, relationCount: 1 }).allDone, false, 'garbage updatedAt 不假报齐备');
eq(O.dataMilestones({ earn: { verifiedFollowers: 0 }, postCount: 0, relationCount: 0 }).earnDone, true, '0 是真实同步');
eq(O.dataMilestones({ earn: { updatedAt: 1700000000000 }, postCount: '5', relationCount: '2' }).allDone, true, '数值字符串计数认');
eq(O.dataMilestones({ earn: { verifiedImpressions90d: NaN }, postCount: true, relationCount: 1 }).done, 1, 'NaN/布尔不洗数据');

// nextStage：三段看完（缺 completed）不再补弹庆祝；正常庆祝路径不变
eq(O.nextStage({ seenWelcome: true, seenGuide: true, personaDone: true,
  milestones: { earn: { updatedAt: 1 }, postCount: 1, relationCount: 1 } }).stage, null, '全看过不补弹 reward');
eq(O.nextStage({ seenWelcome: true, seenGuide: true, personaDone: false,
  milestones: { earn: { updatedAt: 1 }, postCount: 1, relationCount: 1 } }).stage, 'reward', 'persona 前数据齐仍庆祝');
eq(O.nextStage({}).stage, 'welcome', '首次 welcome 不变');

// spotlightStep：后缀页不冒充目标页，真页/子路径仍抑制
eq(O.spotlightStep({ pathname: '/i/jf/creators/original_content_rewards_evil' }), 'step1', 'rewards_evil 不抑制 step1');
eq(O.spotlightStep({ pathname: '/i/jf/creators/original_content_rewards' }), null, '收益页抑制 step1');
eq(O.spotlightStep({ pathname: '/i/jf/creators/original_content_rewards/' }), null, '收益页尾斜杠抑制');
eq(O.spotlightStep({ hasRewards: true, hasOverview: true, pathname: '/i/account_analytics/contentXYZ' }), 'stepContent', 'contentXYZ 不抑制');
eq(O.spotlightStep({ hasRewards: true, hasOverview: true, pathname: '/i/account_analytics/content' }), null, '内容页抑制');

// togglePersonaChip：整段匹配
const chip = '口语短句，少用破折号';
eq(O.personaChipOn('我喜欢' + chip + '但偶尔用；干货', chip), false, '原句含 chip 文不算已选');
eq(O.togglePersonaChip('我喜欢' + chip + '但偶尔用；干货', chip),
  '我喜欢' + chip + '但偶尔用；干货；' + chip, '追加不掏空原句');
eq(O.togglePersonaChip(chip + '；' + chip, chip), '', '重复段一次清净');
eq(O.togglePersonaChip('a；；；' + chip, chip), 'a', '连续分隔符归一');
eq(O.togglePersonaChip('a；b', chip), 'a；b；' + chip, '正常追加');
eq(O.togglePersonaChip('a；' + chip + '；b', chip), 'a；b', '正常移除');
// 装不下整段不留半截残文，且不截用户已有文本
const near = 'x'.repeat(2495);
eq(O.togglePersonaChip(near, chip), near, '装不下不追加半截');
eq(O.PERSONA_MAX, 2500, 'PERSONA_MAX 与输入框同口径');
eq(O.togglePersonaChip('x'.repeat(2400), chip).length, 2400 + 1 + chip.length, '2400 字草稿点 chip 不丢字');

// 接线：workbench 整段判定 + ocrPending 锚定；options 庆祝段过滤
const wb = fs.readFileSync(path.join(ROOT, 'src/workbench.js'), 'utf8');
ok(wb.includes('OC.personaChipOn(draft, val)'), 'workbench chip 整段判定');
ok(wb.includes('original_content_rewards(?:\\/|$)/.test(location.pathname)'), 'ocrPending 路径锚定');
const opt = fs.readFileSync(path.join(ROOT, 'src/options.js'), 'utf8');
ok(opt.includes(".filter(k=>k!==2||stage.stage==='reward')"), 'options 数据未齐不演庆祝段');

console.log('test_r35c_onboarding: ' + n + ' pass');
