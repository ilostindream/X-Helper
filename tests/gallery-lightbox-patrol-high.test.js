/* gallery 灯箱 + 巡检高频档（深对齐第二轮 B区，对照商店版 0.1.26
 * src/content/gallery.js、view.js renderMediaBlock/renderPhotoRail/
 * renderPhotoPager/freqChoices、core/reply-guard.js PEEK_PROFILES） */
'use strict';
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
let pass = 0, fail = 0;
function t(name, fn) {
  try { fn(); pass++; } catch (e) { fail++; console.log('FAIL', name, '-', e.message); }
}
const ok = (cond, msg) => assert.ok(cond, msg);

/* ---- 巡检高频档：core 行为 ---- */
const R = require(path.join(ROOT, 'src/reply-review-core.js'));
const NOW = 1800000000000;
const TODAY = '2027-01-15';
t('normFreq 三档归一化', () => {
  assert.strictEqual(R.normFreq('high'), 'high');
  assert.strictEqual(R.normFreq('low'), 'low');
  assert.strictEqual(R.normFreq('normal'), 'normal');
  assert.strictEqual(R.normFreq('x'), 'normal');
  assert.strictEqual(R.normFreq(undefined), 'normal');
});
t('PEEK_PROFILES 数值照原版', () => {
  assert.strictEqual(R.PEEK_PROFILES.high.cooldownMs, 30 * 60000);
  assert.strictEqual(R.PEEK_PROFILES.normal.cooldownMs, 60 * 60000);
  assert.strictEqual(R.PEEK_PROFILES.low.cooldownMs, 4 * 3600000);
});
t('高频 30 分钟冷却（默认间隔 60 不吃掉高频）', () => {
  const s = { replyReviewFreq: 'high', replyReviewIntervalMinutes: 60, replyReviewDailyLimit: 4 };
  assert.strictEqual(R.canPeek({ lastPeekAt: NOW - 29 * 60000 }, s, NOW, TODAY), false);
  assert.strictEqual(R.canPeek({ lastPeekAt: NOW - 30 * 60000 }, s, NOW, TODAY), true);
});
t('高频无每日上限（原版只有冷却）', () => {
  const s = { replyReviewFreq: 'high', replyReviewDailyLimit: 1 };
  assert.strictEqual(R.canPeek({ peekDay: TODAY, peekCount: 20, lastPeekAt: NOW - 31 * 60000 }, s, NOW, TODAY), true);
});
t('normal/low 旧语义不变（间隔只能收紧、每日上限生效）', () => {
  assert.strictEqual(R.canPeek({ lastPeekAt: NOW - 59 * 60000 }, { replyReviewFreq: 'normal', replyReviewIntervalMinutes: 15 }, NOW, TODAY), false);
  assert.strictEqual(R.canPeek({ lastPeekAt: NOW - 119 * 60000 }, { replyReviewFreq: 'normal', replyReviewIntervalMinutes: 120 }, NOW, TODAY), false);
  assert.strictEqual(R.canPeek({ peekDay: TODAY, peekCount: 1 }, { replyReviewFreq: 'low' }, NOW, TODAY), false);
  assert.strictEqual(R.canPeek({ lastPeekAt: NOW - 239 * 60000 }, { replyReviewFreq: 'low', replyReviewIntervalMinutes: 15 }, NOW, TODAY), false);
});
t('高频仍受自动开关/免打扰约束', () => {
  assert.strictEqual(R.canPeek({}, { replyReviewFreq: 'high', replyReviewAuto: false }, NOW, TODAY), false);
  assert.strictEqual(R.canPeek({ mutedUntil: NOW + 60000 }, { replyReviewFreq: 'high' }, NOW, TODAY), false);
});

/* ---- 巡检高频档：设置与 UI 接线 ---- */
const settings = read('src/settings.js');
const wb = read('src/workbench.js');
const wcss = read('src/workbench.css');
t('settings 归一化保留 high', () => {
  ok(settings.includes("s.replyReviewFreq = PEEK_FREQS.includes(s.replyReviewFreq)"), 'settings norm');
});
t('工作台巡检设置三档（原版 freqChoices 文案）', () => {
  ok(wb.includes("segRow('巡检提醒频率', 'replyReviewFreq', [['high', '高频（间隔 30 分钟）'], ['normal', '正常（间隔 1 小时）'], ['low', '低打扰（间隔 4 小时）']])"), '三档 seg');
  ok(wb.includes("patrolDraft.replyReviewFreq = v === 'high' || v === 'low' ? v : 'normal'"), 'handler 接受 high');
  ok(wb.includes("['replyReviewFreq', (v) => (v === 'high' || v === 'low' ? v : 'normal'), src.replyReviewFreq]"), 'openPatrolSettings norm');
  ok(wb.includes("['replyReviewFreq', pickStr(['high', 'low'], 'normal'), ns.replyReviewFreq]"), 'openPanelSettings 草稿从 normed 设置构造（第七轮 B）');
});
t('设置页高频提示 + 恢复正常频率条（原版 rgHints/set-freq-bar）', () => {
  ok(wb.includes("'巡检提醒至少间隔 30 分钟'") && wb.includes("'巡检提醒至少间隔 4 小时'"), 'hint');
  ok(wb.includes("'当前为高频巡检'") && wb.includes("'当前为低打扰巡检频率'"), 'freq bar 文案');
  ok(wb.includes("'set-rg-freq-normal', L3('恢复正常频率'") && wb.includes("a === 'set-rg-freq-normal'"), '恢复动作接线');
  ok(wcss.includes('@media (max-width:460px){.xwb-patrol-seg{white-space:normal'), '窄屏换行');
});

