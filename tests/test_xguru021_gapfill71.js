const fs = require('fs'); const assert = require('assert');
const content = fs.readFileSync('src/content.js', 'utf8');
const optHtml = fs.readFileSync('src/options.html', 'utf8');
const i18n = require('./helpers/i18n.js').virtualSource();
let n = 0; const ok = (c, m) => { assert(c, m); n++; };
// 0.1.24 第三批：浏览量补全改原版 findFeedViewsMount（like 槽后、原生入口不挂）
const seg = content.slice(content.indexOf('function findFeedViewsMount'), content.indexOf('function bookmarkCountMark'));
ok(seg.includes('hasNativeFeedViews(card, null)'), 'native views entry not duplicated');
ok(seg.includes('likeBtn || quoteBtn || replyBtn'), 'anchor like>quote>reply');
ok(seg.includes('mount.bar.insertBefore(slot, mount.insertBefore'), 'slot after anchor slot');
ok(seg.includes("data-xam-feed-views"), 'own slot marked');
ok(seg.includes('isInsideQuotedCard'), 'quoted card excluded');
// 设置说明三语同步新文案（原版 feedViewsCount 开关）
ok(optHtml.includes('推文浏览量'), 'options zh feed views');
ok(i18n.includes('Tweet view count'), 'options en feed views (0.1.26 view.js renderSettings)');
ok(i18n.includes('投稿の表示回数'), 'options ja feed views');
console.log('gapfill71 ' + n + '/' + n);
