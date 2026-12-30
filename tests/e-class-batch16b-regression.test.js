/* E 类切除第十六批轨B 回归：小推皮肤选择（五款，第十九批轨H 精简、默认 robot-v2）
 * + workbench 精灵相关段（hotPeek/hero/飞行/趋势动效/菜单 portal/
 * 揉脸注册）与 workbench.css 两处自有表述，行为口径不变。
 * settings 真加载执行；workbench 皮肤助手/选择器卡片/点选动作/
 * onSettings 接线用源码切片 + stub Sprite 真执行（轨A core 新 API
 * 未到时本地兜底清单同样覆盖，单独合并任一轨不崩）。 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
let pass = 0, fail = 0;
const test = (name, fn) => {
  try { fn(); pass++; console.log('  ✓ ' + name); }
  catch (e) { fail++; console.log('  ✗ ' + name + ' — ' + e.message); }
};
const src = (f) => fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8');
const WB = src('workbench.js');
const CSS = src('workbench.css');
const SKIN_IDS = ['fox', 'robot-v2', 'crown-ghost', 'lucky-cat', 'retro-tv'];
const J = (v) => JSON.parse(JSON.stringify(v)); // vm 跨 realm 数组/对象对照
function slice(code, from, to) {
  const i = code.indexOf(from);
  assert.ok(i >= 0, '缺切片起点 ' + from);
  const j = code.indexOf(to, i);
  assert.ok(j > i, '缺切片终点 ' + to);
  return code.slice(i, j);
}
function extractFn(code, name) {
  const i = code.indexOf('function ' + name + '(');
  assert.ok(i >= 0, name);
  let d = 0;
  for (let k = code.indexOf('{', i); k < code.length; k++) {
    if (code[k] === '{') d++;
    else if (code[k] === '}' && --d === 0) return code.slice(i, k + 1);
  }
  throw new Error(name);
}

/* ---------- settings：默认 / 白名单 / 往返 ---------- */
const sandbox = { console, URL };
sandbox.window = sandbox;
vm.createContext(sandbox);
vm.runInContext(src('settings.js'), sandbox);
const SET = sandbox.XAM && sandbox.XAM.settings;

test('settings 默认 robot-v2，存量无此键默认 robot-v2，存量 fox 保留', () => {
  assert.ok(SET && SET.normSettings, 'settings 未加载');
  assert.strictEqual(SET.DEFAULTS.aiSpriteSkin, 'robot-v2');
  assert.strictEqual(SET.normSettings({}).aiSpriteSkin, 'robot-v2');
  assert.strictEqual(SET.normSettings(null).aiSpriteSkin, 'robot-v2');
  assert.strictEqual(SET.normSettings({ aiSpriteFront: true }).aiSpriteSkin, 'robot-v2');
  assert.strictEqual(SET.normSettings({ aiSpriteSkin: 'fox' }).aiSpriteSkin, 'fox', '存量合法 fox 不覆盖');
});
test('settings 五款合法值原样保留', () => {
  for (const id of SKIN_IDS) assert.strictEqual(SET.normSettings({ aiSpriteSkin: id }).aiSpriteSkin, id, id);
});
test('settings 非法值一律兜底默认 robot-v2', () => {
  for (const bad of ['cat', '', 'FOX', ' fox', null, undefined, 123, true, ['crown-ghost'], { id: 'crown-ghost' }]) {
    assert.strictEqual(SET.normSettings({ aiSpriteSkin: bad }).aiSpriteSkin, 'robot-v2', String(bad));
  }
});
test('settings 往返：归一结果再归一不漂移，导出整包带设置键', () => {
  for (const id of SKIN_IDS) {
    const once = SET.normSettings({ aiSpriteSkin: id });
    assert.strictEqual(SET.normSettings(JSON.parse(JSON.stringify(once))).aiSpriteSkin, id, id);
  }
  // 导出/备份走 EXPORT_BASE_KEYS 整包 xam_settings_v1，新键随包旅行；
  // normSettings 只收 DEFAULTS 键，登记 DEFAULTS 即完成往返登记。
  assert.ok(sandbox.XAM.storageKeys.EXPORT_BASE_KEYS.includes('xam_settings_v1'));
  assert.ok(!sandbox.XAM.storageKeys.ACCOUNT_SCOPED_KEYS.includes('xam_settings_v1'),
    '设置为全局键不按账号分账，皮肤跟随现有口径');
});

