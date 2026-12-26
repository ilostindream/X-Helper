'use strict';
/* 第七轮 E 区：manifest 全字段/background alarms·消息/设置默认值/JA 同键异译扫遗漏。
 * 对照原版 ~/workspace/xguru-store/0.1.26_0（manifest.json、src/background.js、
 * src/store/update-check/background.js、src/core/store.js DEFAULT_SETTINGS/
 * sanitizeSettings/sanitizeTimezone/sanitizeVoiceHandle、_locales）。
 * 原版无 ja：JA 以中文键+EN 译文为语义基准、_locales/ja 品牌名为准。
 * 服务端/Grok 生图/媒体备份/post-markdown/nativeMessaging 不恢复；EN 词典不在本区。 */
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.join(__dirname, '..');
const read = p => fs.readFileSync(path.join(ROOT, p), 'utf8');
let pass = 0, fail = 0;
const ok = (c, n) => { if (c) pass++; else { fail++; console.log('FAIL: ' + n); } };
const man = JSON.parse(read('manifest.json'));
const bg = read('src/background.js'), set = read('src/settings.js');

// ---- manifest 全字段（原版 manifest.json 逐字段）----
ok(man.manifest_version === 3 && man.default_locale === 'zh_CN', 'mv3/default_locale zh_CN（品牌差异）');
ok(!('update_url' in man) && !('optional_permissions' in man),
  '无 update_url/optional_permissions（商店更新与 nativeMessaging 不恢复，既定）');
ok(man.minimum_chrome_version === '112' && man.minimum_edge_version === '112', 'minimum chrome/edge 112（自有下限）');
for (const h of ['https://api.openai.com/*', 'https://api.deepseek.com/*', 'https://openrouter.ai/*',
  'https://api.moonshot.ai/*', 'https://api.moonshot.cn/*', 'https://dashscope.aliyuncs.com/*',
  'https://api.siliconflow.cn/*', 'http://localhost/*', 'http://127.0.0.1/*'])
  ok(man.optional_host_permissions.includes(h), 'optional_host 含原版 ' + h);
const war = man.web_accessible_resources[0].resources;
for (const r of ['icons/icon32.png', 'icons/icon48.png'])
  ok(!war.includes(r) && fs.existsSync(path.join(ROOT, r)), 'web_accessible 不含仅作 manifest 图标的 ' + r + '（第十八轮 B 最小化，偏离原版三图标 WAR）');
ok(war.includes('icons/icon128.png') && fs.existsSync(path.join(ROOT, 'icons/icon128.png')), 'web_accessible 含 icons/icon128.png（海报/二维码 getURL 引用）');
ok(man.content_scripts[0].world === 'MAIN' && man.content_scripts[0].run_at === 'document_start',
  '首组 MAIN/document_start（原版 content_scripts[0]）');
ok(man.content_scripts.every(cs => cs.all_frames === false), 'all_frames=false（原版缺省 false，显式等价）');
ok(!JSON.stringify(man).includes('xguru.org'), 'manifest 无原版域名残留');

// ---- background alarms/消息（原版 background.js + update-check/background.js）----
const uc = read('src/update-check-background.js');
ok(uc.includes("const ALARM = 'xam-version-check'") && uc.includes('periodInMinutes: 360') &&
   uc.includes('2 + Math.floor(Math.random() * 4)') && uc.includes('TIMEOUT_MS = 3500'),
  'alarm 名/周期360/首延2-5/超时3500（原版 update-check install/TIMEOUT_MS）');
ok(uc.includes('onStartup') && uc.includes('onInstalled') && uc.includes('onAlarm'),
  'alarm wake 三入口 onAlarm/onStartup/onInstalled（原版 install）');
for (const t of ['xam_open_tab', 'xam_open_options', 'xam_close_self', 'xam_close_tab'])
  ok(new RegExp("msg\\.type === '" + t + "'[^\\n]*sender\\.frameId === 0").test(bg),
    t + ' sender.frameId===0 校验（原版 openPublishedPost/grok-cancel）');
ok(bg.includes('sender.tab.windowId'), 'xam_open_tab 带 sender windowId（原版 openPublishedPost）');
ok(bg.includes("sender.id === chrome.runtime.id && sender.frameId === 0 && isXDomainUrl(sender.url) && sender.tab"),
  'xam_close_self sender.id+X域名校验（第八轮 E 区补 isXDomainUrl）');

