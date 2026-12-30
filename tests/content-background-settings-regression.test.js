/* v1.9.40 回归测试：时间线徽章新增「昨发」（昨日发帖数）
 *  需求：在「今发 N」旁边显示「昨发 M」，用于对比推友今 / 昨两天的发帖量
 *  口径：与「今发」完全一致 —— 昨天在你时间线里刷到的、发布于昨天的原创帖数；
 *        不是该账号全站发帖总数，零额外请求
 *  实现：跨天清空 state.authors 前冻结成 { date, counts } 轻量快照，随 KEY 持久化；
 *        读取时校验 date 必须是本地昨天；覆盖「跨天时扩展没开着」与多页签同步
 *  跑法：node tests/content-background-settings-regression.test.js
 */
'use strict';
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const vm = require('vm');

const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8').replace(/\r\n/g, '\n');
const content = read('src/content.js');
const background = read('src/background.js');
const settingsJs = read('src/settings.js');
const optionsHtml = read('src/options.html');
const optionsJs = read('src/options.js');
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

/* ---------- ① vm 切片：时间 / state / 昨日快照全套函数，真实执行 ---------- */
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
    dayString, todayStr, yesterdayStr, localDate,
    countsFromAuthors, setYesterdaySnapshot, yesterdayCountOf,
    ensureState, updateBadge, badgeTipHtml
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

// v1.9.41 起徽章是分段 DOM（含 📝 图标 / 今发 / 昨发 / 其余列），这里用一个
// 迷你 DOM 模拟 innerHTML → textContent 的派生关系，让文本断言仍走真实渲染结果。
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

// 独立于被测代码，算出「本地昨天」的期望字符串
function expectedYesterday() {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  const p = (n) => (n < 10 ? '0' + n : '' + n);
  return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
}

/* ---------- ② 日期与快照纯逻辑 ---------- */

t('yesterdayStr 返回本地自然日的昨天（不是滚动 24 小时）', () => {
  assert.strictEqual(API.yesterdayStr(), expectedYesterday());
  assert.ok(/^\d{4}-\d{2}-\d{2}$/.test(API.yesterdayStr()));
  assert.notStrictEqual(API.yesterdayStr(), API.todayStr());
});

t('dayString / localDate 按本地日期分桶，非法时间戳返回空串', () => {
  const d = new Date(2026, 10, 6, 23, 30);
  assert.strictEqual(API.dayString(d), '2026-11-06');
  assert.strictEqual(API.localDate(d.getTime()), '2026-11-06');
  assert.strictEqual(API.localDate(NaN), '');
});

t('countsFromAuthors 只取 post 数组长度、handle 统一小写、忽略脏数据', () => {
  const c = API.countsFromAuthors({
    Alice: { post: ['1', '2', '3'], reply: ['9'] },
    BOB: { post: [] },
    Bad1: { post: 'not-array' },
    Bad2: null
  });
  assert.strictEqual(c.alice, 3);
  assert.strictEqual(c.bob, 0);
  assert.strictEqual(Object.prototype.hasOwnProperty.call(c, 'bad1'), false);
  assert.strictEqual(Object.prototype.hasOwnProperty.call(c, 'bad2'), false);
  const empty = API.countsFromAuthors(null);
  assert.strictEqual(typeof empty, 'object');
  assert.strictEqual(Object.keys(empty).length, 0, '跨 vm context 不用 deepStrictEqual，按 key 数断言');
});

t('setYesterdaySnapshot 只接受「昨天」，过期 / 未来日期一律丢弃', () => {
  resetCore();
  const y = API.yesterdayStr();
  API.setYesterdaySnapshot(y, { alice: 4 });
  assert.strictEqual(API.state.yesterday.date, y);
  assert.strictEqual(API.state.yesterday.counts.alice, 4);
  const before = API.state.yesterday;
  API.setYesterdaySnapshot('2020-01-01', { alice: 999 });
  assert.strictEqual(API.state.yesterday, before, '过期快照不应覆盖');
  API.setYesterdaySnapshot('2099-12-31', { alice: 999 });
  assert.strictEqual(API.state.yesterday, before, '未来快照不应覆盖');
});

