'use strict';
/* XBTI 模块完整移除锁定（2026-12-21 Stone 定「感觉没啥用，完整去掉」）：
 * 目录/入口/manifest 引用全摘，升级时清理其存储键，不留死引用。 */
const fs = require('fs'), path = require('path'), assert = require('assert');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };

ok(!fs.existsSync(path.join(ROOT, 'src/modules/xbti')), 'src/modules/xbti 目录已删');
const manifest = JSON.parse(read('manifest.json'));
const allJs = manifest.content_scripts.flatMap((cs) => cs.js || []);
ok(!allJs.some((f) => /xbti/i.test(f)), 'manifest content_scripts 无 xbti');
const war = manifest.web_accessible_resources.flatMap((w) => w.resources || []);
ok(!war.some((f) => /xbti/i.test(f)), 'manifest WAR 无 xbti');
for (const f of allJs) ok(fs.existsSync(path.join(ROOT, f)), 'manifest 引用存在: ' + f);
for (const r of war) if (!r.includes('*')) ok(fs.existsSync(path.join(ROOT, r)), 'WAR 引用存在: ' + r);

const bg = read('src/background.js');
ok(!bg.includes("importScripts('text-core.js', 'sw-core.js', 'i18n-sw.js', 'ai-brain-core.js', 'license-core.js', 'update-state-core.js', 'update-check-background.js', 'modules/xbti/background.js'"), 'SW 不再载 xbti background');
ok(bg.includes("'xam_xbti_prefs_v1:'") && bg.includes("'xam-xbti-public-feed:'"), '升级清理 xbti 存储键前缀');
ok(bg.includes('DEAD_KEY_PREFIXES'), '死键前缀清理机制在');

for (const f of ['src/workbench.js', 'src/benchmarks-ui.js', 'src/inject.js', 'src/module-adapter.js', 'src/content.js', 'src/popup.js']) {
  ok(!/xbti/i.test(read(f)), f + ' 无 xbti 残留');
}
const wb = read('src/workbench.js');
for (const k of ['savePreferences', 'creatorPage', 'offerSetup', 'xam_xbti_prefs']) {
  ok(!wb.includes(k), 'workbench 宿主无 ' + k);
}
console.log('xbti removed: ' + n + ' 通过');
