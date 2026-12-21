/* XGuru 0.1.29 round8：完整性收官锁定（清册修复 + 变异盲区补断言） */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const ROOT = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
let pass = 0, fail = 0;
const check = (name, fn) => { try { fn(); pass++; console.log('✓ ' + name); } catch (e) { fail++; console.log('✗ ' + name + ': ' + e.message); } };

check('sync-load-dir 同步 _locales 且 manifestRefs 含 default_locale/WAR', () => {
  const s = read('tools/sync-load-dir.js');
  assert.ok(s.includes("copyTree(path.join(ROOT, '_locales')"), 'copyTree _locales');
  assert.ok(s.includes("'_locales/' + m.default_locale + '/messages.json'"), 'refs 含 default_locale');
  assert.ok(s.includes('web_accessible_resources'), 'refs 含 WAR');
  assert.ok(s.includes("listFiles(path.join(ROOT, '_locales'), '_locales')"), 'SHA 校验含 _locales');
});

check('badgeStyle 死键已删，popup 默认值改读 settings.DEFAULTS', () => {
  assert.ok(!read('src/settings.js').includes('badgeStyle'), 'settings 无 badgeStyle');
  const p = read('src/popup.js');
  assert.ok(p.includes('XAM.settings.DEFAULTS.rateFilter'), 'RF_DEFAULTS 读 DEFAULTS');
  assert.ok(!p.includes('shortRate: 1000'), 'popup 无硬编码 RF 默认值');
});

check('精选技能封面内嵌原版 jpg 且哈希一致', () => {
  const w = read('src/workbench.js');
  const m = w.match(/SKILL_COVER_URI = 'data:image\/jpeg;base64,([^']+)'/);
  assert.ok(m, 'SKILL_COVER_URI 在场');
  const buf = Buffer.from(m[1], 'base64');
  const orig = path.join(ROOT, '..', 'xguru-store', '0.1.29_0', 'src/pro/writing-pack/skill-x-article.jpg');
  if (fs.existsSync(orig)) {
    const h = (b) => crypto.createHash('sha256').update(b).digest('hex');
    assert.strictEqual(h(buf), h(fs.readFileSync(orig)), '封面字节与原版一致');
  }
  assert.ok(w.includes('<img src="\' + SKILL_COVER_URI'), '封面 img 渲染');
  assert.ok(read('src/workbench.css').includes('.xwb-skill-cover img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}'), 'cover img CSS 照原版 desk-cover');
});

/* ---- 变异盲区 M3：合成点击守卫锚定 ---- */
check('M3 精灵关键入口合成点击守卫在场（peek/quote/close/mascot）', () => {
  const s = read('src/ai-sprite-front.js');
  const anchors = [
    /peek\.addEventListener\('click', \(e\) => \{ if \(e\.isTrusted === false\) return;/,
    /quote\.addEventListener\('click', \(e\) => \{ if \(e\.isTrusted === false\) return;/,
    /\$\('xfClose'\)\.addEventListener\('click', \(e\) => \{ if \(e\.isTrusted === false\) return;/,
    /\$\('xfMascot'\)\.addEventListener\('click', \(e\) => \{ if \(e\.isTrusted === false\) return;/,
  ];
  anchors.forEach((re, i) => assert.ok(re.test(s), '入口' + i + ' 守卫 isTrusted===false'));
});

/* ---- 变异盲区 M4：isXDomainUrl 真值表 ---- */
check('M4 isXDomainUrl 真值表（evilx.com 不放行）', () => {
  const s = read('src/background.js');
  const m = s.match(/function isXDomainUrl\(rawUrl\) \{[\s\S]*?\n\}/);
  assert.ok(m, '函数在场');
  const fn = new Function(m[0] + '; return isXDomainUrl;')();
  for (const u of ['https://x.com/home', 'https://api.x.com/x', 'https://twitter.com/', 'http://mobile.twitter.com/']) assert.strictEqual(fn(u), true, u);
  for (const u of ['https://evilx.com/', 'https://x.com.evil.com/', 'https://notx.com/', 'https://eviltwitter.com/', 'ftp://x.com/', 'javascript:alert(1)', '', null, 42, 'not a url']) assert.strictEqual(fn(u), false, String(u));
});

/* ---- 变异盲区 M5：年度分档阈值 ---- */
check('M5 年度推荐模板阈值 500 边界与 detectTier 三档', () => {
  global.XAM = {};
  delete require.cache[require.resolve(path.join(ROOT, 'src/annual-report-data.js'))];
  const api = require(path.join(ROOT, 'src/annual-report-data.js'));
  assert.strictEqual(api.recommendedTemplateId({ tier: 'tierC', yearEarnings: 499, totalEarnings: 9999 }), 'futu-coffee');
  assert.strictEqual(api.recommendedTemplateId({ tier: 'tierC', yearEarnings: 500, totalEarnings: 0 }), 'futu-jackpot');
  assert.strictEqual(api.recommendedTemplateId({ tier: 'tierC', yearEarnings: 0, totalEarnings: 500 }), 'futu-jackpot');
  assert.strictEqual(api.recommendedTemplateId({ tier: 'tierB' }), 'futu-sprint');
  assert.strictEqual(api.recommendedTemplateId({ tier: 'tierA' }), 'futu-growth');
  assert.strictEqual(api.recommendedTemplateId(null), 'futu-growth');
  assert.strictEqual(api.detectTier({ isBlueVerified: true }, {}), 'tierB');
  assert.strictEqual(api.detectTier({}, {}), 'tierA');
});

/* ---- 变异盲区 M6：作者卡 TTL 常量锚定 ---- */
check('M6 作者洞察 TTL 常量 24h/30min 锚定', () => {
  const s = read('src/author-insights.js');
  assert.ok(s.includes('const ABOUT_TTL_MS = 24 * 60 * 60 * 1000;'), 'ABOUT_TTL 24h');
  assert.ok(s.includes('const AI_TTL_MS = 30 * 60 * 1000;'), 'AI_TTL 30min');
});

check('make_icons_from_photo 生成 32 档', () => {
  assert.ok(read('tools/make_icons_from_photo.py').includes('SIZES = (16, 32, 48, 128)'));
});

console.log('\nround8: ' + pass + ' 通过, ' + fail + ' 失败');
if (fail) process.exit(1);
