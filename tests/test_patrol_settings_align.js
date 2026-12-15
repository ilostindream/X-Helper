'use strict';
const fs = require('fs');
const path = require('path');
const R = require('../src/reply-review-core.js');
let pass = 0, fail = 0;
const ok = (c, name) => { if (c) { pass++; console.log('✓ ' + name); } else { fail++; console.log('✗ ' + name); } };
const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const wb = read('src/workbench.js'), css = read('src/workbench.css');
const rr = read('src/reply-review.js'), st = read('src/settings.js'), i18n = read('src/i18n-core.js');

// 低打扰：每日最多 1 批压过 dailyLimit=12；正常频率不受影响
const now = Date.now();
const state = { mutedUntil: 0, lastPeekAt: 0, peekDay: '2026-12-14', peekCount: 1 };
ok(R.canPeek(state, { replyReviewAuto: true, replyReviewFreq: 'low', replyReviewDailyLimit: 12 }, now, '2026-12-14') === false, '低打扰每日最多1批');
ok(R.canPeek(state, { replyReviewAuto: true, replyReviewFreq: 'normal', replyReviewDailyLimit: 12 }, now, '2026-12-14') === true, '正常频率按每日上限');
ok(R.normFreq('low') === 'low' && R.normFreq('x') === 'normal', '频率归一化');

// 分身口吻注入 prompt
const prompt = R.buildDraftPrompt({ candidates: [{ id: '1', author: 'a', text: 'hi' }], myHandle: 'me', voicePersona: '分身口吻XYZ' });
ok(prompt.includes('分身口吻XYZ'), '回复分身口吻进入prompt');

// 设置默认值与归一化
ok(st.includes("replyReviewFreq: 'normal'") && st.includes("replyReviewVoiceHandle: ''"), '设置默认值');
ok(st.includes("s.replyReviewFreq = s.replyReviewFreq === 'low'"), '设置频率归一化');

// 弹窗 UI 接线
for (const s of ['更多设置', '评论区巡检设置', '未回复时间范围', '每次生成卡片数', '巡检提醒频率',
  '低打扰（每日最多 1 批）', '回复风格分身', '临时 @账号', '免回复黑名单', '立即巡检', '完成',
  'data-act="patrol-more"', 'openPatrolSettings', 'savePatrolSettings', 'xam_reply_review_v1']) {
  ok(wb.includes(s), '弹窗含 ' + s);
}
ok(wb.includes('[12, 24, 48, 72, 168]') && wb.includes('[3, 5, 8, 10]'), '时间窗/卡片数选项');
ok(css.includes('.xwb-patrol-modal') && css.includes('.xwb-patrol-seg.on'), '弹窗样式');
ok(rr.includes('loadVoicePersona') && rr.includes('replyReviewVoiceHandle') && rr.includes('scanNow'), '巡检读取分身设置');
ok(rr.includes('windowHours: settings.replyReviewWindowHours') && rr.includes('maxBatch: settings.replyReviewBatchLimit'), '时间窗/批量真实生效');
ok(rr.includes('blacklist: state.blacklist'), '黑名单真实过滤');

// 对齐原扩展：原宽度/间距、等宽分段文字居中、chips 单行横滑
ok(/\.xwb-patrol-modal\{width:560px/.test(css), '弹窗恢复原宽度560');
ok(/\.xwb-patrol-segs\{display:flex;/.test(css) && !/\.xwb-patrol-segs\{[^}]*inline-flex/.test(css), '分段轨道恢复整行');
ok(/\.xwb-patrol-seg\{flex:1[^}]*padding:8px 12px[^}]*text-align:center/.test(css), '分段等宽、文字居中（含选中蓝框）');
ok(/\.xwb-patrol-voices\{display:flex;flex-wrap:nowrap[^}]*overflow-x:auto/.test(css) && /\.xwb-patrol-voice\{flex:none/.test(css), '分身 chips 单行横滑');
ok(/\.xwb-patrol-voice\{[^}]*border:1\.5px solid var\(--line\)/.test(css) && /\.xwb-patrol-voice img,\.xwb-patrol-voice i\{width:26px;height:26px/.test(css), '分身 chips 恢复原规格');
ok(/\.xwb-patrol-blbox\{[^}]*margin-top:8px[^}]*border-radius:14px[^}]*padding:14px 16px/.test(css) && /\.xwb-patrol-blrow input\{[^}]*height:40px/.test(css), '黑名单区恢复原间距');
ok(/\.xwb-patrol-modal footer\{[^}]*padding:14px 24px 18px/.test(css) && /\.xwb-patrol-done\{[^}]*padding:10px 34px/.test(css), '底部恢复原排版');
ok(css.includes('html[data-xam-theme="dark"]{.xwb-patrol-modal{--bg:#16181c') && css.includes('--soft:#202327'), '深色适配变量');
ok(css.includes('.xwb-patrol-modal button:focus-visible'), '键盘焦点可见');
const toolsRow = wb.slice(wb.indexOf('xwb-head"'), wb.indexOf('xwb-tabs'));
ok(!toolsRow.includes(' title='), '顶部同排图标无原生title白底提示');
// 头部移植后：分享/巡检/同步是图标+文字行（无需 tooltip），其余图标钮保留黑底 tooltip
for (const id of ['xwbPro','xwbSetup','xwbScribe','xwbCollapse'])
  ok(new RegExp('id="' + id + '" data-xwb-tip="icon"').test(toolsRow), '顶部图标黑底自定义tooltip ' + id);
for (const id of ['xwbShare','xwbReply','xwbRefresh'])
  ok(toolsRow.includes('id="' + id + '"') && toolsRow.includes('xwb-head-act'), '头部文字动作行 ' + id);
ok((toolsRow.match(/xwb-tip-src/g) || []).length >= 4 && css.includes('.xwb-tip-layer.narrow'), '顶部图标tooltip文案源与窄版黑底样式');
// 三语
for (const s of ['评论区巡检设置', '低打扰（每日最多 1 批）', '免回复黑名单', '立即巡检']) {
  ok(i18n.split('"' + s + '"').length >= 3, '三语词条 ' + s);
}
console.log(pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
