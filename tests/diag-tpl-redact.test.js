'use strict';
/* 第十八轮 C B组回归（Stone 已放行）：
 * 4) 诊断日志脱敏只按键名——值内嵌 sk-…/Bearer/长令牌/API key 形态
 *    在普通键名下原样进诊断包；现 scrubDiagString 值形态脱敏，
 *    嵌套对象/数组/URL query/事件名/导出报告存量条目同口径。
 * 5) 导出模板脱敏清单缺 csrf/ct0/auth_token/session 等且 depth>8
 *    原样返回——现键名归一包含匹配补齐，超深枝返回 null，
 *    options/background 两份同口径，正常模板往返不变。 */
const fs = require('fs'); const path = require('path'); const vm = require('vm'); const assert = require('assert');
const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };
const C = require('../src/workbench-core.js');

const FAKE_SK = 'sk-FAKEFAKEFAKE1234';
const FAKE_BEARER = 'FAKEbearerToken123456789';
const FAKE_HEX = 'a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6'; // 32 hex，ct0 形态

/* ---- 4a sanitizeDiagData：值内密钥 ---- */
{
  const out = C.sanitizeDiagData({
    note: 'upstream echoed key ' + FAKE_SK + ' retrying',
    nested: { deep: { msg: 'Authorization: Bearer ' + FAKE_BEARER } },
    list: [FAKE_SK, 'plain', { msg: 'token=FAKEquerytoken123' }, ['ct0=FAKEct0value123; auth_token=FAKEauthvalue456']],
    url: 'https://api.example.com/v1?token=FAKEq123456&count=3&api_key=FAKEk789012&ct0=FAKEc345678#frag',
    bare: 'session id ' + FAKE_HEX + ' seen',
    jsonish: '{"api_key":"FAKEjsonkey123456","count":2}',
    jwt: 'eyJFAKEheader123.FAKEpayload456.FAKEsignature789',
    userinfo: 'https://user:FAKEpass123@example.com/x',
  });
  const j = JSON.stringify(out);
  for (const bad of [FAKE_SK, FAKE_BEARER, 'FAKEquerytoken123', 'FAKEct0value123', 'FAKEauthvalue456',
    'FAKEq123456', 'FAKEk789012', 'FAKEc345678', FAKE_HEX, 'FAKEjsonkey123456',
    'FAKEpayload456', 'FAKEpass123']) ok(!j.includes(bad), 'sanitizeDiagData 值内密钥 scrub: ' + bad);
  ok(out.url.includes('count=3'), 'URL query 非敏感参数保留');
  ok(out.note.includes('retrying') && out.list[1] === 'plain', '值内 scrub 不误伤正文');
  ok(j.includes('[redacted]'), 'scrub 标记 [redacted]');
}
/* 正常诊断值不误伤 */
{
  const normal = { handle: 'lostindream', path: '/lostindream/followers', status: 'pending',
    count: 3, note: 'status code: 200 ok', word: 'internationalizationinternationalization' };
  assert.deepStrictEqual(C.sanitizeDiagData(normal), normal); n++;
}
/* 键名本身内嵌密钥 */
{
  const out = C.sanitizeDiagData({ [FAKE_SK]: 1, ok: 2 });
  ok(!JSON.stringify(out).includes(FAKE_SK) && out.ok === 2, '键名内嵌密钥 scrub');
}
/* 敏感键整键剔除仍在（含新补 ct0/session） */
{
  const out = C.sanitizeDiagData({ ct0: 'x', session_id: 'y', csrf: 'z', ok: 1 });
  assert.deepStrictEqual(out, { ok: 1 }); n++;
}

/* ---- 4b buildDiagnostic 同口径 ---- */
{
  const diag = C.buildDiagnostic({
    note: 'key ' + FAKE_SK,
    nested: { msg: 'Bearer ' + FAKE_BEARER },
    arr: ['https://x.example/?auth_token=FAKEarrtoken123&n=1'],
    csrf: 'FAKEcsrfvalue', session: 'FAKEsessionvalue', ok: 1,
  });
  const j = JSON.stringify(diag);
  for (const bad of [FAKE_SK, FAKE_BEARER, 'FAKEarrtoken123', 'FAKEcsrfvalue', 'FAKEsessionvalue'])
    ok(!j.includes(bad), 'buildDiagnostic scrub: ' + bad);
  ok(diag.ok === 1 && diag.arr.__array === 1, 'buildDiagnostic 结构保留');
}

