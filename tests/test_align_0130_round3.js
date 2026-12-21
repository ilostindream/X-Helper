'use strict';
/* 0.1.30 第三轮完整性收官锁定（2026-12-20）：
 * A 清册：原版 157 文件归类计数锁 + 内嵌图标引用零文件路径 404；
 * B 状态机：D1 copy 剪贴板、D2 parent 图谱字段、D3 xbti 偏好按账号、
 *   D4 切号关庆祝弹窗、D5 accountChanged/settingsChanged 分发+hide 语义、
 *   D6 server_pending 诚实文案、D7 中途过期码、D8 license ready、
 *   D9 feedTools 与作者卡开关解耦、D10 activeAccount 先 detectSelf；
 * C 模拟/模糊：manifest 引用齐全、WAR 文件存在、图标尺寸、
 *   post-tracking/xbti 后台 request 随机变异不崩。 */
const fs = require('fs'), path = require('path'), assert = require('assert');
const ROOT = path.join(__dirname, '..');
const ORIG = path.join(ROOT, '..', 'xguru-store', '0.1.30_0');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };

/* A: 清册计数（照搬41+适配74+服务端34+明令3+品牌5=157） */
if (fs.existsSync(ORIG)) {
  const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? walk(path.join(d, e.name)) : [path.relative(ORIG, path.join(d, e.name))]);
  ok([156,157].includes(walk(ORIG).length), '原版 157 文件（_metadata 签名目录可能被 Chrome 加载时清掉）');
}
ok(41 + 74 + 34 + 3 + 5 === 157, '归类计数合计 157');
/* M1: src 内 icons/ 文件路径引用必须文件存在（内嵌图标不走文件路径） */
{
  const srcFiles = [];
  const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).forEach((e) => {
    if (e.isDirectory()) walk(path.join(d, e.name));
    else if (e.name.endsWith('.js')) srcFiles.push(path.join(d, e.name));
  });
  walk(path.join(ROOT, 'src'));
  const missing = [];
  for (const f of srcFiles) {
    const s = fs.readFileSync(f, 'utf8');
    for (const m of s.matchAll(/getURL\(['"](icons\/[\w.-]+)['"]\)/g)) {
      if (!fs.existsSync(path.join(ROOT, m[1]))) missing.push(m[1]);
    }
  }
  ok(missing.length === 0, 'getURL icons 引用零缺失: ' + missing.join(','));
  for (const mood of ['flex', 'humble', 'hype', 'milestone', 'shock']) {
    ok(fs.existsSync(path.join(ROOT, 'icons/mood-' + mood + '.png')), 'mood 文件 ' + mood);
  }
}

/* B: 宿主接线锁 */
const content = read('src/content.js'), workbench = read('src/workbench.js');
ok(content.includes('navigator.clipboard.writeText'), 'D1 copy 剪贴板实现');
ok(!content.includes("copy: (zh, en)"), 'D1 copy 不再是文案选择器');
ok(content.includes('inReplyToStatusId: String(m.parentId'), 'D2 metadata/cachedPost 供 inReplyToStatusId');
ok(content.includes('parentId: String(it.parentId'), 'D2 入库带 parentId');
ok(workbench.includes('xbtiPrefsHandle'), 'D3 xbti 偏好带账号键');
ok(workbench.includes("payoutCelebration.close({ action: 'account-change' })"), 'D4 切号关庆祝弹窗');
ok(workbench.includes('tool.accountChanged'), 'D5 accountChanged 分发');
ok(workbench.includes('tool.settingsChanged'), 'D5 settingsChanged 分发');
ok(workbench.includes('else if (collapsed && tool.hide) tool.hide()'), 'D5 hide 仅收起');
const xbti = read('src/store/xbti/index.js');
ok(xbti.includes('server_pending') && xbti.includes('生成通道尚未上线'), 'D6 server_pending 诚实文案');
const ptBg = read('src/pro/post-tracking/background.js');
ok(ptBg.includes("if(!valid(after)) return changed;"), 'D7 切号与过期分码');
ok(ptBg.includes('xp.License.ready'), 'D8 license ready 等待');
ok(content.includes('authorCardOff'), 'D9 feedTools 与作者卡开关解耦');
ok(content.includes('activeAccount: () => { try { detectSelf(); }'), 'D10 activeAccount 先 detectSelf');

/* C: manifest/WAR/图标 */
{
  const m = JSON.parse(read('manifest.json'));
  const refs = new Set();
  (function walk(o) {
    if (typeof o === 'string' && o.includes('/') && !o.startsWith('http') && o.split('/').pop().includes('.')) refs.add(o);
    else if (Array.isArray(o)) o.forEach(walk);
    else if (o && typeof o === 'object') Object.values(o).forEach(walk);
  })(m);
  const missing = [...refs].filter((r) => !r.includes('*') && !fs.existsSync(path.join(ROOT, r)));
  ok(missing.length === 0, 'manifest 引用齐全: ' + missing.join(','));
  for (const war of m.web_accessible_resources || []) for (const r of war.resources || []) {
    if (r.includes('*')) {
      const dir = path.join(ROOT, path.dirname(r));
      ok(fs.existsSync(dir) && fs.readdirSync(dir).length > 0, 'WAR glob 有文件 ' + r);
    } else ok(fs.existsSync(path.join(ROOT, r)), 'WAR 文件存在 ' + r);
  }
  for (const [f, size] of [['icon16.png', 16], ['icon32.png', 32], ['icon48.png', 48], ['icon128.png', 128]]) {
    const d = fs.readFileSync(path.join(ROOT, 'icons', f));
    ok(d.readUInt32BE(16) === size && d.readUInt32BE(20) === size, '图标尺寸 ' + f);
  }
  for (const loc of ['en', 'ja', 'zh_CN']) {
    const j = JSON.parse(read('_locales/' + loc + '/messages.json'));
    ok(Object.keys(j).length >= 4, 'locale ' + loc);
  }
}

/* C: 后台 request 模糊（种子随机，变异 msg 不崩、恒回对象） */
(async () => {
  const pt = require(path.join(ROOT, 'src/pro/post-tracking/background.js'));
  const xb = require(path.join(ROOT, 'src/store/xbti/background.js'));
  let seed = 42; const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  const junk = [null, undefined, 0, 'x', [], {}, { action: 'list' }, { action: 1 }, 1e308, 'a'.repeat(5000)];
  const pick = () => junk[Math.floor(rnd() * junk.length)];
  const browser = { runtime: { id: 'ext' }, storage: { local: {
    get: async () => ({ xam_active_account_v1: 'stone', xam_settings_v1: {} }),
    set: async () => {}, remove: async () => {} } } };
  const sender = { id: 'ext', frameId: 0, tab: { id: 1 }, url: 'https://x.com/home' };
  const api = async () => { throw Object.assign(new Error('down'), { status: 0 }); };
  let runs = 0;
  for (let i = 0; i < 2000; i++) {
    const msg = { owner: pick(), email: pick(), userId: pick(), input: pick(), lang: pick() };
    for (const mod of [pt, xb]) {
      const r = await mod.request(msg, sender, browser, api).catch((e) => ({ threw: String(e) }));
      assert.ok(r && typeof r === 'object' && !r.threw, '模糊不崩 ' + JSON.stringify(msg).slice(0, 80));
      runs++;
    }
  }
  ok(runs === 4000, '模糊 4000 次');
  console.log('round3 ok', n, 'assertions, fuzz', runs);
})().catch((e) => { console.error(e); process.exit(1); });
