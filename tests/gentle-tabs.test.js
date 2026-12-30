// v1.9.90 回归：① 温和模式（放慢请求节奏，降低撞 429 的概率）
//              ② 页签口径从「全部」拆成「关注 / 粉丝」，两个方向的集合不再混成一个数
//              ③ 「曾互关，现已取关我」恒 0：补上新旧快照比对 + 历史池自证
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8').replace(/\r\n/g, '\n');
const inj = read('src/inject.js');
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

console.log('\n== 1. 温和模式：注入层节奏 ==');

t('默认节奏不变（翻页 300ms / 深检 300ms）', () => {
  assert.ok(/const mutGapList = \(\) => \(mutGentle \? 800 : 300\)/.test(inj), '翻页间隔不对');
  assert.ok(/const mutGapDeep = \(\) => \(mutGentle \? 600 : 300\)/.test(inj), '深检间隔不对');
});

t('翻页循环之间真的会等（以前是背靠背连发）', () => {
  const body = slice(inj, 'async function mutFetchListPage(', 'function mutMergeLists');
  assert.ok(/cursor = r\.cursor;[\s\S]{0,260}?await mutNap\(mutGapList\(\)\)/.test(body),
    '翻页后没有间隔');
});

t('深检逐号等 mutGapDeep，不再写死 300', () => {
  assert.ok(/await mutNap\(mutGapDeep\(\)\)/.test(inj), '深检未用间隔函数');
  assert.ok(!/await mutNap\(300\)/.test(inj), '还有写死的 300');
});

t('mutScan 接收 gentle 并落到 mutGentle', () => {
  assert.ok(/async function mutScan\(selfHandle, wantDeep, onlyFollowers, gentle\)/.test(inj), '签名未扩展');
  assert.ok(/mutGentle = gentle === true;/.test(inj), '未写入 mutGentle');
  assert.ok(/mutScan\(d\.selfHandle, d\.deep === true, d\.onlyFollowers === true, d\.gentle === true\)/.test(inj),
    'scan 消息未透传 gentle');
  assert.ok(/d\.type === 'deep'\) \{ mutGentle = d\.gentle === true/.test(inj), 'deep 消息未透传 gentle');
});

console.log('\n== 2. 温和模式：核心库节奏 ==');

t('取关间隔随机区间，补查上限 150 → 80', () => {
  // v1.9.91：固定节拍改成随机区间（默认 5–15s，温和 8–20s）
  assert.ok(/const BULK_GAP_RANGE = \[5000, 15000\];/.test(mut), '缺默认取关区间');
  assert.ok(/const GENTLE_BULK_GAP_RANGE = \[8000, 20000\];/.test(mut), '缺温和取关区间');
  assert.ok(/const GENTLE_DEEP_LIMIT = 80;/.test(mut), '缺温和补查上限');
  assert.ok(/const deepLimit = \(\) => \(gentleOn \? GENTLE_DEEP_LIMIT : DEEP_LIMIT\)/.test(mut), '补查上限未按开关算');
  assert.ok(/const bulkGapRange = \(\) => \(gentleOn \? GENTLE_BULK_GAP_RANGE : BULK_GAP_RANGE\)/.test(mut), '取关区间未按开关算');
  assert.ok(/Math\.floor\(Math\.random\(\) \* \(r\[1\] - r\[0\] \+ 1\)\)/.test(mut), '取关间隔不是随机');
  assert.ok(/Date\.now\(\) \+ bulkGapMs\(\)/.test(mut), '取关循环没用随机间隔');
});

t('扫描/补查指令都带上 gentle', () => {
  assert.ok(/gentleOn = !!\(deepOpts && deepOpts\.gentle\)/.test(mut), 'startScan 未取 gentle');
  assert.ok(/post\(\{ type: 'scan',[\s\S]{0,120}?gentle: gentleOn \}\)/.test(mut), 'scan 未带 gentle');
  assert.ok(/post\(\{ type: 'deep',[\s\S]{0,160}?gentle: gentleOn \}\)/.test(mut), 'deep 未带 gentle');
});

t('取关指令自己吃 gentle，不依赖上次扫描状态', () => {
  assert.ok(/cmd === 'bulk'\) \{[\s\S]{0,220}?if \(typeof msg\.gentle === 'boolean'\) gentleOn = msg\.gentle;/.test(mut),
    'bulk 未接受 gentle');
});

console.log('\n== 3. 设置页开关 ==');

t('开关在页面上，且绑定到 verify.gentle', () => {
  assert.ok(/id="mutFGentle"/.test(html), '缺开关元素');
  assert.ok(/mut\('mutFGentle'\)\.addEventListener\('change'/.test(opts), '缺事件绑定');
  assert.ok(/verify\.gentle = !!e\.target\.checked/.test(opts), '未写入 verify.gentle');
  assert.ok(/gentle: false \}/.test(opts), 'verify 初始值缺 gentle');
});

