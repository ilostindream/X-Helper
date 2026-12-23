'use strict';
/* 第三轮深挖 D 路：竞态时序 + 存储配额压力回归。
 * 场景：切号在途串账、快速重复点击、SW 休眠唤醒状态恢复、多标签页
 * 同键交错丢更新、大键逼近 10MB 配额（无 unlimitedStorage 口径）时
 * 降级诚实（报错/淘汰旧缓存/不静默丢 Pro 与许可）、解读历史 2MB
 * 预算与配额减半压力实测。修复：深度解读跨页签 Web Locks + 非配额
 * 失败不减半 + saved:false 明示；粉丝洞察 busy 按账号/加载失败解闩/
 * 存盘锁+新鲜度+配额淘汰其它账号+失败明示；追踪 background 同键
 * 串行 + active 标记写失败不拖垮请求；单字段设置保存失败明示。 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
let pass = 0, fail = 0;
function t(name, fn) {
  try { fn(); pass++; console.log('  ✓ ' + name); }
  catch (e) { fail++; console.log('  ✗ ' + name + ' → ' + (e && e.message)); }
}
async function ta(name, fn) {
  try { await fn(); pass++; console.log('  ✓ ' + name); }
  catch (e) { fail++; console.log('  ✗ ' + name + ' → ' + (e && e.message)); }
}
const delay = (ms) => new Promise((r) => setTimeout(r, ms));

/* 共享 Web Locks 模拟：同源多页签互斥（队列串行） */
{
  const queues = new Map();
  Object.defineProperty(globalThis, 'navigator', {
    configurable: true,
    value: { locks: { request(name, fn) {
      const prev = queues.get(name) || Promise.resolve();
      const run = prev.then(fn, fn);
      queues.set(name, run.then(() => {}, () => {}));
      return run;
    } } },
  });
}

const deep = require(path.join(ROOT, 'src/pro/post-deep-read/index.js'));
globalThis.XAM.proUi = { badge: '<sup>Pro</sup>' };
globalThis.XAM.view = { esc: (s) => String(s ?? '') };
const post = { id: '1234567890', authorHandle: 'alice', authorName: 'Alice', avatar: '', text: '先说结论：工具越强，判断越贵。' };
const good = JSON.stringify({
  insight: '判断力稀缺', postSummary: '摘要', sourceQuote: '工具越强，判断越贵',
  branches: ['opening', 'structure', 'discussion', 'writingAngle'].map((k) => ({ key: k, points: ['甲', '乙'] })),
  analysis: [[{ text: '分析。', sourceId: post.id }]],
});
const KEY = 'xam_deep_read_v1:me';

/* 共享异步 storage，模拟 chrome.storage.local 延迟 + 配额口径 */
function sharedStore(opts = {}) {
  const store = new Map(Object.entries(opts.seed || {}));
  const quota = opts.quotaBytes ?? Infinity;
  const bytesOf = (m) => [...m].reduce((n, [k, v]) => n + Buffer.byteLength(k + JSON.stringify(v)), 0);
  return { store, local: {
    get(keys, cb) { setTimeout(() => {
      const o = {}; for (const k of keys) if (store.has(k)) o[k] = structuredClone(store.get(k)); cb(o);
    }, opts.getMs ?? 5); },
    set(obj, cb) { setTimeout(() => {
      const trial = new Map(store);
      for (const [k, v] of Object.entries(obj)) trial.set(k, v);
      const failWith = (msg) => { globalThis.chrome = { runtime: { lastError: { message: msg } } }; cb(); delete globalThis.chrome; };
      if (bytesOf(trial) > quota) return failWith('QUOTA_BYTES quota exceeded');
      if (opts.failOnce && !opts._failed) { opts._failed = true; return failWith(opts.failOnce); }
      for (const [k, v] of Object.entries(obj)) store.set(k, structuredClone(v));
      cb();
    }, opts.setMs ?? 10); },
  } };
}
function host(local, over = {}) {
  return {
    lang: () => 'zh', isDark: () => false, activeAccount: () => 'me',
    membership: { active: () => true, open: () => null }, local,
    extract: () => null,
    fetchPostComments: async (id) => ({ ok: true, tweets: [{ ...post, id, authorAvatar: '' }] }),
    generateAi: async () => ({ ok: true, text: good }), redraw: () => {}, ...over,
  };
}
function seedEntries(n, base = 5000) {
  return Array.from({ length: n }, (_, i) => {
    const p = { ...post, id: String(4000000000 + i) };
    return deep.validEntry({ lang: 'zh', savedAt: base + i, post: { ...p, kind: 'post' },
      result: deep.parseAnalysis(good, p, [p]) });
  }).filter(Boolean);
}

