'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8').replace(/\r\n/g, '\n');
let pass = 0, fail = 0;
function ok(c, n) { if (c) pass++; else { fail++; console.log('FAIL: ' + n); } }
// 用户可见面旧名 0 残留（历史 CHANGELOG/popup 更新日志条目除外）
const OLD = ['时间线徽章', '流速勋章', '用户透镜', '关系手帐', '关系手账', '媒体下载', '许可证'];
const SURFACES = ['src/options.html', 'src/popup.html', 'manifest.json', 'README.md', 'STORE.md', 'docs/privacy.html', 'src/monetization-config.js'];
for (const f of SURFACES) {
  const t = read(f);
  for (const o of OLD) ok(!t.includes(o), f + ' 无旧名 ' + o);
}
// 设置页「下载」→「备份」口径（gapfill55）：功能文案旧名在设置页相关面 0 残留。
// 事实性例外不入清单：浏览器下载目录（真实落点）、下载语言包、多文件下载浏览器提示。
const SETTINGS_OLD = ['下载勾选项', '下载行为', '下载历史', '并发下载数', '下载间隔',
  '视频同时下载缩略图', '跳过历史已下载', '下载这条推文的媒体', '开始搜索并下载', '下载子文件夹'];
for (const f of ['src/options.html', 'src/options.js', 'src/backup.js', 'src/settings.js']) {
  const t = read(f);
  for (const o of SETTINGS_OLD) ok(!t.includes(o), f + ' 无设置页旧名 ' + o);
}
ok(read('src/options.html').includes('备份勾选项') && read('src/options.html').includes('备份历史'), '设置页备份新名');
// 新名存在
ok(read('src/options.html').includes('时间线情报卡'), '情报卡');
ok(read('src/options.html').includes('账号情报'), '账号情报');
ok(read('src/options.html').includes('关系梳理'), '关系梳理');
ok(read('src/options.html').includes('媒体备份'), '媒体备份');
ok(read('src/options.html').includes('注册许可'), '注册许可');
console.log(pass + ' pass, ' + fail + ' fail');
process.exit(fail ? 1 : 0);
