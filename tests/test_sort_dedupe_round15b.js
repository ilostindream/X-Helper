/* 第十五轮 B：排序稳定性与去重全仓排查回归。
 * fixture 实测发现（修前）：互关深检未知粉丝 Infinity-Infinity=NaN 毒化
 * 排序；粉丝洞察 merge 同一人 id 数字/字符串、@handle、带 id/无 id 三种
 * 形态分裂成多人；对标名单 '@Foo'/'foo' 双份、候选 hitIds 数字/字符串
 * 同帖计两次、本人 @handle 自荐候选、Top 同帖双占位且 views 缺失 NaN；
 * mergeAuthors 作者键 @/大小写分裂、数字 id 丢弃、同帖 post+reply 双计；
 * 巡检/深读历史/互关名单并列只靠输入序抖；DNA 同帖双样本、Infinity 曝光。
 * 未改保留：benchmarks sortBenchmarksForVoice 与原版 0.1.40 逐字一致
 * （并列靠名单序，名单序为用户序稳定）；notification-people 按小写
 * handle 去重、follower-lens extract 按小写 handle/字符串 id 去重、
 * 今日活跃 sortBy 已有 handle 并列键（实测正确）。 */
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
let pass = 0, fail = 0;
function ok(cond, name) { if (cond) { pass++; } else { fail++; console.log('FAIL: ' + name); } }
function eq(got, exp, name) { ok(JSON.stringify(got) === JSON.stringify(exp), name + '（得 ' + JSON.stringify(got) + '，期望 ' + JSON.stringify(exp) + '）'); }

global.window = globalThis;
const mutual = require(path.join(ROOT, 'src/mutual-core.js'));
require(path.join(ROOT, 'src/benchmarks-core.js'));
const bench = globalThis.XAM.BenchmarksCore;
require(path.join(ROOT, 'src/text-core.js'));
const T = globalThis.XAM.Text;
const FI = require(path.join(ROOT, 'src/store/follower-insights/index.js'));
const insight = require(path.join(ROOT, 'src/insight-core.js'));
const reply = require(path.join(ROOT, 'src/reply-review-core.js'));
const DR = require(path.join(ROOT, 'src/pro/post-deep-read/index.js'));
const now = Date.now();

// 互关：id 形态归一
eq(Object.keys(mutual.indexUsers([{ id: 123 }, { id: '0123' }, { id: 'user:123' }])), ['123'], 'mutual indexUsers 同 id 三形态归一');
// 互关深检：未知/NaN 粉丝不毒化排序，少粉丝优先
eq(mutual.deepCandidates([{ id: '1' }, { id: '2' }, { id: '3', followers: NaN }, { id: '4', followers: 5 }], {}, {}, now, 0).map((x) => x.id),
  ['4', '1', '2', '3'], 'mutual deepCandidates NaN 不毒化');
// 互关名单并列定序（输入序无关）
const rows = [{ id: '9', handle: 'zeta' }, { id: '3', handle: 'alpha' }, { id: '7', handle: 'mid' }];
eq(mutual.filterSort(rows, '', {}).map((x) => x.handle),
  mutual.filterSort([...rows].reverse(), '', {}).map((x) => x.handle), 'mutual filterSort 并列不随输入序抖');

// 粉丝洞察 merge：3 人三种形态不分裂
const mergedFi = FI.merge(
  { people: [{ id: 123, handle: 'Foo', at: now - 1000 }, { id: '', handle: '@Bar', at: now - 1000 }, { id: '999', handle: 'baz', at: now - 1000 }] },
  [{ id: '123', handle: 'foo', at: now - 500 }, { id: '', handle: 'bar', at: now - 500 }, { id: '', handle: 'BAZ', at: now - 500 }], now);
eq(mergedFi.people.length, 3, 'FI merge 同一人不分裂');
eq(mergedFi.people.map((p) => String(p.id)).sort(), ['', '123', '999'], 'FI merge id 补齐保留');
eq(FI.groupPeople([{ label: { zh: 'B' } }, { label: { zh: 'A' } }, { label: { zh: 'B' } }, { label: { zh: 'A' } }]).map((g) => g.t[0]),
  ['A', 'B'], 'FI groupPeople 并列定序');
