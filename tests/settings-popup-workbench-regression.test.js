/* 上游 0.1.29 round8：完整性收官锁定（清册修复 + 变异盲区补断言） */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const ROOT = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
let pass = 0, fail = 0;
const check = (name, fn) => { try { fn(); pass++; console.log('✓ ' + name); } catch (e) { fail++; console.log('✗ ' + name + ': ' + e.message); } };

check('sync-load-directory 同步 _locales 且引用收集单一实现含 default_locale/WAR（S5-08）', () => {
  const s = read('tools/sync-load-directory.js');
  assert.ok(s.includes("copyTree(path.join(ROOT, '_locales')"), 'copyTree _locales');
  assert.ok(s.includes("require('./release-sync')") && s.includes('collectManifestRefs'),
    'sync-load-directory 须复用 release-sync.collectManifestRefs（单一实现）');
  const { collectManifestRefs } = require(path.join(ROOT, 'tools', 'release-sync.js'));
  const refs = collectManifestRefs(JSON.parse(read('manifest.json')));
  assert.ok(refs.includes('_locales/zh_CN/messages.json'), 'refs 含 default_locale');
  assert.ok(read('tools/release-sync.js').includes('web_accessible_resources'), 'refs 含 WAR');
  assert.ok(s.includes("listFiles(path.join(ROOT, '_locales'), '_locales')"), 'SHA 校验含 _locales');
});

check('badgeStyle 死键已删，popup 默认值改读 settings.DEFAULTS', () => {
  assert.ok(!read('src/settings.js').includes('badgeStyle'), 'settings 无 badgeStyle');
  const p = read('src/popup.js');
  assert.ok(p.includes('XAM.settings.DEFAULTS.rateFilter'), 'RF_DEFAULTS 读 DEFAULTS');
  assert.ok(!p.includes('shortRate: 1000'), 'popup 无硬编码 RF 默认值');
});

check('精选技能封面为自绘 SVG（无内嵌商店版图片）', () => {
  const w = read('src/workbench.js');
  assert.ok(!w.includes('SKILL_COVER_URI'), '旧图片 data URI 已切除');
  assert.ok(!/data:image\/(jpeg|png|webp);base64/.test(w), 'workbench 无内嵌位图');
  assert.ok(w.includes('SKILL_COVER_SVG') && w.includes('xwb-skill-cover-art'), '自绘封面 SVG 在场');
  assert.ok(w.includes("SKILL_COVER_SVG + '<b>'"), '封面与免费徽标同渲染');
  assert.ok(read('src/workbench.css').includes('.xwb-skill-cover .xwb-skill-cover-art{position:absolute;inset:0;width:100%;height:100%;display:block}'), 'cover art CSS 铺满');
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

/* ---- 变异盲区 M6：作者卡 TTL 常量锚定 ---- */

check('make_icons_from_photo 生成 32 档', () => {
  assert.ok(read('tools/make-icons-from-photo.py').includes('SIZES = (16, 32, 48, 128)'));
});

console.log('\nround8: ' + pass + ' 通过, ' + fail + ' 失败');
if (fail) process.exit(1);
