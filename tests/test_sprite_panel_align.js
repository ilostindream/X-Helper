/* 写作面板对齐原版 + 13变装状态核对 */
'use strict';
const fs=require('fs'),path=require('path'),assert=require('assert');
const R=path.join(__dirname,'..');const read=p=>fs.readFileSync(path.join(R,p),'utf8');
let n=0;const t=(name,fn)=>{fn();n++;console.log('ok -',name);};
const front=read('src/ai-sprite-front.js'),css=read('src/ai-sprite-front.css'),
wb=read('src/workbench.js'),wbcss=read('src/workbench.css'),core=read('src/ai-sprite-core.js'),i18n=require('./helpers/i18n.js').virtualSource();
t('模式卡：干货清单+规则注入+彩色精灵脸+跟随头像',()=>{
  assert(front.includes("concise: '干货清单'"));assert(front.includes('STYLE_RULES'));
  assert(front.includes('templateRule: styleRule(activeStyle, lang)')); // 模式规则经结构化 prompt 注入assert(front.includes('VELOCITY_MASCOT_SVGS'));
  assert(front.includes('xf-style-ava'));assert(front.includes('STYLE_TIPS'));});
t('分身行真实头像+草稿缓存点',()=>{assert(front.includes('xf-ava-dot'));assert(/b\.avatar/.test(front));});
t('参考行近7天+ago+风格卡已启用+刷新',()=>{
  assert(front.includes('近7天'));assert(front.includes('fmtAgo'));assert(front.includes('风格卡已启用'));
  assert(front.includes('xfBenchRefresh'));assert(front.includes('mergeBenchmarkTweets'));});
t('标题小精灵就位',()=>assert(front.includes('小精灵就位！用「')));
t('选题清空+开始写稿空禁用+无虚线空盒+语言行hidden修复',()=>{
  assert(front.includes('xfTopicClear'));assert(front.includes('id="xfRun" disabled'));
  assert(front.includes('id="xfEmpty" hidden'));assert(css.includes('.xf-input-wrap[hidden]{display:none}'));});
t('小精灵设定配置▾/编辑▾+提示+字数',()=>{
  assert(front.includes('配置 ▾'));assert(front.includes('编辑 ▾'));
  assert(front.includes('只修改「{n}」的写作偏好'));assert(front.includes('xfPersonaCount'));});
t('13变装定义齐全',()=>{
  ['MASCOT_CLOUD_SVG','MASCOT_MINI_SVG','SCHOLAR_MASCOT_SVG','PRO_MASCOT_SVG','PRO_MASCOT_MINI_SVG'].forEach(k=>assert(core.includes(k),k));
  ['sprout','surging','viral','sync','wand','pack','grok','pro','custom'].forEach(k=>assert(core.includes(k+':')||core.includes(k+' '),k));});
t('静默四层动画+悬停探头+点击回弹+施法',()=>{
  ['cp-m-float','cp-m-blink','cp-m-wave-l','cp-m-sparkle'].forEach(k=>assert(css.includes(k),k));
  assert(css.includes('.xf-mascot:hover'));assert(css.includes('cp-peek'));assert(css.includes('.xf-mascot:active'));
  assert(css.includes('.is-casting .cp-m-sparks'));assert(front.includes('castToStage'));});
t('流速徽章悬停放大+工作台施法态+变装悬停',()=>{
  assert(!wbcss.includes('.xwb-velocity:hover svg'));assert(wb.includes('wbAiBusy'));
  assert(wb.includes('aiCast'));assert(wbcss.includes('.xwb-scholar:hover'));assert(wbcss.includes('.xwb-sprite-inline:active'));});
t('三语新词条',()=>{['小精灵就位！用「','风格卡已启用','干货清单'].forEach(k=>assert(i18n.split(k).length>=3,k));});
console.log('sprite panel align:',n,'pass');
// 公式逻辑
require('../src/benchmarks-core.js');const BC=globalThis.XAM.BenchmarksCore;
t('公式prompt三段+选题+统计事实',()=>{
  const pr=BC.buildFormulaPrompt([{id:'1',views:1000,engRate:.02,text:'hello world test post',createdAt:Date.now()}],7,'zh',{statsFacts:['平均 83字']});
  assert(pr.system.includes('开头/选题'));assert(pr.system.includes('结构/表达'));assert(pr.system.includes('动作建议'));
  assert(pr.user.includes('平均 83字'));});
t('公式解析bullets+topics容错',()=>{
  const r=BC.parseFormula('[FORMULA]\n- 开头/选题：数字截停\n- 结构/表达：清单促收藏\n- 动作建议：晚间发\n[TOPICS]\n- 选题一具体\n- 选题二具体\n- 选题三具体');
  assert.strictEqual(r.bullets.length,3);assert.strictEqual(r.topics.length,3);});
t('公式切片缓存TTL/冷却/样本门槛',()=>{
  assert.strictEqual(BC.shouldRefreshFormula({topCount:2}).refresh,false);
  assert.strictEqual(BC.shouldRefreshFormula({topCount:5,entry:null}).refresh,true);
  const e={bullets:['a'],topics:['t'],at:Date.now(),topSig:'1'};
  assert.strictEqual(BC.shouldRefreshFormula({topCount:5,entry:e,topSig:'1',now:Date.now()}).refresh,false);
  assert.strictEqual(BC.shouldRefreshFormula({topCount:5,entry:e,topSig:'2',now:Date.now()+7*3600000}).refresh,true);
  assert.strictEqual(BC.formulaSliceKey({kind:'article',rangeDays:30,sortBy:'eng',lang:'en'}),'article:30:eng:en');});
console.log('formula: ok');
