const fs = require('fs'); const assert = require('assert');
const wb = fs.readFileSync('src/workbench.js', 'utf8');
const inj = fs.readFileSync('src/inject.js', 'utf8');
const opt = fs.readFileSync('src/options.js', 'utf8');
const optHtml = fs.readFileSync('src/options.html', 'utf8');
const css = fs.readFileSync('src/workbench.css', 'utf8');
const WC = require('../src/workbench-core.js');
let n = 0; const ok = (c, m) => { assert(c, m); n++; };

// 借势写悬浮强制上方显示，不因下方空间更大翻到下方
ok(!wb.includes('data-xwb-tip-side'), 'v1.9.260 无强制上方');
ok(!wb.includes('data-xwb-tip-side'), 'placement 原版公式');
// MAIN 通道 nonce 首 arm 胜出（巡检/对标/热点），页面脚本不能换 nonce
for (const v of ['rvNonce', 'bmNonce', 'hotNonce']) {
  ok(inj.includes('if (!' + v + ' && typeof d.nonce'), v + ' first-arm-wins');
  ok(!inj.includes("if (typeof d.nonce === 'string' && d.nonce) " + v + ' ='), v + ' no bare re-arm');
}
// 倒计时「今天」按设置时区，不用 UTC
ok(wb.includes('tzOffsetMin(Date.now()) * 60000'), 'workbench today in settings tz');
ok(opt.includes('window.XAM.Timezone.dayKey(Date.now(),zone)'), 'options today in settings tz');
// options 页悬浮属性与 tip.js 一致（data-xam-tip），不再有永不显示的 data-xam-tt
ok(!optHtml.includes('data-xam-tt='), 'options no dead tt attr');
ok((optHtml.match(/data-xam-tip=/g) || []).length >= 3, 'options tip attrs present');
// 热帖四按钮单行右对齐、同高同内距同图标盒
ok(css.includes('justify-content:flex-end;align-items:center;margin:6px 0 0;gap:6px;flex-wrap:nowrap;min-height:22px'), 'four buttons one row');
ok(css.includes('.xwb-pick .xwb-rowfoot .xwb-chip-xs{height:22px;padding:0 8px;font-size:11px'), 'four buttons 22px chip-xs原版');
ok(css.includes('.xwb-pick .xwb-rowfoot .xwb-chip-xs.pri{padding:0 8px}'), 'pri same padding');
for (const a of ['hot-less', 'bench-add-h', 'topic-toggle', 'data-act="draft"']) ok(wb.includes(a), 'button ' + a);
// 起势热帖弹窗坐标尺寸：328宽贴面板14px、精灵-44/40/66x60、跟随重算
ok(css.includes('.xwb-hotpeek{position:relative;display:flex;flex-direction:column;width:328px;max-width:calc(100vw - 24px);max-height:calc(100vh - 100px);box-sizing:border-box;padding:14px'), 'hotpeek 328');
ok(css.includes('.xwb-hotpeek-sprite{position:absolute;top:-44px;right:40px;width:66px;height:60px'), 'hotpeek sprite');
ok(wb.includes('function positionHotPeek()') && wb.includes('G.XAM.isScrolling()) return; positionHotPeek(); }, 250)') /* r32d 滚动期跳过定位 */, 'hotpeek follows panel');
ok(!css.includes('.xwb-hotpeek-wrap{position:fixed;top:104px'), 'hotpeek no center placement');
// 热点左下角热帖个数：共 N 条热帖 + 状态点
ok(wb.includes("'共 ' + hotTotalCount + ' 条热帖'"), 'hot footer count'); // 第28轮D view.js:715 整句 L3
ok(wb.includes('hotTotalCount = r.items.length;'), 'hot total from pool');
ok(css.includes('.xwb-sync-st.st-busy i{background:var(--blue);animation:xwb-sync-pulse 1s'), 'busy dot pulse');
// 底部回复占比逻辑：窗口>=now-7d、阈值15%、转推不计
{
  const now = Date.parse('2026-12-16T00:00:00Z');
  const mk = (id, kind, views, ageD) => ({ id, kind, views, authorHandle: 'me', createdAt: now - ageD * 86400000, text: 'x' });
  const r = WC.buildHitPosts([mk('1','reply',300,1), mk('2','post',500,1), mk('3','rt',200,1), mk('4','reply',9999,8)], 'me', now, { days: 7 });
  ok(Math.abs(r.replyShare - 0.375) < 1e-9, 'reply share 300/(300+500) rt excluded');
  ok(css.includes('.xwb-card .xwb-hitreply{margin-top:6px;padding:6px 8px;border-radius:8px'), 'hint style');
}
// 选题标题悬浮动效：整行 hover 边框/底色/标题变蓝/去写稿填蓝，.15s
ok(css.includes('.xwb-topicrow:hover,.xwb-topicrow:focus-within{border-color:rgba(29,155,240,.5);background:rgba(59,130,246,.12)}'), 'topic row hover');
ok(css.includes('transition:border-color .15s ease,background .15s ease'), 'topic hover transition');
ok(css.includes('.xwb-topicrow:hover .xwb-topic-go{background:var(--blue);color:#fff}'), 'topic go fills on row hover');
ok(wb.includes('class="xwb-topicrow" data-act="topic-draft"'), 'topic row clickable');
// 设置单字段 patch 走乐观锁；引擎卡悬浮/点击反馈可达
ok(wb.includes('saveSettings({ workbenchHotFilter: v, hotFilterV: 3 })') && wb.includes('G.XAM.settings.saveSettings(patch'), 'settings patch route');
ok(!wb.includes('disabled aria-disabled'), 'engine card hover reachable');
console.log('gapfill70 ' + n + '/' + n);
