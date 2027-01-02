/* 商店版模块移植 A 批回归：reply-flight 批量回复飞行动画 + metric-alerts 指标提醒
 * 原版出处：xh-store 0.1.22 src/content/reply-flight.js / metric-alerts.js /
 * view.js renderPeekSpirit+renderReplyFlight / styles.js rg-flight+metric-notice。 */
'use strict';
const fs = require('fs');
const assert = require('assert');
let n = 0; const ok = (c, m) => { assert(c, m); n++; };

const RF = require('../src/reply-flight.js');
const Core = require('../src/ai-sprite-core.js');
const C = require('../src/workbench-core.js');
const rr = fs.readFileSync('src/reply-review.js', 'utf8');
const rcss = fs.readFileSync('src/reply-review.css', 'utf8');
const wb = fs.readFileSync('src/workbench.js', 'utf8');
const wcss = fs.readFileSync('src/workbench.css', 'utf8');
const manifest = JSON.parse(fs.readFileSync('manifest.json', 'utf8'));

// --- reply-flight 纯逻辑（原版数值） ---
const card = (l, t, w = 200, h = 300) => ({ offsetLeft: l, offsetTop: t, offsetWidth: w, offsetHeight: h });
const route = RF.revealRoute([card(0, 0), card(210, 0), card(420, 0), card(0, 310), card(210, 310)]);
ok(route.length === 5 && route[0].at === 240 && route[1].at === 395, 'reveal launch 240 step 155');
ok(route[3].direction === -1 && route[3].x > route[4].x, 'second row reversed snake');
const many = RF.revealRoute(Array.from({ length: 40 }, (_, i) => card((i % 5) * 210, Math.floor(i / 5) * 310)));
ok(many[many.length - 1].at <= 1800, 'reveal route capped 1800');
const head = { offsetLeft: 10, offsetTop: 10, offsetWidth: 30, offsetHeight: 30 };
const fr = RF.revealFrames(route, head);
ok(fr.duration === route[route.length - 1].at + 210, 'reveal duration last+210');
ok(fr.poses.some(p => p.transform.includes('-66.666')), 'pose sheet front cell');
ok(fr.trail.length === fr.frames.length, 'stardust trail same curve');

// followBatch: sending -> (landing) sent -> waiting next / done / stop gates
const shown = [];
const q = [{ id: 1, sendStatus: 'sending' }, { id: 2, sendStatus: '' }];
const run = RF.followBatch(q, (item, phase) => shown.push([item && item.id, phase]));
const st = { modalOpen: true, stopRequested: false, loading: false, sending: true, finished: false, pendingCount: 2, noticeKind: '' };
run.sync(st);
ok(shown.length === 1 && shown[0][1] === 'sending', 'followBatch paints sending');
run.sync(Object.assign({}, st, { stopRequested: true }));
ok(shown[shown.length - 1][1] === 'hide', 'followBatch stop hides');
const shown2 = [];
const run2 = RF.followBatch([{ id: 1, sendStatus: '' }], (i, p) => shown2.push(p));
run2.sync({ modalOpen: false, sending: false, finished: false, pendingCount: 0 });
ok(shown2[0] === 'hide', 'followBatch modal closed hides');

// --- 资产内嵌 ---
ok(Core.REPLY_POSES_DATA.startsWith('data:image/webp;base64,'), 'reply-poses data URI');
ok(Buffer.from(Core.REPLY_POSES_DATA.split(',')[1], 'base64').length === 32094, 'reply-poses original bytes');
ok(Core.REPLY_HEADSET_DATA.startsWith('data:image/webp;base64,') && Core.REPLY_HEADSET_DATA.length < 12000, 'headset cell cropped inline');

