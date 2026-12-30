const fs=require('fs');const assert=require('assert');
const wb=fs.readFileSync('src/workbench.js','utf8'),css=fs.readFileSync('src/workbench.css','utf8');
const hot=wb.slice(wb.indexOf('function hotNoticeText'),wb.indexOf('function thumbUrl'));
assert(hot.includes('xwb-pick-head'),'author+reason head row');
assert(hot.includes('xwb-pick-split'),'text/thumb split');
assert(hot.indexOf('xwb-pick-split')<hot.indexOf('xwb-rowfoot'),'footer after split');
assert(css.includes('.xwb-row.xwb-pick{display:block;padding:11px 1px'));
assert(css.includes('.xwb-pick .xwb-rowfoot{flex:none;padding-left:0;justify-content:flex-end'));
console.log('hot row btn align ok');
