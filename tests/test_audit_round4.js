'use strict';
/* 第四轮审计修复回归：A owned 口径统一 / B 开关热切换残留 /
 * C 多页签与长会话 / D 窄屏小修 + 文章导入面板收起窄条。
 * 静态钉住关键守卫 + settings 共享判定真实执行。 */
const fs = require('fs'), path = require('path'), assert = require('assert'), vm = require('vm');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
let pass = 0, fail = 0;
function t(name, fn) {
  try { fn(); pass++; console.log('  ok  ' + name); }
  catch (e) { fail++; console.log('  FAIL ' + name + ' :: ' + e.message); }
}
const has = (p, s, m) => assert.ok(read(p).includes(s), m || (p + ' 缺 ' + s));

console.log('\n== 第四轮审计 A：owned 口径统一 ==');
t('settings 共享判定 isOwnedNode/allOwnedMutations + dirtyArticles 纳入 data-xam-ui', () => {
  const s = read('src/settings.js');
  assert.ok(s.includes('window.XAM.isOwnedNode'), '缺 isOwnedNode');
  assert.ok(s.includes('window.XAM.allOwnedMutations'), '缺 allOwnedMutations');
  assert.ok(s.includes("'[data-xam-owned], [data-xam-ui],"), 'OWNED_SEL 未纳入 data-xam-ui');
  assert.ok((s.match(/closest\(OWNED_SEL\)/g) || []).length >= 2, 'dirtyArticles 未用 OWNED_SEL');
});
t('共享判定真实执行：自有批跳过、混批不跳、空批不跳', () => {
  const src = read('src/settings.js');
  const seg = src.slice(src.indexOf('const OWNED_SEL'), src.indexOf('window.XAM.dirtyArticles'));
  const ctx = { window: { XAM: {} } };
  vm.createContext(ctx);
  vm.runInContext(seg, ctx);
  const el = (attrs, cls) => ({
    nodeType: 1, classList: cls || [],
    closest(sel) {
      for (const part of sel.split(',')) {
        const m = /\[([\w-]+)\]/.exec(part.trim());
        if (m && attrs && attrs[m[1]]) return this;
        const c = /^\.([\w-]+)$/.exec(part.trim());
        if (c && (cls || []).includes(c[1])) return this;
      }
      return null;
    },
  });
  const owned = el({ 'data-xam-owned': '1' });
  const ui = el({ 'data-xam-ui': '1' });
  const badge = el(null, ['xamfl-badge']);
  const native = el(null, ['css-1dbjc4n']);
  const parent = el(null, []);
  const mut = (target, added, removed) => ({ target, addedNodes: added || [], removedNodes: removed || [] });
  assert.strictEqual(ctx.window.XAM.allOwnedMutations([mut(parent, [owned]), mut(parent, [], [ui])]), true, '自有增删批应跳过');
  assert.strictEqual(ctx.window.XAM.allOwnedMutations([mut(badge, [])]), true, '落在自有根内应跳过');
  assert.strictEqual(ctx.window.XAM.allOwnedMutations([mut(parent, [owned, native])]), false, '混入原生节点不跳');
  assert.strictEqual(ctx.window.XAM.allOwnedMutations([mut(parent, [native])]), false, '原生增删不跳');
  assert.strictEqual(ctx.window.XAM.allOwnedMutations([]), false, '空批不跳');
  assert.strictEqual(ctx.window.XAM.allOwnedMutations([mut(parent, [], [])]), false, '无增删批不跳');
});
t('自有根补 data-xam-owned（通知卡/velocity/profileSpirit/翻译/粉丝/reply-all/弹窗/portal）', () => {
  has('src/store/notification-people/index.js', "layer.setAttribute('data-xam-owned','1')");
  has('src/store/notification-people/index.js', "node.setAttribute('data-xam-owned','1')");
  has('src/store/notification-parent/velocity.js', "footer.setAttribute('data-xam-owned','1')");
  has('src/translate.js', "wrap.setAttribute('data-xam-owned', '1')");
  has('src/follower-lens.js', "wrap.setAttribute('data-xam-owned', '1')");
  has('src/follower-lens.js', "line.setAttribute('data-xam-owned', '1')");
  has('src/reply-review.js', "replyAllBar.setAttribute('data-xam-owned', '1')");
  has('src/reply-review.js', "root.setAttribute('data-xam-owned', '1')");
  for (const v of ['analysisPortal', 'patrolPortal', 'bmBreakPortal']) {
    has('src/workbench.js', v + ".setAttribute('data-xam-owned', '1')");
  }
  has('src/content.js', "badge.setAttribute('data-xam-owned', '1')");
  has('src/content.js', "'[data-xam-ui], .xam-badge,", 'content 名单未纳入 data-xam-ui');
});
t('总线订阅侧整批自有跳过（translate/follower/archive/x-rank）+ 翻译空脏集真跳过', () => {
  for (const p of ['src/translate.js', 'src/follower-lens.js', 'src/archive-collect.js', 'src/x-rank.js']) {
    has(p, 'allOwnedMutations', p + ' 未加整批自有跳过');
  }
  has('src/translate.js', 'if (dirty && !dirty.size) return;', '翻译空脏集未真跳过');
});
t('reply-all 标签相等守卫 + 原版插入守卫归位判定（0.1.45 scan:1311-1314，r23g）', () => {
  has('src/reply-review.js', 'span.textContent !== label');
  has('src/reply-review.js', 'const targetBefore = slot.before === replyAllBar ? replyAllBar.nextSibling : (slot.before || null);');
  has('src/reply-review.js', 'replyAllBar.parentElement !== slot.parent || (targetBefore && replyAllBar.nextSibling !== targetBefore)');
});
t('composer 挤压回退记忆 + viewsMark 关开关全局清理只做一次', () => {
  has('src/content.js', 'composerSqueezeMemo.set(box');
  has('src/content.js', 'const squeezed = composerSqueezeMemo.has(box)');
  has('src/content.js', 'if (!viewsSlotsCleared) { viewsSlotsCleared = true; removeAllFeedViewsSlots();');
});

