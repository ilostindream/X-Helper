/* 第十轮 A区：选题 tile hover 预览（商店版 gallery.js:86-181）+
 * share 数据卡版式（share.js draw 数据分支 2245-2456）。
 * 比例条去灰（.xwb-rbar-track 透明）保留，不回灰。 */
const fs = require('fs'), path = require('path'), assert = require('assert');
const R = path.join(__dirname, '..');
const wb = fs.readFileSync(path.join(R, 'src/workbench.js'), 'utf8');
const css = fs.readFileSync(path.join(R, 'src/workbench.css'), 'utf8');
const sp = fs.readFileSync(path.join(R, 'src/share-poster.js'), 'utf8');
const has = (s, k) => assert.ok(s.includes(k), k);
// 选题 tile hover：200ms、原版非 choices 居中分支、计数、滚动隐藏
has(wb, "closest('.xwb-rowmedia, .xwb-topic-gallery-item, .cp-candidate .cp-gallery-item')"); // 第十一轮 A：cp-choices 候选 tile 同走 hover 预览
has(wb, "height = Math.min(640, window.innerHeight - 24)");
has(wb, "r.top + (r.height - height) / 2");
has(wb, "alignItems = 'center'");
has(wb, "(tiles.indexOf(tile) + 1) + ' / ' + tiles.length");
has(wb, "document.addEventListener('scroll', hideGalleryHover, { capture: true, passive: true })"); // r54a passive
has(wb, '}, 200);');
// hover CSS 照 styles.js:3386-3397
has(css, '.xwb-hover-preview span{position:absolute;left:50%;transform:translateX(-50%);bottom:12px;background:#101419db');
has(css, 'box-shadow:0 10px 36px #0004');
// 比例条去灰保留
has(css, '.xwb-rbar-track{position:relative;height:18px;background:transparent');
// share 数据卡：posterMetrics 动态高 + drawHeader + 主卡 230/690 + 爆款卡
has(sp, 'const pm = posterMetrics(data);');
has(sp, 'c.width = pm.width; c.height = pm.height;');
has(sp, 'const cx = 60, cy = 230, cw = W - 120, ch = 690;');
has(sp, 'shadowCard(g, cx, ty, cw, th, 36);');
has(sp, "const rankCols = ['#f5b301', '#8fa0b2', '#d4824a'];");
has(sp, 'drawExposureFooter(g, qy, qs, lang, logo);');
has(sp, 'posterMetrics(isExposure ? exposureData : statsData)'); // 0.1.36 高光 statsData
assert.ok(!sp.includes('cy = 196'), '旧主卡位置已去');
assert.ok(!sp.includes('function drawStats('), '旧 drawStats 已去');
// sharePosterData 供 topPosts≤3
has(wb, 'topPosts: topPosts.filter((x) => x.text)');
console.log('round10 A ok');
