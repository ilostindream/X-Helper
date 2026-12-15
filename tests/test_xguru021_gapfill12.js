'use strict';
const assert=require('assert');const fs=require('fs');const path=require('path');
const read=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');
let pass=0;const ok=(n,f)=>{f();pass++;console.log('  ✓ '+n);};
const bg=read('src/background.js'),opt=read('src/options.js'),man=JSON.parse(read('manifest.json'));
ok('DEAD_KEYS 只含真死键且不在其他 src 读写',()=>{
  const m=bg.match(/DEAD_KEYS = \[([^\]]*)\]/);const keys=[...m[1].matchAll(/'([^']+)'/g)].map(x=>x[1]);
  assert.deepStrictEqual(keys,['xam_hot_auto_v1']);
  for(const f of fs.readdirSync(path.join(__dirname,'..','src')).filter(x=>x.endsWith('.js')&&x!=='background.js')){
    const s=read('src/'+f);for(const k of keys)assert.ok(!s.includes(k),f+' uses '+k);
  }
});
ok('首次安装开引导页+SW保活长任务',()=>{
  assert.ok(bg.includes("details.reason === 'install'"));assert.ok(bg.includes('openOptionsPage'));
  assert.ok(bg.includes('swKeepAlive'));assert.ok(bg.includes('makeZipInner'));assert.ok(bg.includes('callLLMInner'));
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

ok('zip 不在 SW mint blob+进度走 tabs+下载顶层监听',()=>{
  assert.ok(!bg.includes('URL.createObjectURL('));
  assert.ok(bg.includes('chrome.tabs.sendMessage(tabId'));
  assert.ok(bg.includes('_dlPending'));
  assert.ok(read('src/backup.js').includes('atob(r.b64)'));
  assert.strictEqual(man.minimum_edge_version,'112'); // CSS 嵌套需 112+
});
console.log('gapfill12: '+pass+' passed');
// 追加断言在文件尾执行
