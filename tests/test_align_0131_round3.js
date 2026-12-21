'use strict';
/* 0.1.31 round3 安全审计锁定（2026-12-21）：
 * A xbti posts 数值强制化/href 转义/合成事件守卫/产品帽；
 * B creator-page 分页级联收敛/share-trial 本地状态归一/时区标签校验；
 * C crafted 备份服务端状态键不旅行/导出剥会员字段/畸形数据守卫/模糊回归。 */
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const ROOT = path.join(__dirname, '..');
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');

/* A 区源码锁 */
const posts = read('src/store/xbti/posts.js');
ok(posts.includes("engagement:raw.engagement==null?null:num(raw.engagement)"), 'performance engagement 数值强制化');
ok(posts.includes('href="${esc(url(p))}"'), '帖子行 href 转义');
ok(posts.includes('Array.isArray(data.posts)'), 'feed 畸形守卫');
ok(posts.includes('isValidTimezone?.(data.timeZone)'), 'feed 时区校验');
const index = read('src/store/xbti/index.js');
ok((index.match(/isTrusted===false/g) || []).length >= 4, '合成事件四监听守卫');
ok(index.includes('name.length>60||url.length>450'), '产品编辑长度硬帽');
ok(index.includes('s.items.length>=6'), '产品数量硬帽');
const view = read('src/store/xbti/view.js');
ok(view.includes('Array.isArray(p.roles)?p.roles:[]'), 'roles 畸形兜底');
ok(view.includes('p.logo.length<=60000'), 'logo 长度帽');
ok(view.includes('data:image\\/(?:png|jpeg|webp);base64,'), '自选图标 scheme 白名单');
ok(read('src/store/xbti/hover.js').includes('.catch(()=>content.remove())'), 'hover 畸形数据不留骨架');

/* B 区源码锁 */
const inject = read('src/inject.js');
ok(inject.includes('skipProfile'), '分页续页跳过资料阶段');
ok(inject.includes('attempt < (paging ? 2 : 4)'), '分页 qid 级联收敛');
ok(read('src/workbench.js').includes('B.normalizeTrial(r.xam_pro_trial_v1)'), 'trial 本地状态读入归一');
ok(read('src/workbench.js').includes("slice(0, 2500); xbtiPrefsHandle"), '写作偏好 2500 帽');
ok(read('src/exposure-core.js').includes('T.isValidTimezone(zone)'), '快照时区标签校验');
ok(!read('src/store-adapter.js').includes("tzSetting !== 'auto' ? tzSetting"), '时区回退不透传 crafted 串');
ok(read('src/store-adapter.js').includes('depth > 64'), 'walk 深度上限');

/* C 区：服务端状态键不随备份旅行（settings/sw-core 双跑） */
for (const f of ['src/settings.js', 'src/sw-core.js']) {
  const src = read(f);
  ok(src.includes('SERVER_STATE_KEYS'), f + ' 服务端状态键表');
}
const sw = require(path.join(ROOT, 'src/sw-core.js'));
const hist = sw.storageKeys.exportHistoryKeys();
for (const k of ['xam_pro_sync_v1', 'xam_pro_quota_v1', 'xam_pro_trial_v1', 'xam_grok_quota_v1'])
  ok(!hist.includes(k), '导出历史不含 ' + k);
ok(sw.storageKeys.ACCOUNT_SCOPED_KEYS.includes('xam_pro_trial_v1'), '换仓隔离仍含 trial 键');

/* C 区：options 纯函数切片 crafted 实证 */
const opt = read('src/options.js');
const slice = opt.slice(opt.indexOf('/* EXPORT-PURE-START'), opt.indexOf('/* EXPORT-PURE-END */'));
const ctx = { console, globalThis: {}, t: (s) => s };
ctx.globalThis = ctx;
vm.createContext(ctx);
vm.runInContext(slice + '\n;globalThis.__x={parseImport,buildExportPayload};', ctx);
const crafted = JSON.stringify({ _export: 'xam', _ver: 2,
  settings: { timezone: 'Pacific/Kiritimati', proEmail: 'a@b.c' },
  extra: { xam_pro_trial_v1: { status: 'approved', exp: 9999999999999 },
    xam_pro_quota_v1: { remaining: 999999 },
    xam_acct_vault_v1: { someuser: { xam_pro_trial_v1: { status: 'approved' }, xam_rel_v1: {} } } } });
const parsed = ctx.__x.parseImport(crafted);
ok(!('xam_pro_trial_v1' in parsed.extra), 'crafted 假试用不导入');
ok(!('xam_pro_quota_v1' in parsed.extra), 'crafted 假额度不导入');
ok(!('xam_pro_trial_v1' in (parsed.extra.xam_acct_vault_v1.someuser || {})), '保险库内假试用不导入');
const exp = ctx.__x.buildExportPayload(
  { xam_settings_v1: { proEmail: 'me@example.com', proActive: true, lang: 'zh' },
    xam_pro_trial_v1: { status: 'approved' } },
  { includeHistory: true });
ok(!('proEmail' in exp.settings) && !('proActive' in exp.settings), '导出剥会员身份字段');
ok(!('xam_pro_trial_v1' in exp.extra), '导出不带试用状态');
ok(opt.includes("t('备份时区：')") && opt.includes("t('备份 AI 引擎：')"), '确认框披露时区/引擎');
ok(opt.includes('历史数据整键覆盖'), '确认框整键覆盖语义如实');

/* 时区工具超范围不抛 */
const tz = require(path.join(ROOT, 'src/earnings-tz.js'));
const T = tz.Timezone || tz;
ok(T.partsInTz(1e20, 'Asia/Shanghai').ymd.length === 10, 'partsInTz 超范围回退');
ok(T.addCalendarDays('2026-01-01', NaN) === '', 'addCalendarDays NaN 守卫');
ok(T.addCalendarDays('2026-01-01', 1e12) === '', 'addCalendarDays 超范围守卫');

/* ai-brain normalizeTrial 封顶 */
const brainSrc = read('src/ai-brain-core.js');
ok(brainSrc.includes('Math.min(365,'), 'trial days 封顶');
ok(brainSrc.includes("String(r.note || '').slice(0, 2048)"), 'trial note 封顶');

/* i18n 新键三语齐 */
const en = JSON.parse(read('src/i18n-en.json')), ja = JSON.parse(read('src/i18n-ja.json'));
for (const k of ['备份时区：', '备份 AI 引擎：', '合并导入：备注合并保留，历史数据整键覆盖现有同名数据。'])
  ok(k in en && k in ja, 'i18n 新键齐：' + k);
ok(Object.keys(en).length === Object.keys(ja).length, 'en/ja 键数相等');

console.log('test_align_0131_round3: ' + n + ' assertions passed');
