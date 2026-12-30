'use strict';
/* X助手 · 来源门禁（2026-12-29 删减残留清理新增，零依赖）
 * 用法：node tools/source-gate.js [--json]
 * 扫运行时与对外文案中的竞品留痕：xguru / xhunt / X Auto Reply 变体 /
 * BlueV / mileson / 蓝V大神。仅允许两类例外：
 *   ① LICENSE / NOTICE 全文（AGPL 法律文本）；
 *   ② README.md 中 AGPL 署名行（版权说明 / 开源与致谢，含 AGPL 字样）。
 * 品牌防御映射 ZH_BRAND（把原版品牌词在界面上替换为 X助手）是防直出
 * 机制而非留痕，src/i18n-core.js 与 src/i18n-sw.js 的 ZH_BRAND 定义行
 * 及词典中对应键行放行，逐行核定、不得扩围。
 * 历史记录文件（docs/naming-changes.md 改名对照、CHANGELOG.md 历史条目、
 * docs/upstream-study.md 上游研究）不在扫描范围：它们记录来源与改名
 * 事实本身，删之即毁审计链；运行时与商店文案才是门禁对象。
 * 有命中退出码 1，供 tests/source-gate.test.js 接入全量测试。
 */
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');

const PATTERNS = [
  /xguru/i,
  /xhunt/i,
  /x[\s_-]?auto[\s_-]?reply/i,
  /bluev/i,
  /blue[\s_-]v[\s_-]x\b/i,
  /mileson/i,
  /蓝V大神/,
  /蓝V小精灵/,
];

const SCAN_FILES = ['manifest.json', 'LISTING.md', 'README.md', 'docs/privacy.html'];
const SCAN_DIRS = ['src', '_locales', 'listing-assets'];
const TEXT_EXTS = ['.js', '.json', '.html', '.css', '.md', '.txt', '.svg'];

function walk(dir, out) {
  out = out || [];
  if (!fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const abs = path.join(dir, e.name);
    if (e.isDirectory()) walk(abs, out);
    else if (TEXT_EXTS.some((x) => e.name.endsWith(x))) out.push(abs);
  }
  return out;
}

function isAllowed(rel, line) {
  if (rel === 'LICENSE' || rel === 'NOTICE') return true;
  // README AGPL 署名行：版权说明与开源致谢，法律义务保留
  if (rel === 'README.md' && /AGPL/.test(line)) return true;
  // 品牌防御映射定义行（ZH_BRAND）：替换原版品牌词、防界面直出
  if ((rel === 'src/i18n-core.js' || rel === 'src/i18n-sw.js') && /ZH_BRAND\s*=/.test(line)) return true;
  if ((rel === 'src/i18n-core.js' || rel === 'src/i18n-sw.js') && /ZH_BRAND/.test(line) && /品牌/.test(line)) return true;
  // 词典中品牌防御键行（键为原版品牌词、值为 X助手译名）
  if ((rel === 'src/i18n-en.json' || rel === 'src/i18n-ja.json') &&
      /"(蓝V大神|恭喜成为蓝V大神|蓝V小精灵草稿建议|用蓝V小精灵帮我评价)":/.test(line)) return true;
  return false;
}

function scan(root) {
  root = root || ROOT;
  const files = [];
  for (const f of SCAN_FILES) if (fs.existsSync(path.join(root, f))) files.push(path.join(root, f));
  for (const d of SCAN_DIRS) walk(path.join(root, d), files);
  const hits = [];
  for (const abs of files) {
    const rel = path.relative(root, abs).split(path.sep).join('/');
    const lines = fs.readFileSync(abs, 'utf8').split('\n');
    lines.forEach((line, i) => {
      if (!PATTERNS.some((re) => re.test(line))) return;
      if (isAllowed(rel, line)) return;
      hits.push({ file: rel, line: i + 1, text: line.trim().slice(0, 160) });
    });
  }
  return { scanned: files.length, hits };
}

if (require.main === module) {
  const report = scan();
  if (process.argv.includes('--json')) {
    console.log(JSON.stringify(report, null, 1));
  } else if (report.hits.length) {
    console.log('来源门禁未过：' + report.hits.length + ' 处竞品留痕');
    for (const h of report.hits) console.log('  ' + h.file + ':' + h.line + '  ' + h.text);
  } else {
    console.log('来源门禁通过：扫描 ' + report.scanned + ' 个文件，竞品留痕 0 处（AGPL 署名与品牌防御映射除外）');
  }
  process.exit(report.hits.length ? 1 : 0);
}

module.exports = { scan, PATTERNS, isAllowed };
