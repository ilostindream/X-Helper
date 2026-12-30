'use strict';
/* 2026-12-26 Stone 截图：账号底细四格全 —。根因 X 轮换 AboutAccountQuery
 * 编号、内置旧编号 404。锁：现行编号为默认、旧编号留候选、404 自动换
 * 下一个、成功缓存编号、429 不继续烧、解析认 snake/camel 两形。 */
const fs = require('fs'), path = require('path'), assert = require('assert'), vm = require('vm');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };
const inject = read('src/inject.js');
ok(JSON.parse(read('manifest.json')).version === require('./helpers/version').EXPECTED_VERSION, '未升版');
ok(inject.includes("XAM_DEFAULT_ABOUT_QUERY_ID = 'XRqGa7EeokUU5kppkh13EA'"), '现行编号为默认');
ok(inject.includes("XAM_ABOUT_FALLBACK_QUERY_IDS = ['DKYmDejxjofl1MTJnJgFfQ']"), '旧编号留候选尾巴');

const fixture = JSON.stringify({ data: { user_result_by_screen_name: { result: {
  core: { screen_name: 'lostindream', created_at_ms: 1234567890000 },
  about_profile: { account_based_in: 'China', location_accurate: true, source: 'China App Store',
    username_changes: { count: 2, last_changed_at_msec: 1700000000000 } },
  verification_info: { reason: { verified_since_msec: 1650000000000 } },
} } } });

(async () => {
  const a = inject.indexOf('let authorNonce');
  const b = inject.indexOf('/* v1.9.199', a);
  assert.ok(a >= 0 && b > a, 'extract author listener');
  // 真解析函数一并抽出跑
  const pa = inject.indexOf('function parseAboutAccountResponse');
  const pb = inject.indexOf('\n  function isStaleXWebTemplate', pa);
  assert.ok(pa >= 0 && pb > pa, 'extract parser');

  const run = async (fetchImpl, store) => {
    const sent = [], listeners = [], urls = [];
    const win = { addEventListener: (t, fn) => listeners.push(fn), postMessage: (d) => sent.push(d) };
    const ctx = {
      window: win, location: { origin: 'https://x.com' },
      readRelayMetricsByIds: () => ({ hasStore: false, tweets: [], authors: [] }),
      mutCookie: () => 'ct0v', mutHeaders: () => ({}),
      mutPerfTpls: () => ({}), mutQidOfTpl: () => '',
      localStorage: { getItem: (k) => store[k] || null, setItem: (k, v) => { store[k] = v; }, removeItem: (k) => { delete store[k]; } },
      origFetch: async (url) => { urls.push(url); return fetchImpl(url); },
      capturedAboutQueryId: 'StaleCapturedQid1',
      XAM_DEFAULT_ABOUT_QUERY_ID: 'XRqGa7EeokUU5kppkh13EA',
      XAM_ABOUT_FALLBACK_QUERY_IDS: ['DKYmDejxjofl1MTJnJgFfQ'],
      setTimeout, clearTimeout, AbortController, URL, XAM_AUTHOR_MIN_CREATED_MS: Date.UTC(2006, 0, 1),
    };
    vm.runInNewContext(inject.slice(pa, pb) + '\n' + inject.slice(a, b), ctx);
    const fire = async (data) => { for (const fn of listeners) await fn({ source: win, origin: 'https://x.com', data }); };
    await fire({ source: 'xam:author-arm', nonce: 'sekret' });
    await fire({ source: 'xam:author-about-req', id: 'a1', handle: 'lostindream', nonce: 'sekret' });
    return { sent, urls };
  };
  const resp = (status, text) => ({ ok: status === 200, status, headers: { get: () => null }, text: async () => text || '' });

  // 捕获的旧编号 404 → 自动换现行编号成功，四格数据齐
  const store1 = {};
  const r1 = await run(async (url) => url.includes('StaleCapturedQid1') ? resp(404) : resp(200, fixture), store1);
  ok(r1.urls.length === 2 && r1.urls[1].startsWith('https://x.com/i/api/graphql/XRqGa7EeokUU5kppkh13EA/AboutAccountQuery?variables='),
    '404 后换现行编号走 x.com/i/api');
  const done1 = r1.sent.find((d) => d.source === 'xam:author-about-done');
  ok(done1 && done1.ok && done1.about.accountBasedIn === 'China' && done1.about.usernameChangesCount === 2 &&
     done1.about.source === 'China App Store' && done1.about.verifiedSinceMs === 1650000000000, '四格真实数据解析齐');
  ok(store1.xam_about_qid === 'XRqGa7EeokUU5kppkh13EA', '成功编号入缓存');

  // 429 立即停，不换编号继续烧限额
  const r2 = await run(async () => resp(429), {});
  ok(r2.urls.length === 1, '429 只发一次');
  const done2 = r2.sent.find((d) => d.source === 'xam:author-about-done');
  ok(done2 && !done2.ok && done2.rateLimited === true, '429 如实回报限流');

  // camelCase 形响应也能解析
  const camel = JSON.stringify({ data: { user_result_by_screen_name: { result: {
    core: { screenName: 'foo' },
    aboutProfile: { accountBasedIn: 'Japan', locationAccurate: false, source: 'Japan App Store',
      usernameChanges: { count: 0 } },
  } } } });
  const r3 = await run(async (url) => url.includes('StaleCapturedQid1') ? resp(400) : resp(200, camel), {});
  const done3 = r3.sent.find((d) => d.source === 'xam:author-about-done');
  ok(done3 && done3.ok && done3.about.accountBasedIn === 'Japan' && done3.about.usernameChangesCount === 0,
    '400 换编号 + camelCase 解析');

  console.log('about_qid_rotation: ' + n + ' assertions ok');
})().catch((e) => { console.error(e); process.exit(1); });
