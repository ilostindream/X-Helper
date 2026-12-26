/* 第二十七轮 B 路专项回归：r26 状态同步竞态守卫/作者洞察/限流检测/
 * 弹簧过渡与手柄/底栏更新数据/极简回复残片的漏网深挖。
 * 真实问题：限流请求中断后报告页 refresh 只 schedule 不重拉、扫描态
 * UI 卡死；设置页滑杆标签/规则清单/取色回填无焦点守卫（popup r26b
 * 已修、设置页漏）；底栏 requestSync 超时 settle 后 storage 回调补发
 * sync、autoSyncOnce 回调不回 autoSyncing 永真；整壳重建拖动中
 * dragMoved 残留；候选文本源头孤立代理；残片头部 risk 讨论句误剥、
 * 中文逗号分隔残留、头部说明元数据行漏剥。未升版未 push，不接
 * xguru.org，无新文案三语无变更。 */
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL', m); } };
const eq = (g, w, m) => ok(g === w, m + ' got=' + JSON.stringify(g) + ' want=' + JSON.stringify(w));
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');

/* ---- 限流中断恢复 ---- */
const vis = read('src/store/visibility/index.js');
ok(vis.includes("if(s.screen && s.screen!=='settings'){ draw(s); void request(s,'status'); }"),
  '中断恢复报告/记录页重绘+status 重拉不卡扫描态');
ok(vis.includes('else refresh(s,true);'), '中断恢复设置页保 draft 走 refresh');

/* ---- 设置页状态同步焦点守卫 ---- */
const opt = read('src/options.js');
ok(opt.includes('const setLabel = (sliderId, labelId, text)'), '滑杆标签焦点守卫 helper');
for (const id of ['panelOpacity', 'panelWidth', 'listLimit', 'autoGap', 'autoParallel', 'autoTTL', 'autoMax']) {
  ok(opt.includes("setLabel('" + id + "'"), id + ' 标签拖动中不被回填打回');
}
ok(opt.includes('sig === lastCfRulesSig'), '设置页规则清单签名守卫不丢删除钮焦点');
ok(opt.includes("document.activeElement !== colorEl"), '设置页取色中不回填颜色值');

/* ---- 底栏更新数据 ---- */
const eu = read('src/earnings-ui.js');
const rs = eu.slice(eu.indexOf('function requestSync'), eu.indexOf('function emitBackfillState'));
ok(rs.includes('let settled = false') && rs.includes('if (settled) return;'),
  'requestSync settle 幂等+超时后不补发 sync');
ok(eu.includes('const watchdog = setTimeout(() => done(), 45000)'),
  'autoSyncOnce 看门狗防 autoSyncing 永真');

/* ---- 弹簧/手柄整壳重建 ---- */
const wb = read('src/workbench.js');
eq((wb.match(/wbDragEnd\(\{ type: 'blur' \}\)/g) || []).length >= 3, true,
  '整壳重建两处先结束拖动（+setCollapsed 原有）');

/* ---- 作者洞察候选孤立代理 ---- */
const A = require(path.join(ROOT, 'src/author-profile-insights.js'));
const now = Date.now();
const cand = A.candidates([{ id: '1', authorHandle: 'foo', createdAt: now - 86400000,
  views: 10, text: 'a\ud800b\udc00 c' }], 'foo', now);
eq(cand.length && cand[0].text, 'ab c', '候选文本孤立代理剔除');
const candOk = A.candidates([{ id: '2', authorHandle: 'foo', createdAt: now - 86400000,
  views: 10, text: '好😀的' }], 'foo', now);
eq(candOk.length && candOk[0].text, '好😀的', '正常代理对不误伤');

/* ---- 极简回复残片 ---- */
const Text = require(path.join(ROOT, 'src/text-core.js'));
require(path.join(ROOT, 'src/reply-review-core.js'));
const S = (x) => Text.sanitizeDraft(x);
eq(S('risk: none 是什么意思'), 'risk: none 是什么意思', '头部 risk 讨论句不误剥');
eq(S('risk: none 为什么'), 'risk: none 为什么', '头部 risk 为什么不误剥');
eq(S('risk=none 代表什么'), 'risk=none 代表什么', '头部 risk 代表什么不误剥');
eq(S('risk: none，这个判断对吗'), 'risk: none，这个判断对吗', '头部 risk 判断问句不误剥');
eq(S('risk: none 说得对'), '说得对', '头部 risk 残片+正文仍剥');
eq(S('说得对，risk=none'), '说得对', '中文逗号分隔 risk 尾剥净');
eq(S('说得对、risk: none'), '说得对', '顿号分隔 risk 尾剥净');
eq(S('说得对，{"risk":"none"}'), '说得对', '中文逗号+JSON 残片剥净');
eq(S('说明：无风险\n说得对'), '说得对', '头部说明元数据行剥');
eq(S('Note: no risk\n说得对'), '说得对', '头部 Note 元数据行剥');
eq(S('风险说明：无\n说得对'), '说得对', '头部风险说明行剥');
eq(S('说明：重要事项\n说得对'), '说明：重要事项\n说得对', '自由文本说明行不误伤');
eq(S('Note: hi\n说得对'), 'Note: hi\n说得对', '自由文本 Note 行不误伤');
eq(S('说明：无风险'), '说明：无风险', '单行说明正文不吞');
eq(S('说得对'), '说得对', '正常草稿不变');

console.log('r27b: ' + pass + ' pass, ' + fail + ' fail');
process.exit(fail ? 1 : 0);
