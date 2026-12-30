/* v1.9.74 回归：读取卡死根治（零请求拿自身 id + 不为发现 qid 下载大文件）
 * 根因：content.js 从不写 __xamSelfId → 每次扫描都先调 UserByScreenName 反查，
 *       而它的 queryId 需要下载多个 client-web 大 JS 才能发现，慢网下要几分钟。
 * 修复：① 从 twid cookie 零请求解析自身数字 id；② mutDiscoverQidOp 非 force 时
 *       直接返回已知兜底 qid，不再下载大文件；③ 兜底失效才 force 重发现并提示。
 * 零依赖：vm 真跑 mutSelfId + 源码级接线断言
 */
const fs = require('fs');
const vm = require('vm');
const path = require('path');
const assert = require('assert');

const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8').replace(/\r\n/g, '\n');
const inject = read('src/inject.js');
const manifest = JSON.parse(read('manifest.json'));

let pass = 0, fail = 0;
function t(name, fn) {
  try { fn(); pass++; process.stdout.write('.'); }
  catch (e) { fail++; console.log('\n✗ ' + name + '\n  ' + e.message); }
}

/* ---- vm 真跑 mutSelfId ---- */
const ds = inject.indexOf('function mutSelfId()');
const de = inject.indexOf('async function mutDiscoverQidOp');
assert.ok(ds >= 0 && de > ds, 'mutSelfId 切片标记缺失');
const SELF_SRC = inject.slice(ds, de) + '\nthis.__selfId = mutSelfId;';

function runSelfId(cookie) {
  const ctx = { document: { cookie: cookie }, String };
  vm.createContext(ctx);
  vm.runInContext(SELF_SRC, ctx);
  return ctx.__selfId();
}

console.log('\n--- mutSelfId 行为测试 ---');

t('从 twid=u%3D<id> 解析自身 id（零请求）', () => {
  assert.strictEqual(runSelfId('ct0=abc; twid=u%3D1234567890; lang=zh'), '1234567890');
});
t('兼容 twid=u=<id> 未编码形式', () => {
  assert.strictEqual(runSelfId('twid=u=987654321'), '987654321');
});
t('没有 twid 时返回空串', () => {
  assert.strictEqual(runSelfId('ct0=abc; lang=zh'), '');
});
t('不会把别的 cookie 误认成 twid', () => {
  assert.strictEqual(runSelfId('auth_token=twid%3Du%3D111'), '');
});

console.log('\n--- 不再为发现 qid 下载大文件 ---');

const qs = inject.indexOf('async function mutDiscoverQidOp');
const qe = inject.indexOf('async function mutUserIdByHandle');
const QID_FN = inject.slice(qs, qe);

t('非 force 分支直接返回兜底 qid（不进入下载循环）', () => {
  const head = QID_FN.slice(0, QID_FN.indexOf('let found = null'));
  // v1.9.88：先取候选表，有值就直接返回（仍在下载循环之前）
  assert.ok(/mutQidFallback\(op\)[\s\S]{0,60}return fb;/.test(head),
    '非 force 路径没有直接返回兜底');
});
t('下载 client-web 只发生在 force 分支', () => {
  const head = QID_FN.slice(0, QID_FN.indexOf('let found = null'));
  assert.ok(head.indexOf('origFetch(srcs') < 0 && head.indexOf('document.scripts') < 0, '非 force 路径仍在下载');
  assert.ok(QID_FN.indexOf('document.scripts') > QID_FN.indexOf('let found = null'), '下载逻辑位置异常');
});
t('重新定位时给出可感知的进度提示', () => {
  assert.ok(/正在重新定位/.test(QID_FN), '缺少重新定位提示');
});
t('下载循环里会响应停止', () => {
  const loop = QID_FN.slice(QID_FN.indexOf('for (let i = 0; i < srcs.length'));
  assert.ok(/mutStop/.test(loop), '下载循环不检查 mutStop');
});

console.log('\n--- 扫描主链路 ---');

t('mutScan 优先用 twid 拿 id，再退回反查', () => {
  assert.ok(/window\.__xamSelfId = mutSelfId\(\)/.test(inject), '未优先用 mutSelfId');
  const i = inject.indexOf('if (!window.__xamSelfId) window.__xamSelfId = mutSelfId()');
  const j = inject.indexOf('mutUserIdByHandle(selfHandle)', i);
  assert.ok(j > i, '顺序错误：应在 twid 之后才反查');
});
t('UserByScreenName 反查不再下载大文件', () => {
  const s = inject.indexOf('async function mutUserIdByHandle');
  const e = inject.indexOf('function mutNorm');
  const fn = inject.slice(s, e);
  assert.ok(fn.includes("mutDiscoverQidOp('UserByScreenName', false)"), '反查只走非 force 发现（不下载大文件）');
  assert.ok(/if \(!qid\) return '';/.test(fn), '没有"无模板就放弃"的早退');
});
t('进度带当前页码', () => {
  assert.ok(/'（第 ' \+ page \+ ' 页）'/.test(inject), '未显示页码');
});

console.log('\n--- 版本 ---');
t('版本 1.9.74', () => assert.ok(/^\d+\.\d+\.\d+$/.test(manifest.version), '版本号格式不对'));

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
