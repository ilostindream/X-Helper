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
  assert.ok(/^1\.9\.\d+$/.test(mf.version), '版本应为 1.9.x，当前 ' + mf.version);
});

ok('预估柱金额显示整期预估（amt），不再显示 soFar', () => {
  const at = js.indexOf('const val = moneyText(amt);');
  assert.ok(at > 0, '金额用 amt');
  assert.ok(!/const val = [^\n]*soFar/.test(js), '不得再用 soFar 当柱顶金额');
});

ok('预估柱＝浅蓝底 + 虚线框 + 底部实心已赚段', () => {
  assert.ok(css.includes('.xwb-bartrack .xwb-bar-full{position:relative;overflow:hidden;box-sizing:border-box;background:rgba(29,155,240,.12);border:1.5px dashed #1d9bf0'), '虚线框定义');
  assert.ok(css.includes('.xwb-bartrack .xwb-bar-earned{position:absolute;left:0;right:0;bottom:0;background:#1d9bf0'), '底部实心蓝');
  const seg = js.slice(js.indexOf('const fill = p.kind === \'estimate\''), js.indexOf('const val ='));
  assert.ok(seg.includes('xwb-bar-full') && seg.includes('xwb-bar-earned'), '预估柱渲染含两层');
});

ok('已发放柱柔和蓝灰，不再用蓝色渐变', () => {
  assert.ok(css.includes('.xwb-bartrack i{width:100%;display:block;background:#9fc3dd'), '柔和蓝灰 #9fc3dd');
  assert.ok(!/\.xwb-bartrack i\{[^}]*linear-gradient/.test(css), '默认柱体无渐变');
});

ok('预估柱金额蓝色且字号 13px、日期加粗深色', () => {
  assert.ok(css.includes('.xwb-barcol.is-est .xwb-barval{color:#1d9bf0;font-size:13px}'));
  assert.ok(css.includes('.xwb-barcol.is-est .xwb-bardate{color:#0f1419;font-weight:700}'));
});

ok('图例三色块：已发放蓝灰 / 当前估算蓝 / 预估虚线框', () => {
  assert.ok(css.includes('.xwb-barlegend i.paid{background:#9fc3dd}'));
  assert.ok(css.includes('.xwb-barlegend i.earned{background:#1d9bf0}'));
  assert.ok(css.includes('.xwb-barlegend i.est{box-sizing:border-box;background:rgba(29,155,240,.14);border:1.5px dashed #1d9bf0}'));
});

ok('深色模式同步：已发放钢蓝 #3d5a73、预估半透明蓝', () => {
  assert.ok(css.includes('.xwb-bartrack i{background:#3d5a73}'));
  assert.ok(css.includes('.xwb-bartrack .xwb-bar-full{background:rgba(29,155,240,.18);border-color:#1d9bf0}'));
});

ok('三语：200 更新说明 EN/JA 已补', () => {
  const i18n = fs.readFileSync(path.join(ROOT, 'src/i18n-core.js'), 'utf8');
  const vm = require('vm');
  const pure = i18n.slice(i18n.indexOf('/* PURE:BEGIN */'), i18n.indexOf('/* PURE:END */'));
  const ctx = {};
  vm.createContext(ctx);
  vm.runInContext(pure + ';this.EN=EN;this.JA=JA;', ctx);
  const key = '· 收益柱改整期预估金额，已发放实心灰、预估虚线框，对齐参考配色';
  assert.ok(ctx.EN[key] && ctx.EN[key] !== key, 'EN 缺译文');
  assert.ok(ctx.JA[key] && ctx.JA[key] !== key, 'JA 缺译文');
});

ok('措辞准确：图例当前估算而非已赚（soFar 是曝光×单价估算、未发放）', () => {
  assert.ok(js.includes("t('当前估算')"), '图例用当前估算');
  assert.ok(!js.includes("t('已赚')"), '不得再称已赚');
  assert.ok(js.includes("t('当前估算')") && js.includes("t('其中当前估算')"));
  assert.ok(css.includes('.xwb-barlegend i.paid{background:#3d5a73}'), '深色图例钢蓝同步');
});

ok('图例顺序与柱子左右对应：整期预估→当前估算→已发放', () => {
  const at = js.indexOf('<div class="xwb-barlegend">');
  const seg = js.slice(at, at + 900);
  const iEst = seg.indexOf("t('整期预估')");
  const iCur = seg.indexOf("t('当前估算')");
  const iPaid = seg.indexOf("t('已发放')");
  assert.ok(iPaid >= 0 && iCur > iPaid && iEst > iCur, '顺序应为已发放<当前估算<整期预估');
});

console.log(`  ${pass}/${pass} 通过`);
