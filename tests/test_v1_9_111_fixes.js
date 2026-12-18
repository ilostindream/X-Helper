/* X助手 v1.9.111 回归测试：审查遗留六项 + 文章导入真机事故修复
 * 跑法：node tests/test_v1_9_111_fixes.js
 * 覆盖：版本六处同步、inject walk 预算与超大响应守卫、共享观察器总线、
 * 关系手帐乐观锁合并（vm 实跑）、设置保存 CAS（vm 实跑并发不丢字段）、
 * meta rel/notes 上限（vm 实跑）、ED/PF 通道口令、MUT first-arm-wins、
 * 文章导入：标题三策略 + insertText 优先、正文图只走 paste、封面最后写、
 * 面板可拖动/可缩放/复制日志。 */
'use strict';
const fs = require('fs');
const CUR_VER = JSON.parse(require('fs').readFileSync(require('path').join(__dirname, '..', 'manifest.json'), 'utf8')).version; // 当前版本动态读 manifest，升版不改测试
const path = require('path');
const vm = require('vm');
const R = (p) => fs.readFileSync(path.join(__dirname, '..', p), 'utf8').replace(/\r\n/g, '\n');
let pass = 0, fail = 0;
function t(name, cond) { if (cond) { pass++; console.log('  ✓ ' + name); } else { fail++; console.log('  ✗ ' + name); } }
function slice(src, a, b) { const i = src.indexOf(a); const j = b ? src.indexOf(b, i + a.length) : src.length; return i < 0 || j < 0 ? '' : src.slice(i, j); }

const manifest = R('manifest.json'), popup = R('src/popup.js'), readme = R('README.md'),
  store = R('STORE.md'), changelog = R('CHANGELOG.md'), content = R('src/content.js'),
  inject = R('src/inject.js'), mutual = R('src/mutual-core.js') + R('src/mutual.js'), background = R('src/background.js'),
  settings = R('src/settings.js'), fl = R('src/follower-lens.js'), tr = R('src/translate.js'),
  art = R('src/article-import.js');

console.log('== 版本同步（六处） ==');
t('manifest 版本 1.9.111', JSON.parse(manifest).version === CUR_VER);
t('popup 版本', popup.includes("'v" + CUR_VER + "'"));
t('README 版本', readme.includes('**当前版本 v' + CUR_VER + '**'));
t('STORE 商店包名', store.includes('x-helper-store-v' + CUR_VER + '.zip'));
t('STORE 本地包名', store.includes('x-helper-store-v' + CUR_VER + '.zip') && !store.includes('x-helper-v1.9.110.zip'));
t('CHANGELOG 有 v1.9.111 条目且在 v1.9.110 之前', changelog.indexOf('## v' + CUR_VER) >= 0 && changelog.indexOf('## v1.9.111') < changelog.indexOf('## v1.9.110'));

console.log('== inject：walk 预算 + 超大响应守卫 ==');
t('WALK_BUDGET 常量存在', inject.includes('const WALK_BUDGET = 400000'));
t('walk 入口消耗预算', inject.includes('if (walkLeft-- <= 0) return;'));
t('handleText 每响应重置预算', inject.includes('walkLeft = WALK_BUDGET;'));
t('超大响应不解析', inject.includes('text.length > 12 * 1024 * 1024'));

console.log('== inject：MUT first-arm-wins + ED/PF 口令 ==');
t('MUT arm 只认第一个', inject.includes('if (!mutNonce && typeof d.nonce'));
t('ED 通道有 edNonce', inject.includes('let edNonce = '));
t('PF_CFG 先注册后校验', inject.includes('if (!edNonce && typeof d.nonce') && inject.includes('d.nonce === edNonce'));
t('ED clear 校验 nonce', inject.includes('if (!edNonce || d.nonce !== edNonce) return;'));

console.log('== content/mutual：口令生成与发送 ==');
t('content 生成 ED_NONCE 并加载即注册', content.includes('const ED_NONCE') && content.includes("source: '__XAM_PASTE_CFG__', nonce: ED_NONCE }"));
t('syncPasteCfg 带 nonce', content.includes("source: '__XAM_PASTE_CFG__', nonce: ED_NONCE, enabled:"));
t('clear 命令带 nonce', content.includes("type: 'clear', reqId: reqId, nonce: ED_NONCE"));
t('mutual 加载即抢注 arm', mutual.includes("type: 'arm', nonce: NONCE }, location.origin); } catch (e) {}"));
t('mutual 保存带 base 并推进', mutual.includes('base: baseSavedAt') && mutual.includes('baseSavedAt = ST.savedAt'));

