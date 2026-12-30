// 第十八轮 E 区：manifest/设置/i18n/background 深度排查
// （vs 商店版 0.1.26；媒体备份不恢复，服务端/Grok 生图/post-markdown 不做，品牌 X助手，不升版）
// run-all.js 自动收集 *.js，本文件即登记入口。
const fs = require('fs'); const path = require('path'); const assert = require('assert'); const vm = require('vm');
const R = path.join(__dirname, '..'); const rd = (p) => fs.readFileSync(path.join(R, p), 'utf8');
let pass = 0, fail = 0;
const check = (name, fn) => { try { fn(); pass++; console.log('  ✓ ' + name); } catch (e) { fail++; console.log('  ✗ ' + name + ' — ' + e.message); } };
const checkAsync = async (name, fn) => { try { await fn(); pass++; console.log('  ✓ ' + name); } catch (e) { fail++; console.log('  ✗ ' + name + ' — ' + e.message); } };

function loadBackground(opts) {
  const o = opts || {};
  const store = o.store || {};
  const listeners = [];
  const removedTabs = [];
  const tabsById = o.tabsById || {};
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
    tabs: {
      create(ob, cb) { if (cb) cb({ id: 1 }); },
      get(id, cb) { const t = tabsById[id]; chrome.runtime.lastError = t ? null : { message: 'no tab' }; cb(t); chrome.runtime.lastError = null; },
      remove(id, cb) { removedTabs.push(id); if (cb) cb(); },
      sendMessage() {}
    },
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
  return { store, send, removedTabs };
}

