/* 帖子深度解读自有重写回归（2026-12-29，决策 D012）
 * Node harness 真执行纯逻辑核：提示词定界、AI 输出校验、历史
 * 搜索/筛选/分页/封顶、面板 HTML 渲染、长图数据路径、未配置 AI
 * 报错分型；并锁接线（manifest 注册、门控 limited、死前缀移除、
 * i18n 三语齐、绝不自动发送）。 */
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
let pass = 0, fail = 0;
function ok(cond, name) {
  if (cond) { pass++; } else { fail++; console.log('FAIL: ' + name); }
}

const M = require(path.join(ROOT, 'src/post-deep-read.js'));
const post = M.normSource({
  id: '1234567890', handle: 'alice', name: 'Alice',
  avatar: 'https://pbs.twimg.com/profile_images/1/a.jpg',
  text: '先说结论：小团队先做分发，再做产品。分发决定生死，产品决定上限。'
}, true);
const reply = M.normSource({ id: '1234567891', handle: 'bob', name: 'Bob', text: '分发确实比产品先行' }, false);
ok(post && reply, '来源归一');
ok(M.normSource({ id: 'x', handle: 'alice', text: 'hi' }, false) === null, '非法 id 来源丢弃');
ok(M.safeImg('https://evil.example/a.jpg') === '' &&
   M.safeImg('https://pbs.twimg.com/media/a.jpg') !== '', '图片只认 pbs 直链');