console.log('\n== 文章导入面板收起窄条 ==');
t('收起态 196px 窄条 + min-width 解除 + 标题省略', () => {
  const s = read('src/article-import.js');
  assert.ok(s.includes('#xam-art-panel.xam-art-collapsed{min-height:0;min-width:0;width:196px;max-width:calc(100vw - 36px);resize:none'), '收起态宽度约束缺失');
  assert.ok(s.includes("panel.style.width = '196px'"), '收起未写窄条宽（压过缩放 inline 宽）');
  assert.ok(s.includes('text-overflow:ellipsis'), '收起标题未省略');
});
t('展开恢复缩放宽高 + 右半屏锚右缘 + 夹回视口', () => {
  const s = read('src/article-import.js');
  assert.ok(s.includes('artExpandedWidth = panel.style.width'), '收起未存 inline 宽度');
  assert.ok(s.includes('panel.style.width = artExpandedWidth'), '展开未恢复宽度');
  assert.ok(s.includes('rectBefore.right > window.innerWidth / 2'), '右半屏锚右缘缺失');
  assert.ok(s.includes('const clampArtPanel'), '展开夹回视口缺失');
});
t('D：article-import min-width 窄屏约束', () => {
  has('src/article-import.js', 'min-width:min(300px,calc(100vw - 36px))');
});


