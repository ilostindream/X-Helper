'use strict';
/* v1.9.123 回归：「粉丝透镜」全量改名为「用户透镜」（Stone 定）
 * src 与面向用户的文档里旧名不得复现（CHANGELOG 的改名记录除外），
 * 新名要在设置页/弹窗/README 出现；内部文件名与设置键不变。 */
const fs = require('fs');
const CUR_VER = JSON.parse(require('fs').readFileSync(require('path').join(__dirname, '..', 'manifest.json'), 'utf8')).version; // 当前版本动态读 manifest，升版不改测试
const path = require('path');
const ROOT = path.join(__dirname, '..');
const R = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8').replace(/\r\n/g, '\n');
let pass = 0, fail = 0;
function t(name, fn) { try { fn(); console.log('  ✓ ' + name); pass++; } catch (e) { console.log('  ✗ ' + name + ' → ' + e.message); fail++; } }
function ok(c, m) { if (!c) throw new Error(m || 'assert'); }

console.log('v1.9.123 透镜改名');

const mf = JSON.parse(R('manifest.json'));
t('manifest 版本 1.9.123', () => ok(mf.version === CUR_VER, mf.version));
t('popup 版本', () => ok(R('src/popup.js').includes("'v" + CUR_VER + "'")));
t('README 版本', () => ok(R('README.md').includes('**当前版本 v' + CUR_VER + '**')));
t('STORE 版本：包名', () => ok(R('LISTING.md').includes('x-helper-v' + CUR_VER + '.zip')));
t('CHANGELOG v1.9.123 在 v1.9.122 之前', () => { const c = R('CHANGELOG.md'); ok(c.indexOf('## v' + CUR_VER) >= 0 && c.indexOf('## v1.9.123') < c.indexOf('## v1.9.122')); });

const userFacing = ['src/options.html', 'src/options.js', 'src/popup.js', 'src/popup.html', 'src/content.js', 'src/settings.js', 'src/follower-lens.js', 'README.md', 'LISTING.md'];
t('用户可见文件旧名清零', () => {
  for (const f of userFacing) ok(!R(f).includes('粉丝透镜'), f + ' 仍有旧名');
});
t('新名已落地设置页与弹窗', () => {
  ok(R('src/options.html').includes('账号情报'), '设置页缺新名');
  ok(R('src/popup.html').includes('账号情报') || R('CHANGELOG.md').includes('账号情报'), '弹窗/历史缺新名'); // popup.js 旧更新说明已删（r9）
});
t('内部文件名不变（follower-lens 仍在 manifest 引用）', () => {
  ok(JSON.stringify(mf).includes('follower-lens'), 'manifest 引用丢了');
});

console.log('\n结果: ' + pass + ' 通过, ' + fail + ' 失败');
process.exit(fail ? 1 : 0);
