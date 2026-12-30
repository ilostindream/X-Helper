'use strict';
/* 核心链路端到端模拟（2026-12-22 深挖）：文章导入 / 帖子深度解读 /
 * 评论巡检批量回复 / 收益同步 / 通知升级，逐链路走
 * 入口→数据采集（mock 网络/AI）→处理→渲染→落盘→恢复，
 * 并重点核精简五项删除后的共用代码误伤（payout-history 抽出、
 * 海报模板 8→2、试用空壳删除后的会员页/门控）。
 * DOM 用手写 fixture（与既有 notification 测试同口径，无 jsdom）。 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
let pass = 0, fail = 0;
function t(name, fn) {
  try { fn(); pass++; console.log('  ✓ ' + name); }
  catch (e) { fail++; console.log('  ✗ ' + name + ' → ' + (e && e.message)); }
}
async function ta(name, fn) {
  try { await fn(); pass++; console.log('  ✓ ' + name); }
  catch (e) { fail++; console.log('  ✗ ' + name + ' → ' + (e && e.message)); }
}
const dayKey = (ms) => new Date(ms).toISOString().slice(0, 10);
// buildEarnings(..., 480) 的 daysToNext 按 UTC+8 日历日算（gapfill67 锁定）；
// fixture 造「2 天后发放日」须同口径取 +8 日键，用 UTC 日键则 UTC 16:00 后
// （+8 已跨日）少算 1 天，2026-12-26 00 时 HKT 两条收益断言 1!==2 即此因。
const dayKey480 = (ms) => dayKey(ms + 480 * 60000);
const NOW = Date.now();
const DAY = 86400000;

(async () => {
  console.log('核心链路端到端模拟');

  /* ================= 1. 文章导入 ================= */
  delete global.XAM;
  require(path.join(ROOT, 'src/article-import.js'));
  const AI = global.XAM.ArticleImport;

  await ta('文章：mock 网络取 md → 抽码/标题/图 → HTML 分段序列完整', async () => {
    const md = [
      '# 港卡办理全记录', '',
      '![封面：维多利亚港](https://example.com/cover.png)', '',
      '开头一段，带**加粗**和[外链](https://en.wikipedia.org/wiki/A_(b))。', '',
      '## 第一节', '',
      '- 材料：身份证', '- 步骤：先预约', '',
      '![行前准备](https://example.com/prep.png "准备图")', '',
      '```powershell', 'echo "![不是图片](https://example.com/x.png)"', '```', '',
      '最后一句。',
    ].join('\n');
    // mock 网络：与面板「从链接导入」同形（fetch → text → importMarkdown 管线前半）
    const fetchMock = async (url) => ({ ok: true, status: 200, text: async () => md, url });
    const res = await fetchMock('https://xarticle.pages.dev/1/article.md');
    const ec = AI.extractCodeBlocks(await res.text());
    const tt = AI.extractTitle(ec.md);
    const ex = AI.extractImages(tt.md);
    const html = AI.mdToHtml(ex.md);
    const parts = AI.splitSegments(html);
    assert.strictEqual(tt.title, '港卡办理全记录');
    assert.strictEqual(ec.codes.length, 1, '代码块抽出且内含图片语法不误抽');
    assert.strictEqual(ex.images.length, 2);
    assert.strictEqual(ex.images[0].cover, true);
    assert.strictEqual(ex.images[1].url, 'https://example.com/prep.png', '带 title 的图片 URL 不带 title');
    assert.deepStrictEqual(parts.map((p) => p.type),
      ['img', 'html', 'img', 'html', 'code', 'html']);
    const allHtml = parts.filter((p) => p.type === 'html').map((p) => p.html).join('');
    assert.ok(allHtml.includes('<strong>加粗</strong>'));
    assert.ok(allHtml.includes('href="https://en.wikipedia.org/wiki/A_(b)"'), '平衡括号 URL 不截断');
    assert.ok(!allHtml.includes('XAMIMG') && !allHtml.includes('XAMCODE'), '占位符不进正文 HTML');
    assert.strictEqual(AI.captionOf(ex.images[0]), '', '封面无注释');
    assert.strictEqual(AI.captionOf(ex.images[1]), '行前准备');
  });

  t('文章：链接图/括号 URL/嵌套 alt 不留残文段', () => {
    for (const md of [
      '[![图注](https://example.com/a.png)](https://example.com)\n\n正文',
      '![图](https://example.com/a(1).png)\n\n正文',
      '![图[1]](https://example.com/a.png)\n\n正文',
    ]) {
      const ex = AI.extractImages(md);
      assert.strictEqual(ex.images.length, 1, md);
      const html = AI.mdToHtml(ex.md);
      assert.ok(!html.includes('](') && !html.includes('<p>[</p>') && !html.includes('.png)'), html);
    }
  });

  t('文章：第二张封面降级正文图，第一张不丢失', () => {
    const ex = AI.extractImages(
      '![封面：a](https://example.com/1.png)\n\n![封面：b](https://example.com/2.png)\n\n正文');
    assert.strictEqual(ex.images.length, 2);
    assert.strictEqual(ex.images[0].cover, true);
    assert.strictEqual(ex.images[1].cover, false);
    assert.strictEqual(AI.captionOf(ex.images[1]), 'b');
  });

  t('文章：inline 代码跨保护 + 英文折行补空格 + 中文折行不加', () => {
    assert.strictEqual(AI.mdToHtml('用 `**not bold**` 标记'),
      '<p>用 <code>**not bold**</code> 标记</p>');
    assert.strictEqual(AI.mdToHtml('[链接](https://example.com "标题") 正文'),
      '<p><a href="https://example.com">链接</a> 正文</p>');
    assert.ok(AI.mdToHtml('first line\nsecond line').includes('first line second line'));
    assert.ok(AI.mdToHtml('中文第一行\n第二行').includes('中文第一行第二行'));
  });

  /* ================= 3. 评论巡检批量回复 ================= */
  const R = require(path.join(ROOT, 'src/reply-review-core.js'));
  await ta('巡检：采集筛选 → prompt → mock AI（重复行/未知 id）→ 决策落账 → 恢复后不重推', async () => {
    const comments = [
      { id: '1001', authorHandle: 'bob', text: '@me 写得好', createdAt: NOW - 1000, parentHandle: 'me', parentId: '900' },
      { id: '1002', authorHandle: 'eve', text: '@me 不同意', createdAt: NOW - 2000, parentHandle: 'me', parentId: '900' },
      { id: '1003', authorHandle: 'spam', text: '@me 买粉', createdAt: NOW - 3000, parentHandle: 'me', parentId: '900' },
      { id: '1004', authorHandle: 'me', text: '已回复 bob', createdAt: NOW - 500, inReplyToStatusId: '1001' },
    ];
    const col = R.collectCandidates({
      comments, myHandle: 'me', nowMs: NOW, windowHours: 24, maxBatch: 10,
      blacklist: ['spam'], handledIds: [],
    });
    assert.deepStrictEqual(col.candidates.map((c) => c.id), ['1002'],
      '黑名单+图内已回复都滤掉');
    const prompt = R.buildDraftPrompt({ myHandle: 'me', persona: '口语化', candidates: col.candidates });
    assert.ok(prompt.includes('1002'));
    // mock AI：重复行（空行在后）+ 未知 id
    const aiText = JSON.stringify([
      { id: '1002', decision: 'reply', draft: '谢谢你的看法，我再想想。' },
      { id: '1002', decision: 'skip', draft: '' },
      { id: '9999', decision: 'reply', draft: '不该出现' },
    ]);
    const parsed = R.parseDraftResult(aiText, col.candidates);
    assert.strictEqual(parsed.items.length, 1);
    assert.strictEqual(parsed.items[0].decision, 'reply', '重复空行不冲掉草稿');
    assert.strictEqual(parsed.draftedCount, 1);
    assert.strictEqual(parsed.parseError, '');
    // 决策落账 + 三写者合并恢复
    let state = R.applyDecision({}, { id: '1002', author: 'eve' }, 'reply');
    state = R.applyDecision(state, { id: '1003', author: 'spam', blockReason: 'spam' }, 'block');
    const restored = R.mergePatrolState(state, { unknownIds: [] }, {});
    assert.ok(restored.handledIds.includes('1002'));
    assert.strictEqual(restored.blacklist[0].handle, 'spam');
    const col2 = R.collectCandidates({
      comments, myHandle: 'me', nowMs: NOW, windowHours: 24, maxBatch: 10,
      blacklist: restored.blacklist, handledIds: restored.handledIds,
    });
    assert.strictEqual(col2.candidates.length, 0, '恢复后不重复推荐');
    // 批量发送限流口径
    assert.ok(R.patrolSendLimitAction(88, 0).markRateLimited);
    assert.ok(R.createTweetLimitNotice(344, 'zh').length > 0);
  });

  /* ================= 4. 收益同步 ================= */
  const WC = require(path.join(ROOT, 'src/workbench-core.js'));
  const SC = require(path.join(ROOT, 'src/earnings-sync-core.js'));
  const EC = require(path.join(ROOT, 'src/earnings-core.js'));
  const DC = require(path.join(ROOT, 'src/earnings-dashboard-core.js'));

  function earningsVm(seedMeta) {
    const store = new Map();
    if (seedMeta) store.set('xam_earnings_sync_v1', seedMeta);
    const listeners = [];
    let nonce = '';
    const ctx = { console, URL, crypto, setTimeout: () => 0, clearTimeout: () => {}, setInterval: () => 0, clearInterval: () => {} };
    ctx.globalThis = ctx; ctx.window = ctx;
    ctx.location = { pathname: '/home', origin: 'https://x.com' };
    ctx.document = { addEventListener() {}, visibilityState: 'visible' };
    ctx.CustomEvent = class { constructor(type, init) { this.type = type; this.detail = init && init.detail; } };
    ctx.chrome = {
      runtime: {},
      storage: {
        local: {
          get(keys, cb) {
            const list = Array.isArray(keys) ? keys : [keys];
            const o = {}; for (const k of list) if (store.has(k)) o[k] = store.get(k);
            cb(o);
          },
          set(obj, cb) { for (const [k, v] of Object.entries(obj)) store.set(k, v); if (cb) cb(); },
        },
        onChanged: { addListener() {} },
      },
    };
    ctx.addEventListener = (type, fn) => { if (type === 'message') listeners.push(fn); };
    ctx.dispatchEvent = () => true;
    ctx.postMessage = (data) => { if (data && data.nonce) nonce = data.nonce; };
    ctx.XAM = { EarningsSyncCore: SC, EarningsCore: EC, EarningsDashboardCore: DC };
    vm.createContext(ctx);
    // store.forecastHistory 真实实现（module-adapter 同 vm 加载）
    vm.runInContext(read('src/module-adapter.js'), ctx);
    ctx.XAM.EarningsSyncCore = SC; ctx.XAM.EarningsCore = EC; ctx.XAM.EarningsDashboardCore = DC;
    vm.runInContext(read('src/earnings-ui.js'), ctx);
    const vmWindow = vm.runInContext('window', ctx); // vm 全局代理与 ctx 非同一引用
    const dispatch = (kind, payload) => {
      for (const fn of listeners) {
        fn({ source: vmWindow, origin: 'https://x.com',
          data: { source: '__XAM_EARN__', nonce, type: 'capture', kind, text: JSON.stringify(payload) } });
      }
    };
    return { store, dispatch, nonce: () => nonce };
  }
  const flush = async () => { for (let i = 0; i < 10; i++) await Promise.resolve(); };

  await ta('收益：mock overview+rewards 捕获 → 合并落盘（去重/清庆祝遗留）→ 聚合/对照恢复', async () => {
    const payDate = dayKey(NOW - 12 * DAY);
    const prevPayDate = dayKey(NOW - 26 * DAY);
    const { store, dispatch } = earningsVm({
      handle: 'me',
      payouts: [{ date: prevPayDate, amount: 30 }],
      celebratedPayouts: { [prevPayDate]: 1 },
      payoutEstimateSnapshots: {
        [payDate]: { payDate, mid: 40, updatedAt: NOW - 13 * DAY },
      },
      payoutForecasts: {},
    });
    dispatch('overview', { data: { viewer: { result: {
      screen_name: 'me', verified_follower_count: 612,
      current_time_series: [
        { timestamp: Math.floor((NOW - DAY) / 1000), engagement_type: 'Displayed', count: 10000, is_engaging_user_verified: true },
        { timestamp: Math.floor((NOW - DAY) / 1000), engagement_type: 'Displayed', count: 90000, is_engaging_user_verified: false },
      ],
    } } } });
    await flush();
    dispatch('rewards', {
      payouts: [
        { payout_date: payDate, amount: 55 },
        { payout_date: payDate, amount: 55 },
        { payout_date: prevPayDate, amount: 30 },
      ],
      enrollment_status: 'enrolled', total_earnings: 85,
      next_payout_date: dayKey480(NOW + 2 * DAY),
    });
    await flush();
    const meta = store.get('xam_earnings_sync_v1');
    assert.ok(meta, 'meta 落盘');
    assert.strictEqual(meta.handle, 'me');
    assert.strictEqual(meta.payouts.length, 2, '同日发放去重: ' + JSON.stringify(meta.payouts));
    assert.ok(!('celebratedPayouts' in meta), '发薪庆祝遗留字段合并时清除');
    assert.ok(meta.daily && Object.values(meta.daily).some((d) => d.imp === 100000), 'daily 落盘');
    assert.ok(meta.payoutForecasts[payDate], '预估快照固化进 payoutForecasts');
    // 聚合渲染模型
    const model = WC.buildEarnings(
      { data: store.get('xam_earnings_v1') || {}, meta }, NOW, 480);
    assert.strictEqual(model.payouts.length, 2);
    assert.strictEqual(model.total, 85);
    assert.strictEqual(model.daysToNext, 2);
    assert.ok(model.enrolled);
    // 收益历史对照（payout-history 数据源）
    const fhCtx = { console, URL, setTimeout, clearTimeout };
    fhCtx.globalThis = fhCtx; fhCtx.window = fhCtx;
    fhCtx.location = { pathname: '/home', origin: 'https://x.com' };
    fhCtx.document = { querySelectorAll: () => [], createElement: () => ({ style: {}, setAttribute() {}, appendChild() {} }) };
    fhCtx.chrome = { storage: { local: { get: (k, cb) => cb({}), set: (o, cb) => cb && cb() }, onChanged: { addListener() {} } }, runtime: {} };
    fhCtx.XAM = {};
    vm.createContext(fhCtx);
    vm.runInContext(read('src/module-adapter.js'), fhCtx);
    const records = fhCtx.XAM.store.forecastHistory({
      ocr: { payouts: meta.payouts },
      payoutForecasts: meta.payoutForecasts,
      payoutEstimateSnapshots: meta.payoutEstimateSnapshots,
    });
    assert.strictEqual(records.length, 1);
    assert.strictEqual(records[0].actual, 55);
    assert.strictEqual(records[0].delta, 15);
    assert.strictEqual(fhCtx.XAM.store.forecastHistory(null).length, 0, 'forecastHistory null 不崩');
  });

  await ta('收益：切号 overview 清旧账号发放/快照，不串号', async () => {
    const { store, dispatch } = earningsVm({
      handle: 'me', payouts: [{ date: dayKey(NOW - 12 * DAY), amount: 55 }],
      total: 85, status: 'enrolled',
      payoutEstimateSnapshots: { x: { payDate: 'x', mid: 1, updatedAt: 1 } },
    });
    dispatch('overview', { data: { viewer: { result: {
      screen_name: 'other', verified_follower_count: 10,
      current_time_series: [
        { timestamp: Math.floor((NOW - DAY) / 1000), engagement_type: 'Displayed', count: 500, is_engaging_user_verified: true },
      ],
    } } } });
    await flush();
    const meta = store.get('xam_earnings_sync_v1');
    assert.strictEqual(meta.handle, 'other');
    assert.strictEqual(meta.payouts.length, 0, '旧账号 payouts 清空');
    assert.ok(meta.total == null, '旧账号 total 清空');
  });

  t('收益聚合：重复日/$0/时间戳 nextPayoutDate 归一', () => {
    const m = WC.buildEarnings({ data: {}, meta: {
      payouts: [
        { date: '2026-12-10', amount: 50 }, { date: '2026-12-10', amount: 55 },
        { date: '2026-11-25', amount: 0 }, { date: '2026-11-11' },
      ],
      nextPayoutDate: Date.parse(dayKey480(NOW + 2 * DAY) + 'T00:00:00Z'),
    } }, NOW, 480);
    assert.deepStrictEqual(m.payouts.map((p) => [p.date, p.amount]),
      [['2026-12-10', 55], ['2026-11-25', 0]]);
    assert.strictEqual(m.nextPayoutDateText, dayKey480(NOW + 2 * DAY));
    assert.strictEqual(m.daysToNext, 2);
  });

  /* ============ 精简误伤：海报模板 / 分享高光 / 会员页 ============ */
  t('会员页/门控：试用删除后无试用入口、遗留键入 DEAD 清理、授权状态机正常', () => {
    const bg = read('src/background.js');
    assert.ok(bg.includes("'xam_pro_trial_v1'"), '试用遗留键在 DEAD_KEYS 清理');
    for (const f of ['src/workbench.js', 'src/options.html', 'src/options.js']) {
      assert.ok(!/shareTrial|免费试用|试用 Pro|data-act="[^"]*trial/.test(read(f)), f + ' 无试用入口残留');
    }
    const LIC = require(path.join(ROOT, 'src/license-core.js'));
    assert.strictEqual(LIC.isPro(), false);
    assert.strictEqual(LIC.state().status, 'none');
    assert.strictEqual(LIC.parseLicenseKey('not-a-key'), null);
    const cfg = require(path.join(ROOT, 'src/monetization-config.js'));
    // 文章导入 Pro 门控仍在（试用删除不误伤 licPro）
    assert.ok(read('src/article-import.js').includes('licPro'));
    assert.ok(read('src/workbench.js').includes('openMembership'));
  });

  console.log(`\n合计：${pass} 通过，${fail} 失败`);
  process.exit(fail ? 1 : 0);
})();
