const fs=require('fs'),assert=require('assert');
const f=fs.readFileSync(__dirname+'/../src/ai-sprite-front.js','utf8');
for(const k of ['startFollow','MutationObserver','scheduleFollow','wr.left - width - 14','wr.right + 14','draftCache','restoreCached','xfQuickBench','refreshHeadline','ENGINE_MASCOT_SVGS','MASCOT_MINI_SVG'])assert.ok(f.includes(k),k);
const wb=fs.readFileSync(__dirname+'/../src/workbench.js','utf8');
assert.ok(wb.includes('SCHOLAR_MASCOT_SVG')&&wb.includes('velocitySvg')&&wb.includes('PRO_MASCOT_SVG'));
const op=fs.readFileSync(__dirname+'/../src/options.js','utf8');
assert.ok(op.includes('PERK_MASCOT_SVGS.sync')&&op.includes('PRO_MASCOT_MINI_SVG'));
console.log('231 sprite workbench ok');
