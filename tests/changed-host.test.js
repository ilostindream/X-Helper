'use strict';
/* 0.1.30 变更文件+宿主接线锁定（第二段） */
const fs=require('fs'),path=require('path'),assert=require('assert'),vm=require('vm');
const ROOT=path.join(__dirname,'..');const read=p=>fs.readFileSync(path.join(ROOT,p),'utf8');
let n=0;const ok=(c,m)=>{assert.ok(c,m);n++;};
const manifest=JSON.parse(read('manifest.json'));
ok(manifest.version===require('./helpers/version').EXPECTED_VERSION,'未升版');
assert.deepStrictEqual(manifest.permissions,['storage','unlimitedStorage']);n++;
// 接线存在性：不再只取 [0]
ok(!read('src/workbench.js').includes('panelTools[0]'),'workbench 不只取 panelTools[0]');
ok(!read('src/content.js').includes('feedTools[0]'),'content 不只取 feedTools[0]');
ok(read('src/ai-sprite-front.js').includes("'surprise'"),'surprise 卡');
ok(read('src/settings.js').includes('metricAutoPeek'),'四类提醒开关');
// 品牌/上游域名 残留零（新增段）
for(const f of ['src/module-adapter.js','src/earnings-ui.js']){
  const body=read(f).split('\n').filter(l=>!l.trim().startsWith('//')&&!l.trim().startsWith('*')).join('\n');
  ok(!body.includes('上游域名'),'无 上游域名 请求 '+f);
  ok(!body.includes('蓝V大神'),'无蓝V大神文案 '+f);
}
// 纯函数 fixture
const ctx={console,URL,Date,Math,JSON,Object,Array,String,Number,Boolean,RegExp,Error,Promise,Map,Set,WeakMap};
ctx.globalThis=ctx;ctx.window=ctx;ctx.self=ctx;
vm.createContext(ctx);
vm.runInContext(read('src/text-core.js'),ctx);
vm.runInContext(read('src/module-adapter.js'),ctx);
const X=ctx.XAM;
ok(X.copilot.TEMPLATES.map(t=>t.id).join(',')==='contrarian,surprise,checklist,quote,story','TEMPLATES 顺序');
const hist=X.store.forecastHistory({ocr:{payouts:[{date:'2026-12-10',amount:100}]},
  payoutForecasts:{'2026-12-10':{payDate:'2026-12-10',mid:80,updatedAt:Date.parse('2026-12-09')}},
  payoutEstimateSnapshots:{}});
ok(hist.length===1&&hist[0].delta===20,'forecastHistory delta');
const pause=X.store.nextSpiritPause('2h',null,1000000);
ok(pause.until===1000000+7200000,'spiritPause 2h');
ok(X.store.allowsReminder({metricAutoPeek:true},'metricAutoPeek',pause,1000000,1000000)===false,'暂停期不提醒');
ok(X.store.allowsReminder({metricAutoPeek:true},'metricAutoPeek',pause,pause.until+1,pause.until+1)===true,'恢复后提醒');
ok(X.store.allowsReminder(null,'metricAutoPeek',null,0,0)===false,'settings 缺失不提醒');
ok(X.store.allowsReminder({metricAutoPeek:false},'metricAutoPeek',null,0,0)===false,'类别关不提醒');
console.log('align_0130_changed_host: '+n+' passed');
