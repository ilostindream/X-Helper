'use strict';const fs=require('fs'),assert=require('assert');const r=f=>fs.readFileSync(f,'utf8');
const front=r('src/ai-sprite-front.css'),wb=r('src/workbench.css'),rr=r('src/reply-review.css'),sp=r('src/ai-sprite.css');
assert(!/\.xf-mascot\{[^}]*animation:/.test(front),'xf-mascot no animation');
assert(front.includes('font:inherit;font-size:11.5px')&&sp.includes('font-size:13px'));
assert(wb.includes('.xwb-elig-eta')&&wb.includes('.xwb-sync-st.st-warn i{background:#f5a623'));
assert(/\.xwb-rbar-track\{[^}]*transparent/.test(wb),'rbar transparent retained');
assert(rr.includes('rg-summon-art'));
console.log('round13_a_css ok');
