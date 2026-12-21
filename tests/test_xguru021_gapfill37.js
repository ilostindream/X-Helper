'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
let n = 0; const ok = (name, fn) => { fn(); n++; console.log('✓ ' + name); };

// 对标删除墓碑：删除后旧状态回写不复活，显式重加才清
global.window = global;
require(path.join(root, 'src/benchmarks-core.js'));
const BC = global.XAM.BenchmarksCore;
ok('benchmark tombstone blocks resurrection, explicit re-add revives', () => {
  const st = BC.emptyState();
  BC.addBenchmark(st, { handle: 'alice', name: 'Alice' }, 1000);
  assert.strictEqual(BC.removeBenchmark(st, 'alice'), true);
  assert.ok(st.tombstones.alice > 1000, 'tombstone recorded');
  // 旧页签整表回写：条目 addedAt 早于删除时刻 -> ensureState 滤掉
  const stale = JSON.parse(JSON.stringify(st));
  stale.list.push({ handle: 'alice', name: 'Alice', addedAt: 1000, posts: [] });
  assert.strictEqual(BC.ensureState(stale).list.length, 0, 'stale entry filtered');
  // 显式重新加入清墓碑
  BC.addBenchmark(st, { handle: 'alice', name: 'Alice' }, Date.now() + 1000);
  assert.strictEqual(st.list.length, 1);
  assert.ok(!st.tombstones.alice, 'tombstone cleared on explicit add');
});

const bg = read('src/background.js');
const wb = read('src/workbench.js');
const settings = read('src/settings.js');
const mutual = read('src/mutual.js');
const options = read('src/options.js');

ok('account swap runs as SW serial transaction', () => {
  // 0.1.26 对齐后 SW 末尾追加 update-state-core/update-check-background，
  // 原四 core 顺序不变。
  assert.ok(bg.includes("importScripts('text-core.js', 'sw-core.js', 'i18n-sw.js', 'ai-brain-core.js', 'license-core.js', 'update-state-core.js', 'update-check-background.js', 'store/xbti/background.js', 'pro/post-tracking/background.js', 'store/payout-feedback/background.js')"), 'SW loads core');
  assert.ok(bg.includes("msg.type === 'xam_account_swap'"), 'swap handler');
  assert.ok(bg.includes("}, 'xam_account_swap')"), 'swap inside writeChain');
  assert.ok(wb.includes("sendMessage({ type: 'xam_account_swap' }"), 'workbench delegates swap');
  assert.ok(!wb.includes('plan.set, { xam_active_account_v1'), 'no bare tab-side swap write');
});

ok('notes tombstone in meta replace/merge', () => {
  assert.ok(bg.includes('notesTomb'), 'tomb field');
  assert.ok(bg.includes('reviveNotes'), 'explicit revive channel');
  assert.ok(options.includes('reviveNotes: reviveNotes || []'), 'options sends revive');
});

ok('pending ledger covers ai with restart reconcile', () => {
  assert.ok(bg.includes("const PENDING_KEY = 'xam_pending_v1'"));
  assert.ok(bg.includes("ledgerStart('ai'"));
  assert.ok(bg.includes('ledgerReconcile') && bg.includes('service worker restarted'));
});

ok('claim auto-renew wired and bulk unfollow claimed', () => {
  assert.ok(settings.includes('xam_claim_renew') && settings.includes('claimTimers'), 'renew timer');
  assert.ok(bg.includes("'xam_claim_renew'"), 'SW renew handler');
  assert.ok(mutual.includes("claim('bulk-unfollow'") && mutual.includes("releaseClaim('bulk-unfollow'"), 'bulk claimed');
  assert.ok(wb.includes('tombAll'), 'bench union respects tombstones');
});

console.log('gapfill37: ' + n + ' pass');
