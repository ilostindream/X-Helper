/* 回归：详情页内联回复框对齐原版 XGuru（Stone 截图：评价悬在回复上方、
 * 四按钮挤在编辑框上方、书签数 32 重复）。原版出处：
 * main.js FEED_BTN_CSS/.xguru-inline-reply + injectInlineReplyButtons，
 * copilot.js findInlineReplyComposerTargets（爬横向 flex 父级插发送左侧）。 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8');
let pass = 0, fail = 0;
const ok = (name, fn) => { try { fn(); pass++; console.log('  ✓ ' + name); } catch (e) { fail++; console.log('  ✗ ' + name + ' — ' + e.message); } };

const content = read('content.js');
const i18n = require('./helpers/i18n.js').virtualSource();
const wb = read('workbench.js');
const wcore = read('workbench-core.js');

ok('帮我评价按钮照原版：MASCOT_MINI+h32+padding0/8+margin-right8+13/700+灰字', () => {
  const seg = content.slice(content.indexOf('function decorateExtraBtns'), content.indexOf('function decorateAiBtn'));
  assert.ok(seg.includes('MASCOT_MINI_SVG'), 'original mini mascot');
  assert.ok(seg.includes("t('帮我评价')"), 'label 帮我评价 not 评价');
  assert.ok(seg.includes("t('用蓝V小精灵帮我评价')"), 'aria original');
  assert.ok(seg.includes('height:32px;padding:0 8px'), 'h32 pad 0 8');
  assert.ok(seg.includes('margin-left:auto;margin-right:8px'), 'margins original');
  assert.ok(seg.includes('font-size:13px;font-weight:700'), '13/700');
  assert.ok(seg.includes('xam-inline-reply-btn'), 'inline class');
});

ok('hover/active 照原版 FEED_BTN_CSS', () => {
  assert.ok(content.includes(".xam-eval-btn:hover{background:rgba(29,155,240,.10)!important;color:#1d9bf0!important;}"), 'hover');
  assert.ok(content.includes('.xam-eval-btn:active{transform:scale(.96);}'), 'active scale');
  assert.ok(content.includes('transition:background-color .15s ease,color .15s ease,transform .1s ease'), 'transition durations');
});

ok('落点：爬横向 flex 父级插发送按钮同排左侧，不再塞 toolBar 纵向容器', () => {
  const seg = content.slice(content.indexOf('function placeEvalBtn'), content.indexOf('function decorateToolbars'));
  assert.ok(seg.includes('isHorizFlexEl(parent)'), 'climb to horizontal flex');
  assert.ok(seg.includes('insertParent.insertBefore(ev, insertNode)'), 'insert before send node');
  assert.ok(!content.includes("actions.className = 'xam-composer-actions'"), 'no actions wrapper creation');
});

ok('详情页内联框只有帮我评价，四按钮摘除；弹窗/发帖框保留四按钮', () => {
  const seg = content.slice(content.indexOf('function decorateToolbars'), content.indexOf('function decorateExtraBtns'));
  assert.ok(seg.includes('inlineDetail'), 'inline detail branch');
  assert.ok(seg.includes("tweetButtonInline"), 'inline submit gate');
  assert.ok(seg.includes('.xam-undo-btn,.xam-polish-btn,.xam-a2e-btn,.xam-ai-btn,.xam-composer-row'), 'remove four buttons inline');
  assert.ok(seg.includes("decorateExtraBtns(bar, 'reply', true)"), 'only eval inline');
  assert.ok(seg.includes('aiSpriteTweetEntry === false'), 'gated by entry toggle like original copilotFeedBtn');
});

ok('权限行只认真权限文案，防内联框误挂编辑框上方', () => {
  assert.ok(content.includes('所有人可以回复|Everyone can reply|Who can reply|回复权限'), 'genuine permission row only');
});

ok('点击打开写作面板回复任务并绑内联框（原版 openCopilotForSource reply）', () => {
  const seg = content.slice(content.indexOf('function openInlineReplyWriting'), content.indexOf('function aiEvaluateParent'));
  assert.ok(seg.includes("task: 'reply'"), 'reply task');
  assert.ok(seg.includes('inlineComposerEl: bar ? composerBoxOf(bar) : null'), 'bind inline composer');
  assert.ok(seg.includes('source.isReply = true'), 'isReply');
  assert.ok(content.includes('else openInlineReplyWriting(bar2, extraEl);'), 'click routed');
});

ok('书签数：X 原生已显示时不重复挂（截图 32 上下各一个）', () => {
  const seg = content.slice(content.indexOf('function bookmarkCountMark'), content.indexOf('一键转发到新浪微博'));
  assert.ok(seg.includes('nativeTxt'), 'native count check');
  assert.ok(seg.includes("if (/\\d/.test(nativeTxt))"), 'skip when native present');
});

ok('三语：帮我评价 en=Reply（原版）+ aria 齐全', () => {
  assert.ok(i18n.includes('"帮我评价": "Reply"'), 'en Reply');
  assert.ok(i18n.includes('"用蓝V小精灵帮我评价": "Reply with X Helper Copilot"'), 'en aria');
  assert.ok(i18n.includes('"用蓝V小精灵帮我评价": "Copilotで返信を手伝う"'), 'ja aria');
});

ok('头部徽章：认证账号/未认证二选一常显（Stone 定）', () => {
  assert.ok(wb.includes('id="xwbVbadgeText">'), 'shell badge');
  assert.ok(wb.includes("t(isVerified ? '认证账号' : '未认证')"), 'binary by verified state');
  assert.ok(wcore.includes('me.verified === true'), 'author verified flag honored');
  assert.ok(i18n.includes('"未认证": "Not verified"') && i18n.includes('"未认证": "未認証"'), '未认证 en/ja');
});

ok('流速悬浮卡补原版三块：公式行/来源行/互动率区块，六格保留', () => {
  const tt = read('tooltip-core.js');
  assert.ok(tt.includes('xam-tt-formula') && tt.includes('xam-tt-source') && tt.includes('xam-tt-eng'), 'three blocks rendered');
  assert.ok(tt.indexOf('c.formula') < tt.indexOf('if (c.score)'), 'formula before score');
  assert.ok(tt.indexOf('c.eng') > tt.indexOf('xam-tt-grid'), 'eng after six cells');
  assert.ok(content.includes('次曝光 ÷ ') && content.includes('+ageH.toFixed(2)'), 'views ÷ hours formula');
  assert.ok(content.includes('按 X 原帖的曝光和互动数据估算'), 'source line');
  assert.ok(content.includes('互动量 ÷ 曝光量 × 100%'), 'eng formula');
  assert.ok(content.includes('次收藏，不计入互动率'), 'bookmarks excluded note');
  assert.ok(content.includes('rows: []'), 'six cells kept');
});

console.log('inline reply align: ' + pass + ' pass, ' + fail + ' fail');
console.log('结果: ' + pass + ' 通过, ' + fail + ' 失败');
process.exit(fail ? 1 : 0);
