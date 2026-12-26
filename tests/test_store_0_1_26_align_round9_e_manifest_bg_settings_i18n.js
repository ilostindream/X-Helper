'use strict';
/* 第九轮 E 区：manifest/background/设置/i18n 扫遗漏。
 * 对照原版 ~/workspace/xguru-store/0.1.26_0（manifest.json、src/background.js
 * openPublishedPost/grok-cancel sender 校验、store/update-check/background.js
 * alarms、core/store.js DEFAULT_SETTINGS/sanitizeVoiceHandle、
 * core/benchmarks.js normalizeHandle、_locales）。
 * 品牌保留 X助手/X Helper/Xアシスタント；服务端/Grok 生图/媒体备份/
 * post-markdown/nativeMessaging/telemetry alarm 不恢复。 */
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.join(__dirname, '..');
const read = p => fs.readFileSync(path.join(ROOT, p), 'utf8');
let pass = 0, fail = 0;
const ok = (c, n) => { if (c) pass++; else { fail++; console.log('FAIL: ' + n); } };
const man = JSON.parse(read('manifest.json'));
const bg = read('src/background.js'), set = read('src/settings.js');
const opt = read('src/options.js'), pop = read('src/popup.js');

// ---- manifest：权限/alarms/host（原版 manifest.json）----
ok(JSON.stringify(man.permissions) === JSON.stringify(['storage', 'unlimitedStorage', 'alarms']),
  'permissions=storage+unlimitedStorage(自有)+alarms（原版 storage+alarms）');
ok(!('optional_permissions' in man) && !('update_url' in man) && !JSON.stringify(man).includes('xguru'),
  '无 nativeMessaging/update_url/xguru 残留（既定不恢复）');
for (const h of ['https://api.openai.com/*', 'https://api.deepseek.com/*', 'https://openrouter.ai/*',
  'https://api.moonshot.ai/*', 'https://api.moonshot.cn/*', 'https://dashscope.aliyuncs.com/*',
  'https://api.siliconflow.cn/*', 'http://localhost/*', 'http://127.0.0.1/*'])
  ok(man.optional_host_permissions.includes(h), 'optional_host 含原版 ' + h);
ok(!man.host_permissions.some(h => /x\.com|twitter\.com/.test(h)), 'host 不含 x.com（最小权限既定）');
const refs = new Set();
JSON.stringify(man, (k, v) => { if (typeof v === 'string' && /\.(js|css|html|png|svg)$/.test(v)) refs.add(v); return v; });
for (const r of refs) ok(fs.existsSync(path.join(ROOT, r)), 'manifest 引用存在 ' + r);
const uc = read('src/update-check-background.js');
ok((bg + uc).match(/alarms\.create/g).length === 1 && uc.includes('periodInMinutes: 360'),
  'alarms 仅 version-check 360min 一条（原版 update-check；telemetry 不恢复）');
// _locales 三语品牌（原版 extName/extShortName/extDescription/actionTitle 四键对应）
const loc = {};
for (const l of ['zh_CN', 'en', 'ja']) {
  loc[l] = JSON.parse(read('_locales/' + l + '/messages.json'));
  ok(['appName', 'appShortName', 'appDesc', 'actionTitle'].every(k => loc[l][k] && loc[l][k].message),
    l + ' 四键齐全');
  ok(loc[l].appDesc.message.length <= 132, l + ' appDesc ≤132（商店上限）');
}
ok(loc.zh_CN.appName.message === 'X助手' && loc.en.appName.message === 'X Helper' &&
   loc.ja.appName.message === 'Xアシスタント', '三语品牌名 X助手/X Helper/Xアシスタント');