/* ---- 4c appendDiagEntry：事件名 + 旧存量条目 ---- */
{
  const now = Date.now();
  const out = C.appendDiagEntry(
    [{ ts: now - 1000, level: 'info', event: 'old Bearer ' + FAKE_BEARER, data: { note: FAKE_SK } }],
    { ts: now, level: 'warn', event: 'fail token=FAKEeventtoken123', data: { url: 'https://e.example/?session=FAKEsess123456&n=2' } });
  const j = JSON.stringify(out);
  for (const bad of [FAKE_SK, FAKE_BEARER, 'FAKEeventtoken123', 'FAKEsess123456'])
    ok(!j.includes(bad), 'appendDiagEntry scrub: ' + bad);
  ok(out.length === 2 && out[1].data.url.includes('n=2'), 'appendDiagEntry 条目保留');
}

/* ---- 4d buildDiagnosticReport：存量 logs/reporting/deliveryFailures 导出再清洗 ---- */
{
  const now = Date.now();
  const r = C.buildDiagnosticReport({
    now, version: '1.9.100' /* 夹具样本版本，非当前版本绑定（S5-02） */, lang: 'zh', path: '/home?token=FAKEpathtoken123',
    ua: 'Mozilla/5.0', settings: { lang: 'zh', timezone: 'Asia/Shanghai' },
    account: { handle: 'lostindream' }, model: { status: 'pending', progress: [] },
    counts: { radar: 3, tab: 'hot' },
    logs: [{ ts: now, level: 'error', event: 'boom ' + FAKE_SK, data: { note: 'Bearer ' + FAKE_BEARER } },
           { junk: true }],
    reporting: { ok: true, note: 'ct0=FAKEreportct0123' },
    deliveryFailures: [{ error: 'key ' + FAKE_SK }, { i: 2 }],
  });
  const j = JSON.stringify(r);
  for (const bad of [FAKE_SK, FAKE_BEARER, 'FAKEpathtoken123', 'FAKEreportct0123'])
    ok(!j.includes(bad), 'buildDiagnosticReport scrub: ' + bad);
  ok(r.logs.length === 1 && r.logs[0].level === 'error', '报告 logs 合法条目保留、junk 剔除');
  ok(r.reporting.ok === true && r.deliveryFailures[1].i === 2, '报告 reporting/deliveryFailures 结构保留');
  assert.deepStrictEqual(r.counts, { radar: 3, tab: 'hot' }); n++;
  ok(r.settings.lang === 'zh' && r.accountSummary.handle === 'lostindream', '报告 settings/账号摘要保留');
}

