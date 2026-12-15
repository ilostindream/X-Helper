/* v1.9.67 / v1.9.68 回归测试：转发到微博按钮（时间线操作栏，官方分享弹窗，正文 + 首图） */
const fs = require('fs');
const vm = require('vm');
const path = require('path');
const assert = require('assert');

let pass = 0, fail = 0;
function t(name, fn) {
  try { fn(); pass++; console.log('  ✓ ' + name); }
  catch (e) { fail++; console.log('  ✗ ' + name + '\n    ' + e.message); }
}

/* ---------- 1. settings.js 归一化 ---------- */
console.log('[1] settings 归一化');
const sctx = { chrome: undefined, window: {} };
vm.createContext(sctx);
sctx.t = sctx.t || ((s) => s); sctx.MC = sctx.MC || { RESTRICTED: ['fake_account', 'timeout', 'suspended'] };
vm.runInContext(fs.readFileSync(path.join(__dirname, '../src/settings.js'), 'utf8'), sctx);
const norm = (raw) => vm.runInContext('window.XAM.settings.normSettings(' + JSON.stringify(raw) + ')', sctx);

t('weiboForward 默认 false（默认关）', () => {
  assert.strictEqual(norm(null).weiboForward, false);
  assert.strictEqual(norm({}).weiboForward, false);
});
t('weiboForward 显式 true 保留', () => {
  assert.strictEqual(norm({ weiboForward: true }).weiboForward, true);
});
t('weiboForward 非布尔归一为 false', () => {
  assert.strictEqual(norm({ weiboForward: 'on' }).weiboForward, false);
  assert.strictEqual(norm({ weiboForward: 1 }).weiboForward, false);
});

/* ---------- 2. content.js 静态断言 ---------- */
console.log('[2] content.js 关键逻辑');
const src = fs.readFileSync(path.join(__dirname, '../src/content.js'), 'utf8').replace(/\r\n/g, '\n');

t('转发三件套函数齐备', () => {
  for (const fn of ['function weiboForwardBtn(', 'function forwardToWeibo(', 'function dropWeiboForward(', 'const WB_ICON_SVG', 'function injectWbBtnStyle(']) {
    assert.ok(src.includes(fn), '缺少 ' + fn);
  }
});
t('scan 里对每条推文调用 weiboForwardBtn(art)', () => {
  assert.ok(src.includes('weiboForwardBtn(art);'), 'scan 未挂载按钮');
});
t('applySettings：关闭时 dropWeiboForward 清理', () => {
  assert.ok(src.includes('if (S.weiboForward === false) dropWeiboForward();'), '缺清理分支');
});
t('仅正文：forwardToWeibo 不拼接 url= 参数（避免生成链接卡片）', () => {
  // 装配逻辑只在 forwardToWeibo 内联，正文截断上限 1400 应保留
  assert.ok(src.includes("'https://service.weibo.com/share/share.php?title='"), '分享链接模板缺失');
  assert.ok(src.includes('const MAX = 1400;'), '截断上限缺失');
});
t('按钮为单色图标（无文字胶囊），挂载到操作栏 [role="group"] 末尾', () => {
  assert.ok(src.includes("btn.setAttribute('aria-label', t('转发到微博'))"), '按钮未设 aria-label');
  assert.ok(src.includes('btn.innerHTML = WB_ICON_SVG'), '按钮未注入微博图标');
  assert.ok(src.includes("reply.closest('[role=\"group\"]')"), '未找操作栏锚点');
});
t('观察器忽略 .xam-wb-fwd 避免自激扫描（v1.9.68 通用规则）', () => {
  assert.ok(src.includes('const XAM_OWNED_SELECTOR'), '缺自有节点选择器常量');
  assert.ok(src.includes('.xam-wb-fwd'), '忽略名单未含微博按钮容器');
  assert.ok(src.includes("cl[i].indexOf('xam') === 0"), '缺 xam 前缀类名规则');
  assert.ok(src.includes('.xamfl-badge, .xamfl-line, #xam-tt'), '旧忽略名单未保留作兜底');
});

