// v1.9.94 回归：① 粉丝页仍然没有蓝V —— v1.1 通道的字段名不一样
//              ② 最后发推时间 / 互动次数不手动点就永远空着
// 两条都出在「看起来已经修好了、但那条路径没走到」上，所以这里既跑真实解析，
// 也断言「补查是本页自动触发的，不是等用户找按钮」。
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8').replace(/\r\n/g, '\n');
const inj = read('src/inject.js');
const mut = read('src/mutual.js');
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

// mutNorm 依赖 mutBio；mutNormV11 又在 mutNorm 后面，一起切进同一个 vm
const NORM = slice(inj, 'function mutBio(L) {', 'async function mutFollowPageRest(');
const ctx = {};
vm.createContext(ctx);
vm.runInContext(NORM + '\nthis.__n = mutNorm; this.__v11 = mutNormV11;', ctx);
const norm = ctx.__n, norm11 = ctx.__v11;

console.log('\n== 1. v1.1 列表通道的蓝V 字段 ==');

t('ext_is_blue_verified（v1.1 的历史字段名）要能认出蓝V', () => {
  const u = norm({ rest_id: '11', legacy: { ext_is_blue_verified: true } });
  assert.strictEqual(u.blue, true, 'v1.1 的 ext_is_blue_verified 没识别 —— 粉丝页全员非蓝V 的根因');
});

t('顶层 ext_is_blue_verified 也认（有的接口直接摊平）', () => {
  assert.strictEqual(norm({ rest_id: '12', ext_is_blue_verified: true }).blue, true);
});

t('verified_type=blue 判成蓝V，business/government 不算蓝V但算认证', () => {
  const a = norm({ rest_id: '13', verified_type: 'blue' });
  assert.strictEqual(a.blue, true, 'verified_type=blue 没算蓝V');
  assert.strictEqual(a.verified, true, 'verified_type=blue 没算认证');
  const b = norm({ rest_id: '14', verified_type: 'business' });
  assert.strictEqual(b.blue, false, '企业认证被误标成蓝V');
  assert.strictEqual(b.verified, true, '企业认证没算认证');
  const c = norm({ rest_id: '15', verified_type: 'government' });
  assert.strictEqual(c.blue, false);
  assert.strictEqual(c.verified, true);
});

t('明确 false 的时候不能被后面的兜底翻成 true', () => {
  const u = norm({ rest_id: '16', is_blue_verified: false, legacy: { ext_is_blue_verified: true } });
  assert.strictEqual(u.blue, false, '顶层明确的 false 被兜底覆盖了');
});

t('v1.1 归一化把三个认证字段都透传下去', () => {
  const u = norm11({ id_str: '17', screen_name: 'a', name: 'A', ext_is_blue_verified: true });
  assert.ok(u, 'v1.1 归一化返回空');
  assert.strictEqual(u.blue, true, 'mutNormV11 没把 ext_is_blue_verified 传进去');
  const g = norm11({ id_str: '18', screen_name: 'b', name: 'B', verified_type: 'business' });
  assert.strictEqual(g.blue, false);
  assert.strictEqual(g.verified, true, 'v1.1 的 verified_type 没透传');
});

t('源码里四个位置都在这条链上', () => {
  assert.ok(/r\.ext_is_blue_verified !== undefined/.test(inj), '缺顶层 ext 兜底');
  assert.ok(/L\.ext_is_blue_verified !== undefined/.test(inj), '缺 legacy ext 兜底');
  assert.ok(/verified_type/.test(inj), '完全没读 verified_type');
});

console.log('\n== 2. 关注 / 粉丝 跨表补全认证状态 ==');

t('mutual.js 的 classify 用同一 id 的关注记录补粉丝', () => {
  const body = slice(mut, 'function classify(', '// 查询时段');
  assert.ok(/if \(f\.blue === true\) u\.blue = true;/.test(body), '粉丝未从关注列表补蓝V');
  assert.ok(/if \(f\.verified === true\) u\.verified = true;/.test(body), '粉丝未从关注列表补认证');
});

