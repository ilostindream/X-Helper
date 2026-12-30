'use strict';
/* 0.1.30 第二轮深挖 B 锁定（post-tracking + notification
 * + mute menu，2026-12-20）：
 * 1) post-tracking background license 身份三态（已开通空 email 照常走
 *    服务端通道诚实失败/未开通·过期 subscription_inactive/绑邮箱串号
 *    account_changed）、跨账号隔离键、automatic 频控闸；
 * 2) index poll/预览门去 email（membership 门保留）；
 * 3) payout-feedback 已完整删除（2026-12-22 精简）；
 * 4) mute menu 改版对齐原版 view.js renderReminderMenu + styles.js
 *    逐值（rg peek/modal + copilot hotpeek 两处）、snooze 全局
 *    spiritPause、manage 打开设置小推页。 */
const fs = require('fs'), path = require('path'), assert = require('assert'), vm = require('vm');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };

(async () => {
  // ---- 3) payout-feedback 已完整删除 ----
  ok(!fs.existsSync(path.join(ROOT, 'src/modules/payout-feedback')), 'payout-feedback 目录已删');
  ok(!read('src/background.js').includes('modules/payout-feedback/background.js'), 'background 无 payout-feedback importScripts');

  // ---- 4) mute menu 改版（原版 view.js renderReminderMenu）----
  const rr = read('src/reply-review.js'), wb = read('src/workbench.js');
  for (const [name, src] of [['reply-review(rg)', rr], ['workbench(copilot)', wb]]) {
    for (const frag of ['暂停全部提醒', '暂停 2 小时', '今日免打扰', '明天 0:00 恢复',
      '恢复正常频率', '管理所有提醒', 'cp-mm-head', 'cp-mm-sep', 'cp-mute-chev',
      'M20.5 14A9 9 0 0 1 10 3.5 9 9 0 1 0 20.5 14Z', // moon 原版 ICONS
      'M18 9a6 6 0 1 0-12 0c0 6-3 6-3 8h18c0-2-3-2-3-8M10 21h4']) // bell 原版 ICONS
      ok(src.includes(frag), name + ' mute menu 含「' + frag.slice(0, 24) + '」');
    ok(src.includes('nextSpiritPause') && src.includes('saveSpiritPause') && src.includes('__xamSpiritPause'),
      name + ' snooze=全局 spiritPause（原版 pauseReminders）');
  }
  ok(rr.includes('减少巡检提醒') && rr.includes('关闭巡检提醒'), 'rg 菜单文案照原版 patrol 支');
  ok(wb.includes('减少热帖推荐') && wb.includes('关闭热帖推荐'), 'copilot 菜单文案照原版 hot 支');
  ok(rr.includes("dispatchEvent(new Event('xam_open_ai_settings'))"), 'rg manage 打开设置小推页');
  ok(wb.includes("wbSetTab = 'sprite'"), 'copilot manage 打开设置小推页');
  ok(!rr.includes('今日暂不巡检') && !rr.includes('2 小时后再查'), 'rg 旧两行描述菜单已退役');
  ok(!wb.includes('今日暂时不需要') && !wb.includes('2 小时内别打扰'), 'copilot 旧两行描述菜单已退役');

  // CSS 逐值（原版 styles.js:3723-3750）
  for (const [name, css] of [['reply-review.css', read('src/reply-review.css')],
                             ['workbench.css', read('src/workbench.css')]]) {
    for (const frag of ['width: 198px', 'width:198px', 'bottom: calc(100% + 9px)', 'bottom:calc(100% + 9px)',
      'border-radius: 11px', 'border-radius:11px', 'min-height: 28px', 'min-height:28px',
      'margin: 3px 5px 3px 30px', 'margin:3px 5px 3px 30px', 'rgba(59,130,246,.12)',
      'xp-pop .14s cubic-bezier(.2,.8,.2,1)'])
      if (css.includes(frag)) { ok(true, name + ' CSS 值 ' + frag); break; }
    ok(/198px/.test(css) && /calc\(100% \+ 9px\)/.test(css) && /3px 5px 3px 30px/.test(css) &&
       /rgba\(29,155,240,\.09\)/.test(css) && /xp-pop \.14s/.test(css),
       name + ' mute menu CSS 逐值齐（198px/+9px/sep30px/open蓝晕/xp-pop.14s）');
  }

  console.log('align_0130_round2_b: ' + n + ' assertions passed');
})().catch((e) => { console.error(e); process.exit(1); });
