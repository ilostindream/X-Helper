// v1.9.92 回归：两件事
//   A.「关注 / 粉丝」页签每行的关系标签
//      · 报障：粉丝列表里最右栏全是「互关」，而「我未回关对方」那栏明明有 5102 人
//      · 根因：tagFor 结尾是无条件 `return '互关'`，全集页签里只要不是蓝V/认证就全落到它
//      · 这里用 vm 真跑 tagFor，不再靠正则猜
//   B. 批量取关的执行顺序洗牌
//      · 按列表顺序从上到下挨个取关太整齐，真人不会这样；Fisher-Yates 洗牌只改顺序
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8').replace(/\r\n/g, '\n');
const opts = read('src/options.js');
const mut = read('src/mutual-core.js') + read('src/mutual.js');

let pass = 0, fail = 0;
function t(name, fn) {
  try { fn(); pass++; console.log('  ok  ' + name); }
  catch (e) { fail++; console.log('  FAIL ' + name + ' :: ' + e.message); }
}
function slice(src, start, end) {
  const a = src.indexOf(start);
  assert.ok(a >= 0, '找不到起点: ' + start);
  const b = end ? src.indexOf(end, a + start.length) : src.length;
  assert.ok(b > a, '找不到终点: ' + end);
  return src.slice(a, b);
}

const TAG = slice(opts, 'function tagFor(u, t, cls) {', '// ===== v1.9.86');
const ctx = {};
vm.createContext(ctx);
ctx.t = ctx.t || ((s) => s); ctx.MC = ctx.MC || { RESTRICTED: ['fake_account', 'timeout', 'suspended'] };
// tagFor 里用到 esc()（蓝V 徽章的 title 转义），vm 上下文补一个最小实现
vm.runInContext('function esc(s){return String(s==null?"":s);}', ctx);
// v1.9.100：徽章移到 @ID 后，tagFor 只返回关系标签；徽章由同一切片里的 idBadge() 提供
vm.runInContext(TAG + '\nthis.__t = tagFor; this.__badge = idBadge;', ctx);
const tag = ctx.__t;
const badge = ctx.__badge;

// 最小 classify 结果：3 个互关、1 个对方未回关我、2 个我未回关
const CLS = {
  mutual: [{ id: 'm1' }, { id: 'm2' }, { id: 'm3' }],
  notback: [{ id: 'n1' }],
  idont: [{ id: 'i1' }, { id: 'i2' }]
};

console.log('\n== 1. 粉丝页签：逐行标真实关系 ==');

t('粉丝里我关注了的人标「互关」', () => {
  assert.ok(tag({ id: 'm1' }, 'followers', CLS).indexOf('互关') >= 0, '互关者没标互关');
});
t('粉丝里我未回关的人标「未回关对方」', () => {
  const h = tag({ id: 'i1' }, 'followers', CLS);
  assert.ok(h.indexOf('未回关对方') >= 0, '得到 ' + h);
  assert.ok(h.indexOf('互关') < 0, '未回关的粉丝仍被标成互关（报障场景）');
});
t('粉丝里的蓝V：关系标签 + ID后徽章都在，不互相顶掉', () => {
  const u = { id: 'i2', blue: true };
  const h = tag(u, 'followers', CLS);
  assert.ok(h.indexOf('未回关对方') >= 0, '蓝V 把关系标签挤掉了');
  assert.ok(badge(u).indexOf('mut-vb') >= 0, '蓝V 徽标丢了（应在 @ID 后）');
  assert.ok(tag({ id: 'm2', blue: true }, 'followers', CLS).indexOf('互关') >= 0, '互关的蓝V没标互关');
});

t('报障场景：关注页签里蓝V 也必须标出关系', () => {
  // 用户截图：关注列表里只有「互关」和「蓝V」两种标签，看不出蓝V 里谁没回关我
  const nbU = { id: 'n1', blue: true };
  const nb = tag(nbU, 'following', CLS);
  assert.ok(nb.indexOf('未回关') >= 0, '蓝V 未回关我的人没标未回关：' + nb);
  assert.ok(badge(nbU).indexOf('mut-vb') >= 0, '蓝V 徽标丢了：' + nb);
  const mutU = { id: 'm1', blue: true };
  const mut = tag(mutU, 'following', CLS);
  assert.ok(mut.indexOf('互关') >= 0 && badge(mutU).indexOf('mut-vb') >= 0, '互关的蓝V应同时有徽章和关系：' + mut);
  const unk = tag({ id: 'zz', blue: true }, 'following', CLS);
  assert.ok(unk.indexOf('未知') >= 0, '状态未知的蓝V 被猜成了互关：' + unk);
});

