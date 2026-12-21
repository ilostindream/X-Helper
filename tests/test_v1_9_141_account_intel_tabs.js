/* v1.9.141 账号情报五卡整合为一张大卡（小选项卡）回归测试
 * 五节：基本显示/悬停卡与淡化/布局与数量/标签开关/内容方向词典，
 * 点标签切换、默认第一个；开关 id 不变；Pro 标记在节标题；i18n 三语。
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
const tl = html.slice(html.indexOf('id="g-tl"'), html.indexOf('id="g-rank"'));

// 一张大卡：旧五卡标题清零，时间线组卡数 = 情报卡/互关标记/账号情报/只看未关注/流速过滤/内容屏蔽等
ok(!html.includes('账号情报：'), '旧五卡标题清零');
ok(tl.includes('<b>账号情报</b>'), '账号情报大卡标题');
ok((tl.match(/<b>账号情报<\/b>/g) || []).length === 1, '账号情报大卡只有一张');

// 小选项卡：五个标签，默认第一个 on
const tabs = [...tl.matchAll(/class="intel-tab( on)?"[^>]*data-intel-tab="(\w+)"[^>]*>([^<]+)</g)];
ok(tabs.length === 5, '五个小选项卡');
ok(tabs.map((m) => m[2]).join(',') === 'basic,hover,layout,tags,dict', '标签顺序');
ok(tabs.map((m) => m[3]).join('/') === '基本显示/悬停卡与淡化/布局与数量/标签开关/内容方向词典', '标签文案');
ok(tabs[0][1] === ' on' && tabs.slice(1).every((m) => !m[1]), '默认选中第一个');
ok(tl.includes('role="tablist"'), 'tablist 角色');

// 五节面板：intel-sub 背景块，默认只显示第一节，Pro 标记在节标题
const panels = [...tl.matchAll(/<section class="intel-sub" role="tabpanel" data-intel-panel="(\w+)"( hidden)?>/g)];
ok(panels.length === 5, '五节面板');
ok(panels.map((m) => m[1]).join(',') === 'basic,hover,layout,tags,dict', '面板顺序与标签对应');
ok(!panels[0][2] && panels.slice(1).every((m) => m[2] === ' hidden'), '默认只显示第一节');
for (const t of ['<b>基本显示</b>', '<b>悬停卡与淡化（高级 🔒Pro）</b>', '<b>布局与数量</b>', '<b>标签开关</b>', '<b>内容方向词典 🔒Pro</b>']) {
  ok(tl.includes(t), '节标题: ' + t);
}

// 开关 id 不变（五节关键 id 各出现一次）
for (const id of ['flEnabled', 'flFollowerBadge', 'flTierColors', 'flShowRatio',
  'flHoverCard', 'flCard-followers', 'flCard-domain', 'flHistory', 'flDimLowQuality',
  'flLayout', 'flMaxTags', 'flTag-newAcct', 'flTag-oldAcct', 'flTag-domain', 'flCustomDomains']) {
  ok(html.split('id="' + id + '"').length === 2, 'id 唯一保留: ' + id);
}

// 切换逻辑与搜索联动
const js = read('src/options.js');
ok(js.includes("document.querySelectorAll('.intel-tab')"), '标签绑定');
ok(js.includes('pn.hidden = pn.dataset.intelPanel !== key'), '切换显隐');
ok(js.includes("pn.hidden = false; });"), '搜索时五节全展开');
ok(js.includes("document.querySelector('.intel-tab.on')"), '清空搜索恢复选项卡');

// 样式与 chips 一致
const css = read('src/options.css');
ok(css.includes('.intel-tabs') && css.includes('.intel-tab.on'), '选项卡样式');
ok(css.includes('border-radius: 999px; padding: 4px 12px'), '胶囊样式同 chips');

// i18n 三语：大卡标题/副标题/五节与标签
const i18n = require('./helpers/i18n.js').virtualSource();
for (const s of ['"账号情报": "Account Intel"', '"基本显示": "Basic display"',
  '"悬停卡与淡化": "Hover card & fading"', '"布局与数量": "Layout & counts"',
  '"标签开关": "Tag switches"', '"内容方向词典": "Content-direction dictionary"',
  '"账号情报": "アカウント情報"', '"基本显示": "基本表示"',
  '"悬停卡与淡化": "ホバーカードとフェード"', '"布局与数量": "レイアウトと数量"',
  '"标签开关": "タグのスイッチ"', '"内容方向词典": "コンテンツ方向の辞書"']) {
  ok(i18n.includes(s), 'i18n: ' + s);
}
ok(!i18n.includes('"账号情报：'), 'i18n 旧五卡键清零');

console.log('v1.9.141 账号情报小选项卡: ' + pass + ' pass, ' + fail + ' fail');
process.exit(fail ? 1 : 0);
