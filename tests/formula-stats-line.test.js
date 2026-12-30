const assert=require('assert');const fs=require('fs');const path=require('path');
const core=require(path.join(__dirname,'..','src','workbench-core.js'));
const now=new Date('2026-12-14T20:00:00').getTime();
const mk=(i,hour,chars,views,media)=>({id:String(i),authorHandle:'me',text:'x'.repeat(chars),views,likes:0,reposts:0,replies:0,bookmarks:0,createdAt:new Date('2026-12-14T'+String(hour).padStart(2,'0')+':00:00').getTime(),hasImage:!!media});
const items=[mk(1,9,100,500),mk(2,10,120,400),mk(3,11,116,300),mk(4,15,90,200,1),mk(5,18,134,100,1),mk(6,8,77,50),mk(7,8,77,40)];
const r=core.buildHitPosts(items,'me',now,{days:7});
assert.strictEqual(r.formulaStats.sampleCount,5);
assert.strictEqual(r.formulaStats.textOnlyCount,3);
assert.strictEqual(r.formulaStats.withMediaCount,2);
assert.strictEqual(r.formulaStats.videoCount,0);
assert.strictEqual(r.formulaStats.restMediaPct,0);
assert.strictEqual(r.formulaStats.windowStart,9);
assert.strictEqual(r.formulaStats.windowCount,3);
assert.strictEqual(r.formulaStats.avgChars,112);
assert.strictEqual(r.formulaStats.restAvgChars,77);
// traits 自有文案/阈值
assert.deepStrictEqual(r.formulaStats.traits,[
  {kind:'media',text:'5 篇中有 3 篇只有文字'},
  {kind:'hour',text:'3 篇集中在 09:00–12:00'},
  {kind:'length',text:'篇均 112 字，高于其余帖子的 77 字'},
]);
const P=(hour,len,extra)=>Object.assign({hour,text:'x'.repeat(len)},extra||{});
const texts=(top,rest,opts)=>core.topTraits(top,rest,opts).map((t)=>t.text);
// top<3 无 trait
assert.deepStrictEqual(texts([P(9,50),P(10,50)],[P(8,10)]),[]);
// 视频≥ceil(n/2) 优先于带媒体维度；全带视频用「都/All」
assert.deepStrictEqual(texts([P(9,50,{hasVideo:1}),P(9,50,{hasVideo:1}),P(9,50,{hasVideo:1})],[P(8,10)]),
  ['3 篇全都配了视频','3 篇集中在 09:00–12:00','篇均 50 字，高于其余帖子的 10 字']);
// 带媒体≥60% 且高出余帖占比>15pp 才报并附其余占比；差≤15pp 不报媒体维度
assert.strictEqual(texts([P(9,50,{hasImage:1}),P(10,50,{hasImage:1}),P(11,50,{hasImage:1}),P(12,50),P(13,50)],
  [P(8,50),P(8,50),P(8,50),P(8,50)])[0],'5 篇中有 3 篇配图或视频（其他帖子 0%）');
assert.deepStrictEqual(texts([P(9,50,{hasImage:1}),P(10,50,{hasImage:1}),P(11,50,{hasImage:1}),P(12,50),P(13,50)],
  [P(8,50,{hasImage:1}),P(8,50,{hasImage:1}),P(8,50),P(8,50)]),
  ['3 篇集中在 09:00–12:00','篇均 50 字']);
// 时段为对齐 3 小时桶（8/9/10 点→09:00–12:00 桶内 2 篇），非任意滑动窗；未达 ceil(n/2) 不报
assert.deepStrictEqual(texts([P(8,50),P(9,50),P(10,50)],[]),
  ['3 篇全都只有文字','2 篇集中在 09:00–12:00','篇均 50 字']);
assert.deepStrictEqual(texts([P(8,50),P(14,50),P(20,50)],[P(1,40)]),
  ['3 篇全都只有文字','篇均 50 字']);
// 文章跳过媒体维度、字数用标题口径；差≤30% 只报平均
assert.deepStrictEqual(texts([P(9,20,{hasImage:1,kind:'article'}),P(10,22,{hasImage:1,kind:'article'}),P(11,18,{hasImage:1,kind:'article'})],
  [P(8,40,{hasImage:1,kind:'article'})],{isArticle:true}),
  ['3 篇集中在 09:00–12:00','标题篇均 20 字，低于其余文章的 40 字']);
assert.deepStrictEqual(texts([P(9,20,{kind:'article'}),P(10,22,{kind:'article'}),P(11,18,{kind:'article'})],
  [P(8,24,{kind:'article'})],{isArticle:true}),
  ['3 篇集中在 09:00–12:00','标题篇均 20 字']);
// EN/JA 自有文案
assert.deepStrictEqual(texts([P(9,50,{hasVideo:1}),P(9,50,{hasVideo:1}),P(9,50,{hasVideo:1})],[P(8,10)],{lang:'en'}),
  ['Every one of the 3 carry video','3 landed in 09:00–12:00','50 chars a post, above the rest (10)']);
assert.deepStrictEqual(texts([P(9,50),P(10,50),P(11,50)],[P(8,10)],{lang:'ja'}),
  ['3件ともは文字だけ','3件が 09:00–12:00 に集中','1件平均50字、残り（10字）より長め']);
// 字数码点计数：emoji 不按 UTF-16 双倍
assert.strictEqual(texts([{hour:9,text:'😀'.repeat(10)},{hour:10,text:'😀'.repeat(10)},{hour:11,text:'😀'.repeat(10)}],[])[2],'篇均 10 字');
// media 字符串/数组形状兼容
assert.strictEqual(texts([P(9,50,{media:'video'}),P(9,50,{media:[{type:'video'}]}),P(9,50,{media:'none'})],[])[0],'3 篇中有 2 篇配了视频');
const js=fs.readFileSync(path.join(__dirname,'..','src','workbench.js'),'utf8');
assert.ok(js.includes('formulaStatsLine(r)'));
assert.ok(js.includes('s.traits')&&js.includes('lang: lang()'));
console.log('formula stats line ok');
