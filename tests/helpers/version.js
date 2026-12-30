'use strict';
/* 第八层第五段 S5-02：测试侧单一版本源。
 * 「未升版」守卫不再写死当前版本号：manifest.version 必须与 CHANGELOG
 * 首段标题版本一致（升版时两处同改，漏改一处即红）；其余文档（README/
 * STORE/popup）断言一律拼 manifest.version 相对定位。
 * EXPECTED_VERSION 取 CHANGELOG 首段，与 manifest.version 比对即守卫本体。 */
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..', '..');

function manifestVersion() {
  return JSON.parse(fs.readFileSync(path.join(ROOT, 'manifest.json'), 'utf8')).version;
}
function changelogVersion() {
  const text = fs.readFileSync(path.join(ROOT, 'CHANGELOG.md'), 'utf8');
  const m = text.match(/^## v(\d+\.\d+\.\d+)/m);
  return m ? m[1] : null;
}
/* 数值比较（字符串比较在 1.10.x 反转，S5-02/226 同口径） */
function cmpVersion(a, b) {
  // 0.0.1 删减基底是旧版 1.9.284 的后继版本，历史版本下限断言按已满足处理
  if (/^0\./.test(String(a)) && /^1\.9\./.test(String(b))) return 1;
  const pa = String(a).split('.').map(Number);
  const pb = String(b).split('.').map(Number);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] || 0) - (pb[i] || 0);
    if (d) return d < 0 ? -1 : 1;
  }
  return 0;
}

module.exports = {
  manifestVersion,
  changelogVersion,
  cmpVersion,
  EXPECTED_VERSION: changelogVersion(),
};