(async () => {
  console.log('第三轮竞态时序 + 存储配额压力');

  await ta('跨标签页并发解读不同帖不丢更新（Web Locks 锁内重读合并）', async () => {
    const sh = sharedStore();
    const tabA = deep.create(host(sh.local));
    const tabB = deep.create(host(sh.local));
    const [a, b] = await Promise.all([
      tabA.assistant('open', '1111111111', () => true),
      tabB.assistant('open', '2222222222', () => true)]);
    assert.ok(a.ok && b.ok && a.saved && b.saved);
    assert.deepStrictEqual(
      sh.store.get(KEY).entries.map((e) => e.post.id).sort(), ['1111111111', '2222222222']);
  });

  await ta('非配额瞬时写失败不减半毁历史（原样重试无损恢复）', async () => {
    const sh = sharedStore({ seed: { [KEY]: { entries: seedEntries(12) } }, failOnce: 'IO error transient' });
    const tool = deep.create(host(sh.local));
    const r = await tool.assistant('open', post.id, () => true);
    assert.strictEqual(r.saved, true);
    assert.strictEqual(sh.store.get(KEY).entries.length, 13);
  });

  await ta('配额压满（10MB 口径被大键占满）解读照常展示但 saved:false 明示', async () => {
    const sh = sharedStore({
      seed: { xam_huge_v1: 'x'.repeat(10 * 1024 * 1024 - 500) },
      quotaBytes: 10 * 1024 * 1024 });
    const tool = deep.create(host(sh.local));
    const r = await tool.assistant('open', post.id, () => true);
    assert.ok(r.ok && r.entry);
    assert.strictEqual(r.saved, false);
    assert.ok(!sh.store.has(KEY));
    assert.ok(read('src/pro/post-deep-read/index.js').includes('response.saved === false'),
      '弹窗明示未保存');
  });

  await ta('2MB 预算 + 配额减半压力：淘汰最旧、保新条目、落盘不超配额', async () => {
    const bigText = '长'.repeat(4000);
    const bigJson = JSON.stringify({
      insight: '洞'.repeat(160), postSummary: '摘'.repeat(320), sourceQuote: '长'.repeat(80),
      branches: ['opening', 'structure', 'discussion', 'writingAngle']
        .map((k) => ({ key: k, points: Array(4).fill('点'.repeat(200)) })),
      analysis: Array.from({ length: 4 }, () =>
        Array.from({ length: 6 }, () => ({ text: '析'.repeat(800), sourceId: '' }))) });
    const olds = Array.from({ length: 60 }, (_, i) => {
      const p = { ...post, id: String(3000000000 + i), text: bigText };
      return deep.validEntry({ lang: 'zh', savedAt: 1000 + i, post: { ...p, kind: 'post' },
        result: deep.parseAnalysis(bigJson, p, [p]) });
    }).filter(Boolean);
    const sh = sharedStore({ seed: { [KEY]: { entries: olds } }, quotaBytes: 1024 * 1024 });
    const tool = deep.create(host(sh.local));
    const r = await tool.assistant('open', post.id, () => true);
    const saved = sh.store.get(KEY).entries;
    assert.strictEqual(r.saved, true);
    assert.strictEqual(saved[0].post.id, post.id);
    assert.ok(Buffer.byteLength(JSON.stringify(saved)) <= 1024 * 1024);
    assert.ok(saved.length < 61);
  });

  await ta('切号在途生成不串账：结果落旧账号、新账号不展示', async () => {
    const sh = sharedStore();
    let acct = 'me';
    const tool = deep.create(host(sh.local, {
      activeAccount: () => acct,
      generateAi: async () => { await delay(30); return { ok: true, text: good }; } }));
    tool.scan();
    const p = tool.assistant('open', post.id, () => true);
    await delay(10); acct = 'other'; tool.scan();
    assert.strictEqual(await p, null);
    assert.strictEqual(sh.store.get(KEY).entries.length, 1);
    assert.ok(!sh.store.has('xam_deep_read_v1:other'));
  });

  await ta('快速重复点击同帖只发一次 AI（在途去重）', async () => {
    let calls = 0;
    const sh = sharedStore();
    const tool = deep.create(host(sh.local, {
      generateAi: async () => { calls++; await delay(20); return { ok: true, text: good }; } }));
    const rs = await Promise.all([1, 2, 3].map(() => tool.assistant('open', post.id, () => true)));
    assert.strictEqual(calls, 1);
    assert.ok(rs.every((r) => r.ok));
  });

  /* ---- 追踪 background：同键串行 + 标记配额降级 ---- */
  const loadTracking = () => {
    const sb = { console, TextEncoder, crypto: require('crypto').webcrypto, module: { exports: {} } };
    sb.globalThis = sb;
    sb.XAM = { License: { isPro: () => true } };
    vm.createContext(sb);
    vm.runInContext(read('src/pro/post-tracking/background.js'), sb);
    return sb.module.exports.request;
  };
  const sender = { id: 'ext', frameId: 0, tab: { id: 1 }, url: 'https://x.com/home' };
  const trackMsg = (action) => ({ owner: 'stone', email: '', lang: 'zh', input: { action, id: '1' } });

  await ta('追踪并发 save/stop 响应乱序不让 active 标记停在旧值', async () => {
    const store = { xam_active_account_v1: 'stone', xam_settings_v1: {} };
    const browser = { runtime: { id: 'ext' }, storage: { local: {
      get: async (keys) => Object.fromEntries(keys.filter((k) => k in store).map((k) => [k, store[k]])),
      set: async (obj) => Object.assign(store, obj),
      remove: async (k) => { delete store[k]; } } } };
    const api = async (url, o) => {
      await delay(o.body.action === 'save' ? 40 : 5);
      return { ok: true, active: o.body.action === 'save', row: { id: '1', revision: 1 } };
    };
    const req = loadTracking();
    await Promise.all([req(trackMsg('save'), sender, browser, api),
      (async () => { await delay(10); return req(trackMsg('stop'), sender, browser, api); })()]);
    const flagKey = Object.keys(store).find((k) => k.startsWith('xam_post_tracking:'));
    assert.strictEqual(store[flagKey], false);
  });

  await ta('追踪 active 标记写配额失败不拖垮已成功的服务端请求', async () => {
    const store = { xam_active_account_v1: 'stone', xam_settings_v1: {} };
    const browser = { runtime: { id: 'ext' }, storage: { local: {
      get: async (keys) => Object.fromEntries(keys.filter((k) => k in store).map((k) => [k, store[k]])),
      set: async () => { throw new Error('QUOTA_BYTES quota exceeded'); },
      remove: async () => {} } } };
    const r = await loadTracking()(trackMsg('list'), sender, browser,
      async () => ({ ok: true, active: true, rows: [] }));
    assert.strictEqual(r.ok, true);
  });

  /* ---- 设置双页签交错 + 配额报错口径（通知开关同路） ---- */
  await ta('双标签页并发 patch 不同字段不丢更新（含通知显示方式开关）', async () => {
    const store = {};
    const mkTab = () => {
      const sb = { console, setTimeout, clearTimeout, navigator: { language: 'zh' } };
      sb.window = sb; sb.globalThis = sb;
      sb.chrome = { runtime: {}, storage: { local: {
        get(keys, cb) { setTimeout(() => {
          const o = {}; for (const k of keys) if (k in store) o[k] = structuredClone(store[k]); cb(o);
        }, 5); },
        set(obj, cb) { setTimeout(() => {
          for (const [k, v] of Object.entries(obj)) store[k] = structuredClone(v); if (cb) cb();
        }, 8); },
      }, onChanged: { addListener() {} } } };
      vm.createContext(sb);
      vm.runInContext(read('src/settings.js'), sb);
      return sb.window.XAM.settings;
    };
    const save = (api, patch) => new Promise((res) => api.saveSettings(patch, (now, err) => res(err)));
    const [ea, eb] = await Promise.all([
      save(mkTab(), { notificationPeopleStyle: 'native' }),
      save(mkTab(), { showHeat: false })]);
    await delay(250); // 延迟对账窗
    assert.strictEqual(ea, null); assert.strictEqual(eb, null);
    assert.strictEqual(store.xam_settings_v1.notificationPeopleStyle, 'native');
    assert.strictEqual(store.xam_settings_v1.showHeat, false);
  });

  t('单字段设置保存失败明示（不静默装存下）', () => {
    const wb = read('src/workbench.js');
    assert.ok(wb.includes("if (err) showFlash(t('保存失败，请重试'))"));
  });

  /* ---- 粉丝洞察时序/配额（workbench 宿主接线源码锁定） ---- */
  t('粉丝选题 busy 按账号记、切号回调重绘清 busy 不卡死', () => {
    const wb = read('src/workbench.js');
    assert.ok(wb.includes('fanTopicsBusyOwners'));
    assert.ok(wb.includes('topicsBusy: fanTopicsBusyOwners.has(owner)'));
    assert.ok(wb.includes('busy: fanBusy && fanBusyOwner === owner'));
    assert.ok(wb.includes("if (fanOwner() !== owner) { render(); return; }"));
  });
  t('粉丝缓存加载读失败解闩重试，不把失败当空缓存闩死', () => {
    const wb = read('src/workbench.js');
    const ensure = wb.slice(wb.indexOf('function fanEnsureLoaded'), wb.indexOf('let fanSaveChain'));
    assert.ok(ensure.includes('chrome.runtime.lastError'));
    assert.ok(ensure.includes("fanLoadedFor = ''"));
  });
  t('粉丝存盘跨页签锁+新鲜度取新+读失败不整包覆盖+配额淘汰其它账号+失败明示', () => {
    const wb = read('src/workbench.js');
    const save = wb.slice(wb.indexOf('function fanSave'), wb.indexOf('async function fanSync'));
    assert.ok(save.includes("locks.request('xam-fan-insights'"));
    assert.ok(save.includes('(stored.updatedAt || 0) > (entry.updatedAt || 0)'));
    assert.ok(save.includes('读失败不整包覆盖其它账号'));
    assert.ok(save.includes('byAccount: { [owner]: final }'));
    assert.ok(!save.includes('void (chrome.runtime && chrome.runtime.lastError); resolve();'));
    assert.ok(wb.includes('const saved = await fanSave(owner, entry);'));
    assert.ok(wb.includes('保存失败，请检查剩余空间或移除旧草稿'));
  });

  /* ---- SW 休眠唤醒状态恢复 ---- */
  await ta('许可 SW 唤醒重读存储恢复状态，读失败保留现状态不伪装无许可', async () => {
    const loadLic = (storageLocal) => {
      const sb = { console, setTimeout, clearTimeout, TextDecoder, crypto: require('crypto').webcrypto };
      sb.window = sb; sb.globalThis = sb;
      sb.chrome = { runtime: {}, storage: { local: storageLocal, onChanged: { addListener() {} } } };
      vm.createContext(sb);
      vm.runInContext(read('src/license-core.js'), sb);
      return sb.window.XAM.License;
    };
    // 存储里有钥（签名不符测试公钥 → invalid）：证明唤醒后确实重读而非停在 none
    const withKey = loadLic({
      get(keys, cb) { cb({ xam_license_v1: { key: 'XH1.eyJ2IjoxLCJwbGFuIjoicHJvIiwia2luZCI6ImFubnVhbCIsImlhdCI6MSwiZXhwIjo5OTk5OTk5OTk5OTk5fQ.AAAA' } }); },
      set(obj, cb) { cb(); }, remove(keys, cb) { cb(); } });
    await withKey.ready();
    assert.strictEqual(withKey.state().status, 'invalid');
    // 空存储唤醒 → none
    const empty = loadLic({
      get(keys, cb) { cb({}); }, set(obj, cb) { cb(); }, remove(keys, cb) { cb(); } });
    await empty.ready();
    assert.strictEqual(empty.state().status, 'none');
    assert.strictEqual(empty.isPro(), false);
  });
  t('许可保存配额失败诚实回报 persisted:false 且调用方明示（不静默丢 Pro）', () => {
    assert.ok(read('src/license-core.js').includes("persisted: false, reason: 'storage'"));
    assert.ok(read('src/options.js').includes("r.reason === 'storage'"));
    assert.ok(read('src/workbench.js').includes('persisted === false'));
  });
  t('追踪账本/解读历史/通知开关均为存储-backed，SW 唤醒不依赖内存态', () => {
    // 追踪 automatic 闸读存储 active 标记；解读历史按账号键读存储；
    // 通知开关在 settings 存储包；pending 账本重启对账标 interrupted
    assert.ok(read('src/pro/post-tracking/background.js').includes("local.get(['xam_active_account_v1'"));
    assert.ok(read('src/pro/post-deep-read/index.js').includes("STORE_PREFIX = 'xam_deep_read_v1:'"));
    assert.ok(read('src/settings.js').includes("notificationPeopleStyle: 'cards'"));
    assert.ok(read('src/background.js').includes('ledgerReconcile'));
    assert.ok(read('src/background.js').includes('interrupted: service worker restarted'));
  });

  console.log(`\n结果: ${pass} 通过, ${fail} 失败`);
  process.exit(fail ? 1 : 0);
})();
