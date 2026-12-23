'use strict';
/* 0.1.36 帖子深度解读对齐回归：入口/数据流/解析渲染/门控/manifest/i18n。
 * 原版服务端生成，咱们本地 BYOK + 本地缓存（偏离见模块头注）。 */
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
globalThis.XAM.proUi = { badge: '<sup class="xam-pro-corner">Pro</sup>' };
globalThis.XAM.view = { esc: (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;') };
const post = { id: '1234567890', authorHandle: 'alice', authorName: 'Alice', avatar: '', text: '先说结论：工具越强，判断越贵。后面展开三点。' };
const reply = { id: '1234567891', authorHandle: 'bob', authorName: 'Bob', avatar: '', text: '同意，判断力才是瓶颈。' };
const goodJson = JSON.stringify({
  insight: '判断力比工具更稀缺',
  postSummary: '作者认为工具变强后判断更重要',
  sourceQuote: '工具越强，判断越贵',
  branches: [
    { key: 'opening', points: ['结论先行', '短句钩子'] },
    { key: 'structure', points: ['总分结构', '三点展开'] },
    { key: 'discussion', points: ['易引发站队', '评论补充案例'] },
    { key: 'writingAngle', points: ['写自己的判断清单', '对比工具流'] },
  ],
  analysis: [[{ text: '开头直接给结论，评论区也认同判断力是瓶颈。', sourceId: reply.id }]],
});

function makeHost(overrides = {}) {
  const store = new Map();
  const host = {
    lang: () => 'zh',
    isDark: () => false,
    activeAccount: () => 'me',
    activeHandle: () => 'me',
    membership: { active: () => false, verify: async () => false, open: () => null },
    local: {
      get(keys, cb) { const out = {}; for (const k of keys) if (store.has(k)) out[k] = store.get(k); cb(out); },
      set(obj, cb) { for (const [k, v] of Object.entries(obj)) store.set(k, v); if (cb) cb(); },
    },
    extract: () => ({ ...post, authorAvatar: '', mediaItems: [] }),
    fetchPostComments: async () => ({ ok: true, tweets: [
      { ...post, authorAvatar: '' },
      { ...reply, authorAvatar: '', inReplyToStatusId: post.id },
      { id: '1234567892', authorHandle: 'eve', authorName: 'Eve', text: '无关楼中楼', inReplyToStatusId: reply.id },
    ] }),
    generateAi: async () => ({ ok: true, text: goodJson }),
    redraw: () => {},
    settings: () => ({}),
    send: async () => null,
    copy: async () => true,
    getPortal: () => null,
    openAiSettings: () => {},
    deepReadWriting: { choices: async () => ({ voices: [{ id: 'self' }], activeId: 'self', handle: 'me', avatar: '' }) },
    ...overrides,
  };
  host._store = store;
  return host;
}

(async () => {
  console.log('0.1.36 帖子深度解读');

  t('commentIds 只取直接回复、去重、封顶 6', () => {
    const tweets = [
      { id: post.id, inReplyToStatusId: '', text: 'x' },
      { id: '11', inReplyToStatusId: post.id, text: 'a' },
      { id: '11', inReplyToStatusId: post.id, text: 'a' },
      { id: '12', inReplyToStatusId: '11', text: '楼中楼' },
      { id: '13', inReplyToStatusId: post.id, text: '  ' },
      { id: '14', inReplyToStatusId: post.id, text: 'b', protected: true },
      ...Array.from({ length: 8 }, (_, i) => ({ id: String(100 + i), inReplyToStatusId: post.id, text: 'r' + i })),
    ];
    const ids = deep.commentIds(tweets, post.id);
    assert.strictEqual(ids.length, 6);
    assert.strictEqual(ids[0], '11');
    assert.ok(!ids.includes('12') && !ids.includes('13') && !ids.includes('14'));
  });

  t('imageUrl 只放行 pbs.twimg.com https 无凭据', () => {
    assert.strictEqual(deep.imageUrl('https://pbs.twimg.com/media/a.jpg'), 'https://pbs.twimg.com/media/a.jpg');
    assert.strictEqual(deep.imageUrl('http://pbs.twimg.com/media/a.jpg'), '');
    assert.strictEqual(deep.imageUrl('https://evil.example/a.jpg'), '');
    assert.strictEqual(deep.imageUrl('https://user:pass@pbs.twimg.com/a.jpg'), '');
    assert.strictEqual(deep.imageUrl('javascript:alert(1)'), '');
  });

  t('parseAnalysis 成功解析并校验 sourceId/引文', () => {
    const r = deep.parseAnalysis('```json\n' + goodJson + '\n```', post, [post, reply]);
    assert.ok(r);
    assert.strictEqual(r.branches.length, 4);
    assert.strictEqual(r.analysis[0][0].sourceId, reply.id);
    const bad = JSON.parse(goodJson);
    bad.sourceQuote = '原文里没有这句';
    bad.analysis = [[{ text: 'x', sourceId: '999999' }]];
    const r2 = deep.parseAnalysis(JSON.stringify(bad), post, [post, reply]);
    assert.ok(r2.sourceQuote.startsWith('先说结论'));
    assert.strictEqual(r2.analysis[0][0].sourceId, '');
  });

  t('parseAnalysis 拒绝坏 JSON/缺分支/要点不足', () => {
    assert.strictEqual(deep.parseAnalysis('不是 JSON', post, [post]), null);
    const bad = JSON.parse(goodJson); bad.branches = bad.branches.slice(0, 3);
    assert.strictEqual(deep.parseAnalysis(JSON.stringify(bad), post, [post]), null);
    const bad2 = JSON.parse(goodJson); bad2.branches[0].points = ['只有一条'];
    assert.strictEqual(deep.parseAnalysis(JSON.stringify(bad2), post, [post]), null);
  });

  t('buildPrompt 带帖子与回复 id、要求 JSON 与输出语言', () => {
    const p = deep.buildPrompt(post, [post, reply], 'ja');
    assert.ok(p.includes('Japanese') && p.includes(reply.id) && p.includes('writingAngle'));
  });

  t('mapHtml 四分支两列、转义', () => {
    const r = deep.parseAnalysis(goodJson, post, [post, reply]);
    r.branches[0].points[0] = '<script>alert(1)</script>';
    const html = deep.mapHtml(r, (zh) => zh, (s) => String(s).replace(/</g, '&lt;'));
    for (const label of ['开头', '内容结构', '可能的互动', '创作角度']) assert.ok(html.includes(label), label);
    assert.ok(!html.includes('<script>'));
    assert.ok(html.includes('判断力比工具更稀缺'));
  });

  t('validEntry 拒绝 crafted 条目、historyPage 筛选分页', () => {
    assert.strictEqual(deep.validEntry({ post: { id: 'x' }, result: {} }), null);
    const entry = deep.validEntry({
      key: deep.entryKey(post.id, 'zh'), lang: 'zh', savedAt: 1000,
      post: { ...post, kind: 'post', quoted: false },
      result: deep.parseAnalysis(goodJson, post, [post, reply]),
    });
    assert.ok(entry);
    assert.strictEqual(entry.post.url, 'https://x.com/alice/status/' + post.id);
    const page = deep.historyPage([entry], { query: 'alice', kind: 'post' });
    assert.strictEqual(page.rows.length, 1);
    assert.strictEqual(deep.historyPage([entry], { kind: 'article' }).rows.length, 0);
    assert.strictEqual(deep.historyPage([entry], { query: '不存在' }).rows.length, 0);
  });

  await ta('全链路：生成→缓存→历史门控（非 Pro 历史锁、解读免费）', async () => {
    const host = makeHost();
    const tool = deep.create(host);
    const res = await tool.assistant('open', post.id, () => true);
    assert.ok(res.ok && res.entry && res.free === true, JSON.stringify(res));
    assert.strictEqual(res.entry.result.branches.length, 4);
    // 缓存命中不再调 AI
    let calls = 0;
    const host2 = makeHost({ generateAi: async () => { calls++; return { ok: false, error: 'x' }; } });
    host2._store = host._store; host2.local = host.local;
    const tool2 = deep.create(host2);
    const cached = await tool2.assistant('open', post.id, () => true);
    assert.ok(cached.ok && calls === 0);
    // 非 Pro 历史锁
    const list = await tool.assistant('list', {}, () => true);
    assert.strictEqual(list.code, 'subscription_inactive');
    // Pro 历史可读
    const host3 = makeHost({ membership: { active: () => true, verify: async () => true, open: () => null } });
    host3.local = host.local;
    const tool3 = deep.create(host3);
    const list3 = await tool3.assistant('list', {}, () => true);
    assert.ok(list3.ok && list3.rows.length === 1);
    const got = await tool3.assistant('get', res.entry.key, () => true);
    assert.ok(got.ok && got.entry.post.id === post.id);
  });

  await ta('无 Key/调用失败/解析失败可操作错误码', async () => {
    const noKey = deep.create(makeHost({ generateAi: async () => ({ ok: false, error: '未设置 API Key' }) }));
    assert.strictEqual((await noKey.assistant('open', post.id, () => true)).code, 'ai_not_configured');
    const failed = deep.create(makeHost({ generateAi: async () => ({ ok: false, error: 'HTTP 500 上游错误' }) }));
    const fr = await failed.assistant('open', post.id, () => true);
    assert.strictEqual(fr.code, 'ai_failed');
    assert.ok(fr.message.includes('HTTP 500'));
    const badParse = deep.create(makeHost({ generateAi: async () => ({ ok: true, text: '抱歉我不会' }) }));
    assert.strictEqual((await badParse.assistant('open', post.id, () => true)).code, 'invalid_analysis');
    const noPost = deep.create(makeHost({
      extract: () => null,
      fetchPostComments: async () => ({ ok: false, tweets: [] }),
    }));
    // assistant open 无 target 来源且评论拉不到 → post_unavailable
    assert.strictEqual((await noPost.assistant('open', post.id, () => true)).code, 'post_unavailable');
  });

  t('入口 headerAction 文案/徽章/样式 xam 前缀', () => {
    const tool = deep.create(makeHost());
    assert.strictEqual(tool.headerAction.label(), 'X助手帮我');
    const markup = tool.headerAction.markup();
    assert.ok(markup.includes('深度解读') && markup.includes('xam-wm-deep-read'));
    assert.ok(tool.headerAction.style.includes('.xam-wm-deep-read+sup'));
  });

  t('manifest 接线顺序且权限不扩大', () => {
    const manifest = JSON.parse(read('manifest.json'));
    const js = manifest.content_scripts.flatMap((cs) => cs.js);
    const i1 = js.indexOf('src/pro/post-deep-read/styles.js');
    const i2 = js.indexOf('src/pro/post-deep-read/share.js');
    const i3 = js.indexOf('src/pro/post-deep-read/index.js');
    assert.ok(i1 > 0 && i1 < i2 && i2 < i3);
    assert.ok(i3 < js.indexOf('src/workbench.js'));
    assert.ok(js.indexOf('src/store-adapter.js') < i1);
    const perms = [...(manifest.permissions || []), ...(manifest.host_permissions || [])].join(' ');
    assert.ok(!/xguru/i.test(perms));
  });

  t('src 无原版服务端请求、无 xbti（深度解读相关文件）', () => {
    for (const f of ['src/pro/post-deep-read/index.js', 'src/pro/post-deep-read/share.js',
      'src/pro/post-deep-read/styles.js', 'src/content.js', 'src/workbench.js', 'src/store-adapter.js']) {
      const s = read(f);
      assert.ok(!/xguru\.org/i.test(s), f);
      assert.ok(!/xbti/i.test(s), f);
    }
  });

  t('i18n 三语：深度解读文案 en/ja 词典齐全', () => {
    const en = JSON.parse(read('src/i18n-en.json'));
    const ja = JSON.parse(read('src/i18n-ja.json'));
    for (const k of ['帖子深度解读', '深度解读', '解读历史', '生成长图', 'AI 写一篇', '去配置 AI', 'X助手帮我', '文字解读']) {
      assert.ok(en[k] && ja[k], k);
    }
    assert.strictEqual(Object.keys(en).length, Object.keys(ja).length);
  });

  t('收费登记 limited：AI 免费、长图/历史 Pro 注明', () => {
    const cfg = require(path.join(root, 'src/monetization-config.js'));
    assert.strictEqual(cfg.tierOf('post-deep-read'), 'limited');
    const f = cfg.FEATURES.find((x) => x.id === 'post-deep-read');
    assert.ok(/AI 解读与草稿免费/.test(f.limitNote) && /Pro/.test(f.limitNote));
  });

  t('宿主接线：菜单 extra/工作台历史/preserve-input', () => {
    const content = read('src/content.js');
    assert.ok(content.includes('extraHeaderActions') && content.includes("data-act=\"feed-extra\"") || content.includes('feed-extra'));
    assert.ok(content.includes('deepReadWriting') && content.includes('fetchPostComments'));
    const wb = read('src/workbench.js');
    assert.ok(wb.includes('deepReadStudio') && wb.includes('data-preserve-panel-input'));
    assert.ok(wb.includes('workbench.redraw'));
  });

  console.log(`\n合计：${pass} 通过，${fail} 失败`);
  process.exit(fail ? 1 : 0);
})();
