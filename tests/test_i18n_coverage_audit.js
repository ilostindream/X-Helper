/* i18n 覆盖审计（v1.9.142）
 * 设置页/弹窗静态 HTML 可见中文串、options/popup 的 t()/tt() 动态文案键、
 * 弹窗最近 3 版更新说明行，必须在 en/ja 词典都有译文。
 * 白名单：语言选择器里的母语名「中文」（各语言界面都保留原文）。
 */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8').replace(/\r\n/g, '\n');
let pass = 0, fail = 0;
function ok(cond, name) { if (cond) pass++; else { fail++; console.log('FAIL: ' + name); } }

const core = read('src/i18n-core.js');
const pure = core.slice(core.indexOf('/* PURE:BEGIN */'), core.indexOf('/* PURE:END */'));
const ctx = {};
vm.createContext(ctx);
vm.runInContext(pure + ';this.EN=EN;this.JA=JA;', ctx);
const EN = ctx.EN, JA = ctx.JA;
const CJK = /[\u4e00-\u9fff]/;
const WHITELIST = new Set(['中文']);

ok(Object.keys(EN).length === Object.keys(JA).length, 'en/ja 词条数一致');
for (const k of Object.keys(EN)) ok(k in JA, 'ja 有词条: ' + k.slice(0, 30));

// 静态 HTML：文本节点 + placeholder/title/aria-label/data-xam-tip/data-xam-tt(-note)
function htmlStrings(file) {
  let h = read(file)
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<script[\s\S]*?<\/script>/g, '')
    .replace(/<style[\s\S]*?<\/style>/g, '');
  const out = new Set();
  const decode = (s) => s.replace(/&#(\d+);/g, (m, n) => String.fromCharCode(+n))
    .replace(/&nbsp;/g, '\u00a0').replace(/&middot;/g, '·').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"');
  for (const m of h.matchAll(/>([^<]+)</g)) {
    const s = decode(m[1]).trim().replace(/\s+/g, ' ');
    if (s && CJK.test(s)) out.add(s);
  }
  for (const m of h.matchAll(/(?:placeholder|title|aria-label|data-xam-tip|data-xam-tt|data-xam-tt-note)="([^"]*)"/g)) {
    const s = decode(m[1]).trim();
    if (s && CJK.test(s)) out.add(s);
  }
  return out;
}
for (const f of ['src/options.html', 'src/popup.html']) {
  for (const s of htmlStrings(f)) {
    if (WHITELIST.has(s)) continue;
    ok(s in EN, f + ' en 译文: ' + s.slice(0, 40));
    ok(s in JA, f + ' ja 译文: ' + s.slice(0, 40));
  }
}

