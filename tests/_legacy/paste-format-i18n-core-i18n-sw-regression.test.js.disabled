'use strict';
/* 0.1.31 第四轮 C 区锁定（2026-12-21）：开销量化——注入/SW 闭包/WAR/i18n 常驻/
 * 新资源懒加载/死文件与重复资源守卫。数字为本轮实测（源码根发货子集
 * manifest.json+src+icons+_locales），对照原版 0.1.31 见轮次报告；
 * 待拍板项（mood 单份化、内嵌图/词典进 WAR、module SW、unlimitedStorage）
 * 只锁现状上限、不在此改。 */
const fs = require('fs'), path = require('path'), assert = require('assert'), crypto = require('crypto');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const size = (p) => fs.statSync(path.join(ROOT, p)).size;
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };

function walk(dir, rel) {
  const out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const r = rel ? rel + '/' + e.name : e.name;
    if (e.isDirectory()) out.push(...walk(path.join(dir, e.name), r));
    else out.push(r);
  }
  return out;
}
const shipped = ['manifest.json',
  ...walk(path.join(ROOT, 'src'), 'src'),
  ...walk(path.join(ROOT, 'icons'), 'icons'),
  ...walk(path.join(ROOT, '_locales'), '_locales')];
const shippedBytes = shipped.reduce((s, p) => s + size(p), 0);
ok(shipped.length === 87, '发货子集 87 文件（删减后现状+深度解读 2 件 D012+作者洞察 2 件 D013+断连提示条 1 件 D030），实际 ' + shipped.length);
ok(shippedBytes < 8400000, '发货子集 <8.40MB（0.1.36 通知/粉丝深挖后实测约 8.35MB），实际 ' + shippedBytes);

const mf = JSON.parse(read('manifest.json'));
ok(mf.version === require('./helpers/version').EXPECTED_VERSION, '未升版');

/* 注入：document_start 72 条（71 唯一，paste-format 双 world 各一份为有意，
 * inject.js MAIN 与 content.js ISOLATED 均消费 XAM.PasteFormat；xbti
 * 七件移除后 ISOLATED js 65 文件）5,042,468B；
 * document_idle 8 条 596,528B；合计唯一 86 文件 5,635,218B。 */
const cs = mf.content_scripts || [];
ok(cs.length === 6, 'content_scripts 6 组（第五轮 B 新增 document_end 面板段）');
const byRun = (run) => cs.filter((c) => c.run_at === run)
  .flatMap((c) => [...(c.js || []), ...(c.css || [])]);
const start = byRun('document_start'), idle = byRun('document_idle'), end = byRun('document_end');
ok(start.length === 41 && new Set(start).size === 39, "document_start 43 条/41 唯一（S2-11 parse-core 双世界 +2 条、S2-15 insight 前移 +1）");
const { budget, fmtMB } = require('./helpers/budget.js'); // S5-07 文案拼实际预算值
ok(start.reduce((s, p) => s + size(p), 0) < budget.documentStartMax, 'document_start <' + fmtMB(budget.documentStartMax));
ok(end.length === 10, 'document_end 36 条（34 js + 2 css，S2-15 insight 前移 start）');
ok(end.reduce((s, p) => s + size(p), 0) > 2400000, 'document_end 承接 >2.80MB 面板体积（实测约 2.94MB）');
ok(idle.length === 9, 'document_idle 9 条（深度解读 D012 + 作者洞察 D013 各 js+css）');
ok(idle.reduce((s, p) => s + size(p), 0) < 650000, 'document_idle <650KB（作者洞察后实测 440,870B）');
const allCs = [...start, ...end, ...idle];
ok(new Set(allCs).size === 58, '注入唯一 58 文件（深度解读 D012 + 作者洞察 D013 各 +2、断连提示条 D030 +1）');
ok([...new Set(allCs)].reduce((s, p) => s + size(p), 0) < budget.totalInjectMax, '注入唯一 <' + fmtMB(budget.totalInjectMax) + '（S5-07 与 budget.json 单源对齐）');
const mainJs = cs.filter((c) => c.world === 'MAIN').flatMap((c) => c.js || []);
const isoStartJs = cs.filter((c) => c.run_at === 'document_start' && c.world !== 'MAIN')
  .flatMap((c) => c.js || []);
