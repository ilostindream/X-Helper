const fs=require('fs');const assert=require('assert');
const wb=fs.readFileSync('src/workbench.js','utf8'),css=fs.readFileSync('src/workbench.css','utf8');
const hot=wb.slice(wb.indexOf('function renderHot()'),wb.indexOf('function thumbUrl'));
assert(hot.indexOf("</div></div>' + thumb +")>-1,'thumb outside rowmain');
assert(hot.indexOf('+ thumb +')<hot.indexOf('xwb-rowfoot'),'rowfoot after thumb, full width');
assert(css.includes('.xwb-row{display:flex;flex-wrap:wrap;gap:4px 8px'));
assert(css.includes('.xwb-rowfoot{flex:1 0 100%;box-sizing:border-box;padding-left:26px'));
console.log('hot row btn align ok');
