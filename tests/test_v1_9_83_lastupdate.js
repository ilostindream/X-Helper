// v1.9.83 回归：结果行在注册时间后标「最后更新」，并支持按页补查；去掉「特别关注」页签
const fs = require('fs');
const path = require('path');
const assert = require('assert');

const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8').replace(/\r\n/g, '\n');
const html = read('src/options.html');
const opts = read('src/options.js');
const mut = read('src/mutual-core.js') + read('src/mutual.js');
const inj = read('src/inject.js');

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

console.log('\n== 1. 结果行文案：注册后面跟「最后更新」 ==');

t('actText 输出「最后更新 YYYY-MM」', () => {
  assert.ok(/最后更新 /.test(opts), '缺少「最后更新」文案');
  assert.ok(!/最后发推 /.test(opts), '旧文案「最后发推」应已替换');
});

t('一条推文都没有时显示「从未发推」，不是空白', () => {
  assert.ok(/u\.lastActive === 0\) return t\(' · 从未发推'\)/.test(opts), '0 应显示「从未发推」');
});

t('拼接顺序：注册时间 → 最后更新 → 往来', () => {
  const line = slice(opts, '+ regText(u) +', '+ \'</span></div>\'');
  assert.ok(line.indexOf('actText(u)') >= 0, '结果行未拼 actText');
  assert.ok(line.indexOf('regText(u)') < line.indexOf('actText(u)'), '「最后更新」应在注册时间之后');
});

console.log('\n== 2. 按页补查（设置页按钮） ==');

t('分页栏出现「补查本页更新」按钮', () => {
  assert.ok(/data-deep=/.test(opts), '缺少 data-deep 按钮');
  assert.ok(/补查本页更新 /.test(opts), '缺少补查按钮文案');
  assert.ok(/重查本页更新/.test(opts), '全部查过时应提供整页重查');
});

t('只补查「本页还没有 lastActive」的账号，全都查过才整页重查', () => {
  const seg = slice(opts, 'const todoDeep =', 'if (dp) dp.addEventListener');
  assert.ok(/typeof u\.lastActive !== 'number'/.test(seg), '未按 lastActive 判断待补查');
  assert.ok(/todoDeep\.length \? todoDeep : rows/.test(seg) || /todoDeep\.length \? todoDeep : rows/.test(opts),
    '未在「全查过」时退化为整页重查');
});

