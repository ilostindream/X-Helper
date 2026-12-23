'use strict';
/* XGuru 0.1.38 选择性对齐回归：引用帖专属风格（thanks/connect）与默认覆盖、
 * quoteMention/authorDisplayName、引用提示词（致谢/焦点/视角/结尾/WHY）、
 * 发布后直达详情（native id 捕获）、通知人物卡粉丝在前、粉丝洞察列表
 * 只显时间+错误状态条、desk-nav 横滚、video stream。
 * 不跟项锁定：post-export/post-markdown（媒体备份合规已删+帖子 Markdown
 * 不做）、粉丝洞察 Pro 门控（咱们 free）、festival/xbti 不带回。 */
const fs = require('fs'), path = require('path'), assert = require('assert'), vm = require('vm');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
let pass = 0, fail = 0;
function t(name, fn) {
  try { fn(); pass++; console.log('  ✓ ' + name); }
  catch (e) { fail++; console.log('  ✗ ' + name + ' → ' + (e && e.message)); }
}

const C = require(path.join(ROOT, 'src/ai-sprite-core.js'));
const ctx = { console, URL, Date, Math, JSON, Object, Array, String, Number, Boolean, RegExp, Error, Promise, Map, Set, WeakMap };
ctx.globalThis = ctx; ctx.window = ctx; ctx.self = ctx;
vm.createContext(ctx);
vm.runInContext(read('src/text-core.js'), ctx);
vm.runInContext(read('src/store-adapter.js'), ctx);
const X = ctx.XAM;

t('QUOTE_STYLES 两风格 quoteOnly 且只出现在 quote 模式', () => {
  assert.strictEqual(X.copilot.QUOTE_STYLES.map((x) => x.id).join(','), 'thanks,connect');
  assert.ok(X.copilot.QUOTE_STYLES.every((x) => x.quoteOnly));
  const quoteIds = X.copilot.getTemplatesForMode('quote').map((x) => x.id);
  assert.ok(quoteIds.includes('thanks') && quoteIds.includes('connect'));
  assert.ok(!X.copilot.getTemplatesForMode('post').some((x) => x.quoteOnly));
  assert.ok(!X.copilot.getTemplatesForMode('reply').some((x) => x.quoteOnly));
});

t('引用专属默认覆盖原稿默认，选回共享风格清除覆盖', () => {
  const acct = { handle: 'stone', copilot: { templateDefaults: { post: 'story' } } };
  assert.ok(X.copilot.setTemplateDefault(acct, { mode: 'quote' }, 'thanks'));
  assert.strictEqual(acct.copilot.templateDefaults.quote, 'thanks');
  assert.strictEqual(acct.copilot.templateDefaults.post, 'story');
  const choices = X.copilot.templateChoices(acct.copilot.templateDefaults, { mode: 'quote' });
  assert.strictEqual(choices.defaultId, 'thanks');
  assert.strictEqual(choices.templates[0].id, 'thanks');
  const postChoices = X.copilot.templateChoices(acct.copilot.templateDefaults, { mode: 'post' });
  assert.strictEqual(postChoices.defaultId, 'story');
  assert.ok(X.copilot.setTemplateDefault(acct, { mode: 'quote' }, 'contrarian'));
  assert.strictEqual(acct.copilot.templateDefaults.quote, undefined);
  assert.strictEqual(acct.copilot.templateDefaults.post, 'contrarian');
});

t('contrarian ruleZh 删尾句（0.1.38）', () => {
  const tpl = X.copilot.TEMPLATES.find((x) => x.id === 'contrarian');
  assert.ok(!tpl.ruleZh.includes('适合引发评论讨论'));
});

t('quoteMention 盘点帖只取自己那条，自引/未提及为空', () => {
  const quoted = { authorHandle: 'bob', text: '盘点：\n1. 甲 @alice 约 $100\n做了工具很好用\n\n2. 乙 @carol 约 $50\n别的介绍' };
  const m = C.quoteMention(quoted, 'alice');
  assert.ok(m.includes('@alice') && m.includes('做了工具很好用') && !m.includes('@carol'));
  assert.strictEqual(C.quoteMention({ authorHandle: 'alice', text: '@alice 自己' }, 'alice'), '');
  assert.strictEqual(C.quoteMention({ authorHandle: 'bob', text: '没提任何人' }, 'alice'), '');
  assert.strictEqual(X.copilot.quoteMention(quoted, 'alice'), m);
});

t('authorDisplayName 剔除 handle 占位名', () => {
  assert.strictEqual(C.authorDisplayName('bob', 'bob', '@bob', 'Bob 老师'), 'Bob 老师');
  assert.strictEqual(C.authorDisplayName('bob', 'bob'), '');
  assert.strictEqual(X.copilot.authorDisplayName('bob', ' BOB ', '鲍勃'), '鲍勃');
});

t('引用提示词：致谢/焦点/视角/WHY/结尾三语齐', () => {
  for (const lang of ['zh', 'en', 'ja']) {
    const p = C.buildStructuredPrompt({
      mode: 'quote', lang, myHandle: 'alice', templateId: 'connect',
      sourceTweet: { authorHandle: 'bob', authorName: '鲍勃', text: '外层点评',
        quoted: { authorHandle: 'bob', authorName: '鲍勃', text: '推荐 @alice 的工具，真的好用' } },
    });
    assert.ok(p.includes('鲍勃'), lang + ' 显示名');
    assert.ok(!p.includes('· @bob'), lang + ' 头行不用 handle');
  }
  const zh = C.buildStructuredPrompt({
    mode: 'quote', lang: 'zh', myHandle: 'alice', templateId: 'connect',
    sourceTweet: { authorHandle: 'bob', authorName: '鲍勃', text: '外层',
      quoted: { authorHandle: 'bob', authorName: '鲍勃', text: '推荐 @alice 的工具，真的好用' } },
  });
  assert.ok(zh.includes('原帖提到了当前发布账号'));
  assert.ok(zh.includes('感谢鲍勃'));
  assert.ok(zh.includes('这个角度能让读者看到什么'));
  assert.ok(zh.includes('真诚回应本身就是互动'));
  assert.ok(zh.includes('用显示名「鲍勃」'));
});

