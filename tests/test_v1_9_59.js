/* v1.9.59 回归测试：回复框「中译英」按钮
 *  需求：回复框旁 AI 按钮旁边加「中译英」，一键把回复框内容转英文，
 *        并且要和推文翻译按钮整合（同一套引擎，不重复造轮子）。
 *  覆盖：translate.js 对外导出 window.XAM.translateText（真跑 vm 验证）、
 *        引擎复用与设置不冲突、content.js 按钮挂载/位置/委托/写回链路、
 *        trReplyBtn 设置项（默认 + 归一 + 设置页回填绑定）、版本同步。
 *  跑法：node tests/test_v1_9_59.js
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
const STORE = read('STORE.md');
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
  const seg = content.slice(i, content.indexOf('// 事件委托（原因同 AI 按钮）', i));
  assert.ok(seg.indexOf('window.XAM.translateText') >= 0, '没有调用 translate.js 导出的 translateText');
  assert.ok(seg.indexOf('api(src, a2eTarget(), { mode: a2eMode() })') >= 0, '未走共用目标语言+模式'); // v1.9.149
  assert.strictEqual(seg.indexOf('xam_ai'), -1, 'a2eRun 里不该自己发 xam_ai（应复用引擎）');
  assert.strictEqual(seg.indexOf('api.deepseek'), -1, 'a2eRun 里不该出现接口地址');
});

t('写回编辑器复用 replaceEditorText（单通道 paste，不叠加）', () => {
  const i = content.indexOf('async function a2eRun(');
  const seg = content.slice(i, content.indexOf('// 事件委托（原因同 AI 按钮）', i));
  assert.ok(seg.indexOf('replaceEditorText(() => findReplyEditor(bar), out') >= 0, '没有用 replaceEditorText 替换');
  assert.ok(seg.indexOf('__XAM_INSERTING') >= 0, '没有与 AI 草稿共用插入锁');
  assert.ok(seg.indexOf('copyDraft(out') >= 0, '替换失败时没有退回剪贴板');
});

t('替换前把原文留在剪贴板（可反悔）', () => {
  const i = content.indexOf('async function a2eRun(');
  const seg = content.slice(i, content.indexOf('// 事件委托（原因同 AI 按钮）', i));
  const iClip = seg.indexOf('navigator.clipboard.writeText(src)');
  const iReplace = seg.indexOf('replaceEditorText(');
  assert.ok(iClip >= 0, '没有复制原文');
  assert.ok(iClip < iReplace, '必须先复制原文再替换，否则替换后拿不到原文');
});

t('翻译期间用户继续编辑则不覆盖（只把译文丢进剪贴板）', () => {
  const i = content.indexOf('async function a2eRun(');
  const seg = content.slice(i, content.indexOf('// 事件委托（原因同 AI 按钮）', i));
  assert.ok(seg.indexOf('nowSrc !== src') >= 0, '缺「内容已变化」判断');
  const iCheck = seg.indexOf('nowSrc !== src');
  const iReplace = seg.indexOf('replaceEditorText(');
  assert.ok(iCheck < iReplace, '内容变化判断必须在替换之前');
  assert.ok(seg.indexOf('copyDraft(out') > iCheck, '内容变化时应把译文交给剪贴板');
});

t('空回复框 / 无中文 / 模块未就绪都不发请求', () => {
  const i = content.indexOf('async function a2eRun(');
  const seg = content.slice(i, content.indexOf('// 事件委托（原因同 AI 按钮）', i));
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

t('位置紧贴 AI 按钮左侧（先找 .xam-ai-btn 作为锚点）', () => {
  const i = content.indexOf('function decorateA2eBtn(');
  const seg = content.slice(i, i + 1400);
  const iAi = seg.indexOf("bar.querySelector('.xam-ai-btn')");
  const iSend = seg.indexOf('tweetButton');
  assert.ok(iAi >= 0, '没有以 AI 按钮为锚点');
  assert.ok(iSend > iAi, '应优先锚定 AI 按钮，找不到才退到发送按钮');
  assert.ok(seg.indexOf('bar.insertBefore(btn, anchor)') >= 0, '没有插入到锚点之前（会跑到 AI 右边）');
});

t('decorateToolbars 不再因 AI 按钮已存在就跳过整条工具栏', () => {
  const i = content.indexOf('function decorateToolbars()');
  const seg = content.slice(i, content.indexOf('function decorateAiBtn(', i));
  assert.strictEqual(seg.indexOf("if (bar.querySelector('.xam-ai-btn')) continue"), -1,
    '整条 continue 会导致中译英按钮永远挂不上');
  assert.ok(seg.indexOf('decorateAiBtn(bar, mode)') >= 0, '没调用 decorateAiBtn');
  assert.ok(seg.indexOf('decorateA2eBtn(bar, mode)') >= 0, '没调用 decorateA2eBtn');
});

t('按钮配色随主题切换，且与 AI 按钮同款（v1.9.68 修订：CSS 变量 token 化）', () => {
  assert.ok(content.indexOf('function a2eBtnColors(dark)') >= 0, '缺主题配色函数');
  const i = content.indexOf('function a2eBtnColors(');
  const seg = content.slice(i, i + 400);
  // 旧断言查写死的具体颜色值；现在颜色交给 --xam-* token，
  // 这样 X 切主题只需改 <html data-xam-theme>，已挂载按钮无需重建即可跟随。
  assert.ok(seg.indexOf('var(--xam-pill-bg)') >= 0, '背景色应走 pill token');
  assert.ok(seg.indexOf('var(--xam-pill-fg)') >= 0, '文字色应走 pill token');
  assert.ok(seg.indexOf('border:1px solid') === -1, '不应再是描边样式（已与 AI 按钮统一为实心）');
  assert.ok(content.indexOf('html[data-xam-theme="dark"]') >= 0, '缺深色主题 token 定义');
  assert.ok(content.indexOf('function syncXamTheme()') >= 0, '缺主题同步入口');
  assert.ok(content.indexOf('function aiBtnColors(dark)') >= 0, 'AI 按钮配色函数仍在');
  assert.ok(content.indexOf('var(--xam-icon)') >= 0, '微博按钮应走图标 token');
  assert.ok(content.indexOf(':focus-visible') >= 0, '缺键盘焦点环');
  // 基础 CSS 直接派生自 AI 按钮 CSS，保证以后改 AI 按钮这里自动跟随
  assert.ok(content.indexOf("A2E_BTN_CSS = AI_BTN_CSS.replace('margin-left:8px;', '')") >= 0,
    'A2E_BTN_CSS 应派生自 AI_BTN_CSS');
  assert.ok(content.indexOf('.xam-ai-btn:hover,.xam-a2e-btn:hover') >= 0, '缺统一的 hover 样式');
});

/* ---------- ③ 设置项 ---------- */

