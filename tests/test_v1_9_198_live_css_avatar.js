/* v1.9.198：双卡 CSS 对齐参考扩展 + 头像 @ 占位符清理 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
let pass = 0, fail = 0;
const ok = (name, fn) => {
  try { fn(); pass++; console.log('  ✓ ' + name); }
  catch (e) { fail++; console.log('  ✗ ' + name + ' — ' + e.message); }
};

const mf = JSON.parse(read('manifest.json'));
const js = read('src/workbench.js');
const css = read('src/workbench.css');
const i18n = require('./helpers/i18n.js').virtualSource();

ok('版本 1.9.198 + 固定 key 保留', () => {
  const [a, b, c] = String(mf.version).split('.').map(Number);
  assert.ok(a > 1 || (a === 1 && (b > 9 || (b === 9 && c >= 198))), '实际 ' + mf.version);
  assert.ok(mf.key && mf.key.length > 100, '固定 ID 的 key 不能丢');
});

ok('头像：有图片时清掉初始 @，无图片时回退首字母', () => {
  const at = js.indexOf("ava.style.backgroundImage = C.safeHttpsUrl(account.avatar)"); // round6 头像 https 白名单+引号
  assert.ok(at > 0, '找到头像赋值');
  const clearAt = js.indexOf("ava.textContent = '';", at);
  assert.ok(clearAt > at && clearAt - at < 220, '加载图片后必须清空 @ 占位符');
  assert.ok(js.includes("ava.style.backgroundImage = '';"), '无头像时清掉旧背景');
  assert.ok(js.includes("ava.textContent = C.firstGrapheme(account.name || '@').toUpperCase();"), '无头像时回退首字母');
});

ok('双卡布局：参考版 1:1.12 通栏 + 中间分隔线', () => {
  assert.ok(css.includes('.xwb-live-grid{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.12fr)'));
  assert.ok(css.includes('padding:8px 10px;border-radius:10px;background:var(--soft)'));
  assert.ok(css.includes('.xwb-live-7d{min-width:0;border-left:1px solid var(--line);padding-left:10px}'));
  assert.ok(css.includes('.xwb-live-card.xwb-live-open{margin:-4px -5px;padding:4px 5px;border-radius:8px'));
});

ok('双卡字号颜色：标题 11px 灰、数字 15px 黑、跌幅 11px 红', () => {
  assert.ok(css.includes('.xwb-live-hd{display:flex;align-items:center;justify-content:space-between;gap:4px;color:var(--mute);font-size:11px;white-space:nowrap}'));
  assert.ok(!css.includes('.xwb-live-hd{display:flex;align-items:center;gap:5px;color:#536471;font-size:10.5px;font-weight:600}'));
  assert.ok(css.includes('.xwb-live-num{font-size:15px;font-weight:800;font-variant-numeric:tabular-nums;color:var(--fg);display:inline-block}'));
  assert.ok(!css.includes('.xwb-live-num.blue'), '近7天数字不再染蓝');
  assert.ok(!js.includes('class="xwb-live-num blue"'), 'HTML 不挂 blue 类');
  assert.ok(css.includes('.xwb-live-val em.down{color:var(--bad);background:rgba(244,33,46,.1)}'));
});

ok('副文案与曲线：11px 蓝字、百分比弱化、1.7px 曲线 + 浅蓝填充', () => {
  assert.ok(css.includes('.xwb-live-sub{display:inline-flex;align-items:center;gap:3px;margin-top:3px;font-size:11px;font-weight:700;color:var(--blue)'));
  assert.ok(css.includes('.xwb-live-sub-pct{font-weight:500;opacity:.82}'));
  assert.ok(js.includes('class="xwb-live-sub-pct"'));
  assert.ok(css.includes('.xwb-mini{width:100%;height:22px;margin-top:3px;display:block}'));
  assert.ok(css.includes('.xwb-mini polyline{fill:none;stroke:var(--blue);stroke-width:1.7;stroke-linecap:round')); // 第十轮 B 区：原版 styles.js .spark .ln 1.7
  assert.ok(css.includes('.xwb-mini polygon{fill:rgba(29,155,240,.12)}'));
  assert.ok(js.includes('xwb-spark-wrap') && js.includes('expCubicPath(pts)'));
});

ok('双卡 DOM 结构：今日/近7天分别带 today/7d 类', () => {
  assert.ok(js.includes('class="xwb-live-card xwb-live-today xwb-live-open"'));
  assert.ok(js.includes('class="xwb-live-card xwb-live-7d xwb-live-open"'));
  assert.ok(js.includes('<div class="xwb-live-hd"><span><i class="xwb-live-dot"></i>'));
  assert.ok(js.includes('class="xwb-live-hd xwb-live-7d-h"'));
});

ok('底栏：绿点同步状态、去掉开源、关注作者/好评圆角小框', () => {
  assert.ok(js.includes('id="xwbSync" role="status" aria-live="polite"><i></i>'), '同步状态用 i 小圆点');
  assert.ok(js.includes("sync.className = 'xwb-sync xwb-sync-st' + (state ? ' st-' + state : ok ? ' st-ok' : '')"), '有同步数据时点亮绿点');
  assert.ok(!js.includes("t('开源')"), '底栏不再出现开源');
  assert.ok(js.includes('class="xwb-foot-chip"'), '关注作者圆角框');
  assert.ok(js.includes('class="xwb-foot-chip xwb-foot-rate"'), '好评圆角框');
  assert.ok(css.includes('.xwb-sync-st.st-ok i{background:#00ba7c;box-shadow:0 0 0 3px rgba(0,186,124,.16)}'));
  assert.ok(css.includes('.xwb-foot-chip{display:inline-flex;align-items:center;gap:3px;height:24px;padding:0 6px;border-radius:12px'));
  assert.ok(css.includes('.xwb-foot .xwb-rate-star{color:var(--gold)}'), 'r24e 好评星金色、chip 本体同式（原版 0.1.45 styles.js:813）');
  assert.ok(!css.includes('.xwb-foot-chip.xwb-foot-rate{color:var(--blue)'), 'r24e 好评无蓝底特殊式');
});

ok('三语：198 更新说明 EN/JA 已补', () => {
  const pure = i18n.slice(i18n.indexOf('/* PURE:BEGIN */'), i18n.indexOf('/* PURE:END */'));
  const ctx = {};
  vm.createContext(ctx);
  vm.runInContext(pure + ';this.EN=EN;this.JA=JA;', ctx);
  const keys = [
    '· 双卡字号/颜色改用参考扩展 CSS 数值，并修掉头像上残留的 @ 占位符',
    '· 底栏同步改小绿点、去掉开源，关注作者/好评改圆角小框'
  ];
  for (const key of keys) {
    assert.ok(ctx.EN[key] && ctx.EN[key] !== key, 'EN 缺译文: ' + key);
    assert.ok(ctx.JA[key] && ctx.JA[key] !== key, 'JA 缺译文: ' + key);
  }
});

ok('更新说明 CHANGELOG / popup / README / STORE 同步 198', () => {
  assert.ok(read('CHANGELOG.md').includes('## v1.9.198'));
  assert.ok(read('src/popup.js').includes("'v1.9.198'"));
  assert.ok(read('src/popup.js').includes('· 双卡字号/颜色改用参考扩展 CSS 数值，并修掉头像上残留的 @ 占位符'));
  assert.ok(read('README.md').includes('v' + mf.version));
  assert.ok(read('STORE.md').includes('x-helper-store-v' + mf.version + '.zip'));
});

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
