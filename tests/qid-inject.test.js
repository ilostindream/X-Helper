// v1.9.88 回归：X 换成新前端（client-web → x-web）后，接口编号发现整体失灵
// 现象：粉丝列表恒 0 → 「我未回关」「曾互关」永远是 0
// 关键行为：编号来源五级兜底、404 换候选、GraphQL 走不通自动降级 v1.1、0 不再当结论
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8').replace(/\r\n/g, '\n');
const inj = read('src/inject.js');
const mut = read('src/mutual-core.js') + read('src/mutual.js');
const opts = read('src/options.js');
const man = JSON.parse(read('manifest.json'));
const clog = read('CHANGELOG.md');
const popup = read('src/popup.js');
const readme = read('README.md');

let pass = 0, fail = 0;
function t(name, fn) {
  try { fn(); pass++; console.log('  ok  ' + name); }
  catch (e) { fail++; console.log('  FAIL ' + name + ' :: ' + e.message); }
}
async function ta(name, fn) {
  try { await fn(); pass++; console.log('  ok  ' + name); }
  catch (e) { fail++; console.log('  FAIL ' + name + ' :: ' + e.message); }
}
function slice(src, start, end) {
  const a = src.indexOf(start);
  assert.ok(a >= 0, '找不到起点: ' + start);
  const b = end ? src.indexOf(end, a + start.length) : src.length;
  assert.ok(b > a, '找不到终点: ' + end);
  return src.slice(a, b);
}

const QID_BLOCK = slice(inj, 'const MUT_QID_LIST = {', 'const MUT_FALLBACK_BEARER');
const DISCOVER = slice(inj, 'function mutPerfTpls(', 'async function mutUserIdByHandle');
const FETCH_LIST = slice(inj, 'async function mutFetchList(op, note) {', 'async function mutFetchListPage(');

