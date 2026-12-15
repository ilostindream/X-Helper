/* A路：收益柱固定列宽横滚 / 波形待更新槽+均值线+双日排行悬停 /
 * 创作页选题完整帖子卡+学习日历可点明细+技能装配预览确认（干净室自写） */
'use strict';
const fs = require('fs'); const assert = require('assert'); const path = require('path');
const ROOT = path.join(__dirname, '..');
global.window = global; global.XAM = global.XAM || {};
require(path.join(ROOT, 'src/text-core.js'));
const C = require(path.join(ROOT, 'src/workbench-core.js'));
const wb = fs.readFileSync(path.join(ROOT, 'src/workbench.js'), 'utf8');
const css = fs.readFileSync(path.join(ROOT, 'src/workbench.css'), 'utf8');
const i18n = fs.readFileSync(path.join(ROOT, 'src/i18n-core.js'), 'utf8');

// 1) 收益柱：固定列宽、内宽随柱数、最新在最左、图例顺序不变
let lay = C.payoutBarLayout(12);
assert.strictEqual(lay.colWidth, 64);
assert.strictEqual(lay.innerWidth, 12 * 64 + 11 * 8);
assert.strictEqual(lay.latestIndex, 0);
assert.strictEqual(lay.scrollable, true);
assert.strictEqual(C.payoutBarLayout(3).scrollable, false);
assert.strictEqual(C.payoutBarLayout(0).innerWidth, 0);
const bars = C.buildPayoutBars(
  Array.from({ length: 15 }, (_, i) => ({ date: '2026-' + String(12 - Math.floor(i / 2)).padStart(2, '0') + '-' + (i % 2 ? '02' : '16'), amount: 10 + i })),
  { mid: 99, date: '2026-12-20', soFar: 40 }, 12);
assert.strictEqual(bars.length, 12, '最多12期');
assert.strictEqual(bars[0].kind, 'estimate', '最新（预估）在最左，初始可见');
assert.ok(wb.includes('xwb-bars-scroll') && wb.includes('C.payoutBarLayout(bars.length)'), '横滚容器接线');
assert.ok(wb.includes('buildPayoutBars(e.payouts') && wb.includes(', 12)'), '取12期');
assert.ok(css.includes('.xwb-bars-scroll{overflow-x:auto'), '横向滚动');
assert.ok(css.includes('.xwb-barcol{flex:0 0 64px;width:64px'), '固定列宽不挤压');
assert.ok(!css.includes('.xwb-barcol{flex:1'), '旧挤压布局已退役');
{
  const at = wb.indexOf('<div class="xwb-barlegend">');
  const seg = wb.slice(at, at + 900);
  assert.ok(seg.indexOf("t('已发放')") < seg.indexOf("t('当前估算')")
    && seg.indexOf("t('当前估算')") < seg.indexOf("t('整期预估')"), '图例顺序已发放→当前估算→整期预估');
}

// 2) 波形槽位：补齐窗口、未来/未更新 pending 且数值 null、均值只算真实日
const series = [
  { key: '2026-12-02', views: 1000, verified: 100, share: 0.10 },
  { key: '2026-12-03', views: 0, verified: 0, share: null },
  { key: '2026-12-04', views: 2000, verified: 400, share: 0.20 }
];
const slots = C.waveSlots(series, { from: '2026-12-02', to: '2026-12-06', today: '2026-12-04' });
assert.deepStrictEqual(slots.map((s) => s.key),
  ['2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06']);