// ---- background 消息校验（原版 openPublishedPost/grok-cancel sender 口径推广）----
ok(bg.includes('function isExtSender(sender)'), 'isExtSender 总门禁存在');
const gateFn = bg.slice(bg.indexOf('function isExtSender'), bg.indexOf('function handleUpdateReload'));
const gctx = { chrome: { runtime: { id: 'ext-id' } } };
vm.createContext(gctx);
vm.runInContext(gateFn + ';this.f=isExtSender;', gctx);
ok(gctx.f({ id: 'ext-id', frameId: 0 }) === true, 'isExtSender content 顶层帧放行');
ok(gctx.f({ id: 'ext-id' }) === true, 'isExtSender popup 无 frameId 放行');
ok(gctx.f({ id: 'other', frameId: 0 }) === false, 'isExtSender 他扩展拒绝');
ok(gctx.f({ id: 'ext-id', frameId: 3 }) === false, 'isExtSender 子帧拒绝');
ok(gctx.f(null) === false, 'isExtSender null 拒绝');
ok((bg.match(/!isExtSender\(sender\)\) return false/g) || []).length === 2,
  '两个 onMessage 监听器都过总门禁（merge/meta/pro/ai/ai_test/archive/mutual/bridge）');
ok(bg.includes('!isXSender(port.sender)'), 'xam_ai_stream port 过 X 页门禁（第二十八轮 E 收紧）');
ok(/xam_grok_partial' && msg\.reqId && sender && sender\.id === chrome\.runtime\.id &&\s*\n\s*sender\.frameId === 0 && sender\.tab && isXDomainUrl\(sender\.url\)/.test(bg),
  'grok_partial sender 校验（此前零校验；原版 grok-cancel 口径）');
ok(bg.includes('job.sourceTabId != null && sender.tab.id !== job.sourceTabId'),
  'grok_partial 只认发起任务的标签页');
for (const t of ['xam_open_tab', 'xam_open_options', 'xam_close_self', 'xam_close_tab'])
  ok(new RegExp("msg\\.type === '" + t + "'[^\\n]*sender\\.frameId === 0 && isXDomainUrl\\(sender\\.url\\)").test(bg),
    t + ' sender X 域名校验保留（原版 openPublishedPost）');

// ---- 设置默认值/归一化（原版 core/store.js + benchmarks.normalizeHandle）----
const sctx = { window: {}, console };
vm.createContext(sctx);
vm.runInContext(set, sctx);
const norm = sctx.window.XAM.settings.normSettings;
const d = norm({});
for (const [k, v] of [['followerRange', 30], ['lang', 'auto'], ['timezone', 'auto'],
  ['feedViewsCount', true], ['showHeat', true], ['workbenchHotFilter', 'match'],
  ['aiSpriteFront', true], ['aiSpritePeekFreq', 'normal'], ['aiSpriteTweetEntry', true],
  ['replyReviewAuto', true], ['replyReviewDefaultsVersion', 2], ['replyReviewWindowHours', 12],
  ['replyReviewBatchLimit', 10], ['replyReviewFreq', 'normal'], ['replyReviewVoiceHandle', ''],
  ['earnSyncIntervalMin', 3], ['wbDisplayMode', 'dock']])
  ok(d[k] === v, 'settings 默认 ' + k + '=' + v + '（原版 DEFAULT_SETTINGS 映射）');
// handle 主页 URL 形式（原版 benchmarks.normalizeHandle 剥前缀取首段）
ok(norm({ replyReviewVoiceHandle: 'https://x.com/Valid_Handle' }).replyReviewVoiceHandle === 'valid_handle',
  'voiceHandle 接受 x.com URL 形式');
ok(norm({ replyReviewVoiceHandle: 'https://mobile.twitter.com/SomeOne?lang=en' }).replyReviewVoiceHandle === 'someone',
  'voiceHandle 接受 mobile.twitter.com URL+query');
ok(norm({ replyReviewVoiceHandle: 'https://x.com/abcdefghijklmnop' }).replyReviewVoiceHandle === '',
  'voiceHandle URL 形式超 15 位仍整串作废');
ok(norm({ selfHandle: 'https://x.com/ElonMusk' }).selfHandle === 'elonmusk',
  'selfHandle 接受 x.com URL 形式（此前洗成 httpsxcomelonmus 假 handle）');
ok(norm({ selfHandle: '@Stone_1' }).selfHandle === 'stone_1', 'selfHandle @ 形式不变');
ok(opt.includes("split(/[/?#]/)[0].replace(/^@+/, '')"), 'options saveSelf 同口径剥 URL');

// ---- options/popup：aiTest 校验、cf 规则选项与译名 ----
ok(opt.includes('const nb = normalizeAiBase($(\'aiBase\').value);') &&
   opt.indexOf('normalizeAiBase($(\'aiBase\').value)') < opt.indexOf("type: 'xam_ai_test'"),
  'aiTest 先 normalizeAiBase 再发后台（空地址不再默认测 DeepSeek）');
