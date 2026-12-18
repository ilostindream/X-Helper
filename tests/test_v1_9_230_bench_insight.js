const fs=require('fs'),assert=require('assert');
global.window=global; require('../src/benchmarks-core.js');
const BC=global.XAM.BenchmarksCore;
// 第二十三轮 B 区：第三行标签对齐商店版 copilot buildStyleCardPrompt「语气：」（旧断言口吻：作废）
assert.strictEqual(BC.normalizeStyleCard('1. 数字开场\n短句换行\n- 口吻犀利'),'开场：数字开场\n节奏：短句换行\n语气：口吻犀利');
const ins=BC.parseInsight('[HOOK] 数字钩子\n[WHY] 反差\n[FORMULA] 数字+结论\n[REUSE] 换赛道套用');
assert.strictEqual(ins.hook,'数字钩子'); assert.strictEqual(ins.reuse,'换赛道套用');
const recipe=BC.buildBorrowRecipe({text:'原帖'},ins,'zh');
assert.ok(recipe.includes('钩子：数字钩子')&&!recipe.split('\n').includes('原帖'));
const fm=BC.parseFormula('[FORMULA] 数字开场+实测\n[TOPICS]\n1. 选题一\n2. 选题二\n3. 选题三');
assert.strictEqual(fm.topics.length,3); assert.ok(fm.formula.includes('数字开场'));
const wb=fs.readFileSync(__dirname+'/../src/workbench.js','utf8');
for(const k of ['bm-formula','bm-insight','bm-borrow','bmGenFormula','bmBorrow'])assert.ok(wb.includes(k),k);
assert.ok(!wb.includes("data-act=\"draft\" data-v=\"bench:' + esc(b.handle) + '\">✦"));
console.log('230 bench insight ok');
