// v1.9.105 回归：运行态拆小 key，取关倒计时不再整包写盘 / 不再触发全量重算
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const vm = require('vm');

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

console.log('\n== 1. setStatus 只写运行态小 key ==');
const STATUS_FN = slice(mutSrc, '  function writeRun(patch) {', '  const post = ');
{
  const ctx = { Date, Object, console };
  ctx.RUN_KEY = 'xam_mutual_run_v1';
  ctx.ST = { uiStatus: '', scanning: false, bulking: true, deep: false };
  ctx.scanning = false;
  ctx.bulking = true;
  ctx.writes = [];
  ctx.chrome = { runtime: {}, storage: { local: { set(o) { ctx.writes.push(o); } } } };
  ctx.blankState = () => ({});
  vm.createContext(ctx);
  vm.runInContext(STATUS_FN + '\nthis.__set = setStatus;', ctx);
  ctx.__set('取关中 20/25 · 14 秒后取关下一个');
  t('写的是 xam_mutual_run_v1，不是整包 xam_mutual_v1', () => {
    assert.strictEqual(ctx.writes.length, 1);
    assert.ok(ctx.writes[0]['xam_mutual_run_v1'], '未写运行态小 key');
    assert.ok(!ctx.writes[0]['xam_mutual_v1'], '仍在整包写盘');
  });
  t('小 key 只含 5 个运行字段且带心跳时间', () => {
    const run = ctx.writes[0]['xam_mutual_run_v1'];
    assert.deepStrictEqual(Object.keys(run).sort(),
      ['bulking', 'deep', 'savedAt', 'scanning', 'uiStatus']);
    assert.strictEqual(run.uiStatus, '取关中 20/25 · 14 秒后取关下一个');
    assert.strictEqual(run.bulking, true);
    assert.ok(run.savedAt > 0, '缺心跳时间');
  });
  t('setStatus 不再走 saveState（整包写）', () => {
    assert.ok(!/saveState\(\)/.test(STATUS_FN), 'setStatus 仍调用 saveState');
  });
}

console.log('\n== 2. 设置页读取时小 key 覆盖业务包里的旧运行态 ==');
const LOAD_FN = slice(optSrc, '    function loadST(cb) {', '    // v1.9.103：通知栏按内容分色');
{
  const ctx = { console };
  ctx.MUT_KEY = 'xam_mutual_v1';
  ctx.RUN_KEY = 'xam_mutual_run_v1';
  ctx.RUN_FIELDS = ['uiStatus', 'scanning', 'bulking', 'deep', 'savedAt'];
  ctx.ST = null;
  let got = null;
  ctx.chrome = { storage: { local: { get(keys, cb) {
    assert.strictEqual(Array.from(keys).join(','), ctx.MUT_KEY + ',' + ctx.RUN_KEY);
    cb({ xam_mutual_v1: { following: { a: 1 }, bulking: false, uiStatus: '旧状态', savedAt: 1 },
      xam_mutual_run_v1: { bulking: true, uiStatus: '取关中 20/25', savedAt: 999999 } });
  } } } };
  vm.createContext(ctx);
  vm.runInContext(LOAD_FN + '\nthis.__load = loadST;', ctx);
  ctx.__load((st) => { got = st; });
  t('业务数据来自 MUT_KEY，运行态来自 RUN_KEY', () => {
    assert.ok(got.following.a === 1, '业务数据丢了');
    assert.strictEqual(got.bulking, true, '旧包里的 bulking=false 没被覆盖');
    assert.strictEqual(got.uiStatus, '取关中 20/25', '旧包里的状态文字没被覆盖');
    assert.strictEqual(got.savedAt, 999999, '心跳时间没被覆盖');
  });
}

console.log('\n== 3. 变化分流：心跳不重算，名单变化才重算 ==');
t('render 里的状态部分已抽成 applyRunUI', () => {
  assert.ok(/function applyRunUI\(\)/.test(optSrc), '缺 applyRunUI');
  const render = slice(optSrc, '    function render() {', '    function applyRunUI()');
  assert.ok(/applyRunUI\(\);/.test(render), 'render 未调用 applyRunUI');
});
t('onChanged 按 key 分流', () => {
  const fn = slice(optSrc, '    // v1.9.105：运行态（每 2 秒一次）', '    // v1.9.75：打开面板时');
  assert.ok(/changes\[RUN_KEY\]/.test(fn), '未监听小 key');
  assert.ok(/applyRunUI\(\)/.test(fn), '小 key 变化未走轻量更新');
  assert.ok(/changes\[MUT_KEY\]\) loadAndRender\(\)/.test(fn), '名单变化未重算');
  const runBranch = slice(fn, 'if (changes[RUN_KEY])', 'if (changes[MUT_KEY])');
  assert.ok(!/loadAndRender/.test(runBranch), '心跳仍在触发全量重算');
});
t('本地清状态只写小 key', () => {
  const fn = slice(optSrc, '    function writeLocalRun(msg) {', "    mut('mutStop')");
  assert.ok(/chrome\.storage\.local\.set\(\{ \[RUN_KEY\]: run \}/.test(fn), '未写小 key');
  assert.ok(!/\[MUT_KEY\]: ST/.test(fn), '仍在整包写');
  assert.ok(/writeLocalRun\(msg\)/.test(fn), '清状态未调用小 key 写入');
});

console.log('\n== 4. 版本 ==');
t('版本在各文档同步', () => {
  const V = JSON.parse(read('manifest.json')).version;
  assert.ok(/^1\.9\.\d+$/.test(V), '版本号格式异常: ' + V);
  assert.ok(read('CHANGELOG.md').includes('## v' + V));
  assert.ok(read('src/popup.js').includes("'v" + V + "'"));
  assert.ok(read('README.md').includes('**当前版本 v' + V + '**'));
  assert.ok(read('STORE.md').includes('x-helper-store-v' + V + '.zip'));
});

console.log('\nPASS=' + pass + ' FAIL=' + fail + '\n');
process.exit(fail ? 1 : 0);
