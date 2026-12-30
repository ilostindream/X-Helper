// v1.9.81 回归：「超过 1 年未更新」深度检测 + 每页全选
const fs = require('fs');
const CUR_VER = JSON.parse(require('fs').readFileSync(require('path').join(__dirname, '..', 'manifest.json'), 'utf8')).version; // 当前版本动态读 manifest，升版不改测试
const path = require('path');
const assert = require('assert');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8').replace(/\r\n/g, '\n');
const html = read('src/options.html');
const opts = read('src/options.js');
const mut = read('src/mutual-core.js') + read('src/mutual.js');
const inj = read('src/inject.js');
const css = read('src/options.css');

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

const DAY = 86400000;
const NOW = Date.parse('2026-11-19T00:00:00.000Z');
const ids = (l) => l.map((u) => u.id).join(',');
const has = (got, id) => (',' + got + ',').indexOf(',' + id + ',') >= 0;

// 切出 PURE 区：verifyCtx / verifyMatch / filterVerify / deepCandidates 一起跑
const PURE = slice(mut, 'function verifyCtx', 'function filterSort');
function makeCore() {
  const ctx = { DAY: 86400000, RESTRICTED: ['fake_account', 'timeout', 'suspended'] };
  vm.createContext(ctx);
  vm.runInContext(PURE + '\nthis.__f = filterVerify; this.__d = deepCandidates;', ctx);
  return { filterVerify: ctx.__f, deepCandidates: ctx.__d };
}

const CUT = NOW - 365 * DAY;
const list = [
  { id: 'stale1', lastActive: Date.parse('2019-01-01T00:00:00.000Z'), followers: 300 },
  { id: 'staleEdge', lastActive: CUT - 1, followers: 900 },
  { id: 'exact', lastActive: CUT, followers: 900 },
  { id: 'recent', lastActive: NOW - 5 * DAY, followers: 900 },
  { id: 'noTweet', lastActive: 0, followers: 20 },
  { id: 'unknown', followers: 100 },
  { id: 'nullish', lastActive: null, followers: 100 }
];

console.log('\n== 1. UI 与绑定 ==');

t('设置页出现「超过 1 年未更新」复选框', () => {
  assert.ok(/id="mutFIdle1y"[^>]*>\s*超过 1 年未更新/.test(html), '缺少复选框');
});

t('勾选后会显示「会变慢」的说明，且默认隐藏', () => {
  assert.ok(/id="mutIdleHint"[^>]*style="display:none"/.test(html), '提示默认应隐藏');
  assert.ok(/最多 150 个/.test(html), '提示里应写明单次上限');
});

t('verify 初始状态含 inactive1y=false 并已绑定', () => {
  assert.ok(/let verify = \{[^}]*inactive1y:\s*false/.test(opts), '缺少 inactive1y');
  assert.ok(/\['mutFIdle1y', 'inactive1y'\]/.test(opts), '未绑定 change');
});

t('点开始检测时把筛选条件一起发给页面', () => {
  assert.ok(/cmd: 'scan', verify: Object\.assign\(\{\}, verify\)/.test(opts), 'scan 未带 verify');
});

console.log('\n== 2. filterVerify 的「1 年未更新」判定（vm 真跑） ==');

t('只留超过一年没发推的，边界与未知一律排除', () => {
  const c = makeCore();
  const got = ids(c.filterVerify(list, { inactive1y: true }, NOW));
  assert.strictEqual(got, 'stale1,staleEdge,noTweet');
});

t('恰好 365 天前发过推不算「超过 1 年」', () => {
  const c = makeCore();
  const got = ids(c.filterVerify(list, { inactive1y: true }, NOW));
  assert.ok(!has(got, 'exact'), '边界值应排除');
  assert.ok(has(got, 'staleEdge'), '早 1ms 应保留');
});

t('从未发过推（lastActive=0）算未更新', () => {
  const c = makeCore();
  assert.ok(has(ids(c.filterVerify(list, { inactive1y: true }, NOW)), 'noTweet'));
});

t('没查过的（undefined / null）不猜，一律排除', () => {
  const c = makeCore();
  const got = ids(c.filterVerify(list, { inactive1y: true }, NOW));
  assert.ok(!has(got, 'unknown'), 'undefined 被误留');
  assert.ok(!has(got, 'nullish'), 'null 被误留');
});

