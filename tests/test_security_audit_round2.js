'use strict';
/* 安全审计第二轮回归：备份导入 SW 落盘层剥服务端状态键/单键封顶/meta 封顶；
 * article-import light DOM 与 open-shadow 灯箱/追踪 dialog 合成事件守卫；
 * options arc_progress sender 门。行为断言优先，守卫用源码断言锁口径。 */
const fs = require('fs'), path = require('path'), assert = require('assert'), vm = require('vm');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };

// ---- planImportApply 切片行为 ----
const bg = read('src/background.js');
const a = bg.indexOf('/* IMPORT-APPLY-PURE-START'), b = bg.indexOf('/* IMPORT-APPLY-PURE-END');
ok(a >= 0 && b > a, '导入纯函数切片标记存在');
const c = { console }; vm.createContext(c);
vm.runInContext(bg.slice(a, b) + '\nglobalThis.__x = { planImportApply, SERVER_STATE_KEYS_BG, IMPORT_KEY_CAP_BG };', c);
const { planImportApply, SERVER_STATE_KEYS_BG, IMPORT_KEY_CAP_BG } = c.__x;
const today = new Date().toDateString();
const scoped = ['xam_rel_v1', 'xam_pro_sync_v1', 'xam_pro_quota_v1', 'xam_grok_quota_v1', 'xam_hot_cache_v1'];
ok(SERVER_STATE_KEYS_BG.length === 3, '服务端状态三键表（试用已删）');
ok(IMPORT_KEY_CAP_BG === 2000000, '单键上限与 options 同口径');

// 顶层服务端键直达 payload 也不落盘
let patch = planImportApply({}, {
  patch: {}, ai: {},
  extra: {
    xam_pro_trial_v1: { granted: true }, xam_pro_quota_v1: { left: 999 },
    xam_pro_sync_v1: { synced: true }, xam_grok_quota_v1: { left: 999 },
    xam_rel_v1: { alice: { f: true, fb: true } }
  }
}, scoped, today, () => '');
for (const k of SERVER_STATE_KEYS_BG) ok(patch[k] === undefined, '顶层服务端键不落盘: ' + k);
ok(patch.xam_rel_v1 && patch.xam_rel_v1.alice, '合法账号域键照常导入');

// 保险库内服务端键/嵌套保险库/非法账号剥离，合法键保留
patch = planImportApply({}, {
  patch: {}, ai: {},
  extra: { xam_acct_vault_v1: {
    evil: { xam_pro_quota_v1: { left: 999 }, xam_rel_v1: { bob: { f: true } },
            xam_acct_vault_v1: { nested: {} }, xam_active_account_v1: 'evil' },
    'bad handle!': { xam_rel_v1: {} },
    carol: 'not-an-object'
  } }
}, scoped, today, () => '');
ok(patch.xam_acct_vault_v1.evil.xam_pro_quota_v1 === undefined, '保险库内服务端键剥离');
ok(patch.xam_acct_vault_v1.evil.xam_acct_vault_v1 === undefined, '嵌套保险库不进');
ok(patch.xam_acct_vault_v1.evil.xam_active_account_v1 === undefined, '保险库内活跃标记不进');
ok(patch.xam_acct_vault_v1.evil.xam_rel_v1.bob, '保险库合法键保留');
ok(Object.keys(patch.xam_acct_vault_v1).length === 1, '非法账号/非对象账号丢弃');

// 超大单键 SW 层跳过，正常键不受影响
patch = planImportApply({}, {
  patch: {}, ai: {},
  extra: { xam_hot_cache_v1: { blob: 'x'.repeat(IMPORT_KEY_CAP_BG + 10) }, xam_rel_v1: { dave: { f: true } } }
}, scoped, today, () => '');
ok(patch.xam_hot_cache_v1 === undefined, '超大单键不落盘');
ok(patch.xam_rel_v1.dave, '同包正常键照常导入');

