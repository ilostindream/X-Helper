'use strict';
/* loading-dance 完整去除锁定（Stone 2026-12-22 精简五项之一，参照 XBTI/年度报告先例）：
 * 目录/资产/manifest 注入与 WAR 全删，文档现行描述同步删；该模块无存储键、
 * 无设置开关、无 i18n 词条（原版即无），故无 DEAD 清理项。 */
const fs = require('fs'), path = require('path'), assert = require('assert');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };

ok(!fs.existsSync(path.join(ROOT, 'src/modules/loading-dance')), 'loading-dance 目录已删');
const manifest = JSON.parse(read('manifest.json'));
const all = manifest.content_scripts.flatMap((cs) => [...(cs.js || []), ...(cs.css || [])]);
ok(!all.some((p) => p.includes('loading-dance')), 'manifest 注入无 loading-dance');
const war = manifest.web_accessible_resources.flatMap((w) => w.resources || []);
ok(!war.some((p) => p.includes('loading-dance') || p.includes('partners')), 'WAR 无 partners.webp');
for (const f of ['README.md', 'LISTING.md', 'docs/privacy.html']) {
  ok(!read(f).includes('loading-dance'), f + ' 无 loading-dance 现行描述');
}
console.log('loading-dance removal ok', n, 'assertions');
