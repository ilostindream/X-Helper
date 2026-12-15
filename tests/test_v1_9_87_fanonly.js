// v1.9.87 回归：粉丝列表截断判定不再依赖 DOM 总数；新增「只补读粉丝列表」；滚动改抖动推进
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8').replace(/\r\n/g, '\n');
const inj = read('src/inject.js');
const mut = read('src/mutual-core.js') + read('src/mutual.js');
const opts = read('src/options.js');
const html = read('src/options.html');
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

console.log('\n== 1. 截断判定不再看 total（核心 bug） ==');

t('空页 + 还有游标 = 截断，不再要求游标变化', () => {
  const body = slice(inj, 'const progressed = order.length > before;', 'emptyRetry = 0;');
  assert.ok(/truncated = !!r\.cursor;/.test(body), '空页仍要求游标变化才算截断');
  assert.ok(!/truncated = !!\(r\.cursor && r\.cursor !== cursor\)/.test(body), '仍在要求游标必须变化');
});

t('游标不前进也不再依赖 total', () => {
  const body = slice(inj, 'if (r.cursor === cursor) {', 'cursor = r.cursor;');
  assert.ok(/truncated = !\(total > 0 && order\.length >= total \* 0\.9\);/.test(body), '仍写成 total>0 才判');
  assert.ok(!/truncated = total > 0 \?/.test(body), '仍是三元依赖 total');
});

console.log('\n== 2. 滚动补齐：真的会滚动 ==');

t('滚到底后回滚再滚到底（触发 IntersectionObserver）', () => {
  const fn = slice(inj, 'async function mutScrollFallback', 'async function mutScan(');
  assert.ok(/window\.scrollTo\(0, se\.scrollHeight\);/.test(fn), '缺滚到底');
  assert.ok(/window\.scrollBy\(0, -400\);/.test(fn), '缺回滚抖动');
  const firstTo = fn.indexOf('window.scrollTo(0, se.scrollHeight)');
  const by = fn.indexOf('window.scrollBy(0, -400)');
  const secondTo = fn.indexOf('window.scrollTo(0, se.scrollHeight)', firstTo + 10);
  assert.ok(firstTo >= 0 && by > firstTo && secondTo > by, '抖动顺序不对');
});

t('轮次与耐心都提高了', () => {
  const fn = slice(inj, 'async function mutScrollFallback', 'async function mutScan(');
  assert.ok(/rounds < 100/.test(fn), '轮次上限不是 100');
  assert.ok(/idle >= 4/.test(fn), '连续无新增容忍不是 4 轮');
  assert.ok(/Date\.now\(\) \+ 1500/.test(fn), '每轮等待不是 1.5 秒');
});

t('路径匹配放宽到子路径', () => {
  const fn = slice(inj, 'async function mutScrollFallback', 'async function mutScan(');
  assert.ok(/\\\/followers\(\\\/\|\$\)/.test(fn), '粉丝页匹配过严');
  assert.ok(/offPage: true/.test(fn), '未标记「不在该页」');
});

t('补齐结果回传设置页', () => {
  assert.ok(/fanScroll = fb\.offPage \? 'offpage'/.test(inj), '未回传补齐结局');
  assert.ok(/fanScroll: fanScroll,/.test(inj), 'scanDone 未带 fanScroll');
});

console.log('\n== 3. 只补读粉丝列表 ==');

