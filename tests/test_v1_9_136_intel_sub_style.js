/* v1.9.136 时间线情报卡子节区分样式回归测试
 * 「作者动态」「流速热度」两节各包一层 .intel-sub 浅色背景块
 * （背景/边框/圆角/内边距，深色模式加深）；开关 id 与行为不变。
 */
'use strict';
const fs = require('fs');
const CUR_VER = JSON.parse(require('fs').readFileSync(require('path').join(__dirname, '..', 'manifest.json'), 'utf8')).version; // 当前版本动态读 manifest，升版不改测试
const path = require('path');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8').replace(/\r\n/g, '\n');
let pass = 0, fail = 0;
function ok(cond, name) {
  if (cond) { pass++; } else { fail++; console.log('FAIL: ' + name); }
}

const manifest = JSON.parse(read('manifest.json'));
const options = read('src/options.html');
const css = read('src/options.css');

ok(manifest.version === CUR_VER, 'manifest 版本 1.9.136');
ok(read('README.md').includes('v' + CUR_VER), 'README 版本');
ok(read('STORE.md').includes('x-helper-store-v' + CUR_VER + '.zip'), 'STORE 包名');
ok(read('src/popup.js').includes("'v" + CUR_VER + "'"), 'popup 更新说明');
ok(read('CHANGELOG.md').includes('## v' + CUR_VER), 'CHANGELOG 条目');

// 两节各一个背景块，标题与说明都在块内
const subs = options.split('<section class="intel-sub">').slice(1)
  .map((s) => s.slice(0, s.indexOf('</section>')));
ok(subs.length === 2, 'intel-sub 背景块共 2 个');
ok(subs[0].includes('<b>作者动态</b>') && subs[0].includes('作者名旁的小标签'), '作者动态标题+说明在块内');
ok(subs[0].includes('id="showBadge"') && subs[0].includes('id="badgePreview"'), '作者动态开关/预览在块内');
ok(!subs[0].includes('<b>流速热度</b>'), '作者动态块不串流速热度');
ok(subs[1].includes('<b>流速热度</b>') && subs[1].includes('每小时浏览量'), '流速热度标题+说明在块内');
ok(subs[1].includes('id="showHeat"') && !subs[1].includes('id="badgeStyle"'), '流速热度开关在块内、badgeStyle 死控件已删（round6）');
// 两块都在情报卡内、顺序正确
const card = options.slice(options.indexOf('<b>时间线情报卡</b>'), options.indexOf('<b>互关标记</b>'));
ok((card.match(/class="intel-sub"/g) || []).length === 2, '两块同在情报卡内');
ok(options.indexOf('<b>作者动态</b>') < options.indexOf('<b>流速热度</b>'), '两节顺序不变');

// 原有开关 id 齐全（行为不变）
for (const id of ['showBadge', 'badgeShowYesterday', 'badgeShowReply', 'badgeShowRt',
                  'badgeShowFans', 'showHeat', 'heatRise', 'heatHot', 'badgePreview']) {
  ok(options.includes('id="' + id + '"'), '开关保留 ' + id);
}

// 样式：浅色背景 + 边框 + 圆角 + 内边距 + 深色适配
const block = (css.match(/\.intel-sub \{([^}]*)\}/) || [])[1] || '';
ok(/background:\s*rgba\(29,155,240,/.test(block), 'intel-sub 浅色背景');
ok(/border:\s*1px solid rgba\(29,155,240,/.test(block), 'intel-sub 边框');
ok(/border-radius:\s*12px/.test(block), 'intel-sub 圆角');
ok(/padding:\s*2px 14px 14px/.test(block), 'intel-sub 内边距');
ok(css.includes('@media (prefers-color-scheme: dark)') &&
   /prefers-color-scheme: dark\) \{\s*\.intel-sub \{ background: rgba\(29,155,240,\.12\)/.test(css),
   'intel-sub 深色模式适配');
ok(css.includes('.intel-sub > .row:first-child .lab b'), '子节标题强调样式');

console.log(`test_v1_9_136_intel_sub_style: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
