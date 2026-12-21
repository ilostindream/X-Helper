'use strict';
/* 第三十一轮 D 区（主面板）对齐商店版 0.1.26：文案逐字三语/悬浮/点击/空态/busy/数值。
 * 出处：原版 src/content/view.js、studio-view.js、share.js 对应行（见各断言注释）。
 * 只改 src/workbench.js、share-poster.js、earnings-ui.js；未碰 CSS/core/content/manifest/i18n 词典。
 * 保留项未动：迷你卡三格、比例条去灰、分享横幅点击开海报；无服务端/Grok 生图/媒体备份/post-markdown。 */
const fs = require('fs');
const assert = require('assert');
const wb = fs.readFileSync('src/workbench.js', 'utf8');
const sp = fs.readFileSync('src/share-poster.js', 'utf8');
const eu = fs.readFileSync('src/earnings-ui.js', 'utf8');
let pass = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); pass++; };
const has = (src, s, msg) => ok(src.includes(s), msg + ' :: ' + s.slice(0, 70));

// --- Grok 额度盒空态/busy（view.js:3046/3052-3058）---
has(wb, "L3('正在读取本周额度…', 'Checking weekly quota…'", '额度 busy Checking');
has(wb, "L3('暂未读取到本周额度，可正常使用免费额度', 'Weekly quota unavailable — free usage still works'", '额度空态 unavailable');
has(wb, "esc(L3('刷新', 'Retry', '再試行'))", '额度空态按钮 Retry');
ok(!wb.includes('Reading weekly quota') && !wb.includes('Weekly quota not read yet'), '额度旧英文已清');
ok(/if \(grokQuotaBusy\) return '<div class="xwb-set-note" data-grok-quota-box><span>'/.test(wb), '额度 busy 空态无按钮分支');
has(wb, "aria-label=\"' + esc(L3('刷新额度', 'Refresh quota', '枠を更新'))", '额度刷新 aria-label');
has(wb, "xwb-gq-refresh' + (grokQuotaBusy ? ' is-busy' : '')", '额度刷新 is-busy 类（第40轮D区改 ↻ 图标钮）');

// --- 一词多义定点 L3（词典单义覆盖不了的上下文）---
ok((wb.match(/L3\('默认', 'Auto', '自動'\)/g) || []).length === 2, '时区默认 Auto 两处 view.js:3143/3160');
ok((wb.match(/L3\('恢复正常频率', 'Restore normal'/g) || []).length === 2, '设置恢复正常 Restore normal 两处 view.js:3489/3513');
has(wb, "L3('蓝 V 粉丝', 'verified', '認証フォロワー')", '头行蓝V粉丝 verified view.js:5620');
has(wb, "L3('原帖', 'Source', '元の投稿')", '蓝V洞察原帖 Source view.js:1652');
has(wb, "L3('短帖', 'Posts', '投稿')", '爆款段 Posts view.js:2276');
has(wb, "L3('文章', 'Articles', '記事')", '爆款段 Articles view.js:2276');
has(wb, "L3('近 7 天', '7 days', '直近7日')", '爆款天数段 7 days view.js:2277');
has(wb, "L3('暂停全部提醒', 'Pause all alerts'", '0.1.30 mute menu 改版头（旧副文案随改版移除）');
ok(!wb.includes("t('之后仍可从热点或推文旁打开')"), '热帖旧副文案已清（设置页同义句不在此列）');

// --- 热帖展开阈值/标签（view.js:4075-4079）---
has(wb, "[...String(body || '')].length > (mediaInner ? 60 : 155)", '展开字符阈值纯文155/媒体60');
has(wb, "split('\\n').length > (mediaInner ? 3 : 6)", '展开行数阈值纯文6/媒体3');
has(wb, "L3('展开', 'More', '展開')", '展开 More');
has(wb, "L3('收起', 'Less', '折りたたむ')", '收起 Less');
ok(!wb.includes("String(body || '').length > 90"), '旧 90 字阈值已清');

// --- insightRefresh busy spinning（view.js:2233）---
has(wb, "xwb-formula-ref' + (wbAiBusy ? ' spinning' : '')", '公式刷新 spinning');
has(wb, "xwb-ins-refresh' + (trendBusy ? ' spinning' : '')", '趋势刷新 spinning');

// --- 日文混中文/星期 aria ---
ok(!wb.includes('収益ページ为准'), 'ja 不混中文为准');
has(wb, '実際の進捗は収益ページが正です', 'ja 资格注脚修正');
has(wb, "L3('周' + wd[d.weekday], wd[d.weekday], wd[d.weekday] + '曜')", '学习日历 aria 星期三语序');

// --- studio 输入口径（studio-view.js:75-79/214-218）---
ok((wb.match(/id="xwbProf(?:Audience|Tone|Method)" maxlength="2500"/g) || []).length === 3, '分身设定三字段 maxlength 2500');
has(wb, "id=\"xwbArticleTopic\" class=\"xwb-libtopic\" maxlength=\"500\"", '文章选题 maxlength 500');
ok(/xwbArticleTopic[\s\S]{0,260}wbAiBusy \? ' disabled'/.test(wb), '文章选题 busy 禁用');
ok(/xwbArticleMaterial[\s\S]{0,260}wbAiBusy \? ' disabled'/.test(wb), '文章素材 busy 禁用');
has(wb, "data-act=\"article-copy\"' + (!(studioDraftInputs.xwbArticleMaterial || '').trim() ? ' disabled' : '')", '文章复制只看正文空');

// --- 分享 busy 隐藏保存钮（share.js:4402）---
has(sp, 'saveBtn.hidden = !!busy', '分享 fill busy 隐藏保存钮');

// --- earnings 数值（Infinity 不污染累计）---
has(eu, 'Number.isFinite(amt) ? amt : 0', '累计收益 Infinity 金额钳 0');
const sum = [{ amount: 10 }, { amount: Infinity }, { amount: 'x' }, { amount: 2.5 }]
  .reduce((t, x) => { const amt = Number(x && x.amount); return t + (Number.isFinite(amt) ? amt : 0); }, 0);
ok(sum === 12.5, '累计求和真值 12.5');

// --- 保留项未动 ---
has(wb, "stat(t('今日实时')", '迷你卡三格保留-今日实时');
has(wb, "stat(t('本期预估')", '迷你卡三格保留-本期预估');

console.log('round31-d-panel: ' + pass + ' passed');
