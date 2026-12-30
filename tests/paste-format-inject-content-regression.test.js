/* v1.9.46 回归测试：复制 X 长文后粘贴进发布框保留换行分段
 *  背景：X 用 Lexical 受控编辑器，纯文本里的 \n 进 TextNode 不会渲染成新行，
 *        长文复制后粘贴会被压成一坨。用户表示不愿做控制台实验，改为「照旧
 *        复制、照旧粘贴、扩展后台自动修」的形态。
 *  实现：src/paste-format.js 两个 world 共用纯逻辑；inject.js 在 paste 的
 *        capture 阶段补 text/html 后重派发，失败有纯文本兜底；分享菜单增加
 *        可选的「复制原文（保留排版）」入口；设置项可一键关闭。
 *  跑法：node tests/paste-format-inject-content-regression.test.js
 */
'use strict';
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const vm = require('vm');

const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8').replace(/\r\n/g, '\n');
const pfSrc = read('src/paste-format.js');
const inject = read('src/inject.js');
const content = read('src/content.js');
const settings = read('src/settings.js');
const optionsHtml = read('src/options.html');
const optionsJs = read('src/options.js');
const popupHtml = read('src/popup.html');
const popupJs = read('src/popup.js');
const README = read('README.md');
const manifest = JSON.parse(read('manifest.json'));

let pass = 0, fail = 0;
const queue = [];
let running = false;
function t(name, fn) {
  queue.push([name, fn]);
  if (!running) { running = true; runQueue(); }
}
function runQueue() {
  if (!queue.length) {
    console.log('\n合计：' + pass + ' 通过，' + fail + ' 失败');
    if (fail) process.exitCode = 1;
    return;
  }
  const [name, fn] = queue.shift();
  Promise.resolve().then(() => fn()).then(() => {
    pass++; console.log('  ✓ ' + name); runQueue();
  }).catch((e) => {
    fail++; console.log('  ✗ ' + name + '\n    ' + (e && e.message)); runQueue();
  });
}

function slice(src, from, to) {
  const a = src.indexOf(from);
  assert.ok(a >= 0, '源码里找不到片段起点：' + from);
  const b = src.indexOf(to, a);
  assert.ok(b > a, '源码里找不到片段终点：' + to);
  return src.slice(a, b);
}

/* ---------- ① vm 真实执行共用纯逻辑 ---------- */
const pfCtx = { console };
vm.createContext(pfCtx);
vm.runInContext(pfSrc, pfCtx);
const PF = pfCtx.XAM.PasteFormat;

console.log('\n[1] paste-format.js 纯逻辑');

t('模块同时挂到 globalThis.XAM.PasteFormat，七个 API 齐全', () => {
  assert.ok(PF, '未导出 PasteFormat');
  ['escHtml', 'toHtml', 'blockCount', 'hasBlockHtml', 'newlineCount', 'shouldFix'].forEach((k) => {
    assert.strictEqual(typeof PF[k], 'function', '缺 ' + k);
  });
  assert.strictEqual(PF.MAX_LEN, 20000);
});

t('escHtml 转义 & < > " \' 五种字符，且不改动普通中文', () => {
  assert.strictEqual(PF.escHtml('a&b<c>d"e\'f'),
    'a&amp;b&lt;c&gt;d&quot;e&#39;f');
  assert.strictEqual(PF.escHtml('中文 123'), '中文 123');
  assert.strictEqual(PF.escHtml(null), '');
});

t('toHtml 逐行包 div，空行用 <br>，CRLF 归一', () => {
  assert.strictEqual(PF.toHtml('AAA'), '<div>AAA</div>');
  assert.strictEqual(PF.toHtml('AAA\nBBB\n\nCCC'),
    '<div>AAA</div><div>BBB</div><div><br></div><div>CCC</div>');
  assert.strictEqual(PF.toHtml('A\r\nB\rC'),
    '<div>A</div><div>B</div><div>C</div>');
});

