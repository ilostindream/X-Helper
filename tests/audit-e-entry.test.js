/* 审计修复 E 批：U1 入口形态 / U8 head-actions / U9 pill / U19 弹窗 /
 * 缺陷#44 Esc+aria-modal+trap / #45 UI 偏好 chrome.storage / #46 清空+好评 /
 * #50 i18n / #51 死属性 / #55 引用徽章·testid·DST·clamp·overlay·握手竞态 */
'use strict';
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
let pass = 0, fail = 0;
function ok(cond, name) { if (cond) { pass++; console.log('  ✓ ' + name); } else { fail++; console.log('  ✗ ' + name); } }

const front = read('src/ai-sprite-front.js');
const frontCss = read('src/ai-sprite-front.css');
const wb = read('src/workbench.js');
const wbCss = read('src/workbench.css');
const content = read('src/content.js');
const rr = read('src/reply-review.js');

// U1 入口形态
ok(!front.includes('xfDock') && !frontCss.includes('xf-dock'), 'U1 无 dock 胶囊（JS/CSS）');
ok(front.includes('id="xfPeek"') && front.includes('peek.hidden = true;'), 'U1 入口探头不常驻（原版无面板外常驻精灵，Stone 2026-12-16）');
ok(front.includes('wr.top + 94') && front.includes('Math.min(328'), 'U1 气泡 top94/宽328 对齐原版 cp-bubble');
ok(front.includes("if (!workbenchRect()) return; // 无工作台不探头"), 'U1 工作台未显示无常驻入口（原版靠推文旁/工作台内/热帖探头）');
ok(front.includes('id="xfQuote"') && front.indexOf('id="xfQuote"') < front.indexOf('id="xfPanel"'), 'U1 语录气泡独立于面板浮现');
ok(front.includes('xfMuteToggle') && front.includes('data-xf-mute'), 'U1 免打扰入口保留');
ok(frontCss.includes('.xf-peek{position:fixed'), 'U1 探头 fixed 定位');

// U8
ok(wb.includes('xwb-head-actions') && wbCss.includes('.xwb-head-actions'), '头部文字按钮行（原版截图）');
ok(!wb.includes('id="xwbShare"') && wb.includes('id="xwbReply"') && wb.includes('id="xwbRefresh"'), 'U8 巡检/同步保留、分享钮已删（头部 tools 图标钮）');
ok(wb.indexOf('xwb-head-actions') > wb.indexOf('xwb-pro-wrap'), '三文字按钮在头部下方一行');

