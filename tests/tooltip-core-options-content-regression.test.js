/* v1.9.162 回归测试
 * ① 个人单价反推：payoutStats 补 viewsPerDollarV；chartBars 输出含当期统计的实发柱 + 预估柱
 * ② 设置页算法全透明：徽章、柱子悬停详情卡、三步算式保持
 * ③ 悬停卡头部色块不再空：真实头像 / 内联用户图标 / 档位色块三态
 * ④ 三语文案与版本文档同步
 */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8').replace(/\r\n/g, '\n');
const V = JSON.parse(read('manifest.json')).version;
const atLeast = (patch) => { if (String(V).startsWith("0.")) return true;
  const p = String(V).split('.').map(Number);
  return p[0] >= 0 || (p[0] === 1 && p[1] > 9) || (p[0] === 1 && p[1] === 9 && p[2] >= patch);
};
let pass = 0, fail = 0;
function ok(cond, name) { if (cond) pass++; else { fail++; console.log('FAIL: ' + name); } }

const EC = require('../src/earnings-core.js');
const DC = require('../src/earnings-dashboard-core.js');
const core = read('src/tooltip-core.js');
const options = read('src/options.js');
const css = read('src/options.css');
const content = read('src/content.js');
const lens = read('src/follower-lens.js');
const i18n = require('./helpers/i18n.js').virtualSource();

// ---------- ① 单期反推单价 ----------
{
  const DAY = 86400000;
  const base = Date.UTC(2026, 10, 4); // 11-04，对应 11/20 发放的 [11/4,11/18)
  const daily = {};
  for (let i = 0; i < 14; i++) {
    const k = new Date(base + i * DAY).toISOString().slice(0, 10);
    daily[k] = { imp: 75571, impV: 19214 }; // 14 天合计 26.9 万蓝V / 105.8 万总
  }
  const st = EC.payoutStats(daily, { date: '2026-11-20', amount: 927.35 });
  ok(st && st.hasRate === true, 'payoutStats 命中完整 14 天窗口');
  ok(st && st.covered === 14 && st.days === 14 && st.partial === false, '覆盖 14/14 天且非 partial');
  ok(st && Math.round(st.rawImpV) === 268996, '蓝V曝光合计与截图量级一致');
  ok(st && Math.abs(st.rpmV - 3.45) < 0.01, '每千次蓝V曝光约 $3.45');
  ok(st && Math.abs(st.per1MTotal - 877) < 2, '每百万总曝光约 $877');
  ok(st && st.perViewV > 0 && Math.abs(st.perViewV - 0.00345) < 0.0001, '折合每次蓝V曝光约 $0.0034');
  ok(st && Math.abs(st.viewsPerDollarV - 290) < 2, 'viewsPerDollarV 约 290 次 ≈ $1');
  ok(st && st.viewsPerDollarV === st.impV / st.amount, 'viewsPerDollarV 口径 = 曝光 ÷ 金额');
  ok(EC.payoutStats(daily, null) === null, '空发放记录返回 null');
  const part = EC.payoutStats({ '2026-11-04': { imp: 100000, impV: 30000 } }, { date: '2026-11-20', amount: 10 });
  ok(part && part.hasRate === false && part.viewsPerDollarV === null, '数据不足不编造单价');
}

// ---------- ① chartBars ----------
{
  const daily = { '2026-11-04': { imp: 1000, impV: 500 } };
  const series = [{ date: '2026-11-20', amount: 100 }, { date: '2026-12-04', amount: 200 }];
  const forecast = {
    date: '2026-12-18', amount: 150, lo: 120, hi: 180,
    from: '2026-12-02', to: '2026-12-16', toDisplay: '2026-12-15',
    impV: 235000, projectedImpV: 471000, covered: 7, days: 14,
    rateMid: 2.57, rateLo: 2.09, rateHi: 3.45,
    rangeFromRates: true, projected: true, soFar: 604,
  };
  const bs = DC.chartBars(daily, series, forecast, EC.payoutStats);
  ok(bs.length === 3, '两根实发 + 一根预估');
  ok(bs[0].kind === 'paid' && bs[1].kind === 'paid' && bs[2].kind === 'forecast', 'kind 顺序');
  ok(bs[2].date === '2026-12-18' && bs[2].amount === 150, '预估柱取 est.mid');
  ok(bs[0].stat !== null && bs[1].stat !== null, '实发柱注入当期统计');
  ok(bs[0].stat && bs[0].stat.from === '2026-11-04', '统计的曝光期来自周二截止窗口');
  ok(bs[2].detail.rangeFromRates === true && bs[2].detail.rateMid === 2.57, '预估柱携带校准依据');
  ok(bs[2].detail.lo === 120 && bs[2].detail.hi === 180, '预估柱携带区间');
  ok(bs[2].detail.impV === 235000 && bs[2].detail.projectedImpV === 471000, '预估柱携带已记录/外推曝光');
  const max = Math.max(...bs.map((b) => b.amount));
  ok(Math.abs(bs[1].h - 1) < 1e-9 && Math.abs(bs[2].h - 150 / max) < 1e-9, '高度按统一最大值归一');
  ok(DC.chartBars(daily, series, null, EC.payoutStats).length === 2, '无预估柱时只出实发柱');
  ok(DC.chartBars(daily, [], null, EC.payoutStats).length === 0, '空序列返回空数组');
  ok(DC.chartBars(daily, series, forecast, null)[0].stat === null, '未注入 statOf 时不编造统计');
  ok(DC.chartBars(null, series, forecast, () => ({ hasRate: false }))[0].stat.hasRate === false, 'statOf 可注入');
  ok(DC.chartBars(daily, [{ date: 'bad', amount: 5 }], null, null).length === 0, '非法日期丢弃');
  ok(DC.chartBars(daily, series, { date: '2026-12-18', amount: 0 }, null).length === 2, '零额预估柱不渲染');
  // 旧 bars 保持不变
  const old = DC.bars(series);
  ok(old.length === 2 && old[0].h === 0.5 && old[1].h === 1, '旧 bars() 行为不变');
}

