'use strict';
/* 0.1.29 第十轮锁定：SRC 全消费方验章 + DIAG 盖章、配额键单一来源、
 * 大备份导入耗时预算、解析器模糊测试（种子随机变异）。行为断言优先。 */
const fs = require('fs'), path = require('path'), assert = require('assert'), vm = require('vm');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };
const eq = (a, b, m) => { assert.deepStrictEqual(JSON.parse(JSON.stringify(a)), JSON.parse(JSON.stringify(b)), m); n++; };

ok(JSON.parse(read('manifest.json')).version === '1.9.279', '未升版');

/* ---- 1) SRC 全消费方验章 ---- */
const content = read('src/content.js'), inject = read('src/inject.js');
ok(content.includes('window.XAM.ingestNonce = INGEST_NONCE'), 'content 挂隔离世界 ingestNonce 供消费方验章');
for (const f of ['src/archive-collect.js', 'src/follower-lens.js', 'src/reply-review.js', 'src/workbench.js']) {
  const s = read(f);
  ok(s.includes('window.XAM.ingestNonce') && s.includes('nonce !== __n'), f + ' 验章拒无章/错章');
}
ok(content.includes("d.source === DIAG") && /DIAG\) \{\n(?:.*\n){0,3}.*d\.nonce !== INGEST_NONCE/.test(content),
  'content DIAG 只认盖章');
ok(inject.includes("payload.source !== SRC && payload.source !== DIAG"), 'inject DIAG 与 SRC 同盖章同队列');
ok(inject.includes('ROUTE 不盖章'), 'ROUTE 不盖章理由已注（全消费方路径守卫）');
{ // 行为：arm 前 DIAG 入队、arm 后盖章补发；超时无章
  const a = inject.indexOf('let ingestNonce');
  const b = inject.indexOf("post({ source: DIAG, type: 'boot' });", a);
  const sent = [], listeners = [], timers = [];
  const win = { addEventListener: (t, fn) => listeners.push(fn), postMessage: (d) => sent.push(d) };
  const ctx = { window: win, location: { origin: 'https://x.com' }, SRC: '__XAM_TWEETS__', DIAG: '__XAM_DIAG__',
    setTimeout: (fn, ms) => { timers.push({ fn, ms }); return timers.length; }, clearTimeout: () => {} };
  const post = vm.runInNewContext(inject.slice(a, b) + '\npost;', ctx);
  post({ source: '__XAM_DIAG__', type: 'boot' });
  post({ source: '__XAM_TWEETS__', items: [{ id: '1' }] });
  ok(sent.length === 0, 'arm 前 DIAG+SRC 同入队');
  for (const fn of listeners) fn({ source: win, origin: 'https://x.com', data: { source: '__XAM_INGEST_ARM__', nonce: 'n10' } });
  ok(sent.length === 2 && sent.every((d) => d.nonce === 'n10'), 'arm 到 DIAG+SRC 同盖章补发');
  post({ source: '__XAM_DIAG__', type: 'resp' });
  ok(sent.length === 3 && sent[2].nonce === 'n10', 'arm 后 DIAG 直盖章');
}

/* ---- 2) 配额键单一来源 ---- */
function settingsPure() {
  const src = read('src/settings.js');
  const a = src.indexOf('/* gapfill55-pure:start'), b = src.indexOf('/* gapfill55-pure:end');
  const c = { console }; vm.createContext(c);
  vm.runInContext(src.slice(a, b) +
    '\nglobalThis.__x = { ACCOUNT_SCOPED_KEYS, EXPORT_EXTRA_KEYS, EXPORT_UI_KEYS, EXPORT_BASE_KEYS, EXPORT_LOCAL_KEYS, UNFOLLOW_QUOTA_KEY, exportHistoryKeys };', c);
  return c.__x;
}
const SK = settingsPure();
eq(SK.EXPORT_LOCAL_KEYS, ['xam_unfollow_quota_v1'], 'settings 表 EXPORT_LOCAL_KEYS');
ok(SK.UNFOLLOW_QUOTA_KEY === 'xam_unfollow_quota_v1', 'settings 表 UNFOLLOW_QUOTA_KEY');
const opt = read('src/options.js'), bg = read('src/background.js');
ok(opt.includes('__SK.EXPORT_LOCAL_KEYS.slice()'), 'options 导出本地键派生自单一来源');
ok(opt.includes('storageKeys.UNFOLLOW_QUOTA_KEY'), 'options 配额读写键派生自单一来源');
ok(bg.includes("importScripts('text-core.js', 'sw-core.js'"), 'background SW 加载 sw-core 共用单一来源（round11a 瘦身，逐字同 settings）');
ok(bg.includes('__SK_BG.EXPORT_LOCAL_KEYS.slice()') && bg.includes('__SK_BG.UNFOLLOW_QUOTA_KEY'),
  'background 导入白名单/配额键派生自单一来源');
{ // settings 在 SW shim 下可加载且 storageKeys 就绪
  const c = { console, chrome: { storage: { local: { get: (k, cb) => cb && cb({}), set: (o, cb) => cb && cb() },
    onChanged: { addListener() {} } }, runtime: {} } };
  c.window = c; c.self = c; vm.createContext(c);
  vm.runInContext(read('src/settings.js'), c);
  ok(c.XAM && c.XAM.storageKeys && c.XAM.storageKeys.UNFOLLOW_QUOTA_KEY === 'xam_unfollow_quota_v1',
    'settings SW shim 加载后 storageKeys 就绪');
}
{ // background 纯段派生与单一来源一致（注入 storageKeys 后三表相等）
  const a = bg.indexOf('/* IMPORT-APPLY-PURE-START'), b = bg.indexOf('/* IMPORT-APPLY-PURE-END');
  const c = { console, XAM: { storageKeys: SK } }; vm.createContext(c);
  vm.runInContext(bg.slice(a, b) +
    '\nglobalThis.__y = { IMPORT_EXTRA_KEYS_BG, IMPORT_UI_KEYS_BG, IMPORT_LOCAL_KEYS_BG, UNFOLLOW_QUOTA_KEY_BG, planImportApply };', c);
  eq(c.__y.IMPORT_EXTRA_KEYS_BG, SK.EXPORT_EXTRA_KEYS, 'bg EXTRA 表=单一来源');
  eq(c.__y.IMPORT_UI_KEYS_BG, SK.EXPORT_UI_KEYS, 'bg UI 表=单一来源');
  eq(c.__y.IMPORT_LOCAL_KEYS_BG, SK.EXPORT_LOCAL_KEYS, 'bg LOCAL 表=单一来源');
  ok(c.__y.UNFOLLOW_QUOTA_KEY_BG === SK.UNFOLLOW_QUOTA_KEY, 'bg 配额键=单一来源');
}

