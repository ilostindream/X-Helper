'use strict';
/* 第八轮 E 区：manifest/background/设置/i18n 扫遗漏。
 * 对照原版 ~/workspace/xguru-store/0.1.26_0（manifest.json、src/background.js
 * openPublishedPost/handleUpdateReload sender 校验、store/update-check/background.js
 * alarms、core/store.js DEFAULT_SETTINGS、_locales）。
 * 品牌文案保留咱们（X助手/X Helper/Xアシスタント）；媒体备份/nativeMessaging/
 * telemetry alarm 不恢复；default_popup/options_page 为咱们既定入口。 */
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.join(__dirname, '..');
const read = p => fs.readFileSync(path.join(ROOT, p), 'utf8');
let pass = 0, fail = 0;
const ok = (c, n) => { if (c) pass++; else { fail++; console.log('FAIL: ' + n); } };
const man = JSON.parse(read('manifest.json'));
const bg = read('src/background.js'), opt = read('src/options.js'), pop = read('src/popup.js');

// ---- manifest：引用文件全存在、品牌/入口既定、无原版残留 ----
const refs = new Set();
JSON.stringify(man, (k, v) => { if (typeof v === 'string' && /\.(js|css|html|png|svg)$/.test(v)) refs.add(v); return v; });
for (const r of refs) ok(fs.existsSync(path.join(ROOT, r)), 'manifest 引用存在 ' + r);
ok(man.action.default_popup === 'src/popup.html' && man.options_page === 'src/options.html',
  'default_popup/options_page 咱们入口（原版无 popup 靠 action.onClicked，既定差异）');
ok(!JSON.stringify(man).includes('xguru') && !('optional_permissions' in man) && !('update_url' in man),
  'manifest 无 xguru/nativeMessaging/update_url 残留');
for (const loc of ['zh_CN', 'en', 'ja']) {
  const m = JSON.parse(read('_locales/' + loc + '/messages.json'));
  ok(['appName', 'appShortName', 'appDesc', 'actionTitle'].every(k => m[k] && m[k].message), loc + ' 四键齐全');
  ok(m.appDesc.message.length <= 132, loc + ' appDesc ≤132');
}
ok(JSON.parse(read('_locales/zh_CN/messages.json')).appName.message === 'X助手', 'zh 品牌名 X助手');
ok(JSON.parse(read('_locales/ja/messages.json')).appName.message === 'Xアシスタント', 'ja 品牌名 Xアシスタント');

// ---- background：alarms 只有 version-check（telemetry 不恢复）----
const uc = read('src/update-check-background.js');
ok((bg + uc).match(/alarms\.create/g).length === 1 && uc.includes("const ALARM = 'xam-version-check'"),
  'alarms 仅 xam-version-check 一条（原版 telemetry alarm 不恢复）');
// sender 校验对齐原版 openPublishedPost：id + frameId 0 + isXDomainUrl(sender.url)
for (const t of ['xam_open_tab', 'xam_open_options', 'xam_close_self', 'xam_close_tab'])
  ok(new RegExp("msg\\.type === '" + t + "'[^\\n]*sender\\.frameId === 0 && isXDomainUrl\\(sender\\.url\\)").test(bg),
    t + ' sender X 域名校验（原版 openPublishedPost）');
// 硬编码中文错误走 t()
for (const s of ['Grok 生成失败', 'Grok 调用失败', 'AI 接口返回错误', '话题榜页面结构已变化'])
  ok(bg.includes("t('" + s + "')"), 'bg 错误文案 t() ' + s);

