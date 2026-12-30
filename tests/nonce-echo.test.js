'use strict';
/* 0.1.30 第六轮锁定：六条 MAIN→ISOLATED 响应通道回显 nonce + 消费方验章
 * （我方安全加固，原版无此机制）：mutual / earnings(capture+tpl+ack+syncDone
 * +articlesDone+CTRL 命令) / benchmarks / reply-review / Grok(progress+done
 * +quota+ws-done) / hot waiter。口径同 round9/10：content/隔离侧生成 nonce
 * arm（first-arm-wins）、MAIN 盖章、消费方验 source/origin/id/nonce；
 * arm 前被动捕获入有界队列、arm 到盖章补发，不丢首批。行为断言优先。 */
const fs = require('fs'), path = require('path'), assert = require('assert'), vm = require('vm');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };

ok(JSON.parse(read('manifest.json')).version === require('./helpers/version').EXPECTED_VERSION, '未升版');

const inject = read('src/inject.js'), tap = read('src/earnings-tap.js'),
  grok = read('src/grok-client.js');

/* ---- 1) MAIN 侧盖章：helper nonce 后置，data 不能覆盖 ---- */
for (const [src, helper, nonceVar] of [
  [inject, 'mutPost', 'mutNonce'], [inject, 'rvPost', 'rvNonce'],
  [inject, 'bmPost', 'bmNonce'], [tap, 'syncPost', 'syncNonce'],
]) {
  ok(src.includes('Object.assign({ source: ') &&
     new RegExp(helper + ' = \\(data\\) =>[^\\n]*\\}, data, \\{ nonce: ' + nonceVar + ' \\}\\)').test(src),
     helper + ' 盖章且 nonce 后置防 data 覆盖');
}
ok((inject.match(/source: HOT_RES, type: 'done', nonce: hotNonce/g) || []).length === 3,
  'hot done 三路（no-template/ok/network）全回显 hotNonce');
for (const frag of [
  "source: GROK_PROGRESS, id, nonce: grokNonce",
  "{ source, id, nonce: grokNonce }",
  "postTraced(GROK_QUOTA_DONE, id, trace, { ok: true",
  "postTraced(GROK_QUOTA_DONE, id, trace, { ok: false",
  "postTraced(GROK_DONE, id, trace, { ok: true",
]) ok(grok.includes(frag), 'grok-client 盖章 ' + frag.slice(0, 44));
ok((grok.match(/source: GROK_WS_DONE,\n\s+nonce: grokNonce,/g) || []).length === 3,
  'grok ws-done 三路全盖章');
ok(grok.includes('postTraced(GROK_DONE, id, trace, {') && grok.includes('ok: false,'),
  'grok done 失败路盖章');

/* ---- 2) 消费方验章（source/origin/nonce，id/reqId 既有配对保留） ---- */
const consumers = [
  ['src/mutual.js', 'd.source !== RES || d.nonce !== NONCE'],
  ['src/benchmarks-ui.js', 'd.source !== BM_RES || d.nonce !== nonce'],
  ['src/reply-review.js', 'ev.data.source !== RV_RES || ev.data.nonce !== RV_NONCE'],
  ['src/earnings-ui.js', "d.source !== '__XAM_EARN__' || d.nonce !== SYNC_NONCE"],
  ['src/earnings-ui.js', 'ev.data.source !== SYNC_RES || ev.data.nonce !== SYNC_NONCE'],
  ['src/ai-brain-core.js', 'if (d.nonce !== GROK_NONCE) return;'],
  ['src/workbench.js', 'ev.data.reqId !== now || ev.data.nonce !== HOT_NONCE'],
  ['src/workbench.js', 'if (!gn || ev.data.nonce !== gn) return;'],
  ['src/content.js', 'ev.data.nonce !== AB.grokNonce()'],
  ['src/content.js', 'ev.data.nonce !== __gn'],
];
for (const [f, frag] of consumers) ok(read(f).includes(frag), f + ' 验章 ' + frag.slice(0, 40));
for (const f of ['src/mutual.js', 'src/benchmarks-ui.js', 'src/reply-review.js', 'src/workbench.js']) {
  ok(read(f).includes('ev.origin && ev.origin !== location.origin') ||
     read(f).includes('e.origin && e.origin !== location.origin'),
     f + ' 响应 origin 校验');
}
// earnings CTRL 命令带 nonce、tap 侧验章（原残差关闭）
ok(read('src/earnings-ui.js').includes("type: 'backfill90', nonce: SYNC_NONCE"),
  'earnings-ui CTRL backfill90 带 nonce');
ok(tap.includes('if (!syncNonce || d.nonce !== syncNonce) return; // 命令验章'),
  'earnings-tap CTRL 验章拒盲触发');
ok(!tap.includes('CTRL 通道无 nonce'), 'earnings-tap 旧残差注释已更新');

