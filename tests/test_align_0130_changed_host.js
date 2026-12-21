'use strict';
/* 0.1.30 变更文件+宿主接线锁定（第二段） */
const fs=require('fs'),path=require('path'),assert=require('assert'),vm=require('vm');
const ROOT=path.join(__dirname,'..');const read=p=>fs.readFileSync(path.join(ROOT,p),'utf8');
let n=0;const ok=(c,m)=>{assert.ok(c,m);n++;};
const manifest=JSON.parse(read('manifest.json'));
ok(manifest.version==='1.9.280','未升版');
assert.deepStrictEqual(manifest.permissions,['storage','unlimitedStorage','alarms']);n++;
// 接线存在性：不再只取 [0]
ok(!read('src/workbench.js').includes('panelTools[0]'),'workbench 不只取 panelTools[0]');
ok(!read('src/content.js').includes('feedTools[0]'),'content 不只取 feedTools[0]');
ok(read('src/workbench.js').includes('panelToolsList'),'panelTools 全创建');
ok(read('src/content.js').includes('feedToolsList'),'feedTools 全创建');
ok(read('src/workbench.js').includes("st.dataset.xamStyles"),'XAM.styles 注入面板 shadow');
ok(read('src/background.js').includes("xam:account-start")&&read('src/background.js').includes('server_pending'),'account-start 诚实降级');
ok(read('src/background.js').includes("xam:update-action"),'update-action');
ok(read('src/workbench.js').includes('data-xwb-pred-history'),'prediction-history 入口');
ok(read('src/ai-sprite-front.js').includes("'surprise'"),'surprise 卡');
ok(read('src/settings.js').includes('metricAutoPeek')&&read('src/settings.js').includes('updateAutoPeek'),'四类提醒开关');
// 品牌/xguru.org 残留零（新增段）
for(const f of ['src/store-adapter.js','src/payout-celebration.js','src/earnings-ui.js']){
  const body=read(f).split('\n').filter(l=>!l.trim().startsWith('//')&&!l.trim().startsWith('*')).join('\n');
  ok(!body.includes('xguru.org'),'无 xguru.org 请求 '+f);
  ok(!body.includes('蓝V大神'),'无蓝V大神文案 '+f);
}
// 纯函数 fixture
const ctx={console,URL,Date,Math,JSON,Object,Array,String,Number,Boolean,RegExp,Error,Promise,Map,Set,WeakMap};
ctx.globalThis=ctx;ctx.window=ctx;ctx.self=ctx;
vm.createContext(ctx);
vm.runInContext(read('src/text-core.js'),ctx);
vm.runInContext(read('src/store-adapter.js'),ctx);
const X=ctx.XAM;
ok(X.copilot.TEMPLATES.map(t=>t.id).join(',')==='contrarian,surprise,checklist,quote,story','TEMPLATES 顺序');
const acct={handle:'stone',copilot:{}};
const choices=X.copilot.templateChoices({post:'surprise'},{mode:'post',catalog:X.copilot.TEMPLATES});
ok(choices.templates[0].id==='surprise'&&choices.defaultId==='surprise','默认 surprise 置顶');
X.copilot.setTemplateDefault(acct,{mode:'post'},'story');
ok(acct.copilot.templateDefaults.post==='story','setTemplateDefault');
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
// update-state transact/handleAction
const ctx2={console,URL,Date,Math,JSON,Object,Array,String,Number,Boolean,RegExp,Error,Promise,Map,Set};
ctx2.globalThis=ctx2;vm.createContext(ctx2);
vm.runInContext(read('src/update-state-core.js'),ctx2);
const US=ctx2.XAM.updateState;
ok(US.UPGRADE_SHOWN.startsWith('xam_')&&US.UPDATE_SHOWN.startsWith('xam_'),'shown 键 xam 前缀');
(async()=>{
  const data={};const local={get:async k=>({[k]:data[k]}),set:async o=>Object.assign(data,o)};
  await US.transact(local,st=>US.applyNativeUpdateAvailable(st,'1.9.278','1.9.279',5000));
  ok(data[US.STORAGE_KEY].status==='ready'&&data[US.STORAGE_KEY].firstSeenAt===5000,'transact+firstSeenAt');
  const r1=await US.handleAction(local,'1.9.278',{action:'claim',version:'1.9.279',status:'ready'},6000);
  const r2=await US.handleAction(local,'1.9.278',{action:'claim',version:'1.9.279',status:'ready'},7000);
  ok(r1.claimed===true&&r2.claimed===false,'claim 单次');
  console.log('align_0130_changed_host: '+n+' passed');
})().catch(e=>{console.error(e);process.exit(1);});
