// 第十七轮 E 区：manifest/设置/i18n/background 深度排查
// （vs 商店版 0.1.26；媒体备份不恢复，服务端/Grok 生图/post-markdown 不做，品牌 X助手，不升版）
// run_all.js 自动收集 test_*.js，本文件即登记入口。
const fs = require('fs'); const path = require('path'); const assert = require('assert'); const vm = require('vm');
const R = path.join(__dirname, '..'); const rd = (p) => fs.readFileSync(path.join(R, p), 'utf8');
let pass = 0, fail = 0;
const check = (name, fn) => { try { fn(); pass++; console.log('  ✓ ' + name); } catch (e) { fail++; console.log('  ✗ ' + name + ' — ' + e.message); } };
const eq = (a, b, msg) => assert.strictEqual(JSON.stringify(a), JSON.stringify(b), msg);
const checkAsync = async (name, fn) => { try { await fn(); pass++; console.log('  ✓ ' + name); } catch (e) { fail++; console.log('  ✗ ' + name + ' — ' + e.message); } };

function loadBackground() {
  const store = {};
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
    tabs: { create(o, cb) { if (cb) cb({ id: 1 }); }, remove(id, cb) { if (cb) cb(); }, sendMessage() {} },
    permissions: { contains: async () => true }
  };
  const ctx = {
    console, setTimeout, clearTimeout, setInterval, clearInterval, URL, AbortController,
    fetch: async () => { throw new Error('no network in test'); },
    importScripts() {}, chrome
  };
  ctx.globalThis = ctx;
  vm.createContext(ctx);
  vm.runInContext(rd('src/background.js'), ctx);
  const send = (msg, senderUrl) => new Promise((resolve) => {
    const sender = { id: 'ext-id', frameId: 0, url: senderUrl || 'https://x.com/home', tab: { id: 7, windowId: 1 } };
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
  check('manifest 不升版、权限口径不变、无媒体备份/原版域名残留', () => {
    const man = JSON.parse(rd('manifest.json'));
    assert.strictEqual(man.version, '1.9.283');
    assert.deepStrictEqual(man.permissions.slice().sort(), ['alarms', 'storage', 'unlimitedStorage']);
    assert.ok(!man.optional_permissions, '无 nativeMessaging（原版 local-ai 专用，不移植）');
    assert.ok(!JSON.stringify(man).match(/twimg|media[-_]?backup|xguru\.org/i));
    for (const f of ['src/background.js', 'src/options.html', 'src/popup.html', 'src/license-core.js']) {
      assert.ok(!/mediaBackup|媒体备份/.test(rd(f)), f + ' 无媒体备份文案');
    }
    // 原版 optional_host_permissions 九项全含
    for (const h of ['https://api.openai.com/*', 'https://api.deepseek.com/*', 'https://openrouter.ai/*',
      'https://api.moonshot.ai/*', 'https://api.moonshot.cn/*', 'https://dashscope.aliyuncs.com/*',
      'https://api.siliconflow.cn/*', 'http://localhost/*', 'http://127.0.0.1/*']) {
      assert.ok(man.optional_host_permissions.includes(h), 'optional 含原版 ' + h);
    }
  });

  await checkAsync('background meta 增量归一：heat 形状/rel 键白名单，脏条目不入盘', async () => {
    const { store, send } = loadBackground();
    const r = await send({
      type: 'xam_meta_merge',
      meta: {
        heat: {
          '123': { h: 'Alice', ts: 1700000000000, v: 5000, l: 10, evil: 'x'.repeat(5000) },
          'not-an-id': { h: 'bob', ts: 1700000000000, v: 1 },
          '456': { h: 'bob', ts: -1, v: 1 },
          '789': { h: 'bad handle!', ts: 1700000000000, v: -5, l: 'x' }
        },
        rel: {
          '@Carol': { f: true, fb: null, junk: 1 },
          'bad handle!': { f: true },
          dave: { __reset: 1 }
        }
      }
    });
    assert.strictEqual(r.ok, true);
    eq(store.xam_meta_v1.heat['123'], { h: 'alice', ts: 1700000000000, v: 5000, l: 10 });
    assert.ok(!('not-an-id' in store.xam_meta_v1.heat) && !('456' in store.xam_meta_v1.heat));
    eq(store.xam_meta_v1.heat['789'], { h: '', ts: 1700000000000 });
    eq(store.xam_rel_v1.carol, { f: true, fb: null });
    assert.ok(!('bad handle!' in store.xam_rel_v1));
    eq(store.xam_rel_v1.dave, { f: null, fb: null });
  });

  await checkAsync('background meta 替换只认 notes：任意字段不入 META、备注归一封长', async () => {
    const { store, send } = loadBackground();
    store.xam_meta_v1 = { heat: { '1': { h: 'a', ts: 1, v: 2 } }, notes: { old: { t: '旧', c: '#111111' } }, notesTomb: {} };
    const r = await send({
      type: 'xam_meta_replace',
      meta: {
        heat: { hacked: { ts: 9 } }, notesTomb: {}, evil: 'x'.repeat(10000),
        notes: {
          '@Alice': { t: '  ' + '长'.repeat(600) + '  ', c: 'red' },
          'bad handle!': { t: 'x' },
          bob: '字符串备注'
        }
      },
      reviveNotes: []
    }, 'chrome-extension://ext-id/src/options.html'); // 第28轮E：meta_replace 限设置页发送方
    assert.strictEqual(r.ok, true);
    assert.strictEqual(JSON.stringify(store.xam_meta_v1.heat), JSON.stringify({ '1': { h: 'a', ts: 1, v: 2 } }), 'heat 不被替换通道改写'); // 第十七轮 C：heat 经归一重建，跨 realm 用 JSON 比
    assert.ok(!('evil' in store.xam_meta_v1));
    assert.strictEqual(store.xam_meta_v1.notes.alice.t.length, 500);
    assert.strictEqual(store.xam_meta_v1.notes.alice.c, '#1d9bf0');
    eq(store.xam_meta_v1.notes.bob, { t: '字符串备注', c: '#1d9bf0' });
    assert.ok(!('bad handle!' in store.xam_meta_v1.notes) && !('old' in store.xam_meta_v1.notes));
    assert.ok(store.xam_meta_v1.notesTomb.old > 0, '删除落墓碑');
  });

  await checkAsync('background 归档归一：kind/txt/media/counts 封顶，转推与错位 id 不入盘', async () => {
    const { store, send } = loadBackground();
    const r = await send({
      type: 'xam_archive',
      posts: {
        '111': {
          id: '111', h: '@Alice', n: '爱丽丝', uid: '42', ts: 1700000000000, kind: 'post',
          txt: '文'.repeat(40000), lang: 'zh', sens: false,
          counts: { like: 5, view: -1, evil: 999 },
          media: Array.from({ length: 15 }, (_, i) => ({ t: 'photo', u: 'https://pbs.twimg.com/x' + i + '.jpg', thumb: 'http://insecure/x.jpg', alt: 'a'.repeat(300) })),
          junk: 'x'.repeat(5000)
        },
        '222': { id: '222', h: 'alice', ts: 1700000000000, kind: 'rt', txt: '转推' },
        '333': { id: '999', h: 'alice', ts: 1700000000000, kind: 'post', txt: '错位' }
      }
    });
    assert.strictEqual(r.ok, true);
    const p = store.xam_post_archive_v1['111'];
    assert.strictEqual(p.h, 'alice');
    assert.strictEqual(p.txt.length, 30000);
    assert.strictEqual(p.media.length, 10);
    assert.strictEqual(p.media[0].thumb, '', 'http 媒体 URL 不入盘');
    assert.strictEqual(p.media[0].alt.length, 160);
    eq(p.counts, { like: 5 });
    assert.ok(!('junk' in p));
    assert.ok(!('222' in store.xam_post_archive_v1) && !('333' in store.xam_post_archive_v1));
  });

  check('options 数值校验：bindNum 钳 min/max 并回填生效值、arcH 同口径归一、自定义天数封顶', () => {
    const oj = rd('src/options.js'), oh = rd('src/options.html'), ph = rd('src/popup.html');
    assert.ok(oj.includes("if (!raw || !isFinite(Number(raw)))"), 'bindNum 空值守卫保留');
    assert.ok(oj.includes('if (e.target.min !== \'\' && isFinite(mn)) n = Math.max(mn, n);'), 'bindNum 钳下限');
    assert.ok(oj.includes('if (!err && now && now[key] != null) e.target.value = now[key];'), 'bindNum 回填生效值');
    assert.ok(oj.includes("replace(/^https?:\\/\\/(?:www\\.|mobile\\.)?(?:x|twitter)\\.com\\//i, '')"), 'arcH 剥主页 URL');
    assert.ok(oj.includes('period = Math.min(3650, n)'), 'mutCustomDays 封顶');
    assert.ok(oj.includes('Math.max(0,v)'), 'earn 负数钳 0');
    // select 预选与 settings DEFAULTS 一致（flMaxTags 3 / cfLevel standard / panelPos tr）
    for (const frag of ['<option value="3" selected>3 个（默认）</option>', '<option value="standard" selected>标准</option>',
      '<option value="tr" selected>右上</option>']) {
      assert.ok(oh.includes(frag), 'selected 默认: ' + frag);
    }
    // maxlength 与保存/解析封顶对齐
    for (const frag of ['id="licKey" rows="3" maxlength="4096"', 'id="brgCode" maxlength="128"',
      'id="earnHistory" rows="4" maxlength="20000"', 'id="rvInput" rows="6" maxlength="20000"',
      'id="cfWlHandles" maxlength="10000"', 'id="noteHandle" maxlength="200"']) {
      assert.ok(oh.includes(frag), 'options maxlength: ' + frag);
    }
    assert.ok(ph.includes('id="qCfWl" maxlength="10000"') && ph.includes('id="qCfBl" maxlength="10000"'));
  });

  check('i18n 三语：定价句含收益 Pro 项、权限说明齐、limitNote 入词典、EN/JA 键集一致', () => {
    const s = require('./helpers/i18n.js').virtualSource(), oh = rd('src/options.html');
    const pair = /"((?:[^"\\]|\\.)*)"\s*:\s*"((?:[^"\\]|\\.)*)"/g;
    const parse = (x) => { const d = {}; for (const m of x.matchAll(pair)) d[JSON.parse('"' + m[1] + '"')] = JSON.parse('"' + m[2] + '"'); return d; };
    const en = parse(s.slice(s.indexOf('var EN'), s.indexOf('var JA')));
    const ja = parse(s.slice(s.indexOf('var JA'), s.indexOf('function resolveLang')));
    assert.deepStrictEqual(Object.keys(en).filter((k) => !(k in ja)), []);
    assert.deepStrictEqual(Object.keys(ja).filter((k) => !(k in en)), []);
    const pricing = Object.keys(en).find((k) => k.startsWith('定价：月付'));
    assert.ok(pricing.includes('收益 RPM 校准与预估') && pricing.includes('Top 帖洞察'), '定价句含收益 Pro 项');
    assert.ok(oh.includes(pricing), 'options 定价句与词典键一致');
    assert.ok(en[pricing].includes('Top-post insights') && ja[pricing].includes('トップ投稿インサイト'));
    for (const k of ['unlimitedStorage：归档与历史数据较多时不被浏览器默认配额截断（仍只存本机）。',
      'alarms：每 6 小时向 xhelper.pages.dev/version.json 只读 GET 最新版本号（不带 Cookie、不含账号与本机数据，未配对网站联动也会发）。',
      'raw.githubusercontent.com / xbangdan.com：拉取 X 榜单公开数据（可在设置关闭）。',
      'xhelper.pages.dev：网站联动、版本检查与 Pro 云端功能；配对/同步数据只有你点配对/同步时才发送，版本检查为上行 alarms 的只读 GET；主动使用 Pro 云端功能时，许可密钥会作为鉴权（Authorization）发往该域名（服务端未上线时请求失败降级）。',
      '检测不限次，结果每类显示计数 + 前 10 条；Pro 全量列表 + 筛选/星标',
      '10 个/天；Pro 不限量', '自查免费；结果同步随「网站联动同步」属 Pro']) {
      assert.ok(en[k] && ja[k], 'EN/JA 齐: ' + k.slice(0, 30));
      assert.ok(oh.includes(k) || rd('src/monetization-config.js').includes(k), '文案出处存在: ' + k.slice(0, 30));
    }
    for (const loc of ['zh_CN', 'en', 'ja']) {
      const d = JSON.parse(rd('_locales/' + loc + '/messages.json'));
      assert.deepStrictEqual(Object.keys(d).sort(), ['actionTitle', 'appDesc', 'appName', 'appShortName'], loc);
      assert.ok(d.appDesc.message.length <= 132, loc + ' appDesc ≤132');
      assert.ok(!/蓝V大神|XGuru/.test(JSON.stringify(d)), loc + ' 无原版品牌');
    }
  });

  check('license/monetization：exp 校验、33 项层级与 Pro id 镜像一致、价格口径一致', () => {
    const LIC = require(path.join(R, 'src/license-core.js'));
    const MON = require(path.join(R, 'src/monetization-config.js'));
    const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
    const key = (payload) => 'XH1.' + b64(payload) + '.AAAA';
    const base = { v: 1, plan: 'pro', kind: 'monthly', iat: 1700000000000, exp: 1702592000000, id: 'x1' };
    assert.ok(LIC.parseLicenseKey(key(base)), '合法 payload 可解析');
    assert.strictEqual(LIC.parseLicenseKey(key(Object.assign({}, base, { exp: base.iat }))), null, 'exp<=iat 拒绝');
    assert.strictEqual(LIC.parseLicenseKey(key(Object.assign({}, base, { exp: '9999' }))), null, 'exp 非数字拒绝');
    assert.strictEqual(MON.FEATURES.length, 33);
    assert.deepStrictEqual(
      MON.FEATURES.filter((f) => f.tier === 'pro').map((f) => f.id).sort(),
      LIC.PRO_FEATURES.slice().sort());
    for (const f of ['src/options.html', 'src/license-core.js']) {
      assert.ok(rd(f).includes('¥18') && rd(f).includes('¥45') && rd(f).includes('¥128'), f + ' 价格口径');
    }
    assert.ok(rd('src/license-core.js').includes('最低支持 112'), 'license 注释与 manifest minimum_chrome_version 一致');
  });

  console.log('\n第十七轮 E 区：' + pass + ' 通过，' + fail + ' 失败');
  process.exit(fail ? 1 : 0);
})();
