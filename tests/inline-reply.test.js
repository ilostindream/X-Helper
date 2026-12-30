/* 回归：详情页内联回复框（Stone 截图：四按钮挤在编辑框上方、书签数 32 重复）。
 * 2026-12-26 Stone 要求去掉「帮我评价」、工具栏图片/GIF 旁加表情钮；
 * 同日再要求详情页内联回复框也挂四按钮（撤销/润色/中译英/AI写稿）。 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8');
let pass = 0, fail = 0;
const ok = (name, fn) => { try { fn(); pass++; console.log('  ✓ ' + name); } catch (e) { fail++; console.log('  ✗ ' + name + ' — ' + e.message); } };

const content = read('content.js');
const i18n = require('./helpers/i18n.js').virtualSource();
const wb = read('workbench.js');
const wcore = read('workbench-core.js');

ok('帮我评价已去掉：无创建/落点/点击逻辑，存量摘除', () => {
  const seg = content.slice(content.indexOf('function decorateExtraBtns'), content.indexOf('function decorateAiBtn'));
  assert.ok(!seg.includes("t('帮我评价')"), 'no eval label creation');
  assert.ok(!content.includes('placeEvalBtn') && !content.includes('openInlineReplyWriting') && !content.includes('aiEvaluateParent'), 'eval logic removed');
  assert.ok(content.includes("querySelectorAll('.xam-eval-btn')"), 'stock eval removed');
  assert.ok(!content.includes('.xam-eval-btn:hover'), 'eval css removed');
});

ok('表情钮：图片/GIF 旁、X 原生图标、原生钮已在不重复挂', () => {
  const seg = content.slice(content.indexOf('function decorateEmojiBtn'), content.indexOf('function closeEmojiPanel'));
  assert.ok(seg.includes('nativeEmojiBtnIn(bar)'), 'native check');
  assert.ok(seg.includes('const anchor = gif || media'), 'after GIF/media');
  assert.ok(seg.includes('nativeSvg.outerHTML'), 'clone X native icon');
  assert.ok(seg.includes("t('表情符号')"), 'aria i18n');
});

ok('表情面板：先调用 X 内置选择器，无原生才自有面板插入光标处', () => {
  const seg = content.slice(content.indexOf('function toggleEmojiPanel'), content.indexOf('function decorateExtraBtns'));
  assert.ok(seg.includes('native.click()'), 'native picker first');
  assert.ok(seg.includes('xam-emoji-panel') && seg.includes('EMOJI_GROUPS'), 'own panel fallback');
  assert.ok(seg.includes("new ClipboardEvent('paste'"), 'paste channel insert at cursor');
  assert.ok(seg.includes('emojiSavedRange'), 'selection preserved');
});

ok('详情页内联框也挂四按钮（与弹窗同口径）、表情钮不与原生重复', () => {
  const seg = content.slice(content.indexOf('function decorateToolbars'), content.indexOf('function decorateExtraBtns'));
  assert.ok(!seg.includes('inlineDetail'), 'no inline-detail exclusion branch');
  assert.ok(!content.includes('inlineDetail'), 'inlineDetail removed entirely');
  for (const fn of ['decorateAiBtn(bar, mode)', 'decorateExtraBtns(bar, mode)', 'decorateA2eBtn(bar, mode)', 'decorateUndoBtn(bar)']) {
    assert.ok(seg.includes(fn), 'hangs ' + fn);
  }
  assert.ok(seg.includes('decorateEmojiBtn(bar)'), 'emoji inline too');
  assert.ok(seg.includes('ensureComposerActions(bar)'), 'row placement收口');
  // 位置：无真权限行退工具栏发送钮左侧（内联框落点与弹窗版一致）
  const row = content.slice(content.indexOf('function ensureComposerActions'), content.indexOf('function decorateToolbars'));
  assert.ok(row.includes('permissionSlotOf(bar, box)'), 'genuine permission row first');
  assert.ok(row.includes('[data-testid="tweetButton"], [data-testid="tweetButtonInline"]'), 'inline send anchor');
  assert.ok(row.includes('bar.insertBefore(row, anchor)'), 'row before send button');
  // 表情：X 原生已在不重复挂、存量自有钮摘除
  const emo = content.slice(content.indexOf('function decorateEmojiBtn'), content.indexOf('function closeEmojiPanel'));
  assert.ok(emo.includes('if (native) { if (btn) btn.remove(); return; }'), 'native emoji dedupe');
});

ok('中译英自动识别：英文显英译中、中文显中译英，所有 composer 统一、回译往复', () => {
  const seg = content.slice(content.indexOf('function a2eMode'), content.indexOf('function decorateUndoBtn'));
  // 方向状态挂按钮自身，各 composer（弹窗/内联/主发帖框）共用同一套 decorate/a2eRun
  assert.ok(seg.includes("btn.dataset.xamDir === 'back'"), 'dir state on button');
  assert.ok(content.includes('decorateA2eBtn(bar, mode)'), 'single hang path for all composers');
  // 文案随方向：正向中译英/日/韩（母语化档母语化），反向按识别源语言英/日/韩译中
  for (const k of ['中译英', '中译日', '中译韩', '英译中', '日译中', '韩译中', '母语化']) {
    assert.ok(seg.includes("'" + k + "'"), 'label ' + k);
  }
  assert.ok(seg.includes('a2eLabel(btn)'), 'paint label by dir');
  assert.ok(seg.includes("'把输入框里的译文译回中文'"), 'back aria');
  // 反向固定直译回简体中文；成功替换才翻方向，失败/降级不翻
  assert.ok(seg.includes("await api(src, 'zh-Hans', { mode: 'literal' })"), 'back translates to zh-Hans literal');
  assert.ok(seg.includes("btn.dataset.xamDir = dir === 'back' ? 'fwd' : 'back'"), 'flip on success');
  assert.ok(seg.indexOf('btn.dataset.xamDir = dir') > seg.indexOf('if (ok)'), 'flip only inside ok branch');
  // 自动识别接线：挂载即识别、点击按实际语言定方向、输入即时跟随、扫描兜底同步
  assert.ok(seg.includes('a2eSyncBox(box, btn)'), 'detect on mount (default-English draft)');
  assert.ok(seg.includes('a2eSync(btn, src)'), 'detect on click');
  assert.ok(seg.includes('a2eSync(btn, out)'), 're-detect translation for back-translate');
  assert.ok(seg.includes("document.addEventListener('input'"), 'label follows typing');
  assert.ok(content.includes('a2eSyncBox(box0, a2e)'), 'scan sync for paste/programmatic fill');
  // sig 含方向与源语言，扫描 stale 判定同步（含方向才不每轮重绘）
  assert.ok(seg.includes("a2eMode() + '|' + a2eTarget() + '|' + a2eDir(btn)"), 'sig includes dir');
  assert.ok(content.includes('a2e.dataset.xamSig !== a2eSig(a2e)'), 'stale check includes dir+src');
  // 三语键（复用既有，无新增）
  for (const k of ['"英译中": "EN → ZH"', '"日译中": "JA → ZH"', '"韩译中": "KO → ZH"',
    '"英译中": "英→中"', '"日译中": "日→中"', '"韩译中": "韓→中"']) {
    assert.ok(i18n.includes(k), 'i18n ' + k);
  }
  // 识别函数实测：抽源码真跑
  const fnSeg = content.slice(content.indexOf('function a2eDetect'), content.indexOf('function a2eSyncBox'));
  const api = new Function(fnSeg + '; return { a2eDetect, a2eSync };')();
  const btn = { dataset: {} };
  // Stone 截图场景：回复框默认英文 → 英译中（back/src=en），不再点不动
  api.a2eSync(btn, "yeah it's almost always the card, gpt's payment processor quietly blocks cards that worked fine before.");
  assert.strictEqual(btn.dataset.xamDir, 'back', 'english draft -> back');
  assert.strictEqual(btn.dataset.xamSrc, 'en', 'english draft src=en');
  // 中文 → 中译英；译成英文后翻英译中；再译回中文翻回中译英（往复）
  api.a2eSync(btn, '这张卡之前明明能付，现在突然被拦了，换张新卡就好了');
  assert.strictEqual(btn.dataset.xamDir, 'fwd', 'chinese -> fwd');
  api.a2eSync(btn, 'This card worked before but suddenly got blocked, a new card fixed it');
  assert.strictEqual(btn.dataset.xamDir, 'back', 'translated english -> back');
  api.a2eSync(btn, '这张卡之前能用，突然被拦，换新卡解决了');
  assert.strictEqual(btn.dataset.xamDir, 'fwd', 'back-translated chinese -> fwd');
  // 中文夹英文术语/URL/@账号不误判英文
  assert.strictEqual(api.a2eDetect('我用 ChatGPT 和 Claude Code 写代码，效果真的不错 https://example.com/very/long/path @someone'), 'zh', 'zh with terms/url/handle');
  // 英文夹少量中文注释仍判英文
  assert.strictEqual(api.a2eDetect('this is a really long english sentence with only a little 中文 inside it ok'), 'en', 'en with little zh');
  // 日/韩同理
  api.a2eSync(btn, 'これはテストです。今日はいい天気ですね');
  assert.strictEqual(btn.dataset.xamDir + '/' + btn.dataset.xamSrc, 'back/ja', 'japanese -> 日译中');
  api.a2eSync(btn, '이것은 테스트입니다. 오늘 날씨가 좋습니다');
  assert.strictEqual(btn.dataset.xamDir + '/' + btn.dataset.xamSrc, 'back/ko', 'korean -> 韩译中');
  // 空框/纯符号默认中译英；占比接近保持现方向不跳变
  api.a2eSync(btn, '  😀😀 123 ');
  assert.strictEqual(btn.dataset.xamDir, 'fwd', 'empty/symbols -> fwd');
  btn.dataset.xamDir = 'back'; btn.dataset.xamSrc = 'en';
  api.a2eSync(btn, '你好世界 hello world this test');
  assert.strictEqual(btn.dataset.xamDir, 'back', 'mix keeps current dir');
});

ok('权限行只认真权限文案，防内联框误挂编辑框上方', () => {
  assert.ok(content.includes('所有人可以回复|Everyone can reply|Who can reply|回复权限'), 'genuine permission row only');
});

ok('书签数：X 原生已显示时不重复挂（截图 32 上下各一个）', () => {
  const seg = content.slice(content.indexOf('function bookmarkCountMark'), content.indexOf('一键转发到新浪微博'));
  assert.ok(seg.includes('nativeTxt'), 'native count check');
  assert.ok(seg.includes("if (/\\d/.test(nativeTxt))"), 'skip when native present');
});

ok('三语：表情符号 en/ja 齐全（帮我评价词条留给时间线入口）', () => {
  assert.ok(i18n.includes('"表情符号": "Emoji"') && i18n.includes('"表情符号": "絵文字"'), 'emoji en/ja');
  assert.ok(i18n.includes('"帮我评价": "Reply"'), 'en Reply');
  assert.ok(i18n.includes('"用蓝V小精灵帮我评价": "Reply with X Helper Copilot"'), 'en aria');
  assert.ok(i18n.includes('"用蓝V小精灵帮我评价": "Copilotで返信を手伝う"'), 'ja aria');
});

ok('头部徽章：认证账号/未认证二选一常显（Stone 定）', () => {
  assert.ok(wb.includes('id="xwbVbadgeText">'), 'shell badge');
  assert.ok(wb.includes("t(isVerified ? '认证账号' : '未认证')"), 'binary by verified state');
  assert.ok(wcore.includes('me.verified === true'), 'author verified flag honored');
  assert.ok(i18n.includes('"未认证": "Not verified"') && i18n.includes('"未认证": "未認証"'), '未认证 en/ja');
});

ok('流速悬浮卡补原版三块：公式行/来源行/互动率区块，六格保留', () => {
  const tt = read('tooltip-core.js');
  assert.ok(tt.includes('xam-tt-formula') && tt.includes('xam-tt-source') && tt.includes('xam-tt-eng'), 'three blocks rendered');
  assert.ok(tt.indexOf('c.formula') < tt.indexOf('if (c.score)'), 'formula before score');
  assert.ok(tt.indexOf('c.eng') > tt.indexOf('xam-tt-grid'), 'eng after six cells');
  assert.ok(content.includes('次曝光 ÷ ') && content.includes('+ageH.toFixed(2)'), 'views ÷ hours formula');
  assert.ok(content.includes('数据来源：X 原帖曝光与互动计数'), 'source line');
  assert.ok(content.includes('（赞 + 转发 + 回复）÷ 曝光'), 'eng formula');
  assert.ok(content.includes('次，未计入上行'), 'bookmarks excluded note');
  assert.ok(content.includes('rows: []'), 'six cells kept');
});

console.log('inline reply align: ' + pass + ' pass, ' + fail + ' fail');
console.log('结果: ' + pass + ' 通过, ' + fail + ' 失败');
process.exit(fail ? 1 : 0);
