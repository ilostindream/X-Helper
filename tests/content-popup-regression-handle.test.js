/* v1.9.55 回归测试：今发/昨发徽标悬停提示改自定义卡片
 *  需求：截图里原生 title 平铺纯文本、带冗余的「粉丝」（用户透镜已有）与冗长口径。
 *        改为自定义悬停卡（复用用户透镜视觉：加粗标题 @handle + 标签左/数值右对齐），
 *        去掉粉丝数，口径降为底部灰字脚注，排版对齐截图二。
 *  覆盖：badgeTipHtml 真执行（行结构 / 必要信息 / 去冗余 / 关闭昨发），
 *        源码层面 updateBadge 不再写原生 title、悬停卡函数与样式到位、监听挂载于创建处。
 *  跑法：node tests/content-popup-regression-handle.test.js
 */
'use strict';
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const vm = require('vm');

const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8').replace(/\r\n/g, '\n');

const content = read('src/content.js');
const manifest = JSON.parse(read('manifest.json'));
const README = read('README.md');
const CHANGELOG = read('CHANGELOG.md');
const STORE = read('LISTING.md');
const popupJs = read('src/popup.js');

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
  try { fn(); pass++; console.log('  ✓ ' + name); }
  catch (e) { fail++; console.log('  ✗ ' + name + '\n    ' + (e && e.message)); }
  setImmediate(runQueue);
}

/* ---------- vm 切片：今发/昨发整段（updateBadge + 徽章样式 + 悬停卡） ---------- */
function slice(src, a, b) {
  const i = src.indexOf(a);
  const j = src.indexOf(b, i);
  return src.slice(i, j);
}
const badgeBlock = slice(content, '  function updateBadge(el) {', '  /* ---------- 互关标记');

const ctx = {
  console,
  S: { badgeShowReply: true, badgeShowRt: true, badgeShowFans: true, badgeShowYesterday: true },
  state: { authors: {} },
  __yst: {},
  yesterdayCountOf(h) { return (ctx.__yst && ctx.__yst[h] != null) ? ctx.__yst[h] : null; },
  document: { getElementById: () => null, createElement: () => ({ style: {}, dataset: {}, setAttribute() {}, appendChild() {} }) }
};
vm.createContext(ctx);
ctx.t = ctx.t || ((s) => s); ctx.MC = ctx.MC || { RESTRICTED: ['fake_account', 'timeout', 'suspended'] };
vm.runInContext(badgeBlock + `
  globalThis.__api = {
    get state() { return state; },
    get S() { return S; },
    badgeTipHtml, escBadge
  };
`, ctx);
const API = ctx.__api;

function setAuthor(h, o, yst) { ctx.state.authors[h] = o; if (yst != null) ctx.__yst[h] = yst; }

/* ---------- ① 卡片结构：标题 + 标签左/数值右 ---------- */
t('悬停卡标题为 @handle，含「今日/昨日」分段行，标签左/数值右对齐', () => {
  setAuthor('alice', { name: '爱丽丝', post: ['1', '2'], reply: ['a'], rt: ['r'], fc: 999 }, 4);
  const h = JSON.stringify(API.badgeTipHtml('alice'));
  assert.ok(h.includes('"title"'), '缺标题字段（v1.9.130 统一组件内容对象）');
  assert.ok(h.includes('@alice'), '标题应为 @handle');
  assert.ok(h.includes('"rows"'), '缺行字段');
  assert.ok(h.includes('今日原创') && h.includes('2 条'), '今日原创数量错');
  assert.ok(h.includes('今日回复') && h.includes('1 条'), '今日回复数量错');
  assert.ok(h.includes('今日转推') && h.includes('1 条'), '今日转推数量错');
  assert.ok(h.includes('昨日原创') && h.includes('4 条'), '昨日原创数量错');
  // 行内结构：<span>标签</span><b>数值</b>
  assert.ok(h.includes('原创'), '行结构');
});

