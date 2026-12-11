'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8').replace(/\r\n/g, '\n');
let pass = 0, fail = 0;
function ok(c, n) { if (c) pass++; else { fail++; console.log('FAIL: ' + n); } }
// 用户可见面旧名 0 残留（历史 CHANGELOG/popup 更新日志条目除外）
const OLD = ['时间线徽章', '流速勋章', '用户透镜', '关系手帐', '关系手账', '媒体备份', '许可证'];
const SURFACES = ['src/options.html', 'src/popup.html', 'manifest.json', 'README.md', 'STORE.md', 'docs/privacy.html', 'src/monetization-config.js'];
for (const f of SURFACES) {
  const t = read(f);
  for (const o of OLD) ok(!t.includes(o), f + ' 无旧名 ' + o);
}
// 新名存在
ok(read('src/options.html').includes('时间线情报卡'), '情报卡');
ok(read('src/options.html').includes('账号情报'), '账号情报');
ok(read('src/options.html').includes('关系梳理'), '关系梳理');
ok(read('src/options.html').includes('媒体下载'), '媒体下载');
ok(read('src/options.html').includes('注册许可'), '注册许可');
console.log(pass + ' pass, ' + fail + ' fail');
process.exit(fail ? 1 : 0);