t('点击后向 X 页发 deepPage 指令，而不是重跑整轮检测', () => {
  const seg = slice(opts, "if (dp) dp.addEventListener", 'const sa = pg.querySelector');
  assert.ok(/cmd: 'deepPage'/.test(seg), '未发送 deepPage 指令');
  assert.ok(!/cmd: 'scan'/.test(seg), '不该重跑整轮检测');
  assert.ok(/findXTab\(/.test(seg), '未先定位 X 标签页');
});

t('按钮在分页栏里、与其他翻页元素并列', () => {
  const seg = slice(opts, 'pg.innerHTML = (canBulk', 'const dp = pg.querySelector');
  assert.ok(/deepBtn/.test(seg), '按钮未拼进分页栏');
  assert.ok(seg.indexOf('mutPgNext') < seg.indexOf('deepBtn'), '补查按钮应排在翻页之后');
});

console.log('\n== 3. 核心库：startDeepPage ==');

t('存在 startDeepPage，并且只做补查不动列表', () => {
  const seg = slice(mut, 'function startDeepPage', 'function startScan');
  // v1.9.89：deep 消息多了 gentle 字段（温和模式），page: true 仍是关键标记
  assert.ok(/post\(\{ type: 'deep', items: list, selfHandle: selfHandle\(\), page: true, gentle: gentleOn \}\)/.test(seg),
    '未带 page 标记发 deep');
  assert.ok(!/mutFetchList|type: 'scan'/.test(seg), '补查不该重新读列表');
});

t('空页 / 正在检测时给出可读反馈，不静默返回', () => {
  const seg = slice(mut, 'function startDeepPage', 'function startScan');
  assert.ok(/本页没有需要补查的账号/.test(seg), '空列表应有提示');
  assert.ok(/正在检测或补查中/.test(seg), '检测中应提示稍后');
});

t('补查期间的 scanning 状态会置起，停止按钮仍可用', () => {
  const seg = slice(mut, 'function startDeepPage', 'function startScan');
  assert.ok(/scanning = true/.test(seg), '未置 scanning');
  assert.ok(/scanStartedAt = Date\.now\(\)/.test(seg), '未刷新起始时间（僵尸判定会误杀）');
});

t('cmd deepPage 已接线，并导出到 XAM.Mutual', () => {
  // v1.9.94：接线从单行改成带返回值的块（自动补查要据此判断是否真的发起）
  assert.ok(/cmd === 'deepPage'\) \{[\s\S]{0,120}?startDeepPage\(msg\.items/.test(mut), '命令未接线');
  assert.ok(/deepPage: startDeepPage/.test(mut), '未导出 deepPage');
});

t('回执区分「整轮检测」与「本页补查」文案', () => {
  const seg = slice(mut, 'async function onDeepDone', 'function selfHandle');
  assert.ok(/d && d\.page/.test(seg), '未区分 page 回执');
  assert.ok(/本页补查完成/.test(seg), '缺少本页补查文案');
});

console.log('\n== 4. 注入层：page 标记一路透传 ==');

t('mutDeep 接收 page 并传给 mutDeepRun', () => {
  assert.ok(/async function mutDeep\(items, selfHandle, page\)/.test(inj), 'mutDeep 未接 page');
  assert.ok(/await mutDeepRun\(items, selfHandle, page\)/.test(inj), '未把 page 传给 mutDeepRun');
});

t('deepDone 回执带 page，中途停止也带', () => {
  const seg = slice(inj, 'async function mutDeepRun', 'function mutListTotal');
  assert.strictEqual((seg.match(/page: !!page/g) || []).length >= 3, true, 'deepDone 应全部带 page 标记');
});

t('消息分发把 d.page 传下去', () => {
  assert.ok(/mutDeep\(d\.items \|\| d\.ids \|\| \[\], d\.selfHandle \|\| '', d\.page\)/.test(inj),
    '分发未传 page');
});

console.log('\n== 5. 去掉「特别关注」页签 ==');

t('设置页不再有 star 页签', () => {
  assert.ok(!/data-tab="star"/.test(html), 'star 页签应已删除');
  assert.ok(!/特别关注/.test(html), '「特别关注」文案应已删除');
});

t('结果行不再渲染 ★ 按钮与 star 绑定', () => {
  assert.ok(!/data-star="'/.test(opts), '行内星标按钮应已删除');
  assert.ok(!/querySelectorAll\('\[data-star\]'\)/.test(opts), '星标事件绑定应已删除');
});

t('其余页签仍在（关注/粉丝已拆分）', () => {
  ['following', 'followers', 'mutual', 'notback', 'idont', 'ever'].forEach((k) => {
    assert.ok(html.indexOf('data-tab="' + k + '"') >= 0, '缺页签 ' + k);
  });
});

console.log('\n== 6. 版本与文档 ==');

t('版本号至少 1.9.83', () => {
  const mf = JSON.parse(read('manifest.json'));
  assert.ok(Number(String(mf.version).split('.')[2]) >= 83, '版本应不低于 1.9.83');
  assert.ok(read('README.md').includes('**当前版本 v' + mf.version + '**'), 'README 版本未同步');
  assert.ok(read('CHANGELOG.md').includes('## v' + mf.version), 'CHANGELOG 缺当前版本');
  assert.ok(read('src/popup.js').includes("'v" + mf.version + "'"), '弹窗说明缺当前版本');
});

console.log('\nPASS=' + pass + ' FAIL=' + fail);
process.exit(fail ? 1 : 0);
