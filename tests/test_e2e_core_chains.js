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

  /* ================= 2. 帖子深度解读 ================= */
  global.XAM.proUi = { badge: '<sup>Pro</sup>' };
  global.XAM.view = { esc: (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;') };
  const deep = require(path.join(ROOT, 'src/pro/post-deep-read/index.js'));
  const post = { id: '111', authorHandle: 'alice', authorName: 'Alice', text: '结论先行，判断最贵。' };
  const goodJson = JSON.stringify({
    insight: '判断最贵', postSummary: '作者谈判断', sourceQuote: '结论先行',
    branches: ['opening', 'structure', 'discussion', 'writingAngle']
      .map((k) => ({ key: k, points: ['要点一', '要点二'] })),
    analysis: [[{ text: '分析段', sourceId: '222' }]],
  });
  function deepHost(store, overrides = {}) {
    return {
      lang: () => 'zh', isDark: () => false,
      activeAccount: () => 'me', activeHandle: () => 'me',
      membership: { active: () => false, verify: async () => false, open: () => null },
      local: {
        get(keys, cb) { const o = {}; for (const k of keys) if (store.has(k)) o[k] = store.get(k); cb(o); },
        set(obj, cb) { for (const [k, v] of Object.entries(obj)) store.set(k, v); if (cb) cb(); },
      },
      extract: () => ({ ...post }),
      fetchPostComments: async () => ({ ok: true, tweets: [
        post,
        { id: '222', authorHandle: 'bob', authorName: 'Bob', text: '回复一', inReplyToStatusId: '111' },
        { id: '222', authorHandle: 'bob', authorName: 'Bob', text: '回复一重复版', inReplyToStatusId: '111' },
        { id: '223', authorHandle: 'bad-handle!', authorName: 'Eve', text: '坏 handle', inReplyToStatusId: '111' },
        ...Array.from({ length: 6 }, (_, i) => ({
          id: String(230 + i), authorHandle: 'user' + i, authorName: 'U' + i,
          text: '有效回复' + i, inReplyToStatusId: '111',
        })),
      ] }),
      generateAi: async () => ({ ok: true, text: goodJson }),
      redraw: () => {}, settings: () => ({}), send: async () => null,
      copy: async () => true, getPortal: () => null, openAiSettings: () => {},
      deepReadWriting: { choices: async () => ({ voices: [{ id: 'self' }], activeId: 'self', handle: 'me', avatar: '' }) },
      ...overrides,
    };
  }

  await ta('深度解读：采集去重/坏 handle 不占名额 → AI → 落盘 → 新实例恢复不重调 AI', async () => {
    const store = new Map();
    let prompt = '';
    const tool = deep.create(deepHost(store, {
      generateAi: async (p) => { prompt = p; return { ok: true, text: goodJson }; },
    }));
    const res = await tool.assistant('open', post.id, () => true);
    assert.ok(res.ok && res.saved === true, JSON.stringify(res).slice(0, 200));
    const srcIds = res.entry.result.sources.map((s) => s.id);
    assert.strictEqual(new Set(srcIds).size, srcIds.length, 'sources 无重复: ' + srcIds);
    assert.ok(!srcIds.includes('223'), '坏 handle 回复不进 sources');
    assert.strictEqual(srcIds.length, 7, '原帖+6 有效回复（坏 handle 不占名额）: ' + srcIds);
    assert.strictEqual((prompt.match(/"id":"222"/g) || []).length, 1, 'prompt 不重复喂同一回复');
    // 渲染
    const html = deep.mapHtml(res.entry.result, (zh) => zh, global.XAM.view.esc);
    assert.ok(html.includes('判断最贵') && html.includes('开头'));
    // 恢复：新实例同 store，AI 抛错也不应被调用
    let calls = 0;
    const tool2 = deep.create(deepHost(store, {
      generateAi: async () => { calls++; return { ok: false, error: 'x' }; },
    }));
    const cached = await tool2.assistant('open', post.id, () => true);
    assert.ok(cached.ok && calls === 0, '缓存恢复');
    // 历史门控：非 Pro 锁、Pro 可读（试用删除后门控不变）
    assert.strictEqual((await tool2.assistant('list', {}, () => true)).code, 'subscription_inactive');
    const pro = deep.create(deepHost(store, {
      membership: { active: () => true, verify: async () => true, open: () => null },
    }));
    const list = await pro.assistant('list', {}, () => true);
    assert.ok(list.ok && list.rows.length === 1);
  });

  await ta('深度解读：AI 失败不落盘、在途清理后重试可成功', async () => {
    const store = new Map();
    let n = 0;
    const tool = deep.create(deepHost(store, {
      generateAi: async () => (++n === 1
        ? { ok: false, error: 'HTTP 500' } : { ok: true, text: goodJson }),
    }));
    assert.strictEqual((await tool.assistant('open', post.id, () => true)).code, 'ai_failed');
    assert.strictEqual(store.size, 0, '失败不落盘');
    const retry = await tool.assistant('open', post.id, () => true);
    assert.ok(retry.ok && n === 2, '重试成功');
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
    // store.forecastHistory 真实实现（store-adapter 同 vm 加载）
    vm.runInContext(read('src/store-adapter.js'), ctx);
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
    vm.runInContext(read('src/store-adapter.js'), fhCtx);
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

  /* ================= 5. 通知升级 ================= */
  function fakeEl(props) {
    return Object.assign({
      children: [], dataset: {}, style: {},
      querySelector: () => null, querySelectorAll: () => [],
      hasAttribute: () => false, setAttribute() {},
      appendChild(c) { c.parentNode = this; this.children.push(c); return c; },
      remove() {
        this.removed = true;
        const i = this.parentNode && this.parentNode.children.indexOf(this);
        if (i >= 0) this.parentNode.children.splice(i, 1);
      },
      attachShadow() { this.shadowRoot = { innerHTML: '', querySelector: () => null }; return this.shadowRoot; },
    }, props || {});
  }
  t('通知：mock 通知响应捕获 → DOM fixture 扫描挂徽章/指标行 → 重扫幂等 → 关开关', () => {
    const ctx = { console, URL, setTimeout, clearTimeout };
    ctx.globalThis = ctx; ctx.window = ctx;
    ctx.location = { pathname: '/notifications' };
    const headerMsg = fakeEl({ textContent: '某人 喜欢了你的帖子' });
    const timeEl = fakeEl({ dateTime: new Date(NOW).toISOString() });
    const header = fakeEl({ children: [headerMsg], firstChild: headerMsg, firstElementChild: headerMsg });
    timeEl.closest = () => header;
    const cover = fakeEl({ querySelector: () => null, nextElementSibling: null });
    const card = fakeEl({}); cover.parentElement = card;
    const row = fakeEl({
      contains: () => true,
      querySelector: (sel) => sel.startsWith('time') ? timeEl
        : sel.includes('article-cover') ? cover : null,
    });
    ctx.document = {
      querySelectorAll: (sel) => sel.includes('notification') ? [row] : [],
      createElement: () => fakeEl({}),
    };
    ctx.XAM = {
      copilot: {
        parseStatusHref: (href) => {
          const m = /\/status\/(\d+)/.exec(String(href || ''));
          return m ? { id: m[1], url: href } : null;
        },
        restrictedPost: () => false,
      },
      view: { formatFeedViewCount: (v) => String(v) },
    };
    vm.createContext(ctx);
    vm.runInContext(read('src/store/notification-parent/velocity.js'), ctx);
    let targets = null;
    const host = {
      metadata: (id) => ({ id, isArticle: true, articleTitle: '标题', mediaItems: [],
        observedCounts: { replies: 3, retweets: 4, likes: 5, views: 6000 }, quoteCount: 2 }),
      notificationMetrics: () => null,
      settings: () => ({ feedVelocityBadge: true }),
      lang: () => 'zh', isDark: () => false,
      renderVelocity: (x) => { targets = x; },
    };
    const tool = ctx.XAM.feedTools[0](host);
    // 畸形响应不抛、不拖垮同批
    tool.captureNotifications(null);
    tool.captureNotifications({ data: { viewer_v2: { user_results: { result: {
      notification_timeline: { timeline: { instructions: [null, { entries: [null, { content: { itemContent: {
        itemType: 'TimelineNotification', timestamp_ms: NOW,
        rich_message: { text: '某人 喜欢了你的帖子' },
        notification_url: { url: 'https://x.com/i/status/123' },
        template: { target_objects: [{ tweet_results: { result: { rest_id: '123' } } }] },
      } } }] }] } },
    } } } } });
    tool.scan();
    assert.ok(targets && targets.length === 1 && targets[0].linkInfo.id === '123');
    assert.strictEqual(card.children.length, 1, '文章指标行挂载');
    assert.ok(card.children[0].shadowRoot.innerHTML.includes('转发 6'));
    tool.scan();
    assert.strictEqual(card.children.length, 1, '重扫不重复挂载');
    host.settings = () => ({ feedVelocityBadge: false });
    targets = null;
    tool.scan();
    assert.strictEqual(targets, null, '关流速开关不挂徽章');
    tool.resetFeed();
    assert.strictEqual(card.children.length, 0, 'resetFeed 清理指标行');
  });

  t('通知：显示方式设置归一 + 人物卡设置渲染（cards/native）', () => {
    const setCtx = { console, setTimeout, clearTimeout,
      chrome: { storage: { local: {}, onChanged: { addListener() {} } }, runtime: {} } };
    setCtx.globalThis = setCtx; setCtx.window = setCtx; setCtx.self = setCtx;
    vm.createContext(setCtx);
    vm.runInContext(read('src/settings.js'), setCtx);
    const SET = setCtx.XAM.settings;
    assert.strictEqual(SET.normSettings({}).notificationPeopleStyle, 'cards');
    assert.strictEqual(SET.normSettings({ notificationPeopleStyle: 'bogus' }).notificationPeopleStyle, 'cards');
    const ctx2 = { console, URL, setTimeout, clearTimeout };
    ctx2.globalThis = ctx2; ctx2.window = ctx2;
    ctx2.location = { pathname: '/notifications' };
    ctx2.document = { querySelectorAll: () => [], createElement: () => fakeEl({}) };
    ctx2.XAM = {
      view: { L: (zh) => zh, ICONS: { verified: '' }, fmtCount: (v) => String(v == null ? '—' : v) },
      notificationActions: { menu() {}, follow() {}, openProfile() {}, claim() {}, profileFollow: () => ({}) },
      authorCardFormat: require(path.join(ROOT, 'src/author-card-format.js')),
    };
    vm.createContext(ctx2);
    vm.runInContext(read('src/store/notification-people/index.js'), ctx2);
    for (const mode of ['cards', 'native']) {
      const html = ctx2.XAM.notificationPeople.renderSetting({ notificationPeopleStyle: mode });
      assert.ok(html.includes('通知显示方式') && html.includes('data-v="' + mode + '"'), mode);
    }
  });

  /* ============ 精简误伤：海报模板 / 分享高光 / 会员页 ============ */
  t('海报：模板只剩 shock/flex，已选被删模板回退 shock，曝光卡同口径', () => {
    global.XAM = global.XAM || {};
    require(path.join(ROOT, 'src/store/share-highlights.js'));
    delete require.cache[require.resolve(path.join(ROOT, 'src/share-poster.js'))];
    const SP = require(path.join(ROOT, 'src/share-poster.js'));
    assert.deepStrictEqual(SP.TEMPLATE_META.map((x) => x.id), ['shock', 'flex']);
    for (const data of [
      {},
      { enrolled: true, total: 123, periodVerified: 500000, nextEst: 45 },
      { enrolled: false, trendSum: 123456 },
    ]) {
      const ts = SP.buildTemplates(data, 'zh');
      assert.deepStrictEqual(ts.map((x) => x.id), ['shock', 'flex']);
      assert.ok(ts.every((x) => x.text && x.icon), '文案+mood 图齐全');
      assert.strictEqual(SP.orderTemplates(ts, 'hype')[0].id, 'shock', '被删模板回退首位');
      assert.strictEqual(SP.orderTemplates(ts, 'flex')[0].id, 'flex');
    }
    const daily = {};
    for (let i = 0; i < 14; i++) {
      daily[dayKey(Date.UTC(2026, 11, 8 + i))] = { imp: 10000 + i * 1000, impV: 1000 + i * 200 };
    }
    const hl = SP.computeHighlight(
      { daily, trendTotalTo: '2026-12-21', overviewUpdatedAt: Date.parse('2026-12-22T12:00:00Z') }, 'zh');
    assert.ok(hl && hl.highlightSentence.includes('53.8%'), '分享高光计算');
    assert.strictEqual(SP.computeHighlight({ daily, trendTotalTo: '2026-12-21' }, 'zh'), null,
      '无同步时刻不高光编数');
    const exposure = SP.collectExposure({ daily, displayName: 'Me', handle: 'me' }, null, 'zh');
    assert.deepStrictEqual(SP.exposureTemplates(exposure, 'zh').map((x) => x.id), ['shock', 'flex']);
    // workbench 曝光明细分享文案 SHARE_MOODS 非海报模板，8 情绪保留且互异
    const copies = WC.SHARE_MOODS.map((m) => WC.shareCopy(m.id, { total: 1000, verified: 100 }, 'zh'));
    assert.strictEqual(new Set(copies).size, 8);
  });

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
    assert.strictEqual(cfg.tierOf('post-deep-read'), 'limited');
    // 文章导入 Pro 门控仍在（试用删除不误伤 licPro）
    assert.ok(read('src/article-import.js').includes('licPro'));
    assert.ok(read('src/workbench.js').includes('openMembership'));
  });

  t('payout-history：精灵 SVG 共用保留、openHistory 空记录不崩（无 DOM 早退）', () => {
    const PH = require(path.join(ROOT, 'src/payout-history.js'));
    for (const mode of ['celebrate', 'calibrate', 'wand', 'coin', 'checking']) {
      assert.ok(PH.spiritSvgMarkup(mode).includes('<svg'), mode);
    }
    PH.openHistory(null);
    PH.openHistory([{ date: '2026-12-10', estimated: 40, actual: 55, delta: 15, deltaPct: 0.375 }]);
    assert.strictEqual(PH.isOpen(), false, 'Node 无 DOM 不挂载');
  });

  console.log(`\n合计：${pass} 通过，${fail} 失败`);
  process.exit(fail ? 1 : 0);
})();