t('setYesterdaySnapshot 同一天多次合并取较大值，绝不回退', () => {
  resetCore();
  const y = API.yesterdayStr();
  API.setYesterdaySnapshot(y, { alice: 4, bob: 2 });
  API.setYesterdaySnapshot(y, { alice: 1, bob: 7, carol: 3 });
  assert.strictEqual(API.state.yesterday.counts.alice, 4, '不能回退');
  assert.strictEqual(API.state.yesterday.counts.bob, 7, '取较大值');
  assert.strictEqual(API.state.yesterday.counts.carol, 3, '新增 key 应写入');
});

t('yesterdayCountOf：有值（含 0）返回数字，无记录 / 日期过期返回 null', () => {
  resetCore();
  assert.strictEqual(API.yesterdayCountOf('alice'), null, '无快照');
  API.setYesterdaySnapshot(API.yesterdayStr(), { alice: 0, Bob: 5 });
  assert.strictEqual(API.yesterdayCountOf('alice'), 0, '0 是真实记录，不能当无记录');
  assert.strictEqual(API.yesterdayCountOf('BOB'), 5, 'handle 大小写不敏感');
  assert.strictEqual(API.yesterdayCountOf('nobody'), null);
  API.state.yesterday.date = '2020-01-01';
  assert.strictEqual(API.yesterdayCountOf('bob'), null, '过期快照不得冒充昨天');
});

/* ---------- ③ 跨天：清空前冻结快照 ---------- */

t('ensureState 跨天前把昨日原创帖数冻结成快照，再清空 authors', () => {
  resetCore();
  const y = API.yesterdayStr();
  API.state.date = y;
  API.state.authors = {
    alice: { post: ['1', '2', '3'], reply: ['9'], rt: [] },
    bob: { post: ['4'], reply: [], rt: [] }
  };
  API.ensureState();
  assert.strictEqual(API.state.date, API.todayStr(), '日期应推进到今天');
  assert.strictEqual(Object.keys(API.state.authors).length, 0, '当日统计应清空');
  assert.strictEqual(API.state.yesterday.date, y);
  assert.strictEqual(API.yesterdayCountOf('alice'), 3);
  assert.strictEqual(API.yesterdayCountOf('bob'), 1);
});

t('隔多天没开扩展：用前天数据冒充实昨天必须被丢弃', () => {
  resetCore();
  const d = new Date();
  d.setDate(d.getDate() - 3);
  const p = (n) => (n < 10 ? '0' + n : '' + n);
  const old = d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
  API.state.date = old;
  API.state.authors = { alice: { post: ['1', '2'], reply: [], rt: [] } };
  API.state.yesterday = { date: old, counts: { alice: 2 } };
  API.ensureState();
  assert.strictEqual(API.state.yesterday, null, '过期快照必须清空');
  assert.strictEqual(API.yesterdayCountOf('alice'), null);
});

/* ---------- ④ updateBadge：真实渲染文本 / tooltip / 配色 ---------- */

t('开启昨发：今发 + 昨发 + 评 三段在同一徽标内（含 📝 前缀），颜色为蓝', () => {
  resetCore();
  API.state.authors.alice = { name: '爱丽丝', post: ['1', '2', '3'], reply: ['9'], rt: [], fc: 1234 };
  API.setYesterdaySnapshot(API.yesterdayStr(), { alice: 5 });
  const b = mkBadge('alice');
  API.updateBadge(b);
  assert.strictEqual(b.textContent, '📝今发3 昨发5 评1');
  assert.strictEqual(b.title, '', '原生 title 应清空，改用自定义悬停卡');
  const tip = JSON.stringify(API.badgeTipHtml('alice'));
  assert.ok(tip.includes('今日原创') && tip.includes('3 条'), '卡片缺今日原创');
  assert.ok(tip.includes('昨日原创') && tip.includes('5 条'), '卡片缺昨发');
  assert.ok(!tip.includes('粉丝'), '卡片不该冗余带粉丝数（用户透镜已有）');
});

