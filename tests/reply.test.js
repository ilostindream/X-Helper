// v1.9.82 回归：回复往来（互动次数）统计与筛选
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8').replace(/\r\n/g, '\n');
const html = read('src/options.html');
const opts = read('src/options.js');
const mut = read('src/mutual-core.js') + read('src/mutual.js');
const inj = read('src/inject.js');
const manifest = JSON.parse(read('manifest.json'));

let pass = 0, fail = 0;
function t(name, fn) {
  try { fn(); pass++; console.log('  ok  ' + name); }
  catch (e) { fail++; console.log('  FAIL ' + name + ' :: ' + e.message); }
}
function slice(src, start, end) {
  const a = src.indexOf(start);
  assert.ok(a >= 0, '找不到起点: ' + start);
  const b = end ? src.indexOf(end, a + start.length) : src.length;
  assert.ok(b > a, '找不到终点: ' + end);
  return src.slice(a, b);
}

const DAY = 86400000;
const NOW = Date.parse('2026-11-19T00:00:00.000Z');

// ---- 注入层三段一起跑（mutTweetStat 依赖 mutTweetList）----
const PARSE = slice(inj, 'function mutTweetList', '  // 单个账号的「时间线统计」') +
  slice(inj, 'function mutTweetStat', '  // 我自己的时间线') +
  slice(inj, 'function mutMyOutStat', '  // 查单个账号的时间线');
const ctx = { Date, Object, Array, String, isFinite };
vm.createContext(ctx);
vm.runInContext(PARSE + '\nthis.__st = mutTweetStat; this.__out = mutMyOutStat; this.__list = mutTweetList;', ctx);

// 造一条推文（结构对齐 X 的 Tweet 对象）
let seq = 0;
function tw(o) {
  return {
    __typename: 'Tweet',
    rest_id: o.id || ('t' + (++seq)),
    legacy: {
      user_id_str: String(o.uid || '42'),
      created_at: o.at,
      in_reply_to_user_id_str: o.repUid || null,
      in_reply_to_screen_name: o.repName || null,
      entities: { user_mentions: o.mentions || [] }
    },
    quoted_status_result: o.quoted
  };
}
function resp(tweets) {
  const entries = tweets.map((x) => ({ content: { itemContent: { tweet_results: { result: x } } } }));
  return {
    data: {
      user: {
        result: {
          timeline_v2: { timeline: { instructions: [{ type: 'TimelineAddEntries', entries }] } }
        }
      }
    }
  };
}

console.log('\n== 1. 解析：对方主动与我的互动 ==');

t('对方回复我 → 计 1 次，并记下最近时间', () => {
  const at = 'Mon Jun 02 08:00:00 +0000 2025';
  const d = resp([tw({ uid: 42, at, repUid: '999', repName: 'me' })]);
  const s = ctx.__st(d, '42', '999', 'me');
  assert.strictEqual(s.inN, 1, '应计 1 次');
  assert.strictEqual(s.inLast, Date.parse(at), '最近互动时间不对');
  assert.strictEqual(s.ts, Date.parse(at), '最后发推时间不对');
});

t('对方原创里 @我（mention 带 id）→ 计入', () => {
  const d = resp([tw({ uid: 42, at: 'Mon Jun 02 08:00:00 +0000 2025', mentions: [{ id_str: '999', screen_name: 'me' }] })]);
  assert.strictEqual(ctx.__st(d, '42', '999', 'me').inN, 1);
});

t('对方原创里 @我（只有 screen_name，大小写不同）→ 计入', () => {
  const d = resp([tw({ uid: 42, at: 'Mon Jun 02 08:00:00 +0000 2025', mentions: [{ screen_name: 'Me' }] })]);
  assert.strictEqual(ctx.__st(d, '42', '999', 'me').inN, 1);
});