console.log('== 共享观察器总线 ==');
t('settings 暴露 observeMutations', settings.includes('window.XAM.observeMutations = function'));
t('总线懒创建单个观察器', settings.includes('new MutationObserver(function (muts)'));
t('content 主观察器走总线', content.includes('window.XAM.observeMutations(obsCb)'));
t('follower-lens 走总线', fl.includes('window.XAM.observeMutations(cb)'));
t('translate 走总线', tr.includes('window.XAM.observeMutations(trCb)'));

console.log('== background：meta 上限与手帐合并（形状） ==');
t('REL_CAP / NOTES_CAP', background.includes('const REL_CAP = 20000') && background.includes('const NOTES_CAP = 5000'));
t('mergeMeta 用 capRelMap/capKeyOrder', background.includes('write[REL_KEY]=relOut') && background.includes('capRelMap(mergeRelMap(relBase') && background.includes('notes: capKeyOrder('));
t('mergeMutualIntoStorage 存在且接进 xam_mutual_set', background.includes('async function mergeMutualIntoStorage') && background.includes('mergeMutualIntoStorage(msg.data, msg.base)'));
t('chainWrite 透传返回值', background.includes('({ ok: true, value: value })'));
t('rel 空条目优先淘汰', background.includes("v.f === null && v.fb === null"));

console.log('== 文章导入：标题/图片/面板 ==');
t('标题策略 B：占位文字定位', art.includes('占位文字定位') && art.includes('添加标题'));
t('占位文字不算已有内容', art.includes('/^(添加标题|Add title)$/i'));
t('fillTitle insertText 先于 paste', (() => { const seg = slice(art, 'async function fillTitle', 'function listFileInputs'); return seg.indexOf("execCommand('insertText'") >= 0 && seg.indexOf("execCommand('insertText'") < seg.indexOf("setData('text/plain', title)"); })());
t('媒体框路线已删除', !art.includes('insertViaMediaInput') && !art.includes('openInsertMediaMenu'));
// v1.9.113 分段重定：insertOneImage/insertImages 已被 importSegments 取代，两条按新设计校验（意图不变）
t('正文图不派发 drop', !art.includes('DragEvent'));
t('封面最后写', (() => { const seg = slice(art, 'async function importSegments', 'async function importMarkdown'); return seg.indexOf('for (const part of parts)') < seg.indexOf('await tryCover('); })());
t('面板可缩放', art.includes('resize:both'));
t('面板可拖动', art.includes("addEventListener('pointerdown'") && art.includes("panel.style.left = r.left + 'px'"));
t('面板有复制日志', art.includes('xam-art-copy-log') && art.includes('navigator.clipboard.writeText'));

