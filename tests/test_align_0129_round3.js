'use strict';
/* 0.1.29 第三轮对齐锁定：A CSS/UI、B 数字口径、C manifest/background/存储。 */
const fs = require('fs'), path = require('path'), assert = require('assert');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };

// C1 mood 图（第十八轮 B 起不进 WAR；2026-12-26 瘦身删原图文件，只留内嵌 data URI）
for (const id of ['flex', 'shock'])
  ok(!fs.existsSync(path.join(ROOT, 'icons/mood-' + id + '.png')), 'mood 原图已删 ' + id);
const manifest = JSON.parse(read('manifest.json'));
const war = JSON.stringify(manifest.web_accessible_resources);
ok(!war.includes('icons/mood-shock.png'), 'WAR 不含 mood 图（第十八轮 B：内嵌 data URI 无需 WAR）');
ok(manifest.version === '1.9.283', '未升版');

// C2/C3/C5 workbench 逻辑
const wb = read('src/workbench.js');
ok(wb.includes('feedAuthorCard: ns.feedAuthorCard !== false'), 'wbDraft 补 feedAuthorCard');
ok(wb.includes("type: 'xam_trend_claim'"), 'trend claim 发送');
ok(wb.includes("scope: 'exposure'"), 'exposure claim 发送');
ok(wb.includes('chrome.storage.local.set({ [POS_KEY]'), '面板位置存 chrome.storage');
ok(!wb.includes('localStorage.setItem(POS_KEY'), '位置不再写 localStorage');
const bg = read('src/background.js');
ok(bg.includes('xam_trend_claim') && bg.includes('trendAttempt:') && bg.includes('exposureAttempt:'), 'background claim 账本');

// A 区关键呈现
const css = read('src/workbench.css');
for (const s of ['xwb-an-log', 'xwb-an-question', 'xwb-an-composer', '@keyframes an-arrive', 'desk-sp-',
  'celeb-stage', 'xp-spark-burst', 'xwb-sk-chart', 'aspect-ratio:3/4', 'translateY(-2.5px)'])
  ok(css.includes(s) || wb.includes(s), 'A区 ' + s);
ok(wb.includes("t('继续追问…')") && wb.includes("t('查看数据来源')"), '分析聊天文案原版键');

// B2 scoreTweet 脏数据原版口径
const I = require('../src/insight-core.js');
const now = Date.UTC(2026, 11, 19, 12);
assert.strictEqual(I.scoreTweet({ views: 10000, likes: 100, retweets: 50, replies: 10, bookmarks: 30 }, now).velocity, 100000); n++;
assert.strictEqual(I.scoreTweet({ views: 0, likes: 100, retweets: 50, bookmarks: 30, createdAt: now - 3600000 }, now).score, 35); n++;

// B3 snooze 设置时区
global.window = global;
require('../src/earnings-tz.js');
const C = require('../src/workbench-core.js');
const until = C.peekSnoozeUntil('today', Date.UTC(2026, 11, 19, 12), 'Asia/Shanghai');
assert.strictEqual(until, Date.UTC(2026, 11, 19, 16)); n++;

// B6/B7 i18n 键
const i18n = require('./helpers/i18n.js').virtualSource();
for (const s of ['"话题": "Topic"', '"继续追问…": "Ask a follow-up…"', '"发送": "Send"',
  '"查看数据来源": "Data sources"', '"补充偏好": "Additional preferences"',
  '"这一天还没有学习记录": "No activity that day"', '"Grok 调用失败": "Grok request failed"'])
  ok(i18n.includes(s), 'i18n ' + s);

// B8 fmtMoney
const sp = read('src/share-poster.js');
ok(sp.includes("toLocaleString('en-US'"), 'fmtMoney toLocaleString 口径');

console.log('align 0.1.29 round3 ok (' + n + ')');
