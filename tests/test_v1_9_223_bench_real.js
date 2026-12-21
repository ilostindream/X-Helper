const fs=require('fs'),assert=require('assert');
global.window=global; require('../src/benchmarks-core.js');
const BC=global.XAM.BenchmarksCore, now=Date.now();
const st=BC.ensureState(null);
BC.addBenchmark(st,{handle:'alice'},now);
BC.mergeBenchmarkProfile(st,'alice',{name:'Alice',avatar:'https://x/a.jpg',followers:123,userId:'42'},now);
let bm=BC.findBenchmark(st,'alice');
assert.strictEqual(bm.name,'Alice'); assert.strictEqual(bm.followers,123); assert.strictEqual(bm.userId,'42');
// passive ingest: only benchmark authors, no updatedAt bump
const n=BC.ingestPassiveTweets(st,[
 {id:'1',authorHandle:'alice',text:'hello world post',views:100,createdAt:now-3600000},
 {id:'2',authorHandle:'bob',text:'other post here',views:999,createdAt:now-3600000},
 {id:'3',authorHandle:'alice',text:'reply',isReply:true,createdAt:now-3600000},
],now);
assert.strictEqual(n,1); bm=BC.findBenchmark(st,'alice');
assert.strictEqual(bm.posts.length,1); assert.strictEqual(bm.maxViews7d,100); assert.strictEqual(bm.updatedAt,0);
// stale picker: only stale, voice-used first
BC.addBenchmark(st,{handle:'carol'},now);
BC.findBenchmark(st,'carol').updatedAt=now;
assert.deepStrictEqual(BC.pickNextStaleBenchmarks(st,now,{staleMs:3600000,maxCount:2}),['alice']);
const wb=fs.readFileSync('src/workbench.js','utf8');
for(const k of ['bmAutoSync','ingestPassiveTweets','mergeBenchmarkProfile','lastAutoSyncAt','bmRateLimitedUntil'])assert(wb.includes(k),k);
assert.ok(JSON.parse(fs.readFileSync('manifest.json','utf8')).version>='1.9.224');
const css=fs.readFileSync('src/workbench.css','utf8');assert(css.includes('width:50px!important'));console.log('v1.9.223 bench real ok');
// 防卡死: 大数据量曝光计算 + 无 spread Math.max
global.window=global; require('../src/exposure-core.js');
const EX=global.XAM.ExposureCore||global.XAM.exposure;
if(EX){const posts=Array.from({length:100000},(_,i)=>({id:String(i),createdAt:now,views:i})); // round3：UTC 午夜后 1 小时内旧 fixture 跨日致 items 空，改当日帖
const t0=Date.now(); const r=EX.todayBreakdown(posts,{},EX.keyOf(now,0),0);
assert(Date.now()-t0<3000,'exposure 100k too slow'); assert(r.items.length>0);}
const wb2=fs.readFileSync('src/workbench.js','utf8');
// 第十四轮今日发布排行条宽 maxImp 只 spread 前 5 行（有界，无卡死风险；原版 view.js:1353 rankedPostRows 同款 spread）
assert(!wb2.includes('Math.max(1, ...rows)') && !wb2.includes('Math.max(1, ...rows.map'));
assert(wb2.includes('Math.max(1, ...rows.slice(0, 5).map')); assert(wb2.includes('slice(0, 3000)')); assert(wb2.includes('expCache'));
console.log('freeze guard ok');