t('设置页的 classify 也补（两处口径必须一致）', () => {
  const body = slice(opts, 'function classify() {', 'function filtered() {');
  assert.ok(/if \(f\.blue === true\) u\.blue = true;/.test(body), '设置页 classify 没补蓝V');
  assert.ok(/if \(f\.verified === true\) u\.verified = true;/.test(body), '设置页 classify 没补认证');
});

t('补全不发请求：只读本地两份列表', () => {
  const body = slice(mut, 'function classify(', '// 查询时段');
  assert.ok(!/fetch\(|mutPost\(|post\(/.test(body), 'classify 里出现了网络调用');
});

t('诊断行记录两侧蓝V 数量，便于自查', () => {
  assert.ok(/fanBlue: fanUse\.filter/.test(mut), '缺 fanBlue 诊断');
  assert.ok(/folBlue: folUse\.filter/.test(mut), '缺 folBlue 诊断');
});

console.log('\n== 3. 最后发推时间：本页自动补查 ==');

t('设置页有自动补查开关，默认开', () => {
  assert.ok(/id="mutFAutoDeep" checked/.test(html), '缺开关或未默认勾选');
  assert.ok(/const fa = mut\('mutFAutoDeep'\);/.test(opts), '没取开关元素');
  assert.ok(/fa\.addEventListener\('change'/.test(opts), '开关没绑事件');
});

t('开关状态存独立 key（不和正在跑的检测抢写同一份状态）', () => {
  assert.ok(/const AUTO_KEY = 'xam_mut_autodeep_v1';/.test(opts), '缺独立存储 key');
  assert.ok(/chrome\.storage\.local\.get\(\[AUTO_KEY\]/.test(opts), '没读回开关');
  assert.ok(/chrome\.storage\.local\.set\(\{ \[AUTO_KEY\]: autoDeepOn \}/.test(opts), '没保存开关');
});

t('render 里会调度自动补查（不是只有按钮）', () => {
  assert.ok(/autoDeepSchedule\(rows, todoDeep\)/.test(opts), 'render 没调用自动补查');
  const body = slice(opts, 'function autoDeepSchedule(', 'function render() {');
  assert.ok(/todo\.slice\(0, 50\)/.test(body), '没限制单页最多 50 个');
  assert.ok(/10 \* 60 \* 1000/.test(body), '同一页没有 10 分钟冷却');
  assert.ok(/if \(ST && ST\.scanning\) return;/.test(body), '整轮检测进行中没让路');
  assert.ok(/cmd\(\{ cmd: 'deepPage'/.test(body), '没走 deepPage 指令');
});

t('翻页/切换后按新的一页重新算 key', () => {
  const body = slice(opts, 'function autoDeepSchedule(', 'function render() {');
  assert.ok(/tab \+ '\|' \+ page \+ '\|' \+ rows\.map/.test(body), 'key 没带页签和页码');
  assert.ok(/tab !== keepTab \|\| page !== keepPage/.test(body), '定时器没校验用户是否已翻页');
});

t('没真的发起时撤掉冷却记录，避免锁死十分钟', () => {
  const body = slice(opts, 'function autoDeepSchedule(', 'function render() {');
  assert.ok(/delete autoDeepDone\[key\]/.test(body), '未发起也记了冷却');
});

t('mutual.js 回执「有没有真的发起」（自动补查要据此重试）', () => {
  assert.ok(/reply\(\{ ok: started === true, busy:/.test(mut), 'deepPage 没有回执');
  const body = slice(mut, 'function startDeepPage(', 'function startScan(');
  assert.ok(/return true;/.test(body), '发起成功没返回 true');
  assert.ok(/return false;/.test(body), '拒绝时没返回 false');
});

console.log('\n== 4. 版本 ==');

t('版本已升到 1.9.94', () => {
  const V = man.version;
  const vn = V.split('.').map(Number);
  assert.ok(vn[0] > 1 || (vn[0] === 1 && vn[1] > 9) || (vn[0] === 1 && vn[1] === 9 && vn[2] >= 94), '版本未升: ' + V);
});

console.log('\nPASS=' + pass + ' FAIL=' + fail);
process.exit(fail ? 1 : 0);