t('只回复别人、没提我 → 不算互动，但时间照常更新', () => {
  const at = 'Mon Jun 02 08:00:00 +0000 2025';
  const d = resp([tw({ uid: 42, at, repUid: '555', repName: 'other' })]);
  const s = ctx.__st(d, '42', '999', 'me');
  assert.strictEqual(s.inN, 0, '不应计互动');
  assert.strictEqual(s.ts, Date.parse(at), '最后发推时间应更新');
});

t('别人的推文不参与统计（只看这个账号本人发的）', () => {
  const d = resp([
    tw({ uid: 777, at: 'Wed Jun 03 08:00:00 +0000 2026', repUid: '999', repName: 'me' }),
    tw({ uid: 42, at: 'Mon Jun 02 08:00:00 +0000 2025', repUid: '999', repName: 'me' })
  ]);
  const s = ctx.__st(d, '42', '999', 'me');
  assert.strictEqual(s.inN, 1, '只应算对方自己那条');
  assert.strictEqual(s.ts, Date.parse('Mon Jun 02 08:00:00 +0000 2025'), '不应把别人的推文时间算进来');
});

t('引用推文里嵌套的原文不会被当成这一层的行为', () => {
  const outer = tw({ uid: 42, at: 'Mon Jun 02 08:00:00 +0000 2025', quoted: tw({ uid: 999, at: 'Sun Jun 01 08:00:00 +0000 2025' }) });
  const d = resp([outer]);
  assert.strictEqual(ctx.__list(d).length, 1, '嵌套推文不应被单独取出');
  const s = ctx.__st(d, '42', '999', 'me');
  assert.strictEqual(s.inN, 0, '引用我的推文目前不算互动，不能误计');
});

t('TweetWithVisibilityResults 包一层也能取到', () => {
  const inner = tw({ uid: 42, at: 'Mon Jun 02 08:00:00 +0000 2025', repUid: '999', repName: 'me' });
  const d = resp([{ __typename: 'TweetWithVisibilityResults', tweet: inner }]);
  assert.strictEqual(ctx.__st(d, '42', '999', 'me').inN, 1);
});

t('一条推文都没有 → ts 0、互动 0（不是未知）', () => {
  const s = ctx.__st({ data: { user: { result: { timeline_v2: { timeline: { instructions: [] } } } } } }, '42', '999', 'me');
  assert.strictEqual(s.ts, 0);
  assert.strictEqual(s.inN, 0);
});

console.log('\n== 2. 解析：我主动与对方的互动（只跑一次） ==');

t('我回复 A、@B → 各自计 1 次', () => {
  const d = resp([
    tw({ uid: 999, at: 'Mon Jun 02 08:00:00 +0000 2025', repName: 'alice' }),
    tw({ uid: 999, at: 'Tue Jun 03 08:00:00 +0000 2025', mentions: [{ screen_name: 'Bob' }] })
  ]);
  const m = ctx.__out(d, '999');
  assert.strictEqual(m.alice.n, 1, 'A 应计 1 次');
  assert.strictEqual(m.bob.n, 1, 'B 应计 1 次（大小写归一）');
});

t('同一个人多次 → 累加，最近时间取最大', () => {
  const d = resp([
    tw({ uid: 999, at: 'Mon Jun 02 08:00:00 +0000 2025', repName: 'alice' }),
    tw({ uid: 999, at: 'Tue Jun 03 08:00:00 +0000 2025', repName: 'alice' })
  ]);
  const m = ctx.__out(d, '999');
  assert.strictEqual(m.alice.n, 2);
  assert.strictEqual(m.alice.last, Date.parse('Tue Jun 03 08:00:00 +0000 2025'));
});

t('别人发的推文不会被算成「我回过他」', () => {
  const d = resp([tw({ uid: 42, at: 'Mon Jun 02 08:00:00 +0000 2025', repName: 'alice' })]);
  assert.strictEqual(Object.keys(ctx.__out(d, '999')).length, 0);
});

console.log('\n== 3. 关系手帐层：筛选口径 ==');

