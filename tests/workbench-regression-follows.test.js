const assert=require('assert');const fs=require('fs');
const C=require('../src/workbench-core.js');
const wb=fs.readFileSync('src/workbench.js','utf8');
let n=0;const ok=(c,m)=>{assert.ok(c,m);n++;};
// 转化：同类内非第一名涨粉率高于基线
const posts=[
 {kind:'post',views:10000,follows:5,bookmarks:1,likes:10,replies:1,reposts:1,text:'top',createdAt:1000},
 {kind:'post',views:2000,follows:10,bookmarks:1,likes:10,replies:1,reposts:1,text:'gem',createdAt:1000}];
let f=C.exposureFindings({dailyRows:[],posts,fromKey:'1970-01-01',todayStartMs:2000});
ok(f.length===1&&f[0].type==='conversion'&&f[0].metric==='follows'&&f[0].text==='gem','conversion finding');
// 无信号不渲染（原版没看到洞察的原因：无 finding 整段缺席）
f=C.exposureFindings({dailyRows:[],posts:[],fromKey:'2026-12-01',todayStartMs:Date.now()});
ok(f.length===0,'empty findings');
// 触达：蓝V量升占比降
const daily=[{key:'2026-12-01',views:10000,verified:1000},{key:'2026-12-08',views:20000,verified:1500}];
f=C.exposureFindings({dailyRows:daily,posts:[],fromKey:'2026-12-01',todayStartMs:Date.parse('2026-12-09T00:00:00Z')});
ok(f.length===1&&f[0].type==='reach'&&f[0].dViews===500,'reach finding');
// 归位 wiring：洞察在本期曝光内波形下（原版 view.js:1838）；今日实时按 Stone 2026-12-25 移到最上面；数据页无 AI润色/手动洞察卡
const callIdx=wb.indexOf("(pageState !== 'nochart' ? renderExposureInsights(e, cyc) : '')");
ok(callIdx>0&&wb.lastIndexOf('return renderLiveCards() +',callIdx)>0&&wb.lastIndexOf('return renderLiveCards() +',callIdx)<callIdx,'live cards at top above insights');
ok(wb.lastIndexOf('chartHtml +',callIdx)>0&&wb.lastIndexOf('chartHtml +',callIdx)<callIdx,'insights below wave');
ok(!wb.includes('renderPolishInsight'),'no polish/insight card on data page');
ok(wb.includes("data-act=\"sprite-analyze\">' + t('帮我分析')"),'onboarding analyze opens dialog');
console.log('gapfill32',n,'passed');