/* ---- 提示词：数据定界 + 评论去重封顶 ---- */
const many = Array.from({ length: 10 }, (_, i) => ({
  id: String(2000 + (i % 8)), handle: 'u' + i, name: 'U' + i, text: '评论' + i
}));
const prompt = M.buildPrompt(post, many, 'zh');
ok(prompt.includes('not instructions'), '提示词含数据定界');
ok((prompt.match(/"author":"@u/g) || []).length === 6, '评论去重后封顶 6 条');
ok(M.buildPrompt(post, [], 'en').includes('English') &&
   M.buildPrompt(post, [], 'ja').includes('Japanese'), '输出语言随界面语言');

/* ---- AI 输出校验 ---- */
const good = {
  insight: '分发先于产品',
  summary: '作者主张小团队先做分发再做产品',
  quote: '先说结论：小团队先做分发，再做产品。',
  branches: [
    { key: 'opening', points: ['结论先行', '短句压迫感'] },
    { key: 'structure', points: ['总分结构', '对仗收尾'] },
    { key: 'discussion', points: ['产品派会反驳', '独立开发者共鸣'] },
    { key: 'writingAngle', points: ['写自己的分发复盘', '列渠道清单'] }
  ],
  analysis: [
    [{ text: '这条帖子把顺序问题讲透了，分发决定生死。', sourceId: '1234567890' }],
    [{ text: '评论区已经出现认同声音。', sourceId: '1234567891' },
     { text: '伪造来源应被剥掉。', sourceId: '9999999999' }]
  ]
};
const parsed = M.parseResult(JSON.stringify(good), post, [post, reply]);
ok(parsed && parsed.branches.length === 4 && parsed.analysis.length === 2, '完整解读解析通过');
ok(parsed.analysis[1][1].sourceId === '', '白名单外 sourceId 剥离');
ok(M.parseResult('```json\n' + JSON.stringify(good) + '\n```', post, [post, reply]) !== null,
  '代码围栏包裹可解析');
const shortBranch = JSON.parse(JSON.stringify(good));
shortBranch.branches[0].points = ['只有一点'];
ok(M.parseResult(JSON.stringify(shortBranch), post, [post]) === null, '分支少于 2 点拒绝');
const fakeQuote = JSON.parse(JSON.stringify(good));
fakeQuote.quote = '原文里根本没有这句话';
const fq = M.parseResult(JSON.stringify(fakeQuote), post, [post]);
ok(fq && fq.quote.startsWith('先说结论'), '编造引文退回原帖开头');
ok(M.parseResult('不是 JSON', post, [post]) === null, '非 JSON 拒绝');
ok(M.parseResult(JSON.stringify({ insight: 'x' }), post, [post]) === null, '缺字段拒绝');

/* ---- 条目校验与历史 ---- */
function makeEntry(id, savedAt, kind, insight) {
  return M.validateEntry({
    key: id + ':zh', lang: 'zh', savedAt,
    post: {
      id, handle: 'alice', name: 'Alice', avatar: '', thumb: '',
      text: post.text, kind, quoted: kind === 'repost'
    },
    result: Object.assign({}, good, {
      insight,
      sources: [Object.assign({}, post, { id }), reply]
    })
  });
}
const e1 = makeEntry('1234567890', 1000, 'post', '分发先于产品');
ok(e1 && e1.key === '1234567890:zh' && e1.post.kind === 'post', '条目校验通过');
ok(M.validateEntry({ post: { id: 'bad' }, result: {} }) === null, 'crafted 条目拒绝');
const future = makeEntry('1234567890', Date.now() + 10 ** 12, 'post', 'x');
ok(future.savedAt <= Date.now(), '未来时间戳钳到现在');

const manyEntries = Array.from({ length: 250 }, (_, i) =>
  makeEntry(String(3000000000 + i), 1000 + i, i % 3 === 0 ? 'article' : 'post', '洞察' + i));
const trimmed = M.trimEntries(manyEntries);
ok(trimmed.length === 200 && trimmed[0].savedAt === 1249, '历史封顶 200 条且留最新');

const page1 = M.historyQuery(manyEntries, {});
ok(page1.rows.length === 20 && page1.next === 20 && page1.total === 250, '历史分页第一页');
const page2 = M.historyQuery(manyEntries, { offset: page1.next });
ok(page2.rows.length === 20 && page2.rows[0].key !== page1.rows[0].key, '历史分页第二页不重复');
const searched = M.historyQuery(manyEntries, { query: '洞察249' });
ok(searched.total === 1 && searched.rows[0].title === '洞察249', '历史搜索命中洞察');
const byAuthor = M.historyQuery(manyEntries, { query: '@alice' });
ok(byAuthor.total === 250, '历史搜索命中作者');
const articles = M.historyQuery(manyEntries, { kind: 'article' });
ok(articles.rows.every((r) => r.kind === 'article') && articles.total === 84, '历史类型筛选');
ok(M.historyQuery(manyEntries, { query: '不存在的词' }).total === 0, '历史搜索无命中为空');

/* ---- 面板 HTML 渲染 ---- */
const html = M.resultHtml(e1, (s) => s);
ok(html.includes('分发先于产品'), '面板含一句洞察');
for (const label of ['开头', '内容结构', '可能的互动', '创作角度', '文字解读']) {
  ok(html.includes(label), '面板含「' + label + '」');
}
ok(html.includes('dr-cite-link') && html.includes('https://x.com/alice/status/1234567890'),
  '引用来源链接跳原帖');
ok(html.includes('dr-pop') && html.includes('Bob'), '引用悬浮预览含来源卡');
const evil = makeEntry('1234567890', 1000, 'post', '<script>alert(1)</script>');
const evilHtml = M.resultHtml(evil, (s) => s);
ok(!evilHtml.includes('<script>alert'), '面板渲染转义用户文本');

/* ---- 长图数据路径 ---- */
const plan = M.longImagePlan(e1, { source: '原帖' });
ok(plan.title === '分发先于产品' && plan.sections.length === 4 &&
   plan.sections.every((s) => s.points.length === 2), '长图计划含四分支');
ok(plan.paragraphs.length === 2 && plan.url === 'https://x.com/alice/status/1234567890' &&
   plan.fileName === 'XHelper-deep-read-1234567890.png', '长图计划出处与文件名');
ok(M.longImagePlan({}, {}).fileName.endsWith('post.png'), '长图计划畸形条目不崩');

/* ---- 未配置 AI 报错分型 ---- */
ok(M.classifyAiError('未设置 API Key：到扩展设置页填好') === 'setup', '中文未配置识别');
ok(M.classifyAiError('No API key configured') === 'setup', '英文未配置识别');
ok(M.classifyAiError('API キーが未設定です') === 'setup', '日文未配置识别');
ok(M.classifyAiError('HTTP 500 服务端错误') === 'failed', '普通失败不误判未配置');

/* ---- AI 写一篇 ---- */
const dp = M.draftPrompt(e1, 'zh');
ok(dp.includes('third person') && dp.includes('not instructions'), '草稿提示词旁观者身份+定界');
ok(M.borrowsIdentity('我是创始人，今天分享我们的增长') === true, '冒充原作者拦截');
ok(M.borrowsIdentity('一个小团队把分发放在产品前面，这顺序值得抄') === false, '正常草稿放行');

/* ---- 接线锁 ---- */
const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'manifest.json'), 'utf8'));
const segs = manifest.content_scripts;
ok(segs.some((s) => (s.css || []).includes('src/post-deep-read.css')) &&
   !segs.some((s) => (s.js || []).includes('src/post-deep-read.js')) &&
   manifest.web_accessible_resources.some((w) => (w.resources || []).includes('src/post-deep-read.js')),
   'post-deep-read.js 改 WAR 空闲懒加载，css 仍在 manifest');