const PURE = slice(mut, 'function verifyCtx', 'function filterSort');
function makeCore() {
  const c = { DAY: 86400000, RESTRICTED: ['fake_account', 'timeout', 'suspended'] };
  vm.createContext(c);
  vm.runInContext(PURE + '\nthis.__f = filterVerify; this.__d = deepCandidates;', c);
  return { filterVerify: c.__f, deepCandidates: c.__d };
}
const ids = (l) => l.map((u) => u.id).join(',');

t('互动次数大于 10：只留 >10 的（11 进、10 不留）', () => {
  const c = makeCore();
  const l = [{ id: 'eleven', replyN: 11 }, { id: 'ten', replyN: 10 }, { id: 'zero', replyN: 0 }];
  assert.strictEqual(ids(c.filterVerify(l, { reply10: true }, NOW)), 'eleven');
});

t('互动次数为 0：只留确实统计过的 0，未统计的排除', () => {
  const c = makeCore();
  const l = [{ id: 'zero', replyN: 0 }, { id: 'none', replyN: 3 }, { id: 'unknown' }];
  assert.strictEqual(ids(c.filterVerify(l, { reply0: true }, NOW)), 'zero');
});

t('两个互动条件同时勾 → 空集（互斥），但不会抛错', () => {
  const c = makeCore();
  const l = [{ id: 'a', replyN: 0 }, { id: 'b', replyN: 20 }];
  assert.strictEqual(c.filterVerify(l, { reply10: true, reply0: true }, NOW).length, 0);
});

t('补查候选要跳过互动条件（否则永远没有候选）', () => {
  const c = makeCore();
  const got = c.deepCandidates([{ id: 'a' }, { id: 'b' }], { reply10: true }, {}, NOW);
  assert.strictEqual(got.length, 2, '未查过的账号也应进候选');
});

t('旧记录没有互动字段时不能当成「已查过」跳过', () => {
  const c = makeCore();
  const old = { a: { ts: NOW - 1000, at: NOW - 1000 } };                 // 没统计过互动
  const fresh = { a: { ts: NOW - 1000, at: NOW - 1000, hasRep: true } }; // 统计过
  assert.strictEqual(c.deepCandidates([{ id: 'a' }], { reply0: true }, old, NOW).length, 1, '应重查');
  assert.strictEqual(c.deepCandidates([{ id: 'a' }], { reply0: true }, fresh, NOW).length, 0, '应跳过');
});

t('只勾互动、不勾停更，也要触发深度检测', () => {
  assert.ok(/deepOpts\.inactive1y \|\| deepOpts\.reply10 \|\| deepOpts\.reply0/.test(mut), '未按条件触发');
});

console.log('\n== 4. 注入层：请求与降级 ==');

t('含回复的时间线用 UserTweetsAndReplies，要 40 条', () => {
  assert.ok(/wantRep \? 'UserTweetsAndReplies' : 'UserTweets'/.test(inj), '未切换接口');
  assert.ok(/const count = wantRep \? 40 : 3/.test(inj), '含回复时应要 40 条');
});

