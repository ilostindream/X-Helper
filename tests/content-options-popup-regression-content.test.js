/* v1.9.42 回归测试：徽章口径提示澄清（不接任何 API）
 *  背景：官方 / 第三方接口能查「某账号全站真实发帖数」，与扩展「你刷到的」
 *        是两种口径。用户决定保持现状（零请求、零密钥、纯本地），只把口径写清楚。
 *  实现：tooltip 追加 BADGE_SCOPE_TIP；设置页 / README 补手动高级搜索查法；
 *        徽章显示文案「今发 / 昨发」保持不变
 *  跑法：node tests/content-options-popup-regression-content.test.js
 */
'use strict';
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const vm = require('vm');

const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8').replace(/\r\n/g, '\n');
const content = read('src/content.js');
const optionsHtml = read('src/options.html');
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

const ctx = {
  console,
  log: () => {},
  S: { badgeShowReply: true, badgeShowRt: false, badgeShowFans: false, badgeShowYesterday: true },
  fmtFans: (n) => String(n),
  recMap: new Map(),
  stats: { stored: 0, rx: 0, batches: 0 }
};
vm.createContext(ctx);
ctx.t = ctx.t || ((s) => s); ctx.MC = ctx.MC || { RESTRICTED: ['fake_account', 'timeout', 'suspended'] };
vm.runInContext(coreBlock + '\n' + ensureBlock + '\n' + badgeBlock + `
  globalThis.__api = {
    get state() { return state; },
    todayStr, yesterdayStr,
    setYesterdaySnapshot, ensureState, updateBadge, badgeTipHtml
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
  Object.defineProperty(b, 'innerHTML', {
    configurable: true,
    get() { return html; },
    set(v) { html = v; b.textContent = stripBadgeHtml(v); }
  });
  return b;
}

console.log('\n[1] 悬停提示口径');

t('有数据态：卡片明确写出「刷到的，非全站发帖数」', () => {
  resetCore();
  API.state.authors.alice = { name: 'a', post: ['1', '2', '3'], reply: ['9'], rt: [], fc: 1234 };
  API.setYesterdaySnapshot(API.yesterdayStr(), { alice: 5 });
  const b = mkBadge('alice');
  API.updateBadge(b);
  assert.strictEqual(b.title, '', '原生 title 已清空，改用自定义悬停卡');
  const tip = JSON.stringify(API.badgeTipHtml('alice'));
  assert.ok(tip.includes('全站发帖数'), '卡片缺口径脚注');
  assert.ok(tip.includes('你在时间线里刷到的'), '脚注未点明「刷到的」');
  assert.ok(tip.includes('昨日原创') && tip.includes('5 条'), '口径脚注不能挤掉昨发');
  assert.ok(tip.includes('今日原创') && tip.includes('3 条'), '口径脚注不能挤掉今发');
});

t('灰色占位态同样带口径脚注', () => {
  resetCore();
  const b = mkBadge('ghost');
  API.updateBadge(b);
  const tip = JSON.stringify(API.badgeTipHtml('ghost'));
  assert.ok(tip.includes('今日原创') && tip.includes('暂未捕获'), '占位卡片缺今日说明');
  assert.ok(tip.includes('全站发帖数'), '占位卡片缺口径脚注');
});

t('关闭「昨发」后卡片仍带口径脚注，且不再提「昨天」', () => {
  resetCore();
  ctx.S.badgeShowYesterday = false;
  API.state.authors.alice = { name: 'a', post: ['1'], reply: [], rt: [], fc: -1 };
  const b = mkBadge('alice');
  API.updateBadge(b);
  const tip = JSON.stringify(API.badgeTipHtml('alice'));
  assert.ok(!tip.includes('昨日原创'), '关闭后卡片不应再提昨天');
  assert.ok(tip.includes('全站发帖数'), '关闭后仍缺口径脚注');
});

console.log('\n[2] 显示文案与零请求');

t('徽章显示文字保持「今发 / 昨发」不变（只改提示，不改标签）', () => {
  resetCore();
  API.state.authors.alice = { name: 'a', post: ['1'], reply: ['2'], rt: [], fc: -1 };
  API.setYesterdaySnapshot(API.yesterdayStr(), { alice: 5 });
  const b = mkBadge('alice');
  API.updateBadge(b);
  assert.strictEqual(b.textContent, '📝今发1 昨发5 评1');
  ctx.S.badgeShowYesterday = false;
  const b2 = mkBadge('alice');
  API.updateBadge(b2);
  assert.strictEqual(b2.textContent, '📝发1 评1');
});

t('徽章渲染链路零网络请求：没有官方 / 第三方 API 调用', () => {
  assert.ok(!badgeBlock.includes('api.x.com'), '徽章里出现了官方 API 域名');
  assert.ok(!badgeBlock.includes('twitterapi.io'), '徽章里出现了第三方 API 域名');
  assert.ok(!badgeBlock.includes('unifapi.com'), '徽章里出现了第三方工具域名');
  assert.ok(!badgeBlock.includes('fetch('), '徽章里出现了额外请求');
});

console.log('\n[3] 设置页 / 文档 / 版本');

t('设置页说明强调「不是全站发帖总数」，并给出手动高级搜索查法', () => {
  assert.ok(optionsHtml.includes('<b>不是该账号全站发帖总数</b>'), '缺强调');
  assert.ok(optionsHtml.includes('from:用户名 -filter:replies since:日期 until:日期'), '缺高级搜索示例');
  assert.ok(optionsHtml.includes('X 的日期边界按自己的时区切'), '缺日期边界提醒');
  assert.ok(optionsHtml.includes('「昨发」= 昨天在你时间线里刷到的原创帖数'),
    'v1.9.40 的口径说明不应被改坏');
});

t('README 补手动查全站发帖数的方法与边界提醒，且不引入 API 依赖', () => {
  assert.ok(README.includes('偶尔想看某账号全站真实发帖数'), '缺手动查法小节');
  assert.ok(README.includes('https://x.com/search?q='), '缺高级搜索链接');
  assert.ok(README.includes('前后各放宽一天'), '缺时区边界提醒');
  assert.ok(README.includes('不适合做自动统计'), '缺适用场景说明');
  assert.ok(README.includes('v1.9.42 起徽章悬停提示'), '缺本轮说明');
  assert.ok(README.includes('不会向 X 发送任何额外请求'), '零请求承诺不能丢');
});

t('版本一致，CHANGELOG 有 v1.9.42 条目，弹窗只留最近三版（r9）', () => {
  const v = manifest.version;
  assert.ok(/^\d+\.\d+\.\d+$/.test(v), 'manifest 版本格式异常');
  assert.ok(popupJs.includes("'v" + v + "'"), 'CHANGELOG 缺当前版本条目');
  assert.ok(README.includes('**当前版本 v' + v + '**'), 'README 版本行未同步');
  assert.ok(read('CHANGELOG.md').includes('## v1.9.42') && read('CHANGELOG.md').includes('不是该账号'), 'CHANGELOG 缺口径澄清');
});
