/* v1.9.173：前台 AI 写作面板高保真重构 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const C = require(path.join(ROOT, 'src/ai-sprite-core.js'));
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8').replace(/\r\n/g, '\n');
const VER = JSON.parse(read('manifest.json')).version;
let pass = 0, fail = 0;
const t = (name, fn) => { try { fn(); pass++; console.log('  ✓ ' + name); } catch (e) { fail++; console.log('  ✗ ' + name + ' — ' + e.message); } };

t('版本与文档同步', () => {
  assert.ok(read('README.md').includes('**当前版本 v' + VER + '**'));
  assert.ok(read('STORE.md').includes('x-helper-store-v' + VER + '.zip'));
  assert.ok(read('CHANGELOG.md').includes('## v' + VER));
  assert.ok(read('src/popup.js').includes("'v" + VER + "'"));
});

t('面板层级具备风格、任务、设定、方向与草稿区', () => {
  const js = read('src/ai-sprite-front.js');
  for (const id of ['xfStyles', 'xfTasks', 'xfPersonaToggle', 'xfDirection', 'xfDrafts', 'xfDots', 'xfMuteToggle']) {
    assert.ok(js.includes('id="' + id + '"'), id);
  }
  assert.ok(js.includes('STYLE_IDS') && js.includes('STYLE_LABELS'));
  assert.ok(js.includes('data-xf-style') && js.includes('data-xf-task'));
});

t('高保真视觉类齐全', () => {
  const css = read('src/ai-sprite-front.css');
  for (const cls of ['.xf-card', '.xf-styles', '.xf-task-ic', '.xf-persona-drawer', '.xf-carousel', '.xf-draft.on', '.xf-mute-menu', '.xf-foot-sub']) {
    assert.ok(css.includes(cls), cls);
  }
  assert.ok(css.includes('data-xam-theme') && css.includes('prefers-reduced-motion:reduce'));
});

t('三方向提示词与结果拆分', () => {
  const p = C.buildVariantsPrompt('write', '测试内容', 'zh', null, '简洁直白', '补充角度', 3);
  assert.ok(p.system.includes('WHY:'));
  assert.ok(p.system.includes('ANGLE:'));
  assert.ok(p.system.includes('```text'));
  assert.ok(p.user.includes('写作风格：简洁直白'));
  assert.ok(p.user.includes('创作方向：补充角度'));
  const drafts = C.splitDrafts('甲\n---\n乙\n---\n丙', 3);
  assert.deepStrictEqual(drafts, ['甲', '乙', '丙']);
  assert.deepStrictEqual(C.splitDrafts('1. 甲\n2. 乙'), ['1. 甲\n2. 乙']); // 编号清单不拆碎（缺陷#27）
});

t('结果可编辑、可复制、可填回，但不自动发送', () => {
  const js = read('src/ai-sprite-front.js');
  assert.ok(js.includes('data-xf-draft'));
  assert.ok(js.includes("type: 'xam_ai'"));
  assert.ok(js.includes("ClipboardEvent('paste'"));
  assert.ok(js.includes('xfFill'));
  assert.ok(js.includes('publishDraft') && js.includes('publishing')); // 一键发布为用户点击动作（遗漏#2），常驻 note 已按商店版删除
  assert.ok(!js.includes('CreateTweet') && !js.includes('sendTweet'));
});

t('主动提醒菜单支持今日、两小时、低频与关闭', () => {
  const js = read('src/ai-sprite-front.js');
  for (const kind of ['today', '2h', 'freq', 'off']) assert.ok(js.includes("data-xf-mute=\"" + kind + "\""), kind);
  assert.ok(js.includes('mutedUntil'));
  assert.ok(js.includes('aiSpritePeekFreq') && js.includes('aiSpriteQuotes'));
});

t('新面板文案齐全三语', () => {
  const vm = require('vm');
  const core = require('./helpers/i18n.js').virtualSource();
  const pure = core.slice(core.indexOf('/* PURE:BEGIN */'), core.indexOf('/* PURE:END */'));
  const ctx = {};
  vm.createContext(ctx);
  vm.runInContext(pure + ';this.EN=EN;this.JA=JA;', ctx);
  const keys = ['AI 写作小精灵', '写作风格', '任务类型', '灵感设定', '创作方向（选填）', '生成 3 个方向',
    '方向', '已选方向', '复制选中', '换个角度', '今日暂时不需要', '关闭主动提醒', '默认', '已生效'];
  for (const k of keys) {
    assert.ok(ctx.EN[k] && ctx.EN[k] !== k, 'EN: ' + k);
    assert.ok(ctx.JA[k] && ctx.JA[k] !== k, 'JA: ' + k);
  }
});

console.log('\n' + pass + ' pass, ' + fail + ' fail');
if (fail) process.exit(1);
