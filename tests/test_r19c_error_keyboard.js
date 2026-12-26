'use strict';
/* 第十九轮 C：错误恢复 UX 一致性 + 键盘全流程残余修复回归。
 * 覆盖：流式已计费不整单重发、run 抛错不卡 busy、拆解失败重试入口、
 * 生成钮真禁用防键盘重入、aiCall 同 prompt 去重（真实执行切片）、
 * 榜单错误保留缓存不双前缀、海报失败重试、备份防重复、翻译/导入/
 * 精灵/工作台/深度解读/追踪焦点交接、弹窗页签 roving+方向键。 */
const fs = require('fs'), path = require('path'), assert = require('assert'), vm = require('vm');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
let pass = 0, fail = 0;
function t(name, fn) {
  try { fn(); pass++; console.log('  ok  ' + name); }
  catch (e) { fail++; console.log('  FAIL ' + name + ' :: ' + e.message); }
}

const front = read('src/ai-sprite-front.js');
const content = read('src/content.js');
const xrank = read('src/x-rank.js');
const poster = read('src/share-poster.js');
const options = read('src/options.js');
const popup = read('src/popup.js');
const translate = read('src/translate.js');
const artImport = read('src/article-import.js');
const sprite = read('src/ai-sprite.js');
const workbench = read('src/workbench.js');
const deepRead = read('src/pro/post-deep-read/index.js');
const tracking = read('src/pro/post-tracking/dialog.js');

