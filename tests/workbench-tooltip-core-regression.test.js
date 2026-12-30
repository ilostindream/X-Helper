const fs = require('fs'); const assert = require('assert');
const C = require('../src/workbench-core.js');
const wb = fs.readFileSync('src/workbench.js', 'utf8');
const css = fs.readFileSync('src/workbench.css', 'utf8');
const tt = fs.readFileSync('src/tooltip-core.js', 'utf8');
const i18n = require('./helpers/i18n.js').virtualSource();
let n = 0; const ok = (c, m) => { assert(c, m); n++; };
// 悬浮壳 wide 272-326 / 基础 224-284
ok(css.includes('max-width:min(326px,calc(100vw - 16px));min-width:min(272px'), 'wide 272-326');
ok(css.includes('max-width:min(284px,calc(100vw - 16px));min-width:min(224px'), 'base 224-284');
// detail 内部数值 21/13/12/11
ok(!css.includes('.xwb-est-amt'), '无金额头');
ok(css.includes('.xwb-calc-f{margin-top:2px;padding:6px 8px;border-radius:8px;background:rgba(59,130,246,.12);color:#6cc4ff;font-size:12px;font-weight:700'), 'formula 原版数值');
ok(css.includes('background:var(--xh-blue);color:#fff'), 'step em 蓝底白字');
ok(!css.includes('.xwb-calc-t small'), '无 small');
ok(css.includes('.xwb-calc-t{'), 'step 行');
ok(css.includes('line-height:1.5}'), 'tn 行高1.5');
ok(!css.includes('.xwb-est-range'), '无 summary');
ok(!css.includes('.xwb-est-mascot'), '无吉祥物');
// 触发分类 wide: ratio/earned/expo-total/expo-verified
ok(wb.includes("'expo-share'"), 'wide 宿主原版');
ok(wb.includes('data-xwb-tip="expo-total"'), 'expo 逐元素 host');
ok(!wb.includes('data-xwb-tip="expo" tabindex="0"'), 'expo 无整卡 tip');
ok(!wb.includes('data-xwb-tip="earned"'), 'earned 无 tip');
ok(!wb.includes('function renderExpoTipPart'), 'expo part 已删');
// 排行行
ok(css.includes('.xwb-tip-layer .xwb-tip-rankrow em.r1{background:rgba(245,179,1,.18);color:#9a6700}'), 'rank r1');
ok(wb.includes("xwb-sw-rk"), 'rank class in js');
// xexp-tip 基础档
ok(css.includes('.xwb-tip-layer{position:fixed') && css.includes('min-width:min(224px'), 'tip base width (黑气泡层)');
// acct-pop
ok(css.includes('width:188px;max-width:calc(100vw - 48px);max-height:min(310px,calc(100vh - 135px))'), 'acct 188');
ok(css.includes('border-radius:12px;box-shadow:0 5px 19px rgba(15,23,42,.13);padding:4px'), 'acct pad4 r12');
// 深色反白
ok(css.includes('.xwb-tip-layer{color:#0f1419;background:rgba(255,255,255,.94)'), 'dark tip invert incl narrow U22');
// 贴纸坐标原数值 + 不挡问号
ok(css.includes('.xwb-paycal{position:absolute;top:0;right:11px;width:max-content;height:44px;transform:rotate(14deg) skewX(-2deg)'), 'paycal coords');
ok(css.includes('width:max-content;height:44px'), 'paycal h44');
ok(css.includes('.xwb-paycal-days{display:flex;align-items:center;justify-content:center;gap:4px;height:26px'), 'paycal days h26');
ok(css.includes('.xwb-paycal-days b{font-size:22px'), 'paycal num 22');
ok(css.includes('.xwb-qbtn{position:relative;z-index:3}'), 'qbtn above sticker');
// tooltip-core formula/foot
ok(tt.includes('xam-tt-formula'), 'tt 公式蓝框（Stone 补回）');
ok(tt.includes('.xam-tt-foot { margin-top:7px; padding-top:6px; border-top:1px solid rgba(255,255,255,.1); opacity:.62; font-size:11px'), 'tt foot');
// 三语新词条
// 2026-12-26 瘦身：非认证曝光旧文案已不在源码，孤儿词条已删
ok(!i18n.includes('Non-verified impressions'), 'i18n 旧词条已删');
ok(!wb.includes('dateLabel'), 'no payout-credit row');
// 倒计时日历日差（Asia/Shanghai UTC+8）：12-16 00:45 -> 12-18 = 2 天；发放日当天 0
ok(C.buildEarnings({data:{},meta:{nextPayoutDate:'2026-12-18'}}, Date.parse('2026-12-15T16:45:00Z'), 480).daysToNext === 2, 'countdown calendar diff');
ok(C.buildEarnings({data:{},meta:{nextPayoutDate:'2026-12-16'}}, Date.parse('2026-12-15T16:45:00Z'), 480).daysToNext === 0, 'countdown today 0');
ok(C.buildEarnings({data:{},meta:{nextPayoutDate:'2026-12-18'}}, Date.parse('2026-12-16T15:59:00Z'), 480).daysToNext === 2, 'countdown not ceil hours');
ok(tt.includes('#xam-tt.xam-tt-card { width:274px'), 'velocity card 274');
ok(tt.includes('background:rgba(255,255,255,.94); color:#0f1419'), 'tt dark invert');
ok(tt.includes("tip.classList.toggle('xam-tt-card'"), 'card class toggle');
// 右上角图标可见性：三类 detail 悬浮都有精灵+道具，不透明不裁切
ok(!wb.includes('xwb-est-mascot'), '无吉祥物头');
ok(!wb.includes('xwb-est-chart'), '无道具图标');
ok(!css.includes('.xwb-est-mascot'), 'mascot css 已删');
ok(!css.includes('.xwb-est-coin'), 'prop css 已删');
console.log('gapfill67', n, 'ok');
