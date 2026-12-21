/* gapfill14：esc/计数/mergeAuthors 统一口径（text-core）+ 巡检探头信封图标
 * 守卫：各文件 esc 委托 text-core 且回退同口径；计数 ja 万/億、进位边界；
 * mergeAuthors content/background 同语义（去重+字符串过滤）；探头自绘信封绿勾。 */
'use strict';
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8').replace(/\r\n/g, '\n');
let pass = 0;
const ok = (c, n) => { assert.ok(c, n); pass++; };

const T = require(path.join(ROOT, 'src/text-core.js'));
// esc 五字符 + null 安全
assert.strictEqual(T.esc(`<&"'>`), '&lt;&amp;&quot;&#39;&gt;'); pass++;
assert.strictEqual(T.esc(null), ''); assert.strictEqual(T.esc(undefined), ''); pass += 2;
// count 口径
assert.strictEqual(T.count(342000, 'zh'), '34.2万');
assert.strictEqual(T.count(12300, 'en'), '12.3K');
assert.strictEqual(T.count(150000000, 'ja'), '1.5億');
assert.strictEqual(T.count(15000, 'ja'), '1.5万');
assert.strictEqual(T.count(999950, 'zh'), '99.9万');
assert.strictEqual(T.count(99995000, 'zh'), '9999.5万');
assert.strictEqual(T.count(-12345, 'zh'), '-1.2万');
assert.strictEqual(T.count(392788, 'en', { trim: true, upperK: true }), '392.7K');
assert.strictEqual(T.count(15000, 'en', { precise: true, upperK: true }), '15K');
assert.strictEqual(T.count(123456, 'zh', { precise: true }), '12.3万');
pass += 10;
// velocity
assert.strictEqual(T.velocity(930100), '930k/h');
assert.strictEqual(T.velocity(1000, { suffix: false }), '1k');
pass += 2;
// mergeAuthors：去重、非字符串过滤、rel 逐字段、fc 不被 -1 覆盖
const merged = T.mergeAuthors(
  { a: { name: 'A', fc: 10, rel: { f: true, fb: null }, post: ['1', '1', 2], reply: [], rt: [] } },
  { a: { fc: -1, rel: { f: null, fb: false }, post: ['1', '3'] }, b: { post: ['9'] } });
assert.deepStrictEqual(merged.a.post, ['1', '3']);
assert.deepStrictEqual(merged.a.rel, { f: true, fb: false });
assert.strictEqual(merged.a.fc, 10);
assert.deepStrictEqual(merged.b.post, ['9']);
pass += 4;

// 各文件委托 text-core（运行时单一口径）
for (const f of ['src/workbench.js', 'src/reply-review.js', 'src/follower-lens.js',
  'src/tooltip-core.js', 'src/mutual-core.js', 'src/options.js', 'src/content.js',
  'src/ai-sprite-front.js', 'src/post-export.js', 'src/article-import.js']) {
  ok(read(f).includes('XAM.Text'), f + ' esc 委托 text-core');
}
for (const f of ['src/background.js', 'src/content.js']) {
  ok(read(f).includes('T.mergeAuthors(base, add)'), f + ' mergeAuthors 委托');
}
ok(read('src/workbench-core.js').includes('T.count(v, lang)'), 'workbench count 委托');
ok(read('src/follower-lens-parse.js').includes('precise: true'), 'follower fmt 委托');
ok(read('src/x-rank-parse.js').includes('trim: true, upperK: true'), 'x-rank formatCount 委托');
// 加载顺序：text-core 在各上下文最先
const manifest = JSON.parse(read('manifest.json'));
const groups = manifest.content_scripts.map((cs) => cs.js || []);
ok(groups.some((js) => js[0] === 'src/store/loading-dance/page.js' && js[1] === 'src/text-core.js' && js.includes('src/tooltip-core.js')), '隔离世界 loading-dance 首载、text-core 紧随（0.1.30）');
ok(groups.some((js) => js[0] === 'src/x-rank-parse.js' && js.includes('src/x-rank.js')), 'x-rank 组只剩新文件（round11 去重，依赖 cs1）');
ok(read('src/background.js').includes("importScripts('text-core.js'"), 'SW 加载 text-core');
ok(read('src/options.html').indexOf('<script src="text-core.js">') >= 0 && read('src/options.html').indexOf('<script src="text-core.js">') < read('src/options.html').indexOf('<script src="options.js">'), 'options text-core 先于 options.js');
ok(read('src/popup.html').indexOf('<script src="text-core.js">') >= 0 && read('src/popup.html').indexOf('<script src="text-core.js">') < read('src/popup.html').indexOf('<script src="popup.js">'), 'popup text-core 先于 popup.js');
// workbench-core 未接线导出分类标注 + pctOf 接线
ok(!read('src/workbench-core.js').includes('已弃用待删'), '弃用导出已删除');
ok(read('src/workbench.js').includes('pt.imp / todayTotal * 100'), '小时占比已接线（原版 comparisonTip）');
// 巡检探头：对齐原版 cp-mascot 云朵精灵（无信封绿勾）+ 原版铃铛图标
const rv = read('src/reply-review.js');
ok(rv.includes('peekSpriteHtml') && !rv.includes('xam-rv-peek-env'), '探头原版精灵无信封');
ok(rv.includes('cp-bell-ic'), '免打扰原版铃铛');
ok(rv.includes('muteIconHtml'), '免打扰图标函数');
ok(!read('src/reply-review.css').includes('.xam-rv-peek-env'), '无信封定位样式');

console.log('gapfill14: ' + pass + ' passed, 0 failed');
