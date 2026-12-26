/* v1.9.68 修订 2 回归：低风险加固（零依赖，Node vm 切片 + 原生 mock）
 * 覆盖五项：
 *   ① bkGql 超时 / abort / 429 退避 / POST 幂等 / 并发去重
 *   ② 主题跟随 CSS 变量 token 化
 *   ③ a11y 焦点环与点击热区
 *   ④ MutationObserver 自有节点通用规则
 *   ⑤ meta 写入改走后台 writeChain（含删除语义）
 */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

const ROOT = path.join(__dirname, '..');
const content = fs.readFileSync(path.join(ROOT, 'src/content.js'), 'utf8').replace(/\r\n/g, '\n');
const background = fs.readFileSync(path.join(ROOT, 'src/background.js'), 'utf8').replace(/\r\n/g, '\n');
const options = fs.readFileSync(path.join(ROOT, 'src/options.js'), 'utf8').replace(/\r\n/g, '\n');

let pass = 0, fail = 0;
function t(name, fn) {
  try { fn(); pass++; console.log('  ✓ ' + name); }
  catch (e) { fail++; console.log('  ✗ ' + name + '\n      ' + ((e && e.message) || e)); }
}
async function at(name, fn) {
  try { await fn(); pass++; console.log('  ✓ ' + name); }
  catch (e) { fail++; console.log('  ✗ ' + name + '\n      ' + ((e && e.message) || e)); }
}
function slice(src, a, b) {
  const i = src.indexOf(a), j = src.indexOf(b, i + 1);
  assert.ok(i >= 0 && j > i, '切片锚点失效: ' + a + ' / ' + b);
  return src.slice(i, j);
}
// 按大括号配平提取单个函数（目标函数体内无含大括号的字符串/注释）
function fnSrc(src, name) {
  const i = src.indexOf('function ' + name + '(');
  assert.ok(i >= 0, '找不到函数 ' + name);
  let depth = 0, started = false, j = i;
  for (; j < src.length; j++) {
    const ch = src[j];
    if (ch === '{') { depth++; started = true; }
    else if (ch === '}') { depth--; if (started && depth === 0) { j++; break; } }
  }
  return src.slice(i, j);
}
const J = (o) => JSON.stringify(o);

