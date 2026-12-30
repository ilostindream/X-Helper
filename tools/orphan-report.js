'use strict';
/* X助手 · 孤儿/死代码报告（S5-05，零依赖，只报告不拦截）
 * 用法：node tools/orphan-report.js [--json]
 * 三查：① i18n 词典键 − src 引用集（确定孤儿 / 疑似动态拼接两档）
 *       ② CSS 类 − JS/HTML 类名引用
 *       ③ src 文件 − manifest/页面/WAR/模块登记表引用
 * 定版前自动报（docs/release-flow.md 清单），拦截口径待误报核完再定。
 */
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');

function walk(dir, exts, out) {
  out = out || [];
  if (!fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const abs = path.join(dir, e.name);
    if (e.isDirectory()) walk(abs, exts, out);
    else if (!exts || exts.some((x) => e.name.endsWith(x))) out.push(abs);
  }
  return out;
}
const rel = (abs) => path.relative(ROOT, abs).split(path.sep).join('/');

// 运行时文本形态还原（2026-12-28 核删 18 键时实证的误报源）：
// ① HTML 实体：options.html 里 &lt;/&gt;/&#10; 写的说明与 placeholder，
//    applyDom 读到的文本节点/属性值已解码，键是解码形（标签判定说明、
//    流速规则、方向/评论 placeholder 四类）；&nbsp; 在文本节点里经
//    applyDom 空白折叠变普通空格（流速图例 '/h 正常（灰） · 🚀'）。
// ② JS 转义：单引号串里 \n 是两字符、引号不转义，运行时 t() 实参
//    才是键原文（content.js 第 4/4 步提示），JSON 转义形对不上。
// 还原只增命中（保守保留），不产生假孤儿。
function decodedVariants(srcText) {
  const html = srcText
    .replace(/&#x([0-9a-fA-F]+);/g, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(parseInt(d, 10)))
    .replace(/&nbsp;/g, ' ')
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"').replace(/&amp;/g, '&');
  const collapsed = html.replace(/[ \t ]+/g, ' ');
  const jsEscaped = srcText
    .replace(/\\n/g, '\n').replace(/\\t/g, '\t')
    .replace(/\\"/g, '"').replace(/\\'/g, "'");
  return [srcText, html, collapsed, jsEscaped];
}

function i18nOrphans(srcText) {
  const en = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/i18n-en.json'), 'utf8'));
  const ja = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/i18n-ja.json'), 'utf8'));
  const keys = [...new Set([...Object.keys(en), ...Object.keys(ja)])];
  const variants = decodedVariants(srcText);
  // 动态拼接前缀：'prefix' + var / `prefix${var}` 形态，键以该前缀开头归疑似档
  const prefixes = new Set();
  for (const m of srcText.matchAll(/['"`]([A-Za-z][\w.-]{2,}?)(?:['"`]\s*\+|\$\{)/g)) prefixes.add(m[1]);
  const definite = [], suspected = [];
  for (const k of keys) {
    // 引用形态：原文 / JSON 转义形（\\n 等）/ HTML 实体与 JS 转义还原形，任一命中算引用
    const esc = JSON.stringify(k).slice(1, -1);
    if (variants.some((v) => v.includes(k) || (esc !== k && v.includes(esc)))) continue;
    if ([...prefixes].some((p) => k.startsWith(p))) suspected.push(k);
    else definite.push(k);
  }
  return { total: keys.length, definite, suspected };
}

function cssOrphans(srcText, cssFiles) {
  const defined = new Map();
  for (const f of cssFiles) {
    const text = fs.readFileSync(f, 'utf8');
    for (const m of text.matchAll(/\.([A-Za-z_][\w-]*)\s*(?=[{,:\s.>~+])/g)) {
      if (!defined.has(m[1])) defined.set(m[1], rel(f));
    }
  }
  const orphans = [], suspected = [];
  for (const [cls, where] of defined) {
    // JS/HTML 里以完整类名出现（引号/空格/点号边界）即算引用
    const re = new RegExp('(?<![\\w-])' + cls.replace(/[-]/g, '\\-') + '(?![\\w-])');
    if (re.test(srcText)) continue;
    // 前缀拼接（'xf-st-' + style）归疑似档，不算确定孤儿
    const cut = cls.lastIndexOf('-');
    if (cut > 0 && srcText.includes(cls.slice(0, cut + 1))) suspected.push(cls + ' (' + where + ')');
    else orphans.push(cls + ' (' + where + ')');
  }
  return { total: defined.size, orphans, suspected };
}

function srcOrphans() {
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'manifest.json'), 'utf8'));
  const { collectManifestRefs } = require('./release-sync');
  const referenced = new Set(collectManifestRefs(manifest).map((r) => r.replace(/\*.*$/, '')));
  const registry = fs.existsSync(path.join(ROOT, 'docs/module-registry.md'))
    ? fs.readFileSync(path.join(ROOT, 'docs/module-registry.md'), 'utf8') : '';
  const allText = walk(path.join(ROOT, 'src'), ['.js', '.html', '.css', '.json'])
    .map((f) => fs.readFileSync(f, 'utf8')).join('\n');
  const orphans = [];
  for (const f of walk(path.join(ROOT, 'src'))) {
    const r = rel(f);
    if ([...referenced].some((x) => r === x || r.startsWith(x))) continue;
    if (registry.includes(r)) continue;
    if (allText.includes(path.basename(r))) continue;
    orphans.push(r);
  }
  return orphans;
}

function main() {
  const srcFiles = walk(path.join(ROOT, 'src'), ['.js', '.html']);
  const srcText = srcFiles.map((f) => fs.readFileSync(f, 'utf8')).join('\n');
  const i18n = i18nOrphans(srcText);
  const css = cssOrphans(srcText, walk(path.join(ROOT, 'src'), ['.css']));
  const src = srcOrphans();
  const report = {
    i18n: { total: i18n.total, definite: i18n.definite.length, suspected: i18n.suspected.length,
      definiteKeys: i18n.definite.slice(0, 50), suspectedKeys: i18n.suspected.slice(0, 50) },
    css: { total: css.total, orphans: css.orphans.length, suspected: css.suspected.length, orphanClasses: css.orphans.slice(0, 50) },
    src: { orphans: src.length, orphanFiles: src },
  };
  if (process.argv.includes('--json')) { console.log(JSON.stringify(report, null, 1)); return; }
  console.log('=== 孤儿/死代码报告（只报告不拦截）===');
  console.log('i18n 键 ' + report.i18n.total + '：确定孤儿 ' + report.i18n.definite + '，疑似动态拼接 ' + report.i18n.suspected);
  report.i18n.definiteKeys.forEach((k) => console.log('  [确定] ' + k));
  console.log('CSS 类 ' + report.css.total + '：确定无引用 ' + report.css.orphans + '，疑似前缀拼接 ' + report.css.suspected);
  report.css.orphanClasses.forEach((k) => console.log('  [css] ' + k));
  console.log('src 文件无引用 ' + report.src.orphans);
  report.src.orphanFiles.forEach((k) => console.log('  [src] ' + k));
}
if (require.main === module) main();
module.exports = { i18nOrphans, cssOrphans, srcOrphans };
