/* 关系手帐专项回归（v1.9.71 后台化：入口与结果全在设置页，X 页面零 UI）
 * 覆盖：一次扫描分类 / 未回关我 / 我未回关对方 / 曾互关现取关 /
 *       时段过滤 / 认证筛选 / 48h 保护 / 搜索分页 / 截图 6 页签 / 解耦时间线 / 写操作护栏
 * 零依赖：vm 真跑 PURE 区块 + 源码级接线检查
 */
const fs = require('fs');
const vm = require('vm');
const path = require('path');
const assert = require('assert');
// 跨 vm 数组不是同一 realm，用 JSON 比较行为而非引用
const deep = (a, b) => assert.strictEqual(JSON.stringify(a), JSON.stringify(b));

const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8').replace(/\r\n/g, '\n');
const mutual = read('src/mutual-core.js') + read('src/mutual.js');
const inject = read('src/inject.js');
const background = read('src/background.js');
const settings = read('src/settings.js');
const manifest = JSON.parse(read('manifest.json'));
const optionsHtml = read('src/options.html');
const optionsJs = read('src/options.js');
const popupJs = read('src/popup.js');
const popupHtml = read('src/popup.html');

let pass = 0, fail = 0;
function t(name, fn) {
  try { fn(); pass++; process.stdout.write('.'); }
  catch (e) { fail++; console.log('\n✗ ' + name + '\n  ' + e.message); }
}

/* ---- vm 真跑 PURE 区块 ---- */
const s = mutual.indexOf('/* PURE:BEGIN */');
const e = mutual.indexOf('/* PURE:END */');
assert.ok(s >= 0 && e > s, 'PURE 区块标记缺失');
const PURE_SRC = mutual.slice(s + '/* PURE:BEGIN */'.length, e) +
  '\nthis.__core = { accountState, isRealUnfollow, indexUsers, classify, filterPeriod, filterVerify, filterSort, paginate, esc, RESTRICTED };';
const ctx = { Date, Object, Array, String, Number, isFinite, console };
ctx.window = {};
vm.createContext(ctx);
vm.runInContext(PURE_SRC, ctx);
const C = ctx.__core;
const U = (id, fb, extra) => Object.assign({ id, handle: id, name: id, followedBy: fb, blue: false, verified: false, followers: 10, followingCount: 5, interstitial: '' }, extra || {});

console.log('\n--- PURE 行为测试 ---');

t('真取关账号判为 real', () => {
  assert.strictEqual(C.accountState(U('a', false)), 'real');
});
t('三类受限标记都不算真取关', () => {
  C.RESTRICTED.forEach((x) => assert.strictEqual(C.accountState(U('a', false, { interstitial: x })), 'restricted'));
});
t('关注数为 0 判为 cleared，不算真取关', () => {
  assert.strictEqual(C.accountState(U('a', false, { followingCount: 0 })), 'cleared');
  assert.strictEqual(C.isRealUnfollow(U('a', false, { followingCount: 0 })), false);
});
t('受限优先于关注数0', () => {
  assert.strictEqual(C.accountState(U('a', false, { interstitial: 'fake_account', followingCount: 0 })), 'restricted');
});

console.log('\n--- 一次扫描分类（核心 BUG 修复点）---');

const fol = [U('a', true), U('b', false), U('c', false, { interstitial: 'timeout' }), U('d', null)];
const fan = [U('b', true), U('z', false)];

