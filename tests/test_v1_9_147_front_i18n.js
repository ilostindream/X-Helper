/* v1.9.147 前台时间线 i18n 审计
 * 徽标/悬浮卡/标签/互关标记/浮动面板/排行榜/AI 菜单/inject 状态串全部随界面语言；
 * 全部前台脚本 t('中文') 字面键必须在 en/ja 词典中存在。
 */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8').replace(/\r\n/g, '\n');
const CUR_VER = JSON.parse(read('manifest.json')).version;
let pass = 0, fail = 0;
function ok(cond, name) { if (cond) pass++; else { fail++; console.log('FAIL: ' + name); } }

ok(CUR_VER === JSON.parse(read('manifest.json')).version, 'manifest 版本动态');
ok(read('README.md').includes('v' + CUR_VER), 'README 版本');
ok(read('STORE.md').includes('x-helper-store-v' + CUR_VER + '.zip'), 'STORE 包名');
ok(read('src/popup.js').includes("'v" + CUR_VER + "'"), 'popup 更新说明');
ok(read('CHANGELOG.md').includes('## v' + CUR_VER), 'CHANGELOG 条目');

const core = require('./helpers/i18n.js').virtualSource();
const pure = core.slice(core.indexOf('/* PURE:BEGIN */'), core.indexOf('/* PURE:END */'));
const ctx = {}; vm.createContext(ctx);
vm.runInContext(pure + ';this.EN=EN;this.JA=JA;this.translate=translate;this.translateFragments=translateFragments;', ctx);
const { EN, JA } = ctx;

// 1) 全部前台脚本 t()/tt() 中文字面键词典覆盖
const FRONT = ['src/content.js', 'src/follower-lens.js', 'src/follower-lens-parse.js',
  'src/x-rank.js', 'src/x-rank-parse.js', 'src/translate.js', 'src/archive-collect.js',
  'src/mutual.js', 'src/bridge.js', 'src/article-import.js', 'src/post-export.js',
  'src/options.js', 'src/popup.js'];