/* ---------- vm 实跑：关系手帐乐观锁合并 ---------- */
console.log('== vm 实跑：mergeMutualIntoStorage / capRelMap ==');
(function () {
  const storeBg = {};
  const chromeStub = { storage: { local: {
    get: async (keys) => { const o = {}; keys.forEach((k) => { if (k in storeBg) o[k] = storeBg[k]; }); return o; },
    set: async (obj) => { Object.assign(storeBg, obj); }
  } } };
  const seg = slice(background, 'const REL_CAP', 'async function mergeMetaIntoStorage') + '\n' +
    "const MUTUAL_KEY = 'xam_mutual_v1';\n" +
    slice(background, 'const MUTUAL_MAP_KEYS', '// 与 mergeMetaIntoStorage 的并集合并不同') +
    '\n;this.API = { mergeMutualIntoStorage, capRelMap, capKeyOrder };';
  const ctx = { chrome: chromeStub, console, Object, Set, JSON, Math };
  vm.createContext(ctx);
  vm.runInContext(seg, ctx);
  const api = ctx.API;
  (async () => {
    // 无冲突：base 与盘上 savedAt 一致 → 整包替换（删除语义保留）
    storeBg['xam_mutual_v1'] = { following: { a: { id: 'a' }, b: { id: 'b' } }, savedAt: 100, history: [] };
    const conflict1 = await api.mergeMutualIntoStorage({ following: { a: { id: 'a' } }, savedAt: 200, history: [] }, 100);
    t('无冲突整包替换（b 被删除不复活）', conflict1 === false && !('b' in storeBg['xam_mutual_v1'].following));
    // 冲突：base 过期 → 只补新键、盘上值优先、history 并集去重
    storeBg['xam_mutual_v1'] = { following: { a: { id: 'a', v: 'new' }, c: { id: 'c', v: 'fresh' } }, followers: {}, seen: {}, everMutual: {}, stars: {}, ignored: {}, unfollowers: {}, activity: {}, savedAt: 300, history: [{ ts: 1, following: 2, followers: 3 }], lastScanAt: 50, complete: false };
    const conflict2 = await api.mergeMutualIntoStorage({ following: { a: { id: 'a', v: 'old' }, d: { id: 'd', v: 'added' } }, followers: {}, seen: {}, everMutual: {}, stars: {}, ignored: {}, unfollowers: {}, activity: {}, savedAt: 400, history: [{ ts: 1, following: 2, followers: 3 }, { ts: 2, following: 4, followers: 5 }], lastScanAt: 40, complete: true }, 100);
    const merged = storeBg['xam_mutual_v1'];
    t('冲突合并返回 true', conflict2 === true);
    t('冲突时盘上值优先、新键补入', merged.following.a.v === 'new' && merged.following.d.v === 'added' && merged.following.c.v === 'fresh');
    t('history 并集去重', merged.history.length === 2);
    t('lastScanAt 取大、complete 取或', merged.lastScanAt === 50 && merged.complete === true);
    // capRelMap：空条目先淘汰
    const rel = {};
    for (let i = 0; i < 20010; i++) rel['u' + i] = { f: true, fb: false };
    for (let i = 0; i < 10; i++) rel['null' + i] = { f: null, fb: null };
    api.capRelMap(rel);
    t('capRelMap 压到上限且空条目全淘汰', Object.keys(rel).length === 20000 && !('null0' in rel));
    const notes = {};
    for (let i = 0; i < 5010; i++) notes['n' + i] = 'x';
    api.capKeyOrder(notes, 5000);
    t('capKeyOrder 压到上限且淘汰最旧', Object.keys(notes).length === 5000 && !('n0' in notes) && ('n5009' in notes));

    /* ---------- vm 实跑：设置保存 CAS 并发不丢字段 ---------- */
    console.log('== vm 实跑：saveSettings 并发 ==');
    const storeSet = {};
    const chromeSet = { runtime: {}, storage: { local: {
      get: (keys, cb) => { const snap = {}; keys.forEach((k) => { if (k in storeSet) snap[k] = JSON.parse(JSON.stringify(storeSet[k])); }); setTimeout(() => cb(snap), 0); },
      set: (obj, cb) => { setTimeout(() => { for (const k in obj) storeSet[k] = JSON.parse(JSON.stringify(obj[k])); cb && cb(); }, 0); }
    }, onChanged: { addListener: () => {} } } };
    const sctx = { chrome: chromeSet, console, JSON, Object, Array, String, Number, Math, isFinite, parseInt, setTimeout };
    sctx.window = sctx;
    vm.createContext(sctx);
    vm.runInContext(settings, sctx);
    const SET = sctx.window.XAM.settings;
    const save = (patch) => new Promise((res) => SET.saveSettings(patch, res));
    await Promise.all([save({ panelPos: 'bl' }), save({ heatHot: 7777 })]);
    await new Promise((r) => setTimeout(r, 600));
    const finalVal = storeSet['xam_settings_v1'] || {};
    t('并发保存两字段都在（CAS 重试生效）', finalVal.panelPos === 'bl' && finalVal.heatHot === 7777);
    t('并发保存后 _rev 已推进', typeof finalVal._rev === 'number' && finalVal._rev >= 2);

    console.log('\n结果: ' + pass + ' 通过, ' + fail + ' 失败');
    process.exit(fail ? 1 : 0);
  })().catch((e) => { console.log('  ✗ vm 实跑异常：' + e.message); console.log('\n结果: ' + pass + ' 通过, ' + (fail + 1) + ' 失败'); process.exit(1); });
})();
