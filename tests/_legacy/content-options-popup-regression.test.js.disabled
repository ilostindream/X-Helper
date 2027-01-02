/* v1.9.41 回归测试：时间线徽章加图标 + 「今发 / 昨发」配色区分
 *  需求：徽章开头加一枚和流速勋章 emoji 前缀同风格的小图标，UI 统一；
 *        「今发」与「昨发」用不同字色，两个数字一眼可分
 *  实现：updateBadge 由纯文本改为分段 DOM（📝 / 今发 / 昨发 / 其余列），
 *        今发蓝、昨发紫（深色主题提亮），仍靠 dataset.sig 幂等防止
 *        MutationObserver 自激；动态值统一 HTML 转义
 *  跑法：node tests/content-options-popup-regression.test.js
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

/* ---------- ① vm 切片：真实执行 updateBadge 及其辅助函数 ---------- */
const coreBlock = slice(content, '  const pad2 = (n)', '  // h|id ->');
const ensureBlock = slice(content, '  function ensureState() {', '  function ensureAuthor(');
const badgeBlock = slice(content, '  function updateBadge(el) {', '  /* ---------- 互关标记');

let theme = 'light';                 // 模拟 detectTheme()；真实环境由 content.js 提供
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
    setYesterdaySnapshot, ensureState, updateBadge, badgeTipHtml,
    badgePalette, escBadge, BADGE_ICON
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
function colors(html) {
  return (html.match(/color:(#[0-9a-fA-F]{6})!important/g) || [])
    .map((s) => s.replace(/^color:/, '').replace(/!important$/, ''));
}

console.log('\n[1] 图标与分段结构');

t('徽章开头是 📝 小图标，且图标有独立间距（与流速 emoji 前缀同风格）', () => {
  resetCore();
  API.state.authors.alice = author(['1']);
  const b = mkBadge('alice');
  API.updateBadge(b);
  assert.ok(b.innerHTML.startsWith('<span style="'), '徽章应以图标 span 开头');
  assert.ok(b.innerHTML.indexOf('>📝</span>') > 0, '缺 📝 图标');
  assert.ok(/margin-right:3px!important/.test(b.innerHTML), '图标与文字之间缺间距');
  assert.strictEqual(API.BADGE_ICON, '📝');
});

t('今发 / 昨发是两个独立 span，顺序为 图标 → 今发 → 昨发 → 评/转/粉', () => {
  resetCore();
  API.state.authors.alice = author(['1'], { reply: ['2'], rt: ['3'], fc: 42 });
  ctx.S.badgeShowRt = true;
  ctx.S.badgeShowFans = true;
  API.setYesterdaySnapshot(API.yesterdayStr(), { alice: 4 });
  const b = mkBadge('alice');
  API.updateBadge(b);
  assert.strictEqual(b.textContent, '📝今发1 昨发4 评1 转1 粉42');
  const spans = b.innerHTML.match(/<span[^>]*>[^<]*<\/span>/g) || [];
  assert.strictEqual(spans.length, 4, '应为 图标/今发/昨发/其余列 四段');
  assert.ok(spans[1].includes('今发1') && !spans[1].includes('昨发'), '今发段被污染');
  assert.ok(spans[2].includes('昨发4') && !spans[2].includes('今发'), '昨发段被污染');
});

t('关闭「昨发」后图标仍在，且不再渲染昨发 span', () => {
  resetCore();
  ctx.S.badgeShowYesterday = false;
  API.state.authors.alice = author(['1', '2']);
  const b = mkBadge('alice');
  API.updateBadge(b);
  assert.strictEqual(b.textContent, '📝发2 评0');
  assert.ok(!b.innerHTML.includes('昨发'), '关闭后不应出现昨发段');
  assert.ok(b.innerHTML.indexOf('>📝</span>') > 0);
});

console.log('\n[2] 今 / 昨字色区分与主题适配');

t('浅色主题：今发蓝 #1d9bf0、昨发紫 #7856ff，两个颜色不同且都加粗', () => {
  resetCore();
  API.state.authors.alice = author(['1']);
  API.setYesterdaySnapshot(API.yesterdayStr(), { alice: 5 });
  const b = mkBadge('alice');
  API.updateBadge(b);
  const cs = colors(b.innerHTML);
  assert.strictEqual(cs.length, 2, '应有且仅有两段自定义字色');
  assert.strictEqual(cs[0], '#1d9bf0');
  assert.strictEqual(cs[1], '#7856ff');
  assert.notStrictEqual(cs[0], cs[1], '今 / 昨字色必须不同');
  assert.strictEqual((b.innerHTML.match(/font-weight:700!important/g) || []).length, 2,
    '今 / 昨两段都应加粗');
});

t('深色 / Dim 主题：昨发紫色自动提亮为 #b18cff，今发保持蓝', () => {
  resetCore();
  theme = 'dark';
  API.state.authors.alice = author(['1']);
  const b = mkBadge('alice');
  API.updateBadge(b);
  const cs = colors(b.innerHTML);
  assert.strictEqual(cs[0], '#1d9bf0');
  assert.strictEqual(cs[1], '#b18cff', '深色底上未提亮紫色');
  assert.deepStrictEqual(API.badgePalette().yest, '#b18cff');
});

t('灰色占位态（今天没捕获到）：今发灰、昨发淡紫灰，仍保留区分', () => {
  resetCore();
  API.setYesterdaySnapshot(API.yesterdayStr(), { ghost: 7 });
  const b = mkBadge('ghost');
  API.updateBadge(b);
  const cs = colors(b.innerHTML);
  assert.strictEqual(cs[0], '#8899a6', '占位态今发应沿用整块灰');
  assert.strictEqual(cs[1], '#9a86c9', '占位态昨发应带紫灰');
  assert.notStrictEqual(cs[0], cs[1]);
  assert.strictEqual(b.textContent, '📝今发– 昨发7 评–');
});

t('主题检测失败时安全回退浅色，不会让整条徽章渲染抛错', () => {
  resetCore();
  theme = 'light';
  ctx.detectTheme = () => { throw new Error('getComputedStyle boom'); };
  const b = mkBadge('alice');
  API.state.authors.alice = author(['1']);
  assert.doesNotThrow(() => API.updateBadge(b));
  assert.strictEqual(colors(b.innerHTML)[1], '#7856ff');
  ctx.detectTheme = () => theme;
});

console.log('\n[3] 安全与幂等');

t('动态值统一 HTML 转义，粉丝数里混入标签也不会注入 DOM', () => {
  resetCore();
  ctx.S.badgeShowFans = true;
  ctx.fmtFans = () => '<img src=x onerror=alert(1)>';
  API.state.authors.alice = author(['1']);
  const b = mkBadge('alice');
  API.updateBadge(b);
  assert.ok(b.innerHTML.includes('&lt;img'), '动态值未转义');
  assert.ok(!b.innerHTML.includes('<img'), '出现了可执行的 img 标签');
  assert.strictEqual(b.title, '', '原生 title 已清空，改用自定义悬停卡');
  // 粉丝数已不再进悬停卡（用户透镜已有）；卡片只含今日/昨日帖子数，不含注入字符
  const tip = JSON.stringify(API.badgeTipHtml('alice'));
  assert.ok(tip.includes('今日原创') && tip.includes('1 条'), '卡片缺今日原创');
  assert.ok(!tip.includes('<img'), '卡片不应出现注入字符（粉丝已不再进卡片）');
});

t('值不变不重写 innerHTML；值变化才重写（防 MutationObserver 自激）', () => {
  resetCore();
  API.state.authors.alice = author(['1']);
  API.setYesterdaySnapshot(API.yesterdayStr(), { alice: 2 });
  const b = mkBadge('alice');
  API.updateBadge(b);
  API.updateBadge(b);
  assert.strictEqual(b.innerHTMLWrites, 1, '重复扫描不应重写 DOM');
  API.state.authors.alice.post.push('2');
  API.updateBadge(b);
  assert.strictEqual(b.innerHTMLWrites, 2, '今发数变化后应刷新');
  assert.ok(b.textContent.includes('今发2'));
});

t('X 复用节点把徽章内部清空后能自愈重绘（单靠 sig 会留空白）', () => {
  resetCore();
  API.state.authors.alice = author(['1']);
  API.setYesterdaySnapshot(API.yesterdayStr(), { alice: 2 });
  const b = mkBadge('alice');
  API.updateBadge(b);
  b.innerHTML = '';                       // 模拟页面把徽章内部清空、但节点和 sig 还在
  assert.strictEqual(b.textContent, '');
  API.updateBadge(b);
  assert.strictEqual(b.textContent, '📝今发1 昨发2 评0', '清空后必须自愈重绘');
});

t('tooltip 口径说明不受分段渲染影响', () => {
  resetCore();
  API.state.authors.alice = author(['1']);
  API.setYesterdaySnapshot(API.yesterdayStr(), { alice: 5 });
  const b = mkBadge('alice');
  API.updateBadge(b);
  const tip = JSON.stringify(API.badgeTipHtml('alice'));
  assert.ok(tip.includes('昨日原创') && tip.includes('5 条'), '卡片缺昨发说明');
  assert.ok(tip.includes('今日原创') && tip.includes('1 条'), '卡片缺今发说明');
  assert.ok(tip.includes('非全站发帖数') || tip.includes('你在时间线里刷到的'), '卡片缺口径脚注');
});

console.log('\n[4] 设置页预览 / 文档 / 版本');

t('设置页预览与 options.css 同步新图标与双色', () => {
  assert.ok(optionsJs.includes('demo-ico') && optionsJs.includes('📝'), '预览缺图标');
  assert.ok(optionsJs.includes('demo-today') && optionsJs.includes('demo-yest'), '预览缺今/昨分段');
  assert.ok(optionsCss.includes('.demo-badge .demo-today'), '缺今发演示样式');
  assert.ok(optionsCss.includes('.demo-badge .demo-yest'), '缺昨发演示样式');
  assert.ok(optionsCss.includes('#7856ff'), '预览昨发颜色与时间线不一致');
  assert.ok(optionsJs.includes("s.badgeShowYesterday === false ? '发3' : '今发3 昨发5'"),
    'v1.9.40 的预览开关判定不应被改坏');
});

t('源码保留幂等签名、转义函数与主题复用', () => {
  assert.ok(content.includes('const sig = html +'), '签名必须包含 html，否则配色变化不刷新');
  assert.ok(content.includes('if (el.dataset.sig !== sig || el.textContent !== flat)'), '缺幂等 + 自愈双条件守卫');
  assert.ok(content.includes('const escBadge ='), '缺转义函数');
  assert.ok(content.includes("typeof detectTheme === 'function'"), '未复用现成主题判定');
});

t('版本一致，CHANGELOG / README 写了 v1.9.41，弹窗只留最近三版（r9）', () => {
  const v = manifest.version;
  assert.ok(/^\d+\.\d+\.\d+$/.test(v), 'manifest 版本格式异常');
  assert.ok(popupJs.includes("'v" + v + "'"), 'CHANGELOG 缺当前版本条目');
  assert.ok(README.includes('**当前版本 v' + v + '**'), 'README 版本行未同步');
  assert.ok(README.includes('图标与配色（v1.9.41）'), 'README 缺本轮说明');
  assert.ok(read('CHANGELOG.md').includes('## v1.9.41') && read('CHANGELOG.md').includes('📝'), 'CHANGELOG 缺 v1.9.41 图标说明');
});