t('昨发无记录显示 –（不猜 0）；今发为 – 时也能单独显示昨发', () => {
  resetCore();
  const b1 = mkBadge('alice');
  API.state.authors.alice = { name: 'a', post: ['1', '2'], reply: [], rt: [], fc: -1 };
  API.updateBadge(b1);
  assert.strictEqual(b1.textContent, '📝今发2 昨发– 评0');

  const b2 = mkBadge('ghost');                 // 今天没刷到，但昨天刷到过
  API.setYesterdaySnapshot(API.yesterdayStr(), { ghost: 7 });
  API.updateBadge(b2);
  assert.strictEqual(b2.textContent, '📝今发– 昨发7 评–');
  assert.strictEqual(b2.title, '', '占位态不应写原生 title');
  const tip2 = JSON.stringify(API.badgeTipHtml('ghost'));
  assert.ok(tip2.includes('今日原创') && tip2.includes('暂未捕获'), '占位卡片缺今日说明');
  assert.ok(tip2.includes('昨日原创') && tip2.includes('7 条'), '占位卡片缺昨发');
  assert.strictEqual(b2.dataset.sig.includes('rgba(136,153,166'), true, '灰色占位配色');
});

t('关闭昨发：完全回到旧样式「发 N 评 M」，tooltip 不含昨发', () => {
  resetCore();
  ctx.S.badgeShowYesterday = false;
  API.setYesterdaySnapshot(API.yesterdayStr(), { alice: 5 });
  API.state.authors.alice = { name: 'a', post: ['1', '2', '3'], reply: ['9'], rt: [], fc: -1 };
  const b = mkBadge('alice');
  API.updateBadge(b);
  assert.strictEqual(b.textContent, '📝发3 评1');
  assert.strictEqual(b.title, '', '关闭昨发后也不应写原生 title');
  const tip3 = JSON.stringify(API.badgeTipHtml('alice'));
  assert.ok(!tip3.includes('昨日原创'), '关闭昨发后卡片不应再提昨天');
  const g = mkBadge('ghost');
  API.updateBadge(g);
  assert.strictEqual(g.textContent, '📝发– 评–');
});

t('可选列「转 / 粉」追加在昨发之后，顺序不串位', () => {
  resetCore();
  ctx.S.badgeShowRt = true;
  ctx.S.badgeShowFans = true;
  API.state.authors.alice = { name: 'a', post: ['1'], reply: ['2'], rt: ['3'], fc: 12345 };
  API.setYesterdaySnapshot(API.yesterdayStr(), { alice: 4 });
  const b = mkBadge('alice');
  API.updateBadge(b);
  assert.strictEqual(b.textContent, '📝今发1 昨发4 评1 转1 粉12345');
});

t('值未变化时不重写 innerHTML（防止 MutationObserver 自激死循环）', () => {
  resetCore();
  API.state.authors.alice = { name: 'a', post: ['1'], reply: [], rt: [], fc: -1 };
  API.setYesterdaySnapshot(API.yesterdayStr(), { alice: 2 });
  const b = mkBadge('alice');
  API.updateBadge(b);
  assert.strictEqual(b.innerHTMLWrites, 1);
  API.updateBadge(b);
  assert.strictEqual(b.innerHTMLWrites, 1, '第二次不应再写 DOM');
});

/* ---------- ⑤ 持久化链路：跨天没开扩展 / 多页签 / 后台合并 ---------- */

t('persist 两个分支都把 yesterday 写进 KEY，且读合并时能从昨日 authors 冻结', () => {
  assert.ok(content.includes('yesterday: state.yesterday || null, savedAt: Date.now()'), 'force 分支缺 yesterday');
  assert.ok(content.includes('yesterday: state.yesterday || (cur && cur.yesterday) || null'), '合并分支缺 yesterday');
  assert.ok(content.includes("if (!state.yesterday && cur && cur.authors && cur.date === yesterdayStr())"), '缺「跨天没开扩展」补快照');
  assert.ok(content.includes('setYesterdaySnapshot(cur.date, countsFromAuthors(cur.authors))'), '缺从存储昨日统计冻结');
});

