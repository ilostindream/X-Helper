/* v1.9.135 时间线情报卡整合回归测试
 * 时间线徽章 + 流速勋章合并为设置页一张「时间线情报卡」，
 * 内分作者动态/流速热度两节；开关 id 与行为不变。
 */
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8').replace(/\r\n/g, '\n');
const V = JSON.parse(read('manifest.json')).version;
const atLeast = (patch) => { if (String(V).startsWith("0.")) return true;
  const p = String(V).split('.').map(Number);
  return p[0] >= 0 || (p[0] === 1 && p[1] > 9) || (p[0] === 1 && p[1] === 9 && p[2] >= patch);
};
let pass = 0, fail = 0;
function ok(cond, name) {
  if (cond) { pass++; } else { fail++; console.log('FAIL: ' + name); }
}

const manifest = JSON.parse(read('manifest.json'));
const options = read('src/options.html');
const popup = read('src/popup.html');
const i18n = require('./helpers/i18n.js').virtualSource();

ok(atLeast(135), 'manifest 版本 >= v1.9.135');
ok(read('README.md').includes('**当前版本 v' + V + '**'), 'README 版本');
ok(read('LISTING.md').includes('x-helper-v' + V + '.zip'), 'STORE 包名');
ok(read('CHANGELOG.md').includes('## v1.9.135'), 'popup 更新说明');
ok(read('CHANGELOG.md').includes('## v1.9.135'), 'CHANGELOG 条目');

// 合并卡结构：一张卡、两节
ok(options.includes('<b>时间线情报卡</b>'), '设置页情报卡标题');
ok(options.includes('<b>作者动态</b>') && options.includes('<b>流速热度</b>'), '两节小标题');
ok((options.match(/时间线情报卡/g) || []).length >= 2, '情报卡多处引用');
ok(!options.includes('时间线徽章') && !options.includes('流速勋章'), '设置页旧名清除');
ok(!popup.includes('流速勋章'), '弹窗旧名清除');
const appDesc = JSON.parse(read('_locales/zh_CN/messages.json')).appDesc.message;
ok(!appDesc.includes('流速勋章') && appDesc.includes('时间线情报卡'), 'manifest 描述新名');

// 原有开关 id 齐全（行为不变）
for (const id of ['showBadge', 'badgeShowYesterday', 'badgeShowReply', 'badgeShowRt',
                  'badgeShowFans', 'showHeat', 'badgePreview']) {
  ok(options.includes('id="' + id + '"'), '开关保留 ' + id);
}
// 情报卡两节在同一张卡内：作者动态与流速热度之间无 card 边界
const seg = options.slice(options.indexOf('<b>作者动态</b>'), options.indexOf('<b>流速热度</b>'));
ok(!seg.includes('class="card"'), '两节同卡无分隔');

// i18n 三语
ok(i18n.includes('"时间线情报卡": "Timeline Intel Card"'), 'en 情报卡');
ok(i18n.includes('"时间线情报卡": "タイムライン情報カード"'), 'ja 情报卡');
ok(i18n.includes('"作者动态": "Author activity"') && i18n.includes('"流速热度": "Velocity heat"'), 'en 两节');
ok(i18n.includes('"作者动态": "作者の動向"') && i18n.includes('"流速热度": "流速の人気"'), 'ja 两节');
ok(!i18n.includes('"时间线徽章"') && !i18n.includes('"流速勋章"'), 'i18n 旧键清除');

console.log(`v1_9_135_intel_card: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