t('v1.9.100 新架构：徽章在 @ID 后、关系在最右栏，渲染行两者都在', () => {
  const u = { id: 'm1', blue: true };
  const h = tag(u, 'following', CLS);
  assert.ok(/^<span class="mut-tag/.test(h), '关系标签应在最右栏：' + h);
  assert.strictEqual(h.indexOf('mut-vb'), -1, 'tagFor 里不该再有徽章（会与 ID 后重复）');
  assert.ok(badge(u).indexOf('mut-idbadge') >= 0, '徽章应由 idBadge 提供、放在 @ID 后');
  assert.ok(/\.mut-idbadge/.test(read('src/options.css')), 'CSS 缺 .mut-idbadge 样式');
});

console.log('\n== 2. 关注页签 ==');
t('互关 / 未回关 / 未知 三种分明', () => {
  assert.ok(tag({ id: 'm3' }, 'following', CLS).indexOf('互关') >= 0, '互关没标互关');
  assert.ok(tag({ id: 'n1' }, 'following', CLS).indexOf('未回关') >= 0, '未回关我的人没标未回关');
  const unk = tag({ id: 'zz', followedBy: null }, 'following', CLS);
  assert.ok(unk.indexOf('未知') >= 0, 'X 没给状态时应显示未知：' + unk);
  assert.ok(unk.indexOf('互关') < 0, '未知被猜成了互关');
});

console.log('\n== 3. 其它页签不变 ==');
t('「我未回关对方」页签文案保留', () => {
  assert.ok(tag({ id: 'i1' }, 'idont', CLS).indexOf('未回关对方') >= 0, 'idont 文案变了');
});
t('「未回关我 / 曾互关」标签保留', () => {
  assert.ok(tag({ id: 'n1' }, 'notback', CLS).indexOf('未回关') >= 0, 'notback 标签丢了');
  assert.ok(tag({ id: 'n1' }, 'ever', CLS).indexOf('已取关我') >= 0, 'ever 标签丢了');
});
t('受限 / 封禁标记依然最优先', () => {
  assert.ok(tag({ id: 'm1', interstitial: 'suspended' }, 'followers', CLS).indexOf('疑似封禁') >= 0,
    '受限标记被关系标签盖掉了');
});
t('兜底不再无条件说「互关」', () => {
  const h = tag({ id: 'nobody' }, 'all', CLS);
  assert.ok(h.indexOf('互关') < 0, '不在互关集合里的人被兜底成互关：' + h);
});

console.log('\n== 4. 传参 ==');
t('render 把 classify 结果传给 tagFor', () => {
  assert.ok(/tagFor\(u, tab, r\.cls\)/.test(opts), 'render 未传 cls，没法判定真实关系');
});

console.log('\n== 5. 简介卡的关系措辞（与行标签同一口径）==');
const REL = slice(opts, 'function relLabel(u, cls) {', 'function hideCard() {');
const rctx = {};
vm.createContext(rctx);
rctx.t = rctx.t || ((s) => s); rctx.MC = rctx.MC || { RESTRICTED: ['fake_account', 'timeout', 'suspended'] };
vm.runInContext(REL + '\nthis.__r = relLabel;', rctx);
const relLabel = rctx.__r;

t('互关 / 你未回关 TA / TA 未回关你 / TA 关注了你 四种说法分明', () => {
  assert.strictEqual(relLabel({ id: 'm1' }, CLS), '互相关注');
  assert.strictEqual(relLabel({ id: 'i1' }, CLS), '你未回关 TA');
  assert.strictEqual(relLabel({ id: 'n1', followedBy: false }, CLS), 'TA 未回关你');
  assert.strictEqual(relLabel({ id: 'x', followedBy: true }, CLS), 'TA 关注了你');
});
t('不再出现「已关注」这种主客不分的措辞', () => {
  assert.ok(!/return '已关注'/.test(opts), '简介卡还在用「已关注」，容易被读成「我关注了他」');
});

console.log('\n== 6. 批量取关顺序打乱 ==');

const shuffleSrc = slice(mut, 'function shuffleIds(arr) {', 'async function runBulk(ids) {');
const sctx = {};
vm.createContext(sctx);
sctx.t = sctx.t || ((s) => s); sctx.MC = sctx.MC || { RESTRICTED: ['fake_account', 'timeout', 'suspended'] };
vm.runInContext(shuffleSrc + '\nthis.__s = shuffleIds;', sctx);
const shuffleIds = sctx.__s;

t('洗牌不增不减，也不改动传入的数组', () => {
  const src = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
  const copy = src.slice();
  const out = shuffleIds(src);
  assert.deepStrictEqual(out.slice().sort(), copy.slice().sort(), '洗牌把元素弄丢或弄多了');
  assert.deepStrictEqual(src, copy, '洗牌改动了原数组');
});

t('洗牌后顺序确实变了（不是原样返回）', () => {
  const src = 'abcdefghijklmnopqrst'.split('');
  const seen = new Set();
  for (let i = 0; i < 40; i++) seen.add(shuffleIds(src).join(''));
  assert.ok(seen.size > 5, '40 次洗牌只出现 ' + seen.size + ' 种排列，不太像真随机');
});

t('洗牌是均匀的（每个位置落到各元素的概率接近）', () => {
  // 只看首位分布：3 个元素各 1/3，500 次里每个元素当首位的次数应在 110–230 之间
  const src = ['a', 'b', 'c'];
  const cnt = { a: 0, b: 0, c: 0 };
  for (let i = 0; i < 500; i++) cnt[shuffleIds(src)[0]]++;
  ['a', 'b', 'c'].forEach((k) => {
    assert.ok(cnt[k] > 110 && cnt[k] < 230, '首位分布不均：' + JSON.stringify(cnt));
  });
});

t('runBulk 取关前先洗牌', () => {
  const body = slice(mut, 'async function runBulk(ids) {', 'function stopBulk()');
  assert.ok(/const list = shuffleIds\(/.test(body), 'runBulk 没洗牌，仍按勾选顺序挨个取关');
});

t('二次确认里说明了顺序会打乱', () => {
  assert.ok(/执行顺序会打乱/.test(opts), '确认框没说明顺序随机，用户会以为按顺序执行');
});

console.log('\n== 7. 版本 ==');
t('版本已升到 1.9.92', () => {
  const man = JSON.parse(read('manifest.json'));
  const V = man.version;
  assert.ok(/^\d+\.\d+\.\d+$/.test(V), '版本号格式不对');
  assert.ok(read('CHANGELOG.md').includes('## v' + V), 'CHANGELOG 缺当前版本');
  assert.ok(read('src/popup.js').includes("'v" + V + "'"), '弹窗更新说明缺当前版本');
});

console.log('\nPASS=' + pass + ' FAIL=' + fail + '\n');
if (fail) process.exit(1);
