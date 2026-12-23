'use strict';
/* 0.1.36 深度解读+分享高光质量深挖回归（A路）：
 * 无Key三语引导/Pro缓存free口径/并发去重与保存串行/读失败不清历史/
 * 存储字节预算与配额减半/长图长词硬断行/高光无同步时刻诚实降级。 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
let pass = 0, fail = 0;
function t(name, fn) {
  try { fn(); pass++; console.log('  ✓ ' + name); }
  catch (e) { fail++; console.log('  ✗ ' + name + ' → ' + (e && e.message)); }
}
async function ta(name, fn) {
  try { await fn(); pass++; console.log('  ✓ ' + name); }
  catch (e) { fail++; console.log('  ✗ ' + name + ' → ' + (e && e.message)); }
}

const deep = require(path.join(root, 'src/pro/post-deep-read/index.js'));
globalThis.XAM.proUi = { badge: '<sup>Pro</sup>' };
globalThis.XAM.view = { esc: (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;') };
const post = { id: '1234567890', authorHandle: 'alice', authorName: 'Alice', avatar: '', text: '先说结论：工具越强，判断越贵。' };
const good = JSON.stringify({
  insight: '判断力稀缺', postSummary: '摘要', sourceQuote: '工具越强，判断越贵',
  branches: ['opening', 'structure', 'discussion', 'writingAngle'].map((k) => ({ key: k, points: ['甲', '乙'] })),
  analysis: [[{ text: '分析段落。', sourceId: post.id }]],
});
function makeHost(overrides = {}) {
  const store = new Map();
  const host = {
    lang: () => 'zh', isDark: () => false, activeAccount: () => 'me',
    membership: { active: () => false, verify: async () => false, open: () => null },
    local: {
      get(keys, cb) { const o = {}; for (const k of keys) if (store.has(k)) o[k] = store.get(k); cb(o); },
      set(obj, cb) { for (const [k, v] of Object.entries(obj)) store.set(k, v); if (cb) cb(); },
    },
    extract: () => ({ ...post, authorAvatar: '', mediaItems: [] }),
    fetchPostComments: async () => ({ ok: true, tweets: [{ ...post, authorAvatar: '' }] }),
    generateAi: async () => ({ ok: true, text: good }),
    redraw: () => {}, openAiSettings: () => {},
    deepReadWriting: { choices: async () => ({ voices: [{ id: 'self' }], activeId: 'self', handle: 'me', avatar: '' }) },
    ...overrides,
  };
  host._store = store;
  return host;
}
const KEY = 'xam_deep_read_v1:me';

(async () => {
  console.log('0.1.36 深度解读+分享高光深挖');

  await ta('无 Key/地址不合法三语原文都识别为 ai_not_configured（去配置引导）', async () => {
    for (const msg of ['未设置 API Key', 'No API key set', 'API キーが未設定です',
      'AI 接口地址不合法（须为 https，本机调试可用 localhost）',
      'Invalid AI API address (https required; localhost allowed for local debugging)',
      'AI API のアドレスが不正です（https 必須。ローカルデバッグでは localhost 可）']) {
      const tool = deep.create(makeHost({ generateAi: async () => ({ ok: false, error: msg }) }));
      assert.strictEqual((await tool.assistant('open', post.id, () => true)).code, 'ai_not_configured', msg);
    }
    const other = deep.create(makeHost({ generateAi: async () => ({ ok: false, error: 'HTTP 429 限流' }) }));
    assert.strictEqual((await other.assistant('open', post.id, () => true)).code, 'ai_failed');
  });

  await ta('Pro 缓存/历史 get 不误标 free（徽章口径）', async () => {
    const host = makeHost({ membership: { active: () => true, verify: async () => true, open: () => null } });
    const tool = deep.create(host);
    const first = await tool.assistant('open', post.id, () => true);
    const cached = await tool.assistant('open', post.id, () => true);
    const got = await tool.assistant('get', first.entry.key, () => true);
    assert.strictEqual(first.free, false);
    assert.strictEqual(cached.free, false); assert.strictEqual(cached.entry.free, false);
    assert.strictEqual(got.free, false); assert.strictEqual(got.entry.free, false);
  });

  await ta('并发同帖只发一次 AI 调用（重复点击不重复计费）', async () => {
    let calls = 0;
    const host = makeHost({ generateAi: async () => { calls++; await new Promise((r) => setTimeout(r, 30)); return { ok: true, text: good }; } });
    const tool = deep.create(host);
    const [a, b] = await Promise.all([tool.assistant('open', post.id, () => true), tool.assistant('open', post.id, () => true)]);
    assert.strictEqual(calls, 1);
    assert.ok(a.ok && b.ok);
  });

  await ta('并发不同帖保存串行化不丢条目（异步 storage）', async () => {
    const store = new Map();
    const postB = { ...post, id: '1234567899' };
    const host = makeHost({
      local: {
        get(keys, cb) { setTimeout(() => { const o = {}; for (const k of keys) if (store.has(k)) o[k] = store.get(k); cb(o); }, 5); },
        set(obj, cb) { setTimeout(() => { for (const [k, v] of Object.entries(obj)) store.set(k, v); if (cb) cb(); }, 10); },
      },
      extract: () => null,
      fetchPostComments: async (id) => ({ ok: true, tweets: [{ ...(id === post.id ? post : postB), authorAvatar: '' }] }),
    });
    const tool = deep.create(host);
    await Promise.all([tool.assistant('open', post.id, () => true), tool.assistant('open', postB.id, () => true)]);
    assert.strictEqual(store.get(KEY).entries.length, 2);
  });

  await ta('storage 读失败不清既有历史（保存跳过、list 诚实报错）', async () => {
    const host = makeHost({ membership: { active: () => true, verify: async () => true, open: () => null } });
    const tool = deep.create(host);
    await tool.assistant('open', post.id, () => true);
    assert.strictEqual(host._store.get(KEY).entries.length, 1);
    globalThis.chrome = { runtime: { lastError: { message: 'IO error' } } };
    try {
      const postB = { ...post, id: '1234567899' };
      const failing = { get: (keys, cb) => cb({}), set: host.local.set };
      const tool2 = deep.create(makeHost({
        local: failing, membership: host.membership,
        extract: () => ({ ...postB, authorAvatar: '', mediaItems: [] }),
        fetchPostComments: async () => ({ ok: true, tweets: [{ ...postB, authorAvatar: '' }] }),
      }));
      const list = await tool2.assistant('list', {}, () => true);
      assert.strictEqual(list.code, 'request_failed');
      await tool2.assistant('open', postB.id, () => true);
      assert.deepStrictEqual(host._store.get(KEY).entries.map((e) => e.post.id), [post.id]);
    } finally { delete globalThis.chrome; }
  });

  await ta('存储字节预算淘汰最旧 + 配额拒写减半重试保新条目', async () => {
    const host = makeHost();
    const bigText = '长'.repeat(4000);
    const bigJson = JSON.stringify({
      insight: '洞'.repeat(160), postSummary: '摘'.repeat(320), sourceQuote: '长'.repeat(80),
      branches: ['opening', 'structure', 'discussion', 'writingAngle'].map((k) => ({ key: k, points: Array(4).fill('点'.repeat(200)) })),
      analysis: Array.from({ length: 4 }, () => Array.from({ length: 6 }, () => ({ text: '析'.repeat(800), sourceId: '' }))),
    });
    const olds = Array.from({ length: 60 }, (_, i) => {
      const p = { ...post, id: String(3000000000 + i), text: bigText };
      return deep.validEntry({
        lang: 'zh', savedAt: 1000 + i, post: { ...p, kind: 'post' },
        result: deep.parseAnalysis(bigJson, p, [p]),
      });
    }).filter(Boolean);
    assert.strictEqual(olds.length, 60);
    host._store.set(KEY, { entries: olds });
    const tool = deep.create(host);
    const res = await tool.assistant('open', post.id, () => true);
    assert.ok(res.ok);
    const saved = host._store.get(KEY).entries;
    const bytes = new TextEncoder().encode(JSON.stringify(saved)).length;
    assert.ok(bytes <= 2000000, 'bytes=' + bytes);
    assert.strictEqual(saved[0].post.id, post.id);
    assert.ok(saved.length < 61, '应淘汰最旧, got ' + saved.length);
    // 配额拒写：set 前两次报 lastError，减半重试后成功（先垫足条目数）
    const seed = Array.from({ length: 12 }, (_, i) => {
      const p = { ...post, id: String(4000000000 + i) };
      return deep.validEntry({
        lang: 'zh', savedAt: 5000 + i, post: { ...p, kind: 'post' },
        result: deep.parseAnalysis(good, p, [p]),
      });
    }).filter(Boolean);
    assert.strictEqual(seed.length, 12);
    host._store.set(KEY, { entries: seed });
    let attempts = 0;
    const quotaLocal = {
      get: host.local.get,
      set(obj, cb) {
        attempts++;
        if (attempts <= 2) { globalThis.chrome = { runtime: { lastError: { message: 'QUOTA_BYTES' } } }; cb(); delete globalThis.chrome; return; }
        host.local.set(obj, cb);
      },
    };
    const tool2 = deep.create(makeHost({ local: quotaLocal, extract: () => ({ ...post, id: '1234567898', authorAvatar: '', mediaItems: [] }),
      fetchPostComments: async () => ({ ok: true, tweets: [{ ...post, id: '1234567898', authorAvatar: '' }] }) }));
    const res2 = await tool2.assistant('open', '1234567898', () => true);
    assert.ok(res2.ok && attempts === 3, 'attempts=' + attempts);
    assert.ok(host._store.get(KEY).entries.some((e) => e.post.id === '1234567898'));
  });

  await ta('历史读出去重/排序/未来时间戳钳制', async () => {
    const host = makeHost({ membership: { active: () => true, verify: async () => true, open: () => null } });
    const mk = (savedAt) => deep.validEntry({ lang: 'zh', savedAt, post: { ...post, kind: 'post' }, result: deep.parseAnalysis(good, post, [post]) });
    const future = mk(Date.now() + 86400000 * 365);
    assert.ok(future.savedAt <= Date.now());
    host._store.set(KEY, { entries: [mk(1000), mk(2000), future] });
    const tool = deep.create(host);
    const list = await tool.assistant('list', {}, () => true);
    assert.ok(list.ok && list.rows.length === 1, JSON.stringify(list.rows));
  });

  await ta('长帖超 4000 字头+尾采样带省略号（文末结论不丢）', async () => {
    const longPost = { ...post, text: '先说结论：工具越强，判断越贵。' + '中'.repeat(5000) + '文末结论在此。' };
    const host = makeHost({
      extract: () => null,
      fetchPostComments: async () => ({ ok: true, tweets: [{ ...longPost, authorAvatar: '' }] }),
    });
    const tool = deep.create(host);
    const res = await tool.assistant('open', post.id, () => true);
    assert.ok(res.ok, JSON.stringify(res).slice(0, 200));
    assert.ok(res.entry.post.text.includes('…'));
    assert.ok(res.entry.post.text.endsWith('文末结论在此。'));
    assert.ok([...res.entry.post.text].length <= 4005);
  });

  t('截断按码点不劈代理对', () => {
    const r = deep.parseAnalysis(JSON.stringify({ ...JSON.parse(good), insight: 'a'.repeat(159) + '😀尾' }), post, [post]);
    assert.ok(r.insight.endsWith('😀'));
    assert.ok(!/[\ud800-\udbff]$/.test(r.insight));
  });

  await ta('重新解读文章 kind 保留（merged 带 kind 不降级帖子）', async () => {
    // refresh 路径 merged={...focal,...update.post}，update.post.kind='article'
    // 且无 isArticle 标记；以 focal 带 kind 走同一 kindOf(merged) 路径验证
    const host = makeHost({
      extract: () => null,
      fetchPostComments: async () => ({ ok: true, tweets: [{ ...post, kind: 'article', authorAvatar: '' }] }),
    });
    const tool = deep.create(host);
    const res = await tool.assistant('open', post.id, () => true);
    assert.ok(res.ok, JSON.stringify(res));
    assert.strictEqual(res.entry.post.kind, 'article');
  });

  await ta('长图超长无空格词硬断行不溢出画布', async () => {
    const lines = [];
    const ctx = () => ({
      font: '', fillStyle: '', strokeStyle: '', lineWidth: 1,
      measureText(txt) { const s = parseFloat(this.font.match(/(\d+)px/)[1]); return { width: [...txt].length * s * 0.55 }; },
      fillText(txt, x) { const s = parseFloat(this.font.match(/(\d+)px/)[1]); lines.push({ x, w: [...txt].length * s * 0.55 }); },
      beginPath() {}, moveTo() {}, lineTo() {}, stroke() {}, arc() {}, fill() {}, roundRect() {}, fillRect() {}, drawImage() {},
    });
    const prevDoc = globalThis.document; const prevImg = globalThis.Image; const prevFile = globalThis.File;
    globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: ctx, toBlob: (cb) => cb({ size: 1 }) }) };
    globalThis.Image = class { set src(v) { setTimeout(() => this.onerror && this.onerror(), 0); } };
    globalThis.File = class { constructor(parts, name) { this.name = name; } };
    try {
      delete require.cache[require.resolve(path.join(root, 'src/pro/post-deep-read/share.js'))];
      require(path.join(root, 'src/pro/post-deep-read/share.js'));
      const entry = {
        post: { id: '123', authorName: 'Alice', authorHandle: 'alice', thumbnail: '', url: 'https://x.com/alice/status/123' },
        result: {
          insight: '标题', postSummary: '摘要 https://example.com/' + 'a'.repeat(120),
          branches: [0, 1, 2, 3].map(() => ({ points: ['要点 ' + 'word'.repeat(40), '短'] })),
          analysis: [[{ text: '分析 ' + 'x'.repeat(300) }]],
        },
      };
      const file = await globalThis.XAM.deepReadShare.longImage(entry, (zh) => zh);
      assert.ok(file);
      assert.ok(lines.length > 10);
      for (const l of lines) assert.ok(l.x + l.w <= 760, 'overflow ' + (l.x + l.w));
    } finally {
      globalThis.document = prevDoc; globalThis.Image = prevImg; globalThis.File = prevFile;
    }
  });

  t('分享高光 null 入参不抛、computeHighlight 无同步时刻诚实降级', () => {
    const hl = require(path.join(root, 'src/store/share-highlights.js'));
    assert.strictEqual(hl.highlight(null, null), null);
    assert.strictEqual(hl.highlight({}, {}), null);
    assert.strictEqual(hl.changeText(null, true), '');
    globalThis.XAM.shareHighlights = hl;
    const poster = require(path.join(root, 'src/share-poster.js'));
    const today = new Date().toISOString().slice(0, 10);
    const end = Date.parse(today + 'T00:00:00Z');
    const daily = {};
    for (let i = 0; i < 14; i++) daily[new Date(end - i * 86400000).toISOString().slice(0, 10)] = { imp: i === 0 ? 10 : 2000, impV: 100 };
    assert.strictEqual(poster.computeHighlight({ daily, trendTotalTo: today, overviewUpdatedAt: null }, 'zh'), null);
    assert.strictEqual(poster.computeHighlight({ daily, trendTotalTo: today, overviewUpdatedAt: 0 }, 'zh'), null);
    const ok = poster.computeHighlight({ daily, trendTotalTo: today, overviewUpdatedAt: Date.now() }, 'zh');
    assert.ok(ok && ok.highlight.to !== today, '末日未完整应排除今天');
  });

  t('share.js choices 失败降级与草稿三语无Key补检（源码钉）', () => {
    const s = read('src/pro/post-deep-read/share.js');
    assert.ok(s.includes('choices 读存储失败'));
    assert.ok(s.includes('API キーが未設定'));
    assert.ok(!s.includes("response?.error?.includes(' ')"));
  });

  console.log(`\n合计：${pass} 通过，${fail} 失败`);
  process.exit(fail ? 1 : 0);
})();
