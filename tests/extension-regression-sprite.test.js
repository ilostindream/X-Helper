/* 收益区+本期曝光对照截图对齐：气泡/柱形/贴纸/图例/涨跌幅 */
'use strict';
const fs=require('fs'),path=require('path'),assert=require('assert');
const wb=fs.readFileSync(path.join(__dirname,'..','src','workbench.js'),'utf8');
const css=fs.readFileSync(path.join(__dirname,'..','src','workbench.css'),'utf8');
let n=0;const ok=(c,m)=>{assert.ok(c,m);n++;};
ok(!wb.includes('xwb-bars-sprite-row'),'no duplicate sprite row');
ok(wb.includes('xwb-scribe-bubble')&&wb.includes('heroState.thoughtText'),'bubble copy from hero state, first show 2800ms');
const seg=wb.slice(wb.indexOf('id="xwbBubble"'));ok(seg.indexOf('xwb-bubble-spark')<seg.indexOf('xwb-scribe-bubble-txt'),'spark before bubble text');
ok(css.includes('.xwb-bartrack i{width:100%;display:block;background:#e2dad0;border-radius:6px 6px 2px 2px}'),'paid bar warm sand rounded top');
ok(css.includes('.xwb-bardate{margin-top:4px;color:#8a8177;font-size:11px;font-weight:400'),'bar dates warm gray');
ok(css.includes('.xwb-paycal{position:absolute;top:0;right:11px'),'sticker overlaps expo corner');
ok(css.includes('transform:rotate(14deg) skewX(-2deg)'),'sticker tilt direction');
ok(css.includes('.xwb-expo-k{color:var(--mute)}'),'expo title bold');
ok(css.includes('font-size:11px;color:var(--mute)')&&css.includes('.lg-prev:before{width:12px;background:repeating-linear-gradient(90deg,#7764c4'),'legend 11px purple prev');
ok(wb.includes('stroke="#7764c4"'),'prev curve purple 原版色');
ok(css.includes('.xwb-delta{color:var(--change-color,var(--mute));font-size:11.5px;font-weight:650'),'delta size');
console.log('gapfill46 ok '+n);
