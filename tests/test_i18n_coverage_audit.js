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
    .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"');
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
for (const f of ['src/options.js', 'src/popup.js']) {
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

console.log(pass + ' pass, ' + fail + ' fail');
process.exit(fail ? 1 : 0);
