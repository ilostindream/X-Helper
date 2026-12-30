// v1.9.100 回归：认证徽章放到 @ID 后面，覆盖所有关注/粉丝/筛选列表。
// 背景：徽章原来只在最右栏 tagFor() 里，但那函数在「未回关/已取关/未回关对方/
// 特别」等页签提前 return，压根走不到徽章，所以那些列表一个蓝V都看不到。
// 这里既用 vm 真跑 idBadge() 的三种认证状态，也断言渲染落点与去重。
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8').replace(/\r\n/g, '\n');
const opts = read('src/options.js');
const css = read('src/options.css');
const man = JSON.parse(read('manifest.json'));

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

// 把 esc + VB_PATH + vbIcon + idBadge 切进同一个 vm 上下文真跑
const ESC = slice(opts, 'const esc =', 'const mut = (id)');
const VB = slice(opts, "const VB_PATH = 'M20.396", '// ===== v1.9.86');
const ctx = { t: (s) => s };
vm.createContext(ctx);
vm.runInContext(ESC + '\n' + VB + '\nthis.__idBadge = idBadge;', ctx);
const idBadge = ctx.__idBadge;

console.log('\n== 1. idBadge 三种认证状态（vm 真跑） ==');

t('蓝V用户：返回含 mut-vb 的徽章（蓝色）', () => {
  const out = idBadge({ blue: true });
  assert.ok(out.indexOf('mut-idbadge') >= 0, '缺 idbadge 容器');
  assert.ok(out.indexOf('class="mut-vb"') >= 0, '蓝V应有 mut-vb（蓝色）');
  assert.ok(out.indexOf('X 蓝V 认证') >= 0, '缺蓝V说明');
});

t('其他认证（金V）：返回金色徽章 mut-vb gold', () => {
  const out = idBadge({ verified: true });
  assert.ok(out.indexOf('mut-vb gold') >= 0, '金V应有 mut-vb gold');
  assert.ok(out.indexOf('X 认证账号') >= 0, '缺认证说明');
});

t('蓝V优先于金V：both 为 true 时只出蓝色', () => {
  const out = idBadge({ blue: true, verified: true });
  assert.ok(out.indexOf('class="mut-vb"') >= 0, '应出蓝V');
  assert.strictEqual(out.indexOf('gold'), -1, '蓝V不应再出金色');
});

t('无认证：返回空串，不渲染任何徽章', () => {
  assert.strictEqual(idBadge({ blue: false, verified: false }), '');
  assert.strictEqual(idBadge(null), '');
});

t('徽章是内联 SVG（不发请求、不依赖外部图片）', () => {
  const out = idBadge({ blue: true });
  assert.ok(out.indexOf('<svg') >= 0 && out.indexOf('<path') >= 0, '不是内联 SVG');
  assert.strictEqual(out.indexOf('<img'), -1, '不应出现 img 外链');
});

console.log('\n== 2. 渲染落点：所有列表都走这一行 ==');

t('列表行 @ID 后调用了 idBadge(u)', () => {
  const m = /主页">@'\) \+ esc\(u\.handle \|\| u\.id\) \+ idBadge\(u\)/.test(opts);
  assert.ok(m, '@ID 后没注入 idBadge');
});

t('徽章注入位置在 <b> 内、昵称 <span> 之前', () => {
  const seg = slice(opts, '" title="点击打开 @', 'tagFor(u, tab, r.cls)');
  const iBadge = seg.indexOf('idBadge(u)');
  const iBClose = seg.indexOf('</b>');
  assert.ok(iBadge >= 0 && iBClose >= 0 && iBadge < iBClose, '徽章不在 @ID 的 <b> 内');
});

t('最右栏 tagFor 不再重复渲染徽章', () => {
  const tf = slice(opts, 'function tagFor(u, t, cls) {', 'const VB_PATH');
  assert.strictEqual(tf.indexOf('vbIcon('), -1, 'tagFor 里仍有 vbIcon，会与 ID 后的重复');
  assert.strictEqual(tf.indexOf('mut-tags'), -1, 'tagFor 里仍有 mut-tags 容器');
});

t('简介卡保留徽章（悬停时名字后仍有，属另一处，不在本次移除范围）', () => {
  const seg = slice(opts, 'function showCard(id, anchor) {', 'function hookProfile');
  assert.ok(seg.indexOf('vbIcon(') >= 0, '简介卡徽章被误删');
});

console.log('\n== 3. 样式 ==');

t('@ID 用 flex 布局让徽章与 handle 同一行', () => {
  assert.ok(/\.mut-row \.who b \{[^}]*display:flex/.test(css), '.who b 未改 flex');
  assert.ok(/\.mut-row \.who b \.mut-idbadge/.test(css), '缺 idbadge 样式');
});

t('徽章尺寸收窄到 14px 贴合行高', () => {
  assert.ok(/\.mut-idbadge \.mut-vb \{ width:14px; height:14px/.test(css), '徽章尺寸未收窄');
});

console.log('\n== 4. 版本 ==');
t('manifest 版本号有效且文档已同步', () => {
  assert.ok(/^\d+\.\d+\.\d+$/.test(man.version), '版本号格式不对');
  assert.ok(require('fs').readFileSync(require('path').join(__dirname, '..', 'CHANGELOG.md'), 'utf8').includes('## v' + man.version), '更新日志缺少当前版本');
});

console.log('\n合计：' + pass + ' 通过，' + fail + ' 失败\n');
if (fail) process.exit(1);
