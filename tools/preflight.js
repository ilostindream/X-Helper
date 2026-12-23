'use strict';
/* X助手 · 商店提交预检（零依赖）
 *
 * 用法：node tools/preflight.js [--report]
 * 默认拦截型：有问题退出码 1（第九轮 D，此前恒 0 只报告、拦不住错）；
 * --report 只报告恒退出 0，供盘点现状时用。
 * 检查：必备商店文件存在；manifest 全部引用文件存在（通配资源至少一命中）；
 * manifest 图标（icons + action.default_icon）逐个验像素尺寸与声明一致；
 * _locales 各语言 messages.json 存在且可解析；Edge logo 为 300×300；
 * store-assets 内图片尺寸；STORE.md 与 SUBMISSION-CHECKLIST.md 无占位文本。
 */
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const R = (p) => path.join(ROOT, p);
const exists = (p) => fs.existsSync(R(p));
const { collectManifestRefs, collectManifestIcons } = require('./release-sync');

function pngSize(file) {
  const b = fs.readFileSync(file);
  if (b.length < 24 || b.toString('ascii', 1, 4) !== 'PNG') return null;
  return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
}

/** 通配引用（如 icons/*.png）在磁盘上是否至少命中一个文件。 */
function wildcardHit(root, ref) {
  const [pre, post] = ref.split('*');
  const dir = path.join(root, path.dirname(pre));
  if (!fs.existsSync(dir)) return false;
  const base = path.basename(pre);
  return fs.readdirSync(dir).some((n) => n.startsWith(base) && n.endsWith(post || ''));
}

/** manifest 引用 + 图标尺寸核查（纯核查，root 可注入供测试构造缺失）。 */
function checkManifest(root, manifest) {
  const problems = [];
  const notes = [];
  const refs = collectManifestRefs(manifest);
  for (const ref of refs) {
    const hit = ref.includes('*') ? wildcardHit(root, ref) : fs.existsSync(path.join(root, ref));
    if (!hit) problems.push('[缺失] manifest 引用的文件不存在：' + ref);
  }
  notes.push('[引用] manifest 共引用 ' + refs.length + ' 个文件，缺失 ' +
    problems.filter((p) => p.includes('manifest 引用')).length + ' 个');
  for (const ic of collectManifestIcons(manifest)) {
    const file = path.join(root, ic.path);
    if (!fs.existsSync(file)) {
      problems.push('[缺失] 图标不存在（' + ic.where + ' ' + ic.size + '）：' + ic.path);
      continue;
    }
    const s = pngSize(file);
    if (!s) problems.push('[尺寸] 图标不是 PNG（' + ic.where + ' ' + ic.size + '）：' + ic.path);
    else if (s.w !== ic.size || s.h !== ic.size) {
      problems.push('[尺寸] 图标像素与声明不符（' + ic.where + ' 声明 ' + ic.size + '×' + ic.size +
        '，实际 ' + s.w + '×' + s.h + '）：' + ic.path);
    } else notes.push('[图标] ' + ic.path + ' ' + s.w + '×' + s.h + ' ✓');
  }
  const locDir = path.join(root, '_locales');
  if (fs.existsSync(locDir)) {
    for (const loc of fs.readdirSync(locDir).sort()) {
      const f = path.join(locDir, loc, 'messages.json');
      if (!fs.existsSync(f)) { problems.push('[缺失] _locales/' + loc + '/messages.json 不存在'); continue; }
      try { JSON.parse(fs.readFileSync(f, 'utf8')); notes.push('[语言] _locales/' + loc + '/messages.json 可解析 ✓'); }
      catch (e) { problems.push('[损坏] _locales/' + loc + '/messages.json 不是合法 JSON：' + e.message); }
    }
  }
  return { problems, notes };
}

function main() {
  const reportOnly = process.argv.includes('--report');
  const problems = [];
  const notes = [];
  const manifest = JSON.parse(fs.readFileSync(R('manifest.json'), 'utf8'));
  const v = manifest.version;

  const required = [
    'STORE.md',
    'store-assets/SUBMISSION-CHECKLIST.md',
    'docs/privacy.html',
    'manifest.json',
    'x-helper-store-v' + v + '.zip',
    'store-assets/edge-logo-300x300.png',
    'store-assets/promo-workbench-1280x800.png',
    'assets/banner.png',
    'assets/social-preview.png'
  ];
  for (const f of required) {
    if (!exists(f)) problems.push('[缺失] 必备文件不存在：' + f);
    else notes.push('[存在] ' + f);
  }

  const mc = checkManifest(ROOT, manifest);
  problems.push(...mc.problems);
  notes.push(...mc.notes);

  const logo = R('store-assets/edge-logo-300x300.png');
  if (fs.existsSync(logo)) {
    const s = pngSize(logo);
    if (!s || s.w !== 300 || s.h !== 300) problems.push('[尺寸] Edge logo 不是 300×300：' + (s ? s.w + '×' + s.h : '非 PNG'));
    else notes.push('[尺寸] Edge logo 300×300 ✓');
  }

  const saDir = R('store-assets');
  if (fs.existsSync(saDir)) {
    for (const name of fs.readdirSync(saDir).filter((n) => /\.png$/i.test(n)).sort()) {
      const s = pngSize(path.join(saDir, name));
      notes.push('[图片] store-assets/' + name + '：' + (s ? s.w + '×' + s.h : '非 PNG'));
      if (s && /promo|screenshot|截图/.test(name) && !(s.w === 1280 && s.h === 800)) {
        problems.push('[尺寸] ' + name + ' 不是清单要求的 1280×800');
      }
    }
  }

  for (const f of ['STORE.md', 'store-assets/SUBMISSION-CHECKLIST.md']) {
    if (!exists(f)) continue;
    const text = fs.readFileSync(R(f), 'utf8');
    const hits = text.match(/TODO|TBD|lorem ipsum/gi) || [];
    if (hits.length) problems.push('[占位] ' + f + ' 含未决占位文本：' + [...new Set(hits)].join(', '));
    else notes.push('[占位] ' + f + ' 无 TODO/TBD/lorem ✓');
  }

  console.log('=== X助手提交预检' + (reportOnly ? '（报告型）' : '') + '· 版本 ' + v + ' ===');
  notes.forEach((n) => console.log('  ' + n));
  if (problems.length) {
    console.log('\n问题 ' + problems.length + ' 项：');
    problems.forEach((p) => console.log('  ' + p));
    if (!reportOnly) process.exitCode = 1;
  } else {
    console.log('\n问题 0 项。');
  }
}

if (require.main === module) main();
module.exports = { pngSize, checkManifest, wildcardHit };