// U9
ok(wb.includes("showHistPill") && wb.includes('has-pill') && wb.includes('hist-pill'), 'U9 has-pill/hist-pill JS 接线');
ok(wb.includes('右侧可滑'), 'U9 pill 文案对齐原版');
ok(/\.xwb-money\.has-pill b[^}]*font-size:22px/.test(wbCss), 'U9 带 pill 大数字 22px（商店版 .big-row.has-pill .big）');
ok(/\.xwb-money b\{font-size:23px/.test(wbCss), 'U9 无 pill 大数字 23px（商店版 .big-row .big）');

// U19
ok(wb.includes('xwb-ob-backdrop ob-backdrop') && wb.includes('xwb-ob-modal ob-modal'), 'U19 引导居中弹窗 ob-modal');
ok(wb.includes('xwb-celeb-modal celeb-modal') && wb.includes('celeb-body') && wb.includes('celeb-actions'), 'U19 庆祝居中弹窗 celeb-modal');
ok(wb.includes('spot-wrap') && wb.includes("classList.add('show')") && wb.includes('spot-dim') && wb.includes('spot-ring') && wb.includes('spot-tip'), 'U19 聚光灯 spot-* 类名对接');
ok(wbCss.includes('.xwb-ob-modal,.ob-modal{') && wbCss.includes('max-width:400px'), 'U19 ob-modal max-w400');
ok(wbCss.includes('.xwb-celeb-modal,.celeb-modal{') && wbCss.includes('max-width:444px'), 'U19 celeb-modal max-w444');
ok(wb.includes("act.classList.contains('ob-backdrop') && e.target !== act"), 'U19 点遮罩关、点弹窗内不关');

// #44
ok(front.includes('aria-modal="true"'), '#44 小推面板 aria-modal');
ok(front.includes("e.key === 'Tab' && panelOpen"), '#44 小推面板 focus trap');
ok(wb.includes("e.key === 'Escape' && (wbSetOpen || wbMemberOpen)"), '#44 设置/会员页 Esc 关闭');
ok(wb.includes("modal.id === 'xfPanel'"), '#44 工作台陷阱不抢小推面板');

// #45
ok(wb.includes('chrome.storage.local.set({ [UI_PREF_KEY]: uiPrefsSnapshot() })'), '#45 UI 偏好存 chrome.storage');
ok(wb.includes('localStorage.removeItem(UI_PREF_KEY)'), '#45 旧 localStorage 迁移后删除');
ok(!wb.includes('localStorage.setItem(UI_PREF_KEY'), '#45 不再写 localStorage 偏好');

// #46
ok(wb.includes('chrome.storage.local.clear('), '#46 清空范围对齐原版全清');
ok(wb.includes('chromewebstore.google.com/detail/') && wb.includes('/reviews'), '#46 好评改商店评价页');
ok(!wb.includes('xwb-foot-rate" href="https://github.com'), '#46 好评不再指 GitHub');

// #50 i18n
const i18n = require('./helpers/i18n.js').virtualSource();
const pure = i18n.slice(i18n.indexOf('/* PURE:BEGIN */'), i18n.indexOf('/* PURE:END */'));
const ctx = {}; require('vm').createContext(ctx);
require('vm').runInContext(pure + ';this.EN=EN;this.JA=JA;', ctx);
ok(ctx.EN['收益'] === 'Earnings' && ctx.JA['收益'] === '収益', '#50 「收益」词条 EN/JA');
ok(Object.keys(ctx.EN).length === Object.keys(ctx.JA).length, '#50 EN/JA 键集一致');
const opt = read('src/options.html').replace(/<script[\s\S]*?<\/script>/g, '');
const dec = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/&nbsp;/g, ' ').replace(/&#10;/g, '\n').replace(/&quot;/g, '"');
const miss = [];
for (const m of opt.matchAll(/>([^<]+)</g)) { const n = dec(m[1]).trim().replace(/\s+/g, ' '); if (/[\u4e00-\u9fff]/.test(n) && !(n in ctx.EN)) miss.push(n); }
for (const m of opt.matchAll(/(placeholder|title|aria-label)="([^"]*)"/g)) { const n = dec(m[2]).trim(); if (/[\u4e00-\u9fff]/.test(n) && !(n in ctx.EN)) miss.push(m[1] + ':' + n); }
ok(miss.length === 0, '#50 options.html 文本/placeholder 全可翻译' + (miss.length ? ' 缺:' + miss.slice(0, 5).join('|') : ''));

// #51
ok(!rr.includes('data-rv-stop'), '#51 data-rv-stop 已清');
ok(!wb.includes('data-drag='), '#51 data-drag 已清');
ok(!front.includes('is-open') && !front.includes('has-quote'), '#51 死状态类 is-open/has-quote 已清');
// 十八轮 D 区：xwbAcctBar 已接线（两数皆未知整栏隐藏，商店版 view.js:5592-5623），不再是死 id
ok(!front.includes('id="xfMain"') && !wb.includes('id="xwbSkillsCard"') && wb.includes("$('xwbAcctBar')"), '#51 无引用 id 已清（xwbAcctBar 十八轮已接线）');

// #55 引用帖流速徽章
ok(content.includes('quotedHeatMarker') && content.includes('quotedStatusId'), '#55 引用帖流速徽章+quotedStatusId');
ok(content.includes('xam-heat-q'), '#55 引用徽章独立类不串本体');
// #55 x-web/XDS testid 兼容
ok(content.includes('TWEET_ARTICLE_SELECTORS') && content.includes('cellInnerDiv'), '#55 testid 并集兜底选择器');
// #55 时区夏令时边界（纯函数实测）
const TZ = require(path.join(ROOT, 'src/earnings-tz.js'));
// 2026-03-08 美国春令时跳时：纽约该日只有 23 小时
const mar8 = TZ.dayStartMs('2026-03-08', 'America/New_York');
const mar9 = TZ.dayStartMs('2026-03-09', 'America/New_York');
ok(mar9 - mar8 === 23 * 3600000, '#55 DST 春令时日长 23h');
const nov1 = TZ.dayStartMs('2026-11-01', 'America/New_York');
const nov2 = TZ.dayStartMs('2026-11-02', 'America/New_York');
ok(nov2 - nov1 === 25 * 3600000, '#55 DST 秋令时日长 25h');
ok(TZ.utcOffsetMinutes(Date.UTC(2026, 0, 15, 12), 'America/New_York') === -300, '#55 冬令时偏移 -5h');
ok(TZ.utcOffsetMinutes(Date.UTC(2026, 6, 15, 12), 'America/New_York') === -240, '#55 夏令时偏移 -4h');
ok(TZ.dayKey(mar8, 'America/New_York') === '2026-03-08', '#55 DST 日界 dayKey 正确');
// #55 clampFloatingPos
const WC = require(path.join(ROOT, 'src/workbench-core.js'));
ok(typeof WC.clampFloatingPos === 'function', '#55 clampFloatingPos 导出');
assert.deepStrictEqual(WC.clampFloatingPos(-50, 9999, 340, 400, 1280, 800, 8), { x: 8, y: 392 });
ok(true, '#55 clampFloatingPos 四边钳制');
assert.deepStrictEqual(WC.clampFloatingPos(100, 100, 2000, 2000, 1280, 800), { x: 8, y: 8 });
ok(true, '#55 clampFloatingPos 面板大于视口贴左上');
// #55 overlay 节点复用滚动保持（现状锁定：重建 innerHTML 前后保存/恢复 scrollTop）
ok(rr.includes('prevScroll') && rr.includes('nl.scrollTop = prevScroll'), '#55 overlay 重建滚动保持');
ok(wb.includes('keepScroll') && wb.includes('body.scrollTop = keepScroll'), '#55 工作台重绘滚动保持');
// #55 net-tap 握手竞态
const bm = read('src/benchmarks-ui.js');
ok(bm.includes('pendingReqs') && bm.includes("addEventListener('xam:ready'"), '#55 握手竞态：ready 时重发未决请求');

console.log(`\n结果: ${pass} 通过, ${fail} 失败`);
process.exit(fail ? 1 : 0);
