'use strict';
/* 模糊测试第三轮回归：新四项（深度解读/通知/分享高光/粉丝洞察）+ 备份导入
 * 畸形输入。定向用例钉住本轮修复，种子随机小规模模糊防回归（全量万次
 * 脚本为一次性审计工具，结论见提交说明）。 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.join(__dirname, '..');
let pass = 0, fail = 0;
function t(name, fn) {
  try { fn(); pass++; console.log('  ✓ ' + name); }
  catch (e) { fail++; console.log('  ✗ ' + name + ' → ' + (e && e.message)); }
}
const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;')
  .replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const L3 = (zh) => zh;
const now = Date.now();

const FI = require(path.join(ROOT, 'src/store/follower-insights/index.js'));
const SH = require(path.join(ROOT, 'src/store/share-highlights.js'));
const deep = require(path.join(ROOT, 'src/pro/post-deep-read/index.js'));

t('stripBio 超长无 @ 简介不二次方挂死（10 万字 <1s，旧口径约 12s）', () => {
  const t0 = Date.now();
  const out = FI.stripBio('x'.repeat(100000));
  assert.ok(Date.now() - t0 < 1000, '耗时 ' + (Date.now() - t0));
  assert.ok(out.length <= 160);
  // 合法简介洗链/邮箱/@ 行为不变
  assert.strictEqual(FI.stripBio('AI dev https://a.com/x mail me@a.com @bob ok'), 'AI dev mail ok');
});

t('dataSignature crafted 存储 300 人×6k 简介不挂死', () => {
  const people = Array.from({ length: 300 }, (_, i) =>
    ({ id: String(i), handle: 'u' + i, bio: 'x'.repeat(6000), at: now, label: null }));
  const t0 = Date.now();
  FI.dataSignature(people);
  assert.ok(Date.now() - t0 < 1000, '耗时 ' + (Date.now() - t0));
});

t('FI.parse 畸形顶层/条目不裸抛 TypeError，bio/昵称/id 封顶归一', () => {
  for (const bad of [null, undefined, 42, 'x']) {
    assert.throws(() => FI.parse(bad), /Unknown notification format/);
  }
  const rows = FI.parse({
    data: { viewer_v2: { user_results: { result: { notification_timeline: { timeline: {
      instructions: [null, { entries: [null, { content: { items: [null] } }] }],
    } } } } } },
  });
  assert.deepStrictEqual(rows, []);
  const crafted = FI.parse({
    globalObjects: {
      users: { 'not-a-number': { screen_name: 'alice', name: '👨‍👩‍👧‍👦'.repeat(100),
        description: '字'.repeat(100000), profile_image_url_https: 'https://evil.example/a.jpg' } },
      notifications: { n: { icon: { id: 'person_icon' }, timestampMs: now,
        template: { aggregateUserActionsV1: { fromUsers: [{ user: { id: 'not-a-number' } }] } },
        message: { text: '' } }, bad: null },
    },
    timeline: {},
  });
  assert.strictEqual(crafted.length, 1);
  assert.strictEqual(crafted[0].bio.length, 320);
  assert.ok([...crafted[0].name].length <= 90);
  assert.ok(!/[\uD800-\uDBFF]$/.test(crafted[0].name), '昵称尾不留孤代理');
  assert.strictEqual(crafted[0].id, '');
  assert.strictEqual(crafted[0].avatar, '');
});

t('FI.merge 旧存储超长 bio/昵称出口封顶', () => {
  const merged = FI.merge(
    { people: [{ id: '1', handle: 'alice', name: 'n'.repeat(5000), bio: 'x'.repeat(100000), at: now }] },
    [], now);
  assert.strictEqual(merged.people[0].bio.length, 320);
  assert.ok([...merged.people[0].name].length <= 90);
});

t('FI.render crafted 存储：人数/头像/简介/选题收口且不抛错', () => {
  const people = Array.from({ length: 500 }, (_, i) => ({
    id: String(i), handle: 'u' + i, name: '<script>alert(1)</script>' + 'n'.repeat(1000),
    bio: 'x'.repeat(6000), avatar: i % 2 ? 'javascript:alert(1)' : 'https://evil.example/t.gif',
    at: i === 0 ? Infinity : now, grouped: false, protected: false,
    label: { zh: 'L'.repeat(5000), en: 'x', ja: 'y' },
  }));
  const html = FI.render({ handle: 'me', now, tz: 'Asia/Shanghai', data: { updatedAt: now, people } },
    { filter: ':evidence', topics: Array.from({ length: 50 }, () => '题'.repeat(1000)) },
    { L3, esc, refresh: () => '', spirit: () => ' ' });
  assert.ok(!html.includes('evil.example') && !html.includes('javascript:'));
  assert.ok(!html.includes('<script>alert'));
  assert.ok(html.length < 300000, 'html ' + html.length);
  const list = FI.render({ handle: 'me', now, tz: 'local', data: { updatedAt: now, people } },
    { filter: 'all' }, { L3, esc, refresh: () => '', spirit: () => ' ' });
  assert.ok((list.match(/class="fi-person"/g) || []).length <= 300);
});

t('FI.parseTopics 超大 AI 文本只看前段且封顶', () => {
  const topics = FI.parseTopics('正常选题标题abc\n' + 'x'.repeat(1000000));
  assert.ok(topics.length <= 3 && topics.every(s => s.length <= 140));
});

t('SH.changeText 畸形 stats 不抛不注入，合法口径不变', () => {
  for (const bad of [null, {}, { days: '7', sum: '<script>' }, { days: 7, sum: 100, delta: '<img>' },
    { days: 7, sum: 100, delta: 5, pct: '<script>alert(1)</script>' }]) {
    const out = SH.changeText(bad, true);
    assert.ok(!out.includes('<script') && !out.includes('<img'), out);
  }
  assert.ok(SH.changeText({ days: 7, sum: 100, delta: 5, pct: '5.3%', metric: 'imp' }, true).includes('涨了 5.3%'));
  assert.ok(SH.changeText({ days: 7, sum: 100, delta: 5, pct: '4,530.7%', metric: 'imp' }, true).includes('涨了 4,530.7%'));
  assert.ok(SH.changeText({ days: 7, sum: 100, delta: 0, pct: null, metric: 'impV' }, false).includes('100 verified views'));
});

t('深度解读 parseAnalysis 畸形 JSON 不崩且出口封顶（截断/深嵌套/注入串）', () => {
  const post = { id: '123', authorHandle: 'alice', authorName: 'A', avatar: '', text: '工具越强，判断越贵。' };
  assert.strictEqual(deep.parseAnalysis('{"insight":"x"', post, [post]), null);
  assert.strictEqual(deep.parseAnalysis('{"a":'.repeat(5000) + '1' + '}'.repeat(5000), post, [post]), null);
  const evil = '<script>alert(1)</script>';
  const r = deep.parseAnalysis(JSON.stringify({
    insight: evil.repeat(100), postSummary: evil, sourceQuote: '原文没有',
    branches: ['opening', 'structure', 'discussion', 'writingAngle']
      .map(k => ({ key: k, points: [evil, '要点\u202E二'] })),
    analysis: [[{ text: evil.repeat(500), sourceId: '999' }]],
  }), post, [post]);
  assert.ok(r && [...r.insight].length <= 160 && r.analysis[0][0].sourceId === '');
  const html = deep.mapHtml(r, (zh) => zh, esc);
  assert.ok(!html.includes('<script>alert'));
});

t('备份导入原型污染/超大键/键名冲突不污染不落盘', () => {
  const opt = fs.readFileSync(path.join(ROOT, 'src/options.js'), 'utf8');
  const pure = opt.slice(opt.indexOf('/* EXPORT-PURE-START'), opt.indexOf('/* EXPORT-PURE-END'));
  const ctx = { console, URL }; ctx.globalThis = ctx; vm.createContext(ctx);
  vm.runInContext('const t=s=>s;' + pure + 'globalThis.__p={parseImport};', ctx);
  const r = ctx.__p.parseImport('{"_export":"xam","_ver":2,"extra":{"xam_hot_cache_v1":'
    + '{"__proto__":{"polluted":1},"a":{"constructor":{"prototype":{"polluted":2}}}}}}');
  assert.strictEqual({}.polluted, undefined);
  assert.ok(!JSON.stringify(r).includes('polluted'));
  const big = ctx.__p.parseImport(JSON.stringify({ _export: 'xam', _ver: 2,
    extra: { xam_hot_cache_v1: { blob: 'x'.repeat(3000000) } } }));
  assert.strictEqual(big.extra.xam_hot_cache_v1, undefined);
  assert.throws(() => ctx.__p.parseImport('不是 JSON'.repeat(1000)));
  assert.throws(() => ctx.__p.parseImport('{"_export":"xam","_ver":2,"ai":{"base":"https://user:pass@evil.example"}}'));
});

// 种子随机小规模模糊：结构变异不崩、出口不变量恒成立
t('种子模糊 3000 次：FI/SH/deep 畸形结构不崩', () => {
  let seed = 0xC0FFEE;
  const rnd = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
  const pick = a => a[Math.floor(rnd() * a.length)];
  const EVIL = ['<script>alert(1)</script>', '"><img onerror=alert(1)>', '\u202Eevil', '👨‍👩‍👧‍👦'.repeat(20),
    'x'.repeat(2000), '__proto__', 'javascript:alert(1)', null, 0, -1, NaN, Infinity, true, [], {}];
  const val = (d = 0) => {
    if (d > 3 || rnd() < 0.4) return pick(EVIL);
    if (rnd() < 0.5) return Array.from({ length: Math.floor(rnd() * 6) }, () => val(d + 1));
    const o = {}; for (let i = 0; i < 4; i++) o[pick(['id', 'handle', 'bio', 'at', 'text', 'key', 'points'])] = val(d + 1);
    return o;
  };
  const post = { id: '123', authorHandle: 'alice', authorName: 'A', avatar: '', text: '工具越强，判断越贵。' };
  for (let i = 0; i < 3000; i++) {
    try { FI.parse(val()); } catch (e) { assert.ok(/Unknown notification format/.test(e.message), e.message); }
    FI.merge(null, Array.from({ length: 5 }, () => val(1)).filter(v => v && typeof v === 'object'), now);
    FI.classifyBio(pick(EVIL), rnd() < 0.5);
    FI.parseTopics(String(pick(EVIL)));
    const out = SH.changeText(val(1), rnd() < 0.5);
    assert.ok(!out.includes('<script') && !out.includes('onerror'), out);
    SH.highlight(val(1), val(1));
    const r = deep.parseAnalysis(JSON.stringify(val(0)), post, [post]);
    if (r) assert.ok([...r.insight].length <= 160 && r.branches.length === 4);
    assert.strictEqual({}.polluted, undefined);
  }
});

console.log(`\n结果：${pass} 通过，${fail} 失败`);
process.exit(fail ? 1 : 0);
