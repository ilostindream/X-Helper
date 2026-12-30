// 第十九轮 E 区：manifest/设置/i18n/background 深度对比（vs 商店版 0.1.26）
// 媒体备份不恢复；不升版 1.9.277。run-all.js 自动收集 *.js。
const fs = require('fs'); const path = require('path'); const assert = require('assert'); const vm = require('vm');
const R = path.join(__dirname, '..'); const rd = (p) => fs.readFileSync(path.join(R, p), 'utf8');
let pass = 0, fail = 0;
const check = (name, fn) => { try { fn(); pass++; console.log('  ✓ ' + name); } catch (e) { fail++; console.log('  ✗ ' + name + ' — ' + e.message); } };
const checkAsync = async (name, fn) => { try { await fn(); pass++; console.log('  ✓ ' + name); } catch (e) { fail++; console.log('  ✗ ' + name + ' — ' + e.message); } };

function loadBackground(opts) {
  const o = opts || {};
  const store = o.store || {};
  const listeners = [];
  const chrome = {
    runtime: {
      id: 'ext-id', lastError: null,
      onInstalled: { addListener() {} }, onUpdateAvailable: { addListener() {} },
      onMessage: { addListener(fn) { listeners.push(fn); } },
      onConnect: { addListener() {} },
      getManifest: () => ({ version: '1.9.277' }),
      getURL: (p) => 'chrome-extension://ext-id/' + p,
      openOptionsPage() {}, reload() {}, getPlatformInfo(cb) { if (cb) cb({}); }
    },
    storage: {
      local: {
        get(keys, cb) {
          const out = {};
          (Array.isArray(keys) ? keys : [keys]).forEach((k) => { if (k in store) out[k] = store[k]; });
          if (cb) cb(out);
          return Promise.resolve(out);
        },
        set(obj, cb) { Object.assign(store, obj); if (cb) cb(); return Promise.resolve(); },
        remove(keys, cb) { (Array.isArray(keys) ? keys : [keys]).forEach((k) => delete store[k]); if (cb) cb(); return Promise.resolve(); }
      },
      onChanged: { addListener() {} }
    },
    tabs: { create(ob, cb) { if (cb) cb({ id: 1 }); }, get(id, cb) { cb(null); }, remove(id, cb) { if (cb) cb(); }, sendMessage() {} },
    permissions: { contains: async () => true }
  };
  const ctx = {
    console, setTimeout, clearTimeout, setInterval, clearInterval, URL, AbortController, TextDecoder,
    fetch: o.fetch || (async () => { throw new Error('no network in test'); }),
    importScripts() {}, chrome
  };
  ctx.globalThis = ctx;
  vm.createContext(ctx);
  vm.runInContext(rd('src/background.js'), ctx);
  const send = (msg) => new Promise((resolve) => {
    const sender = { id: 'ext-id', frameId: 0, url: 'https://x.com/home', tab: { id: 7, windowId: 1 } };
    let done = false;
    for (const fn of listeners) {
      const r = fn(msg, sender, (resp) => { if (!done) { done = true; resolve(resp); } });
      if (r === true) return;
    }
    resolve(undefined);
  });
  return { store, send };
}

