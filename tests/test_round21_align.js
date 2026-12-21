// 第二十一轮五区对齐商店版0.1.26断言（不升版277）
const fs=require('fs'),path=require('path'),assert=require('assert');
const R=path.join(__dirname,'..'),rd=p=>fs.readFileSync(path.join(R,p),'utf8');
let pass=0,fail=0;const check=(n,f)=>{try{f();pass++;console.log('  ✓ '+n)}catch(e){fail++;console.log('  ✗ '+n+' — '+e.message)}};
check('A CSS深色速度字/金卡/画廊矮屏',()=>{const c=rd('src/workbench.css');assert.ok(c.includes('#86dfb2'));assert.ok(c.includes('.xwb-acct-info'));assert.ok(c.includes('max-height:440px'));assert.ok(/\.xwb-rbar-track[^}]*transparent/.test(c)||c.includes('去灰'))});
check('B core双认/classify/canStartPrivateChat',()=>{assert.ok(rd('src/benchmarks-core.js').includes('reposts'));assert.ok(rd('src/workbench-core.js').includes('classifySkillPrompt'));assert.ok(rd('src/ai-brain-core.js').includes('canStartPrivateChat'));assert.ok(rd('src/ai-sprite-core.js').includes('replyTargetLabel'))});
check('C 发布定位/保存关闭/合成Esc',()=>{assert.ok(rd('src/content.js').includes('revealPublishedPost'));assert.ok(rd('src/reply-review.js').includes('筛选已保存'));assert.ok(rd('src/tip.js').includes('isTrusted'))});
check('D radarPostUrl去死链/intent兜底',()=>{const w=rd('src/workbench.js');assert.ok(w.includes('const radarPostUrl'));assert.ok(!w.includes("x.id : '#'"));assert.ok(rd('src/share-poster.js').includes('intent/post'))});
check('禁区未引入',()=>{const m=rd('manifest.json');assert.ok(!/downloads|media[-_]?backup|post-markdown/i.test(m));assert.strictEqual(JSON.parse(m).version,'1.9.281')});
console.log('\n第二十一轮：'+pass+' 通过，'+fail+' 失败');process.exit(fail?1:0);
