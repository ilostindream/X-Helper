/* 0.1.30 round13b：en/ja 首屏静态壳中文窗口缩短锁定
 * SW 回 JSON 原文 + 单槽缓存（改 round12 不缓存口径，内存上限
 * en 约 545KB/ja 约 384KB UTF-16，SW 回收即释放）；content 本地
 * 解析 + registerDict 首注免拷贝接管；applyDom 空白折叠守卫等价。
 * 行为口径不变：zh 零加载、就绪前保持旧语言、WAR 不含词典。 */
'use strict';
const fs = require('fs');
const vm = require('vm');
const assert = require('assert');
let pass = 0, fail = 0;
function ok(cond, name) { if (cond) { pass++; } else { fail++; console.log('FAIL: ' + name); } }

const core = fs.readFileSync('src/i18n-core.js', 'utf8');
const bg = fs.readFileSync('src/background.js', 'utf8');
const EN_TEXT = fs.readFileSync('src/i18n-en.json', 'utf8');
const JA_TEXT = fs.readFileSync('src/i18n-ja.json', 'utf8');
const EN = JSON.parse(EN_TEXT);

// 1. 静态口径：未升版、WAR 不扩面、handler 回原文不回对象
ok(JSON.parse(fs.readFileSync('manifest.json', 'utf8')).version === require('./helpers/version').EXPECTED_VERSION, '未升版');
const war = JSON.stringify(JSON.parse(fs.readFileSync('manifest.json', 'utf8')).web_accessible_resources);
ok(!war.includes('i18n-en') && !war.includes('i18n-ja'), 'WAR 不含词典 JSON');
const handler = bg.slice(bg.indexOf("msg.type === 'xam:i18n-dict'"), bg.indexOf("msg.type === 'xam:i18n-dict'") + 600);
ok(handler.includes('sendResponse({ ok: true, text })') && !handler.includes('r.json()'), 'handler 回原文 text');
ok(bg.includes('let i18nDictCache = null') && bg.includes('i18nDictCache.lang === lang'), 'SW 单槽缓存');
ok(core.includes('JSON.parse(resp.text)') && core.includes('resp.dict'), 'content 解析原文且兼容旧 dict 形');

// 2. SW 缓存切片实测：同语言复用一次 fetch、切语言换槽、失败不缓存
const sliceStart = bg.indexOf('let i18nDictCache');
const sliceEnd = bg.indexOf('\n}\n', bg.indexOf('function i18nDictText')) + 3;
ok(sliceStart > 0 && sliceEnd > sliceStart, 'i18nDictText 切片可提取');
function makeSw(fetchImpl) {
  const ctx = { console, fetch: fetchImpl, Promise };
  vm.createContext(ctx);
  vm.runInContext(bg.slice(sliceStart, sliceEnd) + '\nglobalThis.__get = i18nDictText;', ctx);
  return ctx.__get;
}
const tick = () => new Promise((r) => setImmediate(r));

function makeCtx(opts) {
  const sent = [];
  const ctx = {
    console, setTimeout: (fn) => { fn(); return 0; }, Promise, CustomEvent: function () {},
    navigator: { languages: [opts.nav || 'zh-CN'], language: opts.nav || 'zh-CN' },
    location: { protocol: 'https:', hostname: 'x.com' },
    chrome: {
      runtime: {
        lastError: null,
        getURL: (p) => 'chrome-extension://test/' + p,
        sendMessage: (msg, cb) => { sent.push(msg); opts.onMessage(msg, cb); }
      },
      storage: {
        local: { get: (k, cb) => cb(opts.storage || {}) },
        onChanged: { addListener: () => {} }
      }
    }
  };
  ctx.window = ctx; ctx.globalThis = ctx;
  vm.createContext(ctx);
  vm.runInContext(core, ctx);
  return { ctx, sent, I: ctx.XAM.I18n };
}

