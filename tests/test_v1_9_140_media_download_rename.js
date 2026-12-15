/* Creem 审核改名：媒体下载→媒体备份（中性名称，功能保留）回归测试
 * 设置组名/卡片/弹窗/i18n 三语/README/STORE/monetization 功能名全量改名；
 * 内部文件名 backup.js、功能 id single-media-backup、开关 id 与数据不变；历史条目保留原名。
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
const userFacing = ['src/options.html', 'src/options.js', 'src/backup.js',
  'src/settings.js', 'src/monetization-config.js', 'src/i18n-core.js', 'STORE.md', 'docs/privacy.html'];
for (const f of userFacing) {
  // 更新说明译文里引用的旧名（「媒体备份」改名…）属历史条目，不算残留
  const body = read(f).split('\n').filter((l) => !l.includes('改名「媒体备份」')).join('\n');
  ok(!body.includes('媒体下载') && !read(f).includes('媒体批量下载'), f + ' 无旧名');
  ok(read(f).includes('媒体备份'), f + ' 有新名');
}
ok(read('src/options.html').includes('<h2>媒体备份</h2>'), '设置组名新名');
ok(read('src/options.html').includes('>媒体备份</a>'), '侧栏新名');
ok(read('src/options.js').includes("'媒体备份'"), 'GROUP_NAMES 新名');
const zhMsgs = JSON.parse(read('_locales/zh_CN/messages.json'));
ok(zhMsgs.actionTitle.message.includes('媒体备份'), 'manifest 标题新名');
ok(zhMsgs.appDesc.message.includes('媒体批量备份'), 'manifest 描述新名');
ok(read('src/monetization-config.js').includes("name: '单推媒体备份'"), 'monetization 功能名');
ok(read('src/backup.js').includes('媒体批量备份'), '批量面板新名');

// i18n 三语
const i18n = read('src/i18n-core.js');
ok(i18n.includes('"媒体备份": "Media Backup"'), 'en 媒体备份');
ok(i18n.includes('"媒体备份": "メディアバックアップ"'), 'ja 媒体备份');
const i18nBody = i18n.split('\n').filter((l) => !l.includes('改名「媒体备份」')).join('\n');
ok(!i18nBody.includes('Media Download') && !i18nBody.includes('media download') && !i18nBody.includes('メディアダウンロード'), 'i18n 无旧译名');
// 顺修错位：全不选与组说明译文各自归位
ok(i18n.includes('"全不选": "Select none"'), 'en 全不选归位');
ok(i18n.includes('"全不选": "すべて解除"'), 'ja 全不选归位');
ok(i18n.includes('Full-featured media backup'), 'en 组说明归位');

// 内部标识不变（行为/数据不受影响）
ok(read('src/monetization-config.js').includes("id: 'single-media-backup'"), '功能 id 不变');
ok(read('src/settings.js').includes('bkBtn'), '开关 id 不变');
ok(fs.existsSync(path.join(ROOT, 'src/backup.js')), '内部文件名不变');

console.log(`\nv1.9.140 媒体备份改名: ${pass} 通过, ${fail} 失败`);
process.exit(fail ? 1 : 0);
