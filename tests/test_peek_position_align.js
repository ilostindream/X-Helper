const fs=require('fs');const assert=require('assert');
// 回归：巡检探头曾 460px 顶部居中+徽标头像，与原版不符。
// 对齐原版数值：328px 卡贴面板左/右侧 14px、top=面板顶+88、精灵 top-44/right40 66x60。
const css=fs.readFileSync('src/reply-review.css','utf8');
const js=fs.readFileSync('src/reply-review.js','utf8');
assert(css.includes('.xam-rv-peek-wrap{position:fixed;left:0;top:94px;width:328px;max-width:calc(100vw - 24px)'),'peek wrap 328');
assert(css.includes('.xam-rv-peek-wrap.positioned{transition:top .2s cubic-bezier(.2,.8,.2,1)}'),'top transition .2s');
assert(css.includes('.xam-rv-peek{position:relative;width:328px;max-width:calc(100vw - 24px);padding:14px'),'card 328/14');
assert(!css.includes('width:460px'),'no 460 card');
assert(css.includes('.xam-rv-peek-sprite{position:absolute;top:-44px;right:40px;width:66px;height:60px'),'sprite -44/40 66x60');
assert(css.includes('.xam-rv-peek-why{font-size:12px;font-weight:600;line-height:1.45'),'title 12/600/1.45');
assert(js.includes('peekPlacement')&&js.includes('positionPeek'),'placement wired');
assert(js.includes('→</span></button>'),'primary button has arrow');
assert(js.includes('muteIconHtml')&&js.includes("L3('免打扰', 'Mute'"),'mute kept'); // 0.1.30 mute menu 改版开关文案
assert(!js.includes('xam-rv-peek-badge')&&!js.includes('xam-rv-peek-who'),'no badge/avatar chips');
const i18n=require('./helpers/i18n.js').virtualSource();
for(const k of ['审查并批量回复','今日免打扰','巡检到 ','减少巡检频率']) assert(i18n.split(k).length-1>=2,k+' trilingual');
console.log('peek position align ok');