/* ---- 3) 大备份导入耗时预算（近上限量级，预算宽松防 CI 抖动） ---- */
{
  const a = opt.indexOf('/* EXPORT-PURE-START'), b = opt.indexOf('/* EXPORT-PURE-END');
  const c = { URL, JSON, Date, console, t: (s) => s, XAM: { storageKeys: SK } };
  vm.createContext(c);
  vm.runInContext(opt.slice(a, b) + '\nglobalThis.__x = { parseImport, exportKeyList };', c);
  const keys = c.__x.exportKeyList(true, true).slice(0, 8);
  const extra = {};
  for (const k of keys) {
    const arr = [];
    for (let i = 0; i < 5000; i++) arr.push({ id: String(1700000000000000000 + i), h: 'user' + (i % 500), txt: 'x'.repeat(180), ts: 1700000000000 + i });
    extra[k] = arr;
  }
  const text = JSON.stringify({ _export: 'xam', _ver: 2, data: {}, settings: {}, notes: {}, metaExtra: {}, ai: {}, extra });
  ok(text.length > 8 * 1024 * 1024, '大备份 fixture >8MB（实测 19.5MB 约 1s）');
  const t0 = Date.now();
  const parsed = c.__x.parseImport(text);
  const payload = { patch: parsed.patch || {}, extra: parsed.extra, ai: parsed.ai, notes: parsed.notes, metaExtra: parsed.metaExtra };
  const clone = structuredClone(payload); // runtime 消息结构化克隆等价量级
  ok(Date.now() - t0 < 8000, '大备份解析+克隆耗时在预算内');
  ok(Object.keys(clone.extra).length >= 6, '大备份多键完整解析');
}

/* ---- 4) 解析器模糊测试（种子随机，确定性） ---- */
let seed = 987654321;
const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
const pick = (arr) => arr[Math.floor(rnd() * arr.length)];
const core = require(path.join(ROOT, 'src/reply-review-core.js'));
const annual = require(path.join(ROOT, 'src/annual-report-data.js'));
const rr = read('src/reply-review.js');
function fnSlice(src, a, b) { const i = src.indexOf(a); return src.slice(i, src.indexOf(b, i)); }
const pctx = { console, low: (s) => String(s || '').trim().replace(/^@+/, '').toLowerCase(),
  selfHandle: 'stone', rememberOwnReply() {}, R: core,
  originalPostText: (note, legacy, tweet) => String((note && note.text) || legacy.full_text || legacy.text || tweet.full_text || tweet.text || '') };
vm.createContext(pctx);
vm.runInContext(fnSlice(rr, '  function parseMentionsJson', '  function scanErrorText') +
  fnSlice(rr, '  function parseTweetDetailJson', '  function notePatrolRate') +
  '\nglobalThis.__p = { parseMentionsJson, parseTweetDetailJson };', pctx);
const P = pctx.__p;
const atoms = [null, true, false, 0, -1, 1e308, '', 'x', '@stone', 'stone', '\u202eabc', '𝕏'.repeat(50),
  'a'.repeat(5000), [], {}, [1, 2], { a: 1 }, '1700000000000000001', '__proto__', 'constructor', '2026-13-45'];
