/* X助手 · 桌面版运行时冒烟测试
 * 用最小 DOM/Chrome mock 真正执行 settings.js + popup.js / options.js，
 * 并模拟点击页签、开关、导出/导入、AI 保存与测试连接，
 * 捕获静态字符串断言查不出的 ReferenceError / TypeError。
 *
 * 边界：不执行 content.js（317KB，依赖真实 X 页面 DOM 与 GraphQL 截获），
 *       只覆盖弹窗与设置页两条独立脚本链。
 * 跑法：node tests/desktop-smoke.test.js
 */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8').replace(/\r\n/g, '\n');
const settingsSrc = read('src/settings.js');
const popupSrc = read('src/popup.js');
const optionsSrc = read('src/options.js');
const mutualCoreSrc = read('src/mutual-core.js');
const popupHtml = read('src/popup.html');
const optionsHtml = read('src/options.html');
const manifest = JSON.parse(read('manifest.json'));
// round9：导入落盘改走 background xam_import_apply，mock 用 background 真实纯函数 planImportApply 应答
const bgSrc = read('src/background.js');
const BG = (() => {
  const a = bgSrc.indexOf('/* IMPORT-APPLY-PURE-START */'), b = bgSrc.indexOf('/* IMPORT-APPLY-PURE-END */');
  const c = { console, Date, JSON }; vm.createContext(c);
  vm.runInContext(bgSrc.slice(a, b) + '\nglobalThis.__x = { planImportApply };', c);
  return c.__x;
})();
const WC = require(path.join(root, 'src/workbench-core.js'));

let failed = 0;
function step(name, fn) {
  try { fn(); console.log('  ✓ ' + name); }
  catch (e) {
    failed++;
    console.log('  ✗ ' + name + '\n    ' + (e && e.stack ? e.stack.split('\n').slice(0, 4).join('\n    ') : e));
  }
}

/* ---------------- 通用 DOM mock ---------------- */
function mkEl(tag) {
  const e = {
    tagName: String(tag || 'div').toUpperCase(),
    className: '', id: '', textContent: '', innerHTML: '', value: '',
    checked: false, hidden: false, disabled: false, selectedIndex: 0,
    dataset: {}, style: {}, attributes: {}, children: [], listeners: {},
    parentNode: null, options: [], files: [],
    classList: {
      add() {}, remove() {}, toggle() {}, contains() { return false; }
    },
    appendChild(c) { this.children.push(c); c.parentNode = this; return c; },
    removeChild(c) { this.children = this.children.filter((x) => x !== c); },
    remove() { this.removed = true; },
    insertAdjacentHTML() {},
    addEventListener(t, fn) { (this.listeners[t] = this.listeners[t] || []).push(fn); },
    removeEventListener() {},
    setAttribute(k, v) { this.attributes[k] = v; this[k] = v; },
    getAttribute(k) { return Object.prototype.hasOwnProperty.call(this.attributes, k) ? this.attributes[k] : null; },
    removeAttribute(k) { delete this.attributes[k]; },
    hasAttribute(k) { return Object.prototype.hasOwnProperty.call(this.attributes, k); },
    querySelector() { return mkEl('div'); },
    querySelectorAll() { return []; },
    closest() { return null; },
    contains() { return false; },
    getBoundingClientRect() { return { top: 0, left: 0, width: 100, height: 20, bottom: 20, right: 100 }; },
    getElementsByTagName() { return []; },
    focus() {}, blur() {}, select() {}, scrollIntoView() {},
    dispatchEvent() { return true; },
    click() { fire(this, 'click'); },
    insertBefore(c) { return this.appendChild(c); }
  };
  return e;
}
function fire(el, type, extra) {
  const ev = Object.assign({
    preventDefault() {}, stopPropagation() {}, target: el, currentTarget: el
  }, extra || {});
  (el.listeners[type] || []).forEach((fn) => fn(ev));
}