t('注入层支持 onlyFollowers，跳过关注列表', () => {
  const fn = slice(inj, 'async function mutScan(', 'async function mutUnfollow');
  // v1.9.89：签名加了 gentle（温和模式）
  assert.ok(/async function mutScan\(selfHandle, wantDeep, onlyFollowers, gentle\)/.test(fn), '签名未扩展');
  assert.ok(/if \(onlyFollowers\) \{/.test(fn), '缺 onlyFollowers 分支');
  assert.ok(/onlyFollowers: !!onlyFollowers/.test(fn), 'scanDone 未带标记');
  assert.ok(/mutScan\(d\.selfHandle, d\.deep === true, d\.onlyFollowers === true, d\.gentle === true\)/.test(inj), '消息分发未传参');
});

t('只补粉丝时按「已存关注 + 新粉丝」重算分类', () => {
  const body = slice(mut, 'const folUse =', 'const base =');
  assert.ok(/Object\.keys\(ST\.following \|\| \{\}\)\.map/.test(body), '未取已存关注列表');
  assert.ok(/classify\(folUse, fanUse/.test(body), '未用合并后的数据分类');
});

t('粉丝只增不减地合并', () => {
  // v1.9.90：else 分支多了「新旧快照比对」（重建曾互关池），终点改到真正覆盖列表那一行
  const body = slice(mut, 'if (d.onlyFollowers) {', 'ST.following = nextFol;');
  assert.ok(/ST\.followers\[k\] = add\[k\]/.test(body), '未合并粉丝');
  assert.ok(!/ST\.following = indexUsers\(fol\)/.test(body), '只补粉丝时不该覆盖关注列表');
});

t('只补粉丝不清空关注计数', () => {
  assert.ok(/const folN = d\.onlyFollowers \? Object\.keys\(ST\.following \|\| \{\}\)\.length/.test(mut), '关注计数会被清成 0');
  assert.ok(/folTotal: Number\(d\.folTotal \|\| 0\) \|\| Number\(prev\.folTotal \|\| 0\)/.test(mut), '总数未沿用上次');
});

t('设置页有按钮且走 scan + onlyFollowers', () => {
  assert.ok(/id="mutFanOnly"/.test(html), '缺按钮');
  assert.ok(/mut\('mutFanOnly'\)\.addEventListener/.test(opts), '缺点击绑定');
  assert.ok(/onlyFollowers: true/.test(opts), '未传 onlyFollowers');
});

console.log('\n== 4. 标签页挑选与诊断文案 ==');

t('每次探测都重新广播，不再缓存命中直接返回', () => {
  const fn = slice(opts, 'function findXTab(cb) {', 'function loadAndRender()');
  assert.ok(!/if \(xTabId != null && list\.some\(\(t\) => t\.id === xTabId\)\) \{ cb\(xTabId\); return; \}/.test(fn),
    '仍在用缓存提前返回');
  assert.ok(/const cached =/.test(fn), '未把缓存当兜底候选');
  assert.ok(/verified_followers/.test(fn), '未认 verified_followers 页');
});

t('诊断行说清滚动补齐的四种结局', () => {
  const body = slice(opts, "const fs = String(g.fanScroll || '');", 'dg.textContent = line;');
  ['offpage', 'ok', 'empty', 'err'].forEach((k) => {
    assert.ok(body.indexOf("'" + k + "'") >= 0, '缺 ' + k + ' 分支');
  });
  assert.ok(/打开我的粉丝页/.test(body), '未给出下一步动作');
});

t('粉丝列表不可信时露出补读入口', () => {
  assert.ok(/d0\.fanTrunc \|\| d0\.fanScroll === 'offpage'/.test(opts), '入口显隐条件未更新');
});

console.log('\n== 5. 版本与文档 ==');

t('版本已升到 ' + man.version, () => {
  assert.ok(Number(String(man.version).split('.')[2]) >= 87, '版本应不低于 1.9.87');
  assert.ok(read('README.md').includes('**当前版本 v' + man.version + '**'), 'README 版本未同步');
  assert.ok(read('CHANGELOG.md').includes('## v' + man.version), 'CHANGELOG 缺当前版本');
  assert.ok(read('src/popup.js').includes("'v" + man.version + "'"), '弹窗说明缺当前版本');
  assert.ok(read('STORE.md').includes('x-helper-store-v' + man.version + '.zip'), 'STORE 包名未同步');
});

console.log('\nPASS=' + pass + ' FAIL=' + fail);
process.exit(fail ? 1 : 0);
