/* XGuru 0.1.24 对齐第一批（口径+适配）+ 文章注释定位 rev2 回归 */
'use strict';
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const vm = require('vm');
const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8').replace(/\r\n/g, '\n');
let pass = 0, fail = 0;
function t(name, fn) {
  try { fn(); pass++; console.log('  ✓ ' + name); }
  catch (e) { fail++; console.log('  ✗ ' + name + ' — ' + (e && e.message)); }
}
function load(p) {
  const g = { console, setTimeout, clearTimeout };
  g.window = g; g.globalThis = g;
  vm.runInNewContext(read(p), g);
  return g.XAM;
}
const T = load('src/text-core.js').Text;
const HI = load('src/hover-intent.js').hoverIntent;
const Sprite = load('src/ai-sprite-core.js').aiSpriteCore;
const Brain = require(path.join(root, 'src/ai-brain-core.js'));

t('1 数字截断：向零截断一位 + 硬阈值 + 负数', () => {
  assert.strictEqual(T.count(999950, 'zh'), '99.9万');
  assert.strictEqual(T.count(99995000, 'zh'), '9999.5万');
  assert.strictEqual(T.count(100000000, 'zh'), '1.0亿');
  assert.strictEqual(T.count(-12345, 'zh'), '-1.2万');
  assert.strictEqual(T.count(-0.4), '0');
  assert.strictEqual(T.count(9999.9, 'en'), '9,999');
  assert.strictEqual(T.count(-9999.9, 'en'), '-9,999');
  assert.strictEqual(T.count(392788, 'en', { trim: true }), '392.7K');
  assert.strictEqual(T.count(999950000, 'en'), '999.9M');
  assert.strictEqual(T.count(1000000000, 'en'), '1.0B');
});
t('1 流速向下截断', () => {
  assert.strictEqual(T.velocity(341.9), '341/h');
  assert.strictEqual(T.velocity(1899), '1.8k/h');
  assert.strictEqual(T.velocity(128999), '128k/h');
  assert.strictEqual(T.velocity(999500), '999k/h');
  assert.strictEqual(T.velocity(1299999), '1.2M/h');
  assert.strictEqual(T.velocity(999999999), '999M/h');
});
t('2 hover-intent 数值与安全多边形', () => {
  assert.strictEqual(HI.CLOSE_DELAY, 260);
  assert.strictEqual(HI.SWITCH_DELAY, 140);
  assert.strictEqual(HI.BUFFER, 8);
  assert.strictEqual(HI.ORIGIN_PAD, 6);
  assert.strictEqual(HI.TOWARD_SLOPE, 0.35);
  const poly = HI.buildSafePolygon({ x: 100, y: 100 }, { left: 50, top: 140, right: 250, bottom: 300 }, 'bottom');
  assert.ok(Array.isArray(poly) && poly.length >= 3);
  assert.strictEqual(HI.pointInPolygon({ x: 150, y: 200 }, poly), true);
  const tt = read('src/tooltip-core.js'), wb = read('src/workbench.js'), ct = read('src/content.js');
  assert.ok(tt.includes('closeDelay: 260') && tt.includes('switchDelay: 140'), 'tip 260/140');
  assert.ok(ct.includes('tt.leave(ev)'), '速度徽章 leave');
  assert.ok(wb.includes('analysisHistHover') && wb.includes('closeDelay: 260'), '分析历史菜单接入');
  assert.ok(read('manifest.json').includes('src/hover-intent.js'), 'manifest 注册');
});
t('3 x-web：Relay 合并/通知双路/CreateNoteTweet/userResult', () => {
  const inj = read('src/inject.js');
  for (const k of ['mergeTemplateVariables', '__relay_internal__pv__', 'a0mvFySD3-SneXZm-1XSFw',
    'NotificationsTimeline', 'notetweet_create', 'userResultByScreenName',
    'user_result_by_screen_name', 'relationshipCounts', 'profileImageUrlHttps',
    "timelineType === 'All'", 'api.x.com/graphql']) {
    assert.ok(inj.includes(k), k);
  }
  // merge 行为：沙箱执行 inject 太重，抽函数切片验证保留 PV 只覆盖目标字段
  const i = inj.indexOf('function mergeTemplateVariables');
  const j = inj.indexOf('window.__xamMergeGqlVars', i);
  const ctx = { console, URL, location: { origin: 'https://x.com' } };
  vm.createContext(ctx);
  vm.runInContext(inj.slice(i, j) + '\n;this.__m = mergeTemplateVariables;', ctx);
  const tpl = new URL('https://api.x.com/graphql/qid/NotificationsTimeline?variables=' +
    encodeURIComponent(JSON.stringify({ timelineType: 'All', count: 20, cursor: 'abc', __relay_internal__pv__x: true })));
  const merged = JSON.parse(ctx.__m('NotificationsTimeline', tpl, { timelineType: 'Mentions', count: 40 }));
  assert.strictEqual(merged.timelineType, 'Mentions');
  assert.strictEqual(merged.count, 40);
  assert.strictEqual(merged.cursor, null);
  assert.strictEqual(merged.__relay_internal__pv__x, true);
  const tpl2 = new URL('https://x.com/i/api/graphql/qid/UserByScreenName?variables=' +
    encodeURIComponent(JSON.stringify({ screen_name: 'a', withSafetyModeUserFields: true })));
  assert.strictEqual(ctx.__m('UserByScreenName', tpl2, { screen_name: 'b' }),
    JSON.stringify({ screen_name: 'b' }), '非 Relay 返回 incoming（原版口径）');
});
t('4 xct 预捕获/重试/kind + Grok 超时文案 + 免费降级', () => {
  const xct = read('src/xct-signer.js');
  for (const k of ['capturedChunkId', 'capturedFrames', 'captureFromDoc', 'extractFrameSpecs',
    'fetchHomeHtmlOnce(15000)', "kind: 'timeout'", 'MutationObserver']) {
    assert.ok(xct.includes(k), k);
  }
  assert.ok(read('src/grok-client.js').includes("kind: (e && e.kind)"), 'grok-client kind');
  const cls = Brain.classifyGrokError({ kind: 'timeout', error: 'xct: home fetch timeout' });
  assert.strictEqual(cls.zh, '连接 Grok 超时，请重试');
  assert.strictEqual(cls.en, 'Connecting to Grok timed out. Please retry.');
  assert.ok(cls.ja.includes('タイムアウト'));
  assert.strictEqual(cls.timedOut, true);
  const rl = Brain.classifyGrokError({ code: 'grok_rate_limited' });
  assert.strictEqual(rl.zh, 'Grok 请求过于频繁或额度已用完，请稍后重试'); // 0.1.26 ai-brain 文案
  assert.strictEqual(rl.en, 'Grok usage limit reached. Please try again later.');
  assert.ok(read('src/workbench.js').includes('本周额度已用尽，可等待下周重置'));
  assert.ok(read('src/ai-sprite-front.js').includes('本周额度已用尽，可等待下周重置'));
});
t('5 form 编辑器：多语言提交 + 原生 setter', () => {
  const ct = read('src/content.js'), sf = read('src/ai-sprite-front.js');
  assert.ok(ct.includes('FORM_SUBMIT_RE = /^(?:reply|回复|回覆|返信|post|发帖|發佈|发布)$/i'));
  assert.ok(ct.includes('form textarea') && ct.includes('isFormSubmitBtn') && ct.includes('formComposerBars'));
  assert.ok(ct.includes('HTMLTextAreaElement.prototype') && ct.includes('setNativeValue'));
  assert.ok(sf.includes('form textarea') && sf.includes('setNativeValue'));
});
t('6 gallery 底边对齐 clamp 最低132', () => {
  const wb = read('src/workbench.js');
  assert.ok(wb.includes('Math.min(window.innerHeight - 12, 132)'));
  assert.ok(wb.includes("alignItems = 'flex-end'"));
  assert.ok(wb.includes('big.style.maxHeight = height'));
});
t('7 grok-image 无生图入口（第二十三轮文本私密通道已接、生图仍待 Stone 拍板）', () => {
  const all = ['src/ai-sprite-front.js', 'src/content.js', 'src/background.js'].map(read).join('\n');
  assert.ok(!/function waitForPicture|function generatedPicture|function readPicture|'xguru:grok-image'|'xam:grok-image'/.test(all), 'Stone 未拍板，不新增生图入口（注释提及不算）');
  assert.ok(/nativeGrokTextTab/.test(all), '文本私密对话通道已接线');
});
t('8 草稿防污染：剥表头/只表头不生成/未闭合阈值', () => {
  assert.strictEqual(JSON.stringify(
    Sprite.parseCopilotDrafts('```text\n复制\n这是一条足够长的草稿内容啊啊啊\n```', 1).drafts), JSON.stringify(['这是一条足够长的草稿内容啊啊啊']));
  assert.strictEqual(JSON.stringify(
    Sprite.parseCopilotDrafts('```markdown\nコピー\n복사됨\n第二条足够长的草稿内容啊啊\n```', 1).drafts), JSON.stringify(['第二条足够长的草稿内容啊啊']));
  assert.strictEqual(Sprite.parseCopilotDrafts('```\ntext\n复制\n```', 1).drafts.length, 0);
  // 未闭合：清洗后 ≥12 才收（表头不计入长度）
  assert.strictEqual(Sprite.parseCopilotDrafts('```text\n复制\n短', 1).drafts.length, 0);
  assert.strictEqual(Sprite.parseCopilotDrafts('```text\n复制\n这条未闭合草稿足够长啊啊', 1).drafts.length, 1);
});
t('9 版本号点击复制底栏+设置页 1600ms', () => {
  const wb = read('src/workbench.js'), css = read('src/workbench.css');
  assert.ok(wb.includes("versionBtnHtml('xwb-foot-ver')") && wb.includes("versionBtnHtml('xwb-set-ver')"));
  assert.ok(wb.includes('插件版本 ') && wb.includes('，点击复制'));
  assert.ok(wb.includes('Extension ') && wb.includes('click to copy'));
  assert.ok(wb.includes('}, 1600)'));
  assert.ok(css.includes('.xwb-foot-ver') && css.includes('.xwb-set-ver'));
});
t('回退整理 文章注释内联填入（删对话框叠加层）', () => {
  const art = read('src/article-import.js');
  for (const k of ['hoverImage(img)', 'findAddCaptionEntry', '添加说明', 'captionDiagList',
    'findCaptionEntryBelow', '回退125基线+原生代码块+内联注释', 'fillInlineCaption']) {
    assert.ok(art.includes(k), k);
  }
  const i18n = require('./helpers/i18n.js').virtualSource();
  for (const k of ['已唤出「添加说明」入口，点击打开注释框', '⚠ 没找到图片注释框，编辑器内可编辑元素清单：', '已打开「编辑字幕」对话框，填入注释…', '⚠ 编辑字幕已填入但没找到「保存」按钮，不降级重复粘贴：']) {
    assert.strictEqual(i18n.split('"' + k + '":').length - 1, 2, '三语键 ' + k);
  }
});
console.log(`\n0.1.24 第一批：${pass} 通过，${fail} 失败`);
process.exit(fail ? 1 : 0);
