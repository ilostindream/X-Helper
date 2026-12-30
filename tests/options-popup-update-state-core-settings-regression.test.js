// 第三十五轮 E 区：设置/i18n/文档深度对比
// 出处：原版商店 0.1.26 core/update-state.js（状态机逻辑照搬）+
// core/store.js sanitize 口径；数值严格解析同 settings strictNum（第三十一轮）
// 与 update-check-background now 只认数字（第三十四轮）；
// i18n 词典键=中文原文（i18n-core 文件头），t() 包整段 HTML 查不到键。
const fs = require('fs'); const path = require('path');
const root = path.join(__dirname, '..');
const read = p => fs.readFileSync(path.join(root, p), 'utf8');
let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : (fail++, console.log('FAIL', m)); };

// i18n：options/popup 的 t()/tt() 不再包整段 HTML（整段作键词典查不到，英日残留中文）
const opt = read('src/options.js'), pop = read('src/popup.js');
for (const bad of ["t(' <span class=\"demo-yest\">昨发5</span>')", "t('张三 <span",
  "t('<div class=\"empty-list\">", "tt('<span class=\"mut-tag",
  "t('\">打开主页 ↗</button>')"]) {
  ok(!opt.includes(bad), 'options 无 HTML 包裹 t(): ' + bad);
}
ok(!pop.includes("t('<span class=\"empty\">"), 'popup 无 HTML 包裹 t()');
ok(pop.includes("'<span class=\"empty\">' + t('已识别：暂无数据"), 'popup 空态只译文本');
ok(/demo-yest.*\n\s*\(rest \?/.test(opt) && !/英日预览残留中文 \+/.test(opt), '徽章预览 rest 段仍拼接（注释不吞续行 +）');

// 新增词典键 EN/JA 齐平且可查
global.window = global; global.navigator = { language: 'zh-CN', languages: ['zh-CN'] };
require('./helpers/i18n.js').loadGlobal();
const I = global.XAM.I18n;
const newKeys = ['未回关对方', '关注数0', '★ 特别', '对方关注了你，你没有回关',
  '你关注了他，他没有回关你', 'X 没有返回这个人的回关状态，不做推断',
  '还没有备注。添加后，时间线上该账号名字旁会显示彩色备注标签。',
  '打开主页 ↗', '张三', '昨发5'];
for (const k of newKeys) ok(!!I.EN[k] && !!I.JA[k], '词典新键三语齐: ' + k);
ok(Object.keys(I.EN).length === Object.keys(I.JA).length, 'EN/JA 词典键数齐平');

// options/popup 数值控件全串解析扫尾：无 parseInt/parseFloat 实际调用（注释除外）
for (const [name, src] of [['options', opt], ['popup', pop]]) {
  const code = src.split('\n').filter(l => !l.trim().startsWith('//')).join('\n');
  ok(!/parseInt\(|parseFloat\(/.test(code), name + ' 无 parseInt/parseFloat 调用');
}
ok(opt.includes("raw === '' ? NaN : Number(raw)"), '自定义天数全串解析+空不改');
ok(opt.includes("raw===''?NaN:Number(raw)"), '收益 num 全串解析+空回 null');
ok(!pop.includes('heatStrict') && !pop.includes('s.heatRise'), 'popup 图例写死三档（S2-15）');

// 文档口径：三组网络请求互指另外两处，不自指；禁区口径保持
const readme = read('README.md'), store = read('LISTING.md'), privacy = read('docs/privacy.html');
ok(readme.includes('（与 LISTING.md、docs/privacy.html 同一口径）'), 'README 互指 STORE/privacy');
ok(store.includes('（与 README.md、docs/privacy.html 同一口径）') &&
  !store.includes('（与 LISTING.md、docs/privacy.html 同一口径）'), 'STORE 不自指');
ok(privacy.includes('（与 README.md、LISTING.md 同一口径）') &&
  !privacy.includes('docs/privacy.html 同一口径'), 'privacy 不自指');
for (const [name, s] of [['README', readme], ['STORE', store], ['privacy', privacy]]) {
  ok(s.includes('Grok 生图待 Stone 拍板、未移植'), name + ' Grok 生图口径保持待拍板未移植');
  ok(!/媒体备份(功能)?(已恢复|重新上线)/.test(s), name + ' 媒体备份不宣称恢复');
}
ok(JSON.parse(read('manifest.json')).version === require('./helpers/version').EXPECTED_VERSION, '未升版（与 CHANGELOG 首段一致）');

console.log(`round35_e: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
