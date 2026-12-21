'use strict';
/* 0.1.30 第二轮深挖 B 锁定（post-tracking + notification + payout-feedback
 * + mute menu，2026-12-20）：
 * 1) post-tracking background license 身份三态（已开通空 email 照常走
 *    服务端通道诚实失败/未开通·过期 subscription_inactive/绑邮箱串号
 *    account_changed）、跨账号隔离键、automatic 频控闸；
 * 2) index poll/预览门去 email（membership 门保留）；
 * 3) payout-feedback server_pending 诚实文案（不误导重试）；
 * 4) mute menu 改版对齐原版 view.js renderReminderMenu + styles.js
 *    逐值（rg peek/modal + copilot hotpeek 两处）、snooze 全局
 *    spiritPause、manage 打开设置小精灵页。 */
const fs = require('fs'), path = require('path'), assert = require('assert'), vm = require('vm');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };

(async () => {
  // ---- 1) post-tracking background 三态/隔离/频控 ----
  const loadBg = (isPro) => {
    const sandbox = { console, TextEncoder, crypto: require('crypto').webcrypto, module: { exports: {} } };
    sandbox.globalThis = sandbox;
    sandbox.XAM = { License: { isPro: () => isPro } };
    vm.createContext(sandbox);
    vm.runInContext(read('src/pro/post-tracking/background.js'), sandbox);
    return sandbox.module.exports.request;
  };
  const sender = { id: 'ext', frameId: 0, tab: { id: 1 }, url: 'https://x.com/home' };
  const browserWith = (store) => ({
    runtime: { id: 'ext' },
    storage: { local: {
      get: async (keys) => Object.fromEntries(keys.filter((k) => k in store).map((k) => [k, store[k]])),
      set: async (obj) => Object.assign(store, obj),
    } },
  });
  const apiDown = async () => { throw Object.assign(new Error('nf'), { status: 404, code: null }); };
  const msg = (over) => Object.assign({ owner: 'stone', email: '', lang: 'zh', input: { action: 'list' } }, over);

  // 已开通（license）+ 空 email：不再 login_required，走通道诚实失败
  let store = { xam_active_account_v1: 'Stone', xam_settings_v1: {} };
  let r = await loadBg(true)(msg(), sender, browserWith(store), apiDown);
  ok(r.ok === false && r.code === 'rejected', '已开通空 email 走服务端通道诚实失败（非 login_required）: ' + JSON.stringify(r));
  // 未开通/过期（isPro false、无 proActive）：subscription_inactive，不打服务端
  let apiCalled = false;
  r = await loadBg(false)(msg(), sender, browserWith(store), async () => { apiCalled = true; return { ok: true, active: true }; });
  ok(r.code === 'subscription_inactive' && !apiCalled, '未开通/过期回 subscription_inactive 且不打服务端');
  // proActive 兼容注入同样放行
  store = { xam_active_account_v1: 'stone', xam_settings_v1: { proActive: true } };
  r = await loadBg(false)(msg(), sender, browserWith(store), async () => ({ ok: true, active: true, rows: [] }));
  ok(r.ok === true && Object.keys(store).some((k) => k.startsWith('xam_post_tracking:stone:')), 'proActive 放行且 active 标记按 owner+email 哈希落盘');
  // 跨账号隔离：活跃账号不符 → account_changed
  store = { xam_active_account_v1: 'other', xam_settings_v1: {} };
  r = await loadBg(true)(msg(), sender, browserWith(store), apiDown);
  ok(r.code === 'account_changed', '跨账号隔离 account_changed');
  // 已绑邮箱账号被空 email 请求 → account_changed（防串号）
  store = { xam_active_account_v1: 'stone', xam_settings_v1: { proEmail: 'a@b.c' } };
  r = await loadBg(true)(msg(), sender, browserWith(store), apiDown);
  ok(r.code === 'account_changed', '已绑邮箱+空 email 串号拦截');
  // 绑邮箱一致 → 原版路径放行
  r = await loadBg(true)(msg({ email: 'a@b.c' }), sender, browserWith(store), async () => ({ ok: true, active: false }));
  ok(r.ok === true, '绑邮箱一致走原版路径');
  // automatic 频控：无 active 标记时 next 直接 job:null 不打服务端
  store = { xam_active_account_v1: 'stone', xam_settings_v1: {} };
  apiCalled = false;
  r = await loadBg(true)(msg({ input: { action: 'next' } }), sender, browserWith(store),
    async () => { apiCalled = true; return { ok: true, active: true, job: null }; });
  ok(r.ok === true && r.job === null && !apiCalled, 'automatic 无追踪时不打服务端（频控闸）');
  // 非字符串 email 仍 login_required（原版守卫保留）
  r = await loadBg(true)(msg({ email: null }), sender, browserWith(store), apiDown);
  ok(r.code === 'login_required', 'email 非字符串守卫保留');

  // ---- 2) index 门口径 ----
  const idx = read('src/pro/post-tracking/index.js');
  ok(idx.includes('if(polling || waiting || opening || !owner() || !host.membership.active()) return;'),
    'poll 门去 email、保留 membership');
  ok(idx.includes('if(source && host.membership.active()) {'), '预览门去 email、保留 membership');
  ok(idx.includes('root.setInterval(()=>{if(document.hidden) {checkOwner();poll()} else resume()},60000)'),
    '60s 轮询频控照原版');
  ok(read('src/pro/post-tracking/background.js').includes('running.set(key,Date.now()+45000)'),
    'automatic 45s running 闸照原版');

  // ---- 3) payout-feedback 诚实降级 ----
  const pfView = read('src/store/payout-feedback/view.js');
  ok(pfView.includes("reply?.code === 'server_pending'"), 'view 识别 server_pending');
  ok(pfView.includes('反馈通道尚未上线，暂未送达'), 'server_pending 明说未上线未送达（不误导重试）');
  ok(pfView.includes("t('提交失败，请重试'"), '真失败保留原版文案');
  ok(!read('src/store/payout-feedback/background.js').includes('fetch('), 'background 不发送不假造');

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
  ok(rr.includes("dispatchEvent(new Event('xam_open_ai_settings'))"), 'rg manage 打开设置小精灵页');
  ok(wb.includes("wbSetTab = 'sprite'"), 'copilot manage 打开设置小精灵页');
  ok(!rr.includes('今日暂不巡检') && !rr.includes('2 小时后再查'), 'rg 旧两行描述菜单已退役');
  ok(!wb.includes('今日暂时不需要') && !wb.includes('2 小时内别打扰'), 'copilot 旧两行描述菜单已退役');

  // CSS 逐值（原版 styles.js:3723-3750）
  for (const [name, css] of [['reply-review.css', read('src/reply-review.css')],
                             ['workbench.css', read('src/workbench.css')]]) {
    for (const frag of ['width: 198px', 'width:198px', 'bottom: calc(100% + 9px)', 'bottom:calc(100% + 9px)',
      'border-radius: 11px', 'border-radius:11px', 'min-height: 28px', 'min-height:28px',
      'margin: 3px 5px 3px 30px', 'margin:3px 5px 3px 30px', 'rgba(29,155,240,.09)',
      'xp-pop .14s cubic-bezier(.2,.8,.2,1)'])
      if (css.includes(frag)) { ok(true, name + ' CSS 值 ' + frag); break; }
    ok(/198px/.test(css) && /calc\(100% \+ 9px\)/.test(css) && /3px 5px 3px 30px/.test(css) &&
       /rgba\(29,155,240,\.09\)/.test(css) && /xp-pop \.14s/.test(css),
       name + ' mute menu CSS 逐值齐（198px/+9px/sep30px/open蓝晕/xp-pop.14s）');
  }

  console.log('test_align_0130_round2_b: ' + n + ' assertions passed');
})().catch((e) => { console.error(e); process.exit(1); });
