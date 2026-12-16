/* 商店版 0.1.22 view.js:2093 HERO_SPIRIT_BROOM_SVG 原样回归 */
'use strict';
const assert=require('assert'),fs=require('fs'),path=require('path');
const read=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');
let pass=0,fail=0;const ok=(n,fn)=>{try{fn();pass++;console.log('  ✓ '+n)}catch(e){fail++;console.log('  ✗ '+n+' — '+e.message)}};
const core=read('src/ai-sprite-core.js'),front=read('src/ai-sprite-front.js'),css=read('src/ai-sprite-front.css');
ok('原版扫把整图：深板岩帽/橙刷头/金绑带',()=>{assert.ok(core.includes('hs-broom-svg')&&core.includes('#1e293b')&&core.includes('#334155')&&core.includes('#f59e0b'));});
ok('红色真相：单条红围巾尾 #ef4444/#b91c1c+金条纹',()=>{assert.ok(core.includes('hs-broom-scarf')&&core.includes('#ef4444')&&core.includes('#b91c1c'));assert.ok(!front.includes('xh-scarf-tail'));});
ok('动效原时长：围巾.2 刷头.18 速度线.24 星.34',()=>{for(const s of ['hs-scarf-flutter .2s','hs-bristle-whoosh .18s','hs-speed-dash .24s','hs-st-burst .34s'])assert.ok(css.includes(s),s);});
ok('方向：原图朝左，fly-right 才翻转',()=>{assert.ok(css.includes('.hs-flight-actor.fly-right .hs-broom-flip'));assert.ok(!front.includes('fly-left'));});
ok('飞行 680/520 + 贝塞尔弧 + 7 星尘',()=>{assert.ok(front.includes('dur || 680')&&front.includes('520')&&front.includes("['#f5b301', '#5bc0ff', '#fde047', '#c084fc']"));});
console.log('结果: '+pass+' 通过, '+fail+' 失败');process.exit(fail?1:0);
