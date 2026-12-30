/* 第十轮 A区：选题 tile hover 预览（商店版 gallery.js:86-181）+
 * share 数据卡版式（share.js draw 数据分支 2245-2456）。
 * 比例条去灰（.xwb-rbar-track 透明）保留，不回灰。 */
const fs = require('fs'), path = require('path'), assert = require('assert');
const R = path.join(__dirname, '..');
const wb = fs.readFileSync(path.join(R, 'src/workbench.js'), 'utf8');
const css = fs.readFileSync(path.join(R, 'src/workbench.css'), 'utf8');
const has = (s, k) => assert.ok(s.includes(k), k);
// 选题 tile hover：200ms、原版非 choices 居中分支、计数、滚动隐藏
has(wb, "closest(GALLERY_TILE_SEL)"); has(wb, "'.xwb-rowmedia, .xwb-topic-gallery-item, .cp-candidate .cp-gallery-item'"); // 第十一轮 A：cp-choices 候选 tile 同走 hover 预览
has(wb, "height = Math.min(640, window.innerHeight - 24)");
has(wb, "r.top + (r.height - height) / 2");
has(wb, "alignItems = 'center'");
has(wb, "(tiles.indexOf(tile) + 1) + ' / ' + tiles.length");
has(wb, "document.addEventListener('scroll', hideGalleryHover, { capture: true, passive: true })"); // r54a passive
has(wb, '}, 200);');
// hover CSS 照 styles.js:3386-3397
has(css, '.xwb-hover-preview span{position:absolute;left:50%;transform:translateX(-50%);bottom:11px;background:#111922db');
has(css, 'box-shadow:0 9px 34px #0004');
// 比例条去灰保留
has(css, '.xwb-rbar-track{position:relative;height:18px;background:transparent');
// share 数据卡：posterMetrics 动态高 + drawHeader + 主卡 230/690 + 爆款卡