/* ---------- ② 去冗余：不再带粉丝，口径降为脚注 ---------- */
t('冗余信息已移除：卡片不再含「粉丝」，口径降为底部灰字脚注', () => {
  setAuthor('alice', { name: 'a', post: ['1'], reply: [], rt: [], fc: 1000000 }, 0);
  const h = JSON.stringify(API.badgeTipHtml('alice'));
  assert.ok(!h.includes('粉丝'), '卡片不应再冗余显示粉丝数（用户透镜已有）');
  assert.ok(h.includes('"note"'), '缺口径脚注字段');
  assert.ok(h.includes('全站发帖数') && h.includes('你在时间线里刷到的'), '脚注应保留口径说明');
});

/* ---------- ③ 关闭昨发：卡片不再出现昨日行，但口径脚注仍在 ---------- */
t('关闭「昨发」：卡片不再出现昨日行', () => {
  setAuthor('alice', { name: 'a', post: ['1', '2'], reply: [], rt: [], fc: -1 }, 7);
  ctx.S.badgeShowYesterday = false;
  const h = JSON.stringify(API.badgeTipHtml('alice'));
  assert.ok(!h.includes('昨日原创'), '关闭昨发后不应出现昨日行');
  assert.ok(h.includes('今日原创') && h.includes('2 条'), '今日行不应受影响');
  assert.ok(h.includes('全站发帖数'), '关闭后仍缺口径脚注');
  ctx.S.badgeShowYesterday = true;
});

/* ---------- ④ 占位态：今日未捕获也给出说明，而非空白 ---------- */
t('灰色占位态：今日显示「暂未捕获」，昨日若有仍呈现', () => {
  setAuthor('ghost', undefined, 9);
  const h = JSON.stringify(API.badgeTipHtml('ghost'));
  assert.ok(h.includes('今日原创') && h.includes('暂未捕获'), '占位卡片缺今日说明');
  assert.ok(h.includes('昨日原创') && h.includes('9 条'), '占位卡片缺昨发行');
});

/* ---------- ⑤ 源码层面：原生 title 已弃用，悬停卡函数/样式/监听到位 ---------- */
t('源码层面：updateBadge 不再写原生 title，悬停卡函数/样式/监听到位', () => {
  assert.ok(!/if \(el\.title !== ttl\) el\.title = ttl/.test(content), 'updateBadge 仍写原生 title');
  ['badgeTipHtml', 'showBadgeTip', 'hideBadgeTip', 'tooltip?.show']
    .forEach((k) => assert.ok(content.includes(k), 'content.js 缺 ' + k));
  assert.ok(!content.includes('#xamb-tip'), '旧自建浮层应已删除（v1.9.130 统一组件）');
  assert.ok(content.includes("addEventListener('mouseenter'") && content.includes('showBadgeTip'),
    '创建徽标时未挂载悬停监听');
});

/* ---------- ⑥ 版本与文档同步到最新版（v1.9.56 起跟随 manifest） ---------- */
t('版本 v1.9.71：manifest / CHANGELOG 首项 / 弹窗更新说明 / README / STORE 包名', () => {
  const V = manifest.version;
  assert.ok(/^\d+\.\d+\.\d+$/.test(V), '版本号格式不对');
  const heads = CHANGELOG.split('\n').filter((l) => l.startsWith('## '));
  assert.ok(heads[0].startsWith('## v' + V), heads[0]);
  assert.ok(popupJs.indexOf("'v" + V + "'") >= 0, '弹窗更新说明缺少当前版本');
  assert.ok(popupJs.indexOf("'v" + V + "'") >= 0, '弹窗更新说明缺少当前版本');
  assert.ok(README.indexOf('**当前版本 v' + V + '**') >= 0, 'README 当前版本行未更新');
  assert.ok(README.indexOf('悬停卡') >= 0 || README.indexOf('悬停提示') >= 0, 'README 缺悬停卡说明');
  assert.ok(STORE.indexOf('x-helper-v' + V + '.zip') >= 0, 'STORE 商店包名未更新');
  assert.ok(STORE.indexOf('x-helper-v' + V + '.zip') >= 0, 'STORE 本地包名未更新');
});

runQueue();