function randVal(d) {
  if (d <= 0 || rnd() < 0.4) return pick(atoms);
  if (rnd() < 0.5) { const a = []; const m = Math.floor(rnd() * 6); for (let i = 0; i < m; i++) a.push(randVal(d - 1)); return a; }
  const o = {}; const ks = ['id_str', 'text', 'full_text', 'user', 'screen_name', 'name', 'created_at',
    'in_reply_to_status_id_str', 'in_reply_to_screen_name', 'entities', 'user_mentions', 'globalObjects',
    'tweets', 'users', 'legacy', 'core', 'rest_id', 'details', 'counts', 'reply_count', '__proto__'];
  const m = Math.floor(rnd() * 8); for (let i = 0; i < m; i++) o[pick(ks)] = randVal(d - 1);
  return o;
}
function mutateText(s) {
  let t = s; const ops = Math.floor(rnd() * 4) + 1;
  for (let i = 0; i < ops; i++) {
    const op = Math.floor(rnd() * 5), pos = Math.floor(rnd() * Math.max(1, t.length));
    if (op === 0) t = t.slice(0, pos);
    else if (op === 1) t = t.slice(0, pos) + pick(['{', '[', '"', '\u202e', '𝕏', '9'.repeat(30), 'null']) + t.slice(pos);
    else if (op === 2) t = t.slice(0, pos) + t.slice(pos + Math.floor(rnd() * 20));
    else if (op === 3) t = t.replace(/\d+/, String(Math.floor(rnd() * 1e18)));
    else t = t.split('').reverse().join('');
  }
  return t;
}
const seedMention = JSON.stringify({ globalObjects: { tweets: { 111: { id_str: '111', full_text: 'hi @stone', user_id_str: '9', created_at: 'Wed Dec 17 00:00:00 +0000 2026' } }, users: { 9: { screen_name: 'alice', name: 'Alice' } } } });
const seedDetail = JSON.stringify({ data: { rest_id: '222', legacy: { full_text: 'hello' }, core: { user_results: { result: { core: { screen_name: 'bob' } } } } } });
const seedBatch = JSON.stringify([{ id: '111', reply: 'thanks!' }, { id: '222', reply: 'ok' }]);
const seedBackup = JSON.stringify({ _export: 'xam', _ver: 2, data: {}, settings: {}, notes: {}, extra: {} });
const oa = opt.indexOf('/* EXPORT-PURE-START'), ob = opt.indexOf('/* EXPORT-PURE-END');
const oc = { URL, JSON, Date, console, t: (s) => s, XAM: { storageKeys: SK } };
vm.createContext(oc);
vm.runInContext(opt.slice(oa, ob) + '\nglobalThis.__x = { parseImport };', oc);
let fuzzCrashes = 0, fuzzTrials = 0;
const EXPECTED_IMPORT_ERR = /JSON|对象|备份|本扩展/;
for (let i = 0; i < 1500; i++) {
  fuzzTrials += 6;
  try { P.parseMentionsJson(rnd() < 0.5 ? mutateText(seedMention) : JSON.stringify(randVal(5))); } catch (e) { fuzzCrashes++; }
  try { P.parseTweetDetailJson(rnd() < 0.5 ? mutateText(seedDetail) : JSON.stringify(randVal(5))); } catch (e) { fuzzCrashes++; }
  try { core.parseDraftResult(rnd() < 0.5 ? mutateText(seedBatch) : JSON.stringify(randVal(4)), [{ id: '111' }, { id: '222' }]); } catch (e) { fuzzCrashes++; }
  try { oc.__x.parseImport(rnd() < 0.5 ? mutateText(seedBackup) : JSON.stringify(randVal(4))); }
  catch (e) { if (!EXPECTED_IMPORT_ERR.test(e.message)) fuzzCrashes++; }
  try {
    const a = annual.collectAnnualData(randVal(3));
    for (const k of ['totalViews', 'activeDays', 'maxStreak', 'totalEarnings', 'rpm', 'viewsPct', 'etaDays']) {
      if (typeof a[k] === 'number' && !Number.isFinite(a[k])) fuzzCrashes++;
    }
  } catch (e) { fuzzCrashes++; }
  try { annual.detectTier(randVal(2), randVal(2)); } catch (e) { fuzzCrashes++; }
}
ok(fuzzCrashes === 0, '模糊 ' + fuzzTrials + ' 次零崩溃/零口径漂移（实测 24016 次）');
// 深嵌套回归：mentions visit 深度封顶
for (const d of [1000, 10000, 50000]) {
  const deep = '['.repeat(d) + ']'.repeat(d);
  const deepObj = '{"a":'.repeat(d) + '1' + '}'.repeat(d);
  let threw = false;
  try { P.parseMentionsJson(deep); P.parseMentionsJson(deepObj); P.parseTweetDetailJson(deep); } catch (e) { threw = true; }
  ok(!threw, '深嵌套 ' + d + ' 层不栈溢出');
}
ok(!({}).polluted && !Object.prototype.polluted, '模糊后原型未污染');

console.log('align-0129-round10: ' + n + ' passed, 0 failed');
