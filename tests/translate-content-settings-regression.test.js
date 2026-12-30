/* v1.9.59 回归测试：回复框「中译英」按钮
 *  需求：回复框旁 AI 按钮旁边加「中译英」，一键把回复框内容转英文，
 *        并且要和推文翻译按钮整合（同一套引擎，不重复造轮子）。
 *  覆盖：translate.js 对外导出 window.XAM.translateText（真跑 vm 验证）、
 *        引擎复用与设置不冲突、content.js 按钮挂载/位置/委托/写回链路、
 *        trReplyBtn 设置项（默认 + 归一 + 设置页回填绑定）、版本同步。
 *  跑法：node tests/translate-content-settings-regression.test.js
 */
'use strict';
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const vm = require('vm');

const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8').replace(/\r\n/g, '\n');

const manifest = JSON.parse(read('manifest.json'));
const tr = read('src/translate.js');
const content = read('src/content.js');
const settingsJs = read('src/settings.js');
const optionsHtml = read('src/options.html');
const optionsJs = read('src/options.js');
const README = read('README.md');
const CHANGELOG = read('CHANGELOG.md');
const STORE = read('LISTING.md');
const popupJs = read('src/popup.js');

let pass = 0, fail = 0;
const queue = [];
let running = false;
function t(name, fn) { queue.push([name, fn]); if (!running) { running = true; runQueue(); } }
function runQueue() {
  if (!queue.length) {
    console.log('\n合计：' + pass + ' 通过，' + fail + ' 失败');
    if (fail) process.exitCode = 1;
    return;
  }
  const [name, fn] = queue.shift();
  Promise.resolve().then(fn).then(
    () => { pass++; console.log('  ✓ ' + name); },
    (e) => { fail++; console.log('  ✗ ' + name + '\n    ' + (e && e.message ? e.message : e)); }
  ).then(runQueue);
}

/* ---------- ① translate.js 对外 API（在 vm 里真执行整个文件） ---------- */

// 把整个 translate.js 跑起来：mock 掉 window/document/chrome，
// 只为了验证「导出确实存在、且不破坏 window.XAM.settings」以及真实调用路径。
function bootTranslate(engine, capture) {
  const apiCalls = [];
  const settings = {
    trEnabled: true,
    trReplyBtn: true,
    trEngine: engine,
    trTarget: 'zh-Hans',
    getSettings(cb) { cb(this); },
    onSettings() {},
  };
  const win = {
    XAM: { settings },              // content.js 早已拿到的那个对象
    __xamTranslate: false,
    addEventListener() {},
    postMessage() {},
    scrollY: 0,
  };
  const doc = {
    documentElement: { appendChild() {} },
    head: { appendChild() {} },
    body: { backgroundColor: 'rgb(255,255,255)' },
    querySelectorAll() { const a = []; a.forEach = Array.prototype.forEach; return a; },
    querySelector() { return null; },
    getElementById() { return null; },
    createElement() {
      const el = { style: {}, dataset: {}, classList: { add() {}, remove() {}, contains() { return false; } } };
      el.setAttribute = () => {};
      el.appendChild = () => {};
      el.addEventListener = () => {};
      el.remove = () => {};
      el.querySelector = () => null;
      el.querySelectorAll = () => [];
      el.getBoundingClientRect = () => ({ top: 0, left: 0, width: 0, height: 0 });
      return el;
    },
    addEventListener() {},
  };
  const chrome = {
    storage: { local: { get(k, cb) { cb({}); }, set() {} } },
    runtime: {
      lastError: undefined,
      sendMessage(msg, cb) { apiCalls.push(msg); if (capture) capture.push(msg); if (cb) cb({ ok: true, text: 'Hello world', by: 'AI' }); },
    },
  };
  const sandbox = {
    window: win,
    self: {},
    document: doc,
    chrome,
    console: { log() {}, warn() {}, error() {} },
    setTimeout: (fn) => 0,        // 不真起定时器：扫描循环与本测试无关
    clearTimeout: () => {},
    setInterval: () => 0,
    MutationObserver: class { observe() {} disconnect() {} },
    Promise, Map, Array, Object, String, JSON, Date, Math, RegExp, Number,
    location: { pathname: '/home' }, // S5-03 现行 translate.js 启动即读 location.pathname
  };
  vm.runInNewContext(tr, sandbox, { filename: 'translate.js' });
  return { win, apiCalls, settings };
}

