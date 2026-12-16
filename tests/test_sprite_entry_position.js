const fs = require('fs');
const assert = require('assert');
// 回归（对齐原版 v0.1.21）：信息流创作入口是头部右侧行内常驻单按钮，
// 插在 … 按钮组之前（margin-left:auto），不是悬停绝对定位双胶囊、
// 也不是详情页双钮。模式：回复→帮我评价 / 带引用→帮我写引用贴 /
// 普通→基于本文创作，普通模式悬停出「帮我写引用贴」菜单。
// 空间不足只显图标，防长用户名被挤成省略号。
const js = fs.readFileSync('src/content.js', 'utf8');
assert(js.includes('function feedHeaderTarget(art)'), 'header target finder');
assert(js.includes('function feedWriteBtn(art, id)'), 'feed write btn');
assert(js.includes("btn.className = 'xam-sprite-entry xam-feed-write-btn'"), 'single resident button');
assert(js.includes('margin-left:auto;margin-right:6px'), 'right-aligned in header row');
assert(js.includes('target.insertParent.insertBefore(btn, target.insertBefore'), 'inserted before caret group');
assert(!js.includes('xam-detail-actions'), 'no detail-page dual buttons');
assert(!js.includes("mkPill(t('帮我写稿')"), 'no hover dual pills');
for (const k of ["t('帮我评价')", "t('帮我写引用贴')", "t('基于本文创作')"])
  assert(js.includes(k), 'mode label ' + k);
assert(!js.includes('showFeedQuoteMenu'), 'v1.9.260 no hover quote menu');
assert(js.includes('xam-compact') && js.includes('fitFeedButton'), 'compact icon-only when tight');
// 流速徽章在创作按钮左侧
assert(js.includes("feedBtn.parentElement.insertBefore(el, feedBtn)"), 'velocity badge left of write btn');
// 入口不依赖浏览量数据（heatMarker 之外独立调用）
assert(js.includes('feedWriteBtn(art, tid);'), 'called from scan independently');
console.log('sprite entry position ok');
