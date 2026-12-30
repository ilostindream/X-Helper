'use strict';
/* 第七轮 A 区：热点少看全局改 per-account。
 * 原版出处：core/store.js:491 key='acct:'+handle 小写、:526-552 load/save/
 * update 按 handle 分区；core/studio.js:1 desks belong to the X account、
 * :103-108 signal less、:255 rank 只读本账号 history less；
 * content/studio-actions.js:343-348 less/undo 经 save 落本账号。
 * 咱们：dismissedByAccount 分账 + 顶层投影 + dismissedAccount 归属，
 * 旧全局首次带 handle 认领迁移不丢。 */
const assert = require('assert');
const fs = require('fs'), path = require('path');
const read = p => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');
const C = require('../src/workbench-core.js');
const now = Date.now();
const items = [{ id: '111', text: '足球比赛' }, { id: '222', text: 'AI 工具分享' }, { id: '333', text: '股市复盘' }];

// 旧全局迁移：无分账/无归属，首次带 handle 整包认领（作者级+单帖+less 信号）
let lib = C.normalizeLibrary({
  dismissed: ['Alice'], dismissedPosts: ['111'],
  signals: [{ at: now, kind: 'less', id: '111', text: '足球比赛' }],
}, '@Stone');
assert.strictEqual(lib.dismissedAccount, 'stone');
assert.deepStrictEqual(lib.dismissedPosts, ['111']);
assert.deepStrictEqual(lib.dismissedByAccount.stone.dismissed, ['alice']);
assert.deepStrictEqual(lib.dismissedByAccount.stone.dismissedPosts, ['111']);
assert.strictEqual(lib.signals[0].acct, 'stone'); // 旧 less 信号认领标记

// 无 handle 归一不认领、不丢（ai-sprite 等旧调用方兼容）
const unclaimed = C.normalizeLibrary({ dismissedPosts: ['111'] });
assert.strictEqual(unclaimed.dismissedAccount, '');
assert.deepStrictEqual(unclaimed.dismissedPosts, ['111']);
assert.deepStrictEqual(unclaimed.dismissedByAccount, {});
// 非法 handle 不建桶
assert.strictEqual(C.dismissedAccountHandle('bad-handle!'), '');
assert.strictEqual(C.normalizeLibrary({ dismissedPosts: ['111'] }, 'bad handle').dismissedAccount, '');

// 切账号隔离：B 看不到 A 的少看，B 少看不串 A，切回 A 原样
let libB = C.normalizeLibrary(lib, 'other');
assert.deepStrictEqual(libB.dismissedPosts, []);
assert.deepStrictEqual(C.filterDismissedHotPosts(items, libB, 'other').map(x => x.id), ['111', '222', '333']);
libB = C.dismissHotPost(libB, '222', 'AI 工具分享', 'other').lib;
assert.deepStrictEqual(libB.dismissedPosts, ['222']);
assert.deepStrictEqual(libB.dismissedByAccount.stone.dismissedPosts, ['111']); // A 分账保留
assert.strictEqual(libB.signals.find(s => s.id === '222').acct, 'other');
const backA = C.normalizeLibrary(libB, 'stone');
assert.deepStrictEqual(backA.dismissedPosts, ['111']);
assert.deepStrictEqual(C.filterDismissedHotPosts(items, backA, 'stone').map(x => x.id), ['222', '333']);
assert.deepStrictEqual(C.filterDismissedHotPosts(items, backA, 'other').map(x => x.id), ['111', '333']);

// studioRank：他账号 less 不隐藏本账号帖子，本账号 less 照常隐藏
assert.deepStrictEqual(C.studioRank(items, backA, [], now, 'stone').map(x => x.id).sort(), ['222', '333']);
assert.deepStrictEqual(C.studioRank(items, backA, [], now, 'other').map(x => x.id).sort(), ['111', '333']);
// 无 handle 旧调用口径不变（投影为准）
assert.deepStrictEqual(C.filterDismissedHotPosts(items, backA).map(x => x.id), ['222', '333']);

// 撤销只撤本账号：A 撤销 111，B 的 222 与 less 信号保留
const undone = C.undismissHotPost(backA, '111', 'stone').lib;
assert.deepStrictEqual(undone.dismissedPosts, []);
assert.deepStrictEqual(undone.dismissedByAccount.other.dismissedPosts, ['222']);
assert.ok(!undone.signals.some(s => s.id === '111' && s.kind === 'less'));
assert.ok(undone.signals.some(s => s.id === '222' && s.kind === 'less' && s.acct === 'other'));

// 写前合并：本地撤销不被盘上旧值复活（快照判删），其他页签新增保留，他账号分账保留
const snap = { topic: new Set(), draft: new Set(), work: new Set(),
  dismissedByAccount: { stone: new Set(['111']), other: new Set(['222']) } };
const merged = C.mergeStudioDisk(undone, backA, snap).lib;
assert.deepStrictEqual(merged.dismissedPosts, []);
assert.deepStrictEqual(merged.dismissedByAccount.other.dismissedPosts, ['222']);
const diskAdded = C.dismissHotPost(backA, '333', '股市复盘', 'stone').lib;
const merged2 = C.mergeStudioDisk(backA, diskAdded, snap).lib;
assert.deepStrictEqual(merged2.dismissedPosts, ['111', '333']);

// 同账号切分身卡：少看投影/分账不随卡变（per-account，非 per-card）
const onPersona = C.switchStudioCard(backA, 'persona:毒舌版', now + 1).lib;
assert.deepStrictEqual(onPersona.dismissedPosts, ['111']);
assert.strictEqual(onPersona.dismissedAccount, 'stone');

// 分账上限：>20 账号修剪最旧，当前账号保留
const many = { dismissedByAccount: {}, dismissedAccount: 'stone', dismissedPosts: ['111'] };
for (let i = 0; i < 25; i++) many.dismissedByAccount['acct' + i] = { dismissed: [], dismissedPosts: [String(1000 + i)], updatedAt: i };
const pruned = C.normalizeLibrary(many, 'stone');
assert.ok(Object.keys(pruned.dismissedByAccount).length <= 20);
assert.deepStrictEqual(pruned.dismissedByAccount.stone.dismissedPosts, ['111']);

// 接线：workbench 三处过滤+排序+少看/撤销+加载投影+写前投影全带当前 handle
const wb = read('src/workbench.js');
assert.ok(wb.includes("C.dismissHotPost(studioLib, v, lessItem ? lessItem.text : '', lessHandle)"), '少看带 handle');
assert.ok(wb.includes('C.undismissHotPost(studioLib, v, lessHandle)'), '撤销带原 handle');
assert.strictEqual((wb.match(/filterDismissedHotPosts\(/g) || []).length, 3, '列表+peek 两处');
assert.strictEqual((wb.match(/filterDismissedHotPosts\([^)]*hotLessHandle\(\)\)/g) || []).length, 3, '过滤全带 handle');
assert.ok(wb.includes('C.studioRank(items, studioLib, myPosts, Date.now(), hotLessHandle())'), '排序带 handle');
assert.ok(wb.includes('studioLib = C.normalizeLibrary(studioLib, account.handle)'), '加载后投影切当前账号');
assert.ok(wb.includes('C.normalizeLibrary(studioLib, hotLessHandle())'), '写前投影切当前账号');
assert.ok(wb.includes('out.dismissedByAccount[h] = new Set'), '分账快照供 merge 判删');

console.log('round7a hot-less per-account: all passed');
