/* v1.9.155：首次引导纯逻辑——数据状态驱动的三段推进 + 兼容。
 * 硬边界：不在 X 页面加任何浮层；本测试校验核心无 DOM/网络调用。 */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const O = require('../src/onboarding-core.js');
const ROOT = path.join(__dirname, '..');
let n = 0; const ok = (c, m) => { assert(c, m); n++; };
const eq = (a, b, m) => { assert.strictEqual(a, b, m + ' (got ' + a + ', want ' + b + ')'); n++; };

// exports + UMD
for (const f of ['dataMilestones', 'nextStage', 'markSeen', 'celebration', 'normalizeStyles', 'buildPersona'])
  eq(typeof O[f], 'function', 'export ' + f);
const sandbox = { window: {} };
vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'src/onboarding-core.js'), 'utf8'), sandbox);
eq(typeof sandbox.window.XAM.OnboardingCore.nextStage, 'function', 'browser UMD export');

// dataMilestones
let m = O.dataMilestones({ earn: { updatedAt: 123 }, postCount: 5, relationCount: 0 });
eq(m.earnDone, true, 'earn done'); eq(m.postsDone, true, 'posts done'); eq(m.relDone, false, 'rel not done');
eq(m.done, 2, 'done count 2'); eq(m.allDone, false, 'not all');
m = O.dataMilestones({ earn: {}, postCount: 0, relationCount: 9 });
eq(m.done, 1, 'only rel');
eq(O.dataMilestones(null).done, 0, 'null safe');
m = O.dataMilestones({ earn: { updatedAt: 1 }, postCount: 1, relationCount: 1 });
eq(m.allDone, true, 'all done');

// nextStage：首次 → welcome，再 guide，再 persona，最后 null
let st = {};
eq(O.nextStage(st).stage, 'welcome', 'first stage welcome');
st = O.markSeen(st, 'welcome');
eq(st.seenWelcome, true, 'welcome marked');
eq(O.nextStage(st).stage, 'guide', 'then guide');
st = O.markSeen(st, 'guide');
eq(O.nextStage(st).stage, 'persona', 'then persona');
st = O.markSeen(st, 'persona');
eq(O.nextStage(st).stage, null, 'then done');
eq(st.completed, true, 'completed true');

// 数据齐备且未庆祝 → 庆祝优先
st = { seenWelcome: true, seenGuide: true, personaDone: false,
  milestones: { earn: { updatedAt: 1 }, postCount: 1, relationCount: 1 } };
eq(O.nextStage(st).stage, 'reward', 'celebration when milestones done');
eq(O.nextStage(st).reason, 'milestones-done', 'reason milestones-done');
st = O.markSeen(st, 'reward');
eq(st.celebrated, true, 'celebrated marked');
eq(O.nextStage(st).stage, 'persona', 'then persona');

// completed 永远 null
eq(O.nextStage({ completed: true, seenWelcome: true, seenGuide: true, personaDone: true }).stage, null, 'completed -> null');
// markSeen 不改入参
const orig = {}; O.markSeen(orig, 'welcome');
eq(Object.keys(orig).length, 0, 'markSeen no mutation');
eq(O.markSeen({}, 'bogus').completed, undefined, 'invalid stage no complete');

// styles
eq(O.STYLES.length, 4, '4 styles');
let sel = O.normalizeStyles(['口语短句', '口语短句', '乱七八糟', '干货清单']);
eq(sel.length, 2, 'dedup + filter');
eq(sel[0], '口语短句', 'keeps valid order');
eq(O.normalizeStyles(null).length, 0, 'null safe');
eq(O.normalizeStyles(O.STYLES.concat(['口语短句'])).length, 4, 'limited to 4 unique valid styles');

// buildPersona / buildPersonaText
let p = O.buildPersona(['口语短句','干货清单'], '  少用 emoji  ');
ok(p.includes('口语短句') && p.includes('少用 emoji'), 'persona has styles + notes');
eq(O.buildPersona([], '').length, 0, 'empty persona');
ok(O.buildPersona(['犀利观点'], '').includes('犀利观点'), 'persona includes selected style');

// celebration data
const cel = O.celebration({ earn: { updatedAt: 1 }, postCount: 1, relationCount: 0 });
eq(cel.done, 2, 'celebration done'); eq(cel.total, 3, 'celebration total'); eq(cel.allDone, false, 'celebration allDone false');

// 硬边界：核心无 DOM/网络/X 页面浮层注入（审计 C 批聚光灯步骤配置含 x.com href 纯数据，DOM 在 workbench）
const core = fs.readFileSync(path.join(ROOT, 'src/onboarding-core.js'), 'utf8');
ok(!/document\.|window\.postMessage|fetch\(|chrome\.|createElement|zIndex|2147483/i.test(core), 'core has no DOM/network/X-page UI');
ok(core.includes('spotlightStep') && core.includes('PERSONA_CHIPS'), 'C批聚光灯/persona 纯逻辑在 core');

console.log('test_v1_9_155_onboarding: ' + n + ' pass');
