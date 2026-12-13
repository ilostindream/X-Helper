/* 未入仓文件引用审计：防「测试引用不推仓库的文件，用户本地同步后失败」再犯。
 * 背景：docs/MONETIZATION.md（内部文档）、store-assets/*.png、*.zip 不进仓库；
 * test_monetization_config 先踩坑加了 exists 守卫，v1.9.143 测试又踩同一坑。
 * 规则：tests/ 与 mobile-ai/tests/ 任何文件只要引用未入仓路径，
 * 必须同时有 existsSync 守卫与 skip 打印（缺失时跳过而非抛错）。
 * 新增未入仓文件时，把路径片段加进 UNPUSHED。
 */
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
let pass = 0, fail = 0;
function ok(cond, name) {
  if (cond) { pass++; } else { fail++; console.log('FAIL: ' + name); }
}

/* 不进仓库的路径片段（引用即须守卫） */
const UNPUSHED = [
  'docs/MONETIZATION.md',
  'MONETIZATION.md',
  'store-assets/',
];

function collect(dir) {
  const abs = path.join(ROOT, dir);
  if (!fs.existsSync(abs)) return [];
  return fs.readdirSync(abs)
    .filter((f) => f.endsWith('.js'))
    .map((f) => path.join(dir, f));
}

const self = 'tests/test_unpushed_refs_audit.js';
const files = collect('tests').concat(collect('mobile-ai/tests'))
  .filter((f) => f !== self);

let refs = 0;
for (const f of files) {
  const body = fs.readFileSync(path.join(ROOT, f), 'utf8').replace(/\r\n/g, '\n');
  /* 去掉注释行：注释里提及路径（如说明文档来源）不算引用 */
  const code = body.split('\n')
    .filter((l) => !/^\s*(\/\/|\/\*|\*)/.test(l))
    .join('\n');
  for (const frag of UNPUSHED) {
    if (!code.includes(frag)) continue;
    refs++;
    ok(code.includes('existsSync'), f + ' 引用 ' + frag + ' 须有 existsSync 守卫');
    ok(/skip/.test(code), f + ' 引用 ' + frag + ' 缺失时须打印 skip');
  }
}
ok(refs > 0, '审计确实扫到未入仓引用（防扫描失效假绿）: ' + refs + ' 处');

console.log(`\n未入仓引用审计: ${pass} 通过, ${fail} 失败（引用 ${refs} 处）`);
process.exit(fail ? 1 : 0);
