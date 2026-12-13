const fs=require('fs'),assert=require('assert');
global.window=global; global.location={origin:'https://x.com'};
global.addEventListener=()=>{}; global.postMessage=()=>{};
require('../src/benchmarks-core.js'); require('../src/benchmarks-ui.js');
const BX=global.XAM.benchmarks, BC=global.XAM.BenchmarksCore;
// v1.1 user_timeline 数组格式（兜底通道）
const v11=JSON.stringify([
 {id_str:'1',full_text:'hello world',created_at:'Sun Dec 13 10:00:00 +0000 2026',favorite_count:5,retweet_count:2,reply_count:1,
  user:{id_str:'44196397',screen_name:'elonmusk',name:'Elon Musk',profile_image_url_https:'https://pbs.twimg.com/a.jpg',followers_count:200000000}},
 {id_str:'2',full_text:'RT @someone: x',created_at:'Sun Dec 13 11:00:00 +0000 2026',
  retweeted_status:{id_str:'9',full_text:'orig',created_at:'Sun Dec 13 09:00:00 +0000 2026',user:{screen_name:'someone'}},
  user:{id_str:'44196397',screen_name:'elonmusk',name:'Elon Musk'}},
 {id_str:'3',full_text:'a reply',created_at:'Sun Dec 13 12:00:00 +0000 2026',in_reply_to_status_id_str:'1',
  user:{id_str:'44196397',screen_name:'elonmusk',name:'Elon Musk'}}]);
let r=BX.parseTimeline(v11,'elonmusk');
assert.strictEqual(r.posts.length,3,'v11 posts '+r.posts.length);
assert.strictEqual(r.profile.handle,'elonmusk'); assert.strictEqual(r.profile.name,'Elon Musk');
assert.strictEqual(r.posts[0].authorHandle,'elonmusk');
assert.ok(r.posts[1].isRetweet && r.posts[2].isReply);
// 归档：只存原创
const st=BC.ensureState(null); BC.addBenchmark(st,{handle:'elonmusk',name:'elonmusk'});
BC.mergeBenchmarkProfile(st,'elonmusk',r.profile,Date.now());
BC.mergeBenchmarkTweets(st,'elonmusk',r.posts,Date.now());
const bm=BC.findBenchmark(st,'elonmusk');
assert.strictEqual(bm.posts.length,1); assert.strictEqual(bm.name,'Elon Musk'); assert.strictEqual(bm.userId,'44196397');
// GraphQL 格式 + profile 优先匹配目标账号（首条是别人也不能抢）
const entry=(id,txt,sn,name,views)=>({content:{itemContent:{tweet_results:{result:{rest_id:id,views:views?{count:String(views)}:undefined,
 legacy:{id_str:id,full_text:txt,created_at:'Sun Dec 13 10:00:00 +0000 2026',favorite_count:9},
 core:{user_results:{result:{rest_id:sn==='elonmusk'?'44196397':'1',core:{screen_name:sn,name},legacy:{followers_count:200000000,profile_image_url_https:'https://pbs.twimg.com/a.jpg'}}}}}}}}});
const gql=JSON.stringify({data:{entries:[entry('10','other','other','Other'),entry('11','mine','elonmusk','Elon Musk',47260000)]}});
r=BX.parseTimeline(gql,'elonmusk');
assert.strictEqual(r.posts.length,2); assert.strictEqual(r.profile.handle,'elonmusk');
assert.strictEqual(r.posts[1].views,47260000);
// 拉取链路源码断言：v1.1 秒拿 id + 时间线兜底 + 不再空 features
const inj=fs.readFileSync(__dirname+'/../src/inject.js','utf8');
for(const k of ['users/show.json?screen_name=','statuses/user_timeline.json?','bmInFlight','mutQidNext(\'UserTweets\''])assert.ok(inj.includes(k),k);
assert.ok(!inj.includes("features=%7B%7D"),'empty features gone');

// 详情头像 + 失败保留 profile + 模板重放/fieldToggles 断言
const wb=fs.readFileSync(__dirname+'/../src/workbench.js','utf8');
assert.ok(wb.includes('xwb-bmava lg'),'detail avatar rendered');
assert.ok(wb.includes('authorFollowers: C.num(tw.fc)'),'passive followers mapped');
const bui=fs.readFileSync(__dirname+'/../src/benchmarks-ui.js','utf8');
assert.ok(bui.includes('profile: res.profile || null'),'error path keeps profile');
for(const k of ['mutUserTpl','usertweets_tpl_http_','fieldToggles','user_by_screen_name_http_'])assert.ok(inj.includes(k),k);
console.log('bench fetch chain ok');