t('引用自己不致谢不焦点；普通帖带结尾规则', () => {
  const self = C.buildStructuredPrompt({
    mode: 'quote', lang: 'zh', myHandle: 'alice', quoteSelf: true,
    sourceTweet: { authorHandle: 'alice', authorName: '爱丽丝', text: '我自己的旧帖 @alice' },
  });
  assert.ok(!self.includes('原帖提到了当前发布账号'));
  assert.ok(self.includes('引用自己的旧帖时'));
  const post = C.buildStructuredPrompt({ mode: 'post', lang: 'zh', myHandle: 'alice', sourceTweet: { text: '素材' } });
  assert.ok(post.includes('删掉专为引人回复、点赞或转发而追加的尾句'));
});

t('FEED_SPIRITS reply/quote 新道具且无标签间空白', () => {
  assert.ok(C.FEED_SPIRITS.reply.includes('#00ae86'));
  assert.ok(C.FEED_SPIRITS.quote.includes('#8054e8'));
  assert.ok(!/>\s+</.test(C.FEED_SPIRITS.quote));
});

t('videoSourceFor 默认 mp4、streaming 回退 m3u8', () => {
  const src = read('src/store-adapter.js');
  assert.ok(src.includes("videoSourceFor(item, {streaming = false} = {})"));
  assert.ok(src.includes('m3u8'));
  assert.strictEqual(X.copilot.videoSourceFor({}), '');
});

t('发布后直达详情接线（native id + status URL + 排除被引帖）', () => {
  const front = read('src/ai-sprite-front.js');
  assert.ok(front.includes("data.source === 'xam:native-post-id'"));
  assert.ok(front.includes("'/status/' + finalId"));
  assert.ok(front.includes('id !== quotedId'));
  assert.ok(!front.includes("'#xam-post/' + publishedId"));
  assert.ok(read('src/inject.js').includes("source: 'xam:native-post-id'"));
});

t('front 引用专属风格卡与默认分开记', () => {
  const front = read('src/ai-sprite-front.js');
  assert.ok(front.includes("const QUOTE_STYLE_IDS = ['thanks', 'connect']"));
  assert.ok(front.includes('state.activeStyleQuote'));
  assert.ok(front.includes('myHandle: selfHandle'));
});

t('通知人物卡粉丝在关注前（0.1.38）', () => {
  const src = read('src/store/notification-people/index.js');
  assert.ok(src.indexOf("addStat('followers'") < src.indexOf("addStat('following-count'"));
});

t('粉丝洞察列表只显时间 + 错误状态条，仍 free 不门控', () => {
  const FI = require(path.join(ROOT, 'src/store/follower-insights/index.js'));
  const helpers = { L3: (zh) => zh, esc: (s) => String(s), refresh: () => '', spirit: () => '<i>spirit</i>' };
  const now = Date.now();
  const html = FI.render({ handle: 'alice', now, tz: 'local',
    data: { updatedAt: now, people: [{ handle: 'bob', name: 'Bob', bio: '做 AI 工具', at: now - 3600000, grouped: true }] } },
    { filter: 'all', busy: false, error: '读取失败', playing: false }, helpers);
  assert.ok(html.includes('fi-status') && html.includes('读取失败'));
  assert.ok(html.includes('fi-person-time'));
  assert.ok(!html.includes('合并通知') && !html.includes('关注通知'));
  assert.ok(read('src/monetization-config.js').includes("id: 'follower-insights',    name: '粉丝洞察',                 tier: 'free'"));
});

t('desk-nav 横滚 CSS（删 container 收缩）', () => {
  const css = read('src/workbench.css');
  assert.ok(css.includes('.xwb-studio-chips{flex-wrap:nowrap'));
  assert.ok(css.includes('overscroll-behavior-x:contain'));
  assert.ok(!css.includes('@container (max-width:265px){.xwb-studio-chips'));
});

t('不跟项不带回：post-export/post-markdown/festival/xbti 无新增', () => {
  const manifest = JSON.parse(read('manifest.json'));
  const war = JSON.stringify(manifest.web_accessible_resources || []);
  assert.ok(!war.includes('post-export') && !war.includes('fflate'));
  assert.ok(!fs.existsSync(path.join(ROOT, 'src/pro/post-export')));
  assert.ok(!fs.existsSync(path.join(ROOT, 'src/store/post-markdown')));
  assert.ok(!fs.existsSync(path.join(ROOT, 'src/store/festival')));
  assert.ok(!fs.existsSync(path.join(ROOT, 'src/store/xbti')));
  const en = JSON.parse(read('src/i18n-en.json'));
  const ja = JSON.parse(read('src/i18n-ja.json'));
  assert.strictEqual(en['感谢好评'], 'Thanks');
  assert.ok(ja['感谢好评']);
});

t('content：reply 精灵图 + 文章阅读器富文本区排除动作按钮', () => {
  const src = read('src/content.js');
  assert.ok(!src.includes("if (mode === 'reply') return core.MASCOT_MINI_SVG"));
  assert.strictEqual((src.match(/twitterArticleRichTextView/g) || []).length, 2);
});

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