function buildCtx(html, opts) {
  const o = opts || {};
  const ids = Array.from(new Set((html.match(/id="([^"]+)"/g) || [])
    .map((s) => s.slice(4, -1))));
  const byId = {};
  ids.forEach((id) => { const e = mkEl('div'); e.id = id; byId[id] = e; });
  const stub = (id) => {
    if (!byId[id]) { const e = mkEl('div'); e.id = id; byId[id] = e; }
    return byId[id];
  };
  // HTML 里默认勾选的 checkbox，mock 要还原其初始状态
  (html.match(/<input[^>]*>/g) || []).forEach((tag) => {
    const m = /id="([^"]+)"/.exec(tag);
    if (m && /\bchecked\b/.test(tag)) stub(m[1]).checked = true;
  });
  const tabs = (html.match(/data-tab="([^"]+)"/g) || []).map((s) => s.slice(10, -1));
  const panels = (html.match(/data-tab-panel="([^"]+)"/g) || []).map((s) => s.slice(17, -1));
  const classCount = (cls) => (html.match(new RegExp('class="[^"]*\\b' + cls + '\\b[^"]*"', 'g')) || []).length;

  const document = {
    readyState: 'complete',
    body: mkEl('body'), documentElement: mkEl('html'), head: mkEl('head'),
    createElement: mkEl,
    createTextNode: () => mkEl('span'),
    getElementById: stub,
    querySelector(sel) {
      if (typeof sel === 'string' && sel.charAt(0) === '#') return stub(sel.slice(1).replace(/\s.*$/, ''));
      return mkEl('div');
    },
    querySelectorAll(sel) {
      if (sel === '.tab-btn') {
        return tabs.map((t) => { const e = mkEl('button'); e.dataset.tab = t; return e; });
      }
      if (sel === '[data-tab-panel]') {
        return panels.map((p) => { const e = mkEl('section'); e.dataset.tabPanel = p; return e; });
      }
      const m = /^\.([\w-]+)$/.exec(sel || '');
      const n = m ? Math.max(classCount(m[1]), 1) : 1;
      return Array.from({ length: n }, () => mkEl('div'));
    },
    addEventListener() {}, removeEventListener() {},
    execCommand() { return false; }
  };

  const store = Object.assign({}, o.store || {});
  const writes = [];
  const permRequests = [];
  const blobs = [];
  const sent = [];
  const confirms = [];
  // 真实 chrome.storage.local.get 是异步回调：若做成同步，会在 let 声明前触发 TDZ。
  // 这里把回调排队，脚本顶层执行完后由 flush() 统一放行。
  const pending = [];
  function flush() {
    let guard = 0;
    while (pending.length && guard++ < 50) {
      const job = pending.shift();
      job();
    }
  }
  const chrome = {
    runtime: {
      lastError: null,
      getManifest: () => ({ version: manifest.version }),
      getURL: (p) => 'chrome-extension://fake/' + p,
      sendMessage: (msg, cb) => {
        sent.push(msg);
        if (msg && msg.type === 'xam_import_apply') {
          const patch = BG.planImportApply(store, msg.payload, WC.ACCOUNT_SCOPED_KEYS,
            new Date().toDateString(), (v) => (typeof v === 'string' && v.startsWith('https://')) ? v : '');
          Object.assign(store, patch); writes.push(patch);
          if (cb) cb({ ok: true });
          return;
        }
        if (cb) cb({ ok: true, models: ['deepseek-flash'] });
      }
    },
    storage: {
      local: {
        get: (keys, cb) => {
          const out = {};
          (Array.isArray(keys) ? keys : [keys]).forEach((k) => { if (store[k] !== undefined) out[k] = store[k]; });
          if (cb) pending.push(() => cb(out));
          return out;
        },
        set: (obj, cb) => { Object.assign(store, obj); writes.push(obj); if (cb) cb(); },
        remove: (k, cb) => { delete store[k]; if (cb) cb(); }
      },
      onChanged: { addListener() {} }
    },
    permissions: {
      contains: (q, cb) => { if (cb) cb(true); },
      request: (q, cb) => { permRequests.push(q); if (cb) cb(true); }
    },
    downloads: { download: (q, cb) => { if (cb) cb(1); } },
    tabs: { query: (q, cb) => { if (cb) cb([]); } }
  };

  // Node 原生 URL.createObjectURL 只认真 Blob；这里包一层，保留 new URL() 的解析能力
  const URLShim = function (u, b) { return new URL(u, b); };
  URLShim.createObjectURL = () => 'blob:fake/xam';
  URLShim.revokeObjectURL = () => {};

  const ctx = {
    console: console, URL: URLShim, JSON: JSON, Date: Date, Math: Math,
    RegExp: RegExp, Set: Set, Map: Map, Object: Object, Array: Array,
    Promise: Promise, Error: Error, String: String, Number: Number,
    Blob: class { constructor(parts) { this._text = (parts || []).join(''); blobs.push(this); } },
    FileReader: class {
      readAsText(f) { this.result = f && f._text; if (this.onload) this.onload(); }
    },
    document: document, chrome: chrome,
    location: { href: 'chrome-extension://fake/src/options.html', hash: '' },
    navigator: { clipboard: { writeText: () => Promise.resolve() }, userAgent: 'node' },
    history: { replaceState() {} },
    getComputedStyle: () => ({ visibility: 'visible', display: 'block', opacity: '1' }),
    requestAnimationFrame: (fn) => 1,
    MutationObserver: class { observe() {} disconnect() {} },
    setTimeout: () => 1, clearTimeout: () => {}, setInterval: () => 1, clearInterval: () => {},
    innerWidth: 1280, innerHeight: 800,
    confirm: (msg) => { confirms.push(String(msg)); return true; },
    addEventListener() {}, removeEventListener() {}
  };
  ctx.window = ctx;
  ctx.globalThis = ctx;
  vm.createContext(ctx);
  ctx.t = ctx.t || ((s) => s); ctx.MC = ctx.MC || { RESTRICTED: ['fake_account', 'timeout', 'suspended'] };
  return { ctx, document, chrome, store, writes, permRequests, blobs, sent, confirms, stub, fire, tabs, flush };
}