/* ---- 5 模板脱敏：options 切片 ---- */
const opt = read('src/options.js');
function exportPure() {
  const a = opt.indexOf('/* EXPORT-PURE-START'), b = opt.indexOf('/* EXPORT-PURE-END');
  const c = { URL, JSON, Date, console, t: (s) => s };
  vm.createContext(c);
  vm.runInContext(opt.slice(a, b) +
    '\nglobalThis.__x = { buildExportPayload, parseImport, stripTplCreds };', c);
  return c.__x;
}
const EX = exportPure();
const credTpl = {
  overview: { url: 'https://x.com/i/api/graphql/Q/AccountOverviewDailyQuery', init: { method: 'GET', body: '{"variables":{"count":20}}' } },
  csrf: 'FAKEcsrf', 'x-csrf-token': 'FAKEcsrf2', ct0: 'FAKEct0', auth_token: 'FAKEauth',
  cookie: 'FAKEcookie', 'Set-Cookie': 'FAKEsetcookie', session: 'FAKEsession', session_id: 'FAKEsessionid',
  headers: { Authorization: 'Bearer FAKE' }, credentials: 'include', signal: {},
  auth: 'FAKEauthkey', bearer: 'FAKEbearerkey', header: 'FAKEheader',
  nested: { deep: { xsrf_token: 'FAKExsrf', api_key: 'FAKEapikey', ok: 1 } },
  list: [{ token: 'FAKEtoken', keep: 'yes' }],
};
{
  const out = EX.stripTplCreds(JSON.parse(JSON.stringify(credTpl)), 0);
  const j = JSON.stringify(out);
  for (const bad of ['FAKEcsrf', 'FAKEct0', 'FAKEauth', 'FAKEcookie', 'FAKEsetcookie', 'FAKEsession',
    'FAKExsrf', 'FAKEapikey', 'FAKEtoken', 'FAKEauthkey', 'FAKEbearerkey', 'FAKEheader', 'csrf', 'ct0', 'auth_token', 'session', 'headers'])
    ok(!j.includes(bad), 'stripTplCreds 剥凭据键: ' + bad);
  ok(out.overview.init.body === '{"variables":{"count":20}}' && out.nested.deep.ok === 1 &&
     out.list[0].keep === 'yes', 'stripTplCreds 合法字段保留');
}
/* 深嵌套：凭据埋在 depth>8 不原样返回，循环引用不爆栈 */
{
  let deep = { csrf: 'FAKEdeepcsrf', leaf: 'x' };
  for (let i = 0; i < 12; i++) deep = { a: deep };
  const out = EX.stripTplCreds(deep, 0);
  ok(!JSON.stringify(out).includes('FAKEdeepcsrf'), '深嵌套凭据不原样返回');
  ok(JSON.stringify(out).includes('null'), '超深枝以 null 截断');
  const cyc = { url: 'https://x.com/' }; cyc.self = cyc;
  ok(EX.stripTplCreds(cyc, 0).url === 'https://x.com/', '循环引用不爆栈');
  const deepArr = { list: [[[[[[[[[[{ ct0: 'FAKEarrct0' }]]]]]]]]]] };
  ok(!JSON.stringify(EX.stripTplCreds(deepArr, 0)).includes('FAKEarrct0'), '深嵌套数组凭据不漏');
}
/* 正常模板导出→导入往返不变 */
{
  const tpl = { overview: { url: 'https://x.com/i/api/graphql/Q/AccountOverviewDailyQuery',
      init: { method: 'POST', body: '{"variables":{"count":20,"cursor":"DAABCgABFAKEcursorvalue"}}' } },
    content: { url: 'https://x.com/i/api/graphql/Q/ContentPageQuery', init: { method: 'GET' } } };
  const hot = { op: 'HomeTimeline', tpl: { url: 'https://x.com/i/api/graphql/Q/HomeTimeline',
    init: { method: 'POST', body: '{"variables":{"count":20}}' } }, at: 123 };
  const payload = EX.buildExportPayload(
    { xam_meta_v1: { notes: {} }, xam_ai_cfg_v1: {}, xam_earn_tpl_v1: tpl, xam_hot_tpl_v1: hot },
    { includeKey: false, includeHistory: true, includeUi: false });
  ok(JSON.stringify(payload.extra.xam_earn_tpl_v1)===JSON.stringify(tpl),'earn 模板导出不变');
  ok(JSON.stringify(payload.extra.xam_hot_tpl_v1)===JSON.stringify(hot),'hot 模板导出不变');
  const rt = EX.parseImport(JSON.stringify(payload));
  ok(JSON.stringify(rt.extra.xam_earn_tpl_v1)===JSON.stringify(tpl),'earn 模板往返不变');
  ok(JSON.stringify(rt.extra.xam_hot_tpl_v1)===JSON.stringify(hot),'hot 模板往返不变');
  /* 带凭据模板导出即剥、导入不复活 */
  const dirty = EX.buildExportPayload(
    { xam_meta_v1: { notes: {} }, xam_ai_cfg_v1: {}, xam_earn_tpl_v1: credTpl },
    { includeKey: false, includeHistory: true, includeUi: false });
  const rt2 = EX.parseImport(JSON.stringify(dirty));
  ok(!JSON.stringify(rt2.extra.xam_earn_tpl_v1).includes('FAKE'), '带凭据模板往返不复活凭据');
}

/* ---- 5b background SW 层同口径 ---- */
const bg = read('src/background.js');
{
  const a = bg.indexOf('/* IMPORT-APPLY-PURE-START'), b = bg.indexOf('/* IMPORT-APPLY-PURE-END');
  const c = { console, Date, JSON }; vm.createContext(c);
  vm.runInContext(bg.slice(a, b) + '\nglobalThis.__x = { planImportApply, stripTplCredsBg };', c);
  const BG = c.__x;
  let deep = { auth_token: 'FAKEbgdeep' };
  for (let i = 0; i < 12; i++) deep = { a: deep };
  const patch = BG.planImportApply({}, { patch: {}, ai: {}, backupAccount: '', extra: {
    xam_earn_tpl_v1: credTpl, xam_hot_tpl_v1: deep,
    xam_acct_vault_v1: { stone: { xam_hot_tpl_v1: { ct0: 'FAKEvaultct0', op: 'HomeTimeline' } } },
  } }, ['xam_earn_tpl_v1', 'xam_hot_tpl_v1'], new Date().toDateString(), (v) => v);
  const j = JSON.stringify(patch);
  for (const bad of ['FAKEcsrf', 'FAKEct0', 'FAKEauth', 'FAKEsession', 'FAKEbgdeep', 'FAKEvaultct0'])
    ok(!j.includes(bad), 'bg 模板凭据不落盘: ' + bad);
  ok(patch.xam_earn_tpl_v1.overview.init.method === 'GET' &&
     patch.xam_acct_vault_v1.stone.xam_hot_tpl_v1.op === 'HomeTimeline', 'bg 合法模板字段保留');
}

console.log('r18c-b diag/tpl redact: ' + n + ' passed');
