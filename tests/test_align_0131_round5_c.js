/* 0.1.31 第五轮 C 区锁定（2026-12-21）：新界面 aria 语义复核 + 深色对比度量化。
 * XBTI 模块已完整移除（src/store/xbti/ 整目录删除），原 xbti
 * posts/view/hover/index/recommend 的 aria/对比度断言随之删除；
 * payout-feedback 已完整删除（2026-12-22 精简）；本文件只保留
 * share-trial revoked（workbench 页内形态）与 wb 对比度数值锁。
 * 对比度只量化报数、颜色值一律未改（改色待 Stone 拍板）；低于 4.5 的
 * 数值锁防漂移。
 * run_all 自动收录 test_*.js。 */
const fs = require('fs'), path = require('path'), os = require('os'), assert = require('assert');
const ROOT = path.join(__dirname, '..');
const ORIG = path.join(os.homedir(), 'workspace', 'xguru-store', '0.1.31_0');
const hasOrig = false; // payout-feedback 已删，原版对照段随之删除
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const readOrig = (p) => fs.readFileSync(path.join(ORIG, p), 'utf8');
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };

const FILES = []; // payout-feedback 已完整删除（2026-12-22 精简）
const ariaLines = (src) => src.split('\n')
  .filter((l) => /aria-|role=/.test(l)).map((l) => l.trim()).sort();
const colorMultiset = (src) => (src.match(/#[0-9a-fA-F]{3,8}\b/g) || [])
  .map((c) => c.toLowerCase()).sort();

for (const f of FILES) {
  const ours = read(f);
  ok(ariaLines(ours).length >= 0, f + ' 可读');
  if (hasOrig) {
    assert.deepStrictEqual(ariaLines(ours), ariaLines(readOrig(f)),
      f + ' aria/role 行集与原版逐字相同'); n++;
    assert.deepStrictEqual(colorMultiset(ours), colorMultiset(readOrig(f)),
      f + ' 颜色多重集与原版相同（未改色）'); n++;
  }
  /* 原版没有的语义不擅加：两边皆无 expanded/haspopup/live/labelledby/
   * describedby/controls（故无 aria 指向不存在 id 的问题） */
  ok(!/aria-(expanded|haspopup|live|labelledby|describedby|controls)/.test(ours),
    f + ' 无原版外 aria-expanded/haspopup/live/labelledby');
}

/* 逐项语义锚点（出处行见轮次报告） */
ok(!fs.existsSync(path.join(ROOT, 'src/store/payout-feedback')), 'payout-feedback 已完整删除');
const wb = read('src/workbench.js');
ok(wb.includes('wbLicMsg ? \'<div class="xwb-set-note" role="status" aria-live="polite">\''),
  '会员消息 role=status+aria-live=polite');
ok(!wb.includes('分享帖链接'), '试用链接输入已删');
if (hasOrig) {
  const panel = readOrig('src/store/share-trial/panel.js');
  ok(panel.includes('${revoked?\'role="alertdialog"\':\'\'} aria-label="${title}"'),
    '原版 revoked=alertdialog（形态差清册锚点）');
}

/* ---- 深色对比度量化（WCAG 2.x 相对亮度，脚本实算数值锁） ---- */
function lum(hex) {
  const c = hex.replace('#', '');
  const v = [0, 2, 4].map((i) => parseInt(c.substr(i, 2), 16) / 255)
    .map((s) => (s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4)));
  return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2];
}
const ratio = (a, b) => {
  const x = lum(a), y = lum(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
};
/* [名称, 前景, 背景, 实测, 是否小字达标 4.5]；色值出处：
 * workbench.css:650-651/886
 * （原 xbti posts/view/hover 色对随 XBTI 移除删除） */
const PAIRS = [
  ['wb revoked note mute/bg', '#8b98a5', '#16181c', 6.04, true],
];
const below = [];
for (const [name, fg, bg, want, pass] of PAIRS) {
  const got = ratio(fg, bg);
  ok(Math.abs(got - want) < 0.02, name + ' 对比度 ' + got.toFixed(2) + ' ≈ 锁值 ' + want);
  ok((got >= 4.5) === pass, name + ' 4.5 达标判定=' + pass + '（实测 ' + got.toFixed(2) + '）');
  if (!pass) below.push(name);
}
ok(below.length === 0, '低于 4.5 共 0 对（pf 提交钮随 payout-feedback 已删）');
/* 原版 share-trial revoked 夜色对照（panel.js:48/51）：hint/tint 7.10、
 * ink/tint 14.02；我方 note 6.04 低于原版但过 4.5，形态不同不照搬色 */
ok(Math.abs(ratio('#abb6c1', '#322714') - 7.10) < 0.02, '原版 revoked hint/tint 7.10');
ok(Math.abs(ratio('#f5fbff', '#322714') - 14.02) < 0.02, '原版 revoked ink/tint 14.02');

console.log('round5 c aria+contrast: ' + n + ' pass, 0 fail');
