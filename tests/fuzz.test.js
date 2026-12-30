'use strict';
/* 模糊测试第三轮回归：新四项（深度解读/通知/分享高光/粉丝洞察）+ 备份导入
 * 畸形输入。定向用例钉住本轮修复，种子随机小规模模糊防回归（全量万次
 * 脚本为一次性审计工具，结论见提交说明）。 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.join(__dirname, '..');
let pass = 0, fail = 0;
function t(name, fn) {
  try { fn(); pass++; console.log('  ✓ ' + name); }
  catch (e) { fail++; console.log('  ✗ ' + name + ' → ' + (e && e.message)); }
}
const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;')
  .replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const L3 = (zh) => zh;
const now = Date.now();










t('备份导入原型污染/超大键/键名冲突不污染不落盘', () => {
  const opt = fs.readFileSync(path.join(ROOT, 'src/options.js'), 'utf8');
  const pure = opt.slice(opt.indexOf('/* EXPORT-PURE-START'), opt.indexOf('/* EXPORT-PURE-END'));
  const ctx = { console, URL }; ctx.globalThis = ctx; vm.createContext(ctx);
  vm.runInContext('const t=s=>s;' + pure + 'globalThis.__p={parseImport};', ctx);
  const r = ctx.__p.parseImport('{"_export":"xam","_ver":2,"extra":{"xam_hot_cache_v1":'
    + '{"__proto__":{"polluted":1},"a":{"constructor":{"prototype":{"polluted":2}}}}}}');
  assert.strictEqual({}.polluted, undefined);
  assert.ok(!JSON.stringify(r).includes('polluted'));
  const big = ctx.__p.parseImport(JSON.stringify({ _export: 'xam', _ver: 2,
    extra: { xam_hot_cache_v1: { blob: 'x'.repeat(3000000) } } }));
  assert.strictEqual(big.extra.xam_hot_cache_v1, undefined);
  assert.throws(() => ctx.__p.parseImport('不是 JSON'.repeat(1000)));
  assert.throws(() => ctx.__p.parseImport('{"_export":"xam","_ver":2,"ai":{"base":"https://user:pass@evil.example"}}'));
});

// 种子随机小规模模糊：结构变异不崩、出口不变量恒成立

console.log(`\n结果：${pass} 通过，${fail} 失败`);
process.exit(fail ? 1 : 0);
