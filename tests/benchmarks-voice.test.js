const assert = require('assert');
const fs = require('fs');
const vm = require('vm');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');

let pass = 0;
function t(name, fn) { fn(); pass++; console.log('  ✓', name); }

function loadCore() {
  const ctx = { TextEncoder, TextDecoder, Buffer, console };
  ctx.window = ctx;
  vm.createContext(ctx);
  vm.runInContext(read('src/benchmarks-core.js'), ctx);
  return ctx.XAM.BenchmarksCore;
}

console.log('v1.9.201 对标库 / 写作分身');

let B;
t('核心模块可加载，预设包 4 赛道 1 创作者（只放站长本人）', () => {
  B = loadCore();
  assert.ok(B, 'BenchmarksCore 存在');
  assert.strictEqual(B.PRESET_TRACKS.length, 4);
  assert.strictEqual(B.PRESET_CREATORS.length, 1);
  assert.strictEqual(B.PRESET_CREATORS[0].handle, 'lostindream');
  assert.strictEqual(B.PRESET_CREATORS[0].name, '顽石');
});

t('handle 归一化：支持 @ 与 x.com URL', () => {
  assert.strictEqual(B.normalizeHandle('@Karpathy'), 'Karpathy');
  assert.strictEqual(B.normalizeHandle('https://x.com/dotey/status/123'), 'dotey');
  assert.strictEqual(B.normalizeHandle('!!!'), '');
  assert.strictEqual(B.normalizeHandle('a'.repeat(16)), '');
});

t('预设包导入与去重', () => {
  const st = B.emptyState();
  const r = B.addPresetTrack(st, 'growth');
  assert.strictEqual(r.total, 1);
  assert.strictEqual(st.list.length, 1);
  assert.strictEqual(st.list[0].handle, 'lostindream');
  B.addPresetTrack(st, 'growth');
  assert.strictEqual(st.list.length, 1, '重复导入不增加');
});

t('推文归档：去 RT/回复、保留最高计数、30 天淘汰', () => {
  const st = B.emptyState();
  B.addBenchmark(st, { handle: 'user' });
  const now = Date.now();
  B.mergeBenchmarkTweets(st, 'user', [
    { id: '1', text: '原创内容一', createdAt: now - 3600e3, views: 100, likes: 10 },
    { id: '2', text: 'RT @x 转发', isRetweet: true, createdAt: now - 7200e3, views: 999 },
    { id: '3', text: '回复内容', isReply: true, createdAt: now - 7200e3, views: 999 },
    { id: '1', text: '原创内容一', createdAt: now - 3600e3, views: 500, likes: 20 },
  ], now);
  const bm = B.findBenchmark(st, 'user');
  assert.strictEqual(bm.posts.length, 1);
  assert.strictEqual(bm.posts[0].views, 500, '取最大 views');
});

t('分身样本：60/40 混合、去水帖、保留换行、剔除指定原帖', () => {
  const st = B.emptyState();
  B.addBenchmark(st, { handle: 'writer' });
  const now = Date.now();
  const posts = [];
  for (let i = 0; i < 4; i++) {
    posts.push({ id: 'r' + i, text: '近期的认真长推文，第' + i + '条，讲清楚一个观点，值得读。', createdAt: now - i * 86400e3, views: 1000 + i * 100, likes: 50 });
  }
  for (let i = 0; i < 4; i++) {
    posts.push({ id: 'h' + i, text: '代表作高曝光，第' + i + '条，结构清晰，换行\n自然流畅，观点鲜明。', createdAt: now - (10 + i) * 86400e3, views: 90000 - i * 1000, likes: 3000 });
  }
  posts.push({ id: 'water', text: 'http://t.co/abc @x', createdAt: now, views: 10 });
  B.mergeBenchmarkTweets(st, 'writer', posts, now);
  const bm = B.findBenchmark(st, 'writer');
  const v = B.extractBenchmarkVoiceSamples(bm, { now, excludeTweetId: 'r0' });
  assert.ok(v.samples.length >= 6, '样本数');
  assert.ok(!v.samples.some((s) => s.id === 'r0'), '排除指定原帖');
  assert.ok(!v.samples.some((s) => s.id === 'water'), '排除水帖');
  assert.ok(v.samples.some((s) => s.text.indexOf('\n') >= 0), '保留换行');
  assert.ok(v.recent7dCount >= 2, '含近 7 天样本');
  assert.strictEqual(v.detectedLang, 'zh');
});

t('爆款 Top N 与特征摘要', () => {
  const st = B.emptyState();
  B.addBenchmark(st, { handle: 'topacct' });
  const now = Date.now();
  B.mergeBenchmarkTweets(st, 'topacct', [
    { id: 'a', text: '带图内容\n1. 一点\n2. 二点', createdAt: now - 3600e3, views: 50000, likes: 500, media: 'photo' },
    { id: 'b', text: '纯文字内容\n1. 三\n2. 四', createdAt: now - 7200e3, views: 10000, likes: 100, media: 'none' },
  ], now);
  const r = B.getBenchmarkTopPosts(B.findBenchmark(st, 'topacct'), { now, rangeDays: 7, limit: 2, sortBy: 'views' });
  assert.strictEqual(r.top.length, 2);
  assert.strictEqual(r.top[0].id, 'a');
  assert.ok(r.summary.indexOf('平均') >= 0);
  assert.ok(r.summary.indexOf('分点') >= 0);
});