// ---- 设置默认值/归一化（原版 core/store.js）----
for (const [s, n] of [
  ['followerRange: 30', 'followerRange=30'], ['lang: \'auto\'', 'lang=auto'],
  ['timezone: \'auto\'', 'timezone=auto'], ['feedViewsCount: true', 'feedViewsCount=true'],
  ['showHeat: true', 'feedVelocityBadge→showHeat=true'],
  ['workbenchHotFilter: \'match\'', 'radarFilter=match'],
  ['aiSpriteFront: true', 'copilotAutoPeek=true'], ['aiSpritePeekFreq: \'normal\'', 'copilotPeekFreq=normal'],
  ['aiSpriteTweetEntry: true', 'copilotFeedBtn=true'], ['replyReviewAuto: true', 'replyGuardAutoPeek=true'],
  ['replyReviewDefaultsVersion: 2', 'replyGuardDefaultsVersion=2'],
  ['replyReviewWindowHours: 12', 'replyGuardWindowHours=12'],
  ['replyReviewBatchLimit: 10', 'replyGuardBatchLimit=10'],
  ['replyReviewFreq: \'normal\'', 'replyGuardPeekFreq=normal'],
  ['replyReviewVoiceHandle: \'\'', 'replyGuardVoiceHandle=空'],
  ['earnSyncIntervalMin: 3', 'syncIntervalMin=3'], ['wbDisplayMode: \'dock\'', 'embedSidebar→dock'],
]) ok(set.includes(s), 'settings 默认 ' + n);
ok(set.includes("s.timezone = (typeof s.timezone === 'string' ? s.timezone : '').trim()"),
  'timezone 先 trim（原版 sanitizeTimezone）');
ok(set.includes("(typeof s.replyReviewVoiceHandle === 'string' ? s.replyReviewVoiceHandle : '').trim().replace(/^@+/, '')") &&
   !set.includes('replyReviewVoiceHandle = String(s.replyReviewVoiceHandle || \'\').replace(/^@+/, \'\').trim().toLowerCase().slice(0, 15)'),
  'voiceHandle 超15位整串作废不截断（原版 sanitizeVoiceHandle）');
// normSettings 实跑：timezone 带空格、voiceHandle 超长
const sctx = { window: {}, console };
vm.createContext(sctx);
vm.runInContext(set, sctx);
const norm = sctx.window.XAM.settings.normSettings;
ok(norm({ timezone: ' America/New_York ', tzV: 2 }).timezone === 'America/New_York', 'norm timezone trim 后保留');
ok(norm({ timezone: '   ' }).timezone === 'auto', 'norm timezone 空白归 auto');
ok(norm({ replyReviewVoiceHandle: ' @Valid_Handle ' }).replyReviewVoiceHandle === 'valid_handle', 'norm voiceHandle trim/@/小写');
ok(norm({ replyReviewVoiceHandle: 'abcdefghijklmnop' }).replyReviewVoiceHandle === '', 'norm voiceHandle 16位作废');
ok(norm({ replyReviewVoiceHandle: 'bad-handle' }).replyReviewVoiceHandle === '', 'norm voiceHandle 非法字符作废');

// ---- JA 同键异译（原版无 ja；基准=中文键/EN/_locales/ja 品牌名）----
const core = require('./helpers/i18n.js').virtualSource();
const pure = core.slice(core.indexOf('/* PURE:BEGIN */'), core.indexOf('/* PURE:END */'));
const ctx = {}; vm.createContext(ctx);
vm.runInContext(pure + ';this.EN=EN;this.JA=JA;', ctx);
const { EN, JA } = ctx;
ok(Object.keys(EN).length === Object.keys(JA).length, 'en/ja 词条数一致');
ok(JA['X助手'] === 'Xアシスタント' && JA['X助手 · v'] === 'Xアシスタント · v' &&
   JA['X助手 · 设置'] === 'Xアシスタント · 設定', 'JA 品牌名=Xアシスタント（_locales/ja appName）');
ok(!Object.values(JA).some(v => v.includes('X助手')), 'JA 无未译品牌名 X助手');
ok(JA['低频'] === '低頻度', 'JA 低频=低頻度（非简体残留）');
ok(!Object.values(JA).some(v => /选题|低频|青V|巡査|曝光|露出|本体にのみ|配布ステッカー/.test(v)),
  'JA 无简体/误译残留（选题/低频/青V/巡査/曝光/露出/本体/配布）');
ok(JA['蓝V曝光 ÷ 同期总曝光 × 100%'] === '認証表示回数 ÷ 同期総表示回数 × 100%',
  'JA 曝光统一表示回数（与既有 表示回数 译法一致）');
ok(JA['蓝V洞察'] === '認証インサイト', 'JA 蓝V洞察=認証インサイト');
const pricing = Object.keys(JA).find(k => k.startsWith('定价：月付'));
ok(pricing && !JA[pricing].includes('署名除去'), 'JA 定价无中文/EN 没有的额外功能项');

console.log(pass + ' pass, ' + fail + ' fail');
if (fail) process.exit(1);
