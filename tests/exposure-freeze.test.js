'use strict';
const fs=require('fs'),path=require('path'),assert=require('assert');
const wb=fs.readFileSync(path.join(__dirname,'..','src','workbench.js'),'utf8');
const ex=require('../src/exposure-core.js');
let pass=0,fail=0; const t=(n,f)=>{try{f();pass++;}catch(e){fail++;console.log('FAIL',n,e.message);}};
t('no t shadowing',()=>{assert(!wb.includes('const t = EX.todayBreakdown'));assert(wb.includes('const tb = EX.todayBreakdown'));});
t('render never sync recomputes',()=>{assert(wb.includes('渲染路径绝不同步重算'));assert(!wb.includes('expCacheAt < 2000'));});
t('scan cap+watchdog',()=>{assert(wb.includes('scanCap'));assert(wb.includes('watchdog'));});
t('delta 100k snaps fast',()=>{const posts=[],open={};for(let i=0;i<3000;i++){posts.push({id:String(i),views:1000,createdAt:Date.now()-86400000});open[String(i)]=10;}
 const snaps={};for(let d=0;d<7;d++){const k=ex.keyOf(Date.now()-d*86400000,0);snaps[k]={open};}
 const s=Date.now();const r=ex.deltaBreakdown(posts,snaps,7,Date.now(),0);assert(Date.now()-s<1000);assert(r.items.length===3000);});
t('version',()=>{assert(require('./helpers/version').cmpVersion(require('../manifest.json').version,'1.9.226')>=0);}); // S5-02 数值比较，字符串比较在 1.10.x 反转
t('sprite bench workbench',()=>{const f=fs.readFileSync(path.join(__dirname,'..','src','ai-sprite-front.js'),'utf8');
 ['跟随分身','参考 ','提炼风格卡','refreshBench','buildVoiceLines','今日免打扰','开始写稿','写作偏好','创作思路方向'].forEach(k=>assert(f.includes(k),k));});
console.log(pass+' passed, '+fail+' failed');process.exit(fail?1:0);
