'use strict';
/* 0.1.30 第十轮锁定：性能——脏集备忘/dock 观察窗对齐原版 8s/x-rank 固定窗口/
 * translate 守卫保留脏集/share-poster+article-import 挪 document_idle。 */
const fs = require('fs'), path = require('path'), assert = require('assert');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };
const mf = JSON.parse(read('manifest.json'));

ok(mf.version === '1.9.282', '未升版');
const start = mf.content_scripts.filter((c) => c.run_at === 'document_start');
const idle = mf.content_scripts.filter((c) => c.run_at === 'document_idle');
const startJs = start.flatMap((c) => c.js || []), idleJs = idle.flatMap((c) => c.js || []);
const startCss = start.flatMap((c) => c.css || []), idleCss = idle.flatMap((c) => c.css || []);
for (const f of ['src/article-import.js', 'src/qr-core.js', 'src/share-poster.js']) {
  ok(idleJs.includes(f) && !startJs.includes(f), f + ' 在 document_idle 不挡首屏');
}
ok(idleCss.includes('src/share-poster.css') && !startCss.includes('src/share-poster.css'), 'share-poster.css 在 document_idle');
/* benchmarks 必须留在 document_start：loadData 首读依赖 BenchmarksCore，idle 晚到丢 benchState */
for (const f of ['src/benchmarks-core.js', 'src/benchmarks-ui.js']) ok(startJs.includes(f), f + ' 留 document_start');
ok(mf.content_scripts.every((c) => c.all_frames === false), 'content_scripts 全 all_frames:false');
/* 移出 document_start 的字节量锁定（防回退） */
const moved = ['src/article-import.js', 'src/qr-core.js', 'src/share-poster.js', 'src/share-poster.css']
  .reduce((s, f) => s + fs.statSync(path.join(ROOT, f)).size, 0);
ok(moved > 300000, '移出首屏 >300KB（海报模板精简后），实际 ' + moved);

const settings = read('src/settings.js');
ok(settings.includes('dirtyMemo') && settings.includes('dirtyMemo.get(muts)') && settings.includes('dirtyMemo.set(muts, out)'),
  'dirtyArticles 以 muts 为键备忘，每批只算一次');

const wb = read('src/workbench.js');
ok(!wb.includes('Date.now() + 15000'), 'dock 观察窗不再 15s');
ok((wb.match(/Date\.now\(\) \+ 8000/g) || []).length === 3, 'dock 观察窗三处对齐原版 8s');

const xr = read('src/x-rank.js');
ok(xr.includes('if (scanTimer) return; // round10 固定窗口合并'), 'x-rank 固定窗口合并');
ok(xr.includes('if(!enabled||scanTimer)return;'), 'x-rank 总线订阅固定窗口合并');
ok(!xr.includes('clearTimeout(scanTimer); scanTimer = null;\n      scheduleScan(400)'), 'x-rank 不再每批 clear+set');

const tr = read('src/translate.js');
ok(tr.includes('scheduleScan(500, dirty || null)'), 'translate 滚动守卫保留脏集');

console.log('round10 perf: ' + n + ' pass, 0 fail');
