'use strict';
/* 0.1.31 第五轮 C 区锁定（2026-12-21）：新界面 aria 语义复核 + 深色对比度量化。
 * 范围：xbti posts/view(产品管理)/hover dock/index、payout-feedback 条、
 * share-trial revoked（workbench 页内形态 vs 原版 panel alertdialog）。
 * 结论：store 副本 aria/role 行与原版逐字相同，无缺失可补；原版亦无
 * aria-expanded/haspopup/live/labelledby（xbti+pf 两边皆无），不擅加。
 * 对比度只量化报数、颜色值一律未改（改色待 Stone 拍板）；低于 4.5 的
 * 三对（action 白字、goal ✓、pf 提交钮）均为原版同色，数值锁防漂移。
 * run_all 自动收录 test_*.js。 */
const fs = require('fs'), path = require('path'), os = require('os'), assert = require('assert');
const ROOT = path.join(__dirname, '..');
const ORIG = path.join(os.homedir(), 'workspace', 'xguru-store', '0.1.31_0');
const hasOrig = fs.existsSync(path.join(ORIG, 'src/store/xbti/posts.js'));
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const readOrig = (p) => fs.readFileSync(path.join(ORIG, p), 'utf8');
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };

const FILES = ['src/store/xbti/posts.js', 'src/store/xbti/view.js',
  'src/store/xbti/hover.js', 'src/store/xbti/index.js',
  'src/store/xbti/recommend.js', 'src/store/payout-feedback/view.js'];
const ariaLines = (src) => src.split('\n')
  .filter((l) => /aria-|role=/.test(l)).map((l) => l.trim()).sort();
