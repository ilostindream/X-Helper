'use strict';
/* 第二十轮 B 路：i18n 终检守卫。
 * 动态键（字面量 t()/标签表/radar 标签/弹窗近 3 版更新说明）三语全覆盖、
 * 占位符三语一致、en 词典无裸露中文（协议标记除外）、L3 恒三参、
 * Grok 中文错误 msg 不落进 en/ja、store-adapter 相对时间/亿位 ja 口径、
 * 日期按界面语言、en/ja 长文案撑版 CSS 守卫。孤儿词条只计数不删（待拍板）。 */
const fs = require('fs'), path = require('path'), assert = require('assert');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };
const en = JSON.parse(read('src/i18n-en.json'));
const ja = JSON.parse(read('src/i18n-ja.json'));
const HAN = /[一-鿿]/;

/* ---- 词典键集/占位符/裸露中文 ---- */
ok(Object.keys(en).length === Object.keys(ja).length, 'en/ja 键数相等');
ok(Object.keys(en).every((k) => k in ja), 'en/ja 键集一致');
const ph = (s) => (String(s).match(/\{[^{}]{1,30}\}|%\d+\$[sd]|%[sd]/g) || []).sort().join('|');
ok(Object.keys(en).every((k) => ph(k) === ph(en[k]) && ph(k) === ph(ja[k])), '占位符 {..}/%s 三语一致');
// 协议分节标记（prompt-core/content 解析字面量）与模板占位说明允许保留中文
const EN_CJK_ALLOW = new Set(['【优化版】', '【备选 A】', '【备选 B】', '【诊断】', '【说话风格·最高优先级】']);
const enCjk = Object.keys(en).filter((k) => HAN.test(en[k]) && !EN_CJK_ALLOW.has(k)
  && !k.includes('{这里填你的说话风格备注'));
ok(enCjk.length === 0, 'en 词典无裸露中文: ' + enCjk.slice(0, 5).join(' / '));
ok(en['发布初期'] && ja['发布初期'] && en['自然扩散'] && ja['自然扩散'], 'radar 动态标签 发布初期/自然扩散 已入词典');