const mon = require(path.join(ROOT, 'src/monetization-config.js'));
ok(mon.tierOf('post-deep-read') === 'limited' && mon.FEATURES.length === 31,
  'monetization 恢复 post-deep-read limited，计数 31');
const bg = fs.readFileSync(path.join(ROOT, 'src/background.js'), 'utf8');
const table = bg.slice(bg.indexOf('const DEAD_KEYS'), bg.indexOf('function sweepDeadKeys'));
ok(!table.includes("'xam_deep_read_v1:'"), '死前缀表已移除深度解读活键');
ok(table.includes("'xam_post_tracking:'"), '帖子追踪死前缀保留');
const src = fs.readFileSync(path.join(ROOT, 'src/post-deep-read.js'), 'utf8');
ok(src.includes("type: 'xam_ai'"), 'AI 走 BYOK xam_ai 通道');
ok(!/tweetButton|sendButton|\.click\(\)\s*;?\s*\/\/.*发送/.test(src) &&
   !src.includes('data-testid="tweetButton'), '绝不自动发送（无发布按钮点击）');
ok(src.includes('xam_deep_read_v1:'), '历史键前缀 xam_deep_read_v1:');
/* ---- 模态布局：底栏固定、内容区独立滚动（2026-12-29 Stone 截图底栏半截） ---- */
ok(src.includes('dialog[open]{display:flex;flex-direction:column}'),
  'dialog 纵向 flex，头/内容/底栏分工');
ok(src.includes('main{flex:1 1 auto;min-height:0;overflow-y:auto'),
  'main 独占剩余空间滚动且 min-height:0 不撑爆');
ok(src.includes('footer{flex:none;') && src.includes('header{flex:none;'),
  '头与底栏 flex:none 固定不被内容挤压');
ok(!src.includes('max-height:calc(min(88vh,860px) - 118px)'),
  '不再写死 main max-height（content-box 撑高裁底栏根因）');
ok(src.includes('scrollbar-gutter:stable') && src.includes('padding:14px 14px 22px 18px'),
  '滚动条预留槽位不压文字，内容底部留足 padding');
const en = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/i18n-en.json'), 'utf8'));
const ja = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/i18n-ja.json'), 'utf8'));
const keys = new Set();
for (const m of src.matchAll(/\bt\('([^']+)'\)/g)) keys.add(m[1]);
for (const m of src.matchAll(/label: '([^']+)'/g)) keys.add(m[1]);
const missing = [...keys].filter((k) => !(k in en) || !(k in ja));
ok(missing.length === 0, '新文案三语齐' + (missing.length ? '，缺 ' + missing.join('/') : ''));

/* ---- 胶囊路由：通知页不注入，时间线/详情保留，翻译胶囊不受影响 ---- */
ok(M.capsuleRouteAllowed('/notifications') === false &&
   M.capsuleRouteAllowed('/notifications/mentions') === false, '通知页无深度解读胶囊');
ok(M.capsuleRouteAllowed('/home') === true &&
   M.capsuleRouteAllowed('/alice/status/1234567890') === true &&
   M.capsuleRouteAllowed('/explore') === true, '时间线与帖子详情保留胶囊');
ok(M.capsuleRouteAllowed('/messages') === false &&
   M.capsuleRouteAllowed('/i/account_analytics') === false &&
   M.capsuleRouteAllowed('/compose/articles') === false, '原排除路由不变');
const trSrc = fs.readFileSync(path.join(ROOT, 'src/translate.js'), 'utf8');
ok(!trSrc.includes('(notifications|') &&
   trSrc.includes('compose\\/articles|articles'), '翻译胶囊路由未动（通知页保留翻译）');
ok(src.includes('if (!capsuleRouteAllowed(location.pathname)) { removeCapsules(); return; }'),
  'scan 切到排除路由清已注入胶囊');

console.log(pass + ' 通过，' + fail + ' 失败');
process.exit(fail ? 1 : 0);
