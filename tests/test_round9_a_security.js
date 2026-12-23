'use strict';
/* 第九轮 A 安全终审回归：
 * 1) 设置页指令 sender 收紧——xam_mutual_cmd/xam_bridge_cmd/xam_arc_collect
 *    只认设置页本体（此前任意本扩展顶层帧含 X 页内容脚本可发写指令，
 *    bulk 取关/借登录态搜索/驱动滚动）；xam_grok_generate 只认
 *    background/设置页；xam_arc_progress 只认 X 页内容脚本。
 * 2) href scheme 纵深——配图「查看原帖/下载」只认 https/blob，
 *    esc 挡不住 javascript:。
 * 3) crafted 备份复测——伪造 Pro/服务端状态键/凭据/超大键不落盘。
 * 4) 注入面清册——无 eval/new Function/document.write。 */
const fs = require('fs'), path = require('path'), assert = require('assert'), vm = require('vm');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };

// ---- 1) sender 门 ----
for (const [file, type] of [['src/bridge.js', 'xam_bridge_cmd'], ['src/mutual.js', 'xam_mutual_cmd'], ['src/archive-collect.js', 'xam_arc_collect']]) {
  const src = read(file);
  const i = src.indexOf("msg.type !== '" + type + "'");
  ok(i >= 0, file + ' 监听器存在');
  const seg = src.slice(i, i + 700);
  ok(seg.includes("chrome.runtime.getURL('src/options.html')") && seg.includes('sender.url === __optUrl'),
    file + ' ' + type + ' 只认设置页本体');
  ok(!seg.includes('sender.frameId !== undefined'), file + ' 旧宽门已撤（frameId undefined 放行任意扩展页）');
}
const content = read('src/content.js');
const gi = content.indexOf("msg.type !== 'xam_grok_generate'");
ok(gi >= 0 && content.slice(gi, gi + 800).includes('sender.tab && !__fromOptions'),
  'xam_grok_generate 拒 X 页内容脚本 sender（只认 background/设置页）');
const options = read('src/options.js');
const ai = options.indexOf("msg.type !== 'xam_arc_progress'");
ok(ai >= 0 && options.slice(ai, ai + 500).includes('(?:x|twitter)\\.com'),
  'xam_arc_progress 只认 X 页 sender');
// 合法发送方不变：三指令仍只由 options 发出
for (const type of ['xam_mutual_cmd', 'xam_bridge_cmd', 'xam_arc_collect']) {
  ok(options.includes("type: '" + type + "'") || options.includes('type: \'' + type + '\''),
    type + ' 发送方仍在 options');
}

// ---- 2) href scheme ----
const wb = read('src/workbench.js');
ok(wb.includes('C.safeHttpsUrl(photo.source.url)'), 'workbench 配图原帖 href 过 https 白名单');
ok(!wb.includes("esc(photo.source.url)"), 'workbench 配图原帖 href 不再裸 esc');
const front = read('src/ai-sprite-front.js');
ok(front.includes('const lastPost = srcSafeUrl('), 'ai-sprite 原帖 href 过 https 白名单');
ok(front.includes("srcSafeUrl(selected[0].url)"), 'ai-sprite 下载 href 只认 blob/https');

