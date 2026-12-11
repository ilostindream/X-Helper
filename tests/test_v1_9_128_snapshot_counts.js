'use strict';
/* v1.9.128 回归：账号快照计数修复
 * 根因：主页锚点缩写文本（「1万」）被 parseXCount 当精确值记账 → 双 10000。
 * 覆盖：版本同步 / isAbbreviatedCount / exactCountsFromUser 三形状 /
 *      bridge.js 接线（接口优先、缩写兜底拒绝、analytics 异步回包）。 */
const fs = require('fs');
const CUR_VER = JSON.parse(require('fs').readFileSync(require('path').join(__dirname, '..', 'manifest.json'), 'utf8')).version; // 当前版本动态读 manifest，升版不改测试
const vm = require('vm');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const R = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8').replace(/\r\n/g, '\n');
let pass = 0, fail = 0;
function t(name, fn) { try { fn(); console.log('  ✓ ' + name); pass++; } catch (e) { console.log('  ✗ ' + name + ' → ' + e.message); fail++; } }
function ok(c, m) { if (!c) throw new Error(m || 'assert'); }

console.log('v1.9.128 账号快照计数修复');

/* ---------- 版本同步 ---------- */
const mf = JSON.parse(R('manifest.json'));
t('manifest 版本 1.9.128', () => ok(mf.version === CUR_VER, mf.version));
t('popup 更新说明含当前版本', () => ok(R('src/popup.js').includes("'v" + CUR_VER + "',")));
t('README 版本', () => ok(R('README.md').includes('**当前版本 v' + CUR_VER + '**')));
t('STORE 版本：包名', () => ok(R('STORE.md').includes('x-helper-store-v' + CUR_VER + '.zip')));
t('CHANGELOG v1.9.128 在 v1.9.127 之前', () => {
  const c = R('CHANGELOG.md');
  ok(c.indexOf('## v' + CUR_VER) >= 0 && c.indexOf('## v1.9.128') < c.indexOf('## v1.9.127'));
});

/* ---------- PURE 真跑 ---------- */
const coreSrc = R('src/bridge-core.js');
const s = coreSrc.indexOf('/* PURE:BEGIN */');
const e = coreSrc.indexOf('/* PURE:END */');
ok(s >= 0 && e > s, 'PURE 区块标记缺失');
const PURE_SRC = coreSrc.slice(s + '/* PURE:BEGIN */'.length, e) +
  '\nthis.__core = { parseXCount, isAbbreviatedCount, exactCountsFromUser, buildAnalyticsPayload };';
const ctx = { Date, Object, Array, String, Number, Math, JSON, isFinite, console };
ctx.window = {};
vm.createContext(ctx);
vm.runInContext(PURE_SRC, ctx);
const C = ctx.__core;

t('缩写判定：万/亿/K/M/B 命中', () => {
  ['1万', '1.2万', '2亿', '3.4K', '1.5M', '1B', '10k'].forEach((x) =>
    ok(C.isAbbreviatedCount(x) === true, x));
});
t('缩写判定：精确数字不命中', () => {
  ['9,876', '10000', '0', '123', ''].forEach((x) =>
    ok(C.isAbbreviatedCount(x) === false, JSON.stringify(x)));
  ok(C.isAbbreviatedCount(null) === false);
});

t('精确计数：GraphQL relationship_counts', () => {
  const c = C.exactCountsFromUser({ relationship_counts: { followers: 10234, following: 9876 } });
  ok(c && c.followers === 10234 && c.following === 9876);
});
t('精确计数：GraphQL legacy', () => {
  const c = C.exactCountsFromUser({ legacy: { followers_count: 10234, friends_count: 9876 } });
  ok(c && c.followers === 10234 && c.following === 9876);
});
t('精确计数：v1.1 扁平字段（verify_credentials / users/show）', () => {
  const c = C.exactCountsFromUser({ screen_name: 'lostindream', followers_count: 10234, friends_count: 9876 });
  ok(c && c.followers === 10234 && c.following === 9876);
});
t('精确计数：UserWithVisibilityResults 解包', () => {
  const c = C.exactCountsFromUser({ __typename: 'UserWithVisibilityResults', user: { legacy: { followers_count: 5, friends_count: 6 } } });
  ok(c && c.followers === 5 && c.following === 6);
});
t('精确计数：缺一数/负数/非对象一律 null', () => {
  ok(C.exactCountsFromUser({ followers_count: 100 }) === null);
  ok(C.exactCountsFromUser({ followers_count: -1, friends_count: 5 }) === null);
  ok(C.exactCountsFromUser({ followers_count: '100', friends_count: 5 }) === null);
  ok(C.exactCountsFromUser(null) === null);
  ok(C.exactCountsFromUser({}) === null);
});
t('parseXCount 口径不变（缩写仍可解析，只是不再用于快照记账）', () => {
  ok(C.parseXCount('1.2万') === 12000);
  ok(C.parseXCount('9,876') === 9876);
});

/* ---------- bridge.js 接线 ---------- */
const bridge = R('src/bridge.js');
t('快照走会话内接口拿精确数', () => {
  ok(bridge.includes('/i/api/1.1/account/verify_credentials.json'), '缺 verify_credentials');
  ok(bridge.includes('/i/api/1.1/users/show.json?screen_name='), '缺 users/show 兜底');
  ok(bridge.includes('BC.exactCountsFromUser'), '缺精确解析');
});
t('DOM 兜底带缩写时拒绝生成快照', () => {
  ok(bridge.includes('BC.isAbbreviatedCount(txt.followers)'), '缺粉丝缩写检查');
  ok(bridge.includes('BC.isAbbreviatedCount(txt.following)'), '缺关注缩写检查');
  ok(bridge.includes('为避免记错账本次不生成快照'), '缺明确提示');
});
t('旧的锚点直转路径已移除', () => {
  ok(!bridge.includes('countFromAnchor'), 'countFromAnchor 应删除');
  ok(!bridge.includes('readProfileCounts('), 'readProfileCounts 应删除');
});
t('analytics 指令异步回包（return true 保通道）', () => {
  const i = bridge.indexOf("msg.cmd === 'analytics'");
  ok(i >= 0);
  const seg = bridge.slice(i, i + 300);
  ok(seg.includes('doAnalytics().then') && seg.includes('return true'), seg);
});
t('bridge-core 导出新纯函数', () => {
  ok(coreSrc.includes('isAbbreviatedCount, exactCountsFromUser'));
});

console.log('\n合计：' + pass + ' 通过，' + fail + ' 失败');
if (fail) process.exitCode = 1;
