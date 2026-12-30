'use strict';
/* 第七轮 C 路 i18n 守卫：动态表 t(变量) 的值必须 ⊆ en/ja 词典。
 * 背景：STYLE_LABELS/VE_SHAPE_LABELS（ai-sprite-front；风格说明 S3-04 起单源 store descZh）、
 * WRITING_SKILLS label+rule、breakdownMeta kind/stage label+ratioLabel
 * （workbench-core）经 t(变量) 动态查词典，字面量扫描查不到，曾缺键
 * 31 个在 en/ja 裸露中文。本测试直接扫这些动态表的值防复发；
 * module-adapter descZh 一并扫（L() ja 路径查词典同键，缺键回退英文）。 */
const fs = require('fs'), path = require('path'), assert = require('assert');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const EN = JSON.parse(read('src/i18n-en.json'));
const JA = JSON.parse(read('src/i18n-ja.json'));
let pass = 0, fail = 0;
function t(name, fn) {
  try { fn(); pass++; console.log('  ✓ ' + name); }
  catch (e) { fail++; console.log('  ✗ ' + name + ' → ' + (e && e.message)); }
}
function assertInDicts(values, what) {
  const uniq = [...new Set(values)];
  assert.ok(uniq.length > 0, what + ' 扫描为空');
  const missEn = uniq.filter((v) => !(v in EN));
  const missJa = uniq.filter((v) => !(v in JA));
  assert.deepStrictEqual(missEn, [], what + ' 缺 en 键: ' + missEn.join(' / '));
  assert.deepStrictEqual(missJa, [], what + ' 缺 ja 键: ' + missJa.join(' / '));
  for (const v of uniq) {
    assert.ok(typeof EN[v] === 'string' && EN[v] && EN[v] !== v, what + ' en 译文为空或裸露中文: ' + v);
    // ja 允许与 zh 同形汉字词（如 学者/画家/流速），只要求非空
    assert.ok(typeof JA[v] === 'string' && JA[v], what + ' ja 译文为空: ' + v);
  }
  return uniq.length;
}
function tableValues(src, name) {
  const i = src.indexOf('const ' + name + ' = {');
  assert.ok(i >= 0, '未找到 ' + name);
  const j = src.indexOf('};', i);
  assert.ok(j > i, name + ' 块未闭合');
  return [...src.slice(i, j).matchAll(/:\s*'([^']+)'/g)].map((m) => m[1]);
}

const front = read('src/ai-sprite-front.js');
t('STYLE_LABELS 值 ⊆ en/ja 词典', () => {
  const vals = tableValues(front, 'STYLE_LABELS');
  assert.ok(vals.length >= 14 && vals.includes('震惊体'), 'STYLE_LABELS 扫描不完整: ' + vals.length);
  assertInDicts(vals, 'STYLE_LABELS');
});
t('风格说明单源 store descZh（S3-04 STYLE_TIPS 副本已删，descZh 词典覆盖见下）', () => {
  assert.ok(!front.includes('const STYLE_TIPS') && front.includes('function styleTip'), 'styleTip 读 store descZh');
});
t('VE_SHAPE_LABELS 值 ⊆ en/ja 词典', () => {
  const vals = tableValues(front, 'VE_SHAPE_LABELS');
  assert.strictEqual(vals.length, 10, 'VE_SHAPE_LABELS 应 10 造型: ' + vals.length);
  assertInDicts(vals, 'VE_SHAPE_LABELS');
});

const C = require(path.join(ROOT, 'src/workbench-core.js'));
t('WRITING_SKILLS label+rule ⊆ en/ja 词典', () => {
  assert.strictEqual(C.WRITING_SKILLS.length, 14);
  assertInDicts(C.WRITING_SKILLS.flatMap((s) => [s.label, s.rule]), 'WRITING_SKILLS');
});

t('breakdownMeta kind/stage label+ratioLabel ⊆ en/ja 词典（fixture 全分支+源码字面量）', () => {
  const now = 1700000000000, h = 3600000;
  const fixtures = [
    { views: 10000, likes: 100, bookmarks: 40, createdAt: now - 10 * h },              // save
    { views: 10000, likes: 100, reposts: 30, createdAt: now - 10 * h },               // spread
    { views: 10000, likes: 100, replies: 40, createdAt: now - 10 * h },               // discuss
    { views: 2000, likes: 100, reposts: 10, replies: 10, createdAt: now - 10 * h },   // engage
    { views: 100000, likes: 100, createdAt: now - h },                                // algo + viral
    { views: 5000, likes: 10, createdAt: now - h },                                   // surging
    { views: 500, likes: 10, createdAt: now - h },                                    // sprout
  ];
  const metas = fixtures.map((f) => C.breakdownMeta(f, now));
  assert.deepStrictEqual([...new Set(metas.map((m) => m.kind && m.kind.id).filter(Boolean))].sort(),
    ['algo', 'discuss', 'engage', 'save', 'spread'], 'kind 五分支全命中');
  assert.deepStrictEqual([...new Set(metas.map((m) => m.stage && m.stage.id).filter(Boolean))].sort(),
    ['sprout', 'surging', 'viral'], 'stage 三档全命中');
  const fromFixtures = metas.flatMap((m) => [m.kind, m.stage].filter(Boolean)
    .flatMap((x) => [x.label, x.ratioLabel].filter(Boolean)));
  const core = read('src/workbench-core.js');
  const i = core.indexOf('function breakdownMeta');
  const j = core.indexOf('function capsuleText', i);
  assert.ok(i >= 0 && j > i, 'breakdownMeta 源码定位失败');
  const seg = core.slice(i, j);
  const fromSource = [...seg.matchAll(/(?:label|ratioLabel):\s*'([^']+)'/g)].map((m) => m[1])
    .concat([...seg.matchAll(/\['([^']+)',\s*'([^']+)'\]/g)].flatMap((m) => [m[1], m[2]])); // S2-15 KIND 表
  assert.ok(fromSource.length >= 10, 'breakdownMeta 字面量扫描不完整: ' + fromSource.length);
  assertInDicts(fromFixtures.concat(fromSource), 'breakdownMeta');
});

t('module-adapter descZh ⊆ en/ja 词典（L() ja 查词典不回退英文）', () => {
  const vals = [...read('src/module-adapter.js').matchAll(/descZh:\s*'([^']+)'/g)].map((m) => m[1]);
  assert.ok(vals.length >= 12, 'descZh 扫描不完整: ' + vals.length);
  assertInDicts(vals, 'descZh');
});

t('本轮新增键译文抽查（震惊体≠海报 shock 的 Plot twist）', () => {
  assert.strictEqual(EN['震惊体'], 'Surprise');
  assert.strictEqual(JA['震惊体'], '衝撃体');
  assert.strictEqual(EN['回复赞比'], 'Reply/like');
  assert.strictEqual(JA['回复赞比'], '返信/いいね');
  assert.ok(EN['算法强推中'] && JA['算法强推中']);
  assert.strictEqual(EN['推文写作'], 'Post writing');
  assert.strictEqual(EN['X 文章'], 'X Article');
  assert.deepStrictEqual(Object.keys(EN).filter((k) => !(k in JA)), [], 'en/ja 键集全等');
  assert.deepStrictEqual(Object.keys(JA).filter((k) => !(k in EN)), [], 'ja/en 键集全等');
});

console.log(pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
