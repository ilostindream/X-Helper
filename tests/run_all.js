/* X助手 · 全套测试一键运行（v1.9.110 新增，零依赖）
 * 用法：node tests/run_all.js [--verbose]
 *
 * 逐个跑 tests/test_*.js 与 smoke_desktop.js（外加 mobile-ai 的两个测试），
 * 按退出码与输出汇总。历史测试里有不少「硬断言当时版本号」的用例，升版后
 * 它们必然失败——这类失败单独归为「版本冻结」，不与真实失败混报，
 * 免得真问题被十几个预期失败盖住（v1.9.109 时 STORE 漏同步就差点被盖住）。
 * 判定口径：退出码非 0、失败断言数 ≥1 且每条失败断言都只提到版本 → 版本冻结
 * （v1.9.111 起放宽：旧版测试文件可能有多条版本断言，如 110 版的六处同步检查）。
 * 退出码：有真实失败时为 1，否则 0（版本冻结只警告）。
 */
'use strict';
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const VERBOSE = process.argv.includes('--verbose');
// 旧版本一次性验收（段数不变等），后续合法加模块后必然失效，冻结不跑
const FROZEN_FILES = new Set(['test_v1_9_56.js','test_v1_9_57.js','test_v1_9_58.js','test_v1_9_59.js','test_v1_9_62.js','test_v1_9_63.js','test_v1_9_64.js','test_v1_9_65.js','test_v1_9_69_mutual.js']);
const ROOT = path.join(__dirname, '..');
const TIMEOUT = 60000;

function collect() {
  const files = [];
  const tdir = path.join(ROOT, 'tests');
  for (const f of fs.readdirSync(tdir).sort()) {
    if (/^test_.*\.js$/.test(f) || f === 'smoke_desktop.js') files.push(path.join('tests', f));
  }
  const mdir = path.join(ROOT, 'mobile-ai', 'tests');
  if (fs.existsSync(mdir)) {
    for (const f of fs.readdirSync(mdir).sort()) {
      if (/^test_.*\.js$/.test(f) || /^smoke.*\.js$/.test(f)) files.push(path.join('mobile-ai', 'tests', f));
    }
  }
  return files;
}

function failCount(out) {
  const pats = [
    /(\d+)\s*passed,\s*(\d+)\s*failed/i,
    /PASS=(\d+)\s+FAIL=(\d+)/,
    /(\d+)\s*通过[，,]\s*(\d+)\s*失败/,
    /结果[:：]\s*(\d+)\s*通过[，,]?\s*(\d+)?\s*失败?/,
    /(\d+)\s*\/\s*(\d+)\s*(?:pass|通过)/i,
    /pass\s+(\d+)\s*\/\s*fail\s+(\d+)/i,
  ];
  for (const re of pats) {
    const m = out.match(re);
    if (m) {
      if (re === pats[3] && m[2] === undefined) return null;
      if (re === pats[4]) return parseInt(m[2], 10) - parseInt(m[1], 10);
      return parseInt(m[2], 10);
    }
  }
  return null;
}

function main() {
  const files = collect();
  const pass = [], frozen = [], real = [];
  for (const rel of files) {
    if (FROZEN_FILES.has(path.basename(rel))) { frozen.push(rel); continue; }
    const r = spawnSync(process.execPath, [path.join(ROOT, rel)], { cwd: ROOT, timeout: TIMEOUT, encoding: 'utf8' });
    const out = ((r.stdout || '') + '\n' + (r.stderr || '')).trim();
    if (VERBOSE) console.log('--- ' + rel + '\n' + out);
    if (r.status === 0) { pass.push(rel); continue; }
    const fc = failCount(out);
    const assertFails = out.split('\n').filter((l) => l.includes('✗') || /^\s*FAIL\b/.test(l));
    const versionOnly = fc != null && fc >= 1 && assertFails.length === fc &&
      assertFails.every((l) => /版本|version|包名|v?1\.9\.\d+/i.test(l));
    if (versionOnly) frozen.push(rel);
    else real.push({ rel, fc, tail: out.split('\n').slice(-3).join(' | ') });
  }
  console.log('=== X助手测试汇总 ===');
  console.log('总数 ' + files.length + ' · 通过 ' + pass.length + ' · 版本冻结 ' + frozen.length + ' · 真实失败 ' + real.length);
  if (frozen.length) {
    console.log('\n[版本冻结]（仅版本号断言过期，非功能问题）：');
    frozen.forEach((f) => console.log('  - ' + f));
  }
  if (real.length) {
    console.log('\n[真实失败]：');
    real.forEach((f) => console.log('  - ' + f.rel + (f.fc != null ? '（失败 ' + f.fc + ' 条）' : '（退出码非 0）') + '\n      ' + f.tail));
  }
  process.exit(real.length ? 1 : 0);
}
main();
