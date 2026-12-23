'use strict';
/* 第二十六轮 C 区：content 悬浮/点击/路由
 * 出处：商店版 0.1.26 content/main.js:10126-10181 feedBtnCopy/
 * applyFeedBtnCopy 长 aria、:9479-9480 resize scheduleTimelineScan、
 * :5712-5714 copilotShadow scroll updateDraftFade、:5814-5822
 * updateDraftFade/position 全量更新、content/styles.js:3510-3512
 * .cp-text.has-more 22px 渐隐。 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8');
const content = read('content.js');
const front = read('ai-sprite-front.js');
const frontCss = read('ai-sprite-front.css');
let n = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); n++; };

/* ---- 创作钮长 aria（行为：抽 aria 三元表达式求值） ---- */
const ariaSrc = content.slice(content.indexOf('const aria = extras.length ? label'),
  content.indexOf("if (btn.getAttribute('aria-label') !== aria)"));
const ariaOf = (mode, label) => new Function('mode', 'label', 'L3', 'extras',
  ariaSrc + '; return aria;')(mode, label, (zh) => zh, []);
ok(ariaOf('reply', '帮我评价') === '用X助手帮我评价', 'reply 长 aria');
ok(ariaOf('quote', '帮我写引用贴') === '用X助手帮我写引用贴', 'quote 长 aria');
ok(ariaOf('post', '基于本文创作') === '基于本文创作', 'post aria=label（原版同）');
ok(content.includes("if (btn.getAttribute('aria-label') !== aria) btn.setAttribute('aria-label', aria);"),
  'aria 每扫核对（语言切换不滞留）');
ok(!content.includes("btn.setAttribute('aria-label', label);\n    }\n    if (btn.parentElement"),
  '旧短 aria 已除');

/* ---- resize 重扫 ---- */
ok(content.includes('applyPanelLayout(); applyRankLayout(); scheduleScan(0);'),
  'resize 防抖后 scheduleScan 重算徽章 compact/fit');

/* ---- 草稿渐隐（行为：抽 updateDraftFade） ---- */
const fadeSrc = front.slice(front.indexOf('function updateDraftFade'),
  front.indexOf('function renderDrafts()'));
const updateDraftFade = new Function(fadeSrc + '; return updateDraftFade;')();
const mkEl = (sh, ch, st) => {
  const classes = new Set();
  return { scrollHeight: sh, clientHeight: ch, scrollTop: st,
    classList: { toggle: (c, on) => { on ? classes.add(c) : classes.delete(c); },
      contains: (c) => classes.has(c) } };
};
let el = mkEl(300, 188, 0); updateDraftFade(el);
ok(el.classList.contains('has-more'), '未滚到底有渐隐');
el = mkEl(300, 188, 112); updateDraftFade(el);
ok(!el.classList.contains('has-more'), '滚到底（差 0）无渐隐');
el = mkEl(300, 188, 111); updateDraftFade(el);
ok(!el.classList.contains('has-more'), '差 1px 容差无渐隐（原版 >1）');
el = mkEl(300, 188, 110); updateDraftFade(el);
ok(el.classList.contains('has-more'), '差 2px 有渐隐');
updateDraftFade(null); ok(true, 'null 不抛');
ok(front.includes("dt.matches('.xf-carousel:not(.xf-carousel-stack) .xf-dc-text')"),
  'scroll 只更新非 stack 草稿（原版 :not(.stack)）');
ok(front.includes("box.querySelectorAll('.xf-dc-text').forEach(updateDraftFade)"),
  'renderDrafts 后全量更新渐隐');
ok(frontCss.includes('.xf-carousel:not(.xf-carousel-stack) .xf-dc-text.has-more{mask-image:linear-gradient(to bottom,#000 calc(100% - 22px),transparent)}'),
  'CSS 22px 渐隐数值原版');

console.log('round26_c_content: ' + n + ' assertions passed');
