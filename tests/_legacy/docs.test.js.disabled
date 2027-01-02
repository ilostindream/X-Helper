// 第二十七轮 E 区（协调者收尾）：文案口径与实际行为一致
const fs = require('fs'); const path = require('path');
const root = path.join(__dirname, '..');
const read = p => fs.readFileSync(path.join(root, p), 'utf8');
let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : (fail++, console.log('FAIL', m)); };
// 配对不同步：options.js 实际行为（2814/2823）为准，privacy/STORE 不得写自动同步
for (const f of ['docs/privacy.html', 'LISTING.md']) {
  const t = read(f);
  ok(!t.includes('配对成功时会自动同步'), f + ' 无自动同步宣称');
  ok(t.includes('配对本身不同步任何数据'), f + ' 明示配对不同步');
}
// 互关七种关系（popup 本尊行等现行实现）
ok(read('LISTING.md').includes('七种关系标记'), 'STORE 七种关系');
ok(read('README.md').includes('七种关系标记'), 'README 七种关系');
// popup 静态文案与运行时修正一致、无过期分组名
const pop = read('src/popup.html');
ok(!pop.includes('时间线增强'), 'popup 无过期分组名');
ok(pop.includes('数据主要存本机，AI/网站联动按配置外发'), 'popup 静态数据口径');
ok(read('src/options.html').includes('数据主要存本机，AI/网站联动按配置外发'), 'options 静态数据口径');
console.log(`round27_e_docs: ${pass} pass ${fail} fail`);
process.exit(fail ? 1 : 0);