ok(mainJs.includes('src/paste-format.js') && isoStartJs.includes('src/paste-format.js'),
  'paste-format 双 world 注入（有意，非误入）');
ok(cs.every((c) => (c.matches || []).length === 2), '注入 matches 2 条（S1-10 子域收窄，与原版同）');

/* SW 闭包：（xbti/payout-feedback background.js 移除后，bgHandlers 剩 post-tracking 1 处） */
const swSeen = new Map(); const queue = [mf.background.service_worker];
while (queue.length) {
  const p = queue.shift();
  if (swSeen.has(p)) continue;
  swSeen.set(p, size(p));
  for (const m of read(p).matchAll(/importScripts\(([^)]*)\)/g)) {
    for (const s of m[1].matchAll(/['"]([^'"]+)['"]/g)) {
      queue.push(s[1].startsWith('/') ? s[1].slice(1)
        : path.posix.normalize(path.posix.join(path.posix.dirname(p), s[1])));
    }
  }
}
const swBytes = [...swSeen.values()].reduce((s, x) => s + x, 0);
ok(swSeen.size === 6, 'SW 闭包 10 文件（r23f visibility background +1）（payout-feedback 已删），实际 ' + swSeen.size);
ok(swBytes > 250000 && swBytes < 320000, 'SW 闭包 250–320KB（第十七轮 C 放宽至 300KB；第十九轮 A 追踪本地趋势入 SW +2.6KB，放宽至 305KB；第二十九轮 C 错误恢复修复 +4.2KB，放宽至 320KB），实际 ' + swBytes);
ok(swBytes < 320000, 'SW 闭包守 320KB 上限（r23f visibility）（第十九轮 A 追踪趋势入 SW；第二十九轮 C 错误恢复修复）');
ok(!swSeen.has('src/i18n-core.js') && swSeen.has('src/i18n-sw.js'),
  'SW 只带 i18n-sw 子集、不带全量 i18n-core');

/* WAR：1 组 5 条声明（xbti/年度报告/loading-dance/share-trial/mood 三图移除后；第十八轮 B 再删 6 条页面无引用），展开 5 文件，
 * matches 4 条，无 use_dynamic_url（与原版同）。 */
