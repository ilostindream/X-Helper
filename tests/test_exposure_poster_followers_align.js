/* 今日实时曝光弹窗全量对齐商店版 0.1.22 + 分享海报日期 + 粉丝总数链回归 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
let n = 0; const ok = (c, m) => { assert(c, m); n++; };
const wb = read('src/workbench.js');
const css = read('src/workbench.css');
const poster = read('src/share-poster.js');
const earnUi = read('src/earnings-ui.js');

// ---- 曝光弹窗结构（原版 view.js:6336-6360）----
ok(wb.includes('class="xexp-mask" data-act="exp-close"') && wb.includes('data-stop="1"'), '遮罩+data-stop');
ok(wb.includes("e.target.closest('[data-stop]')") && wb.includes("closest('.xexp-close')"), '遮罩点击关闭/弹窗内不关');
ok(wb.includes('xexp-title-row') && wb.includes('>✕</button>'), '标题行+✕关闭（原版文本）');
ok(wb.includes('expSummaryHtml(d) + expChartHtml(d) + noteHtml'), 'head 内摘要→走势→note 顺序');
ok(wb.includes('class="xexp-list"') && wb.includes('class="xexp-foot"'), 'list/foot 分区');
ok(css.includes('.xexp-mask{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;padding:20px'), '遮罩 flex 居中 padding20');
ok(css.includes('max-width:520px;max-height:min(84vh,740px);display:flex;flex-direction:column;overflow:hidden;border-radius:18px'), '弹窗尺寸/圆角');
ok(css.includes('box-shadow:0 22px 60px rgba(0,0,0,.3),0 0 0 1px var(--line)'), '弹窗阴影');
ok(css.includes('animation:xwb-pop .2s cubic-bezier(.2,.8,.2,1)'), '入场动效 .2s');
ok(css.includes('@keyframes xwb-pop{from{opacity:0;transform:translateY(8px) scale(.97)}'), 'xp-pop 关键帧');
ok(css.includes('.xexp-head{padding:14px 16px 10px;border-bottom:1px solid var(--line);flex:none}'), 'head 内边距');
ok(css.includes('.xexp-list{flex:1;overflow-y:auto;padding:6px 10px 8px;min-height:120px}'), 'list 滚动区');
ok(css.includes('.xexp-foot{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:9px 16px'), 'foot 内边距');

// ---- 摘要区 ----
ok(wb.includes('function expTrendCalc(o)') && wb.includes('xexp-trend-calc'), '计算过程展开（trendCalculation）');
ok(css.includes('.xexp-summary{margin-top:8px;padding:10px 12px;border-radius:12px;background:var(--soft)}'), '摘要区样式');
ok(css.includes('.xexp-summary .xwb-metric-detail{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px 16px}'), '摘要两列网格');
ok(wb.includes("t('已归因到帖子 ＋ 未归因曝光')") && wb.includes("t('帖子曝光 − 同步差额')"), '今日公式两分支');
ok(wb.includes('prevMatchedImpV') && wb.includes('matchedEstimated'), '近7天对比用折算基准');
ok(wb.includes("t('昨日同期')") && wb.includes('live.partial'), '今日对比昨日同期+partial 注');

// ---- 走势图（原版 buildWavePlot/renderWaveBox）----
ok(wb.includes('const W = 420, H = 80, PAD_T = 14, PAD_B = 72, X_PAD = 21'), '波浪图几何常量');
ok(wb.includes('function expCubicPath') && wb.includes('function expNiceMax'), '平滑曲线+niceMax');
ok(css.includes('.xexp-chart{margin-top:10px;padding:9px 11px 7px;border-radius:12px;background:var(--soft)}'), '图表容器');
ok(css.includes('.xexp-chart-plot{position:relative;height:80px}'), '绘图区高 80');
ok(css.includes('.xexp-chart-line{fill:none;stroke:var(--blue);stroke-width:2'), '线型 2px 蓝');
ok(css.includes('.xexp-chart-area{fill:rgba(29,155,240,.13)}'), '面积填充 .13');
ok(css.includes('.xexp-chart-grid{stroke:var(--line);stroke-width:1;stroke-dasharray:2.5 3}'), '网格虚线');
ok(css.includes('.xexp-chart-y{width:38px'), 'Y 轴宽 38');
ok(wb.includes('xexp-chart-hit') && wb.includes('data-xwb-tip="exp-chart"'), 'hit 热区+黑气泡 tip');
ok(css.includes('.xexp-chart-hit{position:absolute;top:0;bottom:0;width:14%'), 'hit 宽 14%');
ok(wb.includes('Math.min(16, Math.max(4, 90 / n))'), '今日 hit 宽公式');
ok(wb.includes('function expSparseAxis') && wb.includes('Math.ceil((n - 1) / 5)'), '稀疏 X 轴');
ok(wb.includes("chart.kind === 'hours'") && wb.includes("chart.kind === 'trace'") && wb.includes("kind: 'wait'"), '今日三段走势');
ok(wb.includes('deriveHourlyFromTrace') || wb.includes('byHour'), 'trace 差分逐小时');
ok(wb.includes('xexp-chart-segs') && wb.includes('data-v="blue"') && wb.includes('data-v="total"'), '近7天指标 segs');
ok(css.includes('.xexp-chart-segs .xexp-seg{padding:1px 8px;font-size:11px}'), '图表 segs 尺寸');

// ---- segs / 排行 / 分页 / 空状态 ----
ok(css.includes('.xexp-segs{display:inline-flex;background:var(--soft);border-radius:8px;padding:2px}'), 'segs 容器');
ok(css.includes('.xexp-seg{position:relative;isolation:isolate;border:0;background:transparent;padding:2px 9px;border-radius:6px'), 'seg 尺寸');
ok(css.includes('.xexp-seg::before{content:"";position:absolute;inset:0;z-index:-1'), 'seg 选中底 ::before');
ok(!wb.includes("kindBtn = (k, lb, icon)"), '筛选 segs 无图标（原版纯文本）');
ok(css.includes('.xexp-row.r1 .xexp-rank{background:var(--gold);color:#fff}'), '排名徽章金');
ok(css.includes('.xexp-row.r2 .xexp-rank{background:#8fa0b2') && css.includes('.xexp-row.r3 .xexp-rank{background:#d4824a'), '排名徽章银铜');
ok(css.includes('.xexp-chip.k-reply{background:rgba(245,179,1,.16);color:#b07d00}'), '回复标签色');
ok(css.includes('.xexp-chip.k-older{background:rgba(29,155,240,.12);color:var(--blue)}'), '老帖标签色');
ok(css.includes('.xexp-val{flex:none;width:82px'), '数值列宽 82');
ok(css.includes('.xexp-bar{display:block;width:100%;height:4px'), '条形高 4');
ok(wb.includes('const EXP_PAGE = 30;') && wb.includes('xexp-pg-num'), '分页 30/页');
ok(css.includes('.xexp-pg-num{font-size:11px;color:var(--mute);font-variant-numeric:tabular-nums;min-width:34px'), '页码样式');
ok(wb.includes('account_analytics/content'), '无内容空状态 CTA 内容页');
ok(wb.includes('当前筛选下暂无'), '筛选空状态');
ok(css.includes('.xexp-untracked{margin-top:6px;padding:9px 10px;border-radius:10px;border:1px dashed var(--line)'), '未归因虚线框');
ok(css.includes('.xexp-mini{margin-top:7px') && css.includes('border-radius:12px;background:var(--blue)'), '立即同步小按钮');
ok(wb.includes('covered >= 7') && wb.includes('hasPublished'), '默认模式原版口径');
ok(wb.includes('keepTop') && wb.includes('expLastViewKey'), '同视图保留列表滚动');
ok(css.includes('.xexp-modal{--bg:#16181c;--fg:#e7e9ea;--mute:#8b98a5;--line:#2f3336;--soft:#202327}'), '深色变量原版值');
ok(css.includes('@media (max-height:650px)') && css.includes('@media (max-width:490px)'), '响应式断点');

// ---- 分享海报日期（时间戳不得透传）----
ok(poster.includes("typeof s === 'number'"), 'fmtDay 认毫秒时间戳');
ok(poster.includes('getUTCMonth()') && poster.includes('getUTCDate()'), 'fmtDay UTC 取日');
ok(!poster.includes("return m ? Number(m[2]) + '/' + Number(m[3]) : String(s || '');"), 'fmtDay 不再原样透传');
ok(wb.includes('e.nextPayoutDateText ||'), '海报 next 优先日期字符串');
ok(poster.includes("ratio != null ? '×' + ratio.toFixed(1) : ''") && poster.includes('data.share / 0.1'), '蓝V占比 ×倍数');
ok(poster.includes('QR.draw(g, SITE_URL, qx, qy, qs'), '二维码链接 SITE_URL（数据卡页脚 drawExposureFooter 原版 drawFooter 版式）');
// fmtDay 行为：1797552000000 = 2026-12-18 UTC → 12.18（round11 对齐原版点分补零）
{
  const m = poster.match(/function fmtDay\(s\) \{[\s\S]*?\n  \}/);
  assert(m, 'fmtDay extract');
  const fmtDay = new Function(m[0] + '; return fmtDay;')();
  assert.strictEqual(fmtDay(1797552000000), '12.18', '时间戳→12.18');
  assert.strictEqual(fmtDay('2026-12-18'), '12.18', '日期串→12.18');
  assert.strictEqual(fmtDay('1797552000000'), '12.18', '数字串→12.18');
  assert.strictEqual(fmtDay(null), '', '空→空串非时间戳');
  n += 4;
}

// ---- 粉丝总数链 ----
ok(wb.includes('function scrapeFollowersDom(handle)'), 'DOM 多候选补取');
ok(wb.includes('a[href*="/followers"]'), 'DOM 候选选择器');
ok(wb.includes('followersApprox'), '缩写近似标记');
ok(wb.includes('BX.fetchTweets(wantHandle'), '本人推文接口补取');
ok(wb.includes("'followers.tweets'") && wb.includes("'followers.dom'") && wb.includes("'followers.missing'"), '每环诊断日志');
ok(earnUi.includes('else if (Number(prev.followers) > 0) m.followers = Number(prev.followers);'), 'meta 旧值不被 undefined 洗掉');
// parseOverview：relationship_counts 嵌套在 viewer 子树也能取到
{
  const SC = require('../src/earnings-sync-core.js');
  const ts = Date.now() - 86400000;
  const json = { data: { viewer_v2: { user_results: { result: {
    current_time_series: [{ timestamp: ts, engagement_type: 'Displayed', count: 100, is_engaging_user_verified: true }],
    verified_follower_count: 6247,
    profile: { relationship_counts: { followers: 12345, following: 100 } },
  } } } } };
  const o = SC.parseOverview(json);
  assert(o && o.followers === 12345, '嵌套 relationship_counts 取数');
  assert(o.verifiedFollowers === 6247, '蓝V粉丝数');
  n += 2;
}
console.log('exposure/poster/followers align ok', n);
