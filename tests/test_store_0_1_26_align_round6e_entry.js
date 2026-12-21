'use strict';
/* 第六轮 E 区：manifest/background/settings/popup/options/i18n 扫遗漏。
 * 对照原版 ~/workspace/xguru-store/0.1.26_0（manifest.json、src/background.js、
 * src/core/store.js DEFAULT_SETTINGS、src/content/view.js renderSettings L()、
 * _locales/{en,zh_CN}/messages.json）。媒体备份不恢复；CSS/studio/曝光不在本区。 */
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.join(__dirname, '..');
const read = p => fs.readFileSync(path.join(ROOT, p), 'utf8');
let pass = 0, fail = 0;
const ok = (c, n) => { if (c) pass++; else { fail++; console.log('FAIL: ' + n); } };
const man = JSON.parse(read('manifest.json'));
const bg = read('src/background.js'), set = read('src/settings.js');
const popupJs = read('src/popup.js'), optJs = read('src/options.js');
const popupHtml = read('src/popup.html'), optHtml = read('src/options.html');

// ---- manifest 清单字段/权限（原版 manifest.json）----
ok(man.manifest_version === 3, 'manifest_version 3');
ok(JSON.stringify(man.permissions) === JSON.stringify(['storage', 'unlimitedStorage', 'alarms']),
  'permissions=storage+unlimitedStorage(自有)+alarms（原版 storage+alarms）');
ok(!('optional_permissions' in man) && !JSON.stringify(man).includes('nativeMessaging'),
  '不恢复原版 optional nativeMessaging（本地 AI 通道未做，既定）');
ok(!('externally_connectable' in man), '无 externally_connectable（与原版一致）');
ok(man.action.default_icon['16'] === 'icons/icon16.png' && man.action.default_icon['32'] === 'icons/icon32.png',
  'action.default_icon 16/32（原版 manifest action.default_icon）');
ok(man.icons['32'] === 'icons/icon32.png' && fs.existsSync(path.join(ROOT, 'icons/icon32.png')),
  'icons 含 32 且文件存在（原版 icons 16/32/48/128）');
ok(man.optional_host_permissions.includes('https://openrouter.ai/*'),
  'optional 含 openrouter.ai（原版 manifest optional_host_permissions；此前仅靠 https://*/* 候选池）');
ok(!man.host_permissions.some(h => /x\.com|twitter\.com/.test(h)),
  'host 不含 x.com（既定最小权限，与原版差异已锁，见 test_v1_9_72）');
ok(man.action.default_popup === 'src/popup.html' && man.options_page === 'src/options.html',
  'popup/options 页（原版无此二页，属自有入口）');
for (const cs of man.content_scripts) for (const f of (cs.js || []).concat(cs.css || []))
  ok(fs.existsSync(path.join(ROOT, f)), 'content_scripts 引用存在 ' + f);
for (const w of man.web_accessible_resources) for (const f of w.resources)
  ok((f.includes('*') ? fs.readdirSync(path.join(ROOT, path.dirname(f))).length > 0 : fs.existsSync(path.join(ROOT, f))), 'web_accessible 引用存在 ' + f);

// ---- background：alarms/消息（原版 src/background.js + store/update-check/background.js）----
const uc = read('src/update-check-background.js');
ok(uc.includes('periodInMinutes: 360') && uc.includes('2 + Math.floor(Math.random() * 4)'),
  '版本检查 alarm 周期 360min/首延 2-5min（原版 update-check/background.js install）');
ok((bg.match(/alarms\./g) || []).length === 0, 'background 本体无第二套 alarm（与原版一致）');
for (const t of ['xam:update-reload', 'xam_open_tab', 'xam_ai', 'xam_grok_cancel'])
  ok(bg.includes("'" + t + "'"), 'background 消息处理 ' + t + '（对应原版 update-reload/open-published-post/byok/grok-cancel）');
ok(bg.includes('sender.frameId !== 0') && bg.includes('isXDomainUrl(sender.url)'),
  'update-reload sender 校验（原版 handleUpdateReload）');
ok(!/msg\.type === 'xguru:/.test(bg) && !bg.includes('mediaBackup') && !/备份.*媒体|媒体.*备份/.test(bg.replace(/不恢复|已摘除/g, '')),
  '无原版消息名前缀残留、媒体备份不恢复');

