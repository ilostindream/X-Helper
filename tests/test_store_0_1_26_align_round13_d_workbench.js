'use strict';
/* 第十三轮 D 区：主面板 workbench/view 逻辑与文案对原版（商店版 0.1.26 出处见各注释）。
 * 比例条去灰保留（不改 ratioBarHtml/CSS）；服务端/Grok生图/媒体备份/post-markdown 不做。 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const wb = fs.readFileSync(path.join(__dirname, '..', 'src', 'workbench.js'), 'utf8');
let n = 0;
const t = (name, fn) => { fn(); n++; console.log('ok -', name); };

// view.js:5592-5623 renderAccountBar：总粉丝拆分 + 蓝V占比 + 混合来源悬浮
t('账号栏悬浮明细', () => {
  assert.ok(wb.includes('data-xwb-tip="acct-fol"') && wb.includes('data-xwb-tip="acct-vf"'));
  assert.ok(wb.includes('function paintAcctTips()'));
  assert.ok(wb.includes('总粉丝取自 X 数据分析，蓝 V 粉丝取自 X 收益页'));
  assert.ok(wb.includes('蓝 V 粉丝 ＋ 其他粉丝') && wb.includes('占总粉丝的 '));
  assert.ok(wb.includes('paintAcctTips();'));
});

// view.js:1879-1909 totalEarningsTip：来源三态/近2期+更早/同步时刻，不再用截断柱数
t('累计收益悬浮三态', () => {
  assert.ok(wb.includes('function renderTotalEarningsTip(e)'));
  assert.ok(wb.includes('X 收益页 · 累计发放金额') && wb.includes('笔发放记录') && wb.includes('X 收益页 · 历史同步记录'));
  assert.ok(wb.includes('本次同步的发放金额相加') && wb.includes('各期已发放金额相加'));
  assert.ok(wb.includes('仅列出近期发放记录。') && wb.includes('可能未包含全部历史发放'));
  assert.ok(!wb.includes("String(bars.filter((p) => p.kind === 'past'"), '旧截断柱数已清');
});

// view.js:757-797 progressDetail/renderProgress + 317-319 eta：悬浮/ETA/官方门槛提示
t('资格进度悬浮与 ETA', () => {
  assert.ok(wb.includes('function eligibilityEta(e, target, pageCurrent)'));
  assert.ok(wb.includes('etaDaysRolling(daily, target'));
  assert.ok(wb.includes('达标进度 = 当前值 ÷ 门槛，最高 100%'));
  assert.ok(wb.includes('按每日认证曝光相加，实际进度以收益页为准。'));
  assert.ok(wb.includes('天达标') && wb.includes('按当前速度 180 天内难以达标'));
  assert.ok(wb.includes('为官方标准') && wb.includes('data-xwb-tip="elig"'));
});

// view.js:682-746 renderFoot + 135-142 fmtAgo：较早者/30分钟warn/尚未同步/从未
t('底栏同步状态', () => {
  assert.ok(wb.includes('ov && oc ? Math.min(ov, oc)'));
  assert.ok(wb.includes("setSyncText(t('尚未同步'), false, 'off')"));
  assert.ok(wb.includes('30 * 60000') && wb.includes("'warn'"));
  assert.ok(wb.includes("L3('从未', 'never'"));
  assert.ok(!wb.includes('earnMeta.overviewUpdatedAt || earnMeta.updatedAt'), '曝光同步时刻不再借收益时刻');
});

// view.js:639-652 renderMini：阈值副标题 ETA + 近7天较前7天
t('迷你卡 ETA 与较前7天', () => {
  assert.ok(wb.includes('天后达标'));
  assert.ok(wb.includes("stat(t('较前7天'), metricChangeHtml(dm.last7.deltaPct / 100))"));
});

// view.js:1746-1748 renderPayoutCountdown 来源推算态
t('发放倒计时推算来源', () => {
  assert.ok(wb.includes('按 X 收益页上次发放日往后推算 14 天'));
});

// view.js:3611-3656 renderOnboarding + 5669-5700 compact 三步文案
t('新手引导文案', () => {
  for (const k of ['还差一步：同步收益页', '自动识别是否已开通并估算下次发放',
    '第 2 步：同步曝光趋势', '打开 X 数据分析页读取每日曝光走势',
    '打开数据分析 › 内容一次，查看你的爆款榜',
    '打开原创内容奖励页，先确认开通状态与收益/门槛',
    '回到主页自动刷新收益、热点、对标与蓝 V 小精灵 AI 写稿']) {
    assert.ok(wb.includes(k), k);
  }
});

// view.js:2300 renderTop 视频标 ▶
t('爆款视频标', () => {
  assert.ok(wb.includes("x.hasVideo ? ' · ▶'"));
});

// 比例条去灰保留：动态刻度公式未动
t('比例条保留', () => {
  assert.ok(wb.includes('function ratioBarHtml(ratio, verifiedOk, fromLabel, toLabel)'));
  assert.ok(wb.includes('行业均值'));
});

console.log(`round13_d_workbench: ${n} passed`);
