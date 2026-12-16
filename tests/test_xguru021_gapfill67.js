const fs = require('fs'); const assert = require('assert');
const C = require('../src/workbench-core.js');
const wb = fs.readFileSync('src/workbench.js', 'utf8');
const css = fs.readFileSync('src/workbench.css', 'utf8');
const tt = fs.readFileSync('src/tooltip-core.js', 'utf8');
const i18n = fs.readFileSync('src/i18n-core.js', 'utf8');
let n = 0; const ok = (c, m) => { assert(c, m); n++; };
// 悬浮壳 wide 272-326 / 基础 224-284
ok(css.includes('max-width:min(326px,calc(100vw - 16px));min-width:min(272px'), 'wide 272-326');
ok(css.includes('max-width:min(284px,calc(100vw - 16px));min-width:min(224px'), 'base 224-284');
// detail 内部数值 21/13/12/11
ok(css.includes('.xwb-est-amt{font-size:21px;font-weight:800;line-height:1.2;letter-spacing:-.4px'), 'amt 21');
ok(css.includes('.xwb-calc-f{margin-top:8px;padding:6px 8px;border-radius:8px;background:rgba(29,155,240,.14);color:#95d4ff;font-size:11px;font-weight:600'), 'formula 11/600');
ok(css.includes('background:rgba(128,148,164,.18);font-size:10px;font-weight:700;line-height:16px'), 'step em gray');
ok(css.includes('.xwb-calc-t small{display:block;font-size:11px'), 'small 11');
ok(css.includes('.xwb-calc-t>b{flex:none;font-size:13px'), 'step val 13');
ok(css.includes('.xwb-tip-tn{margin-top:7px;padding-top:6px;border-top:1px solid rgba(255,255,255,.1);opacity:.62;font-size:11px;line-height:1.45}'), 'tn 11');
ok(css.includes('.xwb-est-range{margin-top:5px;font-size:12px;opacity:.82'), 'summary 12');
ok(css.includes('.xwb-est-mascot{position:relative;flex:none;width:32px;height:29px;margin:-2px 0'), 'spirit 32x29');
// 触发分类 wide: ratio/earned/expo-total/expo-verified
for (const k of ['ratio', 'earned', 'expo-total', 'expo-verified']) ok(wb.includes("'" + k + "'"), 'wide ' + k);
ok(wb.includes('data-xwb-tip="expo-total"') && wb.includes('data-xwb-tip="expo-verified"'), 'expo split hosts');
ok(!wb.includes('<div class="xwb-expo" data-xwb-tip="expo">'), 'expo card no merged tip');
ok(wb.includes('data-xwb-tip="earned"'), 'earned legend tip');
ok(wb.includes('function renderExpoTipPart'), 'expo part fn');
// 排行行
ok(css.includes('.xwb-tip-rankrow em.r1{background:rgba(245,179,1,.24);color:#ffd15c}'), 'rank r1');
ok(wb.includes('class="r\' + x.rank'), 'rank class in js');
// xexp-tip 基础档
ok(css.includes('.xexp-tip{position:absolute;z-index:5;box-sizing:border-box;width:max-content;min-width:min(224px'), 'xexp base width');
// acct-pop
ok(css.includes('width:188px;max-width:calc(100vw - 48px);max-height:min(310px,calc(100vh - 135px))'), 'acct 188');
ok(css.includes('border-radius:12px;box-shadow:0 5px 19px rgba(15,23,42,.13);padding:4px'), 'acct pad4 r12');
// 深色反白
ok(css.includes('.xwb-tip-layer{color:#0f1419;background:rgba(255,255,255,.94)'), 'dark tip invert incl narrow U22');
// 贴纸坐标原数值 + 不挡问号
ok(css.includes('.xwb-paycal{position:absolute;top:0;right:10px;z-index:1;transform:rotate(15deg) skewX(-2deg)'), 'paycal coords');
ok(css.includes('width:max-content;height:42px'), 'paycal h42');
ok(css.includes('.xwb-paycal-days{display:flex;align-items:center;justify-content:center;gap:3px;height:25px'), 'paycal days h25');
ok(css.includes('.xwb-paycal-days b{font-size:21px'), 'paycal num 21');
ok(css.includes('.xwb-qbtn{position:relative;z-index:3}'), 'qbtn above sticker');
// tooltip-core formula/foot
ok(tt.includes('background:rgba(29,155,240,.14); color:#95d4ff; font-weight:600; font-size:11px'), 'tt formula');
ok(tt.includes('.xam-tt-foot { margin-top:7px; padding-top:6px; border-top:1px solid rgba(255,255,255,.1); opacity:.62; font-size:11px'), 'tt foot');
// 三语新词条
for (const s of ['非认证曝光', 'Non-verified impressions', '非認証インプレッション']) ok(i18n.includes(s), 'i18n ' + s);
ok(!wb.includes('dateLabel'), 'no payout-credit row');
// 倒计时日历日差（Asia/Shanghai UTC+8）：12-16 00:45 -> 12-18 = 2 天；发放日当天 0
ok(C.buildEarnings({data:{},meta:{nextPayoutDate:'2026-12-18'}}, Date.parse('2026-12-15T16:45:00Z'), 480).daysToNext === 2, 'countdown calendar diff');
ok(C.buildEarnings({data:{},meta:{nextPayoutDate:'2026-12-16'}}, Date.parse('2026-12-15T16:45:00Z'), 480).daysToNext === 0, 'countdown today 0');
ok(C.buildEarnings({data:{},meta:{nextPayoutDate:'2026-12-18'}}, Date.parse('2026-12-16T15:59:00Z'), 480).daysToNext === 2, 'countdown not ceil hours');
ok(tt.includes('#xam-tt.xam-tt-card { width:274px'), 'velocity card 274');
ok(tt.includes('background:rgba(255,255,255,.94); color:#0f1419'), 'tt dark invert');
ok(tt.includes("tip.classList.toggle('xam-tt-card'"), 'card class toggle');
// 右上角图标可见性：三类 detail 悬浮都有精灵+道具，不透明不裁切
ok((wb.match(/xwb-est-mascot/g) || []).length >= 3, 'est/payout/expo mascot heads');
ok(wb.includes('xwb-est-chart'), 'expo chart prop');
ok(css.includes('.xwb-est-mascot{position:relative;flex:none;width:32px;height:29px;margin:-2px 0;line-height:0;opacity:1;visibility:visible;overflow:visible}'), 'mascot visible no clip');
ok(css.includes('.xwb-est-coin,.xwb-tip-layer .xwb-est-chart{position:absolute;right:-2px;bottom:-2px;width:17px;height:17px;opacity:1;z-index:2'), 'prop icon visible');
console.log('gapfill67', n, 'ok');