/* ---- src 字面量 t() 键 ⊆ 词典 ---- */
function walk(dir, out) {
  for (const f of fs.readdirSync(dir)) {
    const p = path.join(dir, f);
    if (fs.statSync(p).isDirectory()) walk(p, out);
    else if (f.endsWith('.js')) out.push(p);
  }
  return out;
}
const srcFiles = walk(path.join(ROOT, 'src'), []);
const missing = [];
for (const p of srcFiles) {
  const s = fs.readFileSync(p, 'utf8');
  for (const m of s.matchAll(/(?<![\w$.])t\(\s*(['"])((?:\\.|(?!\1).)*)\1\s*\)/g)) {
    const k = m[2].replace(/\\n/g, '\n').replace(/\\t/g, '\t')
      .replace(/\\'/g, "'").replace(/\\"/g, '"').replace(/\\\\/g, '\\');
    if (HAN.test(k) && !(k in en)) missing.push(path.relative(ROOT, p) + ': ' + k.slice(0, 40));
  }
}
ok(missing.length === 0, '字面量 t() 中文键全入词典: ' + missing.slice(0, 5).join(' / '));

/* ---- radarTags/radarWhy 动态 label/detail ⊆ 词典 ---- */
const wc = read('src/workbench-core.js');
const radarSlice = wc.slice(wc.indexOf('function radarTags'), wc.indexOf('function matchReason'));
const whySlice = wc.slice(wc.indexOf('function radarWhy'), wc.indexOf('function radarWhy') + 3000);
for (const slice of [radarSlice, whySlice]) {
  for (const m of slice.matchAll(/(?:label|detail):\s*'([^']*[一-鿿][^']*)'/g)) {
    ok(m[1] in en && m[1] in ja, 'radar 动态文案入词典: ' + m[1]);
  }
}

/* ---- 弹窗近 3 版更新说明行 ⊆ 词典（recentChangelog 只展开 3 版） ---- */
const popup = read('src/popup.js');
const changelog = popup.slice(popup.indexOf('const CHANGELOG = ['), popup.indexOf('].join(', popup.indexOf('const CHANGELOG = [')));
const lines = [...changelog.matchAll(/^\s*'((?:\\.|[^'\\])*)',?\s*$/gm)].map((m) => m[1]);
let sections = 0; const shown = [];
for (const line of lines) {
  if (/^v\d+\.\d+\.\d+/.test(line)) { sections++; if (sections > 3) break; }
  shown.push(line);
}
ok(shown.length > 3, '弹窗更新说明近 3 版可解析');
for (const line of shown) if (HAN.test(line)) ok(line in en && line in ja, '更新说明行入词典: ' + line.slice(0, 30));

/* ---- L3 恒三参（缺 ja 参会渲染 undefined） ---- */
function argCount(s, openIdx) {
  let depth = 0, args = 0, has = false;
  for (let i = openIdx; i < s.length; i++) {
    const c = s[i];
    if (c === "'" || c === '"' || c === '`') {
      const q = c; i++;
      while (i < s.length) {
        if (s[i] === '\\') { i += 2; continue; }
        if (q === '`' && s[i] === '$' && s[i + 1] === '{') {
          let d = 1; i += 2;
          while (i < s.length && d) { if (s[i] === '{') d++; else if (s[i] === '}') d--; i++; }
          continue;
        }
        if (s[i] === q) break;
        i++;
      }
      has = true; continue;
    }
    if ('([{'.includes(c)) depth++;
    else if (')]}'.includes(c)) { depth--; if (!depth) return has ? args + 1 : 0; }
    else if (c === ',' && depth === 1) args++;
    else if (!/\s/.test(c)) has = true;
  }
  return -1;
}
const badL3 = [];
for (const p of srcFiles) {
  const s = fs.readFileSync(p, 'utf8');
  for (const m of s.matchAll(/(?<![\w$.])L3\(/g)) {
    if (/const\s*$/.test(s.slice(Math.max(0, m.index - 8), m.index))) continue;
    if (argCount(s, m.index + 2) !== 3) badL3.push(path.relative(ROOT, p) + '@' + m.index);
  }
}
ok(badL3.length === 0, 'L3 调用恒三参: ' + badL3.slice(0, 5).join(' / '));

/* ---- Grok 错误分类：中文 msg 不裸露进 en/ja ---- */
global.window = global;
const AB = require('../src/ai-brain-core.js');
const clsZh = AB.classifyGrokError({ error: '未检测到 X 登录会话，请刷新 X 后重试。' });
ok(clsZh.zh.includes('未检测到'), '中文 msg 保留给 zh');
ok(!HAN.test(clsZh.en) && !/[぀-ヿ]/.test(clsZh.en), '中文 msg 不落 en');
ok(clsZh.ja !== clsZh.zh && /[぀-ヿ]/.test(clsZh.ja), '中文 msg 不落 ja（回退日文通用）');
const clsJa = AB.classifyGrokError({ error: 'ログインセッションが見つかりません' });
ok(clsJa.ja.includes('ログイン'), '日文 msg 保留给 ja');
ok(!HAN.test(clsJa.en) && !clsJa.zh.includes('ログイン'), '日文 msg 不落 en/zh');
const clsEn = AB.classifyGrokError({ error: 'Something odd happened, please retry.' });
ok(clsEn.en.includes('Something odd'), '英文人话 msg 保留给 en');
ok(HAN.test(clsEn.zh) && /[぀-ヿ]/.test(clsEn.ja), '英文 msg 不落 zh/ja');

/* ---- store-adapter：ja 相对时间与亿位 ---- */
let curLang = 'ja';
global.XAM = { I18n: { getLang: () => curLang, t: (s) => (ja[s] !== undefined ? ja[s] : s) } };
delete require.cache[require.resolve('../src/store-adapter.js')];
require('../src/store-adapter.js');
const view = global.XAM.view;
const now = 1700000000000;
ok(view.fmtAgo(now - 30000, now) === 'たった今', 'ja fmtAgo 刚刚');
ok(view.fmtAgo(now - 5 * 60000, now) === '5分前', 'ja fmtAgo 分钟');
ok(view.fmtAgo(now - 3 * 3600000, now) === '3時間前', 'ja fmtAgo 小时');
ok(view.fmtAgo(now - 2 * 86400000, now) === '2日前', 'ja fmtAgo 天');
ok(view.formatFeedViewCount(123456789, 'ja').endsWith('億'), 'ja 浏览量亿位用億');
ok(view.formatFeedViewCount(123456789, 'zh').endsWith('亿'), 'zh 浏览量亿位用亿');
curLang = 'en';
ok(view.fmtAgo(now - 5 * 60000, now) === '5m ago', 'en fmtAgo 不变');

/* ---- 日期 locale / CSS 撑版守卫 ---- */
const wb = read('src/workbench.js');
ok(!wb.includes('toLocaleDateString()') && !wb.includes('toLocaleString([],'), 'workbench 日期不再用浏览器 locale');
const bareLocale = srcFiles.filter((p) => /toLocale(?:Date|Time)?String\(\s*\)|toLocaleString\(\[\]/.test(fs.readFileSync(p, 'utf8')))
  .map((p) => path.relative(ROOT, p));
ok(bareLocale.length === 0, '全仓无裸 locale 日期/数字格式: ' + bareLocale.join(' / '));
ok(read('src/pro/post-tracking/dialog.js').includes("L('zh-CN','en-US','ja-JP')"), '追踪弹窗恢复时间 ja-JP');
const popupCss = read('src/popup.css');
const sub = popupCss.slice(popupCss.indexOf('.hd .tt span {'), popupCss.indexOf('}', popupCss.indexOf('.hd .tt span {')));
ok(!sub.includes('white-space: nowrap'), '弹窗副标题 en/ja 可换行不裁切');
ok(/\.xwb-tab\{[^}]*overflow:hidden/.test(read('src/workbench.css')), '面板页签窄宽裁切不撑版');

console.log('test_r20b_i18n: ' + n + ' passed, 0 failed');