let keyCount = 0;
for (const f of FRONT) {
  const src = read(f);
  const re = /\btt?\(\s*'((?:[^'\\]|\\.)*)'\s*\)|\btt?\(\s*"((?:[^"\\]|\\.)*)"\s*\)/g;
  let m;
  while ((m = re.exec(src))) {
    let key;
    try { key = vm.runInNewContext("'" + (m[1] !== undefined ? m[1] : m[2].replace(/'/g, "\\'")) + "'"); } catch (e) { continue; }
    if (!/[\u4e00-\u9fff]/.test(key)) continue;
    keyCount++;
    ok(key in EN, f + ' en 词典缺: ' + key.slice(0, 40));
    ok(key in JA, f + ' ja 词典缺: ' + key.slice(0, 40));
  }
}
ok(keyCount > 800, '前台 t() 键审计量 ' + keyCount);

// 2) AI 风格 / 爆帖选题标签三语
for (const k of ['智能匹配','极简回复','补充观点','友好提问','专业分析','幽默轻松','礼貌反驳','赞同共鸣',
  '热点借势','干货清单','提问互动','观点金句','真诚分享','轻松段子','爆帖灵感失败']) {
  ok(k in EN && k in JA, 'AI 标签词典 ' + k);
}

// 3) inject 状态串片段重译后无中文残留
for (const lang of ['en', 'ja']) {
  const samples = [
    '被 X 限流，还需等待 30 秒（可点停止）',
    '读取粉丝列表中…（第 3 页）',
    '接口编号失效，改用备用通道…',
    '检测中断：未登录（缺少 ct0）',
    '请先在 X 打开你的粉丝列表页停留几秒，再回来点检测。',
    '连续 8 个账号查询失败，已停止补查',
  ];
  for (const s of samples) {
    const out = ctx.translateFragments(lang, s);
    ok(lang === 'ja' ? !/(粉丝|检测|接口|限流|账号|列表页|请先)/.test(out) : !/[\u4e00-\u9fff]/.test(out), lang + ' inject 状态无中文残留: ' + s.slice(0, 20) + ' -> ' + out.slice(0, 60));
  }
}
ok(read('src/mutual-core.js') + read('src/mutual.js').includes('trStatus(d.note)'), 'mutual 接收侧重译 inject note');
ok(read('src/options.js').includes('translateFragments(t(s))'), '设置页落盘状态重译');

// 4) 渲染时翻译（非常量加载时）：互关标记/面板表头/榜单标签/领域名
const content = read('src/content.js');
ok(content.includes('label: t(def.label), desc: t(def.desc)'), '互关标记渲染时翻译');
ok(content.includes('function colsHtml()') && content.includes("t('用户')") && content.includes("t('粉丝')"), '今日活跃表头渲染时翻译');
ok(content.includes("const note = t('你在时间线里刷到的，非该账号全站发帖数')"), '徽标脚注翻译');
ok(!content.includes("toLocaleString('zh-CN')") && content.includes('uiLocale()'), '日期 locale 随语言');
const xrank = read('src/x-rank.js');
for (const frag of ['t(SRC_LABEL[', 't(P.GLOBAL_CAT_LABEL[cat]', 't(P.GLOBAL_SORT_LABEL[s])', 't(LANE_LABEL[lane])'])
  ok(xrank.includes(frag), '榜单标签渲染时翻译 ' + frag);
ok(core.includes('[data-xam-tt]') && core.includes("'data-xam-tt-note'"), 'applyDom 覆盖 tooltip 属性');

// 5) 领域名行为：语言后置设置也能译；自定义方向名原样
function loadParse(lang) {
  const g = { XAM: { t: (s) => ctx.translate(lang, s), I18n: { getLang: () => lang } } };
  const c = { window: g, globalThis: g, console };
  vm.createContext(c);
  vm.runInContext(read('src/follower-lens-parse.js'), c);
  return g.XAM.FLParse;
}
const enP = loadParse('en'), jaP = loadParse('ja'), zhP = loadParse('zh');
const bio = '独立开发 程序员 写代码 开源项目';
ok(enP.pickDomains(bio, {}, '')[0].name === EN['AI编程'], 'en 领域名 ' + enP.pickDomains(bio, {}, '')[0].name);
ok(jaP.pickDomains(bio, {}, '')[0].name === JA['AI编程'], 'ja 领域名');
ok(zhP.pickDomains(bio, {}, '')[0].name === 'AI编程', 'zh 领域名');
ok(enP.pickDomains('zzzqqq', {}, '我的方向=zzzqqq')[0].name === '我的方向', '自定义方向名不译');
// 数字单位
ok(enP.fmt(15000) === '15K' && enP.fmt(1500000) === '1.5M', 'en 粉丝单位 ' + enP.fmt(15000));
ok(jaP.fmt(150000000) === '1.5億', 'ja 粉丝单位');
ok(zhP.fmt(15000) === '1.5万' && zhP.fmt(150000000) === '1.5亿', 'zh 粉丝单位不变');
function loadRankParse(lang) {
  const g = { XAM: { t: (s) => ctx.translate(lang, s), I18n: { getLang: () => lang } } };
  const c = { window: g, globalThis: g, console, URL };
  vm.createContext(c);
  vm.runInContext(read('src/x-rank-parse.js'), c);
  return g.XAM.XRankParse;
}
ok(loadRankParse('en').formatCount(392788) === '392.7K', 'en 榜单数字');
ok(loadRankParse('ja').formatCount(123456789) === '1.2億', 'ja 榜单数字');
ok(loadRankParse('zh').formatCount(392788) === '39.2万', 'zh 榜单数字不变');

console.log(pass + ' pass, ' + fail + ' fail');
process.exit(fail ? 1 : 0);