console.log('\n== 错误恢复：防重复计费/重复建 ==');
t('callAIStream 已收到 partial 后断开/超时不整单重发', () => {
  assert.ok(front.includes('let gotPartial = false'));
  assert.ok(front.includes('if (gotPartial) done({ ok: false'));
  assert.ok(front.includes('未自动重试以免重复计费'));
  assert.ok(front.includes('if (!settled) fallback();'));
  assert.ok(!front.includes('if (!settled) callAI(payload).then(done);'));
});
t('aiCall 同 prompt 在途去重（切片真实执行）', () => {
  const a = content.indexOf('const aiCallInFlight');
  const b = content.indexOf('// 浮动结果卡片', a);
  assert.ok(a >= 0 && b > a, '切片锚点');
  let sends = 0; const callbacks = [];
  const ctx = {
    t: (s) => s,
    L3: (zh) => zh,
    ctxInvalidated: () => false,
    ctxReloadCard: () => {},
    aiErrorHint: () => '',
    chrome: { runtime: { lastError: null, sendMessage: (msg, cb) => { sends++; callbacks.push(cb); } } },
    setTimeout, clearTimeout,
  };
  vm.createContext(ctx);
  vm.runInContext(content.slice(a, b) + '\n;globalThis.__aiCall = aiCall;', ctx);
  const results = [];
  ctx.__aiCall('sys', 'user', (out, err) => results.push(['first', out, err]));
  ctx.__aiCall('sys', 'user', (out, err) => results.push(['dup', out, err]));
  ctx.__aiCall('sys', 'other', (out, err) => results.push(['other', out, err]));
  assert.strictEqual(sends, 2, '同 prompt 只发一次，不同 prompt 并行');
  assert.ok(results.some((r) => r[0] === 'dup' && /还在生成中/.test(r[2])), '重复触发明示在途');
  callbacks[0]({ ok: true, text: 'done' });
  assert.ok(results.some((r) => r[0] === 'first' && r[1] === 'done'));
  // 完成后同 prompt 可再发（真重试）
  ctx.__aiCall('sys', 'user', () => {});
  assert.strictEqual(sends, 3, '完成后释放，可重试');
});
t('生成钮真禁用防键盘重入（aiGenerate/idea/regen/idea卡）', () => {
  assert.ok((content.match(/disabled = true; .*aria-busy/g) || []).length >= 4);
  assert.ok(content.includes("btn.disabled = false; btn.removeAttribute('aria-busy');"));
  assert.ok(content.includes('if (btn && btn.disabled && /生成中/.test(btn.textContent'));
});
t('备份导出/导入 busy 防重复、完成释放', () => {
  assert.ok(options.includes('let dataBusy = false'));
  assert.ok(options.includes("['expBtn', 'impBtn'].forEach"));
  assert.ok((options.match(/setDataBusy\(false/g) || []).length >= 6, '各失败/取消/完成路径都释放');
  assert.ok(read('src/options.html').includes('id="dataStats" role="status" aria-live="polite"'));
});

console.log('\n== 错误恢复：不卡死 + 重试入口 ==');
t('AI 写稿 run 抛错收尾 busy/loading', () => {
  assert.ok(front.includes('try { await runInner(); } catch (e)'));
  assert.ok(front.includes("try { finishBusy('error'); }"));
});
t('拆解失败有重试+关闭入口', () => {
  assert.ok(front.includes('id="xfBdRetry"') && front.includes('id="xfBdClose2"'));
  assert.ok(front.includes('openBreakdown(breakdownCtx.source, breakdownCtx.insight, sourceEl)'));
});
t('海报生成失败有真重试且 catch 同步收尾', () => {
  assert.ok(poster.includes("rb.setAttribute('data-xsp', 'redraw')"));
  assert.ok(poster.includes('startDraw().then'));
  assert.ok(poster.includes('existingRb.disabled = false'), '重试再失败按钮重新启用');
});
t('榜单刷新失败保留缓存、文案不双前缀', () => {
  assert.ok(xrank.includes('var hasCache ='));
  assert.ok(xrank.includes('error[bucket] && !hasCache'));
  assert.ok(!xrank.includes("t('榜单加载失败：') + error[bucket]"));
});
t('ai-sprite generate finally 恢复', () => {
  assert.ok(sprite.includes('} finally {'));
  assert.ok(sprite.includes('runWasFocused'));
});
t('aiCall 130s 兜底收尾不永久卡在途', () => {
  assert.ok(content.includes('}, 130000);'));
  assert.ok(content.includes('AI 响应超时'));
});

console.log('\n== 键盘全流程：焦点交接/回退 ==');
t('翻译成功/收起/失败焦点交接', () => {
  assert.ok(translate.includes('btnWasFocused'));
  assert.ok(translate.includes("body.querySelector('.xam-tr-copy')"));
  assert.ok(translate.includes('focusInBody'));
});
t('导入面板打开进链接框、关闭回入口钮、收起回交', () => {
  assert.ok(artImport.includes("panel.querySelector('#xam-art-url').focus"));
  assert.ok(artImport.includes('panel.contains(document.activeElement)'));
  assert.ok(artImport.includes("panel.querySelector('.xam-art-body').contains(document.activeElement)"));
});
t('精灵抽屉关闭回焦切换条（不 blur）', () => {
  assert.ok(front.includes('bar.focus({ preventScroll: true })'));
  assert.ok(!front.includes('document.activeElement.blur()'));
});
t('工作台同步钮/曝光同步回焦', () => {
  assert.ok(workbench.includes('syncBtnWasFocused'));
  assert.ok(workbench.includes('expWasFocused'));
});
t('深度解读重新解读失败/成功回焦', () => {
  assert.ok(deepRead.includes('refreshWasFocused'));
});
t('追踪成功通知链回焦触发钮', () => {
  assert.ok(tracking.includes('returnFocus'));
  assert.ok(tracking.includes('focus:returnFocus?.isConnected?returnFocus:null'));
});
t('设置页禁用钮恢复回焦 + 快捷键录制回焦清除钮', () => {
  assert.ok(options.includes("$('panelHotkeyClear').focus()"));
  assert.ok(!options.includes("$('panelHotkey').blur()"));
  assert.ok(options.includes('rvWasFocused'));
});
t('弹窗主页签 roving+方向键、子页签 aria-pressed+roving', () => {
  assert.ok(popup.includes('b.tabIndex = on ? 0 : -1'));
  assert.ok(popup.includes("['ArrowLeft', 'ArrowRight', 'Home', 'End']"));
  assert.ok(popup.includes('wireSubtabs'));
  assert.ok(popup.includes("x.setAttribute('aria-pressed'"));
  assert.ok(popup.includes("$('#qPanelHotkeyClear').focus()"));
});
t('composer 按钮焦点环补齐 + AI 菜单焦点底色', () => {
  assert.ok(content.includes('.xam-polish-btn:focus-visible,.xam-eval-btn:focus-visible,.xam-undo-btn:focus-visible'));
  assert.ok(content.includes("it.addEventListener('focus'"));
});
t('src 内 xguru.org 请求保持零', () => {
  const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]);
  const hits = walk(path.join(ROOT, 'src')).filter((f) => f.endsWith('.js'))
    .filter((f) => fs.readFileSync(f, 'utf8').includes('xguru.org'));
  assert.deepStrictEqual(hits, []);
});

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