(async () => {
  /* ---------------- [1] bkGql 网络加固（行为级） ---------------- */
  console.log('\n[1] bkGql 网络加固（vm 切片 + 假 fetch）');
  const BK_SEG = slice(content, '/* ---------- 书签文件夹菜单', 'function markdownMenuHook()');

  function resp(obj, status, headers) {
    const st = status || 200;
    return {
      ok: st >= 200 && st < 300,
      status: st,
      json: async () => obj,
      headers: headers ? { get: (k) => (headers[k] == null ? null : headers[k]) } : undefined,
    };
  }
  function makeBk(opts) {
    opts = opts || {};
    const calls = [];
    const responses = opts.responses || [];
    let idx = 0;
    const ctx = {
      console, Date, JSON, Set, Map, Promise, Math, Number, String, Object, Array, RegExp, Error,
      encodeURIComponent, decodeURIComponent,
      window: {},
      document: { cookie: 'ct0=TESTCSRF' },
      chrome: { storage: { local: { get: (k, cb) => cb({}), set: () => {} } } },
      setTimeout: (fn, ms) => {
        if (opts.instantTimeout && ms >= 1000) { fn(); return 0; }  // 12s 超时立即触发
        return setTimeout(fn, opts.fastRetry ? 0 : ms);              // 退避压到 0，测试不等真实时间
      },
      clearTimeout: (id) => { if (id && typeof id === 'object') clearTimeout(id); },
      fetch: async (url, init) => {
        calls.push({ url: String(url), init });
        const r = responses[Math.min(idx, responses.length - 1)];
        idx++;
        if (typeof r === 'function') return r(url, init);
        return r;
      },
    };
    if (opts.abort) {
      ctx.AbortController = class {
        constructor() { this.signal = { aborted: false }; }
        abort() { this.signal.aborted = true; }
      };
    }
    vm.createContext(ctx);
    ctx.t = ctx.t || ((s) => s); ctx.MC = ctx.MC || { RESTRICTED: ['fake_account', 'timeout', 'suspended'] };
    vm.runInContext(BK_SEG + '\n;this.API = { bkGql };', ctx);
    return { api: ctx.API, calls, ctx };
  }

  await at('正常 GET：返回解析后的 JSON，只发一次请求', async () => {
    const b = makeBk({ responses: [resp({ data: { ok: 1 } })] });
    const d = await b.api.bkGql('list', 'GET', {});
    assert.strictEqual(J(d), J({ data: { ok: 1 } }));
    assert.strictEqual(b.calls.length, 1);
    assert.ok(b.calls[0].url.indexOf('/i/api/graphql/') === 0);
  });

  await at('POST 带 x-client-request-id（幂等键）', async () => {
    const b = makeBk({ responses: [resp({ data: {} })] });
    await b.api.bkGql('addToFolder', 'POST', { tweet_id: '1', bookmark_collection_id: '2' });
    const h = b.calls[0].init.headers;
    assert.ok(h['x-client-request-id'], 'POST 缺幂等键');
    assert.ok(h['x-client-request-id'].length >= 8);
    assert.strictEqual(JSON.parse(b.calls[0].init.body).queryId, '4KHZvvNbHNf07bsgnL9gWA');
  });

  await at('429 退避重试成功，且重试复用同一个幂等键', async () => {
    const b = makeBk({
      fastRetry: true,
      responses: [resp({}, 429, { 'retry-after': '0' }), resp({ data: { ok: 1 } })],
    });
    const d = await b.api.bkGql('createFolder', 'POST', { name: '设计' });
    assert.strictEqual(J(d), J({ data: { ok: 1 } }));
    assert.strictEqual(b.calls.length, 2, '429 应重试一次');
    const a = b.calls[0].init.headers['x-client-request-id'];
    const c = b.calls[1].init.headers['x-client-request-id'];
    assert.ok(a && a === c, '重试必须复用同一个幂等键，否则可能重复建文件夹');
  });

  await at('403 无权限不重试，仍抛 NO_PREMIUM', async () => {
    const b = makeBk({ fastRetry: true, responses: [resp({}, 403)] });
    let err = null;
    try { await b.api.bkGql('list', 'GET', {}); } catch (e) { err = e; }
    assert.ok(err && err.message === 'NO_PREMIUM');
    assert.strictEqual(b.calls.length, 1, '403 不该重试');
  });

  await at('4xx 业务错误与 GraphQL errors 均不重试', async () => {
    const b1 = makeBk({ fastRetry: true, responses: [resp({}, 400)] });
    try { await b1.api.bkGql('list', 'GET', {}); } catch (e) {}
    assert.strictEqual(b1.calls.length, 1, '400 不该重试');
    const b2 = makeBk({ fastRetry: true, responses: [resp({ errors: [{ message: 'bad' }] })] });
    let err = null;
    try { await b2.api.bkGql('list', 'GET', {}); } catch (e) { err = e; }
    assert.ok(err && /bad/.test(err.message));
    assert.strictEqual(b2.calls.length, 1, 'GraphQL 业务错误不该重试');
  });

  await at('网络错误可重试并恢复成功', async () => {
    const b = makeBk({
      fastRetry: true,
      responses: [async () => { throw new Error('offline'); }, resp({ data: { ok: 1 } })],
    });
    const d = await b.api.bkGql('list', 'GET', {});
    assert.strictEqual(J(d), J({ data: { ok: 1 } }));
    assert.strictEqual(b.calls.length, 2);
  });

  await at('同签名并发请求共享 Promise（连点不会双写）', async () => {
    const b = makeBk({ responses: [resp({ data: { ok: 1 } })] });
    const [x, y] = await Promise.all([
      b.api.bkGql('addToFolder', 'POST', { tweet_id: '9', bookmark_collection_id: '2' }),
      b.api.bkGql('addToFolder', 'POST', { tweet_id: '9', bookmark_collection_id: '2' }),
    ]);
    assert.strictEqual(b.calls.length, 1, '并发重复点击只应发一次请求');
    assert.strictEqual(J(x), J(y));
  });

  await at('AbortController 超时：signal 被 abort 后报「请求超时」且可重试', async () => {
    const slow = async (url, init) => {
      if (init.signal && init.signal.aborted) throw new Error('aborted');
      return resp({ data: { ok: 1 } });
    };
    const b = makeBk({ abort: true, instantTimeout: true, fastRetry: true, responses: [slow] });
    let err = null;
    try { await b.api.bkGql('list', 'GET', {}); } catch (e) { err = e; }
    assert.ok(err && /请求超时/.test(err.message), '未识别为超时：' + (err && err.message));
    assert.strictEqual(b.calls.length, 3, '超时属可重试错误，最多 3 次尝试');
  });

  t('加固常量与守卫齐全（缺守卫会让 vm/老环境崩）', () => {
    assert.ok(content.includes('const BK_TIMEOUT_MS = 12000'));
    assert.ok(content.includes('const BK_RETRY_STATUS = [408, 429, 500, 502, 503, 504]'));
    assert.ok(content.includes("typeof AbortController !== 'undefined'"), '缺 AbortController 降级守卫');
    assert.ok(content.includes("typeof crypto !== 'undefined'"), '缺 crypto 降级守卫');
    assert.ok(content.includes("r.headers && typeof r.headers.get === 'function'"), '缺 response.headers 降级守卫');
    assert.ok(content.includes('task.then(() => bkInflight.delete(sig), () => bkInflight.delete(sig))'),
      '清理在途表必须用 then 双分支，避免 .finally() 产生未处理 rejection');
  });

  /* ---------------- [2][3] 主题 token 化 + a11y ---------------- */
  console.log('\n[2] 主题跟随 CSS 变量 token 化');
  const THEME_SEG = slice(content, '  let xamThemeStyleInjected = false;', '  // 取推文内第一张图片');

  function makeTheme() {
    const styles = [];
    let writes = 0;
    let theme = 'light';
    const root = {
      attrs: {},
      getAttribute(k) { return this.attrs[k] === undefined ? null : this.attrs[k]; },
      setAttribute(k, v) { this.attrs[k] = v; writes++; },
    };
    const ctx = {
      console, String, Object,
      document: {
        documentElement: root,
        head: { appendChild: (n) => styles.push(n) },
        createElement: () => ({ textContent: '' }),
      },
      detectTheme: () => theme,
    };
    vm.createContext(ctx);
    ctx.t = ctx.t || ((s) => s); ctx.MC = ctx.MC || { RESTRICTED: ['fake_account', 'timeout', 'suspended'] };
    vm.runInContext(THEME_SEG + '\n;this.API={injectXamThemeStyle, syncXamTheme};', ctx);
    return { api: ctx.API, styles, root, setTheme: (v) => { theme = v; }, writes: () => writes };
  }

  t('token 样式只注入一次，含浅/深两套变量与 a11y 规则', () => {
    const m = makeTheme();
    m.api.injectXamThemeStyle();
    m.api.injectXamThemeStyle();
    assert.strictEqual(m.styles.length, 1, '样式重复注入');
    const css = m.styles[0].textContent;
    for (const s of [
      ':root{', 'html[data-xam-theme="dark"]', '--xam-icon', '--xam-pill-bg', '--xam-pill-fg',
      '--xam-focus', '.xam-ai-btn,.xam-a2e-btn,.xam-undo-btn,.xam-polish-btn{background:transparent!important', ':focus-visible', 'touch-action:manipulation',
      '.xam-ai-btn::before', 'prefers-reduced-motion',
    ]) assert.ok(css.includes(s), 'token 样式缺 ' + s);
  });

  t('syncXamTheme：首次写入、值不变不重写、切主题才重写', () => {
    const m = makeTheme();
    m.api.syncXamTheme();
    assert.strictEqual(m.root.getAttribute('data-xam-theme'), 'light');
    assert.strictEqual(m.writes(), 1);
    m.api.syncXamTheme();
    assert.strictEqual(m.writes(), 1, '值不变时不应重写，否则会触发自己的属性观察器');
    m.setTheme('dark');
    m.api.syncXamTheme();
    assert.strictEqual(m.root.getAttribute('data-xam-theme'), 'dark');
    assert.strictEqual(m.writes(), 2);
  });

  t('配色函数改用变量、不再写死具体颜色（切主题才能实时跟随）', () => {
    const seg = fnSrc(content, 'aiBtnColors') + '\n' + fnSrc(content, 'a2eBtnColors') +
      '\n;this.API={aiBtnColors,a2eBtnColors};';
    const ctx = { String, Object };
    vm.createContext(ctx);
    ctx.t = ctx.t || ((s) => s); ctx.MC = ctx.MC || { RESTRICTED: ['fake_account', 'timeout', 'suspended'] };
    vm.runInContext(seg, ctx);
    for (const name of ['aiBtnColors', 'a2eBtnColors']) {
      const out = ctx.API[name]('dark');
      assert.ok(out.includes('background:transparent'), name + ' 四按钮应透明底');
      assert.ok(out.includes('var(--xam-pill-fg)'), name + ' 未走 token');
      assert.ok(!out.includes('#eff3f4') && !out.includes('#0f1419'), name + ' 仍写死浅色值');
      assert.ok(!out.includes('rgba(255,255,255,.14)'), name + ' 仍写死深色值');
    }
  });

  t('扫描/设置变更/属性观察器三处都会同步主题', () => {
    assert.ok(content.includes('syncXamTheme();          // v1.9.68 修订'), 'scan 未同步主题');
    assert.ok(content.includes('syncXamTheme();          // 用户改「面板主题」'), 'applySettings 未同步主题');
    assert.ok(content.includes('const themeObs = new MutationObserver(') && content.includes('syncXamTheme(); }); // 第四轮 D'), '缺属性观察器');
    assert.ok(content.includes("attributeFilter: ['style', 'class', 'data-theme']"), '观察器属性过滤不对');
    assert.ok(content.includes('color:var(--xam-icon)'), '微博按钮未走图标变量');
    assert.ok(content.includes('.xam-wb-fwd-btn:hover{background-color:var(--xam-icon-hover-bg)'), '微博按钮未走变量');
  });

  console.log('\n[3] 无障碍：焦点环 / 热区 / 语义');
  t('三类按钮都有键盘焦点环，且尊重减少动效偏好', () => {
    assert.ok(content.includes('.xam-wb-fwd-btn:focus-visible,.xam-ai-btn:focus-visible,.xam-a2e-btn:focus-visible'));
    assert.ok(content.includes('@media (prefers-reduced-motion:reduce)'));
  });
  t('工具栏按钮小幅扩热区，微博按钮保持 X 原生尺寸不侵占相邻图标', () => {
    assert.ok(content.includes('.xam-ai-btn::before,.xam-a2e-btn::before{content:"";position:absolute;inset:-4px -2px;border-radius:9999px;}'));
    assert.ok(content.includes('width:34.75px;height:34.75px'), '微博按钮尺寸被改');
    assert.ok(!content.includes('.xam-wb-fwd-btn::before'), '微博按钮不该扩左右热区');
  });
  t('AI / 中译英按钮补 aria-label，微博按钮保留 aria-label', () => {
    assert.ok(content.includes("把输入框里的中文翻译成目标语言")); // v1.9.149 随模式/目标语言
    assert.ok(content.includes("btn.setAttribute('aria-label', mode === 'post'"));
    assert.ok(content.includes("btn.setAttribute('aria-label', t('转发到微博'))"));
  });

  /* ---------------- [4] MutationObserver 自有节点规则 ---------------- */
  console.log('\n[4] MutationObserver 忽略规则（行为级）');
  const OBS_SEG = slice(content, '    const XAM_OWNED_SELECTOR', '    const startObserve = () => {');
  function makeObs() {
    const scans = [];
    let captured = null;
    const ctx = {
      console, String, Object,
      MutationObserver: class { constructor(fn) { captured = fn; } observe() {} },
      scheduleScan: (d) => scans.push(d),
      isArticlesRoute: () => false,   // 文章页门控（obsCb 首行），本组测非文章页观察器规则
    };
    vm.createContext(ctx);
    ctx.t = ctx.t || ((s) => s); ctx.MC = ctx.MC || { RESTRICTED: ['fake_account', 'timeout', 'suspended'] };
    vm.runInContext(OBS_SEG + '\n;this.API={isXamOwned, XAM_OWNED_SELECTOR, obsCb: (typeof obsCb !== "undefined" ? obsCb : null)};', ctx);
    // v1.9.111：主观察器改走共享总线，段内不再直接 new MutationObserver；captured 为空时用 obsCb
    return { api: ctx.API, scans, fire: (muts) => (captured || ctx.API.obsCb)(muts) };
  }
  function node(cls, attrs) {
    const n = {
      nodeType: 1,
      classList: cls ? cls.split(' ') : [],
      attrs: attrs || {},
      closest: (sel) => {
        if (sel.indexOf('[data-xam-owned]') >= 0 && n.attrs['data-xam-owned']) return n; // r54a 合并选择器单趟 closest
        for (let i = 0; i < n.classList.length; i++) {
          if (sel.indexOf('.' + n.classList[i]) >= 0) return n;
        }
        return null;
      },
    };
    return n;
  }

  t('isXamOwned：xam 前缀类名 / data-xam-owned / 旧名单通吃，X 节点与文本节点不误判', () => {
    const o = makeObs();
    assert.strictEqual(o.api.isXamOwned(node('xamfl-badge')), true, '新前缀类名');
    assert.strictEqual(o.api.isXamOwned(node('xamb-tip')), true, '另一前缀');
    assert.strictEqual(o.api.isXamOwned(node('', { 'data-xam-owned': '1' })), true, '显式标记');
    assert.strictEqual(o.api.isXamOwned(node('xam-ai-btn')), true, '旧名单');
    assert.strictEqual(o.api.isXamOwned(node('tweet-text')), false, 'X 节点不得跳过');
    assert.strictEqual(o.api.isXamOwned({ nodeType: 3 }), false, '文本节点保守不跳过');
  });

  t('观察器：自有节点变更不触发重扫，X 节点变更触发', () => {
    const o = makeObs();
    o.fire([{ target: node('xam-badge'), addedNodes: [], removedNodes: [] }]);
    assert.strictEqual(o.scans.length, 0, '自有节点不应自激');
    o.fire([{ target: node('tweet-text'), addedNodes: [], removedNodes: [] }]);
    assert.strictEqual(o.scans.length, 1, 'X 节点变化必须重扫');
  });

  t('观察器：新增节点全为自绘节点则跳过；含文本节点则保守重扫', () => {
    const o = makeObs();
    const x = node('tweet-text');
    o.fire([{ target: x, addedNodes: [node('xam-wb-fwd')], removedNodes: [] }]);
    assert.strictEqual(o.scans.length, 0, '插入微博按钮不应触发重扫');
    o.fire([{ target: x, addedNodes: [{ nodeType: 3 }], removedNodes: [] }]);
    assert.strictEqual(o.scans.length, 1, '文本节点变更必须重扫');
  });

  /* ---------------- [5] meta 写入走 writeChain ---------------- */
  console.log('\n[5] meta 写入串行化（行为级）');
  t('后台新增 xam_meta_replace 且排进同一条 writeChain', () => {
    assert.ok(background.includes("msg.type === 'xam_meta_replace'"));
    assert.ok(background.includes('async function replaceMetaInStorage(patch, reviveNotes)'));
    const seg = background.slice(background.indexOf("if (msg.type === 'xam_meta_replace'"));
    // v1.9.110：写入统一走 chainWrite（内部仍是同一条 writeChain 串行链），断言随之更新
    assert.ok(seg.slice(0, 400).includes("chainWrite(() => replaceMetaInStorage(msg.meta, msg.reviveNotes), 'xam_meta_replace')"), '替换通道未排队');
  });

  await at('replaceMetaInStorage：按字段整包替换（删除生效）且不丢其他字段', async () => {
    const REPL_SEG = slice(background, 'function strictNumBg', 'async function mergeMetaIntoStorage') + slice(background, 'async function replaceMetaInStorage', 'chrome.runtime.onMessage.addListener'); // 第十七轮 C：replaceMeta 复用 norm 三表
    let store = { notes: { alice: { t: '甲', c: '#123456' }, bob: { t: '乙', c: '#654321' } }, rel: { x: { f: true } }, heat: { '1': { h: 'a', ts: 1, v: 2 } } };
    const ctx = {
      console, Object, Promise, META_KEY: 'xam_meta_v1', REL_KEY: 'xam_rel_v1', capRelMap: (r) => r, capKeyOrder: (o) => o, NOTES_CAP: 5000, mergeRelMap: (a, b) => Object.assign({}, a, b),
      chrome: { storage: { local: {
        get: async () => ({ xam_meta_v1: store }),
        set: async (o) => { if (o.xam_meta_v1) store = o.xam_meta_v1; if (o.xam_rel_v1) store.rel = o.xam_rel_v1; },
      } } },
    };
    vm.createContext(ctx);
    ctx.t = ctx.t || ((s) => s); ctx.MC = ctx.MC || { RESTRICTED: ['fake_account', 'timeout', 'suspended'] };
    vm.runInContext(REPL_SEG + '\n;this.API={replaceMetaInStorage};', ctx);
    await ctx.API.replaceMetaInStorage({ notes: { alice: { t: '甲', c: '#123456' } } });   // 删掉 bob
    assert.strictEqual(J(store.notes), J({ alice: { t: '甲', c: '#123456' } }), '删除备注必须生效（并集合并会做不到）');
    assert.strictEqual(J(store.rel), J({ x: { f: true } }), '不能丢关系库');
    assert.strictEqual(J(store.heat), J({ '1': { h: 'a', ts: 1, v: 2 } }), '不能丢热度库');
  });

  t('设置页 updateMeta 改发后台消息，主路径不再本地整包覆盖', () => {
    const seg = slice(options, '  function updateMeta(patch, cb, reviveNotes)', '  function renderNotes()');
    assert.ok(seg.includes("type: 'xam_meta_replace'"));
    assert.ok(seg.includes('chrome.runtime.sendMessage'), '未走后台消息');
    assert.ok(seg.indexOf('chrome.runtime.sendMessage') < seg.indexOf('catch (e)'), '兜底不应在主路径之前');
    assert.ok(seg.includes('chrome.runtime.lastError') && seg.includes('done(err ?'), '消息通道错误透传回调');
  });

  await at('updateMeta 行为：发出替换消息并回填最新 meta', async () => {
    const UPD_SEG = slice(options, '  function updateMeta(patch, cb, reviveNotes)', '  function renderNotes()');
    let sent = null, got = null, localSet = 0;
    const ctx = {
      console, Object, META_KEY: 'xam_meta_v1',
      chrome: {
        runtime: { sendMessage: (msg, cb) => { sent = msg; cb(); } },
        storage: { local: {
          get: (k, cb) => cb({ xam_meta_v1: { notes: { a: 1 } } }),
          set: () => { localSet++; },
        } },
      },
    };
    vm.createContext(ctx);
    ctx.t = ctx.t || ((s) => s); ctx.MC = ctx.MC || { RESTRICTED: ['fake_account', 'timeout', 'suspended'] };
    vm.runInContext(UPD_SEG + '\n;this.API={updateMeta};', ctx);
    ctx.API.updateMeta({ notes: { a: 1 } }, (next) => { got = next; });
    assert.strictEqual(sent && sent.type, 'xam_meta_replace');
    assert.strictEqual(J(sent.meta), J({ notes: { a: 1 } }));
    assert.strictEqual(J(got), J({ notes: { a: 1 } }), '回调应拿到最新整包 meta');
    assert.strictEqual(localSet, 0, '正常路径不该再本地整包覆盖');
  });

  console.log('\n结果: ' + pass + ' 通过, ' + fail + ' 失败');
  if (fail) process.exitCode = 1;
})();