/* ---- gallery 灯箱 ---- */
const front = read('src/ai-sprite-front.js');
const fcss = read('src/ai-sprite-front.css');
t('来源卡：照片 button 灯箱 / 视频 a 原帖 / >3 pager / data-post', () => {
  ok(front.includes("if (!video) return '<button type=\"button\" class=\"xf-gallery-item\""), '照片 button');
  ok(front.includes("'<a class=\"xf-gallery-item is-video\" href=\"'"), '视频 a');
  ok(front.includes("'<div class=\"xf-gallery-item is-video\""), '无链接视频 div');
  ok(front.includes('items.length > 3') && front.includes('class="cp-pager"'), 'pager >3');
  ok(front.includes("'<div class=\"xf-gallery\" data-post=\"'"), 'gallery data-post');
});
t('草稿图：button.cp-gallery-item + data-post/data-name + cp-gallery cp-choices', () => {
  ok(front.includes("'<div class=\"cp-photo-candidate\"><button type=\"button\" class=\"cp-gallery-item\" data-post=\"'"), '草稿 button');
  ok(front.includes("' data-name=\"' + escapeHtml(dlName)"), 'data-name');
  ok(front.includes("t('放大查看')"), 'aria 放大查看');
  ok(front.includes("'<div class=\"cp-gallery cp-choices\">"), 'choices 容器');
});
t('bindGallery：灯箱/预览/分页/长图/200ms 悬浮数值照原版', () => {
  ok(front.includes("dialog.className = 'cp-lightbox'") && front.includes('dialog.showModal()'), 'dialog 灯箱');
  ok(front.includes("t('原图预览')") && front.includes("t('打开原帖播放')") && front.includes("t('图片未能加载')"), '灯箱文案');
  ok(front.includes('stage.classList.toggle(\'detail\')'), '点图 detail 放大');
  ok(front.includes("ev.key === 'ArrowRight'"), '方向键切换');
  ok(front.includes('Math.min(440, onLeft ? left : right)'), '预览宽 ≤440');
  ok(front.includes('Math.min(640, window.innerHeight - 24)'), '预览高 ≤640');
  ok(front.includes('width < 150 || height < 120'), '预览最小 150×120');
  ok(front.includes('setTimeout(() => { hover = galleryPreview(tile); }, 200)'), '悬浮 200ms');
  ok(front.includes('img.naturalHeight > 2 * img.naturalWidth'), '长图 tall');
  ok(front.includes("closest('.cp-pager button')"), 'pager 点击');
  ok(front.includes('bindGallery();'), 'bind 接线');
  ok(front.includes("document.querySelector('dialog.cp-lightbox[open]')"), 'modal 时面板 Esc/Tab 不插手');
  ok(front.includes('ev.deltaMode === 1 ? ev.deltaY * 16 : ev.deltaY'), '滚轮行模式 ×16');
});
t('gallery CSS 数值照原版 styles.js', () => {
  ok(fcss.includes('.cp-lightbox::backdrop{background:rgba(5,10,16,.93)}'), 'backdrop');
  ok(fcss.includes('.cp-lightbox button{border:0;padding:0;border-radius:50%;width:36px;height:36px;background:#ffffff24'), '灯箱钮');
  ok(fcss.includes('.cp-pager button{width:24px;height:22px'), 'pager 钮');
  ok(fcss.includes('.cp-hover-preview{z-index:60') || fcss.includes('.cp-hover-preview{position:fixed;z-index:60'), 'hover z60');
  ok(fcss.includes('max-height:min(640px,calc(100vh - 24px))'), 'hover 图高');
  ok(fcss.includes('button.xf-gallery-item{flex:0 0 min(80px,29%)'), 'button 图块 flex 重置');
  ok(fcss.includes('.xf-rail:has(> :nth-child(4):last-child) .xf-gallery-item{flex-basis:27%;height:72px}'), '4 图矮屏');
});

/* ---- i18n ---- */
const i18n = require('./helpers/i18n.js').virtualSource();
t('新文案 en/ja 齐', () => {
  for (const k of ['高频（间隔 30 分钟）', '正常（间隔 1 小时）', '低打扰（间隔 4 小时）',
    '巡检提醒至少间隔 30 分钟', '当前为高频巡检', '放大查看', '图片未能加载', '打开原帖播放']) {
    const n = i18n.split('"' + k + '":').length - 1;
    ok(n >= 2, k + ' 应有 en+ja 两条，实得 ' + n);
  }
});

console.log(pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