(async () => {
  check('manifest 不升版、引用文件齐、无媒体备份/原版域名残留', () => {
    const man = JSON.parse(rd('manifest.json'));
    assert.strictEqual(man.version, require('./helpers/version').EXPECTED_VERSION);
    assert.ok(!JSON.stringify(man).match(/twimg|media[-_]?backup|upstream\.org/i));
    const refs = new Set();
    const collect = (x) => {
      if (typeof x === 'string') { if (/\.(js|css|html|png|svg|webp|jpg)$/.test(x)) refs.add(x); }
      else if (Array.isArray(x)) x.forEach(collect);
      else if (x && typeof x === 'object') Object.values(x).forEach(collect);
    };
    collect(man);
    for (const r of refs) assert.ok((r.includes('*') ? fs.readdirSync(path.join(R, path.dirname(r))).length > 0 : fs.existsSync(path.join(R, r))), 'manifest 引用存在: ' + r);
    for (const h of ['https://api.openai.com/*', 'https://api.deepseek.com/*', 'https://openrouter.ai/*',
      'https://api.moonshot.ai/*', 'https://api.moonshot.cn/*', 'https://dashscope.aliyuncs.com/*',
      'https://api.siliconflow.cn/*', 'http://localhost/*', 'http://127.0.0.1/*']) {
      assert.ok(man.optional_host_permissions.includes(h), 'optional 含原版 ' + h);
    }
  });

  check('内容屏蔽下拉维持第九轮定案（无 bio/low 死选项），rankLimit 预选=默认 8', () => {
    // bio 在 DOM 通道回落正文会误导、low 任何强度都不生效（content.js
    // cfFieldText/CF_SEVERITY），下拉不加此二项；导入规则仍可带 bio/low 并被渲染
    for (const [f, ids] of [['src/options.html', ['cfRuleField', 'cfRuleSeverity']], ['src/popup.html', ['qCfField', 'qCfSev']]]) {
      const h = rd(f);
      for (const id of ids) {
        const m = h.match(new RegExp('<select id="' + id + '"[^>]*>([\\s\\S]*?)</select>'));
        assert.ok(m, f + ' ' + id + ' 存在');
        assert.ok(!m[1].includes('value="bio"') && !m[1].includes('value="low"'), f + ' ' + id + ' 无 bio/low 死选项');
      }
    }
    assert.ok(rd('src/options.html').includes('<option value="8" selected>8 条</option>'), 'rankLimit 预选 8=DEFAULTS');
    assert.ok(rd('src/settings.js').includes("rankLimit: 8"));
  });

  check('settings 内容屏蔽名单归一：URL 剥 handle、非法词条丢弃、去重', () => {
    const ctx = { console, setTimeout, clearTimeout, Intl, navigator: { language: 'zh-CN', languages: ['zh-CN'] },
      chrome: { storage: { local: { get: (k, cb) => cb({}), set: (o, cb) => cb && cb() }, onChanged: { addListener() {} } }, runtime: {} } };
    ctx.window = ctx; vm.createContext(ctx);
    vm.runInContext(rd('src/settings.js'), ctx);
    const N = ctx.XAM.settings.normSettings;
    const cf = N({ contentFilter: {
      whitelistHandles: ['https://x.com/Alice', '@alice', 'bad handle!', 'bob@@', 'https://twitter.com/Carol/status/1'],
      blacklistHandles: ' @Dave, dave, 不合法, erin '
    } }).contentFilter;
    assert.deepStrictEqual(JSON.parse(JSON.stringify(cf.whitelistHandles)), ['alice', 'carol']); // 第28轮E：bob@@ 内部@整串丢弃，不洗成假 handle
    assert.deepStrictEqual(JSON.parse(JSON.stringify(cf.blacklistHandles)), ['dave', 'erin']);
  });

  check('i18n 空译文补齐 + applyDom 覆盖 data-notice-label/alt/root 自身', () => {
    const ctx = { console, navigator: { language: 'en', languages: ['en'] } };
    ctx.window = ctx; vm.createContext(ctx);
    require('./helpers/i18n.js').loadInto(ctx);
    const I = ctx.XAM.I18n;
    assert.strictEqual(I.translate('en', ' 条黑名单'), ' blacklisted');
    assert.strictEqual(I.translate('ja', ' 条黑名单'), '件のブラックリスト');
    assert.ok(I.translate('en', '后找不到可点的块').includes('no clickable block'));
    I.setLang('en');
    const attrs = { placeholder: '操作通知', 'data-notice-label': '操作通知', alt: '操作通知' };
    const root = {
      ownerDocument: { createTreeWalker: () => ({ nextNode: () => null }) },
      querySelectorAll: () => [],
      getAttribute: (k) => attrs[k] || null,
      setAttribute: (k, v) => { attrs[k] = v; }
    };
    I.applyDom(root);
    for (const k of Object.keys(attrs)) assert.notStrictEqual(attrs[k], '操作通知', k + ' 已译');
  });

  await checkAsync('background close_tab 只关 X 域名页签', async () => {
    const { send, removedTabs } = loadBackground({ tabsById: {
      11: { id: 11, url: 'https://x.com/alice/following' },
      12: { id: 12, url: 'https://example.com/page' },
      13: { id: 13, pendingUrl: 'https://twitter.com/home' }
    } });
    assert.strictEqual((await send({ type: 'xam_close_tab', tabId: 12 })).ok, false);
    assert.strictEqual((await send({ type: 'xam_close_tab', tabId: 99 })).ok, false);
    assert.strictEqual((await send({ type: 'xam_close_tab', tabId: 11 })).ok, true);
    assert.strictEqual((await send({ type: 'xam_close_tab', tabId: 13 })).ok, true);
    assert.deepStrictEqual(removedTabs, [11, 13]);
  });

  await checkAsync('background claim 条数封顶 500、release 清过期', async () => {
    const seed = {};
    const now = Date.now();
    for (let i = 0; i < 600; i++) seed['k' + i] = { rid: 'r' + i, until: now + 60000 + i };
    seed.expired = { rid: 'x', until: now - 1 };
    const { store, send } = loadBackground({ store: { xam_claim_v1: seed } });
    const r = await send({ type: 'xam_claim', key: 'new-key', rid: 'me', ttl: 60000 });
    assert.strictEqual(r.ok, true);
    assert.ok(Object.keys(store.xam_claim_v1).length <= 500, '封顶 500，实际 ' + Object.keys(store.xam_claim_v1).length);
    assert.ok(!('expired' in store.xam_claim_v1) && !('k0' in store.xam_claim_v1), '过期与最早到期先淘汰');
    assert.strictEqual(store.xam_claim_v1['new-key'].rid, 'me');
    store.xam_claim_v1.stale = { rid: 'y', until: Date.now() - 1 };
    await send({ type: 'xam_claim_release', key: 'new-key', rid: 'me' });
    assert.ok(!('new-key' in store.xam_claim_v1) && !('stale' in store.xam_claim_v1), 'release 释放并清过期');
  });

  await checkAsync('background ai_test base 超 500 不受理、不发请求', async () => {
    let fetched = 0;
    const { send } = loadBackground({ fetch: async () => { fetched++; throw new Error('should not fetch'); } });
    const r = await send({ type: 'xam_ai_test', base: 'https://' + 'a'.repeat(600) + '.com', key: 'k' });
    assert.strictEqual(r, undefined);
    assert.strictEqual(fetched, 0);
  });

  await checkAsync('background AI 错误带 stage/apiCode（对齐商店版 fail 形状）', async () => {
    const fetch401 = async () => ({
      ok: false, status: 401,
      headers: { get: () => 'application/json' },
      text: async () => JSON.stringify({ error: { code: 'invalid_api_key', message: 'bad key' } })
    });
    const { send } = loadBackground({
      store: { xam_ai_cfg_v1: { key: 'k', base: 'https://api.deepseek.com', model: 'm' },
               xam_settings_v1: { aiEngineMode: 'custom' } },
      fetch: fetch401
    });
    const r = await send({ type: 'xam_ai', payload: { user: 'hi', engine: 'custom' } });
    assert.strictEqual(r.ok, false);
    assert.strictEqual(r.status, 401);
    assert.strictEqual(r.stage, 'http');
    assert.strictEqual(r.apiCode, 'invalid_api_key');
  });

  console.log('\n第十八轮 E 区：' + pass + ' 通过，' + fail + ' 失败');
  process.exit(fail ? 1 : 0);
})();
