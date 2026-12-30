'use strict';
/* 第二十二轮 C 区：content 悬浮/点击/路由/键盘 + 私密对话接线
 * （商店版 0.1.26 出处见各注释；core 纯函数 canStartPrivateChat/
 * privateChatError 上一轮已入 ai-brain-core，本轮接 content 调用方） */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8');
const content = read('content.js');
const sprite = read('ai-sprite-front.js');
const reply = read('reply-review.js');
const grok = read('grok-client.js');
const AB = require('../src/ai-brain-core.js');
let n = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); n++; };

/* ---- 私密对话：grok-client 产 apiFailures（商店版 page/grok-client.js:100-142 grokTrace） ---- */
ok(grok.includes('function grokTrace() {'), 'grokTrace 定义');
ok(grok.includes("trace.request('GrokResponse', 'POST'"), 'GrokResponse 记账');
ok(grok.includes("trace.request('GrokAccount', 'GET'"), 'GrokAccount 记账');
ok(grok.includes("trace.request('GrokCredits', 'POST'"), 'GrokCredits 记账');
ok(grok.includes('trace.finish(payload.ok)') && grok.includes('postTraced(GROK_QUOTA_DONE') && grok.includes('postTraced(GROK_DONE'), 'done/quota 带 apiFailures');

// 行为：抽 grokTrace 本体跑失败链，喂 core canStartPrivateChat
const traceSrc = grok.slice(grok.indexOf('function grokTrace()'),
  grok.indexOf('function networkFailure()'));
const grokTrace = new Function(traceSrc + '; return grokTrace;')();
(async () => {
  // 404 后签名 bundle 未就绪：链= GrokResponse 404 + GrokBootstrap prepare status0 同因 → 可转私密
  const t1 = grokTrace();
  await t1.request('GrokResponse', 'POST', async () => ({ ok: false, status: 404 }));
  await assert.rejects(t1.request('GrokResponse', 'POST', async () => {
    throw Object.assign(new Error('x'), { kind: 'bundle_not_ready' });
  }));
  const f1 = t1.finish(false).apiFailures;
  ok(f1.length === 2 && f1[0].op === 'GrokResponse' && f1[0].status === 404, '失败链首条 404');
  ok(f1[1].op === 'GrokBootstrap' && f1[1].stage === 'prepare' && f1[1].status === 0
    && f1[1].reason === 'bundle_not_ready', '失败链末条 bootstrap prepare');
  ok(AB.canStartPrivateChat({ ok: false, kind: 'bundle_not_ready', apiFailures: f1 }) === true,
    'canStartPrivateChat 认该链');
  // 网络失败不转私密（preparing 排除 network，商店版 grokTrace:117）
  const t2 = grokTrace();
  await assert.rejects(t2.request('GrokResponse', 'POST', async () => {
    throw Object.assign(new Error('network'), { kind: 'network' });
  }));
  const f2 = t2.finish(false).apiFailures;
  ok(f2[0].op === 'GrokResponse' && f2[0].stage === 'network', '网络失败不改 bootstrap');
  ok(AB.canStartPrivateChat({ ok: false, kind: 'network', apiFailures: f2 }) === false,
    '网络失败不转私密');
  // 成功无失败链不带 apiFailures
  const t3 = grokTrace();
  await t3.request('GrokResponse', 'POST', async () => ({ ok: true, status: 200 }));
  ok(!('apiFailures' in t3.finish(true)), '成功不带 apiFailures');

  /* ---- 私密对话：content 调用方接线（商店版 ai-brain.js trackGrok + main.js nativeDraft） ---- */
  ok(content.includes('AB.canStartPrivateChat(data)'), 'content 调 canStartPrivateChat');
  ok(content.includes('AB.privateChatError(reason, L, preparing ? step || \'page\' : null)'),
    'content 调 privateChatError（preparing 步进文案）');
  ok(content.includes("{ type: 'xam_grok_text', account, prompt, deadline }"),
    'nativeDraft 发 xam_grok_text（原版 upstream:grok-text）');
  ok(content.includes('nativeDraft(startedAt + 90000)'), 'deadline=发起+90s');
  ok(content.includes('!msg.background && !progressLen') && content.includes('grokPrivateEligible(msg, progressLen, AB, data)'), 'background/已有进度不转私密');
  ok(content.includes("return { ok: false, reason: 'identity', stage: 'prepare' };"),
    '发起前账号不一致 identity/prepare');
  ok(content.includes("return { ok: false, reason: 'identity', stage: 'read' };"),
    '回读后账号不一致 identity/read');
  ok(content.includes("route: 'native'"), '私密成功 route=native');

  /* ---- 路由：composerOrigin 回程保留（商店版 main.js:3638-3639/8701-8702） ---- */
  ok(sprite.includes('let composerOriginPath = \'\';'), 'composerOriginPath 状态');
  ok(sprite.includes('composerOriginPath && location.pathname === composerOriginPath'),
    'syncEntry 回来源路由保留面板');
  ok(sprite.includes("composerOriginPath = (activeTask !== 'reply' && !isQuoteMode())"),
    '发布填入记来源（非回复非引用）');
  ok(sprite.includes("publishing = false; composerOriginPath = '';"), '发布结束清来源');

  /* ---- 键盘：guardImeDefaults（商店版 view.js:6753-6763） ---- */
  for (const [name, src] of [['sprite', sprite], ['reply', reply]]) {
    ok(src.includes(name === 'reply' ? 'onRootImeKey' : 'guardImeDefaults'), name + ' IME 守卫在');
    ok(src.includes("t.type === 'search' || (t.closest && t.closest('dialog[open]'))"),
      name + ' IME Esc search/dialog 守卫');
    ok(src.includes("ev.code === 'NumpadEnter'"), name + ' IME Enter/NumpadEnter 守卫');
    ok(src.includes("t.tagName === 'INPUT' && t.form"), name + ' IME Enter form 守卫');
  }
  ok(sprite.includes('root.__xfImeGuardBound'), 'sprite IME 守卫幂等绑定');

  /* ---- 键盘：批量点赞 Esc 合成/已处理守卫（商店版 main.js:9402） ---- */
  ok(reply.includes('const escKeyOk = (ev)') && reply.includes('!syntheticEvent(ev) && !ev.defaultPrevented') && reply.includes('if (escKeyOk(ev)) {'),
    'like Esc isTrusted/defaultPrevented 守卫');

  console.log('round22 c content: ' + n + ' passed, 0 failed');
})().catch((e) => { console.error(e); process.exit(1); });
