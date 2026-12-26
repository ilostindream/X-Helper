'use strict';
/* 第十四轮 D 区：主面板 workbench/view 遗漏数值/悬浮/点击/文案/逻辑对商店版 0.1.26。
 * 出处见 src/workbench.js 各注释（view.js 行号）。比例条去灰保留（ratioBarHtml 未动）。 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const wb = fs.readFileSync(path.join(__dirname, '..', 'src', 'workbench.js'), 'utf8');
let n = 0;
const t = (name, fn) => { fn(); n++; console.log('ok -', name); };

// view.js:879-888 periodLink + 1778-1800 periodTip：本期/上期金额可点开分析页选日期
t('区间深链 periodLink', () => {
  assert.ok(wb.includes('function periodLinkHtml(label, amount, period)'));
  assert.ok(wb.includes("'xhelper-range'") && wb.includes('class="period-link"'));
  assert.ok(wb.includes('自动选择') && wb.includes('并开启蓝V筛选'));
  assert.ok(wb.includes('periodLinkHtml(st[0], st[1], st[3])'));
  assert.ok(wb.includes("periods: [{ kind, from: since.from, to: last, time: timeHM }"));
  assert.ok(wb.includes('previous: true'));
});

// view.js:899-921 periodReference：品牌·指标·期别 / UTC / 时刻注脚 / 关闭 ×
t('区间参考面板', () => {
  assert.ok(wb.includes("'X-Helper · ' + t(range.kind === 'verified' ? '蓝V曝光' : '总曝光')"));
  assert.ok(wb.includes("' UTC'") && wb.includes('只统计到上方时间，X 展示的全天数据可能不同'));
  assert.ok(wb.includes('aria-label="\' + esc(t(\'关闭\')) + \'">×</button>'));
});

// view.js:1005-1028 todayPublicationList + 855-865 todaySource + 990-1003 todayComparison
t('今日实时悬浮今日发布', () => {
  assert.ok(wb.includes('同步 X 数据分析的「内容」后可查看今日发布。'));
  assert.ok(wb.includes('pubSyncedToday') && wb.includes('Math.max(6, Math.round(C.num(x.views) / maxImp * 100))'));
  assert.ok(wb.includes("kindFallback(EX.kindOf(x))") && wb.includes('（无文字）'));
  assert.ok(wb.includes("rows.length ? '<span>' + esc(t('点击卡片看明细'))"));
  assert.ok(wb.includes('按已追踪的帖子新增曝光估算'));
  assert.ok(wb.includes('ranges: [day + asOfTime, prevDay + asOfTime]'));
});

// view.js:1319-1332 todayVerifiedTip：占比来源认 sincePayout 窗口
t('今日约蓝V来源范围', () => {
  assert.ok(wb.includes("live.shareSource === 'cycle' && live.shareFrom && live.shareTo"));
  assert.ok(!wb.includes('cyc.from && cyc.lastKey'), '旧预估窗口口径已清');
});

// view.js:978-988 weekComparison + 867-874 weekSource
t('近7天悬浮基准与来源', () => {
  assert.ok(wb.includes('l7.prevMatchedImpV != null ? l7.prevMatchedImpV : l7.prevImpV'));
  assert.ok(wb.includes('expoRange(addDaysStr(l7.from, -7), addDaysStr(l7.to, -7))'));
  assert.ok(wb.includes('仅含已同步的 ') && wb.includes('l7.matchedEstimated'));
});

// view.js:1548-1578 renderSinceWave：aria 值/描述、is-last、图例 comparing 条件
t('波形图无障碍与图例', () => {
  assert.ok(wb.includes('aria-description=') && wb.includes("' is-last'"));
  assert.ok(wb.includes("mdLabel + ' ' + shareVal"));
  assert.ok(wb.includes('share7Ago(series,') && wb.includes("'7 天前'"));
  assert.ok(!wb.includes('lg-pending'), 'pending 图例注记不恢复（刻意）');
});

// view.js:1095-1098 renderFollowerPointTip 周标题中文 MM.DD
t('涨粉周悬浮标题日期', () => {
  assert.ok(wb.includes("'涨粉明细 · ' + folDay(pt.from) + '–' + folDay(pt.to)"));
});

// view.js:774-797 renderProgress：曝光在前、认证曝光·90天、达标 ✓
t('资格进度顺序与标签', () => {
  assert.ok(wb.includes("['impressions', 'followers'].map"));
  assert.ok(wb.includes("'认证曝光 · 90 天'") && wb.includes('class="ok">✓</span>'));
  assert.ok(!wb.includes("impressions: t('近90天认证曝光')"), '旧标签已清');
});

// view.js:5623-5640 renderPanelActions：group/锁定隐藏/待处理 aria/同步中文字
t('快捷操作行状态', () => {
  assert.ok(wb.includes('role="group" aria-label=') && wb.includes('快捷操作'));
  assert.ok(wb.includes('评论巡检，有待处理评论'));
  assert.ok(wb.includes("lb.textContent = syncing ? t('同步中…') : t('立即同步')"));
  assert.ok(wb.includes('actReply.hidden = false')); // 0.1.29 评论巡检锁定态开放
});

// view.js:682-710 renderFoot syncing/warn + 英文 ago 不重复拼接
t('底栏同步态', () => {
  assert.ok(wb.includes("'正在同步…', 'Syncing…'") && wb.includes("'busy'"));
  assert.ok(wb.includes("state === 'warn' ? 4000 : 1800"));
  assert.ok(wb.includes("lang() === 'en' ? agoTxt"));
  assert.ok(wb.includes("'刚刚同步'")); // r24e 原版 0.1.45 view.js:765
});

// view.js:623-636 mini barPill 仅随下次发放倒计时
t('迷你卡 pill 条件', () => {
  assert.ok(!wb.includes("} else if (barPill) bar ="), '无倒计时不单独挂 pill');
});

// view.js:2249-2332 renderTop：空态二分/rank 前三/空文案/busy 文案与禁用/topics 切片
t('爆款榜空态与行细节', () => {
  assert.ok(wb.includes('同步近期爆款') && wb.includes('去打开 →'));
  assert.ok(wb.includes('调整时间范围后再看') && wb.includes('内容页'));
  assert.ok(wb.includes("i < 3 ? ' r' + (i + 1) : ''"));
  assert.ok(wb.includes('博士小精灵正在提炼爆款公式…'));
  assert.ok(wb.includes("wbAiBusy ? ' disabled'") && !wb.includes('disabled aria-disabled'), 'busy 只挂 disabled（原版 view.js:2233 insightRefresh，无 aria-disabled）');
  assert.ok(!wb.includes(': (myFormula && myFormula.topics ? myFormula.topics : [])'), 'topics 不串全局');
});

// view.js:1610-1732 洞察：Grok 徽章/引文预览/率悬浮/本地文案/fromKey
t('蓝V洞察卡悬浮与文案', () => {
  assert.ok(wb.includes('data-xwb-tip="vi-grok"') && wb.includes('>Grok<'));
  assert.ok(wb.includes('data-xwb-tip="vi-post"') && wb.includes('data-xwb-tip="vi-rate"'));
  assert.ok(wb.includes('fromKey: from,'));
  assert.ok(wb.includes("'转粉率'") && wb.includes('同类曝光第一名'));
  assert.ok(wb.includes('看本期曝光过千的内容，文章每万次曝光涨粉'));
  assert.ok(wb.includes('总曝光涨得更快，占比降到') && wb.includes('总曝光降得更快，占比反而升到'));
});

// copilot.js:19 MAX_PERSONA_LEN=2500；view.js:3613 引导副标题同步间隔
t('庆祝 persona 上限与引导间隔', () => {
  assert.ok(wb.includes('xwbCelePersona') && wb.includes('2500') && wb.includes("' / 2500</div>'"));
  assert.ok(!wb.includes("' / 2000</div>'"));
  assert.ok(wb.includes('之后每 3 分钟自动同步'));
});

// 比例条去灰保留：动态刻度公式未动
t('比例条保留', () => {
  assert.ok(wb.includes('function ratioBarHtml(ratio, verifiedOk, fromLabel, toLabel)'));
});

console.log(`round14_d_workbench: ${n} passed`);
