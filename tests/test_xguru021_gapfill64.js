'use strict';
/* gapfill64：最小化精灵形态 + 72h偷改/云端备份假入口/Grok徽章配置/JA英文块 */
const fs = require('fs'); const assert = require('assert');
const wb = fs.readFileSync('src/workbench.js', 'utf8');
const css = fs.readFileSync('src/workbench.css', 'utf8');
const rr = fs.readFileSync('src/reply-review.js', 'utf8');
let n = 0; const ok = (c, m) => { assert(c, m); n++; };
// 最小化：精灵形象、透明底、黑气泡、跟随面板位置（absolute）、折叠时 root 收窄不挡点击
ok(wb.includes('Sprite.MASCOT_CLOUD_SVG') && wb.includes('id="xwbFab" data-xwb-tip="icon"'), '最小化精灵+黑气泡');
ok(css.includes('.xwb-root.xwb-collapsed{width:auto;max-width:430px}'), '折叠 root 收窄');
ok(css.includes('.xwb-fab{position:absolute;right:0;top:0;height:44px'), 'FAB 跟随面板');
ok(wb.includes('xwbFabAva') && wb.includes('xwbFabName'), '最小化左头像用户名');
ok(!css.includes('.xwb-fab{position:fixed'), '非蓝圆钮');
// 72 小时不被工作台设置偷改
ok(wb.includes('replyReviewWindowHours: [12, 24, 48, 72, 168]'), '72h 白名单');
// 云端备份假入口已改名立即同步
ok(!wb.includes("L3('云端备份'"), '无云端备份假入口');
// Grok 徽章读 AI 配置
ok(wb.includes("aiCfg.model || aiCfg.base") && wb.includes("'xam_ai_cfg_v1'"), 'workbench 读 AI 配置');
ok(rr.includes("aiCfg.model || aiCfg.base") && rr.includes("'xam_ai_cfg_v1'"), 'reply-review 读 AI 配置');
ok(!wb.includes('settings.aiModel') && !rr.includes('settings.aiModel'), '不再读不存在的 settings 键');
// JA 不再整块英文
global.window = global; require('../src/i18n-core.js');
const I = global.XAM.I18n;
let same = 0; for (const k in I.EN) { if (I.JA[k] === I.EN[k] && /[A-Za-z]{4,}/.test(I.EN[k]) && I.EN[k].length > 12) same++; }
ok(same <= 3, 'JA 英文残留 <=3，实际 ' + same);
console.log('gapfill64 ' + n + '/' + n);
// 浏览量官方位：flex 等分、单调不回退、精确数黑气泡
const ct = fs.readFileSync('src/content.js', 'utf8');
ok(ct.includes('flex:1 1 0;min-width:0'), '浏览量官方等分位');
ok(ct.includes('Math.max(prev.v, it.views)'), '浏览量单调');
ok(ct.includes("el.setAttribute('data-xam-tt'"), '浏览量精确数悬浮');
console.log('gapfill64 views ok');
