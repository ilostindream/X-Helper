/* 第十八批 Stone 定：扫帚去硬编码帽子/红围巾（老云朵轮廓写死坐标换皮肤错位），
   干净通用扫帚层+当前皮肤角色居中骑乘；动效与飞行时长放慢约2倍/1.8倍 */
'use strict';
const assert=require('assert'),fs=require('fs'),path=require('path');
const read=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');
let pass=0,fail=0;const ok=(n,fn)=>{try{fn();pass++;console.log('  ✓ '+n)}catch(e){fail++;console.log('  ✗ '+n+' — '+e.message)}};
const core=read('src/ai-sprite-core.js'),front=read('src/ai-sprite-front.js'),css=read('src/ai-sprite-front.css'),flight=read('src/reply-flight.js');
ok('通用扫帚层保留：杆/刷头/速度线',()=>{for(const s of ['hs-broom-stick','hs-broom-bristles','hs-broom-speed','hs-broom-rider'])assert.ok(core.includes(s),s);});
ok('迷你帽第十九批轨F按皮肤映射表加回（非硬编码单坐标）；红围巾绑木柄（core+css）',()=>{assert.ok(core.includes('hs-broom-hat')&&core.includes('BROOM_HAT_FIT'));assert.ok(core.includes('hs-broom-scarf')&&css.includes('.hs-broom-scarf'));});
ok('动效放慢：刷头.42 速度线.55 星.7',()=>{for(const s of ['hs-bristle-whoosh .42s','hs-speed-dash .55s','hs-st-burst .7s'])assert.ok(css.includes(s),s);});
ok('方向：原图朝左，fly-right 才翻转',()=>{assert.ok(css.includes('.hs-flight-actor.fly-right .hs-broom-flip'));assert.ok(!front.includes('fly-left'));});
ok('飞行放慢约1.8倍：出发1224/返航936 ease-in-out + 7 星尘',()=>{assert.ok(front.includes('dur || 1224')&&front.includes('}, 936);')&&front.includes("easing: 'ease-in-out'")&&front.includes("['#f5b301', '#5bc0ff', '#fde047', '#c084fc']"));});
ok('reply-flight FLIGHT_MS 936 ease-in-out',()=>{assert.ok(flight.includes('const FLIGHT_MS = 936;')&&flight.includes("easing: 'ease-in-out'"));});
ok('prefers-reduced-motion 保留',()=>{assert.ok(css.includes('@media (prefers-reduced-motion:reduce){.hs-broom-svg *'));assert.ok(flight.includes('prefers-reduced-motion'));});
console.log('结果: '+pass+' 通过, '+fail+' 失败');process.exit(fail?1:0);
