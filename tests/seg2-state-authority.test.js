'use strict';
/* 第八层第二段第一批（S2-01/02/03/04/14/20/21）：存储/状态/备份/死键。
 * 核心锁：src 递归扫描的存储键字面量必须登记 docs/state-authority.md；
 * 换仓失败不读账号域键、options 三直写过门、保险库淘汰回传、SW sanitize/mute。 */
const fs = require('fs'); const path = require('path'); const vm = require('vm');
let pass = 0, fail = 0;
function ok(c, n) { if (c) pass++; else { fail++; console.log('FAIL', n); } }
const ROOT = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');

function srcFiles(dir) {
  const out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...srcFiles(p));
    else if (e.name.endsWith('.js')) out.push(p);
  }
  return out;
}
// 存储键字面量扫描：_vN 键（任意引号）/驼峰键/动态族前缀/无后缀键常量/
// storage.set 对象键/localStorage 键。消息类型（无 _vN 且非常量）不入。
function scanStorageKeys() {
  const keys = new Set();
  for (const f of srcFiles(path.join(ROOT, 'src'))) {
    const s = fs.readFileSync(f, 'utf8');
    for (const m of s.matchAll(/['"`](xam_[a-z0-9_]+_v\d+)['"`]/g)) keys.add(m[1]);
    for (const m of s.matchAll(/['"`](xamAuthor[A-Za-z]+|__XAM_HOT_RES__)['"`]/g)) keys.add(m[1]);
    for (const m of s.matchAll(/['"`](xam[:_][a-z0-9_:\-]*[:_])['"`]\s*\+/g)) keys.add(m[1] + '*');
    for (const m of s.matchAll(/['"`](xam[:_][a-z0-9_:\-]*:)['"`]/g)) keys.add(m[1] + '*');
    for (const m of s.matchAll(/(?:KEY|_KEY|STORE|PREFIX|marker)\s*=\s*['"`](xam[:_A-Za-z][A-Za-z0-9_:\-]*)['"`]/g)) keys.add(m[1]);
    for (const m of s.matchAll(/storage\.(?:local|session)\.set\(\{\s*['"]?(xam[:_][a-z0-9_:\-]*)['"]?\s*:/g)) keys.add(m[1]);
    for (const m of s.matchAll(/localStorage\.(?:get|set|remove)Item\(['"`](xam[:_][A-Za-z0-9_:\-]*)['"`]/g)) keys.add(m[1]);
    for (const m of s.matchAll(/['"`](annualPeekDismiss:|xam-xbti-public-feed:)['"`]/g)) keys.add(m[1] + '*');
  }
  return keys;
}

const doc = read('docs/state-authority.md');
const keys = scanStorageKeys();
const unlisted = [...keys].filter((k) => !doc.includes('`' + k + '`') && !doc.includes('`' + k.replace(/\*$/, '') + '`'));
ok(unlisted.length === 0, 'S2-03 存储键全登记权威表，未登记: ' + unlisted.join(','));
ok(keys.size >= 90, '扫描覆盖量级（递归+动态族+无后缀）: ' + keys.size);
for (const sec of ['账号域键（40', '非账号域键', '动态键族', '死键与到期登记', '全局共享有意', '保险库淘汰', '云同步有意小范围', '保留期 TTL', '同步通道']) {
  ok(doc.includes(sec), '权威表含 ' + sec);
}

// S2-01 workbench 换仓失败中止 + options 三直写过门
const wb = read('src/workbench.js'), opt = read('src/options.js'), bg = read('src/background.js');
ok(wb.includes('resp.ok !== true || resp.blocked') && wb.includes('accountGate') && wb.includes('已暂停读取账号数据'),
  'S2-01 workbench blocked/lastError 中止读账号域键');
ok(!wb.includes("void chrome.runtime.lastError; done();"), 'S2-01 无条件 done 已删');
ok((opt.match(/withSwapGate\(/g) || []).length >= 5, 'S2-01 options 导出/导入+三直写过门: ' + (opt.match(/withSwapGate\(/g) || []).length);
ok(opt.includes('mutual_run 是账号域键') && opt.includes('earnings 是账号域键') && opt.includes('reply_review 是账号域键'),
  'S2-01 三处直写标注');

// S2-04 同步覆盖 + persistBench 防护
ok(wb.includes('benchSaveChain') && wb.includes('整包写回防护'), 'S2-04 persistBench 防护');

// S2-14 hot_peek_pos 导出 + preferences pull
for (const f of ['src/settings.js', 'src/sw-core.js', 'src/options.js', 'src/background.js']) {
  ok(read(f).includes("'xam_workbench_pos_v1', 'xam_hot_peek_pos_v1'"), 'S2-14 hot_peek_pos 入 EXPORT_UI ' + f);
}
ok(wb.includes('preferences pull 应用') && wb.includes("['aiEngineMode', 'lang', 'timezone']"),
  'S2-22-6 preferences pull 应用');
ok(wb.includes('云同步有意小范围'), 'S2-22-6 云同步小范围登记');

// S2-20 死键/死监听/getKeys/onboarding
ok(bg.includes("'xam_bk_history_v1', 'xam_bk_tweets_v1', 'xam_schema_v1'"), 'S2-20 bk 两键+schema 入 DEAD_KEYS');
ok(!bg.includes('SCHEMA_KEY'), 'S2-20 schema 只写不读已删');
ok(opt.includes("'xam_post_archive_v1','xam_rel_v1'") && !opt.includes('r.xam_posts_v1'),
  'S2-22-5 onboarding 计数改读现行键');

// S2-21 planAccountSwitch evicted 双副本行为
global.window = global;
const W = require('../src/workbench-core.js');
const SW = require('../src/sw-core.js');
const vault = {};
for (const h of ['a1', 'a2', 'a3', 'a4', 'a5', 'a6']) vault[h] = { xam_studio_v1: { h } };
const planW = W.planAccountSwitch('cur', 'next', { xam_studio_v1: {} }, JSON.parse(JSON.stringify(vault)));
const planS = SW.AccountSwitch.planAccountSwitch('cur', 'next', { xam_studio_v1: {} }, JSON.parse(JSON.stringify(vault)));
ok(Array.isArray(planW.evicted) && planW.evicted.length === 2 && !planW.evicted.includes('cur'),
  'S2-21 workbench-core evicted 回传且跳过 cur: ' + planW.evicted);
ok(JSON.stringify(planS.evicted) === JSON.stringify(planW.evicted), 'S2-21 sw-core evicted 同口径');
ok(Object.keys(planW.vault).length === 5 && planW.vault.cur, 'S2-21 保险库封顶 5 且 cur 保留');
ok(bg.includes('evicted: Array.isArray(plan.evicted)') && wb.includes('resp.evicted'),
  'S2-21 淘汰名单回传页面提示');

// S2-14 SW planImportApply sanitize + mute 钳制（纯切片实跑）
const slice = bg.slice(bg.indexOf('/* IMPORT-APPLY-PURE-START */'), bg.indexOf('/* IMPORT-APPLY-PURE-END */'));
const ctx = { console, Date, JSON, Object, Array, Map, Set, String, Number, Math };
vm.createContext(ctx);
vm.runInContext(slice + '\nthis.__plan = planImportApply;', ctx);
const far = Date.now() + 365 * 86400000;
const patch = ctx.__plan({}, {
  patch: {}, ai: {}, backupAccount: '',
  extra: {
    xam_hot_peek_v1: { mutedUntil: far, byAccount: { alice: { mutedUntil: far } }, deep: { a: { b: { c: { d: { e: { f: { g: { h: { i: 'x' } } } } } } } } } },
    xam_acct_copilot_v1: { alice: { mutedUntil: far } },
    xam_reply_review_v1: { mutedUntil: far },
    xam_studio_v1: { topic: [{ text: 'y'.repeat(300000) }] },
    xam_pro_quota_v1: { remaining: 999 },
  },
}, ['xam_hot_peek_v1', 'xam_reply_review_v1', 'xam_studio_v1', 'xam_pro_quota_v1'], new Date().toDateString(), null);
const cap = Date.now() + 7 * 86400000 + 60000;
ok(patch.xam_hot_peek_v1.mutedUntil <= cap && patch.xam_hot_peek_v1.byAccount.alice.mutedUntil <= cap,
  'S2-14 SW hot_peek mute 钳制');
ok(patch.xam_acct_copilot_v1.alice.mutedUntil <= cap, 'S2-14 SW copilot mute 钳制');
ok(patch.xam_reply_review_v1.mutedUntil <= cap, 'S2-14 SW reply mute 钳制');
ok(patch.xam_studio_v1.topic[0].text.length === 200000, 'S2-14 SW 通用 sanitize 封长');
ok(!('xam_pro_quota_v1' in patch), 'S2-14 SW 服务端键仍剥离');

console.log(`l8_seg2_state_authority: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