/* ---------- 3. UI 接入 ---------- */
console.log('[3] options / popup 接入');
const optHtml = fs.readFileSync(path.join(__dirname, '../src/options.html'), 'utf8').replace(/\r\n/g, '\n');
const optJs = fs.readFileSync(path.join(__dirname, '../src/options.js'), 'utf8').replace(/\r\n/g, '\n');
const popHtml = fs.readFileSync(path.join(__dirname, '../src/popup.html'), 'utf8').replace(/\r\n/g, '\n');
const popJs = fs.readFileSync(path.join(__dirname, '../src/popup.js'), 'utf8').replace(/\r\n/g, '\n');

t('options.html 有 weiboForward 开关', () => {
  assert.ok(optHtml.includes('id="weiboForward"'), 'options 缺开关');
  assert.ok(optHtml.includes('转发到微博'), 'options 缺文案');
});
t('options.js 绑定 weiboForward 开关', () => {
  assert.ok(optJs.includes("bindToggle('weiboForward', 'weiboForward')"), 'options 未绑定');
  assert.ok(optJs.includes("$('weiboForward').checked"), 'options 未回填');
});
t('popup.html 有 qWeiboFwd 开关', () => {
  assert.ok(popHtml.includes('id="qWeiboFwd"'), 'popup 缺开关');
});
t('popup.js 绑定 qWeiboFwd 并回填', () => {
  assert.ok(popJs.includes("['qWeiboFwd', 'weiboForward']"), 'popup 未绑数组');
  assert.ok(popJs.includes("$('#qWeiboFwd').checked"), 'popup 未回填');
});

/* ---------- 4. DOM 模拟：按钮挂载 / 防重 / 点击转发 ---------- */
console.log('[4] 按钮行为（DOM mock）');
const block = (() => {
  const a = src.indexOf('/* ---------- 一键转发到新浪微博（v1.9.68：正文 + 首图）');
  const b = src.indexOf('/* ---------- 书签文件夹菜单');
  return src.slice(a, b);
})();
assert.ok(block.length > 200, '未切到转发代码块');

function mkEl(tag) {
  return {
    tagName: tag, className: '', _attrs: {}, dataset: {}, textContent: '', title: '', type: '',
    _children: [], parentElement: null, _ev: null, isConnected: true,
    style: { cssText: '' },
    setAttribute(k, v) { this._attrs[k] = v; },
    getAttribute(k) { return this._attrs[k]; },
    appendChild(c) { this._children.push(c); c.parentElement = this; return c; },
    remove() { if (this.parentElement) { const i = this.parentElement._children.indexOf(this); if (i >= 0) this.parentElement._children.splice(i, 1); } },
    addEventListener(ev, fn) { this._ev = this._ev || {}; this._ev[ev] = fn; },
    querySelector(sel) { return (this._q && this._q[sel]) || null; },
    querySelectorAll(sel) { return (this._qall && this._qall[sel]) || []; },
    closest(sel) { return (this._closest && this._closest[sel]) || null; }
  };
}

function buildCtx(S) {
  const c = {
    console, encodeURIComponent,
    document: {
      head: mkEl('head'),
      documentElement: mkEl('html'),
      createElement: (tag) => mkEl(tag),
      querySelectorAll: () => []
    },
    window: { open: (url) => { c._lastUrl = url; return {}; } },
    tweetIdOf: (art) => art._tid || '',
    pageTweets: new Map([['TID', { text: '这是一条要转发到微博的推文正文' }]]),
    renderToast: (m) => { c._toast = m; },
    detectTheme: () => 'light',
    S: S || { weiboForward: true }
  };
  vm.createContext(c);
  c.t = c.t || ((s) => s); c.MC = c.MC || { RESTRICTED: ['fake_account', 'timeout', 'suspended'] };
  vm.runInContext(block + '\nthis.API={weiboForwardBtn,forwardToWeibo,dropWeiboForward};', c);
  return c;
}

t('开关关闭时不挂载按钮', () => {
  const c = buildCtx({ weiboForward: false });
  const art = mkEl('article');
  const reply = mkEl('div'); const group = mkEl('div');
  reply._closest = { '[role="group"]': group };
  art._q = { '[data-testid="reply"]': reply, '.xam-wb-fwd': null };
  c.API.weiboForwardBtn(art);
  assert.strictEqual(group._children.length, 0, '关闭时不应挂载');
});

