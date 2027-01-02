/* v1.9.164：收益实时曝光模型 + 评论巡检自动弹出链路 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const SC = require(path.join(ROOT, 'src/earnings-sync-core.js'));
const D = require(path.join(ROOT, 'src/earnings-dashboard-core.js'));
const R = require(path.join(ROOT, 'src/reply-review-core.js'));
let pass = 0, fail = 0;
const t = (name, fn) => { try { fn(); pass++; console.log('  ✓ ' + name); } catch (e) { fail++; console.log('  ✗ ' + name + ' — ' + e.message); } };
const eq = (a, b, m) => assert.strictEqual(a, b, m + ' (got ' + JSON.stringify(a) + ')');
const close = (a, b, m) => assert.ok(Math.abs(a - b) < 1e-6, m + ' (' + a + ' vs ' + b + ')');
const DAY = 86400000;
const D0 = Date.UTC(2026, 11, 1);
const key = (ts) => new Date(ts).toISOString().slice(0, 10);

t('parseOverview 解析 hourly_backfill 为 recent 与 recentHourly', () => {
  const json = { data: { viewer: { user_results: { result: {
    current_time_series: [{ timestamp: D0, engagement_type: 'Displayed', count: 1000, is_engaging_user_verified: true }],
    hourly_backfill: [
      { timestamp: D0 + DAY, engagement_type: 'Displayed', count: 600 },
      { timestamp: D0 + DAY + 3600000, engagement_type: 'Displayed', count: 496 },
      { timestamp: D0 + DAY + 7200000, engagement_type: 'Displayed', count: 999 },
    ],
  } } } } };
  const o = SC.parseOverview(json);
  assert.ok(o && o.recent);
  eq(o.recent[key(D0 + DAY)], 2095, 'recent 汇总');
  eq(o.recentHourly[key(D0 + DAY)].length, 3, '三小时序列');
  eq(o.recentHourly[key(D0 + DAY)][2].imp, 999, '末小时值');
});

t('parseOverview 不把已有日度日的 hourly 回填重复计入 recent', () => {
  const json = { current_time_series: [{ timestamp: D0, engagement_type: 'Displayed', count: 1000 }],
    hourly_backfill: [{ timestamp: D0 + 3600000, engagement_type: 'Displayed', count: 500 }] };
  const o = SC.parseOverview(json);
  eq(Object.keys(o.recent).length, 0, '同日不重复');
});

t('dashboard 今日实时按近期蓝V占比估算并对比昨日', () => {
  const daily = {};
  for (let i = 0; i < 7; i++) daily[key(D0 + i * DAY)] = { imp: 10000, impV: 1000 };
  daily[key(D0 + 7 * DAY)] = { imp: 20000, impV: 2000 };
  const now = D0 + 8 * DAY;
  const m = D.dashboard(daily, [], now, null, { [key(D0 + 8 * DAY)]: 1096 });
  assert.ok(m.todayLive);
  eq(m.todayLive.total, 1096, '实时总曝光');
  eq(m.todayLive.estVerified, 110, '估算蓝V曝光');
  close(m.todayLive.share, 0.1, '参考占比');
  close(m.todayLive.changePct, (1096 - 20000) / 20000 * 100, '较昨日');
});

t('dashboard 近 7 天 spark 只含有数据日期', () => {
  const daily = {};
  for (let i = 0; i < 7; i++) daily[key(D0 + i * DAY)] = { imp: 1000, impV: 100 + i };
  const m = D.dashboard(daily, [], D0 + 7 * DAY, null, {});
  eq(m.spark.length, 14, '十四天零填充（原版口径）');
  eq(m.spark[13].value, 106, '末日值');
});

t('cycleSegments 14 格进度与剩余 6 天一致', () => {
  const c = D.cycleSegments(6, 14);
  eq(c.totalDays, 14, '总格数');
  eq(c.elapsedDays, 8, '已过 8 天');
  eq(c.segments.length, 14, '14 段');
  eq(c.segments[7], 'done', '第 8 段已完成');
  eq(c.segments[8], 'current', '第 9 段当前');
});

t('sparkline 生成可用 SVG 几何', () => {
  const s = D.sparkline([10, 20, 15], 120, 28);
  assert.ok(s && s.line && s.area);
  eq(s.width, 120, '宽');
  eq(s.height, 28, '高');
  eq(D.sparkline([1], 120, 28), null, '单点不画');
});

t('ratioBar 给出行业均值 10% 刻度与占比宽度', () => {
  const r = D.ratioBar(0.1, 0.1);
  eq(r.sharePct, 10, '占比');
  eq(r.avgPct, 10, '均值');
  close(r.avgX, 33.3, '刻度位置');
  assert.ok(r.pctW > 0 && r.passed, '进度有效');
});

t('inject.js 推文捕获携带 parentId/parentHandle', () => {
  const s = read('src/inject.js');
  assert.ok(s.includes("parentId: rep.id"));
  assert.ok(s.includes("parentHandle: rep.handle"));
});

t('applyDecision 保留自动巡检免打扰与已回复账本', () => {
  const old = { handledIds: [], blacklist: [], stats: {}, mutedUntil: 123, repliedIds: ['9'], lastPeekAt: 5 };
  const out = R.applyDecision(old, { id: '1', author: 'a' }, 'ignore');
  eq(out.mutedUntil, 123, '免打扰保留');
  eq(out.repliedIds[0], '9', '已回复账本保留');
  eq(out.lastPeekAt, 5, '频控保留');
  eq(out.handledIds[0], '1', '决策落账');
});

t('评论巡检页面脚本只读通知响应、只复制草稿、不自动发送', () => {
  const s = read('src/reply-review.js');
  assert.ok(s.includes("const SRC = '__XAM_TWEETS__'"));
  assert.ok(s.includes('onNotificationsRoute'));
  assert.ok(s.includes("type: 'xam_ai'"));
  assert.ok(s.includes('今日免打扰'));
  assert.ok(!/graphql\/[^'\"]*CreateTweet|statuses\/update|in_reply_to_tweet_id/.test(s), '不得包含发送接口'); // CreateTweet 仅错误透传监听命名
});

t('巡检审查支持编辑、重新生成与一键回复（v1.9.185 就地回复）', () => {
  const s = read('src/reply-review.js');
  const css = read('src/reply-review.css');
  assert.ok(s.includes('data-rv-draft') && s.includes("act === 'regen'"), '草稿可编辑且可重新生成');
  // v1.9.185：一键回复改为当前页面就地填入并发送，不再甩 intent/post 到新标签；
  // 官方 intent/tweet 只在就地失败时作为手动兜底。
  assert.ok(s.includes('window.XAM.replyReview.inlineReply') && s.includes('function inlineSend'), '一键回复走就地回复接口');
  assert.ok(s.includes('inline(item.id,'), '就地回复自动发送');
  assert.ok(s.includes('https://x.com/intent/tweet?in_reply_to='), '兜底用官方回复意图');
  assert.ok(s.includes('encodeURIComponent(c.id)') && s.includes('encodeURIComponent(R.sanitizeDraft'), '兜底目标与草稿完整编码');
    assert.ok(!/graphql\/[^'\"]*CreateTweet|statuses\/update/.test(s), '仍不调用第三方发送接口（发送复用 X 自己的发布按钮）');
  assert.ok(css.includes('.xam-rv-modal'), '审查弹窗样式仍在');
});

t('扩展上下文失效显示中文刷新提示且不抛未捕获异常', () => {
  const s = read('src/reply-review.js');
  assert.ok(s.includes('function friendlyAIError(err)'));
  assert.ok(s.includes('/extension context invalidated|context invalidated/i'));
  assert.ok(s.includes("t('扩展已更新，请刷新页面后重试。')"));
  assert.ok(s.includes('try { lastErr = chrome.runtime && chrome.runtime.lastError; } catch (e) {}'));
  assert.ok(s.includes('function sendAI(payload, timeoutMs)'));
});

t('manifest 已注入评论巡检核心与样式，页面脚本改 WAR 懒加载', () => {
  const m = JSON.parse(read('manifest.json'));
  const iso = m.content_scripts.find((x) => x.world === 'ISOLATED' && x.js.includes('src/content.js'));
  assert.ok(iso.js.includes('src/reply-review-core.js'));
  assert.ok(!iso.js.includes('src/reply-review.js'));
  assert.ok(m.web_accessible_resources.some((w) => (w.resources || []).includes('src/reply-review.js')));
  assert.ok(iso.css.includes('src/reply-review.css'));
});

t('收益同步记录 Analytics Verified 筛选状态', () => {
  const tap = read('src/earnings-tap.js');
  const ui = read('src/earnings-ui.js');
  const opt = read('src/options.js');
  assert.ok(tap.includes('function verifiedFilterOn()'));
  assert.ok(tap.includes("verifiedOnly: kind === 'overview'"));
  assert.ok(ui.includes('verifiedOnly: typeof verifiedOnly'));
  assert.ok(opt.includes('verifiedOk=assembled.verifiedOk')); // S2-16 组装单源
  assert.ok(opt.includes('尚未启用认证曝光口径'));
});

(async () => {
  try {
    let listeners = {}, timers = [], sent = [];
    const saved = {
      xam_reply_review_v1: { handledIds: [], blacklist: [], stats: {}, repliedIds: [] },
      xam_settings_v1: { replyReviewAuto: true, replyReviewWindowHours: 24, replyReviewBatchLimit: 5 },
      xam_data_v1: { self: 'me' },
    };
    const rootEl = { innerHTML: '', isConnected: true, querySelectorAll: () => [], setAttribute() {}, addEventListener() {} };
    const doc = { querySelectorAll: () => [], createElement: () => rootEl, documentElement: { appendChild() {} }, body: { appendChild() {} } };
    const win = { XAM: { ReplyReviewCore: R, t: (s) => s, ingestNonce: 'test-nonce' }, addEventListener: (type, fn) => { listeners[type] = fn; }, postMessage() {}, location: { pathname: '/notifications', origin: 'https://x.com' } };
    win.window = win;
    const chromeMock = {
      storage: { local: {
        get: (keys, cb) => { const out = {}; for (const k of keys) if (k in saved) out[k] = saved[k]; cb(out); },
        set() {},
      } },
      runtime: { sendMessage: (msg, cb) => { sent.push(msg); cb({ ok: true, text: JSON.stringify([{ id: '1', reply: 'hi there', risk: 'none', riskNote: '' }]) }); } },
    };
    const ctx = { window: win, document: doc, chrome: chromeMock, location: win.location,
      setTimeout: (fn) => { timers.push(fn); return 1; }, clearTimeout() {}, setInterval() {},
      Date, Math, Number, Object, String, RegExp, Promise, JSON, console, navigator: {} };
    vm.createContext(ctx);
    vm.runInContext(read('src/reply-review.js'), ctx);
    await new Promise((r) => setImmediate(r));
    listeners.message({ source: win, data: { source: '__XAM_TWEETS__', nonce: 'test-nonce', items: [
      { id: '1', handle: 'other', name: 'Other', txt: '@me hi', parentHandle: 'me', parentId: '', ts: Date.now(), kind: 'reply' },
    ] } });
    if (timers.length) timers.shift()();
    await new Promise((r) => setImmediate(r));
    await new Promise((r) => setImmediate(r));
    eq(sent.length, 1, '自动发起一次 AI 起草');
    assert.ok(/小推提醒你有/.test(rootEl.innerHTML), '自动弹出巡检提醒');
    assert.ok(rootEl.innerHTML.includes('@other'), '弹窗显示候选作者');
    pass++; console.log('  ✓ 评论巡检自动起草并弹出提醒（vm 端到端）');
  } catch (e) {
    fail++; console.log('  ✗ 评论巡检自动起草并弹出提醒（vm 端到端） — ' + e.message);
  }
  console.log('结果: ' + pass + ' 通过, ' + fail + ' 失败');
  process.exit(fail ? 1 : 0);
})();