// ---- settings 默认值映射（原版 core/store.js DEFAULT_SETTINGS）----
const defs = [
  ['followerRange: 30', 'followerRange=30'], ['lang: \'auto\'', 'lang=auto'],
  ['timezone: \'auto\'', 'timezone=auto'], ['feedViewsCount: true', 'feedViewsCount=true'],
  ['showHeat: true', 'feedVelocityBadge→showHeat=true'],
  ['workbenchHotFilter: \'match\'', 'radarFilter→workbenchHotFilter=match'],
  ['aiSpriteFront: true', 'copilotAutoPeek→aiSpriteFront=true'],
  ['aiSpritePeekFreq: \'normal\'', 'copilotPeekFreq→aiSpritePeekFreq=normal'],
  ['aiSpriteTweetEntry: true', 'copilotFeedBtn→aiSpriteTweetEntry=true'],
  ['replyReviewAuto: true', 'replyGuardAutoPeek→replyReviewAuto=true'],
  ['replyReviewDefaultsVersion: 2', 'replyGuardDefaultsVersion=2'],
  ['replyReviewWindowHours: 12', 'replyGuardWindowHours=12'],
  ['replyReviewBatchLimit: 10', 'replyGuardBatchLimit=10'],
  ['replyReviewFreq: \'normal\'', 'replyGuardPeekFreq→replyReviewFreq=normal'],
  ['earnSyncIntervalMin: 3', 'syncIntervalMin→earnSyncIntervalMin=3'],
  ['wbDisplayMode: \'dock\'', 'embedSidebar=true→wbDisplayMode=dock'],
];
for (const [s, n] of defs) ok(set.includes(s), 'settings 默认 ' + n);
ok(set.includes("s.aiSpritePeekFreq = s.aiSpritePeekFreq === 'low' ? 'low' : 'normal'"),
  'copilotPeekFreq 归一化仅 low|normal（原版 sanitizeSettings）');
ok(set.includes("s.workbenchHotFilter = s.workbenchHotFilter === 'fast' ? 'fast' : 'match'"),
  'radarFilter 归一化仅 fast|match（原版 sanitizeSettings）');

// ---- popup/options：语言 auto 档（原版 view.js renderSettings auto/zh/en）----
for (const [html, js, name] of [[popupHtml, popupJs, 'popup'], [optHtml, optJs, 'options']]) {
  ok(html.includes('data-lang="auto">跟随浏览器'), name + ' 语言切换含跟随浏览器档');
  ok(js.includes("['auto', 'zh', 'en', 'ja'].indexOf(lang)"), name + ' paintLang 高亮原始档（含 auto）');
}
ok(optJs.includes("'https://openrouter.ai'") && optJs.includes('9 家'),
  'options AI_FIXED_ORIGINS 含 openrouter 且计数 9 家（与 manifest 同步）');

// ---- i18n 三语文案键 ----
const core = require('./helpers/i18n.js').virtualSource();
const pure = core.slice(core.indexOf('/* PURE:BEGIN */'), core.indexOf('/* PURE:END */'));
const ctx = {}; vm.createContext(ctx);
vm.runInContext(pure + ';this.EN=EN;this.JA=JA;', ctx);
ok(Object.keys(ctx.EN).length === Object.keys(ctx.JA).length, 'en/ja 词条数一致');
ok(ctx.EN['跟随浏览器'] === 'Auto', '跟随浏览器 en=Auto（原版 view.js L）');
ok(ctx.EN['推文浏览量'] === 'Tweet view count', '推文浏览量 en（原版 renderSettings）');
ok(ctx.EN['新版 X 未显示浏览量时，在底部操作栏用数据小精灵补全阅读量'] ===
   'Show Data Spirit view count in the action bar when X hides views', '浏览量说明 en（原版 renderSettings）');
ok(ctx.EN['评论巡检'] === 'Reply Patrol', '评论巡检 en（原版 L）');
ok(ctx.EN['保存失败，请重试'] === 'Couldn’t save. Try again.', '保存失败 en（原版 L）');
for (const loc of ['zh_CN', 'en', 'ja']) {
  const m = JSON.parse(read('_locales/' + loc + '/messages.json'));
  ok(['appName', 'appShortName', 'appDesc', 'actionTitle'].every(k => m[k] && m[k].message),
    loc + ' 四键齐全（原版 extName/extShortName/extDescription/actionTitle 对应）');
  ok(m.appDesc.message.length <= 132, loc + ' appDesc ≤132 字（商店描述上限）');
}
ok(JSON.parse(read('_locales/en/messages.json')).appDesc.message.includes('some sync on by default'),
  'en appDesc 含本地存储说明（与 zh 版对等）');

console.log(pass + ' pass, ' + fail + ' fail');
if (fail) process.exit(1);