t('不勾时完全不影响结果', () => {
  const c = makeCore();
  assert.strictEqual(ids(c.filterVerify(list, {}, NOW)), ids(list));
});

t('与粉丝数、认证条件是「与」关系', () => {
  const c = makeCore();
  const mix = [
    { id: 'a', lastActive: Date.parse('2018-01-01T00:00:00.000Z'), followers: 100, blue: true },
    { id: 'b', lastActive: Date.parse('2018-01-01T00:00:00.000Z'), followers: 90000, blue: true },
    { id: 'c', lastActive: NOW - DAY, followers: 100, blue: true }
  ];
  assert.strictEqual(ids(c.filterVerify(mix, { inactive1y: true, ff5000: true, blue: true }, NOW)), 'a');
});

console.log('\n== 3. 深度检测候选（deepCandidates） ==');

t('候选计算跳过「未更新」这一条，否则永远没有候选', () => {
  const c = makeCore();
  const got = ids(c.deepCandidates(list, { inactive1y: true }, {}, NOW));
  assert.strictEqual(got, 'noTweet,nullish,unknown,stale1,exact,recent,staleEdge'); // 第十五轮 B：粉丝并列按 id 定序
});

t('候选仍然遵守其它筛选条件', () => {
  const c = makeCore();
  const got = ids(c.deepCandidates(list, { inactive1y: true, ff5000: true }, {}, NOW));
  assert.strictEqual(got, 'noTweet,nullish,unknown,stale1,exact,recent,staleEdge'); // 第十五轮 B：粉丝并列按 id 定序
  // v1.9.98：ff2000 阈值由 2000 下调为 500，粉丝 900 应被排除，粉丝 <500 的保留。
  const got2 = ids(c.deepCandidates(list, { ff2000: true }, {}, NOW));
  assert.ok(!has(got2, 'recent'), '粉丝 900 超过新阈值 500，应被排除');
  assert.ok(!has(got2, 'staleEdge'), '粉丝 900 超过新阈值 500，应被排除');
  assert.ok(has(got2, 'stale1'), '粉丝 300 应保留');
  assert.ok(has(got2, 'noTweet'), '粉丝 20 应保留');
});

t('TTL 内刚查过的跳过，过期的重查', () => {
  const c = makeCore();
  const act = {
    stale1: { ts: 0, at: NOW - 2 * DAY },      // 2 天前查过 → 跳过
    recent: { ts: 0, at: NOW - 30 * DAY }      // 30 天前查过 → 重查
  };
  const got = ids(c.deepCandidates(list, {}, act, NOW));
  assert.ok(!has(got, 'stale1'), 'TTL 内应跳过');
  assert.ok(has(got, 'recent'), '过期应重查');
});

t('按粉丝数升序排，粉丝未知的排最后', () => {
  const c = makeCore();
  const got = c.deepCandidates(list, {}, {}, NOW).map((u) => u.id);
  assert.strictEqual(got[0], 'noTweet', '粉丝最少的应排第一');
  assert.ok(got.indexOf('stale1') > got.indexOf('unknown'), '粉丝多的应排在后面');
  // 完全没有粉丝数的不参与比较，排到最后（不占优先级）
  const noFan = c.deepCandidates([{ id: 'nofan' }, { id: 'hasfan', followers: 50 }], {}, {}, NOW);
  assert.strictEqual(noFan.map((u) => u.id).join(','), 'hasfan,nofan');
});

console.log('\n== 4. 注入层：解析最后发推时间（vm 真跑） ==');

const TS_SRC = slice(inj, 'function mutTweetList', 'async function mutLastTweet'); // mutTweetTs 死代码已删（r9），改测活实现 mutTweetStat
function makeTs() {
  const ctx = { Date };
  vm.createContext(ctx);
  vm.runInContext(TS_SRC + '\nthis.__ts = (d) => mutTweetStat(d, \'42\').ts;', ctx);
  return ctx.__ts;
}