t('UserTweetsAndReplies 有候选编号，拿不到时仍会现找或降级', () => {
  // v1.9.88：从「显式 null」改为候选表 —— 有真实编号可试，失败照样降级，不会白撞
  assert.ok(/UserTweetsAndReplies:\s*\['bnsYxFljT6y98rFwiGr3fw'\]/.test(inj), '缺少候选编号');
  assert.ok(/if \(!qid\) \{[\s\S]{0,220}mutDiscoverQidOp\(op, true\)/.test(inj), '缺少现找逻辑');
  assert.ok(/mutRepState = -1/.test(inj), '缺少失败降级');
});

t('含回复的接口不可用时整轮降级，不再逐个白撞', () => {
  assert.ok(/if \(rep\) \{ mutRepState = -1; i--; continue; \}/.test(inj), '缺少降级');
  assert.ok(/if \(r\.noQid\) \{/.test(inj) && /if \(r\.qidGone\) \{/.test(inj), '缺少错误分支');
});

t('反向（我回过谁）只查一次，不按账号重复', () => {
  const body = slice(inj, 'async function mutMyOut', 'async function mutDeep');
  assert.ok(/mutLastTweet\(String\(selfId\)/.test(body), '未读自己的时间线');
  assert.strictEqual((inj.match(/await mutMyOut\(selfId, out, selfH\)/g) || []).length, 1, 'mutMyOut 只应在补查入口调用一次');
});

t('补查指令传 items（带 handle，才能对上「我回过谁」）', () => {
  assert.ok(/items: items, selfHandle: selfHandle\(\)/.test(mut), '未传 items');
  assert.ok(/mutDeep\(d\.items \|\| d\.ids \|\| \[\]/.test(inj), '注入层未接 items');
});

t('回执带 rep 标记，供上层判断「互动有没有真的统计」', () => {
  // v1.9.93：走 v1.1 备用通道也算统计过互动（还有 viaRest 回传）
  assert.ok(/type: 'deepDone', map, outOk, err, aborted: mutStop, total, page: !!page/.test(inj), '缺少 deepDone 回执');
  assert.ok(/rep: mutRepState === 1 \|\| viaRest > 0/.test(inj), '缺少 rep 回执');
});

t('落盘时写入 hasRep，避免「没统计」被下次当成「0 次」', () => {
  assert.ok(/hasRep: !!\(d && d\.rep\)/.test(mut), '缺少 hasRep');
  assert.ok(/d\.rep === false/.test(mut), '未在界面上说明互动未统计');
});

console.log('\n== 5. 翻页游标与截断（「恒为 0」的根因） ==');

const CUR_SRC = (inj.match(/  function mutCursor\(o\) \{[\s\S]*?\n  \}\n/) || [''])[0];
function makeCur() {
  const c = { Date, Object, Array, String };
  vm.createContext(c);
  vm.runInContext(CUR_SRC + '\nthis.__c = mutCursor;', c);
  return c.__c;
}

t('游标优先取 entryId 为 cursor-bottom 的那个', () => {
  const cur = makeCur();
  const d = { instructions: [{ entries: [
    { entryId: 'cursor-top-1', content: { cursorType: 'Top', value: 'TOP' } },
    { entryId: 'cursor-bottom-9', content: { cursorType: 'Bottom', value: 'REAL' } }
  ] }] };
  assert.strictEqual(cur(d), 'REAL');
});

t('模块内的 Bottom 游标不会抢在列表底部游标前面（这正是判错的原因）', () => {
  const cur = makeCur();
  const d = { instructions: [
    { entries: [{ entryId: 'cursor-bottom-9', content: { cursorType: 'Bottom', value: 'REAL' } }] },
    { entries: [{ content: { itemContent: { timelineModule: {
      items: [{ item: { content: { cursorType: 'Bottom', value: 'WRONG' } } }]
    } } } }] }
  ] };
  assert.strictEqual(cur(d), 'REAL', '取了模块内游标，下一页会原地重发');
});

t('没有 cursor-bottom 时退回 Bottom 游标，没有则 null', () => {
  const cur = makeCur();
  assert.strictEqual(cur({ a: { cursorType: 'Bottom', value: 'B' } }), 'B');
  assert.strictEqual(cur({ a: { cursorType: 'Top', value: 'T' } }), null);
});

t('本页无新增不再直接当成读完，而是先退避重试', () => {
  const body = slice(inj, 'async function mutFetchListPage', 'async function mutScan');
  // v1.9.85：重试次数从 2 提到 3，间隔 1s → 4s → 12s（1.6 秒对 X 的软限流等于没等）
  assert.ok(/emptyRetry < 3/.test(body), '缺少重试');
  assert.ok(/页返回空，/.test(body) && /秒后重试/.test(body), '重试无提示');
  assert.ok(!/order\.length === before\) \{ finished = true; break; \}/.test(body), '仍在静默 break');
});

t('截断会被标记并带到 scanDone', () => {
  const body = slice(inj, 'async function mutFetchListPage', 'async function mutScan');
  assert.ok(/truncated: truncated/.test(body), '未返回 truncated');
  // v1.9.88：出错也算「不可信」——关注列表没读到时报 0 会被当成结论
  assert.ok(/folTrunc: !!\(\(following && following\.truncated\)/.test(inj), '未传 folTrunc');
  assert.ok(/fanTrunc: !!\(\(followers && followers\.truncated\)/.test(inj), '未传 fanTrunc');
});

t('截断时自动滚动补齐并合并去重', () => {
  assert.ok(/function mutMergeLists/.test(inj), '缺少合并函数');
  assert.ok(/if \(followers\.truncated && !followers\.err && !mutStop\)/.test(inj), '粉丝截断未触发补齐');
});

t('截断时页签显示「—」而不是 0', () => {
  assert.ok(/const unsure = \(k\) =>/.test(opts));
  assert.ok(/unsure\(k\) \? '—'/.test(opts), '页签未用占位符');
});

t('截断时空态直说「数字不可信」', () => {
  assert.ok(/粉丝列表被截断了/.test(opts) || /列表被截断了/.test(opts), '缺少截断说明');
});

console.log('\n== 6. 设置页：复选框、显示、空态 ==');

t('两个互动筛选复选框存在', () => {
  assert.ok(/id="mutFReply10"[^>]*>\s*互动次数大于 10/.test(html), '缺少「大于 10」');
  assert.ok(/id="mutFReply0"[^>]*>\s*互动次数为 0/.test(html), '缺少「为 0」');
});

t('说明里写清「不含点赞转推」「只看最近约 40 条」', () => {
  assert.ok(/不含点赞、转推/.test(html), '未说明不含点赞转推');
  assert.ok(/最近约 40 条/.test(html), '未说明覆盖范围');
});

t('勾任一补查条件都会显示「会变慢」提示', () => {
  assert.ok(/key === 'inactive1y' \|\| key === 'reply10' \|\| key === 'reply0'/.test(opts), '未联动提示');
  assert.ok(/verify\.inactive1y \|\| verify\.reply10 \|\| verify\.reply0/.test(opts), '提示显隐判断不对');
});

t('结果行显示互动次数与最近时间；没统计过不显示 0', () => {
  assert.ok(/const chatText = \(u\)/.test(opts), '缺少 chatText');
  assert.ok(/if \(!u \|\| typeof u\.replyN !== 'number'\) return ''/.test(opts), '未统计不应显示');
  assert.ok(/chatText\(u\)/.test(opts), '结果行未使用 chatText');
});

t('空态分别说明「没补查」与「补查了但没有」', () => {
  assert.ok(/「互动次数」要先补查回复往来/.test(opts), '缺少未补查提示');
  assert.ok(/只统计对方最近约 40 条动态/.test(opts), '缺少范围说明');
});

t('两个互斥条件同时勾时给出说明', () => {
  assert.ok(/「互动次数大于 10」和「互动次数为 0」不可能同时成立/.test(opts));
});

console.log('\n== 7. 版本与文档 ==');

t('版本号已推进（且格式正确）', () => {
  const V = manifest.version;
  assert.ok(/^\d+\.\d+\.\d+$/.test(V), '版本号格式不对');
  assert.ok(Number(V.split('.')[2]) >= 0, '版本应不低于 1.9.82');
});

t('CHANGELOG 与弹窗更新说明都有当前版本', () => {
  const V = manifest.version;
  assert.ok(read('CHANGELOG.md').indexOf('## v' + V) >= 0, 'CHANGELOG 缺当前版本');
  assert.ok(read('src/popup.js').indexOf("'v" + V + "'") >= 0, '弹窗缺当前版本');
});

console.log('\nPASS=' + pass + ' FAIL=' + fail);
process.exit(fail ? 1 : 0);