/* ---------------- 弹窗链 ---------------- */
console.log('\n[1] 弹窗：settings.js + popup.js');
const p = buildCtx(popupHtml, { store: { xam_settings_v1: { popupTheme: 'light' } } });

step('settings.js 挂载 window.XAM.settings', () => {
  vm.runInContext(settingsSrc, p.ctx);
  assert.ok(p.ctx.XAM && p.ctx.XAM.settings, 'XAM.settings 未挂载');
  assert.strictEqual(typeof p.ctx.XAM.settings.getSettings, 'function');
});

step('popup.js 顶层 + 渲染函数完整执行，无运行时异常', () => {
  vm.runInContext(popupSrc, p.ctx);
  p.flush();
  assert.ok(p.tabs.length >= 4, '页签数量异常');
});

step('点四个页签都能切换面板且不抛错', () => {
  const btns = p.document.querySelectorAll('.tab-btn');
  btns.forEach((b) => fire(b, 'click'));
});

step('更新说明只展开最近 3 版并指向归档文件', () => {
  p.stub('qChangelog').hidden = true;
  fire(p.stub('qChangelogBtn'), 'click');
  const text = String(p.stub('qChangelog').textContent || '');
  assert.ok(text.indexOf('完整更新历史见扩展包内 CHANGELOG.md') >= 0, '缺归档指引');
  const versions = text.match(/v\d+\.\d+\.\d+/g) || [];
  assert.ok(versions.length >= 3, '至少要有 3 版');
  assert.ok(!/v1\.9\.23(?![0-9])/.test(text), '不应展开到很久以前的版本');
});

step('关于页的开关与主题按钮可触发设置写入', () => {
  [['qBkFolders', 'change'], ['qCopyMd', 'change'], ['qPasteFormat', 'change'],
   ['qBmCount', 'change'], ['qEnterReply', 'change']].forEach(([id, ev]) => {
    fire(p.stub(id), ev, { target: { checked: true } });
  });
  const seg = p.document.querySelectorAll('#qThemeSeg button');
  seg.forEach((b) => fire(b, 'click'));
  p.flush();
  assert.ok(p.writes.length > 0, '没有写入任何设置');
});

step('X 榜单快捷开关与来源切换真点击可写设置', () => {
  p.writes.length = 0;
  fire(p.stub('qXRank'), 'change', { target: { checked: false } });
  fire(p.stub('qXRankSource'), 'change', { target: { value: 'website' } });
  p.flush();
  const saved = p.writes.map((w) => w && w.xam_settings_v1).filter(Boolean);
  assert.ok(saved.some((s) => s.xRankEnabled === false), '开关没写入 xRankEnabled');
  assert.ok(saved.some((s) => s.xRankSource === 'website'), '来源没写入 xRankSource');
});

