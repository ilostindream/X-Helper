/* 精灵气泡菜单 + 帮我分析数据弹窗对齐 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
let pass = 0, fail = 0;
const t = (name, fn) => { try { fn(); pass++; console.log('  ✓ ' + name); } catch (e) { fail++; console.log('  ✗ ' + name + ' — ' + e.message); } };
const js = read('src/workbench.js'), css = read('src/workbench.css'), i18n = require('./helpers/i18n.js').virtualSource();

t('菜单两项真实接通', () => {
  assert.ok(js.includes('data-act="sprite"') && js.includes('MENU_WRITE_ICON'));
  assert.ok(js.includes('data-act="sprite-analyze"') && js.includes('MENU_ANALYZE_ICON'));
  assert.ok(js.includes("a === 'sprite-analyze') openInsight()"));
  assert.ok(js.includes('W.openWriting'), '写稿开工作台');
});
t('菜单 UI：白底气泡、分隔线、portal 悬停/聚焦显示、飞走只留收回', () => {
  assert.ok(css.includes('.xwb-spirit-menu{') && css.includes('border-radius:10px'));
  assert.ok(css.includes('.xwb-spirit-menu button+button{border-top:1px solid var(--line)}'));
  assert.ok(js.includes("root.addEventListener('mouseover', positionSpiritMenu)"));
  assert.ok(js.includes("root.addEventListener('focusin', positionSpiritMenu)"));
  assert.ok(js.includes('away !== isRecall'));
});
t('分析弹窗结构', () => {
  for (const k of ['帮我分析数据','历史记录','想看哪方面','想具体了解什么（选填）','开始分析'])
    assert.ok(js.includes("t('" + k + "')"), k);
  assert.ok(js.includes('xwb-analysis-modal') && js.includes('aria-modal="true"'));
  assert.ok(js.includes("analysisTopic = 'verified'"), '默认蓝V选中');
  assert.ok(js.includes('ASK_SUGGESTIONS') && js.includes('xwbAnalysisQ'));
  assert.ok(js.includes('xwb-analysis-run'), '开始分析大按钮');
});
t('分析真实运行并存历史', () => {
  assert.ok(js.includes('function runAnalysis()'));
  assert.ok(js.includes('buildInsightPrompt(analysisTopic') && js.includes('buildAskPrompt'));
  assert.ok(js.includes('persistAsk()'));
  assert.ok(js.includes("act === 'hist-del'"));
});
t('三语齐全', () => {
  for (const k of ['帮我写稿','帮我分析','小精灵菜单','帮我分析数据','历史记录','想看哪方面','想具体了解什么（选填）','输入你想了解的问题（选填）','暂无历史记录'])
    assert.strictEqual((i18n.match(new RegExp('"' + k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '":', 'g')) || []).length, 2, k);
});
console.log('\n' + pass + ' passed, ' + fail + ' failed');
if (fail) process.exit(1);

t('创作页对齐：页签顺序/风格下拉/写一条/chips/空态', () => {
  const iMe = js.indexOf("t('数据')"), iStudio = js.indexOf("data-tab=\"studio\""), iHot = js.indexOf("data-tab=\"hot\""), iBench = js.indexOf("data-tab=\"bench\"");
  assert.ok(iMe > 0 && iMe < iStudio && iStudio < iHot && iHot < iBench, '数据/创作/热点/对标');
  assert.ok(js.includes('xwbStudioVoice') && js.includes("t('我的风格')"));
  assert.ok(js.includes('data-act="studio-write"') && js.includes("a === 'studio-write') openSprite(act)"));
  assert.ok(js.includes("t('装配技能')") && js.includes("t('未装配')") && js.includes("t('写作偏好')"));
  assert.ok(js.includes("['work', t('已发布')]") && js.includes("t('选题库')") && js.includes("t('草稿箱')"));
  assert.ok(js.includes('SCHOLAR_MASCOT_SVG') && js.includes("t('去热点找选题')") && js.includes("a === 'studio-goto-hot'"));
  for (const k of ['数据','装配技能','未装配','已装配','去热点找选题','已发布'])
    assert.strictEqual((i18n.match(new RegExp('"' + k + '":', 'g')) || []).length, 2, k);
});
console.log('extra passed');
