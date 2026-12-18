/* 第十七轮 B 区 core 逻辑深度对比排查对齐商店版 0.1.26：
 * radar-trend.js refreshReason 空快照 15 分钟门、ai-brain.js
 * createBrain 兜底文案/isProviderReady 就绪口径/trackGrok timeoutMs=0、
 * estimate.js trend7 上期为 0、benchmarks.js mergeBenchmarkProfile
 * profileUpdatedAt、reply-guard.js parseBatchReplyResponse 排序。
 * 服务端/Grok 生图/媒体备份/post-markdown 不在本轮。 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
global.window = global;
const W = require('../src/workbench-core.js');
const AB = require('../src/ai-brain-core.js');
const EC = require('../src/earnings-core.js');
require('../src/benchmarks-core.js');
const BC = global.XAM.BenchmarksCore;
const R = require('../src/reply-review-core.js');
let n = 0;
const t = (name, fn) => { const r = fn(); if (r && r.then) return r.then(() => { n++; console.log('ok -', name); }); n++; console.log('ok -', name); };
const now = Date.parse('2026-12-18T00:30:00Z');
const pool = Array.from({ length: 10 }, (_, i) => ({
  id: String(1000 + i), text: 'topic ' + i, views: 1000 + i,
  likes: 1, reposts: 0, replies: 0, bookmarks: 0, authorHandle: 'u' + i,
}));

(async () => {
  await t('trendShouldReread 空快照不绕过 15 分钟门（radar-trend refreshReason）', () => {
    assert.strictEqual(W.trendShouldReread([], pool, now - 5 * 60000, now, false), false);
    assert.strictEqual(W.trendShouldReread([], pool, now - 16 * 60000, now, false), true);
    assert.strictEqual(W.trendShouldReread(null, pool, now - 5 * 60000, now, false), true);
    assert.strictEqual(W.trendShouldReread([], pool.slice(0, 7), now - 60 * 60000, now, false), false);
  });

  await t('createBrain 异常无 message 按引擎兜底文案（ai-brain createBrain）', async () => {
    const boom = () => { throw {}; };
    const g = await AB.createBrain({ callGrok: boom }).generate('x', { engine: 'grok' });
    assert.strictEqual(g.error, 'Grok 调用失败');
    const c = await AB.createBrain({ callCustom: boom }).generate('x', { engine: 'custom' });
    assert.strictEqual(c.error, 'API 调用失败');
    const p = await AB.createBrain({ callPro: boom }).generate('x', { engine: 'pro' });
    assert.strictEqual(p.error, 'AI 调用失败');
    const m = await AB.createBrain({ callGrok: () => { throw new Error('具体原因'); } })
      .generate('x', { engine: 'grok' });
    assert.strictEqual(m.error, '具体原因');
  });

  await t('isEngineReady custom 看 aiBaseUrl 非空（ai-brain isProviderReady）', () => {
    assert.strictEqual(AB.isEngineReady('custom', { aiBaseUrl: 'https://api.example.com/v1' }), true);
    assert.strictEqual(AB.isEngineReady('custom', { aiBaseUrl: '  ' }), false);
    assert.strictEqual(AB.isEngineReady('custom', { hasCustomKey: true }), true);
    assert.strictEqual(AB.isEngineReady('custom', {}), false);
    assert.strictEqual(AB.isEngineReady('grok', {}), true);
  });

  await t('callGrok timeoutMs 显式 0 不改 90s（ai-brain trackGrok 默认参数）', () => {
    // 浏览器桥在 Node 下不可达，源码断言守口径：仅 null/undefined 用 90s。
    const src = fs.readFileSync(path.join(__dirname, '..', 'src', 'ai-brain-core.js'), 'utf8');
    assert.ok(src.includes('o.timeoutMs == null ? 90000'));
    assert.ok(!src.includes('Number(o.timeoutMs) || 90000'));
  });

  await t('trend7 上期为 0 时 prev=null（estimate trend7/compareDays）', () => {
    const daily = {};
    for (let i = 0; i < 14; i++) {
      const d = new Date(Date.UTC(2026, 11, 1 + i)).toISOString().slice(0, 10);
      daily[d] = { imp: i < 7 ? 0 : 100, impV: i < 7 ? 0 : 100 };
    }
    const r = EC.trend7(daily);
    assert.strictEqual(r.sum, 700);
    assert.strictEqual(r.prev, null);
    assert.strictEqual(r.changePct, null);
    const r2 = EC.trend7(daily, 'impV', { matchedPrev: 0 });
    assert.strictEqual(r2.prev, null);
    const r3 = EC.trend7(daily, 'impV', { matchedPrev: 350 });
    assert.strictEqual(r3.prev, 350);
    assert.strictEqual(r3.changePct, 1);
  });

  await t('mergeBenchmarkProfile 无 now 不写 profileUpdatedAt（benchmarks）', () => {
    const st = BC.ensureState(null);
    BC.addBenchmark(st, { handle: 'alice', name: 'alice' });
    const bm = BC.mergeBenchmarkProfile(st, 'alice', { name: 'Alice', followers: 10 });
    assert.strictEqual(bm.name, 'Alice');
    assert.ok(!bm.profileUpdatedAt);
    const bm2 = BC.mergeBenchmarkProfile(st, 'alice', { name: 'Alice2' }, 123456);
    assert.strictEqual(bm2.profileUpdatedAt, 123456);
    const bm3 = BC.mergeBenchmarkProfile(st, 'alice', { name: 'Alice3' }, NaN);
    assert.strictEqual(bm3.profileUpdatedAt, 123456);
  });

  await t('parseDraftResponse 返回 sortReviewItems 序（reply-guard parseBatchReplyResponse）', () => {
    const cands = [
      { id: '1', author: 'alice', text: 'hi', createdAt: 100 },
      { id: '2', author: 'bob', text: 'spammy', createdAt: 300 },
      { id: '3', author: 'carol', text: 'hey', createdAt: 200 },
      { id: '4', author: 'dave', text: 'yo', createdAt: 400 },
    ];
    const raw = JSON.stringify([
      { id: '1', reply: '谢谢分享，这个角度很有意思', risk: 'none', riskNote: '' },
      { id: '2', reply: '', risk: 'spam', riskNote: '广告' },
      { id: '3', reply: '我先核对一下再回复你', risk: 'review', riskNote: '需核实' },
      { id: '4', reply: '这个说法我同意，补充一点', risk: 'none', riskNote: '' },
    ]);
    const out = R.parseDraftResponse(raw, cands);
    // 档0 decision=reply 同档新到旧（4,1）-> 档1 risk=review（3）-> 档2 spam（2）
    assert.deepStrictEqual(out.map((x) => x.id), ['4', '1', '3', '2']);
  });

  console.log('test_round17_core: ' + n + ' passed');
})().catch((e) => { console.error(e); process.exit(1); });
