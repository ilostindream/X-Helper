'use strict';
/* gapfill64：最小化精灵形态 + 72h偷改/云端备份假入口/Grok徽章配置/JA英文块 */
const fs = require('fs'); const assert = require('assert');
const wb = fs.readFileSync('src/workbench.js', 'utf8');
const css = fs.readFileSync('src/workbench.css', 'utf8');
const rr = fs.readFileSync('src/reply-review.js', 'utf8');
let n = 0; const ok = (c, m) => { assert(c, m); n++; };
// 最小化摘要卡（gapfill69 细测）：300px 卡、头像+用户名、黑气泡、整卡可拖
ok(wb.includes('class="xwb-minicard" id="xwbFab" role="button" tabindex="0" title="'), '最小化摘要卡+原生title');
ok(css.includes('.xwb-root.xwb-collapsed{width:300px;max-width:calc(100vw - 16px)}'), '折叠 root 300px');
ok(css.includes('.xwb-minicard{position:relative;width:300px;max-width:calc(100vw - 16px);box-sizing:border-box;padding:10px 14px 11px;border-radius:var(--xh-radius-panel)'), '摘要卡数值');
ok(wb.includes('xwbFabAva') && wb.includes('xwbFabName'), '最小化左头像用户名');
ok(!css.includes('.xwb-fab'), '旧胶囊已移除');
// 72 小时不被工作台设置偷改
ok(wb.includes("['replyReviewWindowHours', pickNum([12, 24, 48, 168], 12)"), '时间窗四档白名单（round11 去72）');
// 云端备份假入口已改名立即同步
ok(wb.includes('mem-sync-push') && wb.includes('xam_pro_sync_v1'), '云端备份为 Pro 客户端真入口（C批），非假入口');
// Grok 徽章读 AI 配置
ok(wb.includes("aiCfg.model || aiCfg.base") && wb.includes("'xam_ai_cfg_v1'"), 'workbench 读 AI 配置');
ok(rr.includes("aiCfg.model || aiCfg.base") && rr.includes("'xam_ai_cfg_v1'"), 'reply-review 读 AI 配置');
ok(!wb.includes('settings.aiModel') && !rr.includes('settings.aiModel'), '不再读不存在的 settings 键');
// JA 不再整块英文
global.window = global; require('./helpers/i18n.js').loadGlobal();
const I = global.XAM.I18n;
let same = 0; for (const k in I.EN) { if (I.JA[k] === I.EN[k] && /[A-Za-z]{4,}/.test(I.EN[k]) && I.EN[k].length > 12) same++; }
ok(same <= 3, 'JA 英文残留 <=3，实际 ' + same);
console.log('gapfill64 ' + n + '/' + n);
// 浏览量官方位：flex 等分、单调不回退、精确数黑气泡
const ct = fs.readFileSync('src/content.js', 'utf8');
ok(ct.includes('flex:1 1 0%;display:flex') || ct.includes('flex:1 1 0%;'), '浏览量官方等分位');
ok(ct.includes('Math.max(prev.v, it.views)'), '浏览量单调');
ok(ct.includes("setAttribute('data-xam-tt'"), '浏览量精确数悬浮');
console.log('gapfill64 views ok');
