'use strict';
/* 0.1.30 第十二轮 B 区锁定：i18n 拆分之 SW 子集——SW 不再载全量词典
 * （原 i18n-core.js 840KB），改载 src/i18n-sw.js 23 键子集（第九轮 D 两键改 L3 内联）；全量词典拆
 * src/i18n-en.json / i18n-ja.json 懒加载，content 经 xam:i18n-dict 向
 * SW 代取。本测试是子集同步守卫：扫描全部 SW 文件 t()/tt() 字面量键
 * 必须 ⊆ 子集，子集每键与 JSON 词典逐字相等——SW 新增 t() 键或改
 * 文案而未同步 i18n-sw.js，必在此失败。 */
const fs = require('fs'), path = require('path'), assert = require('assert'), vm = require('vm');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const size = (p) => fs.statSync(path.join(ROOT, p)).size;
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };

ok(JSON.parse(read('manifest.json')).version === require('./helpers/version').EXPECTED_VERSION, '未升版');

/* ---- importScripts 清册（e）：不含 i18n-core、含 i18n-sw ---- */
const bg = read('src/background.js');
const impLine = bg.split('\n').find((l) => l.startsWith('importScripts(')) || '';
const IMPORTS = [...impLine.matchAll(/'([^']+)'/g)].map((m) => m[1]);
ok(IMPORTS.length > 0, 'importScripts 清册可解析');
ok(!IMPORTS.includes('i18n-core.js'), 'SW 不再载 i18n-core.js');
ok(IMPORTS.includes('i18n-sw.js'), 'SW 改载 i18n-sw.js');
ok(bg.includes("msg.type === 'xam:i18n-dict'"), 'background 有 xam:i18n-dict 分支');
ok(bg.includes("chrome.runtime.getURL('src/i18n-' + msg.lang + '.json')"), 'xam:i18n-dict fetch 自家 JSON');
ok(bg.includes("msg.lang !== 'en' && msg.lang !== 'ja'"), 'xam:i18n-dict lang 只认 en/ja');

/* ---- vm 加载 i18n-sw（无 chrome：初始化跳过，cur 初值 zh） ---- */
const ctx = { console };
vm.createContext(ctx);
vm.runInContext(read('src/i18n-sw.js'), ctx);
const I18n = ctx.XAM && ctx.XAM.I18n;
ok(!!I18n && typeof ctx.XAM.t === 'function', 'XAM.t / XAM.I18n 已挂载');
for (const k of ['t', 'translate', 'resolveLang', 'getLang', 'setLang', 'applySetting']) {
  ok(typeof I18n[k] === 'function', 'I18n.' + k + ' 是函数');
}
const firstI18n = I18n;
vm.runInContext(read('src/i18n-sw.js'), ctx);
ok(ctx.XAM.I18n === firstI18n, '幂等：重复加载保留第一份');

/* ---- (c) 子集键数=23 且 en/ja 键集相等 ---- */
const enKeys = Object.keys(I18n.EN), jaKeys = Object.keys(I18n.JA);
ok(enKeys.length === 23, '子集 EN 键数=23，实际 ' + enKeys.length);
ok(jaKeys.length === 23, '子集 JA 键数=23，实际 ' + jaKeys.length);
assert.deepStrictEqual([...enKeys].sort(), [...jaKeys].sort(), '子集 en/ja 键集相等'); n++;

/* ---- (b) 子集每键 en/ja 值与 JSON 词典逐字相等 ---- */
const EN_JSON = JSON.parse(read('src/i18n-en.json'));
const JA_JSON = JSON.parse(read('src/i18n-ja.json'));
for (const k of enKeys) {
  ok(I18n.EN[k] === EN_JSON[k], 'EN 子集值与 i18n-en.json 逐字相等: ' + k.slice(0, 30));
  ok(I18n.JA[k] === JA_JSON[k], 'JA 子集值与 i18n-ja.json 逐字相等: ' + k.slice(0, 30));
}

/* ---- (a) 扫描全部 SW 文件 t()/tt() 字面量键 ⊆ 子集 ----
 * 平衡括号扫参数区收全部字符串字面量（含三元分支 tt(a?k1:k2)）；
 * 比较操作数字面量（tt(engine==='grok'?…) 的 'grok'）非词典键，排除。 */
