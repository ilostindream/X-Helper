'use strict';
/* 第十八轮 B：权限最小化复核锁定。
 * 1) WAR 只剩页面真引用的 5 条（icon32/48、mood 两图、draft/loading-spirits
 *    六条无引用已删：mood/spirits 内嵌 data URI，icon32/48 只作 manifest 图标）；
 * 2) optional 补 http://[::1]/*（校验层早已放行 ::1 回环，manifest 缺候选
 *    致保存/测试永远申请不到）；
 * 3) 榜单域名被撤销后，设置页/弹窗重开开关在手势内申请（此前报错指引
 *    「重新开启」但开关从不申请，死循环），拒绝如实提示；
 * 4) requestOriginPerm 空 pattern/API 缺失如实报未授权（此前假报已授权），
 *    pattern 拼装拒通配主机；
 * 5) options 页无 toast 定义，两处文章地址警告改走 showOptHint 不再静默丢失；
 * 6) 权限面清单锁：permissions 三项、host 三域、optional 14 项、content
 *    matches 不变（子域通配去留待 Stone 拍板，本轮不擅改）、src 无 上游域名。 */
const fs = require('fs'), path = require('path'), assert = require('assert'), vm = require('vm');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };
const mf = JSON.parse(read('manifest.json'));

/* 6) 权限面清单 */
ok(mf.version === require('./helpers/version').EXPECTED_VERSION, '未升版');
ok(JSON.stringify(mf.permissions) === JSON.stringify(['storage', 'unlimitedStorage']),
  'permissions 两项不变（unlimitedStorage 去留待拍板）');
ok(JSON.stringify(mf.host_permissions) === JSON.stringify([
  'https://raw.githubusercontent.com/*', 'https://xbangdan.com/*', 'https://xhelper.pages.dev/*']),
  'host_permissions 三域不变');
ok(mf.optional_host_permissions.length === 14, 'optional 14 项');
ok(mf.optional_host_permissions.includes('http://[::1]/*'), 'optional 含 [::1] 回环候选');
ok(mf.content_scripts.every((c) => JSON.stringify(c.matches) === JSON.stringify(
  ['https://x.com/*', 'https://twitter.com/*'])),
  'content matches 2 条（S1-10 子域通配收窄 Stone 2026-12-28）');
ok(mf.content_scripts.every((c) => c.all_frames === false), 'all_frames 全 false');

/* 1) WAR 最小化：精确 7 条且每条在 src 有真引用（r23d 空态精灵图 +2） */
const war = mf.web_accessible_resources.flatMap((g) => g.resources);
ok(JSON.stringify([...war].sort()) === JSON.stringify([
  'icons/draft-spirits.png', 'icons/icon128.png', 'icons/loading-spirits.png',
  'icons/tpl-surprise.png', 'src/assets/ai-wizard.svg',
  'src/x-rank.css']),
  'WAR 精确 6 条（删减后现状）: ' + war.join(','));
function walk(d) {
  return fs.readdirSync(d, { withFileTypes: true })
    .flatMap((e) => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]);
}
const srcText = walk(path.join(ROOT, 'src'))
  .filter((f) => /\.(js|css|html)$/.test(f))
  .map((f) => fs.readFileSync(f, 'utf8')).join('\n');
for (const r of war) ok(['icons/icon128.png', 'icons/loading-spirits.png', 'icons/draft-spirits.png'].includes(r) || srcText.includes(r), 'WAR 资源在 src 有引用 ' + r);
for (const r of ['icons/icon32.png', 'icons/icon48.png'])
  ok(!war.includes(r) && fs.existsSync(path.join(ROOT, r)), 'WAR 已删无引用 ' + r + '（文件保留）');
for (const r of ['icons/mood-flex.png', 'icons/mood-shock.png'])
  ok(!war.includes(r) && !fs.existsSync(path.join(ROOT, r)), 'WAR 无 mood 且原图已删（2026-12-26 瘦身） ' + r);
ok(!srcText.includes('上游域名'), 'src 无 上游域名 请求面');