t('toHtml 转义 HTML，不会把推文里的 <script> 变成真节点', () => {
  const h = PF.toHtml('<script>alert(1)</script>\n下一行 & 结束');
  assert.ok(h.indexOf('&lt;script&gt;') >= 0, '未转义标签');
  assert.ok(h.indexOf('<script>') < 0, '出现真实 script 标签');
  assert.ok(h.indexOf('&amp;') >= 0, '未转义 &');
  assert.ok(/^<div>/.test(h) && /<\/div>$/.test(h), '结构应为 div 序列');
});

t('blockCount / hasBlockHtml / newlineCount 判定', () => {
  assert.strictEqual(PF.blockCount('<div>a</div><div>b</div>'), 2);
  assert.strictEqual(PF.blockCount('a<br>b<BR>c'), 2);
  assert.strictEqual(PF.blockCount('<span>纯行内</span>'), 0);
  assert.strictEqual(PF.hasBlockHtml('<p>x</p>'), true);
  assert.strictEqual(PF.hasBlockHtml('<span>x</span>'), false);
  assert.strictEqual(PF.newlineCount('a\nb\n\nc'), 3);
  assert.strictEqual(PF.newlineCount('a\r\nb'), 2);
});

const base = () => ({
  enabled: true, fixed: false, defaultPrevented: false, isComposer: true,
  types: ['text/plain'], files: 0, plain: 'AAA\nBBB\n\nCCC', html: ''
});

t('shouldFix：典型长文纯文本粘贴 → 接管', () => {
  assert.strictEqual(PF.shouldFix(base()), true);
});

t('shouldFix：设置关 / 重派发标记 / 已被处理 / 非编辑框 → 全部放行', () => {
  assert.strictEqual(PF.shouldFix(Object.assign(base(), { enabled: false })), false);
  assert.strictEqual(PF.shouldFix(Object.assign(base(), { fixed: true })), false);
  assert.strictEqual(PF.shouldFix(Object.assign(base(), { defaultPrevented: true })), false);
  assert.strictEqual(PF.shouldFix(Object.assign(base(), { isComposer: false })), false);
  assert.strictEqual(PF.shouldFix(null), false);
});

t('shouldFix：图片 / 文件粘贴一律放行，不破坏媒体粘贴', () => {
  assert.strictEqual(PF.shouldFix(Object.assign(base(), { files: 1 })), false);
  assert.strictEqual(PF.shouldFix(Object.assign(base(), {
    types: ['text/plain', 'Files']
  })), false);
});

t('shouldFix：无换行 / 超长文本 → 放行', () => {
  assert.strictEqual(PF.shouldFix(Object.assign(base(), { plain: '只有一行' })), false);
  assert.strictEqual(PF.shouldFix(Object.assign(base(), {
    plain: 'x\n'.repeat(12000)
  })), false);
});

t('shouldFix：剪贴板自带 HTML 的块数够表达换行 → 放行（不覆盖富文本）', () => {
  assert.strictEqual(PF.shouldFix(Object.assign(base(), {
    html: '<div>AAA</div><div>BBB</div><div><br></div><div>CCC</div>'
  })), false);
});

t('shouldFix：自带 HTML 只有 1 个块但纯文本有 3 个换行 → 仍然接管', () => {
  assert.strictEqual(PF.shouldFix(Object.assign(base(), {
    html: '<span>AAA BBB CCC</span><br>'
  })), true);
});

/* ---------- ② vm 切片真实执行 inject.js 的 paste 拦截 ---------- */
const pasteBlock = slice(inject,
  "  const PF_CFG = '__XAM_PASTE_CFG__';",
  "  window.addEventListener('pagehide', flush);");

