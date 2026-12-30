'use strict';
/* v1.9.259 回归：本期曝光卡对齐原版截图 + 曲线 tooltip + 施法动效 */
const fs = require('fs'), path = require('path'), assert = require('assert');
const read = (p) => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');
let pass = 0, fail = 0;
const t = (n, fn) => { try { fn(); pass++; console.log('  ✓ ' + n); } catch (e) { fail++; console.log('  ✗ ' + n + ' — ' + e.message); } };
const wb = read('src/workbench.js'), css = read('src/workbench.css');

t('日历贴纸：自有数值 top0/right11/max-content/44px/rotate14 skew-2，无旧规则残留', () => {
  assert.ok(css.includes('.xwb-paycal{position:absolute;top:0;right:11px;width:max-content;height:44px;transform:rotate(14deg) skewX(-2deg)'));
  assert.ok(css.includes('.xwb-paycal-days b{font-size:22px;font-weight:800'));
  assert.ok(!css.includes('.xwb-paycal{position:absolute;top:-9px') && !css.includes('inline-flex;flex-direction:column;align-items:center;justify-content:flex-start;padding:0;border-radius:4px;background:linear-gradient(120deg,#fff'));
});
t('本期曝光字号：标题15/600 标签12 涨跌11.5/650（E类第二批自有数值）', () => {
  assert.ok(css.includes('.xwb-expo-k{color:var(--mute)}'));
  assert.ok(css.includes('.xwb-expo-grid>div>span{color:var(--mute);font-size:11px'));
  assert.ok(css.includes('.xwb-delta{color:var(--change-color,var(--mute));font-size:11.5px;font-weight:650'));
  assert.ok(css.includes('.xwb-expo-grid b{font-size:20px;font-weight:800'));
});
t('行业均值标签不被 overflow 裁剪（wrap padding-top:14）', () => {
  assert.ok(css.includes('.xwb-rbar-wrap{position:relative;flex:1;min-width:0;padding-top:14px}'));
  assert.ok(css.includes('.xwb-rbar-avg em{position:absolute;bottom:100%;'));
  assert.ok(css.includes('.xwb-rbar-avg{position:absolute;top:12px;bottom:-2px;'));
  assert.ok(wb.includes('class="xwb-rbar-wrap"'));
});
t('蓝V洞察在曝光卡波形下（原版 view.js:1838）、下一期累计黄条不在曝光卡', () => {
  const seg = wb.slice(wb.indexOf('class="xwb-expo">'), wb.indexOf('renderLiveCards()', wb.indexOf('class="xwb-expo">')));
  assert.ok(seg.indexOf('chartHtml +') >= 0 && seg.indexOf('chartHtml +') < seg.indexOf('renderExposureInsights(e, cyc)'), '洞察在波形下');
  assert.ok(!seg.includes('下一期累计中'), '黄条不在曝光卡');
});
t('区间标签=since窗口起点/数据末端，涨跌按compareDays上期同期', () => {
  assert.ok(wb.includes('fromLabel: dayLabel(since ? since.from')); // 第十三批轨A：窗口计算收口 meWindowOf
  assert.ok(wb.includes('toLabel: dayLabel(dataEnd')); // 第十三批轨A：同上
  assert.ok(wb.includes('since.comparison.total.changePct'));
});
t('periodDelta 按日期窗口对比、缺日不错位', () => {
  global.window = global; require('../src/workbench-core.js');
  const WC = global.XAM.WorkbenchCore || global.XAM.workbenchCore;
  const rows = [];
  for (let i = 1; i <= 28; i++) rows.push({ key: '2026-11-' + String(i).padStart(2, '0'), views: i <= 14 ? 100 : 200, verified: i <= 14 ? 10 : 20 });
  const pd = WC.periodDelta(rows.filter((r) => r.key !== '2026-11-15'), '2026-11-15', '2026-11-28');
  // 本期缺 11-15 一天按 0 计：13*200 vs 14*100
  assert.ok(Math.abs(pd.totalPct - (2600 - 1400) / 1400) < 1e-9, '缺日按0不回溯错位: ' + pd.totalPct);
  assert.strictEqual(pd.days, 14);
});
t('曲线 tooltip：最近点吸附竖线+圆点、即时显示', () => {
  assert.ok(css.includes('.xwb-chart-hit:hover::before'));
  assert.ok(css.includes('.xwb-chart-hit:hover::after'));
  assert.ok(css.includes('top:var(--dot-y,50%)'));
  assert.ok(wb.includes("'%;--dot-y:'"));
  assert.ok(!wb.includes('showDelay: 160'), 'v1.9.260 全部即时');
  assert.ok(css.includes('.xwb-tip-layer{position:fixed;top:0;left:0;box-sizing:border-box;width:max-content;max-width:min(284px'));
});
t('施法动效：趋势/拆解/巡查均挂 is-casting 且 CSS 自包含', () => {
  assert.ok(wb.includes('xwb-ins-spell'));
  assert.ok(wb.includes('xwb-break-mascot is-casting'));
  assert.ok(css.includes('.xwb-ins-flight{'));
  assert.ok(css.includes('.xwb-ins-stream'));
  assert.ok(wb.includes('mountInsightStreams'));
  assert.ok(css.includes('.xwb-ins-orbit{'));
  assert.ok(read('src/reply-review.js').includes('rg-cast-mascot is-casting'));
});
t('今日实时约数括号中文全角无空格（round12 对齐 view.js pctTag）', () => {
  assert.ok(wb.includes("L3('（' + Math.round(live.share * 100) + '%）'"));
});
t('头部对齐：蓝V大神徽章+文字按钮行+粉丝来源', () => {
  assert.ok(wb.includes("t('认证账号')") && wb.includes("'未认证'"));
  assert.ok(wb.includes('class="xwb-head-actions"'));
  assert.ok(wb.includes("t('评论巡检')") && wb.includes("t('立即同步')"));
  assert.ok(!wb.includes('id="xwbScribe"'));
  assert.ok(read('src/workbench-core.js').includes('followers: fc > 0 && fc <= 1e10 ? fc : null')); // 第十四轮 C 粉丝毒值上限
  assert.ok(wb.includes('earnings.followers'));
});
t('巡查修复：手动识别账号+超时25s+不静默', () => {
  const rr = read('src/reply-review.js');
  assert.ok(rr.includes('function ensureSelfHandle()'));
  assert.ok(rr.includes('await loadState(); ensureSelfHandle();'));
  assert.ok(rr.includes('}, 25000);'));
  assert.ok(rr.includes('尚未识别当前账号'));
});
t('动效清单：idle/casting/velocity/Pro/铃铛/分身卡/骑扫把接线', () => {
  const front = read('src/ai-sprite-front.css'), fj = read('src/ai-sprite-front.js');
  for (const k of ['cp-m-float','cp-m-blink','cp-m-wave-l','cp-m-wave-r','cp-m-sparkle','cp-peek',
    'cp-cast-body','cp-cast-arm-l','cp-cast-arm-r','cp-cast-wand','cp-cast-aura','cp-cast-spark',
    'cp-cast-star','cp-cast-hover','cp-cast-card-float','cp-cc-foil','cp-bell-shake','cp-bell-slash',
    'vel-twinkle','vel-flicker','xp-pro-float','xp-pro-twinkle','hs-scarf-flutter'])
    assert.ok(front.includes('@keyframes ' + k), k);
  assert.ok(fj.includes('HERO_SPIRIT_BROOM_SVG') && fj.includes('hs-broom'));
  assert.ok(fj.includes("root.classList.add('is-casting')"));
  assert.ok(front.includes('.xf-root.is-casting .xf-cast-card'));
});
console.log('结果: ' + pass + ' 通过, ' + fail + ' 失败');
process.exit(fail ? 1 : 0);
