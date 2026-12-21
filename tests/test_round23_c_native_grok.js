'use strict';
/* 第二十三轮 C 区：nativeGrokTab 文本私密对话通道接线
 * （商店版 0.1.26 src/background.js:42-228 + content/grok-image.js 文本分支；
 * 生图分支不移植——Grok 生图待 Stone 拍板） */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8');
const bg = read('background.js');
const content = read('content.js');
let n = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); n++; };

/* ---- 静态：接线点与禁区 ---- */
ok(bg.includes("msg.type === 'xam_grok_text'"), 'background 收 xam_grok_text');
ok(bg.includes("msg.type === 'xam_grok_cancel'"), 'background 收 xam_grok_cancel');
ok(bg.includes("'https://x.com/i/grok#xam-text-'"), '专用页签 hash xam 前缀');
ok(content.includes("msg.type === 'xam:text-ready'") && content.includes("msg.type === 'xam:text-start'"),
  '页签侧握手/启动');
ok(content.includes("type: 'xam:text-confirm'"), '页签侧发送前 confirm');
ok(content.includes('if (installGrokTextTab(detectGrokTabHandle)) return;'), '专用页签早退不跑面板');
for (const bad of ["type === 'xguru:grok-image'", "type: 'xguru:image-reveal'",
  'function readPicture', 'function waitForPicture', 'nativeImageTab']) {
  ok(!bg.includes(bad) && !content.includes(bad), '生图分支未移植: ' + bad);
}
ok(read('bridge.js').includes('sender.id !== chrome.runtime.id'), 'bridge sender 门');
ok(read('update-peek.js').includes('合成点击不触发更新动作'), 'update-peek isTrusted');

/* ---- background 行为：抽本体 + 假 tabs ---- */
const bgBody = bg.slice(bg.indexOf('function isXDomainUrl'), bg.indexOf('async function handleUpdateAvailable')) + bg.slice(bg.indexOf('let nativeJobActive'), bg.indexOf('/* Pending ledger'));
const makeBg = () => new Function(bgBody + '; return { nativeGrokTextTab, cancelNativeGrokJob };')();
const SRC = { id: 1, windowId: 7, active: true, url: 'https://x.com/home', incognito: false };
const CONV = 'https://x.com/i/grok?conversation=123e4567-e89b-12d3-a456-426614174000';

function fakeTabs(opts = {}) {
  const st = {
    created: [], removed: [], sent: [], activated: null, confirmListener: null,
    target: { id: 2, windowId: 7, active: false, url: opts.targetUrl, pendingUrl: undefined },
    source: { ...SRC },
  };
  const tabs = {
    create: async (o) => { st.created.push(o); st.target.url = opts.targetUrl === undefined ? undefined : o.url; return { id: 2, windowId: 7 }; },
    get: async (id) => (id === 1 ? { ...st.source } : { ...st.target }),
    remove: async (id) => { st.removed.push(id); },
    sendMessage: async (id, msg) => {
      st.sent.push(msg);
      if (msg.type === 'xam:text-ready') return opts.ready === undefined ? { ready: true } : opts.ready;
      if (msg.type === 'xam:text-start') {
        if (opts.onStart) return opts.onStart(st, msg);
        return opts.result || { ok: true, text: '草稿文本', completedUrl: CONV };
      }
      return null;
    },
    onActivated: {
      addListener: (fn) => { st.activated = fn; },
      removeListener: () => { st.activated = null; },
    },
  };
  const runtime = {
    id: 'ext-id',
    onMessage: {
      addListener: (fn) => { st.confirmListener = fn; },
      removeListener: () => { st.confirmListener = null; },
    },
  };
  return { tabs, runtime, st };
}
const job = () => ({ account: 'Stone', prompt: '写一条', deadline: Date.now() + 90000 });

