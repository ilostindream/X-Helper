const fs = require('fs');
const assert = require('assert');
// 回归：时间线「帮我评价/帮我写稿」双胶囊曾以 inline-flex 进头部 flex 流，
// opacity:0 仍占宽不可压缩，把用户名挤成「S...」。现必须绝对定位在
// 右上角「…」(data-testid=caret) 下方，挂 article，不占布局宽度。
const js = fs.readFileSync('src/content.js', 'utf8');
const i = js.indexOf("wrap.className = 'xam-sprite-entry'");
assert(i > 0, 'sprite entry exists');
const seg = js.slice(i, i + 2600);
assert(seg.includes('position:absolute'), 'entry is absolutely positioned');
assert(!seg.includes('flex:0 0 auto'), 'entry must not be an incompressible flex item');
assert(!seg.includes('margin-left:6px;flex'), 'entry must not sit in header flow');
assert(seg.includes("art.querySelector('[data-testid=\"caret\"]')"), 'placed relative to caret (...) button');
assert(seg.includes('cr.bottom - ar.top'), 'placed below the caret button');
assert(seg.includes('art.appendChild(wrap)'), 'mounted on article, not header row');
assert(!seg.includes('el.parentElement.appendChild(wrap)'), 'not appended to header row');
assert(seg.includes("t('帮我评价')") && seg.includes("t('帮我写稿')"), 'both pills kept (i18n keys)');
console.log('sprite entry position ok');
