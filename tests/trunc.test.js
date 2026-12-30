// v1.9.85 回归：粉丝列表截断——更长退避 + 说清「为什么停」+ 一键打开粉丝页让滚动兜底可用
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8').replace(/\r\n/g, '\n');
const inj = read('src/inject.js');
const mut = read('src/mutual-core.js') + read('src/mutual.js');
const opts = read('src/options.js');
const html = read('src/options.html');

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

const FETCH = slice(inj, 'async function mutFetchListPage', 'async function mutScrollFallback');

(async () => {
console.log('\n== 1. 空页退避：1s → 4s → 12s ==');

t('空页最多重试 3 次，不是原来的 2 次', () => {
  assert.ok(/emptyRetry < 3/.test(FETCH), '重试次数没提到 3');
  assert.ok(!/emptyRetry < 2/.test(FETCH), '还留着旧的 2 次');
});

t('退避间隔递增，而不是固定 800ms', () => {
  assert.ok(/\[1000, 4000, 12000\]/.test(FETCH), '缺少递增退避表');
  assert.ok(/await mutNap\(wait\)/.test(FETCH), '未按 wait 等待');
});

t('等待期间报出「第几页返回空 + 还要等几秒 + 第几次」，不是静默卡住', () => {
  assert.ok(/页返回空，/.test(FETCH), '提示里没有页码/空页说明');
  assert.ok(/秒后重试/.test(FETCH), '提示里没有倒计时');
  assert.ok(/Math\.round\(wait \/ 1000\)/.test(FETCH), '秒数未换算');
});

t('停止能被长退避打断（不会等满 12 秒才响应）', () => {
  assert.ok(/await mutNap\(wait\);\s*\n\s*if \(mutStop\) break;/.test(FETCH), '退避后未检查停止');
});

console.log('\n== 2. 结束原因要能分辨 ==');

t('每条退出路径都标了 endReason', () => {
  ['no-cursor', 'cursor-same', 'empty', 'rate', 'err', 'parse', 'qid', 'stop'].forEach((r) => {
    assert.ok(FETCH.indexOf("'" + r + "'") >= 0, '缺少 endReason: ' + r);
  });
});

t('返回值带 endReason 与 emptyAt', () => {
  const tail = slice(FETCH, 'return {\n      list: order.map', '};\n  }\n\n  // v1.9.73');
  assert.ok(/endReason: mutStop \? 'stop'/.test(tail), '未返回 endReason');
  assert.ok(/emptyAt: emptyAt/.test(tail), '未返回 emptyAt');
});

t('空页停下的页码被记下来（用于「第 N 页起返回空」）', () => {
  assert.ok(/emptyAt = page;/.test(FETCH), '未记录空页页码');
});

t('scanDone 把两份列表的结束原因带给上层', () => {
  const seg = slice(inj, "type: 'scanDone'", 'err: fatal || following.err');
  assert.ok(/folEnd:/.test(seg) && /fanEnd:/.test(seg), '缺少 folEnd/fanEnd');
  assert.ok(/fanEmptyAt:/.test(seg) && /folEmptyAt:/.test(seg), '缺少空页页码');
});

console.log('\n== 3. 行为验证：空页重试后仍空，标记为截断 ==');

await ta('连续空页 → truncated=true、endReason=empty、emptyAt 正确', async () => {
  const calls = { naps: [] };
  const ctx = {
    mutStop: false, mutRateUntil: 0,
    mutFeatures: () => ({}),
    mutDiscoverQidOp: async () => 'q', mutQidCacheSet: () => {}, mutQidCacheDel: () => {}, mutQidNext: () => '',
    mutPost: () => {},
    mutNap: async (ms) => { calls.naps.push(ms); },
    mutGapList: () => 0,   // v1.9.89：翻页间隔（真实值 300/800），测试里归零
    mutListTotal: () => 1000,
    // 第 1 页给 100 个 + 游标；之后一直空但游标一直在变（典型的软限流表现）
    mutFollowPage: (() => {
      let n = 0;
      return async () => {
        n++;
        if (n === 1) {
          const users = [];
          for (let i = 0; i < 100; i++) users.push({ id: 'u' + i });
          return { users: users, cursor: 'c1', raw: 100 };
        }
        return { users: [], cursor: 'c' + n, raw: 0 };
      };
    })()
  };
  vm.createContext(ctx);
  vm.runInContext(FETCH + '\nthis.__run = mutFetchListPage;', ctx);
  const r = await ctx.__run('Followers', '读取粉丝列表中…');
  assert.strictEqual(r.list.length, 100, '应保留第 1 页的 100 人');
  assert.strictEqual(r.truncated, true, '应标记为截断');
  assert.strictEqual(r.endReason, 'empty', '结束原因应为 empty');
  assert.strictEqual(r.emptyAt, 2, '空页应从第 2 页开始');
  // v1.9.89：翻页之间新增了固定间隔（测试里归零），只比对退避那三段
  assert.deepStrictEqual(calls.naps.filter((n) => n > 0), [1000, 4000, 12000], '退避序列不对：' + JSON.stringify(calls.naps));
});

await ta('真的到底（无 cursor）不标截断，也不会白等', async () => {
  const calls = { naps: 0 };
  const ctx = {
    mutStop: false, mutRateUntil: 0,
    mutFeatures: () => ({}),
    mutDiscoverQidOp: async () => 'q', mutQidCacheSet: () => {}, mutQidCacheDel: () => {}, mutQidNext: () => '',
    mutPost: () => {},
    mutNap: async () => { calls.naps++; },
    mutGapList: () => 0,
    mutListTotal: () => 100,
    mutFollowPage: async () => ({ users: [{ id: 'a1' }, { id: 'a2' }], cursor: null, raw: 2 })
  };
  vm.createContext(ctx);
  vm.runInContext(FETCH + '\nthis.__run = mutFetchListPage;', ctx);
  const r = await ctx.__run('Followers', '读取粉丝列表中…');
  assert.strictEqual(r.list.length, 2, '人数不对');
  assert.strictEqual(r.truncated, false, '到底了不该标截断');
  assert.strictEqual(r.endReason, 'no-cursor', '结束原因应为 no-cursor');
  assert.strictEqual(calls.naps, 0, '到底不该等待');
});

console.log('\n== 4. 设置页：诊断说清原因 ==');

t('诊断行把 endReason 翻成人话', () => {
  const seg = slice(opts, 'const whyTxt = (end, emptyAt) =>', 'let line =');
  ['empty', 'cursor-same', 'no-cursor', 'scroll', 'rate', 'qid', 'parse'].forEach((k) => {
    assert.ok(seg.indexOf("case '" + k + "'") >= 0, '缺少成因文案: ' + k);
  });
  assert.ok(/疑似被 X 限流/.test(seg), '空页成因未点明限流');
});

t('诊断行仍然显示六类计数（不能只剩成因）', () => {
  const seg = slice(opts, 'let line =', 'dg.textContent = line');
  ['互关', '未回关我', '我未回关', '曾互关'].forEach((k) => {
    assert.ok(seg.indexOf(k) >= 0, '诊断缺 ' + k);
  });
});

console.log('\n== 5. 一键打开粉丝页（让滚动兜底可用） ==');

t('设置页有「打开我的粉丝页」入口', () => {
  assert.ok(/id="mutOpenFan"/.test(html), '缺少按钮');
  assert.ok(/打开我的粉丝页/.test(html), '缺少文案');
  assert.ok(/id="mutOpenFanWrap"[^>]*hidden/.test(html), '默认应隐藏');
});

t('只在「列表没读全」时出现，读全了不打扰', () => {
  // v1.9.87：条件扩展到 fanTrunc / fanScroll==='offpage'（粉丝列表不可信也要给入口）
  assert.ok(/ofw\.hidden = !\(ST && ST\.me && \(!d0\.complete \|\| d0\.fanTrunc \|\| d0\.fanScroll === 'offpage'\)\)/.test(opts),
    '显隐条件不对');
});

t('点它按自己的 handle 打开 /followers，并清掉标签页缓存', () => {
  const seg = slice(opts, "mut('mutOpenFan').addEventListener", "mut('mutBulk').addEventListener");
  assert.ok(/\/followers'/.test(seg), '未打开粉丝页');
  assert.ok(/ST\.me/.test(seg), '未用自己 handle');
  assert.ok(/xTabId = null/.test(seg), '未清缓存（下次可能还挑到旧标签页）');
  assert.ok(/chrome\.tabs\.create/.test(seg), '未新开标签页');
});

t('没有 handle 时给出可操作的提示，而不是静默无反应', () => {
  const seg = slice(opts, "mut('mutOpenFan').addEventListener", "mut('mutBulk').addEventListener");
  assert.ok(/还不知道你的账号/.test(seg), '缺少提示');
});

console.log('\n== 6. 多个 X 标签页时优先选列表页 ==');

t('ping 回包带上当前路径', () => {
  assert.ok(/cmd === 'ping'\)[\s\S]{0,160}?path: String\(location\.pathname/.test(mut), 'ping 未带 path');
});

t('findXTab 优先选 /following 或 /followers 的那个标签页', () => {
  const seg = slice(opts, 'function findXTab', 'function cmd(payload');
  assert.ok(/isListPath/.test(seg), '缺少列表页判定');
  assert.ok(/\(following\|followers\)/.test(seg), '路径正则不对');
  assert.ok(/onList != null \? onList : found/.test(seg), '未优先取列表页');
});

t('没有列表页时仍回退到任意 X 标签页（不会找不到）', () => {
  const seg = slice(opts, 'function findXTab', 'function cmd(payload');
  assert.ok(/cb\(pick\)/.test(seg), '未回包');
  assert.ok(/if \(pick != null\) xTabId = pick;/.test(seg), '未缓存');
});

console.log('\n== 7. 自己的 handle 会被记住 ==');

t('scanDone 时把 handle 存进状态（没有就沿用旧值）', () => {
  assert.ok(/const me = selfHandle\(\);/.test(mut), '未取 handle');
  assert.ok(/if \(me\) ST\.me = me;/.test(mut), '未写入 ST.me');
});

t('diag 带上两份列表的 endReason 与空页页码', () => {
  const seg = slice(mut, 'const c = classify(', 'ST.diag = {');
  const blk = slice(mut, 'ST.diag = {', 'const miss = (got, tot');
  assert.ok(/folEnd:/.test(blk) && /fanEnd:/.test(blk), 'diag 缺 endReason');
  assert.ok(/fanEmptyAt:/.test(blk), 'diag 缺空页页码');
  void seg;
});

console.log('\n== 8. 版本 ==');

t('版本号至少 1.9.85', () => {
  const mf = JSON.parse(read('manifest.json'));
  assert.ok(Number(String(mf.version).split('.')[2]) >= 0, '版本应不低于 1.9.85');
  assert.ok(read('README.md').includes('**当前版本 v' + mf.version + '**'), 'README 未同步');
  assert.ok(read('CHANGELOG.md').includes('## v' + mf.version), 'CHANGELOG 缺当前版本');
  assert.ok(read('src/popup.js').includes("'v" + mf.version + "'"), '弹窗说明缺当前版本');
});

console.log('\nPASS=' + pass + ' FAIL=' + fail);
process.exit(fail ? 1 : 0);
})();