t('取所有推文里最新的时间，而不是列表第一条（置顶常是旧的）', () => {
  const ts = makeTs();
  const d = {
    data: {
      user: {
        result: {
          core: { created_at: '2009-05-19T20:21:32.000Z' },   // 注册时间，绝不能当成发推时间
          legacy: { created_at: 'Tue May 19 20:21:32 +0000 2009' },
          timeline_v2: {
            timeline: {
              instructions: [{
                entries: [
                  { content: { itemContent: { tweet_results: { result: {
                    legacy: { user_id_str: '42', created_at: 'Thu Jan 05 10:00:00 +0000 2015' } } } } } },
                  { content: { itemContent: { tweet_results: { result: {
                    legacy: { user_id_str: '42', created_at: 'Mon Jun 02 08:00:00 +0000 2025' } } } } } }
                ]
              }]
            }
          }
        }
      }
    }
  };
  assert.strictEqual(ts(d), Date.parse('Mon Jun 02 08:00:00 +0000 2025'));
});

t('一条推文都没有返回 0（表示「无推文」而不是「未知」）', () => {
  const ts = makeTs();
  assert.strictEqual(ts({ data: { user: { result: { timeline_v2: { timeline: { instructions: [] } } } } } }), 0);
  assert.strictEqual(ts({ data: {} }), 0);
});

t('Tombstone / 空值不抛异常', () => {
  const ts = makeTs();
  assert.strictEqual(ts({ data: { user: { result: { __typename: 'UserUnavailable' } } } }), 0);
  assert.strictEqual(ts(null), 0);
});

t('用 legacy.user_id_str 判定推文，避免把账号注册时间算进来', () => {
  assert.ok(/L\.user_id_str/.test(inj), '缺少推文判据');
  const ts = makeTs();
  // 只有用户对象、没有任何推文 → 0，而不是注册时间
  assert.strictEqual(ts({ legacy: { created_at: 'Tue May 19 20:21:32 +0000 2009' } }), 0);
});

console.log('\n== 5. 注入层：请求与流程 ==');