// --- reply-review 接线 ---
const jsList = manifest.content_scripts[1].js;
ok(jsList.includes('src/reply-flight.js') && !jsList.includes('src/reply-review.js'), 'reply-flight 保留注入，reply-review 改 WAR 懒加载'); ok(manifest.web_accessible_resources.some(w=>(w.resources||[]).includes('src/reply-review.js')), 'reply-review 进 WAR');
ok(rr.includes('rf.reveal(host') && rr.includes('rf.mount(host, queue'), 'reveal+mount wired');
ok(rr.includes('startFlight(queue)') && !rr.includes('startFlight([item])'), 'batch flight（sendSingle 死代码已删 r9）');
ok(rr.includes('rg-flight-actor" aria-hidden="true" hidden'), 'actor hidden until first paint');
ok(rr.includes('rg-flight-shout') && rr.includes('终于完成了！'), 'done shout');
ok(rr.includes('rg-next') && rr.includes('准备回复…') && rr.includes('is-batching'), 'waiting label + batching class');
ok(!rr.includes('rg-plane') && !rr.includes('justSentIds'), 'paper plane superseded');
ok(rcss.includes('.rg-flight[data-phase="done"] .rg-flight-shout') && rcss.includes('rg-pant .52s'), 'done pant/shout css');
ok(rcss.includes('is-revealing') && rcss.includes('--rg-direction') && rcss.includes('rg-shimmer .41s'), 'reveal shimmer css');
ok(rcss.includes('.rg-backdrop:has(.rg-flight) .rg-head-mascot .ws-frame{visibility:hidden}'), 'head hides during flight');

// --- metric-alerts ---
const day = 86400000;
const t0 = new Date(2026, 11, 15, 10).getTime();
const a = C.metricSnapshot({ account: 'W', at: t0, due: 'p', estimate: 10, from: 'f', total: 100, verified: 50, share: 0.5, date: 'd', source: 's', today: 900, week: 100, weekEnd: 'a', prior: 90, rate: 11 });
const b = C.metricSnapshot({ account: 'w', at: t0 + day, due: 'p', estimate: 12, from: 'f', total: 130, verified: 60, share: 0.46, date: 'd', source: 's', today: 1100, week: 120, weekEnd: 'b', prior: 100, rate: 20 });
const ev = C.metricCompare(a, b);
ok(ev.length >= 5 && ev.every(e => e.yesterday === true), 'yesterday flag from snapshot day diff');
ok(ev.find(e => e.kind === 'today').milestone === 1000, 'today milestone step');
ok(ev.find(e => e.kind === 'week').rate === 20, 'week rolling rate event');
const same = C.metricCompare(a, C.metricSnapshot({ account: 'w', at: t0 + 3600000, due: 'p', estimate: 11 }));
ok(same.length === 1 && same[0].yesterday === false, 'same day not yesterday');

// peek spirit original props
for (const kind of ['estimate', 'period', 'share', 'today', 'week', 'patrol', 'hot']) {
  ok(Core.renderPeekSpirit(kind, false).includes('peek-prop'), 'peek prop ' + kind);
}
ok(Core.renderPeekSpirit('today', true).includes('#123973'), 'down today uses week glasses prop');
ok(Core.renderPeekSpirit('earned', false).includes('#ffa808'), 'earned uses estimate coin');
ok(!Core.renderPeekSpirit('period', true).includes('peek-spark'), 'decrease no spark');

// workbench wiring
ok(wb.includes('Sprite.renderPeekSpirit(a.kind, a.down)') && !wb.includes('metricProp'), 'peek spirit replaces self-drawn prop');
ok(wb.includes('metricEnabled()') && wb.includes("settings.aiSpritePeekFreq !== 'low'"), 'enabled gate');
ok(wb.includes("el.dataset.edge = edge") && wb.includes("'detached'"), 'edge/detached side');
ok(wb.includes('本期已赚') && wb.includes('比昨天'), 'describe original wording');
ok(wcss.includes('peek-rise .45s') && wcss.includes('peek-breathe 4.6s') && wcss.includes('metric-glow .95s'), 'peek motion own durations');
ok(wcss.includes('.xwb-metric-notice .peek-spirit{') && wcss.includes('width:76px'), 'peek spirit 76px');

console.log('reply-flight+metric-alerts ' + n + '/' + n + ' passed');
