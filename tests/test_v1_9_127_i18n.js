'use strict';
/* v1.9.127 回归：界面多语言（English / 日本語）
 * 覆盖：版本同步 / manifest 与页面接线 / settings.lang 字段 /
 *      i18n-core PURE 真跑（resolveLang 矩阵 + translate 回退）/
 *      词典覆盖（src 里每个 t('原文') 键都必须有 en 与 ja 条目）。
 * 零依赖：vm 真跑 PURE 区块 + 源码级扫描（与 v1.9.126 测试同款）。 */
const fs = require('fs');
const CUR_VER = JSON.parse(require('fs').readFileSync(require('path').join(__dirname, '..', 'manifest.json'), 'utf8')).version; // 当前版本动态读 manifest，升版不改测试
const vm = require('vm');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const R = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8').replace(/\r\n/g, '\n');
let pass = 0, fail = 0;
function t(name, fn) { try { fn(); console.log('  ✓ ' + name); pass++; } catch (e) { console.log('  ✗ ' + name + ' → ' + e.message); fail++; } }
function ok(c, m) { if (!c) throw new Error(m || 'assert'); }

console.log('v1.9.127 界面多语言（English / 日本語）');

/* ---------- 版本同步 ---------- */
const mf = JSON.parse(R('manifest.json'));
t('manifest 版本 1.9.127', () => ok(mf.version === CUR_VER, mf.version));
t('popup 版本', () => ok(R('src/popup.js').includes("'v" + CUR_VER + "'")));
t('README 版本', () => ok(R('README.md').includes('**当前版本 v' + CUR_VER + '**')));
t('STORE 版本：包名', () => ok(R('STORE.md').includes('x-helper-store-v' + CUR_VER + '.zip')));
t('CHANGELOG v1.9.127 在 v1.9.126 之前', () => { const c = R('CHANGELOG.md'); ok(c.indexOf('## v' + CUR_VER) >= 0 && c.indexOf('## v1.9.127') < c.indexOf('## v1.9.126')); });

/* ---------- 接线 ---------- */
t('manifest 主组 i18n-core 在 settings 之后、content 之前', () => {
  const main = (mf.content_scripts || []).map((cs) => cs.js || []).find((js) => js.includes('src/content.js')) || [];
  ok(main.includes('src/i18n-core.js'), '主组缺 i18n-core');
  ok(main.indexOf('src/settings.js') < main.indexOf('src/i18n-core.js'), '应在 settings 之后');
  ok(main.indexOf('src/i18n-core.js') < main.indexOf('src/content.js'), '应在 content 之前');
});
t('manifest x-rank 组注册 i18n-core；translate 组不重复注册 i18n-core（靠主组先行注册，v1.9.130 起含 tooltip-core）', () => {
  const groups = mf.content_scripts;
  const xr = groups.find((g) => (g.js || []).includes('src/x-rank.js'));
  ok(xr && groups[1].js.includes('src/i18n-core.js'), '主组注册 i18n-core（x-rank 组 round11 去重靠主组先行）');
  const tr = groups.find((g) => (g.js || []).includes('src/translate.js') && g.run_at === 'document_idle' && !(g.js || []).includes('src/i18n-core.js'));
  ok(!!tr, 'translate 组不应重复注册 i18n-core');
});
t('popup / options 页加载 i18n-core 且在业务脚本之前', () => {
  const pop = R('src/popup.html'), opt = R('src/options.html');
  ok(pop.includes('src="i18n-core.js"') && pop.indexOf('src="i18n-core.js"') < pop.indexOf('src="popup.js"'), 'popup.html');
  ok(opt.includes('src="i18n-core.js"') && opt.indexOf('src="i18n-core.js"') < opt.indexOf('src="options.js"'), 'options.html');
});
t('background 经 importScripts 加载 i18n-sw 子集（round12 拆分）', () =>
  ok(R('src/background.js').includes("importScripts('text-core.js', 'sw-core.js', 'i18n-sw.js', 'ai-brain-core.js', 'license-core.js', 'update-state-core.js', 'update-check-background.js', 'store/xbti/background.js', 'pro/post-tracking/background.js', 'store/payout-feedback/background.js')")));
t('settings 有 lang 默认值与白名单', () => {
  const s = R('src/settings.js');
  ok(s.includes("lang: 'auto'"), 'DEFAULTS 缺 lang');
  // 第十四轮 E：白名单改为 BCP47 前缀归一（zh-CN/en-US/ja-JP），域仍 auto/zh/en/ja
  ok(s.includes('/^zh(?:[-_]|$)/') && s.includes('/^ja(?:[-_]|$)/'), 'normSettings 缺 lang 归一');
});
t('设置页有语言选择器并写入 settings.lang', () => {
  const h = R('src/options.html'), j = R('src/options.js');
  ok(h.includes('id="langSel"'), 'options.html 缺 langSel');
  ok(h.includes('value="auto"') && h.includes('value="zh"') && h.includes('value="en"') && h.includes('value="ja"'), 'langSel 选项不全');
  ok(j.includes('langSel') && j.includes('saveSettings({ lang:'), 'options.js 未接线');
});

