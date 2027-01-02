/* v1.9.43 回归测试：徽章「今发 / 昨发」分段拉开间距
 *  需求：截图里「今发1 昨发–」只隔一个普通空格，视觉上挤在一起，需要保持一定距离
 *  实现：updateBadge 给「昨发」段和「评 / 转 / 粉」段加内联 margin-left；
 *        图标段、今发段不加；纯文本空格保留，显示文字与统计口径不变
 *  跑法：node tests/content-options-popup-regression-options.test.js
 */
'use strict';
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const vm = require('vm');

const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8').replace(/\r\n/g, '\n');
const content = read('src/content.js');
const optionsJs = read('src/options.js');
const optionsCss = read('src/options.css');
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

/* ---------- ① vm 切片：真实执行 updateBadge ---------- */
const coreBlock = slice(content, '  const pad2 = (n)', '  // h|id ->');
const ensureBlock = slice(content, '  function ensureState() {', '  function ensureAuthor(');
const badgeBlock = slice(content, '  function updateBadge(el) {', '  /* ---------- 互关标记');

let theme = 'light';
const ctx = {
  console,
  log: () => {},
  S: { badgeShowReply: true, badgeShowRt: false, badgeShowFans: false, badgeShowYesterday: true },
  fmtFans: (n) => String(n),
  recMap: new Map(),
  stats: { stored: 0, rx: 0, batches: 0 },
  detectTheme: () => theme
};
vm.createContext(ctx);
ctx.t = ctx.t || ((s) => s); ctx.MC = ctx.MC || { RESTRICTED: ['fake_account', 'timeout', 'suspended'] };
vm.runInContext(coreBlock + '\n' + ensureBlock + '\n' + badgeBlock + `
  globalThis.__api = {
    get state() { return state; },
    todayStr, yesterdayStr,
    setYesterdaySnapshot, ensureState, updateBadge,
    escBadge, badgePalette, BADGE_ICON, BADGE_ICON_SVG, BADGE_GAP_CSS
  };
`, ctx);
const API = ctx.__api;

