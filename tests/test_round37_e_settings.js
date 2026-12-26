// 第三十七轮 E 区：设置/i18n/文档深度对比
// 出处：咱们实际行为口径推广——strictNum（第三十一轮）/默认关只认 true
// （第二十九轮）/timeoutMs 有限守卫（第三十四/三十六轮）推广到运行时入口
// （scanTask/accountGate/claim/everyVisible/proFetch）、AI 重试纯函数、
// 对标样本计数、options 配额/往来/静默/巡检统计显示、license 门禁参数、
// monetization 层级表冻结、grok JWT exp 类型。
// 禁区：Grok 生图待 Stone 拍板未移植、媒体备份/post-markdown 不做、
// bio/low 下拉定案不加（十六轮）、版权与 AGPL 口径待 Stone 定不擅改。
const fs = require('fs'); const path = require('path'); const vm = require('vm');
const root = path.join(__dirname, '..');
const read = p => fs.readFileSync(path.join(root, p), 'utf8');
let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : (fail++, console.log('FAIL', m)); };

// ---- background AI 重试纯函数：布尔/数组/空白不冒充秒数，NaN 不进延迟 ----
const bg = read('src/background.js');
const pure = bg.slice(bg.indexOf('/* gapfill11-pure:start'), bg.indexOf('/* gapfill11-pure:end'));
const api = new Function(pure + '\nreturn { parseRetryAfterMs, aiRetryDelayMs };')();
ok(api.parseRetryAfterMs(true) === 0 && api.parseRetryAfterMs([5]) === 0 &&
   api.parseRetryAfterMs('   ') === 0 && api.parseRetryAfterMs('') === 0,
  'Retry-After true/[5]/空白不冒充秒数');
ok(api.parseRetryAfterMs('2') === 2000 && api.parseRetryAfterMs(2) === 2000 &&
   api.parseRetryAfterMs(999) === 15000, 'Retry-After 数字/数字串兼容且封顶');
const future = new Date(Date.now() + 5000).toUTCString();
ok(api.parseRetryAfterMs(future, 'x') > 0 && api.parseRetryAfterMs(future, NaN) > 0,
  'Retry-After 日期串 + 脏 nowMs 不产生 NaN 延迟');
ok(api.aiRetryDelayMs('1', 0) === 1200 && api.aiRetryDelayMs(NaN, true) === 1200 &&
   api.aiRetryDelayMs(0, [8000]) === 1200 && api.aiRetryDelayMs(1, '8000') === 8000 &&
   api.aiRetryDelayMs(9, 99999) === 15000, 'aiRetryDelay attempt/retryAfter 同 strict');
ok(bg.includes('AI_RETRY_STATUS.indexOf(strictNumBg(s))'), 'isRetryableStatus 同 strict');
ok(bg.includes('typeof o.timeoutMs === \'number\' && Number.isFinite(o.timeoutMs)'),
  'proFetch timeoutMs 有限守卫（同 update-check）');
ok(bg.includes('const fetchedAt = strictNumBg(prev && prev.fetchedAt)'),
  'xrGet fetchedAt 同 strict，[now] 不冒充新鲜缓存');
ok(bg.includes('const cnt = (v) => { const n = strictNumBg(v);'),
  'voiceSystemBlock 样本计数/ts 同 strict');

// ---- settings 运行时入口：delay/timeout/ttl/间隔只认有限正数 ----
const set = read('src/settings.js');
ok(set.includes('Number.isFinite(rawStored._rev)'), 'baseRev 与 norm _rev 同只认数字');
ok(set.includes("typeof delay === 'number' && isFinite(delay) && delay > 0"), 'scanTask delay 有限守卫');
ok(set.includes("typeof timeoutMs === 'number' && isFinite(timeoutMs) && timeoutMs > 0"), 'accountGate timeout 有限守卫');
ok(set.includes("typeof ttlMs==='number'&&isFinite(ttlMs)&&ttlMs>0"), 'claim ttl 只认有限正数');
ok(set.includes("typeof ms==='number'&&isFinite(ms)&&ms>=100"), 'everyVisible 间隔下限守卫');

// ---- license 门禁：pro 只认 true ----
const lic = require(path.join(root, 'src/license-core.js'));
ok(lic.ledgerLimit('false') === 10 && lic.ledgerLimit(1) === 10 && lic.ledgerLimit(true) === Infinity,
  "ledgerLimit 'false'/1 不解锁无限额度");
ok(lic.unfollowRemaining('false', 0) === 10 && lic.unfollowRemaining(1, 10) === 0 &&
   lic.unfollowRemaining(true, 99) === Infinity, "unfollowRemaining pro 只认 true");

