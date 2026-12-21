/* 回归：润色（无文案二字、无 Pro 徽章）/帮我评价小图标 + 回复框按钮横排不竖排 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8');
let pass = 0, fail = 0;
const ok = (name, fn) => { try { fn(); pass++; console.log('  ✓ ' + name); } catch (e) { fail++; console.log('  ✗ ' + name + ' — ' + e.message); } };

const content = read('content.js');
const wb = read('workbench.js');
const rv = read('reply-review.js');
const front = read('ai-sprite-front.js');
const i18n = require('./helpers/i18n.js').virtualSource();

ok('精灵小图标 helper：自绘蓝云朵+巫师帽+星光，无 Pro 徽章', () => {
  assert.ok(content.includes('function feedSpiritSvg(mode)') && content.includes('FEED_SPIRITS'), 'spriteIconSvg');
  assert.ok(content.includes('xguru-feed-mascot') || read('ai-sprite-core.js').includes('xguru-feed-mascot'), 'icon class');
  assert.ok(!content.includes('proBadgeHtml'), 'no pro badge helper');
  assert.ok(!content.includes('xam-pro-badge'), 'no pro badge element');
});

ok('润色/评价常驻钮：精灵图标+润色二字，无描边胶囊、无 Pro 徽章', () => {
  const seg = content.slice(content.indexOf('function decorateExtraBtns'), content.indexOf('function decorateAiBtn'));
  assert.ok(seg.includes("feedSpiritSvg('polish')"), 'sprite icon 20px');
  assert.ok(!seg.includes('proBadge') && !seg.includes('xam-pro-badge'), 'no pro badge');
  assert.ok(seg.includes("t('润色')") && seg.includes("t('帮我评价')"), 'labels i18n');
  assert.ok(!content.includes('润色文案'), 'no 润色文案 label anywhere in content');
  assert.ok(!i18n.includes('"润色文案"'), 'orphan trilingual entries removed');
  assert.ok(i18n.includes('"润色": "Polish"') && i18n.includes('"润色": "推敲"'), '润色 en/ja');
  assert.ok(!seg.includes("+ ' Pro'"), 'no plain-text Pro suffix in label');
  assert.ok(seg.includes('b.style.cssText = A2E_BTN_CSS'), 'unified four-button css');
  assert.ok(content.includes('border-radius:999px;border:0;background:transparent;color:var(--xam-pill-fg'), 'no outline pill, theme token');
});

ok('头部创作按钮带精灵图标，不再用 ✦ 字符', () => {
  assert.ok(content.includes('feedSpiritSvg(mode)'), 'feed btn icon 22px');
  assert.ok(!content.includes("mkPill('✦ '"), 'no ✦ pill prefix');
  assert.ok(content.includes("t('帮我评价')") && content.includes("t('基于本文创作')"), 'mode labels kept');
});

ok('全站同类 ✦/✨ 字符图标清零（工作台/巡检/精灵面板改 SVG）', () => {
  assert.ok(!wb.includes("t('借势写一篇')"), 'data page bottom has no draft CTA (original ends with reply-share row)');
  assert.ok(wb.includes("ic('sparkle') + ' ' + t('官方精选包')"), 'wb preset sparkle svg');
  assert.ok(!wb.includes("t('✦ 借势写一篇')") && !wb.includes('>✦ '), 'wb no ✦ char button');
  assert.ok(!rv.includes('>✦ '), 'reply-review no ✦ char button');
  assert.ok(front.includes('✨ ') && front.includes('<i>✦</i>'), 'front ✦/✨ 为商店版原文案（开始写稿/跟随分身角标）');
});

ok('借势写一篇三语齐全', () => {
  assert.ok(i18n.includes('"借势写一篇": "Draft a post"'), 'en');
  assert.ok(i18n.includes('"借势写一篇": "記事を書く"'), 'ja');
});

ok('四按钮横排收口：nowrap 行按撤销/润色/中译英/AI写稿顺序，评价留发送左侧', () => {
  assert.ok(content.includes('function ensureComposerActions(bar)'), 'helper');
  assert.ok(content.includes('xam-composer-row'), 'row class');
  assert.ok(content.includes('function placeEvalBtn(bar, box, ev)'), 'eval placed left of send, same row');
  assert.ok(content.includes('flex-direction:row;flex-wrap:nowrap'), 'row nowrap');
  const seg = content.slice(content.indexOf('COMPOSER_ROW_ORDER'), content.indexOf('function decorateToolbars'));
  const order = ['.xam-undo-btn', '.xam-polish-btn', '.xam-a2e-btn', '.xam-ai-btn'];
  let last = -1;
  for (const sel of order) { const i = seg.indexOf(sel); assert.ok(i > last, 'order ' + sel); last = i; }
  assert.ok(seg.includes("bar.style.flexWrap = 'nowrap'"), 'toolbar no wrap');
  assert.ok(seg.includes('btns.every'), 'idempotent zero-DOM when already collected');
});

ok('decorateToolbars 每轮都收口（存量竖排按钮也会被收集）', () => {
  const seg = content.slice(content.indexOf('function decorateToolbars'), content.indexOf('function decorateExtraBtns'));
  assert.ok((seg.match(/ensureComposerActions\(bar\)/g) || []).length >= 2, 'both paths collect');
});

ok('注入位置：四按钮在权限行右端一排，找不到退工具栏，始终图标+文字', () => {
  assert.ok(content.includes('function permissionSlotOf(bar, box)'), 'permission slot finder');
  assert.ok(content.includes("margin-left:auto;white-space:nowrap"), 'row right end of permission row');
  assert.ok(content.includes('const target = slot || bar'), 'fallback to toolbar container');
  assert.ok(content.includes('box.clientWidth < 560'), 'narrow compact threshold');
  // 用户明确要求图标加文字、不是光图标：窄宽只压缩间距字号，绝不隐藏文案 span
  const seg = content.slice(content.indexOf('四按钮始终图标+文字'), content.indexOf('const have = Array.from(row.children)'));
  assert.ok(seg.includes("sp.style.display = ''"), 'label always visible');
  assert.ok(!seg.includes("display = narrow ? 'none'"), 'never icon-only');
  assert.ok(seg.includes("b.style.fontSize = narrow ? '12px' : '13px'"), 'narrow compresses font instead');
});

ok('注入位置核原版：头部单按钮模式切换+悬停引用菜单', () => {
  assert.ok(content.includes('function feedWriteBtn(art, id)'), 'feed btn');
  assert.ok(!content.includes('showFeedQuoteMenu'), 'v1.9.260 无引用悬停菜单');
  assert.ok(!content.includes('xam-detail-actions'), 'no detail dual buttons');
});

console.log('composer icons row: ' + pass + ' pass, ' + fail + ' fail');
process.exit(fail ? 1 : 0);
