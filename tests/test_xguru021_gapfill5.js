const assert = require('assert');
const fs = require('fs');
const C = require('../src/workbench-core.js');
let n = 0; const ok = (c, m) => { assert(c, m); n++; };
// 多账号隔离：首次认领
ok(C.planAccountSwitch('', 'Alice', {}, {}).action === 'adopt', 'adopt first');
ok(C.planAccountSwitch('alice', 'alice', {}, {}).action === 'none', 'same none');
ok(C.planAccountSwitch('alice', '', {}, {}).action === 'none', 'unknown none');
// 切号换仓：旧数据入保险库，新账号无数据则清空账号键
const vals = { xam_earnings_v1: { a: 1 }, xam_studio_v1: { d: [] }, xam_settings_v1: { keep: 1 } };
const p1 = C.planAccountSwitch('alice', 'bob', vals, {});
ok(p1.action === 'swap' && p1.active === 'bob', 'swap to bob');
ok(p1.vault.alice.xam_earnings_v1.a === 1, 'alice stashed');
ok(p1.remove.includes('xam_earnings_v1') && p1.remove.includes('xam_mutual_v1'), 'bob cleared');
ok(!p1.remove.includes('xam_settings_v1') && !C.ACCOUNT_SCOPED_KEYS.includes('xam_settings_v1'), 'settings global');
ok(!C.ACCOUNT_SCOPED_KEYS.includes('xam_unfollow_quota_v1'), 'quota global anti-bypass');
ok(C.ACCOUNT_SCOPED_KEYS.includes('xam_bk_folders') && C.ACCOUNT_SCOPED_KEYS.includes('xam_hot_cache_v1'), 'folders/hot scoped');
// 切回恢复
const p2 = C.planAccountSwitch('bob', 'alice', { xam_earnings_v1: { b: 2 } }, p1.vault);
ok(p2.set.xam_earnings_v1.a === 1 && p2.vault.bob.xam_earnings_v1.b === 2, 'restore alice, stash bob');
ok(!p2.vault.alice, 'alice vault consumed');
ok(C.normHandle('@Alice_1') === 'alice_1', 'norm handle');
// 长列表窗口
ok(C.listWindow(40, 20, 20).shown === 20 && C.listWindow(40, 20, 20).hasMore, 'window first');
ok(C.listWindow(40, 40, 20).shown === 40 && !C.listWindow(40, 40, 20).hasMore, 'window full');
ok(C.listWindow(5, 20, 20).shown === 5, 'window small');
// 离线/弱网
ok(C.netState({ onLine: false }) === 'offline', 'offline');
ok(C.netState({ onLine: true, connection: { effectiveType: '2g' } }) === 'weak', 'weak');
ok(C.netState({ onLine: true, connection: { effectiveType: '4g' } }) === 'online', 'online');
ok(C.netState({}) === 'online', 'unknown online');
// 接线
const wb = fs.readFileSync(__dirname + '/../src/workbench.js', 'utf8');
ok(wb.includes('xam_account_swap'), 'swap wired via SW transaction');
ok(wb.includes('items.slice(0, 15)') && !wb.includes('hot-more'), 'hot cap 15 aligned');
ok(wb.includes('xwb-offline') && wb.includes('netState(navigator)'), 'offline wired');
ok((wb.match(/loading="lazy"/g) || []).length >= 8, 'img lazy');
const ct = fs.readFileSync(__dirname + '/../src/content.js', 'utf8');
ok(ct.includes('DOM 识别为准'), 'dom self first');
const i18n = fs.readFileSync(__dirname + '/../src/i18n-core.js', 'utf8');
ok(i18n.includes('"加载更多": "Load more"') && i18n.includes('もっと読み込む'), 'i18n load more');
ok(i18n.includes('Offline — showing local cache') && i18n.includes('オフライン'), 'i18n offline');
const css = fs.readFileSync(__dirname + '/../src/workbench.css', 'utf8');
ok(css.includes('@media (max-width:420px)') && css.includes('.xwb-offline'), 'narrow/offline css');
console.log('gapfill5 ' + n + ' passed');
// 角度B补齐
const css2 = fs.readFileSync(__dirname + '/../src/workbench.css', 'utf8');
ok(!css2.includes('prefers-color-scheme'), 'dark follows X theme');
ok(css2.includes('.xwb-root.xwb-dock.xwb-embedded{position:sticky;width:100%') && css2.includes('content-visibility:auto'), 'dock真嵌入/content-visibility');
ok(wb.includes('lastBodyHtml') && wb.includes('renderRetryT'), 'render equal/focus guard');
ok(wb.includes('retryAt') && wb.includes('failCount'), 'hot backoff persisted');
ok(wb.includes('aria-selected'), 'tab aria');
console.log('gapfill5b ok');
