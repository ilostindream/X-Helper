'use strict';
/* 0.1.29 round9 B区锁定：notes LRU、author-about/relay-metrics 来源校验、
 * 入库通道 nonce、mood 双份现状（保留待拍板）。 */
const fs = require('fs'), path = require('path'), assert = require('assert'), vm = require('vm');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };
const content = read('src/content.js'), inject = read('src/inject.js');
ok(JSON.parse(read('manifest.json')).version === '1.9.279', '未升版');

/* ---- 1) notes LRU：读/写都刷新，淘汰最久未用 ---- */
(async () => {
  // 抽真实函数体跑（persistNotes/getNote/setNoteLocal），上限压到 3 验淘汰序
  const src = read('src/author-insights.js');
  const grab = (from, to) => {
    const a = src.indexOf(from), b = src.indexOf(to, a);
    assert.ok(a >= 0 && b > a, 'extract ' + from);
    return src.slice(a, b);
  };
  const code = [
    'const NOTES_MAX_ENTRIES = 3, NOTES_STORAGE_KEY = "xamAuthorNotes";',
    'const notesMem = new Map();',
    grab('async function persistNotes', '\n    function getAbout'),
    grab('function getNote', '\n    function setNoteLocal'),
    grab('function setNoteLocal', '\n    function svgIc'),
    '({ notesMem, getNote, setNoteLocal });',
  ].join('\n');
  const H = vm.runInNewContext(code);
  const saved = [];
  const local = { set: async (o) => { saved.push(o); } };
  await H.setNoteLocal('a', 'na', local);
  await H.setNoteLocal('b', 'nb', local);
  await H.setNoteLocal('c', 'nc', local);
  ok(H.getNote('a') === 'na', 'getNote 返回文本');
  await H.setNoteLocal('d', 'nd', local); // 超上限：读过的 a 已刷新，应淘汰最久未用的 b
  ok([...H.notesMem.keys()].join(',') === 'c,a,d', '读刷新 LRU：淘汰 b 不淘汰 a');
  await H.setNoteLocal('c', 'nc2', local); // 写刷新 c
  await H.setNoteLocal('e', 'ne', local);
  ok([...H.notesMem.keys()].join(',') === 'd,c,e', '写刷新 LRU：淘汰 a');
  ok(H.getNote('missing') === '' && [...H.notesMem.keys()].join(',') === 'd,c,e', '读未命中不扰序');
  ok(Object.keys(saved[saved.length - 1].xamAuthorNotes).join(',') === 'd,c,e', '落盘序即 LRU 序');

  // 载入：按 updatedAt 升序入 Map 且超上限淘汰最旧（真实模块）
  const ins = require(path.join(ROOT, 'src/author-insights.js'));
  const inst = ins.create();
  const raw = {};
  for (let i = 0; i < 501; i++) raw['u' + i] = { text: 't' + i, updatedAt: 1000 + i };
  await inst.ensureLoaded({ get: async () => ({ xamAuthorNotes: raw }) });
  ok(inst.getNote('u0') === '', '载入超 500 淘汰 updatedAt 最旧');
  ok(inst.getNote('u500') === 't500' && inst.getNote('u1') === 't1', '载入保留较新 500 条');

  /* ---- 2) author-about/relay-metrics 来源校验 ---- */
  // content 侧接线锁
  ok(content.includes("source: 'xam:author-arm', nonce: AUTHOR_NONCE"), 'content arm 作者通道');
  ok(content.includes("source: 'xam:author-about-req', id, handle: h, nonce: AUTHOR_NONCE"), 'about 请求带 nonce');
  ok(content.includes("ev.data.nonce !== AUTHOR_NONCE || ev.data.handle !== h"), 'about 响应验 nonce+handle');
  ok(content.includes("source: 'xam:relay-metrics-req', reqId, ids: clean, nonce: AUTHOR_NONCE"), 'relay 请求带 nonce');
  ok(content.includes("const reqId = 'relay-' + sessionNonce()") && !content.includes('++relayReqSeq'), 'relay reqId 随机不可预测');
  ok(content.includes("ev.data.nonce !== AUTHOR_NONCE) return;"), 'relay 响应验 nonce');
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

  /* ---- 4) mood 双份现状锁（保留待拍板，不擅自单份化） ---- */
  const SP = require(path.join(ROOT, 'src/share-poster.js'));
  const ids = Object.keys(SP.MOOD_ICONS).sort();
  ok(ids.join(',') === 'flex,humble,hype,milestone,mindblown,omg,shock,speechless', 'share-poster 内嵌 8 张 mood');
  for (const id of ['humble', 'flex', 'shock', 'milestone', 'hype']) {
    const file = fs.readFileSync(path.join(ROOT, 'icons/mood-' + id + '.png'));
    const embedded = Buffer.from(SP.MOOD_ICONS[id].split(',')[1], 'base64');
    ok(file.equals(embedded), 'mood-' + id + ' 文件与内嵌逐字节相同');
  }
  for (const id of ['omg', 'mindblown', 'speechless']) {
    ok(!fs.existsSync(path.join(ROOT, 'icons/mood-' + id + '.png')), 'mood-' + id + ' 只有内嵌无文件');
  }
  const war = JSON.parse(read('manifest.json')).web_accessible_resources
    .flatMap((e) => e.resources).filter((r) => r.includes('mood-')).sort();
  ok(war.join(',') === 'icons/mood-flex.png,icons/mood-humble.png,icons/mood-hype.png,icons/mood-milestone.png,icons/mood-shock.png',
    'WAR mood 暴露面维持 5 张未扩未撤');
  ok(read('src/annual-report-modal.js').includes('getStoreAssetUrl(`icons/mood-${iconId}.png`, opts)'),
    '年度 modal 经 WAR 取 mood 文件');
  ok(read('src/share-poster.js').includes('round9 B区核查保留双份待拍板'), '双份保留理由已注文件头');

  console.log('align-0129-round9b: ' + n + ' passed, 0 failed');
})().catch((e) => { console.error(e); process.exit(1); });
