/* 回归：爆款拆解独立弹窗（加载动画/四段卡/底栏）+ 分析历史悬浮菜单 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const js = fs.readFileSync(path.join(__dirname, '..', 'src', 'workbench.js'), 'utf8');
const css = fs.readFileSync(path.join(__dirname, '..', 'src', 'workbench.css'), 'utf8');
const i18n = fs.readFileSync(path.join(__dirname, '..', 'src', 'i18n-core.js'), 'utf8');
let pass = 0, fail = 0;
const ok = (name, fn) => { try { fn(); pass++; console.log('  ✓ ' + name); } catch (e) { fail++; console.log('  ✗ ' + name + ' — ' + e.message); } };

ok('拆解弹窗 portal+aria-modal+Esc/遮罩关闭', () => {
  assert.ok(js.includes("bmBreakPortal.className = 'xwb-break-portal'"));
  assert.ok(js.includes('class="xwb-break-modal" role="dialog" aria-modal="true"'));
  assert.ok(js.includes("modal.classList.contains('xwb-break-modal')"));
  assert.ok(js.includes("if (act === 'backdrop') { if (ev.target === el) closeBreakdown();"));
});
ok('加载动画：精灵浮动+三点+四卡骨架 shimmer', () => {
  assert.ok(js.includes('xwb-break-loading') && js.includes('xwb-break-dots') && js.includes('xwb-skel-line'));
  assert.ok(css.includes('@keyframes xwb-break-bob') && css.includes('@keyframes xwb-skel'));
  assert.ok(css.includes('prefers-reduced-motion:reduce') && css.includes('.xwb-break-mascot'));
});
ok('四段结构卡片错峰入场', () => {
  assert.ok(js.includes("[['hook', t('钩子')], ['why', t('为什么能爆')], ['formula', t('结构公式')], ['reuse', t('可复用切入')]]"));
  assert.ok(js.includes('xwb-break-card" style="animation-delay:'));
});
ok('底栏四按钮：复制/重新拆解/关闭/借势写，加载禁用', () => {
  ['copy', 'retry', 'close', 'borrow'].forEach((a) => assert.ok(js.includes('data-break="' + a + '"'), a));
  assert.ok(js.includes('class="primary" data-break="borrow"'));
  assert.ok(js.includes("(done ? '' : ' disabled')"));
});
ok('缓存命中直接开弹窗、失败进 error 态可重试', () => {
  assert.ok(js.includes("bmBreak = { handle, id, state: 'done' }; renderBreakdown(); return;"));
  assert.ok(js.includes("bmBreak.state = 'error'"));
  assert.ok(!js.includes('class="xwb-bminsight"'), 'inline expansion removed');
});
ok('分析历史悬浮菜单：定位/aria/恢复/撤销/失败不入历史/保输入', () => {
  assert.ok(css.includes('.xwb-analysis-hist{position:absolute'));
  assert.ok(js.includes('aria-haspopup="menu" aria-expanded='));
  assert.ok(js.includes("act === 'hist-restore'"));
  assert.ok(js.includes("showUndo(t('已删除对话')"));
  assert.ok(js.includes('if (ok && out) { askHistory ='));
});
ok('新文案三语齐全', () => {
  assert.ok(i18n.includes('"爆款拆解": "Viral breakdown"') && i18n.includes('"重新拆解": "Dissect again"'));
  assert.ok(i18n.includes('"爆款拆解": "バズ投稿の分解"') && i18n.includes('"重新拆解": "もう一度分解"'));
});
console.log('gapfill50: ' + pass + ' pass, ' + fail + ' fail');
process.exit(fail ? 1 : 0);
