/* v1.9.186 回归：固定扩展 ID（manifest key）+ 配置迁移 + 三语更新说明 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
let pass = 0, fail = 0;
const t = (name, fn) => { try { fn(); pass++; console.log('  ✓ ' + name); } catch (e) { fail++; console.log('  ✗ ' + name + ' — ' + e.message); } };

const mf = JSON.parse(read('manifest.json'));
const EXPECT_ID = 'aiedklibigkgfochfbjeoiphnanemfhg';

t('版本不低于 1.9.186', () => {
  const [a, b, c] = String(mf.version).split('.').map(Number);
  assert.ok(a > 1 || (a === 1 && (b > 9 || (b === 9 && c >= 186))), '实际 ' + mf.version);
});

t('manifest 含固定 key 字段', () => {
  assert.ok(mf.key && typeof mf.key === 'string', 'key 必须是字符串');
  assert.ok(mf.key.length > 100, 'key 应是完整 RSA 公钥 base64');
});

t('key 可推导出固定扩展 ID（Chrome 规则）', () => {
  const der = Buffer.from(mf.key, 'base64');
  const hex = crypto.createHash('sha256').update(der).digest('hex').slice(0, 32);
  const id = [...hex].map(c => String.fromCharCode('a'.charCodeAt(0) + parseInt(c, 16))).join('');
  assert.strictEqual(id, EXPECT_ID, 'key 推导 ID 应等于固定 ID');
});

t('私钥文件存在且不在运行时目录', () => {
  assert.ok(fs.existsSync(path.join(ROOT, 'keys', 'extension.pem')), '私钥应保存在 keys/');
  assert.ok(!fs.existsSync(path.join(ROOT, 'src', 'extension.pem')), '私钥不得进 src/');
});

t('CHANGELOG 含 v1.9.186 条目与固定 ID 说明', () => {
  const c = read('CHANGELOG.md');
  assert.ok(c.includes('## v1.9.186'), 'CHANGELOG 有 186 条目');
  assert.ok(c.includes(EXPECT_ID), '写明固定 ID 值');
  assert.ok(c.includes('迁移'), '写明配置迁移');
});

t('popup 更新说明含 v1.9.186', () => {
  const p = read('src/popup.js');
  assert.ok(p.includes("'v1.9.186'"), 'popup CHANGELOG 有 186');
  assert.ok(p.includes('固定扩展 ID'), '含固定 ID 文案');
});

t('三语更新说明齐全（中/英/日）', () => {
  const zh = '· 固定扩展 ID：以后换加载目录也不会丢配置，旧配置已自动迁移';
  const i = read('src/i18n-core.js');
  assert.ok(i.includes('"' + zh + '"'), '中文键存在');
  assert.ok(i.includes('Fixed extension ID'), '英文译文存在');
  assert.ok(i.includes('拡張機能IDを固定'), '日文译文存在');
});

t('README/STORE 版本号已同步 1.9.186', () => {
  assert.ok(read('README.md').includes('v' + mf.version), 'README 版本');
  assert.ok(read('STORE.md').includes('x-helper-store-v' + mf.version + '.zip'), 'STORE 版本');
});

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