t('translate.js 导出 window.XAM.translateText，且不覆盖已有的 window.XAM.settings', () => {
  const { win, settings } = bootTranslate('ai');
  assert.strictEqual(typeof win.XAM.translateText, 'function', '没导出 translateText');
  assert.strictEqual(win.XAM.settings, settings, 'window.XAM 被整体覆盖，content.js 会拿不到 settings');
});

t('translateText("") 直接拒绝，不发任何请求', async () => {
  const { win, apiCalls } = bootTranslate('ai');
  let err = null;
  try { await win.XAM.translateText('   ', 'en'); } catch (e) { err = e; }
  assert.ok(err && /内容为空/.test(err.message), '空内容未按预期拒绝');
  assert.strictEqual(apiCalls.length, 0, '空内容不应发请求');
});

t('translateText 复用 AI 通道，目标语言英文进提示词（真执行）', async () => {
  const { win, apiCalls } = bootTranslate('ai');
  const r = await win.XAM.translateText('你好，这个话题很有意思', 'en');
  assert.strictEqual(r.text, 'Hello world');
  assert.strictEqual(r.by, 'AI');
  assert.strictEqual(apiCalls.length, 1);
  assert.strictEqual(apiCalls[0].type, 'xam_ai');
  assert.ok(/English/.test(apiCalls[0].payload.system), '提示词里目标语言不是 English：' + apiCalls[0].payload.system);
  assert.ok(apiCalls[0].payload.maxTokens > 0 && apiCalls[0].payload.maxTokens <= 1200, '输出预算异常');
});

t('translateText 默认目标语言为 en（不传第二参也能用）', async () => {
  const { win, apiCalls } = bootTranslate('ai');
  await win.XAM.translateText('中文一句');
  assert.ok(/English/.test(apiCalls[0].payload.system));
});

t('auto 模式：本地不可用时静默回退 AI，不抛错', async () => {
  const { win, apiCalls } = bootTranslate('auto');
  const r = await win.XAM.translateText('今天天气不错', 'en');
  assert.strictEqual(r.by, 'AI');
  assert.strictEqual(apiCalls.length, 1);
});

/* ---------- ② content.js 按钮 ---------- */

t('回复框按钮齐全：class / 文案 / 挂载 / 委托 / 写入', () => {
  for (const k of ['a2eRun', 'decorateA2eBtn', "'xam-a2e-btn'", "'中译英'",
    "closest('.xam-a2e-btn')", 'function decorateToolbars()']) {
    assert.ok(content.indexOf(k) >= 0, '缺：' + k);
  }
});

t('按钮走的是统一翻译引擎，没有另写一套 AI 调用', () => {
  const i = content.indexOf('async function a2eRun(');
  assert.ok(i >= 0, '缺 a2eRun');
  const seg = content.slice(i, content.indexOf('// 事件委托：React 重渲染', i));
  assert.ok(seg.indexOf('window.XAM.translateText') >= 0, '没有调用 translate.js 导出的 translateText');
  assert.ok(seg.indexOf('api(src, a2eTarget(), { mode: a2eMode() })') >= 0, '未走共用目标语言+模式'); // v1.9.149
  assert.strictEqual(seg.indexOf('xam_ai'), -1, 'a2eRun 里不该自己发 xam_ai（应复用引擎）');
  assert.strictEqual(seg.indexOf('api.deepseek'), -1, 'a2eRun 里不该出现接口地址');
});

t('写回编辑器复用 replaceEditorText（单通道 paste，不叠加）', () => {
  const i = content.indexOf('async function a2eRun(');
  const seg = content.slice(i, content.indexOf('// 事件委托：React 重渲染', i));
  assert.ok(seg.indexOf('replaceEditorText(() => findReplyEditor(bar), out') >= 0, '没有用 replaceEditorText 替换');
  assert.ok(seg.indexOf('__XAM_INSERTING') >= 0, '没有与 AI 草稿共用插入锁');
  assert.ok(seg.indexOf('copyDraft(out') >= 0, '替换失败时没有退回剪贴板');
});

