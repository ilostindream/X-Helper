'use strict';
/* 第三十五轮 D 区（主面板）对齐商店版 0.1.26：只改 src/workbench.js、src/share-poster.js。
 * 出处：原版 src/content/view.js、studio-view.js、share.js、main.js 对应行（见各断言注释）。
 * 未碰 CSS/core/content/设置/i18n 词典；保留项：迷你卡三格、品牌 X助手；
 * 无服务端/Grok 生图/媒体备份/post-markdown。 */
const fs = require('fs');
const assert = require('assert');
const wb = fs.readFileSync('src/workbench.js', 'utf8');
const sp = fs.readFileSync('src/share-poster.js', 'utf8');
let pass = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); pass++; };
const has = (s, msg) => ok(wb.includes(s), msg + ' :: ' + s.slice(0, 80));

// --- 英文区间分隔符（view.js:129-133 fmtRange 中文 ～ / 英文 –；1942 金额区间英文 – 无空格）---
has("const rngSep = () => (lang() === 'en' ? ' – ' : ' ～ ')", '日期区间分隔符三语');
has("const moneySep = () => (lang() === 'en' ? '–' : ' ～ ')", '金额区间分隔符');
has('expFmtDay(a) + rngSep() + expFmtDay(b)', '曝光弹窗区间');
has('expoDay(a) + rngSep() + expoDay(b)', '本期曝光悬浮区间');
has("const span = (from, to) => day(from) + rngSep()", '预估算式样本区间');
has("day(cyc.from) + rngSep() + day(addDaysStr(cyc.to, -1))", '估算依据下次发放对应区间');
has('tipMoney(cyc.rateLo, 2) + moneySep() + tipMoney(cyc.rateHi, 2)', '单价区间');
has("from + rngSep() + cutoff", '本期计曝光区间');
ok((wb.match(/moneySep\(\)/g) || []).length >= 3, '金额区间三处');
ok(!wb.includes("' ～ ' + expFmtDay") && !wb.includes("' ～ ' + expoDay"), '无残留中文分隔符拼英文区间');

// --- 迷你卡爆款标签英文逐字（view.js:649 Top · Nd，三格保留）---
has("L3(hitDays + '天爆款', 'Top · ' + hitDays + 'd'", '迷你卡爆款标签');
has("stat(t('今日实时')", '迷你卡三格保留-今日实时');
has("stat(t('本期预估')", '迷你卡三格保留-本期预估');

// --- 创作台导航「写作偏好」英文逐字（studio-view.js:345 Preferences）---
has("L3('写作偏好', 'Preferences'", '写作偏好 tab 英文');

// --- 对标列表徽章「待拉取」英文逐字（view.js:4689 Tap to load，资料头 Not synced 不变）---
ok((wb.match(/L3\('待拉取', 'Tap to load'/g) || []).length >= 2, '徽章+副行 Tap to load');
has("t('待拉取')", '详情头待拉取仍走词典 Not synced');

// --- 诊断导出完成态（view.js:3332/3458-3464 + main.js:7412-7419/7883-7885）---
has('let diagExportNote = ', '导出 note 状态');
has("diagExportNote && !diagExportFailed ? ' done' : ''", '成功 done 态、失败不 done');
has("esc(diagExportNote || t('含账号信息，分享前请检查'))", '说明换 exportNote');
has("L3('已导出 ✓', 'Exported ✓'", '已导出 ✓ 逐字');
has("diagExportTimer = setTimeout(() => { diagExportNote = ''; if (wbSetOpen) render(); }, 4000)", '4 秒清除、设置开着才重绘');
has("diagExportFailed = true; diagExportNote = L3('未能导出，请重试', 'Export failed. Try again.'", '失败 note 留卡片');
has("diagExportNote = ''; diagExportFailed = false; render(); } // 商店版 main.js:7792", '关设置清 note');

// --- 分享海报日文量词（share.js:196/279 条/篇，ja 此前回退英文 items）---
ok(sp.includes("L(itemCount + ' 条', itemCount + ' items', itemCount + ' 件')"), '今日新帖条数 ja');
ok(sp.includes("L(itemCount + ' 篇', itemCount + ' items', itemCount + ' 件')"), '近7天篇数 ja');

// --- 保留项未动 ---
ok(!wb.includes('媒体批量备份'), '媒体备份未恢复');
ok(!sp.includes('一键 X 发布'), '一键发布未移植');

console.log('round35-d-panel: ' + pass + ' passed');
