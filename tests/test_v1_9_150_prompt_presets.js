'use strict';
/* v1.9.150：语气预设 / 场景预设（母语化+文案优化共用）/ 菜单母语化仿写 / 提示词只读可见 */
const fs = require('fs'), path = require('path'), assert = require('assert'), vm = require('vm');
const R = path.join(__dirname, '..');
const rd = p => fs.readFileSync(path.join(R, p), 'utf8').replace(/\r\n/g, '\n');
let n = 0; const ok = (c, m) => { assert(c, m); n++;};

// prompt-core 行为实测
const sandbox = { window: {}, console};
sandbox.globalThis = sandbox.window;
vm.createContext(sandbox);
vm.runInContext(rd('src/prompt-core.js'), sandbox);
const P = sandbox.window.XAM.prompt;
ok(P, 'prompt-core 暴露 XAM.prompt');
ok(P.TONES.join() === 'natural,sharp,humor,pro', '四档语气');
ok(P.SCENES.join() === 'native,long,opinion,daily', '四档场景');
ok(P.normTone('bogus') === 'natural' && P.normScene('bogus') === 'native', '非法值回退默认');
// 语气进提示词且四档互不相同
const tones = P.TONES.map(t => P.nativeSystem({ target: 'en', tone: t, scene: 'native'}));
ok(new Set(tones).size === 4, '四档语气提示词互不相同');
ok(/犀利/.test(tones[1]) && /幽默/.test(tones[2]) && /专业/.test(tones[3]), '语气指令入词');
// 场景：母语化与文案优化共用同一预设、指令随场景变
for (const sc of P.SCENES) {
ok(P.nativeSystem({ target: 'ja', scene: sc}).includes(P.sceneInstruction(sc, 'native')), 'native 场景 ' + sc);
ok(P.optimizeSystem({ scene: sc}).includes(P.sceneInstruction(sc, 'optimize')), 'optimize 场景 ' + sc);
}
ok(/280 字以内/.test(P.optimizeSystem({ scene: 'native'})), '默认场景优化版 280 字');
ok(!/280 字以内/.test(P.optimizeSystem({ scene: 'long'})), '长文场景不强压 280 字');
ok(/不要硬压成短推/.test(P.nativeSystem({ target: 'en', scene: 'long'})), '长文母语化不压短推');
// 仿写变体 vs 改写
const im = P.nativeSystem({ target: 'ko', variant: 'imitate'});
ok(/母语化仿写/.test(im) && /한국어/.test(im) && /不是翻译原推/.test(im), '仿写变体提示词');
ok(/改写不是直译/.test(P.nativeSystem({ target: 'en'})), '改写提示词');
// 风格备注叠加（最高优先级块）
const withNotes = P.nativeSystem({ target: 'en', tone: 'sharp', notes: '口语化'});
ok(withNotes.includes('') && withNotes.includes('口语化') && /犀利/.test(withNotes), '语气与备注叠加');
ok(P.optimizeSystem({ notes: '少用 emoji'}).includes('少用 emoji'), '优化提示词带备注');
ok(!P.nativeSystem({ target: 'en'}).includes('最高优先级'), '无备注不拼备注块');

// settings 默认 + 规范化
const set = rd('src/settings.js');
ok(/aiTone: 'natural'/.test(set) && /aiScene: 'native'/.test(set), 'settings 默认语气/场景');
ok(/\['natural', 'sharp', 'humor', 'pro'\]\.indexOf\(s\.aiTone\)/.test(set), 'norm aiTone');
ok(/\['native', 'long', 'opinion', 'daily'\]\.indexOf\(s\.aiScene\)/.test(set), 'norm aiScene');

// manifest 加载顺序：prompt-core 在 content.js 前
const man = JSON.parse(rd('manifest.json'));
const iso = man.content_scripts.find(cs => (cs.js || []).includes('src/content.js'));
ok(iso.js.indexOf('src/prompt-core.js') >= 0 && iso.js.indexOf('src/prompt-core.js') < iso.js.indexOf('src/content.js'), 'manifest prompt-core 先于 content');

// translate：native 走 prompt-core + useStyle 叠加备注 + variant 透传
const tr = rd('src/translate.js');
ok(/P\.nativeSystem\(\{ target: target, tone: tone, scene: scene, variant: opts\.variant \}\)/.test(tr), 'translate 用 prompt-core');
ok(/useStyle: true/.test(tr), '母语化带风格备注');
ok(/rewriteNativeAI\(t, tgt, opts\)/.test(tr), 'variant 透传');

// content：菜单母语化仿写 + 文案优化共用场景 + styleNotes 委托
const c = rd('src/content.js');
ok(/🌍 母语化仿写/.test(c) && /aiRewriteNative\(toolbar\)/.test(c), '菜单母语化仿写');
ok(/mode: 'native', variant: 'imitate'/.test(c), '复用 translateText native');
ok(/P\.optimizeSystem\(\{ scene: \(S && S\.aiScene\)/.test(c), '文案优化共用场景');
ok(/P\.styleBlock\(notes\)/.test(c), 'styleNotes 委托 prompt-core');

// options：下拉 + 只读预览
const h = rd('src/options.html'), o = rd('src/options.js');
ok(/id="aiTone"/.test(h) && /id="aiScene"/.test(h), '语气/场景下拉');
ok(/id="promptNative"[^>]*readonly/.test(h) && /id="promptOptimize"[^>]*readonly/.test(h), '提示词只读框');
ok(/prompt-core\.js/.test(h), 'options 加载 prompt-core');
ok(/bindSelect\('aiTone', 'aiTone'\)/.test(o) && /bindSelect\('aiScene', 'aiScene'\)/.test(o), '下拉绑定');
ok(/renderPromptPreview/.test(o) && /P\.nativeSystem\(/.test(o) && /P\.optimizeSystem\(/.test(o), '预览拼全文');
ok(!/promptNative'\)\.value\s*=\s*['"]/.test(o), '预览不是写死文案');

// i18n 三语
const i = require('./helpers/i18n.js').virtualSource();
for (const k of ['"母语化语气"', '"发推场景"', '"当前提示词（只读，免费可见）"', '"🌍 母语化仿写"'])
ok(i.split(k).length - 1 >= 2, 'i18n ' + k);

// 版本同步
const v = man.version;
ok(rd('CHANGELOG.md').includes('## v' + v), 'changelog version');
ok(rd('src/popup.js').includes("'v" + v + "'"), 'popup version');
console.log('test_v1_9_150_prompt_presets: ' + n + ' pass');