/* ---------- workbench 皮肤助手（stub Sprite） ---------- */
const helpers = slice(WB, 'const SPRITE_SKINS_FALLBACK', '  // 第十六轮 C');
function loadHelpers(Sprite) {
  const sb = { Sprite, L3: (zh) => zh, console };
  vm.createContext(sb);
  vm.runInContext(helpers + '\nthis.api = { SPRITE_SKINS_FALLBACK, SPRITE_SKIN_IDS, normalizeSpriteSkin, spriteSkinList, spriteSkinName, spriteSkinSvg, applySpriteSkin };', sb);
  return sb.api;
}
test('助手：core SKINS 在场时五卡同序、缺名本地补齐、core 新增款追加', () => {
  const calls = [];
  const api = loadHelpers({
    SKINS: [ // 故意乱序 + crown-ghost 缺名，验证本地顺序与补名；extra 为 core 新增款数据驱动追加
      { id: 'retro-tv', name: { zh: '复古小电视', en: 'Retro TV', ja: 'レトロテレビ' } },
      { id: 'crown-ghost' },
      { id: 'fox', name: { zh: '灵笔小狐', en: 'Pen Fox', ja: '筆ギツネ' } },
      { id: 'robot-v2', name: { zh: '小机器人', en: 'Mini Robot', ja: 'ミニロボット' } },
      { id: 'lucky-cat', name: { zh: '招财猫', en: 'Lucky Cat', ja: '招き猫' } },
      { id: 'extra', name: { zh: '新增款' } },
    ],
    DEFAULT_SKIN: 'robot-v2',
    normalizeSkin: (id) => (SKIN_IDS.includes(id) ? id : 'robot-v2'),
    setSkin: (id) => calls.push(['setSkin', id]),
    skinSvg: (id, variant) => { calls.push(['skinSvg', id, variant]); return '<svg data-skin="' + id + '"></svg>'; },
  });
  const list = api.spriteSkinList();
  assert.deepStrictEqual(J(list.map((s) => s.id)), SKIN_IDS.concat(['extra']), '五款本地序+core 新增款追加');
  assert.strictEqual(list[4].id, 'retro-tv');
  assert.strictEqual(api.spriteSkinName(list[2]), '皇冠幽灵', 'core 缺名用本地名');
  assert.strictEqual(api.normalizeSpriteSkin('crown-ghost'), 'crown-ghost');
  assert.strictEqual(api.normalizeSpriteSkin('retro-tv'), 'retro-tv', '新 id 不被旧白名单拒绝');
  assert.strictEqual(api.normalizeSpriteSkin('extra'), 'extra', 'core 注册表新款认');
  assert.strictEqual(api.normalizeSpriteSkin('cat'), 'robot-v2');
  assert.strictEqual(api.spriteSkinSvg('crown-ghost'), '<svg data-skin="crown-ghost"></svg>');
  assert.deepStrictEqual(calls.pop(), ['skinSvg', 'crown-ghost', 'main'], "预览图走 skinSvg(id,'main')");
  assert.strictEqual(api.applySpriteSkin('crown-ghost'), 'crown-ghost');
  assert.strictEqual(api.applySpriteSkin('crown-ghost'), 'crown-ghost');
  assert.strictEqual(api.applySpriteSkin('bad'), 'robot-v2');
  assert.deepStrictEqual(calls, [['setSkin', 'crown-ghost'], ['setSkin', 'robot-v2']], '同皮肤不重复 setSkin');
});
test('助手：core 新 API 缺失（旧 core）本地兜底五款、不崩', () => {
  const api = loadHelpers({ PRO_MASCOT_SVG: '', velocitySvg: () => '' });
  assert.deepStrictEqual(J(api.spriteSkinList().map((s) => s.id)), SKIN_IDS);
  assert.deepStrictEqual(J(api.spriteSkinList().map((s) => api.spriteSkinName(s))),
    ['灵笔小狐', '小机器人', '皇冠幽灵', '招财猫', '复古小电视']);
  assert.strictEqual(api.normalizeSpriteSkin('robot-v2'), 'robot-v2');
  assert.strictEqual(api.normalizeSpriteSkin('lucky-cat'), 'lucky-cat', '本地白名单认保留款');
  assert.strictEqual(api.normalizeSpriteSkin(undefined), 'robot-v2');
  assert.strictEqual(api.spriteSkinSvg('fox'), '', 'skinSvg 缺失占位空串');
  assert.strictEqual(api.applySpriteSkin('crown-ghost'), 'crown-ghost', 'setSkin 缺失守卫跳过');
});