(async () => {
  // 1 成功：文本回传、账号小写、deadline 收紧、页签关闭
  {
    const { tabs, runtime, st } = fakeTabs();
    const r = await makeBg().nativeGrokTextTab(job(), tabs, SRC, runtime);
    ok(r.ok && r.text === '草稿文本', '成功回文本');
    ok(st.created[0].active === false && st.created[0].windowId === 7, '后台页签同窗开');
    ok(/^https:\/\/x\.com\/i\/grok#xam-text-[a-f0-9-]{36}$/.test(st.created[0].url), 'launch url 形状');
    const start = st.sent.find((m) => m.type === 'xam:text-start');
    ok(start.account === 'stone' && start.deadline <= Date.now() + 90000 - 2000, '账号小写+pageDeadline 收紧');
    ok(st.removed.length === 1 && st.removed[0] === 2, '完成后关专用页签');
    ok(st.activated === null && st.confirmListener === null, '监听器摘除');
  }
  // 2 并发：第二单 grok_busy，不开新页签
  {
    let release;
    const { tabs, runtime, st } = fakeTabs({
      onStart: () => new Promise((res) => { release = () => res({ ok: true, text: 'x', completedUrl: CONV }); }),
    });
    const api = makeBg();
    const p1 = api.nativeGrokTextTab(job(), tabs, SRC, runtime);
    await new Promise((r) => setTimeout(r, 20));
    const r2 = await api.nativeGrokTextTab(job(), tabs, SRC, runtime);
    ok(!r2.ok && r2.reason === 'grok_busy', '并发 grok_busy');
    ok(st.created.length === 1, '忙时不开新页签');
    release();
    ok((await p1).ok, '首单正常完成');
  }
  // 3 入参闸：坏账号/超长 prompt/过期 deadline/隐身 → 不开页签不假成功
  for (const [j, src] of [
    [{ account: 'bad-name!', prompt: 'x', deadline: Date.now() + 90000 }, SRC],
    [{ account: 'stone', prompt: 'x'.repeat(100001), deadline: Date.now() + 90000 }, SRC],
    [{ account: 'stone', prompt: 'x', deadline: Date.now() - 1 }, SRC],
    [job(), { ...SRC, incognito: true }],
  ]) {
    const { tabs, runtime, st } = fakeTabs();
    const r = await makeBg().nativeGrokTextTab(j, tabs, src, runtime);
    ok(!r.ok && st.created.length === 0, '入参闸拦截: ' + JSON.stringify(r));
  }
  // 4 用户切入专用页签：结果作废且不自动关页签
  {
    const { tabs, runtime, st } = fakeTabs({
      onStart: (s) => { s.activated({ tabId: 2, windowId: 7 }); s.target.active = true;
        return { ok: true, text: 'x', completedUrl: CONV }; },
    });
    const r = await makeBg().nativeGrokTextTab(job(), tabs, SRC, runtime);
    ok(!r.ok, 'touched 后不回文本');
    ok(st.removed.length === 0, 'touched 页签不自动关');
  }
  // 5 页签侧失败透传 reason/stage/step（配额/私密开关等分类不吞）
  {
    const { tabs, runtime } = fakeTabs({
      result: { ok: false, reason: 'rate_limit', stage: 'prepare', step: 'private_toggle' },
    });
    const r = await makeBg().nativeGrokTextTab(job(), tabs, SRC, runtime);
    ok(!r.ok && r.reason === 'rate_limit' && r.stage === 'prepare' && r.step === 'private_toggle',
      '失败分类透传');
  }
  // 6 取消：同源取消→abort+关页签；异源取消不动
  {
    let release;
    const { tabs, runtime, st } = fakeTabs({
      onStart: () => new Promise((res) => { release = () => res({ ok: true, text: 'x' }); }),
    });
    const api = makeBg();
    const p = api.nativeGrokTextTab(job(), tabs, SRC, runtime);
    await new Promise((r) => setTimeout(r, 20));
    ok((await api.cancelNativeGrokJob(999)).cancelled === false, '异源取消无效');
    const c = api.cancelNativeGrokJob(1);
    const r = await p;
    ok(!r.ok && r.reason === 'abort' && r.cancelled === true, '取消回 abort');
    ok((await c).cancelled === true, '取消确认');
    ok(st.removed.length === 1, '取消后关未触碰页签');
    release();
  }
  // 7 URL 可见时严核：页签被导航走 → 不关
  {
    const { tabs, runtime, st } = fakeTabs({
      targetUrl: 'visible',
      onStart: (s) => { s.target.url = 'https://x.com/explore';
        return { ok: true, text: 'x', completedUrl: CONV }; },
    });
    const r = await makeBg().nativeGrokTextTab(job(), tabs, SRC, runtime);
    ok(r.ok && st.removed.length === 0, 'URL 已变不自动关（原版严核）');
  }
  // 8 text-confirm：未触碰回 true；伪造 sender 不回
  {
    let confirmReply;
    const { tabs, runtime, st } = fakeTabs({
      onStart: (s, msg) => new Promise((res) => {
        const sender = { id: 'ext-id', frameId: 0, tab: { id: 2 } };
        s.confirmListener({ type: 'xam:text-confirm', url: msg.url }, sender, (v) => { confirmReply = v; });
        setTimeout(() => res({ ok: true, text: 'x', completedUrl: CONV }), 10);
      }),
    });
    const r = await makeBg().nativeGrokTextTab(job(), tabs, SRC, runtime);
    ok(r.ok && confirmReply === true, 'confirm 未触碰放行');
    ok(st.confirmListener === null, 'confirm 监听器已摘');
  }
  // 9 握手 ack 非 ready → prepare 失败、关页签
  {
    const { tabs, runtime, st } = fakeTabs({ ready: { ready: false } });
    const r = await makeBg().nativeGrokTextTab(job(), tabs, SRC, runtime);
    ok(!r.ok && r.reason === 'unavailable' && r.stage === 'prepare', '握手失败分类');
    ok(st.removed.length === 1, '握手失败关页签');
  }

  /* ---- content 页签侧纯函数 ---- */
  const body = content.slice(content.indexOf('  function quotaNotice'),
    content.indexOf('  function installGrokTextTab'));
  const helpers = new Function(body +
    '; return { quotaNotice, trackGrokRoute, isIncompleteStructuredDraft, privateState };')();
  ok(helpers.quotaNotice('You have reached your weekly limit'), '配额文案 EN');
  ok(helpers.quotaNotice('额度不足，请稍后再试'), '配额文案 ZH');
  ok(!helpers.quotaNotice('这是一条普通回答'), '普通文本不误报配额');
  const route = helpers.trackGrokRoute('https://x.com/i/grok#xam-text-abc');
  ok(route('https://x.com/i/grok#xam-text-abc', false), 'launch url 归属');
  ok(!route(CONV, false), '未发送不认 conversation url');
  ok(route(CONV, true), '发送后认 conversation url');
  ok(!route('https://x.com/home', true), '跳走不归属');
  ok(helpers.isIncompleteStructuredDraft('```js\ncode'), '未闭合代码块判未完成');
  ok(!helpers.isIncompleteStructuredDraft('完整回答。'), '完整文本放行');
  ok(helpers.privateState(null) === null, '无开关状态未知 fail-closed');
  ok(helpers.privateState({ getAttribute: (k) => (k === 'aria-pressed' ? 'true' : null) }) === 'true',
    'aria-pressed 读私密态');

  console.log('round23-c-native-grok: ' + n + ' assertions passed');
})().catch((e) => { console.error(e); process.exit(1); });
