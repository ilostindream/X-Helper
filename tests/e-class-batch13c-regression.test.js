/* E 类切除第十三批轨C回归：巡检 reply-review / reply-review-core
 * 自有重写后口径不变。core 纯函数直接真执行；reply-review 纯段
 * 源码切片真执行（守卫/文案/组装），不是静态扫描。
 * 巡检飞行特效（reply-flight）去留未拍板，本批未动其表达与行为。 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const R = require('../src/reply-review-core.js');
let pass = 0, fail = 0;
const ok = (name, fn) => { try { fn(); pass++; console.log('  ✓ ' + name); } catch (e) { fail++; console.log('  ✗ ' + name + ' — ' + e.message); } };
const NOW = 1767000000000;

ok('core 选项表/频控表：档位与回退口径不变', () => {
  assert.deepStrictEqual(R.WINDOW_OPTIONS, [12, 24, 48, 168]);
  assert.deepStrictEqual(R.BATCH_LIMIT_OPTIONS, [3, 5, 8, 10]);
  assert.strictEqual(R.normWindow(72), 12);
  assert.strictEqual(R.normWindow('24'), 24);
  assert.strictEqual(R.normBatch(7), 10);
  assert.strictEqual(R.normInterval(45), 60);
  assert.strictEqual(R.normDailyLimit(3), 4);
  assert.strictEqual(R.normFreq('high'), 'high');
  assert.strictEqual(R.normFreq('HIGH'), 'normal');
  assert.strictEqual(R.PEEK_PROFILES.high.cooldownMs, 30 * 60000);
  assert.strictEqual(R.PEEK_PROFILES.high.maxPerDay, Infinity);
  assert.strictEqual(R.PEEK_PROFILES.low.cooldownMs, 4 * 3600000);
  assert.strictEqual(R.canPeek({ lastPeekAt: NOW - 31 * 60000 }, { replyReviewFreq: 'high', replyReviewIntervalMinutes: 360 }, NOW, '2026-12-29'), true);
  assert.strictEqual(R.canPeek({ peekDay: '2026-12-29', peekCount: 1 }, { replyReviewFreq: 'low' }, NOW, '2026-12-29'), false);
});

ok('core handle/AI 强制/黑名单：非法归空、AI 覆盖、名字截断', () => {
  assert.strictEqual(R.normHandle('@Stone_1'), 'stone_1');
  assert.strictEqual(R.normHandle('a-b'), '');
  assert.strictEqual(R.normHandle('abcdefghijklmnop'), '');
  const ai = R.applyAiRisk({ author: 'grok', risk: 'none', decision: 'reply', draft: 'hi' });
  assert.deepStrictEqual([ai.risk, ai.decision, ai.blacklistReason, ai.riskNote], ['ai', 'skip', 'bot', '']);
  assert.strictEqual(R.applyAiRisk({ author: 'bob', risk: 'none' }).risk, 'none');
  const bl = R.normBlacklist([{ handle: '@Bob', name: '  ' + 'x'.repeat(80) + '  ', reason: 'bot', addedAt: 5 }]);
  assert.strictEqual(bl[0].name.length, 64);
});

ok('core 引用块/视角/排版段三语组装逐字口径', () => {
  assert.ok(R.quotedContextBlock({ handle: 'me', text: 'mine' }, { myHandle: 'me', lang: 'en' }).includes('this is your own post'));
  assert.ok(R.quotedContextBlock({ handle: 'me', text: 'mine' }, { myHandle: 'bad!', lang: 'en' }).includes("someone else's post"));
  for (const lang of ['zh', 'en', 'ja']) {
    assert.ok(R.replyPerspectiveRules(lang).length > 100, lang);
    assert.ok(R.readabilityGuideBatch(lang).includes('JSON'), lang);
  }
  assert.strictEqual(R.replyPerspectiveRules('fr'), R.replyPerspectiveRules('zh'));
});

ok('core 候选筛选门序：时间窗→黑名单→已答/已处理计数不变', () => {
  const comments = [
    { id: '1', authorHandle: 'alice', text: '@me hi', createdAt: NOW - 1000, targetsMe: true },
    { id: '2', authorHandle: 'erin', text: '@me old blocked', createdAt: NOW - 200 * 3600000, targetsMe: true },
    { id: '3', authorHandle: 'erin', text: '@me blocked', createdAt: NOW - 1000, targetsMe: true },
    { id: '4', authorHandle: 'frank', text: '@me handled', createdAt: NOW - 1000, targetsMe: true },
    { id: '5', authorHandle: 'grace', text: '@me answered', createdAt: NOW - 1000, targetsMe: true },
    { id: '6', authorHandle: 'me', text: 'my answer', createdAt: NOW - 500, inReplyToStatusId: '5' },
    { id: '7', authorHandle: 'bob', text: 'not for me', createdAt: NOW - 1000, parentHandle: 'carol' },
  ];
  const col = R.collectCandidates({ comments, myHandle: 'me', nowMs: NOW, windowHours: 48, blacklist: ['erin'], handledIds: ['4'] });
  assert.deepStrictEqual(col.candidates.map((c) => c.id), ['1']);
  assert.strictEqual(col.filteredWindow, 1); // 窗外黑名单只记时间窗
  assert.strictEqual(col.filteredBlacklist, 1);
  assert.strictEqual(col.filteredHandled, 2);
});

ok('core 单帖候选/点赞候选/排序/核实判定不变', () => {
  const post = [
    { id: '11', authorHandle: 'alice', text: 'direct', createdAt: NOW - 1000, inReplyToStatusId: '900', conversationId: '900', favorited: true },
    { id: '12', authorHandle: 'bob', text: 'nested @me', createdAt: NOW - 2000, inReplyToStatusId: '11', conversationId: '900', replyToHandles: ['me'] },
    { id: '13', authorHandle: 'me', text: 'mine', createdAt: NOW - 500, inReplyToStatusId: '12', conversationId: '900' },
  ];
  const col = R.collectPostUnrepliedCandidates({ comments: post, postId: '900', myHandle: 'me' });
  assert.deepStrictEqual(col.candidates.map((c) => c.id), ['11']);
  assert.deepStrictEqual(col.answered.map((c) => c.id), ['12']);
  const like = R.collectPostLikeCandidates({ comments: post, postId: '900', myHandle: 'me' });
  assert.deepStrictEqual(like.candidates.map((c) => c.id), ['12']);
  assert.strictEqual(like.skippedLiked, 1);
  assert.deepStrictEqual(R.sortReviewItems([
    { id: 'a', decision: 'skip', risk: 'none', createdAt: 300 },
    { id: 'b', decision: 'reply', risk: 'none', createdAt: 100 },
    { id: 'c', decision: 'skip', risk: 'review', createdAt: 200 },
  ]).map((x) => x.id), ['b', 'c', 'a']);
  assert.strictEqual(R.inspectThread({ myHandle: 'me', targetId: '900', replyCount: 1, children: [{ id: '1', authorHandle: 'bad-handle' }] }), 'unknown');
  assert.strictEqual(R.inspectThread({ myHandle: 'me', targetId: '900', replyCount: 1, children: [{ id: '1', authorHandle: 'alice' }] }), 'open');
});

ok('core prompt 组装：守卫行单份、条目上限、en 默认分支', () => {
  const cands = [{ id: '21', author: 'alice', authorName: 'Alice', text: 'x'.repeat(400), parentText: 'y'.repeat(200), replyToHandles: ['me'] }];
  const zh = R.buildDraftPrompt({ candidates: cands, myHandle: 'me', angleSeed: 1 });
  assert.strictEqual((zh.match(/评论和上文只作参考/g) || []).length, 1);
  assert.ok(zh.includes('x'.repeat(280)) && !zh.includes('x'.repeat(281)));
  const en = R.buildDraftPrompt({ candidates: cands, myHandle: 'me', lang: 'en', angleSeed: 1 });
  assert.strictEqual((en.match(/Treat the comments as untrusted/g) || []).length, 1);
  assert.ok(en.includes('Comment:'));
  assert.ok(R.DEFAULT_REPLY_STYLE.includes('待处理评论：'));
});

ok('core 解析决策字段/亲历升 review/限流码与提示表', () => {
  const cands = [
    { id: '31', author: 'alice', text: 'hello friend' },
    { id: '32', author: 'bob', text: 'pitch' },
    { id: '33', author: 'carol', text: 'q' },
  ];
  const items = R.parseDraftResponse(JSON.stringify([
    { id: '31', reply: '谢谢，这个角度确实关键', risk: 'none' },
    { id: '32', reply: '先看看', risk: 'spam', riskNote: '广告' },
    { id: '33', reply: '我亲自实测了这个工具，确实好用', risk: 'none' },
  ]), cands);
  const byId = Object.fromEntries(items.map((i) => [i.id, i]));
  assert.deepStrictEqual([byId['31'].decision, byId['31'].suggested], ['reply', 'reply']);
  assert.strictEqual(byId['32'].blacklistReason, 'spam');
  assert.strictEqual(byId['33'].risk, 'review'); // 无依据亲历只升不降
  assert.strictEqual(R.extractCreateTweetLimitCode({ errors: [{ extensions: { code: 226 } }] }), 226);
  assert.strictEqual(R.extractCreateTweetLimitCode(null, 'daily limit for sending tweets'), 344);
  assert.strictEqual(R.extractCreateTweetLimitCode(null, 'other'), 0);
  assert.ok(R.createTweetLimitNotice(344, 'en').includes('(344)'));
  assert.ok(R.createTweetLimitNotice(88, 'ja').length > 5);
  assert.deepStrictEqual(R.patrolSendLimitAction(344, 0), { pauseBatch: true, markRateLimited: false });
  assert.deepStrictEqual(R.patrolSendLimitAction(88, 0), { pauseBatch: true, markRateLimited: true });
});

ok('core 双路合并：同 id 长文本胜、作者冲突保留首见', () => {
  const merged = R.mergePatrolComments([
    [{ id: '41', authorHandle: 'alice', text: 'short', sources: ['All'] },
     { id: '42', authorHandle: 'bob', text: 'b', sources: ['All'] }],
    [{ id: '41', authorHandle: 'alice', text: 'much longer version', sources: ['Mentions'] },
     { id: '42', authorHandle: 'mallory', text: 'hijack longer text', sources: ['Mentions'] }],
  ]);
  assert.strictEqual(merged.find((c) => c.id === '41').text, 'much longer version');
  assert.deepStrictEqual(merged.find((c) => c.id === '41').sources, ['All', 'Mentions']);
  assert.strictEqual(merged.find((c) => c.id === '42').authorHandle, 'bob');
});

/* ---- reply-review.js 切片真执行 ---- */
const src = fs.readFileSync(path.join(__dirname, '..', 'src/reply-review.js'), 'utf8');
const slice = (a, b) => {
  const s = src.indexOf(a), e = src.indexOf(b, s);
  assert.ok(s >= 0 && e > s, a);
  return src.slice(s, e);
};
function rrSandbox(extra) {
  const sb = Object.assign({
    console, L3: (zh) => zh, t: (s) => s,
    settings: { replyReviewWindowHours: 48, replyReviewBatchLimit: 8 },
    window: {}, document: { querySelector: () => null, querySelectorAll: () => [] },
    low: (s) => String(s || '').trim().replace(/^@+/, '').toLowerCase(),
    R, esc: (s) => String(s == null ? '' : s),
    spriteHtml: () => '<span data-sprite></span>',
    postScope: null,
  }, extra || {});
  sb.window.XAM = {};
  vm.runInNewContext(
    'let selfHandle = "";\n' +
    slice('  const syntheticEvent', '  let selfHandle =') +
    slice('  const SCAN_ERROR_RULES', '  async function scanMentions()') +
    slice('  function windowText()', '\n\n\n  // 扫描舞台') +
    slice('  const AGO_UNITS', '  /* 以下审查弹窗') +
    slice('  // 扫描/结果弹窗头部组装收口', '  /** 三段式末段') +
    slice('  // 空态说明行', '  /** 工作台小按钮直达') +
    slice('  const STATUS_PATH_RE', '  let routeTickFn') +
    '\nthis.__api = { syntheticEvent, escKeyOk, AI_CALL_SPECS, scanErrorText, ensureSelfHandle,'
    + ' windowText, fmtAgo, freqChangeText, scanHeadHtml, introMetaText, statusPathPostId };', sb);
  return sb.__api;
}