(async () => {
  {
    let fetches = 0;
    const get = makeSw((url) => { fetches++; return Promise.resolve({ ok: true, text: () => Promise.resolve(url.includes('ja') ? JA_TEXT : EN_TEXT) }); });
    const [a, b] = await Promise.all([get('en', 'u-en'), get('en', 'u-en')]);
    ok(fetches === 1 && a === EN_TEXT && b === EN_TEXT, '并发同语言共享一次 fetch');
    await get('en', 'u-en');
    ok(fetches === 1, '缓存命中免 fetch（后续页签/刷新）');
    await get('ja', 'u-ja');
    ok(fetches === 2, '切 ja 换槽 fetch');
    await get('en', 'u-en');
    ok(fetches === 3, '单槽：切回 en 重新 fetch（内存只留一份）');
  }
  {
    let fetches = 0;
    const get = makeSw(() => { fetches++; return fetches === 1 ? Promise.reject(new Error('x')) : Promise.resolve({ ok: true, text: () => Promise.resolve(EN_TEXT) }); });
    await get('en', 'u').catch(() => {});
    const t = await get('en', 'u');
    ok(fetches === 2 && t === EN_TEXT, '失败不缓存，下次重试成功');
  }
  {
    const get = makeSw(() => Promise.resolve({ ok: false, status: 404, text: () => Promise.resolve('') }));
    let err = null;
    await get('en', 'u').catch((e) => { err = e; });
    ok(err && /404/.test(err.message), 'HTTP 非 ok 抛错口径不变');
  }

  // 3. content 原文通道：就绪前 zh、就绪后 en、译文正确
  {
    const { sent, I } = makeCtx({
      storage: { xam_settings_v1: { lang: 'en' } },
      onMessage: (msg, cb) => cb({ ok: true, text: EN_TEXT })
    });
    ok(sent.length === 1 && I.getLang() === 'zh', '原文通道就绪前保持 zh');
    await tick(); await tick();
    ok(I.getLang() === 'en' && I.t('知道了') === 'Got it' && I.isDictLoaded('en'), '原文解析后翻转 en');
    ok(Object.keys(I.EN).length === Object.keys(EN).length, 'I18n.EN getter 指向接管词典（与 i18n-en.json 键数一致，S5-02 不写死绝对键数）');
  }
  // 4. 旧 dict 形兼容（round12a mock 口径不回归）
  {
    const { I } = makeCtx({
      storage: { xam_settings_v1: { lang: 'en' } },
      onMessage: (msg, cb) => cb({ ok: true, dict: EN })
    });
    await tick(); await tick();
    ok(I.getLang() === 'en' && I.t('知道了') === 'Got it', '旧 dict 形仍可加载');
  }
  // 5. 原文损坏：解析失败走重试，耗尽保持 zh 不翻转
  {
    let n = 0;
    const { I } = makeCtx({
      storage: { xam_settings_v1: { lang: 'en' } },
      onMessage: (msg, cb) => { n++; cb({ ok: true, text: '{bad json' }); }
    });
    await tick(); await tick(); await tick(); await tick();
    ok(n === 3 && I.getLang() === 'zh', '原文损坏重试两次后保持 zh n=' + n);
  }
  // 6. registerDict 首注接管 + 重复注册合并覆盖
  {
    const { I } = makeCtx({ storage: { xam_settings_v1: { lang: 'zh' } }, onMessage: () => {} });
    const dict = { '知道了': 'Got it' };
    I.registerDict('en', dict);
    ok(I.EN === dict, '首注接管对象身份（免拷贝）');
    I.registerDict('en', { '知道了': 'OK', '设置': 'Settings' });
    ok(I.EN === dict && I.EN['知道了'] === 'OK' && I.EN['设置'] === 'Settings', '重注逐键合并覆盖');
    ok(I.registerDict('zh', {}) === false && I.registerDict('en', null) === false, '非法注册拒绝口径不变');
  }
  // 7. zh 零加载不回归
  {
    const { sent, I } = makeCtx({ storage: { xam_settings_v1: { lang: 'zh' } }, onMessage: () => {} });
    await tick();
    ok(sent.length === 0 && I.getLang() === 'zh', 'zh 零加载');
  }
  // 8. applyDom 空白守卫等价：单空格键直查、连续空白/制表折叠查、属性同口径
  {
    const { ctx, I } = makeCtx({ storage: { xam_settings_v1: { lang: 'zh' } }, onMessage: () => {} });
    I.registerDict('en', { 'a b': 'AB', '知道了': 'Got it' });
    I.setLang('en');
    const mkNode = (v) => ({ nodeValue: v, parentNode: { nodeName: 'DIV' } });
    const nodes = [mkNode('a b'), mkNode('a  b'), mkNode('a\tb'), mkNode(' 知道了 '), mkNode('Home')];
    const attrEl = {
      _a: { title: 'a  b', placeholder: '知道了' },
      getAttribute(k) { return this._a[k] || null; },
      setAttribute(k, v) { this._a[k] = v; }
    };
    const root = {
      ownerDocument: {
        createTreeWalker: () => { let i = 0; return { nextNode: () => nodes[i++] || null }; }
      },
      querySelectorAll: () => [attrEl],
      getAttribute: () => null
    };
    ctx.document = root.ownerDocument;
    I.applyDom(root);
    ok(nodes[0].nodeValue === 'AB' && nodes[1].nodeValue === 'AB' && nodes[2].nodeValue === 'AB', '文本单/双空格/制表折叠等价');
    ok(nodes[3].nodeValue === ' Got it ' && nodes[4].nodeValue === 'Home', '首尾空白保留、无键不动');
    ok(attrEl._a.title === 'AB' && attrEl._a.placeholder === 'Got it', '属性折叠与直查等价');
  }

  console.log(`round13b i18n window: ${pass} pass, ${fail} fail`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
