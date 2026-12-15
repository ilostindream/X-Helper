'use strict';
/* v1.9.119 回归：设置页信息架构重组
 * 12 组 → 11 组：时间线 / 排行榜 / 关注关系 / 发帖工具 / 媒体下载 / 推文归档 /
 * 统计与同步 / AI 助手 / 翻译 / 数据 / 关于。三个榜归排行榜组并改名；
 * 关系类归关注关系组；媒体地址收集移入媒体下载；附加功能改名发帖小工具。
 * 所有控件 id 不变；旧深链 #g-enh/#g-fl/#g-mut 有别名映射。 */
const fs = require('fs');
const CUR_VER = JSON.parse(require('fs').readFileSync(require('path').join(__dirname, '..', 'manifest.json'), 'utf8')).version; // 当前版本动态读 manifest，升版不改测试
const path = require('path');
const ROOT = path.join(__dirname, '..');
const R = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8').replace(/\r\n/g, '\n');
let pass = 0, fail = 0;
function t(name, fn) { try { fn(); console.log('  ✓ ' + name); pass++; } catch (e) { console.log('  ✗ ' + name + ' → ' + e.message); fail++; } }
function ok(c, m) { if (!c) throw new Error(m || 'assert'); }

console.log('v1.9.119 设置页信息架构重组');

const mf = JSON.parse(R('manifest.json'));
t('manifest 版本 1.9.119', () => ok(mf.version === CUR_VER, mf.version));
t('popup 版本', () => ok(R('src/popup.js').includes("'v" + CUR_VER + "'")));
t('README 版本', () => ok(R('README.md').includes('**当前版本 v' + CUR_VER + '**')));
t('STORE 商店包名', () => ok(R('STORE.md').includes('x-helper-store-v' + CUR_VER + '.zip')));
t('STORE 本地包名', () => ok(R('STORE.md').includes('x-helper-store-v' + CUR_VER + '.zip')));
t('CHANGELOG v1.9.119 在 v1.9.118 之前', () => { const c = R('CHANGELOG.md'); ok(c.indexOf('## v' + CUR_VER) >= 0 && c.indexOf('## v1.9.119') < c.indexOf('## v1.9.118')); });

const html = R('src/options.html');
const js = R('src/options.js');
function groupSeg(gid) {
  const i = html.indexOf('id="' + gid + '"');
  ok(i >= 0, '缺分组 ' + gid);
  const j = html.indexOf('<div class="group"', i + 10);
  return html.slice(i, j > i ? j : html.length);
}
const NAV = ['g-tl', 'g-rank', 'g-rel', 'g-art', 'g-bk', 'g-arc', 'g-ai', 'g-reply', 'g-tr', 'g-data', 'g-sync', 'g-earn', 'g-license', 'g-about']; // v1.9.129 新增注册许可组；v1.9.155 新增评论巡检组
t('侧栏 14 组（v1.9.155 新增评论巡检）且顺序正确', () => {
  const nav = html.slice(html.indexOf('<nav id="nav">'), html.indexOf('</nav>'));
  const ids = [...nav.matchAll(/href="#(g-[a-z]+)"/g)].map((m) => m[1]);
  ok(JSON.stringify(ids) === JSON.stringify(NAV), '实际 ' + ids.join(','));
});
t('旧组 g-enh/g-fl/g-mut 已消失', () => ['g-enh', 'g-fl', 'g-mut'].forEach((g) => ok(!html.includes('id="' + g + '"'), '仍有 ' + g)));
t('GROUP_NAMES 与新侧栏一致', () => {
  const m = js.match(/const GROUP_NAMES = \[([^\]]+)\]/);
  const names = m[1].split(',').map((x) => x.trim().replace(/'/g, ''));
  ok(JSON.stringify(names) === JSON.stringify(['时间线', '排行榜', '关系梳理', '发帖工具', '媒体下载', '推文归档', 'AI 助手', '评论巡检', '推文翻译', '数据管理', '其他设置', '创作者收益', '注册许可', '关于']), names.join(','));
});
t('时间线组含 7 张时间线卡', () => {
  const g = groupSeg('g-tl');
  ['showBadge', 'showHeat', 'onlyUnfollowed', 'rfOn', 'cfOn', 'hideAds', 'showNotes'].forEach((id) => ok(g.includes('id="' + id + '"'), 'g-tl 缺 ' + id));
});
t('排行榜组含三榜且已改名', () => {
  const g = groupSeg('g-rank');
  ['panelEnabled', 'showRank', 'xRankEnabled'].forEach((id) => ok(g.includes('id="' + id + '"'), 'g-rank 缺 ' + id));
  ['今日活跃面板', '本页热门榜', 'X 全站榜单'].forEach((n) => ok(g.includes('<b>' + n + '</b>'), 'g-rank 缺标题 ' + n));
});
t('关系梳理组只剩梳理两卡，互关标记+账号情报在时间线组（v1.9.139）', () => {
  const g = groupSeg('g-rel');
  ['mutualTracker', 'mutScan'].forEach((id) => ok(g.includes('id="' + id + '"'), 'g-rel 缺 ' + id));
  ok(g.includes('<b>关系梳理：检测与结果</b>'), '前缀标题缺失');
  const tl = groupSeg('g-tl');
  ['relEnabled', 'flEnabled', 'flCustomDomains'].forEach((id) => ok(tl.includes('id="' + id + '"'), 'g-tl 缺 ' + id));
  ok(tl.includes('<b>账号情报</b>'), '账号情报卡应在时间线组');
});
t('发帖工具组含文章导入+发帖小工具', () => {
  const g = groupSeg('g-art');
  ok(g.includes('id="artEnabled"') && g.includes('id="undoBtn"'), 'g-art 缺控件');
  ok(g.includes('<b>发帖小工具</b>'), '附加功能应已改名');
});
t('媒体地址收集已移入媒体下载且在最前', () => {
  const g = groupSeg('g-bk');
  ok(g.includes('id="collectMedia"'), 'g-bk 缺 collectMedia');
  ok(g.indexOf('id="collectMedia"') < g.indexOf('id="bkBtn"'), '收集卡应排在入口卡之前');
  ok(!groupSeg('g-tl').includes('id="collectMedia"'), '时间线组不应再有 collectMedia');
});
t('全页控件 id 无重复', () => {
  const ids = [...html.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]);
  const dup = ids.filter((x, i) => ids.indexOf(x) !== i);
  ok(dup.length === 0, '重复 id: ' + dup.join(','));
});
t('旧深链别名映射存在', () => ok(js.includes("HASH_ALIAS") && js.includes("'g-mut': 'g-rel'") && js.includes("'g-enh': 'g-tl'")));
t('弹窗关系手帐入口改指 #g-rel', () => ok(R('src/popup.js').includes("options.html#g-rel") || R('src/popup.js').includes("'#g-rel'")));

console.log('\n结果: ' + pass + ' 通过, ' + fail + ' 失败');
process.exit(fail ? 1 : 0);