// ---- 3) crafted 备份复测（planImportApply 切片行为）----
const bg = read('src/background.js');
const a = bg.indexOf('/* IMPORT-APPLY-PURE-START'), b = bg.indexOf('/* IMPORT-APPLY-PURE-END');
ok(a >= 0 && b > a, '导入纯函数切片标记存在');
const c = { console }; vm.createContext(c);
vm.runInContext(bg.slice(a, b) + '\nglobalThis.__x = { planImportApply, IMPORT_KEY_CAP_BG };', c);
const { planImportApply, IMPORT_KEY_CAP_BG } = c.__x;
const today = new Date().toDateString();
const scoped = ['xam_rel_v1', 'xam_pro_sync_v1', 'xam_pro_quota_v1', 'xam_grok_quota_v1', 'xam_hot_tpl_v1', 'xam_hot_cache_v1'];
const patch = planImportApply({}, {
  patch: { xam_settings_v1: { panelEnabled: true, proEmail: 'a@b.c', proActive: true, proPeriodEnd: '2999-01-01' } },
  ai: { base: 'javascript:alert(1)', key: 'K'.repeat(900) },
  extra: {
    xam_license_v1: { key: 'FORGED' }, xam_bridge_v1: { token: 'FORGED' },
    xam_pro_quota_v1: { left: 999 }, xam_pro_sync_v1: { synced: true }, xam_grok_quota_v1: { left: 999 },
    xam_hot_tpl_v1: { headers: { Authorization: 'Bearer X' }, nested: { cookie: 'c=1', ok: 1 } },
    xam_hot_cache_v1: { blob: 'x'.repeat(IMPORT_KEY_CAP_BG + 10) },
    'xam_deep_read_v1:Bad Handle!': { entries: [1] },
    'xam_deep_read_v1:alice': { entries: Array.from({ length: 500 }, (_, i) => ({ i })) },
    xam_acct_vault_v1: { evil: { xam_pro_quota_v1: { left: 999 }, xam_hot_tpl_v1: { headers: { Authorization: 'Bearer Y' } } } },
  },
  notes: JSON.parse('{"__proto__":{"polluted":1},"alice":{"t":"hi"}}'),
}, scoped, today, (u) => (/^https:\/\//.test(u) ? u : ''));
ok(patch.xam_settings_v1.proActive === undefined && patch.xam_settings_v1.proEmail === undefined &&
   patch.xam_settings_v1.proPeriodEnd === undefined, '伪造 Pro 身份字段剥离');
ok(patch.xam_license_v1 === undefined && patch.xam_bridge_v1 === undefined, 'license/桥令牌键不随备份落盘');
ok(patch.xam_pro_quota_v1 === undefined && patch.xam_pro_sync_v1 === undefined &&
   patch.xam_grok_quota_v1 === undefined, '服务端状态键不落盘');
ok(JSON.stringify(patch.xam_hot_tpl_v1).indexOf('Authorization') < 0 &&
   JSON.stringify(patch.xam_hot_tpl_v1).indexOf('cookie') < 0 &&
   patch.xam_hot_tpl_v1.nested.ok === 1, '模板凭据递归剥离、合法字段保留');
ok(patch.xam_hot_cache_v1 === undefined, '超大单键跳过');
ok(patch['xam_deep_read_v1:alice'].entries.length === 200, '深度解读条目封顶 200');
ok(Object.keys(patch).every((k) => k.indexOf('Bad') < 0), '非法 handle 深度解读键剥离');
ok(JSON.stringify(patch.xam_acct_vault_v1).indexOf('Authorization') < 0 &&
   patch.xam_acct_vault_v1.evil.xam_pro_quota_v1 === undefined, '保险库内凭据/服务端键剥离');
ok(patch.xam_ai_cfg_v1.base === undefined && patch.xam_ai_cfg_v1.key.length === 500,
  'AI base 非 https 不落盘、Key 封顶 500');
ok({}.polluted === undefined, '备注 __proto__ 不污染原型');

// ---- 4) 注入面清册 ----
const srcFiles = [];
(function walk(d) {
  for (const f of fs.readdirSync(d)) {
    const p = path.join(d, f);
    if (fs.statSync(p).isDirectory()) walk(p);
    else if (f.endsWith('.js')) srcFiles.push(p);
  }
})(path.join(ROOT, 'src'));
for (const p of srcFiles) {
  const s = fs.readFileSync(p, 'utf8');
  ok(!/\beval\s*\(/.test(s) && !/new Function\s*\(/.test(s) && !/document\.write\s*\(/.test(s),
    path.relative(ROOT, p) + ' 无 eval/Function/document.write');
}

console.log('test_round9_a_security: ' + n + ' passed, 0 failed');
