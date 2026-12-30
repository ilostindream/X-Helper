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
assert(css.includes('max-width:148px')&&css.includes('overflow-wrap:anywhere'));
// 建议选题行：浅色圆角行 + 去写稿浅蓝按钮（对齐参考图）
assert(css.includes('.xwb-topicrow{display:flex;align-items:center;justify-content:space-between;gap:8px;'),'topic row light single-line'); // 原版 .ins-topic-btn justify-content:space-between（第八轮 C 区）
assert(css.includes('.xwb-topic-go{flex:none;')&&css.includes('background:rgba(59,130,246,.12);color:var(--blue)'),'topic go light blue');assert(!css.includes('.xwb-topicrow .xwb-hitgo{background:#e8f5fd'),'xwb-hitgo 死样式已删（r9）');
// 爆款公式卡：bullet 前缀加粗 + 蓝点 + 浅蓝卡
assert(js.includes('function formulaBulletsHtml'),'formula bullets helper');
assert(css.includes('.xwb-formula-bullets li::before')&&css.includes('background:#f4f9fe'),'formula card ui');
// 时间线入口：头部右侧常驻单按钮（原版），模式切换文案
const contentJs=fs.readFileSync('src/content.js','utf8');
assert(contentJs.includes("L3('帮我写回复'")&&contentJs.includes("L3('参考本文创作'")&&contentJs.includes('xam-feed-write-btn'),'timeline entry btn');
// 对标详情头部：标题/刷新删除图标/用TA风格写/近30天已存更新时间
const wbJs=fs.readFileSync('src/workbench.js','utf8');
assert(wbJs.includes('xwb-bmhead-write')&&wbJs.includes("'近30天已存 ' + b.posts")&&wbJs.includes('xwb-bmstylehint'),'bench detail header');
console.log('hit list align ok');
