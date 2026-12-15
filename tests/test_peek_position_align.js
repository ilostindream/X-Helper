const fs=require('fs');const assert=require('assert');
// 回归：巡检提示曾固定右下角、340px 窄卡标题折行、按钮无箭头。
// 对齐原版：页面上部居中偏右、精灵探头卡片上方、460px 宽标题一行。
const css=fs.readFileSync('src/reply-review.css','utf8');
const js=fs.readFileSync('src/reply-review.js','utf8');
assert(css.includes('.xam-rv-peek-wrap{position:fixed;top:104px;left:50%;transform:translateX(-36%)'),'peek at top center-right, not bottom-right');
assert(!/\.xam-rv-peek-wrap\{[^}]*bottom/.test(css),'peek wrap not bottom anchored');
assert(css.includes('.xam-rv-peek{position:relative;width:460px'),'card wide enough for one-line title');
assert(/\.xam-rv-peek-hd b\{[^}]*white-space:nowrap/.test(css),'title one line');
assert(/\.xam-rv-peek-sprite\{position:absolute;top:-44px;right:52px/.test(css),'sprite peeks above card');
assert(js.includes('→</span></button>'),'primary button has arrow');
assert(js.includes('muteIconHtml')&&js.includes("t('今日免打扰')"),'mute kept');
const i18n=fs.readFileSync('src/i18n-core.js','utf8');
for(const k of ['审查并批量回复','今日免打扰','巡检到 ']) assert(i18n.split(k).length-1>=2,k+' trilingual');
console.log('peek position align ok');
