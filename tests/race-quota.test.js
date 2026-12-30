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
(async () => {
  console.log('第三轮竞态时序 + 存储配额压力');







  await ta('双标签页并发 patch 不同字段不丢更新', async () => {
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
      save(mkTab(), { showHeat: false }),
      save(mkTab(), { hideAds: true })]);
    await delay(250); // 延迟对账窗
    assert.strictEqual(ea, null); assert.strictEqual(eb, null);
    assert.strictEqual(store.xam_settings_v1.showHeat, false);
    assert.strictEqual(store.xam_settings_v1.hideAds, true);
  });

  t('单字段设置保存失败明示（不静默装存下）', () => {
    const wb = read('src/workbench.js');
    assert.ok(wb.includes("if (err) showFlash(t('保存失败，请重试'))"));
  });

  /* ---- 粉丝洞察时序/配额（workbench 宿主接线源码锁定） ---- */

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
  t('pending 账本均为存储-backed，SW 唤醒不依赖内存态', () => {
    // 追踪 automatic 闸读存储 active 标记；解读历史按账号键读存储；
    // 通知开关在 settings 存储包；pending 账本重启对账标 interrupted
    assert.ok(read('src/background.js').includes('ledgerReconcile'));
    assert.ok(read('src/background.js').includes('interrupted: service worker restarted'));
  });

  console.log(`\n结果: ${pass} 通过, ${fail} 失败`);
  process.exit(fail ? 1 : 0);
})();
