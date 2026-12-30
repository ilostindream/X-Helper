const assert=require('assert');const fs=require('fs');const vm=require('vm');
const ctx={console,Date,Math,Set,Map,Object,Array,String,Number};ctx.globalThis=ctx;vm.createContext(ctx);
for(const dep of ['src/text-core.js','src/insight-core.js','src/earnings-core.js'])vm.runInContext(fs.readFileSync(dep,'utf8'),ctx);
vm.runInContext(fs.readFileSync('src/workbench-core.js','utf8'),ctx);
const C=ctx.XAM.WorkbenchCore;
const mine=[{text:'我用AI工具做推特运营，分享创作者增长方法'},{text:'AI工具和推特运营是创作者增长的关键'},{text:'今天聊聊比特币和加密货币市场'},{text:'比特币行情与加密货币投资记录'},{text:'扩展开发记录，浏览器插件功能更新'},{text:'浏览器插件扩展开发踩坑总结'}];
const p=C.buildProfile(mine);
assert.ok(p.keywords.length>=3,'中文画像应有关键词: '+p.keywords.join(','));
assert.ok(p.keywords.some(k=>/推特|运营|创作者|比特币|插件/.test(k)),p.keywords.join(','));
const now=Date.now();
const items=[
 {id:'1',text:'推特运营新玩法，创作者增长实测',authorHandle:'a',views:50000,likes:100,createdAt:now-3600000},
 {id:'2',text:'Random celebrity gossip story',translatedText:'比特币加密货币大涨',authorHandle:'b',views:60000,likes:100,createdAt:now-3600000},
 {id:'3',text:'完全无关的美食探店视频',authorHandle:'c',views:90000,likes:100,createdAt:now-3600000}];
const r=C.buildRadar(items,now,{profile:p,limit:40,onlyMatch:true});
assert.strictEqual(r.items.map(x=>x.id).sort().join(','),'1,2','高匹配含译文匹配且先于limit过滤');
const src=fs.readFileSync('src/workbench.js','utf8');
assert.ok(src.includes('archiveHitPosts()'),'画像含归档本人帖');
assert.ok(src.includes("['match', ic('interest'), t('为你推荐')]") && src.includes("['fast'"),'热点两档 为你推荐/高流速（实机原版）');
console.log('hot high match ok',p.keywords.slice(0,10).join(','));
const wb=fs.readFileSync('src/workbench.js','utf8');
assert.ok(wb.includes('genMyFormula')&&wb.includes('topic-draft')&&wb.includes('一键填入去写稿'),'我的爆款AI解读+选题填入');
assert.ok(!wb.includes("esc(t('开源'))"),'底栏去掉开源');
assert.ok(wb.includes('https://x.com/lostindream'),'关注作者链接');
console.log('my hits + footer ok');
const sf=fs.readFileSync('src/ai-sprite-front.js','utf8');
assert.ok(sf.includes('panelVisible()')&&sf.includes('restoreAway()'),'精灵面板离屏重定位+占位恢复');
assert.ok(sf.includes('setTimeout(finish, dur + 140)'),'飞行动画兜底');
console.log('sprite panel ok');
