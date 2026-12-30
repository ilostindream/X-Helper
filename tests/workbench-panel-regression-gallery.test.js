'use strict';
/* 第三十三轮 D 区（主面板）对齐商店版 0.1.26：只改 src/workbench.js。
 * 出处：原版 src/content/view.js、studio-view.js、gallery.js 对应行（见各断言注释）。
 * 未碰 CSS/core/content/设置/i18n 词典；保留项：迷你卡三格、比例条去灰（CSS 未动）；
 * 无服务端/Grok 生图/媒体备份/post-markdown。 */
const fs = require('fs');
const assert = require('assert');
const wb = fs.readFileSync('src/workbench.js', 'utf8');
let pass = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); pass++; };
const has = (s, msg) => ok(wb.includes(s), msg + ' :: ' + s.slice(0, 70));

// --- 学习日历空态分流（studio-view.js:42/133-135）---
has("L3('还没有学习记录', 'No activity yet'", '无任何记录 history 空态');
has("L3('这一天还没有学习记录', 'No activity that day'", '有记录非当日空态保留');
ok(/\(lib\.signals \|\| \[\]\)\.length\s*\n?\s*\? L3\('这一天还没有学习记录'/.test(wb), '空态按 signals 总量分流');

// --- 曝光明细（view.js:224/107-109/6125/6180-6182）---
has("chars.slice(0, 72)", '曝光行正文截 72 字'); // 第十三批轨A：正文码元数组收口 chars
const trunc = (t) => [...t].slice(0, 72).join('') + ([...t].length > 72 ? '…' : '');
ok(trunc('a'.repeat(72)) === 'a'.repeat(72), '72 字不加省略号');
ok(trunc('a'.repeat(73)) === 'a'.repeat(72) + '…', '73 字截断加省略号');
ok(trunc('😀'.repeat(73)) === '😀'.repeat(72) + '…', '按码点截断不劈代理对');
has("L3('短帖', 'Posts', '投稿')", '筛选钮 Posts 复数');
has("L3('文章', 'Articles', '記事')", '筛选钮 Articles 复数');
has("L3('回复', 'Replies', '返信')", '筛选钮 Replies 复数');
has('p.engagements != null ? C.num(p.engagements)', '互动率优先 engagements');
ok(!wb.includes("rate != null ? t('互动')"), '互动率恒显含 0.0%（旧隐藏分支已清）');
const rate = (eng, views) => (views > 0 ? eng / views * 100 : 0).toFixed(1);
ok(rate(0, 0) === '0.0' && rate(5, 1000) === '0.5', 'rate 数值口径 estimate.js:364');

// --- peek 引用独有命中（view.js:3875-3880）---
has("return { kind: 'quoted', term: r.term }", '引用独有命中 kind');
has("L3('被引用的帖子也提到了你写过的「'", '引用理由中文逐字');
has("'The quoted post mentions '", '引用理由英文逐字');

// --- 热点空态按过滤后池（view.js:4299-4300）---
has('const empty = !hotTotalCount ?', '热点空态按 hotTotalCount');
ok(!wb.includes('const empty = !radarItems.length ?'), '旧原始池判定已清');

// --- 收益柱高（view.js:2157-2159/2179-2181）---
has('Math.max(24, Math.round(amt / ctx.max * 100))', '累计柱 pct 先取整'); // 第十三批轨A：柱图上下文 ctx
has("p.pending || (p.kind === 'estimate' && !amt) ? 42", '预估 amt=0 柱高 42');
const accPct = (amt, max) => Math.max(24, Math.round(amt / max * 100));
ok(accPct(1, 3) === 33 && accPct(1, 100) === 24, '累计柱高数值');

// --- 对标详情条宽（view.js:4477-4478）---
has('Math.max(4, Math.round(C.num(p[metricKey]) / maxV * 100))', '详情条宽下限 4');
const bmPct = (v, m) => Math.max(4, Math.round(v / Math.max(1, m) * 100));
ok(bmPct(0, 0) === 4 && bmPct(50, 100) === 50, '详情条宽数值');

// --- 图库点击/焦点（gallery.js:20/63-65）---
has("ev.target.classList.contains('xwb-gallery-stage')", '点 stage 关闭灯箱');
has("galleryEl.querySelector('[data-gal=\"close\"]')", '关闭钮 autofocus');
has("detail: () => { const st = galleryEl.querySelector('.xwb-gallery-stage')", '点图切 detail 保留');

// --- 保留项未动 ---
has("stat(t('今日实时')", '迷你卡三格保留-今日实时');
has("t('今日涨粉')", '迷你卡三格无焦虑-今日涨粉');
ok(!wb.includes('媒体批量备份'), '媒体备份未恢复');

console.log('round33-d-panel: ' + pass + ' passed');