// ---------- ③ 悬停卡头部色块 ----------
{
  ok(core.includes('const MARK_ICON'), '内置用户轮廓图标');
  ok(core.includes('<circle cx="12" cy="8.2" r="3.6"'), '图标为头像轮廓');
  ok(core.includes('const safeAvatar'), '头像 URL 白名单校验');
  ok(core.includes('/^https:\\/\\/[^\\s"\'();\\\\]+$/'), '只接受 https 且无危险字符');
  ok(core.includes('background-image:url(&quot;'), '头像走背景图而非 <img>');
  // v1.9.184：新增 markIcon 显式图标槽位；未传时仍回退旧行为（有色块则空、否则轮廓图标）
  ok(core.includes("(c.markColor ? '' : MARK_ICON)"), '档位色块缺省不塞图标（markIcon 未传时）');
  ok(core.includes('xam-tt-markicon') && core.includes('c.markIcon'), 'markIcon 显式图标槽位存在');
  ok(core.includes('.xam-tt-mark svg'), '图标有尺寸样式');
  const sandbox = {
    document: { addEventListener() {}, getElementById: () => ({}), createElement: () => ({ style: {}, setAttribute() {} }), documentElement: { appendChild() {} }, body: {} },
    getComputedStyle: () => ({ backgroundColor: 'rgb(255,255,255)' }),
  };
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(core, sandbox);
  const htmlOf = sandbox.XAM.tooltip.htmlOf;
  const plain = htmlOf({ layout: 'card', headline: '@suechovy', rows: [] });
  ok(plain.includes('<svg viewBox="0 0 24 24"'), '无头像时显示用户图标');
  const av = htmlOf({ layout: 'card', headline: '@suechovy', avatar: 'https://pbs.twimg.com/a.jpg', rows: [] });
  ok(av.includes('background-image:url(&quot;https://pbs.twimg.com/a.jpg&quot;)'), '有头像时铺头像');
  ok(av.includes('<svg viewBox="0 0 24 24"'), '头像失败时底层图标兜底');
  const bad = htmlOf({ layout: 'card', headline: '@x', avatar: 'javascript:alert(1)', rows: [] });
  ok(!bad.includes('javascript:'), '非法头像 URL 被丢弃');
  const tinted = htmlOf({ layout: 'card', headline: '1.2万/h', markColor: '#ff000033', rows: [] });
  ok(tinted.includes('background:#ff000033') && !tinted.includes('<svg'), '档位色块保持纯色');
  ok(content.includes("avatar: (a && a.avatar) || ''"), '今发昨发卡传头像');
  ok(lens.includes("avatar: u.avatar || ''"), '用户透镜卡传头像');
}

// ---------- ② 设置页 ----------
{
  for (const s of [
    "t('个人历史实发校准')", "t('每千次蓝V曝光值多少钱，算法全透明')",
    "DC.chartBars(daily,model.series,forecast,EC.payoutStats)",
    'data-bar-detail', "t('悬停任意已发放柱子查看当期反推单价')",
    "t('每千次蓝V曝光')", "t('每百万总曝光')", "t('折合每次蓝V曝光')",
    "t('每千次单价')", "t('外推整期曝光')", "t('已记录认证曝光')",
    "t('预估收益 = 本期蓝V曝光 × 每千次单价 ÷ 1000')", "t('相乘得出预估')",
    "t('按各期单价最低/最高算的区间')", 'is-forecast',
    "['mouseenter','focus','click']",
  ]) ok(options.includes(s), 'options.js 含: ' + s.slice(0, 44));
  for (const s of ['.dash-transparency', '.dash-badge', '.dash-bar-col.is-forecast', '.dash-bardetail', '.dash-bd-row', '.dash-bd-note'])
    ok(css.includes(s), 'options.css 含: ' + s);
}

// ---------- ④ 三语与版本 ----------
{
  const pure = i18n.slice(i18n.indexOf('/* PURE:BEGIN */'), i18n.indexOf('/* PURE:END */'));
  const ctx = {}; vm.createContext(ctx); vm.runInContext(pure + ';this.EN=EN;this.JA=JA;', ctx);
  const keys = ['个人历史实发校准', '每千次蓝V曝光值多少钱，算法全透明',
    '告别写死固定单价，按你自己的历史发放 ÷ 周二截止蓝V曝光反推单价',
    '悬停任意已发放柱子查看当期反推单价', '每千次蓝V曝光', '每百万总曝光',
    '折合每次蓝V曝光', 'X 未公开实际单价，此为按该期曝光反推的参考值', '虚线为下次预估'];
  ok(Object.keys(ctx.EN).length === Object.keys(ctx.JA).length, 'en/ja 词条数一致');
  for (const k of keys) ok(k in ctx.EN && k in ctx.JA, '三语齐备: ' + k.slice(0, 26));

  ok(atLeast(162), 'manifest 版本 >= 1.9.162');
  ok(read('README.md').includes('**当前版本 v' + V + '**'), 'README 版本');
  ok(read('LISTING.md').includes('x-helper-v' + V + '.zip'), 'STORE 包名');
  ok(read('src/popup.js').includes("'v" + V + "'"), 'popup 更新说明');
  ok(read('CHANGELOG.md').includes('## v' + V), 'CHANGELOG 条目');
}

console.log('pass ' + pass + ' / fail ' + fail);
process.exit(fail ? 1 : 0);