t('替换前把原文留在剪贴板（可反悔）', () => {
  const i = content.indexOf('async function a2eRun(');
  const seg = content.slice(i, content.indexOf('// 事件委托：React 重渲染', i));
  const iClip = seg.indexOf('copyTextShared(src)'); // S5-03 原文备份改走共用复制通道
  const iReplace = seg.indexOf('replaceEditorText(');
  assert.ok(iClip >= 0, '没有复制原文');
  assert.ok(iClip < iReplace, '必须先复制原文再替换，否则替换后拿不到原文');
});

t('翻译期间用户继续编辑则不覆盖（只把译文丢进剪贴板）', () => {
  const i = content.indexOf('async function a2eRun(');
  const seg = content.slice(i, content.indexOf('// 事件委托：React 重渲染', i));
  assert.ok(seg.indexOf('nowSrc !== src') >= 0, '缺「内容已变化」判断');
  const iCheck = seg.indexOf('nowSrc !== src');
  const iReplace = seg.indexOf('replaceEditorText(');
  assert.ok(iCheck < iReplace, '内容变化判断必须在替换之前');
  assert.ok(seg.indexOf('copyDraft(out') > iCheck, '内容变化时应把译文交给剪贴板');
});

t('空回复框 / 无中文 / 模块未就绪都不发请求', () => {
  const i = content.indexOf('async function a2eRun(');
  const seg = content.slice(i, content.indexOf('// 事件委托：React 重渲染', i));
  assert.ok(seg.indexOf("if (!src)") >= 0, '缺空内容判断');
  assert.ok(seg.indexOf('\\u3400-\\u9fff') >= 0, '缺中文判断');
  assert.ok(seg.indexOf("typeof api !== 'function'") >= 0, '缺模块未就绪判断');
  // 三个早退都必须发生在调用 api 之前
  assert.ok(seg.indexOf("if (!src)") < seg.indexOf('await api('), '空内容判断在调用之后');
  assert.ok(seg.indexOf('\\u3400-\\u9fff') < seg.indexOf('await api('), '中文判断在调用之后');
});

t('回复框与发帖框都挂，且受 trReplyBtn 控制（v1.9.61）', () => {
  const i = content.indexOf('function decorateA2eBtn(');
  assert.ok(i >= 0, '缺 decorateA2eBtn');
  const seg = content.slice(i, i + 700);
  assert.strictEqual(seg.indexOf("mode === 'reply'"), -1, '不应再限定只有回复框显示（v1.9.61 起发帖框也挂）');
  assert.ok(seg.indexOf('trReplyBtn !== false') >= 0, '缺设置开关判定');
  assert.ok(seg.indexOf('.xam-a2e-btn\').remove()') >= 0 || seg.indexOf("has.remove()") >= 0, '关掉开关时没有移除按钮');
});

t('位置在按钮行内：润色之后、AI写稿之前（S5-03 行内可增钮，只守相对顺序）', () => {
  const m = content.match(/COMPOSER_ROW_ORDER = \[([^\]]+)\]/);
  assert.ok(m, '缺 COMPOSER_ROW_ORDER');
  const order = m[1].split(',').map((x) => x.trim().replace(/^'|'$/g, ''));
  assert.ok(order.indexOf('.xam-polish-btn') < order.indexOf('.xam-a2e-btn') &&
    order.indexOf('.xam-a2e-btn') < order.indexOf('.xam-ai-btn'), '中译英相对顺序不对：' + order.join(','));
  const i = content.indexOf('function decorateA2eBtn(');
  const seg = content.slice(i, i + 900);
  assert.ok(seg.indexOf('composerBoxOf(bar)') >= 0, '未按 composer 范围查重');
});

t('decorateToolbars 不再因 AI 按钮已存在就跳过整条工具栏', () => {
  const i = content.indexOf('function decorateToolbars()');
  const seg = content.slice(i, content.indexOf('function decorateAiBtn(', i));
  assert.strictEqual(seg.indexOf("if (bar.querySelector('.xam-ai-btn')) continue"), -1,
    '整条 continue 会导致中译英按钮永远挂不上');
  assert.ok(seg.indexOf('decorateAiBtn(bar, mode)') >= 0, '没调用 decorateAiBtn');
  assert.ok(seg.indexOf('decorateA2eBtn(bar, mode)') >= 0, '没调用 decorateA2eBtn');
});
