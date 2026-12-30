/* 商店版 0.1.22 原源码对齐回归（Stone：原图标/原SVG/原动效，删自绘） */
'use strict';
const assert=require('assert'),fs=require('fs'),path=require('path');
const read=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');
let pass=0,fail=0;const ok=(n,fn)=>{try{fn();pass++;console.log('  ✓ '+n)}catch(e){fail++;console.log('  ✗ '+n+' — '+e.message)}};
const wb=read('src/workbench.js'),css=read('src/workbench.css'),core=read('src/ai-sprite-core.js'),
front=read('src/ai-sprite-front.js'),content=read('src/content.js'),earn=read('src/earnings-ui.js');
ok('无自绘残留',()=>{for(const s of ['xh-broom','xh-scarf-tail','spriteIconSvg','xwb-trend-particle'])assert.ok(!(wb+core+front+content).includes(s),s);});
ok('粉丝链：meta持久+DOM只取/followers+节流重试+诊断',()=>{assert.ok(earn.includes('followers: Number(o.followers)'));assert.ok(wb.includes("/followers")&&wb.includes('verified_followers 不是'));assert.ok(wb.includes('followersBackfillAt')&&wb.includes('followers.missing'));assert.ok(content.includes('pendingSelfProfiles'));});
ok('箭头自绘弧线+色值+下翻',()=>{assert.ok(wb.includes('M2.6 12.8Q8.6 12.4 9.8 3.8')&&wb.includes('#22795e')&&wb.includes('#b44b53'));assert.ok(css.includes('.xwb-delta.down svg{transform:scaleY(-1)}'));assert.ok(!wb.includes("'▲'"));});
ok('曲线悬浮双列排行',()=>{for(const s of ['xwb-sw-compare','xwb-sw-posts-pair','暂无发帖数据','Top 5 /','xwb-sw-chip'])assert.ok(wb.includes(s),s);assert.ok(css.includes('min(620px'));});
ok('趋势加载原版法阵无AI标签',()=>{assert.ok(wb.includes('stroke-dasharray="58 9 12 7"')&&wb.includes('INSIGHT_SCOUT_DATA'));assert.ok(!wb.includes("t('AI 趋势解读') + engineBadgeHtml"));});
ok('热点按钮自有值',()=>{assert.ok(css.includes('height:27px;padding:0 7px')&&css.includes('is-watched')&&css.includes('#007e55'));assert.ok(wb.includes('<span aria-hidden="true">✓</span>')&&wb.includes("t('取消对标')")&&wb.includes('<span aria-hidden="true">❝</span>'));}); // 十八轮 D 区：✓/❝ 独立 aria-hidden span（商店版 view.js:4205）
ok('日历/气泡/分享/流速自有值',()=>{assert.ok(css.includes('rotate(14deg) skewX(-2deg)'));assert.ok(core.includes('点我出 3 版草稿')&&wb.includes('17000'));assert.ok(core.includes('GIFT_SPIRIT_SVG'));assert.ok(content.includes('帖龄不足 6 分钟，速度按 6 分钟折算')&&content.includes('rows: []'));});
ok('feed精灵分工',()=>{assert.ok(core.includes('FEED_SPIRITS')&&content.includes('feedSpiritSvg(mode)'));});
console.log('结果: '+pass+' 通过, '+fail+' 失败');process.exit(fail?1:0);