// ---- 设置绑定审计：bind id 在 html、key 在 DEFAULTS、fill 回填齐 ----
const html = read('src/options.html'), set = read('src/settings.js');
const ids = new Set([...html.matchAll(/id="([^"]+)"/g)].map(m => m[1]));
const defBlock = set.slice(set.indexOf('const DEFAULTS'), set.indexOf('function clampInt'));
const defKeys = new Set([...defBlock.matchAll(/^\s{4}([a-zA-Z][a-zA-Z0-9]*):/gm)].map(m => m[1]));
const binds = [...opt.matchAll(/bind(?:Toggle|Select|Num|Text)\('([^']+)',\s*'([^']+)'\)/g)].map(m => [m[1], m[2]]);
const filled = new Set([...opt.matchAll(/\$\('([^']+)'\)\.(?:checked|value)\s*=/g), ...opt.matchAll(/setV\('([^']+)'/g)].map(m => m[1])); // setV=第十一轮 E 区焦点守卫回填
ok(binds.length >= 60, 'options 绑定数 ' + binds.length);
for (const [id, key] of binds) {
  ok(ids.has(id), 'bind id 在 options.html ' + id);
  ok(defKeys.has(key), 'bind key 在 DEFAULTS ' + key);
  ok(filled.has(id), 'bind 有 fill 回填 ' + id);
}

// ---- i18n 三语残差 ----
const core = require('./helpers/i18n.js').virtualSource();
const pure = core.slice(core.indexOf('/* PURE:BEGIN */'), core.indexOf('/* PURE:END */'));
const ctx = {}; vm.createContext(ctx);
vm.runInContext(pure + ';this.EN=EN;this.JA=JA;', ctx);
const { EN, JA } = ctx;
ok(Object.keys(EN).length === Object.keys(JA).length, 'en/ja 词条数一致');
// EN 不得含中文，例外：回复模板字面占位符（reply-review-core 按原文替换）；
// 第二十五轮 E：协议分节标记恒等译文（content 按字面解析，空译文会被 t() 洗掉）
const cjk = /[\u4e00-\u9fff]/;
const PROTOCOL_MARKS = new Set(['\u3010\u4f18\u5316\u7248\u3011', '\u3010\u5907\u9009 A\u3011', '\u3010\u5907\u9009 B\u3011', '\u3010\u8bca\u65ad\u3011', '\u3010\u8bf4\u8bdd\u98ce\u683c\u00b7\u6700\u9ad8\u4f18\u5148\u7ea7\u3011']);
for (const k of Object.keys(EN))
  if (cjk.test(EN[k])) ok((EN[k].includes('@创作者handle') && EN[k].includes('{这里填你的说话风格备注')) ||
    (PROTOCOL_MARKS.has(k) && EN[k] === k && JA[k] === k),
    'EN 含中文仅限字面占位符 ' + k.slice(0, 30));
const tri = Object.keys(EN).find(k => k.startsWith('三处翻译共用一套引擎') && k.includes('中译英'));
ok(tri && EN[tri].includes('ZH → EN') && JA[tri].includes('中→英'), '三处翻译按钮名与 t(中译英) 译名一致');
ok(JA['蓝V大神'] === 'Xアシスタント' && EN['蓝V大神'] === 'X Helper', '蓝V大神 品牌译名三语一致');
// rev 版本号键值一致
for (const [name, D] of [['EN', EN], ['JA', JA]])
  for (const k of Object.keys(D)) {
    const kr = (k.match(/rev\d+/g) || []).join(), vr = (D[k].match(/rev\d+/g) || []).join();
    if (kr !== vr) ok(false, name + ' rev 错位 ' + k);
  }
ok(true, 'rev 版本号无错位（上循环逐条断言）');
// 本轮补词条
for (const k of ['Grok 生成失败', 'Grok 调用失败', 'AI 接口返回错误', '例如：口语化、爱用网络梗、少用 emoji',
  'v1.9.24 弹窗改标签页布局，过滤页签一键开关', 'v1.9.23 修热榜贴边误判与悬停闪屏'])
  ok(EN[k] && JA[k] && EN[k] !== k && JA[k] !== k, '补词条 en/ja ' + k);
// options/popup/background t() 字面量全有词条
for (const [name, src] of [['options', opt], ['popup', pop], ['background', bg]]) {
  const lits = new Set();
  for (const m of src.matchAll(/\bt\(\s*'((?:[^'\\]|\\.)*)'\s*\)/g)) lits.add(m[1].replace(/\\'/g, "'").replace(/\\n/g, '\n'));
  for (const s of lits) if (cjk.test(s)) ok(s in EN && s in JA, name + ' t() 有词条 ' + s.slice(0, 40));
}
// <title> 在 head，applyDom(body) 译不到，须显式 document.title
ok(opt.includes("document.title = t('X助手 · 设置')"), 'options 标题随语言');
ok(pop.includes("document.title = t('X助手')"), 'popup 标题随语言');
// onboarding 风格标签/placeholder、vbIcon title 走 t()
ok(opt.includes("'+t(s)+'</label>") && opt.includes("t('例如：口语化、爱用网络梗、少用 emoji')"),
  'onboarding 标签与 placeholder 走 t()（value 仍中文供 buildPersona）');
ok((opt.match(/vbIcon\(t\('X 蓝V 认证'\)\)/g) || []).length === 2 &&
   (opt.match(/vbIcon\(t\('X 认证账号'\), true\)/g) || []).length === 2, 'vbIcon title 走 t() 两处');

console.log(pass + ' pass, ' + fail + ' fail');
if (fail) process.exit(1);