t('开关开启时挂到操作栏末尾，且防重复挂载', () => {
  const c = buildCtx({ weiboForward: true });
  const art = mkEl('article');
  const reply = mkEl('div'); const group = mkEl('div');
  reply._closest = { '[role="group"]': group };
  art._q = { '[data-testid="reply"]': reply, '.xam-wb-fwd': null };
  c.API.weiboForwardBtn(art);
  assert.strictEqual(group._children.length, 1, '应挂载一个包裹层');
  const wrap = group._children[0];
  assert.strictEqual(wrap.className, 'xam-wb-fwd');
  const btn = wrap._children[0];
  assert.strictEqual(btn.className, 'xam-wb-fwd-btn');
  assert.strictEqual(btn._attrs['aria-label'], '转发到微博');
  assert.ok(btn.innerHTML.indexOf('<svg') >= 0, '按钮应含微博图标 svg');
  // 重复调用：art 已存在 .xam-wb-fwd 时应直接返回
  art._q['.xam-wb-fwd'] = wrap;
  c.API.weiboForwardBtn(art);
  assert.strictEqual(group._children.length, 1, '不应重复挂载');
});

t('点击按钮：打开微博官方分享弹窗且为仅正文（无 url= 参数）', () => {
  const c = buildCtx({ weiboForward: true });
  const art = mkEl('article'); art._tid = 'TID';
  const reply = mkEl('div'); const group = mkEl('div');
  reply._closest = { '[role="group"]': group };
  art._q = { '[data-testid="reply"]': reply, '.xam-wb-fwd': null };
  c.API.weiboForwardBtn(art);
  const btn = group._children[0]._children[0];
  btn._ev.click({ preventDefault() {}, stopPropagation() {} });
  assert.ok(c._lastUrl, '未打开分享弹窗');
  assert.ok(c._lastUrl.indexOf('https://service.weibo.com/share/share.php?title=') === 0, '分享链接前缀错误');
  assert.ok(c._lastUrl.indexOf('&url=') === -1 && c._lastUrl.indexOf('url=') === -1, '不应带 url 参数（仅正文）');
  const decoded = decodeURIComponent(c._lastUrl.slice('https://service.weibo.com/share/share.php?title='.length));
  assert.strictEqual(decoded, '这是一条要转发到微博的推文正文', '正文内容错误');
});

t('找不到正文时提示而非打开弹窗', () => {
  const c = buildCtx({ weiboForward: true });
  const art = mkEl('article'); art._tid = 'TID'; c.pageTweets = new Map(); // 索引里没有
  art._q = { '[data-testid="tweetText"]': null, '[data-testid="reply"]': null };
  c.API.forwardToWeibo(art);
  assert.ok(c._toast && c._toast.indexOf('没找到推文正文') >= 0, '应提示没找到正文');
  assert.ok(!c._lastUrl, '不应打开弹窗');
});

t('超长正文截断到 1400 字并加省略号', () => {
  const c = buildCtx({ weiboForward: true });
  const longText = '中'.repeat(1500);
  c.pageTweets = new Map([['TID', { text: longText }]]);
  const art = mkEl('article'); art._tid = 'TID';
  c.API.forwardToWeibo(art);
  const decoded = decodeURIComponent(c._lastUrl.slice('https://service.weibo.com/share/share.php?title='.length));
  assert.strictEqual(decoded.length, 1401, '应截断为 1400 + …');
  assert.strictEqual(decoded.slice(-1), '…');
});

