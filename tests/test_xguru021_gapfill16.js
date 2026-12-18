// gapfill16 回归：起势热帖理由/胶囊/转赞比/换一条三级 + 今日实时黑卡今日发布
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const C = require(path.join(ROOT, 'src/workbench-core.js'));
let pass = 0, fail = 0;
const ok = (c, n) => { if (c) pass++; else { fail++; console.log('FAIL', n); } };

// 画像整词权重：单高权重词可达高匹配，理由真实命中
const mine = [
  { text: '中国大模型工作流实测分享', views: 9000, createdAt: Date.now() - 86400000 },
  { text: '中国市场观察与数据分析', views: 8000, createdAt: Date.now() - 2 * 86400000 },
  { text: '今天聊聊中国出海工具', views: 7000, createdAt: Date.now() - 3 * 86400000 }
];
const prof = C.peekProfile(mine);
ok(prof.keywords.includes('中国'), '画像含中国');
const r = C.peekReason({ text: '中国发布新政策' }, prof, {});
ok(r && r.term === '中国', '理由命中中国');
ok(C.peekReason({ text: '完全无关的内容xyz' }, prof, {}) === null, '无命中不编造理由');
// 子串不算整词：英文整词交集
const profEn = C.peekProfile([{ text: 'artificial intelligence tools daily', views: 100 }]);
ok(C.matchScoreFor({ text: 'artificially yours' }, profEn).hits.length === 0, '英文子串不命中');
// 转赞比/藏赞比优先级
ok(C.ratioStat({ likes: 100, reposts: 28, bookmarks: 5, views: 10000 }).kind === 'spread', '转赞比28%（对齐 XGuru 0.28）');
ok(C.ratioStat({ likes: 100, reposts: 21, bookmarks: 5, views: 10000 }).kind === 'engage', '转赞比21%未达0.28不贴裂变');
ok(C.ratioStat({ likes: 100, reposts: 40, bookmarks: 35, views: 10000 }).kind === 'save', '藏赞35%优先于转赞');
ok(C.ratioStat({ likes: 3, reposts: 3, views: 1000 }).kind === 'engage', '点赞<5退互动率');
// 胶囊格式与色档
ok(C.capsuleText(345000).text === '345k/h' && C.capsuleText(345000).tier === 'hot', '345k/h红');
ok(C.capsuleText(94700).text === '94.7k/h', '94.7k/h');
ok(C.capsuleText(5000).tier === 'warm' && C.capsuleText(500).tier === 'calm', '胶囊色档');
// 换一条三级降级
const items = [
  { id: 'a', views: 9000, velocity: 2000, isHighMatch: true },
  { id: 'b', views: 100, velocity: 10 },
  { id: 'c', views: 8000, velocity: 1500 }
];
ok(C.swapPick(items, { seenIds: ['a'] }, {}, ['a']).id === 'c', '换一条达标未看');
ok(C.swapPick(items, { seenIds: ['a', 'c'] }, {}, ['a', 'c']).id === 'b', '换一条放宽门槛');
ok(C.swapPick(items, { seenIds: ['a', 'b', 'c'] }, {}, ['a']) !== null, '换一条允许已看');
ok(C.swapPick(items, {}, {}, ['a', 'b', 'c']) === null, '全跳过无候选');
// UI 接线
const wb = read('src/workbench.js');
ok(wb.includes('peekReasonHtml') && wb.includes('peekCapsuleHtml') && wb.includes('C.swapPick'), '探头理由/胶囊/换一条接线');
ok(!wb.includes('todayPubTipHtml') && wb.includes('renderLiveTip'), 'v1.9.260 今日 tip 无 Top5（原版字段）');
ok(wb.includes("todayMode: 'published'"), '点击默认今日发布');
ok(wb.includes('xam_earnings_content_v1'), '内容页同步数据接入');
ok(read('src/earnings-sync-core.js').includes("const kind = isReply ? 'reply' : isArticle ? 'article' : 'post'"), '内容页文章分类');
ok(read('src/earnings-dashboard-core.js').includes('prevSameEstimated'), '昨日同期折算兜底');
console.log('gapfill16: ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
