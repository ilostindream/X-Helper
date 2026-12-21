/* v1.9.139 设置页重组回归测试
 * 互关标记 + 账号情报五卡移入时间线组（时间线情报卡之后）；
 * 「关注关系」组只剩关系梳理两卡，组名改「关系梳理」；开关 id 不变。
 */
'use strict';
const fs = require('fs');
const path = require('path');
const CUR_VER = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'manifest.json'), 'utf8')).version;
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8').replace(/\r\n/g, '\n');
let pass = 0, fail = 0;
function ok(cond, name) {
  if (cond) { pass++; } else { fail++; console.log('FAIL: ' + name); }
}

ok(read('README.md').includes('v' + CUR_VER), 'README 版本');
ok(read('STORE.md').includes('x-helper-store-v' + CUR_VER + '.zip'), 'STORE 包名');
ok(read('src/popup.js').includes("'v" + CUR_VER + "'"), 'popup 更新说明');
ok(read('CHANGELOG.md').includes('## v' + CUR_VER), 'CHANGELOG 条目');

const html = read('src/options.html');
const tlStart = html.indexOf('id="g-tl"');
const rankStart = html.indexOf('id="g-rank"');
const relStart = html.indexOf('id="g-rel"');
const artStart = html.indexOf('id="g-art"');
const tl = html.slice(tlStart, rankStart);
const rel = html.slice(relStart, artStart);

// 时间线组：情报卡 → 互关标记 → 账号情报五卡 → 只看未关注
const order = ['时间线情报卡', '互关标记', '<b>账号情报</b>', '基本显示', '悬停卡与淡化',
  '布局与数量', '标签开关', '内容方向词典', '只看未关注'];
let last = -1, ordered = true;
for (const name of order) {
  const i = tl.indexOf(name);
  if (i < 0 || i < last) ordered = false;
  last = i;
}
ok(ordered, '时间线组卡片顺序：情报卡→互关标记→账号情报大卡五节→只看未关注');
ok(!rel.includes('账号情报') && !rel.includes('<b>互关标记</b>'), '关系梳理组无账号情报/互关标记卡');
ok(rel.includes('关系梳理：启用开关') && rel.includes('关系梳理：检测与结果'), '关系梳理组保留两卡');
ok((rel.match(/<div class="card[ "]/g) || []).length === 2, '关系梳理组恰好两张卡');

// 组名
ok(html.includes('<a href="#g-rel"><i>🔗</i>关系梳理</a>'), '侧栏组名关系梳理');
ok(rel.includes('<h2>关系梳理</h2>'), '组标题关系梳理');
ok(!html.includes('>关注关系</a>') && !html.includes('<h2>关注关系</h2>'), '无关注关系组名残留');
const js = read('src/options.js');
ok(js.includes("'排行榜', '关系梳理', '发帖工具'"), 'GROUP_NAMES 同步');
ok(js.includes("'g-fl': 'g-tl'"), '旧深链 g-fl 指向时间线组');
ok(!js.includes('「关注关系 · 关系梳理」'), '同步提示文案更新');

// 开关 id 不变（抽查搬移卡内关键 id 各出现一次）
for (const id of ['mutualTracker', 'mutScan', 'flCustomDomains']) {
  ok(html.split('id="' + id + '"').length === 2, 'id 唯一保留: ' + id);
}

// i18n 三语新组描述
const i18n = require('./helpers/i18n.js').virtualSource();
ok(i18n.includes('互关标记与账号情报看关系与账号质量'), 'zh 时间线组描述');
ok(i18n.includes('mutual markers and Account Intel show relationships'), 'en 时间线组描述');
ok(i18n.includes('相互マーカーとアカウント情報は関係とアカウントの質'), 'ja 时间线组描述');
ok(i18n.includes('"互关 / 未回关检测与批量取关：一次扫描立刻分类，全部在本页显示，结果只存本机。"'), 'zh 关系梳理组描述键');
ok(i18n.includes('results stored only on this device'), 'en 关系梳理组描述');
ok(i18n.includes('結果はこの端末にのみ保存されます'), 'ja 关系梳理组描述');

console.log(pass + '/' + (pass + fail) + ' passed');
process.exit(fail ? 1 : 0);
