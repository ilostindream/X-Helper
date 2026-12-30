'use strict';
const assert=require('assert');const fs=require('fs');const path=require('path');
const read=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');
let pass=0;const ok=(n,f)=>{f();pass++;console.log('  ✓ '+n);};
const bg=read('src/background.js'),opt=read('src/options.js'),man=JSON.parse(read('manifest.json'));
ok('DEAD_KEYS 只含真死键且不在其他 src 读写',()=>{
  const m=bg.match(/DEAD_KEYS = \[([^\]]*)\]/);const keys=[...m[1].matchAll(/'([^']+)'/g)].map(x=>x[1]);
  assert.deepStrictEqual(keys,['xam_hot_auto_v1','xam_pro_trial_v1','xam_bk_history_v1','xam_bk_tweets_v1','xam_schema_v1','xam_share_poster_tpl_v1','xam_follower_insights_v1','xam_visibility_v1','xam_update_state_v1','xam_update_shown_v1','xam_upgrade_shown_v1']); // S2-20 bk 死键+schema 入表；2026-12-29 已删功能死键入表
  for(const f of fs.readdirSync(path.join(__dirname,'..','src')).filter(x=>x.endsWith('.js')&&x!=='background.js')){
    const s=read('src/'+f);for(const k of keys)assert.ok(!s.includes(k),f+' uses '+k);
  }
});
ok('首次安装开引导页+SW保活长任务',()=>{
  assert.ok(bg.includes("details.reason === 'install'"));assert.ok(bg.includes('openOptionsPage'));
  assert.ok(bg.includes('swKeepAlive'));assert.ok(bg.includes('callLLMInner'));
});
ok('hkhelp 死域名移除+描述口径',()=>{
  assert.ok(!man.host_permissions.some(h=>h.includes('hkhelp')));
  assert.ok(JSON.parse(read('_locales/zh_CN/messages.json')).appDesc.message.includes('数据主要存本机'));
  assert.ok(!opt.includes("o !== 'https://hkhelp.pages.dev'"));
});
ok('文章权限只在保存点击申请+https校验',()=>{
  assert.ok(opt.includes("saveArtUrl(true)"));assert.ok(opt.includes("saveArtUrl(false)"));
  assert.ok(opt.includes('文章地址须为 https'));
});
ok('引导里程碑真计数+单次走完剩余段',()=>{
  assert.ok(opt.includes('relationCount:Object.keys'));assert.ok(opt.includes('slice(_si)'));
  assert.ok(!opt.includes('postCount:0,relationCount:0'));
});
ok('触摸粗指针目标',()=>{
  assert.ok(read('src/workbench.css').includes('pointer:coarse'));
});

console.log('gapfill12: '+pass+' passed');
// 追加断言在文件尾执行