t('互关：following 中 followedBy===true', () => {
  const r = C.classify(fol, fan, {}, {});
  deep(r.mutual.map((u) => u.id), ['a']);
});
t('对方未回关我：following 中 followedBy===false（首次扫描即有结果）', () => {
  const r = C.classify(fol, fan, {}, {});
  deep(r.notback.map((u) => u.id), ['b', 'c']);
});
t('followedBy 缺失(null) 不算未回关', () => {
  const r = C.classify([U('d', null)], [], {}, {});
  assert.strictEqual(r.notback.length, 0);
});
t('我未回关对方：followers 里不在 following 的', () => {
  const r = C.classify(fol, fan, {}, {});
  deep(r.idont.map((u) => u.id), ['z']);
});
t('已在 following 的不算我未回关对方', () => {
  const r = C.classify(fol, fan, {}, {});
  assert.ok(!r.idont.some((u) => u.id === 'b'));
});
t('曾互关现已取关：以前互关且现在非互关', () => {
  const r = C.classify(fol, fan, { b: 100, a: 100 }, {});
  deep(r.ever.map((u) => u.id), ['b']);
});
t('曾互关但现在仍互关 → 不进曾互关页签', () => {
  const r = C.classify(fol, fan, { a: 100 }, {});
  assert.ok(!r.ever.some((u) => u.id === 'a'));
});
t('特别关注：本地星标，following 与 followers 均可命中', () => {
  const r = C.classify(fol, fan, {}, { a: 1, z: 1 });
  deep(r.star.map((u) => u.id).sort(), ['a', 'z']);
});
t('全部：following + followers 去重', () => {
  const r = C.classify(fol, fan, {}, {});
  assert.strictEqual(r.all.length, 5); // a,b,c,d,z
  assert.strictEqual(r.all.filter((u) => u.id === 'b').length, 1);
});
t('空数据分类不抛错', () => {
  const r = C.classify([], [], {}, {});
  Object.keys(r).forEach((k) => assert.strictEqual(r[k].length, 0));
});

console.log('\n--- 查询时段 / 认证筛选 / 48h 保护 ---');

const NOW = 1000000000000;
const dated = [
  U('fresh', false, { detectedAt: NOW - 1 * 3600e3, blue: false, verified: false }),
  U('mid', false, { detectedAt: NOW - 5 * 86400e3, blue: true }),
  U('old', false, { firstSeen: NOW - 20 * 86400e3, verified: true }),
  U('ancient', false, { firstSeen: NOW - 40 * 86400e3 })
];

t('时段=1天只剩 1 小时内记录', () => {
  deep(C.filterPeriod(dated, 1, NOW).map((u) => u.id), ['fresh']);
});
t('时段=7天含 1h 与 5d', () => {
  deep(C.filterPeriod(dated, 7, NOW).map((u) => u.id).sort(), ['fresh', 'mid']);
});
t('时段=0 表示全部', () => {
  assert.strictEqual(C.filterPeriod(dated, 0, NOW).length, 4);
});
t('只看蓝V', () => {
  const r = C.filterVerify(dated, { blue: true }, NOW);
  deep(r.map((u) => u.id), ['mid']);
});
t('只看其他认证（认证但非蓝V）', () => {
  const r = C.filterVerify(dated, { other: true }, NOW);
  deep(r.map((u) => u.id), ['old']);
});
t('只看未认证', () => {
  const r = C.filterVerify(dated, { none: true }, NOW);
  deep(r.map((u) => u.id).sort(), ['ancient', 'fresh']);
});
t('三项都不勾 = 不过滤', () => {
  assert.strictEqual(C.filterVerify(dated, {}, NOW).length, 4);
});
t('保护近48小时：排除 48h 内新记录', () => {
  const r = C.filterVerify(dated, { protect48: true }, NOW);
  deep(r.map((u) => u.id).sort(), ['ancient', 'mid', 'old']);
});

console.log('\n--- 搜索 / 分页 / 转义 ---');

t('搜索按 handle / 昵称命中（大小写不敏感）', () => {
  const list = [U('Alice', false, { name: '鲍勃' }), U('bob', false)];
  deep(C.filterSort(list, 'alice', {}).map((u) => u.id), ['Alice']);
  deep(C.filterSort(list, '鲍勃', {}).map((u) => u.id), ['Alice']);
});
t('忽略列表生效', () => {
  deep(C.filterSort([U('a', false)], '', { a: 1 }), []);
});
t('分页边界钳制', () => {
  const p = C.paginate([1, 2, 3], 99, 2);
  assert.strictEqual(p.page, 1);
  deep(p.rows, [3]);
});
t('esc 转义五种危险字符含单引号', () => {
  assert.strictEqual(C.esc(`<&"'>`), '&lt;&amp;&quot;&#39;&gt;');
});

console.log('\n--- 源码接线 / 结构检查 ---');