// 动态文案：options.js / popup.js 里 t('…') / tt('…') 的字面量键
for (const f of ['src/options.js', 'src/popup.js', 'src/mutual.js']) {
  const code = read(f);
  const keys = new Set();
  for (const m of code.matchAll(/\btt?\(\s*('(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*")\s*\)/g)) {
    try { keys.add(vm.runInNewContext(m[1])); } catch (e) { /* 忽略非常量 */ }
  }
  for (const s of keys) {
    if (!CJK.test(s) || WHITELIST.has(s)) continue;
    ok(s in EN, f + ' t() en 译文: ' + s.slice(0, 40));
    ok(s in JA, f + ' t() ja 译文: ' + s.slice(0, 40));
  }
}

// 弹窗更新说明最近 3 版每一行（recentChangelog 逐行 t()）
const popup = read('src/popup.js');
const clStart = popup.indexOf('const CHANGELOG = [');
const clEnd = popup.indexOf("].join('\\n')", clStart);
const clLines = [...popup.slice(clStart, clEnd).matchAll(/'((?:\\.|[^'\\])*)'/g)]
  .map((m) => { try { return vm.runInNewContext("'" + m[1] + "'"); } catch (e) { return m[1]; } });
let sections = 0;
for (const line of clLines) {
  if (/^v\d+\.\d+\.\d+/.test(line)) { sections++; if (sections > 3) break; continue; }
  if (!CJK.test(line)) continue;
  ok(line in EN, 'popup 更新说明 en: ' + line.slice(0, 40));
  ok(line in JA, 'popup 更新说明 ja: ' + line.slice(0, 40));
}

// 截图点名残留：注册许可页整页 + Pro 卡标题，译文不得等于原文
for (const s of ['注册许可', 'Pro 注册许可', '激活', '清除注册许可', '输入注册密钥',
  '流速过滤 🔒Pro', '内容屏蔽 🔒Pro', '文章导入 🔒Pro', '上一页', '下一页', '忽略']) {
  ok(EN[s] && EN[s] !== s, 'en 已译: ' + s);
  ok(JA[s] && JA[s] !== s, 'ja 已译: ' + s);
}

// 左上角 logo：网站同款 X-Helper 字标（黑体+右上蓝点），三语一致
for (const f of ['src/options.html', 'src/popup.html']) {
  ok(read(f).includes('<span class="wordmark" role="img" aria-label="X-Helper">X-Helper</span>'), f + ' X-Helper 字标');
}
for (const f of ['src/options.css', 'src/popup.css']) {
  const css = read(f);
  ok(css.includes('.wordmark') && css.includes('font-weight: 800'), f + ' 字标黑体');
  ok(/\.wordmark::after \{[^}]*border-radius: 50%[^}]*#1d9bf0|\.wordmark::after \{[^}]*background: var\(--blue\)/.test(css), f + ' 字标蓝点');
}

// 动态残留专项（v1.9.144）：预览标签 / 操作通知徽标 / 关系梳理 chips 与状态条 / date lang
for (const s of ['/h 正常（灰） · 🚀', '/h 飙升（橙） · 🔥', '/h 爆款（红）', '操作通知',
  '关注', '粉丝', '互相关注', '对方未回关我', '我未回关对方', '曾互关，现已取关我',
  '取关结束：成功 ', '，失败 ', '（设置页点「刷新」更新名单）', '取关中 ', '（成功 ', ' 秒后取关下一个',
  '配置文本里的接口地址不合法']) {
  ok(EN[s] && EN[s] !== s, 'en 已译(动态): ' + s);
  ok(JA[s] && JA[s] !== s, 'ja 已译(动态): ' + s);
}
for (const f of ['src/options.css', 'src/popup.css']) {
  const css = read(f).replace(/\/\*[\s\S]*?\*\//g, '');
  for (const m of css.matchAll(/content\s*:\s*(['"])([^'"]*)\1/g)) {
    ok(!CJK.test(m[2]), f + ' CSS content 不得写死中文: ' + m[2]);
  }
}
ok(read('src/options.css').includes('content:attr(data-notice-label)'), '操作通知徽标走 data-notice-label');
ok((read('src/options.html').match(/data-notice-label="操作通知"/g) || []).length === 3, '三处状态条带徽标标签');
ok(read('src/options.js').includes("setAttribute('data-notice-label', t('操作通知'))"), '徽标标签按语言注入');
ok(read('src/options.js').includes('b.dataset.base = t(TABS[k]'), 'chips 每次按当前语言取 base');
ok(read('src/options.js').includes('取关结束：成功 (\\d+)'), '落盘状态条显示时重译句式');
// date 输入框 lang 跟随界面语言（防 yyyy/mm/日 混排）
ok((read('src/options.html').match(/type="date" lang="zh-CN"/g) || []).length === 2, '设置页 date 输入框带 lang');
ok(read('src/options.js').includes("querySelectorAll('input[type=\"date\"]')"), '设置页 date lang 随语言切换');
ok(read('src/backup.js').includes("panel.querySelectorAll('input[type=\"date\"]')"), '媒体下载面板 date lang 随语言');
ok(read('src/options.js').includes('document.documentElement.lang = uiLang'), '设置页 html lang 随语言');

console.log(pass + ' pass, ' + fail + ' fail');
process.exit(fail ? 1 : 0);
