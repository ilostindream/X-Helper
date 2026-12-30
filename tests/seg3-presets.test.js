'use strict';
/* 第八层第三段 B 路回归：S3-03 三语键集 / S3-04 warm·engage 单源 store /
 * S3-05 sharp·Roland·chip 去骨架去 CTA + humor 语气 / S3-08 禁列举注入三稿 /
 * S3-11 写作面板温度 0.85 / S3-16-2 显式格式卡例外登记。Stone S3-16 十问按推荐。 */
const fs = require('fs'), path = require('path'), assert = require('assert');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };
const front = read('src/ai-sprite-front.js');
const storeSrc = read('src/module-adapter.js');
const wb = read('src/workbench.js');

/* ---- S3-03 front 三语规则表键集 ---- */
function tableKeys(src, name) {
  const i = src.indexOf('const ' + name + ' = {');
  assert.ok(i >= 0, '未找到 ' + name);
  const j = src.indexOf('\n  };', i);
  return [...src.slice(i, j).matchAll(/^    (\w+):/gm)].map((m) => m[1]).sort();
}
const zhK = tableKeys(front, 'STYLE_RULES');
const enK = tableKeys(front, 'STYLE_RULES_EN');
const jaK = tableKeys(front, 'STYLE_RULES_JA');
assert.deepStrictEqual(enK, zhK, 'S3-03 front zh/en 规则键集全等'); n++;
// sharp/warm/engage zh/en 单源 store（S3-04），ja 本地表须含此三键补齐
assert.deepStrictEqual(jaK, [...zhK, 'engage', 'sharp', 'warm'].sort(), 'S3-03 ja 键集 = zh + store 单源三键'); n++;
ok(jaK.includes('surprise'), 'S3-03 ja surprise 已补（原回落中文）');
ok(zhK.includes('humor') && enK.includes('humor') && jaK.includes('humor'), 'S3-05 humor 三语语气文案齐全');
const noEnumKeys = tableKeys(front, 'NO_ENUM');
assert.deepStrictEqual(noEnumKeys, ['en', 'ja', 'zh'], 'S3-08 NO_ENUM 三语键集'); n++;

/* ---- store 模板 zh/en 资产完整 + 每风格三语可达 ---- */
delete require.cache[require.resolve(path.join(ROOT, 'src/module-adapter.js'))];
require(path.join(ROOT, 'src/module-adapter.js'));
const cp = globalThis.XAM.copilot;
const tpls = [...cp.TEMPLATES, ...cp.REPLY_TEMPLATES, ...cp.QUOTE_STYLES, cp.VOICE_NATIVE_TEMPLATE];
for (const t of tpls) {
  for (const f of ['zh', 'en', 'descZh', 'descEn', 'ruleZh', 'ruleEn'])
    ok(typeof t[f] === 'string' && t[f].trim(), 'S3-03 store 模板 ' + t.id + ' 缺 ' + f);
}
const alias = { sharp: 'contrarian', concise: 'checklist', question: 'quote', follow: 'voice_native' };
const labelIds = tableKeys(front, 'STYLE_LABELS').filter((id) => id !== 'default');
for (const id of labelIds) {
  const tpl = tpls.find((t) => t.id === (alias[id] || id));
  ok(zhK.includes(id) || (tpl && tpl.ruleZh), 'S3-03 ' + id + ' zh 规则可达（front 或 store）');
  ok(enK.includes(id) || (tpl && tpl.ruleEn), 'S3-03 ' + id + ' en 规则可达');
  ok(jaK.includes(id), 'S3-03 ' + id + ' ja 规则在本地表');
}

/* ---- S3-04 warm/engage/sharp 单源 store、去 CTA 去骨架 ---- */
const byId = Object.fromEntries(tpls.map((t) => [t.id, t]));
ok(byId.warm.ruleZh.includes('客服腔') && !byId.warm.ruleZh.includes('欢迎'), 'S3-04 warm store 版不带欢迎尾巴');
ok(byId.engage.ruleZh.includes('别为了互动硬凑问题'), 'S3-04 engage store 版不硬凑问题');
ok(!front.includes('欢迎继续提意见') && !front.includes('明确抛出一个低门槛') && !front.includes('welcome more thoughts')
  && !front.includes('explicitly ask one low-barrier'), 'S3-04 front 旧 CTA 文案已删');