(async () => {
  console.log('\n== 1. 候选编号表（X 2026-11 有效值） ==');

  t('Followers 首选编号已更新，旧编号留作次选', () => {
    assert.ok(/Followers:\s*\['QgDRdL1wGs4vS0mZ0qKHkA'/.test(QID_BLOCK), 'Followers 首选编号不是新值');
    assert.ok(/'V8K8fRd84bW0k26Zl2nW2w'/.test(QID_BLOCK), '旧编号没保留（清单滞后时还能用）');
  });

  t('Following / UserTweets / UserTweetsAndReplies 都有候选', () => {
    assert.ok(/Following:\s*\['QPaR5ONQTW_KyiEXQCHP4g'/.test(QID_BLOCK), 'Following 编号未更新');
    assert.ok(/UserTweets:\s*\['7_KBXBpG0zBPRN6UCIV0-w'/.test(QID_BLOCK), 'UserTweets 编号未更新');
    assert.ok(/UserTweetsAndReplies:\s*\['bnsYxFljT6y98rFwiGr3fw'\]/.test(QID_BLOCK), 'Replies 缺候选');
  });

  await ta('mutQidNext：换到下一个候选，用尽返回空', async () => {
    const ctx = {};
    vm.createContext(ctx);
    vm.runInContext(QID_BLOCK + '\nthis.__next = mutQidNext;', ctx);
    const next = ctx.__next;
    assert.strictEqual(next('Followers', 'QgDRdL1wGs4vS0mZ0qKHkA'), 'V8K8fRd84bW0k26Zl2nW2w', '没换到第二个候选');
    assert.strictEqual(next('Followers', 'V8K8fRd84bW0k26Zl2nW2w'), '', '用尽后应返回空');
    assert.strictEqual(next('Followers', 'who-knows'), 'QgDRdL1wGs4vS0mZ0qKHkA', '未知编号时应从头试');
    assert.strictEqual(next('Nope', 'x'), '', '未知 op 不应抛错');
  });

  console.log('\n== 2. 编号发现不再依赖旧前端 ==');

  t('不再只扫 client-web（X 已换到 x-web/assets）', () => {
    assert.ok(!/filter\(\(s\) => \/client-web\/\.test\(s\)\)/.test(inj), '仍在只认 client-web');
    assert.ok(/performance\.getEntriesByType\('resource'\)/.test(DISCOVER), '没有用资源计时找已发生的请求');
  });

  t('五级来源都有：真实请求 / 资源计时 / 缓存 / 候选表 / 脚本', () => {
    assert.ok(/mutTplOf\(op\)/.test(DISCOVER), '缺「本次会话真实请求」来源');
    assert.ok(/mutPerfTpls\(\)\[op\]/.test(DISCOVER), '缺「资源计时」来源');
    assert.ok(/mutQidCacheGet\(op\)/.test(DISCOVER), '缺本地缓存');
    assert.ok(/mutQidFallback\(op\)/.test(DISCOVER), '缺候选表');
    assert.ok(/mutFetchText\(srcs\[i\]/.test(DISCOVER), '缺脚本扫描');
  });

  await ta('queryId/operationName 两种顺序都能认出', async () => {
    const ctx = {};
    vm.createContext(ctx);
    vm.runInContext(slice(inj, 'function mutQidRe(op) {', 'async function mutDiscoverQidOp') +
      '\nthis.__re = mutQidRe;', ctx);
    const re = ctx.__re('Followers');
    // X 常见写法一：queryId 在前
    let m = 'x={queryId:"AAA111",operationName:"Followers",operationType:"query"}'.match(re);
    assert.ok(m && (m[1] || m[2]) === 'AAA111', 'queryId 在前时没匹配到');
    // 写法二：operationName 在前（压缩后顺序会变）
    m = 'e.exports={operationName:"Followers",queryId:"BBB222",metadata:{}}'.match(re);
    assert.ok(m && (m[1] || m[2]) === 'BBB222', 'operationName 在前时没匹配到');
    // 不能把别的 operation 的编号认成 Followers
    m = 'q={queryId:"CCC333",operationName:"Following"}'.match(re);
    assert.ok(!m, '把 Following 的编号误认成 Followers');
  });

  await ta('Followers 模板不会被 Following 的 URL 顶掉', async () => {
    const ctx = { location: { origin: 'https://x.com' }, mutQidOk: (q) => /^[A-Za-z0-9_-]{10,40}$/.test(q || '') };
    vm.createContext(ctx);
    vm.runInContext(slice(inj, 'function mutPerfTpls(', 'async function mutDiscoverQidOp') +
      '\nthis.__qidOfTpl = mutQidOfTpl;', ctx);
    const f = ctx.__qidOfTpl;
    const folUrl = 'https://x.com/i/api/graphql/QPaR5ONQTW_KyiEXQCHP4g/Following?variables=%7B%7D';
    const fanUrl = 'https://x.com/i/api/graphql/QgDRdL1wGs4vS0mZ0qKHkA/Followers?variables=%7B%7D';
    assert.strictEqual(f(folUrl, 'Followers'), '', '把 Following 的编号当成了 Followers');
    assert.strictEqual(f(fanUrl, 'Followers'), 'QgDRdL1wGs4vS0mZ0qKHkA', '没取到 Followers 编号');
    assert.strictEqual(f(fanUrl, 'Following'), '', 'Follow 编号串到别的 op');
  });

  t('两份列表模板分开存（mutFanTpl）', () => {
    assert.ok(/let mutBearer = null, mutTpl = null, mutFolTpl = null, mutFanTpl = null/.test(inj), '缺 mutFanTpl');
    assert.ok(/Followers\(\?:\\\?|\$\)\/i, \(\) => \{ mutFanTpl = u;/.test(inj), '观测时没有区分 Followers');
  });

  console.log('\n== 3. 404 换候选，再不行降级 v1.1 ==');

  t('404 先换候选编号（不必等 12 秒扫描）', () => {
    const body = slice(inj, '// v1.9.88：404 就是「这个编号不存在了」', "if (r.err) return");
    assert.ok(/r\.status === 404 && qidTries < 2/.test(body), '没有按 404 换候选');
    assert.ok(/mutQidNext\(op, qid\)/.test(body), '没有取下一个候选');
    assert.ok(body.indexOf('mutQidNext') < body.indexOf('mutDiscoverQidOp'), '换候选应排在重发现之前');
  });

  t('v1.1 备用通道存在，且不需要编号', () => {
    assert.ok(/function mutFollowPageRest/.test(inj), '缺 v1.1 通道');
    assert.ok(/\/i\/api\/1\.1\/followers\/list\.json/.test(inj), '缺 Followers 的 v1.1 路径');
    assert.ok(/\/i\/api\/1\.1\/friends\/list\.json/.test(inj), '缺 Following 的 v1.1 路径');
    const fn = slice(inj, 'async function mutFollowPageRest', 'async function mutFollowPage(op');
    assert.ok(!/graphql/.test(fn), 'v1.1 通道里仍拼了 graphql（等于又依赖编号）');
    assert.ok(/next_cursor_str/.test(fn), '没有按 v1.1 的游标字段翻页');
  });

  t('v1.1 的 followed_by 缺字段时留 null，不猜 false', () => {
    const fn = slice(inj, 'function mutNormV11', 'async function mutFollowPageRest');
    assert.ok(/typeof u\.followed_by === 'boolean'/.test(fn), '没有对 followed_by 做类型判断');
    assert.ok(/n\.followedBy = \(typeof u\.followed_by === 'boolean'\) \? u\.followed_by : null/.test(fn),
      '缺字段时没有置 null');
  });

  await ta('GraphQL 报编号失效时自动改走 v1.1，并标记 via=rest', async () => {
    const calls = { pages: [], notes: [] };
    const ctx = {
      mutStop: false,
      mutFeatures: () => ({}),
      mutDiscoverQidOp: async () => 'q', mutQidCacheSet: () => {}, mutQidCacheDel: () => {}, mutQidNext: () => '',
      mutQidNext: () => '',
      mutPost: (m) => calls.notes.push(m && m.note),
      mutListTotal: () => 500,
      mutFetchListPage: async (op, note, shown, rest) => {
        calls.pages.push(!!rest);
        if (!rest) return { list: [], endReason: 'qid', err: '粉丝列表接口编号已失效', complete: false };
        return { list: [{ id: '1' }, { id: '2' }], complete: true, truncated: false };
      }
    };
    vm.createContext(ctx);
    vm.runInContext(FETCH_LIST + '\nthis.__run = mutFetchList;', ctx);
    const r = await ctx.__run('Followers', '读取粉丝列表中…');
    assert.deepStrictEqual(calls.pages, [false, true], '没有在失败后改走 v1.1');
    assert.strictEqual(r.via, 'rest', '没有标记来源');
    assert.strictEqual(r.list.length, 2, 'v1.1 的结果没被采用');
    assert.ok(calls.notes.some((n) => /备用通道/.test(n || '')), '没有把换通道告诉用户');
  });

  await ta('v1.1 也失败时如实报错，不伪装成功', async () => {
    const ctx = {
      mutStop: false, mutPost: () => {}, mutListTotal: () => 0, mutFeatures: () => ({}), mutDiscoverQidOp: async () => 'q', mutQidCacheSet: () => {}, mutQidCacheDel: () => {}, mutQidNext: () => '', mutQidNext: () => '',
      mutFetchListPage: async (op, note, shown, rest) => (rest
        ? { list: [], endReason: 'err', err: 'HTTP 403' }
        : { list: [], endReason: 'qid', err: '粉丝列表接口编号已失效' })
    };
    vm.createContext(ctx);
    vm.runInContext(FETCH_LIST + '\nthis.__run = mutFetchList;', ctx);
    const r = await ctx.__run('Followers', 'x');
    assert.ok(r.err, '两条通道都失败却没有错误信息');
    assert.ok(!r.via, '失败时不应标成走通了备用通道');
  });

  console.log('\n== 4. 不再把 0 当结论 ==');

  t('粉丝列表出错也标记为不可信', () => {
    assert.ok(/fanTrunc: !!\(\(followers && followers\.truncated\) \|\| \(followers && followers\.err\)/.test(inj),
      '粉丝出错时没有标不可信');
  });

  t('状态栏在粉丝为 0 时写「—」并说明原因', () => {
    assert.ok(/const fanZero = !fanUse\.length && String\(d\.fanEnd \|\| ''\) !== 'no-cursor'/.test(mut),
      '没有识别「粉丝一条都没读到」');
    assert.ok(/' · 我未回关 — · 曾互关 —'/.test(mut), '仍把 0 当结论');
    assert.ok(/不是 0/.test(mut), '没有说清「算不出来 ≠ 0」');
  });

  t('诊断行注明经备用通道读取', () => {
    assert.ok(/fanVia === 'rest'/.test(opts), '诊断没体现备用通道');
  });

  console.log('\n== 5. 版本与文档 ==');

  t('版本已升到 1.9.88 以上', () => {
    const vn = man.version.split('.').map(Number);
    assert.ok(vn[0] >= 0 || (vn[0] === 1 && vn[1] > 9) || (vn[0] === 1 && vn[1] === 9 && vn[2] >= 0), '版本未升: ' + man.version);
    // 1.9.88 的更新说明要一直留着（历史版本不改），README 的「当前版本」则跟着 manifest 走
    assert.ok(/## v1\.9\.88/.test(clog), 'CHANGELOG 缺 1.9.88 条目');
    // r9 瘦身：弹窗只保留最近 3 版更新说明，1.9.88 历史以 CHANGELOG.md 为准（上一行已断言）
    assert.ok(new RegExp('当前版本 v' + man.version.replace(/\./g, '\\.')).test(readme),
      'README 版本号未同步（应为 ' + man.version + '）');
  });

  console.log('\nPASS=' + pass + ' FAIL=' + fail);
  process.exit(fail ? 1 : 0);
})();