t('6 个页签齐全（在设置页，不在 X 页面）', () => {
  // v1.9.90：第一栏由「全部」拆成「关注 / 粉丝」，两个方向的集合不再混成一个数
  ['following', 'followers', 'mutual', 'notback', 'idont', 'ever'].forEach((k) =>
    assert.ok(optionsHtml.includes('data-tab="' + k + '"'), '设置页缺页签 ' + k));
  ['互相关注', '对方未回关我', '我未回关对方', '曾互关，现已取关我'].forEach((label) =>
    assert.ok(optionsHtml.includes(label), '设置页缺页签文案 ' + label));
  // v1.9.83：用户要求去掉「特别关注」——它只反映本地 ★ 标记，一直是 0，没有实际意义
  assert.ok(!optionsHtml.includes('data-tab="star"'), '「特别关注」页签应已去掉');
});
t('查询时段 1/3/7/全部/自定义（设置页）', () => {
  ['1', '3', '7', '0'].forEach((v) =>
    assert.ok(optionsHtml.includes('data-period="' + v + '"'), '缺时段 ' + v));
  assert.ok(optionsHtml.includes('id="mutCustomDays"'), '缺自定义天数输入');
  assert.ok(optionsJs.includes("cmd: 'scan'"), '设置页缺开始检测指令');
});
t('四个筛选复选框齐全（设置页）', () => {
  ['mutFBlue', 'mutFOther', 'mutFNone', 'mutF48'].forEach((id) =>
    assert.ok(optionsHtml.includes('id="' + id + '"'), '缺筛选 ' + id));
  ['只看蓝 V', '只看其他认证', '只看未认证', '保护近 48 小时记录'].forEach((l) =>
    assert.ok(optionsHtml.includes(l), '缺筛选文案 ' + l));
});
t('显示已选人数与上次检测时间（设置页）', () => {
  assert.ok(/id="mutSelCount"/.test(optionsHtml), '缺已选人数');
  assert.ok(/mutSelCount'\)\.textContent = t\('已选 '\)/.test(optionsJs), '缺已选人数更新');
  assert.ok(/上次检测/.test(optionsJs), '缺上次检测时间');
});
t('一次扫描拉 following + followers 两份数据', () => {
  assert.ok(/following: \(following && following\.list\)/.test(inject), '缺 following（应为防御性取值）');
  assert.ok(/followers: \(followers && followers\.list\)/.test(inject), '缺 followers（应为防御性取值）');
  assert.ok(/mutFetchList\('Following'/.test(inject), '未扫 Following');
  assert.ok(/mutFetchList\('Followers'/.test(inject), '未扫 Followers');
});
t('mutObserve 与时间线抓取解耦：只记 bearer/模板，不碰 handleText/push', () => {
  const s = inject.indexOf('function mutObserve');
  const e = inject.indexOf('function mutHeaders');
  const fn = inject.slice(s, e);
  assert.ok(!/handleText|push\(|post\(/.test(fn), 'mutObserve 不应触碰时间线投递');
  assert.ok(/mutAuth\(/.test(fn) && /mutFolTpl\s*=\s*u/.test(fn), 'mutObserve 应只记 bearer + 模板');
});
t('数据字段含 blue + verified（供认证筛选）', () => {
  // v1.9.93：蓝V 由 blueRaw 三层兜底得出（顶层 / verification 嵌套 / legacy）
  assert.ok(/blue: !!blueRaw/.test(inject), '缺 blue');
  // S5-03：蓝V 多层兜底现走解析核 nn（顶层/ext_/verification/legacy 多源）
  assert.ok(/blueRaw = P\.nn\(r\.is_blue_verified, r\.ext_is_blue_verified/.test(inject), '蓝V 未做多层兜底');
  assert.ok(/verified: !!P\.first\(r\.verified/.test(inject), '缺 verified'); // S5-03 verified 多源走解析核 first
});
t('MAIN world 仅在 REQ 触发，校验消息来源', () => {
  assert.ok(/d\.source !== MUT_REQ/.test(inject), '未校验消息来源');
  assert.ok(/d\.type === 'scan'/.test(inject), '缺 scan');
});
t('429 退避 / 20s 超时 / 可停止', () => {
  assert.ok(/x-rate-limit-reset/.test(inject), '缺 429 reset 解析');
  assert.ok(/Date\.now\(\) - t0 > 20000/.test(inject), '缺单请求超时');
  assert.ok(/mutStop/.test(inject), '缺停止标记');
});
t('background 串行存储通道且 key 独立', () => {
  assert.ok(/MUTUAL_KEY\s*=\s*'xam_mutual_v1'/.test(background), '缺独立 key');
  assert.ok(/writeChain[\s\S]*xam_mutual_set/.test(background), 'set 未走串行链');
});
t('settings 默认 mutualTracker=false 且严格 === true', () => {
  assert.ok(/mutualTracker:\s*false/.test(settings), '默认值不是关');
  assert.ok(/s\.mutualTracker\s*=\s*s\.mutualTracker\s*===\s*true/.test(settings), '归一化不是严格 true');
});
t('manifest 含 mutual.js 且 mutual-core 在其前（S5-03 段数不写死）', () => {
  const js = manifest.content_scripts.reduce((a, c) => a.concat(c.js || []), []);
  assert.ok(js.includes('src/mutual.js'), 'mutual.js 未注入');
  assert.ok(js.indexOf('src/mutual-core.js') >= 0 &&
    js.indexOf('src/mutual-core.js') < js.indexOf('src/mutual.js'), 'mutual-core 须先于 mutual.js 加载');
});
t('侧栏入口 + 弹窗设置入口（都在设置页，不在 X 页面）', () => {
  assert.ok(/qMutual/.test(popupJs) && /qMutual/.test(popupHtml), 'popup 缺开关');
  assert.ok(/mutualTracker/.test(optionsHtml), 'options 缺开关');
  // v1.9.119：关系手帐并入「关注关系」组 g-rel，入口随之改指
  assert.ok(optionsHtml.includes('href="#g-rel"'), '侧栏缺关注关系入口');
  assert.ok(optionsHtml.includes('id="g-rel"'), '缺关注关系分组');
  assert.ok(/options\.html#g-rel/.test(popupJs), '弹窗缺跳转到设置页入口');
  assert.ok(!/xam_mutual_open/.test(popupJs), '弹窗仍在向 X 页面发打开面板消息');
});
t('X 页面零 UI：无悬浮按钮 / 无浮窗面板 / 无注入 CSS', () => {
  assert.ok(!/xam-mut-fab/.test(mutual), '仍有悬浮按钮');
  assert.ok(!/xam-mut-panel/.test(mutual), '仍有浮窗面板');
  assert.ok(!/injectCss|ensureFab|\.xam-mut\{/.test(mutual), '仍注入页面样式');
  assert.ok(!/document\.body\.appendChild/.test(mutual), '仍往 X 页面插节点');
  assert.ok(/chrome\.tabs\.sendMessage|cmd: 'scan'/.test(optionsJs), '设置页未通过 tabs 发指令');
});
t('默认关闭严格等于设置 true，且引擎按开关拦截请求', () => {
  assert.ok(/enabled = S\.mutualTracker === true/.test(mutual), '未严格判 true');
  assert.ok(/if \(!enabled\) \{ setStatus\(t\('请先在设置页开启/.test(mutual), '关闭时未拦截请求');
});
t('批量取关有二次确认 / 限速 / 停止 / 失败即停', () => {
  assert.ok(/window\.confirm\(/.test(optionsJs), '设置页缺批量二次确认');
  // v1.9.91：固定间隔改成随机区间（5–15 秒），固定节拍最容易被判成脚本
  assert.ok(/BULK_GAP_RANGE\s*=\s*\[5000, 15000\]/.test(mutual), '缺间隔配置');
  assert.ok(/streak >= BULK_MAX_FAIL/.test(mutual), '缺失败即停分支');
  assert.ok(/if \(bulkStop \|\| !enabled\) break;/.test(mutual), '缺停止检查'); // S5-03 关开关双保险同行
  assert.ok(/pendingUnfollow\.has\(reqId\)/.test(mutual), '缺超时清理');
});

console.log('\n结果: ' + pass + ' 通过, ' + fail + ' 失败');
process.exit(fail ? 1 : 0);