t('取关二次确认显示随机区间与预估耗时', () => {
  assert.ok(/const gapTxt = verify\.gentle \? '8–20' : '5–15';/.test(opts), '确认文案没跟着开关走');
  assert.ok(/预计约 '\) \+ estMin \+ t\(' 分钟/.test(opts), '确认框没给预估耗时');
  assert.ok(/cmd\(\{ cmd: 'bulk', ids: ids, gentle: verify\.gentle === true \}/.test(opts), 'bulk 未带 gentle');
});

console.log('\n== 4. 页签口径：关注 / 粉丝 各占一栏 ==');

t('不再有「全部」页签，关注与粉丝分开', () => {
  assert.ok(html.indexOf('data-tab="all"') < 0, '还留着「全部」页签');
  ['following', 'followers', 'mutual', 'notback', 'idont', 'ever'].forEach((k) =>
    assert.ok(html.indexOf('data-tab="' + k + '"') >= 0, '缺页签 ' + k));
  assert.ok(/>\s*关注\s*</.test(html) && />\s*粉丝\s*</.test(html), '缺「关注 / 粉丝」文案');
});

t('TABS 与默认页签同步', () => {
  assert.ok(/const TABS = \{ following: '关注', followers: '粉丝'/.test(opts), 'TABS 未改');
  assert.ok(/let tab = 'following'/.test(opts), '默认页签不是「关注」');
});

t('classify 输出 following / followers 两个全集', () => {
  const body = slice(opts, 'function classify() {', 'function filtered() {');
  assert.ok(/MC\.classify\(fol, fan/.test(body), '设置页 classify 未委托 mutual-core');
  const core = read('src/mutual-core.js');
  assert.ok(/out\.following\.push\(u\)/.test(core), '关注全集没收集');
  assert.ok(/out\.followers\.push\(u\)/.test(core), '粉丝全集没收集');
  // 粉丝全集必须包含互关的人（它就是「关注我的人」总数），不能只留单向的
  assert.ok(!/if \(!fol\[id\]\) out\.followers\.push/.test(core), '粉丝全集被过滤成单向关注者');
});

t('关注/粉丝两栏不允许批量取关（避免误伤互关）', () => {
  assert.ok(/const canBulk = tab === 'notback' \|\| tab === 'ever' \|\| tab === 'idont';/.test(opts),
    '批量取关范围被放宽了');
});

console.log('\n== 5. 「曾互关，现已取关我」不再只能靠累积 ==');

t('覆盖快照前先比对上一次，能重建历史互关池', () => {
  const body = slice(mut, 'if (d.onlyFollowers) {', 'ST.lastCount = fol.length + fan.length;');
  assert.ok(/const prevFol = ST\.following \|\| \{\};/.test(body), '未取上次快照');
  assert.ok(/was === true && now2 === false\) ST\.everMutual\[id\] = ST\.everMutual\[id\] \|\| now/.test(body),
    '未把「上次互关、这次未回关」补进历史池');
  assert.ok(/ST\.following = nextFol;/.test(body), '未覆盖新快照');
});

t('诊断里给出历史互关池条目数，恒 0 时能自证', () => {
  assert.ok(/everPool: Object\.keys\(ST\.everMutual \|\| \{\}\)\.length/.test(mut), 'diag 缺 everPool');
  assert.ok(/g\.everPool > 0/.test(opts), '空态没用 everPool 区分「没人取关」和「没历史」');
  assert.ok(/历史互关池 /.test(opts), '诊断行未显示历史池');
});

t('classify 的 ever 语义：池里有 + 本次未回关 才算', () => {
  const pure = slice(mut, 'function indexUsers(', '// 查询时段');
  const ctx = { module: {} };
  vm.createContext(ctx);
  vm.runInContext(pure + '\nthis.__classify = classify;', ctx);
  const fol = [
    { id: 'a', followedBy: true },    // 现在仍互关
    { id: 'b', followedBy: false },   // 对方已取关
    { id: 'c', followedBy: false }    // 从未互关过
  ];
  const fan = [{ id: 'a' }];
  const ever = { a: 1, b: 1 };
  const out = ctx.__classify(fol, fan, ever, {});
  const ids = out.ever.map((u) => u.id);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(ids)), ['b'],
    'ever 只该有「池里有、这次未回关」的人，实际 ' + JSON.stringify(ids));
  assert.strictEqual(out.mutual.length, 1, '互关数不对');
  assert.strictEqual(out.notback.length, 2, '未回关我应为 2');
});

t('空池时 ever 为空（首次检测的正常表现，不是 bug）', () => {
  const pure = slice(mut, 'function indexUsers(', '// 查询时段');
  const ctx = {};
  vm.createContext(ctx);
  vm.runInContext(pure + '\nthis.__classify = classify;', ctx);
  const out = ctx.__classify([{ id: 'b', followedBy: false }], [], {}, {});
  assert.strictEqual(out.ever.length, 0, '空池不该凭空造出 ever');
});

console.log('\n== 6. 版本 ==');
t('manifest 版本 ≥ 1.9.90', () => {
  const v = man.version.split('.').map(Number);
  assert.ok(v[0] >= 0 || (v[0] === 1 && (v[1] >= 0 || (v[1] === 9 && v[2] >= 90))), '版本号没升: ' + man.version);
});

console.log('\nPASS=' + pass + ' FAIL=' + fail);
if (fail) process.exit(1);
