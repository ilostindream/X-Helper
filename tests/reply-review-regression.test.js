const fs=require('fs');const assert=require('assert');
const R=require('../src/reply-review-core.js');
const css=fs.readFileSync('src/reply-review.css','utf8');
const js=fs.readFileSync('src/reply-review.js','utf8');
const i18n=require('./helpers/i18n.js').virtualSource();
let n=0;const ok=(c,m)=>{assert(c,m);n++;};
// 坐标：面板在右（left=1000）→ 探头贴左侧 1000-328-14=658，top=64+88=152
let p=R.peekPlacement({left:1000,right:1340,width:340,top:64},120,1400,900);
ok(p.left===658&&p.top===152,'left side 658/152');
// top 钳制下限 56 / 上限 vh-h-16
ok(R.peekPlacement({left:1000,right:1340,width:340,top:-100},120,1400,900).top===56,'top clamp 56');
ok(R.peekPlacement({left:1000,right:1340,width:340,top:850},120,1400,900).top===764,'top clamp vh-h-16');
// 面板在左、右侧够 → right+14
p=R.peekPlacement({left:14,right:354,width:340,top:64},120,1400,900);
ok(p.left===368&&p.top===152,'right side 368/152');
// 两侧不够 / 无面板 → 右下 16/16
p=R.peekPlacement({left:300,right:640,width:340,top:64},120,900,700);
ok(p.right===16&&p.bottom===16,'fallback right-bottom');
p=R.peekPlacement(null,120,1400,900);
ok(p.right===16&&p.bottom===16,'no panel fallback');
// 窄屏 bubbleW=min(328,max(240,vw-24))：vw=300→276，left=600-276-14=310
ok(R.peekPlacement({left:600,right:900,width:300,top:64},120,300,700).left===310,'narrow bubbleW 276');
// CSS 数值逐项
for(const k of [
 '.xam-rv-peek{position:relative;width:328px;max-width:calc(100vw - 24px);padding:14px;box-sizing:border-box;border-radius:16px',
 'box-shadow:0 12px 34px rgba(0,0,0,.22),0 0 0 1px var(--line,#eff3f4);animation:xp-pop .2s cubic-bezier(.2,.8,.2,1)}',
 '.xam-rv-peek-sprite{position:absolute;top:-44px;right:40px;width:66px;height:60px',
 '.xam-rv-peek-sprite .cp-mascot-svg',
 'animation:cp-peek 3.2s ease-in-out infinite',
 '.xam-rv-peek-hd{display:flex;align-items:flex-start;justify-content:space-between;gap:8px;padding-right:28px}',
 '.xam-rv-peek-why{font-size:12px;font-weight:600;line-height:1.45',
 '.xam-rv-x{width:24px;height:24px',
 '.xam-rv-peek-sub{display:flex;align-items:center;justify-content:space-between;gap:8px;margin:2px 0 4px',
 'font-size:11.5px}',
 '.xam-rv-peek-sub em{font-style:normal;color:var(--ok,#00ba7c);font-weight:600;font-size:10.5px',
 '.xam-rv-peek-foot{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-top:10px}',
 '.xam-rv-primary{border:0;border-radius:999px;background:#1d9bf0;color:#fff;height:30px;padding:0 13px;font-weight:700;font-size:12px',
 '@media (max-width:1080px){#xam-rv-root .xam-rv-peek-wrap{width:min(340px,calc(100vw - 32px))}',
]) ok(css.includes(k),'css '+k.slice(0,48));
ok(/\.xam-rv-peek\{[^}]*animation:xp-pop \.2s/.test(css),'peek xp-pop entry animation (原版 cp-bubble)');
ok(!css.includes('translateX(-36%)'),'no top-center');
// JS 结构/接线：纯文本 handles、黑名单 em、免打扰四项菜单、跟随重定位
for(const k of ['peekMuteMenuHtml','peek-snooze','peek-freq','peek-auto-off','filteredBlacklistCount > 0',
  "join(' · ')","getElementById('xam-workbench-root')",'xwb-collapsed','window.XAM.isScrolling()) return; positionPeek(host); }, 250)' /* r32d 滚动期跳过定位 */,
  "wrap.classList.add('positioned')"]) ok(js.includes(k),'js '+k);
// 2026-12-26 瘦身：恢复后按设置频率提醒旧文案已不在源码，孤儿词条已删
ok(!i18n.includes('恢复后按设置频率提醒'),'i18n 旧词条已删');
console.log('gapfill68: '+n+' passed');
