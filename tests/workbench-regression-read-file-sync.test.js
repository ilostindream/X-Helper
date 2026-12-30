const fs=require('fs');const assert=require('assert');
const C=require('../src/workbench-core.js');
const wb=fs.readFileSync('src/workbench.js','utf8'),css=fs.readFileSync('src/workbench.css','utf8'),i18n=require('./helpers/i18n.js').virtualSource();
// radarWhy 四类
assert.strictEqual(C.radarWhy({text:'中国话题',isHighMatch:true,matchedTerms:['中国']},{topicTerms:['中国']}).kind,'topic');
assert.strictEqual(C.radarWhy({isHighMatch:true,matchedTerms:['中国']},{}).kind,'learn');
assert.strictEqual(C.radarWhy({views:5000},{myAvgViews:1000}).kind,'result');
assert.strictEqual(C.radarWhy({views:600},{myAvgViews:1000}).kind,'hot');
assert.strictEqual(C.radarWhy(null,null).kind,'hot');
assert.ok(C.ACCOUNT_SCOPED_KEYS.includes('xam_trend_v1'),'trend key account scoped');
// 三筛选（全部/高匹配/高流速，对齐 上游） + 状态行 + 15 cap + fast阈值2000
const hot=wb.slice(wb.indexOf('function hotNoticeText'),wb.indexOf('function thumbUrl'));
assert(hot.includes("['match'")&&hot.includes("['fast'")&&!hot.includes("['all', ic('hot')"),'two filters 为你推荐/高流速');
assert(hot.includes('x.velocity >= 2000'),'fast threshold 2000');
assert(hot.includes('items.slice(0, 15)'),'cap 15');
assert(hot.includes('xwb-hot-status')&&hot.includes('xwb-pill-f'),'status+pills');
assert(hot.includes('radarWhy')&&hot.includes('xwb-reason'),'reason badge');
assert(hot.includes('xwb-radar-rank'),'fast rank');
assert(hot.includes('hot-quote')&&hot.includes('topic-toggle')&&hot.includes('bench-add-h'),'footer actions');
// 趋势卡
const trend=wb.slice(wb.indexOf('function trendSourceRowHtml'),wb.indexOf('function hotNoticeText'));
assert(trend.includes('xwb-reading-toggle')&&trend.includes('aria-expanded'),'trend toggle');
assert(trend.includes('xwb-reading-src')&&trend.includes('xwb-ins-refresh'),'trend sources+refresh');
assert(wb.includes('scheduleTrendCheck')&&wb.includes('2 * 3600000'),'trend auto+2h cache');
assert(wb.includes('trendRetryAt = Date.now() + 30 * 60000'),'trend fail cooldown');
// CSS 像素值
for(const frag of ['.xwb-trend-card{position:relative;margin:1px 0 9px;padding:8px 10px','border-radius:10px;background:rgba(59,130,246,.12)',
'.xwb-pill-f{flex:none;display:inline-flex;align-items:center;gap:4px;height:24px',
'.xwb-reason.learn{color:#7342bd','.xwb-pick .xwb-rowmedia{width:88px;height:64px',
'.xwb-hotbar{position:sticky']) assert(css.includes(frag),frag);
// 三语
for(const k of ['近期兴趣','主题相符','同类高曝光','热点探索','写引用贴','取消对标','已加入','正在刷新热点…','AI 趋势解读'])
  assert((i18n.split('"'+k+'":').length-1)>=2,'i18n '+k);
console.log('gapfill26 ok');