t('风格卡保存 / 标记使用时间', () => {
  const st = B.emptyState();
  B.addBenchmark(st, { handle: 'carduser' });
  B.saveBenchmarkStyleCard(st, 'carduser', '开场：第一行\n节奏：第二行\n口吻：第三行', { now: 1000 });
  const bm = B.findBenchmark(st, 'carduser');
  assert.strictEqual(bm.styleCard.text, '开场：第一行\n节奏：第二行\n口吻：第三行');
  B.markBenchmarkVoiceUsed(st, 'carduser', 2000);
  assert.strictEqual(B.findBenchmark(st, 'carduser').lastUsedAsVoiceAt, 2000);
});

t('分身包导出→解析→导入闭环，且不泄露推文', () => {
  const st = B.emptyState();
  B.addPresetTrack(st, 'growth');
  B.saveBenchmarkStyleCard(st, 'lostindream', '风格卡内容', { now: 1000 });
  const pack = B.exportBenchmarkPack(st.list, { includeStyleCards: true });
  assert.ok(pack.code.indexOf('XAM-PERSONA:v1:') === 0);
  assert.ok(pack.code.indexOf('原创') < 0, '包内不含推文正文');
  const parsed = B.parseBenchmarkPack(pack.code + '\n尾巴');
  assert.ok(parsed.ok);
  assert.strictEqual(parsed.creators.length, 1);
  const st2 = B.emptyState();
  const r = B.importBenchmarkPack(st2, parsed);
  assert.strictEqual(r.addedHandles.length, 1);
  assert.ok(B.findBenchmark(st2, 'lostindream').styleCard);
});

t('兼容解析旧 XHELPER-PACK 前缀', () => {
  const st = B.emptyState();
  B.addBenchmark(st, { handle: 'legacy' });
  const pack = B.exportBenchmarkPack(st.list);
  const legacy = pack.code.replace('XAM-PERSONA:v1:', 'XHELPER-PACK:v1:');
  assert.ok(B.parseBenchmarkPack(legacy).ok);
});

t('抓取通道：独立 nonce + 仅只读 GET', () => {
  const inj = read('src/inject.js');
  assert.ok(inj.indexOf("const BM_REQ = '__XAM_BENCH_REQ__'") > 0);
  assert.ok(inj.indexOf("const BM_RES = '__XAM_BENCH_RES__'") > 0);
  assert.ok(inj.indexOf('bmNonce') > 0);
  assert.ok(inj.indexOf("d.type === 'fetch'") > 0);
  assert.ok(inj.indexOf('bmFetchUserTweets') > 0);
  assert.ok(inj.indexOf('credentials: \'include\', headers: mutHeaders()') > 0);
});

t('解析时间线：提取 views/时间/媒体，跳过回复与 RT', () => {
  const ui = read('src/benchmarks-ui.js');
  assert.ok(ui.indexOf('function parseTimeline') > 0);
  assert.ok(ui.indexOf('full_text') > 0);
  assert.ok(ui.indexOf('views.count') > 0 || ui.indexOf('legacy.views') > 0);
  assert.ok(ui.indexOf('isReply') > 0);
  assert.ok(ui.indexOf('isRt') > 0);
});

t('分身 prompt：样本 + 风格卡 + 严禁冒充护栏 + 跨语言', () => {
  const ui = read('src/benchmarks-ui.js');
  assert.ok(ui.indexOf('function buildVoiceLines') > 0);
  assert.ok(ui.indexOf('Persona Voice Samples') > 0);
  assert.ok(ui.indexOf('严禁以 @') > 0);
  assert.ok(ui.indexOf('严禁照搬原句') > 0);
  assert.ok(ui.indexOf('crossLang') > 0);
});

t('巡检去双重注入：分身只在 prompt 内注入一次，后台不再叠加', () => {
  const bg = read('src/background.js');
  assert.ok(bg.indexOf('async function voiceSystemBlock') < 0, 'S3-15 voiceSystemBlock 死代码已删');
  assert.ok(bg.indexOf('await voiceSystemBlock') < 0, '后台不再注入分身');
  const rv = read('src/reply-review.js');
  assert.strictEqual((rv.match(/useVoice: true/g) || []).length, 0, '巡检不再 useVoice 双注入');
  assert.strictEqual((rv.match(/useVoice: false/g) || []).length, 2, '巡检两处显式关闭后台注入');
});

t('风格卡生成 prompt 与导出分享文本已接', () => {
  const ui = read('src/benchmarks-ui.js');
  assert.ok(ui.indexOf('function buildStyleCardPrompt') > 0);
  const wb = read('src/workbench.js');
  assert.ok(wb.indexOf('bmGenStyleCard') > 0);
  assert.ok(wb.indexOf('bmExportPack') > 0);
  assert.ok(wb.indexOf('bmImportPack') > 0);
  assert.ok(wb.indexOf("G.XAM.workbench.aiChat") > 0);
});

console.log(`  ${pass}/${pass} 通过`);
