// v1.9.76 回归：粉丝列表接口失效导致的静默卡死
// 关键行为：qidGone 第二次出现时必须返回可读错误，绝不能落到 r.users.length 抛异常
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8').replace(/\r\n/g, '\n');
const inj = read('src/inject.js');
const mut = read('src/mutual-core.js') + read('src/mutual.js');

let pass = 0, fail = 0;
function slice(src, start, end) {
  const a = src.indexOf(start);
  assert.ok(a >= 0, '找不到起点: ' + start);
  const b = end ? src.indexOf(end, a + start.length) : src.length;
  assert.ok(b > a, '找不到终点: ' + end);
  return src.slice(a, b);
}
function t(name, fn) {
  try { fn(); pass++; console.log('  ok  ' + name); }
  catch (e) { fail++; console.log('  FAIL ' + name + ' :: ' + e.message); }
}
async function ta(name, fn) {
  try { await fn(); pass++; console.log('  ok  ' + name); }
  catch (e) { fail++; console.log('  FAIL ' + name + ' :: ' + e.message); }
}

const FETCH_LIST = slice(inj, 'async function mutFetchList(op, note) {', 'async function mutScrollFallback');

(async () => {
  console.log('\n== 1. 400 二次出现不再打死扫描 ==');

  t('qidGone 有独立分支，且重发现用尽后必须 return', () => {
    assert.ok(/if \(r\.qidGone\) \{/.test(FETCH_LIST), '没有统一的 qidGone 分支');
    assert.ok(/if \(!rediscovered\) \{[\s\S]{0,90}rediscovered = true;/.test(FETCH_LIST), '缺少一次性重发现');
    const after = FETCH_LIST.slice(FETCH_LIST.indexOf('if (r.qidGone) {'));
    const branch = after.slice(0, after.indexOf('if (r.err)'));
    assert.ok(/return \{/.test(branch), '重发现用尽后没有 return，会继续落到 users 解析');
    assert.ok(/接口编号已失效/.test(branch), '错误文案没说清原因');
    assert.ok(/打开你的/.test(branch), '错误文案没有给出可操作指引');
  });

  t('用户数组有防御，不会因 undefined 抛异常', () => {
    assert.ok(/const pageUsers = r\.users \|\| \[\];/.test(FETCH_LIST), '仍然直接读 r.users.length');
    assert.ok(!/for \(let i = 0; i < r\.users\.length/.test(FETCH_LIST), '仍存在未防御的 r.users.length');
  });

  await ta('行为验证：两轮都返回 qidGone 时返回错误而不是抛异常', async () => {
    const calls = { posts: [], discover: 0, pages: 0 };
    const ctx = {
      mutStop: false,
      mutRateUntil: 0,
      mutFeatures: () => ({}),
      mutDiscoverQidOp: async () => { calls.discover++; return 'fake-qid'; }, mutQidCacheSet: () => {}, mutQidCacheDel: () => {}, mutQidNext: () => '',
      mutPost: (m) => calls.posts.push(m),
      mutNap: async () => {},
      mutListTotal: () => 100,
      // 两次都返回 400 且无 missing 字段 —— 旧代码第二次会落到 r.users.length 抛 TypeError
      mutFollowPage: async () => { calls.pages++; return { qidGone: true, msg: 'bad request', diag: 'HTTP 400 · bad request' }; },
      mutFollowPageRest: async () => ({ err: 'HTTP 403', dead: true })
    };
    vm.createContext(ctx);
    vm.runInContext(FETCH_LIST + '\nthis.__run = mutFetchList;', ctx);
    const r = await ctx.__run('Followers', '读取粉丝列表中…');
    assert.ok(r && typeof r === 'object', '没有返回结果');
    assert.ok(r.err, '失败时没有给出错误，界面会停在最后一条进度');
    assert.ok(/粉丝列表接口编号已失效/.test(r.err), '错误文案不对: ' + r.err);
    assert.ok(/HTTP 400/.test(r.err), '错误里没有带上诊断信息');
    assert.strictEqual(calls.discover, 2, '应为「初始化 1 次 + 重发现 1 次」，实际 ' + calls.discover);
    assert.strictEqual(calls.pages, 2, '应在第 2 次请求后停下，实际 ' + calls.pages);
  });

  await ta('行为验证：r.users 缺失时不抛异常', async () => {
    const ctx = {
      mutStop: false, mutRateUntil: 0,
      mutFeatures: () => ({}),
      mutDiscoverQidOp: async () => 'q', mutQidCacheSet: () => {}, mutQidCacheDel: () => {}, mutQidNext: () => '',
      mutPost: () => {},
      mutNap: async () => {},
      mutListTotal: () => 0,
      mutFollowPage: async () => ({ cursor: 'c1', raw: 3 }), // 故意不给 users
      mutFollowPageRest: async () => ({ err: 'HTTP 403', dead: true })
    };
    vm.createContext(ctx);
    vm.runInContext(FETCH_LIST + '\nthis.__run = mutFetchList;', ctx);
    const r = await ctx.__run('Following', '读取关注列表中…');
    assert.ok(r && Array.isArray(r.list), '没有正常返回列表');
  });

  console.log('\n== 2. 扫描整体不会静默中断 ==');

  t('mutScan 有 try/catch/finally，异常也会回 scanDone', () => {
    const fn = slice(inj, 'async function mutScan(', 'async function mutUnfollow');
    assert.ok(/try \{/.test(fn) && (/\} catch \(e\) \{/.test(fn) || /catch \(e\)/.test(fn)), '缺少 try/catch');
    assert.ok(/\} finally \{/.test(fn), '缺少 finally');
    const fin = fn.slice(fn.indexOf('} finally {'));
    assert.ok(/mutScanning = false;/.test(fin), 'finally 里没有复位 mutScanning');
    assert.ok(/mutPost\(\{[\s\S]*scanDone/.test(fin), 'finally 里没有回 scanDone');
    assert.ok(/fatal/.test(fn), '异常信息没有被写进结果');
  });

  t('异常结果不会伪装成「检测完成」', () => {
    const fn = slice(inj, 'async function mutScan(', 'async function mutUnfollow');
    assert.ok(/complete: !fatal &&/.test(fn), '有异常时仍可能标记 complete');
  });

  console.log('\n== 3. 重发现与解析都有上限 ==');

  t('重发现限时 12 秒、脚本数量有上限', () => {
    const fn = slice(inj, 'async function mutDiscoverQidOp(op, force, exclude) {', 'async function mutUserIdByHandle');
    assert.ok(/deadline = Date\.now\(\) \+ 12000/.test(fn), '重发现没有时间上限');
    // v1.9.88：候选来源扩到资源计时里的动态 chunk，上限从 6 提到 10
    assert.ok(/\.slice\(0, 10\)/.test(fn), '没有限制下载的脚本数量');
    assert.ok(/Date\.now\(\) < deadline/.test(fn), '循环没有检查截止时间');
    assert.ok(/正在重新定位（最多 12 秒）/.test(fn), '没有把耗时预期告诉用户');
  });

  t('脚本下载带超时，不会无限挂住', () => {
    assert.ok(/async function mutFetchText\(url, ms\)/.test(inj), '缺少带超时的抓取函数');
    const fn = slice(inj, 'async function mutFetchText(url, ms) {', 'function mutAuth');
    assert.ok(/AbortController/.test(fn) && /setTimeout/.test(fn), '没有超时中断');
    assert.ok(/clearTimeout\(timer\)/.test(fn), '没有清理定时器');
  });

  t('接口 200 但解析不出用户时明确报错', () => {
    assert.ok(/接口返回成功但没识别到用户数据/.test(FETCH_LIST), '没有识别「200 但 0 用户」');
    assert.ok(/X 可能已改版/.test(FETCH_LIST), '没有给出可能原因');
  });

  console.log('\n== 4. 进度不会把已读数打回 0 ==');

  t('重定位提示用 count:null，不覆盖已读数字', () => {
    const fn = slice(inj, 'async function mutDiscoverQidOp(op, force, exclude) {', 'async function mutUserIdByHandle');
    assert.ok(/count: null/.test(fn), '重定位提示会覆盖已读数字');
  });

  t('mutual 侧仍然能处理 count 为 null 的提示', () => {
    assert.ok(/d\.count == null/.test(mut) && /lastProgress/.test(mut));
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
})();
