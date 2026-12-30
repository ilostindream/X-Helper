'use strict';
/* 隐私/权限一致性：manifest.json 声明的每个权限都必须在 LISTING.md 有理由、
 * 在 docs/privacy.html 有对应披露；网站联动的出站端点必须两处都点名。
 * 2026-12-06 审计新增。初版即暴露真实缺口：privacy.html 未披露文章导入的
 * hkhelp/xarticle 抓取、未点名 twimg 与 8 个 AI 服务商域名，LISTING.md 的 AI
 * 域名只写组名未逐个列出——均已最小修正（见 git 历史）。 */
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const ROOT = path.join(__dirname, '..');
const R = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8').replace(/\r\n/g, '\n');
let pass = 0, fail = 0;
function t(name, fn) { try { fn(); console.log('  ✓ ' + name); pass++; } catch (e) { console.log('  ✗ ' + name + ' → ' + e.message); fail++; } }

const manifest = JSON.parse(R('manifest.json'));
const store = R('LISTING.md');
const privacy = R('docs/privacy.html');
const hostOf = (pattern) => pattern.replace(/^https?:\/\//, '').replace(/\/.*$/, '');

console.log('隐私/权限一致性');

t('API 权限在 LISTING.md 权限表逐条有理由', () => {
  (manifest.permissions || []).forEach((p) => assert.ok(store.includes('| `' + p + '`'), 'STORE 缺权限理由：' + p));
});

t('API 权限在 privacy.html 有对应披露', () => {
  const disclosure = {
    storage: 'chrome.storage.local',
    unlimitedStorage: '3000 个账号',
    downloads: '媒体备份 / 批量下载',
    alarms: '版本更新检查'
  };
  (manifest.permissions || []).forEach((p) => {
    assert.ok(disclosure[p], '测试未覆盖新权限 ' + p + ' 的披露口径，请补充映射');
    assert.ok(privacy.includes(disclosure[p]), 'privacy.html 缺披露：' + p);
  });
});

t('每个 host_permissions 域名在 LISTING.md 与 privacy.html 都被点名', () => {
  (manifest.host_permissions || []).forEach((h) => {
    const d = hostOf(h);
    assert.ok(store.includes(d), 'STORE 未点名域名：' + d);
    assert.ok(privacy.includes(d), 'privacy.html 未点名域名：' + d);
  });
});

t('optional_host_permissions 在 LISTING.md 有理由、在 privacy.html 有自建代理披露', () => {
  assert.ok(store.includes('optional_host_permissions'));
  (manifest.optional_host_permissions || []).forEach((h) => assert.ok(store.includes(h), 'STORE 缺可选权限：' + h));
  assert.ok(privacy.includes('自建代理'), 'privacy.html 缺自建代理披露');
});

t('网站联动出站端点（bridge BRIDGE_BASE）在 LISTING.md 与 privacy.html 都披露', () => {
  const bridge = R('src/bridge-core.js') + R('src/bridge.js');
  const m = bridge.match(/BRIDGE_BASE\s*=\s*'https:\/\/([^']+)'/) || bridge.match(/https:\/\/(xhelper\.pages\.dev)/);
  assert.ok(m, 'bridge 源码里找不到出站端点');
  const host = m[1].replace(/\/.*$/, '');
  assert.ok(store.includes(host), 'STORE 未披露联动端点 ' + host);
  assert.ok(privacy.includes(host), 'privacy.html 未披露联动端点 ' + host);
});

t('content_scripts 注入的 x.com/twitter.com 在 privacy.html 有说明', () => {
  assert.ok(privacy.includes('x.com') || privacy.includes('X 的'), 'privacy.html 未提及注入站点');
});

console.log('\n合计：' + pass + ' 通过，' + fail + ' 失败');
if (fail) process.exitCode = 1;