t('settings 默认开 + 归一化（老配置缺字段也视为开）', () => {
  assert.ok(settingsJs.indexOf('trReplyBtn: true') >= 0, '缺默认值');
  assert.ok(settingsJs.indexOf('s.trReplyBtn = s.trReplyBtn !== false') >= 0, '缺归一化');
});

t('设置页：开关控件 + 导航改名「翻译」+ 回填与绑定', () => {
  assert.ok(optionsHtml.indexOf('id="trReplyBtn"') >= 0, '缺开关控件');
  assert.ok(optionsHtml.indexOf('在输入框旁显示翻译按钮') >= 0, '缺分组说明'); // v1.9.149 改名
  assert.ok(optionsJs.indexOf("$('trReplyBtn').checked = s.trReplyBtn !== false") >= 0, '缺回填');
  assert.ok(optionsJs.indexOf("bindToggle('trReplyBtn', 'trReplyBtn')") >= 0, '缺绑定');
  assert.ok(optionsJs.indexOf("'推文翻译', '数据管理'") >= 0, 'GROUP_NAMES 未改成「推文翻译/数据管理」（v1.9.122 再改名；v1.9.155 中间插入评论巡检组）');
  assert.ok(optionsHtml.indexOf('>推文翻译</a>') >= 0, '侧栏入口文案未改');
});

/* ---------- ④ 不越界 ---------- */

t('本次为纯前端功能：权限与内容脚本段数均未变', () => {
  assert.strictEqual(manifest.content_scripts.length, 4);
  assert.ok(manifest.content_scripts[3].js.indexOf('src/translate.js') >= 0);
  assert.deepStrictEqual(manifest.permissions, ['storage', 'unlimitedStorage', 'downloads'],
    'permissions 被改动了（本功能不该新增权限）');
  // 中译英只复用现有 AI 通道，不新增任何站点权限
  assert.ok(manifest.host_permissions.every((h) => h.indexOf('translator') === -1 && h.indexOf('googleapis') === -1),
    '不应新增翻译站点权限');
});

/* ---------- ⑤ 版本与文档 ---------- */

t('版本 v1.9.71：manifest / CHANGELOG 首项 / 弹窗 / README / STORE', () => {
  const V = manifest.version;
  assert.ok(/^1\.9\.\d+$/.test(V), '版本号格式不对');
  const heads = CHANGELOG.match(/^## v\d+\.\d+\.\d+/gm) || [];
  assert.strictEqual(heads[0], '## v' + V);
  assert.ok(CHANGELOG.indexOf('中译英') >= 0, 'CHANGELOG 缺功能说明');
  assert.ok(popupJs.indexOf("'v" + V + "'") >= 0, '弹窗更新说明缺少当前版本');
  assert.ok(popupJs.indexOf("'v" + V + "'") >= 0, '弹窗更新说明缺少当前版本');
  assert.ok(README.indexOf('**当前版本 v' + V + '**') >= 0);
  assert.ok(README.indexOf('输入框「中译英」（v1.9.59，v1.9.61 起发帖框也支持）') >= 0, 'README 缺功能条目');
  assert.ok(STORE.indexOf('x-helper-store-v' + V + '.zip') >= 0);
  assert.ok(STORE.indexOf('x-helper-store-v' + V + '.zip') >= 0);
});

runQueue();
