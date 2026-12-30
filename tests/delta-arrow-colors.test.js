/* 涨跌箭头/百分比颜色商店版原值回归（view.js:754-776, styles.js:868-877）：
   旧亮绿亮红 .xwb-delta.up/.down 特异性更高，盖掉 --change-color 原版色，禁止回潮 */
'use strict';
const assert=require('assert'),fs=require('fs'),path=require('path');
const read=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');
let pass=0,fail=0;const ok=(n,fn)=>{try{fn();pass++;console.log('  ✓ '+n)}catch(e){fail++;console.log('  ✗ '+n+' — '+e.message)}};
const wb=read('src/workbench.js'),css=read('src/workbench.css'),core=read('src/workbench-core.js');
ok('箭头自绘路径+色值内联（E类第四批）',()=>{assert.ok(wb.includes("CHANGE_ARROW = 'M2.6 12.8Q8.6 12.4 9.8 3.8M4 6.2Q8.4 2.2 9.8 3.2Q11.4 4.2 13.2 8.6'"));assert.ok(wb.includes("CHANGE_COLORS = { up: '#22795e', down: '#b44b53' }"));});
ok('CSS 只走 --change-color 规则（E类第二批自有数值）',()=>{assert.ok(css.includes('.xwb-delta{color:var(--change-color,var(--mute));font-size:11.5px;font-weight:650'));assert.ok(css.includes('.xwb-delta svg{width:1.08em;height:1.08em;margin-right:1.5px;vertical-align:-.15em}'));assert.ok(css.includes('.xwb-delta.down svg{transform:scaleY(-1)}'));assert.ok(css.includes('.xwb-live-val .xwb-delta{font-size:10.8px;font-weight:550}'));});
ok('无亮绿亮红 delta 覆盖残留',()=>{assert.ok(!/\.xwb-delta\.up\{color:(#00ba7c|var\(--ok\))\}/.test(css));assert.ok(!/\.xwb-delta\.down\{color:(#f4212e|var\(--bad\))\}/.test(css));assert.ok(!css.includes('.xwb-delta{display:inline-flex'));});
ok('深色/悬浮原版变体',()=>{assert.ok(css.includes('html[data-xam-theme="dark"] .xwb-delta.up{color:#64c4a2}'));assert.ok(css.includes('html[data-xam-theme="dark"] .xwb-delta.down{color:#f48e95}'));assert.ok(css.includes('.xwb-tip-layer .xwb-delta.up{color:#64c4a2}'));});
ok('趋势卡刷新+折叠原版形态',()=>{assert.ok(css.includes('.xwb-reading-head{display:flex;align-items:center;min-height:22px;padding-left:27px;'));assert.ok(!css.includes('padding-left:27px;padding-right:24px'));assert.ok(css.includes('.xwb-trend-card.has-result .xwb-ins-refresh{right:31px}'));assert.ok(css.includes('.xwb-ins-refresh:disabled{opacity:.65'));assert.ok(wb.includes('data-act="trend-toggle"'));});
ok('趋势加载时长自有数值+最短9s',()=>{assert.ok(core.includes('TREND_MIN_LOADING_MS = 9000'));assert.ok(wb.includes('const period = 3000'));assert.ok(wb.includes('busy ? 480'));assert.ok(wb.includes('Math.min(520, elapsed * 1.2)'));assert.ok(css.includes('animation:xp-spin 1s linear var(--xwb-ins-delay) infinite'));});
ok('查看原帖不被正文容器裁剪吞掉',()=>{assert.ok(!css.includes('.xwb-pick-txt{flex:1;min-width:0;overflow-wrap:anywhere;font-size:13px;line-height:1.5;display:-webkit-box'));assert.ok(css.includes('.xwb-pick .xwb-pick-txt.xwb-is-long>span{display:-webkit-box'));assert.ok(wb.includes("'https://x.com/i/status/' + x.id"));});
ok('收益柱悬浮 detail 结构',()=>{assert.ok(wb.includes('用实发金额反推曝光单价'));assert.ok(wb.includes('xwb-metric-detail'));assert.ok(css.includes('.xwb-detail-result strong{font-size:20.5px;font-weight:800'));assert.ok(css.includes('.xwb-detail-formula{margin-top:7px'));});
console.log('结果: '+pass+' 通过, '+fail+' 失败');process.exit(fail?1:0);
