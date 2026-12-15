// v1.9.104 回归：取关中断后的僵尸状态清除 + 停止按钮必须有反馈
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

const STOP_FN = slice(mutSrc, '  async function stopBulk() {', '  async function unfollowSingle');

async function runStopCase(bulking, bulkStop, state) {
  const ctx = { Date, Object, Promise, console };
  ctx.bulking = bulking;
  ctx.bulkStop = bulkStop;
  ctx.ST = state;
  ctx.runCalls = 0;
  ctx.loadState = async () => ctx.ST;
  ctx.writeRun = (patch) => { ctx.runCalls++; ctx.runPatch = patch; };
  vm.createContext(ctx);
  ctx.t = ctx.t || ((s) => s); ctx.MC = ctx.MC || { RESTRICTED: ['fake_account', 'timeout', 'suspended'] };
  vm.runInContext(STOP_FN + '\nthis.__stop = stopBulk;', ctx);
  const r = await ctx.__stop();
  return { r, ctx };
}

(async () => {
  console.log('\n== 1. stopBulk 幂等清理（页面重载后内存态已丢失） ==');
  {
    const { r, ctx } = await runStopCase(false, false,
      { bulking: true, uiStatus: '取关中 20/25（成功 20，失败 0）· 14 秒后取关下一个', savedAt: 1000 });
    t('无运行中任务也清掉残留 bulking 与卡住的进度文案', () => {
      assert.strictEqual(r.ok, true);
      assert.strictEqual(r.stopped, false);
      assert.strictEqual(ctx.ST.bulking, false);
      assert.ok(/残留状态已清除/.test(ctx.ST.uiStatus));
      assert.ok(ctx.runCalls >= 1, '没有落盘清理结果');
      assert.strictEqual(ctx.runPatch.bulking, false, '运行态小 key 没清 bulking');
    });
  }
  {
    const { r, ctx } = await runStopCase(true, false, { bulking: true, uiStatus: '取关中 3/25', savedAt: 1000 });
    t('任务真在跑时置停止标志并回执 stopped=true', () => {
      assert.strictEqual(r.stopped, true);
      assert.strictEqual(ctx.bulkStop, true);
      assert.ok(/正在停止/.test(ctx.ST.uiStatus));
    });
  }

  console.log('\n== 2. 消息回执 ==');
  t('stopBulk 指令必须回执，不能让设置页把 undefined 当成功', () => {
    const block = slice(mutSrc, "      else if (cmd === 'stopBulk') {", '      else if (cmd === \'unfollow\')');
    assert.ok(/stopBulk\(\)\.then/.test(block), '未等待 stopBulk 完成');
    assert.ok(/reply\(r\)/.test(block), '未把结果回给设置页');
    assert.ok(/reply\(\{ ok: false/.test(block), '异常未回执');
  });

  console.log('\n== 3. 设置页僵尸判定与停止反馈 ==');
  const RENDER = slice(optSrc, '      // v1.9.104：取关原来没有僵尸判定', '      mut(\'mutScan\').hidden');
  t('render 对 bulking 做 90 秒无进度判定', () => {
    assert.ok(/ST && ST\.bulking/.test(RENDER), '未判定 bulking');
    assert.ok(/90000/.test(RENDER), '阈值不是 90 秒');
    assert.ok(/clearLocalBulking\(/.test(RENDER), '只改显示、没真正清状态');
  });
  t('本地兜底会写回运行态并恢复按钮', () => {
    const fn = slice(optSrc, '    function clearLocalBulking(msg) {', "    mut('mutBulkStop')");
    assert.ok(/ST\.bulking = false/.test(fn));
    assert.ok(/ST\.uiStatus = msg/.test(fn));
    assert.ok(/writeLocalRun\(msg\)/.test(fn));
    assert.ok(/mutBulkStop'\)\.hidden = true/.test(fn), '停止按钮没藏起来');
  });
  t('停止按钮回调检查结果并本地兜底，不再吞错误', () => {
    const fn = slice(optSrc, "    mut('mutBulkStop').addEventListener('click'", "    mut('mutTabs')");
    assert.ok(/r && r\.ok === false/.test(fn), '未检查失败');
    assert.ok(/clearLocalBulking\(msg\)/.test(fn), '未清本地状态');
    assert.ok(/setStatusText\(t\('正在停止取关…'\)\)/.test(fn), '点击后没有即时反馈');
    assert.ok(fn.indexOf('cmd({ cmd: \'stopBulk\' }, loadAndRender)') < 0, '旧的无反馈写法仍在');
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
})().catch((e) => { console.error(e); process.exit(1); });