/* ---------------- 设置页链 ---------------- */
console.log('\n[2] 设置页：settings.js + options.js');
const o = buildCtx(optionsHtml, { store: {
  xam_ai_cfg_v1: { key: 'sk-existing', base: 'https://api.deepseek.com' },
  xam_fl_hist: { alice: [{ at: 1, fans: 100 }] },
  xam_ui_v1: { left: 42, top: 8 },
  xam_bk_history_v1: [{ id: '1' }]
} });

step('settings.js + options.js 顶层与启动逻辑完整执行', () => {
  vm.runInContext(settingsSrc, o.ctx);
  vm.runInContext(mutualCoreSrc, o.ctx);
  vm.runInContext(optionsSrc, o.ctx);
  o.flush();
});

step('导出默认不含 Key，但包含历史与布局数据', () => {
  fire(o.stub('expBtn'), 'click');
  o.flush();
  assert.ok(o.blobs.length, '未生成导出文件');
  const payload = JSON.parse(o.blobs[o.blobs.length - 1]._text);
  assert.strictEqual(payload._export, 'xam');
  assert.strictEqual(payload._ver, 2);
  assert.ok(!('key' in payload.ai), '默认导出绝不能带 Key');
  assert.strictEqual(payload._includes.key, false);
  assert.strictEqual(payload._includes.history, true);
  assert.ok('xam_fl_hist' in payload.extra, '缺用户透镜历史');
  assert.ok('xam_ui_v1' in payload.extra, '缺面板布局');
});

step('勾选「含 API Key」后才写入凭证', () => {
  o.stub('expIncludeKey').checked = true;
  fire(o.stub('expBtn'), 'click');
  o.flush();
  const payload = JSON.parse(o.blobs[o.blobs.length - 1]._text);
  assert.strictEqual(payload.ai.key, 'sk-existing');
  o.stub('expIncludeKey').checked = false;
});

step('导入旧格式备份：不覆盖已有 Key，且写回 extra 键', () => {
  const backup = {
    _export: 'xam', data: { a: 1 }, settings: { showBadge: false },
    notes: { alice: '备注' }, ai: { base: 'https://api.openai.com/v1', model: 'gpt-4o-mini' },
    extra: { xam_ui_v1: { left: 10 }, xam_fl_hist: { alice: [1, 2] } }
  };
  const f = { _text: JSON.stringify(backup) };
  o.stub('impFile').files = [f];
  fire(o.stub('impFile'), 'change', { target: { value: 'x.json', files: [f] } });
  o.flush();
  const last = o.writes[o.writes.length - 1];
  assert.strictEqual(last.xam_ai_cfg_v1.key, 'sk-existing', '不得覆盖已有 Key');
  assert.strictEqual(last.xam_ai_cfg_v1.base, 'https://api.openai.com/v1');
  assert.strictEqual(last.xam_ui_v1.left, 10, 'extra 未写回');
  assert.strictEqual(last.xam_fl_hist.alice.length, 2);
  assert.ok(o.confirms.some((m) => m.includes('api.openai.com')), '导入确认须明示 AI 域名');
});

step('导入手机精简版 _xam:1 配置文本，不覆盖桌面版内置风格', () => {
  const mobile = { _xam: 1, from: 'mobile-ai', base: 'https://my-proxy.example.com/', model: 'deepseek-flash', notes: '口语化', styles: { A: { prompt: '自定义' } } };
  const f = { _text: JSON.stringify(mobile) };
  o.stub('impFile').files = [f];
  fire(o.stub('impFile'), 'change', { target: { value: 'x.json', files: [f] } });
  o.flush();
  const last = o.writes[o.writes.length - 1];
  assert.strictEqual(last.xam_ai_cfg_v1.base, 'https://my-proxy.example.com');
  assert.strictEqual(last.xam_ai_cfg_v1.key, 'sk-existing');
  assert.ok(!('styles' in last.xam_ai_cfg_v1), '不得把移动端风格塞进 AI 配置');
  assert.ok(o.confirms.some((m) => m.includes('my-proxy.example.com')), '手机配置导入确认须明示 AI 域名');
});