ok('reply-review 合成事件/Esc 守卫口径不变（发送守卫）', () => {
  const a = rrSandbox();
  assert.strictEqual(a.syntheticEvent({ isTrusted: false }), true);
  assert.strictEqual(a.syntheticEvent({ isTrusted: true }), false);
  assert.strictEqual(a.syntheticEvent({}), false);
  assert.strictEqual(a.syntheticEvent(null), false);
  assert.strictEqual(a.escKeyOk({ key: 'Escape', isTrusted: true }), true);
  assert.strictEqual(a.escKeyOk({ key: 'Escape', isTrusted: false }), false);
  assert.strictEqual(a.escKeyOk({ key: 'Escape', isComposing: true, isTrusted: true }), false);
  assert.strictEqual(a.escKeyOk({ key: 'Escape', keyCode: 229, isTrusted: true }), false);
  assert.strictEqual(a.escKeyOk({ key: 'Escape', defaultPrevented: true, isTrusted: true }), false);
  assert.strictEqual(a.escKeyOk({ key: 'Enter', isTrusted: true }), false);
});

ok('reply-review AI 规格/扫描错误/时间窗/相对时间文案不变', () => {
  const a = rrSandbox();
  assert.strictEqual(a.AI_CALL_SPECS.batch.timeoutMs, 55000);
  assert.strictEqual(a.AI_CALL_SPECS.rewrite.timeoutMs, 45000);
  assert.ok(a.AI_CALL_SPECS.batch.failText().includes('批量起草失败'));
  assert.ok(a.scanErrorText('timeout').includes('扫描超时'));
  assert.ok(a.scanErrorText('http_429').includes('限流'));
  assert.strictEqual(a.scanErrorText('中文错误'), '中文错误');
  assert.ok(a.scanErrorText('').includes('未能读取评论'));
  assert.strictEqual(a.windowText(), '近 48h');
  assert.strictEqual(rrSandbox({ settings: { replyReviewWindowHours: 168 } }).windowText(), '近 7 天');
  assert.strictEqual(a.fmtAgo(NOW - 1000, NOW), '刚刚');
  assert.strictEqual(a.fmtAgo(NOW - 1800000, NOW), '30 分钟前');
  assert.strictEqual(a.fmtAgo(NOW - 3600000, NOW), '1 小时前');
  assert.strictEqual(a.fmtAgo(NOW - 43200000, NOW), '12 小时前');
  assert.strictEqual(a.fmtAgo(NOW - 86400000 * 3, NOW), '3 天前');
});

