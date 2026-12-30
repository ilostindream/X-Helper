/* X助手 · 全套测试一键运行（v1.9.110 新增，零依赖）
 * 用法：node tests/run-all.js [--verbose] [文件名过滤子串...]
 *   例：node tests/run-all.js mutual        只跑文件名含该子串的测试
 *       node tests/run-all.js --verbose mutual    可叠加多个过滤子串（任一命中）
 *
 * 逐个跑 tests/*.js 与 desktop-smoke.test.js（外加 mobile-ai 的两个测试），
 * 按退出码汇总：退出码 0 = 通过，非 0 = 真实失败。
 *
 * 第八层第五段 S5-03/S5-04：动态「版本冻结」分类器已删除（靠正则猜失败数
 * 与版本字样会吞真失败）；写死版本号已清（S5-02，断言读 manifest/
 * CHANGELOG 单一版本源），升版不再产生冻结噪声。冻结只保留下方显式
 * 清单：每项必须带理由与到期版本，到期（manifest.version >= 到期版本）
 * 自动转真实失败，不许永久冻结。验收口径：冻结计数为零。
 * 退出码：有真实失败（含到期冻结）时为 1，否则 0。
 */
'use strict';
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const VERBOSE = process.argv.includes('--verbose');
const FILTERS = process.argv.slice(2).filter((a) => a !== '--verbose');
// 显式冻结清单（S5-03）：格式 { file: 'xxx.js', reason: '冻结理由', until: '1.9.NNN' }
// until 为到期版本：manifest.version >= until 时该项转真实失败，必须复活或删除。
// 当前为空——原 9 个冻结文件已于第八层第五段全部复活。
const FROZEN = [
];
const ROOT = path.join(__dirname, '..');
const TIMEOUT = 60000;

function cmpVersion(a, b) {
  const pa = String(a).split('.').map(Number);
  const pb = String(b).split('.').map(Number);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] || 0) - (pb[i] || 0);
    if (d) return d < 0 ? -1 : 1;
  }
  return 0;
}

function collect() {
  const files = [];
  const tdir = path.join(ROOT, 'tests');
  for (const f of fs.readdirSync(tdir).sort()) {
    if (/\.test\.js$/.test(f)) files.push(path.join('tests', f));
  }
  const mdir = path.join(ROOT, 'mobile-ai', 'tests');
  if (fs.existsSync(mdir)) {
    for (const f of fs.readdirSync(mdir).sort()) {
      if (/\.test\.js$/.test(f)) files.push(path.join('mobile-ai', 'tests', f));
    }
  }
  if (!FILTERS.length) return files;
  return files.filter((rel) => FILTERS.some((f) => path.basename(rel).includes(f)));
}

function main() {
  const version = JSON.parse(fs.readFileSync(path.join(ROOT, 'manifest.json'), 'utf8')).version;
  const frozenByFile = new Map(FROZEN.map((e) => [e.file, e]));
  const files = collect();
  const pass = [], frozen = [], real = [];
  for (const rel of files) {
    const entry = frozenByFile.get(path.basename(rel));
    if (entry) {
      if (cmpVersion(version, entry.until) >= 0) {
        real.push({ rel, tail: '冻结已到期（until ' + entry.until + '，当前 ' + version + '）：' + entry.reason });
      } else {
        frozen.push({ rel, entry });
      }
      continue;
    }
    const r = spawnSync(process.execPath, [path.join(ROOT, rel)], { cwd: ROOT, timeout: TIMEOUT, encoding: 'utf8' });
    const out = ((r.stdout || '') + '\n' + (r.stderr || '')).trim();
    if (VERBOSE) console.log('--- ' + rel + '\n' + out);
    if (r.status === 0) { pass.push(rel); continue; }
    const tail = out.split('\n').filter((l) => l.includes('✗') || /^\s*FAIL\b/.test(l)).slice(0, 3);
    real.push({ rel, tail: (tail.length ? tail : out.split('\n').slice(-3)).join(' | ') });
  }
  console.log('=== X助手测试汇总 ===');
  console.log('总数 ' + files.length + ' · 通过 ' + pass.length + ' · 冻结 ' + frozen.length + ' · 真实失败 ' + real.length);
  if (frozen.length) {
    console.log('\n[冻结]（显式清单，未到期）：');
    frozen.forEach(({ rel, entry }) => console.log('  - ' + rel + '（until ' + entry.until + '：' + entry.reason + '）'));
  }
  if (real.length) {
    console.log('\n[真实失败]：');
    real.forEach((f) => console.log('  - ' + f.rel + '\n      ' + f.tail));
  }
  process.exit(real.length ? 1 : 0);
}
main();