for (const [name, html] of [['options', read('src/options.html')], ['popup', read('src/popup.html')]]) {
  ok(html.includes('<option value="domain">域名</option>') &&
     html.includes('<option value="short-symbol">短符号</option>'),
    name + ' cf 类型含 domain/short-symbol（引擎 cfMatchRule 与 norm 早已支持，UI 此前缺）');
  const cfSels = [...html.matchAll(/<select id="(?:cfRule|qCf)[^"]*"[^>]*>([\s\S]*?)<\/select>/g)]
    .map(m => m[1]).join('');
  ok(!cfSels.includes('value="bio"') && !cfSels.includes('value="low"'),
    name + ' cf 不加 bio（DOM 通道回落正文会误导）/low（任何强度都不生效）');
}
ok(pop.includes("const typeName = { keyword: t('关键词'), regex: t('正则'), domain: t('域名'), 'short-symbol': t('短符号') }"),
  'popup cf 规则列表译名与设置页同口径（此前直出英文原值）');

// ---- i18n 三语 ----
const core = require('./helpers/i18n.js').virtualSource();
const pure = core.slice(core.indexOf('/* PURE:BEGIN */'), core.indexOf('/* PURE:END */'));
const ctx = {}; vm.createContext(ctx);
vm.runInContext(pure + ';this.EN=EN;this.JA=JA;', ctx);
const { EN, JA } = ctx;
ok(Object.keys(EN).length === Object.keys(JA).length, 'en/ja 词条数一致');
ok(!Object.values(JA).some(v => /対齐|対标|清单|分身注入|インプレッション口径/.test(v)),
  'JA 无简体混排残留（対齐/対标/清单/分身注入/口径）');
// 2026-12-26 瘦身：干脆清单旧文案已不在源码，孤儿词条已删（对标近期爆款仍为长句子串保留）
ok(JA['对标近期爆款'] === 'ベンチマークの直近ヒット' && !('干脆清单' in JA), 'JA 对标译名保留、干脆清单旧词条已删');
ok(!Object.values(JA).some(v => v.includes('X助手')) && !Object.values(EN).some(v => v.includes('X助手')),
  'en/ja 无未译品牌名 X助手');
ok(JA['X助手'] === 'Xアシスタント' && EN['X助手'] === 'X Helper', '品牌名三语一致');
// 静态 HTML 文本/属性经实体解码后全有词条（applyDom 匹配口径：文本折叠空白、属性 trim）
const decode = s => s.replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
  .replace(/&#10;/g, '\n').replace(/&amp;/g, '&');
const cjk = /[\u4e00-\u9fff]/;
for (const f of ['src/options.html', 'src/popup.html']) {
  const html = read(f).replace(/<script[\s\S]*?<\/script>/g, '').replace(/<style[\s\S]*?<\/style>/g, '')
    .replace(/<!--[\s\S]*?-->/g, '');
  const texts = new Set([...html.matchAll(/>([^<]+)</g)]
    .map(m => decode(m[1]).trim().replace(/\s+/g, ' ')).filter(s => cjk.test(s)));
  for (const s of texts) ok(s in EN && s in JA, f + ' 文本有词条 ' + s.slice(0, 40));
  const attrs = new Set([...html.matchAll(/(?:placeholder|title|aria-label)="([^"]*)"/g)]
    .map(m => decode(m[1]).trim()).filter(s => cjk.test(s)));
  for (const s of attrs) ok(s in EN && s in JA, f + ' 属性有词条 ' + s.slice(0, 40));
}
// options/popup/background t() 字面量全有词条
for (const [name, src] of [['options', opt], ['popup', pop], ['background', bg]]) {
  const lits = new Set();
  for (const m of src.matchAll(/\bt\(\s*'((?:[^'\\]|\\.)*)'\s*\)/g))
    lits.add(m[1].replace(/\\'/g, "'").replace(/\\n/g, '\n'));
  for (const s of lits) if (cjk.test(s)) ok(s in EN && s in JA, name + ' t() 有词条 ' + s.slice(0, 40));
}

console.log(pass + ' pass, ' + fail + ' fail');
if (fail) process.exit(1);
