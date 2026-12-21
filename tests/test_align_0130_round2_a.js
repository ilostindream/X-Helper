'use strict';
/* 0.1.30 第二轮深挖 A 区锁定（loading-dance，2026-12-20；xbti 段已随
 * 模块完整移除删除）：
 * 1) loading-dance 两文件归一化后与原版逐字一致（命名空间/品牌/键名
 *    映射外零漂移）、partners.webp 资源字节一致；
 * 2) loading-dance：动画时长逐值、prefers-reduced-motion 结构、首载时序。
 * 原版树缺席时跳过逐字段（与 round8 先例一致），结构断言照跑。 */
const fs = require('fs'), path = require('path'), assert = require('assert'), crypto = require('crypto');
const ROOT = path.join(__dirname, '..');
const ORIG = path.join(ROOT, '..', 'xguru-store', '0.1.31_0');
const hasOrig = fs.existsSync(path.join(ORIG, 'src/store/loading-dance/page.js'));
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const readOrig = (p) => fs.readFileSync(path.join(ORIG, p), 'utf8');
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };
const eq = (a, b, m) => { assert.deepStrictEqual(JSON.parse(JSON.stringify(a)), JSON.parse(JSON.stringify(b)), m); n++; };

/* ---- 1) 归一化逐字锁 ---- */
const FILES = ['src/store/loading-dance/page.js', 'src/store/loading-dance/spinner.css'];
// 原版→咱们的既定映射（命名空间/品牌/CSS 名），此外不许有任何差异
const MAP = [
  [/root\.XP/g, 'root.XAM'], [/dataset\.xguruUi/g, 'dataset.xamUi'],
  [/蓝 V 大神/g, 'X助手'], [/XGuru/g, 'X Helper'], [/xguru\.org/g, 'xhelper.yoxp.com'],
  [/\.xguru-page-loader/g, '.xam-page-loader'], [/'xguru-page-loader'/g, "'xam-page-loader'"],
  [/xguru-page-load/g, 'xam-page-load'], [/xguru-page-reveal/g, 'xam-page-reveal'],
  [/xguru-shell-wait/g, 'xam-shell-wait'], [/xguru-dance-/g, 'xam-dance-'],
  [/--xg-/g, '--xam-'],
];
function stripOursExtras(rel, src) {
  return src.replace(/^\/\* 对齐 XGuru 0\.1\.30[^\n]*\n/, ''); // 出处头
}
if (hasOrig) {
  for (const rel of FILES) {
    let expected = readOrig(rel);
    for (const [re, to] of MAP) expected = expected.replace(re, to);
    eq(stripOursExtras(rel, read(rel)), expected, '归一化逐字一致 ' + rel);
  }
  const rel = 'src/store/loading-dance/partners.webp';
  const h = (p) => crypto.createHash('md5').update(fs.readFileSync(p)).digest('hex');
  eq(h(path.join(ROOT, rel)), h(path.join(ORIG, rel)), '资源字节一致 ' + rel);
} else console.log('（原版树缺席，跳过逐字段）');

/* ---- 2) loading-dance ---- */
const css = read('src/store/loading-dance/spinner.css');
const durations = (s) => [...s.matchAll(/animation:\s*([^;]+);/g)].map((m) => m[1].replace(/\s+/g, ' ').trim());
if (hasOrig) {
  const origCss = readOrig('src/store/loading-dance/spinner.css');
  eq(durations(css).map((d) => d.replace(/xam-/g, 'P-')),
     durations(origCss).map((d) => d.replace(/xguru-/g, 'P-')), '动画时长/缓动逐值一致');
}
for (const frag of ['xam-dance-across 3s cubic-bezier(.37,0,.63,1) infinite',
  'xam-dance-depth 3s linear infinite', 'xam-dance-column 375ms steps(9) infinite',
  'xam-dance-row 3s steps(8) infinite', 'xam-page-load 1ms', 'xam-shell-wait 1s step-end',
  'xam-page-reveal 100ms', 'transition: top 160ms ease-out'])
  ok(css.includes(frag), 'spinner 时长锁定 ' + frag);
// reduced-motion：舞蹈/显形动画只在 no-preference 内；信号动画在媒体外（减动效也要触发 page.js）
const noPref = css.slice(css.indexOf('@media (prefers-reduced-motion: no-preference)'));
ok(noPref.includes('xam-dance-across'), '舞蹈动画在 no-preference 内');
ok(css.indexOf('@keyframes xam-page-load') > css.indexOf('@media (forced-colors: none)'),
  'xam-page-load keyframes 在 forced-colors 块外');
ok(!/@media \(prefers-reduced-motion: reduce\)[^}]*xam-page-load/.test(css), '减动效不关信号动画');
const page = read('src/store/loading-dance/page.js');
for (const frag of ['SHOW_MS = 140', 'GAP_MS = 100', 'HEADER_WAIT_MS = 1500', 'LAYOUT_TOLERANCE = 4'])
  ok(page.includes(frag), 'page.js 时序常量 ' + frag);
// 首载时序：document_start + spinner.css/page.js 各自首位（与原版相对顺序一致）
const manifest = JSON.parse(read('manifest.json'));
const block = manifest.content_scripts.find((cs) => (cs.js || []).includes('src/store/loading-dance/page.js'));
eq(block.run_at, 'document_start', 'loading-dance document_start 首载');
eq(block.js[0], 'src/store/loading-dance/page.js', 'page.js 为首个 content script');
eq(block.css[0], 'src/store/loading-dance/spinner.css', 'spinner.css 为首个样式');
eq(manifest.version, '1.9.281', '未升版');
console.log('align 0.1.30 round2 A (loading-dance) ok', n, 'assertions');
