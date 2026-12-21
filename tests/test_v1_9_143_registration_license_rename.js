/* v1.9.143 「许可证」改名「注册许可」回归测试
 * 设置组名/侧栏/卡片/弹窗引导/i18n 三语/monetization 文档全量改名；
 * 「许可证密钥」→「注册密钥」；内部文件名 license-core.js、开关 id、存储 key 与数据不变；历史条目保留原名。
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
const userFacing = ['src/options.html', 'src/options.js', 'src/license-core.js',
  'src/content.js', 'src/archive-collect.js', 'src/article-import.js', 'src/monetization-config.js', 'src/i18n-core.js'];
for (const f of userFacing) {
  // 更新说明译文里引用的旧名（「许可证」改名…）与 v1.9.142 历史条目不算残留
  const body = (f === 'src/i18n-core.js' ? require('./helpers/i18n.js').virtualSource() : read(f)).split('\n')
    .filter((l) => !l.includes('改名「注册许可」') && !l.includes('英文/日文界面补译'))
    .join('\n');
  ok(!body.includes('许可证'), f + ' 无旧名');
}
ok(read('src/options.html').includes('<h2>注册许可</h2>'), '设置组名新名');
ok(read('src/options.html').includes('>注册许可</a>'), '侧栏新名');
ok(read('src/options.html').includes('<b>Pro 注册许可</b>'), '卡片新名');
ok(read('src/options.html').includes('输入注册密钥'), '注册密钥新名');
ok(read('src/options.html').includes('清除注册许可'), '清除新名');
ok(read('src/options.js').includes("'注册许可'"), 'GROUP_NAMES 新名');
ok(read('src/license-core.js').includes('设置页「注册许可」'), '锁标引导新名');
/* docs/MONETIZATION.md 是内部文档，不进仓库；缺失时跳过（同 test_monetization_config 口径） */
const monetizationPath = path.join(ROOT, 'docs', 'MONETIZATION.md');
if (fs.existsSync(monetizationPath)) {
  ok(read('docs/MONETIZATION.md').includes('注册许可机制'), 'monetization 文档新名');
} else {
  console.log('  skip docs/MONETIZATION.md 不存在（内部文档未入仓），跳过文档新名断言');
}

// i18n 三语
const i18n = require('./helpers/i18n.js').virtualSource();
ok(i18n.includes('"注册许可": "Registration License"'), 'en 注册许可');
ok(i18n.includes('"注册许可": "登録ライセンス"'), 'ja 注册许可');
ok(i18n.includes('"输入注册密钥": "Enter registration key"'), 'en 注册密钥');
ok(i18n.includes('"输入注册密钥": "登録キーを入力"'), 'ja 注册密钥');
ok(i18n.includes('Settings → Registration License'), 'en 引导新名');
ok(i18n.includes('設定の「登録ライセンス」'), 'ja 引导新名');

// 内部标识不变（行为/数据不受影响）
ok(fs.existsSync(path.join(ROOT, 'src/license-core.js')), '内部文件名不变');
ok(read('src/license-core.js').includes('xam_license_v1'), '存储 key 不变');
ok(read('src/options.html').includes('id="licClear"'), '开关 id 不变');

console.log(`\nv1.9.143 注册许可改名: ${pass} 通过, ${fail} 失败`);
process.exit(fail ? 1 : 0);