function mkPasteCtx() {
  const state = { paste: null, message: [], dispatched: [], timers: [], stopped: false };
  const win = {
    XAM: {},
    addEventListener: (type, fn) => { if (type === 'message') state.message.push(fn); }
  };
  class DT {
    constructor() { this.data = {}; this.types = []; }
    setData(k, v) { this.data[k] = String(v); if (this.types.indexOf(k) < 0) this.types.push(k); }
    getData(k) { return this.data[k] || ''; }
  }
  class CE {
    constructor(type, init) {
      this.type = type; this.clipboardData = init.clipboardData;
      this.bubbles = init.bubbles; this.cancelable = init.cancelable;
    }
  }
  const ctx = {
    console, window: win, P: require(path.join(root, 'src/parse-core.js')),
    document: { addEventListener: (type, fn) => { if (type === 'paste') state.paste = fn; } },
    DataTransfer: DT, ClipboardEvent: CE,
    setTimeout: (fn, ms) => { state.timers.push({ fn, ms }); }
  };
  vm.createContext(ctx);
  vm.runInContext(pfSrc, ctx);
  vm.runInContext('window.XAM = globalThis.XAM;', ctx);
  vm.runInContext(pasteBlock, ctx);
  assert.strictEqual(typeof state.paste, 'function', '未注册 capture 阶段 paste 监听');
  return { ctx, state, win };
}

function mkEvent(opts) {
  const o = opts || {};
  const rootEl = {
    isContentEditable: true, isConnected: true, innerText: o.before || '',
    getAttribute: (k) => (k === 'role' ? (o.role === undefined ? 'textbox' : o.role) :
      (k === 'data-testid' ? (o.tid || '') : '')),
    dispatchEvent: (ev) => o.onDispatch && o.onDispatch(ev)
  };
  const target = {
    closest: () => (o.noEditor ? null : rootEl),
    dispatchEvent: (ev) => o.onDispatch && o.onDispatch(ev)
  };
  const cd = {
    types: o.types || ['text/plain'],
    files: o.files || [],
    getData: (k) => (k === 'text/plain' ? (o.plain === undefined ? 'AAA\nBBB' : o.plain) : (o.html || ''))
  };
  const e = {
    target, clipboardData: cd, defaultPrevented: false,
    __xamPasteFixed: !!o.fixed,
    preventDefault() { this.defaultPrevented = true; },
    stopImmediatePropagation() { o.onStop && o.onStop(); }
  };
  return { e, rootEl, target };
}

console.log('\n[2] MAIN world paste 拦截（vm 真实执行）');

t('长文纯文本粘贴：阻止原事件 + 重派发带分段 HTML 的 paste，plain 原样保留', () => {
  const { state } = mkPasteCtx();
  const got = [];
  let stopped = false;
  const { e } = mkEvent({ onDispatch: (ev) => got.push(ev), onStop: () => { stopped = true; } });
  state.paste(e);
  assert.strictEqual(stopped, true, '未 stopImmediatePropagation');
  assert.strictEqual(e.defaultPrevented, true, '未阻止浏览器默认插入');
  assert.strictEqual(got.length, 1, '应只重派发一次');
  assert.strictEqual(got[0].clipboardData.getData('text/plain'), 'AAA\nBBB');
  assert.strictEqual(got[0].clipboardData.getData('text/html'),
    '<div>AAA</div><div>BBB</div>');
  assert.ok(got[0].clipboardData.types.indexOf('text/html') >= 0, '未写 text/html');
  assert.ok(got[0].__xamPasteFixed, '重派发事件没打防重入标记');
  assert.strictEqual(got[0].bubbles, true);
  assert.strictEqual(state.timers.length, 1, '缺兜底定时器');
  assert.strictEqual(state.timers[0].ms, 300);
});

t('防重入：我们重派发的事件不再被接管', () => {
  const { state } = mkPasteCtx();
  let n = 0;
  const { e } = mkEvent({ fixed: true, onDispatch: () => { n++; } });
  state.paste(e);
  assert.strictEqual(n, 0);
  assert.strictEqual(e.defaultPrevented, false);
  assert.strictEqual(state.timers.length, 0);
});

t('非 X 编辑框（搜索框等）/ 单行文本 / 图片粘贴：完全不介入', () => {
  ['noEditor', 'plainOnly', 'files'].forEach((kind) => {
    const { state } = mkPasteCtx();
    const o = { onDispatch: () => { throw new Error('不该派发'); } };
    if (kind === 'noEditor') o.noEditor = true;
    if (kind === 'plainOnly') o.plain = '只有一行';
    if (kind === 'files') { o.files = [{}]; o.types = ['text/plain', 'Files']; }
    const { e } = mkEvent(o);
    state.paste(e);
    assert.strictEqual(e.defaultPrevented, false);
    assert.strictEqual(state.timers.length, 0);
  });
});

