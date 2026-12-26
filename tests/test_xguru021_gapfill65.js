const fs = require('fs'); const assert = require('assert');
const C = require('../src/workbench-core.js');
const wb = fs.readFileSync('src/workbench.js', 'utf8');
let n = 0; const ok = (c, m) => { assert(c, m); n++; };

// 最短展示下限 = 5 秒（用户指定）
ok(C.TREND_MIN_LOADING_MS === 9000, 'trend min loading 9000ms');
// 秒回（缓存/快接口）：等满剩余
ok(C.trendLoadingWaitMs(10000, 10000) === 9000, 'instant return waits full 9s');
ok(C.trendLoadingWaitMs(10000, 10500) === 8500, '0.5s return waits 8.5s more');
ok(C.trendLoadingWaitMs(10000, 18999) === 1, 'just under 9s waits remainder');
// 恰好/慢于 5 秒：不额外等
ok(C.trendLoadingWaitMs(10000, 19000) === 0, 'exactly 9s no extra wait');
ok(C.trendLoadingWaitMs(10000, 45000) === 0, 'slow return no extra wait');
// 时间戳非法/时钟回拨：按未等待处理，等满全程不闪退
ok(C.trendLoadingWaitMs(0, 10000) === 9000, 'missing start waits full');
ok(C.trendLoadingWaitMs(10000, 9000) === 9000, 'clock skew waits full');

// 接线：计时从动效上屏起，三条落点（成功/失败回调、45s超时、未启动同步失败）
// 全部经 finishTrend 压住，trendBusy 只在等满后的 done 里清
const run = wb.slice(wb.indexOf('function runTrend'), wb.indexOf('function scheduleTrendCheck'));
ok(run.includes('trendBusy = true; trendFailed = false; render();'), 'loading stage shown first');
ok(run.indexOf('const trendStartedAt = Date.now();') > run.indexOf('trendBusy = true'), 'timer starts when stage on screen');
ok(run.includes('C.trendLoadingWaitMs(trendStartedAt, Date.now())'), 'wait computed from core helper');
ok(run.includes('if (wait > 0) setTimeout(done, wait); else done();'), 'result held until min elapsed');
ok(run.includes('const finishTrend = (apply) => {'), 'finishTrend defined');
ok((run.match(/finishTrend\(\(\) =>/g) || []).length === 4, 'timeout + callback + not-started + claim-rejected all via finishTrend');
ok((run.match(/trendBusy = false/g) || []).length === 1, 'busy cleared only in finish done, no early clear path');
ok(run.includes('trendBusy = false;') && run.includes('ownerNow() !== trendOwner') && run.includes('apply(); render();'), 'busy cleared with result applied together (r22b 切号晚到先拦后 apply)');
ok(!/trendBusy = false;\s*\n\s*const parsed/.test(run), 'callback no longer clears busy before parse/apply');

console.log('gapfill65 ' + n + '/' + n);
