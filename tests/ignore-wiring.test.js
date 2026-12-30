// v1.9.127 回归：关系手帐「忽略」接线恢复
// 背景：ST.ignored 自 v1.9.70 重做起只写不读——设置页「忽略」按钮经 cmd 落盘，
// 但设置页列表管线（filtered）从不过滤，点忽略毫无效果（v1.9.69 原设计是经
// filterSort(list, tab, kind, query, ST.ignored) 在列表层排除）。
// 本测试钉住三段接线：写侧（mutual.js ignoreUser）、按钮与命令（options.js）、
// 读侧（options.js filtered 必须按 ST.ignored 过滤列表）。
const fs = require('fs');
const path = require('path');
const assert = require('assert');

const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8').replace(/\r\n/g, '\n');
const mutSrc = read('src/mutual-core.js') + read('src/mutual.js');
const optSrc = read('src/options.js');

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

console.log('\n== 忽略接线 ==');
t('写侧：ignoreUser 仍写 ST.ignored 并保存', () => {
  const seg = slice(mutSrc, 'async function ignoreUser(id)', 'async function toggleStar');
  assert.ok(/ST\.ignored\[id\] = 1/.test(seg), 'ignoreUser 没写 ST.ignored');
  assert.ok(/saveState\(\)/.test(seg), 'ignoreUser 没保存');
  const api = slice(mutSrc, 'window.XAM.Mutual = {', '};');
  assert.ok(/ignore: ignoreUser/.test(api), 'XAM.Mutual 没暴露 ignore');
});
t('按钮与命令：列表行有「忽略」按钮，点击发 cmd ignore', () => {
  assert.ok(/data-ignore=/.test(optSrc), '行模板里没有 data-ignore 按钮');
  const seg = slice(optSrc, "box.querySelectorAll('[data-ignore]')", "mut('mutSelCount')");
  assert.ok(/cmd\(\{ cmd: 'ignore', id: b\.dataset\.ignore \}/.test(seg), '点击没发 ignore 命令');
});
t('读侧：filtered() 按 ST.ignored 过滤列表', () => {
  const seg = slice(optSrc, 'function filtered() {', 'function tagFor');
  assert.ok(/ST\.ignored/.test(seg), 'filtered 没读 ST.ignored（接线又断了）');
  assert.ok(/list = list\.filter\(\(u\) => !igMap\[u\.id\]\)/.test(seg) ||
            /list\.filter\(\(u\) => !.*ignored/.test(seg),
            'filtered 没有按忽略名单过滤 list');
  // 过滤必须发生在取页签列表之后、其余筛选之前（紧跟 cls[tab] 取表）
  const atList = seg.indexOf('cls[tab]');
  const atIg = seg.indexOf('ST.ignored');
  assert.ok(atList >= 0 && atIg > atList, '忽略过滤不在取表之后');
});

console.log('\n结果：' + pass + ' 通过, ' + fail + ' 失败');
process.exit(fail ? 1 : 0);