// meta 条数封顶（墓碑 5000 / rel 20000 / heat 3200）
const big = (count, val) => Object.fromEntries(Array.from({ length: count }, (_, i) => ['k' + i, val]));
patch = planImportApply({}, {
  patch: {}, ai: {}, extra: {}, notes: {},
  metaExtra: { notesTomb: big(6000, 1), rel: big(21000, { f: true }), heat: big(4000, { ts: 1 }) }
}, scoped, today, () => '');
ok(Object.keys(patch.xam_meta_v1.notesTomb).length === 5000, '墓碑封顶 5000');
ok(Object.keys(patch.xam_meta_v1.rel).length === 20000, 'rel 封顶 20000');
ok(Object.keys(patch.xam_meta_v1.heat).length === 3200, 'heat 封顶 3200');

// 跨账号导入：本地 stash 的服务端状态保留（账号隔离），备份侧仍剥离
patch = planImportApply(
  { xam_active_account_v1: 'stone', xam_pro_quota_v1: { left: 3 }, xam_rel_v1: { a: { f: true } } },
  { patch: {}, ai: {}, backupAccount: 'other',
    extra: { xam_acct_vault_v1: { other: { xam_pro_trial_v1: { granted: true }, xam_rel_v1: {} } } } },
  scoped, today, () => '');
ok(patch.xam_acct_vault_v1.stone.xam_pro_quota_v1.left === 3, '本地 stash 服务端状态保留');
ok(patch.xam_acct_vault_v1.other.xam_pro_trial_v1 === undefined, '跨账号备份侧已删试用键不导入');

// ---- 合成事件守卫（源码口径锁）----
const art = read('src/article-import.js');
for (const id of ['#xam-art-go-file', '#xam-art-stop', '#xam-art-copy-log']) {
  const i = art.indexOf("querySelector('" + id + "')");
  ok(i >= 0 && art.slice(i, i + 220).includes('isTrusted === false'), 'article-import 合成守卫: ' + id);
}
// go-url 处理抽为 goUrl（click 与链接框 Enter 共用），守卫在函数头、接线认 goUrl
ok(art.includes('const goUrl = async (e) => { if (e.isTrusted === false) return;')
  && art.includes("querySelector('#xam-art-go-url').addEventListener('click', goUrl)"),
  'article-import 合成守卫: #xam-art-go-url');
ok((art.match(/isTrusted === false/g) || []).length >= 8, 'article-import 面板全动作守卫');
const dlg = read('src/pro/post-tracking/dialog.js');
ok(dlg.includes('if(ev.isTrusted===false) return; // open shadow'), '追踪 dialog 合成 submit 守卫');
ok(dlg.includes("stop.onclick=ev=>{if(ev.isTrusted===false)"), '追踪 dialog 合成 stop 守卫');
ok(read('src/pro/post-tracking/media.js').includes('if(e.isTrusted===false) return;'), '追踪媒体合成 click 守卫');
ok((read('src/store/notification-parent/index.js').match(/isTrusted === false/g) || []).length >= 3,
  '通知父帖灯箱合成守卫');
const opt = read('src/options.js');
const arc = opt.indexOf("msg.type !== 'xam_arc_progress'");
ok(arc >= 0 && opt.slice(arc, arc + 300).includes('sender.id !== chrome.runtime.id'),
  'options arc_progress sender 门');

// ---- 外发清单：无 xguru.org 请求面 ----
const srcFiles = [];
(function walk(d) {
  for (const f of fs.readdirSync(d)) {
    const p = path.join(d, f);
    if (fs.statSync(p).isDirectory()) walk(p);
    else if (f.endsWith('.js')) srcFiles.push(p);
  }
})(path.join(ROOT, 'src'));
for (const f of srcFiles) {
  for (const line of fs.readFileSync(f, 'utf8').split('\n')) {
    if (line.includes('xguru.org')) {
      ok(/^\s*(\/\/|\/\*|\*)/.test(line), 'xguru.org 只在注释: ' + path.relative(ROOT, f));
    }
  }
}
ok(!/xguru\.org/i.test(read('manifest.json')), 'manifest 无 xguru.org');

console.log('security_audit_round2: ' + n + ' passed, 0 failed');