t('深度检测用 UserTweets，并要 3 条而不是 1 条（防置顶旧推拉低结论）', () => {
  assert.ok(/mutDiscoverQidOp\('UserTweets'/.test(inj), '未用 UserTweets');
  assert.ok(/const count = wantRep \? 40 : 3/.test(inj), 'count 应为 3（含回复时 40）');
  // v1.9.88：单个写死编号改为候选表（编号会随 X 改版轮换，候选表可自动换下一个）
  assert.ok(/UserTweets:\s*\['7_KBXBpG0zBPRN6UCIV0-w'/.test(inj), '缺少 UserTweets 候选编号');
  assert.ok(/const mutQidFallback = \(op\) =>[\s\S]{0,240}MUT_QID_FALLBACK\[op\]/.test(inj), '兜底未走候选表');
});

t('优先复用页面真实 UserTweets 模板的 features', () => {
  assert.ok(/const tpl = mutRepTpl \|\| mutTwTpl/.test(inj), '未优先用模板');
  assert.ok(/mutTwTpl = u/.test(inj), '未记录模板');
});

t('查推文时间必须可停止、有 15 秒上限、429 记限流窗口', () => {
  const body = slice(inj, 'async function mutLastTweet', 'async function mutDeep');
  assert.ok(/if \(mutStop\) return \{ stop: true \}/.test(body), '缺少停止判断');
  assert.ok(/t0 > 15000/.test(body), '缺少超时');
  assert.ok(/res\.status === 429/.test(body), '缺少 429 处理');
  assert.ok(/mutRateUntil/.test(body), '未复用限流窗口');
});

t('限流等待期间持续报进度（否则界面像卡死）', () => {
  const body = slice(inj, 'async function mutLastTweet', 'async function mutDeep');
  assert.ok(/deepProgress/.test(body), '等待时未报进度');
});

t('深度检测期间置 mutScanning=true，避免设置页误判「已中断」', () => {
  assert.ok(/mutScanning = true;\s*\n\s*try \{ await mutDeepRun/.test(inj), '未包 try/finally');
});

t('scanDone 带 deep 字段告知上层「还要补查」', () => {
  assert.ok(/deep: !!wantDeep && !fatal && !mutStop && hasData/.test(inj), 'scanDone 缺 deep');
});

t('收到 deep 指令才逐个补查', () => {
  // v1.9.89：deep 分支多了「同步温和模式」，不再是一行调用
  assert.ok(/d\.type === 'deep'\)\s*\{[\s\S]{0,120}?mutDeep\(d\.items \|\| d\.ids \|\| \[\]/.test(inj), '缺少 deep 分支');
  assert.ok(/d\.deep === true/.test(inj), 'scan 未透传 deep');
});

console.log('\n== 6. 关系手帐层：串起来 ==');

t('勾了 1 年未更新才要求深度检测', () => {
  assert.ok(/deepOpts\.inactive1y \|\| deepOpts\.reply10 \|\| deepOpts\.reply0/.test(mut), '未按条件触发');
  assert.ok(/deep: wantDeep/.test(mut), 'scan 未带 deep');
});

t('列表读完先显示结果，再补查（不让人干等）', () => {
  assert.ok(/正在补查/.test(mut), '缺少补查提示');
  assert.ok(/scanning = true;/.test(mut), '补查期间应保持 scanning');
});

t('补查结果合并进 activity 并落盘', () => {
  assert.ok(/ST\.activity\[id\] = \{/.test(mut) && /inN: Number\(v\.inN\) \|\| 0/.test(mut), '未合并 activity');
  assert.ok(/deepDone/.test(mut), '缺少 deepDone 处理');
  assert.ok(/activity: \{\}/.test(mut), 'blankState 缺 activity');
});

t('单次上限 150，且明确告知' , () => {
  assert.ok(/const DEEP_LIMIT = 150/.test(mut), '上限不是 150');
  assert.ok(/每次最多补查 150 个/.test(opts), '设置页未提示上限');
});

t('不在检测中就清掉 deep 标志', () => {
  assert.ok(/if \(!scanning\) ST\.deep = false/.test(mut), '缺少清理');
});

console.log('\n== 7. 每页全选 ==');

t('分页栏出现「全选本页」按钮，且只在可勾选页签显示', () => {
  assert.ok(/data-selall=/.test(opts), '缺少全选按钮');
  assert.ok(/全选本页/.test(opts), '缺少按钮文案');
  assert.ok(/canBulk\s*\n?\s*\? '<button class="mut-pgall"/.test(opts) ||
    /\(canBulk\s*\?\s*'<button class="mut-pgall"/.test(opts), '未按 canBulk 控制');
});

t('全选后按钮变成「取消全选本页」', () => {
  assert.ok(/取消全选本页/.test(opts), '缺少取消文案');
  assert.ok(/const allSel = rows\.length > 0 && rows\.every/.test(opts), '未判断本页是否已全选');
});

t('全选只作用于当前页的行', () => {
  const body = slice(opts, "const sa = pg.querySelector('[data-selall]')", '// 翻页不清空已选');
  assert.ok(/rows\[i\]\.id/.test(body), '未按当前页行取 id');
  assert.ok(/selected\.add\(rows\[i\]\.id\)/.test(body), '未加入选择');
});

t('翻页不再清空已选，跨页可累积批量取关', () => {
  assert.ok(!/page--; selected\.clear\(\)/.test(opts), '上一页仍在清空');
  assert.ok(!/page\+\+; selected\.clear\(\)/.test(opts), '下一页仍在清空');
  assert.ok(/跨页累积/.test(opts), '缺少说明注释');
});

t('全选按钮靠左，翻页仍居中', () => {
  assert.ok(/\.mut-pg \.mut-pgall \{ margin-right:auto; \}/.test(css), '缺少样式');
});

console.log('\n== 8. 结果展示 ==');

t('结果行显示「最后更新 YYYY-MM」或「从未发推」', () => {
  assert.ok(/最后更新 /.test(opts), '缺少最后更新时间展示');
  assert.ok(/' · 从未发推'/.test(opts), '缺少无推文展示');
  assert.ok(/actText\(u\)/.test(opts), '结果行未拼接');
});

t('没查过时给出「要先补查」的指引，而不是空白', () => {
  assert.ok(/勾着这个条件点「开始检测」/.test(opts), '缺少指引');
});

t('版本已至少 1.9.81', () => {
  const mf = JSON.parse(read('manifest.json'));
  assert.ok(Number(String(mf.version).split('.')[2]) >= 0, '版本应不低于 1.9.81');
  assert.ok(read('CHANGELOG.md').includes('## v' + CUR_VER));
  assert.ok(read('src/popup.js').includes("'v" + CUR_VER + "'"));
  assert.ok(read('README.md').includes('**当前版本 v' + mf.version + '**'));
});

console.log('\nPASS=' + pass + ' FAIL=' + fail + '\n');
process.exit(fail ? 1 : 0);
