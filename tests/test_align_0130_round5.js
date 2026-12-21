'use strict';
/* 0.1.30 第五轮锁定（2026-12-20）：
 * 安全：crafted 备份换 base 明示现有 Key 去向、非流式错误体脱敏、
 *   buildVoiceLines handle/name 净化；
 * 无障碍：捕获陷阱守卫（合成/dialog/shadow）、acct Esc 单层、
 *   hotpeek Esc 分层+合成守卫、xf mute aria、spirit/tip 守卫；
 * 英文态：annual decode 超时、options/popup 语言不被 html lang 劫持、
 *   巡检 modal 深色变量、post-tracking list 挂回、packs 错误码不裸露。 */
const fs = require('fs'), path = require('path'), assert = require('assert');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };

{
  const s = read('src/options.js');
  ok(s.includes('你现有的 AI Key 会保留，并将发送到上述域名'), '换 base 明示现有 Key 去向');
  const i = require('./helpers/i18n.js').virtualSource();
  ok(i.includes('your existing AI key will be kept and sent to the domain above'), '披露文案 en 词典');
  ok(i.includes('現在の AI キーは保持され'), '披露文案 ja 词典');
}
{
  const s = read('src/background.js');
  ok(/redactKey\(String\(\(j\.error/.test(s), '非流式错误体过 redactKey');
}
{
  const s = read('src/benchmarks-ui.js');
  ok(s.includes("if (!/^[a-z0-9_]{1,15}$/i.test(handle)) handle = 'unknown'"), 'buildVoiceLines handle 白名单');
  ok(/var name = String\(v\.name \|\| handle\)\.replace\(\/<{3}\[\^>\]\*>{3}\/g/.test(s), 'buildVoiceLines name 净化');
}
{
  const s = read('src/workbench.js');
  ok(s.includes("path.some((n) => n && n.tagName === 'DIALOG' && n.open)"), '陷阱处理器 dialog 让行');
  ok(s.includes('document.activeElement.shadowRoot'), '陷阱处理器 shadow 宿主让行');
  ok(/acctMenuOpen && e\.isTrusted !== false && !e\.defaultPrevented/.test(s), 'acct Esc 合成守卫');
  ok(s.includes("if (ev.isTrusted === false) return; // round5：合成 click 不触发 mute/close/draft"), 'hotpeek 合成 click 守卫');
  ok(s.includes('Esc 分层 菜单→peek'), 'hotpeek Esc 分层');
  ok(s.includes('light DOM 合成 Esc/Tab 不拽焦点'), 'spirit keydown 守卫');
  ok(!/esc\(\(proPacks && proPacks\.error\) \|\|/.test(s), 'packs 错误码不裸露');
}
{
  const s = read('src/ai-sprite-front.js');
  ok(s.includes('xf-mute-menu" role="menu" aria-label='), 'xf mute aria-label');
  ok(s.includes('xf-mm-sep" aria-hidden="true"'), 'xf mute 分隔线 aria-hidden');
}
{
  const s = read('src/annual-report-modal.js');
  ok(s.includes('Promise.race([hiEl.decode()'), 'annual decode 超时竞速');
  const i = require('./helpers/i18n.js').virtualSource();
  ok(i.includes("location.hostname"), 'detectPageLang 限 x.com');
  const c = read('src/reply-review.css');
  ok(c.includes('html[data-xam-theme="dark"] #xam-rv-root{--bg:#16181c'), '巡检深色变量');
  ok(c.includes('.xam-rv-modal{width:640px;max-width:100%;max-height:min(760px,90vh);display:flex;flex-direction:column;border-radius:18px;background:var(--bg,#fff)'), '巡检 modal 背景随主题');
  const p = read('src/pro/post-tracking/panel.js');
  ok(p.includes('if(!list.isConnected) body.appendChild(list)'), 'pt list 挂回');
}
console.log('test_align_0130_round5: ' + n + ' assertions ok');
