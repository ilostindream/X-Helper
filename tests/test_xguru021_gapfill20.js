const fs=require('fs'),path=require('path'),assert=require('assert'),vm=require('vm');
const R=(f)=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');
let n=0;const ok=(c,m)=>{assert.ok(c,m);n++;};
// risk 元数据泄漏净化
const RR=require('../src/reply-review-core.js');const c=[{id:'1'}];
ok(RR.parseDraftResponse(JSON.stringify([{id:'1',reply:'说得对，确实方便。\nrisk: none',risk:'none'}]),c)[0].draft==='说得对，确实方便。','尾行 risk 剥离');
ok(RR.parseDraftResponse(JSON.stringify([{id:'1',reply:'好用，省事。 risk: none',risk:'none'}]),c)[0].draft==='好用，省事。','行尾 risk 剥离');
ok(RR.sanitizeDraft('正文\nriskNote: 无\nrisk: review')==='正文','多行元数据剥离');
ok(RR.sanitizeDraft('正文提到 risk: none 这个词组别删，继续聊').includes('risk: none'),'正文中间不误删');
const salv=RR.parseDraftResponse('[{"id":"1","reply":"截断也能救。","risk":"none"',c);
ok(salv[0].draft==='截断也能救。'&&salv[0].risk==='none','流式截断字段抢救');
ok(R('src/reply-review.js').includes('R.sanitizeDraft(item.draft)'),'发送前再净化');
// storage 脏集
const backup=R('src/backup.js'),bg=R('src/background.js'),content=R('src/content.js'),wb=R('src/workbench.js'),settings=R('src/settings.js');
ok(backup.includes('cacheDirty')&&backup.includes('archiveDirty')&&!backup.includes('cacheFlushCursor'),'backup 脏集无轮转');
ok(backup.includes('sameTw(prevTw, tw)'),'同值不标脏');
ok(bg.includes('if (changed) await chrome.storage.local.set'),'background 无变化跳写');
ok(content.includes('metaDirty')&&!content.includes('__xamMetaSig'),'meta 脏集替代采样签名');
ok(content.includes("markMetaDirty('rel',h)"),'rel-only 必标脏');
ok(wb.includes('loadDataSoon')&&wb.includes('onlyKeys'),'workbench 分组+合并');
ok(settings.includes('scanTask')&&settings.includes('dirtyArticles'),'共享调度器');
for(const f of ['src/content.js','src/follower-lens.js','src/translate.js','src/backup.js']) ok(R(f).includes('scanTask'),f+' 接入调度');
ok(R('src/follower-lens.js').includes('return [handle, u.followers'),'follower sig 含 handle');
ok(backup.includes('dataset.bkId'),'backup 按钮 id 签名');
ok(content.includes("tweetIdOf(art) || '') + '|'"),'adCache 签名含 id');
// 调度器合并实跑
const sandbox={console,setTimeout,clearTimeout,requestAnimationFrame:(f)=>f()};
sandbox.window=sandbox;vm.createContext(sandbox);
const seg=settings.slice(settings.indexOf('const scanTasks'),settings.indexOf('window.XAM.storageSet'));
vm.runInContext('window.XAM={};'+seg,sandbox);
let runs=[];const a1={id:1},a2={id:2};
sandbox.window.XAM.scanTask('x',(arts)=>runs.push(arts),10,new Set([a1]));
sandbox.window.XAM.scanTask('x',(arts)=>runs.push(arts),10,new Set([a2]));
setTimeout(()=>{ok(runs.length===1&&runs[0].size===2,'调度合并脏集只跑一次');console.log('gapfill20 '+n+' passed');},40);
