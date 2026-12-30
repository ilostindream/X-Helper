/* 第十七批改名轨回归（2026-12-29 Stone 定）：形象改名「小推」，
 * 英文/日文界面称呼「XBot」。用户可见文案与文档无旧称呼残留；
 * 内部标识符/CSS 类名/文件名/存储键不动；ZH_BRAND 旧品牌防御
 * 映射的输入键（蓝V小精灵…）保留，非用户可见输出。 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
let pass = 0, fail = 0;
const ok = (name, fn) => { try { fn(); pass++; console.log('  ✓ ' + name); } catch (e) { fail++; console.log('  ✗ ' + name + ' — ' + e.message); } };
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
function walk(dir, exts, out) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, exts, out);
    else if (exts.includes(path.extname(e.name))) out.push(p);
  }
  return out;
}

ok('zh 用户文案与文档无「小精灵」残留（ZH_BRAND 输入键除外）', () => {
  const files = walk(path.join(ROOT, 'src'), ['.js', '.html', '.css', '.svg'], [])
    .concat(walk(path.join(ROOT, '_locales'), ['.json'], []))
    .concat([path.join(ROOT, 'README.md'), path.join(ROOT, 'LISTING.md')]);
  const hits = [];
  for (const f of files) {
    fs.readFileSync(f, 'utf8').split('\n').forEach((l, i) => {
      if (!l.includes('小精灵')) return;
      if (l.includes('ZH_BRAND = {') || l.includes('蓝V大神/蓝V小精灵此前')) return;
      hits.push(path.relative(ROOT, f) + ':' + (i + 1));
    });
  }
  assert.deepStrictEqual(hits, [], '残留: ' + hits.join(', '));
});

ok('i18n en/ja 值无 sprite/spirit/mascot/精霊/スプライト/妖精/マスコット 角色称呼', () => {
  for (const f of ['src/i18n-en.json', 'src/i18n-ja.json']) {
    const d = JSON.parse(read(f));
    const bad = Object.entries(d).filter(([, v]) =>
      /spirit|sprite|mascot|精霊|スプライト|妖精|マスコット/i.test(String(v)));
    assert.deepStrictEqual(bad, [], f + ' 残留: ' + JSON.stringify(bad));
  }
});

ok('i18n 键随 zh 改名且 en/ja 键集一致（精灵形象并入小推形象）', () => {
  const en = JSON.parse(read('src/i18n-en.json'));
  const ja = JSON.parse(read('src/i18n-ja.json'));
  assert.deepStrictEqual(Object.keys(en).sort(), Object.keys(ja).sort(), 'en/ja 键集一致');
  assert.strictEqual(en['小推形象'], 'XBot look');
  assert.strictEqual(ja['小推形象'], 'XBotの姿');
  assert.ok(!('精灵形象' in en) && !('小精灵形象' in en), '旧键已合并删除');
  assert.strictEqual(en['小推设置'], 'XBot');
  assert.strictEqual(ja['小推设置'], 'XBot');
  assert.strictEqual(en['用蓝V小精灵帮我评价'], 'Reply with X Helper Copilot', '旧品牌输入键保留');
});

ok('设置类与气泡口吻：小推形象/小推设置/小推提醒你/小推抓到', () => {
  const wb = read('src/workbench.js');
  assert.ok(wb.includes("L3('小推形象', 'XBot look', 'XBotの姿')"), '工作台小推形象三语');
  assert.ok(wb.includes("'小推设置'"), '小推设置页签');
  assert.ok(wb.includes("'小推抓到起势热帖'"), '热点探头拟人主语');
  const rr = read('src/reply-review.js');
  assert.ok(rr.includes("t('小推提醒你有 ')"), '巡检探头拟人主语');
  const en = JSON.parse(read('src/i18n-en.json'));
  const ja = JSON.parse(read('src/i18n-ja.json'));
  assert.strictEqual(en['小推提醒你有 '], 'XBot found ');
  assert.strictEqual(ja['小推提醒你有 '], 'XBotが未返信コメント ');
  assert.strictEqual(en['小推抓到起势热帖'], 'XBot spotted a rising post');
});

ok('自定义 SVG 说明指代形象为小推/XBot（三语两处）', () => {
  for (const f of ['src/workbench.js', 'src/ai-sprite.js']) {
    const s = read(f);
    assert.ok(s.includes('给小推换上自定义 SVG'), f + ' zh');
    assert.ok(s.includes('Give XBot a custom SVG'), f + ' en');
    assert.ok(s.includes('XBotにカスタム SVG を設定'), f + ' ja');
  }
});

ok('内部标识不动：aiSpriteSkin 存储键与文件名保留', () => {
  assert.ok(read('src/settings.js').includes("aiSpriteSkin: 'robot-v2'"), '存储键不变');
  assert.ok(fs.existsSync(path.join(ROOT, 'src/ai-sprite-core.js')), '文件名不变');
});

console.log(`rename-xiaotui-xbot: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