t('loadStored 恢复已有快照，并在存储仍是昨天时自动转快照', () => {
  assert.ok(content.includes('d.yesterday.date === yesterdayStr()'), '缺读取时日期校验');
  assert.ok(content.includes("else if (d && d.authors && d.date === yesterdayStr())"), '缺存储仍是昨天的分支');
  assert.ok(content.includes('setYesterdaySnapshot(d.date, countsFromAuthors(d.authors))'), '缺 loadStored 冻结');
});

t('storage.onChanged 同步 yesterday，且放在日期 return 之前', () => {
  const seg = slice(content, "if (area !== 'local' || !ch[KEY]) return;", "if (!nv || nv.date !== todayStr() || !nv.authors) return;");
  assert.ok(seg.includes('setYesterdaySnapshot(nv.yesterday.date'), '同步分支必须在 return 之前');
  assert.ok(seg.includes('yesterdayStr()'), '同步也要校验日期');
});

t('background.js 写 KEY 时保留 yesterday，并在跨天首次合并时冻结', () => {
  const seg = slice(background, 'async function mergeIntoStorage(', '/* meta（rel/heat/notes）');
  assert.ok(seg.includes('yesterday: yst,'), '后台整包重写 KEY 会丢快照');
  assert.ok(seg.includes('yesterdayStr()'), '后台缺昨日日期判定');
  assert.ok(seg.includes('cur.authors'), '后台缺从昨日统计冻结');
  assert.ok(seg.includes('yst.counts[h] >= counts[h]'), '后台合并应取较大值');
});

/* ---------- ⑥ 设置 / UI / 文档 / 版本 ---------- */

t('settings.js：badgeShowYesterday 默认开且规范化为严格布尔', () => {
  assert.ok(settingsJs.includes('badgeShowYesterday: true'), 'DEFAULTS 缺默认值');
  assert.ok(settingsJs.includes('s.badgeShowYesterday = s.badgeShowYesterday !== false;'), 'normSettings 缺规范化');
});

t('options 设置页：chip、初始值、绑定、预览、预览刷新监听全部接上', () => {
  assert.ok(optionsHtml.includes('id="badgeShowYesterday"'), '缺 chip');
  assert.ok(optionsHtml.includes('「昨发」= 昨天在你时间线里刷到的原创帖数'), '缺口径说明');
  assert.ok(optionsJs.includes("$('badgeShowYesterday').checked"), '缺初始值回填');
  assert.ok(optionsJs.includes("bindToggle('badgeShowYesterday', 'badgeShowYesterday')"), '缺保存绑定');
  assert.ok(optionsJs.includes("s.badgeShowYesterday === false ? '发3' : '今发3 昨发5'"), '缺预览文案');
  assert.ok(optionsJs.includes("['badgeShowYesterday', 'badgeShowReply'"), 'chip 变化未刷新预览');
});

t('版本三处一致，CHANGELOG 含当前版本，README 说明昨发与局限', () => {
  assert.ok(/^\d+\.\d+\.\d+$/.test(manifest.version), 'manifest 版本格式异常');
  assert.ok(popupJs.includes("'v" + manifest.version + "'"), 'CHANGELOG 缺当前版本条目');
  assert.ok(README.includes('当前版本 v' + manifest.version), 'README 版本行未同步');
  assert.ok(README.includes('「昨发」（v1.9.40）'), 'README 缺昨发专节');
  assert.ok(README.includes('不是该账号昨天全站发了多少'), 'README 缺口径局限说明');
  assert.ok(README.includes('昨天没开过扩展会显示 `–`'), 'README 缺无记录说明');
  assert.ok(README.includes('快照在**跨天那一刻冻结**'), 'README 缺快照冻结口径');
  assert.ok(README.includes('从旧版本升级到 v1.9.40 当天'), 'README 缺升级首日说明');
});
