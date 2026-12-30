// v1.9.75 回归：关系手帐「点停止没反应 / 十几分钟卡在读取中」
// 全部零依赖，只做源码切片断言 + 少量行为验证。
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8').replace(/\r\n/g, '\n');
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

console.log('\n== 1. 停止必须一定生效 ==');

const stopFn = slice(mut, 'function stopScan()', '/* ============ 批量取关');

t('stopScan 不再因「内存里没在扫」而静默返回', () => {
  assert.ok(!/if\s*\(\s*!scanning\s*\)\s*return/.test(stopFn), '仍在 !scanning 时直接 return');
});

t('stopScan 无条件清 scanning 并落盘', () => {
  assert.ok(/scanning\s*=\s*false/.test(stopFn), '没有清 scanning');
  assert.ok(/setStatus\(/.test(stopFn), '没有写状态（落盘），界面无从变化');
});

t('stopScan 仍然把停止信号转给 MAIN world', () => {
  assert.ok(/post\(\{\s*type:\s*'stopScan'/.test(stopFn), '没有向页面转发 stopScan');
});

t('设置页点击停止会检查返回错误（原来是 loadAndRender 吞掉）', () => {
  const seg = slice(opts, "mut('mutStop').addEventListener", "mut('mutRefresh')");
  assert.ok(/r\s*&&\s*r\.ok\s*===\s*false/.test(seg), '停止按钮没有处理失败返回');
  assert.ok(/clearLocalScanning\(/.test(seg), '停止按钮没有清理本地状态');
});

t('停止失败时也会清掉本地扫描标记并给出可读提示', () => {
  const fn = slice(opts, 'function clearLocalScanning', "mut('mutStop').addEventListener");
  assert.ok(/ST\.scanning\s*=\s*false/.test(fn), '没有清 ST.scanning');
  assert.ok(/uiStatus/.test(fn), '没有更新 uiStatus');
  assert.ok(/writeLocalRun\(msg\)/.test(fn), '没有写回运行态 storage');
});

console.log('\n== 2. 僵尸状态自愈 ==');

t('渲染时识别「超时无进展」的僵尸扫描', () => {
  assert.ok(/stale\s*=\s*!!\(ST && ST\.scanning/.test(opts), '缺少 stale 判定');
  assert.ok(/90000/.test(opts), '僵尸阈值应为 90 秒');
  assert.ok(/scanningNow/.test(opts), '按钮没有按校正后的状态切换');
  assert.ok(/上次检测已中断/.test(opts), '僵尸状态没有给用户解释');
});

t('打开面板/刷新会用页面真实状态校正 storage', () => {
  const fn = slice(opts, 'function reconcileScanning', 'loadAndRender();');
  assert.ok(/cmd\(\{\s*cmd:\s*'stat'\s*\}/.test(fn), '没有发 stat 校正');
  assert.ok(/r\.scanning\s*!==\s*false/.test(fn), '不是只采信明确的 false');
  assert.ok(/setTimeout\(reconcileScanning/.test(opts), '打开面板时没有触发校正');
});

t('mutual.js 提供 stat 指令并回报实时 scanning', () => {
  assert.ok(/cmd === 'stat'/.test(mut), '缺少 stat 指令');
  assert.ok(/scanning:\s*scanning/.test(mut), 'stat/ping 没有回报 scanning');
});

t('已在检测中的 busy 回执不会误把 scanning 置 false', () => {
  const fn = slice(mut, 'async function onScanDone', 'function startScan');
  assert.ok(/d\.busy/.test(fn), '没有区分 busy 回执');
});

t('MAIN 侧扫描残留超过 2 分钟会强制复位而不是永久拒绝', () => {
  const fn = slice(inj, 'async function mutScan', 'async function mutUnfollow');
  assert.ok(/mutScanStart/.test(fn), '缺少扫描起始时间');
  assert.ok(/120000/.test(fn), '缺少僵尸阈值');
  assert.ok(/mutScanning\s*=\s*false/.test(fn), '僵尸时没有复位');
});

t('mutual 侧 startScan 同样有僵尸复位', () => {
  const fn = slice(mut, 'function startScan(opts)', 'function stopScan');
  assert.ok(/scanStartedAt/.test(fn), '缺少起始时间');
  assert.ok(/90000/.test(fn), '缺少僵尸阈值');
});

console.log('\n== 3. 限流等待必须可见 ==');

t('429 等待期间每 5 秒回报剩余秒数', () => {
  const fn = slice(inj, 'if (Date.now() < mutRateUntil) {', 'const selfId =');
  assert.ok(/while\s*\(!mutStop && Date\.now\(\) < mutRateUntil\)/.test(fn), '不是可打断的分段等待');
  assert.ok(/被 X 限流，还需等待/.test(fn), '没有把限流事实告诉用户');
  assert.ok(/Math\.min\(5000,/.test(fn), '没有按 5 秒分段回报');
  assert.ok(/count:\s*null/.test(fn), '限流提示会覆盖已读数字');
});

t('限流提示不把已读数打回 0（mutual 侧沿用上次进度）', () => {
  const fn = slice(mut, "if (d.type === 'progress')", "if (d.type === 'scanDone')");
  assert.ok(/d\.count == null/.test(fn), '没有处理 count 为 null 的提示');
  assert.ok(/lastProgress/.test(fn), '没有沿用上次进度数字');
});

t('停止能在 100ms 内打断限流等待', () => {
  const nap = slice(inj, 'async function mutNap', 'function mutAuth');
  assert.ok(/while\s*\(!mutStop/.test(nap), 'mutNap 不响应停止');
  assert.ok(/Math\.min\(100,/.test(nap), '轮询间隔应 <=100ms');
});

console.log('\n== 4. 行为验证：僵尸 stopScan 真的会落状态 ==');

t('scanning=false 时调用 stopScan 仍会写状态并转发指令', () => {
  const fnSrc = slice(mut, 'function stopScan()', '/* ============ 批量取关');
  const calls = { status: [], posted: [] };
  const ctx = {
    scanning: false, scanStop: false,
    post: (m) => calls.posted.push(m),
    setStatus: (s) => { calls.status.push(s); return Promise.resolve(); }
  };
  vm.createContext(ctx);
  ctx.t = ctx.t || ((s) => s); ctx.MC = ctx.MC || { RESTRICTED: ['fake_account', 'timeout', 'suspended'] };
  vm.runInContext(fnSrc + '\nthis.__stop = stopScan;', ctx);
  ctx.__stop();
  assert.strictEqual(calls.posted.length, 1, '应转发一次 stopScan');
  assert.strictEqual(calls.posted[0].type, 'stopScan');
  assert.strictEqual(calls.status.length, 1, '应写一次状态（否则界面无变化）');
  assert.ok(/已停止/.test(calls.status[0]), '状态文案不可读: ' + calls.status[0]);
});

t('版本已升到 1.9.80', () => {
  const mf = JSON.parse(read('manifest.json'));
  const V = mf.version;
  assert.ok(/^\d+\.\d+\.\d+$/.test(V), '版本号格式不对');
  assert.ok(read('CHANGELOG.md').includes('## v' + V));
  assert.ok(read('src/popup.js').includes("'v" + V + "'"), '弹窗更新说明缺少当前版本');
  assert.ok(read('README.md').includes('**当前版本 v' + V + '**'));
});

console.log('\nPASS=' + pass + ' FAIL=' + fail + '\n');
process.exit(fail ? 1 : 0);
