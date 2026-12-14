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
ok(wb.includes('[12, 24, 48, 168]') && wb.includes('[3, 5, 8, 10]'), '时间窗/卡片数选项');
ok(css.includes('.xwb-patrol-modal') && css.includes('.xwb-patrol-seg.on'), '弹窗样式');
ok(rr.includes('loadVoicePersona') && rr.includes('replyReviewVoiceHandle') && rr.includes('scanNow'), '巡检读取分身设置');
ok(rr.includes('windowHours: settings.replyReviewWindowHours') && rr.includes('maxBatch: settings.replyReviewBatchLimit'), '时间窗/批量真实生效');
ok(rr.includes('blacklist: state.blacklist'), '黑名单真实过滤');

// 三语
for (const s of ['评论区巡检设置', '低打扰（每日最多 1 批）', '免回复黑名单', '立即巡检']) {
  ok(i18n.split('"' + s + '"').length >= 3, '三语词条 ' + s);
}
console.log(pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
