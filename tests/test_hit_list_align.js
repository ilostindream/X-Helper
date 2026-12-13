const fs=require('fs');const assert=require('assert');
const core=require('../src/workbench-core.js');
const now=Date.now();
const items=[
 {id:'1',authorHandle:'me',text:'a',views:1000,likes:10,bookmarks:5,createdAt:now-864e5,kind:'post'},
 {id:'2',authorHandle:'me',text:'b',views:500,likes:5,createdAt:now-864e5,kind:'reply'},
 {id:'3',authorHandle:'other',text:'c',views:9999,createdAt:now-864e5,kind:'reply'}];
const r=core.buildHitPosts(items,'me',now,{days:7});
assert.strictEqual(Math.round(r.replyShare*100),33,'reply share');
const js=fs.readFileSync('src/workbench.js','utf8'),css=fs.readFileSync('src/workbench.css','utf8');
assert(js.includes('xwb-hitbar')&&js.includes('xwb-hitreply')&&js.includes("t('藏')"));
assert(css.includes('.xwb-hitrank.r1')&&css.includes('.xwb-hitbar i.top'));
assert(css.includes('max-width:min(230px')&&css.includes('overflow-wrap:anywhere'));
// 建议选题行：浅色圆角行 + 去写稿浅蓝按钮（对齐参考图）
assert(css.includes('.xwb-topicrow{display:flex;align-items:center;gap:8px;padding:8px 10px;margin:6px 0;border-radius:10px;background:#fff}'),'topic row light');
assert(css.includes('.xwb-topicrow .xwb-hitgo{background:#e8f5fd;color:#1d9bf0'),'topic go light blue');
// 爆款公式卡：bullet 前缀加粗 + 蓝点 + 浅蓝卡
assert(js.includes('function formulaBulletsHtml'),'formula bullets helper');
assert(css.includes('.xwb-formula-bullets li::before')&&css.includes('background:#f4f9fe'),'formula card ui');
// 时间线入口：悬停双胶囊 帮我评价/帮我写稿
const contentJs=fs.readFileSync('src/content.js','utf8');
assert(contentJs.includes("t('帮我评价')")&&contentJs.includes("t('帮我写稿')")&&contentJs.includes('xam-sprite-entry'),'timeline entry pills');
// 对标详情头部：标题/刷新删除图标/用TA风格写/近30天已存更新时间
const wbJs=fs.readFileSync('src/workbench.js','utf8');
assert(wbJs.includes('xwb-bmhead-write')&&wbJs.includes("t('近30天已存')")&&wbJs.includes('xwb-bmstylehint'),'bench detail header');
console.log('hit list align ok');