/* ---------- PURE 真跑 ---------- */
const coreSrc = require('./helpers/i18n.js').virtualSource();
const s0 = coreSrc.indexOf('/* PURE:BEGIN */');
const e0 = coreSrc.indexOf('/* PURE:END */');
ok(s0 >= 0 && e0 > s0, 'PURE 区块标记缺失');
const PURE_SRC = coreSrc.slice(s0 + '/* PURE:BEGIN */'.length, e0) +
  '\nthis.__i18n = { resolveLang, translate, EN, JA };';
const ctx = { Object, Array, String, Number, JSON, console };
ctx.window = {};
vm.createContext(ctx);
vm.runInContext(PURE_SRC, ctx);
const I = ctx.__i18n;
ok(I && typeof I.resolveLang === 'function' && typeof I.translate === 'function', 'PURE 导出不完整');

t('resolveLang：显式设置优先', () => {
  ok(I.resolveLang('zh', 'en-US') === 'zh');
  ok(I.resolveLang('en', 'zh-CN') === 'en');
  ok(I.resolveLang('ja', 'en-US') === 'ja');
});
t('resolveLang：auto 跟随浏览器', () => {
  ok(I.resolveLang('auto', 'en-US') === 'en');
  ok(I.resolveLang('auto', 'en') === 'en');
  ok(I.resolveLang('auto', 'ja-JP') === 'ja');
  ok(I.resolveLang('auto', 'zh-CN') === 'zh');
  ok(I.resolveLang('auto', 'fr-FR') === 'en'); // 对齐原版：非 zh/ja 归 en
  ok(I.resolveLang('auto', '') === 'zh');
  ok(I.resolveLang('auto', null) === 'zh');
  ok(I.resolveLang(undefined, 'en-GB') === 'en');
  ok(I.resolveLang('bogus', 'ja') === 'ja');
});
t('translate：zh 恒等、en/ja 查表、缺失回退原文', () => {
  ok(I.translate('zh', '保存') === '保存');
  ok(I.translate('en', '保存') === 'Save');
  ok(I.translate('ja', '设置') === '設定');
  ok(I.translate('en', '不存在的词条XYZ') === '不存在的词条XYZ');
  ok(I.translate('en', 42) === 42);
  ok(I.translate('fr', '保存') === '保存');
});
t('词典规模：en / ja 条目数一致且 ≥ 1500', () => {
  const en = Object.keys(I.EN).length, ja = Object.keys(I.JA).length;
  ok(en === ja, 'en=' + en + ' ja=' + ja);
  ok(en >= 1500, '条目太少：' + en);
});

/* ---------- 词典覆盖：src 里每个 t('原文') 键都有 en + ja ---------- */
function extractStrings(code) {
  const out = [];
  let i = 0; const n = code.length;
  while (i < n) {
    const c = code[i];
    if (c === '/' && code[i + 1] === '/') { while (i < n && code[i] !== '\n') i++; continue; }
    if (c === '/' && code[i + 1] === '*') { i += 2; while (i < n && !(code[i] === '*' && code[i + 1] === '/')) i++; i += 2; continue; }
    if (c === "'" || c === '"' || c === '`') {
      const q = c; let j = i + 1; let raw = '';
      while (j < n) {
        const ch = code[j];
        if (ch === '\\') { raw += code.slice(j, j + 2); j += 2; continue; }
        if (ch === q) break;
        if (q !== '`' && ch === '\n') break;
        raw += ch; j++;
      }
      out.push({ quote: q, raw, start: i });
      i = j + 1; continue;
    }
    i++;
  }
  return out;
}
function evalStr(raw, quote) {
  try { return Function('"use strict"; return (' + quote + raw + quote + ')')(); }
  catch (e) { return null; }
}
t('覆盖：每个 t() 键都有 en 与 ja 条目', () => {
  const files = fs.readdirSync(path.join(ROOT, 'src')).filter((f) => f.endsWith('.js') && f !== 'i18n-core.js' && f !== 'inject.js');
  const missing = [];
  let keys = 0;
  for (const f of files) {
    const code = R('src/' + f);
    for (const s of extractStrings(code)) {
      const before = code.slice(Math.max(0, s.start - 4), s.start);
      if (!/(?:^|[^A-Za-z0-9_$])t\($/.test(before)) continue;
      const v = evalStr(s.raw, s.quote);
      if (typeof v !== 'string') continue;
      keys++;
      if (I.EN[v] === undefined) missing.push(f + ' [en] ' + JSON.stringify(v.slice(0, 40)));
      if (I.JA[v] === undefined) missing.push(f + ' [ja] ' + JSON.stringify(v.slice(0, 40)));
    }
  }
  ok(keys >= 1000, '扫到的 t() 键太少：' + keys);
  ok(missing.length === 0, '缺词条 ' + missing.length + ' 例：' + missing.slice(0, 5).join(' | '));
});

console.log('  —— pass ' + pass + ' / fail ' + fail);
if (fail) process.exit(1);