eq(FI.dataSignature([{ id: 123, handle: '@Foo', bio: 'x' }]),
  FI.dataSignature([{ id: '123', handle: 'foo', bio: 'x' }]), 'FI dataSignature 键形态不误失效');

// 对标：名单归一、候选、Top
const st = { list: [{ handle: '@Foo', posts: [] }, { handle: 'foo', posts: [] }, { handle: 'FOO', posts: [] }], candidates: [], dismissed: ['@Bar', 'bar'], tombstones: {} };
bench.ensureState(st);
eq(st.list.map((x) => x.handle), ['Foo'], 'bench 名单 @/大小写归一去重');
eq(st.dismissed, ['bar'], 'bench dismissed 归一去重');
const st2 = { list: [], candidates: [{ handle: 'cand', hits: 1, hitIds: [111], maxVelocity: Infinity, updatedAt: now }], dismissed: [], tombstones: {} };
bench.collectCandidates(st2, [
  { id: '111', authorHandle: 'cand', views: 20000, createdAt: now - 3600000 },
  { id: '222', authorHandle: '@Me', views: 20000, createdAt: now - 3600000 }], '@Me', now);
eq(st2.candidates.map((c) => [c.handle, c.hits]), [['cand', 1]], 'bench 候选 hitIds 混型不重复计、本人不自荐');
ok(Number.isFinite(st2.candidates[0].maxVelocity), 'bench 候选 maxVelocity 非有限归一');
const top = bench.getBenchmarkTopPosts({ handle: 'x', posts: [
  { id: '1', createdAt: now - 1000, views: 100 }, { id: 1, createdAt: now - 1000, views: 100 },
  { id: '2', createdAt: now - 1000 }, { id: '3', createdAt: now - 1000, views: 50 }] }, { now, limit: 5 });
eq(top.top.map((p) => [p.id, p.views]), [['1', 100], ['3', 50], ['2', 0]], 'bench Top 同帖去重、views 缺失不 NaN');
eq(top.totalCount, 3, 'bench Top totalCount 去重后');

// mergeAuthors：键归一、数字 id、跨 kind 只计一次
const m = T.mergeAuthors(
  { '@Foo': { name: 'A', post: ['111', 222, '111'], reply: ['111'] }, foo: { post: ['333'] }, FOO: { rt: ['444'] } },
  { Foo: { post: ['0123', '123'] } });
eq(Object.keys(m), ['foo'], 'mergeAuthors 作者键归一');
eq([m.foo.post, m.foo.reply, m.foo.rt], [['222', '333', '123'], ['111'], ['444']], 'mergeAuthors 跨 kind 去重 reply 优先、数字 id 保留');

// insight：DNA 去重/Infinity、流速榜去重
const dna = insight.extractDna([
  { id: '1', text: 'a'.repeat(20), impV: Infinity, createdAt: now },
  { id: 1, text: 'a'.repeat(20), impV: Infinity, createdAt: now },
  { id: '2', text: 'b'.repeat(20), impV: 100, createdAt: now }], now);
eq(dna.samples.length, 2, 'insight DNA 同帖不双样本');
ok(dna.samples.every((s) => Number.isFinite(s.impV) && Number.isFinite(s.impressions)), 'insight DNA Infinity 不入样本');
eq(insight.rankWithVelocity([
  { id: '1', views: 10000, createdAt: now - 3600000 },
  { id: 1, views: 10000, createdAt: now - 3600000 },
  { id: '2', views: 10000, createdAt: now - 3600000 }], now, 'zh', 5).map((x) => String(x.id)),
  ['2', '1'], 'insight 流速榜同帖去重并列定序');

// 巡检并列定序
const comments = ['3', '1', '2'].map((n) => ({ id: '100000000000000000' + n, author: 'u' + n, text: 'hi @me', createdAt: now }));
const cc1 = reply.collectCandidates({ comments, myHandle: 'me', nowMs: now, windowHours: 24, maxBatch: 10, blacklist: [], handledIds: [] });
const cc2 = reply.collectCandidates({ comments: [...comments].reverse(), myHandle: 'me', nowMs: now, windowHours: 24, maxBatch: 10, blacklist: [], handledIds: [] });
eq(cc1.candidates.map((c) => c.id.slice(-1)), ['3', '2', '1'], '巡检同刻按雪花 id 倒序');
eq(cc2.candidates.map((c) => c.id), cc1.candidates.map((c) => c.id), '巡检并列不随采集序抖');
eq(reply.sortReviewItems([{ id: '3', createdAt: now }, { id: '1', createdAt: now }]).map((x) => x.id), ['3', '1'], 'sortReviewItems 原版逐字保留输入序');