const colorMultiset = (src) => (src.match(/#[0-9a-fA-F]{3,8}\b/g) || [])
  .map((c) => c.toLowerCase()).sort();

for (const f of FILES) {
  const ours = read(f);
  ok(ariaLines(ours).length >= 0, f + ' 可读');
  if (hasOrig) {
    /* A 区内部一致性偏离预算（2026-12-21 合并锁）：posts.js 新增 4 行
     * aria（Mix role=img、装饰星号/svg aria-hidden、焦点回退选择器），
     * 剔除后与原版逐字相同；新增行数锁死防无拍板漂移。 */
    const dev = f === 'src/store/xbti/posts.js'
      ? ariaLines(ours).filter((l) => /role="img"':''|aria-hidden="true">✦|^const stats=.*aria-hidden|^if\(refocus\)/.test(l))
      : [];
    if (f === 'src/store/xbti/posts.js') ok(dev.length === 4, 'posts A 区 aria 偏离恰 4 行');
    assert.deepStrictEqual(ariaLines(ours).filter((l) => !dev.includes(l)), ariaLines(readOrig(f)),
      f + ' aria/role 行集与原版逐字相同（A 区偏离除外）'); n++;
    assert.deepStrictEqual(colorMultiset(ours), colorMultiset(readOrig(f)),
      f + ' 颜色多重集与原版相同（未改色）'); n++;
  }
  /* 原版没有的语义不擅加：两边皆无 expanded/haspopup/live/labelledby/
   * describedby/controls（故无 aria 指向不存在 id 的问题） */
  ok(!/aria-(expanded|haspopup|live|labelledby|describedby|controls)/.test(ours),
    f + ' 无原版外 aria-expanded/haspopup/live/labelledby');
}

/* 逐项语义锚点（出处行见轮次报告） */
const posts = read('src/store/xbti/posts.js');
ok(posts.includes('role="img" aria-label="🫪"'), 'posts face role=img+label');
ok(posts.includes("b.setAttribute('aria-pressed',String(mode===i))"), 'posts modes aria-pressed 同步');
ok(posts.includes('role="status"') && posts.includes("section.setAttribute('aria-busy',String(waiting))"),
  'posts status + aria-busy');
ok(posts.includes("node.setAttribute('aria-label',heading+' · '+summary)"), 'posts 图表点 aria-label');
ok(posts.includes('heat-legend" role="img" aria-label='), 'posts heat 图例 role=img+label');
const view = read('src/store/xbti/view.js');
ok(view.includes('role="checkbox" aria-checked="${selection.includes(i)}" aria-label="${name}"'),
  '产品管理 checkbox role/checked/label（name 已 esc）');
ok(view.includes('class="goal" aria-pressed="${s.goals.includes(g)}"'), 'goals aria-pressed');
ok(view.includes('role="${tone===\'error\'?\'alert\':\'status\'}" tabindex="-1"'),
  'xbti feedback 条 error=alert/余=status+tabindex-1');
ok(view.includes('<section role="dialog" aria-modal="true" aria-label="XBTI" class="box">'),
  'xbti modal dialog+modal+label');
ok(view.includes('data-xb="close" aria-label="${L(\'关闭\',\'Close\')}"'), 'modal 关闭钮 label');
ok(view.includes('aria-label="${L(\'搜索标签\',\'Search tags\')}"') &&
   view.includes('aria-label="${L(\'写作偏好\',\'Writing preferences\')}"') &&
   view.includes('aria-label="${L(\'放大身份卡\',\'Preview card\')}"'), '搜索/偏好/放大 label');
ok(view.includes('aria-label="${en?\'Previous\':\'上一个\'}"') &&
   view.includes('aria-label="${en?\'Next\':\'下一个\'}"'), '产品 rail 前后钮 label');
const hover = read('src/store/xbti/hover.js');
ok(!/aria-|role=/.test(hover), 'hover dock 面板无 role/label（原版同款，标注不擅加）');
ok(hover.includes("panel.style.background=dark?'#15202b':'white'"), 'dock 深色底 #15202b');
const pf = read('src/store/payout-feedback/view.js');
ok(pf.includes('<span role="status"></span>') && pf.includes('<details class="pf'),
  'feedback 条 details/summary 原生展开 + role=status 播报');
const wb = read('src/workbench.js');
ok(wb.includes('wbLicMsg ? \'<div class="xwb-set-note" role="status" aria-live="polite">\''),
  'revoked 等试用消息 role=status+aria-live=polite（原版 alertdialog 为弹窗形态，页内不照搬）');
ok(wb.includes("aria-label=\"' + esc(L3('分享帖链接', 'Share post link'"),
  '试用链接输入 aria-label（原版「帖子链接」，文案差已标注）');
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
 * posts.js:174 dark 变量、hover.js:48 面板底、view.js:33 night 变量、
 * view.js:43/49/50/65/70/72-73/98、posts.js:204/240-241/283、
 * payout-feedback/view.js:18、workbench.css:650-651/886 */
const PAIRS = [
  ['posts ink/面板', '#eff3f4', '#15202b', 14.76, true],
  ['posts sub/面板', '#a8b8c6', '#15202b', 8.12, true],
  ['posts blue/面板', '#60bfff', '#15202b', 8.16, true],
  ['posts blue/soft', '#60bfff', '#172d40', 7.00, true],
  ['posts sub/soft', '#a8b8c6', '#172d40', 6.96, true],
  ['posts modes 未选 sub/edge 轨', '#a8b8c6', '#354453', 4.91, true],
  ['posts modes em', '#874600', '#ffebbd', 6.15, true],
  ['posts chart-tip 深字/ink 底', '#15202b', '#eff3f4', 14.76, true],
  ['posts upgrade 钮', '#482a00', '#ffcf53', 8.90, true],
  ['view ink/paper', '#eff5ff', '#15202b', 15.06, true],
  ['view sub/paper', '#b3c2d3', '#15202b', 9.09, true],
  ['view link/paper', '#65bdff', '#15202b', 8.07, true],
  ['view link/pale', '#65bdff', '#1e3349', 6.32, true],
  ['view feedback error 夜', '#ff99a3', '#401f2b', 7.13, true],
  ['view feedback success 夜', '#76e4b7', '#123a34', 8.06, true],
  ['view danger 夜/paper', '#ff958e', '#15202b', 7.81, true],
  ['view badge', '#6f3900', '#ffcf52', 6.32, true],
  ['view chip 蓝', '#0069b6', '#e3f3ff', 5.01, true],
  ['view chip 紫', '#6c32b4', '#efe7ff', 6.37, true],
  ['view chip 绿', '#007250', '#dff8ee', 5.34, true],
  ['view product-logo', '#0067ad', '#e5f3ff', 5.25, true],
  ['view checkbox 选中白字', '#ffffff', '#0071bf', 5.10, true],
  ['view dots/paper', '#149cfc', '#15202b', 5.65, true],
  ['pf 提交钮白字', '#ffffff', '#137fc4', 4.32, false],
  ['view action 白字 16px/720', '#ffffff', '#139ef4', 2.91, false],
  ['view action hover 白字', '#ffffff', '#008add', 3.70, false],
  ['view goal ✓ 白字', '#ffffff', '#149ff9', 2.85, false],
  ['wb revoked note mute/bg', '#8b98a5', '#16181c', 6.04, true],
];
const below = [];
for (const [name, fg, bg, want, pass] of PAIRS) {
  const got = ratio(fg, bg);
  ok(Math.abs(got - want) < 0.02, name + ' 对比度 ' + got.toFixed(2) + ' ≈ 锁值 ' + want);
  ok((got >= 4.5) === pass, name + ' 4.5 达标判定=' + pass + '（实测 ' + got.toFixed(2) + '）');
  if (!pass) below.push(name);
}
ok(below.length === 4, '低于 4.5 共 4 对（pf 钮/action/hover/goal✓，全原版同色待拍板）');
/* 原版 share-trial revoked 夜色对照（panel.js:48/51）：hint/tint 7.10、
 * ink/tint 14.02；我方 note 6.04 低于原版但过 4.5，形态不同不照搬色 */
ok(Math.abs(ratio('#abb6c1', '#322714') - 7.10) < 0.02, '原版 revoked hint/tint 7.10');
ok(Math.abs(ratio('#f5fbff', '#322714') - 14.02) < 0.02, '原版 revoked ink/tint 14.02');

console.log('round5 c aria+contrast: ' + n + ' pass, 0 fail');