console.log('\n== 第四轮审计 B：开关热切换残留 ==');
t('mutual 关开关停 bulk 取关（写操作最高优先）', () => {
  has('src/mutual.js', 'if (was && !enabled && bulking) stopBulk();');
  has('src/mutual.js', 'if (bulkStop || !enabled) break;');
});
t('showNotes 关闭清非 article 备注（只清一次）', () => {
  has('src/content.js', "if (!el.closest('article')) el.remove();");
  has('src/content.js', 'noteHostsCleared');
});
t('follower-lens built 为 null 移除 xamfl-dim', () => {
  has('src/follower-lens.js', "if (!built) { cell.classList.remove('xamfl-dim'); return; }");
});
t('cfUnhide 查其他过滤标记 + rate/unfollowed 恢复查 cf（对称）', () => {
  const c = read('src/content.js');
  assert.ok((c.match(/\[data-xam-rate\],\[data-xam-unfollowed\],\[data-xam-cf\]/g) || []).length >= 3, '三处恢复判定未统一查三标记');
});
t('workbench onSettings 后 scheduleRender', () => {
  const w = read('src/workbench.js');
  const seg = w.slice(w.indexOf('function onSettings(s)'), w.indexOf('function onSettings(s)') + 600);
  assert.ok(seg.includes('scheduleRender()'), 'onSettings 未 scheduleRender');
});
t('aiSpriteFront 关→开无 root 时 ensureRoot', () => {
  has('src/ai-sprite-front.js', 'settings.aiSpriteFront !== false && !root');
});


console.log('\n== 第四轮审计 C：多页签与长会话 ==');
t('收益/热点自动同步 claim 防重复重放', () => {
  has('src/earnings-ui.js', "window.XAM.claim('earn-auto-sync'");
  has('src/earnings-ui.js', "releaseClaim('earn-auto-sync'");
  has('src/workbench.js', "G.XAM.claim('hot-auto-sync'");
  has('src/workbench.js', 'releaseHotClaim()');
});
t('热点 settle 基于最新值合并（重读 HOT_RES）', () => {
  const w = read('src/workbench.js');
  const seg = w.slice(w.indexOf('const finishSettle'), w.indexOf('const waiter'));
  assert.ok(seg.includes('chrome.storage.local.get([HOT_RES]'), 'settle 未重读最新值');
  assert.ok(seg.includes('finishSettle(latest)'), 'settle 未以最新值合并');
});
t('自动补全锁 set 后回读校验 rid', () => {
  has('src/content.js', 'if (cur2 && cur2.rid === AS_RID) run();');
});
t('翻译缓存 flush 前读盘按 key 合并（脏/删变更集）', () => {
  has('src/translate.js', 'cacheDirtyKeys');
  has('src/translate.js', 'cacheDeletedKeys');
  const tr = read('src/translate.js');
  const seg = tr.slice(tr.indexOf('function flushCache'), tr.indexOf('function cachePut'));
  assert.ok(seg.includes('chrome.storage.local.get([CACHE_KEY]'), 'flush 未读盘');
  assert.ok(seg.includes('for (const k of deletedKeys) delete obj[k];'), 'flush 未应用删除集');
});
t('pendingSelfProfiles 封顶/识别后清/识别后不再缓存', () => {
  has('src/content.js', 'if (!state.self && (u.avatar');
  has('src/content.js', 'pk.length - 200');
  has('src/content.js', '识别后整表清');
});
t('pageTweets/visibleHandles 封顶淘汰已断开节点', () => {
  has('src/content.js', 'pageTweets.size > 800');
  has('src/content.js', '!v.el.isConnected');
  has('src/content.js', 'visibleHandles.size > 500');
});
t('handle 探测不到先清旧装饰 + author-insights 错误集合封顶', () => {
  has('src/content.js', "art.querySelectorAll('.xam-badge, .xam-rel, .xam-note')");
  has('src/author-insights.js', 'capErrorMap(aboutErrors');
  has('src/author-insights.js', 'capErrorMap(aiErrors');
});

console.log('\n== 第四轮审计 D：窄屏小修 ==');
t('热榜/今日活跃 apply 尺寸与视口取 min', () => {
  has('src/content.js', 'Math.min(S.rankW || 280, Math.max(160, window.innerWidth - 16))');
  has('src/content.js', 'Math.min(S.panelWidth || 306, Math.max(160, window.innerWidth - 40))');   // 第二十二轮 E：窄屏限宽预留左手柄位 32+右缘 8
});
t('主题属性变化失效 themeCache', () => {
  has('src/content.js', "themeCache = { at: 0, v: '', key: '' }; syncXamTheme();");
});

console.log(`\n结果：${pass} 通过, ${fail} 失败`);
process.exit(fail ? 1 : 0);