function resetCore() {
  API.state.date = API.todayStr();
  API.state.authors = {};
  API.state.yesterday = null;
  ctx.recMap.clear();
  ctx.S.badgeShowReply = true;
  ctx.S.badgeShowRt = false;
  ctx.S.badgeShowFans = false;
  ctx.S.badgeShowYesterday = true;
  ctx.fmtFans = (n) => String(n);
  theme = 'light';
}
function stripBadgeHtml(h) {
  return String(h).replace(/<[^>]*>/g, '')
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&');
}
function mkBadge(handle) {
  const b = {
    dataset: { handle: handle },
    title: '',
    textContent: '',
    style: { setProperty: () => {} }
  };
  let html = '';
  b.innerHTMLWrites = 0;
  Object.defineProperty(b, 'innerHTML', {
    configurable: true,
    get() { return html; },
    set(v) { html = v; b.innerHTMLWrites++; b.textContent = stripBadgeHtml(v); }
  });
  return b;
}
function author(posts, extra) {
  return Object.assign({ name: 'a', post: posts, reply: [], rt: [], fc: -1 }, extra || {});
}
function spans(b) {
  return b.innerHTML.match(/<span[^>]*>[^<]*<\/span>/g) || [];
}
function colors(html) {
  return (html.match(/color:(#[0-9a-fA-F]{6})!important/g) || [])
    .map((s) => s.replace(/^color:/, '').replace(/!important$/, ''));
}
const GAP = API.BADGE_GAP_CSS;

console.log('\n[1] 段间距');

t('根因锁定：徽章是 inline-flex，段间空格不渲染，必须用 flex item 的 margin', () => {
  const cssBlock = /const BADGE_CSS = \[([\s\S]*?)\];/.exec(content);
  assert.ok(cssBlock, '找不到 BADGE_CSS 定义');
  assert.ok(cssBlock[1].includes('display:inline-flex!important'),
    '徽章根节点不再是 inline-flex，间距方案需重新评估');
  assert.ok(!cssBlock[1].includes('gap:'), '徽章根节点若加了 gap，段间距会被叠加');
  assert.ok(content.includes('const BADGE_GAP_CSS'), '必须用显式的段间距样式');
});

t('间距常量集中定义，数值在 5~12px 的合理区间', () => {
  const m = /const BADGE_GAP_CSS\s*=\s*'margin-left:(\d+)px!important;'/.exec(content);
  assert.ok(m, '缺 BADGE_GAP_CSS 常量定义');
  const px = Number(m[1]);
  assert.ok(px >= 5 && px <= 12, '间距 ' + px + 'px 过大或过小');
  assert.strictEqual(GAP, 'margin-left:' + px + 'px!important;');
});

t('昨发段带 margin-left，今发段不带（今发紧跟图标）', () => {
  resetCore();
  API.state.authors.alice = author(['1']);
  API.setYesterdaySnapshot(API.yesterdayStr(), { alice: 5 });
  const b = mkBadge('alice');
  API.updateBadge(b);
  const sp = spans(b);
  assert.strictEqual(sp.length, 4, '应为 图标/今发/昨发/其余列 四段');
  assert.ok(!sp[1].includes('margin-left'), '今发段不该有左间距');
  assert.ok(sp[2].includes(GAP), '昨发段缺左间距');
  assert.ok(sp[2].includes('昨发5'), '间距样式不能把昨发内容挤掉');
  assert.ok(sp[2].indexOf('margin-left') < sp[2].indexOf('>'), '间距应写在 style 属性里');
});

t('「评 / 转 / 粉」段同样拉开，关闭昨发后仍有间距', () => {
  resetCore();
  ctx.S.badgeShowRt = true;
  ctx.S.badgeShowFans = true;
  API.state.authors.alice = author(['1'], { reply: ['2'], rt: ['3'], fc: 42 });
  API.setYesterdaySnapshot(API.yesterdayStr(), { alice: 4 });
  const b1 = mkBadge('alice');
  API.updateBadge(b1);
  assert.ok(spans(b1)[3].includes(GAP), '其余列段缺左间距');
  assert.strictEqual(b1.textContent, '今发1 昨发4 评1 转1 粉42', '文案不能变');

  ctx.S.badgeShowYesterday = false;
  const b2 = mkBadge('alice');
  API.updateBadge(b2);
  const sp2 = spans(b2);
  assert.strictEqual(sp2.length, 3, '关闭昨发后应只有 图标/今发/其余列 三段');
  assert.ok(!b2.innerHTML.includes('昨发'));
  assert.ok(sp2[2].includes(GAP), '关闭昨发后其余列仍应有间距');
  assert.strictEqual(b2.textContent, '发1 评1 转1 粉42');
});

t('图标段仍只有 margin-right，灰色占位态也保持间距', () => {
  resetCore();
  API.setYesterdaySnapshot(API.yesterdayStr(), { ghost: 7 });
  const b = mkBadge('ghost');
  API.updateBadge(b);
  const sp = spans(b);
  assert.ok(sp[0].includes('margin-right:3px!important'), '图标右间距丢了');
  assert.ok(!sp[0].includes('margin-left'), '图标不该有左间距');
  assert.ok(sp[2].includes(GAP), '占位态昨发段缺间距');
  assert.strictEqual(b.textContent, '今发– 昨发7 评–');
});

t('空格节点仍保留，复制出来的纯文本可读（flex 下只是不渲染）', () => {
  resetCore();
  API.state.authors.alice = author(['1']);
  API.setYesterdaySnapshot(API.yesterdayStr(), { alice: 2 });
  const b = mkBadge('alice');
  API.updateBadge(b);
  assert.ok(b.innerHTML.includes('</span> <span'), 'span 之间的空格被去掉了');
  assert.strictEqual(b.textContent, '今发1 昨发2 评0');
});

console.log('\n[2] 配色、转义、幂等不受影响');

t('今发蓝 / 昨发紫的双色区分与深色提亮都还在', () => {
  resetCore();
  API.state.authors.alice = author(['1']);
  API.setYesterdaySnapshot(API.yesterdayStr(), { alice: 5 });
  const b = mkBadge('alice');
  API.updateBadge(b);
  const cs = colors(b.innerHTML);
  assert.strictEqual(cs.length, 2, '仍应只有两段自定义字色');
  assert.strictEqual(cs[0], '#1d9bf0');
  assert.strictEqual(cs[1], '#7856ff');
  theme = 'dark';
  const b2 = mkBadge('alice');
  API.updateBadge(b2);
  assert.strictEqual(colors(b2.innerHTML)[1], '#b18cff');
  theme = 'light';
});

t('动态值 HTML 转义仍有效', () => {
  resetCore();
  ctx.S.badgeShowFans = true;
  ctx.fmtFans = () => '<img src=x onerror=alert(1)>';
  API.state.authors.alice = author(['1']);
  const b = mkBadge('alice');
  API.updateBadge(b);
  assert.ok(b.innerHTML.includes('&lt;img'), '动态值未转义');
  assert.ok(!b.innerHTML.includes('<img'), '出现可执行 img 标签');
});

t('值不变不重写 DOM；清空后能自愈（间距样式不破坏幂等）', () => {
  resetCore();
  API.state.authors.alice = author(['1']);
  API.setYesterdaySnapshot(API.yesterdayStr(), { alice: 2 });
  const b = mkBadge('alice');
  API.updateBadge(b);
  API.updateBadge(b);
  assert.strictEqual(b.innerHTMLWrites, 1, '重复扫描不应重写 DOM');
  b.innerHTML = '';
  API.updateBadge(b);
  assert.strictEqual(b.textContent, '今发1 昨发2 评0', '清空后必须自愈重绘');
  assert.ok(spans(b)[2].includes(GAP), '重绘后间距不能丢');
  assert.ok(content.includes('const sig = html +'), '间距样式必须进幂等签名');
});

t('徽章渲染链路仍然零网络请求', () => {
  assert.ok(!badgeBlock.includes('fetch('), '出现额外请求');
  assert.ok(!badgeBlock.includes('api.x.com') && !badgeBlock.includes('twitterapi.io'));
  assert.ok(!content.includes('BADGE_SCOPE_TIP'), 'BADGE_SCOPE_TIP 死常量已删（r9）');
});

console.log('\n[3] 设置页预览 / 文档 / 版本');

t('设置页预览与真实徽章同步间距', () => {
  assert.ok(optionsJs.includes('class="demo-rest"'), '预览其余列段缺样式钩子');
  assert.ok(optionsJs.includes('demo-yest'), '预览昨发段被改坏');
  assert.ok(optionsCss.includes('.demo-badge .demo-rest'), '预览 CSS 缺其余列选择器');
  assert.ok(optionsCss.includes('margin-left: 7px'), '预览 CSS 缺 7px 间距');
  assert.ok(/\.demo-yest,\s*\.demo-badge \.demo-rest\s*\{/.test(optionsCss),
    '今/昨与其余列应共用一个间距规则');
});

t('版本三处一致，CHANGELOG 与 README 写明 v1.9.43 间距调整', () => {
  const v = manifest.version;
  assert.ok(/^\d+\.\d+\.\d+$/.test(v), 'manifest 版本格式异常');
  assert.ok(Number(v.split('.')[2]) >= 0, '版本不应回退到本轮之前');
  assert.ok(popupJs.includes("'v" + v + "'"), 'CHANGELOG 缺当前版本条目');
  assert.ok(README.includes('**当前版本 v' + v + '**'), 'README 版本行未同步');
  assert.ok(README.includes('分段间距（v1.9.43）'), 'README 缺本轮说明');
  assert.ok(read('CHANGELOG.md').includes('## v1.9.43') && read('CHANGELOG.md').includes('各段之间拉开间距'), 'CHANGELOG 缺间距说明');
  assert.ok(README.includes('图标与配色（v1.9.41）') && README.includes('v1.9.42 起徽章悬停提示'),
    '前两轮的文档说明不应被覆盖');
});