ok(front.includes('偏离原版登记于此'), 'S3-04 偏离原版注释登记');
ok(front.includes('tplOf(id)') && front.includes('lang === \'en\' ? tpl.ruleEn : tpl.ruleZh'), 'S3-04 styleRule 回落 store 单源');
for (const bad of ['开头先点破', '中间给', '结尾落', '开头直接推翻', 'Open by puncturing', 'Open by overturning', 'close with a'])
  ok(!front.includes(bad) && !storeSrc.includes(bad), 'S3-05 sharp 三段骨架已删: ' + bad);
ok(byId.contrarian.ruleZh.startsWith('语气犀利克制'), 'S3-05 store sharp 语气版');
ok(!front.includes('冒頭でよくある誤解を突き') && !front.includes('意見歓迎') && !front.includes('質問を明確に投げ'), 'S3-05 ja sharp/warm/engage 去骨架去 CTA');
ok(front.includes("Roland: '轻松幽默，多用生活类比，像熟人闲聊'") && !front.includes('结尾抛个问题'), 'S3-05 Roland 去结尾抛问题');
ok(!front.includes('const STYLE_TIPS') && front.includes('function styleTip'), 'S3-04 STYLE_TIPS 副本删、说明单源 store descZh');

/* ---- S3-16-2 显式格式卡例外登记 ---- */
ok(front.includes('S3-16-2 concise/surprise/story 显式格式卡例外保留'), 'S3-16-2 front 例外登记');
ok(storeSrc.includes('S3-16-2 checklist/surprise/story 显式格式卡例外保留'), 'S3-16-2 store 例外登记');
ok(byId.checklist.ruleZh.includes('编号逐项列出'), 'S3-16-2 干货清单显式格式保留不改');

/* ---- onboarding 三语资产 + chip 去骨架 ---- */
const OC = require(path.join(ROOT, 'src/onboarding-core.js'));
for (const c of OC.PERSONA_CHIPS) {
  for (const f of ['labelZh', 'labelEn', 'labelJa', 'valZh', 'valEn', 'valJa'])
    ok(typeof c[f] === 'string' && c[f].trim(), 'S3-03 chip ' + c.id + ' 缺 ' + f);
  ok(!/结论先行|开放提问|bullets|open question|箇条書き|結論を先に/.test(c.valZh + c.valEn + c.valJa),
    'S3-05 chip ' + c.id + ' val 去骨架去 CTA');
}
const checklist = OC.PERSONA_CHIPS.find((c) => c.id === 'checklist');
ok(checklist.valZh === '干货向，信息密度高', 'S3-05 chip 改干货向');
for (const [k, s] of Object.entries(OC.SPOTLIGHT_STEPS)) {
  for (const f of ['badge', 'title', 'desc', 'hint'])
    for (const l of ['Zh', 'En', 'Ja'])
      ok(typeof s[f + l] === 'string' && (f === 'hint' || s[f + l].trim()), 'S3-03 spotlight ' + k + ' 缺 ' + f + l);
}
for (const t of OC.CELEBRATE_TRUST)
  ok(t.zh && t.en && t.ja, 'S3-03 CELEBRATE_TRUST 三语齐全');
ok(!wb.includes("'干货清单，结论先行'") && !wb.includes("'观点犀利，结尾加开放提问'")
  && wb.includes('PERSONA_CHIPS'), 'S3-05 workbench chip 副本删、只读 onboarding-core');

/* ---- S3-08 禁列举注入三稿 + S3-11 温度 ---- */
ok(front.includes("user = prompt + (activeStyle === 'concise' ? '' : NO_ENUM[lang] || NO_ENUM.zh)"),
  'S3-08 结构化三稿（回复/写稿）注入禁列举，concise 例外');
ok(front.includes("activeTask === 'rewrite' && activeStyle !== 'concise' ? NO_ENUM[lang]"),
  'S3-16-9 重写三版本注入禁列举');
ok(front.includes('禁止「结论+理由」骨架与列举'), 'S3-08 禁列举硬规则措辞');
ok(front.includes("temperature: structured || activeTask === 'rewrite' ? 0.85 : undefined"),
  'S3-11 写作面板三稿显式温度 0.85、单输出保持默认');

console.log('l8 seg3 presets: ' + n + ' pass, 0 fail');