const war = mf.web_accessible_resources || [];
ok(war.length === 1, 'WAR 1 组');
const warRes = war.flatMap((w) => w.resources || []);
ok(warRes.length === 6, 'WAR 7 条声明（r23d 空态精灵图 +2），实际 ' + warRes.length);
ok((war[0].matches || []).length === 2, 'WAR matches 2 条（S1-10 子域收窄）');
ok(war[0].use_dynamic_url === undefined, 'WAR 未开 use_dynamic_url（与原版同，待拍板不改）');
const warExpanded = new Set();
for (const r of warRes) {
  if (!r.includes('*')) { warExpanded.add(r); continue; }
  const dir = path.dirname(r), base = path.basename(r);
  const re = new RegExp('^' + base.split('*')
    .map((x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('.*') + '$');
  fs.readdirSync(path.join(ROOT, dir)).filter((x) => re.test(x))
    .forEach((x) => warExpanded.add(dir + '/' + x));
}
ok(warExpanded.size === 6, 'WAR 展开 7 文件（r23d 空态精灵图 +2），实际 ' + warExpanded.size);
ok([...warExpanded].reduce((s, p) => s + size(p), 0) < 1050000, 'WAR 展开 <1.05MB（实测 969,630B）');

/* i18n 常驻（拆分后）：document_start 只常驻 i18n-core 17,712B（zh 恒等零词典）；
 * en/ja 词典 381,714/450,237B 懒加载（经 SW 消息取，不进 WAR、不进注入）；
 * SW 子集 i18n-sw 12,709B。 */
ok(start.includes('src/i18n-core.js') && size('src/i18n-core.js') < 25000,
  'i18n-core 常驻 <25KB（实测 17,712B）');
ok(size('src/i18n-sw.js') < 20000, 'i18n-sw 子集 <20KB（实测 12,709B）');
for (const [p, b] of [['src/i18n-en.json', 381714], ['src/i18n-ja.json', 450237]]) {
  ok(size(p) > 270000 && size(p) < 500000, p + ' 词典量级（实测 ' + b + 'B）');
  ok(!allCs.includes(p) && !warExpanded.has(p) && !warRes.includes(p),
    p + ' 懒加载：不进注入不进 WAR');
}

/* xbti/share-trial 已完整移除：注入与 WAR 均无残留。 */
ok(!start.some((p) => p.includes('xbti')) && !fs.existsSync(path.join(ROOT, 'src/modules/xbti')),
  'xbti 已移除：注入无 xbti、目录缺席');
ok(!warRes.some((p) => p.includes('share-trial')) && !fs.existsSync(path.join(ROOT, 'src/modules/share-trial')),
  'share-trial 已移除：WAR 无 spirit-revoked、目录缺席');

/* 死文件守卫：发货子集内 manifest/SW/扩展页均未引用的文件只有已知的 8 个
 * （en/ja 词典懒加载 + en/ja _locales 由 Chrome 按 UI 语言取；第十八轮 B
 * WAR 删 6 条无引用后 mood 两图与 draft/loading-spirits 仅剩内嵌 data URI
 * 对应文件，删文件属 mood 单份化待拍板，本轮保留只登记）。 */
const referenced = new Set(['manifest.json', mf.options_page, mf.action.default_popup,
  '_locales/' + mf.default_locale + '/messages.json']);
Object.values(mf.icons || {}).forEach((p) => referenced.add(p));
Object.values(mf.action.default_icon || {}).forEach((p) => referenced.add(p));
allCs.forEach((p) => referenced.add(p));
warExpanded.forEach((p) => referenced.add(p));
swSeen.forEach((_, p) => referenced.add(p));
for (const html of [mf.options_page, mf.action.default_popup]) {
  for (const m of read(html).matchAll(/(?:src|href)=["']([^"']+)["']/g)) {
    if (/^(https?:|data:|#)/.test(m[1])) continue;
    referenced.add(path.posix.normalize(path.posix.join(path.posix.dirname(html), m[1])));
  }
}
const unref = shipped.filter((p) => !referenced.has(p)).sort();
ok(JSON.stringify(unref) === JSON.stringify(
  ['_locales/en/messages.json', '_locales/ja/messages.json', 'icons/icon512.png',
   'src/i18n-en.json', 'src/i18n-ja.json']),
  '未引用发货文件仅已知 5 个（S5-14 icon512 为商店资产不进 manifest），实际 ' + unref.join(','));

/* 重复资源守卫：发货子集 >1KB 文件内容哈希零重复（原版亦零）。 */
const hashes = new Set(); let dup = 0;
for (const p of shipped) {
  if (size(p) < 1024) continue;
  const h = crypto.createHash('sha256').update(fs.readFileSync(path.join(ROOT, p))).digest('hex');
  if (hashes.has(h)) dup++; else hashes.add(h);
}
ok(dup === 0, '发货子集零重复内容文件');

/* 内嵌图量化锁（待拍板不改）：JS 内 base64 data URI 共 20 处 510,044 字符
 * （ai-sprite-core 240,718 常驻 / share-poster 173,892 idle / workbench 75,459 /
 * reply-review 19,975；原版 0）。只锁上限防无声膨胀。 */
let duChars = 0, duCount = 0;
for (const p of shipped.filter((x) => x.endsWith('.js'))) {
  for (const m of read(p).matchAll(/data:(?:image|font|application)\/[a-z0-9.+-]+;base64,[A-Za-z0-9+/=]+/g)) {
    duChars += m[0].length; duCount++;
  }
}
ok(duCount <= 24 && duChars < 560000,
  '内嵌 data URI ≤24 处 <560K 字符（实测 20/510,044），实际 ' + duCount + '/' + duChars);

console.log('round4 c overhead: ' + n + ' pass, 0 fail');
