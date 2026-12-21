/* v1.9.138 「关系手帐」改名「关系梳理」回归测试
 * 设置页/弹窗/i18n 三语/README/STORE/monetization 功能名全量改名；
 * 内部功能 id mutual-ledger、开关 id 与数据不变；历史条目保留原名。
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

const manifest = JSON.parse(read('manifest.json'));
ok(manifest.version === CUR_VER, 'manifest 版本');
ok(read('README.md').includes('v' + CUR_VER), 'README 版本');
ok(read('STORE.md').includes('x-helper-store-v' + CUR_VER + '.zip'), 'STORE 包名');
ok(read('src/popup.js').includes("'v" + CUR_VER + "'"), 'popup 更新说明');
ok(read('CHANGELOG.md').includes('## v' + CUR_VER), 'CHANGELOG 条目');

// 用户可见面旧名清除、新名就位（历史条目不在此列）
const userFacing = ['src/options.html', 'src/options.js', 'src/popup.html', 'src/mutual.js',
  'src/settings.js', 'src/monetization-config.js', 'src/i18n-core.js', 'STORE.md'];
for (const f of userFacing) {
  const body = f === 'src/i18n-core.js' ? require('./helpers/i18n.js').virtualSource() : read(f);
  ok(!body.includes('关系手帐') && !body.includes('关系手账'), f + ' 无旧名');
  ok(body.includes('关系梳理'), f + ' 有新名');
}
ok(read('src/options.html').includes('<b>关系梳理：启用开关</b>'), '设置页启用卡新名');
ok(read('src/options.html').includes('<b>关系梳理：检测与结果</b>'), '设置页检测卡新名');
ok(read('src/options.html').includes('启用关系梳理'), '总开关新名');
ok(read('src/popup.html').includes('<b>关系梳理</b>'), '弹窗新名');
ok(read('src/monetization-config.js').includes("name: '关系梳理 · 检测与结果'"), 'monetization 功能名');
ok(read('README.md').includes('## 关系梳理（'), 'README 章节新名');

// i18n 三语
const i18n = require('./helpers/i18n.js').virtualSource();
ok(i18n.includes('"关系梳理": "Relationship Cleanup"'), 'en 关系梳理');
ok(i18n.includes('"启用关系梳理": "Enable Relationship Cleanup"'), 'en 启用关系梳理');
ok(i18n.includes('"关系梳理": "関係整理"'), 'ja 关系梳理');
ok(i18n.includes('"启用关系梳理": "関係整理を有効化"'), 'ja 启用关系梳理');
ok(!i18n.includes('Relationship ledger') && !i18n.includes('Relationship Ledger') && !i18n.includes('関係手帳'), 'i18n 无旧译名');

// 内部标识不变（行为/数据不受影响）
ok(read('src/monetization-config.js').includes("id: 'mutual-ledger'"), '功能 id 不变');
ok(read('src/settings.js').includes('mutualTracker'), '开关 id 不变');
ok(read('src/background.js').includes("'xam_mutual_v1'"), '数据 key 不变');

console.log(`\nv1.9.138 关系梳理改名: ${pass} 通过, ${fail} 失败`);
process.exit(fail ? 1 : 0);