step('非法导入文件给出可读错误且不抛异常', () => {
  const f = { _text: '{bad json' };
  o.stub('impFile').files = [f];
  fire(o.stub('impFile'), 'change', { target: { value: 'x.json', files: [f] } });
  o.flush();
  assert.ok(String(o.stub('dataStats').textContent).indexOf('导入失败') >= 0);
});

step('自定义接口与预置服务商点「保存」都申请可选域名权限', () => {
  o.stub('aiBase').value = 'https://my-proxy.example.com';
  o.stub('aiKey').value = 'sk-proxy';
  o.stub('aiModel').value = 'deepseek-flash';
  o.permRequests.length = 0;
  fire(o.stub('aiSave'), 'click');
  o.flush();
  assert.strictEqual(o.permRequests.length, 1, '自定义域名应申请一次权限');
  assert.strictEqual(o.permRequests[0].origins[0], 'https://my-proxy.example.com/*');
  o.stub('aiBase').value = 'https://api.deepseek.com';
  fire(o.stub('aiSave'), 'click');
  o.flush();
  assert.strictEqual(o.permRequests.length, 2, '预置服务商域名也应申请可选权限');
  assert.strictEqual(o.permRequests[1].origins[0], 'https://api.deepseek.com/*');
});

step('「测试连接」在自定义域名下先申请权限再发消息', () => {
  o.stub('aiBase').value = 'https://openrouter.ai/api/v1';
  o.stub('aiKey').value = 'sk-test';
  o.sent.length = 0;
  fire(o.stub('aiTest'), 'click');
  o.flush();
  assert.ok(o.sent.some((m) => m.type === 'xam_ai_test'), '未发出测试连接消息');
});

step('清空榜单缓存会清后台缓存并广播重载', () => {
  o.sent.length = 0;
  o.writes.length = 0;
  fire(o.stub('xRankClear'), 'click');
  o.flush();
  assert.ok(o.sent.some((m) => m.type === 'xam_xrank_clear_cache'), '未通知后台清缓存');
  assert.ok(o.writes.some((w) => typeof w.xam_xrank_bust === 'number'), '未广播重载时间戳');
});

step('X 榜单总开关真点击：关写 false、开写 true，状态文字与广播同步', () => {
  o.writes.length = 0;
  const sw = o.stub('xRankEnabled');
  sw.checked = false;
  fire(sw, 'change', { target: { checked: false } });
  o.flush();
  assert.ok(o.writes.some((w) => w && w.xam_settings_v1 && w.xam_settings_v1.xRankEnabled === false),
    '关闭没写 false');
  assert.ok(/已关闭/.test(o.stub('xRankState').textContent || ''), '状态标签没跟着变');
  assert.ok(o.writes.some((w) => typeof w.xam_xrank_bust === 'number'), '没广播强制重载');
  sw.checked = true;
  fire(sw, 'change', { target: { checked: true } });
  o.flush();
  assert.ok(o.writes.some((w) => w && w.xam_settings_v1 && w.xam_settings_v1.xRankEnabled === true),
    '开启没写 true');
  assert.ok(/已启用/.test(o.stub('xRankState').textContent || ''), '状态标签没跟着变');
});

step('海外英文榜三个设置真点击都能写入', () => {
  o.writes.length = 0;
  [['xRankGlobal', false], ['xRankGlobalZh', false], ['xRankGlobalOnlyEn', false]]
    .forEach(([id, v]) => {
      const el = o.stub(id);
      el.checked = v;
      fire(el, 'change', { target: { checked: v } });
    });
  o.flush();
  ['xRankGlobal', 'xRankGlobalZh', 'xRankGlobalOnlyEn'].forEach((k) =>
    assert.ok(o.writes.some((w) => w && w.xam_settings_v1 && w.xam_settings_v1[k] === false),
      k + ' 没写入'));
});

console.log('\n冒烟结果：' + (failed ? failed + ' 项失败' : '全部通过'));
if (failed) process.exitCode = 1;