// 深读历史：同 key 去重、并列定序、分页不被重复行顶偏
const mk = (id, savedAt) => ({ key: id + ':zh', savedAt, post: { id: String(id), kind: 'post', text: 't', authorName: 'A', authorHandle: 'a' }, result: { insight: 'i' + id, postSummary: 's' } });
const entries = [mk(3, 1000), mk(1, 1000), mk(2, 1000), mk(1, 1000)];
eq(DR.historyPage(entries, {}).rows.map((r) => r.id), ['1', '2', '3'], '深读历史同 key 去重并列定序');
eq(DR.historyPage([...entries].reverse(), {}).rows.map((r) => r.id), ['1', '2', '3'], '深读历史不随存储序抖');

// author-insights 键归一（源码守卫：该模块需 DOM 宿主，不在此真跑）
const ai = fs.readFileSync(path.join(ROOT, 'src/author-insights.js'), 'utf8');
ok(!/String\(handle \|\| ''\)\.toLowerCase\(\)/.test(ai) && ai.includes("replace(/^@+/, '')"), 'author-insights handle 键去@');

// 热点池/榜单/收益/曝光（A 路提交后释放的文件同轮补修）
require(path.join(ROOT, 'src/workbench-core.js'));
const C = globalThis.XAM.WorkbenchCore;
eq(C.buildRadar([
  { id: '1', authorHandle: 'a', text: 'hello world post', views: 10000, createdAt: now - 3600000 },
  { id: 1, authorHandle: '@A', text: 'hello world post', views: 10000, createdAt: now - 3600000 },
  { id: '2', authorHandle: 'b', text: 'another post here', views: 9000, createdAt: now - 3600000 }],
  now, { minViews: 500 }).items.map((x) => String(x.id)), ['1', '2'], 'buildRadar 同帖去重');
const pool = Array.from({ length: 5 }, (_, i) => ({ id: String(i), views: 1000, createdAt: now - 3600000 }));
eq(C.pruneRadar(pool, 3, now).map((x) => x.id),
  C.pruneRadar([...pool].reverse(), 3, now).map((x) => x.id), 'pruneRadar 并列截断不随池序抖');
require(path.join(ROOT, 'src/x-rank-parse.js'));
const X = globalThis.XAM.XRankParse;
eq(X.normalizeHot({ updated: 1, rate: [
  { id: '11111', h: '@Foo', t: 'a', v: 100, r: 10 }, { id: 11111, h: 'foo', t: 'a', v: 100, r: 10 },
  { id: '22222', h: 'bar', t: 'b', v: 50, r: 5 }], views: [] }).rate.map((p) => p.id),
  ['11111', '22222'], 'x-rank 榜单同 id 去重');
const g1 = [{ id: '1', category: 'ai', lang: 'en', views: 100, likes: 1, postedAt: '2026-01-01' },
  { id: '2', category: 'ai', lang: 'en', views: 100, likes: 1, postedAt: '2026-01-02' }];
eq(X.filterGlobal(g1, 'all', 'views', true, 10).map((p) => p.id),
  X.filterGlobal([...g1].reverse(), 'all', 'views', true, 10).map((p) => p.id), 'x-rank 海外榜并列定序');
const E = require(path.join(ROOT, 'src/earnings-core.js'));
const ti = E.topInsights([
  { id: '1', createdAt: now - 1000, views: 100, likes: 1 },
  { id: 1, createdAt: now - 1000, views: 100, likes: 1 }], 30, now);
eq([ti.count, ti.totalViews], [1, 100], 'topInsights 同帖不双计');
eq(E.snapshotDiff([{ id: '1', views: 10 }], [{ id: '1', views: 20 }, { id: 1, views: 20 }]).length, 1,
  'snapshotDiff next 同键只一行');
eq(E.snapshotDiff([{ text: 'same', authorHandle: 'a', createdAt: 1, views: 10 }],
  [{ text: 'same', authorHandle: 'b', createdAt: 2, views: 20 }]).length, 0,
  'snapshotDiff 同正文不同帖不误配对');

console.log('sort_dedupe_round15b: ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
