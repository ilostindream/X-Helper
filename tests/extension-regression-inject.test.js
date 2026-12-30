/* 热点页刷新链路对齐：桥握手/模板捕获(fetch+XHR)/去游标/门槛/状态/趋势冷却 */
'use strict';
const fs=require('fs'),path=require('path'),assert=require('assert');
const wb=fs.readFileSync(path.join(__dirname,'..','src','workbench.js'),'utf8');
const inj=fs.readFileSync(path.join(__dirname,'..','src','inject.js'),'utf8');
let n=0;const ok=(c,m)=>{assert.ok(c,m);n++;};
// 桥：每次发送前重新 arm 同一 nonce，inject 首 arm 胜出
ok(wb.includes("hotArmed = true;\n      window.postMessage({ source: HOT_REQ, type: 'arm'"),'re-arm every hot send');
ok(inj.includes("if (!hotNonce && typeof d.nonce"),'inject arm first nonce wins');
// 模板捕获 fetch+XHR 共用、去游标
ok(inj.includes('function captureHotTpl('),'shared capture helper');
ok((inj.match(/captureHotTpl\(/g)||[]).length>=4,'fetch+request+xhr capture sites');
ok(inj.includes('XHR.prototype.setRequestHeader'),'xhr headers captured in memory');
ok(inj.includes("delete o.cursor")&&inj.includes("delete o.variables.cursor"),'cursor stripped url+body');
ok(inj.includes('stripCursorUrl(d.tpl.url)'),'restore strips cursor');
// 为你推荐门槛 500，不再首轮 10000 滤空
ok(wb.includes('minViews: C.HOT_MIN_VIEWS, minVelocity: 0'),'full pool minViews 常量单源（S2-17）');
ok(!wb.includes('minViews: mv ? 10000 : 500'),'old minViews bug gone');
// 状态用热点成功时间，刷新中显示刚刚更新
ok(wb.includes('Math.max((hotRec && hotRec.successAt) || 0, hotPoolUpdatedAt || 0)'),'status from pool updatedAt (store radar.updatedAt)');
ok(wb.includes('hotNotice || (hotAt'),'single status line carries notice');
ok(!wb.includes('xwb-hotstate-'),'no separate orange banner');
// 趋势解读成功后 15 分钟冷却注记
ok(wb.includes('trendRetryAt = trendAt + 15 * 60000'),'trend success cooldown');
ok(wb.includes('trendAt + 15 * 60000 : 0) - Date.now()'),'pause note from stored trendAt');

ok(inj.includes('const hotTpls = {}'),'per-op templates');
ok(inj.includes("init.credentials = 'include'"),'replay credentials include');
ok(inj.includes('/transaction|csrf/i'),'one-time headers not replayed');
ok(wb.includes("if (tab === 'hot') { try { scanVisibleHot(true); } catch (e) {} hotSyncOnce(false); }"),'enter hot tab scans visible + checks sync');
ok(wb.includes('trendNoteShown = true'),'trend countdown only after blocked manual');
ok(!wb.includes("data-act=\"gallery-open\" data-v=\"' + esc(x.id)"),'hot thumb opens original not gallery');
console.log('gapfill47 ok '+n);
