/* 来源门禁回归（2026-12-29 删减残留清理）
 * tools/source-gate.js 扫运行时与对外文案竞品留痕，仅 AGPL 署名
 * （LICENSE/NOTICE/README 署名行）与品牌防御映射 ZH_BRAND 放行。
 * 本测试锁：① 现仓门禁 0 命中；② 注入竞品词能被抓（门禁真拦截）；
 * ③ AGPL 署名行放行不误报。
 */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
let pass = 0, fail = 0;
function ok(cond, name) {
  if (cond) { pass++; } else { fail++; console.log('FAIL: ' + name); }
}
const { scan } = require('../tools/source-gate.js');

const report = scan();
ok(report.scanned > 50, '门禁扫描文件数 >50，实际 ' + report.scanned);
ok(report.hits.length === 0, '现仓竞品留痕 0 处' +
  (report.hits.length ? '：' + report.hits.map((h) => h.file + ':' + h.line).join(' | ') : ''));

// 注入验证：临时仓放竞品词必须被抓，AGPL 署名行必须放行
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'source-gate-'));
try {
  fs.mkdirSync(path.join(tmp, 'src'));
  fs.writeFileSync(path.join(tmp, 'src', 'bad.js'), "const x = 'XGuru';\nconst y = 'XHunt';\n");
  fs.writeFileSync(path.join(tmp, 'README.md'),
    '基于开源扩展 XGuru（AGPL-3.0）二次开发\n普通行提到 XGuru 不放行\n');
  fs.writeFileSync(path.join(tmp, 'LICENSE'), 'XGuru AGPL text\n');
  const r2 = scan(tmp);
  const files = r2.hits.map((h) => h.file + ':' + h.line).sort();
  ok(JSON.stringify(files) === JSON.stringify(['README.md:2', 'src/bad.js:1', 'src/bad.js:2']),
    '注入竞品词被抓且 AGPL 署名/License 放行，实际 ' + files.join(' | '));
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}

console.log(pass + ' 通过，' + fail + ' 失败');
process.exit(fail ? 1 : 0);