/* 2/4) pattern 拼装纯函数切片实跑 */
const opt = read('src/options.js');
function slice(src, a, b) {
  const i = src.indexOf(a), j = src.indexOf(b, i);
  assert.ok(i >= 0 && j > i, 'slice ' + a);
  return src.slice(i, j + b.length);
}
{
  const art = slice(opt, '/* ART-PERM-PURE-START', '/* ART-PERM-PURE-END */');
  const ai = slice(opt, '/* AI-PERM-PURE-START', '/* AI-PERM-PURE-END */');
  const ctx = vm.createContext({ URL, console });
  vm.runInContext(art + '\n' + ai +
    '\n;globalThis.__api = { artPermPattern, aiPermPattern, AI_FIXED_ORIGINS };', ctx);
  const a = ctx.__api;
  ok(a.aiPermPattern('http://[::1]:11434/v1') === 'http://[::1]/*', '::1 pattern 带方括号去端口');
  ok(a.aiPermPattern('https://*.example.com/v1') === '', '通配主机不拼 AI pattern');
  ok(a.artPermPattern('https://*.example.com/a.md') === '', '通配主机不拼文章 pattern');
  ok(a.aiPermPattern('http://localhost:11434/v1') === 'http://localhost/*', 'localhost 去端口不变');
  ok(a.AI_FIXED_ORIGINS.length === 9 &&
    a.AI_FIXED_ORIGINS.every((o) => mf.optional_host_permissions.includes(o + '/*')),
    '9 家预置域名与 manifest optional 逐一对应');
}

/* 4) requestOriginPerm 行为切片实跑：空/API 缺失/拒绝/数组 */
{
  const seg = slice(opt, 'function requestOriginPerm(pattern, cb) {', '\n  }\n');
  const run = (chromeStub, pattern) => new Promise((resolve) => {
    const ctx = vm.createContext({ chrome: chromeStub, console });
    vm.runInContext(seg + '\n;globalThis.__f = requestOriginPerm;', ctx);
    ctx.__f(pattern, resolve);
  });
  (async () => {
    ok(await run({ runtime: {} }, '') === false, '空 pattern 如实报未授权');
    ok(await run({ runtime: {} }, 'https://api.deepseek.com/*') === false, 'permissions API 缺失如实报未授权');
    let got = null;
    const deny = { runtime: {}, permissions: { request: (req, cb) => { got = req; cb(false); } } };
    ok(await run(deny, ['https://raw.githubusercontent.com/*', 'https://xbangdan.com/*']) === false,
      '用户拒绝如实报未授权');
    ok(JSON.stringify(got.origins) === JSON.stringify(
      ['https://raw.githubusercontent.com/*', 'https://xbangdan.com/*']), '数组 pattern 一次申请两域名');
    const grant = { runtime: {}, permissions: { request: (req, cb) => cb(true) } };
    ok(await run(grant, 'https://api.deepseek.com/*') === true, '授予报已授权');
    const boom = { runtime: {}, permissions: { request: () => { throw new Error('bad pattern'); } } };
    ok(await run(boom, 'https://api.deepseek.com/*') === false, 'request 同步抛错报未授权');

    /* 3/5) 接线静态锁 */
    ok(opt.includes("requestOriginPerm(['https://raw.githubusercontent.com/*', 'https://xbangdan.com/*']"),
      '设置页开启榜单申请两域名');
    ok(opt.includes('未授予榜单站点访问权限，X 榜单不会更新'), '设置页拒绝如实提示');
    const pop = read('src/popup.js');
    ok(pop.includes("origins: ['https://raw.githubusercontent.com/*', 'https://xbangdan.com/*']"),
      '弹窗开启榜单申请两域名');
    ok(pop.includes('未授予榜单站点访问权限，X 榜单不会更新'), '弹窗拒绝如实提示');
    ok(!/\btoast\(/.test(opt), 'options 无未定义 toast 调用');
    ok(opt.includes("showOptHint(t('未授予该域名权限，导入时会失败"), '文章域名拒绝警告走 showOptHint');
    ok(opt.includes("showOptHint(t('文章地址须为 https"), '文章地址非法警告走 showOptHint');
    /* 文档同步 */
    ok(read('LISTING.md').includes('http://[::1]/*') && read('LISTING.md').includes('共 6 条静态资源声明'),
      'STORE 同步 [::1] 与 WAR 6 条');
    ok(read('src/options.html').includes('http://[::1]/*'), '设置页权限披露含 [::1]');
    const en = JSON.parse(read('src/i18n-en.json')), ja = JSON.parse(read('src/i18n-ja.json'));
    ok(en['未授予榜单站点访问权限，X 榜单不会更新'] && ja['未授予榜单站点访问权限，X 榜单不会更新'],
      '新文案三语齐');
    console.log('r18b-permissions: ' + n + ' passed, 0 failed');
  })().catch((e) => { console.error(e); process.exit(1); });
}