t('配置桥：关掉开关后不介入，重新开启后恢复', () => {
  const { state, win } = mkPasteCtx();
  // v1.9.111 起配置桥带会话口令：先 arm 注册 nonce，后续配置消息带同一 nonce
  const send = (enabled) => state.message.forEach((fn) => fn({
    source: win, data: { source: '__XAM_PASTE_CFG__', nonce: 'test-nonce', enabled }
  }));
  send(false);
  let n = 0;
  const off = mkEvent({ onDispatch: () => { n++; } });
  state.paste(off.e);
  assert.strictEqual(n, 0, '关闭后仍介入');
  assert.strictEqual(off.e.defaultPrevented, false);

  send(true);
  const on = mkEvent({ onDispatch: () => { n++; } });
  state.paste(on.e);
  assert.strictEqual(n, 1, '重新开启后未恢复');
});

t('兜底：X 没消费合成事件（内容没变）→ 补派一次纯文本 paste，无 text/html', () => {
  const { state } = mkPasteCtx();
  const got = [];
  const { e } = mkEvent({ onDispatch: (ev) => got.push(ev) });
  state.paste(e);
  assert.strictEqual(got.length, 1);
  state.timers[0].fn();
  assert.strictEqual(got.length, 2, '缺兜底补派');
  assert.strictEqual(got[1].clipboardData.getData('text/plain'), 'AAA\nBBB');
  assert.strictEqual(got[1].clipboardData.getData('text/html'), '', '兜底不应带 HTML');
  assert.strictEqual(got[1].clipboardData.types.indexOf('text/html'), -1);
});

t('兜底：X 已插入内容（innerText 变化）→ 不再补派，避免重复粘贴', () => {
  const { state } = mkPasteCtx();
  const got = [];
  const { e, rootEl } = mkEvent({ onDispatch: (ev) => got.push(ev) });
  state.paste(e);
  rootEl.innerText = 'AAA\nBBB';
  state.timers[0].fn();
  assert.strictEqual(got.length, 1, '内容已变化却重复粘贴');
});

/* ---------- ③ 接线、设置与文档 ---------- */
console.log('\n[3] 接线、设置与文档');

t('manifest：两个 world 都在业务脚本之前加载 paste-format.js', () => {
  const cs = manifest.content_scripts;
  // v1.9.52 起新增第三段（X 榜单），原来两段的结构约定不变
  assert.ok(cs.length >= 2);
  const main = cs.find((c) => c.world === 'MAIN');
  const iso = cs.find((c) => c.world === 'ISOLATED');
  assert.ok(main && iso, '缺 MAIN / ISOLATED 段');
  assert.ok(main.js.indexOf('src/paste-format.js') < main.js.indexOf('src/inject.js'));
  assert.ok(iso.js.indexOf('src/paste-format.js') < iso.js.indexOf('src/content.js'));
  assert.ok(iso.js.indexOf('src/paste-format.js') > iso.js.indexOf('src/settings.js'),
    '应在 settings.js 之后，避免覆盖 window.XAM.settings');
});

t('纯逻辑模块不碰 DOM / chrome / 网络，可安全在两个 world 复用', () => {
  ['fetch(', 'XMLHttpRequest', 'chrome.', 'document.', 'window.postMessage'].forEach((k) => {
    assert.ok(pfSrc.indexOf(k) < 0, '出现不该有的依赖：' + k);
  });
});

t('settings.js：粘贴修复默认开、复制入口默认关，规范化正确', () => {
  assert.ok(/pasteKeepFormat:\s*true/.test(settings), '默认值不是开');
  assert.ok(/copyPlainRich:\s*false/.test(settings), '复制入口默认应为关');
  assert.ok(/s\.pasteKeepFormat\s*=\s*s\.pasteKeepFormat\s*!==\s*false/.test(settings));
  assert.ok(/s\.copyPlainRich\s*===\s*true/.test(settings));
});