/* ---- 3) 行为：earnings arm 前队列 → arm 盖章补发；超时无章；首 arm 胜出 ---- */
{
  const a = tap.indexOf('  let syncNonce = \'\';');
  const b = tap.indexOf('  /* 兼容 v1.9.163', a);
  ok(a > 0 && b > a, 'earnings-tap earnPost 段可切片');
  const sent = [], timers = [];
  const win = { postMessage: (d) => sent.push(d) };
  const ctx = { window: win, location: { origin: 'https://x.com' },
    setTimeout: (fn, ms) => { timers.push({ fn, ms }); return timers.length; },
    clearTimeout: () => {} };
  const api = vm.runInNewContext(
    tap.slice(a, b) + '\n({ earnPost, arm: (v) => { if (!syncNonce && v) { syncNonce = v;'
    + ' if (earnArmTimer) { clearTimeout(earnArmTimer); earnArmTimer = null; }'
    + ' const q = earnQueue; earnQueue = [];'
    + ' for (const p of q) window.postMessage(Object.assign({}, p, { nonce: syncNonce }), location.origin); } },'
    + ' qlen: () => earnQueue.length });', ctx);
  api.earnPost({ source: '__XAM_EARN__', type: 'capture', kind: 'overview', text: '{}' });
  api.earnPost({ source: '__XAM_EARN__', type: 'tpl', kind: 'overview', tpl: { url: 'https://x.com/x' } });
  ok(sent.length === 0 && api.qlen() === 2, 'arm 前 capture+tpl 入队不丢首批');
  ok(timers.length === 1 && timers[0].ms === 3000, 'arm 前队列 3s 超时口径同入库通道');
  api.arm('earn-nonce-1');
  ok(sent.length === 2 && sent.every((d) => d.nonce === 'earn-nonce-1'), 'arm 到盖章补发');
  api.arm('attacker-nonce');
  api.earnPost({ source: '__XAM_EARN__', type: 'backfill-ack', ok: true });
  ok(sent.length === 3 && sent[2].nonce === 'earn-nonce-1', '首 arm 胜出，后续 arm 不换口令');
  // data 自带伪造 nonce 被盖章覆盖
  api.earnPost({ source: '__XAM_EARN__', type: 'capture', nonce: 'forged' });
  ok(sent[3].nonce === 'earn-nonce-1', 'earnPost 盖章覆盖 data 内伪造 nonce');
}
{ // 超时无 arm：无章放行（消费方验章拒收，仅降级）
  const a = tap.indexOf('  let syncNonce = \'\';');
  const b = tap.indexOf('  /* 兼容 v1.9.163', a);
  const sent = [], timers = [];
  const ctx = { window: { postMessage: (d) => sent.push(d) },
    location: { origin: 'https://x.com' },
    setTimeout: (fn, ms) => { timers.push({ fn, ms }); return timers.length; },
    clearTimeout: () => {} };
  const earnPost = vm.runInNewContext(tap.slice(a, b) + '\nearnPost;', ctx);
  earnPost({ source: '__XAM_EARN__', type: 'capture', kind: 'content', text: '{}' });
  timers[0].fn();
  ok(sent.length === 1 && !('nonce' in sent[0]), '3s 无 arm 无章放行（ui 验章拒收）');
  earnPost({ source: '__XAM_EARN__', type: 'capture', kind: 'content', text: '{}' });
  ok(sent.length === 2 && !('nonce' in sent[1]), '超时后直发无章，不再入队涨内存');
}

/* ---- 4) 行为：inject 三 helper 盖章 + data 伪造 nonce 被覆盖 ---- */
{
  const sent = [];
  const ctx = { window: { postMessage: (d) => sent.push(d) },
    location: { origin: 'https://x.com' },
    MUT_RES: '__XAM_MUTUAL_RES__', RV_RES: '__XAM_REVIEW_RES__', BM_RES: '__XAM_BENCH_RES__',
    mutNonce: 'm1', rvNonce: 'r1', bmNonce: 'b1' };
  const grab = (name) => {
    const i = inject.indexOf('const ' + name + ' =');
    return inject.slice(i, inject.indexOf('\n', i));
  };
  const fns = vm.runInNewContext(
    grab('mutPost') + '\n' + grab('rvPost') + '\n' + grab('bmPost') +
    '\n({ mutPost, rvPost, bmPost });', ctx);
  fns.mutPost({ type: 'scanDone', nonce: 'forged' });
  fns.rvPost({ type: 'mentionsResult', reqId: 7 });
  fns.bmPost({ type: 'fetchResult', reqId: 9, nonce: 'forged' });
  ok(sent[0].nonce === 'm1' && sent[0].source === '__XAM_MUTUAL_RES__', 'mutPost 盖章覆盖伪造');
  ok(sent[1].nonce === 'r1' && sent[1].reqId === 7, 'rvPost 盖章保留 reqId');
  ok(sent[2].nonce === 'b1' && sent[2].reqId === 9, 'bmPost 盖章覆盖伪造保留 reqId');
}

/* ---- 5) 时序守卫：声明提前避 TDZ、arm 重发口径不变 ---- */
ok(inject.indexOf("let mutNonce = '';") < inject.indexOf('const mutPost'),
  'mutNonce 声明在 mutPost 前（避 TDZ）');
ok(grok.indexOf("let grokNonce = '';") < grok.indexOf('function installNativeWsTap'),
  'grokNonce 声明在 WS tap 前（避 TDZ）');
const eui = read('src/earnings-ui.js');
ok(eui.indexOf('const SYNC_NONCE') < eui.indexOf('function maybeBackfill'),
  'SYNC_NONCE 声明在 maybeBackfill 前（避 TDZ）');
ok((eui.match(/const SYNC_NONCE/g) || []).length === 1 &&
   (eui.match(/const SYNC_REQ/g) || []).length === 1, 'earnings-ui SYNC 常量单一定义');
ok((tap.match(/let syncNonce/g) || []).length === 1, 'earnings-tap syncNonce 单一声明');
ok((inject.match(/let mutNonce/g) || []).length === 1, 'inject mutNonce 单一声明');

console.log('align_0130_round6_nonce_echo: ' + n + ' passed, 0 failed');