// ---- monetization 层级表冻结 ----
const mon = require(path.join(root, 'src/monetization-config.js'));
try { mon.FEATURES[9].tier = 'free'; } catch (e) {}
try { mon.FEATURES.push({ id: 'x', name: 'x', tier: 'free' }); } catch (e) {}
ok(mon.tierOf('lens-advanced') === 'pro' && mon.FEATURES.length === 33 &&
   Object.isFrozen(mon.FEATURES) && Object.isFrozen(mon.TIERS), 'FEATURES/TIERS 冻结，tier 不可运行时改写');
ok(mon.countByTier('pro') === lic.PRO_FEATURES.length, 'Pro 项数与 license 门禁清单齐平');

// ---- grok JWT exp 只认有限数字 ----
ok(read('src/grok-client.js').includes("typeof payload.exp === 'number' && Number.isFinite(payload.exp)"),
  'grok exp 只认有限数字，true 不洗成 1970');

// ---- options 显示/配额口径 ----
const opt = read('src/options.js'), pop = read('src/popup.js');
ok(opt.includes('const strictNumOpt ='), 'options strictNumOpt 在位');
ok(opt.includes('Number.isFinite(strictNumOpt(u.followers))'), "互关行粉丝数同 mc-nums，''/true/[] 不显示 0/1");
ok(opt.includes('a.hasRep === true'), "hasRep 只认 true，'false' 不算往来次数");
ok(opt.includes('const quotaNum =') && opt.includes('quotaNum(q.accounts[quotaAcct])'),
  '取关配额只认数字/数字串，true/[10] 不吃额度');
ok((opt.match(/strictNumOpt\(state\.mutedUntil\)/g) || []).length === 2, 'mutedUntil 两处同 strict');
ok(opt.includes('statN(s.reply)'), '巡检统计分项与总计同 strict');
ok(opt.includes("$('mutualTracker').checked = s.mutualTracker === true") &&
   pop.includes("$('#qMutual').checked = s.mutualTracker === true") &&
   pop.includes('s[f.key][f.sub] === true'), '默认关开关显示只认 true（options/popup 同口径）');

// ---- i18n 三语齐平 + 静态 HTML/t() 键覆盖 ----
global.window = global; global.navigator = { language: 'zh-CN', languages: ['zh-CN'] };
delete global.XAM;
require('./helpers/i18n.js').loadGlobal();
const I = global.XAM.I18n;
const enK = Object.keys(I.EN), jaK = Object.keys(I.JA);
ok(enK.length === jaK.length && enK.every(k => k in I.JA), 'EN/JA 词典键集齐平');
for (const f of ['src/options.js', 'src/popup.js', 'src/background.js']) {
  const keys = [...read(f).matchAll(/\bt\('((?:[^'\\]|\\.)*)'\)/g)]
    .map(m => m[1].replace(/\\n/g, '\n').replace(/\\'/g, "'"));
  const miss = [...new Set(keys.filter(k => /[一-鿿]/.test(k) && !(k in I.EN)))];
  ok(miss.length === 0, f + ' t() 中文键 EN/JA 全覆盖' + (miss.length ? ' 缺:' + miss.slice(0, 3) : ''));
}

// ---- 文档/禁区锁 ----
const readme = read('README.md'), store = read('STORE.md'), privacy = read('docs/privacy.html');
for (const [name, s] of [['README', readme], ['STORE', store], ['privacy', privacy]]) {
  ok(s.includes('Grok 生图待 Stone 拍板、未移植'), name + ' Grok 生图口径保持待拍板未移植');
  ok(!/媒体备份(功能)?(已恢复|重新上线)/.test(s), name + ' 媒体备份不宣称恢复');
  ok(!/帖子转 Markdown.*(已上线|已移植)/.test(s) && (!s.includes('post-markdown') || /post-markdown[^。\n]*不跟随/.test(s)), name + ' post-markdown 只以不跟随口径出现、不宣称上线');
}
ok(readme.includes('test_round37_e_settings.js'), 'README 树含本轮测试');
const man = JSON.parse(read('manifest.json'));
ok(man.version === '1.9.283' && !JSON.stringify(man).includes('nativeMessaging'),
  'manifest 版本未擅升、无 nativeMessaging（媒体备份通道未回）');
for (const loc of ['zh_CN', 'en', 'ja']) {
  const m = JSON.parse(read('_locales/' + loc + '/messages.json'));
  ok(['appName', 'appShortName', 'appDesc', 'actionTitle'].every(k => m[k] && m[k].message),
    '_locales/' + loc + ' 四键齐全');
}

console.log('round37 E settings: ' + pass + ' pass, ' + fail + ' fail');
process.exit(fail ? 1 : 0);
