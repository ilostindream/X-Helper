// v1.9.93 回归：深度检测（最后发推时间 / 互动次数）拿不到数据
//   · 现象：「最后发推时间」「互动次数」两列全空
//   · 根因一：UserTweets 的 features 只有 20 项且多个字段已被 X 删除 → 400
//   · 根因二：变量与 X 现行模板对不上（多了 withV2Timeline，with* 全 false）
//   · 根因三：GraphQL 一挂就整轮抛弃，没有 v1.1 备用通道 → 结果全空
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8').replace(/\r\n/g, '\n');
const inj = read('src/inject.js');
const mut = read('src/mutual-core.js') + read('src/mutual.js');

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

console.log('\n== 1. UserTweets 参数与 X 现行版本对齐 ==');

const FEAT = slice(inj, 'const MUT_TWEET_FEATURES = {', '// 优先用页面真实 UserTweets 模板');
t('features 是完整一套（40 项），不是残缺的 20 项', () => {
  const n = (FEAT.match(/^\s{4}\w+:/gm) || []).length;
  assert.ok(n >= 38, '只有 ' + n + ' 项 features，X 会 400');
});
t('X 新增的字段已包含（缺则 400）', () => {
  ['rweb_cashtags_enabled', 'responsive_web_grok_annotations_enabled',
    'articles_preview_enabled', 'content_disclosure_indicator_enabled'].forEach((k) => {
    assert.ok(FEAT.indexOf(k) >= 0, '缺 ' + k);
  });
});
t('features 与原版 0.1.26 DEFAULT_GQL_FEATURES 一致（含旧字段）', () => {
  // 第九轮 D 区：原版 page/net-tap.js DEFAULT_GQL_FEATURES 仍带这两项，对齐原版恢复
  assert.ok(FEAT.indexOf('responsive_web_graphql_exclude_directive_enabled') >= 0, '缺原版字段');
  assert.ok(inj.indexOf('interactive_text_enabled') < 0, '仍在传已废弃字段');
});

const VARS = slice(inj, 'const vars = {\n      userId: String(userId)', 'if (wantRep) vars.withCommunity = true;');
t('变量与官方模板一致（不再传 withV2Timeline）', () => {
  assert.ok(VARS.indexOf('withV2Timeline') < 0, '仍传 withV2Timeline');
  assert.ok(/withQuickPromoteEligibilityTweetFields: true/.test(VARS), 'withQuickPromoteEligibilityTweetFields 应为 true');
  assert.ok(/withVoice: true/.test(VARS), 'withVoice 应为 true');
});

console.log('\n== 2. v1.1 备用通道的解析（vm 真跑）==');

const STAT = slice(inj, 'function mutStatV11(arr, selfId, selfHandle) {', '// v1.1 时间线数组 → 我回复/提及过谁');
const OUT = slice(inj, 'function mutOutStatV11(arr) {', '// 走 v1.1 拉某个账号最近 40 条');
const ctx = {};
vm.createContext(ctx);
vm.runInContext(STAT + '\n' + OUT + '\nthis.__stat = mutStatV11; this.__out = mutOutStatV11;', ctx);

const TL = [
  { id_str: '1', created_at: 'Mon Nov 10 10:00:00 +0000 2025', user: { id_str: 'u1' } },
  { id_str: '2', created_at: 'Wed Nov 19 12:00:00 +0000 2025', user: { id_str: 'u1' }, in_reply_to_user_id_str: '999', in_reply_to_screen_name: 'me' },
  { id_str: '3', created_at: 'Thu Nov 20 08:00:00 +0000 2025', user: { id_str: 'u1' }, entities: { user_mentions: [{ screen_name: 'Me' }, { screen_name: 'other' }] } },
  { id_str: '4', created_at: 'Fri Nov 21 09:00:00 +0000 2025', user: { id_str: 'u1' }, in_reply_to_user_id_str: '12345' }
];

t('最后发推时间取最大（不是第一条）', () => {
  const r = ctx.__stat(TL, '999', 'me');
  assert.strictEqual(r.ts, Date.parse('Fri Nov 21 09:00:00 +0000 2025'), '没取到最新一条');
});
t('回复我 + @我 都算互动（大小写不敏感）', () => {
  const r = ctx.__stat(TL, '999', 'me');
  assert.strictEqual(r.inN, 2, '互动次数应为 2，实际 ' + r.inN);
  assert.strictEqual(r.inLast, Date.parse('Thu Nov 20 08:00:00 +0000 2025'), '最近互动时间不对');
});
t('回复别人不算互动', () => {
  const r = ctx.__stat([TL[3]], '999', 'me');
  assert.strictEqual(r.inN, 0, '把回复别人算成了互动');
});
t('空时间线返回 0（表示从没发推）', () => {
  const r = ctx.__stat([], '999', 'me');
  assert.strictEqual(r.ts, 0); assert.strictEqual(r.inN, 0);
});

t('反向统计：我回复/提及过谁', () => {
  const mine = [
    { created_at: 'Mon Nov 10 10:00:00 +0000 2025', in_reply_to_screen_name: 'alice' },
    { created_at: 'Tue Nov 11 10:00:00 +0000 2025', entities: { user_mentions: [{ screen_name: 'Alice' }, { screen_name: 'bob' }] } }
  ];
  const m = ctx.__out(mine);
  assert.strictEqual(m.alice.n, 2, 'alice 互动数应为 2（大小写合并）');
  assert.strictEqual(m.bob.n, 1, 'bob 互动数不对');
  assert.strictEqual(m.alice.last, Date.parse('Tue Nov 11 10:00:00 +0000 2025'), 'alice 最近时间不对');
});

console.log('\n== 3. 失败自动改走备用通道 ==');
const LOOP = slice(inj, 'let restMode = false, restDead = false', 'mutPost({\n      type: \'deepDone\'');
t('GraphQL 连续失败会切到 v1.1', () => {
  assert.ok(/restMode = true;/.test(LOOP), '没有切换备用通道');
  assert.ok(/gqlFails >= 2/.test(LOOP), '缺少失败阈值');
  assert.ok(/mutLastTweetRest\(it\.id, selfH\)/.test(LOOP), '切换后没走 v1.1');
});
t('编号失效 / 找不到编号时也改走备用通道', () => {
  assert.ok(/找不到接口编号，改用备用通道/.test(LOOP), 'noQid 未降级');
  assert.ok(/接口编号失效，改用备用通道/.test(LOOP), 'qidGone 未降级');
});
t('备用通道自己失效就判死，不来回复试', () => {
  assert.ok(/restDead = true/.test(LOOP), '未记录备用通道已死');
});
t('读我自己时间线也有备用通道（否则我主动的互动恒 0）', () => {
  const mine = slice(inj, 'async function mutMyOut(selfId, out, selfH) {', '// 逐个补查');
  assert.ok(/mutLastTweetRest\(String\(selfId\), selfH\)/.test(mine), 'mutMyOut 没有备用通道');
  assert.ok(/mutOutStatV11\(rr\.arr\)/.test(mine), '备用通道结果没换算');
});

console.log('\n== 4. 界面会说清「为什么没数据」 ==');
t('一个都没查到时不再显示「已补查 0 个」这种像成功的文案', () => {
  assert.ok(/一个账号也没查到/.test(mut), '缺少明确的失败文案');
});
t('走备用通道时注明', () => {
  assert.ok(/走备用通道/.test(mut), '未注明数据来源');
  assert.ok(/viaRest/.test(inj), '未回传 viaRest');
});

console.log('\nPASS=' + pass + ' FAIL=' + fail + '\n');
if (fail) process.exit(1);
