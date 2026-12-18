/* 数据页底部对齐原版（截图对照）：分享横幅/选题卡/爆款排行/底部收尾/回复占比行 */
'use strict';
const fs=require('fs'),path=require('path'),assert=require('assert');
const wb=fs.readFileSync(path.join(__dirname,'..','src','workbench.js'),'utf8');
const css=fs.readFileSync(path.join(__dirname,'..','src','workbench.css'),'utf8');
let n=0;const ok=(c,m)=>{assert.ok(c,m);n++;};
// 分享横幅：页签正下方固定条，Pro 同样显示（此前对 Pro 隐藏）
ok(wb.indexOf('xwb-share-banner')>wb.indexOf('xwb-tabs')&&wb.indexOf('xwb-share-banner')<wb.indexOf('id="xwbBody"'),'banner under tabs above body');
ok(wb.includes("shareBannerEl.hidden = !(tab === 'me' && !wbSetOpen && !wbMemberOpen && !lockedNow);"),'banner shown on data tab incl Pro');
ok(!wb.includes('LICb.isPro'),'no Pro hide for banner');
ok(css.includes('.xwb-share-banner{display:flex;align-items:center;gap:6px;margin:6px 11px 8px;min-height:42px'),'banner size');
ok(css.includes('font-size:13px;font-weight:600'),'banner 13px semibold');
// 选题卡：单行省略号 + 去写稿
ok(css.includes('.xwb-topictext{flex:1;min-width:0;font-size:12.5px'),'topic text size');
ok(css.includes('white-space:nowrap;overflow:hidden;text-overflow:ellipsis}'),'topic single line ellipsis');
ok(wb.includes("data-act=\"topic-draft\"")&&wb.includes("t('去写稿')"),'topic draft button');
// 爆款排行行
ok(css.includes('.xwb-card .xwb-hitrank{width:18px;height:18px'),'rank 18 原版');
ok(css.includes('.xwb-card .xwb-hittext{display:block;white-space:nowrap'),'hit title single line');
ok(css.includes('.xwb-card .xwb-hitbar{width:64px'),'hit bar 64 原版pbar');
// 底部收尾：无借势大按钮/收益页行，回复占比行收尾
ok(!wb.includes("t('借势写一篇')")&&!wb.includes("t('收益页 →')"),'no bottom CTA / rewards link');
ok(wb.includes('r.replyShare >= 0.15')&&wb.includes('xwb-hitreply'),'reply share row kept');
ok(css.includes('.xwb-card .xwb-hitreply{margin-top:6px;padding:6px 8px'),'reply share closing box');
console.log('gapfill45 ok '+n);
