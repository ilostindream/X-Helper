'use strict';
/* 第七轮 A 路回归：引用专属默认 front 生效且不被入口程序默认删掉、
 * native id（inject !parent 守卫 / first-wins / 350ms 宽限 /
 * parseStatusHref 对齐防被引帖）、myDisplayName 补传、模板 iconPath
 * 存在或为空、ja WHY 引用改写、connect en 标签、intent 直达缺口明示。 */
const fs = require('fs'), path = require('path'), assert = require('assert'), vm = require('vm');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
let pass = 0, fail = 0;
function t(name, fn) {
  try { fn(); pass++; console.log('  ✓ ' + name); }
  catch (e) { fail++; console.log('  ✗ ' + name + ' → ' + (e && e.message)); }
}
const front = read('src/ai-sprite-front.js');
const C = require(path.join(ROOT, 'src/ai-sprite-core.js'));
function extract(src, startMark, endMark) {
  const a = src.indexOf(startMark), b = src.indexOf(endMark, a);
  assert.ok(a >= 0 && b > a, 'extract ' + startMark);
  return src.slice(a, b);
}
t('P1：activeStyle=sharp + activeStyleQuote=thanks 带 style question 打开引用 → thanks 且覆盖保留；手选共享卡才清除', () => {
  const body = extract(front, 'function quoteStyleOverride()', 'function fmtAgo(');
  const harness = `
    const STYLE_IDS = ['follow','sharp','surprise','concise','question','story','default','humor'];
    const REPLY_STYLE_IDS = ['witty','warm','engage','value'];
    const QUOTE_STYLE_IDS = ['thanks','connect'];
    const STYLE_LABELS = { sharp:'反常识', question:'引用短评', thanks:'感谢好评' };
    let state = { activeStylePost: 'sharp', activeStyleQuote: 'thanks' };
    let activeStyle = 'sharp'; let activeTask = 'write'; let busy = false; let drafts = [];
    let quoteMode = true;
    const isQuoteMode = () => quoteMode && activeTask !== 'reply';
    const hasVoice = () => false;
    const stashDrafts = () => {}; const saveState = () => {};
    const syncStylesRow = () => {}; const syncFoot = () => {};
    const restoreCached = () => false; const markParamsChanged = () => {};
    const styleLabel = (id) => STYLE_LABELS[id] || id;
    ${body}
    module.exports = {
      openQuoteProgrammatic: () => chooseStyle('question', { programmatic: true }),
      applyDefault: () => applyQuoteStyleDefault(),
      handPick: (id) => chooseStyle(id),
      setQuoteMode: (v) => { quoteMode = v; },
      get: () => ({ activeStyle, state: Object.assign({}, state) }),
    };`;
  const m = { exports: {} };
  vm.runInNewContext(harness, { module: m, console });
  const api = m.exports;
  api.openQuoteProgrammatic();
  assert.strictEqual(api.get().activeStyle, 'thanks', '覆盖直接生效');
  assert.strictEqual(api.get().state.activeStyleQuote, 'thanks', '程序默认不删覆盖');
  assert.strictEqual(api.get().state.activeStylePost, 'sharp', '程序默认不改原稿默认');
  api.handPick('sharp');
  assert.strictEqual(api.get().activeStyle, 'sharp');
  assert.strictEqual(api.get().state.activeStyleQuote, undefined, '手选共享卡才清除覆盖');
  assert.strictEqual(api.get().state.activeStylePost, 'sharp');
  api.handPick('connect');
  assert.strictEqual(api.get().state.activeStyleQuote, 'connect', '手选引用专属记覆盖');
  api.setQuoteMode(false);
  assert.strictEqual(api.applyDefault(), false, '非 quote 不覆盖');
});
t('P1：chooseTask 不再要求当前风格失效才覆盖；入口带 programmatic', () => {
  assert.ok(front.includes('applyQuoteStyleDefault();'));
  assert.ok(!front.includes("STYLE_CARD_IDS.indexOf(activeStyle) < 0 && QUOTE_STYLE_IDS.indexOf(activeStyle) < 0"));
  assert.ok(front.includes("chooseStyle(o.style, { programmatic: true })"));
});
t('P2 inject：native-post-id 仅 !parent 透传（原版 net-tap）', () => {
  const inject = read('src/inject.js');
  assert.ok(/if \(!parent\) post\(\{ source: 'xam:native-post-id'/.test(inject));
});
t('P2 front：native id first-wins + 确认后 350ms 宽限且监听未摘', () => {
  assert.ok(front.includes('if (!nativeId) nativeId = String(data.id);'));
  const grace = front.indexOf('await wait(350);');
  assert.ok(grace > 0, '350ms 宽限存在');
  const removeAfter = front.indexOf("window.removeEventListener('message', captureId);", grace);
  assert.ok(removeAfter > grace, '宽限在摘监听之前');
});
t('P3 parsePublishedStatusId：i/i-web/mobile/www 接受，他人与被引帖拒绝', () => {
  const body = extract(front, 'function parsePublishedStatusId(', 'async function publishDraft()');
  const m = { exports: {} };
  vm.runInNewContext(body + '\nmodule.exports = parsePublishedStatusId;', { module: m, console });
  const f = m.exports;
  assert.strictEqual(f('https://x.com/i/status/111', 'alice', '999'), '111');
  assert.strictEqual(f('https://x.com/i/web/status/112', 'alice', '999'), '112');
  assert.strictEqual(f('https://mobile.twitter.com/alice/status/113', 'alice', '999'), '113');
  assert.strictEqual(f('https://www.x.com/Alice/status/114?s=20', 'alice', '999'), '114');
  assert.strictEqual(f('/i/status/115', 'alice', '999'), '115');
  assert.strictEqual(f('https://x.com/bob/status/116', 'alice', '999'), '', '他人帖不认');
  assert.strictEqual(f('https://x.com/i/status/999', 'alice', '999'), '', '被引帖 id 不认');
  assert.strictEqual(f('https://x.com/alice/status/999', 'alice', '999'), '', '被引帖 id 不认（作者段）');
  assert.strictEqual(f('https://evil.example/alice/status/117', 'alice', ''), '');
  assert.strictEqual(f('', 'alice', ''), '');
});
t('P3 myDisplayName：front 从 authors/资料快照取并传入，提示词出现显示名段', () => {
  assert.ok(front.includes('myDisplayName: selfDisplayName'));
  assert.ok(front.includes('data.authors[selfHandle]'));
  assert.ok(front.includes("'xam_account_profile_v1'"));
  const p = C.buildStructuredPrompt({
    mode: 'quote', lang: 'zh', myHandle: 'alice', myDisplayName: '爱丽丝老师', templateId: 'connect',
    sourceTweet: { authorHandle: 'bob', authorName: '鲍勃', text: '外层点评' },
  });
  assert.ok(p.includes('@alice') && p.includes('爱丽丝老师'), 'quotePerspective 身份段带显示名');
});
t('P3 iconPath：所有模板 iconPath 存在或为空，置空走无图分支', () => {
  const ctx = { console, URL, Date, Math, JSON, Object, Array, String, Number, Boolean, RegExp, Error, Promise, Map, Set, WeakMap,
    chrome: { runtime: { getURL: (p) => 'chrome-extension://test/' + p } } };
  ctx.globalThis = ctx; ctx.window = ctx; ctx.self = ctx;
  vm.createContext(ctx);
  vm.runInContext(read('src/text-core.js'), ctx);
  vm.runInContext(read('src/store-adapter.js'), ctx);
  const X = ctx.XAM;
  const all = [...X.copilot.TEMPLATES, ...X.copilot.REPLY_TEMPLATES, ...X.copilot.QUOTE_STYLES, X.copilot.VOICE_NATIVE_TEMPLATE];
  assert.ok(all.length >= 11);
  for (const tpl of all) {
    assert.ok(!tpl.iconPath || fs.existsSync(path.join(ROOT, tpl.iconPath)),
      tpl.id + ' iconPath 存在或为空: ' + tpl.iconPath);
  }
  const thanks = X.copilot.QUOTE_STYLES.find((x) => x.id === 'thanks');
  assert.strictEqual(X.view.copilotIconUrl(thanks), '', '置空不拼 tpl-thanks 坏图');
  const card = X.view.renderWritingStyleCard(thanks, { selected: 'thanks' });
  assert.ok(!card.includes('<img'), '无图分支不渲染 img');
  assert.ok(card.includes('感谢好评'));
  const surprise = X.copilot.TEMPLATES.find((x) => x.id === 'surprise');
  assert.ok(fs.existsSync(path.join(ROOT, surprise.iconPath)), 'surprise 真资产保留');
  assert.ok(X.view.copilotIconUrl(surprise).endsWith('icons/tpl-surprise.png'));
});
t('小漂移 ja WHY：quote/reply/post 分别改写', () => {
  const base = { mode: 'quote', lang: 'ja', myHandle: 'alice', templateId: 'connect',
    sourceTweet: { authorHandle: 'bob', authorName: 'ボブ', text: '外側のコメント' } };
  assert.ok(C.buildStructuredPrompt(base).includes('読者が自分の視点から何を得られるか'));
  const reply = C.buildStructuredPrompt({ mode: 'reply', lang: 'ja', myHandle: 'alice', templateId: 'engage',
    sourceTweet: { authorHandle: 'bob', text: '返信元' } });
  assert.ok(reply.includes('この返信の切り口がなぜ好まれるか'));
  const post = C.buildStructuredPrompt({ mode: 'post', lang: 'ja', myHandle: 'alice', topic: '素材' });
  assert.ok(post.includes('この切り口がなぜ本人に合うか'));
});
t('小漂移 en 标签：connect=Connect，engage 共用键不动', () => {
  assert.ok(front.includes("const STYLE_LABELS_EN = { connect: 'Connect' };"));
  assert.ok(front.includes('styleLabel(activeStyle)') && front.includes('styleLabel(id)'));
  const en = JSON.parse(read('src/i18n-en.json'));
  assert.strictEqual(en['走心互动'], 'Engaging reply', 'reply engage 键不破坏');
});
t('引用 intent 直达缺口在代码注释明示，不假装已接', () => {
  assert.ok(front.includes('引用帖发布后直达详情缺失'));
  assert.ok(front.includes('requestQuoteTweetSend'));
  assert.ok(front.includes('本轮不接'));
});
console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
