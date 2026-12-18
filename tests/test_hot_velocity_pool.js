const fs=require('fs');const assert=require('assert');
const C=require('../src/workbench-core.js');
assert.strictEqual(C.velocityText(930100),'930k/h');
assert.strictEqual(C.velocityText(2200000),'2.2M/h');
const now=Date.now();
const items=Array.from({length:300},(_,i)=>({id:i,views:i*1000,peakVelocity:999999,createdAt:now-3600000}));
const r=C.pruneRadar(items,200,now); // 按当前年龄流速排序，不冻结峰值
assert.strictEqual(r.length,200);assert.strictEqual(r[0].id,299);assert.strictEqual(r[199].id,100);
const wb=fs.readFileSync('src/workbench.js','utf8'),css=fs.readFileSync('src/workbench.css','utf8'),inj=fs.readFileSync('src/inject.js','utf8');
assert(wb.includes('C.pruneRadar(radarItems, 200'));assert(wb.includes('panelVelocityText(x.velocity)')); // 第40轮D区：面板徽章走 view.js fmtVelocity 恒一位小数口径
assert(!wb.includes("if (tab !== 'hot') return;   // 只在热点"));
assert(css.includes('border-bottom:1px solid var(--line)'));
assert(inj.includes('input && input.method'));
console.log('hot velocity pool ok');
