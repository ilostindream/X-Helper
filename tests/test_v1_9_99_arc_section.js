/**
 * v1.9.99 回归：原创推文归档从「媒体下载」组独立成「推文归档」分区
 * 纯文本结构断言，不依赖 DOM 运行时。
 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8').replace(/\r\n/g, '\n');
const html = read('src/options.html');
const js = read('src/options.js');

let pass = 0, fail = 0;
function t(name, fn) {
  try { fn(); pass++; console.log('  ✓ ' + name); }
  catch (e) { fail++; console.log('  ✗ ' + name + '\n      ' + e.message); }
}

console.log('\n[v1.9.99] 推文归档独立分区');

// 用分组 id 切出各 group 区块（到下一个 <div class="group" 或注释为止）
function groupBlock(id) {
  const start = html.indexOf('id="' + id + '"');
  if (start < 0) return '';
  const next = html.indexOf('<div class="group"', start + 5);
  return html.slice(start, next < 0 ? html.length : next);
}

t('侧栏新增「推文归档」导航项，紧跟媒体下载之后', () => {
  const nav = Array.from(html.matchAll(/<a href="#(g-[a-z]+)"/g)).map((m) => m[1]);
  const iBk = nav.indexOf('g-bk');
  assert.ok(iBk >= 0, '缺媒体下载导航');
  assert.strictEqual(nav[iBk + 1], 'g-arc', '推文归档应紧跟媒体下载');
  assert.ok(/href="#g-arc"[^>]*>\s*<i>[^<]*<\/i>\s*推文归档/.test(html), '导航文字不是「推文归档」');
});

t('存在独立的 #g-arc 分组，且有专属标题与说明', () => {
  const arc = groupBlock('g-arc');
  assert.ok(arc, '缺 #g-arc 分组');
  assert.ok(/<h2>推文归档<\/h2>/.test(arc), '缺独立标题');
  assert.ok(arc.indexOf('gdesc') >= 0, '缺分组说明');
  assert.ok(arc.indexOf('与「媒体下载」不同') >= 0, '说明未点明与媒体下载的区别');
});

t('归档控件全部位于 #g-arc 分组内', () => {
  const arc = groupBlock('g-arc');
  ['arcH', 'arcFmt', 'arcFrom', 'arcTo', 'arcReply', 'arcStat', 'arcCollect', 'arcStop', 'arcExport', 'arcMsg']
    .forEach((id) => assert.ok(arc.indexOf('id="' + id + '"') >= 0, '归档组缺控件 ' + id));
});

t('媒体下载组不再含任何归档控件', () => {
  const bk = groupBlock('g-bk');
  ['arcH', 'arcFmt', 'arcCollect', 'arcExport'].forEach((id) =>
    assert.strictEqual(bk.indexOf('id="' + id + '"'), -1, '媒体下载组仍残留归档控件 ' + id));
  assert.strictEqual(bk.indexOf('原创推文归档'), -1, '媒体下载组仍残留归档卡片标题');
});

t('每个归档控件 id 在整页只出现一次（无重复）', () => {
  ['arcH', 'arcFmt', 'arcFrom', 'arcTo', 'arcReply', 'arcStat', 'arcCollect', 'arcStop', 'arcExport', 'arcMsg']
    .forEach((id) => {
      const n = (html.match(new RegExp('id="' + id + '"', 'g')) || []).length;
      assert.strictEqual(n, 1, id + ' 出现 ' + n + ' 次');
    });
});

t('导航项、分组定义、GROUP_NAMES 三者数量一致且顺序对应', () => {
  const nav = Array.from(html.matchAll(/<a href="#(g-[a-z]+)"/g)).map((m) => m[1]);
  const groups = Array.from(html.matchAll(/<div class="group" id="(g-[a-z]+)"/g)).map((m) => m[1]);
  const gm = /GROUP_NAMES = \[([^\]]+)\]/.exec(js);
  assert.ok(gm, '缺 GROUP_NAMES');
  const names = gm[1].split(',').map((s) => s.trim().replace(/^'|'$/g, ''));
  assert.strictEqual(nav.length, groups.length, '导航项数与分组数不一致');
  assert.strictEqual(nav.length, names.length, '导航项数与分组名数不一致');
  // 导航顺序与 names 一一对应：第 i 项导航 id 应与 names[i] 语义匹配，重点校验新增项
  assert.strictEqual(nav[5], 'g-arc', '导航第 6 项应为 g-arc（v1.9.119 重组后）');
  assert.strictEqual(names[5], '推文归档', 'GROUP_NAMES 第 6 项应为推文归档');
  // 每个导航 href 都有对应分组
  nav.forEach((id) => assert.ok(groups.indexOf(id) >= 0, '导航 ' + id + ' 无对应分组'));
});

t('分组切换逻辑按导航顺序取元素（不依赖 DOM 物理顺序）', () => {
  assert.ok(js.indexOf("links.map((a) => document.querySelector(a.getAttribute('href')))") >= 0,
    'activate 仍按导航顺序定位分组，g-arc 的物理位置不影响切换');
});

console.log('\n合计：' + pass + ' 通过，' + fail + ' 失败\n');
if (fail) process.exit(1);