t('content.js：配置桥在 applySettings / boot / loadSettings 三处接好', () => {
  assert.ok(content.includes("source: '__XAM_PASTE_CFG__'"), '缺同步消息');
  assert.ok(content.includes('function syncPasteCfg()'), '缺同步函数');
  assert.ok(/function applySettings\(prev\) \{[\s\S]{0,120}?syncPasteCfg\(\);/.test(content),
    'applySettings 未同步');
  assert.ok(/loadSettings\(\);\s*\n\s*syncPasteCfg\(\);/.test(content), 'boot 未同步');
  assert.ok(/pasteKeepFormat:\s*true,\s*copyPlainRich:\s*false/.test(content),
    '无 SET 时的兜底设置未同步');
  assert.ok(inject.includes("d.source === PF_CFG") &&
    inject.includes('pasteKeepFormat = d.enabled'), 'MAIN world 未接收开关');
});

t('content.js：分享菜单新增「复制原文（保留排版）」，双 MIME + 纯文本降级', () => {
  assert.ok(!content.includes('生成海报'), '海报菜单项已移除');
  assert.ok(content.includes('if (!S.copyPlainRich) return;'), '复制原文关时早退');
  assert.ok(content.includes('📄 复制原文（保留排版）'), '缺菜单项');
  assert.ok(content.includes('new ClipboardItem('), '未用 ClipboardItem');
  assert.ok(content.includes("'text/html': new Blob("), '未写 text/html');
  assert.ok(content.includes("'text/plain': new Blob("), '未写 text/plain');
  assert.ok(content.includes('PF.toHtml(text)'), '未复用共用逻辑生成分段');
  assert.ok(content.includes('copyTextShared(text)'), '缺纯文本降级（第十六轮 C 统一复制通道）');
  assert.ok(!content.includes('📋 复制为 Markdown'), 'Markdown复制已移除');
  assert.ok(content.includes('data-testid="tweetText"'), '应从推文 DOM 取原文');
});

t('设置页 / 弹窗：两处开关与回填、绑定齐全', () => {
  ['pasteKeepFormat', 'copyPlainRich'].forEach((id) => {
    assert.ok(optionsHtml.includes('id="' + id + '"'), '设置页缺 ' + id);
    assert.ok(optionsJs.includes("$('" + id + "').checked"), '设置页缺回填 ' + id);
    assert.ok(optionsJs.includes("bindToggle('" + id + "', '" + id + "')"), '设置页缺绑定 ' + id);
  });
  assert.ok(popupHtml.includes('id="qPasteFormat"'), '弹窗缺快捷开关');
  assert.ok(popupJs.includes("$('#qPasteFormat').checked"), '弹窗缺回填');
  assert.ok(popupJs.includes("['qPasteFormat', 'pasteKeepFormat']"), '弹窗缺保存绑定');
});

t('版本与文档一致：manifest / README / CHANGELOG 全部升到当前版本', () => {
  const v = manifest.version;
  const [maj, min, pat] = v.split('.').map(Number);
  assert.ok(maj > 1 || min > 9 || pat >= 0, '版本应不低于 1.9.46：' + v);
  assert.ok(README.includes('当前版本 v' + v), 'README 版本行未同步');
  assert.ok(popupJs.includes("'" + 'v' + v + "'"), 'CHANGELOG 未同步');
  assert.ok(README.includes('粘贴长文保留排版'), 'README 缺功能说明');
  assert.ok(README.includes('复制原文（保留排版）'), 'README 缺复制入口说明');
  assert.ok(README.includes('排查'), 'README 缺排查章节');
});

t('README 如实写明局限：依赖 text/html、失败退回原行为、可关闭', () => {
  assert.ok(README.includes('只读 `text/plain`'), '未说明 X 只读纯文本时会失效');
  assert.ok(README.includes('不会更糟'), '未说明兜底');
  assert.ok(README.includes('可一键关闭'), '未说明可关');
  assert.ok(README.includes('__lexicalEditor'), '未记录后续可行路径');
});
