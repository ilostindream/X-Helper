/* v1.9.182 回归：参考版式写作面板 + 工作台左侧弹出 + 精灵原位虚线占位飞回 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
let pass = 0, fail = 0;
const t = (name, fn) => { try { fn(); pass++; console.log('  ✓ ' + name); } catch (e) { fail++; console.log('  ✗ ' + name + ' — ' + e.message); } };

const mf = JSON.parse(read('manifest.json'));
const V = mf.version;
t('版本不低于 1.9.182（动态读 manifest）', () => {
  assert.ok(Number(String(V).split('.').pop()) >= 182, 'manifest ' + V);
});

const front = read('src/ai-sprite-front.js');
const css = read('src/ai-sprite-front.css');
const wcss = read('src/workbench.css');

t('参考版式：标题 / 写作分身 / 四卡 / 必填选填 / 设定 / 开始写稿', () => {
  for (const k of [
    '主人想写什么？填个选题，小精灵来起草：', '写作分身', '新建分身', '参考 @账号',
    '创作选题', '创作思路方向', '必填', '选填', '开始写稿', '写作偏好'
  ]) assert.ok(front.includes(k), k);
  assert.ok(front.includes("STYLE_CARD_IDS = ['follow', 'sharp', 'surprise', 'concise', 'question', 'story']"));
  assert.ok(front.includes("follow: '跟随分身', sharp: '反常识', surprise: '震惊体', concise: '干货清单', question: '引用短评', story: '实操对比'"));
});

t('所有功能 ID 保留，未因改版丢失接线', () => {
  for (const id of [
    'xfHeadline', 'xfStyles', 'xfTasks', 'xfPersonaToggle', 'xfPersonaBadge', 'xfPersonaDrawer',
    'xfPersona', 'xfPersonaClear', 'xfPersonaSave', 'xfPersonaApply', 'xfInput', 'xfLangRow',
    'xfDirection', 'xfDirectionClear', 'xfDrafts', 'xfDots', 'xfStatus', 'xfRun', 'xfNewVoice', 'xfTempBench', 'xfQuickTemp', 'xfQuickAdd', 'xfVoiceEditor', 'xfLoading', 'xfFootStack', 'xfPublish',
    'xfCopy', 'xfFill', 'xfRegen', 'xfMuteToggle', 'xfMascot', 'xfQuote', 'xfPanel'
  ]) assert.ok(front.includes("id=\"" + id + "\""), id);
});

t('写作分身头像可切人格 / 对标跳转', () => {
  assert.ok(front.includes('function personaAvatars()'));
  assert.ok(front.includes('function chooseAvatar(id)'));
  assert.ok(front.includes("id === 'bench'"));
  assert.ok(front.includes("$('xfQuickBench')"));
  assert.ok(front.includes('$(\'xfPersonaList\').addEventListener'));
});

t('面板定位到工作台左侧，窄屏回退且不清飞行', () => {
  assert.ok(front.includes('function placeBesideWorkbench()'));
  assert.ok(front.includes("getElementById('xam-workbench-root')"));
  assert.ok(front.includes('wr.left >= width + 20'));
  assert.ok(front.includes('wr.left - width - 14'));
  assert.ok(css.includes('.xf-root.xf-beside .xf-panel{position:fixed;right:auto;bottom:auto}'));
  assert.ok(front.includes("if (document.getElementById('xam-workbench-root')) startFollow();"));
});

t('精灵原位虚线圆 + 小星占位，点占位飞回关闭', () => {
  assert.ok(wcss.includes('.xwb-sprite-wrap.xf-away .xwb-sprite-inline::before'));
  assert.ok(wcss.includes('border:1.5px dashed #8ed4ff'));
  assert.ok(wcss.includes('.xwb-sprite-wrap.xf-away .xwb-sprite-inline::after'));
  assert.ok(wcss.includes('.xwb-sprite-wrap.xf-away .xwb-sprite-inline::after') && wcss.includes('data:image/svg+xml'));
  assert.ok(front.includes("wrap.classList.add('xf-away')"));
  assert.ok(front.includes("wrap.classList.remove('xf-away')"));
  assert.ok(front.includes('closePanel();'));
  assert.ok(front.includes('function flyBetween(from, to, done, dur)'));
});

t('风格卡片四色与深色模式已对齐', () => {
  for (const k of ['.xf-st-sharp', '.xf-st-concise', '.xf-st-question', '.xf-st-story', '.xf-style-card']) {
    assert.ok(css.includes(k), k);
  }
  assert.ok(css.includes('.xf-foot button.xf-primary'));
  assert.ok(css.includes('data-xam-theme'));
});

console.log('\n' + pass + ' passed, ' + fail + ' failed');
if (fail) process.exit(1);
