'use strict';
/* 第十五轮 D 区：主面板 workbench/view 遗漏数值/悬浮/点击/文案/逻辑对商店版 0.1.26。
 * 出处见 src/workbench.js 各注释（view.js 行号）。比例条去灰保留（ratioBarHtml 未动）。 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const wb = fs.readFileSync(path.join(__dirname, '..', 'src', 'workbench.js'), 'utf8');
let n = 0;
const t = (name, fn) => { fn(); n++; console.log('ok -', name); };

// view.js:1456-1478 renderSinceWaveDayTip 无对比行：公式/步骤/前日·均值摘要
t('波形悬浮无7天前公式步骤', () => {
  assert.ok(wb.includes('const noCmp = !day.pending &&')); // 第21轮
  assert.ok(wb.includes('蓝V曝光 ÷ 当日总曝光 × 100%') && wb.includes('当日总曝光'));
  assert.ok(wb.includes("L3('前日 '") && wb.includes("L3('行业均值 ' + (curShare / 0.1).toFixed(1)"));
  assert.ok(wb.includes('return head + (day.pending ? (hasBreakdown ? cmpTable')) // 第21轮pending口径;
});

// view.js:1397-1413 shareComparison.aria 百分点差 + 1563 pending pill
t('波形 aria 百分点差与待更新 pill', () => {
  assert.ok(wb.includes('const dppTxt') && wb.includes("dpp === 0 ? ' · ' + t('持平')"));
  assert.ok(wb.includes('const description = wkRow'));
  assert.ok(wb.includes('xwb-chart-pending-note') && wb.includes("String(last.key).slice(5)"));
});

// view.js:5639 同步按钮文案随状态；2059-2062 hero away aria
t('同步 title 与精灵 away aria', () => {
  assert.ok(wb.includes("btn.title = syncing ? t('同步中…') : t('立即同步')"));
  assert.ok(wb.includes('写稿小精灵正在左侧写稿，点击收回'));
});

// view.js:6052-6071 postsOnly 摘要；6040-6048 baseline 注脚
t('曝光弹窗 postsOnly 与 baseline 注脚', () => {
  assert.ok(wb.includes("const postsOnly = !!(live && live.source === 'posts')"));
  assert.ok(wb.includes('仅含已追踪的帖子，其他曝光暂时未知。'));
  assert.ok(wb.includes('已追踪帖子的新增曝光相加'));
  assert.ok(wb.includes('live && !postsOnly ? (over > 0'));
  assert.ok(wb.includes("d.baseline === 'since_prev' && d.sinceAt"));
  assert.ok(!wb.includes("d.baseline === 'full_day' && d.sinceAt"));
});

// view.js:1330 estLine 无嵌套 tabindex
t('今日约蓝V 无嵌套 tabindex', () => {
  assert.ok(wb.includes('data-xwb-tip="live-est">'));
  assert.ok(!wb.includes('data-xwb-tip="live-est" tabindex'));
});

// view.js:2338-2352 公式 busy 保留旧文+选题禁用；2295 错误条切片键控
t('爆款公式 busy 与错误条', () => {
  assert.ok(wb.includes("'<div inert>' + formulaBulletsHtml(bullets) + '</div>'"));
  assert.ok(wb.includes("data-act=\"topic-draft\"") && wb.includes("(wbAiBusy ? ' disabled' : '')"));
  assert.ok(wb.includes('formulaError = { key, msg:') && wb.includes('xwb-formula-err ins-err'));
  assert.ok(wb.includes('formulaError.key === sliceKey'));
});

// view.js:1948 history 步骤近3期排序；1927 accrual 无 est 分支；1801 shareTip steps
t('预估悬浮排序/累计空态/占比步骤', () => {
  assert.ok(wb.includes("past.slice().sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')))"));
  assert.ok(wb.includes("if (mid == null) {") && wb.includes("title: t('目前累计'), value: '—'"));
  assert.ok(wb.includes('shareTip steps 无条件两行'));
});

// view.js:2172 soFar compact；2098-2106 enrolled-bar
t('已赚段 compact 与已开通条', () => {
  assert.ok(wb.includes("String(sfLabel).length >= 6 ? ' compact' : ''"));
  assert.ok(wb.includes('xwb-enrolled-bar') && wb.includes('已开通内容创作收益') && wb.includes('去收益页同步金额'));
});

// 比例条去灰保留：动态刻度公式未动
t('比例条保留', () => {
  assert.ok(wb.includes('function ratioBarHtml(ratio, verifiedOk, fromLabel, toLabel)'));
});

console.log(`round15_d_workbench: ${n} passed`);