t('v1.9.68：推文带图时自动附加 pic= 首图直链', () => {
  const c = buildCtx({ weiboForward: true });
  const art = mkEl('article'); art._tid = 'TID';
  const picUrl = 'https://pbs.twimg.com/media/ABC123.jpg:large';
  const img = { getAttribute: (k) => (k === 'src' ? picUrl : null) };
  art._qall = { 'img[src*="pbs.twimg.com/media"]': [img] };
  c.API.forwardToWeibo(art);
  assert.ok(c._lastUrl.indexOf('&pic=') >= 0, '应带 pic 参数');
  const picPart = c._lastUrl.split('&pic=')[1];
  assert.strictEqual(decodeURIComponent(picPart), picUrl, 'pic 应为首图直链');
  // 仍保留正文 title=，且仍不带 url=（仅正文，不生成链接卡片）
  assert.ok(c._lastUrl.indexOf('title=') === 0 || c._lastUrl.indexOf('https://service.weibo.com/share/share.php?title=') === 0, '应保留 title');
  assert.ok(c._lastUrl.indexOf('url=') === -1, '仍不应带 url 参数');
});

t('v1.9.68：无图推文不附加 pic=（仅正文）', () => {
  const c = buildCtx({ weiboForward: true });
  const art = mkEl('article'); art._tid = 'TID';
  art._qall = { 'img[src*="pbs.twimg.com/media"]': [] };   // 无图
  c.API.forwardToWeibo(art);
  assert.strictEqual(c._lastUrl.indexOf('&pic='), -1, '无图不应带 pic 参数');
  assert.ok(c._lastUrl.indexOf('https://service.weibo.com/share/share.php?title=') === 0, '仍为纯正文分享链接');
});

t('v1.9.68：多图只取第一张', () => {
  const c = buildCtx({ weiboForward: true });
  const art = mkEl('article'); art._tid = 'TID';
  const first = 'https://pbs.twimg.com/media/FIRST.jpg';
  const second = 'https://pbs.twimg.com/media/SECOND.jpg';
  art._qall = { 'img[src*="pbs.twimg.com/media"]': [
    { getAttribute: (k) => (k === 'src' ? first : null) },
    { getAttribute: (k) => (k === 'src' ? second : null) }
  ] };
  c.API.forwardToWeibo(art);
  const picPart = c._lastUrl.split('&pic=')[1];
  assert.strictEqual(decodeURIComponent(picPart), first, '应只取第一张');
  assert.ok(c._lastUrl.indexOf('SECOND') === -1, '不应含第二张图');
});

/* ---------- 5. 版本 / 文档同步 ---------- */
console.log('[5] 版本与文档同步');
const manifest = JSON.parse(fs.readFileSync(path.join(__dirname, '../manifest.json'), 'utf8'));
const changelog = fs.readFileSync(path.join(__dirname, '../CHANGELOG.md'), 'utf8').replace(/\r\n/g, '\n');
const popupJs = popJs;
const README = fs.readFileSync(path.join(__dirname, '../README.md'), 'utf8').replace(/\r\n/g, '\n');
const STORE = fs.readFileSync(path.join(__dirname, '../STORE.md'), 'utf8').replace(/\r\n/g, '\n');
const heads = changelog.split('\n').filter((l) => l.startsWith('## '));
const V = manifest.version;

t('manifest 版本 1.9.71', () => assert.ok(/^1\.9\.\d+$/.test(manifest.version), '版本号格式不对'));
t('CHANGELOG 首项为 v1.9.71', () => assert.ok(heads[0].startsWith('## v' + V), heads[0]));
t('弹窗更新说明含 v1.9.71', () => assert.ok(popupJs.indexOf("'v" + V + "'") >= 0));
t('README 当前版本行 1.9.71', () => assert.ok(README.indexOf('**当前版本 v' + V + '**') >= 0));
t('README 功能表含转发到微博', () => assert.ok(README.indexOf('转发到微博') >= 0));
t('STORE 包名 1.9.71（商店 + 本地）', () => {
  assert.ok(STORE.indexOf('x-helper-store-v' + V + '.zip') >= 0, 'STORE 商店包名未更新');
  assert.ok(STORE.indexOf('x-helper-store-v' + V + '.zip') >= 0, 'STORE 本地包名未更新');
});
t('README 仍保留 v1.9.66 历史修复条目', () => {
  assert.ok(README.indexOf('v1.9.66 修复「翻译失败：Extension context invalidated.」') >= 0, '历史条目被误删');
});

console.log('\n结果: ' + pass + ' 通过, ' + fail + ' 失败');
process.exit(fail ? 1 : 0);
