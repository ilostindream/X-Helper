/* v1.9.169：AI 小精灵统一工作台 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.join(__dirname, '..');
const C = require(path.join(ROOT, 'src/ai-sprite-core.js'));
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8').replace(/\r\n/g, '\n');
const CUR = JSON.parse(read('manifest.json')).version;
let pass = 0, fail = 0;
const t = (name, fn) => { try { fn(); pass++; console.log('  ✓ ' + name); } catch (e) { fail++; console.log('  ✗ ' + name + ' — ' + e.message); } };

t('版本同步为动态版本', () => {
  assert.ok(read('README.md').includes('**当前版本 v' + CUR + '**'));
  assert.ok(read('STORE.md').includes('x-helper-store-v' + CUR + '.zip'));
  assert.ok(read('CHANGELOG.md').includes('## v' + CUR));
  assert.ok(read('src/popup.js').includes("'v" + CUR + "'"));
});

t('七类任务与输入上限', () => {
  assert.deepStrictEqual(C.TASKS, ['write', 'polish', 'rewrite', 'translate', 'summarize', 'reply', 'topics']);
  assert.strictEqual(C.MAX_INPUT, 8000);
  assert.strictEqual(C.normalizeTask('unknown'), 'write');
  assert.strictEqual(C.hasInput('   '), false);
  assert.strictEqual(C.cleanInput('  hi\r\nthere  '), 'hi\nthere');
});

t('未知任务回退写作，超长输入被截断', () => {
  const p = C.buildPrompt('bad', 'x'.repeat(9000), 'en', null);
  assert.strictEqual(p.task, 'write');
  assert.strictEqual(p.user.length <= C.MAX_INPUT + 120, true); // 第十八轮 A：用户内容定界（标签+数据声明）开销
  assert.ok(p.system.includes('写作'));
});

t('翻译提示词携带目标语言，其余任务不混入语言参数', () => {
  const a = C.buildPrompt('translate', 'Hello', 'ja', null);
  const b = C.buildPrompt('summarize', 'Hello', 'ja', null);
  assert.ok(a.user.includes('目标语言：ja'));
  assert.ok(!b.user.includes('目标语言'));
  assert.ok(a.user.includes('Hello'));
});

t('评论回复只输出回复正文，不替用户发送', () => {
  const p = C.getPrompt('reply', '你们好');
  assert.ok(p.system.includes('只输出成品内容')); // 通用任务分任务规则后统一口径
  const js = fs.readFileSync(path.join(__dirname, '..', 'src/ai-sprite.js'), 'utf8');
  assert.ok(!/sendTweet|CreateTweet|xam_reply_send/.test(js));
});

t('形象使用本地轻量 SVG，扫把只在飞行显示', () => {
  assert.ok(C.SPRITE_SVG.includes('xh-mascot-svg'));
  assert.ok(C.SPRITE_SVG.includes('cp-m-body'));
  assert.ok(!C.SPRITE_SVG.includes('http') && !C.SPRITE_SVG.includes('href='));
  const mf = JSON.parse(read('manifest.json'));
  assert.ok(mf.web_accessible_resources[0].resources.includes('src/assets/ai-wizard.svg'));
  const asset = path.join(__dirname, '..', 'src/assets/ai-wizard.svg');
  assert.ok(fs.existsSync(asset), 'SVG 素材存在');
  assert.ok(fs.statSync(asset).size < 20000, 'SVG 应远小于旧 APNG');
});

t('设置页入口与统一面板接线完整', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'src/options.html'), 'utf8');
  for (const id of ['asCard', 'asLaunch', 'asPanel', 'asTasks', 'asInput', 'asLang', 'asOutput', 'asRun', 'asCopy', 'asReturn']) {
    assert.ok(html.includes('id="' + id + '"'), id);
  }
  assert.ok(html.includes('href="ai-sprite.css"'));
  assert.ok(html.indexOf('ai-sprite-core.js') < html.indexOf('ai-sprite.js'));
});

t('飞入与收回动画有独立目标且支持减少动画', () => {
  const js = fs.readFileSync(path.join(__dirname, '..', 'src/ai-sprite.js'), 'utf8');
  assert.ok(js.includes('prefers-reduced-motion'));
  assert.ok(js.includes('asPanelSprite') && js.includes('asLaunch'));
  assert.ok(js.includes('placeFlight(source, target'));
  assert.ok(js.includes('placeFlight(target, source'));
});

t('结果只复制不自动发送，且上下文失效给中文提示', () => {
  const code = fs.readFileSync(path.join(__dirname, '..', 'src/ai-sprite.js'), 'utf8');
  assert.ok(code.includes("type: 'xam_ai'"));
  assert.ok(code.includes('chrome.runtime.lastError'));
  assert.ok(code.includes('扩展已更新，请刷新页面后重试'));
  assert.ok(code.includes('已复制，可粘贴到 X 的编辑框；不会自动发送'));
  assert.ok(!code.includes('CreateTweet'));
});

t('三语文案齐全', () => {
  const core = require('./helpers/i18n.js').virtualSource();
  const pure = core.slice(core.indexOf('/* PURE:BEGIN */'), core.indexOf('/* PURE:END */'));
  const vm = require('vm');
  const ctx = {};
  vm.createContext(ctx);
  vm.runInContext(pure + ';this.EN=EN;this.JA=JA;', ctx);
  const keys = ['AI 小精灵', '点小精灵出发', 'AI 工作台', '点此收回', '写作', '润色', '改写', '总结', '评论回复', '选题',
    '请先输入内容', '小精灵正在处理…', '复制结果', '结果（可编辑）', '完成，内容可编辑；发送前请自行确认'];
  for (const k of keys) {
    assert.ok(ctx.EN[k] && ctx.EN[k] !== k, 'EN: ' + k);
    assert.ok(ctx.JA[k] && ctx.JA[k] !== k, 'JA: ' + k);
  }
});

console.log('\n' + pass + ' pass, ' + fail + ' fail');
if (fail) process.exit(1);
