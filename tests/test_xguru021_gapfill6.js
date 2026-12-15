const fs=require('fs'),assert=require('assert');
const C=require('../src/workbench-core.js');
let n=0; const ok=(c,m)=>{assert(c,m);n++;};
// focus trap
ok(C.trapFocusIndex(3,2,false)===0,'tab wraps'); ok(C.trapFocusIndex(3,0,true)===2,'shift wraps');
ok(C.trapFocusIndex(3,1,false)===-1,'mid no intercept'); ok(C.trapFocusIndex(3,-1,false)===0,'outside enters');
ok(C.trapFocusIndex(0,0,false)===-1,'empty');
// safe url
ok(C.safeHttpsUrl('https://x.com/a')==='https://x.com/a','https ok');
ok(C.safeHttpsUrl('javascript:alert(1)')==='','js rejected'); ok(C.safeHttpsUrl('data:text/html,x')==='','data rejected');
ok(C.safeHttpsUrl('//evil.com')==='','protocol-relative rejected'); ok(C.safeHttpsUrl('/home')==='/home','relative ok');
// 429 gate
const now=1000000; ok(C.rateGateUntil(now,0,429,0)===now+900000,'429 15m');
ok(C.rateGateUntil(now,now+5000,0,0)===now+5000,'stored kept'); ok(C.rateGateUntil(now,now-1,0,0)===0,'expired cleared');
ok(C.rateGateUntil(now,0,429,(now+60000)/1000)===now+60000,'reset respected');
// inject filter
ok(C.injectUrlWorth('https://x.com/i/api/graphql/abc/HomeTimeline'),'timeline worth');
ok(!C.injectUrlWorth('https://x.com/i/api/1.1/jot/client_event.json'),'telemetry skipped');
ok(!C.injectUrlWorth('https://x.com/home'),'non-api skipped');
// manifest dedupe
const m=JSON.parse(fs.readFileSync('manifest.json','utf8'));
const seen={}; let dup=0;
for(const c of m.content_scripts){const key=c.world; for(const j of c.js||[]){const k=key+'|'+j; if(seen[k]&&c.run_at==='document_idle'&&seen[k]==='document_start')dup++; seen[k]=c.run_at;}}
// idle workbench reopen is intentional single-file pass; cores needed if start failed
ok(m.content_scripts[2].js.length===3,'idle pass slim'); ok(!m.content_scripts[2].css,'idle css deduped');
ok(!m.content_scripts[3].js.includes('src/tooltip-core.js')&&!m.content_scripts[4].js.includes('src/tooltip-core.js'),'tooltip deduped');
// rel split + export + security wiring
const bg=fs.readFileSync('src/background.js','utf8'),wb=fs.readFileSync('src/workbench.js','utf8'),
opt=fs.readFileSync('src/options.js','utf8'),eu=fs.readFileSync('src/earnings-ui.js','utf8'),inj=fs.readFileSync('src/inject.js','utf8');
ok(bg.includes("REL_KEY = 'xam_rel_v1'")&&bg.includes('delete out.rel'),'rel split');
ok(wb.includes('trapFocusIndex')&&wb.includes('xam_bm_rate_gate_v1')&&wb.includes('safeHttpsUrl'),'wb wiring');
ok(opt.includes('xam_acct_vault_v1')&&opt.includes('xam_studio_v1')&&!opt.split('EXPORT_HISTORY_KEYS')[1].split('];')[0].includes('license'),'export complete no license');
ok(eu.includes('ev.origin !== location.origin'),'earnings origin check');
ok(inj.includes('SKIP_RE')&&inj.includes('worth(url)'),'inject prefilter');
ok(C.ACCOUNT_SCOPED_KEYS.includes('xam_rel_v1'),'rel account scoped');
console.log('gapfill6',n,'passed');
