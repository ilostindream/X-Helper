const fs = require('fs'); const assert = require('assert');
const content = fs.readFileSync('src/content.js', 'utf8');
const optHtml = fs.readFileSync('src/options.html', 'utf8');
const i18n = fs.readFileSync('src/i18n-core.js', 'utf8');
let n = 0; const ok = (c, m) => { assert(c, m); n++; };
// 浏览量与解释帖子（Grok）图标左右互换：浏览量紧贴解释图标左侧
const seg = content.slice(content.indexOf('function viewsMark'), content.indexOf('function bookmarkCountMark'));
ok(seg.includes('/grok|explain|解释|説明|解説/i.test(label)'), 'explain icon matched by label/testid');
ok(seg.indexOf('grok|explain') < seg.indexOf('[data-testid="bookmark"]'), 'explain anchor preferred over bookmark');
ok(seg.includes('group.insertBefore(el, anchor)'), 'views inserted before anchor (left of explain)');
ok(seg.includes('el.nextElementSibling !== anchor'), 'repositions when currently right of explain');
ok(seg.includes("c.classList.contains('xam-views')"), 'own views element excluded from candidates');
ok(!seg.includes('insertBefore(anchor') && !seg.includes('appendChild(anchor'), 'explain icon itself never moved');
// 设置说明三语同步新位置
ok(optHtml.includes('解释帖子图标左侧显示浏览量'), 'options zh new position');
ok(i18n.includes('left of the Explain-post icon'), 'options en new position');
ok(i18n.includes('投稿解説アイコンの左に表示数'), 'options ja new position');
console.log('gapfill71 ' + n + '/' + n);
