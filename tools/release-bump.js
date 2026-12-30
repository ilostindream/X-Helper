'use strict';
/* 一键升版写入（S5-01，2026-12-28 与 v1.9.284 定版同批做）。
 * 用法：node tools/release-bump.js <新版本> <日期YYYY-MM-DD> <说明JSON文件>
 * 说明JSON：{"title":"定版标题","changelog":["- 条目",...],"popup":["· 条目",...]}
 * 机械同步：manifest.version / CHANGELOG 首段 / popup 更新说明（prepend 并删最旧版，只留3版）/
 * README 当前版本 / STORE 状态行+商店包名 / listing-assets 对应版本行。
 * 历史段落里的旧版本号不动。跑完后按 docs/release-flow.md 继续：
 * generate-readme_sections → run-all → orphan-report → release-sync 商店包 → preflight。 */
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const [version, date, notesFile] = process.argv.slice(2);
if (!/^\d+\.\d+\.\d+$/.test(version || '') || !/^\d{4}-\d{2}-\d{2}$/.test(date || '') || !notesFile) {
  console.error('用法: node tools/release-bump.js <x.y.z> <YYYY-MM-DD> <说明JSON>');
  process.exit(1);
}
const notes = JSON.parse(fs.readFileSync(notesFile, 'utf8'));
const R = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const W = (p, s) => { fs.writeFileSync(path.join(ROOT, p), s); console.log('已改', p); };
function must(cond, msg) { if (!cond) { console.error('中止:', msg); process.exit(1); } }

const manifest = JSON.parse(R('manifest.json'));
const old = manifest.version;
must(old !== version, '新旧版本相同: ' + old);
console.log('升版', old, '→', version, date);

/* manifest */
W('manifest.json', R('manifest.json').replace('"version": "' + old + '"', '"version": "' + version + '"'));

/* CHANGELOG 首段 */
{
  const text = R('CHANGELOG.md');
  must(!text.startsWith('# X助手 · 更新历史\n\n## v' + version), 'CHANGELOG 已有该版段');
  const seg = '## v' + version + ' — ' + notes.title + '（' + date + '）\n\n' + notes.changelog.join('\n') + '\n\n';
  W('CHANGELOG.md', text.replace('# X助手 · 更新历史\n\n', '# X助手 · 更新历史\n\n' + seg));
}

/* popup 更新说明：prepend 新版，删最旧版（只留 3 版） */
{
  let text = R('src/popup.js');
  const start = text.indexOf("const CHANGELOG = [");
  const end = text.indexOf("].join('\\n');", start);
  must(start >= 0 && end > start, 'popup CHANGELOG 数组未找到');
  const body = text.slice(start, end);
  const lines = [...body.matchAll(/'((?:[^'\\]|\\.)*)',/g)].map((m) => m[1]);
  const sections = [];
  for (const line of lines) {
    if (/^v\d+\.\d+\.\d+$/.test(line)) sections.push([line]);
    else sections[sections.length - 1].push(line);
  }
  must(sections[0][0] === 'v' + old, 'popup 首版不是旧版: ' + sections[0][0]);
  sections.unshift(['v' + version, ...notes.popup]);
  const kept = sections.slice(0, 3).flat();
  const esc = (s) => s.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
  const rebuilt = 'const CHANGELOG = [\n' + kept.map((l) => "    '" + esc(l) + "',").join('\n') + '\n  ';
  W('src/popup.js', text.slice(0, start) + rebuilt + text.slice(end));
}

/* README 当前版本 */
{
  const text = R('README.md');
  must(text.includes('**当前版本 v' + old + '**'), 'README 当前版本行未找到');
  W('README.md', text.replace('**当前版本 v' + old + '**', '**当前版本 v' + version + '**'));
}

/* STORE 状态行 + 商店包名 */
{
  let text = R('LISTING.md');
  text = text.split('x-helper-v' + old + '.zip').join('x-helper-v' + version + '.zip');
  const m = text.match(/材料对应 v[\d.]+ 定版（\d{4}-\d{2}-\d{2}，([^）]*)）/);
  must(m, 'STORE 状态行未找到');
  /* 保留旧括号口径词（doc_version 测试查六项设置/追踪本地趋势等），新标题在前 */
  text = text.replace(m[0], '材料对应 v' + version + ' 定版（' + date + '，' + notes.title + '；含 v' + old + ' ' + m[1] + '）');
  W('LISTING.md', text);
}

/* listing-assets 对应版本行（只改行首对应声明，历史叙述不动） */
for (const f of ['listing-assets/PERMISSION-JUSTIFICATIONS.md', 'listing-assets/SUBMISSION-CHECKLIST.md']) {
  let text = R(f);
  const before = text;
  text = text.replace(new RegExp('对应 v' + old.replace(/\./g, '\\.') + ' 定版（\\d{4}-\\d{2}-\\d{2}'), '对应 v' + version + ' 定版（' + date);
  text = text.split('x-helper-v' + old + '.zip').join('x-helper-v' + version + '.zip');
  if (text !== before) W(f, text);
}
console.log('升版写入完成。注意: popup 新条目须同步补 src/i18n-en.json 与 src/i18n-ja.json 词条（键集全等）。');
console.log('下一步: generate-readme_sections → run-all → orphan-report → release-sync → preflight');
