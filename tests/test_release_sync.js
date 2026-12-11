'use strict';
/* 发布同步校验回归：tools/release-sync.js 对当前树必须通过；
 * 对人为制造的版本漂移（CHANGELOG 首项 / STORE 包名）必须报错。 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const assert = require('assert');
const ROOT = path.join(__dirname, '..');
const R = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8').replace(/\r\n/g, '\n');
let pass = 0, fail = 0;
function t(name, fn) { try { fn(); console.log('  ✓ ' + name); pass++; } catch (e) { console.log('  ✗ ' + name + ' → ' + e.message); fail++; } }

const rs = require(path.join(ROOT, 'tools', 'release-sync.js'));
const manifest = JSON.parse(R('manifest.json'));

console.log('发布同步校验（release-sync）');

t('当前树全量校验通过（版本/CHANGELOG/STORE/ZIP）', () => {
  const r = rs.verify(ROOT, path.join(os.tmpdir(), 'x-helper-release-sync-test.zip'));
  assert.deepStrictEqual(r.errors, []);
  assert.strictEqual(r.ok, true);
  assert.strictEqual(r.version, manifest.version);
});

t('CHANGELOG 首项漂移会被检出', () => {
  const err = rs.checkChangelog('## v0.0.0 — 假条目\n', manifest.version);
  assert.ok(err && err.includes('CHANGELOG'), '未检出漂移');
  assert.strictEqual(rs.checkChangelog(R('CHANGELOG.md'), manifest.version), null);
});

t('STORE 包名漂移会被检出', () => {
  const err = rs.checkStore('上传 x-helper-store-v0.0.0.zip', manifest.version);
  assert.ok(err && err.includes('STORE'), '未检出漂移');
  assert.strictEqual(rs.checkStore(R('STORE.md'), manifest.version), null);
});

t('manifest 引用文件清单非空且含 service worker 与图标', () => {
  const refs = rs.collectManifestRefs(manifest);
  assert.ok(refs.includes(manifest.background.service_worker));
  assert.ok(refs.some((p) => p.startsWith('icons/')));
});

console.log('\n合计：' + pass + ' 通过，' + fail + ' 失败');
if (fail) process.exitCode = 1;