function scanKeys(src) {
  const keys = new Set();
  for (const m of src.matchAll(/\btt?\s*\(/g)) {
    let i = m.index + m[0].length, depth = 1;
    while (i < src.length && depth > 0) {
      const c = src[i];
      if (c === '(') { depth++; i++; continue; }
      if (c === ')') { depth--; i++; continue; }
      if (c === "'" || c === '"' || c === '`') {
        let j = i + 1;
        while (j < src.length && src[j] !== c) { if (src[j] === '\\') j++; j++; }
        const lit = src.slice(i, j + 1);
        const before = src.slice(Math.max(0, i - 8), i).replace(/\s+$/, '');
        if (!/(===|!==|==|!=)$/.test(before) && lit.indexOf('${') < 0) {
          try { const v = vm.runInNewContext(lit); if (typeof v === 'string' && v) keys.add(v); } catch (e) { /* 非常量忽略 */ }
        }
        i = j + 1; continue;
      }
      i++;
    }
  }
  return keys;
}
const SW_FILES = ['src/background.js', ...IMPORTS.map((f) => 'src/' + f)];
const scanned = new Set();
for (const f of SW_FILES) {
  for (const k of scanKeys(read(f))) {
    scanned.add(k);
    ok(k in I18n.EN && k in I18n.JA, f + ' t()/tt() 键在子集内: ' + JSON.stringify(k.slice(0, 40)));
  }
}
ok(scanned.size === 23, 'SW t()/tt() 字面量键去重=23（子集无 stale 键），实际 ' + scanned.size +
  ' [' + [...scanned].join(' | ') + ']');

/* ---- (d) 行为：zh 恒等、setLang en/ja 译文、缺键回退、resolveLang ---- */
ok(I18n.getLang() === 'zh', 'cur 初值 zh');
for (const k of enKeys) ok(I18n.t(k) === k && ctx.XAM.t(k) === k, 'zh 恒等: ' + k.slice(0, 30));
ok(I18n.translate('zh', '蓝V大神') === 'X助手', 'zh 品牌覆盖保留（原 core 口径）');
I18n.setLang('en');
ok(I18n.getLang() === 'en', 'setLang en');
for (const k of enKeys) ok(I18n.t(k) === EN_JSON[k], 'en 译文: ' + k.slice(0, 30));
ok(I18n.t('不存在的键xyz') === '不存在的键xyz', 'en 缺键回退原文');
I18n.setLang('ja');
ok(I18n.getLang() === 'ja', 'setLang ja');
for (const k of jaKeys) ok(I18n.t(k) === JA_JSON[k], 'ja 译文: ' + k.slice(0, 30));
ok(I18n.t('不存在的键xyz') === '不存在的键xyz', 'ja 缺键回退原文');
I18n.setLang('en-US'); ok(I18n.getLang() === 'en', 'setLang 认 BCP47 前缀 en-US');
I18n.setLang('english'); ok(I18n.getLang() === 'zh', 'setLang english 整词不冒充');
ok(I18n.resolveLang('zh', 'en-US', 'ja') === 'zh', 'resolveLang 显式 zh');
ok(I18n.resolveLang('en-US', '', '') === 'en', 'resolveLang BCP47 en-US');
ok(I18n.resolveLang('ja-JP', '', '') === 'ja', 'resolveLang BCP47 ja-JP');
ok(I18n.resolveLang('auto', 'en-US', 'ja') === 'ja', 'resolveLang 页面语言优先于浏览器');
ok(I18n.resolveLang('auto', 'zh-CN', '') === 'zh', 'resolveLang auto 跟随浏览器 zh');
ok(I18n.resolveLang('auto', 'fr-FR', '') === 'en', 'resolveLang 非 zh/ja 一律 en');
ok(I18n.resolveLang('auto', '', '') === 'zh', 'resolveLang 无信号回 zh');
ok(I18n.resolveLang(['en'], '', '') === 'zh', 'resolveLang 数组不冒充显式语言');
I18n.applySetting({ lang: 'ja' }); ok(I18n.getLang() === 'ja', 'applySetting ja');
I18n.applySetting(null); ok(I18n.getLang() === 'zh', 'applySetting 空设置回 zh（无 navigator）');

/* ---- (f) SW 闭包字节：background 本体 + importScripts 全件 <400KB ---- */
const closure = size('src/background.js') + IMPORTS.reduce((s, f) => s + size('src/' + f), 0);
ok(closure < 400000, 'SW 闭包 <400KB（拆分前 1,098,215），实际 ' + closure);

console.log('round12b i18n SW subset: ' + n + ' pass, 0 fail, i18n-sw=' + size('src/i18n-sw.js') +
  ', closure=' + closure + ', scannedKeys=' + scanned.size);
