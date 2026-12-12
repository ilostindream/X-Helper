/* v1.9.155：本地海报纯逻辑——1080×1350 竖版模型/逐日序列/Top3/绘图坐标。
 * 硬边界：无二维码、无发布、无发帖框写入、无网络/DOM。 */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const P = require('../src/poster-core.js');
const ROOT = path.join(__dirname, '..');
let n = 0; const ok = (c, m) => { assert(c, m); n++; };
const eq = (a, b, m) => { assert.strictEqual(a, b, m + ' (got ' + a + ', want ' + b + ')'); n++; };

for (const f of ['fmt', 'dailySeries', 'topThree', 'buildModel', 'chartGeometry'])
  eq(typeof P[f], 'function', 'export ' + f);
eq(P.W, 1080, 'width 1080'); eq(P.H, 1350, 'height 1350');
const sandbox = { window: {} };
vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'src/poster-core.js'), 'utf8'), sandbox);
eq(typeof sandbox.window.XAM.PosterCore.buildModel, 'function', 'browser UMD export');

// fmt
eq(P.fmt(1234), '1234', 'fmt small'); eq(P.fmt(56789), '5.7万', 'fmt 万');
eq(P.fmt(120000000), '1.2亿', 'fmt 亿'); eq(P.fmt(-5), '0', 'fmt negative 0');

// dailySeries
const now = Date.UTC(2026, 11, 12);
const daily = {}; daily['2026-12-12'] = { impV: 5000 }; daily['2026-12-11'] = { impV: 3000 };
const series = P.dailySeries(daily, 3, now);
eq(series.length, 3, '3 days');
eq(series[2].date, '2026-12-12', 'last day is today');
eq(series[2].value, 5000, 'today impV');
eq(series[0].value, 0, 'missing day = 0, not guessed');
eq(P.dailySeries(null, 14, now).length, 14, 'null daily -> 14 zero days');

// topThree
const posts = [{ text: 'A', views: 100 }, { text: 'B', views: 500 }, { text: 'C', views: 300 }, { text: 'D', views: 50 }];
const top = P.topThree(posts);
eq(top.length, 3, 'top 3'); eq(top[0].text, 'B', 'highest first'); eq(top[1].text, 'C', 'second'); eq(top[2].text, 'A', 'third');
eq(P.topThree(null).length, 0, 'null safe');
eq(P.topThree([{ text: '', views: 10 }])[0].text, '（无文字）', 'empty text fallback');

// buildModel
const model = P.buildModel({ verifiedFollowers: 612, verifiedImpressions90d: 500000, rpm: 1.5, daily, posts, mood: '稳步前进', theme: 'dark', nowMs: now });
eq(model.width, 1080, 'model width'); eq(model.height, 1350, 'model height');
eq(model.theme.bg, '#16181c', 'dark theme');
eq(model.stats.length, 3, '3 stats');
eq(model.stats[0].value, '612 / 500', 'followers stat');
eq(model.stats[2].value, '$1.500', 'rpm stat');
eq(model.top.length, 3, 'model top3');
eq(model.mood, '稳步前进', 'mood');
ok(model.footer.includes('本机'), 'footer local-only');
const m2 = P.buildModel({ rpm: null, theme: 'light' });
eq(m2.stats[2].value, '—', 'no rpm -> dash, not guessed');
eq(m2.theme.bg, '#f6f7f9', 'light theme');

// chartGeometry
const geo = P.chartGeometry(model, 72, 300, 900, 200);
eq(geo.points.length, model.series.length, 'geometry point per series');
eq(geo.max, 5000, 'geometry max from series');
ok(geo.points.every(p => p.y >= 300 && p.y <= 500), 'points within chart box');
ok(geo.gap >= 2, 'gap min 2');
eq(P.chartGeometry(null, 0, 0, 100, 100).points.length, 0, 'null model safe');

// 硬边界：核心不得含二维码/发布/发帖框/网络/DOM 写入动作
const core = fs.readFileSync(path.join(ROOT, 'src/poster-core.js'), 'utf8');
ok(!/qrcode|qr_|toDataURL|CreateTweet|fetch\(|chrome\.|document\.|\.click\(|execCommand|compose/i.test(core), 'core no QR/publish/network/DOM');

console.log('test_v1_9_155_poster: ' + n + ' pass');
