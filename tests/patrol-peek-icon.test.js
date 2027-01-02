/* 回归：巡检提醒卡图标对齐原版（Stone 实机：信封+云+绿勾太难看）。
 * 原版出处：upstream view.js renderReplyGuardPeek（.cp-bubble.rg-peek 内
 * .cp-mascot MASCOT_CLOUD_SVG）、styles.js .cp-bubble/.cp-mascot/.cp-top/
 * .cp-why/.cp-x/.rg-peek-meta/.cp-foot/.cp-btn.pri、ICONS.bellOff。 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
let pass = 0, fail = 0;
const ok = (name, fn) => { try { fn(); pass++; console.log('  ✓ ' + name); } catch (e) { fail++; console.log('  ✗ ' + name + ' — ' + e.message); } };

const rv = read('src/reply-review.js');
const css = read('src/reply-review.css');

ok('探头只渲染原版云朵精灵，无信封绿勾', () => {
  assert.ok(rv.includes('function peekSpriteHtml() { return spriteHtml(); }'));
  assert.ok(!rv.includes('xam-rv-peek-env') && !rv.includes('xam-rv-peek-body'));
  assert.ok(!css.includes('xam-rv-peek-env') && !css.includes('xam-rv-peek-body'));
});
ok('精灵坐标尺寸对齐原版 cp-mascot', () => {
  assert.ok(css.includes('.xam-rv-peek-sprite{position:absolute;top:-44px;right:40px;width:66px;height:60px;pointer-events:none;z-index:7}'));
  assert.ok(css.includes('.xam-rv-peek-sprite .cp-mascot-svg') && css.includes('animation:cp-peek 3.2s ease-in-out infinite'));
});
ok('卡片对齐原版 cp-bubble（328/16/14/阴影/xp-pop 入场）', () => {
  assert.ok(css.includes('.xam-rv-peek{position:relative;width:328px;max-width:calc(100vw - 24px);padding:14px;box-sizing:border-box;border-radius:16px'));
  assert.ok(css.includes('box-shadow:0 12px 34px rgba(0,0,0,.22),0 0 0 1px var(--line,#eff3f4);animation:xp-pop .2s cubic-bezier(.2,.8,.2,1)'));
});
ok('标题/关闭/副行/底栏对齐原版', () => {
  assert.ok(css.includes('.xam-rv-peek-why{font-size:12px;font-weight:600;line-height:1.45'));
  assert.ok(css.includes('.xam-rv-x{width:24px;height:24px'));
  assert.ok(css.includes('.xam-rv-peek-sub{display:flex;align-items:center;justify-content:space-between;gap:8px;margin:2px 0 4px;color:var(--mute,#536471);font-size:11.5px}'));
  assert.ok(css.includes('.xam-rv-peek-foot{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-top:10px}'));
  assert.ok(css.includes('.xam-rv-primary{border:0;border-radius:999px;background:#1d9bf0;color:#fff;height:30px;padding:0 13px;font-weight:700;font-size:12px'));
});
ok('免打扰为自绘铃铛 cp-bell-ic 13px', () => {
  assert.ok(rv.includes('<svg class="cp-bell-ic" viewBox="0 0 24 24" width="13" height="13"'));
  assert.ok(rv.includes('cp-bell-body') && rv.includes('cp-bell-slash'));
  assert.ok(!rv.includes('xam-rv-mute-ico'));
});

console.log('结果: ' + pass + ' 通过, ' + fail + ' 失败');
process.exit(fail ? 1 : 0);
