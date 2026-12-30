'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
global.window = global;
require(path.join(root, 'src/text-core.js'));
require(path.join(root, 'src/workbench-core.js'));
const C = global.XAM.WorkbenchCore;
let n = 0; const ok = (c, m) => { assert(c, m); n++; };

// 数据提醒：截图口径 今日曝光 1246→1271 多了25
const a = C.metricSnapshot({ account: 'Wang', date: '2026-12-15', source: 'live', today: 1246 });
const b = C.metricSnapshot({ account: 'wang', date: '2026-12-15', source: 'live', today: 1271 });
let ev = C.metricCompare(a, b);
ok(ev.length === 1 && ev[0].kind === 'today' && ev[0].after - ev[0].before === 25 && !ev[0].milestone, 'today delta 25');
// 里程碑
ev = C.metricCompare(C.metricSnapshot({ account: 'w', date: 'd', source: 's', today: 990 }),
  C.metricSnapshot({ account: 'w', date: 'd', source: 's', today: 1271 }));
ok(ev[0].milestone === 1000, 'milestone 1000');
// 跨日/跨账号不触发 today
ok(C.metricCompare(a, C.metricSnapshot({ account: 'wang', date: '2026-12-16', source: 'live', today: 10 })).length === 0, 'cross day silent');
ok(C.metricCompare(a, C.metricSnapshot({ account: 'other', date: '2026-12-15', source: 'live', today: 2000 })).length === 0, 'cross account silent');
// liveOnly 去重：本期总与今日同增量只报 today
ev = C.metricCompare(
  C.metricSnapshot({ account: 'w', from: 'f', total: 1000, verified: 100, extra: 0, date: 'd', source: 's', today: 100 }),
  C.metricSnapshot({ account: 'w', from: 'f', total: 1025, verified: 100, extra: 25, date: 'd', source: 's', today: 125 }));
ok(ev.length === 1 && ev[0].kind === 'today', 'liveOnly dedupe');
// share/estimate/week
ev = C.metricCompare(
  C.metricSnapshot({ account: 'w', from: 'f', share: 0.11, due: 'p', estimate: 15, week: 100, weekEnd: 'a', prior: 200, rate: -49 }),
  C.metricSnapshot({ account: 'w', from: 'f', share: 0.13, due: 'p', estimate: 17, week: 102, weekEnd: 'b', prior: 200, rate: -49 }));
ok(ev.map((e) => e.kind).join(',') === 'estimate,share,week', 'kinds ' + ev.map((e) => e.kind));
ok(ev[1].before === 11 && ev[1].after === 13, 'share pct points');
ok(ev[2].before === 200 && ev[2].down === true, 'week prior compare');
// placement 钳制
let pos = C.metricPlacement({ left: 1000, right: 1340 }, 300, 258, 90, 1400, 900);
ok(pos.side === 'left' && pos.left === 730 && pos.top >= 55, 'place left');
pos = C.metricPlacement({ left: 10, right: 350 }, 300, 258, 90, 1400, 900);
ok(pos.side === 'right' && pos.left === 362, 'place right');
pos = C.metricPlacement({ left: 100, right: 440 }, 300, 258, 90, 500, 900);
ok(pos.side === 'inside' && pos.left >= 8 && pos.left + 258 <= 492, 'place inside clamp');

// CSS 泄漏守卫
for (const f of ['src/workbench.css', 'src/reply-review.css', 'src/ai-sprite-front.css']) {
  const css = read(f);
  ok(!/@media \(pointer:coarse\)\{button/.test(css), f + ' coarse scoped');
  ok(!css.includes('[class*="as-"]'), f + ' no substring reduced-motion');
}
ok(!/^:focus-visible/m.test(read('src/ai-sprite-front.css')), 'focus scoped');
ok(read('src/ai-sprite-front.css').includes('--mute:#536471') && read('src/ai-sprite-front.css').includes('--mute:#8b98a5'), 'mute var defined light/dark (round12 cp-media 用)');
ok(!read('src/options.css').includes('var(--tx1)'), 'tx1 gone');
ok(read('src/options.css').includes('@media (prefers-color-scheme: dark){:root{color-scheme:dark;--bg:'), 'options dark root');
const man = JSON.parse(read('manifest.json'));
ok(man.minimum_chrome_version === '112' && man.minimum_edge_version === '112', 'nesting min version');
// 层级/滚动/拖拽接线
const wb = read('src/workbench.js'), wcss = read('src/workbench.css');
ok(wb.includes("document.body.appendChild(patrolPortal)") && wb.includes("document.body.appendChild(analysisPortal)"), 'portals out of root');
ok(wcss.includes('.xwb-patrol-portal,.xwb-analysis-portal{z-index:2147483200}'), 'modal layer');
ok(wb.includes("lockScroll('patrol')") && wb.includes("unlockScroll('patrol')") && wb.includes("lockScroll('gallery')"), 'scroll locks');
ok(wb.includes('__xamWbResizeBound') && wb.includes('e.pointerId !== dragId'), 'drag resize+pointerId');
const art = read('src/article-import.js');
ok(art.includes('pointercancel') && art.includes('touch-action:none') && art.includes('__xamArtResizeBound'), 'article drag guards');
ok(read('src/reply-review.js').includes('unlockScroll()'), 'review scroll lock');
ok(wb.includes('xwb-metric-notice') && wb.includes('renderPeekSpirit') && wb.includes('45000') && wb.includes('5000'), 'metric bubble wired（原版 peek 精灵）');
ok(!wb.includes('metricAlertList'), 'old alert bar removed');
console.log('gapfill17 ' + n + '/' + n + ' passed');
