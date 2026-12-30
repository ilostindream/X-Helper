/* 第十九批轨A：清 src 最后 4 处「商店版」注释提及（reply-flight 头部 +
   reply-review 飞行段三处），注释自有化重写、精灵 img 组装收口共用助手；
   飞行行为原样：金标准为改前探针快照（html 五种图源情形 / revealRoute
   六种网格 / revealFrames 帧与姿态 / followBatch 状态机），改后逐字逐值一致。 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
let pass = 0, fail = 0;
const t = (name, fn) => { try { fn(); pass++; console.log('  ✓ ' + name); } catch (e) { fail++; console.log('  ✗ ' + name + ' — ' + e.message); } };

const flightSrc = read('src/reply-flight.js');
const reviewSrc = read('src/reply-review.js');

t('两文件「商店版」提及 = 0', () => {
  assert.strictEqual((flightSrc.match(/商店版/g) || []).length, 0, 'reply-flight.js');
  assert.strictEqual((reviewSrc.match(/商店版/g) || []).length, 0, 'reply-review.js');
});

t('头部法律署名保留：AGPL-3.0 + 作者，且无移植表述', () => {
  const head = flightSrc.slice(0, flightSrc.indexOf('(function'));
  assert.ok(head.includes('AGPL-3.0'), 'AGPL-3.0');
  assert.ok(head.includes('作者 上游作者/超级峰'), '作者署名');
  assert.ok(!head.includes('原样移植') && !head.includes('0.1.22'), '无移植/版本号表述');
});

t('飞行数值不变：FLIGHT_MS 936 / STEP 155 / TURN 270 / ease-in-out', () => {
  assert.ok(flightSrc.includes('const FLIGHT_MS = 936;'), 'FLIGHT_MS=936');
  assert.ok(flightSrc.includes('const STEP_MS = 155, TURN_MS = 270;'), 'STEP/TURN');
  assert.ok(flightSrc.includes("easing: 'ease-in-out'"), 'ease-in-out');
});

t('精灵外框收口：ws-reply img 组装只剩一处，两调用方走共用助手', () => {
  const wrap = '<span class="work-spirit ws-reply"';
  assert.strictEqual(reviewSrc.split(wrap).length - 1, 1, '外框组装一处');
  assert.ok(reviewSrc.includes('function flightSpiritHtml(src)'), '助手存在');
  assert.ok(reviewSrc.includes('return flightSpiritHtml(core && core.REPLY_POSES_DATA);'), '头部走助手');
  assert.ok(reviewSrc.includes('flightSpiritHtml(core && core.REPLY_HEADSET_DATA)'), '飞行演员走助手');
});

// --- 金标准探针（与改前快照同构造） ---
function probe() {
  const a = reviewSrc.indexOf('function flightSpiritHtml');
  const b = reviewSrc.indexOf('function syncFlight');
  assert.ok(a >= 0 && b > a, '飞行 html 段可抽取');
  const seg = reviewSrc.slice(a, b);
  const build = (core) => new Function('window', 'spriteHtml', 't',
    seg + '\nreturn {replySpiritHtml,renderReplyFlightHtml};')(
    { XAM: core ? { aiSpriteCore: core } : undefined },
    () => '<span class="SPRITE-FALLBACK"></span>', (s) => s);
  const htmlCases = {};
  for (const [name, core] of [
    ['both', { REPLY_POSES_DATA: 'data:POSES', REPLY_HEADSET_DATA: 'data:HEADSET' }],
    ['posesOnly', { REPLY_POSES_DATA: 'data:POSES' }],
    ['headsetOnly', { REPLY_HEADSET_DATA: 'data:HEADSET' }],
    ['emptyCore', {}],
    ['noCore', null],
  ]) {
    const f = build(core);
    htmlCases[name] = { spirit: f.replySpiritHtml(), flight: f.renderReplyFlightHtml() };
  }
  delete require.cache[require.resolve(path.join(ROOT, 'src/reply-flight.js'))];
  const rf = require(path.join(ROOT, 'src/reply-flight.js'));
  const card = (l, tt, w, h) => ({ offsetLeft: l, offsetTop: tt, offsetWidth: w, offsetHeight: h });
  const grids = {
    empty: [],
    single: [card(0, 0, 200, 300)],
    twoRows: [card(0, 0, 200, 300), card(220, 0, 200, 300), card(440, 0, 200, 300), card(0, 320, 200, 300), card(220, 320, 200, 300)],
    vertical: [card(100, 0, 200, 300), card(100, 320, 200, 300), card(100, 640, 200, 300)],
    many: Array.from({ length: 30 }, (_, i) => card((i % 5) * 220, Math.floor(i / 5) * 320, 200, 300)),
    shortCards: [card(10, 5, 120, 80), card(150, 5, 120, 80), card(10, 100, 120, 80)],
  };
  const head = card(500, 10, 48, 48);
  const routes = {}, frames = {};
  for (const [k, cards] of Object.entries(grids)) {
    const route = rf.revealRoute(cards);
    routes[k] = route.map(({ card: c, ...rest }) => rest);
    frames[k] = route.length ? rf.revealFrames(route, head) : null;
  }
  const fbLog = [];
  const realSet = setTimeout, realClear = clearTimeout;
  let timers = [];
  global.setTimeout = (fn, ms) => { timers.push({ fn, ms }); return timers.length; };
  global.clearTimeout = () => {};
  try {
    const q = [{ id: 1, sendStatus: 'pending' }, { id: 2, sendStatus: 'pending' }];
    const fb = rf.followBatch(q, (item, phase) => fbLog.push([item ? item.id : null, phase]));
    const st = { modalOpen: true, stopRequested: false, loading: false, sending: true, finished: false, pendingCount: 2, noticeKind: '' };
    fb.sync(st);
    q[0].sendStatus = 'sending'; fb.sync(st);
    fb.sync(st);
    const lt = timers.splice(0); fbLog.push(['timers', lt.map((x) => x.ms)]); lt.forEach((x) => x.fn());
    q[0].sendStatus = 'sent'; st.pendingCount = 1; fb.sync(st);
    const dt = timers.splice(0); fbLog.push(['timers', dt.map((x) => x.ms)]); dt.forEach((x) => x.fn());
    q[1].sendStatus = 'sending'; fb.sync(st);
    const lt2 = timers.splice(0); fbLog.push(['timers', lt2.map((x) => x.ms)]); lt2.forEach((x) => x.fn());
    q[1].sendStatus = 'error'; st.sending = false; st.finished = true; st.pendingCount = 0; fb.sync(st);
    const dt2 = timers.splice(0); fbLog.push(['timers', dt2.map((x) => x.ms)]); dt2.forEach((x) => x.fn());
    fb.stop();
  } finally { global.setTimeout = realSet; global.clearTimeout = realClear; }
  return { htmlCases, routes, frames, fbLog, exports: Object.keys(rf).sort() };
}

const GOLD_HTML = {"both": {"spirit": "<span class=\"work-spirit ws-reply\" aria-hidden=\"true\"><span class=\"ws-frame\"><img src=\"data:POSES\" alt=\"\" draggable=\"false\"></span></span>", "flight": "<div class=\"rg-flight-actor\" aria-hidden=\"true\" hidden><span class=\"rg-flight-halo\"></span><span class=\"work-spirit ws-reply\" aria-hidden=\"true\"><span class=\"ws-frame\"><img src=\"data:HEADSET\" alt=\"\" draggable=\"false\"></span></span><i class=\"rg-flight-drop\"></i><i class=\"rg-flight-puff\"></i><span class=\"rg-flight-shout\">终于完成了！</span></div>"}, "posesOnly": {"spirit": "<span class=\"work-spirit ws-reply\" aria-hidden=\"true\"><span class=\"ws-frame\"><img src=\"data:POSES\" alt=\"\" draggable=\"false\"></span></span>", "flight": "<div class=\"rg-flight-actor\" aria-hidden=\"true\" hidden><span class=\"rg-flight-halo\"></span><span class=\"SPRITE-FALLBACK\"></span><i class=\"rg-flight-drop\"></i><i class=\"rg-flight-puff\"></i><span class=\"rg-flight-shout\">终于完成了！</span></div>"}, "headsetOnly": {"spirit": "<span class=\"SPRITE-FALLBACK\"></span>", "flight": "<div class=\"rg-flight-actor\" aria-hidden=\"true\" hidden><span class=\"rg-flight-halo\"></span><span class=\"work-spirit ws-reply\" aria-hidden=\"true\"><span class=\"ws-frame\"><img src=\"data:HEADSET\" alt=\"\" draggable=\"false\"></span></span><i class=\"rg-flight-drop\"></i><i class=\"rg-flight-puff\"></i><span class=\"rg-flight-shout\">终于完成了！</span></div>"}, "emptyCore": {"spirit": "<span class=\"SPRITE-FALLBACK\"></span>", "flight": "<div class=\"rg-flight-actor\" aria-hidden=\"true\" hidden><span class=\"rg-flight-halo\"></span><span class=\"SPRITE-FALLBACK\"></span><i class=\"rg-flight-drop\"></i><i class=\"rg-flight-puff\"></i><span class=\"rg-flight-shout\">终于完成了！</span></div>"}, "noCore": {"spirit": "<span class=\"SPRITE-FALLBACK\"></span>", "flight": "<div class=\"rg-flight-actor\" aria-hidden=\"true\" hidden><span class=\"rg-flight-halo\"></span><span class=\"SPRITE-FALLBACK\"></span><i class=\"rg-flight-drop\"></i><i class=\"rg-flight-puff\"></i><span class=\"rg-flight-shout\">终于完成了！</span></div>"}};
const GOLD_ROUTE_TWOROWS = [{"x": 100, "y": 76, "direction": 1, "at": 240}, {"x": 320, "y": 76, "direction": 1, "at": 395}, {"x": 540, "y": 76, "direction": 1, "at": 550}, {"x": 320, "y": 396, "direction": -1, "at": 894.8}, {"x": 100, "y": 396, "direction": -1, "at": 1049.8}];
const GOLD_FRAMES_SINGLE = {"frames": [{"offset": 0, "opacity": 1, "transform": "translate(524px,34px) rotate(0deg) scale(0.46)"}, {"offset": 0.5333333333333333, "opacity": 1, "transform": "translate(100px,76px) rotate(5deg) scale(1)"}, {"offset": 1, "opacity": 0, "transform": "translate(174px,34px) rotate(18deg) scale(0.2)"}], "trail": [{"offset": 0, "opacity": 1, "transform": "translate(524px,34px) rotate(174.3429292939317deg) scale(0.46)"}, {"offset": 0.5333333333333333, "opacity": 1, "transform": "translate(100px,76px) rotate(180deg) scale(1)"}, {"offset": 1, "opacity": 0, "transform": "translate(174px,34px) rotate(330.4221613187387deg) scale(0.2)"}], "poses": [{"offset": 0, "easing": "step-end", "transform": "translate(-66.66666666666667%, 0%)"}, {"offset": 0.15555555555555556, "easing": "step-end", "transform": "translate(-33.333333333333336%, 0%)"}, {"offset": 0.4222222222222222, "easing": "step-end", "transform": "translate(0%, 0%)"}, {"offset": 1, "easing": "step-end", "transform": "translate(0%, 0%)"}], "duration": 450};
const GOLD_FB = [[1, "sending"], ["timers", [1076]], [1, "sent"], ["timers", [800]], [2, "waiting"], [2, "sending"], ["timers", []], [2, "error"], ["timers", [800]], [null, "hide"]];
const GOLD_SHA256 = 'f07dc5c8713c367bd05b181054034dc335d42c73fbf73a4a86f2d77bab09d8f0';

const out = probe();

t('金标准：replySpiritHtml/renderReplyFlightHtml 五种图源逐字一致', () => {
  assert.deepStrictEqual(out.htmlCases, GOLD_HTML);
});
t('金标准：revealRoute 两行蛇形路线逐值一致', () => {
  assert.deepStrictEqual(out.routes.twoRows, GOLD_ROUTE_TWOROWS);
});
t('金标准：revealFrames 单卡帧/尾迹/姿态逐值一致', () => {
  assert.deepStrictEqual(out.frames.single, GOLD_FRAMES_SINGLE);
});
t('金标准：followBatch 状态机与定时（936+140/800）一致', () => {
  assert.deepStrictEqual(out.fbLog, GOLD_FB);
});
t('金标准：全探针快照 sha256 一致（六网格路线+帧+html+状态机）', () => {
  const sha = crypto.createHash('sha256').update(JSON.stringify(out, null, 1)).digest('hex');
  assert.strictEqual(sha, GOLD_SHA256);
});

console.log('结果: ' + pass + ' 通过, ' + fail + ' 失败');
process.exit(fail ? 1 : 0);
