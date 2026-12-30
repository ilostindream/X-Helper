const assert = require('assert');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const js = fs.readFileSync(path.join(ROOT, 'src/workbench.js'), 'utf8');
const css = fs.readFileSync(path.join(ROOT, 'src/workbench.css'), 'utf8');
const mf = JSON.parse(fs.readFileSync(path.join(ROOT, 'manifest.json'), 'utf8'));

let pass = 0;
function ok(name, fn) { fn(); pass++; console.log('  ✓', name); }

console.log('v1.9.200 收益柱状态与配色');

ok('版本号格式正确（动态读 manifest）', () => {
  assert.ok(/^\d+\.\d+\.\d+$/.test(mf.version), '版本应为 1.9.x，当前 ' + mf.version);
});

ok('预估柱金额显示整期预估（amt），不再显示 soFar', () => {
  const at = js.indexOf('meMoney0(amt)'); // 第十三批轨A：金额格式化收口 meMoney0，柱顶仍 amt
  assert.ok(at > 0, '金额用 amt');
  assert.ok(!/const val = [^\n]*soFar/.test(js), '不得再用 soFar 当柱顶金额');
});

ok('预估柱＝浅蓝底 + 实线框 + 底部实心已赚段（第十九批轨G 暖砂蓝）', () => {
  assert.ok(css.includes('.xwb-bartrack .xwb-bar-full{position:relative;overflow:hidden;box-sizing:border-box;background:#dbeafe;border:1.5px solid #60a5fa;border-radius:7px 7px 3px 3px}'), '实线框定义');
  assert.ok(css.includes('.xwb-bartrack .xwb-bar-earned{position:absolute;left:0;right:0;bottom:0;background:#3b82f6'), '底部实心蓝');
  const seg = js.slice(js.indexOf('function meBarEarnedFillHtml'), js.indexOf('const val =', js.indexOf('function meBarColHtml'))); // 第十三批轨A：已赚段抽函数
  assert.ok(seg.includes('xwb-bar-full') && seg.includes('xwb-bar-earned'), '预估柱渲染含两层');
});

ok('已发放柱暖砂，不再用蓝色渐变（第十九批轨G）', () => {
  assert.ok(css.includes('.xwb-bartrack i{width:100%;display:block;background:#e2dad0'), '暖砂 #e2dad0');
  assert.ok(css.includes('.xwb-bartrack i{width:100%;display:block;background:#e2dad0'), '默认柱体纯色（累计柱条纹除外）');
});

ok('预估柱金额蓝色且字号 13px、日期加粗深色', () => {
  assert.ok(css.includes('.xwb-barcol.is-est .xwb-barval{color:#2563eb;font-size:13px}'));
  assert.ok(css.includes('.xwb-barcol.is-est .xwb-bardate{color:var(--fg);font-weight:700}'));
});

ok('图例三色块：已发放暖砂 / 已赚蓝 / 预估实线框（第十九批轨G）', () => {
  assert.ok(css.includes('.xwb-barlegend i.paid{background:#e2dad0}'));
  assert.ok(css.includes('.xwb-barlegend i.earned{background:#3b82f6}'));
  assert.ok(css.includes('.xwb-barlegend i.est{box-sizing:border-box;background:#dbeafe;border:1.5px solid #60a5fa}'));
});

ok('深色模式同步：已发放钢蓝 #3d5a73、预估半透明蓝', () => {
  assert.ok(css.includes('.xwb-bartrack i{background:#3d5a73}'));
  assert.ok(css.includes('.xwb-bartrack .xwb-bar-full{background:rgba(29,155,240,.18);border-color:var(--xh-blue)}'));
});

ok('三语：200 旧更新说明孤儿词条已清（r9）', () => {
  const i18n = require('./helpers/i18n.js').virtualSource();
  const vm = require('vm');
  const pure = i18n.slice(i18n.indexOf('/* PURE:BEGIN */'), i18n.indexOf('/* PURE:END */'));
  const ctx = {};
  vm.createContext(ctx);
  vm.runInContext(pure + ';this.EN=EN;this.JA=JA;', ctx);
  const key = '· 收益柱改整期预估金额，已发放实心灰、预估虚线框，对齐参考配色';
  assert.ok(!ctx.EN[key] && !ctx.JA[key], '旧更新说明词条应已删');
});

ok('图例已赚对齐原版', () => {
  assert.ok(js.includes("t('已赚')"), '图例用已赚');
  assert.ok(!js.includes('xwb-est-head'), 'v1.9.260 无金额头');
  assert.ok(css.includes('.xwb-barlegend i.paid{background:#3d5a73}'), '深色图例钢蓝同步');
});

ok('图例四态（0.1.24）：累计+封账/仅封账/已赚/下次预估', () => {
  const at = js.indexOf('function meBarLegendHtml'); // 第十三批轨A：图例抽函数
  const seg = js.slice(at, at + 2200);
  // 已赚态：已发放→已赚→整期预估
  const iPaid = seg.indexOf("t('已发放')", seg.indexOf('if (showEarned) {'));
  const iCur = seg.indexOf("t('已赚')", seg.indexOf('if (showEarned) {'));
  const iEst = seg.indexOf("L3('整期预估'", seg.indexOf('if (showEarned) {'));
  assert.ok(iPaid >= 0 && iCur > iPaid && iEst > iCur, '已赚态顺序已发放<已赚<整期预估');
  assert.ok(seg.includes("t('待发')") && seg.includes("t('待发放')") && seg.includes("t('已封账')") && seg.includes("L3('下次预估'"), '四态文案齐全');
});

console.log(`  ${pass}/${pass} 通过`);
