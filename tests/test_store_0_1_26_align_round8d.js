'use strict';
/* 第八轮 D 区 core/content 逻辑扫遗漏断言（原版出处见各注释） */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const C = require('../src/workbench-core.js');
const R = require('../src/reply-review-core.js');
const S = require('../src/ai-sprite-core.js');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8');

// core/radar.js parseCompactMetricCount + core/parse.js parseCount：
// 单位集 KkMmBb万萬亿億，单位后紧跟字母不算单位（第二十九轮 B 扩韩语 천만억）
{
  const content = read('content.js');
  assert.ok(content.includes('[万萬亿億천만억KkMmBb](?![A-Za-z])'), 'content parseCountText 单位集+守卫');
  assert.ok(content.includes("u === '萬'") && content.includes("u === 'm'") && content.includes("u === 'b'"));
  const ctx = { window: {}, console };
  ctx.window = ctx; ctx.globalThis = ctx;
  vm.createContext(ctx);
  vm.runInContext(read('bridge-core.js'), ctx);
  const B = ctx.XAM.BridgeCore;
  assert.strictEqual(B.parseXCount('1.2萬'), 12000, '繁体萬');
  assert.strictEqual(B.parseXCount('3億'), 300000000);
  assert.strictEqual(B.isAbbreviatedCount('1.2萬'), true);
}

// core/benchmarks.js addBenchmark 已有账号回填 userId；
// mergeBenchmarkTweets 先时间窗过滤再回填 profile
{
  require('../src/benchmarks-core.js');
  const BC = globalThis.XAM.BenchmarksCore;
  const st = BC.ensureState ? BC.ensureState(null) : null;
  const state = st || { list: [], candidates: [], dismissed: [] };
  const now = Date.now();
  BC.addBenchmark(state, { handle: 'alice', name: 'Alice' }, now);
  const again = BC.addBenchmark(state, { handle: 'alice', userId: '12345' }, now);
  assert.strictEqual(again.userId, '12345', '已有账号回填 userId');
  BC.mergeBenchmarkTweets(state, 'alice', [
    { id: 'old1', authorHandle: 'alice', authorName: '过期名', authorUserId: '999', text: 'old', createdAt: now - 90 * 86400000, views: 1 },
  ], now);
  assert.strictEqual(again.userId, '12345', '过期帖不回填 userId');
  assert.notStrictEqual(again.name, '过期名', '过期帖不回填 name');
}

// core/writing-readability.js spaceChecklist：intro 未 trim 判定，换行收尾可拆
{
  const out = C.spaceChecklist('intro\n1. alpha 2. beta');
  assert.ok(out.includes('\n\n1.') && out.includes('\n\n2.'), 'intro 换行收尾应拆分: ' + JSON.stringify(out));
  assert.strictEqual(C.spaceChecklist('intro 1. alpha 2. beta'), 'intro 1. alpha 2. beta', '引言无标点不拆');
}

// core/radar.js topicWords：URL 后中文不吞；>24 英文长词整词拒绝不截断
{
  const toks = C.tokenizeWords('see https://example.com/path中文话题讨论');
  assert.ok(toks.some((t) => t.includes('中文')), 'URL 后中文保留: ' + toks.join(','));
  const long = 'a'.repeat(30);
  const toks2 = C.tokenizeWords(long + ' hello');
  assert.ok(!toks2.some((t) => t.startsWith('aaaa')), '长词不得截成 24 字符 token: ' + toks2.join(','));
  assert.ok(toks2.includes('hello'));
}

// core/radar.js extractCreatorProfile：空样本 lang=zh
assert.strictEqual(C.peekProfile([]).lang, 'zh');

// core/radar.js mergeRadar 入池过滤：转帖/回复/无作者/无正文不入池
{
  const now = Date.now();
  const base = { text: 'hello world post', authorHandle: 'a', views: 5000, likes: 10, createdAt: now - 3600000 };
  const items = [
    Object.assign({}, base, { id: 'ok' }),
    Object.assign({}, base, { id: 'rt', isRetweet: true }),
    Object.assign({}, base, { id: 'rp', isReply: true }),
    Object.assign({}, base, { id: 'noauthor', authorHandle: '' }),
    Object.assign({}, base, { id: 'notext', text: '' }),
  ];
  const r = C.buildRadar(items, now, { profile: { keywords: [], lang: 'zh' }, limit: 40, minViews: 500 });
  assert.deepStrictEqual(r.items.map((x) => x.id), ['ok']);
}

// core/tz.js getOptionMeta searchText 含 cityEn/regionEn
{
  assert.ok(C.matchTimezones('central europe').some((x) => x[0] === 'Europe/Berlin'), 'central europe');
  assert.ok(C.matchTimezones('universal').some((x) => x[0] === 'UTC'), 'universal');
  assert.ok(C.matchTimezones('us east').some((x) => x[0] === 'America/New_York'), 'us east');
  assert.ok(C.matchTimezones('new delhi').some((x) => x[0] === 'Asia/Kolkata'), 'new delhi');
}

// core/reply-guard.js collectUnrepliedCandidates 顺序：窗外黑名单不计数；
// addToBlacklist name 截 64
{
  const now = Date.now();
  const old = { id: '1', author: 'badguy', text: '@me hi', targetsMe: true, createdAt: now - 100 * 3600000 };
  const fresh = { id: '2', author: 'badguy', text: '@me hi2', targetsMe: true, createdAt: now - 3600000 };
  const col = R.collectCandidates({ comments: [old, fresh], myHandle: 'me', windowHours: 12, maxBatch: 10, blacklist: ['badguy'], handledIds: [], nowMs: now });
  assert.strictEqual(col.filteredWindow, 1, '窗外先计 window');
  assert.strictEqual(col.filteredBlacklist, 1, '仅窗内黑名单计数');
  const bl = R.normBlacklist([{ handle: 'x', name: 'n'.repeat(100) }]);
  assert.strictEqual(bl[0].name.length, 64, '黑名单 name 截 64');
}

// core/copilot.js calcSnoozeUntil(kind, now, tz)：指定时区次日零点
{
  require('../src/earnings-tz.js');
  const now = Date.UTC(2026, 11, 17, 12, 0, 0); // UTC 正午 = 上海 20:00
  const until = S.calcSnoozeUntil('today', now, 'Asia/Shanghai');
  assert.strictEqual(until, Date.UTC(2026, 11, 17, 16, 0, 0), '上海次日零点 = UTC 16:00');
  assert.strictEqual(S.calcSnoozeUntil('2h', now, 'Asia/Shanghai'), now + 2 * 3600000);
  const front = read('ai-sprite-front.js');
  assert.ok(front.includes('calcSnoozeUntil(kind, Date.now(), settings.timezone)'), 'front 传设置时区');
}

// core/copilot.js TEMPLATES concise/question/story ruleZh/ruleEn 逐字
{
  const front = read('ai-sprite-front.js');
  assert.ok(front.includes('默认 3–5 条精炼短句') && front.includes('严格按指定数量完整列出'), 'concise 条数规则');
  assert.ok(front.includes('避免复述原帖或把原作者的经历写成自己的'), 'question 不冒认经历');
  assert.ok(front.includes('有本人提供的亲历才写个人前后变化'), 'story 条件句');
  assert.ok(front.includes('Only tell a personal story when supplied by the creator'), 'story ruleEn');
}

console.log('round8d core/content align ok');