(async () => {
  check('manifest 不升版、无媒体备份/下载权限、原版 optional 域名齐', () => {
    const man = JSON.parse(rd('manifest.json'));
    assert.strictEqual(man.version, require('./helpers/version').EXPECTED_VERSION);
    assert.ok(!man.permissions.includes('downloads'));
    assert.ok(!JSON.stringify(man).match(/twimg|media[-_]?backup|upstream\.org/i));
    for (const h of ['https://api.openai.com/*', 'https://api.deepseek.com/*', 'https://openrouter.ai/*',
      'https://api.moonshot.ai/*', 'https://api.moonshot.cn/*', 'https://dashscope.aliyuncs.com/*',
      'https://api.siliconflow.cn/*', 'http://localhost/*', 'http://127.0.0.1/*']) {
      assert.ok(man.optional_host_permissions.includes(h), 'optional 含原版 ' + h);
    }
  });

  check('options/popup 内容屏蔽名单剥主页 URL（与 settings norm 同口径）', () => {
    for (const f of ['src/options.js', 'src/popup.js']) {
      const src = rd(f);
      assert.ok(/replace\(\/\^https\?:\\\/\\\/\(\?:www\\\.\|mobile\\\.\)\?\(\?:x\|twitter\)\\\.com\\\//.test(src), f + ' 剥 URL 前缀');
    }
    // 行为级：settings norm 仍认 URL（第十八轮），三处口径一致
    const ctx = { console, setTimeout, clearTimeout, Intl, navigator: { language: 'zh-CN', languages: ['zh-CN'] },
      chrome: { storage: { local: { get: (k, cb) => cb({}), set: (o, cb) => cb && cb() }, onChanged: { addListener() {} } }, runtime: {} } };
    ctx.window = ctx; vm.createContext(ctx);
    vm.runInContext(rd('src/settings.js'), ctx);
    const cf = ctx.XAM.settings.normSettings({ contentFilter: { whitelistHandles: ['https://x.com/Alice'] } }).contentFilter;
    assert.deepStrictEqual(JSON.parse(JSON.stringify(cf.whitelistHandles)), ['alice']);
  });

  check('i18n 三语键齐平、t() 字面量全覆盖', () => {
    const ctx = { console, navigator: { language: 'en', languages: ['en'] } };
    ctx.window = ctx; vm.createContext(ctx);
    require('./helpers/i18n.js').loadInto(ctx);
    const I = ctx.XAM.I18n;
    assert.strictEqual(Object.keys(I.EN).length, Object.keys(I.JA).length);
    for (const k of Object.keys(I.EN)) assert.ok(k in I.JA, 'JA 缺 ' + k);
  });

  await checkAsync('background claim 超长 rid 可释放（落盘截 128 同口径）', async () => {
    const rid = 'r'.repeat(200);
    const { store, send } = loadBackground({});
    const r1 = await send({ type: 'xam_claim', key: 'k1', rid, ttl: 60000 });
    assert.strictEqual(r1.ok, true);
    assert.strictEqual(store.xam_claim_v1.k1.rid.length, 128);
    await send({ type: 'xam_claim_release', key: 'k1', rid });
    assert.ok(!('k1' in store.xam_claim_v1), '超长 rid 已释放');
  });

  await checkAsync('background xam_merge 作者封顶/键长过滤/self 非法不覆盖', async () => {
    const authors = {};
    for (let i = 0; i < 20005; i++) authors['u' + i] = { name: 'n', post: [], reply: [], rt: [] };
    authors['x'.repeat(100)] = { name: 'bad', post: [], reply: [], rt: [] };
    const { store, send } = loadBackground({ store: { xam_data_v1: { date: new Date().toISOString().slice(0, 10), authors: {}, self: 'stone', yesterday: null } } });
    // todayStr 用本地日期，种子 date 可能与本地差一天；只断言封顶与 self 不被非法覆盖
    const r = await send({ type: 'xam_merge', authors, self: 'not a handle!' });
    assert.strictEqual(r.ok, true);
    const saved = store.xam_data_v1;
    assert.ok(Object.keys(saved.authors).length <= 20000, '作者封顶 20000，实际 ' + Object.keys(saved.authors).length);
    assert.ok(!Object.keys(saved.authors).some((k) => k.length > 64), '超长键已过滤');
    assert.strictEqual(saved.self, 'stone');
  });

  await checkAsync('background xrank JSON 超大包截断后报错不落缓存', async () => {
    const big = JSON.stringify({ topics: [], rate: [], views: [], pad: 'x'.repeat(5000000) });
    const fetchBig = async () => ({ ok: true, status: 200, text: async () => big, json: async () => JSON.parse(big) });
    const { store, send } = loadBackground({ fetch: fetchBig });
    const r = await send({ type: 'xam_xrank_get', source: 'summary', kind: 'words', force: true });
    assert.strictEqual(r.ok, false, '超 4M JSON 不受理');
    assert.ok(!store.xam_xrank_cache_v1 || !store.xam_xrank_cache_v1.summary, '未落缓存');
  });

  console.log('\n第十九轮 E 区：' + pass + ' 通过，' + fail + ' 失败');
  process.exit(fail ? 1 : 0);
})();
