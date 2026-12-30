'use strict';
/* X助手 · README 生成段落（零依赖）
 *
 * 用法：node tools/generate-readme-sections.js
 * 从源码生成三段并拼进 README.md 的标记之间（幂等，可重复跑）：
 *   <!-- GEN:features -->   功能目录 —— src/monetization-config.js 的功能项与层级
 *   <!-- GEN:settings -->   设置说明 —— src/options.js 的 GROUP_NAMES + src/settings.js 的 DEFAULTS 键数
 *   <!-- GEN:tree -->       文件结构 —— 实际目录树（_locales/、src/、tests/、tools/、docs/、icons/、assets/、listing-assets/、mobile-ai/）
 * 标记之外的人写散文（总览表、排查、口径说明等）一律不动。
 */
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const README = path.join(ROOT, 'README.md');

function genFeatures() {
  const cfg = require(path.join(ROOT, 'src', 'monetization-config.js'));
  const tierName = { free: '免费', limited: '免费（有限）', pro: 'Pro' };
  const lines = ['<!-- 本段由 tools/generate-readme-sections.js 从 src/monetization-config.js 生成，勿手改 -->', '',
    '| # | 功能 | 层级 |', '|---|---|---|'];
  cfg.FEATURES.forEach((f, i) => lines.push('| ' + (i + 1) + ' | ' + f.name + ' | ' + tierName[f.tier] + (f.limitNote ? '（' + f.limitNote + '）' : '') + ' |'));
  return lines.join('\n');
}

function genSettings() {
  const options = fs.readFileSync(path.join(ROOT, 'src', 'options.js'), 'utf8');
  const m = options.match(/const GROUP_NAMES = \[([^\]]+)\]/);
  const groups = m ? [...m[1].matchAll(/'([^']+)'/g)].map((x) => x[1]) : [];
  const settings = fs.readFileSync(path.join(ROOT, 'src', 'settings.js'), 'utf8');
  const defaultsBody = settings.slice(settings.indexOf('const DEFAULTS = {'), settings.indexOf('\n  };', settings.indexOf('const DEFAULTS = {')));
  const topKeys = [...defaultsBody.matchAll(/^    ([A-Za-z_][A-Za-z0-9_]*):/gm)].map((x) => x[1]);
  return ['<!-- 本段由 tools/generate-readme-sections.js 从 src/options.js 与 src/settings.js 生成，勿手改 -->', '',
    '- 设置页分组（' + groups.length + ' 组，与侧栏同序）：' + groups.join(' / '),
    '- 设置项共 ' + topKeys.length + ' 个顶层键，默认值与归一化规则以 `src/settings.js` 的 `DEFAULTS` / `normSettings` 为准。'].join('\n');
}

// S5-10：tree 只列 git 已跟踪文件（git ls-files 推导，不再手维护本地清单），
// 与仓库克隆一致；未跟踪新文件入仓（git add）后自动进 tree。
// git 不可用时回退全列（本地盘点用），LOCAL_ONLY 保留导出兼容旧引用、恒为空集。
const LOCAL_ONLY = new Set();
function trackedFiles() {
  try {
    const out = require('child_process').execFileSync('git', ['ls-files'], { cwd: ROOT, encoding: 'utf8' });
    return new Set(out.split('\n').filter(Boolean));
  } catch (e) { return null; }
}

function genTree() {
  const lines = ['<!-- 本段由 tools/generate-readme-sections.js 按实际目录生成，勿手改 -->', '', '```'];
  const skip = new Set(['node_modules', '.git']);
  const tracked = trackedFiles();
  const trackedUnder = (relPosix) => !tracked || [...tracked].some((f) => f.startsWith(relPosix + '/'));
  function walk(rel, depth) {
    const abs = path.join(ROOT, rel);
    const entries = fs.readdirSync(abs, { withFileTypes: true })
      .filter((e) => {
        if (skip.has(e.name) || e.name.startsWith('.')) return false;
        if (!tracked) return true;
        const rp = path.join(rel, e.name).split(path.sep).join('/');
        return e.isDirectory() ? trackedUnder(rp) : tracked.has(rp);
      })
      // 码点序而非 localeCompare：跨机器 locale/ICU 差异会让 tree 顺序漂移
      .sort((a, b) => (a.isDirectory() === b.isDirectory()
        ? (a.name < b.name ? -1 : a.name > b.name ? 1 : 0)
        : a.isDirectory() ? -1 : 1));
    for (const e of entries) {
      lines.push('  '.repeat(depth) + (e.isDirectory() ? e.name + '/' : e.name));
      if (e.isDirectory() && depth < 1) walk(path.join(rel, e.name), depth + 1);
    }
  }
  for (const top of ['manifest.json', '_locales', 'src', 'tests', 'tools', 'docs', 'icons', 'assets', 'listing-assets', 'mobile-ai']) {
    const abs = path.join(ROOT, top);
    if (!fs.existsSync(abs)) continue;
    if (fs.statSync(abs).isDirectory()) { lines.push(top + '/'); walk(top, 1); }
    else lines.push(top);
  }
  lines.push('```');
  return lines.join('\n');
}

function splice(text, marker, generated) {
  const begin = '<!-- GEN:' + marker + ' -->';
  const end = '<!-- /GEN:' + marker + ' -->';
  const block = begin + '\n' + generated + '\n' + end;
  const a = text.indexOf(begin);
  if (a >= 0) {
    const b = text.indexOf(end, a);
    if (b < 0) throw new Error('标记不成对：' + marker);
    return text.slice(0, a) + block + text.slice(b + end.length);
  }
  return null; // 调用方负责首次插入位置
}

function main() {
  let text = fs.readFileSync(README, 'utf8');
  const gens = { features: genFeatures(), settings: genSettings(), tree: genTree() };
  // 首次插入位置：features → 功能总览表后第一条列表项之前；settings → 设置页表格之后；tree → 文件结构代码块之后。
  const anchors = {
    features: '\n- 每条推文作者名旁有一个小徽章',
    settings: null, // 设置页小节末尾（下一个 ## 之前）
    tree: null
  };
  for (const [marker, gen] of Object.entries(gens)) {
    const done = splice(text, marker, gen);
    if (done !== null) { text = done; continue; }
    const begin = '<!-- GEN:' + marker + ' -->';
    const end = '<!-- /GEN:' + marker + ' -->';
    const block = '\n' + begin + '\n' + gen + '\n' + end + '\n';
    if (marker === 'features') {
      const i = text.indexOf(anchors.features);
      if (i < 0) throw new Error('找不到 features 插入锚点');
      text = text.slice(0, i) + block + text.slice(i);
    } else if (marker === 'settings') {
      const secStart = text.indexOf('## 设置页');
      const next = text.indexOf('\n## ', secStart + 1);
      if (secStart < 0 || next < 0) throw new Error('找不到 settings 插入位置');
      text = text.slice(0, next) + block + text.slice(next);
    } else if (marker === 'tree') {
      const secStart = text.indexOf('## 文件结构');
      if (secStart < 0) throw new Error('找不到 tree 插入位置');
      text = text.slice(0, secStart + '## 文件结构'.length) + block + text.slice(secStart + '## 文件结构'.length);
    }
  }
  fs.writeFileSync(README, text);
  console.log('README 生成段落已更新：features / settings / tree');
}

if (require.main === module) main();
module.exports = { genFeatures, genSettings, genTree, splice, LOCAL_ONLY };