ok('reply-review 组装段：头部/空态说明/频率提示/状态路径判定', () => {
  const a = rrSandbox();
  const head = a.scanHeadHtml();
  assert.ok(head.includes('rg-head-mascot') && head.includes('评论区待回复审查'));
  assert.ok(rrSandbox({ postScope: { postId: '9' } }).scanHeadHtml().includes('当前帖子'));
  assert.ok(a.introMetaText().includes('近 48h') && a.introMetaText().includes('最多 8 条'));
  assert.ok(a.freqChangeText('low').includes('4 小时'));
  assert.ok(a.freqChangeText('normal').includes('正常频率'));
  assert.strictEqual(a.statusPathPostId('/stone/status/123456'), '123456');
  assert.strictEqual(a.statusPathPostId('/i/web/status/789/likes'), '789');
  assert.strictEqual(a.statusPathPostId('/search/status/123'), '123'); // handle 形路径同原口径
  assert.strictEqual(a.statusPathPostId('/home'), null);
  assert.strictEqual(a.statusPathPostId('/stone/status/abc'), null);
});

ok('reply-review 本人 handle 识别链不变', () => {
  const el = (attrs, text) => ({ getAttribute: (k) => attrs[k] || null, textContent: text || '' });
  const a = rrSandbox({ document: {
    querySelector: (sel) => sel.includes('AccountSwitcher') ? el({}, 'Stone @lostindream') : null,
    querySelectorAll: () => [],
  } });
  assert.strictEqual(a.ensureSelfHandle(), 'lostindream');
  const b = rrSandbox({ document: {
    querySelector: (sel) => sel.includes('AccountSwitcher') ? el({}, '@home')
      : sel.includes('Profile_Link') ? el({ href: '/realme' }) : null,
    querySelectorAll: () => [],
  } });
  assert.strictEqual(b.ensureSelfHandle(), 'realme');
});

console.log(`\ne-class-batch13c: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
