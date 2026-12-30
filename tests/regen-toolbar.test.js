/* 回归（Stone 2026-12-27 两截图）：右下角浮动条「对这条回复满意吗？换一个/
 * 一键发布」去掉；「换一个」改工具栏「重写」钮（刷新线描图标、与撤销/润色/
 * 中译英/AI写稿同排同款），只挂回复框；一键发布不进工具栏（已有 X 回复钮）。 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8');
let pass = 0, fail = 0;
const ok = (name, fn) => { try { fn(); pass++; console.log('  ✓ ' + name); } catch (e) { fail++; console.log('  ✗ ' + name + ' — ' + e.message); } };
const content = read('content.js');
const en = JSON.parse(read('i18n-en.json'));
const ja = JSON.parse(read('i18n-ja.json'));

ok('浮动条已删：无 showRegenBar/regenBarEl/满意文案', () => {
  assert.ok(!content.includes('showRegenBar') && !content.includes('regenBarEl'));
  assert.ok(!content.includes('对这条回复满意吗'));
  assert.ok(!('对这条回复满意吗？' in en) && !('🔄 换一个' in en));
  assert.ok(!('对这条回复满意吗？' in ja) && !('🔄 换一个' in ja));
});

ok('重写钮进按钮行 AI写稿旁，图标同款线描', () => {
  assert.ok(content.includes("COMPOSER_ROW_ORDER = ['.xam-undo-btn', '.xam-polish-btn', '.xam-a2e-btn', '.xam-ai-btn', '.xam-regen-btn']"));
  assert.ok(content.includes("composerActionIcon('regen')"));
  assert.ok(content.includes("regen: '<path d=\"M21 12a9 9 0 1 1-2.64-6.36\"/>"));
  const seg = content.slice(content.indexOf('function decorateRegenBtn'), content.indexOf('function decorateRegenBtn') + 700);
  assert.ok(seg.includes("t('重写')") && seg.includes('xam-act-label') && seg.includes('A2E_BTN_CSS'));
});

ok('只挂回复框：发帖框摘除，扫描常态不漏挂', () => {
  assert.ok(content.includes("if (mode === 'reply') decorateRegenBtn(bar);"));
  assert.ok(content.includes("knownMode === 'post') box0.querySelectorAll('.xam-regen-btn')"));
  assert.ok(content.includes('needRegen'));
});

ok('点击重写：沿用上次风格、防雷同避开框内现文、合成 click 不触发', () => {
  const seg = content.slice(content.indexOf('function runRegen'), content.indexOf('function runRegen') + 600);
  assert.ok(seg.includes('lastReplyStyle') && seg.includes('recentReplies') && seg.includes('aiGenerate(btn, live'));
  assert.ok(content.includes("['.xam-regen-btn', (el) => runRegen(el)]"));
  // 生成中复位恢复重写文案，不变回 AI写稿
  assert.ok(content.includes("t(regen ? '重写' : 'AI写稿')"));
});

ok('一键发布不进工具栏（已有回复钮），菜单项保留', () => {
  assert.ok(!content.includes("className = 'xam-publish-btn'"));
  assert.ok(content.includes("t('🚀 一键发布')")); // AI 菜单常驻项
});

ok('三语：重写/重新生成词条齐', () => {
  for (const k of ['重写', '重新生成']) assert.ok(k in en && k in ja, k);
  assert.strictEqual(Object.keys(en).length, Object.keys(ja).length);
});

console.log(pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
