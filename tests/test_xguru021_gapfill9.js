'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const C = require('../src/workbench-core.js');
let pass = 0;
const ok = (cond, msg) => { assert(cond, msg); pass++; };

// grapheme / truncate
ok(C.firstGrapheme('😀小明') === '😀', 'emoji first grapheme');
ok(C.firstGrapheme('👨‍👩‍👧家') === '👨‍👩‍👧', 'ZWJ family one grapheme');
ok(C.truncateText('abcdef', 3) === 'abc…', 'truncate ellipsis');
ok(C.truncateText('ab', 3) === 'ab', 'short no ellipsis');
ok(C.truncateText('😀😀😀😀', 2) === '😀😀…', 'emoji truncate intact');
// numeric
ok(C.money(-5.5) === '-$5.50', 'negative money');
ok(C.money(NaN) === '$0', 'NaN money');
ok(C.count(-12345) === '-1.2万', 'negative count');
ok(C.count(999950) === '100.0万', 'rounding carry to 万');
ok(C.count(99995000) === '1.00亿', 'rounding carry to 亿');
ok(C.count(Infinity) === '0', 'Infinity count');
ok(C.velocityText(-10) === '0/h', 'negative velocity clamp');
ok(C.pctOf(1, 0) === null, 'pct zero denom');
ok(C.pctOf(1, 4) === '25.0', 'pct normal');
ok(C.pctOf(99999, 1) === '999.0', 'pct clamp');
ok(C.validDateKey('2026-02-28') === true, 'valid date');
ok(C.validDateKey('2026-02-30') === false, 'overflow date rejected');
ok(C.validDateKey('garbage') === false, 'garbage date');
ok(C.ago(0, Date.now()) === '—', 'ago invalid');
ok(C.dayLabel(0) === '—', 'dayLabel invalid');
// library dedupe by text + truncated flag
let r = C.libraryAdd(null, 'draft', { title: 'a', text: 'hello' }, 1000);
ok(r.added === true, 'lib add');
r = C.libraryAdd(r.lib, 'draft', { title: 'b', text: 'hello' }, 2000);
ok(r.added === false, 'lib text dedupe');
r = C.libraryAdd(null, 'draft', { title: 'x', text: '字'.repeat(9000) }, 1000);
ok(r.truncated === true && r.entry.text.length === 8000, 'lib truncated flag');

// source-level guards
const wb = fs.readFileSync(path.join(__dirname, '..', 'src', 'workbench.js'), 'utf8');
ok(wb.includes('aiInFlight'), 'aiCast dedupe');
ok(wb.includes("bmInsight[id] === 'loading') return"), 'insight loading guard');
ok(wb.includes('showUndo'), 'undo toast');
ok(wb.includes('[role="button"][data-act]'), 'keyboard role button');
ok(wb.includes('ArrowLeft'), 'tab arrows');
const rr = fs.readFileSync(path.join(__dirname, '..', 'src', 'reply-review.js'), 'utf8');
ok(rr.includes("'unknown'"), 'send unknown lock');
const opt = fs.readFileSync(path.join(__dirname, '..', 'src', 'options.js'), 'utf8');
ok(opt.includes('确定清空不再回复名单'), 'blacklist clear confirm');

console.log('gapfill9 ' + pass + ' passed');
// timezone sign: keyOf +480 = UTC+8; callers must negate getTimezoneOffset
const EX = require('../src/exposure-core.js');
assert.strictEqual(EX.keyOf(Date.UTC(2026,11,15,17,0), 480), '2026-12-16'); pass++;
assert(wb.includes('-new Date().getTimezoneOffset()')); pass++;
console.log('gapfill9 tz ok');
// H2/H3/H4
assert.strictEqual(EX.keyOf(0,480),''); assert.strictEqual(EX.keyOf(null,480),'');
const tb=EX.todayBreakdown([{id:'1',views:100000}],{},EX.keyOf(Date.now(),480),480);
assert.strictEqual(tb.trackedSum,0);
const SY=require('../src/earnings-sync-core.js');
const ov=SY.parseOverview({current_time_series:[{timestamp:0,engagement_type:'Displayed',count:5},{timestamp:Date.now(),engagement_type:'Displayed',count:7}]});
assert(ov && Object.keys(ov.daily).length<10);
const be=C.buildEarnings({data:{},meta:{payouts:[null,{date:'2026-01-01',amount:5},{date:'2026-02-30',amount:9}]}});
assert.strictEqual(be.payouts.length,1);
assert.strictEqual(C.buildHitPosts([null],'me',Date.now(),{}).items.length,0);
console.log('gapfill9 H2H3H4 ok');
