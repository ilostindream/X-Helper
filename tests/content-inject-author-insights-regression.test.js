'use strict';
/* 0.1.29 round9 B区锁定：notes LRU、author-about/relay-metrics 来源校验、
 * 入库通道 nonce、mood 双份现状（保留待拍板）。 */
const fs = require('fs'), path = require('path'), assert = require('assert'), vm = require('vm');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };
const content = read('src/content.js'), inject = read('src/inject.js');
ok(JSON.parse(read('manifest.json')).version === require('./helpers/version').EXPECTED_VERSION, '未升版');

(async () => {
  /* ---- 2) author-about/relay-metrics 来源校验 ---- */
  // inject 侧协议抽测
  {
    const a = inject.indexOf('let authorNonce');
    const b = inject.indexOf('/* v1.9.199', a);
    assert.ok(a >= 0 && b > a, 'extract author listener');
    const sent = []; let fetchCalls = 0; const listeners = [];
    const win = {
      addEventListener: (t, fn) => listeners.push(fn),
      postMessage: (d) => sent.push(d),
    };
    const ctx = {
      window: win, location: { origin: 'https://x.com' },
      readRelayMetricsByIds: () => ({ hasStore: true, tweets: [{ id: '1' }], authors: [] }),
      mutCookie: () => '', mutHeaders: () => ({}),
      origFetch: async () => { fetchCalls++; throw new Error('should not fetch'); },
      parseAboutAccountResponse: () => null,
      capturedAboutQueryId: '', XAM_DEFAULT_ABOUT_QUERY_ID: 'qid',
    };
    vm.runInNewContext(inject.slice(a, b), ctx);
    const fire = async (data, origin) => {
      for (const fn of listeners) await fn({ source: win, origin: origin || 'https://x.com', data });
    };
    await fire({ source: 'xam:relay-metrics-req', reqId: 'r1', ids: ['1'] });
    ok(sent.length === 0, '未 arm 的 relay 请求不执行');
    await fire({ source: 'xam:author-about-req', id: 'a1', handle: 'stone' });
    ok(sent.length === 0 && fetchCalls === 0, '未 arm 的 about 请求不执行不发请求');
    await fire({ source: 'xam:author-arm', nonce: 'sekret' }, 'https://evil.example');
    await fire({ source: 'xam:relay-metrics-req', reqId: 'r1', ids: ['1'], nonce: 'sekret' });
    ok(sent.length === 0, '异源 arm 不注册');
    await fire({ source: 'xam:author-arm', nonce: 'sekret' });
    await fire({ source: 'xam:author-arm', nonce: 'attacker' }); // first-arm-wins
    await fire({ source: 'xam:relay-metrics-req', reqId: 'r2', ids: ['1'], nonce: 'attacker' });
    ok(sent.length === 0, '错 nonce relay 请求不执行');
    await fire({ source: 'xam:relay-metrics-req', reqId: 'r3', ids: ['1'], nonce: 'sekret' });
    ok(sent.length === 1 && sent[0].source === 'xam:relay-metrics-res' && sent[0].nonce === 'sekret' && sent[0].reqId === 'r3',
      '正 nonce relay 响应盖章回传');
    await fire({ source: 'xam:author-about-req', id: 'a2', handle: 'Stone', nonce: 'sekret' });
    ok(sent.length === 2 && sent[1].source === 'xam:author-about-done' && sent[1].nonce === 'sekret' && sent[1].handle === 'stone',
      '正 nonce about 响应盖章（无会话 401 不发请求）');
    ok(fetchCalls === 0, 'about 无 ct0 不触网');
  }

  /* ---- 3) 入库通道 nonce：盖章 + arm 前队列 + 超时兜底 ---- */
  ok(content.includes("source: '__XAM_INGEST_ARM__', nonce: INGEST_NONCE"), 'content arm 入库通道');
  ok(content.includes('if (d.nonce !== INGEST_NONCE) return;'), 'content 入库只认盖章');
  ok(content.includes('d.items.slice(0, 2000)') && content.includes('d.users.slice(0, 2000)') && content.includes('d.rels.slice(0, 2000)'),
    '入库封顶保留');
  {
    const a = inject.indexOf('let ingestNonce');
    const b = inject.indexOf("post({ source: DIAG, type: 'boot' });", a);
    assert.ok(a >= 0 && b > a, 'extract ingest post/arm');
    const sent = []; const listeners = []; const timers = [];
    const win = {
      addEventListener: (t, fn) => listeners.push(fn),
      postMessage: (d) => sent.push(d),
    };
    const ctx = {
      window: win, location: { origin: 'https://x.com' }, SRC: '__XAM_TWEETS__', DIAG: '__XAM_DIAG__',
      setTimeout: (fn, ms) => { timers.push({ fn, ms }); return timers.length; },
      clearTimeout: () => {},
    };
    const post = vm.runInNewContext(inject.slice(a, b) + '\npost;', ctx);
    const fire = (data, origin) => {
      for (const fn of listeners) fn({ source: win, origin: origin || 'https://x.com', data });
    };
    post({ source: '__XAM_TWEETS__', items: [{ id: '1' }] }); // inject 先于 content：arm 未到
    post({ source: '__XAM_DIAG__', type: 'resp' });
    ok(sent.length === 0, 'round10: arm 前 SRC 与 DIAG 同入队等盖章');
    fire({ source: '__XAM_INGEST_ARM__', nonce: 'ing1' }, 'https://evil.example');
    ok(sent.length === 0, '异源 arm 不释放队列');
    fire({ source: '__XAM_INGEST_ARM__', nonce: 'ing1' });
    ok(sent.length === 2 && sent[0].nonce === 'ing1' && sent[0].items[0].id === '1' && sent[1].source === '__XAM_DIAG__' && sent[1].nonce === 'ing1', 'arm 到即盖章补发首批+DIAG');
    fire({ source: '__XAM_INGEST_ARM__', nonce: 'attacker' });
    post({ source: '__XAM_TWEETS__', users: [{ handle: 'x' }] });
    ok(sent.length === 3 && sent[2].nonce === 'ing1', 'first-arm-wins：后续盖首章');
  }
  {
    // arm 永不到（content 早退页）：3s 后无章放行给其他消费方，content 拒收
    const a = inject.indexOf('let ingestNonce');
    const b = inject.indexOf("post({ source: DIAG, type: 'boot' });", a);
    const sent = []; const timers = [];
    const win = { addEventListener: () => {}, postMessage: (d) => sent.push(d) };
    const ctx = {
      window: win, location: { origin: 'https://x.com' }, SRC: '__XAM_TWEETS__', DIAG: '__XAM_DIAG__',
      setTimeout: (fn, ms) => { timers.push({ fn, ms }); return 1; }, clearTimeout: () => {},
    };
    const post = vm.runInNewContext(inject.slice(a, b) + '\npost;', ctx);
    post({ source: '__XAM_TWEETS__', items: [{ id: '9' }] });
    ok(sent.length === 0 && timers.length === 1 && timers[0].ms === 3000, '无 arm 先排队等 3s');
    timers[0].fn();
    ok(sent.length === 1 && !sent[0].nonce, '超时无章放行（round10 起全消费方拒收无章）');
    post({ source: '__XAM_TWEETS__', items: [{ id: '10' }] });
    ok(sent.length === 2 && !sent[1].nonce, '超时后直发不再排队');
  }

  console.log('align-0129-round9b: ' + n + ' passed, 0 failed');
})().catch((e) => { console.error(e); process.exit(1); });
