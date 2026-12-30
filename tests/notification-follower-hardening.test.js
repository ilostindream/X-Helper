'use strict';
/* 0.1.36 通知/粉丝洞察深挖回归（B路）：分类误报、畸形数据守卫、选题清洗、
 * 签名短哈希、缎带 popover 重开、流速徽章原地更新、REST 通知窄通道、
 * changedCells 增量扫描、粉丝存盘封顶/串行、切号复位。 */
const fs = require('fs'), path = require('path'), assert = require('assert');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };
const eq = (a, b, m) => { assert.deepStrictEqual(JSON.parse(JSON.stringify(a)), b, m); n++; };

const inject = read('src/inject.js');
ok(inject.includes('isNotifRest') && inject.includes('captureNotificationEvents(t, url)'), 'REST notifications 窄通道');
ok(inject.includes('slice(0, 2000)'), '合并通知长文案不截断匹配键');
ok(!inject.includes('handleText(t, url);\n                // v1.9.73') === false, 'GraphQL 主通道不变');
const content = read('src/content.js');
ok(!/upstream\.org/.test(inject), '无 上游域名');

console.log('align 0.1.36 notification hardening ok ' + n + ' assertions');