/* ---------- 选择器卡片渲染（切片真执行） ---------- */
test('选择器：五张卡片、选中态 aria-pressed、预览图与名称', () => {
  const cardSeg = slice(WB, 'const skinNorm =', 'const replyHint');
  const api = loadHelpers({
    SKINS: SKIN_IDS.map((id) => ({ id, name: { zh: id + '名', en: id, ja: id } })),
    normalizeSkin: (id) => (SKIN_IDS.includes(id) ? id : 'robot-v2'),
    setSkin: () => {},
    skinSvg: (id, variant) => '<svg data-skin="' + id + '" data-variant="' + variant + '"></svg>',
  });
  const sb = {
    d: { aiSpriteSkin: 'crown-ghost' },
    normalizeSpriteSkin: api.normalizeSpriteSkin,
    spriteSkinList: api.spriteSkinList,
    spriteSkinName: api.spriteSkinName,
    spriteSkinSvg: api.spriteSkinSvg,
    esc: (s) => String(s),
  };
  vm.createContext(sb);
  vm.runInContext(cardSeg + '\nthis.skinCard = skinCard; this.skinList = skinList;', sb);
  const html = sb.skinList.map(sb.skinCard).join('');
  assert.strictEqual((html.match(/data-act="set-sprite-skin"/g) || []).length, 5, '五张卡');
  assert.deepStrictEqual([...html.matchAll(/data-v="([^"]+)"/g)].map((m) => m[1]), SKIN_IDS, '五款顺序含 retro-tv 最后');
  assert.strictEqual((html.match(/aria-pressed="true"/g) || []).length, 1, '仅一张选中');
  assert.ok(html.includes('class="xwb-set-skin on" data-act="set-sprite-skin" data-v="crown-ghost" aria-pressed="true"'), 'crown-ghost 选中态');
  assert.strictEqual((html.match(/data-variant="main"/g) || []).length, 5, '预览图 main 变体');
  assert.ok(WB.includes("'<div class=\"xwb-set-skins\" role=\"group\""), '选择区容器在小推设置组');
  assert.ok(WB.includes('skinList.map(skinCard).join'), '选择区渲染接线');
  assert.ok(WB.includes("L3('小推形象', 'XBot look', 'XBotの姿')"), '三语标题');
});
test('选择器：skinSvg 缺失时占位不裸崩', () => {
  const cardSeg = slice(WB, 'const skinNorm =', 'const replyHint');
  const api = loadHelpers({});
  const sb = {
    d: {},
    esc: (s) => String(s),
  };
  vm.createContext(sb);
  vm.runInContext(cardSeg + '\nthis.skinCard = skinCard; this.skinList = skinList;', sb);
  const html = sb.skinList.map(sb.skinCard).join('');
  assert.strictEqual((html.match(/xwb-set-skinph/g) || []).length, 5, '五卡占位');
  assert.ok(html.includes('data-v="robot-v2" aria-pressed="true"'), '无草稿值默认 robot-v2 选中');
});

/* ---------- 点选动作（切片真执行） ---------- */
test('点选：更新 draft + setSkin + 落盘 + render，非法值兜底默认 robot-v2', () => {
  const seg = slice(WB, "else if (a === 'set-sprite-skin')", "else if (a === 'set-lang')");
  const setSkinCalls = [], saveCalls = [];
  let renders = 0;
  const api = loadHelpers({
    normalizeSkin: (id) => (SKIN_IDS.includes(id) ? id : 'robot-v2'),
    setSkin: (id) => setSkinCalls.push(id),
  });
  const sb = {
    wbDraft: { aiSpriteSkin: 'fox' },
    settings: { aiSpriteSkin: 'fox' },
    normalizeSpriteSkin: api.normalizeSpriteSkin,
    applySpriteSkin: api.applySpriteSkin,
    saveSettings: (patch) => saveCalls.push(patch),
    render: () => { renders++; },
  };
  vm.createContext(sb);
  vm.runInContext('this.act = function (a, v) { if (false) {} ' + seg + ' };', sb);
  sb.act('set-sprite-skin', 'crown-ghost');
  assert.strictEqual(sb.wbDraft.aiSpriteSkin, 'crown-ghost', 'draft 更新');
  assert.strictEqual(sb.settings.aiSpriteSkin, 'crown-ghost', '内存设置更新');
  assert.deepStrictEqual(setSkinCalls, ['crown-ghost'], '调 setSkin');
  assert.deepStrictEqual(J(saveCalls), [{ aiSpriteSkin: 'crown-ghost' }], '即时落盘');
  assert.strictEqual(renders, 1, '全表面 render');
  sb.act('set-sprite-skin', 'cat');
  assert.strictEqual(sb.wbDraft.aiSpriteSkin, 'robot-v2', '非法值兜底');
  assert.deepStrictEqual(J(saveCalls[1]), { aiSpriteSkin: 'robot-v2' });
});

/* ---------- persist 规格表 ---------- */
test('persist 规格表含 aiSpriteSkin 白名单归一', () => {
  const fn = extractFn(WB, 'draftFieldSpecs');
  const sb = { isDockMode: () => true, brain: () => null };
  vm.createContext(sb);
  vm.runInContext(fn + '\nthis.specs = draftFieldSpecs;', sb);
  const spec = sb.specs({ aiSpriteSkin: 'crown-ghost' }).find((s) => s[0] === 'aiSpriteSkin');
  assert.ok(spec, '规格表缺 aiSpriteSkin');
  assert.strictEqual(spec[1](spec[2]), 'crown-ghost');
  assert.strictEqual(spec[1]('cat'), 'robot-v2');
  assert.strictEqual(spec[1](undefined), 'robot-v2');
  for (const id of SKIN_IDS) assert.strictEqual(spec[1](id), id, id);
  // 保存流程：草稿整包 patch 落盘（savePanelSettings）含该键
  assert.ok(WB.includes('const patch = Object.assign({}, wbDraft'), '保存整包 patch');
  assert.ok(WB.includes('applySpriteSkin(settings.aiSpriteSkin);'), '保存完成同步皮肤');
});

/* ---------- 启动与外部变更接线 ---------- */
test('storage 变更接线：onSettings 变皮肤即 setSkin，启动同入口', () => {
  assert.ok(WB.includes('G.XAM.settings.onSettings(onSettings)'), 'settings 变更监听');
  assert.ok(WB.includes('G.XAM.settings.getSettings((s) => { onSettings(s); boot(); })'), '启动首读同入口');
  const setSkinCalls = [];
  const api = loadHelpers({
    normalizeSkin: (id) => (SKIN_IDS.includes(id) ? id : 'robot-v2'),
    setSkin: (id) => setSkinCalls.push(id),
  });
  const sb = {
    settings: {}, settingsLoaded: false, wbDraft: null,
    G: { XAM: {} },
    normalizeSpriteSkin: api.normalizeSpriteSkin,
    applySpriteSkin: api.applySpriteSkin,
    resolveZone: () => 'Asia/Shanghai',
    applyVisibility: () => {}, applyDisplayMode: () => {}, scheduleRender: () => {}, render: () => {},
  };
  vm.createContext(sb);
  vm.runInContext(extractFn(WB, 'onSettings') + '\nthis.onSettings = onSettings;', sb);
  sb.onSettings({ aiSpriteSkin: 'robot-v2' }); // 启动首读
  sb.onSettings({ aiSpriteSkin: 'robot-v2' }); // 无变化不重复
  sb.wbDraft = { aiSpriteSkin: 'robot-v2' };
  sb.onSettings({ aiSpriteSkin: 'crown-ghost' }); // options 页外部切换
  assert.deepStrictEqual(setSkinCalls, ['robot-v2', 'crown-ghost']);
  assert.strictEqual(sb.wbDraft.aiSpriteSkin, 'crown-ghost', '草稿未改皮肤时同步选中态');
  sb.wbDraft = { aiSpriteSkin: 'lucky-cat' }; // 用户正在选，不被外部盖
  sb.onSettings({ aiSpriteSkin: 'fox' });
  assert.strictEqual(sb.wbDraft.aiSpriteSkin, 'lucky-cat');
  assert.deepStrictEqual(setSkinCalls, ['robot-v2', 'crown-ghost', 'fox']);
});

/* ---------- E 类切除计数与行为锚点 ---------- */
test('提及数：workbench.js 53→33（第十七批续清至 0）、workbench.css 2→0、settings.js 0', () => {
  assert.strictEqual((WB.match(/商店版/g) || []).length, 0);
  assert.strictEqual((CSS.match(/商店版/g) || []).length, 0);
  assert.strictEqual((src('settings.js').match(/商店版/g) || []).length, 0);
});
test('精灵段行为锚点不变（hero 揉脸/portal/hotPeek/趋势动效）', () => {
  assert.ok(WB.includes("['pointerdown', onHeroPointerDown], // hero 揉脸"), '揉脸注册');
  assert.ok(WB.includes("openWriting('', sourceEl, { sourceType: 'hero-spirit', freeWrite: true })"), 'hero 入口');
  assert.ok(WB.includes('写稿小推正在左侧写稿，点击收回'), 'away aria 文案');
  assert.ok(WB.includes('精灵 ins-fly 480ms、光点贝塞尔环绕汇聚 3s 错峰'), '趋势动效参数');
  assert.ok(WB.includes('hoverIntent 260ms 走廊'), '菜单 portal 走廊');
  assert.ok(WB.includes('暂时没有更多热帖候选'), 'hotPeek 无候选文案');
  assert.ok(WB.includes('小推已恢复正常提醒频率'), 'hotPeek 调频文案');
  assert.ok(WB.includes('被引用的帖子也提到了你写过的'), 'peek 引用理由');
  assert.ok(WB.includes('你的写作偏好提到了'), 'peek 偏好理由');
  assert.ok(WB.includes('藏赞比 ') && WB.includes('转赞比 ') && WB.includes('互动率 '), '相关性条统计');
  assert.ok(CSS.includes('.work-spirit{--size:22px'), '姿态帧规则保留');
  assert.ok(CSS.includes('.xwb-set-skins{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}'), '皮肤卡栅格');
  assert.ok(CSS.includes('.xwb-set-skin.on{border-color:var(--blue)'), '皮肤卡选中态同设置页设计语言');
});
test('不回退锚点：无 XBTI/年度报告/微博转发恢复', () => {
  assert.ok(!WB.includes('XBTI') && !WB.includes('年度报告') && !WB.includes('微博转发'));
});

console.log('e-class-batch16b ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