assert.strictEqual(slots[0].pending, false);
assert.strictEqual(slots[1].pending, true, '未更新日占位');
assert.strictEqual(slots[1].share, null); assert.strictEqual(slots[1].views, null, '不画假0');
assert.strictEqual(slots[4].pending, true); assert.strictEqual(slots[4].future, true, '未来日槽位');
assert.ok(Math.abs(C.waveMean(slots) - 0.15) < 1e-9, '均值只算真实日 (0.10+0.20)/2');
assert.strictEqual(slots[2].prevShare, null, '前日 pending 则前日占比 null');
assert.ok(Math.abs(slots[2].avgShare - 0.15) < 1e-9);
assert.strictEqual(C.waveMean([{ key: '2026-12-05', pending: true, share: null }]), null, '无真实日不画均值线');
assert.ok(wb.includes('C.waveSlots(series') && wb.includes('xwb-chart-pending'), '待更新槽渲染');
assert.ok(wb.includes('C.waveMean(series)') && wb.includes('xwb-chart-avg'), '均值线渲染');
assert.ok(wb.includes("t('均值线')") && wb.includes("t('待更新')"), '图例均值线/待更新');
assert.ok(css.includes('.lg-avg:before') && css.includes('.lg-pending:before'), '图例样式');

// 3) 双日对比：数值差与两日排行都用真实数据，pending 不编差值
const cmp = C.dualDayCompare(slots[2], slots[0],
  [{ text: '今日帖甲', views: 500 }, { text: '今日帖乙', views: 900 }],
  [{ text: '前日帖', views: 300 }]);
assert.ok(Math.abs(cmp.shareDelta - 0.10) < 1e-9);
assert.strictEqual(cmp.viewsDelta, 1000);
assert.deepStrictEqual(cmp.dayRank.map((p) => [p.rank, p.text, p.views]),
  [[1, '今日帖乙', 900], [2, '今日帖甲', 500]]);
assert.strictEqual(cmp.prevRank[0].text, '前日帖');
const cmpPending = C.dualDayCompare(slots[4], slots[2], [{ text: 'x', views: 1 }], [{ text: 'y', views: 2 }]);
assert.strictEqual(cmpPending.dayPending, true);
assert.strictEqual(cmpPending.shareDelta, null, 'pending 不显示估算差');
assert.deepStrictEqual(cmpPending.dayRank, []);
assert.strictEqual(cmpPending.prevRank.length, 1, '前日真实排行仍可看');
assert.ok(wb.includes('C.dualDayCompare(day, prevDay') && wb.includes("t('双日对比')")
  && wb.includes("t('前日发帖曝光排行')"), '双日悬停接线');
assert.ok(wb.includes('renderShareDayTip(s, verifiedOk, i > 0 ? series[i - 1] : null, prevVals[i])'), '悬停传前一日');

// 4) 选题完整帖子卡：全字段存取、https 媒体、指标不编造
let r = C.libraryAdd(null, 'topic', {
  id: 'hot-9', title: '标题', text: '正文全文\n第二行', authorHandle: '@alice', authorName: 'Alice',
  avatar: 'https://pbs.twimg.com/profile_images/a.jpg', url: 'https://x.com/alice/status/9',
  views: 12345, likes: 100, reposts: 20, replies: 5, bookmarks: 7,
  thumb: 'https://pbs.twimg.com/media/m.jpg', hasVideo: true, mediaCount: 2, postedAt: 1700000000000
}, 1700000100000);
assert.strictEqual(r.added, true);
const it = C.normalizeLibrary(r.lib).topic[0];
assert.strictEqual(it.authorName, 'Alice'); assert.strictEqual(it.likes, 100);
assert.strictEqual(it.reposts, 20); assert.strictEqual(it.bookmarks, 7);
assert.strictEqual(it.hasVideo, true); assert.strictEqual(it.mediaCount, 2);
assert.strictEqual(it.postedAt, 1700000000000);
assert.ok(it.thumb.startsWith('https://') && it.avatar.startsWith('https://'));
const bad = C.normalizeLibrary({ topic: [{ id: 'b', title: 't', thumb: 'http://evil.example/x.jpg', avatar: 'javascript:alert(1)' }] }).topic[0];
assert.strictEqual(bad.thumb, ''); assert.strictEqual(bad.avatar, '', '非 https 媒体丢弃');
assert.ok(wb.includes('xwb-topic-card') && wb.includes('xwb-topic-text') && wb.includes('xwb-topic-metrics')
  && wb.includes('xwb-topic-media'), '完整帖子卡渲染');
