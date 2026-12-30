/* 第十五轮 B 区 core 逻辑对齐商店版 0.1.26：
 * radar-trend.js buildPrompt + radar.js scoreTweet（流速/互动率重算）、
 * ai-brain.js trackGrok.done（invalid_response/service 英文文案）、
 * reply-guard.js parseBatchReplyResponse（模型 risk:'ai' 不认）、
 * copilot.js parseDraftResponse + writing-readability.js
 * hasUnsupportedExperience（无依据亲历草稿过滤）。
 * 服务端/Grok 生图/媒体备份/post-markdown 不在本轮。 */
'use strict';
const assert = require('assert');
global.window = global;
const W = require('../src/workbench-core.js');
const AB = require('../src/ai-brain-core.js');
const R = require('../src/reply-review-core.js');
const C = require('../src/ai-sprite-core.js');
let n = 0;
const t = (name, fn) => { fn(); n++; console.log('ok -', name); };
const now = Date.parse('2026-12-17T12:00:00Z');
const rowsOf = (prompt) => JSON.parse(prompt.split('\n').pop()).rows;

t('buildTrendPrompt 流速按当前年龄重算，不用冻结 velocity（radar.js scoreTweet）', () => {
  const rows = rowsOf(W.buildTrendPrompt([
    { text: 'alpha', views: 10000, likes: 100, reposts: 50, replies: 50,
      createdAt: now - 2 * 3600000, velocity: 99999, engRate: 0.9 },
  ], 'zh', [], now));
  assert.strictEqual(rows[0].avgPerHour, 5000);
  assert.strictEqual(rows[0].engagementPct, 90); // 原版 radar-trend.js:72 用已存 engRate
});

t('buildTrendPrompt createdAt 缺失按 now、年龄钳 0.1h（radar.js scoreTweet）', () => {
  const rows = rowsOf(W.buildTrendPrompt([
    { text: 'beta', views: 1000, likes: 0, reposts: 0, replies: 0, velocity: 3 },
  ], 'zh', [], now));
  assert.strictEqual(rows[0].avgPerHour, 10000);
});

t('buildTrendPrompt 预览行无 views/createdAt 回退已存 velocity/engRate', () => {
  const rows = rowsOf(W.buildTrendPrompt([
    { text: 'gamma', velocity: 1234.6, engRate: 0.05 },
  ], 'zh', [], now));
  assert.strictEqual(rows[0].avgPerHour, 1235);
  assert.strictEqual(rows[0].engagementPct, 5);
});

t('classifyGrokError invalid_response/service 英文照 trackGrok.done 默认文案', () => {
  for (const kind of ['invalid_response', 'service']) {
    const cls = AB.classifyGrokError({ kind });
    assert.strictEqual(cls.zh, 'Grok 生成失败，请稍后重试');
    assert.strictEqual(cls.en, 'Grok could not finish. Please retry.');
  }
});

t('parseDraftResponse 普通作者模型 risk:ai 按 review，不给 bot 黑名单理由（reply-guard）', () => {
  const out = R.parseDraftResponse(
    JSON.stringify([{ id: '1', reply: '谢谢分享', risk: 'ai', riskNote: '像机器人' }]),
    [{ id: '1', author: 'someone', authorHandle: 'someone' }]);
  assert.strictEqual(out[0].risk, 'review');
  assert.strictEqual(out[0].blacklistReason, 'skip');
  assert.strictEqual(out[0].decision, 'skip');
});

t('parseDraftResponse 真实 AI 账号仍强制 risk:ai（reply-guard）', () => {
  const out = R.parseDraftResponse(
    JSON.stringify([{ id: '1', reply: '谢谢分享', risk: 'none' }]),
    [{ id: '1', author: 'grok', authorHandle: 'grok' }]);
  assert.strictEqual(out[0].risk, 'ai');
  assert.strictEqual(out[0].blacklistReason, 'bot');
});

t('parseCopilotDrafts 给证据时过滤无依据亲历草稿与 WHY（copilot parseDraftResponse）', () => {
  const raw = [
    'WHY: 我实测了这个工具效果很好',
    'ANGLE: 亲历',
    '```text',
    '我实测了这个工具，速度快了一倍。',
    '```',
    'ANGLE: 观点',
    '```text',
    '这个工具的思路值得借鉴，关键在把步骤拆细。',
    '```',
  ].join('\n');
  const r = C.parseCopilotDrafts(raw, 3, { originalText: '原帖介绍工具', topic: '工具', idea: '' });
  assert.strictEqual(r.reason, '');
  assert.deepStrictEqual(r.drafts, ['这个工具的思路值得借鉴，关键在把步骤拆细。']);
  assert.strictEqual(r.unsupportedExperience, true);
});

t('parseCopilotDrafts 证据含自述经历时保留亲历草稿', () => {
  const raw = 'WHY: 贴合经历\nANGLE: 亲历\n```text\n我实测了这个工具，速度快了一倍。\n```';
  const r = C.parseCopilotDrafts(raw, 3, { idea: '我实测了这个工具' });
  assert.strictEqual(r.drafts.length, 1);
  assert.strictEqual(r.unsupportedExperience, undefined);
});

t('parseCopilotDrafts 未给 opts 保持旧行为不误杀', () => {
  const raw = 'ANGLE: 亲历\n```text\n我实测了这个工具，速度快了一倍。\n```';
  assert.strictEqual(C.parseCopilotDrafts(raw, 3).drafts.length, 1);
});

console.log(`\n${n} passed`);
