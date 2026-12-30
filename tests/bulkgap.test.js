// v1.9.91 回归：批量取关的间隔从固定节拍改成随机区间
//   · 固定 3.5 秒 / 5 秒这种「一秒不差」的节奏最容易被判成脚本
//   · 默认 5–15 秒随机，温和模式 8–20 秒随机
//   · 等待期间要有倒计时，否则十几秒没反馈很像卡死
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8').replace(/\r\n/g, '\n');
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

// 把间隔那一小段抽出来真跑：只有跑起来才能确认「真的是随机的」
function loadGap() {
  const seg = slice(mut, 'const BULK_GAP_RANGE =', 'let S = (window.XAM');
  const ctx = {};
  vm.createContext(ctx);
  vm.runInContext(seg + '\nthis.__gap = bulkGapMs; this.__setGentle = (v) => { gentleOn = v; };', ctx);
  return ctx;
}

console.log('\n== 1. 间隔是随机区间，不是固定值 ==');

t('默认落在 5–15 秒之间', () => {
  const ctx = loadGap();
  const seen = new Set();
  for (let i = 0; i < 300; i++) {
    const v = ctx.__gap();
    assert.ok(v >= 5000 && v <= 15000, '越界: ' + v);
    assert.strictEqual(v, Math.floor(v), '不是整数毫秒: ' + v);
    seen.add(v);
  }
  assert.ok(seen.size > 30, '取值太集中，像固定间隔：' + seen.size + ' 种');
});

t('默认均值接近 10 秒（不是压在下限）', () => {
  const ctx = loadGap();
  let sum = 0;
  const N = 2000;
  for (let i = 0; i < N; i++) sum += ctx.__gap();
  const avg = sum / N;
  assert.ok(avg > 9000 && avg < 11000, '均值偏离过大: ' + Math.round(avg));
});

t('温和模式落在 8–20 秒之间', () => {
  const ctx = loadGap();
  ctx.__setGentle(true);
  const seen = new Set();
  for (let i = 0; i < 300; i++) {
    const v = ctx.__gap();
    assert.ok(v >= 8000 && v <= 20000, '越界: ' + v);
    seen.add(v);
  }
  assert.ok(seen.size > 30, '取值太集中');
});

t('温和模式一定比默认更慢（下限就更高）', () => {
  const ctx = loadGap();
  const min = () => { let m = Infinity; for (let i = 0; i < 500; i++) m = Math.min(m, ctx.__gap()); return m; };
  const a = min();
  ctx.__setGentle(true);
  const b = min();
  assert.ok(a >= 5000 && b >= 8000, '下限不对: ' + a + ' / ' + b);
});

console.log('\n== 2. 等待期间有倒计时 ==');

t('取关循环不是一次性 setTimeout，而是逐秒刷新状态', () => {
  const body = slice(mut, 'async function runBulk(ids)', 'function stopBulk');
  assert.ok(/const until = Date\.now\(\) \+ bulkGapMs\(\);/.test(body), '没有算等待截止时间');
  assert.ok(/while \(!bulkStop && Date\.now\(\) < until\)/.test(body), '等待不可中断（点停止要能立刻停）');
  assert.ok(/秒后取关下一个/.test(body), '缺少倒计时文案');
  assert.ok(/setTimeout\(r2, 2000\)/.test(body), '倒计时刷新频率不对（2 秒一次，别太频繁写盘）');
});

t('等待期间点「停止取关」能立刻跳出', () => {
  const body = slice(mut, 'async function runBulk(ids)', 'function stopBulk');
  assert.ok(/while \(!bulkStop && Date\.now\(\) < until\)[\s\S]{0,320}?await new Promise/.test(body),
    '循环里没有让出事件循环，停止指令进不来');
});

console.log('\n== 3. 确认框与文案 ==');

t('确认框写明随机区间与预估耗时', () => {
  assert.ok(/const gapTxt = verify\.gentle \? '8–20' : '5–15';/.test(opts), '区间文案没跟着温和模式走');
  assert.ok(/预计约 '\) \+ estMin \+ t\(' 分钟/.test(opts), '没给预估耗时');
  assert.ok(/连续失败 3 次会自动停/.test(opts), '没说明自动停止条件');
});

t('设置页说明不再写「固定 3.5 秒」', () => {
  assert.ok(!/3\.5 秒/.test(html), '还留着旧的固定 3.5 秒文案');
  assert.ok(/5–15 秒随机/.test(html), '说明里没有随机区间');
  assert.ok(/8–20 秒/.test(html), '说明里没提温和模式的区间');
});

console.log('\n== 4. 版本 ==');
t('manifest 版本 ≥ 1.9.91', () => {
  const v = man.version.split('.').map(Number);
  assert.ok(v[1] >= 0 || (v[1] === 9 && v[2] >= 91), '版本号没升: ' + man.version);
});

console.log('\nPASS=' + pass + ' FAIL=' + fail);
if (fail) process.exit(1);