assert.ok(wb.includes('authorName: x.authorName') && wb.includes('bookmarks: x.bookmarks')
  && wb.includes('postedAt: x.createdAt'), '加入选题存全字段');
assert.ok(css.includes('.xwb-topic-text{') && css.includes('white-space:pre-wrap'), '正文全文不截断');

// 5) 学习日历可点明细：按天分选题/草稿/已发布，动作数与现存分开
const noon = new Date('2026-12-10T12:00:00').getTime();
let lib = C.libraryAdd(null, 'topic', { id: 't1', title: '选题一', text: 'a' }, noon).lib;
lib = C.libraryAdd(lib, 'draft', { id: 'd1', title: '草稿一', text: 'b' }, noon + 3600000).lib;
lib = C.libraryAdd(lib, 'work', { id: 'w1', title: '已发一', text: 'c' }, noon - 86400000).lib;
const detail = C.learningDayDetail(lib, '2026-12-10');
assert.strictEqual(detail.counts.topic, 1); assert.strictEqual(detail.counts.draft, 1);
assert.strictEqual(detail.counts.work, 0); assert.strictEqual(detail.total, 2);
assert.strictEqual(detail.topic[0].title, '选题一');
assert.strictEqual(C.learningDayDetail(lib, '2026-12-09').counts.work, 1);
assert.strictEqual(C.learningDayDetail(lib, 'bogus').total, 0);
const week = C.learningWeek(lib, noon);
assert.strictEqual(week[6].key, '2026-12-10'); assert.strictEqual(week[6].count, 2);
assert.ok(wb.includes('data-act="learn-day"') && wb.includes('C.learningDayDetail(lib, selDay)')
  && wb.includes('xwb-learn-detail'), '日历可点+明细接线');
assert.ok(css.includes('.xwb-studio-week button{') && css.includes('.xwb-studio-week .sel{'), '日历按钮/选中样式');

// 6) 技能装配预览确认：预览不改已装配、确认后 next、已装配可卸下、导入规则真生效
const pv = C.skillEquipPreview(['hook'], ['hook', 'facts', '先给结论再展开']);
assert.deepStrictEqual(pv.add, ['facts', '先给结论再展开']);
assert.deepStrictEqual(pv.already, ['hook']);
assert.deepStrictEqual(pv.next, ['hook', 'facts', '先给结论再展开']);
assert.strictEqual(pv.items[1].preset, true); assert.ok(pv.items[1].rule.length > 4, '预览含规则');
assert.strictEqual(pv.items[2].preset, false);
assert.ok(C.skillRules(['先给结论再展开'], []).includes('先给结论再展开'), '导入规则装配后真生效');
const longRule = '规'.repeat(80);
assert.strictEqual(C.normalizeLibrary({ skills: [longRule] }).skills[0].length, 80, '规则不被40字截断');
assert.ok(wb.includes('openSkillPreview') && wb.includes('confirmSkillPreview')
  && wb.includes('data-act="skill-confirm"') && wb.includes('data-act="skill-preview-cancel"'), '预览确认流程接线');
assert.ok(wb.includes("openSkillPreview('bundle'") && wb.includes("openSkillPreview('import'"), '整包/导入也先预览');
assert.ok(wb.includes('已装配：点击直接卸下') || wb.includes('点击直接卸下'), '已装配可卸下');
assert.ok(css.includes('.xwb-skill-preview{'), '预览面板样式');

// 7) 三语：新文案 EN/JA 各一份
for (const k of ['左右滑动查看更多期', '待更新', '均值线', '双日对比', '前日发帖曝光排行',
  '指标待同步', '当天明细', '这一天还没有记录', '装配预览', '确认装配', '导入并预览',
  '装配后将用于下一次创作，不会改动已保存的草稿。']) {
  assert.strictEqual(i18n.split('"' + k + '":').length - 1, 2, '三语键 ' + k);
}
console.log('gapfill30 ok');
