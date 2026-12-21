'use strict';
/* 0.1.30 第六轮锁定（2026-12-20，任务 B）：会员页键盘语义 + 带令牌 fetch redirect。
 * 原版出处：pro/membership/view.js:485（徽章 haspopup 三态）、
 * controller.js:248-272（粘贴/Enter 激活、激活步聚焦）、706-716（关菜单回
 * trigger）、main.js:7824/9640（dialog 原生 Esc、页内 showPro 无 Esc 分支）、
 * main.js:9652-9657（mute Esc 无焦点回送）、membership/background.js:80 与
 * local-ai/background.js:18（固定域带令牌 redirect:'error'）、
 * background.js callOpenAiCompat（BYOK 不设 redirect）。 */
const fs = require('fs'), path = require('path'), assert = require('assert');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };

{
  const s = read('src/workbench.js');
  // 激活码 Enter / 粘贴自动激活（controller.js handleKeydown/handleInput）
  ok(s.includes("if (e.target.id === 'xwbLicKey' && e.key === 'Enter') { e.preventDefault(); activateLicense(); return; }"), '激活码 Enter 激活');
  ok(s.includes("e.target.id === 'xwbLicKey' && e.inputType === 'insertFromPaste' && !e.isComposing"), '粘贴激活码自动激活');
  // Esc 焦点条件：面板内或焦点丢失才关，不抢 X 输入框；回焦分目标
  ok(s.includes('const focusLost = !document.activeElement || document.activeElement === document.body;'), 'Esc 焦点丢失判定');
  ok(s.includes('(wbSetOpen || wbMemberOpen) && root && (focusLost || root.contains(document.activeElement))'), 'Esc 焦点条件放宽');
  ok(s.includes("const back = $(wasMember ? 'xwbPro' : 'xwbSetup')"), 'Esc 会员回徽章/设置回齿轮');
  // 打开移焦到返回钮（dialog 首个可聚焦等价），焦点在页面输入框不抢
  ok(s.includes('const focusInPanel = !document.activeElement || document.activeElement === document.body || (root && root.contains(document.activeElement));'), '打开移焦前焦点判定');
  ok(s.includes("root.querySelector('[data-act=\"mem-back\"]')"), '打开移焦到返回钮');
  ok(s.includes("a === 'mem-back') { wbMemberOpen = false; wbLicMsg = ''; render(); const pb = $('xwbPro')"), '返回钮回焦 Pro 徽章');
  // Pro 徽章 aria-haspopup 对齐 view.js:485：已开通只有 expanded、未开通 dialog
  ok(s.includes("if (isPro) { el.removeAttribute('aria-haspopup'); el.setAttribute('aria-expanded', String(acctMenuOpen)); }"), '已开通徽章无 haspopup 只有 expanded');
  ok(s.includes("el.setAttribute('aria-haspopup', 'dialog'); el.removeAttribute('aria-expanded')"), '未开通徽章 haspopup=dialog');
  ok(!s.includes("el.setAttribute('aria-haspopup', 'menu')"), '徽章不再 haspopup=menu');
}
{
  const s = read('src/reply-review.js');
  // Esc 关 mute 焦点回 toggle（与 hotpeek/ai-sprite round5 同口径）
  ok(s.includes("root.querySelector('[data-rv=\"mute-toggle\"], [data-rv=\"peek-mute-toggle\"]')"), 'mute Esc 回 toggle 选择器');
  const i = s.indexOf("if (muteMenuOpen && root.querySelector('.cp-mute-menu'))");
  ok(i >= 0 && s.slice(i, i + 900).includes('tg.focus({ preventScroll: true })'), 'mute Esc 分支内回焦');
}
{
  const s = read('src/background.js');
  // 固定自有域带令牌通道 redirect:'error' 三处齐（bridge/pro/callXamProApi）
  ok(s.includes("credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer' }, opts || {})"), 'bridgeFetchJson redirect error');
  ok(s.includes("credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer', // 第二十五轮 E"), 'proFetch redirect error');
  ok(s.includes("credentials: 'omit', cache: 'no-store', redirect: 'error', referrerPolicy: 'no-referrer'"), 'callXamProApi redirect error（既有）');
  // BYOK 两处故意不设（中转站合法跳转，待拍板）：锁定现口径，拍板后改此锁
  const chat = s.slice(s.indexOf("fetch(base + '/chat/completions'"), s.indexOf("fetch(base + '/chat/completions'") + 700);
  ok(!chat.includes('redirect:'), 'BYOK chat/completions 不设 redirect（待拍板）');
  const models = s.slice(s.indexOf("fetch(base + '/models'"), s.indexOf("fetch(base + '/models'") + 400);
  ok(!models.includes("redirect: 'error'"), 'BYOK /models 不设 redirect error（待拍板）');
  ok(s.includes('redirect 故意不设 error（待 Stone 拍板）'), 'BYOK redirect 口径注释在册');
}
console.log('test_align_0130_round6_keyboard_redirect: ' + n + ' assertions ok');
