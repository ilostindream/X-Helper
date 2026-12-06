'use strict';
/* X助手 · 商店提交预检（报告型，零依赖）
 *
 * 用法：node tools/preflight.js
 * 只报告、不拦截：退出码恒为 0；问题以 [缺失]/[尺寸]/[占位] 行列出。
 * 检查：必备商店文件存在；Edge logo 为 300×300；store-assets 内图片尺寸；
 * STORE.md 与 store-assets/SUBMISSION-CHECKLIST.md 无未决占位文本（TODO/TBD/lorem）。
 */
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const R = (p) => path.join(ROOT, p);
const exists = (p) => fs.existsSync(R(p));

function pngSize(file) {
  const b = fs.readFileSync(file);
  if (b.length < 24 || b.toString('ascii', 1, 4) !== 'PNG') return null;
  return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
}

function main() {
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

  console.log('=== X助手提交预检（报告型）· 版本 ' + v + ' ===');
  notes.forEach((n) => console.log('  ' + n));
  if (problems.length) {
    console.log('\n问题 ' + problems.length + ' 项：');
    problems.forEach((p) => console.log('  ' + p));
  } else {
    console.log('\n问题 0 项。');
  }
  // 报告型工具：恒退出 0，不拦截提交流程。
}

if (require.main === module) main();
module.exports = { pngSize };
